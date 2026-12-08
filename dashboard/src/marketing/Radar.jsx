// The hero's radar: thin rings, a crosshair and a faint dotted world map behind the headline, a sweep that turns
// once every 8 s, and dots that ping as it passes — each ping may float in a small glass card with an example
// (anonymised) business. CSS transform/opacity only; it pauses when the hero is off-screen or the tab is hidden.
// Reduced motion: a still radar and three still cards. Under 1280 px the cards sit in a band under the text (2 at a time).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AtSign, Car, Dumbbell, Globe, GraduationCap, Home, MessageCircle, Phone, Plane, Scissors, ShoppingBag, Sofa, Stethoscope, UtensilsCrossed } from 'lucide-react';
import { cn } from '../lib/utils';

const PERIOD = 8000; // one turn of the sweep, ms — keep in step with .radar-sweep in index.css
const CARD_MS = 2900; // a card's whole life (in 0.25 s, 2.5 s shown, out 0.25 s)

// ---------------- the faint dotted world map: land as longitude ranges every 5° of latitude ----------------
const LAND = {
  75: [[-120, -70], [-60, -20], [60, 140]],
  70: [[-165, -140], [-130, -65], [-55, -22], [18, 30], [30, 180]],
  65: [[-165, -62], [-52, -38], [-22, -14], [12, 180]],
  60: [[-160, -65], [-48, -42], [5, 165]],
  55: [[-130, -60], [-6, 0], [8, 140], [155, 162]],
  50: [[-125, -55], [-5, 1], [0, 140]],
  45: [[-124, -65], [-2, 135], [140, 145]],
  40: [[-124, -74], [-9, 3], [12, 122], [126, 129], [140, 142]],
  35: [[-120, -77], [-6, 11], [33, 120], [132, 140]],
  30: [[-115, -82], [-10, 32], [35, 122]],
  25: [[-112, -98], [-84, -75], [-15, 35], [37, 57], [62, 121]],
  20: [[-105, -87], [-16, 38], [40, 58], [70, 87], [93, 110]],
  15: [[-92, -84], [-17, 42], [43, 52], [73, 80], [97, 109], [120, 124]],
  10: [[-85, -62], [-15, 51], [76, 80], [98, 106], [122, 126]],
  5: [[-77, -52], [-8, 48], [100, 104], [110, 118]],
  0: [[-80, -50], [9, 42], [98, 105], [109, 118], [120, 124]],
  '-5': [[-80, -35], [12, 40], [105, 115], [132, 150]],
  '-10': [[-77, -37], [13, 40], [141, 150]],
  '-15': [[-75, -39], [12, 40], [44, 50], [125, 145]],
  '-20': [[-70, -40], [13, 35], [44, 48], [114, 149]],
  '-25': [[-70, -47], [15, 33], [113, 153]],
  '-30': [[-71, -51], [17, 31], [115, 153]],
  '-35': [[-72, -57], [117, 150]],
  '-40': [[-73, -63], [145, 148], [172, 178]],
  '-45': [[-75, -66], [167, 171]],
  '-50': [[-75, -69]],
};
// one path of zero-length strokes with round caps = one dot each (cheap: a single SVG element)
const MAP_PATH = Object.entries(LAND)
  .flatMap(([lat, spans]) => spans.flatMap(([a, b]) => {
    const out = [];
    for (let lon = Math.ceil(a / 5) * 5; lon <= b; lon += 5) out.push(`M${lon + 180} ${90 - Number(lat)}h0`);
    return out;
  }))
  .join('');

