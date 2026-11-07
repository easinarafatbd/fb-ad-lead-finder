// The hero's product preview, drawn in code (not a screenshot): a keyword types itself, the ads are
// collected, then businesses appear one by one and their contacts light up. It loops. The businesses
// are made-up examples (phone numbers use the reserved 555 range); visitors who prefer less motion
// see the finished list straight away.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AtSign, Globe, Loader2, MessageCircle, Phone, Search } from 'lucide-react';
import { cn } from '../lib/utils';

const KEYWORD = 'skin care';
export const DEMO_ROWS = [
  { name: 'Glow Skin Studio', cat: 'Beauty salon', days: 46, ads: 12, tone: 'from-pink-500 to-rose-500', phone: true, wa: true, mail: true, web: true },
  { name: 'Pure Botanics', cat: 'Skin care brand', days: 112, ads: 31, tone: 'from-emerald-500 to-teal-500', phone: true, wa: false, mail: true, web: true },
  { name: 'Lumière Beauty Co.', cat: 'Cosmetics store', days: 23, ads: 7, tone: 'from-amber-500 to-orange-500', phone: true, wa: true, mail: false, web: true },
  { name: 'Velvet Derm Clinic', cat: 'Dermatologist', days: 64, ads: 18, tone: 'from-indigo-500 to-violet-500', phone: true, wa: true, mail: true, web: false },
  { name: 'Nature Leaf Organics', cat: 'Health & beauty', days: 9, ads: 4, tone: 'from-sky-500 to-cyan-500', phone: false, wa: true, mail: true, web: true },
];

function useReduced() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    setR(!!m?.matches);
  }, []);
  return r;
}

/** One contact chip: grey while the page is being read, coloured once found. */
export function ContactChip({ icon: Icon, on, lit, label }) {
  return (
    <span
      title={label}
      className={cn(
        'flex h-6 w-6 items-center justify-center rounded-md ring-1 ring-inset transition-all duration-500',
        !on
          ? 'bg-slate-50 text-slate-300 ring-slate-200/70 dark:bg-white/[0.02] dark:text-slate-700 dark:ring-white/5'
          : lit
            ? 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300 dark:ring-emerald-400/30'
            : 'bg-white text-slate-400 ring-slate-200 dark:bg-white/[0.04] dark:text-slate-500 dark:ring-white/10',
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
    </span>
  );
}

export default function HeroDemo() {
  const reduced = useReduced();
  // phase: 0 typing · 1 collecting · 2 rows · 3 hold
  const [phase, setPhase] = useState(0);
  const [typed, setTyped] = useState('');
  const [count, setCount] = useState(0);
  const [rows, setRows] = useState(0);
  const [lit, setLit] = useState(0);

  useEffect(() => {
    if (reduced) {
      setTyped(KEYWORD);
      setCount(1240);
      setRows(DEMO_ROWS.length);
      setLit(DEMO_ROWS.length);
      setPhase(3);
      return undefined;
    }
    let t;
    const wait = (ms, fn) => {
      t = setTimeout(fn, ms);
    };
    if (phase === 0) {
      if (typed.length < KEYWORD.length) wait(typed ? 90 : 700, () => setTyped(KEYWORD.slice(0, typed.length + 1)));
      else wait(450, () => setPhase(1));
    } else if (phase === 1) {
      if (count < 1240) wait(28, () => setCount((c) => Math.min(1240, c + 47)));
      else wait(300, () => setPhase(2));
    } else if (phase === 2) {
      if (rows < DEMO_ROWS.length) wait(420, () => setRows((r) => r + 1));
      else if (lit < DEMO_ROWS.length) wait(380, () => setLit((l) => l + 1));
      else wait(200, () => setPhase(3));
    } else {
      wait(3800, () => {
        setTyped('');
        setCount(0);
        setRows(0);
        setLit(0);
        setPhase(0);
      });
    }
    return () => clearTimeout(t);
  }, [phase, typed, count, rows, lit, reduced]);

  const withContact = DEMO_ROWS.slice(0, lit).length;
  return (
    <div className="relative">
      <div aria-hidden="true" className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-indigo-500/30 via-cyan-400/10 to-fuchsia-500/20 blur-2xl" />
      <div
        role="img"
        aria-label="Preview: searching 'skin care' in the United States finds businesses running ads, with their phone, WhatsApp, email and website"
        className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0b1024]/90 shadow-2xl shadow-black/50 backdrop-blur"
      >
        {/* window bar */}
        <div className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          <span className="ml-3 truncate rounded-md bg-white/5 px-2.5 py-1 text-[11px] text-slate-500">specter.monster/search</span>
        </div>

        <div className="p-4 sm:p-5">
          {/* search */}
          <div className="flex items-center gap-2">
            <div className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3">
              <Search className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="text-sm text-white">
                {typed}
                {phase === 0 && <span className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-indigo-300" />}
              </span>
            </div>
            <span className="hidden h-11 items-center rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs font-semibold text-slate-300 sm:flex">🇺🇸 United States</span>
            <span className={cn('flex h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white transition', phase >= 1 ? 'bg-indigo-500' : 'bg-indigo-500/40')}>
              {phase === 1 ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />}
              Search
            </span>
          </div>

          {/* counters */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              ['Ads collected', count.toLocaleString('en-US'), 'text-white'],
              ['Businesses', phase >= 2 ? '318' : phase === 1 ? Math.round((count / 1240) * 318) : '0', 'text-white'],
              ['With contact', phase >= 2 ? `${Math.round((withContact / DEMO_ROWS.length) * 241)}` : '0', 'text-emerald-300'],
            ].map(([k, v, cls]) => (
              <div key={k} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{k}</p>
                <p className={cn('mt-0.5 font-display text-lg font-extrabold tabular-nums', cls)}>{v}</p>
              </div>
            ))}
          </div>

          {/* rows */}
          <div className="mt-4 min-h-[290px] space-y-2">
            <AnimatePresence initial={false}>
              {DEMO_ROWS.slice(0, rows).map((r, i) => {
                const on = i < lit;
                return (
                  <motion.div
                    key={r.name}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-500', on ? 'border-emerald-400/15 bg-emerald-400/[0.03]' : 'border-white/5 bg-white/[0.02]')}
                  >
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-bold text-white', r.tone)}>{r.name[0]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-white">{r.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {r.cat} · <span className="text-emerald-400/90">Active {r.days} days</span> · {r.ads} ads
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <ContactChip icon={Phone} on={r.phone} lit={on} label="Phone" />
                      <ContactChip icon={MessageCircle} on={r.wa} lit={on} label="WhatsApp" />
                      <ContactChip icon={AtSign} on={r.mail} lit={on} label="Email" />
                      <ContactChip icon={Globe} on={r.web} lit={on} label="Website" />
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {phase === 1 && (
              <div className="flex h-[290px] flex-col items-center justify-center gap-3 text-sm text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-300" aria-hidden="true" />
                Collecting advertisers from the Meta Ad Library…
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-500">Example preview — names and numbers are made up.</p>
    </div>
  );
}
