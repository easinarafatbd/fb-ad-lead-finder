// Leads export (Leads page → CSV / Excel) of ANY size: the file is made on the server in the background, with its
// progress saved, then downloaded straight to disk by the browser (nothing big in the browser's memory, and no
// proxy time limit on one long request).
//
//   POST /api/exports            { kind: 'csv' | 'xlsx', query }  → { id }
//   GET  /api/exports/current    the account's latest export of the last hour (to show it again after a reload)
//   GET  /api/exports/:id        state, leads written / total, ads written
//   GET  /api/exports/:id/file   the file (the same account only)
//
// Excel holds at most 1,048,576 rows per sheet: past that the rows go on in "Leads (2)", "Ads (2)" …
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import ExcelJS from 'exceljs';
import { col, log } from './db.js';
import { paidLeadFilter } from './billing.js';
import { AD_HEADERS, LEAD_HEADERS, adRow, buildFilter, countLeads, leadRow, leadsCursor } from './leads.js';

const DIR = process.env.EXPORT_DIR || path.join(os.tmpdir(), 'fblf-exports');
const KEEP_MS = 6 * 3600e3; // a made file waits this long to be downloaded
const SHEET_ROWS = 1_048_575; // Excel's limit (1,048,576) minus the header row
export const NO_LIMIT = 1e12;
const MAX_CELL = 32000; // Excel: at most 32,767 characters in a cell
const LEAD_WIDTHS = [18, 28, 36, 22, 22, 18, 30, 30, 30, 30, 40, 50, 18, 10, 30, 30, 16, 40, 11, 11, 10, 20, 40, 50, 40, 14, 30, 12, 17, 14, 10, 18, 18, 16, 16, 40, 30, 16, 14];
const AD_WIDTHS = [18, 18, 28, 60, 30, 40, 16, 12, 20, 16, 40, 12, 14, 40, 24, 16];

/**
 * CSV cell. Text starting with = + - @ (or tab / CR) is run as a formula by Excel — ad texts and page names
 * come from strangers, so such cells get a leading apostrophe (shown as plain text).
 */
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const csvLine = (row) => row.map(csvCell).join(',') + '\r\n';

async function put(out, s) {
  if (!out.write(s)) await once(out, 'drain');
}

/** Every matching lead as CSV into `out` (a file or the response). progress(leads) now and then. */
export async function writeLeadsCsv(out, ws, query, progress = () => {}) {
  await put(out, '﻿' + csvLine(LEAD_HEADERS));
  let n = 0;
  // only the leads paid for (a locked lead is never exported)
  for await (const l of leadsCursor(ws, query, { limit: NO_LIMIT, extra: await paidLeadFilter(ws) })) {
    await put(out, csvLine(leadRow(l)));
    if (++n % 2000 === 0) await progress({ leads: n });
  }
  await progress({ leads: n });
  return { leads: n };
}