// ---------------- the dots the sweep passes (angle clockwise from 12 o'clock, radius as a share of the radar) ----------------
const DOTS = [
  { a: 18, r: 0.78 }, { a: 52, r: 0.9, card: 1 }, { a: 84, r: 0.62 }, { a: 112, r: 0.86, card: 1 }, { a: 148, r: 0.72, card: 1 },
  { a: 196, r: 0.82, card: 1 }, { a: 232, r: 0.66, card: 1 }, { a: 262, r: 0.9, card: 1 }, { a: 300, r: 0.74, card: 1 }, { a: 334, r: 0.88 },
].map((d) => ({ ...d, x: 50 + 50 * d.r * Math.sin((d.a * Math.PI) / 180), y: 50 - 50 * d.r * Math.cos((d.a * Math.PI) / 180) }));

// ---------------- example businesses — invented and partly blurred, never real names or logos ----------------
const BIZ = [
  { icon: Scissors, name: ['Glow', 'Skin Studio'], cat: 'Beauty salon', cc: 'US', ads: 12, days: 46, c: [1, 1, 1, 0] },
  { icon: Dumbbell, name: ['Urban', 'Fit Club'], cat: 'Gym', cc: 'DE', ads: 8, days: 112, c: [1, 0, 1, 1] },
  { icon: Stethoscope, name: ['Bright', 'Smile Dental'], cat: 'Dental clinic', cc: 'AE', ads: 5, days: 23, c: [1, 1, 0, 1] },
  { icon: Home, name: ['Casa', 'Realty Group'], cat: 'Real estate', cc: 'IN', ads: 21, days: 64, c: [1, 1, 1, 1] },
  { icon: ShoppingBag, name: ['Nova', 'Boutique'], cat: 'Online store', cc: 'BD', ads: 34, days: 9, c: [1, 1, 0, 0] },
  { icon: UtensilsCrossed, name: ['Olive', '& Thyme'], cat: 'Restaurant', cc: 'IT', ads: 6, days: 31, c: [1, 0, 1, 1] },
  { icon: GraduationCap, name: ['Bright', 'Path Academy'], cat: 'Education', cc: 'NG', ads: 14, days: 88, c: [1, 1, 1, 0] },
  { icon: Car, name: ['Swift', 'Car Rental'], cat: 'Car rental', cc: 'FR', ads: 9, days: 17, c: [1, 1, 0, 1] },
  { icon: Sofa, name: ['Nest', 'Furniture Co.'], cat: 'Furniture', cc: 'NL', ads: 27, days: 140, c: [1, 0, 1, 1] },
  { icon: Plane, name: ['Sky', 'Way Travels'], cat: 'Travel agency', cc: 'ID', ads: 11, days: 52, c: [1, 1, 1, 0] },
];

/** Tiny flags drawn here (emoji flags do not show on Windows). */
function Flag({ cc }) {
  const h3 = (a, b, c) => (<><rect width="18" height="4" fill={a} /><rect y="4" width="18" height="4" fill={b} /><rect y="8" width="18" height="4" fill={c} /></>);
  const v3 = (a, b, c) => (<><rect width="6" height="12" fill={a} /><rect x="6" width="6" height="12" fill={b} /><rect x="12" width="6" height="12" fill={c} /></>);
  const art = {
    US: (<><rect width="18" height="12" fill="#B22234" />{[1, 3, 5, 7, 9, 11].map((y) => <rect key={y} y={y * (12 / 13) + 0.0} width="18" height={12 / 13} fill="#fff" />)}<rect width="8" height="6.5" fill="#3C3B6E" /></>),
    DE: h3('#000', '#DD0000', '#FFCE00'),
    AE: (<>{h3('#00732F', '#fff', '#000')}<rect width="5" height="12" fill="#FF0000" /></>),
    IN: (<>{h3('#FF9933', '#fff', '#138808')}<circle cx="9" cy="6" r="1.4" fill="#000080" /></>),
    BD: (<><rect width="18" height="12" fill="#006A4E" /><circle cx="8" cy="6" r="3.6" fill="#F42A41" /></>),
    IT: v3('#009246', '#fff', '#CE2B37'),
    NG: v3('#008751', '#fff', '#008751'),
    FR: v3('#0055A4', '#fff', '#EF4135'),
    NL: h3('#AE1C28', '#fff', '#21468B'),
    ID: (<><rect width="18" height="6" fill="#FF0000" /><rect y="6" width="18" height="6" fill="#fff" /></>),
  }[cc];
  return (
    <svg viewBox="0 0 18 12" width="16" height="11" className="shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10 dark:ring-white/15" aria-label={cc} role="img">
      {art}
    </svg>
  );
}

