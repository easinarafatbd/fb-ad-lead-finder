import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft, ArrowRight, ArrowUp, Building2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, SquarePen, CheckCircle2, ChevronDown, History, Leaf, ShoppingBag, SlidersHorizontal, Zap, CreditCard, PauseCircle, CircleStop, Clock, Crown, ExternalLink, FileSearch, FolderOpen, Globe2, Hourglass, Info, Layers, Link2, Loader2, Lock, Play, Plus, RotateCw, Search, Sparkles, Trash2, Wand2, X,
} from 'lucide-react';
import { api, extensionHere, kickExtension } from '../lib/api';
import CountryPicker from '../components/CountryPicker';
import { clockTime, cn, formatNumber, timeAgo } from '../lib/utils';
import { Button, EmptyState, Modal, PageHeader, Progress, ShimmerButton, Skeleton } from '../components/ui';
import { useStats } from '../components/Layout';
import { useAuth } from '../lib/auth';
import AdFilters, { EMPTY_FILTERS, filterCount, filterSummary } from '../components/AdFilters';
import SearchReport, { PagesBar } from '../components/SearchReport';
import { Greeting, KeywordRail, SearchList, sessionJobs, STAGE, stageOf, Thread } from '../components/SearchStudio';

/** One option of a search: a small icon, its name, and its control on the right. */
const OptRow = ({ icon: Icon, tone, label, side, children }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-2.5 py-2.5">
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm', tone)}>
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
    <span className="min-w-[9rem] text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">{label}</span>
    {side}
    <div className="ml-auto flex w-full justify-end sm:w-auto">{children}</div>
  </div>
);

/** A small round icon button (the panels' open / fold / new search). */
const PanelBtn = ({ label, onClick, className, children }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} className={cn('flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-slate-200', className)}>
    {children}
  </button>
);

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
function KeywordInput({ value, onChange, inputRef, invalid, onSubmit, bare = false }) {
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
        bare
          ? 'group/kw relative flex min-h-[40px] max-h-[160px] w-full cursor-text items-center gap-2 overflow-y-auto px-1 py-1 text-sm'
          : 'group/kw relative flex min-h-[64px] max-h-[260px] w-full cursor-text items-start gap-3 overflow-y-auto rounded-2xl border-2 border-slate-200 bg-white py-3 pl-4 pr-3 text-sm shadow-[0_1px_2px_rgba(24,22,42,0.04),0_10px_24px_-18px_rgba(24,22,42,0.3)] transition hover:border-indigo-200 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:focus-within:border-indigo-400',
        invalid && !bare && 'border-rose-400 focus-within:border-rose-500',
      )}
    >
      {!bare && (
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5B6CFF] to-[#8B5CF6] text-white shadow-[0_6px_14px_-6px_rgba(91,108,255,0.9)]">
          <Search className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap content-start items-center gap-1.5 pt-0.5">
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
        placeholder={value.length ? 'Add another…' : bare ? 'Search a business keyword…' : 'Type a keyword, press Enter'}
        className="h-7 min-w-[160px] flex-1 border-0 bg-transparent p-1 text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-slate-400 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0"
        aria-invalid={invalid}
        aria-describedby="kw-help kw-err"
      />
      </div>
      {value.length > 0 && (
        <span className="sticky top-0 flex shrink-0 items-center gap-1.5 self-start">
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">{value.length}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            aria-label="Clear all keywords"
            title="Clear all"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
          >
            <X className="h-4 w-4" />
          </button>
        </span>
      )}
    </div>
  );
}

// ---------------- the board: what runs now, what comes next ----------------
// ---------------- the new-search card's small parts ----------------
const EXAMPLES = ['organic food', 'skin care', 'online shop', 'gadget shop'];
// the three cards under the box on an empty page
const IDEAS = [
  ['organic food', Leaf, 'Food shops running ads'],
  ['skin care', Sparkles, 'Beauty brands and sellers'],
  ['online shop', ShoppingBag, 'Stores that sell online'],
];

const Kbd = ({ children }) => (
  <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-px font-sans text-[10px] font-semibold text-slate-500 shadow-[0_1px_0_rgba(24,22,42,0.08)] dark:border-white/10 dark:bg-white/5 dark:text-slate-400">{children}</kbd>
);

