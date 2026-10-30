// Facebook Post / Video / Reel comments: who commented, what they wrote, phone numbers, buyer intent, replies.
// Two ways to read them, both with the team's own Facebook account (fbAccount.js):
//   1. commentBrowser.js — a hidden browser scrolls the post and presses "View more comments" until all are loaded
//   2. if that browser can't run: one request for the first batch Facebook shows (reels / videos only)
import { fetch } from 'undici';
import { httpError } from './db.js';
import { FB_UA, cookieHeader, keepCookies, markFbUsed, openFbSession } from './fbAccount.js';
import { jsonParts, scrollComments } from './commentBrowser.js';

// Reels and videos: Facebook sends the comments in a separate request after the page loads (the right-hand comment panel).
// Its id (doc_id) changes now and then — when it stops working it is looked up again in the page's script files.
const VIDEO_COMMENTS_QUERY = 'FBUnifiedVideoFeedbackRightRailWithCommentPreloadingQuery';
let videoCommentsDocId = '28628025376846834';

// The team account must look like one person, not a robot: one link at a time, and a short gap between links.
const GAP_MS = 15000;
let busy = false;
let lastRunAt = 0;

// A keyword counts only as a word of its own: "pp" must not match inside "happy", nor "tk" inside a longer word.
// English words must stand alone (an "s" plural is fine); Bengali ones only need to start a word (দামটা, লাগবেই).
const LETTER = '[\\p{L}\\p{M}\\p{N}]';
const words = (list, end) => new RegExp(`(?<!${LETTER})(?:${list.join('|')})${end ? `s?(?!${LETTER})` : ''}`, 'iu');
const PRICE = [
  words(['price', 'dam', 'daam', 'koto', 'koto taka', 'rate', 'tk', 'taka', 'cost', 'pp', 'inbox', 'how much'], true),
  words(['দাম', 'কত', 'টাকা', 'মূল্য', 'প্রাইস', 'ইনবক্স']),
];
const ORDER = [
  words(['order', 'chai', 'want to buy', 'lagbe', 'deliver', 'delivery', 'send', 'address', 'details'], true),
  words(['অর্ডার', 'নিতে চাই', 'লাগবে', 'ঠিকানা', 'ডেলিভারি', 'ডিটেইলস', 'বিস্তারিত']),
];

export function detectIntent(text = '') {
  const phoneMatch = String(text).match(/(?<!\d)(?:\+?88)?01[3-9]\d{8}(?!\d)/);
  const phone = phoneMatch ? phoneMatch[0] : null;
  const isPrice = PRICE.some((re) => re.test(text));
  const isOrder = ORDER.some((re) => re.test(text));
  let tag = 'General';
  if (phone) tag = 'Phone Found';
  else if (isOrder) tag = 'High Intent (Order)';
  else if (isPrice) tag = 'Interested (Price)';
  return { tag, phone };
}

const isFeedbackId = (v) => typeof v === 'string' && v.startsWith('ZmVlZGJhY2s');
const hasContent = (o) => o.body?.text != null || o.preferred_body?.text != null || Boolean(o.author?.name);

/** One Facebook Comment node → our row. */
function commentRow(o) {
  const author = o.author || {};
  const text = o.body?.text || o.preferred_body?.text || '';
  const authorId = author.id || '';
  const { tag, phone } = detectIntent(text);
  return {
    id: String(o.id || o.legacy_fbid),
    authorName: author.name || '',
    authorId,
    authorUrl: author.url || author.profile_url || (authorId ? `https://www.facebook.com/${authorId}` : ''),
    authorPic: author.profile_picture_depth_0?.uri || author.profile_picture?.uri || '',
    authorGender: author.gender || '',
    commentText: text,
    phone,
    intentTag: tag,
    createdTime: o.created_time ? new Date(o.created_time * 1000).toISOString() : null,
    reactionsCount: o.feedback?.reactors?.count ?? o.feedback?.reaction_count?.count ?? o.feedback?.unified_reactors?.count ?? 0,
    topReactions: (o.feedback?.top_reactions?.edges || []).map((e) => ({ type: e.node?.localized_name || e.node?.reaction_type || '', count: e.reaction_count || 0 })),
    replyCount: o.feedback?.replies_fields?.total_count ?? o.feedback?.expansion_info?.total_comment_count ?? o.feedback?.comment_count?.total_count ?? 0,
    depth: Number(o.depth) || 0,
  };
}

