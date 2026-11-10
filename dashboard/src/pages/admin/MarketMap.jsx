// Admin → Market Map: every Facebook Page the platform has collected (all users together), on a 3D map of
// Bangladesh — which districts and areas advertise, in which categories, how much, and whose searches found them.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, Box, Flame, Globe2, Hexagon, Layers, Mail, MapPinned, MessageCircle, Pause, Phone, Play, RefreshCw, RotateCcw,
  Sparkles, Users, X,
} from 'lucide-react';
import { api, qs } from '../../lib/api';
import { cn, formatNumber, safeUrl } from '../../lib/utils';
import { NumberTicker, PageHeader, Skeleton } from '../../components/ui';
import { SCALE_CSS, categoryColors, compute, dayLabel, firstDayOf } from './marketMap/compute';

const MapCanvas = lazy(() => import('./marketMap/MapCanvas'));

const MODES = [
  { k: 'districts', label: '3D districts', icon: Box },
  { k: 'hex', label: 'Columns', icon: Hexagon },
  { k: 'heat', label: 'Heatmap', icon: Flame },
  { k: 'dots', label: 'Every Page', icon: Sparkles },
];
const PERIODS = [
  [0, 'All time'],
  [90, '90 days'],
  [30, '30 days'],
  [7, '7 days'],
];
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

