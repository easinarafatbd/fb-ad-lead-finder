// The home page's story in five scenes (docs/marketing/STORY-AND-SEO.md §1). On a wide screen the picture
// stays pinned on the right and changes as each scene's text scrolls past; on a phone each scene shows its
// own picture under the text.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { AtSign, Clock3, Copy, FileSpreadsheet, Globe, MessageCircle, MousePointerClick, Phone, Search, Sheet, Sparkles, TrendingUp } from 'lucide-react';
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

const OLD_STEPS = ['Search the Ad Library', 'Open the advertiser', 'Find their Page', 'Scroll to "About"', 'Copy the phone', 'Paste into a sheet'];
function OldWayVisual() {
  const steps = OLD_STEPS;
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % steps.length), 900);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <Frame className="flex flex-col">
      <div className="flex items-center gap-3">
        <motion.span animate={{ rotate: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
          <Clock3 className="h-5 w-5" aria-hidden="true" />
        </motion.span>
        <div>
          <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">≈ 4 hours</p>
          <p className="text-xs text-slate-500">for 50 leads, by hand</p>
        </div>
      </div>
      <ol className="mt-6 space-y-2">
        {steps.map((s, k) => (
          <li key={s} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-all duration-300', k === i ? 'border-rose-400/30 bg-rose-400/10 text-slate-900 dark:text-white' : 'border-slate-200/70 dark:border-white/5 bg-slate-50 dark:bg-white/[0.02] text-slate-500')}>
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 dark:bg-white/5 text-[11px] font-bold">{k + 1}</span>
            {s}
            {k === i && <Copy className="ml-auto h-3.5 w-3.5 text-rose-300" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <p className="mt-auto pt-4 text-center text-xs text-slate-500">…and again, for every single business.</p>
    </Frame>
  );
}

const WORDS = ['skin care', 'gym', 'real estate', 'dental clinic', 'online store'];
function KeywordVisual() {
  const words = WORDS;
  const [w, setW] = useState(0);
  const [n, setN] = useState(0);
  useEffect(() => {
    const word = words[w];
    const t = setTimeout(
      () => {
        if (n < word.length) setN(n + 1);
        else {
          setN(0);
          setW((x) => (x + 1) % words.length);
        }
      },
      n < word.length ? 85 : 1500,
    );
    return () => clearTimeout(t);
  }, [n, w, words]);
  return (
    <Frame className="flex flex-col justify-center">
      <p className="text-center text-xs font-semibold uppercase tracking-wider text-slate-500">What do your clients sell?</p>
      <div className="mx-auto mt-4 flex w-full max-w-md items-center gap-2 rounded-2xl border border-indigo-400/30 bg-slate-50 dark:bg-white/[0.04] p-2 shadow-[0_0_40px_-10px_rgba(99,102,241,.6)]">
        <Search className="ml-2 h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
        <span className="flex-1 text-lg text-slate-900 dark:text-white">
          {words[w].slice(0, n)}
          <span className="ml-px inline-block h-5 w-px translate-y-1 animate-pulse bg-indigo-300" />
        </span>
        <span className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-bold text-slate-900 dark:text-white">Search</span>
      </div>
      <div className="mx-auto mt-5 flex flex-wrap justify-center gap-2 text-xs">
        {['🇺🇸 United States', '🇬🇧 United Kingdom', '🇮🇳 India', '🇦🇪 UAE', '🇦🇺 Australia'].map((c, i) => (
          <span key={c} className={cn('rounded-full border px-3 py-1', i === 0 ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-900 dark:text-indigo-100' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400')}>{c}</span>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-slate-600 dark:text-slate-400">One keyword. One country. That's the whole setup.</p>
    </Frame>
  );
}

function EngineVisual() {
  const stages = [
    [MousePointerClick, 'Ads collected', 1240, 'text-indigo-600 dark:text-indigo-200', 'from the Meta Ad Library'],
    [Sparkles, 'Businesses', 318, 'text-cyan-700 dark:text-cyan-200', 'one per advertiser, no duplicates'],
    [Phone, 'With a contact', 241, 'text-emerald-600 dark:text-emerald-300', 'phone, WhatsApp, email or website'],
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= 100 ? 0 : x + 2)), 60);
    return () => clearInterval(t);
  }, []);
  const p = Math.min(1, n / 70);
  return (
    <Frame className="flex flex-col justify-center gap-3">
      {stages.map(([Icon, label, total, cls, hint], i) => (
        <div key={label}>
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/5"><Icon className={cn('h-5 w-5', cls)} aria-hidden="true" /></span>
            <div className="flex-1">
              <p className="text-xs text-slate-500">{label}</p>
              <p className={cn('font-display text-2xl font-extrabold tabular-nums', cls)}>{Math.round(total * Math.max(0, Math.min(1, p * 1.4 - i * 0.25))).toLocaleString('en-US')}</p>
            </div>
            <p className="hidden max-w-[10rem] text-right text-[11px] text-slate-500 sm:block">{hint}</p>
          </div>
          {i < stages.length - 1 && (
            <div className="relative mx-auto h-6 w-px bg-slate-100 dark:bg-white/10">
              <motion.span animate={{ y: [0, 24] }} transition={{ duration: 0.9, repeat: Infinity, ease: 'easeIn', delay: i * 0.3 }} className="absolute -left-[3px] top-0 h-1.5 w-1.5 rounded-full bg-cyan-300" />
            </div>
          )}
        </div>
      ))}
      <p className="text-center text-[11px] text-slate-500">Example numbers for one search.</p>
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

function SceneText({ s, i, onActive }) {
  const ref = useRef(null);
  const inView = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => {
    if (inView) onActive(i);
  }, [inView, i, onActive]);
  return (
    <div ref={ref} className="flex min-h-0 flex-col justify-center py-10 lg:min-h-[78vh] lg:py-0">
      <Reveal>
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">{s.tag}</span>
        <h3 className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-3xl">{s.title}</h3>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 dark:text-slate-400">{s.text}</p>
      </Reveal>
      {/* on a phone the picture sits under its text */}
      <div className="mt-8 h-[400px] lg:hidden">
        <s.Visual />
      </div>
    </div>
  );
}

export default function Story() {
  const [active, setActive] = useState(0);
  const Active = SCENES[active].Visual;
  return (
    <section id="story" aria-labelledby="story-h" className="relative scroll-mt-16 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>How it works</Eyebrow>
          <h2 id="story-h" className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">From an ad to a phone call, in five steps</h2>
        </Reveal>
        <div className="mt-10 grid grid-cols-1 gap-x-16 lg:grid-cols-[1fr_1.05fr]">
          <div>
            {SCENES.map((s, i) => (
              <SceneText key={s.tag} s={s} i={i} onActive={setActive} />
            ))}
          </div>
          <div className="hidden lg:block">
            <div className="sticky top-[14vh] h-[72vh] max-h-[560px]">
              {/* progress dots */}
              <div className="absolute -left-8 top-1/2 flex -translate-y-1/2 flex-col gap-2" aria-hidden="true">
                {SCENES.map((s, i) => (
                  <span key={s.tag} className={cn('h-2 w-2 rounded-full transition-all duration-300', i === active ? 'h-6 bg-indigo-500 dark:bg-indigo-400' : 'bg-slate-300 dark:bg-white/15')} />
                ))}
              </div>
              <AnimatePresence mode="wait">
                <motion.div key={active} initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16, scale: 0.98 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="h-full">
                  <Active />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