const CONTACTS = [[Phone, 'Phone'], [MessageCircle, 'WhatsApp'], [AtSign, 'Email'], [Globe, 'Website']];

function BizCard({ b, still }) {
  const Icon = b.icon;
  return (
    <div className={cn('radar-card w-full rounded-2xl border border-white/80 bg-white/75 p-3 text-left shadow-[0_12px_40px_-12px_rgba(76,29,149,.35)] backdrop-blur-md dark:border-white/10 dark:bg-[#1a1430]/75 dark:shadow-[0_12px_40px_-12px_rgba(0,0,0,.7)]', still && 'radar-still')}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-[0_4px_14px_-4px_rgba(192,38,211,.6)]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
            {b.name[0]} <span className="select-none blur-[3.5px]" aria-hidden="true">{b.name[1]}</span>
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Flag cc={b.cc} /> <span className="truncate">{b.cat}</span>
          </p>
        </div>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        {b.ads} ads · active {b.days} days
      </p>
      <div className="mt-2 flex gap-1.5">
        {CONTACTS.map(([I, label], k) => (
          <span key={label} className="relative flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500" title={label}>
            <I className="h-3 w-3" aria-hidden="true" />
            {b.c[k] ? (
              <span className="radar-lit absolute inset-0 flex items-center justify-center rounded-lg bg-emerald-500 text-white dark:bg-emerald-400 dark:text-emerald-950" style={{ animationDelay: `${350 + k * 260}ms` }}>
                <I className="h-3 w-3" aria-hidden="true" />
              </span>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

// where the cards float in. Wide screens: beside the paragraph and buttons, on the radar's outer ring (2 a side).
// Narrower: a band under the text, one left and one right.
const WIDE_SLOTS = [
  { side: 'R', style: { left: 'calc(50% + 360px)', top: '44%' } },
  { side: 'R', style: { left: 'calc(50% + 390px)', top: '70%' } },
  { side: 'L', style: { right: 'calc(50% + 360px)', top: '50%' } },
  { side: 'L', style: { right: 'calc(50% + 390px)', top: '76%' } },
];
const NARROW_SLOTS = [
  { side: 'R', style: { left: 'calc(50% + 5px)', top: 0 } },
  { side: 'L', style: { right: 'calc(50% + 5px)', top: 0 } },
];

function useMedia(q) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, [q]);
  return on;
}

/**
 * The radar engine: returns what the hero draws. `rootRef` = the hero section (watched to pause off-screen).
 * `onPing` is called on every ping (the "detected today" counter goes up by one).
 */
export function useRadar(rootRef, onPing) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const wide = useMedia('(min-width: 1280px)');
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);
  const [pings, setPings] = useState(() => DOTS.map(() => 0));
  const [cards, setCards] = useState([]);
  const elapsed = useRef(0);
  const next = useRef(0);
  const timers = useRef(new Set());
  const slots = wide ? WIDE_SLOTS : NARROW_SLOTS;
  const running = inView && visible && !reduced;

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !('IntersectionObserver' in window)) return setInView(true);
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    const vis = () => setVisible(document.visibilityState !== 'hidden');
    vis();
    document.addEventListener('visibilitychange', vis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
    };
  }, [rootRef]);

  // reduced motion: three still cards (two under 1280 px), no sweep, no pings
  useEffect(() => {
    if (!reduced) return;
    setCards(slots.slice(0, 3).map((_, i) => ({ id: `still${i}`, slot: i, b: BIZ[i], still: true })));
  }, [reduced, slots]);

  // a new layout drops the cards on screen (their slots are different)
  useEffect(() => {
    if (!reduced) setCards([]);
  }, [wide, reduced]);

  const ping = useCallback(
    (i) => {
      setPings((p) => p.map((n, k) => (k === i ? n + 1 : n)));
      onPing?.();
      if (!DOTS[i].card) return;
      const side = DOTS[i].a < 180 ? 'R' : 'L';
      setCards((cur) => {
        const used = new Set(cur.map((c) => c.slot));
        const slot = slots.findIndex((s, k) => s.side === side && !used.has(k));
        if (slot < 0) return cur;
        const id = `c${Date.now()}${i}`;
        const b = BIZ[next.current++ % BIZ.length];
        const t = setTimeout(() => {
          timers.current.delete(t);
          setCards((c) => c.filter((x) => x.id !== id));
        }, CARD_MS);
        timers.current.add(t);
        return [...cur, { id, slot, b }];
      });
    },
    [onPing, slots],
  );

  // keeps time with the CSS sweep (both start and pause together); fires the dots the sweep has just crossed
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const step = Math.min(now - last, PERIOD - 1);
      last = now;
      const a0 = ((elapsed.current % PERIOD) / PERIOD) * 360;
      elapsed.current += step;
      const a1 = ((elapsed.current % PERIOD) / PERIOD) * 360;
      DOTS.forEach((d, i) => {
        if (a0 <= a1 ? d.a > a0 && d.a <= a1 : d.a > a0 || d.a <= a1) ping(i);
      });
    }, 80);
    return () => clearInterval(id);
  }, [running, ping]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return { running, reduced, wide, pings, cards, slots };
}

