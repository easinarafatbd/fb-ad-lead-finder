import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CountryFlag, countryName } from './CountryPicker';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CheckCircle2, ChevronDown, CircleStop, FileSearch, FolderOpen, Globe2, Hourglass, Loader2, PauseCircle, Search, Sparkles } from 'lucide-react';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import SearchReport from './SearchReport';

// The Searches page as a conversation (calm, like an AI chat): a question in the middle and one box; once a
// keyword is searched the box goes down, each search answers in plain words (live, then its report), and the
// keywords line up on the right in the order they run.

/** Where a search is: waiting → collecting ads → reading pages → done (or stopped / paused for credits). */
export function stageOf(j) {
  if (j.phase === 'queued') return 'waiting';
  if (j.phase === 'collecting') return 'collecting';
  if (j.phase === 'stopped' && j.stopReason === 'credits') return 'paused';
  if (j.pending > 0) return 'reading';
  if (j.phase === 'stopped' || j.stoppedPages > 0) return 'stopped';
  return 'done';
}
export const STAGE = {
  waiting: { label: 'Waiting', icon: Hourglass, dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', chip: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200' },
  collecting: { label: 'Collecting ads', icon: Loader2, dot: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-300', chip: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200' },
  reading: { label: 'Reading pages', icon: FileSearch, dot: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-300', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200' },
  done: { label: 'Done', icon: CheckCircle2, dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-300', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200' },
  paused: { label: 'Paused · no credits', icon: PauseCircle, dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-300', chip: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' },
  stopped: { label: 'Stopped', icon: CircleStop, dot: 'bg-rose-400', text: 'text-rose-600 dark:text-rose-300', chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200' },
};
const ACTIVE = ['waiting', 'collecting', 'reading'];
const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

/** The searches of this sitting: running, waiting, paused, or started in the last 6 hours — oldest first. */
export function sessionJobs(jobs) {
  const since = Date.now() - 6 * 3600e3;
  return (jobs || [])
    .filter((j) => ACTIVE.includes(stageOf(j)) || stageOf(j) === 'paused' || new Date(j.createdAt).getTime() > since)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .slice(-30);
}

/** The orb: brand colours turning slowly (faster while something runs). glow: a soft halo, for the big one. */
export function Orb({ size = 56, busy = false, glow = false, className }) {
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }} aria-hidden="true">
      {glow && <div className="absolute -inset-[30%] rounded-full bg-gradient-to-br from-indigo-500/25 via-violet-500/20 to-sky-400/20 blur-2xl" />}
      <div className="absolute inset-0 overflow-hidden rounded-full">
        <div
          className={cn('absolute -inset-[20%]', busy ? 'animate-[spin_2.5s_linear_infinite]' : 'animate-[spin_14s_linear_infinite]')}
          style={{ background: 'conic-gradient(from 0deg, #5B6CFF, #8B5CF6, #EC4899, #22D3EE, #5B6CFF)' }}
        />
        <div className={cn('absolute inset-[18%] bg-white/30 blur-[6px]', busy ? 'animate-[spin_4s_linear_infinite_reverse]' : 'animate-[spin_20s_linear_infinite_reverse]')} style={{ borderRadius: '42% 58% 55% 45% / 50% 40% 60% 50%' }} />
      </div>
      <div className="absolute inset-0 rounded-full shadow-[inset_0_1px_3px_rgba(255,255,255,0.7),inset_0_-4px_10px_rgba(15,13,31,0.25)]" />
    </div>
  );
}

/** Text with a soft light passing over it — "working on it". */
const Shimmer = ({ children }) => <span className="shimmer-text">{children}</span>;

/** What the search is doing, in one plain sentence. */
function sayWhat(j, stage, position) {
  const kw = <b className="font-semibold text-slate-900 dark:text-white">“{j.keyword}”</b>;
  const onFb = j.totalResults != null ? Math.max(j.totalResults, j.adsSeen || 0) : null;
  switch (stage) {
    case 'waiting':
      return { live: true, text: <>Waiting in line for {kw}{position > 1 ? ` — ${position - 1} ahead` : ' — next up'}</> };
    case 'collecting':
      return { live: true, text: <>Collecting ads for {kw} · {formatNumber(j.adsSeen || 0)}{onFb != null ? ` of ${formatNumber(Math.min(j.maxAds || onFb, onFb))}` : ''}</>, bar: pct(j.adsSeen || 0, onFb ? Math.min(j.maxAds || onFb, onFb) : j.maxAds) };
    case 'reading':
      return { live: true, text: <>Reading the advertisers of {kw} for phone, WhatsApp and email</>, bar: pct(j.scraped || 0, j.pageCount) };
    case 'paused':
      return { text: <>Paused {kw} — you are out of credits. <Link to="/billing" className="font-semibold text-indigo-600 underline underline-offset-2 dark:text-indigo-300">Buy credits</Link> and it goes on by itself.</> };
    case 'stopped':
      return { text: <>Stopped {kw}. Everything found so far is kept.</> };
    default:
      return { text: <>Here is what I found for {kw}.</> };
  }
}

