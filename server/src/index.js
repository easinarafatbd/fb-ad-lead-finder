// Server entry: `node src/index.js` (in Docker: see Dockerfile / docker-compose.yml).
//
// One process (default): it answers the web AND runs the background engine.
// WEB_PROCESSES=N (N ≥ 2): this process becomes the engine only, and starts N web processes that share the port.
// The background work then runs exactly once, and the web can use N CPU cores (roles.js).
import { fillGeo } from './geo/marketMap.js';
import cluster from 'node:cluster';
import { createApp } from './app.js';
import { col, connect, log } from './db.js';
import { setRole } from './roles.js';
import { autoSyncAll } from './sheets.js';
import { kickServerReader } from './serverReader.js';
import { fillPastVersions, kickAdlibCollector, resetServerCollects } from './adlibCollector.js';
import { adCheckHousekeeping, backfillAdStatus, ensureAdCheckIndexes, kickAdChecks, resetAdChecks } from './adCheck.js';
import { janitor, resetServerClaims } from './pageQueue.js';
import { closeStaleCollects } from './worker.js';
import { fillSearchText } from './leads.js';
import { fillUrlKeys } from './linkImport.js';
import { notifyFinishedSearches } from './notify.js';
import { refreshCommentStats } from './commentRoutes.js';
import { chargeReadPages, ensurePlans, expirePlans, migrateBilling } from './billing.js';
import { publishEngineLive } from './engineLive.js';
import { tickLinkDrips } from './linkDrip.js';
import { ensureGoogleAdsIndexes, kickGoogleAds, resetGoogleAds } from './googleAds.js';

const PORT = Number(process.env.PORT) || 4000;
const WEB_PROCESSES = Math.min(16, Math.max(0, Math.floor(Number(process.env.WEB_PROCESSES) || 0)));
for (const k of ['MONGODB_URI', 'WORKER_KEY']) {
  if (!process.env[k]) {
    console.error(`${k} is not set (see .env.example)`);
    process.exit(1);
  }
}

function startWeb(label = '') {
  createApp().listen(PORT, () => console.log(`FB Ad Lead Finder${label}: http://localhost:${PORT}  (TZ=${process.env.TZ || 'system'})`));
}