/** The radar picture itself (rings, crosshair, map, sweep, dots), centred behind the hero text. */
export function RadarBackdrop({ running, reduced, pings }) {
  return (
    <div
      aria-hidden="true"
      className={cn('radar pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[min(150vw,560px)] -translate-x-1/2 -translate-y-1/2 sm:w-[760px] lg:w-[900px]', !running && 'radar-paused')}
    >
      <div className="radar-masked absolute inset-0">
        {/* dotted world map */}
        <svg viewBox="0 0 360 180" className="absolute left-0 top-1/2 w-full -translate-y-1/2 text-violet-950/[0.16] dark:text-violet-200/[0.13]" preserveAspectRatio="xMidYMid meet">
          <path d={MAP_PATH} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
        {/* four rings + crosshair */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full text-violet-600/[0.09] dark:text-violet-300/[0.11]" fill="none" stroke="currentColor">
          {[12.5, 25, 37.5, 49.6].map((r) => <circle key={r} cx="50" cy="50" r={r} vectorEffect="non-scaling-stroke" strokeWidth="1" />)}
          <path d="M50 0.4V99.6M0.4 50H99.6" vectorEffect="non-scaling-stroke" strokeWidth="1" />
        </svg>
        {/* the sweep */}
        {!reduced && <div className="radar-sweep absolute inset-0 rounded-full" />}
      </div>
      {DOTS.map((d, i) => (
        <span key={i} className="radar-dot absolute" style={{ left: `${d.x}%`, top: `${d.y}%` }}>
          <i className="radar-core" />
          {pings[i] > 0 && <i key={pings[i]} className="radar-ring" />}
          {pings[i] > 0 && <i key={`f${pings[i]}`} className="radar-flash" />}
        </span>
      ))}
    </div>
  );
}

/** The cards in their slots (`band`: the narrow-screen strip under the text). */
export function RadarCards({ cards, slots, band, className }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none', band ? 'relative mx-auto h-[128px] w-full max-w-[460px]' : 'absolute inset-0', className)}>
      {cards.map((c) => (
        <div key={c.id} className={cn('absolute', band ? 'w-[calc(50%-5px)]' : 'w-[212px]')} style={slots[c.slot]?.style}>
          <BizCard b={c.b} still={c.still} />
        </div>
      ))}
    </div>
  );
}