/** Your message: the keyword(s) you searched, on the right. */
function Asked({ group }) {
  const j = group[0];
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-end">
      <div className="max-w-[85%] rounded-3xl bg-slate-100 px-4 py-2.5 text-[15px] text-slate-800 dark:bg-white/[0.07] dark:text-slate-100">
        {group.map((x) => x.keyword).join(', ')}
      </div>
      <p className="mr-2 mt-1 text-[11px] text-slate-400">
        {j.kind === 'links' ? 'Pasted links' : j.country} · {formatNumber(j.maxAds)} ads · {timeAgo(j.createdAt)}
      </p>
    </motion.div>
  );
}

/** The answer: one search — a plain sentence while it runs, then its report. */
function Answer({ j, position, onStop }) {
  const stage = stageOf(j);
  const say = sayWhat(j, stage, position);
  const hasReport = !['waiting', 'collecting'].includes(stage) && (j.pageCount || 0) > 0;
  return (
    <motion.div id={`job-${j.id}`} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex scroll-mt-28 gap-3.5">
      <Orb size={28} busy={say.live} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-7 text-slate-600 dark:text-slate-300">{say.live ? <Shimmer>{say.text}</Shimmer> : say.text}</p>
        {say.bar != null && (
          <div className="mt-2.5 h-1 max-w-md overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" initial={false} animate={{ width: `${Math.max(3, say.bar)}%` }} transition={{ duration: 0.8 }} />
          </div>
        )}
        <AnimatePresence initial={false}>
          {hasReport && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3.5">
              <SearchReport j={j} flush card />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-2 flex items-center gap-1 text-slate-400">
          {j.projectId && stage !== 'waiting' && (
            <Link to={`/projects/${j.projectId}`} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200">
              <FolderOpen className="h-3.5 w-3.5" /> Open leads
            </Link>
          )}
          {['waiting', 'collecting'].includes(stage) && (
            <button type="button" onClick={() => onStop(j)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
              <CircleStop className="h-3.5 w-3.5" /> Stop
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/** The conversation: your keywords, and each search's answer. Searches started together share one message. */
export function Thread({ jobs, onStop }) {
  const groups = [];
  for (const j of jobs) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(new Date(j.createdAt) - new Date(last[0].createdAt)) < 15e3) last.push(j);
    else groups.push([j]);
  }
  const line = jobs.filter((j) => stageOf(j) === 'waiting');
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <div key={g[0].id} className="space-y-5">
          <Asked group={g} />
          {g.map((j) => <Answer key={j.id} j={j} position={line.indexOf(j) + 1} onStop={onStop} />)}
        </div>
      ))}
    </div>
  );
}

