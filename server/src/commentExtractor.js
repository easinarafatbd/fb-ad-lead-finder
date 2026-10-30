// Facebook Post / Video / Reel Comment & Profile Extractor
// Extracts comments, direct replies, reaction counts, and author profile links
import { fetch } from 'undici';
import { httpError } from './db.js';
import { FB_UA, cookieHeader, keepCookies, markFbUsed, openFbSession } from './fbAccount.js';

// Reels and videos: Facebook sends the comments in a separate request after the page loads (the right-hand comment panel).
// Its id (doc_id) changes now and then — when it stops working it is looked up again in the page's script files.
const VIDEO_COMMENTS_QUERY = 'FBUnifiedVideoFeedbackRightRailWithCommentPreloadingQuery';
let videoCommentsDocId = '28628025376846834';

// The team account must look like one person, not a robot: one link at a time, and a short gap between links.
const GAP_MS = 15000;
let busy = false;
let lastRunAt = 0;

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
  const raw = (await r.text()).replace(/^for \(;;\);/, '');
  const parts = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      parts.push(JSON.parse(line));
    } catch {
      /* not JSON */
    }
  }
  // it worked when Facebook sent the video back (comments may still be zero)
  const ok = r.status === 200 && parts.some((p) => p?.data?.video);
  return { ok, parts };
}

const INTENT_KEYWORDS = {
  price: ['দাম', 'dam', 'price', 'koto', 'rate', 'কত', 'tk', 'টাকা', 'cost', 'pp', 'inbox'],
  order: ['order', 'অর্ডার', 'নিতে চাই', 'chai', 'want to buy', 'lagbe', 'লাগবে', 'deliver', 'send', 'address', 'ঠিকানা', 'details'],
};

export function detectIntent(text = '') {
  const clean = text.toLowerCase();
  const phoneMatch = text.match(/(?:\+?88)?01[3-9]\d{8}/);
  const phone = phoneMatch ? phoneMatch[0] : null;

  let isPrice = INTENT_KEYWORDS.price.some(k => clean.includes(k));
  let isOrder = INTENT_KEYWORDS.order.some(k => clean.includes(k));

  let tag = 'General';
  if (phone) tag = 'Phone Found';
  else if (isOrder) tag = 'High Intent (Order)';
  else if (isPrice) tag = 'Interested (Price)';

  return { tag, phone };
}

/** Recursively extract all Comment objects and Feedback summaries from Facebook JSON payload */
export function extractCommentsFromData(jsonData, targetMap = new Map()) {
  function walk(o, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 85) return;
    if (Array.isArray(o)) {
      for (const item of o) walk(item, depth + 1);
      return;
    }

    // Facebook also sends a bare stub of each comment (id + feedback only) — only a node with a body or an author counts
    if (o.__typename === 'Comment' && (o.id || o.legacy_fbid) && (o.body?.text != null || o.preferred_body?.text != null || o.author?.name)) {
      const id = String(o.id || o.legacy_fbid);
      const author = o.author;
      const text = o.body?.text || o.preferred_body?.text || '';
      const createdTime = o.created_time ? new Date(o.created_time * 1000).toISOString() : null;

      const authorName = author?.name || '';
      const authorId = author?.id || '';
      const authorUrl = author?.url || author?.profile_url || (authorId ? `https://www.facebook.com/${authorId}` : '');
      const authorPic = author?.profile_picture_depth_0?.uri || author?.profile_picture?.uri || '';
      const authorGender = author?.gender || '';

      const reactions = o.feedback?.reactors?.count ?? o.feedback?.reaction_count?.count ?? o.feedback?.unified_reactors?.count ?? 0;
      const topReactions = (o.feedback?.top_reactions?.edges || []).map(e => ({
        type: e.node?.localized_name || e.node?.reaction_type || '',
        count: e.reaction_count || 0
      }));

      const replyCount = o.feedback?.replies_fields?.total_count ?? o.feedback?.expansion_info?.total_comment_count ?? o.feedback?.comment_count?.total_count ?? 0;

      // Inline replies
      const inlineReplies = [];
      for (const re of o.feedback?.replies_connection?.edges || []) {
        if (re.node) {
          const rText = re.node.body?.text || re.node.preferred_body?.text || '';
          const { tag, phone } = detectIntent(rText);
          inlineReplies.push({
            id: String(re.node.id || ''),
            authorName: re.node.author?.name || '',
            authorUrl: re.node.author?.url || (re.node.author?.id ? `https://www.facebook.com/${re.node.author.id}` : ''),
            text: rText,
            phone,
            intentTag: tag,
            createdTime: re.node.created_time ? new Date(re.node.created_time * 1000).toISOString() : null,
            reactions: re.node.feedback?.reaction_count?.count ?? 0
          });
        }
      }

      const { tag, phone } = detectIntent(text);

      if (!targetMap.has(id)) {
        targetMap.set(id, {
          id,
          authorName,
          authorId,
          authorUrl,
          authorPic,
          authorGender,
          commentText: text,
          phone,
          intentTag: tag,
          createdTime,
          reactionsCount: reactions,
          topReactions,
          replyCount,
          replies: inlineReplies
        });
      }
    }

    for (const k in o) {
      if (o[k] && typeof o[k] === 'object') walk(o[k], depth + 1);
    }
  }

  walk(jsonData);
  return targetMap;
}