/** Every matching lead (sheet Leads) and all their ads (sheet Ads) as Excel into `out`. */
export async function writeLeadsXlsx(out, ws, query, progress = () => {}) {
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  wb.creator = 'FB Ad Lead Finder';
  // one "sheet" that goes on in a new sheet whenever Excel's row limit is reached
  const sheet = (name, headers, widths) => {
    let ws2 = null;
    let rows = 0;
    let part = 0;
    const open = () => {
      if (ws2) ws2.commit();
      part++;
      ws2 = wb.addWorksheet(part === 1 ? name : `${name} (${part})`, { views: [{ state: 'frozen', ySplit: 1 }] });
      ws2.columns = headers.map((_, i) => ({ width: widths[i] || 16 }));
      ws2.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
      const head = ws2.addRow(headers);
      head.font = { bold: true };
      head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
      head.commit();
      rows = 0;
    };
    return {
      add(row) {
        if (!ws2 || rows >= SHEET_ROWS) open();
        const added = ws2.addRow(row.map((v) => (typeof v === 'string' && v.length > MAX_CELL ? `${v.slice(0, MAX_CELL)}…` : v)));
        added.eachCell((cell) => {
          if (typeof cell.value === 'string' && /^https?:\/\//.test(cell.value) && !cell.value.includes(', ') && cell.value.length < 2000) {
            cell.value = { text: cell.value, hyperlink: cell.value };
            cell.font = { color: { argb: 'FF0563C1' }, underline: true };
          }
        });
        added.commit();
        rows++;
      },
      done() {
        if (!ws2) open(); // an empty export still has its header row
        ws2.commit();
      },
    };
  };
  const leads = sheet('Leads', LEAD_HEADERS, LEAD_WIDTHS);
  const pageIds = [];
  const pageKeywords = new Map();
  let n = 0;
  // only the leads paid for (a locked lead is never exported)
  for await (const l of leadsCursor(ws, query, { limit: NO_LIMIT, extra: await paidLeadFilter(ws) })) {
    leads.add(leadRow(l));
    pageIds.push(l.pageId);
    pageKeywords.set(l.pageId, new Set(l.keywords || []));
    if (++n % 2000 === 0) await progress({ leads: n });
  }
  leads.done();
  await progress({ leads: n, phase: 'ads' });
  const ads = sheet('Ads', AD_HEADERS, AD_WIDTHS);
  let a = 0;
  for (let i = 0; i < pageIds.length; i += 1000) {
    for await (const ad of col('ads').find({ pageId: { $in: pageIds.slice(i, i + 1000) } }).sort({ pageId: 1 })) {
      ads.add(adRow(ad, pageKeywords.get(ad.pageId)));
      if (++a % 5000 === 0) await progress({ leads: n, ads: a, phase: 'ads' });
    }
  }
  ads.done();
  await progress({ leads: n, ads: a, phase: 'saving' });
  await wb.commit();
  return { leads: n, ads: a };
}

// ---------------- the background jobs ----------------
const fileOf = (id) => path.join(DIR, `${id}.part`);
let running = 0;
const BUILD_MAX = Number(process.env.EXPORT_BUILD_MAX) || 2;

const dto = (d) => ({
  id: d._id, kind: d.kind, state: d.state, total: d.total, leads: d.leads || 0, ads: d.ads || 0, phase: d.phase || 'leads',
  bytes: d.bytes || 0, error: d.error || undefined, createdAt: d.createdAt, readyAt: d.readyAt || undefined, fileName: d.fileName,
});

/** A build whose process went away (restart, deploy) is failed, not "building" for ever. */
async function fresh(d) {
  if (d && d.state === 'building' && Date.now() - new Date(d.beatAt).getTime() > 90e3) {
    const error = 'The server restarted while the file was being made — press Export again';
    await col('exportjobs').updateOne({ _id: d._id, state: 'building' }, { $set: { state: 'failed', error } });
    return { ...d, state: 'failed', error };
  }
  return d;
}

export async function startExportJob({ ws, userId, kind, query }) {
  const busy = await fresh(await col('exportjobs').findOne({ workspaceId: ws, state: 'building' }, { sort: { createdAt: -1 } }));
  if (busy?.state === 'building') return dto(busy); // one at a time per account: show the one that is running
  if (running >= BUILD_MAX) throw Object.assign(new Error('The server is making other big exports right now — try again in a minute'), { status: 429 });
  await fs.promises.mkdir(DIR, { recursive: true });
  const id = crypto.randomBytes(10).toString('hex');
  const now = new Date();
  const total = await countLeads(buildFilter(ws, query), query);
  const doc = {
    _id: id, workspaceId: ws, userId, kind, query, state: 'building', total, leads: 0, ads: 0, phase: 'leads', bytes: 0,
    fileName: `fb-leads-${now.toISOString().slice(0, 10)}.${kind}`, createdAt: now, beatAt: now, expiresAt: new Date(now.getTime() + KEEP_MS),
  };
  await col('exportjobs').insertOne(doc);
  running++;
  (async () => {
    const out = fs.createWriteStream(fileOf(id));
    // alive, even while one long step (saving a big workbook) sends no progress
    const beat = setInterval(() => col('exportjobs').updateOne({ _id: id, state: 'building' }, { $set: { beatAt: new Date(), bytes: out.bytesWritten } }).catch(() => {}), 20e3);
    let last = 0;
    const progress = async (p) => {
      if (Date.now() - last < 1500) return;
      last = Date.now();
      await col('exportjobs').updateOne({ _id: id }, { $set: { ...p, bytes: out.bytesWritten, beatAt: new Date() } });
    };
    try {
      const r = kind === 'xlsx' ? await writeLeadsXlsx(out, ws, query, progress) : await writeLeadsCsv(out, ws, query, progress);
      if (kind !== 'xlsx') out.end();
      if (!out.writableFinished) await once(out, 'finish');
      await col('exportjobs').updateOne({ _id: id }, { $set: { state: 'ready', ...r, phase: 'done', bytes: out.bytesWritten, readyAt: new Date(), beatAt: new Date() } });
    } catch (e) {
      out.destroy();
      fs.promises.rm(fileOf(id), { force: true }).catch(() => {});
      await col('exportjobs').updateOne({ _id: id }, { $set: { state: 'failed', error: 'The file could not be made — press Export again', beatAt: new Date() } });
      await log('warn', `Export ${id} failed: ${e.message}`).catch(() => {});
    } finally {
      clearInterval(beat);
      running--;
    }
  })();
  return dto(doc);
}