/** One setting: a small glossy icon, a short label (and something on the right), then its control. */
function Tile({ icon: Icon, tone, label, side, children }) {
  return (
    <div className="rounded-2xl bg-slate-50/80 p-3 ring-1 ring-inset ring-slate-200/70 dark:bg-white/[0.03] dark:ring-white/10">
      <div className="mb-2 flex items-center gap-2">
        <span className={cn('relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-white shadow-sm', tone)}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]" />
        </span>
        <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-200">{label}</span>
        {side && <span className="ml-auto">{side}</span>}
      </div>
      {children}
    </div>
  );
}

/** Buttons side by side in one track; locked ones show a lock. */
function Segmented({ label, options, value, onChange, locked = () => false, children }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-10 gap-0.5 rounded-xl bg-white p-1 ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:ring-white/10">
      {options.map(([v, text]) => {
        const on = value === v;
        const off = locked(v);
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={off}
            onClick={() => onChange(v)}
            className={cn(
              'inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-bold tabular-nums transition',
              on ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-[0_6px_14px_-6px_rgba(91,108,255,0.9)]' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10',
              off && 'cursor-not-allowed text-slate-300 hover:bg-transparent dark:text-slate-600',
            )}
          >
            {off && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
            {text}
          </button>
        );
      })}
      {children}
    </div>
  );
}

const UpgradeLink = () => (
  <Link to="/billing" className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-50 to-orange-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200/70 transition hover:ring-amber-300 dark:from-amber-500/10 dark:to-orange-500/10 dark:text-amber-300 dark:ring-amber-500/20">
    <Crown className="h-3 w-3" aria-hidden="true" /> Upgrade
  </Link>
);

function StatusDot({ tone, children }) {
  const c = tone === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400';
  const dot = tone === 'ok' ? 'bg-emerald-500' : 'bg-amber-500';
  return (
    <span className={cn('flex items-center gap-2 text-xs font-semibold', c)}>
      <span className="relative flex h-2 w-2">
        <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', dot)} />
        <span className={cn('relative h-2 w-2 rounded-full', dot)} />
      </span>
      {children}
    </span>
  );
}