const ORDER = { collecting: 0, reading: 1, waiting: 2, paused: 3, done: 4, stopped: 5 };
/** The keywords on the right: running first, then the line in order, then the finished ones. */
export function KeywordRail({ jobs }) {
  const line = jobs.filter((j) => stageOf(j) === 'waiting');
  const list = [...jobs].sort((a, b) => ORDER[stageOf(a)] - ORDER[stageOf(b)] || new Date(a.createdAt) - new Date(b.createdAt));
  const live = jobs.filter((j) => ACTIVE.includes(stageOf(j))).length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-3 pb-2">
                {live > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" /> {live} live
          </span>
        )}
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto">
        <AnimatePresence initial={false}>
          {list.map((j) => {
            const st = stageOf(j);
            const pos = line.indexOf(j) + 1;
            const progress = st === 'collecting' ? pct(j.adsSeen || 0, j.totalResults ? Math.min(j.maxAds, j.totalResults) : j.maxAds) : pct(j.unlocked ?? j.scraped, j.pageCount);
            return (
              <motion.li key={j.id} layout initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <button
                  type="button"
                  onClick={() => document.getElementById(`job-${j.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-100/80 dark:hover:bg-white/5"
                >
                  <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold tabular-nums', st === 'done' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15' : st === 'waiting' ? 'bg-slate-100 text-slate-500 dark:bg-white/10' : STAGE[st].chip)}>
                    {st === 'waiting' ? pos : st === 'collecting' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : st === 'reading' ? <FileSearch className="h-3.5 w-3.5" /> : st === 'done' ? <Check className="h-3.5 w-3.5" /> : st === 'paused' ? <PauseCircle className="h-3.5 w-3.5" /> : <CircleStop className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-slate-700 dark:text-slate-200">{j.keyword}</span>
                    {st !== 'waiting' && (
                      <span className="mt-1 block h-0.5 overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                        <span className={cn('block h-full rounded-full', st === 'done' ? 'bg-emerald-500' : 'bg-indigo-500')} style={{ width: `${Math.max(4, progress)}%` }} />
                      </span>
                    )}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {!list.length && <p className="px-3 py-6 text-center text-xs text-slate-400">Your keywords show here, in the order they run</p>}
    </div>
  );
}

/** The question in the middle of an empty page. */
export function Greeting({ name, busy }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="flex flex-col items-center text-center">
      <Orb size={64} busy={busy} glow />
      <h1 className="mt-7 font-display text-[30px] font-semibold tracking-tight text-slate-800 sm:text-[36px] dark:text-white">
        {name ? `Hi ${name}, who are we finding?` : 'Who are we finding today?'}
      </h1>
    </motion.div>
  );
}

export { Sparkles };

const dayOf = (d) => {
  const t = new Date(d);
  const today = new Date();
  const y = new Date(Date.now() - 864e5);
  if (t.toDateString() === today.toDateString()) return 'Today';
  if (t.toDateString() === y.toDateString()) return 'Yesterday';
  return 'Earlier';
};
/** The left side: every search, newest first, by day — like a chat list. One click opens it in the middle. */
export function SearchList({ jobs, pickedId, onPick, find, onFind }) {
  const [cc, setCc] = useState(''); // one country, or '' = all
  const [menu, setMenu] = useState(false);
  const q = find.trim().toLowerCase();
  // the countries searched, most searches first
  const countries = useMemo(() => {
    const n = new Map();
    for (const j of jobs || []) if (j.kind !== 'links' && j.country) n.set(j.country, (n.get(j.country) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [jobs]);
  const list = [...(jobs || [])]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .filter((j) => (!q || j.keyword.toLowerCase().includes(q)) && (!cc || j.country === cc))
    .slice(0, 150);
  const groups = [];
  for (const j of list) {
    const d = dayOf(j.createdAt);
    if (!groups.length || groups[groups.length - 1][0] !== d) groups.push([d, []]);
    groups[groups.length - 1][1].push(j);
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* one line: find by name, and a small country menu on its right */}
      <div className="relative mx-1 mb-3 flex h-9 shrink-0 items-center rounded-xl bg-slate-100/80 ring-indigo-300 focus-within:ring-2 dark:bg-white/5">
        <Search className="ml-3 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <input value={find} onChange={(e) => onFind(e.target.value)} placeholder="Find a search" aria-label="Find a search" className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-[13px] outline-none placeholder:text-slate-400 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0" />
        {countries.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setMenu((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={menu}
              aria-label={`Country: ${cc ? countryName(cc) : 'all'}`}
              title={cc ? countryName(cc) : 'Every country'}
              className={cn('mr-1 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold transition', cc ? 'bg-white text-slate-800 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:bg-white/70 dark:hover:bg-white/10')}
            >
              {cc ? <CountryFlag code={cc} className="h-2.5 w-3.5 rounded-[2px]" /> : <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />}
              {cc || 'All'}
              <ChevronDown className={cn('h-3 w-3 transition-transform', menu && 'rotate-180')} aria-hidden="true" />
            </button>
            <AnimatePresence>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} aria-hidden="true" />
                  <motion.ul
                    role="listbox"
                    aria-label="Country"
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full z-40 mt-1.5 max-h-72 w-52 overflow-y-auto rounded-2xl bg-white p-1.5 shadow-[0_20px_50px_-18px_rgba(24,22,42,0.4)] ring-1 ring-slate-200/80 dark:bg-[#1b1830] dark:ring-white/10"
                  >
                    {[['', jobs?.length || 0], ...countries].map(([c, n]) => (
                      <li key={c || 'all'}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={cc === c}
                          onClick={() => {
                            setCc(c);
                            setMenu(false);
                          }}
                          className={cn('flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition', cc === c ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5')}
                        >
                          {c ? <CountryFlag code={c} className="h-3 w-4 shrink-0 rounded-[2px]" /> : <Globe2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
                          <span className="min-w-0 flex-1 truncate">{c ? countryName(c) : 'All countries'}</span>
                          <span className="text-[11px] tabular-nums text-slate-400">{n}</span>
                          {cc === c && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      </li>
                    ))}
                  </motion.ul>
                </>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {!list.length && <p className="px-3 py-6 text-center text-xs text-slate-400">No searches yet</p>}
        {groups.map(([day, items]) => (
          <div key={day}>
            <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400">{day}</p>
            {items.map((j) => {
              const st = stageOf(j);
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => onPick(j.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] transition',
                    pickedId === j.id ? 'bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-white/10 dark:text-white dark:ring-white/10' : 'text-slate-600 hover:bg-slate-100/80 dark:text-slate-300 dark:hover:bg-white/5',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', STAGE[st].dot, ACTIVE.includes(st) && 'animate-pulse')} />
                  <span className="min-w-0 flex-1 truncate">{j.keyword}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