/** Scrape all available comments and post info from a Post, Reel, or Video URL */
export async function scrapePostComments(postUrl) {
  if (busy) throw httpError(429, 'Another link is being read right now — try again in a minute');
  const wait = lastRunAt + GAP_MS - Date.now();
  if (wait > 0) throw httpError(429, `Please wait ${Math.ceil(wait / 1000)} seconds before the next link (keeps the Facebook account safe)`);
  busy = true;
  try {
    return await readComments(postUrl);
  } finally {
    busy = false;
    lastRunAt = Date.now();
  }
}

async function readComments(postUrl) {
  const sess = await openFbSession(postUrl);
  await markFbUsed();
  if (sess.state !== 'ok') throw httpError(409, sess.note || 'The Facebook account is not logged in — Settings → Facebook account');

  const commentsMap = new Map();
  const postInfo = {
    url: sess.url,
    originalUrl: postUrl,
    pageTitle: (sess.html.match(/<title[^>]*>([^<]+)<\/title>/) || [])[1] || '',
    totalReactions: 0,
    totalComments: 0,
  };

  // reaction / comment totals of the post
  // a reel page also carries the next reels' counts — then only the feedback that holds the comment list counts
  let onlyCommentFeedback = false;
  const findTotals = (o, d = 0) => {
    if (!o || typeof o !== 'object' || d > 60) return;
    if (o.id && String(o.id).startsWith('ZmVlZGJhY2s') && (!onlyCommentFeedback || o.comment_rendering_instance_for_feed_location)) {
      if (typeof o.reaction_count?.count === 'number') postInfo.totalReactions = Math.max(postInfo.totalReactions, o.reaction_count.count);
      if (typeof o.reactors?.count === 'number') postInfo.totalReactions = Math.max(postInfo.totalReactions, o.reactors.count);
      const cCount = o.total_comment_count ?? o.comment_rendering_instance_for_feed_location?.comments?.total_count ?? o.comments_count_summary_renderer?.feedback?.comment_rendering_instance?.comments?.total_count;
      if (typeof cCount === 'number') postInfo.totalComments = Math.max(postInfo.totalComments, cCount);
    }
    for (const k in o) if (o[k] && typeof o[k] === 'object') findTotals(o[k], d + 1);
  };

  // 1 — whatever the page itself carries
  for (const m of sess.html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    const sc = m[1];
    if (!sc.includes('Comment') && !sc.includes('feedback') && !sc.includes('ZmVlZGJhY2s')) continue;
    try {
      const data = JSON.parse(sc);
      extractCommentsFromData(data, commentsMap);
      findTotals(data);
    } catch {
      /* not JSON */
    }
  }

  // 2 — a reel / video: its comment panel (the first batch of comments, as Facebook shows them)
  const videoId = videoIdOf(sess.url) || videoIdOf(postUrl);
  if (videoId) {
    let res = await fetchVideoComments(sess, videoId, videoCommentsDocId);
    if (!res.ok) {
      const fresh = await findVideoCommentsDocId(sess.html);
      if (fresh && fresh !== videoCommentsDocId) {
        videoCommentsDocId = fresh;
        res = await fetchVideoComments(sess, videoId, videoCommentsDocId);
      }
    }
    if (res.ok) {
      postInfo.totalComments = 0;
      postInfo.totalReactions = 0;
      onlyCommentFeedback = true;
    }
    for (const p of res.parts) {
      extractCommentsFromData(p, commentsMap);
      findTotals(p);
    }
    postInfo.totalComments = Math.max(postInfo.totalComments, commentsMap.size);
    postInfo.mode = res.ok ? 'video' : 'video-failed';
  } else {
    postInfo.mode = 'post';
  }

  const commentsList = [...commentsMap.values()];
  postInfo.extractedComments = commentsList.length;
  return { post: postInfo, comments: commentsList };
}
