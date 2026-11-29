import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Coffee, FileUp, FolderOpen, Pause, Play, Square, Timer, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import { Badge, Button, Modal, Progress } from './ui';

const MAX_FILE_MB = 20;

/** Seconds as "45 sec", "5 min", "1 h 20 min". */
export function duration(sec) {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} sec`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** How long adding the whole list takes with this pacing (the reading itself goes at the proxy settings' pace). */
export function addingTime(total, { batchSize, gapSec, bigEvery, bigGapSec }) {
  let sec = 0;
  for (let from = 0; from + batchSize < total; from += batchSize) {
    const to = from + batchSize;
    const crossed = bigEvery > 0 && Math.floor(to / bigEvery) > Math.floor(from / bigEvery);
    sec += crossed ? Math.max(gapSec, bigGapSec) : gapSec;
  }
  return sec;
}

/** A number box with a seconds / minutes choice. */
function WaitInput({ id, label, hint, value, unit, onValue, onUnit }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex gap-2">
        <input id={id} type="number" min={0} inputMode="numeric" className="input min-w-0 flex-1 tabular-nums" value={value} onChange={(e) => onValue(e.target.value)} />
        <select aria-label={`${label} — unit`} className="input w-32 shrink-0" value={unit} onChange={(e) => onUnit(e.target.value)}>
          <option value="sec">seconds</option>
          <option value="min">minutes</option>
        </select>
      </div>
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

function Stat({ label, value, tone = 'text-slate-800 dark:text-slate-100' }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <span className={cn('mt-0.5 block font-display text-xl font-extrabold tabular-nums', tone)}>{formatNumber(value)}</span>
    </div>
  );
}

/** Paste links → Upload file: pick a CSV/TXT, see what is in it, set the batches, start. */
export function UploadLinksModal({ open, onClose, onStarted }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null); // { name, kind, text }
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [batchSize, setBatchSize] = useState('1000');
  const [gap, setGap] = useState('30');
  const [gapUnit, setGapUnit] = useState('sec');
  const [bigEvery, setBigEvery] = useState('10000');
  const [bigGap, setBigGap] = useState('5');
  const [bigGapUnit, setBigGapUnit] = useState('min');

  useEffect(() => {
    if (open) return;
    setFile(null);
    setPreview(null);
    setName('');
    if (fileRef.current) fileRef.current.value = '';
  }, [open]);

  const secs = (v, unit) => Math.max(0, Number(v) || 0) * (unit === 'min' ? 60 : 1);
  const pacing = useMemo(
    () => ({ batchSize: Math.max(1, Math.round(Number(batchSize) || 0)), gapSec: secs(gap, gapUnit), bigEvery: Math.max(0, Math.round(Number(bigEvery) || 0)), bigGapSec: secs(bigGap, bigGapUnit) }),
    [batchSize, gap, gapUnit, bigEvery, bigGap, bigGapUnit],
  );

  const pick = async (f) => {
    if (!f) return;
    if (f.size > MAX_FILE_MB * 1024 * 1024) return toast.error(`The file is bigger than ${MAX_FILE_MB} MB`);
    const kind = /\.csv$/i.test(f.name) ? 'csv' : 'txt';
    const text = await f.text();
    setFile({ name: f.name, kind, text });
    setName(f.name.replace(/\.(csv|txt)$/i, '').slice(0, 120));
    setPreview(null);
    setChecking(true);
    try {
      setPreview(await api('/links/drip/preview', { method: 'POST', body: { text, kind } }));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setChecking(false);
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      const r = await api('/links/drip', { method: 'POST', body: { text: file.text, kind: file.kind, name, ...pacing } });
      toast.success(`"${r.name}" — ${formatNumber(r.total)} Pages`, { description: `${formatNumber(Math.min(pacing.batchSize, r.total))} go in now, the rest batch by batch.` });
      onStarted?.();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const p = preview;
  const batches = p ? Math.ceil(p.valid / pacing.batchSize) : 0;
  const tooSmallBreak = pacing.bigEvery > 0 && pacing.bigEvery < pacing.batchSize;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload a file of Page links"
      width="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={start} loading={busy} disabled={!p?.valid || checking || busy}>
            {!busy && <Play className="h-4 w-4" />} {p?.valid ? `Start — ${formatNumber(p.valid)} Pages` : 'Start'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <input ref={fileRef} id="linkfile" type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          <label
            htmlFor="linkfile"
            className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-white/10 dark:hover:bg-white/5"
          >
            <FileUp className="h-6 w-6 shrink-0 text-indigo-500" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{file ? file.name : 'Choose a CSV or TXT file'}</span>
              <span className="block text-xs text-slate-500">
                {file ? (file.kind === 'csv' ? 'CSV — the Facebook links in any column are taken' : 'TXT — one link per line') : `Up to ${formatNumber(100000)} links · ${MAX_FILE_MB} MB`}
              </span>
            </span>
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-300">{file ? 'Change' : 'Browse'}</span>
          </label>
        </div>

        {checking && <p className="text-sm text-slate-500">Reading the file…</p>}
        {p && (
          <div aria-live="polite">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Pages" value={p.valid} tone="text-emerald-600 dark:text-emerald-400" />
              <Stat label="Duplicates" value={p.duplicates} />
              <Stat label="Not a Page" value={p.invalidCount} tone={p.invalidCount ? 'text-rose-600 dark:text-rose-400' : undefined} />
              <Stat label="Lines without a link" value={p.noLink} />
            </div>
            {p.tooMany > 0 && (
              <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Only the first {formatNumber(p.max)} are taken — upload the other {formatNumber(p.tooMany)} as a second file.
              </p>
            )}
            {p.invalid?.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer font-semibold text-rose-700 dark:text-rose-300">Why {formatNumber(p.invalidCount)} line{p.invalidCount === 1 ? " is" : "s are"} skipped</summary>
                <ul className="mt-1 max-h-40 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 dark:divide-white/5 dark:border-white/10">
                  {p.invalid.map((x, i) => (
                    <li key={i} className="flex gap-3 px-3 py-1.5">
                      <span className="min-w-0 flex-1 truncate font-mono" title={x.input}>{x.input}</span>
                      <span className="shrink-0 text-rose-600 dark:text-rose-300">{x.reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        <div>
          <label htmlFor="dname" className="label">Name of the list</label>
          <input id="dname" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bought page links — November" />
        </div>

        <fieldset className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
          <legend className="px-1 text-sm font-bold">How fast the links go in</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bsize" className="label">Batch size</label>
              <input id="bsize" type="number" min={1} max={10000} inputMode="numeric" className="input tabular-nums" value={batchSize} onChange={(e) => setBatchSize(e.target.value)} />
              <p className="mt-1 text-[11px] text-slate-500">Links added at a time</p>
            </div>
            <WaitInput id="bgap" label="Wait after each batch" value={gap} unit={gapUnit} onValue={setGap} onUnit={setGapUnit} />
            <div>
              <label htmlFor="bevery" className="label">Long break after every</label>
              <input id="bevery" type="number" min={0} inputMode="numeric" className="input tabular-nums" value={bigEvery} onChange={(e) => setBigEvery(e.target.value)} />
              <p className="mt-1 text-[11px] text-slate-500">links · 0 = no long break</p>
            </div>
            <WaitInput id="bbig" label="Long break" value={bigGap} unit={bigGapUnit} onValue={setBigGap} onUnit={setBigGapUnit} />
          </div>
          {tooSmallBreak && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">The long break comes at most once per batch — it will be after every {formatNumber(pacing.batchSize)}.</p>}
          {p?.valid > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-900 dark:bg-indigo-500/10 dark:text-indigo-100">
              <Timer className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {formatNumber(batches)} batch{batches === 1 ? '' : 'es'} — all added in about <b>{duration(addingTime(p.valid, pacing))}</b>. The Pages are read at the speed set in Settings → Worker / Proxy, the same as always.
              </span>
            </p>
          )}
        </fieldset>
      </div>
    </Modal>
  );
}

const STATE = {
  running: ['Adding', 'indigo'],
  paused: ['Paused', 'amber'],
  done: ['All added', 'emerald'],
  cancelled: ['Cancelled', 'slate'],
};

/** Paste links: the uploaded files, with how far each is and Pause / Resume / Cancel. */
export function UploadsCard({ drips, onChange }) {
  const [busy, setBusy] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!drips?.length) return null;

  const act = async (d, action) => {
    if (action === 'cancel' && !window.confirm(`Cancel "${d.name}"? The ${formatNumber(d.sent)} Pages already added stay; the other ${formatNumber(d.total - d.sent)} are never added.`)) return;
    setBusy(`${d.id}:${action}`);
    try {
      await api(`/links/drips/${d.id}/${action}`, { method: 'POST' });
      onChange?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display font-bold"><Upload className="h-4 w-4 text-indigo-500" aria-hidden="true" /> Uploaded files</h2>
      <ul className="divide-y divide-slate-100 dark:divide-white/5">
        {drips.map((d) => {
          const [label, tone] = STATE[d.state] || [d.state, 'slate'];
          const left = d.nextAt ? Math.max(0, (new Date(d.nextAt).getTime() - Date.now()) / 1000) : 0;
          const open = d.state === 'running' || d.state === 'paused';
          return (
            <li key={d.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{d.name}</p>
                <Badge tone={tone} dot={d.state === 'running' ? 'pulse' : false}>{label}</Badge>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <Progress value={d.total ? (d.sent / d.total) * 100 : 0} />
                  <span className="mt-1 block text-[11px] tabular-nums text-slate-500">
                    Added {formatNumber(d.sent)}/{formatNumber(d.total)} · batch {formatNumber(d.batches)}/{formatNumber(d.totalBatches)}
                  </span>
                </div>
                <div>
                  <Progress value={d.total ? (d.read / d.total) * 100 : 0} />
                  <span className="mt-1 block text-[11px] tabular-nums text-slate-500">Read {formatNumber(d.read)}/{formatNumber(d.total)}</span>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {d.state === 'running' && d.sent < d.total && (
                  <span className="inline-flex items-center gap-1">
                    {d.longBreak ? <Coffee className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> : <Timer className="h-3.5 w-3.5" aria-hidden="true" />}
                    {left > 1 ? `${d.longBreak ? 'Long break — next' : 'Next'} batch in ${duration(left)}` : 'Adding the next batch…'}
                  </span>
                )}
                {d.state === 'done' && <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> All added {timeAgo(d.doneAt)}</span>}
                {d.lastError && <span className="text-rose-600">Trying again: {d.lastError}</span>}
                <span className="text-slate-400">
                  {formatNumber(d.batchSize)} at a time · {duration(d.gapSec)} wait{d.bigEvery ? ` · ${duration(d.bigGapSec)} break every ${formatNumber(d.bigEvery)}` : ''}
                </span>
                <span className="ml-auto flex gap-1">
                  {d.state === 'running' && <Button size="sm" variant="ghost" onClick={() => act(d, 'pause')} loading={busy === `${d.id}:pause`}><Pause className="h-3.5 w-3.5" /> Pause</Button>}
                  {d.state === 'paused' && <Button size="sm" variant="soft" onClick={() => act(d, 'resume')} loading={busy === `${d.id}:resume`}><Play className="h-3.5 w-3.5" /> Resume</Button>}
                  {open && <Button size="sm" variant="ghost" onClick={() => act(d, 'cancel')} loading={busy === `${d.id}:cancel`}><Square className="h-3.5 w-3.5" /> Cancel</Button>}
                  <Link to={`/projects/${d.projectId}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10">
                    <FolderOpen className="h-3.5 w-3.5" /> Open
                  </Link>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
