// Ad Tracker → Analysis: only what was really counted, in plain words (server: adCheck.js adAnalysis).
//   four numbers — leads, pages advertising in the months chosen, the ads we know of (each once), running ads seen lately
//   the status as last seen · pages running ads month by month · the categories
// Months before collecting started, and the month we are in, are marked: they are not complete.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Info, Megaphone, Radar, Users, X } from 'lucide-react';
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
const PRESETS = [3, 6, 12, 24];

/** Pages running ads, month by month — one series; incomplete months are pale and say why. */
function MonthColumns({ rows, collectedFrom, partialMonth }) {
  const [hover, setHover] = useState(-1);
  const max = Math.max(1, ...rows.map((r) => r.advertisers));
  const every = rows.length > 12 ? 2 : 1;
  const why = (m) => (m < collectedFrom ? 'before collecting started — only pages still advertising later show here' : m === partialMonth ? 'this month is not over yet' : '');
  return (
    <div>
      <div className="relative flex h-56 items-end gap-1 border-b border-slate-200 pt-6 dark:border-white/10 sm:gap-2" onMouseLeave={() => setHover(-1)}>
        {rows.map((r, i) => {
          const pale = !!why(r.m);
          return (
            <div
              key={r.m}
              tabIndex={0}
              role="img"
              aria-label={`${long(r.m)}: ${formatNumber(r.advertisers)} pages running ads${pale ? ` (${why(r.m)})` : ''}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(-1)}
              className="relative flex h-full flex-1 flex-col justify-end rounded-t outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {hover === i && (
                <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg dark:bg-slate-700">
                  <b>{long(r.m)}</b>
                  <br />
                  {formatNumber(r.advertisers)} pages running ads
                  {pale && <span className="mt-0.5 block text-slate-300">{why(r.m)}</span>}
                </div>
              )}
              {r.advertisers > 0 && hover !== i && (
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold tabular-nums text-slate-500">{formatNumber(r.advertisers)}</span>
              )}
              <div
                className={cn('w-full rounded-t-[4px]', pale ? 'bg-indigo-200 dark:bg-indigo-500/30' : 'bg-indigo-500 dark:bg-indigo-400')}
                style={{ height: `${(r.advertisers / max) * 100}%`, minHeight: r.advertisers ? 2 : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden="true">
        {rows.map((r, i) => (
          <span key={r.m} className="flex-1 text-center text-[10px] text-slate-500">{i % every === 0 ? short(r.m) : ''}{r.m === partialMonth ? ' *' : ''}</span>
        ))}
      </div>
    </div>
  );
}

function Categories({ rows, picked, onPick, projectId }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 15);
  const max = Math.max(1, ...rows.map((r) => r.advertisers));
  return (
    <div>
      <ul className="space-y-3">
        {shown.map((r) => (
          <li key={r.name}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <button type="button" onClick={() => onPick(picked === r.name ? '' : r.name)} className={cn('min-w-0 truncate text-left font-medium hover:text-indigo-600', picked === r.name && 'text-indigo-700 dark:text-indigo-300')} title={`Show only ${r.name}`}>
                {r.name}
              </button>
              <span className="shrink-0 text-xs tabular-nums text-slate-500">
                <b className="text-slate-800 dark:text-slate-100">{formatNumber(r.advertisers)}</b> pages advertising · {formatNumber(r.known)} ads known
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400" style={{ width: `${Math.max(r.advertisers ? 1 : 0, (r.advertisers / max) * 100)}%` }} />
              </div>
              {r.name !== 'No category' && (
                <Link to={`/leads?${qs({ cat: r.name, project: projectId })}`} className="shrink-0 text-[11px] font-semibold text-slate-500 hover:text-indigo-600" aria-label={`Open the ${r.name} leads`}>
                  {formatNumber(r.leads)} leads <ArrowRight className="inline h-3 w-3" aria-hidden="true" />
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
    </div>
  );
}

export default function AdAnalysis({ projectId, category = '', onCategory }) {
  const now = bdMonth();
  // empty = the server picks: from when collecting started (at most a year back) to this month
  const [range, setRange] = useState({ from: '', to: '' });
  const [d, setD] = useState(null);
  useEffect(() => {
    let live = true;
    setD(null);
    api(`/ad-check/analysis?${qs({ ...range, category, projectId })}`).then((x) => live && setD(x), () => live && setD({ error: true }));
    return () => {
      live = false;
    };
  }, [range, category, projectId]);
  const from = range.from || d?.from || '';
  const to = range.to || d?.to || now;
  const months = d?.months?.length || 0;
  const preset = (n) => setRange({ from: shift(now, -(n - 1)), to: now });
  const t = d?.totals;
  const stale = t ? Math.max(0, t.live - t.freshLive) : 0;

  return (
    <div className="space-y-5">
      {/* the months */}
      <section className="card flex flex-wrap items-end gap-3 p-4" aria-label="Months">
        <div>
          <label htmlFor="an-from" className="label">From</label>
          <input id="an-from" type="month" className="input h-10 w-auto" value={from} max={to} onChange={(e) => e.target.value && setRange({ from: e.target.value, to })} />
        </div>
        <div>
          <label htmlFor="an-to" className="label">To</label>
          <input id="an-to" type="month" className="input h-10 w-auto" value={to} min={from} max={now} onChange={(e) => e.target.value && setRange({ from, to: e.target.value })} />
        </div>
        <div className="flex gap-1 pb-0.5" role="group" aria-label="Quick range">
          {PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => preset(n)}
              aria-pressed={range.to === now && months === n}
              className={cn('h-9 rounded-lg px-2.5 text-xs font-semibold transition', range.to === now && months === n ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300')}
            >
              {n} mo
            </button>
          ))}
        </div>
        {category && (
          <Button variant="ghost" size="sm" onClick={() => onCategory('')}>
            <X className="h-3.5 w-3.5" aria-hidden="true" /> {category}
          </Button>
        )}
      </section>

      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : d.error ? (
        <p className="card p-6 text-sm text-rose-600">Could not load the analysis — try again.</p>
      ) : (
        <>
          {d.from < d.collectedFrom && (
            <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                You started collecting in <b>{long(d.collectedFrom)}</b>. The months before it are not complete: they only show pages that were still advertising when we found them.
              </span>
            </p>
          )}

          {/* the four numbers — each one counted, nothing guessed */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Leads" value={t.leads} icon={Users} sub={`${formatNumber(t.withData)} with Ad Library data`} share={t.leads ? (t.withData / t.leads) * 100 : 0} />
            <KpiCard label="Pages advertising" value={t.advertisers} icon={Megaphone} tone="emerald" sub={`seen running ads, ${short(d.from)} – ${short(d.to)}`} />
            <KpiCard label="Ads we know" value={t.knownAds} icon={Megaphone} tone="blue" sub="each ad counted once" />
            <KpiCard label="Running ads lately" value={t.freshLive} icon={Radar} tone="amber" sub={`seen in the last ${d.freshDays} days`} />
          </div>

          {/* the status as last seen, and how old it is */}
          <section className="card p-5" aria-labelledby="an-status">
            <h3 id="an-status" className="font-display font-bold">Ad status — as last seen</h3>
            <div className="mt-3 flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
              {AD_STATUS_ORDER.map((k) => (t[k] ? <div key={k} className={cn('h-full', AD_STATUS[k].dot)} style={{ width: `${(t[k] / Math.max(1, t.leads)) * 100}%` }} /> : null))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AD_STATUS_ORDER.filter((k) => t[k] > 0).map((k) => (
                <li key={k}>
                  <Link to={`/leads?${qs({ ads: k, project: projectId, cat: category === 'No category' ? '' : category })}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className={cn('h-2.5 w-2.5 rounded-full', AD_STATUS[k].dot)} aria-hidden="true" />
                    <span className="flex-1 text-slate-600 dark:text-slate-300">{AD_STATUS[k].label}</span>
                    <b className="tabular-nums">{formatNumber(t[k])}</b>
                  </Link>
                </li>
              ))}
            </ul>
            {stale > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <span>
                  <b>{formatNumber(stale)}</b> of the {formatNumber(t.live)} “Live ads” were last seen more than {d.freshDays} days ago — some may have stopped.
                </span>
                <Link to={`/ad-tracker?${qs({ project: projectId, cat: category })}`} className="font-semibold underline">Check them again</Link>
              </p>
            )}
          </section>

          {/* pages running ads, month by month */}
          <section className="card p-5" aria-labelledby="an-months">
            <h3 id="an-months" className="font-display font-bold">Pages running ads, month by month</h3>
            <p className="text-xs text-slate-500">{long(d.from)} – {long(d.to)}{category ? ` · ${category}` : ''}</p>
            <div className="mt-4">
              {d.perMonth.some((r) => r.advertisers) ? (
                <MonthColumns rows={d.perMonth} collectedFrom={d.collectedFrom} partialMonth={d.partialMonth} />
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">No page was seen running ads in these months.</p>
              )}
            </div>
            {d.partialMonth && <p className="mt-2 text-[11px] text-slate-500">* {long(d.partialMonth)} is not over yet.</p>}
          </section>

          {/* the categories */}
          <section className="card p-5" aria-labelledby="an-cats">
            <h3 id="an-cats" className="font-display font-bold">Categories <span className="text-xs font-semibold text-slate-400">({formatNumber(t.categories)})</span></h3>
            <p className="mb-4 text-xs text-slate-500">Most pages advertising first. Click a category to see only it.</p>
            {d.categories.length ? <Categories rows={d.categories} picked={category} onPick={(c) => onCategory?.(c)} projectId={projectId} /> : <p className="text-sm text-slate-500">No categories.</p>}
          </section>
        </>
      )}
    </div>
  );
}
