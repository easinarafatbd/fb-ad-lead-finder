import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Clock } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';

const OPEN_KEY = 'fblf_today_open';
const WHO_KEY = 'fblf_today_who';

const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
  return null;
};

/** 45 s · 12 min · 1 h 12 min */
export function duration(sec) {
  if (sec == null) return '—';
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

/**
 * Sidebar: "Pages read today 3790/25000" — the arrow opens the same number split by keyword (pages read today
 * and how many had a contact), with how long each search took. The admin picks whose pages: the team's
 * searches or the customers' (each customer's keyword with their account name).
 */
export default function TodayCounter({ stats, onNavigate }) {
  const admin = stats.dailyLimit != null;
  const [open, setOpen] = useState(() => store(OPEN_KEY) === '1');
  const [who, setWho] = useState(() => (store(WHO_KEY) === 'customers' ? 'customers' : 'admin'));
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let stop = false;
    setData((d) => (d && admin && d.who !== who ? null : d));
    const load = () =>
      api(admin ? `/stats/today?who=${who}` : '/stats/today')
        .then((d) => !stop && setData(d))
        .catch(() => {});
    load();
    const t = setInterval(() => !document.hidden && load(), 20000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [open, who, admin]);

  const toggle = () =>
    setOpen((o) => {
      store(OPEN_KEY, o ? '0' : '1');
      return !o;
    });
  const pick = (w) => {
    store(WHO_KEY, w);
    setWho(w);
  };

  const rows = data?.keywords || [];
  const max = Math.max(1, ...rows.map((k) => k.pages), data?.other?.pages || 0);
  const sumContacts = rows.reduce((a, k) => a + k.contacts, 0) + (data?.other?.contacts || 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.04]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        title={admin ? "Pages the server read today — click to see them by keyword: your own searches (Admin) or everyone else's (Customers)" : 'Pages read for you today — click to see them by keyword'}
        className="w-full rounded-2xl p-3.5 text-left transition hover:bg-slate-100/70 dark:hover:bg-white/5"
      >
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          {/* the team: every page the server read today, against the daily limit; a customer: their own pages (= credits used) */}
          <span className="text-slate-500 dark:text-slate-400">{admin ? 'Pages read today' : 'Pages read for you today'}</span>
          <span className="flex items-center gap-1">
            <span className="tabular-nums">
              {formatNumber(stats.workerVisitsToday)}
              {admin && `/${formatNumber(stats.dailyLimit)}`}
            </span>
            <ChevronDown className={cn('h-3.5 w-3.5 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
          </span>
        </div>
        {admin && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
            <div
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-transform duration-700"
              style={{ transform: `scaleX(${Math.min(1, stats.workerVisitsToday / Math.max(1, stats.dailyLimit))})` }}
            />
          </div>
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-slate-200 px-2 pb-2 pt-2 dark:border-white/10">
              {admin && (
                <div role="tablist" aria-label="Whose pages" className="mb-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-white/10">
                  {[
                    ['admin', 'Admin'],
                    ['customers', 'Customers'],
                  ].map(([w, label]) => (
                    <button
                      key={w}
                      type="button"
                      role="tab"
                      aria-selected={who === w}
                      onClick={() => pick(w)}
                      className={cn(
                        'rounded-lg px-2 py-1.5 text-xs font-semibold transition',
                        who === w ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                      )}
                    >
                      {label}
                      {data?.sides?.[w] && <span className="ml-1 font-normal tabular-nums opacity-70">{formatNumber(data.sides[w].pages)}</span>}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex justify-between px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>{admin && who === 'customers' ? 'Keyword · account' : 'Keyword'}</span>
                <span>{admin ? 'Read today · contacts' : 'Pages · contacts'}</span>
              </div>
              {!data ? (
                <p className="px-1.5 py-2 text-xs text-slate-400">Loading…</p>
              ) : !data.total && !rows.length ? (
                <p className="px-1.5 py-2 text-xs text-slate-400">{admin && who === 'customers' ? 'No customer search or page today.' : 'No search or page read yet today.'}</p>
              ) : (
                <ul className="max-h-80 space-y-0.5 overflow-y-auto pr-0.5">
                  {rows.map((k) => (
                    <li key={`${k.account || ''}|${k.keyword}|${k.country}`}>
                      <Link
                        to={k.projectId ? `/projects/${k.projectId}` : '/search'}
                        onClick={onNavigate}
                        className="group block rounded-lg px-1.5 py-1 hover:bg-white dark:hover:bg-white/10"
                        title={[
                          `${k.keyword}${k.country ? ` (${k.country})` : ''}${k.account ? ` — ${k.account}` : ''}`,
                          `${k.pages} pages read today, ${k.contacts} with a phone or email${k.failed ? `, ${k.failed} could not be read` : ''}`,
                          k.totalSec != null && `Total ${duration(k.totalSec)}${k.running ? ' so far' : ''}: from the search's start to its last page`,
                          k.collectSec != null && `Ad Library ${duration(k.collectSec)}: collecting ${formatNumber(k.ads || 0)} ads${k.searches > 1 ? ` (${k.searches} searches of this keyword)` : ''}`,
                          k.newPages != null && (k.readSec != null ? `Reading ${duration(k.readSec)}: ${formatNumber(k.newPages)} new pages read for this search` : 'Reading: no new page yet'),
                          k.newPages != null && k.pages > k.newPages && `${formatNumber(k.pages - k.newPages)} pages were already read before this search (no time spent on them)`,
                        ]
                          .filter(Boolean)
                          .join('\n')}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {k.running && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-500" aria-label="running" />}
                            <span className="min-w-0 truncate font-medium text-slate-700 group-hover:text-indigo-600 dark:text-slate-200">{k.keyword}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <b>{formatNumber(k.pages)}</b>
                            <span className="text-emerald-600 dark:text-emerald-400"> · {formatNumber(k.contacts)}</span>
                          </span>
                        </div>
                        {k.account && <div className="mt-0.5 truncate text-[10px] text-slate-400">{k.account}</div>}
                        {k.found != null && (
                          <div className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                            {formatNumber(k.found)} pages found · {formatNumber(k.newPages ?? 0)} read new for it
                          </div>
                        )}
                        {k.waiting && k.totalSec == null && <div className="mt-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">Waiting to start</div>}
                        {k.totalSec != null && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] tabular-nums text-slate-400">
                            <span className={cn('flex items-center gap-0.5 font-semibold text-slate-500 dark:text-slate-300', k.running && 'text-emerald-600 dark:text-emerald-400')}>
                              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                              Total {duration(k.totalSec)}
                            </span>
                            {k.collectSec != null && <span>· Ad Library {duration(k.collectSec)}</span>}
                            {k.readSec != null && <span>· Reading {duration(k.readSec)}</span>}
                          </div>
                        )}
                        <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                          <div className={cn('h-full rounded-full', who === 'customers' && admin ? 'bg-violet-400/80' : 'bg-indigo-400/80')} style={{ width: `${(k.pages / max) * 100}%` }} />
                        </div>
                      </Link>
                    </li>
                  ))}
                  {data.other && (
                    <li className="px-1.5 py-1" title="Pages from searches older than 14 days, or read on their own">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="italic">Older searches</span>
                        <span className="tabular-nums">
                          {formatNumber(data.other.pages)} · {formatNumber(data.other.contacts)}
                        </span>
                      </div>
                    </li>
                  )}
                </ul>
              )}
              {data?.total > 0 && (
                <div className="mt-1.5 flex items-center justify-between rounded-lg bg-white px-1.5 py-1.5 text-xs font-bold shadow-sm dark:bg-slate-900">
                  <span>{admin ? (who === 'customers' ? 'Customers total' : 'Admin total') : 'Total'}</span>
                  <span className="tabular-nums">
                    {formatNumber(data.total)}
                    <span className="text-emerald-600 dark:text-emerald-400"> · {formatNumber(sumContacts)}</span>
                  </span>
                </div>
              )}
              <p className="mt-1 px-1.5 text-[10px] text-slate-400">
                Pages read · <span className="text-emerald-600 dark:text-emerald-400">with phone/email</span>
                {admin && (
                  <>
                    {' '}
                    · <Clock className="inline h-2.5 w-2.5 align-[-1px]" aria-hidden="true" /> Total = start → last page
                  </>
                )}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
