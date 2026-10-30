import express from 'express';
import { ObjectId } from 'mongodb';
import { col, httpError } from './db.js';
import { commentReadBlocked, markLeads, scrapePostComments } from './commentExtractor.js';
import { isPastableFbLink } from './fbAccount.js';
import ExcelJS from 'exceljs';
import { once } from 'node:events';

// a bad id is a 404, not a crash
const oid = (id) => {
  if (!ObjectId.isValid(String(id))) throw httpError(404, 'Not found');
  return new ObjectId(String(id));
};

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);

// List all comment scrape runs for current workspace
r.get('/', ah(async (req) => {
  const items = await col('comment_scrapes')
    .find({ workspaceId: req.ws })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  return items.map(item => ({
    id: String(item._id),
    url: item.url,
    title: item.title,
    totalComments: item.totalComments,
    extractedCount: item.extractedCount,
    phonesCount: item.phonesCount,
    buyerIntentCount: item.buyerIntentCount,
    repliesCount: item.repliesCount || 0,
    status: item.status,
    note: item.note || '',
    createdAt: item.createdAt
  }));
}));

// Get a single scrape run with all extracted comments
r.get('/:id', ah(async (req) => {
  const item = await col('comment_scrapes').findOne({ _id: oid(req.params.id), workspaceId: req.ws });
  if (!item) throw httpError(404, 'Scrape record not found');
  return {
    ...item,
    id: String(item._id),
    _id: undefined
  };
}));

