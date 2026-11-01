// Load test: many customers at the same time, each with their own Chrome extension.
// Run it with scripts/test-load.sh: a test copy of the app on an empty database. Never against the real server.
// USERS=1000 sets how many customers, CONC=200 how many requests are in flight at once.
//
// What it checks, for every level:
//   1 every customer queues a search through the real API (credits, plan, daily limit)
//   2 every extension asks for work at the same moment → each gets ITS OWN search, never someone else's
//   3 every extension sends 30 ads → the pages land in the right account only
//   4 every dashboard opens at the same moment (/stats, /pipeline) → each sees only its own numbers
//   5 steady traffic: the extensions' 30-second check-ins for USERS customers, kept up for 20 s
//   6 the team's (admin) search is never given to a customer's extension
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { connect, col } from './src/db.js';
import { hashPassword } from './src/auth.js';

if (!/test/i.test(process.env.DB_NAME || '')) {
  console.error('Refusing to run: DB_NAME must contain "test". Use scripts/test-load.sh');
  process.exit(1);
}

// the load runs in its own container, so the test client doesn't take the server's CPU
const BASE = process.env.BASE || 'http://127.0.0.1:4000';
const N = Number(process.env.USERS || 1000);
const CONC = Number(process.env.CONC || 200);
const VER = '3.5.9';
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failed++;
};

/** Runs fn over items with at most `conc` at once. */
async function inPool(items, conc, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(conc, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k], k);
      }
    }),
  );
  return out;
}

async function call(method, path, { cookie, key, pc, body } = {}) {
  const t = performance.now();
  const headers = { ...(body ? { 'content-type': 'application/json' } : {}) };
  if (cookie) headers.cookie = cookie;
  if (key) Object.assign(headers, { 'x-api-key': key, 'x-ext-version': VER, ...(pc ? { 'x-ext-pc': pc } : {}) });
  try {
    const r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: r.status, json, ms: performance.now() - t };
  } catch (e) {
    return { status: 599, json: { error: e.message }, ms: performance.now() - t };
  }
}

function report(label, rs) {
  const ms = rs.map((r) => r.ms).sort((a, b) => a - b);
  const q = (p) => Math.round(ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] || 0);
  const errs = rs.filter((r) => r.status >= 400);
  console.log(`      ${label}: ${rs.length} requests · p50 ${q(0.5)} ms · p95 ${q(0.95)} ms · slowest ${q(1)} ms · errors ${errs.length}${errs.length ? ` (first: ${errs[0].status} ${JSON.stringify(errs[0].json).slice(0, 120)})` : ''}`);
  return { p50: q(0.5), p95: q(0.95), errs: errs.length };
}

await connect();
console.log(`\n== Load test: ${N} customers, ${CONC} requests at once`);
// the database notes every query slower than 30 ms — the slowest kinds are listed at the end
const { MongoClient } = await import('mongodb');
const raw = new MongoClient(process.env.MONGODB_URI);
await raw.connect();
const rawDb = raw.db(process.env.DB_NAME);
await rawDb.command({ profile: 1, slowms: 200 });

