// Home page: a dotted world map lit up where we have found advertisers (real counts from /api/public/stats →
// byCountry), and the invitation to our free BD Live Ad Map (map.specter.monster) drawn as a dotted Bangladesh
// with pulsing pins.
import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Download, MapPinned, Radio, Search, Smartphone, Store } from 'lucide-react';
import { cn } from '../lib/utils';
import { CountryFlag } from '../components/CountryPicker';
import { DOTS, H, W } from './worldDots';
import { BD_DOTS, BH, BW } from './bdDots';
import { fmt, usePublicStats } from './stats';
import { Reveal, SectionTitle } from './parts';

const GAP = 10; // svg units between dots
const names = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const nameOf = (c) => {
  try {
    return names?.of(c) || c;
  } catch {
    return c;
  }
};

// parse once: every dot, and each country's dots + middle point
const WORLD = (() => {
  const dots = [];
  const by = {};
  for (const s of DOTS.split(';')) {
    const [x, y, c] = s.split(',');
    const d = { x: +x * GAP + GAP / 2, y: +y * GAP + GAP / 2, c };
    dots.push(d);
    (by[c] ||= []).push(d);
  }
  const mid = {};
  for (const [c, l] of Object.entries(by)) mid[c] = { x: l.reduce((t, d) => t + d.x, 0) / l.length, y: l.reduce((t, d) => t + d.y, 0) / l.length };
  return { dots, mid };
})();

