// Ad Tracker → Analysis: ads and advertisers month by month, by category, for a month range / one category / one
// project (server: adCheck.js adAnalysis — from each lead's month history and its category).
// Charts are plain HTML: one indigo series for the months; the 5 biggest categories + Other in a fixed, validated
// categorical order (dataviz palette: light/dark steps), with a legend, tooltips and a table view.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Megaphone, Tags, Users, X } from 'lucide-react';
import { api, qs } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { Button, KpiCard, Skeleton } from './ui';
import { AD_STATUS, AD_STATUS_ORDER } from './AdStatus';

const bdMonth = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 7);
const shift = (m, by) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7);
};
const short = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const long = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
// categorical slots 1–5 (fixed order, validated for light and dark, CVD-safe) + a neutral for "Other"
const SERIES = ['bg-[#2a78d6] dark:bg-[#3987e5]', 'bg-[#eb6834] dark:bg-[#d95926]', 'bg-[#1baf7a] dark:bg-[#199e70]', 'bg-[#eda100] dark:bg-[#c98500]', 'bg-[#e87ba4] dark:bg-[#d55181]'];
const OTHER = 'bg-slate-300 dark:bg-slate-600';
const PRESETS = [3, 6, 12, 24];

function Tip({ children }) {
  return (
    <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg dark:bg-slate-700">
      {children}
    </div>
  );
}