// ---------- seed: N paying customers, each with a login session and an extension key ----------
const t0 = Date.now();
const pwHash = await hashPassword(crypto.randomBytes(9).toString('hex'));
const periodEnd = new Date(Date.now() + 30 * 864e5);
const users = [];
const BATCH = 1000;
for (let start = 0; start < N; start += BATCH) {
  const ws = [];
  const us = [];
  const sessions = [];
  const keys = [];
  for (let i = start; i < Math.min(N, start + BATCH); i++) {
    const wsId = new ObjectId();
    const userId = new ObjectId();
    const token = crypto.randomBytes(24).toString('base64url');
    const key = `ext_${crypto.randomBytes(24).toString('base64url')}`;
    ws.push({ _id: wsId, name: `load ${i}`, plan: 'pro', planStatus: 'active', periodEnd, credits: 5000, limits: {}, settings: {}, ownerId: userId, createdAt: new Date() });
    us.push({ _id: userId, email: `load-${i}@test.local`, name: `Load ${i}`, role: 'member', passwordHash: pwHash, workspaceId: wsId, emailVerified: true, disabled: false, createdAt: new Date() });
    sessions.push({ _id: sha(token), userId, createdAt: new Date(), expiresAt: new Date(Date.now() + 864e5) });
    keys.push({ _id: sha(key), userId, workspaceId: wsId, label: 'load', createdAt: new Date(), lastUsed: null, hint: key.slice(-4) });
    users.push({ i, wsId, cookie: `fblf_sid=${token}`, key, pc: crypto.randomUUID(), keyword: `load kw ${i}` });
  }
  await col('workspaces').insertMany(ws);
  await col('users').insertMany(us);
  await col('sessions').insertMany(sessions);
  await col('extokens').insertMany(keys);
}
// an old history for every account, so the queries work on more than an empty table
const OLD = 20;
for (let start = 0; start < N; start += 200) {
  const jobs = [];
  const leads = [];
  for (const u of users.slice(start, start + 200)) {
    for (let k = 0; k < OLD; k++) {
      // like real old work: the search was announced, the page was read and paid for
      jobs.push({ workspaceId: u.wsId, keyword: `old ${k}`, country: 'BD', phase: 'collected', adsSeen: 30, pageIds: [], createdAt: new Date(Date.now() - 864e5 - k), collectedAt: new Date(Date.now() - 864e5), notifiedAt: new Date(Date.now() - 864e5) });
      leads.push({ workspaceId: u.wsId, pageId: `old-${u.i}-${k}`, status: 'New', keywords: [`old ${k}`], scrapeStatus: 'done', charged: true, chargedAt: new Date(Date.now() - 864e5), ledgered: true, phones: k % 2 ? ['+8801711000000'] : [], emails: [], createdAt: new Date(), updatedAt: new Date() });
    }
  }
  await col('jobs').insertMany(jobs);
  await col('leads').insertMany(leads);
}
// the team (admin) with a search waiting: it must never go to a customer's extension
const teamWs = new ObjectId();
await col('workspaces').insertOne({ _id: teamWs, name: 'team', plan: 'internal', planStatus: 'active', credits: 0, limits: {}, settings: {} });
await col('jobs').insertOne({ workspaceId: teamWs, keyword: 'TEAM-ONLY', country: 'BD', phase: 'queued', maxAds: 100, pageIds: [], createdAt: new Date(0) });
// the server collector is on (team searches → server); the server reader off (no Facebook in a test)
await col('settings').updateOne({ _id: 'main' }, { $set: { running: true, serverCollector: true, resiList: 'resi.invalid:80:u:p', serverReader: false, dailyLimit: 1e7 } }, { upsert: true });
console.log(`      seeded ${N} customers + ${N * OLD} old searches and leads in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

const results = {};
// ---------- 1 every customer queues a search ----------
let rs = await inPool(users, CONC, (u) => call('POST', '/api/jobs', { cookie: u.cookie, body: { keywords: u.keyword, country: 'BD', maxAds: 100 } }));
results.queue = report('1 queue a search (POST /api/jobs)', rs);
ok(rs.every((r) => r.status === 200 && r.json.created === 1), `1 all ${N} customers queued their search`);

// ---------- 2 every extension asks for work at the same moment ----------
rs = await inPool(users, CONC, (u) => call('GET', '/api/worker/next-collect', { key: u.key, pc: u.pc }));
results.next = report('2 extensions ask for work (next-collect)', rs);
const own = rs.filter((r, k) => r.json.job?.keyword === users[k].keyword).length;
ok(own === N, `2 every extension got its OWN search (${own}/${N})`);
ok(!rs.some((r) => r.json.job?.keyword === 'TEAM-ONLY'), "2 no customer's extension got the team's search");
ok(rs.every((r, k) => !r.json.job || r.json.job.keyword === users[k].keyword), '2 no extension got another customer\'s search');
rs.forEach((r, k) => (users[k].jobId = r.json.job?.id));

// ---------- 3 every extension sends 30 ads ----------
rs = await inPool(users, CONC, (u) =>
  call('POST', '/api/worker/ads', {
    key: u.key, pc: u.pc,
    body: { jobId: u.jobId, ads: Array.from({ length: 30 }, (_, a) => ({ adId: `ad-${u.i}-${a}`, pageId: `pg-${u.i}-${a % 10}`, pageName: `Shop ${u.i}-${a % 10}`, body: `Ad text ${a}`, linkUrl: '' })) },
  }),
);
results.ads = report('3 extensions send ads (30 each)', rs);
ok(rs.every((r) => r.status === 200), `3 all ${N} batches of ads accepted`);
// someone else's job id is refused
const steal = await call('POST', '/api/worker/ads', { key: users[0].key, pc: users[0].pc, body: { jobId: users[1].jobId, ads: [] } });
ok(steal.status === 404, "3 an extension can't send ads into another customer's search (404)");
const sample = users.filter((_, k) => k % Math.max(1, Math.floor(N / 50)) === 0);
let right = 0;
for (const u of sample) {
  const mine = await col('leads').countDocuments({ workspaceId: u.wsId, pageId: { $regex: `^pg-${u.i}-` } });
  const leaked = await col('leads').countDocuments({ workspaceId: { $ne: u.wsId }, pageId: { $regex: `^pg-${u.i}-` } });
  if (mine === 10 && leaked === 0) right++;
}
ok(right === sample.length, `3 pages landed in their own account only (checked ${sample.length} accounts: ${right} right)`);
rs = await inPool(users, CONC, (u) => call('POST', '/api/worker/collect-done', { key: u.key, pc: u.pc, body: { jobId: u.jobId, reason: 'done' } }));
ok(rs.every((r) => r.status === 200), '3 every search marked collected');

// ---------- 4 every dashboard opens at the same moment ----------
rs = await inPool(users, CONC, (u) => call('GET', '/api/stats', { cookie: u.cookie }));
results.stats = report('4 dashboards load (/api/stats)', rs);
ok(rs.every((r) => r.status === 200 && r.json.total === OLD + 10), `4 every dashboard shows its own ${OLD + 10} leads, nobody else's`);
rs = await inPool(users, CONC, (u) => call('GET', '/api/pipeline', { cookie: u.cookie }));
results.pipeline = report('4 dashboards load (/api/pipeline)', rs);
ok(rs.every((r) => r.status === 200 && r.json.server == null), '4 no customer sees the server / proxy details');
rs = await inPool(users, CONC, (u) => call('GET', '/api/jobs', { cookie: u.cookie }));
results.jobs = report('4 Searches page (/api/jobs)', rs);
ok(rs.every((r) => r.status === 200), '4 every Searches page loads');

// ---------- 5 steady traffic: every extension checks in every 30 s ----------
// one check-in = next-collect + status + next-scrape (what the extension asks each tick)
const need = (N * 3) / 30;
const DUR = 20e3;
const end = Date.now() + DUR;
const steady = [];
await Promise.all(
  Array.from({ length: Math.min(CONC, N) }, async (_, w) => {
    let k = w;
    while (Date.now() < end) {
      const u = users[k % N];
      k += CONC;
      for (const path of ['/api/worker/next-collect', '/api/worker/status', '/api/worker/next-scrape?slot=0']) steady.push(await call('GET', path, { key: u.key, pc: u.pc }));
    }
  }),
);
const rate = steady.length / (DUR / 1000);
results.steady = report(`5 steady check-ins for ${DUR / 1000} s`, steady);
console.log(`      the server answered ${Math.round(rate)} requests/s; ${N} extensions need ~${Math.round(need)}/s`);
ok(rate >= need, `5 the server keeps up with ${N} extensions' check-ins (${Math.round(rate)}/s ≥ ${Math.round(need)}/s)`);
ok(results.steady.errs === 0, '5 no errors under steady traffic');

// ---------- 6 the team's search ----------
const team = await col('jobs').findOne({ keyword: 'TEAM-ONLY' });
ok(team.phase === 'queued' || team.collector === 'server', "6 the team's search stayed with the server (never a customer's extension)");

// the speed bar:
//  - normal use (step 5): 95 of 100 answers within 1 s
//  - a rush (steps 1–4: CONC requests in the very same instant, e.g. everybody pressing Start together):
//    nobody gets an error and 95 of 100 are answered within 5 s
ok(results.steady.p95 < 1000, `speed: normal use p95 ${results.steady.p95} ms < 1000 ms`);
for (const [k, v] of Object.entries(results)) if (k !== 'steady') ok(v.p95 < 5000, `speed: rush ${k} p95 ${v.p95} ms < 5000 ms`);

const slow = await rawDb
  .collection('system.profile')
  .aggregate([
    { $group: { _id: { ns: '$ns', op: '$op', plan: '$planSummary', keys: { $objectToArray: { $ifNull: ['$command.filter', { $ifNull: ['$command.q', '$command.query'] }] } } }, n: { $sum: 1 }, ms: { $sum: '$millis' } } },
    { $sort: { ms: -1 } },
    { $limit: 8 },
  ])
  .toArray();
if (slow.length) {
  console.log('      slowest database work (queries over 30 ms):');
  for (const s of slow) console.log(`        ${String(s.ms).padStart(6)} ms in ${String(s.n).padStart(5)}×  ${s._id.ns.split('.').pop()} ${s._id.op} ${s._id.plan || ''} {${(s._id.keys || []).map((k) => k.k).join(',')}}`);
}
await raw.close();
console.log(failed ? `\n${failed} CHECK(S) FAILED at ${N} customers` : `\nALL CHECKS PASSED at ${N} customers`);
process.exit(failed ? 1 : 0);
