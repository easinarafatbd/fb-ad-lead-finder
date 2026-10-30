// Reads ALL comments of a post / reel / video the way a person would: a hidden Chromium on this server, logged in
// with the team's Facebook account, opens the link, scrolls and presses "View more comments" / "View replies"
// until nothing new comes. The comments are taken from Facebook's own answers (GraphQL), not from the screen.
// Admin-only, one link at a time (commentExtractor.js holds the turn).
import puppeteer from 'puppeteer-core';
import { col } from './db.js';
import { FB_UA, isFacebookUrl } from './fbAccount.js';

const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const KEEP = ['c_user', 'xs', 'datr', 'fr', 'sb', 'wd', 'presence', 'ps_l', 'ps_n', 'locale', 'dpr'];
// hosts the browser may load — Facebook and its file servers only
const ALLOWED_HOST = /(^|\.)(facebook\.com|fbcdn\.net|fbsbx\.com)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.random() * (b - a);

/** Parse a Facebook GraphQL / JSON answer (one JSON per line, maybe behind "for (;;);"). */
export function jsonParts(text) {
  const out = [];
  for (const line of String(text || '').replace(/^for \(;;\);/, '').split('\n')) {
    const t = line.trim();
    if (!t || (t[0] !== '{' && t[0] !== '[')) continue;
    try {
      out.push(JSON.parse(t));
    } catch {
      /* not JSON */
    }
  }
  return out;
}

/** In the page: press the buttons that load more comments / replies (a few per round), and switch to "All comments". */
function pressMoreButtons(allowSort) {
  const MORE = /^(view|see|show)\s+(\d+\s+)?(more|previous|all|other)?\s*(comments?|repl(y|ies))\b|^(view|see)\s+\d+\s+(more\s+)?repl(y|ies)|^\d+\s+(more\s+)?repl(y|ies)$|^(view|see)\s+more\s+comments?$/i;
  let pressed = 0;
  const els = document.querySelectorAll('div[role="button"], span[role="button"], a[role="link"], div[role="link"]');
  for (const el of els) {
    if (pressed >= 6) break;
    const t = (el.innerText || '').trim();
    if (!t || t.length > 60 || el.dataset.fblfDone) continue;
    if (MORE.test(t)) {
      el.dataset.fblfDone = '1';
      el.click();
      pressed++;
    }
  }
  let sort = false;
  if (allowSort) {
    // "Most relevant" hides some comments — choose "All comments"
    const opener = [...document.querySelectorAll('div[role="button"], span[role="button"]')].find((e) => /^(most relevant|top comments)$/i.test((e.innerText || '').trim()));
    if (opener) {
      opener.click();
      sort = true;
    }
  }
  return { pressed, sort };
}

function chooseAllComments() {
  const item = [...document.querySelectorAll('div[role="menuitem"], div[role="option"], div[role="menuitemradio"]')].find((e) => /^all comments/i.test((e.innerText || '').trim()));
  if (item) item.click();
  return Boolean(item);
}

/** In the page: scroll every scrollable box (a reel's comment panel, a dialog) and the window itself. */
function scrollEverything() {
  let boxes = 0;
  for (const el of document.querySelectorAll('div')) {
    if (el.scrollHeight <= el.clientHeight + 80 || el.clientHeight < 150) continue;
    const s = getComputedStyle(el).overflowY;
    if (s !== 'auto' && s !== 'scroll') continue;
    el.scrollTop = el.scrollHeight;
    boxes++;
  }
  window.scrollBy(0, Math.round(window.innerHeight * 0.9));
  return boxes;
}

/** On a reel / video the comment panel may need one press of the comment button. */
function openCommentPanel() {
  const b = [...document.querySelectorAll('[aria-label]')].find((e) => /^(comment|comments|leave a comment)$/i.test(e.getAttribute('aria-label') || ''));
  if (b) b.click();
  return Boolean(b);
}

/**
 * Open `url` in a hidden browser and collect every comment Facebook sends while scrolling.
 * onData(parts) gets each parsed Facebook answer; onRound({ round, idle }) after each scroll round.
 * Stops when nothing new arrives for `idleRounds` rounds, at `maxMs`, or when shouldStop() says so.
 */
