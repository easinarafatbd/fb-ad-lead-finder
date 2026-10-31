// Ad Library test: sends Facebook the same requests the server collector sends (server/src/adlibCollector.js)
// and prints what goes out and what comes back. Run it with tools/adlib-test.sh — see that file.
//   node adlib-test.mjs "keyword" [COUNTRY]        PROXY=http://user:pass@host:port  (optional)
import { ProxyAgent, fetch } from 'undici';
import { mkdirSync, writeFileSync } from 'node:fs';

const keyword = process.argv[2] || 'real estate';
const country = (process.argv[3] || 'BD').toUpperCase();
const OUT = process.env.OUT_DIR || '/out';
const OUT_NAME = process.env.OUT_NAME || OUT; // the folder as the person running it sees it
const agent = process.env.PROXY ? new ProxyAgent(process.env.PROXY) : undefined;
mkdirSync(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAGE_HEADERS = {
  'user-agent': UA,
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
};
const DOC_ID = process.env.DOC_ID || '24922295957467452'; // AdLibrarySearchPaginationQuery

const line = (t = '') => console.log(t);
const head = (t) => line(`\n==================== ${t} ====================`);
const short = (s, n = 12) => (s ? `${String(s).slice(0, n)}… (${String(s).length} chars)` : '(none)');
const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
function keepCookies(res) {
  for (const c of res.headers.getSetCookie?.() || []) {
    const [pair] = c.split(';');
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}
function objectAt(text, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}
function searchVars(html) {
  for (let i = 0; (i = html.indexOf('"variables":{', i)) !== -1; i += 12) {
    const o = objectAt(html, i + 12);
    if (o && o.includes('"queryString"')) try { return JSON.parse(o); } catch { /* next */ }
  }
  return null;
}
/** Every ad in a Facebook answer, plus the "next page" cursor. */
function adsIn(o, out = { ads: new Map(), cursor: null, hasNext: false, count: null }) {
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { o.forEach((x) => adsIn(x, out)); return out; }
  const c = o.search_results_connection;
  if (c) {
    if (typeof c.count === 'number') out.count = c.count;
    if (c.page_info) { out.cursor = c.page_info.end_cursor; out.hasNext = Boolean(c.page_info.has_next_page); }
  }
  if (o.ad_archive_id && (o.page_id || o.snapshot)) {
    const s = o.snapshot || {};
    out.ads.set(String(o.ad_archive_id), {
      adId: String(o.ad_archive_id),
      page: o.page_name || s.page_name || '',
      pageId: String(o.page_id || s.page_id || ''),
      text: String(s.body?.text || s.cards?.[0]?.body || '').replace(/\s+/g, ' ').slice(0, 90),
      link: s.link_url || s.cards?.[0]?.link_url || '',
      started: o.start_date ? new Date(o.start_date * 1000).toISOString().slice(0, 10) : '',
    });
  }
  for (const k in o) if (o[k] && typeof o[k] === 'object') adsIn(o[k], out);
  return out;
}
const showAds = (ads, n = 5) => [...ads.values()].slice(0, n).forEach((a, i) => line(`  ${i + 1}. ${a.page} (page ${a.pageId}) · ad ${a.adId} · since ${a.started}\n     "${a.text}"${a.link ? `\n     link: ${a.link}` : ''}`));

const url =
  'https://www.facebook.com/ads/library/?active_status=active&ad_type=all' +
  `&country=${encodeURIComponent(country)}&is_targeted_country=false&media_type=all&q=${encodeURIComponent(keyword)}&search_type=keyword_unordered`;

line(`Keyword: "${keyword}"   Country: ${country}   Through: ${agent ? 'the proxy in PROXY' : 'this computer\'s own IP (no proxy)'}`);
line(`Files with the full answers go to: ${OUT_NAME}`);

// ---------- step 1: open the Ad Library page like Chrome does ----------
head('STEP 1  GET the Ad Library page');
line(`GET ${url}`);
line('Headers sent (the same as Chrome 131 on Windows):');
for (const [k, v] of Object.entries(PAGE_HEADERS)) line(`  ${k}: ${v}`);
let r = await fetch(url, { dispatcher: agent, headers: PAGE_HEADERS, redirect: 'manual', signal: AbortSignal.timeout(25000) });
keepCookies(r);
let html = await r.text();
line(`\nAnswer: HTTP ${r.status}, ${html.length.toLocaleString()} characters of HTML`);
line(`Cookies Facebook set: ${[...jar.keys()].join(', ') || '(none)'}`);
writeFileSync(`${OUT}/1-page.html`, html);
if (r.status >= 300 && r.status < 400) line(`Facebook redirected to: ${r.headers.get('location')}`);

// ---------- step 2: Facebook's "are you a browser?" check ----------
const challenge = html.match(/fetch\('(\/__rd_verify_[^']+)'/);
head('STEP 2  Facebook\'s browser check');
if (!challenge) {
  line('Facebook did not ask for the check this time.');
} else {
  const verify = new URL(challenge[1], url).href;
  line('Facebook answered with a small check page. A browser runs its JavaScript, which POSTs to:');
  line(`  POST ${verify.slice(0, 90)}…`);
  const vr = await fetch(verify, {
    method: 'POST', dispatcher: agent, redirect: 'manual', signal: AbortSignal.timeout(20000),
    headers: { ...PAGE_HEADERS, accept: '*/*', origin: 'https://www.facebook.com', referer: url, 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', cookie: cookieHeader() },
  });
  keepCookies(vr);
  await vr.text();
  line(`  → HTTP ${vr.status}; cookies now: ${[...jar.keys()].join(', ')}`);
  r = await fetch(url, { dispatcher: agent, redirect: 'manual', signal: AbortSignal.timeout(25000), headers: { ...PAGE_HEADERS, referer: url, 'sec-fetch-site': 'same-origin', cookie: cookieHeader() } });
  keepCookies(r);
  html = await r.text();
  writeFileSync(`${OUT}/1-page.html`, html);
  line(`Page opened again: HTTP ${r.status}, ${html.length.toLocaleString()} characters`);
}

// ---------- step 3: what the server takes out of the HTML ----------
head('STEP 3  Read the hidden values out of the HTML');
const datr = (html.match(/"_js_datr":\{"value":"([^"]+)"/) || [])[1];
if (datr) { jar.set('_js_datr', datr); jar.set('datr', datr); }
const lsd = (html.match(/\["LSD",\[\],\{"token":"([^"]+)"/) || [])[1];
const vars = searchVars(html);
line(`LSD token (Facebook's form key): ${short(lsd, 6)}`);
line(`datr cookie (browser id):        ${short(datr, 6)}`);
line(`Search settings found:           ${vars ? 'yes' : 'NO'}`);
if (vars) line(`  ${JSON.stringify({ queryString: vars.queryString, countries: vars.countries, activeStatus: vars.activeStatus, searchType: vars.searchType })}`);

const first = adsIn([...html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }));
line(`\nAds already inside the page: ${first.ads.size}   Facebook's total for this search: ${first.count ?? 'not given'}`);
showAds(first.ads, 3);
if (!lsd || !vars) {
  line('\nThe page has no token or search settings — Facebook did not give a normal page (blocked, login page or a changed format).');
  line(`Open ${OUT_NAME}/1-page.html to see what came back.`);
  process.exit(1);
}

// ---------- step 4: ask for the next 30 ads, like scrolling does ----------
head('STEP 4  POST the GraphQL request for the next ads');
const v = {};
for (const k of ['activeStatus', 'adType', 'bylines', 'collationToken', 'contentLanguages', 'countries', 'cursor', 'excludedIDs', 'first', 'isTargetedCountry', 'location', 'mediaType', 'multiCountryFilterMode', 'pageIDs', 'potentialReachInput', 'publisherPlatforms', 'queryString', 'regions', 'searchType', 'sessionID', 'sortData', 'source', 'startDate', 'v', 'viewAllPageID']) v[k] = vars[k] ?? null;
Object.assign(v, {
  cursor: first.cursor, first: 30,
  activeStatus: String(vars.activeStatus || 'active').toUpperCase(),
  adType: String(vars.adType || 'all').toUpperCase(),
  mediaType: String(vars.mediaType || 'all').toUpperCase(),
  searchType: String(vars.searchType || 'keyword_unordered').toUpperCase(),
  isTargetedCountry: Boolean(vars.isTargetedCountry),
});
const form = {
  av: '0', __user: '0', __a: '1', lsd,
  fb_api_caller_class: 'RelayModern',
  fb_api_req_friendly_name: 'AdLibrarySearchPaginationQuery',
  variables: JSON.stringify(v),
  server_timestamps: 'true',
  doc_id: DOC_ID,
};
line('POST https://www.facebook.com/api/graphql/');
line('Form fields sent:');
for (const [k, val] of Object.entries(form)) line(`  ${k} = ${k === 'lsd' ? short(val, 6) : k === 'variables' ? JSON.stringify({ queryString: v.queryString, countries: v.countries, first: v.first, cursor: short(v.cursor, 10) }) + '  (+ the other search settings)' : val}`);
const g = await fetch('https://www.facebook.com/api/graphql/', {
  method: 'POST', dispatcher: agent, body: new URLSearchParams(form), signal: AbortSignal.timeout(25000),
  headers: {
    'user-agent': UA, 'content-type': 'application/x-www-form-urlencoded', 'x-fb-lsd': lsd,
    'x-fb-friendly-name': 'AdLibrarySearchPaginationQuery', origin: 'https://www.facebook.com', referer: url,
    'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', cookie: cookieHeader(),
  },
});
const raw = await g.text();
writeFileSync(`${OUT}/2-graphql.json`, raw);
line(`\nAnswer: HTTP ${g.status}, ${raw.length.toLocaleString()} characters of JSON`);
line(`Beginning of the answer: ${raw.slice(0, 160).replace(/\s+/g, ' ')}…`);
const parts = raw.replace(/^for \(;;\);/, '').split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const next = adsIn(parts);
line(`\nAds in this answer: ${next.ads.size}   More pages after this: ${next.hasNext ? 'yes' : 'no'}`);
showAds(next.ads, 5);
if (!next.ads.size) {
  const err = (raw.match(/"(?:message|summary|errorSummary)":"([^"]{1,160})/) || [])[1];
  if (err) line(`Facebook's message: ${err}`);
}

head('DONE');
line(`Full answers saved: ${OUT_NAME}/1-page.html and ${OUT_NAME}/2-graphql.json`);
if (/Rate limit/i.test(raw)) line('Facebook limits this IP — run it again through a proxy: PROXY="http://user:pass@host:port" sh tools/adlib-test.sh …');