export default function MarketMap() {
  const [data, setData] = useState(null);
  const [shapes, setShapes] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('districts');
  const [cat, setCat] = useState(-1);
  const [ws, setWs] = useState(-1);
  const [period, setPeriod] = useState(0);
  const [active, setActive] = useState(false);
  const [contact, setContact] = useState(false);
  const [upTo, setUpTo] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState(null);
  const [rotate, setRotate] = useState(true);
  const [resetKey, setResetKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const mapTop = useRef(null);

  const load = async (fresh) => {
    try {
      const [d, districts, divisions] = await Promise.all([
        api(`/admin/market-map${fresh ? '?fresh=1' : ''}`),
        shapes ? null : fetch('/geo/bd-districts.json').then((r) => r.json()),
        shapes ? null : fetch('/geo/bd-divisions.json').then((r) => r.json()),
      ]);
      setData(d);
      if (districts) setShapes({ districts, divisions });
      setUpTo((u) => (u == null || !fresh ? d.today : u));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load(false);
  }, []);

  const first = useMemo(() => (data ? firstDayOf(data) : 0), [data]);
  const view = useMemo(() => (data ? compute(data, { cat, ws, period, active, contact, upTo: upTo ?? data.today }) : null), [data, cat, ws, period, active, contact, upTo]);
  const colors = useMemo(() => (data ? categoryColors(data.categories.length) : []), [data]);

  // the timeline: play the whole history in about 9 seconds
  useEffect(() => {
    if (!playing || !data) return;
    const span = Math.max(1, data.today - first);
    let day = upTo >= data.today ? first : upTo;
    const step = Math.max(1, Math.round(span / 120));
    const t = setInterval(() => {
      day = Math.min(data.today, day + step);
      setUpTo(day);
      if (day >= data.today) setPlaying(false);
    }, 75);
    return () => clearInterval(t);
  }, [playing]);

  const pick = (d) => {
    setSelected(d);
    if (d != null) setRotate(false);
    mapTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (error) return <div className="card p-8 text-center text-rose-600">{error}</div>;
  if (!data || !view || !shapes) {
    return (
      <div>
        <PageHeader eyebrow="Admin" title="Market Map" subtitle="Every Facebook Page collected on the platform, on a map of Bangladesh" icon={MapPinned} />
        <Skeleton className="h-[640px] w-full rounded-[28px]" />
      </div>
    );
  }

  const t = view.totals;
  const filtersOn = cat >= 0 || ws >= 0 || period || active || contact;
  const topDistricts = data.districts.map((d, i) => ({ ...d, i, pages: view.dist.pages[i], ads: view.dist.ads[i], contact: view.dist.contact[i] })).filter((d) => d.pages).sort((a, b) => b.pages - a.pages);
  const topCats = data.categories.map((c, i) => ({ name: c, i, n: view.cats[i] })).filter((c) => c.n).sort((a, b) => b.n - a.n);
  const timelineOn = upTo != null && upTo < data.today;

  return (
    <div>
      <PageHeader
        eyebrow="Admin · all users"
        title="Market Map"
        subtitle={`${formatNumber(data.totals.placed)} of ${formatNumber(data.totals.pages)} collected Pages placed from their address · updated ${new Date(data.computedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
        icon={MapPinned}
        actions={
          <button
            onClick={async () => {
              setRefreshing(true);
              await load(true);
              setRefreshing(false);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-700 shadow-card ring-1 ring-slate-200 transition hover:text-indigo-700 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10"
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden="true" /> {refreshing ? 'Counting…' : 'Refresh'}
          </button>
        }
      />

      {/* ---------- filters */}
      <div className="card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <Select label="Category" value={cat} onChange={setCat} options={[[-1, `All categories`], ...data.categories.map((c, i) => [i, c])]} dot={cat >= 0 ? rgb(colors[cat]) : null} />
        <Select label="Collected by" value={ws} onChange={setWs} options={[[-1, 'All users'], ...data.workspaces.map((w, i) => [i, w.name])]} />
        <div className="segmented" role="tablist" aria-label="Period">
          {PERIODS.map(([d, l]) => (
            <button key={d} role="tab" aria-selected={period === d} className={cn(period === d && '!bg-white !text-indigo-700 shadow-sm dark:!bg-white/10 dark:!text-white')} onClick={() => setPeriod(d)}>
              {l}
            </button>
          ))}
        </div>
        <Toggle on={active} set={setActive} icon={Activity} label="Ads running now" />
        <Toggle on={contact} set={setContact} icon={Phone} label="Has a contact" />
        {filtersOn ? (
          <button
            onClick={() => {
              setCat(-1);
              setWs(-1);
              setPeriod(0);
              setActive(false);
              setContact(false);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
          </button>
        ) : null}
      </div>

      {/* ---------- the map */}
      {/* phones: the counters sit above the map, so the map stays clear */}
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-[22px] p-2 sm:hidden" style={{ background: '#15122e' }}>
        <Glass label="Pages" value={t.pages} />
        <Glass label="Ads" value={t.ads} />
        <Glass label="With contact" value={t.contact} sub={`${pct(t.contact, t.pages)}%`} />
        <Glass label="Running now" value={t.active} sub={t.newToday ? `+${formatNumber(t.newToday)} today` : ''} live={t.newToday > 0} />
      </div>
      <div ref={mapTop} className="relative scroll-mt-24">
        <div className="relative h-[72vh] min-h-[560px] overflow-hidden rounded-[28px] shadow-card-hover ring-1 ring-indigo-950/20" style={{ background: 'radial-gradient(120% 90% at 50% 10%, #2a1f6b 0%, #15122e 48%, #0b0a18 100%)' }}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.14]" style={{ backgroundImage: 'radial-gradient(rgba(196,181,253,0.9) 1px, transparent 1px)', backgroundSize: '26px 26px' }} />
          <Suspense fallback={<div className="absolute inset-0 grid place-items-center text-sm text-indigo-200">Loading the map…</div>}>
            <MapCanvas data={data} shapes={shapes} view={view} mode={mode} selected={selected} onSelect={pick} autoRotate={rotate} onStopRotate={() => setRotate(false)} resetKey={resetKey} />
          </Suspense>

          {/* counters */}
          <div className="pointer-events-none absolute left-4 top-4 hidden grid-cols-2 gap-2 sm:grid 2xl:grid-cols-4">
            <Glass label="Pages" value={t.pages} />
            <Glass label="Ads" value={t.ads} />
            <Glass label="With contact" value={t.contact} sub={`${pct(t.contact, t.pages)}%`} />
            <Glass label="Running now" value={t.active} sub={t.newToday ? `+${formatNumber(t.newToday)} today` : ''} live={t.newToday > 0} />
          </div>

          {/* look + camera */}
          <div className={cn('absolute right-4 top-4 flex flex-col items-end gap-2 transition-all', selected != null && 'lg:right-[412px]')}>
            <div className="flex rounded-2xl bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur-md" role="tablist" aria-label="Map look">
              {MODES.map(({ k, label, icon: Icon }) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={mode === k}
                  title={label}
                  onClick={() => setMode(k)}
                  className={cn('flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition', mode === k ? 'bg-white text-indigo-700 shadow' : 'text-indigo-100 hover:bg-white/10')}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className={cn('hidden', selected == null ? 'xl:inline' : '2xl:inline')}>{label}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <MapButton onClick={() => setRotate((r) => !r)} active={rotate} label={rotate ? 'Stop turning' : 'Turn slowly'} icon={Globe2} />
              <MapButton
                onClick={() => {
                  setSelected(null);
                  setResetKey((k) => k + 1);
                }}
                label="Whole country"
                icon={RotateCcw}
              />
            </div>
          </div>

          {/* legend */}
          <div className="pointer-events-none absolute bottom-[92px] left-4 hidden rounded-2xl sm:block bg-slate-950/55 px-3.5 py-3 text-[11px] text-indigo-100 ring-1 ring-white/10 backdrop-blur-md">
            {mode === 'dots' ? (
              <div className="grid max-h-40 grid-cols-1 gap-1 overflow-hidden">
                {topCats.slice(0, 7).map((c) => (
                  <span key={c.i} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: rgb(colors[c.i]) }} />
                    <span className="max-w-[150px] truncate">{c.name}</span>
                  </span>
                ))}
              </div>
            ) : (
              <>
                <p className="mb-1.5 font-semibold text-white">{mode === 'districts' ? 'Pages per district' : mode === 'hex' ? 'Pages per spot' : 'Where Pages gather'}</p>
                <div className="h-2 w-40 rounded-full" style={{ background: SCALE_CSS }} />
                <div className="mt-1 flex justify-between opacity-70">
                  <span>few</span>
                  <span>{mode === 'districts' ? formatNumber(view.maxDist) : 'most'}</span>
                </div>
              </>
            )}
            {t.newToday > 0 && (
              <p className="mt-2 flex items-center gap-2 border-t border-white/10 pt-2">
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-emerald-400" /> found today
              </p>
            )}
          </div>

          {/* timeline */}
          <div className={cn('absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-2xl bg-slate-950/55 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-md transition-all', selected != null && 'lg:right-[412px]')}>
            <button
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause' : 'Play the history'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-indigo-400 to-indigo-600 text-white shadow-glow transition hover:scale-105"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-indigo-100">
                <span>{dayLabel(data, first, true)}</span>
                <span className={cn('rounded-full px-2 py-0.5', timelineOn ? 'bg-amber-400 text-slate-900' : 'bg-white/10')}>{timelineOn ? `Up to ${dayLabel(data, upTo, true)}` : 'Today'}</span>
              </div>
              <input
                type="range"
                min={first}
                max={data.today}
                value={upTo ?? data.today}
                onChange={(e) => {
                  setPlaying(false);
                  setUpTo(Number(e.target.value));
                }}
                aria-label="Show Pages collected up to this day"
                className="h-1.5 w-full cursor-pointer accent-indigo-400"
              />
            </div>
          </div>
        </div>

        {/* ---------- one district */}
        {selected != null && <DistrictPanel key={`${selected}-${cat}-${ws}`} data={data} id={selected} cat={cat} ws={ws} view={view} colors={colors} onClose={() => setSelected(null)} onCat={setCat} />}
      </div>

      {/* ---------- summary */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Panel title="Top districts" sub="Click one to fly there" className="lg:row-span-2">
          <ol className="space-y-1">
            {topDistricts.slice(0, 14).map((d, n) => (
              <li key={d.i}>
                <button onClick={() => pick(d.i)} className={cn('group flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-indigo-50 dark:hover:bg-white/5', selected === d.i && 'bg-amber-50 dark:bg-amber-500/10')}>
                  <span className="w-5 text-right text-xs font-bold tabular-nums text-slate-400">{n + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {d.en} <span className="font-normal text-slate-400">{d.bn}</span>
                      </span>
                      <span className="text-sm font-bold tabular-nums">{formatNumber(d.pages)}</span>
                    </div>
                    <Bar value={d.pages} max={topDistricts[0]?.pages} />
                  </div>
                </button>
              </li>
            ))}
            {!topDistricts.length && <li className="py-6 text-center text-sm text-slate-500">No Pages match these filters</li>}
          </ol>
        </Panel>

        <Panel title="Divisions" sub="Pages in each of the 8 divisions">
          <div className="grid grid-cols-2 gap-2">
            {data.divisions
              .map((d, i) => ({ ...d, n: view.div[i] }))
              .sort((a, b) => b.n - a.n)
              .map((d) => (
                <div key={d.en} className="rounded-2xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100 dark:bg-white/[0.03] dark:ring-white/5">
                  <p className="text-xs font-semibold text-slate-500">
                    {d.en} <span className="font-normal">{d.bn}</span>
                  </p>
                  <p className="font-display text-xl font-extrabold tabular-nums">{formatNumber(d.n)}</p>
                  <p className="text-[11px] text-slate-400">{pct(d.n, t.pages)}% of the map</p>
                </div>
              ))}
          </div>
        </Panel>

        <Panel title="Categories" sub="Click one to show only it on the map">
          <div className="space-y-1">
            {topCats.slice(0, 9).map((c) => (
              <button key={c.i} onClick={() => setCat(cat === c.i ? -1 : c.i)} className={cn('flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition hover:bg-indigo-50 dark:hover:bg-white/5', cat === c.i && 'bg-indigo-50 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-500/30')}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: rgb(colors[c.i]) }} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="font-semibold tabular-nums">{formatNumber(c.n)}</span>
                  </div>
                  <Bar value={c.n} max={topCats[0]?.n} color={rgb(colors[c.i])} />
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Growth" sub="New Pages collected each week" className="lg:col-span-2">
          <Growth weeks={view.weeks} data={data} />
        </Panel>

        <Panel title="Who collected" sub="Pages each user's searches found (a Page can be found by several)">
          <div className="space-y-2">
            {data.workspaces
              .map((w, i) => ({ ...w, i, n: view.ws[i] }))
              .filter((w) => w.n)
              .sort((a, b) => b.n - a.n)
              .map((w) => (
                <button key={w.id} onClick={() => setWs(ws === w.i ? -1 : w.i)} className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-indigo-50 dark:hover:bg-white/5', ws === w.i && 'bg-indigo-50 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/10')}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">{w.name.slice(0, 2).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{w.name}</span>
                      <span className="font-semibold tabular-nums">{formatNumber(w.n)}</span>
                    </div>
                    <Bar value={w.n} max={t.pages} />
                  </div>
                </button>
              ))}
          </div>
        </Panel>

        <Panel title="Top keywords" sub="What users searched for, by ads collected (all time)" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            {data.keywords.map((k, i) => (
              <span key={k.keyword} className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ring-1 ring-inset', i < 3 ? 'bg-indigo-600 font-semibold text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-200 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10')}>
                {k.keyword}
                <span className={cn('text-xs tabular-nums', i < 3 ? 'text-indigo-100' : 'text-slate-400')}>{formatNumber(k.ads)} ads</span>
              </span>
            ))}
          </div>
        </Panel>
      </div>

      <p className="mt-6 text-center text-[11px] text-slate-400">
        Places come from the address written on each Facebook Page — points sit in the centre of their area or district, not at the shop's door. {formatNumber(data.totals.pages - data.totals.placed)} Pages have no address in Bangladesh and are not on the map. Boundaries: BBS / OCHA (CC BY 3.0 IGO).
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

function Glass({ label, value, sub, live }) {
  return (
    <div className="min-w-[112px] rounded-2xl bg-slate-950/55 px-3.5 py-2.5 ring-1 ring-white/10 backdrop-blur-md">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-indigo-200">
        {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />}
        {label}
      </p>
      <p className="font-display text-xl font-extrabold tabular-nums text-white">
        <NumberTicker value={value} />
      </p>
      {sub ? <p className="text-[11px] font-semibold text-emerald-300">{sub}</p> : null}
    </div>
  );
}

function MapButton({ onClick, active, label, icon: Icon }) {
  return (
    <button onClick={onClick} className={cn('inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold ring-1 backdrop-blur-md transition', active ? 'bg-indigo-500/80 text-white ring-indigo-300/40' : 'bg-white/10 text-indigo-100 ring-white/15 hover:bg-white/20')}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
    </button>
  );
}

function Select({ label, value, onChange, options, dot }) {
  return (
    <label className="relative inline-flex h-10 items-center gap-2 rounded-full bg-slate-50 pl-3.5 pr-2 text-sm ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:ring-white/10">
      {dot ? <span className="h-2.5 w-2.5 rounded-full" style={{ background: dot }} /> : <Layers className="h-4 w-4 text-slate-400" aria-hidden="true" />}
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="max-w-[190px] cursor-pointer truncate rounded-full border-0 bg-transparent py-0 pl-1 pr-7 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-400 dark:text-white">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

function Toggle({ on, set, icon: Icon, label }) {
  return (
    <button
      onClick={() => set(!on)}
      aria-pressed={on}
      className={cn('inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset transition', on ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200 hover:text-indigo-700 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10')}
    >
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  );
}

function Panel({ title, sub, className, children }) {
  return (
    <section className={cn('card p-5', className)}>
      <h2 className="font-display text-base font-bold tracking-tight">{title}</h2>
      {sub && <p className="mb-4 text-xs text-slate-500">{sub}</p>}
      {children}
    </section>
  );
}

function Bar({ value, max, color }) {
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, pct(value, max))}%`, background: color || 'linear-gradient(90deg, #6A47F0, #c026d3)' }} />
    </div>
  );
}

function Growth({ weeks, data }) {
  const w = weeks.slice(-40);
  const max = Math.max(1, ...w.map((x) => x.pages));
  const total = w.reduce((s, x) => s + x.pages, 0);
  const H = 150;
  const step = 100 / Math.max(1, w.length);
  const pts = w.map((x, i) => [i * step + step / 2, H - (x.pages / max) * (H - 12)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
  return (
    <div>
      <p className="mb-2 font-display text-2xl font-extrabold tabular-nums">
        {formatNumber(total)} <span className="text-sm font-semibold text-slate-400">Pages in {w.length} weeks</span>
      </p>
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label="New Pages collected each week">
        <defs>
          <linearGradient id="mm-growth" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#7F63FB" stopOpacity="0.45" />
            <stop offset="1" stopColor="#7F63FB" stopOpacity="0" />
          </linearGradient>
        </defs>
        {pts.length > 1 && <path d={`${line} L${pts.at(-1)[0]},${H} L${pts[0][0]},${H} Z`} fill="url(#mm-growth)" />}
        {pts.length > 1 && <path d={line} fill="none" stroke="#6A47F0" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
        {w.map((x, i) => (
          <rect key={x.week} x={i * step} y={0} width={step} height={H} fill="transparent">
            <title>{`Week of ${dayLabel(data, x.week * 7)}: ${formatNumber(x.pages)} Pages`}</title>
          </rect>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>{w[0] ? dayLabel(data, w[0].week * 7) : ''}</span>
        <span>this week</span>
      </div>
    </div>
  );
}

function DistrictPanel({ data, id, cat, ws, view, colors, onClose, onCat }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api(`/admin/market-map/district/${id}?${qs({ cat: cat >= 0 ? cat : '', ws: ws >= 0 ? data.workspaces[ws].id : '' })}`)
      .then(setD)
      .catch((e) => setErr(e.message));
  }, [id, cat, ws]);
  const info = data.districts[id];
  return (
    <aside className="card mt-4 flex max-h-[80vh] flex-col overflow-hidden lg:absolute lg:bottom-4 lg:right-4 lg:top-4 lg:z-10 lg:mt-0 lg:max-h-none lg:w-[380px] lg:shadow-dropdown" aria-label={`${info.en} district`}>
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-5 text-white">
        <span aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white">
          <X className="h-4 w-4" />
        </button>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">{data.divisions[info.div].en} division</p>
        <h2 className="font-display text-2xl font-extrabold tracking-tight">
          {info.en} <span className="text-lg font-semibold text-white/80">{info.bn}</span>
        </h2>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {[
            ['Pages', view.dist.pages[id]],
            ['Ads', view.dist.ads[id]],
            ['Contact', view.dist.contact[id]],
            ['Running', view.dist.active[id]],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl px-1 py-2 ring-1 ring-inset ring-white/15" style={{ background: 'rgba(255,255,255,0.12)' }}>
              <p className="font-display text-base font-extrabold tabular-nums">{formatNumber(v)}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">{l}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {err && <p className="text-sm text-rose-600">{err}</p>}
        {!d && !err && (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        )}
        {d && (
          <>
            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-500">What they advertise</h3>
              <div className="flex flex-wrap gap-1.5">
                {d.categories.map((c) => {
                  const ci = data.categories.indexOf(c.name);
                  return (
                    <button key={c.name} onClick={() => ci >= 0 && onCat(ci)} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:ring-indigo-300 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10">
                      <span className="h-2 w-2 rounded-full" style={{ background: rgb(colors[ci >= 0 ? ci : colors.length - 1]) }} />
                      {c.name || 'Uncategorised'} <span className="tabular-nums text-slate-400">{formatNumber(c.pages)}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {d.areas.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-500">Busiest areas</h3>
                <div className="space-y-1.5">
                  {d.areas.slice(0, 8).map((a) => (
                    <div key={a.name}>
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{a.name}</span>
                        <span className="tabular-nums text-slate-500">{formatNumber(a.pages)}</span>
                      </div>
                      <Bar value={a.pages} max={d.areas[0].pages} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-slate-500">Biggest advertisers</h3>
              <ul className="space-y-2">
                {d.pages.map((p) => (
                  <li key={p.pageId} className="rounded-2xl p-3 ring-1 ring-inset ring-slate-100 transition hover:ring-indigo-200 dark:ring-white/5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a href={safeUrl(p.url)} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold text-slate-900 hover:text-indigo-700 dark:text-white">
                          {p.name}
                        </a>
                        <p className="truncate text-xs text-slate-500">
                          {[p.category, p.area].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', p.active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
                        {formatNumber(p.ads)} ads
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {p.phone && <Chip icon={Phone} tone="emerald" text={p.phone} />}
                      {p.whatsapp && <Chip icon={MessageCircle} tone="green" text="WhatsApp" />}
                      {p.email && <Chip icon={Mail} tone="sky" text="Email" />}
                      {p.users.map((u) => (
                        <span key={u} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
                          <Users className="h-3 w-3" aria-hidden="true" /> {u}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
                {!d.pages.length && <li className="py-4 text-center text-sm text-slate-500">No Pages here with these filters</li>}
              </ul>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

function Chip({ icon: Icon, tone, text }) {
  const tones = {
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    green: 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone])}>
      <Icon className="h-3 w-3" aria-hidden="true" /> {text}
    </span>
  );
}
