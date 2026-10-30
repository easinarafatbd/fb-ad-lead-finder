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

/**
 * In the page: press "View more comments" (the same button comes back after every batch — it may be pressed again
 * after a few seconds) and every "View 2 replies" / "View 1 reply" (once each). Returns what was pressed.
 */
function pressMoreButtons() {
  const MORE_COMMENTS = /^(view|see|show)\s+(more|previous|all|other)\s+comments?$|^(view|see)\s+\d+\s+more\s+comments?$/i;
  const REPLIES = /^(view|see|show)\s+(all\s+)?\d+\s+(more\s+)?repl(y|ies)$|^(view|see)\s+(more|all|previous)\s+repl(y|ies)$|^\d+\s+(more\s+)?repl(y|ies)$/i;
  const textOf = (e) => (e.innerText || '').trim();
  const now = Date.now();
  const pressed = [];
  // the deepest element whose whole text is the button text (Facebook puts the text in a span inside the button)
  for (const el of document.querySelectorAll('[role="button"], [role="link"], span, div')) {
    if (pressed.length >= 8) break;
    const t = textOf(el);
    if (!t || t.length > 40) continue;
    const more = MORE_COMMENTS.test(t);
    const reply = !more && REPLIES.test(t);
    if (!more && !reply) continue;
    if ([...el.children].some((c) => textOf(c) === t)) continue;
    const target = el.closest('[role="button"], [role="link"]') || el;
    const last = Number(target.dataset.fblfAt || 0);
    if (reply && last) continue; // a reply list opens once
    if (more && now - last < 2500) continue;
    target.dataset.fblfAt = String(now);
    target.click();
    pressed.push(t);
  }
  return pressed;
}

/** In the page: the comment sort button ("Most relevant" / "Newest" / "All comments") — its text, after opening it if asked. */
function sortButton(open) {
  const textOf = (e) => (e.innerText || '').trim();
  const el = [...document.querySelectorAll('[role="button"], span, div')].find((e) => /^(most relevant|newest|all comments|top comments)$/i.test(textOf(e)) && ![...e.children].some((c) => textOf(c) === textOf(e)));
  if (!el) return null;
  if (open) (el.closest('[role="button"]') || el).click();
  return textOf(el);
}

/** In the page: in the open sort menu, choose "All comments" (shows every comment, spam included). */
function chooseAllComments() {
  const textOf = (e) => (e.innerText || '').trim();
  const item = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"]')].find((e) => /^all comments/i.test(textOf(e)));
  if (item) item.click();
  return Boolean(item);
}

/**
 * In the page: scroll the box that holds the comments. On a reel / video ONLY that box — scrolling the page or the
 * video column there jumps to the next reel. On a normal post the window scrolls too.
 */
function scrollCommentBox(isVideo) {
  const textOf = (e) => (e.innerText || '').trim();
  const anchors = [...document.querySelectorAll('[role="button"], span, div[role="textbox"], div')].filter((e) => /^(view more comments|most relevant|newest|all comments|write a comment.*)$/i.test(textOf(e)) || /write a comment/i.test(e.getAttribute('aria-label') || '')).slice(0, 6);
  let boxes = 0;
  const done = new Set();
  for (const a of anchors) {
    for (let el = a.parentElement; el && el !== document.body; el = el.parentElement) {
      const s = getComputedStyle(el).overflowY;
      if ((s === 'auto' || s === 'scroll') && el.scrollHeight > el.clientHeight + 40) {
        if (!done.has(el)) {
          done.add(el);
          el.scrollTop = el.scrollHeight;
          boxes++;
        }
        break;
      }
    }
  }
  if (!isVideo) window.scrollBy(0, Math.round(window.innerHeight * 0.9));
  return boxes;
}

/** The reel / video id in a Facebook address, to notice when the page has moved on to another reel. */
function videoKey(u) {
  try {
    const x = new URL(u);
    return (x.pathname.match(/\/(?:reel|reels|videos)\/(?:[^/]+\/)?(\d{6,})/) || [])[1] || (x.pathname.startsWith('/watch') ? x.searchParams.get('v') : null) || null;
  } catch {
    return null;
  }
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
export async function scrollComments(url, { onData, onRound, countNow, shouldStop = () => false, maxMs = 8 * 60e3, idleRounds = 6, log } = {}) {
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
      let name = '';
      try {
        name = new URLSearchParams(res.request().postData() || '').get('fb_api_req_friendly_name') || '';
      } catch {
        /* no form body */
      }
      const p = res
        .text()
        .then((t) => {
          const before = countNow();
          onData?.(jsonParts(t));
          const n = (t.match(/"__typename":"Comment"/g) || []).length;
          if (n) log?.(`answer ${name || u.split('?')[0].slice(-30)}: ${n} comment nodes, +${countNow() - before} new`);
        })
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

    // a reel / video: the comments live in a side panel that opens with the comment button — wait until it shows
    const panelReady = () => page.evaluate(() => /most relevant|newest|all comments|view more comments|write a comment/i.test(document.body.innerText)).catch(() => false);
    const startKey = videoKey(landed);
    const isVideo = Boolean(startKey);
    if (!(await panelReady())) {
      await page.evaluate(openCommentPanel).catch(() => {});
      // a slow page (no graphics card on the server) — give the panel up to ~40 s to show
      for (let i = 0; i < 20 && !(await panelReady()); i++) await sleep(2000);
    }
    log?.(`panel ready: ${await panelReady()}`);

    // "Most relevant" shows only some comments — switch to "All comments" (tried again each round until it sticks)
    let sortTries = 0;
    let sortDone = false;
    const trySort = async () => {
      if (sortDone || sortTries >= 3) return;
      const sort = await page.evaluate(sortButton, false).catch(() => null);
      if (!sort) return;
      if (/^all comments$/i.test(sort)) {
        sortDone = true;
        log?.('sort: All comments');
        return;
      }
      sortTries++;
      await page.evaluate(sortButton, true).catch(() => {});
      await sleep(jitter(1000, 1600));
      const chosen = await page.evaluate(chooseAllComments).catch(() => false);
      log?.(`sort: was "${sort}", chose All comments: ${chosen}`);
      await sleep(jitter(2500, 3500));
    };
    await trySort();

    let idle = 0;
    let last = countNow();
    for (let round = 1; ; round++) {
      if (shouldStop() || Date.now() - started > maxMs) break;
      // the page jumped to another reel: go back to ours (what was read is kept)
      if (isVideo && videoKey(page.url()) && videoKey(page.url()) !== startKey) {
        log?.('moved to another reel — going back');
        await page.goto(landed, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
        await sleep(jitter(4000, 6000));
        if (!(await panelReady())) await page.evaluate(openCommentPanel).catch(() => {});
        sortDone = false;
        sortTries = Math.min(sortTries, 2);
      }
      await trySort();
      const pressed = await page.evaluate(pressMoreButtons).catch(() => []);
      await page.evaluate(scrollCommentBox, isVideo).catch(() => 0);
      await sleep(jitter(2000, 3200));
      await Promise.allSettled([...pending]);
      const now = countNow();
      // still pressing buttons = still loading, even when one batch brought nothing new
      idle = now > last ? 0 : pressed.length ? Math.min(idle + 0.5, idle + 1) : idle + 1;
      last = now;
      log?.(`round ${round}: ${now} comments, pressed ${pressed.length ? pressed.join(' | ') : '-'}`);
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
