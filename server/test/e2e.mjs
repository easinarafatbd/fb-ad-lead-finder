// End-to-end test of the API. Run it with scripts/test-engine.sh — a test copy of the app on an empty database
// (on the real server the server reader would try to read these fake pages on Facebook).
// Creates temporary users/pages (prefix e2e-), checks multi-user isolation, the worker flow and the safety fixes,
// then deletes everything it created.
import crypto from 'node:crypto';
import http from 'node:http';
import { connect, col } from './src/db.js';
import { createUser } from './src/auth.js';
import { deleteWorkspaceData } from './src/projects.js';
import { isPrivateIp, websiteContacts } from './src/contacts.js';

const BASE = 'http://127.0.0.1:4000';
const WK = process.env.WORKER_KEY;
const tag = crypto.randomBytes(3).toString('hex');
const P = (n) => `e2e${tag}${n}`; // page ids (digits not required)
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failed++;
};

async function req(method, path, { cookie, body, headers = {} } = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, json, setCookie: r.headers.get('set-cookie') };
}
const worker = (method, path, body) => req(method, `/api/worker${path}`, { body, headers: { 'x-api-key': WK } });
async function login(email, password) {
  const r = await req('POST', '/api/auth/login', { body: { email, password } });
  return { ...r, cookie: (r.setCookie || '').split(';')[0] };
}

const ad = (id, pageId, extra = {}) => ({ adId: `${P('ad')}${id}`, pageId, pageName: `Shop ${pageId}`, body: `Ad ${id}`, linkUrl: '', ...extra });

await connect();
const pw = crypto.randomBytes(9).toString('hex');
const A = await createUser({ email: `e2e-a-${tag}@test.local`, name: 'E2E Admin', password: pw, role: 'admin' });
const B = await createUser({ email: `e2e-b-${tag}@test.local`, name: 'E2E Member', password: pw, role: 'member', searchesPerDay: 2 });
const created = [A, B];