/**
 * Collects the comments of ONE post from any number of Facebook answers. The post is the first "feedback" that
 * carries a comment list; only comments under it (and replies under those comments) are kept — a reel page also
 * carries the next reels, whose comments must not mix in.
 */
export function makeCommentCollector() {
  const rows = new Map(); // comment id → row
  const parentOf = new Map(); // reply id → comment id
  const commentOfFeedback = new Map(); // a comment's own feedback id → comment id
  const allowed = new Set();
  let target = null;
  const totals = { comments: 0, reactions: 0 };

  function walk(o, inside, parent, d) {
    if (!o || typeof o !== 'object' || d > 95) return;
    if (Array.isArray(o)) {
      for (const x of o) walk(x, inside, parent, d + 1);
      return;
    }
    let here = inside;
    let par = parent;
    if (isFeedbackId(o.id)) {
      if (!target && o.comment_rendering_instance_for_feed_location?.comments) {
        target = o.id;
        allowed.add(o.id);
      }
      here = allowed.has(o.id);
      if (commentOfFeedback.has(o.id)) par = commentOfFeedback.get(o.id);
      if (o.id === target) {
        const c = o.total_comment_count ?? o.comment_rendering_instance_for_feed_location?.comments?.total_count;
        if (typeof c === 'number') totals.comments = Math.max(totals.comments, c);
        const r = o.reaction_count?.count ?? o.reactors?.count ?? o.unified_reactors?.count;
        if (typeof r === 'number') totals.reactions = Math.max(totals.reactions, r);
      }
    }
    if (o.__typename === 'Comment' && (o.id || o.legacy_fbid) && hasContent(o)) {
      if (here) {
        const row = commentRow(o);
        const old = rows.get(row.id);
        rows.set(row.id, old ? { ...old, ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '' && v != null && v !== 0)) } : row);
        if (par && par !== row.id && (row.depth > 0 || !old)) parentOf.set(row.id, par);
        if (row.depth === 0) parentOf.delete(row.id);
        if (isFeedbackId(o.feedback?.id)) {
          allowed.add(o.feedback.id);
          commentOfFeedback.set(o.feedback.id, row.id);
        }
        par = row.id;
      }
    }
    for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], here, par, d + 1);
  }

  return {
    add(part) {
      walk(part, false, null, 0);
    },
    count: () => rows.size,
    totals,
    /** Top-level comments, each with its replies inside. */
    list() {
      // a reply to a reply goes under the top comment it belongs to
      const rootOf = (id) => {
        let cur = id;
        for (let i = 0; i < 10 && parentOf.has(cur) && rows.has(parentOf.get(cur)); i++) cur = parentOf.get(cur);
        return cur;
      };
      const top = [];
      const byId = new Map();
      for (const r of rows.values()) {
        if (rootOf(r.id) !== r.id) continue;
        const row = { ...r, replies: [] };
        byId.set(r.id, row);
        top.push(row);
      }
      for (const r of rows.values()) {
        const p = rootOf(r.id);
        if (p === r.id || !byId.has(p)) continue;
        byId.get(p).replies.push({ id: r.id, authorName: r.authorName, authorUrl: r.authorUrl, text: r.commentText, phone: r.phone, intentTag: r.intentTag, createdTime: r.createdTime, reactions: r.reactionsCount });
      }
      for (const t of top) t.replyCount = Math.max(t.replyCount || 0, t.replies.length);
      return top;
    },
  };
}

/** Old name, kept for callers: every comment in one Facebook answer. */
export function extractCommentsFromData(jsonData, targetMap = new Map()) {
  const c = makeCommentCollector();
  c.add(jsonData);
  for (const r of c.list()) if (!targetMap.has(r.id)) targetMap.set(r.id, r);
  return targetMap;
}

const personOf = (x) => x.authorUrl || x.authorId || x.authorName || '';
const isIntent = (tag) => Boolean(tag) && tag !== 'General'; // price, order or a phone