export async function exportStatus(ws, id) {
  const d = await fresh(await col('exportjobs').findOne({ _id: String(id || ''), workspaceId: ws }));
  return d ? dto(d) : null;
}

/** The latest export of the last hour that was not downloaded yet (or is still being made). */
export async function currentExport(ws) {
  const d = await fresh(await col('exportjobs').findOne({ workspaceId: ws, createdAt: { $gt: new Date(Date.now() - 3600e3) }, downloadedAt: { $exists: false }, state: { $ne: 'failed' } }, { sort: { createdAt: -1 } }));
  return d ? dto(d) : null;
}

export async function sendExport(ws, id, res) {
  const d = await col('exportjobs').findOne({ _id: String(id || ''), workspaceId: ws });
  if (!d || d.state !== 'ready') return res.status(404).json({ error: d?.state === 'building' ? 'The file is still being made' : 'This export is not there any more — press Export again' });
  const st = await fs.promises.stat(fileOf(d._id)).catch(() => null);
  if (!st) return res.status(410).json({ error: 'This file is gone (the server restarted) — press Export again' });
  res.set({
    'Content-Type': d.kind === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8',
    'Content-Length': String(st.size), 'Content-Disposition': `attachment; filename="${d.fileName}"`, 'Cache-Control': 'private, no-store',
  });
  col('exportjobs').updateOne({ _id: d._id }, { $set: { downloadedAt: new Date() } }).catch(() => {});
  fs.createReadStream(fileOf(d._id)).pipe(res);
}

// old files leave the disk: past their time, or a newer export of the same account was made
async function sweep() {
  const names = await fs.promises.readdir(DIR).catch(() => []);
  const ids = names.filter((n) => n.endsWith('.part')).map((n) => n.slice(0, -5));
  if (!ids.length) return;
  const keep = new Set((await col('exportjobs').find({ _id: { $in: ids }, expiresAt: { $gt: new Date() }, state: { $ne: 'failed' } }).project({ _id: 1 }).toArray()).map((d) => d._id));
  for (const id of ids) {
    if (keep.has(id)) continue;
    const st = await fs.promises.stat(fileOf(id)).catch(() => null);
    if (st && Date.now() - st.mtimeMs > 5 * 60e3) await fs.promises.rm(fileOf(id), { force: true }).catch(() => {});
  }
}
let swept = false;
export function startExportSweep() {
  if (swept) return;
  swept = true;
  setInterval(() => sweep().catch(() => {}), 10 * 60e3).unref();
  // the database may not be connected yet when this module loads
  setTimeout(() => {
    sweep().catch(() => {});
    Promise.all([
      col('exportjobs').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      col('exportjobs').createIndex({ workspaceId: 1, createdAt: -1 }),
    ]).catch(() => {});
  }, 30e3).unref();
}