try {
  // ---------- auth ----------
  ok((await req('GET', '/api/stats')).status === 401, 'API without login → 401');
  ok((await login(A.email, 'wrong-password')).status === 401, 'wrong password → 401');
  const a = await login(A.email, pw);
  const b = await login(B.email, pw);
  ok(a.status === 200 && a.cookie.startsWith('fblf_sid='), 'admin login sets a session cookie');
  ok(/HttpOnly/i.test(a.setCookie) && /SameSite=Lax/i.test(a.setCookie), 'cookie is HttpOnly + SameSite=Lax');
  ok((await req('GET', '/api/auth/me', { cookie: b.cookie })).json.user?.role === 'member', '/auth/me returns the member');
  ok((await req('GET', '/api/stats?key=anything')).status === 401, '?key= query login no longer works');

  // ---------- admin ingests ads (P1 shared, P2 only A) ----------
  const ing = await req('POST', '/api/dev/ingest', {
    cookie: a.cookie,
    body: {
      keyword: `e2e ${tag}`, country: 'BD',
      ads: [
        ad(1, P(1), { linkUrl: 'https://wa.me/8801711000001' }),
        ad(2, P(2), { body: '=HYPERLINK("http://evil.example","click")' }),
      ],
    },
  });
  ok(ing.status === 200 && ing.json.pages === 2, 'admin: ingest 2 pages');
  let la = await req('GET', '/api/leads?per=200', { cookie: a.cookie });
  ok(la.json.total === 2, 'admin sees 2 leads');
  ok(la.json.items.find((l) => l.pageId === P(1))?.whatsapp?.[0] === '+8801711000001', 'WhatsApp taken from the ad link (wa.me)');

  // ---------- isolation ----------
  let lb = await req('GET', '/api/leads', { cookie: b.cookie });
  ok(lb.json.total === 0, "member does NOT see the admin's leads");
  const projA = (await req('GET', '/api/projects', { cookie: a.cookie })).json[0];
  ok((await req('GET', `/api/projects/${projA.id}/items`, { cookie: b.cookie })).status === 404, "member can't open the admin's project");
  ok((await req('GET', `/api/leads/${P(1)}`, { cookie: b.cookie })).status === 404, "member can't open the admin's lead");
  ok((await req('GET', '/api/admin/users', { cookie: b.cookie })).status === 403, 'member → /admin/users is 403');
  ok((await req('PUT', '/api/settings', { cookie: b.cookie, body: { worker: { dailyLimit: 9999 } } })).status === 403, "member can't change worker settings");
  ok((await req('GET', '/api/leads?kw[$ne]=x', { cookie: b.cookie })).json.total === 0, 'query operator injection (kw[$ne]) finds nothing');

  // ---------- member search + quota ----------
  const job = await req('POST', '/api/jobs', { cookie: b.cookie, body: { keywords: `e2e b ${tag}`, country: 'BD' } });
  ok(job.status === 200, 'member queues a search');
  ok((await req('POST', '/api/jobs', { cookie: b.cookie, body: { keywords: 'x1\nx2', country: 'BD' } })).status === 429, 'daily search limit (2) enforced');
  // deleting a search must not give the search back
  const extra = await req('POST', '/api/jobs', { cookie: b.cookie, body: { keywords: `e2e c ${tag}`, country: 'BD' } });
  ok(extra.status === 200, 'member uses the 2nd search');
  const cJob = await col('jobs').findOne({ workspaceId: B.workspaceId, keyword: `e2e c ${tag}` });
  await req('DELETE', `/api/jobs/${cJob._id}`, { cookie: b.cookie });
  ok((await req('POST', '/api/jobs', { cookie: b.cookie, body: { keywords: 'x3', country: 'BD' } })).status === 429, 'deleting a search does not reset the daily limit');
  ok((await req('GET', '/api/jobs', { cookie: a.cookie })).json.every((j) => !j.keyword.startsWith('e2e b')), "admin's search list doesn't show the member's search");

  // ---------- Paste links → Upload file: team accounts and the admin only; files bigger than the usual 1 MB ----------
  ok((await req('POST', '/api/links/drip/preview', { cookie: b.cookie, body: { text: 'facebook.com/e2eshop1', kind: 'txt' } })).status === 403, 'a customer cannot upload a file of links');
  ok((await req('GET', '/api/links/drips', { cookie: b.cookie })).json.allowed === false, 'a customer sees no upload button');
  ok((await req('GET', '/api/links/drips', { cookie: a.cookie })).json.allowed === true, 'the admin can upload');
  const dpv = await req('POST', '/api/links/drip/preview', { cookie: a.cookie, body: { text: 'name,link\nShop,https://www.facebook.com/e2eshop1\nDhaka,01711\nx,https://www.facebook.com/e2eshop1', kind: 'csv' } });
  ok(dpv.status === 200 && dpv.json.valid === 1 && dpv.json.duplicates === 1 && dpv.json.noLink === 2, 'CSV preview: only the Facebook links');
  const bigFile = Array.from({ length: 30000 }, (_, i) => `https://www.facebook.com/e2ebig${i}`).join('\n');
  const bpv = await req('POST', '/api/links/drip/preview', { cookie: a.cookie, body: { text: bigFile, kind: 'txt' } });
  ok(bpv.status === 200 && bpv.json.valid === 30000, 'a 1+ MB file (30,000 links) is accepted');

  // ---------- Home: the newest projects and how many there are (not the whole list) ----------
  const rec = await req('GET', '/api/projects/recent?limit=2', { cookie: a.cookie });
  const all = await req('GET', '/api/projects', { cookie: a.cookie });
  ok(rec.status === 200 && rec.json.total === all.json.length && rec.json.projects.length === Math.min(2, all.json.length), '/projects/recent: the total and the newest 2');
  ok(!rec.json.projects.length || typeof rec.json.projects[0].leads === 'number', '/projects/recent: with their numbers');

  // ---------- "Pages read today": the admin sees the team's and the customers' pages apart, with the time taken ----------
  const aPlan = (await col('workspaces').findOne({ _id: A.workspaceId }))?.plan;
  await col('workspaces').updateOne({ _id: A.workspaceId }, { $set: { plan: 'internal' } });
  // the same keyword searched twice: 50 min ago (ads until 45 min ago, its page read 40 min ago) and
  // 20 min ago (ads until 15 min ago, its page read 10 min ago)
  const ago = (m) => new Date(Date.now() - m * 60e3);
  const statJobs = await col('jobs').insertMany([
    { workspaceId: B.workspaceId, keyword: `e2e stat ${tag}`, country: 'BD', pageIds: [P(8)], phase: 'collected', createdAt: ago(50), startedAt: ago(50), collectedAt: ago(45), captured: 5 },
    { workspaceId: B.workspaceId, keyword: `e2e stat ${tag}`, country: 'BD', pageIds: [P(9)], phase: 'collected', createdAt: ago(20), startedAt: ago(20), collectedAt: ago(15), captured: 7 },
  ]);
  await col('pages').insertMany([
    { pageId: P(8), pageName: 'Cust shop 8', lastAttemptAt: ago(40), scrapeStatus: 'done', emails: [] },
    { pageId: P(9), pageName: 'Cust shop 9', lastAttemptAt: ago(10), scrapeStatus: 'done', phones: ['+8801700000009'] },
  ]);
  // the admin's own search from just now, no page read for it yet — it must still be listed, on top
  const fresh = await col('jobs').insertOne({ workspaceId: A.workspaceId, keyword: `e2e fresh ${tag}`, country: 'BD', pageIds: [], phase: 'collecting', createdAt: new Date(), startedAt: new Date() });
  const teamT = (await req('GET', '/api/stats/today?who=admin', { cookie: a.cookie })).json;
  const custT = (await req('GET', '/api/stats/today?who=customers', { cookie: a.cookie })).json;
  ok(teamT.who === 'admin' && custT.who === 'customers', 'stats/today: the admin picks Admin (own account) or Customers (everyone else)');
  ok(custT.sides.customers.pages >= 1 && teamT.keywords.every((k) => k.keyword !== `e2e stat ${tag}`), "a customer's pages are not in the admin's list");
  ok(teamT.keywords[0]?.keyword === `e2e fresh ${tag}` && teamT.keywords[0].pages === 0 && teamT.keywords[0].running, "the admin's newest search is on top, even with no page read yet");
  await col('jobs').deleteOne({ _id: fresh.insertedId });
  const cRow = custT.keywords.find((k) => k.keyword === `e2e stat ${tag}`);
  ok(cRow && cRow.pages === 2 && cRow.contacts === 1 && cRow.account && cRow.account !== '—', "the customers' list shows the keyword with its account");
  const near = (v, s) => v != null && Math.abs(v - s) <= 10;
  ok(cRow && cRow.searches === 2 && cRow.ads === 12 && !cRow.running, 'both searches of the keyword count (12 ads)');
  ok(cRow && near(cRow.collectSec, 35 * 60) && near(cRow.readSec, 30 * 60) && near(cRow.totalSec, 40 * 60), 'time: Ad Library 35 min, Reading 30 min, Total 40 min (first start → last page)');
  ok(cRow && cRow.totalSec >= cRow.readSec && cRow.totalSec >= cRow.collectSec, 'Total is never shorter than either part');
  ok(cRow && cRow.newPages === 2, 'both pages were read after the search started → 2 new');
  // a page read 3 h ago for another keyword, now also found by a search that started 5 min ago: no time for it
  const known = await col('jobs').insertOne({ workspaceId: B.workspaceId, keyword: `e2e known ${tag}`, country: 'BD', pageIds: [P(7)], phase: 'collecting', createdAt: ago(5), startedAt: ago(5) });
  await col('pages').insertOne({ pageId: P(7), pageName: 'Known shop', lastAttemptAt: ago(Math.min(180, (Date.now() - new Date().setHours(0, 0, 0, 0)) / 60e3 - 1)), scrapeStatus: 'done' });
  const kRow = (await req('GET', '/api/stats/today?who=customers', { cookie: a.cookie })).json.keywords.find((k) => k.keyword === `e2e known ${tag}`);
  ok(kRow && kRow.newPages === 0 && kRow.readSec === null && near(kRow.totalSec, 5 * 60) && kRow.running, 'a page read before the search started adds no time: Total 5 min, not 3 h');
  await col('jobs').deleteOne({ _id: known.insertedId });
  await col('pages').deleteOne({ pageId: P(7) });
  // an older search whose start time was reset by a retry (2 min ago), though its page was read 25 min ago
  const reset = await col('jobs').insertOne({ workspaceId: B.workspaceId, keyword: `e2e reset ${tag}`, country: 'BD', pageIds: [P(6), P(5)], phase: 'collected', createdAt: ago(30), startedAt: ago(2), collectedAt: ago(1), captured: 4 });
  await col('pages').insertOne({ pageId: P(6), pageName: 'Reset shop', lastAttemptAt: ago(25), scrapeStatus: 'done', phones: ['+8801700000006'] });
  const rRow = (await req('GET', '/api/stats/today?who=customers', { cookie: a.cookie })).json.keywords.find((k) => k.keyword === `e2e reset ${tag}`);
  ok(rRow && near(rRow.totalSec, 24 * 60) && rRow.newPages === 1 && rRow.found === 2, 'a reset start time is taken back to its first page read: Total 24 min (25 min ago → ads done 1 min ago), not 1 min; 2 pages found, 1 read new');
  await col('jobs').deleteOne({ _id: reset.insertedId });
  await col('pages').deleteOne({ pageId: P(6) });
  ok(!(await req('GET', '/api/stats/today', { cookie: b.cookie })).json.sides, 'a customer sees only their own pages (no team/customer split)');
  await col('pages').deleteMany({ pageId: { $in: [P(8), P(9)] } });
  await col('jobs').deleteMany({ _id: { $in: Object.values(statJobs.insertedIds) } });
  await col('workspaces').updateOne({ _id: A.workspaceId }, aPlan === undefined ? { $unset: { plan: '' } } : { $set: { plan: aPlan } });

  // ---------- worker ----------
  ok((await req('GET', '/api/worker/status')).status === 401, 'worker API without key → 401');
  // move other queued jobs out of the way is not needed: oldest first; ours may not be first on a busy server
  const bJob = await col('jobs').findOne({ workspaceId: B.workspaceId });
  await col('jobs').updateOne({ _id: bJob._id }, { $set: { phase: 'collecting', startedAt: new Date(), lastActivity: new Date() } });
  const adsRes = await worker('POST', '/ads', { jobId: String(bJob._id), ads: [ad(3, P(1)), ad(4, P(3))] });
  ok(adsRes.status === 200 && adsRes.json.pages === 2, 'worker sends ads for the member (P1 shared, P3 new)');
  await worker('POST', '/collect-done', { jobId: String(bJob._id), reason: 'done' });
  lb = await req('GET', '/api/leads', { cookie: b.cookie });
  ok(lb.json.total === 2, 'member now has 2 leads');
  ok((await col('pages').countDocuments({ pageId: P(1) })) === 1, 'shared page P1 stored once');

  // page result for P1 → both workspaces get it
  const result = {
    finalUrl: 'https://www.facebook.com/toyshop.com.bd/',
    pageName: 'Toy Shop BD',
    pageCategory: 'Toy shop',
    phones: ['01771-084424'],
    emails: ['fb@toyshop.com.bd'],
    links: ['https://www.instagram.com/toyshop_bd/', 'https://toyshop.com.bd/'],
    sections: { Page: 'Intro\nPage · Toy shop · Shopping centre · Games/toys\n01771-084424\n+880 1771-084424\nfb@toyshop.com.bd' },
    fullText: 'Intro\nPage · Toy shop · Shopping centre · Games/toys\n01771-084424\n+880 1771-084424\nfb@toyshop.com.bd',
  };
  // a page that never loaded (network / proxy error) goes back in the queue without using a retry
  await col('pages').updateOne({ pageId: P(1) }, { $set: { scrapeStatus: 'working', retries: 0 } });
  await worker('POST', '/net-error', { pageId: P(1), error: 'net::ERR_TUNNEL_CONNECTION_FAILED' });
  const afterNet = await col('pages').findOne({ pageId: P(1) });
  ok(afterNet.scrapeStatus === 'pending' && !afterNet.retries, 'network error → page back to pending, no retry used');

  const before = (await col('leads').findOne({ workspaceId: A.workspaceId, pageId: P(1) })).updatedAt;
  await col('pages').updateOne({ pageId: P(1) }, { $set: { scrapeStatus: 'working' } });
  ok((await worker('POST', '/result', { pageId: P(1), result })).status === 200, 'worker posts the page result');
  const p1a = (await req('GET', `/api/leads/${P(1)}`, { cookie: a.cookie })).json.lead;
  const p1b = (await req('GET', `/api/leads/${P(1)}`, { cookie: b.cookie })).json.lead;
  ok(new Date(p1a.updatedAt) > new Date(before), 'a read page marks the lead updated (Google Sheet sync sends it again)');
  const bAds = (await req('GET', `/api/leads/${P(1)}`, { cookie: b.cookie })).json.ads;
  ok(bAds.length > 0 && bAds.every((x) => x.keyword !== `e2e ${tag}` && !x.keywords), "member doesn't see the admin's search keyword on shared ads");
  ok(p1a.scrapeStatus === 'done' && p1b.scrapeStatus === 'done', 'one page read → done for BOTH workspaces');
  ok(p1a.emails?.[0] === 'fb@toyshop.com.bd' && p1b.phones?.[0] === '+8801771084424', 'email + phone copied to both');
  ok(p1a.instagram === 'https://www.instagram.com/toyshop_bd/', 'Instagram from the link');
  ok((p1a.whatsapp || []).includes('+8801771084424'), 'WhatsApp detected (+880 next to the local number)');

  // member's own correction survives the next scrape
  await req('PATCH', `/api/leads/${P(1)}`, { cookie: b.cookie, body: { phones: '01999999999' } });
  await col('pages').updateOne({ pageId: P(1) }, { $set: { scrapeStatus: 'working' } });
  await worker('POST', '/result', { pageId: P(1), result: { ...result, phones: ['01888888888'] } });
  const p1b2 = (await req('GET', `/api/leads/${P(1)}`, { cookie: b.cookie })).json.lead;
  const p1a2 = (await req('GET', `/api/leads/${P(1)}`, { cookie: a.cookie })).json.lead;
  ok(p1b2.phones.length === 1 && p1b2.phones[0] === '+8801999999999', "member's hand-typed phone is NOT overwritten");
  ok(p1a2.phones.includes('+8801888888888'), "admin's copy (not edited) gets the new phone");
  ok((await req('PATCH', `/api/leads/${P(1)}`, { cookie: b.cookie, body: { website: 'javascript:alert(1)' } })).status === 400, 'javascript: link rejected');

  // ---------- stop ----------
  const stop = await req('POST', '/api/runner/stop', { cookie: b.cookie });
  ok(stop.status === 200, 'member presses Stop');
  ok((await col('pages').findOne({ pageId: P(3) })).scrapeStatus === 'stopped', 'page only the member wanted → stopped');
  ok((await col('pages').findOne({ pageId: P(2) })).scrapeStatus === 'pending', "admin's pending page is NOT stopped by the member");

  // ---------- batches: the keywords started together, and starting a stopped batch again ----------
  {
    const kws = [`e2e bt one ${tag}`, `e2e bt two ${tag}`, `e2e bt three ${tag}`];
    const made = await req('POST', '/api/jobs', { cookie: a.cookie, body: { keywords: kws, country: 'BD' } });
    ok(made.status === 200 && made.json.created === 3, 'three keywords started together');
    const batchJobs = await col('jobs').find({ workspaceId: A.workspaceId, keyword: { $in: kws } }).toArray();
    ok(new Set(batchJobs.map((j) => j.batchId)).size === 1 && batchJobs[0].batchId && batchJobs[0].batchAt, 'they share one batchId');
    let list = (await req('GET', '/api/jobs/batches', { cookie: a.cookie })).json;
    const nb = list.find((x) => x.id === batchJobs[0].batchId);
    ok(nb && nb.total === 3 && nb.ids.length === 3, 'the batch is listed with its 3 searches');
    ok(!(await req('GET', '/api/jobs/batches', { cookie: b.cookie })).json.some((x) => x.id === nb?.id), "a member doesn't see the admin's batches");
    await col('jobs').deleteMany({ _id: { $in: batchJobs.map((j) => j._id) } });

    // searches from before batches existed: grouped by the moment they were added (a few ms apart, same person)
    const t0 = Date.now() - 86400e3;
    const base = { workspaceId: A.workspaceId, userId: A._id, country: 'BD', pageIds: [], phase: 'stopped', stoppedAt: new Date() };
    const ins = async (d) => (await col('jobs').insertOne({ ...base, ...d })).insertedId;
    const busyKw = await ins({ keyword: `e2e lg busy ${tag}`, phase: 'queued', createdAt: new Date(t0 - 3600e3) });
    const srv = await ins({ keyword: `e2e lg server ${tag}`, createdAt: new Date(t0), collector: 'server', collectCursor: 'CURSOR1', adsSeen: 40, startedAt: new Date(t0) });
    const ext = await ins({ keyword: `e2e lg ext ${tag}`, createdAt: new Date(t0 + 1), collector: 'pc-1', adsSeen: 25, collectCursor: 'X', startedAt: new Date(t0) });
    const dup = await ins({ keyword: `E2E LG BUSY ${tag}`, createdAt: new Date(t0 + 2) }); // the same keyword is already waiting
    const done = await ins({ keyword: `e2e lg done ${tag}`, createdAt: new Date(t0 + 3), phase: 'collected', stoppedAt: undefined });
    const other = await ins({ keyword: `e2e lg later ${tag}`, createdAt: new Date(t0 + 60e3) }); // a minute later: another press
    list = (await req('GET', '/api/jobs/batches', { cookie: a.cookie })).json;
    const lg = list.find((x) => x.ids.includes(String(srv)));
    ok(lg && lg.total === 4 && lg.stopped === 3 && lg.done === 1 && !lg.ids.includes(String(other)), 'old searches added together form one batch (4), a later one is not in it');
    const rs = await req('POST', '/api/jobs/batches/restart', { cookie: a.cookie, body: { ids: lg.ids } });
    ok(rs.status === 200 && rs.json.searches === 2 && rs.json.skipped === 1, 'Start stopped again → 2 started, 1 skipped (its keyword is already waiting)');
    const [jS, jE, jD, jDone, jO] = await Promise.all([srv, ext, dup, done, other].map((id) => col('jobs').findOne({ _id: id })));
    ok(['queued', 'collecting'].includes(jS.phase) && jS.collectCursor === 'CURSOR1' && jS.adsSeen === 40 && jS.startedAt && !jS.stoppedAt, 'a server search continues where it stopped (place + ads + start time kept)');
    ok(['queued', 'collecting'].includes(jE.phase) && !jE.collectCursor && jE.adsSeen === 0 && !jE.startedAt, "an extension's search starts again from the top");
    ok(jD.phase === 'stopped' && jDone.phase === 'collected' && jO.phase === 'stopped', 'the skipped one, the done one and the other batch are left alone');
    ok(jS.batchId && [jE, jD, jDone].every((j) => j.batchId === jS.batchId) && !jO.batchId, 'the old group now has one batchId, so it stays together after the restart');
    list = (await req('GET', '/api/jobs/batches', { cookie: a.cookie })).json;
    ok(list.find((x) => x.id === jS.batchId)?.total === 4, 'still one batch of 4 after the restart');
    ok((await req('POST', '/api/jobs/batches/restart', { cookie: b.cookie, body: { ids: lg.ids } })).json.searches === 0, "a member can't start the admin's searches");
    await col('jobs').deleteMany({ _id: { $in: [busyKw, srv, ext, dup, done, other] } });
  }

  // ---------- getting started: the welcome tour and the checklist (onboarding.js) ----------
  {
    const C = await createUser({ email: `e2e-c-${tag}@test.local`, name: 'E2E Newbie', password: pw, role: 'member' });
    created.push(C);
    const c = await login(C.email, pw);
    let o = (await req('GET', '/api/onboarding', { cookie: c.cookie })).json;
    ok(o.showTour === true && o.showChecklist === true, 'a new account: the welcome tour opens and the checklist shows');
    ok(o.steps.map((s) => s.key).join(',') === 'signup,email,extension,search,leads,export', 'a customer gets 6 steps (with the extension)');
    ok(o.steps[0].done && !o.steps.find((s) => s.key === 'search').done && o.done === 2, 'signed up + email done, no search yet');
    o = (await req('POST', '/api/onboarding', { cookie: c.cookie, body: { action: 'tour-step', step: 3 } })).json;
    ok(o.tour.step === 3 && o.tour.startedAt && o.showTour === true, 'tour: step 3 read is recorded');
    o = (await req('POST', '/api/onboarding', { cookie: c.cookie, body: { action: 'tour-step', step: 2 } })).json;
    ok(o.tour.step === 3, 'going back does not lower the furthest step read');
    o = (await req('POST', '/api/onboarding', { cookie: c.cookie, body: { action: 'tour-skip' } })).json;
    ok(o.showTour === false && o.tour.skippedAt, 'closing the tour: it does not open again');
    ok((await req('POST', '/api/onboarding', { cookie: c.cookie, body: { action: 'nope' } })).status === 400, 'unknown action → 400');
    await fetch(`${BASE}/api/export.csv`, { headers: { cookie: c.cookie } }).then((r) => r.text());
    o = (await req('GET', '/api/onboarding', { cookie: c.cookie })).json;
    ok(o.steps.find((s) => s.key === 'export').done, 'a CSV export ticks "Exported leads"');
    o = (await req('POST', '/api/onboarding', { cookie: c.cookie, body: { action: 'hide-checklist' } })).json;
    ok(o.showChecklist === false, 'the checklist can be hidden');
    // the member who already searched: no tour; the admin (team): no tour, no extension step
    const ob = (await req('GET', '/api/onboarding', { cookie: b.cookie })).json;
    ok(ob.showTour === false && ob.steps.find((s) => s.key === 'search').done, 'an account that already searched: no tour');
    const oa = (await req('GET', '/api/onboarding', { cookie: a.cookie })).json;
    ok(oa.showTour === false && oa.showChecklist === false && !oa.steps.some((s) => s.key === 'extension'), 'the admin: no tour, no checklist, no extension step');
    // the admin sees it: in the customer list and on the account page
    const row = (await req('GET', '/api/admin/users', { cookie: a.cookie })).json.find((u) => u.email === C.email);
    ok(row?.onboarding?.done === 3 && row.onboarding.total === 6 && row.onboarding.tour.skippedAt && row.onboarding.tour.step === 3, 'admin customer list: 3/6 and "closed the tour at step 3"');
    const acc = (await req('GET', `/api/admin/accounts/${C.workspaceId}`, { cookie: a.cookie })).json;
    ok(acc.onboarding?.steps?.length === 6 && acc.onboarding.steps.find((s) => s.key === 'export').at, 'admin account page: the steps with their times');
    ok((await req('GET', `/api/admin/accounts/${C.workspaceId}`, { cookie: b.cookie })).status === 403, "a member can't see another account's progress");
  }

  // ---------- CSV ----------
  const csv = await fetch(`${BASE}/api/export.csv`, { headers: { cookie: a.cookie } }).then((r) => r.text());
  ok(csv.includes(`"'=HYPERLINK`) && !csv.includes('",=HYPERLINK') && !csv.includes(',"=HYPERLINK'), 'CSV: formula text is neutralised');

  // ---------- sheets: clearing cells must not delete, deleting a row must ----------
  const items = (await req('GET', `/api/projects/${projA.id}/items`, { cookie: a.cookie })).json.items;
  const leadsFolder = items.find((i) => i.name === 'Leads');
  const sheetItem = (await req('GET', `/api/projects/${projA.id}/items?parent=${leadsFolder.id}`, { cookie: a.cookie })).json.items.find((i) => i.name === 'All Leads');
  const sv = (await req('GET', `/api/sheets/${sheetItem.id}`, { cookie: a.cookie })).json;
  const live = sv.sheets[0];
  let ver = sv.version;
  const save = async (sheet, version = ver) => {
    const r = await req('PUT', `/api/sheets/${sheetItem.id}`, { cookie: a.cookie, body: { sheets: [sheet], version } });
    if (r.json.version) ver = r.json.version;
    return r;
  };
  const rows = [...new Set(live.celldata.filter((x) => x.r > 0).map((x) => x.r))].sort((x, y) => x - y);
  ok(rows.length === 2, 'live sheet has 2 rows');
  // clear the FIRST row's cells (like select + Delete key)
  const cleared = { ...live, celldata: live.celldata.filter((x) => x.r !== rows[0]) };
  let put = await save(cleared);
  ok(put.status === 200 && put.json.deleted === 0, 'clearing cells of a row → nothing deleted');
  ok((await req('GET', '/api/leads', { cookie: a.cookie })).json.total === 2, 'admin still has 2 leads');
  // restore, then really delete the first row (rows below move up)
  await save(live);
  const shifted = { ...live, celldata: live.celldata.filter((x) => x.r !== rows[0]).map((x) => (x.r > rows[0] ? { ...x, r: x.r - 1 } : x)) };
  // the same delete from an OLDER copy of the sheet (new rows were merged in meanwhile) must delete nothing
  put = await save(shifted, ver - 1);
  ok(put.status === 200 && put.json.deleted === 0 && put.json.stale === true, 'save from an older copy → nothing deleted');
  ok((await req('GET', '/api/leads', { cookie: a.cookie })).json.total === 2, 'admin still has 2 leads after the stale save');
  await save(live);
  put = await save(shifted);
  ok(put.json.deleted === 1, 'deleting a row → that lead deleted');
  ok((await req('GET', '/api/leads', { cookie: a.cookie })).json.total === 1, 'admin now has 1 lead');
  ok((await req('GET', '/api/leads', { cookie: b.cookie })).json.total === 2, "member's leads untouched by the admin's delete");

  // ---------- CSRF / SSRF / sheet URL ----------
  ok((await req('POST', '/api/runner/stop', { cookie: a.cookie, headers: { origin: 'https://evil.example' } })).status === 403, 'cross-site POST blocked (Origin check)');
  ok(isPrivateIp('172.18.0.5') && isPrivateIp('169.254.169.254') && isPrivateIp('::1') && !isPrivateIp('8.8.8.8'), 'private IP detection');
  ok((await websiteContacts('http://mongodb:27017')).emails.length === 0, 'website crawler refuses an internal host');
  ok((await req('PUT', '/api/settings', { cookie: b.cookie, body: { workspace: { sheetUrl: 'http://mongodb:27017/' } } })).status === 400, 'Sheet URL must be script.google.com');
  // the big sheet body is only read after the login check (a broken body without login → 401, not a parse error)
  const anonSheet = await fetch(`${BASE}/api/sheets/000000000000000000000000`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{not json' + ' '.repeat(2_000_000) });
  ok(anonSheet.status === 401, 'sheet save without login is refused before the body is read');

  // ---------- AI Connect (MCP): paid plans only, own data only, OAuth with PKCE ----------
  {
    const rpc = (token, method, params = {}, id = 1) => req('POST', '/mcp', { body: { jsonrpc: '2.0', id, method, params }, headers: token ? { authorization: `Bearer ${token}` } : {} });
    const tool = async (token, name, args = {}) => (await rpc(token, 'tools/call', { name, arguments: args })).json.result;
    const noAuth = await req('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} } });
    ok(noAuth.status === 401, 'MCP without a token → 401');
    const wwwAuth = (await fetch(`${BASE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).headers.get('www-authenticate') || '';
    ok(/resource_metadata=".*\/\.well-known\/oauth-protected-resource/.test(wwwAuth), 'MCP 401 points to the OAuth discovery');
    const meta = (await req('GET', '/.well-known/oauth-authorization-server')).json;
    ok(meta.token_endpoint?.endsWith('/oauth/token') && meta.code_challenge_methods_supported?.includes('S256'), 'OAuth server metadata with PKCE');
    ok((await req('GET', '/.well-known/oauth-protected-resource/mcp')).json.resource?.endsWith('/mcp'), 'protected resource metadata');
    ok((await rpc('fblf_not-a-real-key-000000000000', 'tools/list')).status === 401, 'a made-up key → 401');

    const wsB = await col('workspaces').findOne({ _id: B.workspaceId });
    await col('workspaces').updateOne({ _id: B.workspaceId }, { $set: { plan: 'free' }, $unset: { periodEnd: '' } });
    ok((await req('GET', '/api/ai', { cookie: b.cookie })).json.allowed === false, 'free trial: AI Connect locked');
    ok((await req('POST', '/api/ai/keys', { cookie: b.cookie, body: { label: 'x' } })).status === 402, 'free trial: no API key');
    await col('plans').updateOne({ _id: 'free' }, { $set: { 'perks.aiConnect': true } });
    ok((await req('GET', '/api/ai', { cookie: b.cookie })).json.allowed === false, 'free trial stays locked even if ticked');
    await col('plans').updateOne({ _id: 'free' }, { $unset: { 'perks.aiConnect': '' } });

    await col('workspaces').updateOne({ _id: B.workspaceId }, { $set: { plan: 'pro', periodEnd: new Date(Date.now() + 86400e3) } });
    ok((await req('GET', '/api/ai', { cookie: b.cookie })).json.allowed === true, 'Pro: AI Connect open');
    const mk = await req('POST', '/api/ai/keys', { cookie: b.cookie, body: { label: 'e2e' } });
    const key = mk.json.key;
    ok(mk.status === 200 && /^fblf_/.test(key), 'Pro: API key made (shown once)');
    const init = await rpc(key, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } });
    ok(init.json.result?.protocolVersion === '2025-06-18' && init.json.result?.capabilities?.tools, 'MCP initialize');
    ok((await req('POST', '/mcp', { body: { jsonrpc: '2.0', method: 'notifications/initialized' }, headers: { authorization: `Bearer ${key}` } })).status === 202, 'MCP notification → 202');
    const names = ((await rpc(key, 'tools/list')).json.result?.tools || []).map((t) => t.name);
    ok(['account_overview', 'search_leads', 'get_lead', 'count_leads', 'ad_insights', 'list_projects', 'list_searches', 'list_keywords'].every((n) => names.includes(n)), 'MCP tools listed');
    const bLeads = (await req('GET', '/api/leads', { cookie: b.cookie })).json.items;
    const over = await tool(key, 'account_overview');
    ok(!over.isError && over.structuredContent.leads.total === bLeads.length, "account_overview: only this account's leads");
    const found = await tool(key, 'search_leads', { per_page: 50 });
    ok(found.structuredContent.total === bLeads.length && found.structuredContent.leads.every((l) => bLeads.some((x) => x.pageId === l.page_id)), 'search_leads: own leads only');
    ok((await tool(key, 'get_lead', { page_id: bLeads[0].pageId })).structuredContent?.page_id === bLeads[0].pageId, 'get_lead: own lead');
    const aOnly = (await req('GET', '/api/leads', { cookie: a.cookie })).json.items.map((l) => l.pageId).filter((id) => !bLeads.some((x) => x.pageId === id));
    if (aOnly.length) ok((await tool(key, 'get_lead', { page_id: aOnly[0] })).isError === true, "get_lead: another account's lead is not found");
    const byContact = await tool(key, 'count_leads', { group_by: 'contact' });
    ok(byContact.structuredContent.total === bLeads.length && byContact.structuredContent.groups.length === 5, 'count_leads by contact');
    ok(!(await tool(key, 'count_leads', { group_by: 'category' })).isError, 'count_leads by category');
    ok(!(await tool(key, 'ad_insights', {})).isError, 'ad_insights runs');
    ok((await tool(key, 'search_leads', { project_id: 'nope' })).isError === true, 'a bad project id is a clear error, not every lead');
    ok(Array.isArray((await tool(key, 'list_searches')).structuredContent.searches), 'list_searches');
    const prompts = (await rpc(key, 'prompts/list')).json.result?.prompts || [];
    ok(prompts.length >= 4, 'MCP prompts listed');
    ok((await rpc(key, 'prompts/get', { name: 'find_best_leads', arguments: {} })).json.error, 'prompt without its required argument → error');
    ok((await rpc(key, 'prompts/get', { name: 'find_best_leads', arguments: { what_i_sell: 'ads' } })).json.result?.messages?.length === 1, 'prompt text');

    // the daily limit of the plan
    const used = (await req('GET', '/api/ai', { cookie: b.cookie })).json.usage.today;
    ok(used >= 7, 'AI calls counted for today');
    await col('plans').updateOne({ _id: 'pro' }, { $set: { aiCallsPerDay: used + 1 } });
    ok(!(await tool(key, 'list_keywords')).isError, 'call within the daily limit');
    const over2 = await tool(key, 'list_keywords');
    ok(over2.isError === true && /AI calls for today/.test(over2.content[0].text), 'over the daily limit → clear message');
    await col('plans').updateOne({ _id: 'pro' }, { $unset: { aiCallsPerDay: '' } });

    // OAuth: the AI app registers, the user allows, the code becomes tokens (PKCE)
    const reg = await req('POST', '/oauth/register', { body: { client_name: 'E2E AI', redirect_uris: ['https://ai.example.test/callback'] } });
    ok(reg.status === 201 && reg.json.client_id, 'OAuth: client registers itself');
    ok((await req('POST', '/oauth/register', { body: { client_name: 'bad', redirect_uris: ['javascript:alert(1)'] } })).status === 400, 'OAuth: a javascript: return address is refused');
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const q = { client_id: reg.json.client_id, redirect_uri: 'https://ai.example.test/callback', response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 'st8' };
    const az = await fetch(`${BASE}/oauth/authorize?${new URLSearchParams(q)}`, { redirect: 'manual' });
    ok(az.status === 302 && (az.headers.get('location') || '').startsWith('/ai/authorize?'), 'OAuth: authorize → the Allow page');
    ok((await fetch(`${BASE}/oauth/authorize?${new URLSearchParams({ ...q, redirect_uri: 'https://evil.example/cb' })}`, { redirect: 'manual' })).status === 400, 'OAuth: another return address is refused');
    ok((await req('GET', `/api/ai/oauth/client?${new URLSearchParams(q)}`, { cookie: b.cookie })).json.name === 'E2E AI', 'Allow page knows the app');
    const ap = await req('POST', '/api/ai/oauth/approve', { cookie: b.cookie, body: q });
    const back = new URL(ap.json.redirect);
    ok(back.origin === 'https://ai.example.test' && back.searchParams.get('state') === 'st8' && back.searchParams.get('code'), 'Allow → code back to the app with its state');
    const tokenCall = async (o) => {
      const r = await fetch(`${BASE}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
      return { status: r.status, json: await r.json() };
    };
    const code = back.searchParams.get('code');
    ok((await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: q.redirect_uri, client_id: q.client_id, code_verifier: 'wrong' })).status === 400, 'OAuth: wrong PKCE verifier refused');
    const ap2 = await req('POST', '/api/ai/oauth/approve', { cookie: b.cookie, body: q });
    const code2 = new URL(ap2.json.redirect).searchParams.get('code');
    const tk = await tokenCall({ grant_type: 'authorization_code', code: code2, redirect_uri: q.redirect_uri, client_id: q.client_id, code_verifier: verifier });
    ok(tk.status === 200 && /^fbat_/.test(tk.json.access_token) && tk.json.refresh_token, 'OAuth: code + verifier → tokens');
    ok((await tokenCall({ grant_type: 'authorization_code', code: code2, redirect_uri: q.redirect_uri, client_id: q.client_id, code_verifier: verifier })).status === 400, 'OAuth: a code works only once');
    ok(!(await tool(tk.json.access_token, 'account_overview')).isError, 'MCP with the OAuth access token');
    const rf = await tokenCall({ grant_type: 'refresh_token', refresh_token: tk.json.refresh_token, client_id: q.client_id });
    ok(rf.status === 200 && rf.json.access_token !== tk.json.access_token, 'OAuth: refresh gives new tokens');
    ok((await tokenCall({ grant_type: 'refresh_token', refresh_token: tk.json.refresh_token, client_id: q.client_id })).status === 400, 'OAuth: an old refresh token is dead');
    const conns = (await req('GET', '/api/ai', { cookie: b.cookie })).json.connections;
    ok(conns.length === 1 && conns[0].name === 'E2E AI', 'connected app listed once (connecting again replaces it)');
    await req('DELETE', `/api/ai/connections/${conns[0].id}`, { cookie: b.cookie });
    ok((await rpc(rf.json.access_token, 'tools/list')).status === 401, 'disconnect → its tokens stop at once');

    // the plan ends → the key stays, but the tools say why they stopped
    await col('workspaces').updateOne({ _id: B.workspaceId }, { $set: { periodEnd: new Date(Date.now() - 1000) } });
    const locked = await tool(key, 'account_overview');
    ok(locked.isError === true && /not in this account's plan/.test(locked.content[0].text), 'plan ended → tools explain the upgrade');
    const kid = (await req('GET', '/api/ai', { cookie: b.cookie })).json.keys[0].id;
    await req('DELETE', `/api/ai/keys/${kid}`, { cookie: b.cookie });
    ok((await rpc(key, 'tools/list')).status === 401, 'removed key → 401');

    await col('workspaces').updateOne({ _id: B.workspaceId }, wsB.periodEnd ? { $set: { plan: wsB.plan, periodEnd: wsB.periodEnd } } : { $set: { plan: wsB.plan }, $unset: { periodEnd: '' } });
    await col('aiclients').deleteMany({ name: 'E2E AI' });
    await col('aiusage').deleteMany({ workspaceId: B.workspaceId });
  }

  // ---------- Market Map (admin): Pages placed on the map from their address ----------
  {
    const id = (n) => `e2e${tag}map${n}`;
    await col('pages').insertMany([
      { pageId: id(1), pageName: 'E2E Banani Shop', category: 'E2E Category', adCount: 7, address: 'House 3, Road 7, Banani, Dhaka, Bangladesh', phones: ['+8801700000001'], createdAt: new Date(), lastSeenAt: new Date() },
      { pageId: id(2), pageName: 'E2E Ctg Shop', category: 'E2E Category', adCount: 2, address: 'Chandanaish, Chittagong, Bangladesh', createdAt: new Date() },
      { pageId: id(3), pageName: 'E2E Abroad', category: 'E2E Category', adCount: 1, address: 'Houston, TX, United States', createdAt: new Date() },
    ]);
    await col('leads').insertOne({ workspaceId: B.workspaceId, pageId: id(1), pageName: 'E2E Banani Shop', createdAt: new Date() });
    ok((await req('GET', '/api/admin/market-map', { cookie: b.cookie })).status === 403, 'member → market map is 403');
    const r = await req('GET', '/api/admin/market-map?fresh=1', { cookie: a.cookie });
    ok(r.status === 200 && r.json.districts.length === 64 && r.json.divisions.length === 8, 'admin → market map with 64 districts');
    const placed = await col('pages').find({ pageId: { $in: [id(1), id(2), id(3)] } }).toArray();
    const geo = Object.fromEntries(placed.map((p) => [p.pageId, p.geo]));
    ok(['area', 'place'].includes(geo[id(1)]?.prec) && r.json.areas[geo[id(1)].area]?.en === 'Banani', 'Banani address → the Banani area');
    ok(r.json.districts[geo[id(2)]?.dist]?.en === 'Chittagong', 'Chandanaish address → Chittagong district');
    ok(geo[id(3)]?.none === true, 'a US address is not placed');
    const p = r.json.points;
    ok(p.lng.length === p.lat.length && p.lat.length === p.cat.length && p.cat.length === p.flags.length, 'point columns line up');
    const dhaka = r.json.districts.findIndex((d) => d.en === 'Dhaka');
    const d = await req('GET', `/api/admin/market-map/district/${dhaka}`, { cookie: a.cookie });
    const shop = d.json.pages?.find((x) => x.pageId === id(1));
    ok(d.status === 200 && shop?.area === 'Banani' && shop.phone && shop.users.length === 1, 'district detail lists the Page, its area, contact and who found it');
    const ws = r.json.workspaces.find((w) => w.id === String(B.workspaceId));
    const only = await req('GET', `/api/admin/market-map/district/${dhaka}?ws=${ws?.id}`, { cookie: a.cookie });
    ok(only.json.pages?.every((x) => x.users.length >= 1) && only.json.pages.some((x) => x.pageId === id(1)), 'district detail filtered to one user');
    ok((await req('GET', '/api/admin/market-map/district/99', { cookie: a.cookie })).status === 404, 'unknown district → 404');
    // the public map (map.specter.monster): a teaser without names for anyone; names for signed-in users; contacts masked
    await col('mapcache').deleteMany({ _id: 'public' });
    const teaser = await req('GET', '/api/map/teaser');
    const tj = JSON.stringify(teaser.json);
    ok(teaser.status === 200 && teaser.json.totals.businesses >= 2 && teaser.json.districts.length === 64, 'public teaser: counts and 64 districts');
    ok(!tj.includes('E2E Banani Shop') && !tj.includes('8801700000001'), 'public teaser has no names and no phone numbers');
    ok((await req('GET', '/api/map/data')).status === 401, 'map data needs a login');
    // names are for paid plans (the "mapNames" perk); the team (admin, unlimited) sees them, a free account doesn't
    const full = await req('GET', '/api/map/data', { cookie: a.cookie });
    const at = full.json.points?.name.indexOf('E2E Banani Shop');
    ok(full.status === 200 && at >= 0 && !full.json.locked && !JSON.stringify(full.json).includes('8801700000001'), 'map data (paid / team): names, no phone numbers');
    const md = await req('GET', '/api/map/data', { cookie: b.cookie });
    ok(md.status === 200 && md.json.locked === true && !JSON.stringify(md.json).includes('E2E Banani Shop') && md.json.points.name[at]?.startsWith('E'), 'map data (free plan): every name masked');
    const biz = await req('GET', `/api/map/business/${at}`, { cookie: b.cookie });
    ok(biz.status === 200 && biz.json.locked && biz.json.phone === '+880 17•• ••• •••' && !JSON.stringify(biz.json).includes('Banani Shop') && !biz.json.adLibrary && !biz.json.slug, 'business card (free plan): no name, no page link, phone masked');
    const bizA = await req('GET', `/api/map/business/${at}`, { cookie: a.cookie });
    ok(bizA.json.name === 'E2E Banani Shop' && bizA.json.adLibrary.includes(id(1)) && bizA.json.locked === false && bizA.json.phone.includes('1700000001') && bizA.json.phones.length >= 1, 'business card (paid / team): name, Meta link and the real phone');
    ok((await req('POST', '/api/map/remove', { body: { pageUrl: 'nope', email: 'x' } })).status === 400, 'remove request checks its fields');
    // "Is your business on the map?": search, its own page, its shareable card (anyone; public facts only)
    ok((await req('GET', '/api/map/search?q=e2e banani')).json.results.length === 0, 'search: part of a name finds nothing (no browsing names)');
    const found = await req('GET', '/api/map/search?q=E2E Banani Shop');
    const hit = found.json.results?.find((r) => r.name === 'E2E Banani Shop');
    ok(found.status === 200 && hit && hit.slug, 'search: the exact name finds the shop');
    ok((await req('GET', '/api/map/search?q=e2')).json.results.length === 0, 'search needs 3+ letters');
    const prof = await req('GET', `/api/map/b/${hit?.slug}`);
    ok(prof.status === 200 && prof.json.rankDistrict >= 1 && prof.json.adLibrary.includes(id(1)) && !JSON.stringify(prof.json).includes('8801700000001'), 'business page: rank and Ad Library link, no phone');
    const png = await fetch(`${BASE}/api/map/card/${hit?.slug}.png?size=square`);
    const bytes = Buffer.from(await png.arrayBuffer());
    ok(png.status === 200 && png.headers.get('content-type') === 'image/png' && bytes.slice(1, 4).toString() === 'PNG', 'Advertiser Card is a PNG');
    ok((await req('GET', '/api/map/b/no-such-business-zzzz')).status === 404, 'unknown business → 404');
    ok((await req('POST', '/api/map/waitlist', { body: { email: `e2e-${tag}@test.local`, country: 'India' } })).status === 200, 'country waitlist accepts an email');
    await col('mapwaitlist').deleteMany({ email: `e2e-${tag}@test.local` });

    // districts: their data, their poster, their own page (map host) — counts only, never a name
    const dj = await req('GET', '/api/map/district/dhaka');
    ok(dj.status === 200 && dj.json.pages >= 1 && dj.json.en === 'Dhaka' && dj.json.rank >= 1 && !JSON.stringify(dj.json).includes('Banani Shop'), 'district data: counts, no names');
    ok((await req('GET', '/api/map/district/atlantis')).status === 404, 'unknown district → 404');
    for (const q of ['size=square', 'size=story&district=dhaka']) {
      const pr = await fetch(`${BASE}/api/map/poster.png?${q}`);
      const pb = Buffer.from(await pr.arrayBuffer());
      ok(pr.status === 200 && pb.slice(1, 4).toString() === 'PNG', `poster (${q}) is a PNG`);
    }
    const onMap = (path) =>
      new Promise((resolve, reject) => {
        const u = new URL(BASE + path);
        http.get({ host: u.hostname, port: u.port, path: u.pathname, headers: { host: `map.localhost:${u.port}` } }, (r) => {
          let s = '';
          r.on('data', (c) => (s += c));
          r.on('end', () => resolve({ status: r.statusCode, text: s }));
        }).on('error', reject);
      });
    const dp = await onMap('/d/dhaka');
    ok(dp.status === 200 && dp.text.includes('businesses in Dhaka') && dp.text.includes('/api/map/poster.png?district=dhaka') && dp.text.includes('rel="canonical"'), 'district page: title, text and poster preview in the HTML');
    const sm = await onMap('/sitemap.xml');
    ok(sm.status === 200 && sm.text.includes('/d/dhaka') && !sm.text.includes('/b/'), 'map sitemap: district pages, no business pages');
    ok((await onMap('/robots.txt')).text.includes('Disallow: /b/'), 'map robots.txt keeps business pages out of search');
    ok((await onMap(`/b/${hit?.slug}`)).text.includes('noindex'), 'business page: noindex');

    // free credits: 20 on the first visit, +60 for one social post (+10 Facebook, +10 LinkedIn: not set up in tests);
    // "View details" = 1 credit, once per business, and opens everything (name and the real contacts)
    const me0 = await req('GET', '/api/map/me', { cookie: b.cookie });
    ok(me0.status === 200 && me0.json.credits === 20 && me0.json.bonus?.welcome.done && me0.json.bonus.total === 100 && me0.json.shareClaimed === false && !me0.json.names, 'map credits: 20 welcome credits on the first visit');
    ok(me0.json.bonus?.facebook.ready === false && me0.json.bonus.linkedin.credits === 10 && me0.json.bonus.post.credits === 60, 'map credits: the 4 ways to free credits are listed');
    ok((await req('GET', '/api/map/me', { cookie: b.cookie })).json.credits === 20, 'the welcome credits come only once');
    await col('workspaces').updateOne({ _id: B.workspaceId }, { $set: { mapCredits: 0 } });
    ok((await req('POST', `/api/map/reveal/${at}`, { cookie: b.cookie })).status === 402, 'reveal without credits → 402');
    ok((await req('POST', '/api/map/share-claim', { cookie: b.cookie, body: { url: 'https://example.com/post/123456' } })).status === 400, 'share claim: only a social media link');
    ok((await req('POST', '/api/map/share-claim', { cookie: b.cookie, body: { url: 'https://www.facebook.com/sharer/sharer.php?u=x' } })).status === 400, 'share claim: not the share dialog');
    const postUrl = `https://www.linkedin.com/posts/e2e-${tag}_activity-1234567890`;
    const sc = await req('POST', '/api/map/share-claim', { cookie: b.cookie, body: { url: postUrl } });
    ok(sc.status === 200 && sc.json.credits === 60, 'share claim (a LinkedIn post) → 60 credits');
    ok((await req('POST', '/api/map/share-claim', { cookie: b.cookie, body: { url: `${postUrl}9` } })).status === 409, 'share credits only once per account');
    const rv = await req('POST', `/api/map/reveal/${at}`, { cookie: b.cookie });
    ok(rv.status === 200 && rv.json.card.name === 'E2E Banani Shop' && rv.json.credits === 59 && rv.json.card.phone.includes('1700000001') && !rv.json.card.phone.includes('•'), 'reveal: name and the real phone for 1 credit');
    ok((await req('POST', `/api/map/reveal/${at}`, { cookie: b.cookie })).json.credits === 59, 'reveal the same business again: free');
    // connect Facebook / LinkedIn: closed until the app keys are set; a callback without a valid state goes back to the map
    ok((await req('POST', '/api/map/connect/facebook', { cookie: b.cookie })).status === 503, 'connect: not open without the app keys');
    ok((await req('POST', '/api/map/connect/myspace', { cookie: b.cookie })).status === 404, 'connect: unknown provider → 404');
    ok((await req('POST', '/api/map/connect/linkedin')).status === 401, 'connect needs a login');
    const cb = await fetch(`${BASE}/api/map/connect/facebook/callback?state=nope&code=x`, { redirect: 'manual' });
    ok(cb.status === 302 && /\/map\?connect=facebook&error=/.test(cb.headers.get('location') || ''), 'connect callback: a bad state goes back to the map with a message');

    // Continue with Google: a bad state goes back with a message; the app's one-time code logs in once, then is gone
    const gcb = await fetch(`${BASE}/api/map/google/callback?state=nope&code=x`, { redirect: 'manual' });
    ok(gcb.status === 302 && /\/map\?google=0&error=/.test(gcb.headers.get('location') || ''), 'google callback: a bad state goes back to the map with a message');
    const gstart = await fetch(`${BASE}/api/map/google?client=app`, { redirect: 'manual' });
    const gto = gstart.headers.get('location') || '';
    ok(gstart.status === 302 && (process.env.GOOGLE_CLIENT_ID ? gto.startsWith('https://accounts.google.com/') : gto.startsWith('bdadmap://google?error=')), 'google start: to Google (or, without keys, back to the app with a message)');
    ok((await req('POST', '/api/auth/google/app', { body: { code: 'nope' } })).status === 400, 'google app code: a wrong code → 400');
    const gcode = crypto.randomBytes(24).toString('base64url');
    await col('authtokens').insertOne({ _id: `google:${crypto.createHash('sha256').update(gcode).digest('hex')}`, userId: B._id, kind: 'googleapp', expiresAt: new Date(Date.now() + 60e3) });
    const gl = await req('POST', '/api/auth/google/app', { body: { code: gcode } });
    const gcookie = (gl.setCookie || '').split(';')[0];
    ok(gl.status === 200 && (await req('GET', '/api/auth/me', { cookie: gcookie })).json.user?.email === B.email, 'google app code: logs the app in');
    ok((await req('POST', '/api/auth/google/app', { body: { code: gcode } })).status === 400, 'google app code: works once');
    ok((await req('GET', `/api/map/business/${at}`, { cookie: b.cookie })).json.locked === false, 'a revealed business stays open');
    ok((await req('GET', '/api/map/me', { cookie: b.cookie })).json.revealed.some((r) => r.i === at && r.name === 'E2E Banani Shop'), 'map/me lists revealed businesses with names');
    ok((await req('POST', '/api/map/event', { cookie: b.cookie, body: { type: 'hack' } })).status === 400, 'unknown activity event → 400');
    ok((await req('POST', '/api/map/event', { cookie: b.cookie, body: { type: 'poster-download', data: { size: 'square' } } })).status === 200, 'activity event saved');

    // Admin → Map users: the list, one user's activity, credits, share check; members can't see it
    ok((await req('GET', '/api/admin/map-users/stats', { cookie: b.cookie })).status === 403, 'map users admin: members → 403');
    const ms = await req('GET', '/api/admin/map-users/stats', { cookie: a.cookie });
    ok(ms.status === 200 && ms.json.total >= 1 && ms.json.events.some((e) => e.type === 'reveal'), 'map users admin: stats with activity');
    const ml = await req('GET', `/api/admin/map-users?q=${encodeURIComponent(B.email)}`, { cookie: a.cookie });
    const mrow = ml.json.users?.find((u) => u.email === B.email);
    ok(ml.status === 200 && mrow && mrow.reveals === 1 && mrow.credits === 59 && mrow.share?.url === postUrl, 'map users admin: the user with credits, reveals and share');
    const mu = await req('GET', `/api/admin/map-users/${mrow?.id}`, { cookie: a.cookie });
    ok(mu.status === 200 && mu.json.events.some((e) => e.type === 'share-claim') && mu.json.revealed[0]?.name === 'E2E Banani Shop', 'map users admin: one user\'s activity and opened businesses');
    ok((await req('POST', `/api/admin/map-users/${mrow?.id}/map-credits`, { cookie: a.cookie, body: { delta: 5 } })).json.credits === 64, 'map users admin: add credits');
    ok((await req('POST', `/api/admin/map-users/${mrow?.id}/share-revoke`, { cookie: a.cookie })).json.credits === 4, 'map users admin: take back a share (its 60 credits)');
    // a post shared back when it gave 10: topped up to 60 once, on the next visit
    await col('workspaces').updateOne({ _id: B.workspaceId }, { $set: { mapShare: { url: `${postUrl}-old`, at: new Date() } } });
    ok((await req('GET', '/api/map/me', { cookie: b.cookie })).json.credits === 54, 'an old 10-credit post is topped up to 60');
    ok((await req('GET', '/api/map/me', { cookie: b.cookie })).json.credits === 54, 'the top-up happens once');
    ok((await req('GET', '/api/admin/map-users/site-stats', { cookie: a.cookie })).status === 200, 'map users admin: website analytics answers');
    await col('mapreveals').deleteMany({ workspaceId: B.workspaceId });
    await col('mapshares').deleteMany({ url: { $regex: `e2e-${tag}_` } });
    await col('mapevents').deleteMany({ userId: { $in: [A._id, B._id] } });
    await col('leads').deleteMany({ pageId: { $in: [id(1), id(2), id(3)] } });
  }

  // ---------- logout ----------
  await req('POST', '/api/auth/logout', { cookie: b.cookie });
  ok((await req('GET', '/api/stats', { cookie: b.cookie })).status === 401, 'after logout the old cookie is dead');

  // ---------- forgot password with a 6-digit code (map site + phone app) ----------
  ok((await req('POST', '/api/auth/forgot-code', { body: { email: 'not-an-email' } })).status === 400, 'forgot-code checks the email');
  ok((await req('POST', '/api/auth/forgot-code', { body: { email: `nobody-${tag}@test.local` } })).json.ok === true, 'forgot-code never tells whether an account exists');
  ok((await req('POST', '/api/auth/forgot-code', { body: { email: B.email } })).json.ok === true, 'forgot-code for a real account');
  const rt = await col('authtokens').findOne({ _id: `reset:${B._id}` });
  ok(rt && rt.hash && !JSON.stringify(rt).match(/"\d{6}"/), 'the reset code is stored only as a hash');
  // plant a known code (the real one went by email)
  await col('authtokens').updateOne({ _id: `reset:${B._id}` }, { $set: { hash: crypto.createHash('sha256').update(`${B._id}:reset:123456`).digest('hex') } });
  const newPw = `New-${crypto.randomBytes(6).toString('hex')}`;
  const wrong = await req('POST', '/api/auth/reset-code', { body: { email: B.email, code: '000000', password: newPw } });
  ok(wrong.status === 400 && /Wrong code/.test(wrong.json.error), 'a wrong reset code is refused');
  ok((await req('POST', '/api/auth/reset-code', { body: { email: B.email, code: '123456', password: 'short' } })).status === 400, 'reset-code checks the new password');
  const good = await req('POST', '/api/auth/reset-code', { body: { email: B.email, code: '123456', password: newPw } });
  ok(good.status === 200 && good.json.user?.email === B.email && (good.setCookie || '').includes('fblf_sid='), 'the right code sets the new password and logs in');
  ok((await login(B.email, pw)).status === 401 && (await login(B.email, newPw)).status === 200, 'old password dead, new password works');
  ok((await req('POST', '/api/auth/reset-code', { body: { email: B.email, code: '123456', password: newPw } })).status === 400, 'a reset code works only once');
} catch (e) {
  failed++;
  console.log('ERROR', e.stack);
} finally {
  // ---------- cleanup ----------
  for (const u of created) {
    await deleteWorkspaceData(u.workspaceId);
    await col('sessions').deleteMany({ userId: u._id });
    await col('aitokens').deleteMany({ userId: u._id });
    await col('aigrants').deleteMany({ userId: u._id });
    await col('users').deleteOne({ _id: u._id });
  }
  await col('pages').deleteMany({ pageId: { $regex: `^e2e${tag}` } });
  await col('ads').deleteMany({ adId: { $regex: `^e2e${tag}` } });
  await col('jobs').deleteMany({ workspaceId: { $in: created.map((u) => u.workspaceId) } });
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}
