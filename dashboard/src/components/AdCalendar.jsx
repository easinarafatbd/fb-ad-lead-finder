// Ad Tracker → Calendar: a month, day by day (Bangladesh time) — how many pages were found running ads / not when
// they were checked, and how many leads were found that day. A day opens its detail below
// (server: adCheck.js adCalendar / adCalendarDay).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { api, qs } from '../lib/api';
import { cn, formatNumber, safeUrl } from '../lib/utils';
import { Badge, Button, Skeleton } from './ui';

const WEEK = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']; // the Bangladeshi week starts on Saturday
const RESULT = {
  live: ['Running ads', 'emerald', 'bg-emerald-500'],
  ran: ['Ran before', 'amber', 'bg-amber-500'],
  none: ['No ads', 'slate', 'bg-slate-400'],
  noid: ['No Ad Library page', 'slate', 'bg-slate-300 dark:bg-slate-600'],
  failed: ['Could not check', 'rose', 'bg-rose-400'],
};
const ROUND_GROUP = { checked: 'With Ad Library data', unchecked: 'No Ad Library data', all: 'Every lead' };
const bdToday = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);
const shiftMonth = (m, by) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayName = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const noAds = (x) => (x?.ran || 0) + (x?.none || 0);
const checkedOf = (x) => ['live', 'ran', 'none', 'noid', 'failed'].reduce((n, k) => n + (x?.[k] || 0), 0);

/** The month's days in weeks (Saturday first), with blanks before the 1st. */
function weeksOf(month) {
  const [y, mo] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 1) % 7; // Sat = 0
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return cells;
}

