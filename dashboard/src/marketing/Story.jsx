// The home page's story in five scenes (docs/marketing/STORY-AND-SEO.md §1), each with its own picture.
import { Fragment, useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { ArrowRight, AtSign, Check, ChevronDown, Clock3, FileSpreadsheet, FileText, Globe, Loader2, Megaphone, MessageCircle, Phone, Search, Sheet, TrendingUp } from 'lucide-react';
import { cn } from '../lib/utils';
import { ContactChip, DEMO_ROWS } from './HeroDemo';
import { Eyebrow, Reveal } from './parts';

// the pictures are screens inside the page: light on the light site, dark on the dark one
const Frame = ({ children, className }) => (
  <div className={cn('relative h-full w-full overflow-hidden rounded-[28px] border border-slate-200/80 bg-gradient-to-b from-white to-indigo-50/70 p-6 shadow-card-hover dark:border-white/10 dark:from-[#16142b] dark:to-[#0d0c1a] dark:shadow-2xl dark:shadow-black/40', className)}>{children}</div>
);

function SignalVisual() {
  const ads = [
    ['Glow Skin Studio', 'from-pink-500 to-rose-500', 46, 'New summer facial — book this week'],
    ['UrbanFit Gym', 'from-amber-500 to-orange-500', 112, 'First month free for new members'],
    ['Bright Smile Dental', 'from-sky-500 to-cyan-500', 23, 'Free check-up for new patients'],
    ['Casa Furniture', 'from-emerald-500 to-teal-500', 64, 'Winter sale — up to 40% off'],
  ];
  return (
    <Frame>
      <div className="grid h-full grid-cols-2 gap-3">
        {ads.map(([n, tone, d, text], i) => (
          <motion.div
            key={n}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: [0, -6, 0] }}
            transition={{ opacity: { delay: i * 0.12 }, y: { duration: 4 + i, repeat: Infinity, ease: 'easeInOut' } }}
            className="flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-3"
          >
            <div className="flex items-center gap-2">
              <span className={cn('h-7 w-7 rounded-full bg-gradient-to-br', tone)} />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{n}</p>
                <p className="text-[10px] text-slate-500">Sponsored</p>
              </div>
            </div>
            <div className={cn('mt-3 h-16 rounded-xl bg-gradient-to-br opacity-40', tone)} />
            <p className="mt-2 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">{text}</p>
            <span className="mt-auto inline-flex w-fit items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Active · {d} days
            </span>
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

// 02 — the old way: grey and dull. Too many browser tabs, a copy/paste loop, a half-empty sheet.
const OLD_TABS = ['Ad Library', 'Glow Sk…', 'Facebook', 'About', 'Urban F…', 'Sheet1', 'Bright…', 'About', 'Casa F…'];
const OLD_STEPS = ['Search the Ad Library', 'Open the advertiser', 'Find their Page', 'Scroll to "About"', 'Copy the phone', 'Paste into a sheet'];
function OldWayVisual() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % OLD_STEPS.length), 1100);
    return () => clearInterval(t);
  }, []);
  const tab = i % OLD_TABS.length;
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[28px] border border-slate-200 bg-slate-100 p-5 shadow-card grayscale dark:border-white/10 dark:bg-[#17161f] sm:p-6">
      {/* a cramped browser */}
      <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white dark:border-white/10 dark:bg-[#1f1e29]">
        <div className="flex items-end gap-0.5 overflow-hidden bg-slate-200 px-2 pt-2 dark:bg-[#121119]">
          {OLD_TABS.map((t, k) => (
            <span key={k} className={cn('min-w-0 shrink truncate rounded-t-lg px-2 py-1.5 text-[10px] font-medium transition-colors duration-300', k === tab ? 'bg-white text-slate-800 dark:bg-[#1f1e29] dark:text-slate-200' : 'bg-slate-300/60 text-slate-500 dark:bg-white/[0.04] dark:text-slate-500')} style={{ maxWidth: 74 }}>
              {t}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-white/5">
          <span className="h-5 flex-1 rounded-md bg-slate-100 px-2 text-[10px] leading-5 text-slate-400 dark:bg-white/5">facebook.com/ads/library/?q=…</span>
        </div>
        <div className="space-y-1 p-2.5">
          {OLD_STEPS.map((s, k) => (
            <div key={s} className={cn('flex items-center gap-2 rounded-lg px-2 py-1 text-[12px] transition-all duration-300', k === i ? 'bg-slate-200 text-slate-800 dark:bg-white/10 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500')}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-[10px] font-bold dark:bg-white/5">{k + 1}</span>
              {s}
              {k === i && k >= 4 && <span className="ml-auto rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-slate-300 dark:text-slate-900">{k === 4 ? 'Ctrl+C' : 'Ctrl+V'}</span>}
            </div>
          ))}
        </div>
      </div>
      {/* the sheet that never fills up */}
      <div className="mt-3 grid grid-cols-[1.4fr_1fr_1fr] gap-px overflow-hidden rounded-xl border border-slate-300/80 bg-slate-300/80 text-[10px] dark:border-white/10 dark:bg-white/10">
        {['Business', 'Phone', 'Email', 'Glow Sk…', '+1 555…', '', 'Urban F…', '', ''].map((c, k) => (
          <span key={k} className={cn('h-6 truncate bg-white px-2 leading-6 dark:bg-[#1f1e29]', k < 3 ? 'font-bold text-slate-600 dark:text-slate-300' : 'text-slate-500')}>{c}</span>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[12px] text-slate-500">
        <span className="flex items-center gap-1.5"><Clock3 className="h-4 w-4" aria-hidden="true" /> ≈ 4 hours for 50 leads</span>
        <span>2 of 50 done</span>
      </div>
    </div>
  );
}

// 03 — one keyword: "skin care" types itself, then a country is picked from the list.
const PICK = ['United States', 'United Kingdom', 'Germany', 'India', 'Bangladesh'];
function KeywordVisual() {
  const word = 'skin care';
  const [n, setN] = useState(0); // letters typed
  const [phase, setPhase] = useState(0); // 0 typing · 1 list open · 2 picked · 3 searching
  const [hi, setHi] = useState(-1);
  useEffect(() => {
    let t;
    if (phase === 0) t = setTimeout(() => (n < word.length ? setN(n + 1) : setPhase(1)), n < word.length ? 110 : 500);
    else if (phase === 1) t = setTimeout(() => (hi < 0 ? setHi(0) : setPhase(2)), 700);
    else if (phase === 2) t = setTimeout(() => setPhase(3), 900);
    else
      t = setTimeout(() => {
        setN(0);
        setHi(-1);
        setPhase(0);
      }, 1800);
    return () => clearTimeout(t);
  }, [n, phase, hi]);
  const picked = phase >= 2 ? PICK[0] : null;
  return (
    <Frame className="flex flex-col justify-center">
      <p className="text-center text-xs font-semibold uppercase tracking-wider text-slate-500">What do your clients sell?</p>
      <div className="mx-auto mt-4 w-full max-w-md space-y-3">
        <div className="flex items-center gap-2 rounded-2xl border border-violet-300/60 bg-white p-2 shadow-[0_0_40px_-12px_rgba(139,92,246,.6)] dark:border-violet-400/30 dark:bg-white/[0.05]">
          <Search className="ml-2 h-5 w-5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <span className="flex-1 text-lg text-slate-900 dark:text-white">
            {word.slice(0, n)}
            {phase === 0 && <span className="ml-px inline-block h-5 w-px translate-y-1 animate-pulse bg-violet-500" />}
          </span>
        </div>
        <div className="relative">
          <div className={cn('flex items-center gap-2 rounded-2xl border bg-white px-4 py-3 text-sm transition dark:bg-white/[0.05]', phase === 1 ? 'border-violet-400 ring-4 ring-violet-500/15 dark:border-violet-400/60' : 'border-slate-200 dark:border-white/10')}>
            <Globe className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className={picked ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'}>{picked || 'Choose a country'}</span>
            <ChevronDown className={cn('ml-auto h-4 w-4 text-slate-400 transition-transform', phase === 1 && 'rotate-180')} aria-hidden="true" />
          </div>
          <div className={cn('absolute inset-x-0 top-full z-10 mt-1.5 origin-top rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card-hover transition duration-300 dark:border-white/10 dark:bg-[#1c1832]', phase === 1 ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0')}>
            {PICK.map((c, k) => (
              <div key={c} className={cn('flex items-center justify-between rounded-xl px-3 py-1.5 text-[13px] transition-colors', k === hi ? 'bg-violet-50 font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-100' : 'text-slate-600 dark:text-slate-400')}>
                {c}
                {k === hi && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </div>
        <div className={cn('flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white transition duration-300', phase >= 2 ? 'bg-gradient-to-r from-violet-600 to-fuchsia-500 shadow-glow' : 'bg-slate-300 dark:bg-white/10', phase === 3 && 'scale-[0.98]')}>
          {phase === 3 ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Collecting ads…</> : 'Find businesses'}
        </div>
      </div>
      <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">One keyword. One country. That's the whole setup.</p>
    </Frame>
  );
}

// 04 — the engine: three counters climb, one after the other — Ads → Pages → Contacts.
function EngineVisual() {
  const stages = [
    [Megaphone, 'Ads', 1240, 'from the Meta Ad Library'],
    [FileText, 'Pages', 318, 'one per advertiser'],
    [Phone, 'Contacts', 241, 'phone, WhatsApp, email'],
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= 130 ? 0 : x + 1)), 50);
    return () => clearInterval(t);
  }, []);
  const share = (i) => Math.max(0, Math.min(1, (n - i * 25) / 50));
  return (
    <Frame className="flex flex-col justify-center">
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 sm:gap-2">
        {stages.map(([Icon, label, total, hint], i) => (
          <Fragment key={label}>
            {i > 0 && <ArrowRight className={cn('h-4 w-4 transition-colors duration-300', share(i) > 0 ? 'text-fuchsia-500' : 'text-slate-300 dark:text-white/15')} aria-hidden="true" />}
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-1.5 py-4 text-center dark:border-white/10 dark:bg-white/[0.04] sm:px-3">
              <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl transition duration-300', share(i) > 0 ? 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-glow' : 'bg-slate-100 text-slate-400 dark:bg-white/5')}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-xl font-extrabold tabular-nums text-slate-900 dark:text-white sm:text-2xl">{Math.round(total * share(i)).toLocaleString('en-US')}</p>
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">{label}</p>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className="h-full w-full origin-left rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ transform: `scaleX(${share(i)})` }} />
              </div>
              <p className="mt-2 hidden text-[10px] leading-tight text-slate-500 sm:block">{hint}</p>
            </div>
          </Fragment>
        ))}
      </div>
      <p className="mt-6 text-center text-[12px] text-slate-500">Runs in the background — you get an email when it is done. Example numbers for one search.</p>
    </Frame>
  );
}

function ListVisual() {
  return (
    <Frame className="flex flex-col">
      <div className="flex items-center justify-between">
        <p className="font-display text-sm font-bold text-slate-900 dark:text-white">skin care · United States</p>
        <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">241 with contact</span>
      </div>
      <div className="mt-4 space-y-2">
        {DEMO_ROWS.map((r, i) => (
          <motion.div key={r.name} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="flex items-center gap-3 rounded-xl border border-slate-200/70 dark:border-white/5 bg-slate-50 dark:bg-white/[0.02] px-3 py-2">
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-[11px] font-bold text-slate-900 dark:text-white', r.tone)}>{r.name[0]}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-900 dark:text-white">{r.name}</span>
            <div className="flex gap-1">
              <ContactChip icon={Phone} on={r.phone} lit label="Phone" />
              <ContactChip icon={MessageCircle} on={r.wa} lit label="WhatsApp" />
              <ContactChip icon={AtSign} on={r.mail} lit label="Email" />
              <ContactChip icon={Globe} on={r.web} lit label="Website" />
            </div>
          </motion.div>
        ))}
      </div>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
        {[
          [FileSpreadsheet, 'Excel', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'],
          [Sheet, 'Google Sheets', 'bg-green-500/15 text-green-700 dark:text-green-200'],
          [TrendingUp, 'Ad insights', 'bg-amber-500/15 text-amber-700 dark:text-amber-200'],
        ].map(([Icon, label, cls]) => (
          <span key={label} className={cn('flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold', cls)}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
          </span>
        ))}
      </div>
    </Frame>
  );
}

const SCENES = [
  {
    tag: '01 · The signal',
    title: 'Businesses that advertise are businesses with budget.',
    text: 'Every Facebook or Instagram ad says three things: this business is open, it has money to spend, and it wants more customers — right now. For an agency, a freelancer or a sales team, there is no better signal.',
    Visual: SignalVisual,
  },
  {
    tag: '02 · The old way',
    title: 'Turning ads into a call list used to take all afternoon.',
    text: 'Search the Ad Library, open each advertiser, find their Page, scroll for a phone number, copy, paste — fifty times. Most people give up after ten.',
    Visual: OldWayVisual,
  },
  {
    tag: '03 · One keyword',
    title: 'Type what your clients sell. Pick a country.',
    text: '"Skin care", "gym", "real estate", "dental clinic" — any keyword, any country the Meta Ad Library covers. Add up to fifty keywords at once.',
    Visual: KeywordVisual,
  },
  {
    tag: '04 · The engine',
    title: 'We collect every advertiser and read their Page.',
    text: 'The ads are gathered in the background, each business appears once, and its public Facebook Page is read for the phone, WhatsApp, email and website it publishes. You get an email when it is done.',
    Visual: EngineVisual,
  },
  {
    tag: '05 · Your list',
    title: 'A clean list you can call today.',
    text: 'Filter by contact type, category or how long they have been advertising. Export to Excel or CSV, or keep a Google Sheet in sync for your team.',
    Visual: ListVisual,
  },
];

// each scene: its text and its own picture side by side (stacked on a phone). The picture only runs while it is
// near the screen, so five animations never play at once.
function Scene({ s, i }) {
  const ref = useRef(null);
  const near = useInView(ref, { margin: '200px 0px 200px 0px' });
  const flip = i % 2 === 1;
  return (
    <div className="grid grid-cols-1 items-center gap-8 py-8 lg:grid-cols-2 lg:gap-16 lg:py-10">
      <Reveal className={cn(flip && 'lg:order-2')}>
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">{s.tag}</span>
        <h3 className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-3xl">{s.title}</h3>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 dark:text-slate-400">{s.text}</p>
      </Reveal>
      <div ref={ref} className={cn('h-[400px] sm:h-[420px]', flip && 'lg:order-1')} aria-hidden="true">
        {near ? <s.Visual /> : <Frame />}
      </div>
    </div>
  );
}

export default function Story() {
  return (
    <section id="story" aria-labelledby="story-h" className="relative scroll-mt-16 py-14 lg:py-[60px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>How it works</Eyebrow>
          <h2 id="story-h" className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">From an ad to a phone call, in five steps</h2>
        </Reveal>
        <div className="mt-8">
          {SCENES.map((s, i) => (
            <Scene key={s.tag} s={s} i={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