/** Out of credits: what stopped, and the one thing to do. */
function CreditsPaused({ paused, pages }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      className="relative mb-5 flex flex-wrap items-center gap-4 overflow-hidden rounded-[22px] bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 p-4 ring-1 ring-inset ring-amber-200/80 dark:from-amber-500/10 dark:via-orange-500/10 dark:to-rose-500/10 dark:ring-amber-500/25 sm:p-5"
    >
      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_10px_20px_-10px_rgba(245,158,11,0.9)]">
        <PauseCircle className="h-6 w-6" aria-hidden="true" />
        <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
          Out of credits{paused ? ` — ${paused} search${paused === 1 ? '' : 'es'} paused` : ' — searches paused'}
        </p>
        <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-300">
          Buy credits and everything starts again by itself{pages ? ` (${formatNumber(pages)} pages waiting)` : ''}.
        </p>
      </div>
      <Link
        to="/billing"
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-5 text-sm font-bold text-white shadow-glow transition hover:-translate-y-0.5 sm:w-auto"
      >
        <CreditCard className="h-4 w-4" aria-hidden="true" /> Buy credits
      </Link>
    </motion.div>
  );
}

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
          <PagesBar j={j} />
          <p className="mt-1 text-[11.5px] text-slate-500"><b className="text-emerald-600 dark:text-emerald-400">{formatNumber(j.withContact)}</b> with contact</p>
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
  const [openId, setOpenId] = useState(undefined); // the search whose report is open (none chosen yet: the newest)
  const [show, setShow] = useState('all');
  const [find, setFind] = useState('');
  const [view, setView] = useState('search'); // 'search' (the conversation) | 'history' (every search, batches)
  const [optsOpen, setOptsOpen] = useState(false); // country, ads and filters — opened from the box
  const [optsTab, setOptsTab] = useState('search');
  const [optsPlace, setOptsPlace] = useState({ up: false, max: 420 }); // open above or below the box: where there is more room
  const formRef = useRef(null);
  const toggleOpts = () => {
    if (!optsOpen) {
      const r = formRef.current?.getBoundingClientRect();
      const above = r ? r.top - 96 : 0; // under the top bar
      const below = r ? window.innerHeight - r.bottom - 16 : 600;
      const up = above > below;
      setOptsPlace({ up, max: Math.max(220, (up ? above : below) - 70) });
    }
    setOptsOpen((v) => !v);
  };
  const [pickedId, setPickedId] = useState(null); // a search opened from the list on the left
  const [fresh, setFresh] = useState(false); // "New search": an empty middle until the next search
  // the two side panels, open or folded (remembered)
  const [panels, setPanels] = useState(() => {
    try {
      return { left: true, right: true, ...JSON.parse(localStorage.getItem('fblf_search_panels') || '{}') };
    } catch {
      return { left: true, right: true };
    }
  });
  const setPanel = (side, open) =>
    setPanels((p) => {
      const next = { ...p, [side]: open };
      try {
        localStorage.setItem('fblf_search_panels', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  const leftOpen = panels.left;
  const rightOpen = panels.right;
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
      setPickedId(null);
      setFresh(false);
      setOptsOpen(false);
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
      setView('search');
      // the new answer is at the end of the conversation
      setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }), 350);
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
      else if (st === 'stopped' || st === 'paused') c.stopped++;
      else c.active++;
    }
    return c;
  }, [jobs]);
  const history = (jobs || []).filter((j) => {
    const st = stageOf(j);
    if (show === 'active' && !['waiting', 'collecting', 'reading'].includes(st)) return false;
    if (show === 'done' && st !== 'done') return false;
    if (show === 'stopped' && st !== 'stopped' && st !== 'paused') return false;
    return !find.trim() || j.keyword.toLowerCase().includes(find.trim().toLowerCase());
  });

  // the conversation: this sitting's searches. None yet → the greeting with the box in the middle.
  const session = useMemo(() => sessionJobs(jobs), [jobs]);
  // a search picked on the left is shown alone; "New search" clears the middle until the next search
  const picked = pickedId ? (jobs || []).find((j) => j.id === pickedId) : null;
  const shown = picked ? [picked] : fresh ? [] : session;
  const chat = shown.length > 0;
  const pick = (id) => {
    setPickedId(id);
    setFresh(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const newSearch = () => {
    setPickedId(null);
    setFresh(true);
    setView('search');
    setTimeout(() => inputRef.current?.focus(), 200);
  };
  const firstName = (me?.user?.name || '').trim().split(/\s+/)[0] || '';
  const optsSummary = [country === 'ALL' ? 'All countries' : country, `${formatNumber(Number(maxAds))} ads`, minAds > 1 && `${minAds}+ ads/page`, filterSummary(filters) && 'filters'].filter(Boolean).join(' · ');
  // who runs the searches, in a few words (by the Start button)
  const statusLine = stats?.serverCollector ? (
    <StatusDot tone="ok">Runs on the server</StatusDot>
  ) : stats?.extensionUpdate ? (
    <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300" title={`Searches wait until the extension is v${stats.extensionUpdate.min} or newer`}>
      Extension too old <Link to="/connect-extension" className="font-bold underline">Update</Link>
    </p>
  ) : stats?.queueWait ? (
    <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Next at <b>{new Date(stats.queueWait.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</b>
    </p>
  ) : workerOk ? (
    <StatusDot tone="ok">Extension connected{admin ? ` · v${stats.worker.version}` : ''}</StatusDot>
  ) : (
    <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      <StatusDot tone="warn">Extension not connected</StatusDot>
      <Link to="/connect-extension" className="font-bold underline">Connect</Link>
    </p>
  );

  return (
    <div>
      {/* ---------- three parts: your searches | the conversation | the keywords (each side folds away) ---------- */}
      {view === 'search' && (
        <div className="flex items-start gap-5">
          {/* left: every search, like a chat list */}
          <motion.aside
            initial={false}
            animate={{ width: leftOpen ? 250 : 0, opacity: leftOpen ? 1 : 0 }}
            transition={{ duration: 0.28, ease: 'easeInOut' }}
            className="sticky top-24 hidden h-[calc(100vh-8rem)] shrink-0 overflow-hidden lg:block"
            aria-label="Your searches"
            aria-hidden={!leftOpen}
          >
            <div className="flex h-full w-[250px] flex-col rounded-3xl bg-slate-50/90 p-2 ring-1 ring-inset ring-slate-200/60 dark:bg-white/[0.02] dark:ring-white/[0.06]">
              <div className="flex items-center justify-between px-2 pb-2 pt-1">
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">Searches</p>
                <div className="flex">
                  <PanelBtn label="New search" onClick={newSearch}><SquarePen className="h-4 w-4" /></PanelBtn>
                  <PanelBtn label="Hide" onClick={() => setPanel('left', false)}><PanelLeftClose className="h-4 w-4" /></PanelBtn>
                </div>
              </div>
              <SearchList jobs={jobs} pickedId={pickedId} onPick={pick} find={find} onFind={setFind} />
              <button type="button" onClick={() => setView('history')} className="mt-2 flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-slate-500 transition hover:bg-white hover:text-slate-800 dark:hover:bg-white/5 dark:hover:text-slate-200">
                <History className="h-3.5 w-3.5" aria-hidden="true" /> All searches
              </button>
            </div>
          </motion.aside>

          {/* middle: the question, the conversation and the box */}
          <div className="relative min-w-0 flex-1">
            <div className="mb-2 flex h-9 items-center justify-between">
              <div className="flex">
                {!leftOpen && (
                  <>
                    <PanelBtn label="Show searches" onClick={() => setPanel('left', true)} className="hidden lg:flex"><PanelLeftOpen className="h-[18px] w-[18px]" /></PanelBtn>
                    <PanelBtn label="New search" onClick={newSearch}><SquarePen className="h-[18px] w-[18px]" /></PanelBtn>
                  </>
                )}
              </div>
              {!rightOpen && <PanelBtn label="Show keywords" onClick={() => setPanel('right', true)} className="hidden xl:flex"><PanelRightOpen className="h-[18px] w-[18px]" /></PanelBtn>}
            </div>

            <div className={cn('mx-auto w-full max-w-[760px]', !chat && 'flex min-h-[calc(100vh-15rem)] flex-col justify-center pb-16')}>
              <AnimatePresence mode="popLayout" initial={false}>
                {!chat && <Greeting key="hi" name={firstName} busy={busy} />}
              </AnimatePresence>
              {chat && <Thread jobs={shown} onStop={stop} />}

              {/* the box: in the middle on an empty page, at the bottom once you have searched */}
              <motion.form ref={formRef} layout onSubmit={submit} transition={{ type: 'spring', stiffness: 220, damping: 30 }} className={cn('z-20 w-full', chat ? 'sticky bottom-4 mt-10' : 'mt-8')}>
                {stats?.noCredits && (
                  <p className="mb-2.5 flex items-center justify-center gap-1.5 text-[13px] text-amber-700 dark:text-amber-300">
                    <PauseCircle className="h-4 w-4" aria-hidden="true" /> Out of credits — searches are paused.
                    <Link to="/billing" className="font-semibold underline underline-offset-2">Buy credits</Link>
                  </p>
                )}
                <div className="relative rounded-[28px] bg-white shadow-[0_2px_6px_rgba(24,22,42,0.04),0_22px_44px_-26px_rgba(24,22,42,0.35)] ring-1 ring-inset ring-slate-200/80 transition focus-within:ring-indigo-300 dark:bg-[#17142b] dark:ring-white/10 dark:focus-within:ring-indigo-500/50">
                  {/* country, ads and filters: a panel that floats over the page (above the box once it sits at the bottom) */}
                  <AnimatePresence>
                    {optsOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setOptsOpen(false)} aria-hidden="true" />
                        <motion.div
                          key="opts"
                          initial={{ opacity: 0, y: optsPlace.up ? 8 : -8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: optsPlace.up ? 8 : -8, scale: 0.98 }}
                          transition={{ duration: 0.18 }}
                          className={cn(
                            'absolute inset-x-0 z-30 rounded-3xl bg-white p-1.5 shadow-[0_28px_70px_-24px_rgba(24,22,42,0.4)] ring-1 ring-slate-200/80 dark:bg-[#17142b] dark:ring-white/10',
                            optsPlace.up ? 'bottom-full mb-3' : 'top-full mt-3',
                          )}
                        >
                          {/* two tabs, so the panel stays short and always fits on the screen */}
                          <div className="flex items-center gap-1 px-1.5 pb-1 pt-1" role="tablist" aria-label="Search options">
                            {[['search', 'Search', Globe2], ['filters', 'Ad filters', SlidersHorizontal]].map(([k, label, Icon]) => (
                              <button
                                key={k}
                                type="button"
                                role="tab"
                                aria-selected={optsTab === k}
                                onClick={() => setOptsTab(k)}
                                className={cn('inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition', optsTab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10')}
                              >
                                <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                                {k === 'filters' && filterCount(filters) > 0 && <span className="rounded-full bg-indigo-500 px-1.5 text-[10.5px] font-bold text-white">{filterCount(filters)}</span>}
                              </button>
                            ))}
                            <button type="button" onClick={() => setOptsOpen(false)} aria-label="Close" className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          {optsTab === 'filters' ? (
                            <div className="overflow-y-auto px-3 pb-3 pt-2" style={{ maxHeight: optsPlace.max }}>
                              <AdFilters bare value={filters} onChange={setFilters} />
                            </div>
                          ) : (
                          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                            <OptRow icon={Globe2} tone="from-sky-400 to-blue-600" label="Country">
                              <div className="w-full sm:w-[300px]">
                                <CountryPicker id="country" value={country} onChange={setCountry} allOption={['ALL', 'All countries']} buttonClassName="h-10 rounded-xl border-slate-200 bg-white font-semibold dark:bg-white/5" />
                              </div>
                            </OptRow>
                            <OptRow icon={Layers} tone="from-[#5B6CFF] to-[#8B5CF6]" label="Ads per keyword" side={!acc?.unlimited && planMax < 20000 ? <UpgradeLink /> : null}>
                              {fixedMax ? (
                                <div className="flex h-10 w-full items-center justify-between rounded-xl bg-slate-50 px-3 ring-1 ring-inset ring-slate-200 sm:w-[300px] dark:bg-white/5 dark:ring-white/10" title={`Your plan: up to ${planMax.toLocaleString()} ads per search`}>
                                  <span className="font-display text-[15px] font-bold tabular-nums">{planMax.toLocaleString()}</span>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-500 ring-1 ring-slate-200 dark:bg-white/10 dark:text-slate-300 dark:ring-white/10">
                                    <Lock className="h-3 w-3" aria-hidden="true" /> {acc?.planName || 'Free'}
                                  </span>
                                </div>
                              ) : (
                                <div className="w-full sm:w-[360px]">
                                  <Segmented label="Ads per keyword" options={maxChoices.map((n) => [n, n >= 1000 ? `${n / 1000}K` : String(n)])} value={Number(maxAds)} onChange={setMaxAds}>
                                    {acc?.unlimited && (
                                      <input id="max" type="number" min={10} max={planMax} aria-label="Custom max ads" className="w-[70px] shrink-0 rounded-lg border-0 bg-slate-100 px-1 text-center text-xs font-bold tabular-nums outline-none focus:ring-2 focus:ring-indigo-400 dark:bg-white/10" value={maxAds} onChange={(e) => setMaxAds(e.target.value)} onBlur={() => setMaxAds((v) => Math.min(planMax, Math.max(10, Number(v) || planMax)))} />
                                    )}
                                  </Segmented>
                                </div>
                              )}
                            </OptRow>
                            <OptRow icon={Building2} tone="from-amber-400 to-orange-500" label="Pages with at least" side={!canFilter ? <UpgradeLink /> : null}>
                              <div className="w-full sm:w-[300px]">
                                <Segmented label="Pages with at least" options={[[1, 'Any'], [2, '2+'], [5, '5+'], [10, '10+']]} value={minAds} onChange={setMinAds} locked={(n) => !canFilter && n > 1}>
                                  {canFilter && (
                                    <input id="minads" type="number" min={1} max={999} aria-label="Custom minimum ads" className="w-12 shrink-0 rounded-lg border-0 bg-slate-100 px-1 text-center text-xs font-bold tabular-nums outline-none focus:ring-2 focus:ring-indigo-400 dark:bg-white/10" value={minAds} onChange={(e) => setMinAds(Math.max(1, Number(e.target.value) || 1))} />
                                  )}
                                </Segmented>
                              </div>
                            </OptRow>
                          </div>
                          )}
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>

                  <div className="flex items-center gap-1.5 p-2">
                    <button
                      type="button"
                      onClick={toggleOpts}
                      aria-expanded={optsOpen}
                      aria-label="Country, ads and filters"
                      title="Country, ads and filters"
                      className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition', optsOpen ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10')}
                    >
                      <SlidersHorizontal className="h-[18px] w-[18px]" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="kw" className="sr-only">Keywords</label>
                      <KeywordInput bare value={keywords} onChange={(v) => { setKeywords(v); setError(''); }} inputRef={inputRef} invalid={!!error} onSubmit={(t) => submit(null, t)} />
                    </div>
                    <button type="button" onClick={toggleOpts} className="hidden h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 sm:inline-flex dark:hover:bg-white/10 dark:hover:text-slate-200">
                      {optsSummary} <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', optsOpen && 'rotate-180')} aria-hidden="true" />
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      aria-label={keywords.length > 1 ? `Start ${keywords.length} searches` : 'Start search'}
                      title="Start (Ctrl+Enter)"
                      className={cn('flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60', keywords.length > 1 ? 'px-4 text-[13px] font-bold' : 'w-10')}
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-[18px] w-[18px]" />}
                      {keywords.length > 1 && `Start ${keywords.length}`}
                    </button>
                  </div>
                </div>
                {error && <p id="kw-err" role="alert" className="mt-2 text-center text-xs font-semibold text-rose-600">{error}</p>}
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px] text-slate-400 [&_*]:text-[11.5px]">
                  {statusLine}
                  {acc && !acc.unlimited && acc.plan === 'free' && (
                    <Link to="/billing" className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                      <Zap className="h-3 w-3" aria-hidden="true" /> Upgrade for bigger searches
                    </Link>
                  )}
                </div>
              </motion.form>

              {/* ideas to start with */}
              <AnimatePresence>
                {!chat && (
                  <motion.ul key="ideas" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }} exit={{ opacity: 0 }} className="mt-5 space-y-0.5 px-3">
                    {IDEAS.map(([k, Icon, text]) => (
                      <li key={k}>
                        <button type="button" onClick={() => addExample(k)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] text-slate-700 transition hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-white/5">
                          <Icon className="h-[18px] w-[18px] text-slate-400" aria-hidden="true" />
                          {k}
                          <span className="text-[13px] text-slate-400">{text}</span>
                        </button>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* right: the keywords in the order they run */}
          <motion.aside
            initial={false}
            animate={{ width: rightOpen ? 260 : 0, opacity: rightOpen ? 1 : 0 }}
            transition={{ duration: 0.28, ease: 'easeInOut' }}
            className="sticky top-24 hidden h-[calc(100vh-8rem)] shrink-0 overflow-hidden xl:block"
            aria-label="Keywords"
            aria-hidden={!rightOpen}
          >
            <div className="flex h-full w-[260px] flex-col rounded-3xl bg-slate-50/90 p-2 ring-1 ring-inset ring-slate-200/60 dark:bg-white/[0.02] dark:ring-white/[0.06]">
              <div className="flex items-center justify-between px-2 pb-2 pt-1">
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">Keywords</p>
                <PanelBtn label="Hide" onClick={() => setPanel('right', false)}><PanelRightClose className="h-4 w-4" /></PanelBtn>
              </div>
              <KeywordRail jobs={session} />
            </div>
          </motion.aside>
        </div>
      )}

      {view === 'history' && (<>
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={() => setView('search')} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to search
        </button>
      </div>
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
                  <th className="px-3 py-3.5" title="Advertisers (Facebook Pages) found — how many you can see, and how many are locked">Pages</th>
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
                  const isOpen = (openId === undefined ? history[0]?.id : openId) === j.id;
                  const toggle = () => setOpenId(isOpen ? null : j.id);
                  return (
                    <Fragment key={j.id}>
                    <tr
                      onClick={(e) => !e.target.closest('a,button') && toggle()}
                      className={cn('group cursor-pointer align-middle transition-colors hover:bg-indigo-50/30 dark:hover:bg-white/[0.03]', empty && 'opacity-60', isOpen && 'bg-indigo-50/40 dark:bg-indigo-500/[0.06]')}
                    >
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
                              ) : admin && j.versionsSeen > collected ? (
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
                        <PagesBar j={j} />
                        {j.minAds > 1 && j.pagesTotal > 0 && <p className="mt-1 text-[11px] text-slate-400">{formatNumber(j.pagesTotal)} before the {j.minAds}+ ads filter</p>}
                      </td>

                      {/* with a contact */}
                      <td className="px-3 py-4 text-right">
                        <b className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">{formatNumber(j.withContact)}</b>
                        {(j.unlocked ?? j.scraped) > 0 && (
                          <p className="mt-0.5">
                            <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{pct(j.withContact, j.unlocked ?? j.scraped)}%</span>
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
                          <button
                            title={isOpen ? 'Hide the report' : 'Search report'}
                            aria-label={isOpen ? 'Hide the search report' : 'Show the search report'}
                            aria-expanded={isOpen}
                            onClick={toggle}
                            className={cn('flex h-8 w-8 items-center justify-center rounded-full transition', isOpen ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-white/10')}
                          >
                            <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="!border-t-0">
                        <td colSpan={7} className="p-0">
                          <SearchReport j={j} />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>)}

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