async function startEngine({ multi }) {
  if (!(await col('users').countDocuments({}))) {
    console.log('No users yet — create the first admin:  docker compose exec app node src/create-admin.js you@example.com "Your Name"');
  }
  // Google Sheet auto-sync every 5 minutes (workspaces that turned it on)
  setInterval(() => autoSyncAll().catch((e) => log('warn', `Auto-sync: ${e.message}`)), 5 * 60 * 1000);
  // pages the server was reading when it stopped go straight back to the queue (docs/ENGINE.md §4 #6)
  const back = await resetServerClaims();
  if (back) log('info', `Server start: ${back} pages that were being read went back to the queue`);
  // comment reads that were running when the server stopped can't continue
  await col('comment_scrapes')
    .updateMany({ status: 'running' }, { $set: { status: 'error', note: 'The server restarted while reading — run the link again', updatedAt: new Date() } })
    .catch(() => {});
  // older comment reads get the current buyer-lead rules (once)
  refreshCommentStats()
    .then((n) => n && log('info', `Server start: buyer-lead counts updated on ${n} comment reads`))
    .catch((e) => log('warn', `Comment counts: ${e.message}`));
  // searches from before versions were counted get that number from their saved ads (once)
  fillPastVersions()
    .then((n) => n && log('info', `Server start: ad versions added up for ${n} past searches`))
    .catch((e) => log('warn', `Past versions: ${e.message}`));
  // Pages read before the Market Map get their location from their address (once per locate() version)
  fillGeo()
    .then((n) => n && log('info', `Server start: ${n} Pages placed on the market map`))
    .catch((e) => log('warn', `Market map locations: ${e.message}`));
  const backJobs = await resetServerCollects();
  if (backJobs) log('info', `Server start: ${backJobs} searches that were collecting on the server went back to the queue`);
  // the team's searches queued → collect them in the background on the server through the proxy pool
  setInterval(() => kickAdlibCollector().catch((e) => log('warn', `Adlib collector: ${e.message}`)), 4000);
  // the Leads search box: every lead gets its search text (sx), then the index (once, in the background);
  // afterwards new leads that missed it are filled every 10 minutes (leads.js fillSearchText)
  const fillSx = () =>
    fillSearchText()
      .then((n) => n > 1000 && log('info', `Leads search: search text added to ${n} leads`))
      .catch((e) => log('warn', `Leads search text: ${e.message}`));
  // pasted links find the pages we have by their link key (linkImport.js) — filled the same way
  const fillKeys = () =>
    fillUrlKeys()
      .then((n) => n > 1000 && log('info', `Pasted links: link key added to ${n} pages`))
      .catch((e) => log('warn', `Link keys: ${e.message}`));
  fillSx().then(fillKeys);
  setInterval(() => fillSx().then(fillKeys), 10 * 60 * 1000);
  // ad check: is a page running ads now (adCheck.js) — manual checks, then the automatic re-check when it is on.
  // First every page gets its status from the ads already collected (once, in the background).
  await ensureAdCheckIndexes().catch((e) => log('warn', `Ad check indexes: ${e.message}`));
  await resetAdChecks().catch(() => {});
  backfillAdStatus().catch((e) => log('warn', `Ad check first status: ${e.message}`));
  setInterval(() => kickAdChecks().catch((e) => log('warn', `Ad check: ${e.message}`)), 4000);
  setInterval(() => adCheckHousekeeping().catch(() => {}), 5 * 60 * 1000);
  // Google Ads Leads plugin (googleAds.js): one keyword search at a time, slowly
  await ensureGoogleAdsIndexes().catch((e) => log('warn', `Google Ads indexes: ${e.message}`));
  await resetGoogleAds().catch(() => {});
  setInterval(() => kickGoogleAds().catch((e) => log('warn', `Google Ads: ${e.message}`)), 5000);
  // pages queued → read them on the server through the proxy list (picks up new pages within 5 s)
  setInterval(() => kickServerReader().catch((e) => log('warn', `Server reader: ${e.message}`)), 5000);
  // uploaded link files: the next batch of each goes into the page queue when its wait is over (linkDrip.js)
  setInterval(() => tickLinkDrips().catch((e) => log('warn', `Uploaded links: ${e.message}`)), 5000);
  // self-healing: lost pages back to the queue, pages Chrome never read given up (§4 #7, #8)
  setInterval(() => janitor().catch((e) => log('warn', `Janitor: ${e.message}`)), 60 * 1000);
  // an Ad Library tab that went silent ends its search with what arrived (§4 #10)
  setInterval(() => closeStaleCollects().catch((e) => log('warn', `Stale searches: ${e.message}`)), 30 * 1000);
  // a search fully done (ads collected, every page read) → email + push to its workspace (notify.js)
  setInterval(() => notifyFinishedSearches().catch((e) => log('warn', `Notifications: ${e.message}`)), 30 * 1000);
  // billing: plans exist, old data is free, the team is unlimited (once); then 1 credit per page read, every 10 s
  await ensurePlans();
  await migrateBilling();
  setInterval(() => chargeReadPages().catch((e) => log('warn', `Credits: ${e.message}`)), 10 * 1000);
  setInterval(() => expirePlans().catch((e) => log('warn', `Plans: ${e.message}`)), 60 * 60 * 1000);
  // the web processes show what the engine is doing from this copy (engineLive.js)
  if (multi) setInterval(() => publishEngineLive().catch(() => {}), 2000);
}

function startWebProcesses() {
  const fork = () => cluster.fork({ FBLF_ROLE: 'web' });
  for (let i = 0; i < WEB_PROCESSES; i++) fork();
  // a web process that dies is started again (with a short pause so a crash loop can't spin)
  cluster.on('exit', (w, code, signal) => {
    log('warn', `A web process stopped (${signal || code}) — starting a new one`).catch(() => {});
    setTimeout(fork, 1000);
  });
}

const fail = (e) => {
  console.error('MongoDB connect failed:', e.message);
  process.exit(1);
};

if (cluster.isWorker && process.env.FBLF_ROLE === 'web') {
  setRole('web');
  connect().then(() => startWeb(` (web ${cluster.worker.id})`), fail);
} else if (WEB_PROCESSES >= 2) {
  setRole('engine');
  connect()
    .then(async () => {
      startWebProcesses();
      console.log(`FB Ad Lead Finder: engine + ${WEB_PROCESSES} web processes on port ${PORT}`);
      await startEngine({ multi: true });
    })
    .catch(fail);
} else {
  connect()
    .then(async () => {
      startWeb();
      await startEngine({ multi: false });
    })
    .catch(fail);
}
