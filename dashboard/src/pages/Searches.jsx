import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Check, CheckCircle2, CircleStop, Clock, ExternalLink, FileSearch, FolderOpen, Hourglass, Info, Link2, Loader2, Lock, Play, RotateCw, Search, Sparkles, Trash2, X,
} from 'lucide-react';
import { api, extensionHere, kickExtension } from '../lib/api';
import CountryPicker from '../components/CountryPicker';
import { clockTime, cn, formatNumber, timeAgo } from '../lib/utils';
import { Button, EmptyState, Modal, PageHeader, Progress, ShimmerButton, Skeleton } from '../components/ui';
import { useStats } from '../components/Layout';
import { useAuth } from '../lib/auth';
import AdFilters, { EMPTY_FILTERS, filterSummary } from '../components/AdFilters';

// the last filters used stay for next time (this browser only)
const savedFilters = () => {
  try {
    return { ...EMPTY_FILTERS, ...JSON.parse(localStorage.getItem('fblf:adFilters') || '{}') };
  } catch {
    return EMPTY_FILTERS;
  }
};

const splitKeywords = (text) => text.split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
// Facebook's total counts every version of an ad, the list one card per ad — shown next to the ads so the two compare
const withVersions = (j) => (j.versionsSeen > (j.adsSeen || 0) ? ` (${formatNumber(j.versionsSeen)} with versions)` : '');

/** Where a search is: waiting → collecting ads → reading pages → done (or stopped). */
function stageOf(j) {
  if (j.phase === 'queued') return 'waiting';
  if (j.phase === 'collecting') return 'collecting';
  if (j.pending > 0) return 'reading';
  // stopped: the search itself, or pages of it that Stop cancelled (a paste of links has no search to stop)
  if (j.phase === 'stopped' || j.stoppedPages > 0) return 'stopped';
  return 'done';
}
const STAGE = {
  waiting: { label: 'Waiting', icon: Hourglass, dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', chip: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200' },
  collecting: { label: 'Collecting ads', icon: Loader2, dot: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-300', chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200' },
  reading: { label: 'Reading pages', icon: FileSearch, dot: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-300', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200' },
  done: { label: 'Done', icon: CheckCircle2, dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-300', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200' },
  stopped: { label: 'Stopped', icon: CircleStop, dot: 'bg-rose-400', text: 'text-rose-600 dark:text-rose-300', chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200' },
};

const END_SHORT = {
  'fb-end': ['Reached the end of the results', 'text-emerald-600 dark:text-emerald-400'],
  'max-ads': ['Reached your max ads', 'text-emerald-600 dark:text-emerald-400'],
  'no-new-ads': ['No more new ads', 'text-slate-500'],
  failures: ['Facebook slowed it down', 'text-amber-600 dark:text-amber-400'],
};

function StageChip({ stage }) {
  const s = STAGE[stage];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold', s.chip)}>
      <s.icon className={cn('h-3.5 w-3.5', stage === 'collecting' && 'animate-spin')} aria-hidden="true" />
      {s.label}
    </span>
  );
}

// ---------------- keywords as chips ----------------
const MAX_KEYWORDS = 500; // the server allows the same (routes.js)
function KeywordInput({ value, onChange, inputRef, invalid, onSubmit }) {
  const [text, setText] = useState('');
  const add = (raw) => {
    const have = new Set(value.map((k) => k.toLowerCase()));
    const next = [...value];
    let dupes = 0;
    for (const k of splitKeywords(raw)) {
      if (have.has(k.toLowerCase())) dupes++;
      else {
        have.add(k.toLowerCase());
        next.push(k.slice(0, 200));
      }
    }
    if (dupes) toast.message(`${dupes} keyword${dupes > 1 ? 's were' : ' was'} already in the list`);
    if (next.length > MAX_KEYWORDS) toast.message(`Only the first ${MAX_KEYWORDS} keywords were added — start the rest as a second batch`);
    onChange(next.slice(0, MAX_KEYWORDS));
  };
  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={cn(
        'flex min-h-[132px] max-h-[320px] overflow-y-auto w-full cursor-text flex-wrap content-start items-start gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-sm transition hover:border-slate-300 focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5',
        invalid && 'border-rose-400 focus-within:border-rose-500',
      )}
    >
      <AnimatePresence initial={false}>
        {value.map((k, i) => (
          <motion.span
            key={k}
            layout
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-1.5 text-sm font-semibold text-indigo-800 shadow-[0_1px_2px_rgba(24,22,42,0.06)] ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-100 dark:ring-indigo-500/30"
          >
            <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-1 text-[10px] font-bold text-white">{i + 1}</span>
            {k}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((x) => x !== k));
              }}
              aria-label={`Remove ${k}`}
              className="rounded-full p-0.5 text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.span>
        ))}
      </AnimatePresence>
      <input
        id="kw"
        ref={inputRef}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,\n]/.test(v)) {
            add(v);
            setText('');
          } else setText(v);
        }}
        onPaste={(e) => {
          const t = e.clipboardData.getData('text');
          if (/[,\n]/.test(t)) {
            e.preventDefault();
            add(text + t);
            setText('');
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (text.trim()) add(text);
            setText('');
            onSubmit(text);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (text.trim()) add(text);
            setText('');
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => {
          if (text.trim()) add(text);
          setText('');
        }}
        placeholder={value.length ? 'Add another…' : 'Type a keyword and press Enter — or paste a list'}
        className="min-w-[200px] flex-1 border-0 bg-transparent p-1 text-sm outline-none focus:ring-0"
        aria-invalid={invalid}
        aria-describedby="kw-help kw-err"
      />
    </div>
  );
}