// Run a new comment scrape
r.post('/', ah(async (req) => {
  const url = String(req.body?.url || '').trim();
  if (!url || !isPastableFbLink(url)) {
    throw httpError(400, 'Please provide a valid Facebook post, video, or reel link.');
  }

  const blocked = commentReadBlocked();
  if (blocked) throw httpError(429, blocked);

  // reading every comment takes minutes (a hidden browser scrolls the post) — it runs in the background,
  // the page polls this record for progress
  const doc = {
    workspaceId: req.ws,
    userId: req.user._id,
    url,
    originalUrl: url,
    title: 'Reading comments…',
    totalReactions: 0,
    totalComments: 0,
    extractedCount: 0,
    phonesCount: 0,
    buyerIntentCount: 0,
    comments: [],
    note: '',
    status: 'running',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const res = await col('comment_scrapes').insertOne(doc);
  runRead(res.insertedId, url).catch(() => {});
  return { id: String(res.insertedId), ...doc, _id: undefined };
}));

// reads being stopped by hand (Stop / Delete)
const stopIds = new Set();

const STATS_V = 2;
const statsFields = (s) => ({
  buyerIntentCount: s.leads,
  phonesCount: s.phones,
  repliesCount: s.replies,
  withRepliesCount: s.withReplies,
  sellerRepliesCount: s.sellerReplies,
  statsV: STATS_V,
});

/** Reads saved before the lead rules changed get the new counts (once, at server start). */
export async function refreshCommentStats() {
  const old = col('comment_scrapes').find({ status: 'done', statsV: { $ne: STATS_V } }, { projection: { comments: 1 } });
  let n = 0;
  for await (const d of old) {
    const comments = d.comments || [];
    const stats = markLeads(comments);
    await col('comment_scrapes').updateOne({ _id: d._id }, { $set: { comments, ...statsFields(stats) } });
    n++;
  }
  return n;
}

/** Why fewer comments came than Facebook counts. */
function noteFor(data) {
  const n = data.comments.length + data.comments.reduce((s, c) => s + (c.replies?.length || 0), 0);
  const total = data.post.totalComments || 0;
  if (data.mode === 'failed') return 'Facebook did not send the comments this time — try again in a few minutes.';
  if (data.mode === 'post') return `Only the comments in the page itself could be read (the hidden browser failed: ${data.browserError || 'unknown'}).`;
  if (data.mode === 'first-batch') return `Only the first batch could be read — the hidden browser failed (${data.browserError || 'unknown'}).`;
  if (total > n) return `Facebook counts ${total} (that number also includes deleted, hidden or spam-filtered ones); ${n} comments and replies were visible and read.`;
  return '';
}

async function runRead(id, url) {
  let lastSave = 0;
  try {
    const data = await scrapePostComments(url, {
      onProgress: (count) => {
        if (Date.now() - lastSave < 3000) return;
        lastSave = Date.now();
        col('comment_scrapes').updateOne({ _id: id, status: 'running' }, { $set: { extractedCount: count, updatedAt: new Date() } }).catch(() => {});
      },
      shouldStop: () => stopIds.has(String(id)),
    });
    const stats = markLeads(data.comments);
    await col('comment_scrapes').updateOne(
      { _id: id },
      {
        $set: {
          url: data.post.url,
          title: data.post.pageTitle || 'Facebook Post',
          totalReactions: data.post.totalReactions || 0,
          totalComments: data.post.totalComments || data.comments.length,
          extractedCount: data.comments.length,
          ...statsFields(stats),
          comments: data.comments,
          mode: data.mode,
          note: stopIds.has(String(id)) ? 'Stopped by hand — the comments read so far are kept.' : noteFor(data),
          status: 'done',
          updatedAt: new Date(),
        },
      },
    );
  } catch (e) {
    await col('comment_scrapes').updateOne({ _id: id }, { $set: { status: 'error', note: e.message || 'Reading failed', title: 'Facebook Post', updatedAt: new Date() } });
  } finally {
    stopIds.delete(String(id));
  }
}

// Stop a read that is running (keeps what was read so far)
r.post('/:id/stop', ah(async (req) => {
  const item = await col('comment_scrapes').findOne({ _id: oid(req.params.id), workspaceId: req.ws }, { projection: { status: 1 } });
  if (!item) throw httpError(404, 'Not found');
  if (item.status === 'running') stopIds.add(String(item._id));
  return { ok: true };
}));

// Delete a scrape run
r.delete('/:id', ah(async (req) => {
  stopIds.add(String(req.params.id));
  await col('comment_scrapes').deleteOne({ _id: oid(req.params.id), workspaceId: req.ws });
  return { ok: true };
}));

const EXPORT_HEADERS = ['Type', 'Name', 'FB Profile Link', 'Comment / Reply', 'Phone / WhatsApp', 'Intent Tag', 'Buyer Lead', 'Reactions', 'Replies Count', 'Date'];
const when = (t) => (t ? new Date(t).toLocaleString() : '');

/** One line per comment, then its replies under it — the same rows as the sheet on the page. */
function* exportRows(item) {
  const comments = item.comments || [];
  if (item.statsV !== STATS_V) markLeads(comments);
  for (const c of comments) {
    yield [
      c.isSeller ? 'Page comment' : 'Comment', c.authorName, c.authorUrl, c.commentText,
      (c.phones || [c.phone]).filter(Boolean).join(', '), c.intentTag || 'General', c.isLead ? 'Yes' : '',
      c.reactionsCount || 0, c.replyCount || (c.replies || []).length, when(c.createdTime),
    ];
    for (const r of c.replies || []) {
      yield [
        r.isSeller ? '↳ Page reply' : '↳ Reply', r.authorName, r.authorUrl, r.text,
        r.phone || '', r.intentTag || 'General', '', r.reactions || 0, '', when(r.createdTime),
      ];
    }
  }
}

// Export comments to Excel
r.get('/:id/export.xlsx', ah(async (req, res) => {
  const item = await col('comment_scrapes').findOne({ _id: oid(req.params.id), workspaceId: req.ws });
  if (!item) throw httpError(404, 'Not found');

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="comments-${String(item._id).slice(-6)}.xlsx"`);

  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res, useStyles: true });
  const ws = wb.addWorksheet('Comments', { views: [{ state: 'frozen', ySplit: 1 }] });

  ws.columns = [
    { width: 12 }, { width: 25 }, { width: 45 }, { width: 50 }, { width: 20 }, { width: 22 }, { width: 11 }, { width: 12 }, { width: 14 }, { width: 20 }
  ];

  const head = ws.addRow(EXPORT_HEADERS);
  head.font = { bold: true };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
  head.commit();

  for (const line of exportRows(item)) {
    const row = ws.addRow(line);
    if (line[6] === 'Yes') row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7E0' } };
    row.commit();
  }

  await wb.commit();
}));

// Export comments to CSV
r.get('/:id/export.csv', ah(async (req, res) => {
  const item = await col('comment_scrapes').findOne({ _id: oid(req.params.id), workspaceId: req.ws });
  if (!item) throw httpError(404, 'Not found');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="comments-${String(item._id).slice(-6)}.csv"`);

  const csvCell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };

  res.write('\uFEFF' + EXPORT_HEADERS.map(csvCell).join(',') + '\r\n');

  for (const line of exportRows(item)) {
    if (!res.write(line.map(csvCell).join(',') + '\r\n')) await once(res, 'drain');
  }

  res.end();
}));

export default r;