/**
 * Marks who is a buyer lead and counts them. The page (the seller) answers many people — "check your inbox for
 * details" — so whoever replies under 3+ different people's comments (2+ on a small post) is the seller: their
 * words never make a lead. A comment is a lead when its writer asks the price, wants to order or leaves a phone,
 * in the comment or in their own reply under it. The counts are of rows, so each one matches its filter.
 */
export function markLeads(comments = []) {
  const threads = new Map();
  for (const c of comments) {
    for (const r of c.replies || []) {
      const k = personOf(r);
      if (!k || k === personOf(c)) continue;
      if (!threads.has(k)) threads.set(k, new Set());
      threads.get(k).add(c.id);
    }
  }
  const need = comments.length < 10 ? 2 : 3;
  const sellers = new Set([...threads].filter(([, s]) => s.size >= need).map(([k]) => k));

  const stats = { leads: 0, phones: 0, replies: 0, withReplies: 0, sellerReplies: 0 };
  for (const c of comments) {
    // tags are worked out again from the text, so older reads get the new rules too
    Object.assign(c, (({ tag, phone }) => ({ intentTag: tag, phone }))(detectIntent(c.commentText || '')));
    const me = personOf(c);
    c.isSeller = Boolean(me) && sellers.has(me);
    for (const r of c.replies || []) {
      Object.assign(r, (({ tag, phone }) => ({ intentTag: tag, phone }))(detectIntent(r.text || '')));
      r.isSeller = sellers.has(personOf(r));
      r.isOwn = Boolean(me) && personOf(r) === me;
      if (r.isSeller) stats.sellerReplies++;
    }
    const own = (c.replies || []).filter((r) => r.isOwn);
    // phones from people, never the seller's own hotline
    c.phones = [...new Set([c.isSeller ? null : c.phone, ...(c.replies || []).filter((r) => !r.isSeller).map((r) => r.phone)].filter(Boolean))];
    c.isLead = !c.isSeller && (isIntent(c.intentTag) || own.some((r) => isIntent(r.intentTag)));
    if (c.isLead) stats.leads++;
    if (c.phones.length) stats.phones++;
    stats.replies += (c.replies || []).length;
    if ((c.replies || []).length) stats.withReplies++;
  }
  return stats;
}

/** The video id of a reel / video link (after Facebook's redirects), or null for a normal post. */
export function videoIdOf(url) {
  try {
    const u = new URL(url);
    return (u.pathname.match(/\/(?:reel|reels|videos)\/(?:[^/]+\/)?(\d{6,})/) || [])[1] || (u.pathname.startsWith('/watch') ? u.searchParams.get('v') : null) || null;
  } catch {
    return null;
  }
}