function Cell({ day, d, today, selected, max, onPick }) {
  if (!day) return <div aria-hidden="true" className="min-h-[64px] rounded-xl sm:min-h-[104px]" />;
  const checked = checkedOf(d);
  const found = (d?.newWith || 0) + (d?.newWithout || 0);
  const heat = checked ? 0.08 + 0.32 * Math.min(1, checked / max) : 0;
  const label = `${dayName(day)}: ${checked ? `${formatNumber(checked)} checked — ${formatNumber(d.live || 0)} running ads, ${formatNumber(noAds(d))} no ads now` : 'nothing checked'}${found ? `, ${formatNumber(found)} new leads` : ''}`;
  return (
    <button
      type="button"
      onClick={() => onPick(day)}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={cn(
        'relative flex min-h-[64px] flex-col items-stretch rounded-xl border p-1.5 text-left transition sm:min-h-[104px] sm:p-2',
        selected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200 hover:border-indigo-300 dark:border-white/10 dark:hover:border-indigo-400/50',
      )}
      style={heat ? { backgroundColor: `rgba(16,185,129,${heat})` } : undefined}
    >
      <span className={cn('text-xs font-bold tabular-nums sm:text-sm', day === today ? 'flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white' : 'text-slate-700 dark:text-slate-200')}>
        {Number(day.slice(8))}
      </span>
      {/* phone: dots; wider: the numbers */}
      <span className="mt-auto flex gap-1 sm:hidden" aria-hidden="true">
        {d?.live > 0 && <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
        {noAds(d) > 0 && <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />}
        {found > 0 && <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />}
      </span>
      <span className="mt-1 hidden space-y-0.5 text-[11px] leading-tight sm:block" aria-hidden="true">
        {d?.live > 0 && <span className="block font-semibold text-emerald-800 dark:text-emerald-200">● {formatNumber(d.live)} ads</span>}
        {noAds(d) > 0 && <span className="block text-slate-600 dark:text-slate-300">○ {formatNumber(noAds(d))} no ads</span>}
        {found > 0 && <span className="block text-indigo-700 dark:text-indigo-300">+ {formatNumber(found)} new</span>}
      </span>
    </button>
  );
}

function DayPanel({ day, projectId, category, names }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    api(`/ad-check/calendar/day?${qs({ date: day, projectId, category })}`).then(setD, () => setD({ error: true }));
  }, [day, projectId, category]);
  const q = `${projectId ? `&project=${projectId}` : ''}${category && category !== 'No category' ? `&cat=${encodeURIComponent(category)}` : ''}`;
  if (!d) return <Skeleton className="mt-5 h-64" />;
  if (d.error) return <p className="mt-5 text-sm text-rose-600">Could not load this day.</p>;
  return (
    <section className="card mt-5 p-5" aria-labelledby="day-title" aria-live="polite">
      <h3 id="day-title" className="font-display text-lg font-bold">{dayName(day)}</h3>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-white/5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Checked in the Ad Library</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{formatNumber(d.checked)} <span className="text-sm font-semibold text-slate-400">pages</span></p>
          <ul className="mt-2 space-y-1">
            {Object.entries(RESULT).map(([k, [label, , dot]]) => (
              <li key={k} className="flex items-center gap-2 text-sm">
                <span className={cn('h-2.5 w-2.5 rounded-full', dot)} aria-hidden="true" />
                <span className="flex-1 text-slate-600 dark:text-slate-300">{label}</span>
                <b className="tabular-nums">{formatNumber(d.counts[k] || 0)}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-white/5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">New leads found this day</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{formatNumber(d.found.with + d.found.without)}</p>
          <ul className="mt-2 space-y-1.5">
            {[
              ['With Ad Library data', d.found.with, 'live,ran,none', 'bg-emerald-500'],
              ['No Ad Library data', d.found.without, 'unchecked', 'bg-slate-300 dark:bg-slate-600'],
            ].map(([label, n, ads, dot]) => (
              <li key={label}>
                <Link to={`/leads?day=${day}&ads=${ads}${q}`} className="flex items-center gap-2 rounded-lg px-1 py-0.5 text-sm hover:bg-white dark:hover:bg-white/5">
                  <span className={cn('h-2.5 w-2.5 rounded-full', dot)} aria-hidden="true" />
                  <span className="flex-1 text-slate-600 dark:text-slate-300">{label}</span>
                  <b className="tabular-nums">{formatNumber(n)}</b>
                  {n > 0 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {d.rounds.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-semibold">Rounds that checked this day</h4>
          <ul className="mt-2 space-y-1.5 text-sm">
            {d.rounds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-100 px-3 py-2 dark:border-white/5">
                <span className="font-medium">{new Date(r.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                <span className="text-xs text-slate-500">{r.projectId ? names.get(r.projectId) || 'A project' : 'All projects'} · {ROUND_GROUP[r.only] || r.only}</span>
                <span className="ml-auto flex flex-wrap gap-2 text-xs">
                  {Object.entries(r.counts || {}).map(([k, n]) => (
                    <span key={k} className="tabular-nums">{RESULT[k]?.[0] || k}: <b>{formatNumber(n)}</b></span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.pages.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-semibold">Pages checked{d.morePages > 0 ? ` — the latest ${formatNumber(d.pages.length)} of ${formatNumber(d.checked)}` : ''}</h4>
          <div className="mt-2 max-h-[420px] overflow-auto rounded-xl border border-slate-100 dark:border-white/5">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-900">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Page</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Category</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Result</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Ads now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {d.pages.map((p, i) => (
                  <tr key={`${p.pageId}-${i}`}>
                    <td className="max-w-[260px] px-3 py-2">
                      {safeUrl(p.url) ? (
                        <a href={safeUrl(p.url)} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate font-medium hover:text-indigo-600">
                          <span className="truncate">{p.name}</span> <ExternalLink className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="truncate font-medium">{p.name}</span>
                      )}
                    </td>
                    <td className="max-w-[180px] truncate px-3 py-2 text-xs text-slate-500">{p.category || '—'}</td>
                    <td className="px-3 py-2"><Badge tone={RESULT[p.status]?.[1] || 'slate'}>{RESULT[p.status]?.[0] || p.status}</Badge></td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.status === 'live' ? formatNumber(p.adsNow) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {!d.checked && !(d.found.with + d.found.without) && <p className="mt-4 text-sm text-slate-500">Nothing happened on this day.</p>}
    </section>
  );
}

export default function AdCalendar({ projectId, category, names }) {
  const today = bdToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    api(`/ad-check/calendar?${qs({ month, projectId, category })}`).then(setData, () => setData({ days: {}, totals: {} }));
  }, [month, projectId, category]);
  const cells = useMemo(() => weeksOf(month), [month]);
  const max = useMemo(() => Math.max(1, ...Object.values(data?.days || {}).map(checkedOf)), [data]);
  const t = data?.totals || {};
  const go = (by) => {
    const m = shiftMonth(month, by);
    setMonth(m);
    setPicked(m === today.slice(0, 7) ? today : `${m}-01`);
  };

  return (
    <div>
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon" variant="ghost" onClick={() => go(-1)} aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></Button>
          <h2 className="min-w-[170px] text-center font-display text-xl font-bold" aria-live="polite">{monthName(month)}</h2>
          <Button size="icon" variant="ghost" onClick={() => go(1)} aria-label="Next month" disabled={month >= today.slice(0, 7)}><ChevronRight className="h-5 w-5" /></Button>
          {month !== today.slice(0, 7) && (
            <Button size="sm" onClick={() => { setMonth(today.slice(0, 7)); setPicked(today); }}>Today</Button>
          )}
          <dl className="ml-auto flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {[
              ['Running ads', t.live, 'text-emerald-700 dark:text-emerald-300'],
              ['No ads now', noAds(t), 'text-slate-600 dark:text-slate-300'],
              ['New leads', (t.newWith || 0) + (t.newWithout || 0), 'text-indigo-700 dark:text-indigo-300'],
            ].map(([k, v, cls]) => (
              <div key={k} className="flex items-baseline gap-1.5">
                <dt className="text-xs text-slate-500">{k}</dt>
                <dd className={cn('font-bold tabular-nums', cls)}>{data ? formatNumber(v || 0) : '…'}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-2" role="grid" aria-label={`Ad checks in ${monthName(month)}`}>
          {WEEK.map((w) => (
            <div key={w} role="columnheader" className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">{w}</div>
          ))}
          {!data
            ? Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="min-h-[64px] sm:min-h-[104px]" />)
            : cells.map((day, i) => <Cell key={day || `b${i}`} day={day} d={data.days[day]} today={today} selected={day === picked} max={max} onPick={setPicked} />)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-600" /> pages found running ads</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-400" /> checked, no ads now</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-indigo-500" /> new leads found</span>
          <span>Greener day = more pages checked. Bangladesh time.</span>
        </div>
      </section>
      {picked && picked.slice(0, 7) === month && <DayPanel day={picked} projectId={projectId} category={category} names={names} />}
    </div>
  );
}