export async function scrollComments(url, { onData, onRound, countNow, shouldStop = () => false, maxMs = 8 * 60e3, idleRounds = 6 } = {}) {
  if (!isFacebookUrl(url) && !/^https:\/\/fb\.watch\//i.test(url)) throw new Error('Only facebook.com links can be opened');
  const acc = await col('settings').findOne({ _id: 'fbAccount' });
  if (!acc?.cookies?.c_user) throw new Error('No Facebook account connected');

  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-zygote', '--mute-audio', '--disable-extensions', '--lang=en-US', '--window-size=1366,900', '--blink-settings=imagesEnabled=false'],
    defaultViewport: { width: 1366, height: 900 },
  });
  const started = Date.now();
  try {
    const page = await browser.newPage();
    await page.setUserAgent(FB_UA);
    await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
    await page.setCookie(...Object.entries(acc.cookies).map(([name, value]) => ({ name, value: String(value), domain: '.facebook.com', path: '/', secure: true })));

    // no pictures / videos / fonts (saves memory and bandwidth), and nothing outside Facebook
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      let host = '';
      try {
        host = new URL(req.url()).hostname;
      } catch {
        /* data: etc. */
      }
      const type = req.resourceType();
      if (req.url().startsWith('data:')) return req.continue();
      if (!ALLOWED_HOST.test(host) || ['image', 'media', 'font'].includes(type)) return req.abort();
      return req.continue();
    });

    const pending = new Set();
    page.on('response', (res) => {
      const u = res.url();
      if (!/\/api\/graphql\/|\/ajax\//.test(u)) return;
      const p = res
        .text()
        .then((t) => onData?.(jsonParts(t)))
        .catch(() => {});
      pending.add(p);
      p.finally(() => pending.delete(p));
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const landed = page.url();
    if (!isFacebookUrl(landed)) throw new Error('The link led outside facebook.com');
    if (/\/(login|checkpoint)/.test(new URL(landed).pathname)) throw new Error('The Facebook account is logged out or needs a check (checkpoint)');
    await sleep(jitter(2500, 3500));

    // what the page itself carries
    const embedded = await page.$$eval('script[type="application/json"]', (ss) => ss.map((s) => s.textContent).filter((t) => t && (t.includes('Comment') || t.includes('ZmVlZGJhY2s'))));
    for (const t of embedded) onData?.(jsonParts(t));

    if (countNow() === 0) {
      await page.evaluate(openCommentPanel).catch(() => {});
      await sleep(jitter(2000, 3000));
    }

    let idle = 0;
    let last = countNow();
    let sortTried = false;
    for (let round = 1; ; round++) {
      if (shouldStop() || Date.now() - started > maxMs) break;
      const r = await page.evaluate(pressMoreButtons, !sortTried).catch(() => ({ pressed: 0, sort: false }));
      if (r.sort) {
        sortTried = true;
        await sleep(jitter(800, 1300));
        await page.evaluate(chooseAllComments).catch(() => {});
      }
      if (round > 2) sortTried = true;
      await page.evaluate(scrollEverything).catch(() => 0);
      await sleep(jitter(1800, 3200));
      await Promise.allSettled([...pending]);
      const now = countNow();
      idle = now > last ? 0 : idle + 1;
      last = now;
      await onRound?.({ round, idle, count: now });
      if (idle >= idleRounds) break;
    }
    await Promise.allSettled([...pending]);

    // keep the account's session fresh, like a normal browser does
    const fresh = (await page.cookies('https://www.facebook.com')).filter((c) => KEEP.includes(c.name));
    if (fresh.some((c) => c.name === 'c_user') && fresh.some((c) => c.name === 'xs')) {
      await col('settings').updateOne({ _id: 'fbAccount' }, { $set: { cookies: Object.fromEntries(fresh.map((c) => [c.name, c.value])), lastUsedAt: new Date() } });
    }
    return { url: landed, title: await page.title().catch(() => '') };
  } finally {
    await browser.close().catch(() => {});
  }
}