/** Look the comment-panel doc_id up again in the page's own script files (fetched without the account's cookies). */
async function findVideoCommentsDocId(html) {
  const urls = [...new Set([...html.matchAll(/https:\\?\/\\?\/static\.xx\.fbcdn\.net\\?\/rsrc\.php\\?\/[^"\\]+(?:\\\/[^"\\]+)*/g)].map((m) => m[0].replace(/\\\//g, '/')))];
  const re = new RegExp(`__d\\("${VIDEO_COMMENTS_QUERY}_facebookRelayOperation"[\\s\\S]{0,120}?"(\\d{10,25})"`);
  let found = null;
  let i = 0;
  const worker = async () => {
    while (!found && i < urls.length) {
      const u = urls[i++];
      try {
        const m = (await (await fetch(u, { signal: AbortSignal.timeout(15000) })).text()).match(re);
        if (m) found = m[1];
      } catch {
        /* next file */
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return found;
}

/** Ask Facebook for the comment panel of a reel / video — the first batch of comments, as Facebook shows them. */
async function fetchVideoComments(sess, videoId, docId) {
  const variables = {
    feedLocation: 'TAHOE', feedbackSource: 41, focusCommentID: null, initial_node_id: videoId, scale: 1, useDefaultActor: false,
    __relay_internal__pv__FBUnifiedVideoDescriptionWithEntities_comet_translations_revamp_sync_caption_with_audio_gkrelayprovider: false,
    __relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider: 'ORIGINAL',
    __relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider: false,
    __relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider: false,
    __relay_internal__pv__IsWorkUserrelayprovider: false,
  };
  const body = new URLSearchParams({
    av: sess.userId, __user: sess.userId, __a: '1', fb_dtsg: sess.dtsg, lsd: sess.lsd,
    fb_api_caller_class: 'RelayModern', fb_api_req_friendly_name: VIDEO_COMMENTS_QUERY,
    variables: JSON.stringify(variables), server_timestamps: 'true', doc_id: docId,
  });
  const r = await fetch('https://www.facebook.com/api/graphql/', {
    method: 'POST',
    body,
    headers: {
      'user-agent': FB_UA, 'content-type': 'application/x-www-form-urlencoded', 'x-fb-lsd': sess.lsd, 'x-fb-friendly-name': VIDEO_COMMENTS_QUERY,
      origin: 'https://www.facebook.com', referer: sess.url, 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty',
      cookie: cookieHeader(sess.jar),
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(25000),
  });
  keepCookies(sess.jar, r);
  const parts = jsonParts(await r.text());
  return { ok: r.status === 200 && parts.some((p) => p?.data?.video), parts };
}

/** Way 2: the first batch only (no browser). */
async function readFirstBatch(postUrl, collector) {
  const sess = await openFbSession(postUrl);
  if (sess.state !== 'ok') throw httpError(409, sess.note || 'The Facebook account is not logged in — Settings → Facebook account');
  for (const m of sess.html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1].includes('Comment') || m[1].includes('ZmVlZGJhY2s')) for (const p of jsonParts(m[1])) collector.add(p);
  }
  const videoId = videoIdOf(sess.url) || videoIdOf(postUrl);
  if (!videoId) return { url: sess.url, title: (sess.html.match(/<title[^>]*>([^<]+)<\/title>/) || [])[1] || '', mode: 'post' };
  let res = await fetchVideoComments(sess, videoId, videoCommentsDocId);
  if (!res.ok) {
    const fresh = await findVideoCommentsDocId(sess.html);
    if (fresh && fresh !== videoCommentsDocId) {
      videoCommentsDocId = fresh;
      res = await fetchVideoComments(sess, videoId, videoCommentsDocId);
    }
  }
  for (const p of res.parts) collector.add(p);
  return { url: sess.url, title: (sess.html.match(/<title[^>]*>([^<]+)<\/title>/) || [])[1] || '', mode: res.ok ? 'first-batch' : 'failed' };
}

/** Why a new read can't start right now (another one runs, or the gap since the last one), or null. */
export function commentReadBlocked() {
  if (busy) return 'Another link is being read right now — wait until it finishes';
  const wait = lastRunAt + GAP_MS - Date.now();
  if (wait > 0) return `Please wait ${Math.ceil(wait / 1000)} seconds before the next link (keeps the Facebook account safe)`;
  return null;
}

/**
 * Read every comment of a post. hooks.onProgress(count) while scrolling; hooks.shouldStop() to end early.
 * Returns { post, comments, mode: 'all' | 'first-batch' | 'post' | 'failed', browserError }.
 */
export async function scrapePostComments(postUrl, hooks = {}) {
  const blocked = commentReadBlocked();
  if (blocked) throw httpError(429, blocked);
  busy = true;
  try {
    await markFbUsed();
    let collector = makeCommentCollector();
    let info;
    let mode = 'all';
    let browserError = '';
    try {
      info = await scrollComments(postUrl, {
        onData: (parts) => parts.forEach((p) => collector.add(p)),
        countNow: () => collector.count(),
        onRound: ({ count }) => hooks.onProgress?.(count),
        shouldStop: hooks.shouldStop,
        log: hooks.log,
      });
    } catch (e) {
      // the account itself has a problem: say so, don't try again another way
      if (/logged out|checkpoint|outside facebook|No Facebook account/i.test(e.message)) throw httpError(409, e.message);
      browserError = e.message;
      collector = makeCommentCollector();
      const r = await readFirstBatch(postUrl, collector);
      info = r;
      mode = r.mode;
    }
    const comments = collector.list();
    return {
      post: {
        url: info.url,
        originalUrl: postUrl,
        pageTitle: info.title || '',
        totalReactions: collector.totals.reactions,
        totalComments: Math.max(collector.totals.comments, comments.length),
        extractedComments: comments.length,
      },
      comments,
      mode,
      browserError,
    };
  } finally {
    busy = false;
    lastRunAt = Date.now();
  }
}