/** Months as columns — one measure (ads or advertisers). */
function MonthColumns({ rows, metric }) {
  const [hover, setHover] = useState(-1);
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  const peak = rows.reduce((b, r, i) => (r[metric] > (rows[b]?.[metric] ?? -1) ? i : b), 0);
  const every = rows.length > 12 ? 2 : 1;
  return (
    <div>
      <div className="relative flex h-56 items-end gap-1 border-b border-slate-200 pt-6 dark:border-white/10 sm:gap-2" onMouseLeave={() => setHover(-1)}>
        {/* recessive grid: half and full */}
        {[0.5, 1].map((g) => (
          <div key={g} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-100 dark:border-white/5" style={{ bottom: `${g * 100 * (200 / 224)}%` }}>
            <span className="absolute -top-2 right-0 bg-white px-1 text-[10px] tabular-nums text-slate-400 dark:bg-slate-900">{formatNumber(Math.round(max * g))}</span>
          </div>
        ))}
        {rows.map((r, i) => (
          <div
            key={r.m}
            tabIndex={0}
            role="img"
            aria-label={`${long(r.m)}: ${formatNumber(r.ads)} ads running, ${formatNumber(r.advertisers)} advertisers`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(-1)}
            className="relative flex h-full flex-1 cursor-default flex-col justify-end rounded-t outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {hover === i && (
              <Tip>
                <b>{long(r.m)}</b>
                <br />
                {formatNumber(r.ads)} ads running · {formatNumber(r.advertisers)} advertisers
              </Tip>
            )}
            {i === peak && r[metric] > 0 && hover !== i && (
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">{formatNumber(r[metric])}</span>
            )}
            <div
              className={cn('w-full rounded-t-[4px] transition-colors', hover === i ? 'bg-indigo-600 dark:bg-indigo-300' : 'bg-indigo-500 dark:bg-indigo-400')}
              style={{ height: `${(r[metric] / max) * 100}%`, minHeight: r[metric] ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden="true">
        {rows.map((r, i) => (
          <span key={r.m} className="flex-1 text-center text-[10px] text-slate-500">{i % every === 0 ? short(r.m) : ''}</span>
        ))}
      </div>
    </div>
  );
}

/** The biggest categories month by month, stacked — legend above, tooltip per column, or as a table. */
function StackedMonths({ stacked }) {
  const [hover, setHover] = useState(-1);
  const [table, setTable] = useState(false);
  const series = stacked.series;
  const color = (s) => (s === 'Other' ? OTHER : SERIES[series.indexOf(s)] || OTHER);
  const totalOf = (x) => series.reduce((n, s) => n + (x.parts[s] || 0), 0);
  const max = Math.max(1, ...stacked.months.map(totalOf));
  const every = stacked.months.length > 12 ? 2 : 1;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300" aria-label="Legend">
          {series.map((s) => (
            <li key={s} className="inline-flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', color(s))} aria-hidden="true" />{s}</li>
          ))}
        </ul>
        <button type="button" onClick={() => setTable((t) => !t)} className="ml-auto text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300" aria-pressed={table}>
          {table ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {table ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-right text-xs tabular-nums">
            <thead className="text-slate-500">
              <tr>
                <th scope="col" className="py-1.5 text-left font-semibold">Month</th>
                {series.map((s) => <th key={s} scope="col" className="px-2 py-1.5 font-semibold">{s}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {stacked.months.map((x) => (
                <tr key={x.m}>
                  <th scope="row" className="py-1.5 text-left font-medium">{long(x.m)}</th>
                  {series.map((s) => <td key={s} className="px-2 py-1.5">{formatNumber(x.parts[s] || 0)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="relative mt-4 flex h-56 items-end gap-1 border-b border-slate-200 dark:border-white/10 sm:gap-2" onMouseLeave={() => setHover(-1)}>
            {stacked.months.map((x, i) => {
              const t = totalOf(x);
              const topIdx = series.reduce((last, s, k) => (x.parts[s] ? k : last), -1); // the top segment gets the rounded end
              return (
                <div
                  key={x.m}
                  tabIndex={0}
                  role="img"
                  aria-label={`${long(x.m)}: ${series.map((s) => `${s} ${formatNumber(x.parts[s] || 0)}`).join(', ')}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(-1)}
                  className="relative flex h-full flex-1 flex-col justify-end outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {hover === i && (
                    <Tip>
                      <b>{long(x.m)}</b> · {formatNumber(t)} ads
                      {series.filter((s) => x.parts[s]).map((s) => (
                        <span key={s} className="mt-0.5 flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-sm', color(s))} />{s}: {formatNumber(x.parts[s])}</span>
                      ))}
                    </Tip>
                  )}
                  {/* segments with a 2px surface gap, rounded only at the top */}
                  <div className="flex w-full flex-col-reverse gap-[2px]" style={{ height: `${(t / max) * 100}%` }}>
                    {series.map((s, k) =>
                      x.parts[s] ? (
                        <div key={s} className={cn('w-full', color(s), k === topIdx && 'rounded-t-[4px]', hover === i && 'brightness-110')} style={{ flexGrow: x.parts[s], flexBasis: 0, minHeight: 2 }} />
                      ) : null,
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden="true">
            {stacked.months.map((x, i) => (
              <span key={x.m} className="flex-1 text-center text-[10px] text-slate-500">{i % every === 0 ? short(x.m) : ''}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Categories({ rows, more, picked, onPick, projectId }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 15);
  const max = Math.max(1, ...rows.map((r) => r.ads));
  return (
    <div>
      <ul className="space-y-2.5">
        {shown.map((r) => (
          <li key={r.name}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <button type="button" onClick={() => onPick(picked === r.name ? '' : r.name)} className={cn('min-w-0 truncate text-left font-medium hover:text-indigo-600', picked === r.name && 'text-indigo-700 dark:text-indigo-300')} title={`Show only ${r.name}`}>
                {r.name}
              </button>
              <span className="shrink-0 text-xs tabular-nums text-slate-500">
                <b className="text-slate-800 dark:text-slate-100">{formatNumber(r.ads)}</b> ads · {formatNumber(r.advertisers)} advertisers · {formatNumber(r.live)} live now · {formatNumber(r.leads)} leads
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400" style={{ width: `${Math.max(r.ads ? 1 : 0, (r.ads / max) * 100)}%` }} />
              </div>
              {r.name !== 'No category' && (
                <Link to={`/leads?${qs({ cat: r.name, project: projectId })}`} className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600" aria-label={`Open the ${r.name} leads`}>
                  Leads <ArrowRight className="inline h-3 w-3" aria-hidden="true" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 15 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-3 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
      {more > 0 && all && <p className="mt-1 text-[11px] text-slate-400">+ {formatNumber(more)} smaller categories</p>}
    </div>
  );
}

export default function AdAnalysis({ projectId }) {
  const now = bdMonth();
  const [f, setF] = useState({ from: shift(now, -11), to: now, category: '' });
  const [metric, setMetric] = useState('ads');
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    setD(null);
    api(`/ad-check/analysis?${qs({ ...f, projectId })}`).then((x) => live && setD(x), () => live && setD({ error: true }));
    return () => {
      live = false;
    };
  }, [f, projectId]);
  const preset = (n) => setF((x) => ({ ...x, from: shift(now, -(n - 1)), to: now }));
  const months = (() => {
    const [a, b] = [f.from, f.to].map((m) => m.split('-').map(Number));
    return (b[0] - a[0]) * 12 + (b[1] - a[1]) + 1;
  })();
  const t = d?.totals;

  return (
    <div className="space-y-5">
      {/* filters: one row above the charts */}
      <section className="card flex flex-wrap items-end gap-3 p-4" aria-label="Filters">
        <div>
          <label htmlFor="an-from" className="label">From</label>
          <input id="an-from" type="month" className="input h-10 w-auto" value={f.from} max={f.to} onChange={(e) => e.target.value && setF((x) => ({ ...x, from: e.target.value }))} />
        </div>
        <div>
          <label htmlFor="an-to" className="label">To</label>
          <input id="an-to" type="month" className="input h-10 w-auto" value={f.to} min={f.from} max={now} onChange={(e) => e.target.value && setF((x) => ({ ...x, to: e.target.value }))} />
        </div>
        <div className="flex gap-1 pb-0.5" role="group" aria-label="Quick range">
          {PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => preset(n)}
              aria-pressed={f.to === now && months === n}
              className={cn('h-9 rounded-lg px-2.5 text-xs font-semibold transition', f.to === now && months === n ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300')}
            >
              {n} mo
            </button>
          ))}
        </div>
        <div className="min-w-[200px] flex-1 sm:flex-none">
          <label htmlFor="an-cat" className="label">Category</label>
          <select id="an-cat" className="input h-10 w-full sm:w-64" value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value }))}>
            <option value="">All categories</option>
            {(d?.allCategories || (f.category ? [{ name: f.category, leads: 0 }] : [])).map((c) => (
              <option key={c.name} value={c.name}>{c.name}{c.leads ? ` (${formatNumber(c.leads)})` : ''}</option>
            ))}
          </select>
        </div>
        {f.category && (
          <Button variant="ghost" size="sm" onClick={() => setF((x) => ({ ...x, category: '' }))}>
            <X className="h-3.5 w-3.5" aria-hidden="true" /> {f.category}
          </Button>
        )}
      </section>

      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : d.error ? (
        <p className="card p-6 text-sm text-rose-600">Could not load the analysis — try again.</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Leads in view" value={t.leads} icon={Users} sub={`${formatNumber(t.withData)} with Ad Library data`} share={t.leads ? (t.withData / t.leads) * 100 : 0} />
            <KpiCard label="Advertisers in range" value={t.advertisers} icon={Megaphone} tone="emerald" sub={`ran ads between ${short(d.from)} and ${short(d.to)}`} share={t.leads ? (t.advertisers / t.leads) * 100 : 0} />
            <KpiCard label="Ads running (sum of months)" value={t.ads} icon={Megaphone} tone="blue" sub={`about ${formatNumber(Math.round(t.ads / Math.max(1, d.months.length)))} a month`} />
            <KpiCard label="Categories" value={t.categories} icon={Tags} tone="amber" sub={f.category ? 'one category chosen' : 'in the leads in view'} />
          </div>

          <section className="card p-5" aria-labelledby="an-status">
            <h3 id="an-status" className="font-display font-bold">Ad status now</h3>
            <div className="mt-3 flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
              {AD_STATUS_ORDER.map((k) => (t[k] ? <div key={k} className={cn('h-full', AD_STATUS[k].dot)} style={{ width: `${(t[k] / Math.max(1, t.leads)) * 100}%` }} /> : null))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AD_STATUS_ORDER.map((k) => (
                <li key={k}>
                  <Link to={`/leads?${qs({ ads: k, project: projectId, cat: f.category })}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className={cn('h-2.5 w-2.5 rounded-full', AD_STATUS[k].dot)} aria-hidden="true" />
                    <span className="flex-1 text-slate-600 dark:text-slate-300">{AD_STATUS[k].label}</span>
                    <b className="tabular-nums">{formatNumber(t[k])}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5" aria-labelledby="an-months">
            <div className="flex flex-wrap items-center gap-2">
              <div>
                <h3 id="an-months" className="font-display font-bold">{metric === 'ads' ? 'Ads running, month by month' : 'Advertisers, month by month'}</h3>
                <p className="text-xs text-slate-500">{long(d.from)} – {long(d.to)}{f.category ? ` · ${f.category}` : ''}</p>
              </div>
              <div className="ml-auto inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-white/5" role="group" aria-label="Measure">
                {[['ads', 'Ads'], ['advertisers', 'Advertisers']].map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)} className={cn('rounded-md px-3 py-1 text-xs font-semibold', metric === k ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-200' : 'text-slate-500')}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4">{d.perMonth.some((r) => r.ads) ? <MonthColumns rows={d.perMonth} metric={metric} /> : <p className="py-10 text-center text-sm text-slate-500">No ads recorded in these months.</p>}</div>
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <section className="card p-5" aria-labelledby="an-cats">
              <h3 id="an-cats" className="font-display font-bold">Categories <span className="text-xs font-semibold text-slate-400">({formatNumber(t.categories)})</span></h3>
              <p className="mb-4 text-xs text-slate-500">By ads running in the range. Click a category to see only it.</p>
              {d.categories.length ? <Categories rows={d.categories} more={d.moreCategories} picked={f.category} onPick={(c) => setF((x) => ({ ...x, category: c }))} projectId={projectId} /> : <p className="text-sm text-slate-500">No categories.</p>}
            </section>
            {!f.category && d.stacked.series.length > 1 && (
              <section className="card p-5" aria-labelledby="an-stack">
                <h3 id="an-stack" className="font-display font-bold">The biggest categories, month by month</h3>
                <p className="mb-3 text-xs text-slate-500">Ads running — the top 5 categories, the rest as Other.</p>
                <StackedMonths stacked={d.stacked} />
              </section>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            “Ads running” adds up, for every month, the ads each page was seen running (from searches and checks) — a page running 10 ads for 3 months counts 30.
            The history covers the last 24 months.
          </p>
        </>
      )}
    </div>
  );
}