export function WorldMap() {
  const s = usePublicStats();
  const still = useReducedMotion();
  const [hover, setHover] = useState(null);
  const list = s?.byCountry || [];
  const top = list[0]?.n || 1;
  // 0..1 by a log scale, so the small countries still show
  const level = useMemo(() => Object.fromEntries(list.map(({ c, n }) => [c, Math.max(0.25, Math.log10(n + 1) / Math.log10(top + 1))])), [list, top]);
  const pins = list.filter((x) => WORLD.mid[x.c]).slice(0, 6);
  const tip = hover && WORLD.mid[hover.c] ? hover : null;

  return (
    <section id="world" aria-labelledby="world-h" className="relative scroll-mt-24 py-14 lg:py-[64px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle
          eyebrow={<span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live data</span>}
          title={<span id="world-h">Businesses advertising around the world</span>}
          sub="Every lit dot is a country where we have already found active advertisers. Search any of them."
        />

        <Reveal className="relative mt-12">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-1/4 h-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.12),transparent)]" />
          <svg viewBox={`0 0 ${W * GAP} ${H * GAP}`} className="relative h-auto w-full" role="img" aria-label={`World map: advertisers found in ${list.length} countries`}>
            {WORLD.dots.map((d, i) => {
              const lv = level[d.c];
              return (
                <circle
                  key={i}
                  cx={d.x}
                  cy={d.y}
                  r={lv ? 3.8 : 3}
                  className={lv ? 'cursor-pointer' : 'fill-[#c9cfe3] dark:fill-white/15'}
                  style={lv ? { fill: `rgba(79,70,229,${0.35 + lv * 0.65})` } : undefined}
                  onMouseEnter={lv ? () => setHover(list.find((x) => x.c === d.c)) : undefined}
                  onMouseLeave={lv ? () => setHover(null) : undefined}
                />
              );
            })}
            {/* pins on the biggest countries */}
            {pins.map(({ c }, i) => {
              const m = WORLD.mid[c];
              return (
                <g key={c} transform={`translate(${m.x} ${m.y})`} className="pointer-events-none">
                  {!still && (
                    <circle r="9" fill="none" stroke="#6366f1" strokeWidth="2.5">
                      <animate attributeName="r" from="9" to="40" dur="2.4s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
                      <animate attributeName="opacity" from="0.7" to="0" dur="2.4s" begin={`${i * 0.4}s`} repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle r="11" fill="#fff" style={{ filter: 'drop-shadow(0 2px 4px rgba(24,22,42,.35))' }} />
                  <circle r="6.5" fill="#4f46e5" />
                </g>
              );
            })}
          </svg>

          {/* the country under the pointer */}
          {tip && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xl"
              style={{ left: `${(WORLD.mid[tip.c].x / (W * GAP)) * 100}%`, top: `${(WORLD.mid[tip.c].y / (H * GAP)) * 100}%` }}
            >
              <span className="flex items-center gap-2"><CountryFlag code={tip.c} /> {nameOf(tip.c)}</span>
              <span className="mt-0.5 block text-[11px] font-normal text-white/70">{fmt(tip.n)} businesses found</span>
            </div>
          )}
        </Reveal>

        {/* top countries */}
        {list.length > 0 && (
          <ul className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {list.slice(0, 6).map(({ c, n }, i) => (
              <motion.li
                key={c}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.06 }}
                onMouseEnter={() => setHover({ c, n })}
                onMouseLeave={() => setHover(null)}
                className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]"
              >
                <p className="flex items-center gap-2 truncate text-xs font-semibold text-slate-600 dark:text-slate-300"><CountryFlag code={c} /> {nameOf(c)}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">{fmt(n)}</p>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <motion.span
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.9, delay: 0.2 + i * 0.06 }}
                    style={{ width: `${Math.max(6, (level[c] || 0) * 100)}%`, originX: 0 }}
                    className="block h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                  />
                </span>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---------------- BD Live Ad Map ----------------
const MAP = 'https://map.specter.monster';
const BD = BD_DOTS.split(';').map((s) => s.split(',').map(Number));
// a few lit places (rough grid spots): Dhaka, Chattogram, Sylhet, Khulna, Rajshahi, Rangpur, Cox's Bazar
const HOT = [[20, 24, 'Dhaka'], [32, 36, 'Chattogram'], [32, 15, 'Sylhet'], [13, 32, 'Khulna'], [5, 19, 'Rajshahi'], [10, 8, 'Rangpur'], [33, 44, "Cox's Bazar"]];

function BdMap() {
  const still = useReducedMotion();
  return (
    <svg viewBox={`0 0 ${BW * 10} ${BH * 10}`} className="h-full w-full" aria-hidden="true">
      {BD.map(([x, y], i) => {
        const near = HOT.some(([hx, hy]) => Math.abs(hx - x) + Math.abs(hy - y) < 4);
        return <circle key={i} cx={x * 10 + 5} cy={y * 10 + 5} r={near ? 3.4 : 2.8} fill={near ? '#a5b4fc' : 'rgba(255,255,255,0.22)'} />;
      })}
      {HOT.map(([x, y, n], i) => (
        <g key={n} transform={`translate(${x * 10 + 5} ${y * 10 + 5})`}>
          {!still && (
            <circle r="6" fill="none" stroke="#f0abfc" strokeWidth="2">
              <animate attributeName="r" from="6" to="34" dur="2.2s" begin={`${i * 0.3}s`} repeatCount="indefinite" />
              <animate attributeName="opacity" from="0.8" to="0" dur="2.2s" begin={`${i * 0.3}s`} repeatCount="indefinite" />
            </circle>
          )}
          <circle r="7" fill="#fff" />
          <circle r="4.2" fill="#d946ef" />
        </g>
      ))}
    </svg>
  );
}

export function LiveMapPromo() {
  return (
    <section id="map" aria-labelledby="map-h" className="relative scroll-mt-24 px-4 py-14 sm:px-6 lg:py-[64px]">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-[#0e0c22] text-white shadow-[0_40px_100px_-40px_rgba(40,30,120,0.9)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 -top-24 h-80 w-[28rem] rounded-full bg-[#7C5CFF]/40 blur-[110px]" />
          <div className="absolute -bottom-32 right-0 h-80 w-[28rem] rounded-full bg-[#d946ef]/30 blur-[110px]" />
          <div className="absolute bottom-0 left-1/3 h-56 w-80 rounded-full bg-[#4FD1E8]/20 blur-[100px]" />
        </div>
        <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:p-14">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" /><span className="relative h-2 w-2 rounded-full bg-rose-500" /></span>
              Live · Free to explore
            </p>
            <h2 id="map-h" className="mt-5 font-display text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-[2.6rem]">
              See who is advertising in <span className="bg-gradient-to-r from-indigo-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">Bangladesh</span> — on a live map
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/70">
              Every district, area and market. Tap a spot and see the businesses running Facebook ads there right now.
            </p>
            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {[[MapPinned, 'All 64 districts'], [Search, 'Search any area or mall'], [Store, 'Top advertisers per area'], [Smartphone, 'Android app too']].map(([I, t]) => (
                <li key={t} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-sm font-semibold text-white/90">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-fuchsia-500"><I className="h-4 w-4" aria-hidden="true" /></span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={MAP} className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-slate-900 shadow-lg transition hover:-translate-y-0.5">
                <Radio className="h-4 w-4 text-fuchsia-600" aria-hidden="true" /> Open the live map <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </a>
              <a href={`${MAP}/download/bd-ad-map.apk`} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 text-sm font-bold text-white backdrop-blur transition hover:bg-white/15">
                <Download className="h-4 w-4" aria-hidden="true" /> Android app
              </a>
            </div>
          </div>

          {/* dotted Bangladesh with live pins + the QR */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="relative aspect-[40/51] w-full">
              <BdMap />
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.5 }}
                className="absolute left-[2%] top-[44%] rounded-2xl bg-white px-3.5 py-2.5 text-slate-900 shadow-2xl"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-600">Dhaka · now</p>
                <p className="text-sm font-bold">Businesses running ads</p>
              </motion.div>
              <div className="absolute bottom-0 right-0 hidden w-32 rounded-2xl bg-white p-2.5 text-center shadow-2xl sm:block">
                <img src="/app-qr.svg" alt="QR code: download the BD Ad Map app from map.specter.monster/app" width="108" height="108" className="h-auto w-full" loading="lazy" />
                <p className="mt-1 text-[10px] font-semibold text-slate-500">Scan for the app</p>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