// ---------------- the board: what runs now, what comes next ----------------
function BoardCard({ j, stage, position, onStop, onRemove, admin }) {
  const s = STAGE[stage];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
        'rounded-xl border bg-white p-3 shadow-sm dark:bg-slate-900',
        stage === 'collecting' ? 'border-indigo-300 ring-2 ring-indigo-500/15 dark:border-indigo-500/40' : 'border-slate-200 dark:border-white/10',
      )}
    >
      <div className="flex items-start gap-2">
        {position != null && (
          <span className="flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-md bg-slate-100 px-1 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">#{position}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight" title={j.keyword}>
            {j.kind === 'links' && <Link2 className="mr-1 inline h-3.5 w-3.5 text-sky-500" aria-label="Pasted links" />}
            {j.keyword}
          </p>
          <p className="text-[11px] text-slate-500">
            {j.kind === 'links' ? 'Pasted links' : j.country}
            {j.minAds > 1 && ` · ${j.minAds}+ ads per page`}
            {filterSummary(j.filters) && ` · ${filterSummary(j.filters)}`}
            {stage === 'waiting' && ` · added ${timeAgo(j.createdAt)}`}
            {stage === 'collecting' && j.startedAt && ` · started ${timeAgo(j.startedAt)}`}
            {admin && stage === 'collecting' && j.pc && <span className="font-semibold text-indigo-600 dark:text-indigo-300"> · on {j.pc}</span>}
            {stage === 'done' && ` · ${timeAgo(j.collectedAt || j.createdAt)}`}
          </p>
        </div>
        {stage === 'waiting' && (
          <button onClick={() => onRemove(j)} title="Remove from the queue" aria-label={`Remove ${j.keyword} from the queue`} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {stage === 'collecting' && (() => {
        const collected = j.adsSeen || 0;
        const totalOnFb = j.totalResults != null ? Math.max(j.totalResults, collected) : null;
        const target = totalOnFb != null && totalOnFb > 0 ? Math.min(j.maxAds || 20000, totalOnFb) : (j.maxAds || 20000);
        const remaining = totalOnFb != null ? Math.max(0, target - collected) : null;
        const progressPct = Math.min(100, pct(collected, target));
        const etaMin = remaining != null && remaining > 0 ? Math.max(1, Math.ceil(remaining / 750)) : null;
        return (
          <div className="mt-2.5">
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-50 p-2 text-center ring-1 ring-inset ring-slate-200/70 dark:bg-white/[0.04] dark:ring-white/10">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">FB Results</div>
                <div className="mt-0.5 text-xs font-extrabold tabular-nums text-slate-800 dark:text-slate-100">
                  {totalOnFb != null ? formatNumber(totalOnFb) : <span className="text-[11px] font-medium text-slate-400">Scanning…</span>}
                </div>
              </div>
              <div className="border-x border-slate-200/70 px-1 dark:border-white/10">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">Collected</div>
                <div className="mt-0.5 text-xs font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {formatNumber(collected)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">Remaining</div>
                <div className="mt-0.5 text-xs font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                  {remaining != null ? formatNumber(remaining) : '…'}
                </div>
              </div>
            </div>

            <div className="mt-2 flex items-baseline justify-between text-[11px]">
              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                {progressPct}% {totalOnFb != null ? `of ${formatNumber(target)} target` : `of max ${formatNumber(j.maxAds)}`}
              </span>
              <span className="text-slate-500">
                {etaMin ? `~${etaMin} min left · ` : ''}max {formatNumber(j.maxAds)}
              </span>
            </div>
            <div className="mt-1"><Progress value={progressPct} /></div>
            {j.tabHidden && (
              <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] font-semibold leading-snug text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                Waiting — the Ad Library tab{admin && j.pc ? ` on ${j.pc}` : ''} is in the background. Bring it to the front: Facebook only loads more ads while it is visible.
              </p>
            )}
            {j.stuckNote && !j.tabHidden && (
              <p className="mt-2 rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] font-semibold leading-snug text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                {admin ? j.stuckNote : 'Retrying connection in the background…'}
              </p>
            )}
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                <b className="text-slate-700 dark:text-slate-200">{formatNumber(j.pageCount)}</b> pages found{j.scraped > 0 ? ` · ${formatNumber(j.scraped)} read` : ''}
              </span>
              <button onClick={() => onStop(j)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
                <CircleStop className="h-3 w-3" /> Stop
              </button>
            </div>
          </div>
        );
      })()}
      {stage === 'reading' && (
        <div className="mt-2.5">
          {j.adsSeen > 0 && (
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Ads collected: <b className=" tabular-nums text-slate-700 dark:text-slate-200">{formatNumber(j.adsSeen)}</b>{withVersions(j)}{j.totalResults != null ? ` of ${formatNumber(j.totalResults)} on FB` : ''}</span>
              <span className="text-emerald-600 dark:text-emerald-400">0 left</span>
            </div>
          )}
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-sky-700 dark:text-sky-300">{formatNumber(j.scraped)}/{formatNumber(j.pageCount)} pages read</span>
            <span className="text-slate-500">{formatNumber(j.withContact)} with contact</span>
          </div>
          <div className="mt-1"><Progress value={pct(j.scraped, j.pageCount)} /></div>
        </div>
      )}
      {stage === 'done' && (
        <div className="mt-2 space-y-0.5 text-xs">
          <p>
            <b className="text-emerald-700 dark:text-emerald-300">{formatNumber(j.withContact)}</b>{' '}
            <span className="text-slate-500">contacts from {formatNumber(j.pageCount)} pages</span>
          </p>
          {j.adsSeen > 0 && (
            <p className="text-[11px] text-slate-400">
              {formatNumber(j.adsSeen)} ads collected{withVersions(j)}{j.totalResults != null ? ` of ${formatNumber(j.totalResults)} on FB` : ''}
            </p>
          )}
          {j.endReasonText && <p className="text-[11px] text-slate-400">Ended: {j.endReasonText}</p>}
        </div>
      )}
      {j.projectId && stage !== 'waiting' && (
        <Link to={`/projects/${j.projectId}`} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline dark:text-indigo-400">
          <FolderOpen className="h-3 w-3" /> Open project
        </Link>
      )}
    </motion.div>
  );
}

function Board({ jobs, onStop, onRemove, admin, server }) {
  const recent = Date.now() - 6 * 3600e3;
  const cols = {
    waiting: jobs.filter((j) => stageOf(j) === 'waiting').sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)),
    collecting: jobs.filter((j) => stageOf(j) === 'collecting'),
    reading: jobs.filter((j) => stageOf(j) === 'reading'),
    done: jobs.filter((j) => stageOf(j) === 'done' && new Date(j.collectedAt || j.createdAt) > recent).slice(0, 6),
  };
  const active = cols.waiting.length + cols.collecting.length + cols.reading.length;
  if (!active) return null;
  const pagesLeft = cols.reading.reduce((a, j) => a + (j.pending || 0), 0) + cols.collecting.reduce((a, j) => a + Math.max(0, j.pageCount - j.scraped), 0);
  const order = ['waiting', 'collecting', 'reading', 'done'];
  const hint = {
    waiting: server
      ? 'Starts on the server within seconds — many run side by side; when others are waiting too, everyone takes turns'
      : 'Your Chrome extension takes them one after the other, in this order',
    collecting: server ? 'Cloud engine scanning the Meta Ad Library in background' : 'Your Chrome extension is collecting in the Ad Library',
    reading: "Server reading each advertiser's page for phone, WhatsApp & email",
    done: 'Finished in the last 6 hours',
  };
  return (
    <section className="mt-8" aria-labelledby="board-h">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 id="board-h" className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400/70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-indigo-500" />
          </span>
          Working now
        </h2>
        <p className="text-xs text-slate-500">
          {active} search{active > 1 ? 'es' : ''} in progress{pagesLeft > 0 && <> · <b className="text-slate-700 dark:text-slate-200">{formatNumber(pagesLeft)}</b> pages left to read</>} · updates every 5 s
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {order.map((stage, i) => {
          const s = STAGE[stage];
          const list = cols[stage];
          return (
            <div key={stage} className="relative rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="mb-3 flex items-center gap-2 px-1">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white', s.dot)}>{i + 1}</span>
                <span className={cn('text-sm font-bold', s.text)}>{s.label}</span>
                <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">{list.length}</span>
              </div>
              <p className="-mt-2 mb-3 px-1 text-[11px] text-slate-500">{hint[stage]}</p>
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
                <AnimatePresence initial={false}>
                  {list.map((j, idx) => (
                    <BoardCard key={j.id} j={j} stage={stage} position={stage === 'waiting' ? idx + 1 : null} onStop={onStop} onRemove={onRemove} admin={admin} />
                  ))}
                </AnimatePresence>
                {!list.length && <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400 dark:border-white/10">Nothing here</p>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- batches: the keywords started together ----------------
const CHIP = {
  done: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/25', label: 'done' },
  running: { icon: Loader2, spin: true, cls: 'bg-indigo-50 text-indigo-800 ring-indigo-200 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-200 dark:ring-indigo-500/25', label: 'collecting ads' },
  waiting: { icon: Clock, cls: 'bg-slate-50 text-slate-700 ring-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10', label: 'waiting' },
  stopped: { icon: CircleStop, cls: 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/25', label: 'stopped' },
};
const chipState = (phase) => (phase === 'queued' ? 'waiting' : phase === 'collecting' ? 'running' : phase === 'stopped' ? 'stopped' : 'done');
const SHOW_CHIPS = 8;

/** A ring that fills with the share of keywords done — the number in the middle is that share. */
function BatchRing({ done, running, stopped, total }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const seg = (n) => (n / total) * c;
  const arcs = [
    [done, 'stroke-emerald-500'],
    [running, 'stroke-indigo-500'],
    [stopped, 'stroke-rose-400'],
  ];
  let offset = 0;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="relative h-14 w-14 shrink-0" role="img" aria-label={`${pct}% done`}>
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" strokeWidth="5" className="stroke-slate-100 dark:stroke-white/10" />
        {arcs.map(([n, cls]) => {
          if (!n) return null;
          const el = <circle key={cls} cx="24" cy="24" r={r} fill="none" strokeWidth="5" strokeLinecap="butt" className={cls} strokeDasharray={`${seg(n)} ${c}`} strokeDashoffset={-offset} />;
          offset += seg(n);
          return el;
        })}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[13px] font-extrabold tabular-nums">{pct}%</span>
    </div>
  );
}

function BatchCard({ b, onRestart }) {
  const [open, setOpen] = useState(false);
  const running = b.waiting + b.collecting;
  const items = b.items || b.keywords.map((keyword) => ({ keyword, phase: 'collected' }));
  // stopped first, then running, waiting, done — what needs attention is in front
  const order = { stopped: 0, running: 1, waiting: 2, done: 3 };
  const sorted = [...items].sort((x, y) => order[chipState(x.phase)] - order[chipState(y.phase)]);
  const shown = open ? sorted : sorted.slice(0, SHOW_CHIPS);
  const allDone = b.done === b.total;
  return (
    <li
      className={cn(
        'card relative flex flex-col gap-3 overflow-hidden p-4 transition-shadow hover:shadow-md',
        b.stopped > 0 && 'ring-1 ring-rose-200 dark:ring-rose-500/30',
        running > 0 && 'ring-1 ring-indigo-200 dark:ring-indigo-500/30',
      )}
    >
      {running > 0 && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-indigo-500 via-cyan-400 to-indigo-500 motion-safe:animate-pulse" />}
      <div className="flex items-center gap-3">
        <BatchRing done={b.done} running={running} stopped={b.stopped} total={b.total} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold leading-tight">
            {b.total} keywords
            {allDone && <CheckCircle2 className="ml-1.5 inline h-4 w-4 align-[-2px] text-emerald-500" aria-label="all done" />}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {clockTime(b.at)} <span className="text-slate-300 dark:text-slate-600">·</span> {timeAgo(b.at)}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-2.5 text-[11px] font-semibold tabular-nums">
            {b.done > 0 && <span className="text-emerald-600 dark:text-emerald-400">● {b.done} done</span>}
            {b.collecting > 0 && <span className="text-indigo-600 dark:text-indigo-300">● {b.collecting} collecting</span>}
            {b.waiting > 0 && <span className="text-slate-500">● {b.waiting} waiting</span>}
            {b.stopped > 0 && <span className="text-rose-600 dark:text-rose-300">● {b.stopped} stopped</span>}
          </p>
        </div>
      </div>

      <ul className="flex flex-wrap gap-1.5" aria-label="Keywords of this batch">
        {shown.map((it, i) => {
          const st = chipState(it.phase);
          const C = CHIP[st];
          const inner = (
            <>
              <C.icon className={cn('h-3 w-3 shrink-0', C.spin && 'animate-spin')} aria-hidden="true" />
              <span className="max-w-[180px] truncate">{it.keyword}</span>
            </>
          );
          const cls = cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition', C.cls);
          return (
            <li key={it.id || i}>
              {it.projectId ? (
                <Link to={`/projects/${it.projectId}`} className={cls} title={`${it.keyword} — ${C.label} · open its project`}>
                  {inner}
                </Link>
              ) : (
                <span className={cls} title={`${it.keyword} — ${C.label}`}>{inner}</span>
              )}
            </li>
          );
        })}
        {sorted.length > SHOW_CHIPS && (
          <li>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="inline-flex items-center rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-white/15"
            >
              {open ? 'Show less' : `+${sorted.length - SHOW_CHIPS} more`}
            </button>
          </li>
        )}
      </ul>

      {b.stopped > 0 && (
        <div className="mt-auto flex items-center justify-between gap-2 rounded-xl bg-rose-50/70 px-3 py-2 dark:bg-rose-500/10">
          <span className="text-xs text-rose-700 dark:text-rose-200">
            <b>{b.stopped}</b> stopped in this batch
          </span>
          <Button size="sm" variant="primary" onClick={() => onRestart(b)}>
            <RotateCw className="h-3.5 w-3.5" /> Start again
          </Button>
        </div>
      )}
    </li>
  );
}

const BATCH_TABS = [
  ['all', 'All'],
  ['running', 'Running'],
  ['stopped', 'Has stopped'],
  ['done', 'All done'],
];

// ---------------- the page ----------------
const FILTERS = [
  ['all', 'All'],
  ['active', 'In progress'],
  ['done', 'Done'],
  ['stopped', 'Stopped'],
];

export default function Searches() {
  const [params, setParams] = useSearchParams();
  const { stats, refresh } = useStats();
  const { me } = useAuth();
  const admin = me?.user.role === 'admin'; // computers, versions and engine notes are for the team only
  const [jobs, setJobs] = useState(null);
  const [keywords, setKeywords] = useState([]);
  // the last country searched is picked again next time
  const [country, setCountryRaw] = useState(() => {
    try {
      return localStorage.getItem('fblf_search_country') || 'BD';
    } catch {
      return 'BD';
    }
  });
  const setCountry = (c) => {
    setCountryRaw(c);
    try {
      localStorage.setItem('fblf_search_country', c);
    } catch {
      /* ignore */
    }
  };
  const [maxAds, setMaxAds] = useState(200);
  const [minAds, setMinAds] = useState(1);
  const [filters, setFiltersState] = useState(savedFilters);
  const setFilters = (f) => {
    setFiltersState(f);
    try {
      localStorage.setItem('fblf:adFilters', JSON.stringify(f));
    } catch {
      /* private window — fine */
    }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [del, setDel] = useState(null);
  const [show, setShow] = useState('all');
  const [find, setFind] = useState('');
  const inputRef = useRef(null);
  const boardRef = useRef(null);

  // what the plan allows (billing.js accountOf): max ads per search, and the "N+ ads per page" condition
  const acc = stats?.account;
  const planMax = acc?.maxAdsPerSearch || 500;
  const fixedMax = !!acc && !acc.unlimited && acc.plan === 'free';
  const canFilter = acc ? !!acc.minAdsFilter : false;
  const maxChoices = [500, 2000, 5000, 10000, 20000].filter((n) => n <= planMax);

  const load = () => api('/jobs').then(setJobs).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);
  // start at the team's default (team) or the plan's maximum (customers); never above the plan
  const startedMax = useRef(false);
  useEffect(() => {
    if (!acc || startedMax.current) return;
    startedMax.current = true;
    if (acc.unlimited) api('/settings').then((s) => s.worker?.maxAds && setMaxAds(Math.min(s.worker.maxAds, planMax))).catch(() => {});
    else setMaxAds(planMax);
  }, [acc, planMax]);
  useEffect(() => {
    if (!canFilter && minAds !== 1) setMinAds(1);
    if (Number(maxAds) > planMax) setMaxAds(planMax);
  }, [canFilter, minAds, maxAds, planMax]);
  // every 5 s while something runs, every 15 s otherwise
  const running = (jobs || []).some((j) => ['waiting', 'collecting', 'reading'].includes(stageOf(j)));
  useEffect(() => {
    const t = setInterval(() => !document.hidden && load(), running ? 5000 : 15000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    // ?kw=skin care,gym — keywords handed over from a link (the welcome tour's examples)
    const kw = (params.get('kw') || '').split(',').map((k) => k.trim().slice(0, 200)).filter(Boolean).slice(0, MAX_KEYWORDS);
    if (kw.length) setKeywords((v) => [...new Set([...v, ...kw])]);
    if (params.get('new') || kw.length) {
      inputRef.current?.focus();
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const submit = async (e, pendingText = '') => {
    e?.preventDefault?.();
    const list = [...keywords, ...splitKeywords(pendingText)];
    if (!list.length) {
      setError('Add at least one keyword — e.g. "organic food"');
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await api('/jobs', { method: 'POST', body: { keywords: list, country, maxAds: Number(maxAds), minAds, filters } });
      setKeywords([]);
      kickExtension();
      const skipped = r.skipped || [];
      if (skipped.length) {
        toast.message(`Already running — not added again: ${skipped.map((k) => `"${k}"`).join(', ')}`, {
          description: 'Watch it on the board below. Pressing Start twice would only collect the same ads twice.',
        });
      }
      if (r.created) {
        const ahead = (jobs || []).filter((j) => ['waiting', 'collecting'].includes(stageOf(j))).length;
        toast.success(`${r.created} search${r.created === 1 ? '' : 'es'} added`, {
          description: stats?.serverCollector
            ? 'Starting on the server within a few seconds — searches run side by side, nobody waits for another account’s search. No browser tab needed.'
            : ahead
              ? `${ahead} search${ahead > 1 ? 'es are' : ' is'} ahead in the queue — yours start${r.created > 1 ? '' : 's'} after ${ahead > 1 ? 'them' : 'it'}, one at a time.`
              : extensionHere()
                ? 'The Ad Library opens in a few seconds — they run one after the other.'
                : 'The extension picks them up within 30 seconds — they run one after the other.',
        });
      }
      await load();
      refresh();
      setTimeout(() => boardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const addExample = (k) => {
    setError('');
    if (!keywords.some((x) => x.toLowerCase() === k)) setKeywords((v) => [...v, k]);
  };
  const stop = async (j) => {
    try {
      await api(`/jobs/${j.id}/stop`, { method: 'POST' });
      toast.success(`"${j.keyword}" stopped`, { description: 'Everything found so far is kept.' });
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  // batches: the keywords started together (10 at once, then 15 at once …) — a stopped batch starts again together
  const [batches, setBatches] = useState(null);
  const [askBatch, setAskBatch] = useState(null);
  const [showAllBatches, setShowAllBatches] = useState(false);
  const [batchTab, setBatchTab] = useState('all');
  const [restarting, setRestarting] = useState(false);
  const [continuing, setContinuing] = useState(null);
  // a search's (or a paste of links') stopped pages → back into the reading queue
  const continueJob = async (j) => {
    setContinuing(j.id);
    try {
      const r = await api(`/jobs/${j.id}/continue`, { method: 'POST' });
      toast.success(`${formatNumber(r.pages)} pages of "${j.keyword}" are being read again`);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setContinuing(null);
    }
  };
  // asked again only when a search changes phase (the list itself reloads every few seconds)
  const phaseKey = jobs ? jobs.map((j) => j.phase[0]).join('') : '';
  useEffect(() => {
    if (!jobs) return;
    api('/jobs/batches')
      .then(setBatches)
      .catch(() => setBatches([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey]);
  const restartBatch = async (b) => {
    setRestarting(true);
    try {
      const r = await api('/jobs/batches/restart', { method: 'POST', body: { ids: b.ids } });
      setAskBatch(null);
      toast.success(`${formatNumber(r.searches)} search${r.searches === 1 ? '' : 'es'} of this batch started again`, {
        description: [r.pages && `${formatNumber(r.pages)} stopped pages queued again too.`, r.skipped && `${r.skipped} skipped — the same keyword is already running.`, 'They run one after another; pages already read are not read again.']
          .filter(Boolean)
          .join(' '),
      });
      load();
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRestarting(false);
    }
  };
  const removeQueued = async (j) => {
    try {
      await api(`/jobs/${j.id}`, { method: 'DELETE' });
      toast.success(`"${j.keyword}" removed from the queue`);
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const workerOk = stats?.worker && stats.worker.seenAgo < 120;
  const counts = useMemo(() => {
    const c = { all: 0, active: 0, done: 0, stopped: 0 };
    for (const j of jobs || []) {
      const st = stageOf(j);
      c.all++;
      if (st === 'done') c.done++;
      else if (st === 'stopped') c.stopped++;
      else c.active++;
    }
    return c;
  }, [jobs]);
  const history = (jobs || []).filter((j) => {
    const st = stageOf(j);
    if (show === 'active' && !['waiting', 'collecting', 'reading'].includes(st)) return false;
    if (show === 'done' && st !== 'done') return false;
    if (show === 'stopped' && st !== 'stopped') return false;
    return !find.trim() || j.keyword.toLowerCase().includes(find.trim().toLowerCase());
  });

  return (
    <div>
      <PageHeader icon={Search} title="Searches" subtitle="Find businesses that run ads — by keyword" />

      {/* ---------- new searches ---------- */}
      <form onSubmit={submit} className="card relative overflow-hidden">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.06] sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
              <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">New search</h2>
              <p className="text-xs text-slate-500">One project per keyword</p>
            </div>
          </div>
          <ol className="hidden items-center gap-1.5 text-xs font-semibold text-slate-500 md:flex" aria-label="Steps">
            {['Add keywords', 'Pick a country', 'Start'].map((t, i) => (
              <li key={t} className="flex items-center gap-1.5">
                {i > 0 && <span className="h-px w-5 bg-slate-200 dark:bg-white/10" aria-hidden="true" />}
                <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold', (i === 0 ? keywords.length > 0 : i === 1 ? keywords.length > 0 && !!country : false) ? 'bg-emerald-500 text-white' : i === 2 && keywords.length > 0 && country ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
                  {(i === 0 ? keywords.length > 0 : i === 1 ? keywords.length > 0 && !!country : false) ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
                </span>
                {t}
              </li>
            ))}
          </ol>
        </div>
        <div className="relative grid gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_320px]">
          <div>
            <div className="mb-1.5 flex items-end justify-between">
              <label htmlFor="kw" className="label mb-0">Keywords</label>
              {keywords.length > 0 && (
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <b className="text-indigo-700 dark:text-indigo-300">{keywords.length}</b> keyword{keywords.length > 1 ? 's' : ''} → {keywords.length} project{keywords.length > 1 ? 's' : ''}
                  <button type="button" onClick={() => setKeywords([])} className="font-semibold text-slate-400 hover:text-rose-600">Clear</button>
                </span>
              )}
            </div>
            <KeywordInput value={keywords} onChange={(v) => { setKeywords(v); setError(''); }} inputRef={inputRef} invalid={!!error} onSubmit={(t) => submit(null, t)} />
            {error && <p id="kw-err" role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>}
            <div id="kw-help" className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span>Try:</span>
              {['organic food', 'skin care', 'online shop', 'gadget shop'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addExample(k)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-600 shadow-[0_1px_2px_rgba(24,22,42,0.04)] transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-indigo-500/10"
                >
                  + {k}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Enter after each keyword · paste a whole list (one per line or comma-separated) · Ctrl+Enter starts · up to {MAX_KEYWORDS} at once</p>
            <div className="mt-4">
              <AdFilters value={filters} onChange={setFilters} />
            </div>
          </div>

          <div className="space-y-5 rounded-2xl bg-gradient-to-b from-indigo-50/70 to-slate-50/60 p-4 ring-1 ring-inset ring-indigo-100/70 dark:from-white/[0.04] dark:to-white/[0.02] dark:ring-white/10 sm:p-5">
            <div>
              <label htmlFor="country" className="label">Country</label>
              <CountryPicker id="country" value={country} onChange={setCountry} allOption={['ALL', 'All countries']} />
            </div>
            <div>
              <label htmlFor="max" className="label flex items-center gap-1.5">
                Max ads per keyword {fixedMax && <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />}
              </label>
              {fixedMax ? (
                // the free plan: one fixed number
                <div className="input flex items-center justify-between bg-slate-50 text-slate-500 dark:bg-white/5">
                  <span className="font-semibold tabular-nums">{planMax.toLocaleString()}</span>
                  <span className="text-[11px]">{acc?.planName}</span>
                </div>
              ) : (
                <>
                  <input id="max" type="number" min={10} max={planMax} className="input tabular-nums" value={maxAds} onChange={(e) => setMaxAds(e.target.value)} onBlur={() => setMaxAds((v) => Math.min(planMax, Math.max(10, Number(v) || planMax)))} />
                  <div className="mt-1.5 flex gap-1">
                    {maxChoices.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxAds(n)}
                        className={cn('flex-1 rounded-lg py-1 text-[11px] font-bold tabular-nums transition', Number(maxAds) === n ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow' : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:ring-indigo-300 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10')}
                      >
                        {n >= 1000 ? `${n / 1000}K` : n}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!acc?.unlimited && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Your plan: up to {planMax.toLocaleString()} ads per search.{' '}
                  <Link to="/billing" className="font-semibold text-indigo-600 hover:underline">Upgrade for more</Link>
                </p>
              )}
              {Number(maxAds) > 5000 && !fixedMax && (
                <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  5,000+ ads take about 6–15 minutes.
                </p>
              )}
            </div>
            <div className={cn(!canFilter && 'opacity-60')}>
              <label htmlFor="minads" className="label flex items-center gap-1.5">
                Only pages running at least {!canFilter && <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />}
              </label>
              <div className="flex gap-1">
                {[1, 2, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={!canFilter && n > 1}
                    onClick={() => setMinAds(n)}
                    aria-pressed={minAds === n}
                    className={cn('flex-1 rounded-lg py-1.5 text-xs font-bold transition disabled:cursor-not-allowed', minAds === n ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow' : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:ring-indigo-300 disabled:hover:ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10')}
                  >
                    {n === 1 ? 'Any' : `${n}+ ads`}
                  </button>
                ))}
                <input id="minads" type="number" min={1} max={999} disabled={!canFilter} aria-label="Custom minimum ads" className="input w-14 px-1 text-center text-xs disabled:cursor-not-allowed" value={minAds} onChange={(e) => setMinAds(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {!canFilter ? (
                  <>Bigger advertisers only (2+, 5+ ads) is on paid plans. <Link to="/billing" className="font-semibold text-indigo-600 hover:underline">Upgrade</Link></>
                ) : minAds > 1 ? (
                  `Bigger advertisers only — pages with ${minAds}+ ads`
                ) : (
                  'Every page that runs an ad'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-white/[0.06] dark:bg-white/[0.02] sm:px-6">
          {stats?.serverCollector ? (
            <p className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" /><span className="relative h-2 w-2 rounded-full bg-emerald-500" /></span>
              Runs on the server — no browser needed
            </p>
          ) : stats?.extensionUpdate ? (
            <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Your extension (v{stats.extensionUpdate.running}) is too old to run searches — they wait until it is updated to v{stats.extensionUpdate.min} or newer.
              <span className="font-normal text-rose-600/80">Update it in chrome://extensions (Developer mode → Update), or</span>
              <Link to="/connect-extension" className="font-bold underline">add it from the Chrome Web Store</Link>
            </p>
          ) : stats?.queueWait ? (
            // the computer is taking a planned break (server: worker.js) — say why and until when
            <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {stats.queueWait.why === 'rest'
                ? 'Facebook asked to slow down, so the computer is resting'
                : 'A short planned break between searches, so Facebook does not block them'}
              {' — the next search starts around '}
              <b>{new Date(stats.queueWait.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>
            </p>
          ) : workerOk ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" /><span className="relative h-2 w-2 rounded-full bg-emerald-500" /></span>
              Extension connected{admin ? ` (v${stats.worker.version})` : ''} — searches start right away
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Your Chrome extension is not connected — searches wait in the queue until it is.
              <Link to="/connect-extension" className="font-bold underline">Connect it</Link>
            </p>
          )}
          <ShimmerButton type="submit" disabled={busy} className="h-12 rounded-full px-6">
            <Search className="h-4 w-4" /> {busy ? 'Adding…' : keywords.length > 1 ? `Start ${keywords.length} searches` : 'Start search'}
          </ShimmerButton>
        </div>
      </form>

      {/* ---------- the board ---------- */}
      <div ref={boardRef} className="scroll-mt-24">{jobs && <Board jobs={jobs} onStop={stop} onRemove={removeQueued} admin={admin} server={!!stats?.serverCollector} />}</div>

      {/* ---------- batches: the keywords started together ---------- */}
      {batches?.length > 0 && (() => {
        const running = (b) => b.waiting + b.collecting > 0;
        const tabCount = { all: batches.length, running: batches.filter(running).length, stopped: batches.filter((b) => b.stopped > 0).length, done: batches.filter((b) => b.done === b.total).length };
        const list = batches.filter((b) => (batchTab === 'running' ? running(b) : batchTab === 'stopped' ? b.stopped > 0 : batchTab === 'done' ? b.done === b.total : true));
        const visible = showAllBatches ? list : list.slice(0, 6);
        return (
          <section className="mt-10" aria-labelledby="batches-h">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="batches-h" className="font-display text-xl font-bold tracking-tight">Batches</h2>
                <p className="text-xs text-slate-500">Keywords you started together. Stopped ones start again with one click · click a keyword to open it.</p>
              </div>
              <div className="segmented" role="tablist" aria-label="Show batches">
                {BATCH_TABS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={batchTab === k}
                    onClick={() => setBatchTab(k)}
                    className="!px-3"

                  >
                    {label} <span className="tabular-nums opacity-70">{tabCount[k]}</span>
                  </button>
                ))}
              </div>
            </div>
            {!list.length ? (
              <p className="card px-4 py-6 text-center text-sm text-slate-500">No batch here.</p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {visible.map((b) => (
                  <BatchCard key={b.id} b={b} onRestart={setAskBatch} />
                ))}
              </ul>
            )}
            {list.length > 6 && (
              <button type="button" onClick={() => setShowAllBatches((v) => !v)} className="mt-3 text-xs font-semibold text-indigo-600 hover:underline">
                {showAllBatches ? 'Show fewer' : `Show all ${list.length} batches`}
              </button>
            )}
          </section>
        );
      })()}

      {/* ---------- history ---------- */}
      <div className="mb-4 mt-12 flex flex-wrap items-center gap-3">
        <div className="mr-1">
          <h2 className="font-display text-xl font-bold tracking-tight">Search history</h2>
          <p className="text-xs text-slate-500">Every keyword you searched — what Facebook had, what was collected, and how many have a contact</p>
        </div>
        <div className="segmented" role="tablist">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={show === k}
              onClick={() => setShow(k)}
              className="!px-3"
            >
              {label} <span className="tabular-nums opacity-70">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a keyword" aria-label="Find a keyword" className="input h-10 rounded-full pl-9" />
        </div>
      </div>
      {!jobs ? (
        <Skeleton className="h-48" />
      ) : !jobs.length ? (
        <EmptyState icon={Search} title="No searches yet" text="Add a keyword above to start your first search." />
      ) : !history.length ? (
        <p className="card px-4 py-8 text-center text-sm text-slate-500">No search matches.</p>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] table-fixed text-sm">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[15%]" />
                <col className="w-[17%]" />
                <col className="w-[17%]" />
                <col className="w-[11%]" />
                <col className="w-[8%]" />
                <col />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200/70 bg-slate-50/80 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-400">
                  <th className="px-5 py-3.5">Keyword</th>
                  <th className="px-3 py-3.5">Status</th>
                  <th className="px-3 py-3.5" title="Ads collected, of the number Facebook shows for this search">Ads collected</th>
                  <th className="px-3 py-3.5" title="Advertisers (Facebook Pages) found, and how many are read for contacts">Pages read</th>
                  <th className="px-3 py-3.5 text-right">With contact</th>
                  <th className="px-3 py-3.5">Added</th>
                  <th className="px-3 py-3.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {history.map((j) => {
                  const st = stageOf(j);
                  const empty = st === 'stopped' && !j.adsSeen && !j.pageCount;
                  const collected = j.adsSeen || 0;
                  const totalOnFb = j.totalResults != null ? Math.max(j.totalResults, collected) : null;
                  const target = totalOnFb != null && totalOnFb > 0 ? Math.min(j.maxAds || 20000, totalOnFb) : (j.maxAds || 20000);
                  const remaining = totalOnFb != null ? Math.max(0, target - collected) : null;
                  const why = END_SHORT[j.endReason];
                  return (
                    <tr key={j.id} className={cn('group align-middle transition-colors hover:bg-indigo-50/30 dark:hover:bg-white/[0.03]', empty && 'opacity-60')}>
                      {/* keyword */}
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', j.kind === 'links' ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300')}>
                            {j.kind === 'links' ? <Link2 className="h-4 w-4" aria-label="Pasted links" /> : <Search className="h-4 w-4" aria-hidden="true" />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 dark:text-white" title={j.keyword}>{j.keyword}</p>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {j.kind === 'links' ? `Pasted links${j.linkStats ? ` · ${formatNumber(j.linkStats.valid)} Pages` : ''}` : j.country}
                              {j.manual ? ' · from the extension' : ''}
                              {admin && j.pc ? ` · ${j.pc}` : ''}
                              {j.minAds > 1 ? ` · ${j.minAds}+ ads per page` : ''}
                            </p>
                            {filterSummary(j.filters) && <p className="mt-0.5 truncate text-[11px] font-medium text-indigo-600 dark:text-indigo-300" title={filterSummary(j.filters)}>{filterSummary(j.filters)}</p>}
                          </div>
                        </div>
                      </td>

                      {/* status: a chip, and why it ended in a few words (the whole reason on hover) */}
                      <td className="px-3 py-4">
                        <StageChip stage={st} />
                        {st === 'stopped' && j.stoppedPages > 0 && (
                          <p className="mt-1.5 text-[11px] font-medium tabular-nums text-rose-500">{formatNumber(j.stoppedPages)} pages not read yet</p>
                        )}
                        {why && (
                          <p className={cn('mt-1.5 flex items-center gap-1 text-[11px] font-medium', why[1])} title={j.endReasonText}>
                            <Info className="h-3 w-3 shrink-0" aria-hidden="true" /> <span className="truncate">{why[0]}</span>
                          </p>
                        )}
                      </td>

                      {/* ads collected, of Facebook's number */}
                      <td className="px-3 py-4">
                        {j.kind === 'links' ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <>
                            <p className="tabular-nums">
                              <b className="font-display text-base font-bold text-slate-900 dark:text-white">{formatNumber(collected)}</b>
                              <span className="text-xs text-slate-400">
                                {totalOnFb != null ? ` / ${formatNumber(totalOnFb)} on FB` : st === 'collecting' ? ' · scanning…' : ` · max ${formatNumber(j.maxAds)}`}
                              </span>
                            </p>
                            {totalOnFb != null && (
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                                <div className={cn('h-full rounded-full', st === 'stopped' ? 'bg-rose-300' : 'bg-gradient-to-r from-indigo-500 to-violet-400')} style={{ width: `${Math.max(2, pct(collected, target))}%` }} />
                              </div>
                            )}
                            <p className="mt-1 text-[11px] tabular-nums text-slate-400">
                              {st === 'collecting' && remaining != null ? (
                                <span className="font-semibold text-amber-600 dark:text-amber-400">{formatNumber(remaining)} left · {pct(collected, target)}%</span>
                              ) : st === 'stopped' && remaining ? (
                                <span className="text-rose-500">{formatNumber(remaining)} skipped</span>
                              ) : j.versionsSeen > collected ? (
                                <span title="Facebook's number counts every version of an ad; the list shows one ad per card">{formatNumber(j.versionsSeen)} with versions</span>
                              ) : st === 'waiting' ? (
                                `up to ${formatNumber(j.maxAds)}`
                              ) : null}
                            </p>
                          </>
                        )}
                      </td>

                      {/* pages: found, and read */}
                      <td className="px-3 py-4">
                        <p className="tabular-nums">
                          <b className="font-display text-base font-bold text-slate-900 dark:text-white">{formatNumber(j.scraped)}</b>
                          <span className="text-xs text-slate-400"> / {formatNumber(j.pageCount)} pages</span>
                        </p>
                        <div className="mt-1.5"><Progress value={pct(j.scraped, j.pageCount)} /></div>
                        {j.minAds > 1 && j.pagesTotal > 0 && <p className="mt-1 text-[11px] text-slate-400">{formatNumber(j.pagesTotal)} before the {j.minAds}+ ads filter</p>}
                      </td>

                      {/* with a contact */}
                      <td className="px-3 py-4 text-right">
                        <b className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">{formatNumber(j.withContact)}</b>
                        {j.scraped > 0 && (
                          <p className="mt-0.5">
                            <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{pct(j.withContact, j.scraped)}%</span>
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-4 text-xs text-slate-500" title={new Date(j.createdAt).toLocaleString()}>
                        {timeAgo(j.createdAt)}
                      </td>

                      {/* actions */}
                      <td className="px-3 py-4">
                        <div className="flex justify-end gap-0.5">
                          {j.projectId && (
                            <Link to={`/projects/${j.projectId}`} title="Open project" aria-label="Open project" className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/15">
                              <FolderOpen className="h-4 w-4" />
                            </Link>
                          )}
                          {j.url && (
                            <a href={j.url} target="_blank" rel="noreferrer" title="Open in the Ad Library" aria-label="Open in the Ad Library" className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10">
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          {!['waiting', 'collecting', 'reading'].includes(st) && j.stoppedPages > 0 && (
                            <button
                              title={`Continue — read the ${j.stoppedPages} stopped pages`}
                              aria-label={`Continue: read the ${j.stoppedPages} stopped pages`}
                              disabled={continuing === j.id}
                              onClick={() => continueJob(j)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                            >
                              {continuing === j.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                            </button>
                          )}
                          {['waiting', 'collecting'].includes(st) ? (
                            <button title="Stop this search" aria-label="Stop this search" onClick={() => stop(j)} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                              <CircleStop className="h-4 w-4" />
                            </button>
                          ) : j.kind === 'links' ? null : (
                            <button
                              title="Collect again"
                              aria-label="Collect again"
                              onClick={async () => {
                                try {
                                  await api(`/jobs/${j.id}/requeue`, { method: 'POST' });
                                  kickExtension();
                                  toast.success(`"${j.keyword}" added to the queue again`);
                                  load();
                                } catch (e) {
                                  toast.error(e.message);
                                }
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-white/10"
                            >
                              <RotateCw className="h-4 w-4" />
                            </button>
                          )}
                          <button title="Remove from history" aria-label="Remove from history" disabled={st === 'collecting'} onClick={() => setDel(j)} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-500/10">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={!!askBatch}
        onClose={() => setAskBatch(null)}
        title="Start this batch again?"
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setAskBatch(null)}>Cancel</Button>
            <Button variant="primary" loading={restarting} onClick={() => restartBatch(askBatch)}>
              {!restarting && <RotateCw className="h-4 w-4" />} Start {askBatch?.stopped} search{askBatch?.stopped === 1 ? '' : 'es'}
            </Button>
          </>
        }
      >
        {askBatch && (
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>
              The batch of <b>{askBatch.total} keywords</b> started {clockTime(askBatch.at)}: its <b className="text-rose-600">{askBatch.stopped} stopped</b> searches go back into the
              queue together{askBatch.done ? ` (the ${askBatch.done} done ones are left as they are)` : ''}.
            </p>
            <p className="text-xs text-slate-500">
              A search the server was collecting continues where it stopped; the others start from the top. Pages already read are not read again, and pages
              that Stop cancelled are queued again. You can stop them again any time.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title="Remove from search history?"
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setDel(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                const j = del;
                setDel(null);
                try {
                  await api(`/jobs/${j.id}`, { method: 'DELETE' });
                  toast.success('Removed');
                  load();
                } catch (e) {
                  toast.error(e.message);
                }
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">Only removed from the history — the project and its leads stay.</p>
      </Modal>
    </div>
  );
}
