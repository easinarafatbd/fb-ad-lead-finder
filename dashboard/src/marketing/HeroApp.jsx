// The hero's product picture, drawn in code: the real app's look (sidebar, number cards, the lead list) with a
// search finishing — the businesses appear and their contacts light up, once. Made-up example businesses
// (phone numbers in the reserved 555 range). Follows the site's light / dark theme. Visitors who prefer less
// motion see it finished straight away.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AtSign, Bot, CreditCard, FolderOpen, Globe, LayoutDashboard, MessageCircle, Phone, Search, Settings, Sparkles, Users } from 'lucide-react';
import { cn } from '../lib/utils';
import { ContactChip, DEMO_ROWS } from './HeroDemo';

const NAV = [
  [LayoutDashboard, 'Dashboard'],
  [FolderOpen, 'Projects'],
  [Users, 'All Leads', true],
  [Search, 'Searches'],
  [Bot, 'AI Connect'],
  [CreditCard, 'Billing'],
  [Settings, 'Settings'],
];

function useReduced() {
  const [r, setR] = useState(false);
  useEffect(() => setR(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), []);
  return r;
}

export default function HeroApp() {
  const reduced = useReduced();
  // rows appear one by one, then their contacts light up — once, then it stays
  const [rows, setRows] = useState(0);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (reduced) {
      setRows(DEMO_ROWS.length);
      setLit(DEMO_ROWS.length);
      return undefined;
    }
    const t = setTimeout(() => {
      if (rows < DEMO_ROWS.length) setRows((r) => r + 1);
      else if (lit < DEMO_ROWS.length) setLit((l) => l + 1);
    }, rows === 0 ? 900 : 380);
    return () => clearTimeout(t);
  }, [rows, lit, reduced]);

  const kpis = [
    ['Businesses found', '318', Users, 'from-indigo-500 to-violet-600'],
    ['With phone / WhatsApp', '241', Phone, 'from-emerald-500 to-teal-500'],
    ['With email', '156', AtSign, 'from-sky-500 to-indigo-500'],
  ];

  return (
    <div className="relative">
      {/* purple light around the window */}
      <div aria-hidden="true" className="absolute -inset-x-10 -bottom-10 top-10 rounded-[3rem] bg-gradient-to-r from-indigo-400/40 via-violet-400/30 to-fuchsia-400/30 blur-3xl dark:from-indigo-500/30 dark:via-violet-500/20 dark:to-fuchsia-500/20" />
      <div className="relative rounded-[28px] border border-white/70 bg-white/50 p-2 shadow-[0_40px_100px_-40px_rgba(76,52,200,.55)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] sm:p-3">
        <div
          role="img"
          aria-label="Preview of the FB Lead Finder app: a keyword search found 318 businesses running ads, listed with their phone, WhatsApp, email and website"
          className="overflow-hidden rounded-[20px] border border-slate-200/80 bg-slate-50 text-left dark:border-white/10 dark:bg-[#0f0e1d]"
        >
          {/* window bar */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 bg-white px-4 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="mx-auto hidden rounded-full bg-slate-100 px-4 py-1 text-[11px] text-slate-500 dark:bg-white/5 sm:block">specter.monster/leads</span>
          </div>

          <div className="flex">
            {/* sidebar */}
            <div className="hidden w-48 shrink-0 border-r border-slate-200/80 bg-white p-3 dark:border-white/10 dark:bg-white/[0.02] md:block">
              <div className="flex items-center gap-2 px-1 pb-3">
                <img src="/favicon.png" alt="" width={26} height={26} className="rounded-[22%]" />
                <span className="font-display text-[13px] font-extrabold text-slate-900 dark:text-white">FB Lead Finder</span>
              </div>
              <div className="mb-3 flex h-8 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-indigo-500 to-indigo-600 text-[11px] font-semibold text-white shadow-glow">
                <Sparkles className="h-3 w-3" aria-hidden="true" /> New search
              </div>
              <ul className="space-y-0.5">
                {NAV.map(([I, label, on]) => (
                  <li key={label} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium', on ? 'bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-400/20' : 'text-slate-500 dark:text-slate-400')}>
                    <I className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                  </li>
                ))}
              </ul>
            </div>

            {/* main */}
            <div className="min-w-0 flex-1 p-3 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">“skin care” · United States</p>
                  <p className="text-[11px] text-slate-500">1,240 ads collected · pages read for contacts</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/20">● Done</span>
                  <span className="hidden rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10 sm:inline">Export</span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
                {kpis.map(([k, v, I, tone]) => (
                  <div key={k} className="rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(24,22,42,.04)] dark:border-white/10 dark:bg-white/[0.03] sm:p-3">
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-[9px] font-semibold leading-tight text-slate-500 sm:text-[10px]">{k}</p>
                      <span className={cn('hidden h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br text-white sm:flex', tone)}>
                        <I className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="mt-1 font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white sm:text-2xl">{v}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-white/[0.02]">
                <div className="hidden grid-cols-[1fr_auto] border-b border-slate-100 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/5 sm:grid">
                  <span>Business · running ads</span>
                  <span>Contacts</span>
                </div>
                <ul className="min-h-[236px] divide-y divide-slate-100 dark:divide-white/5">
                  {DEMO_ROWS.slice(0, rows).map((r, i) => (
                    <motion.li
                      key={r.name}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="flex items-center gap-3 px-3 py-2.5"
                    >
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white', r.tone)}>{r.name[0]}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-slate-900 dark:text-white sm:text-[13px]">{r.name}</p>
                        <p className="truncate text-[10px] text-slate-500 sm:text-[11px]">
                          {r.cat} · <span className="font-semibold text-emerald-600 dark:text-emerald-400">active {r.days} days</span> · {r.ads} ads
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <ContactChip icon={Phone} on={r.phone} lit={i < lit} label="Phone" />
                        <ContactChip icon={MessageCircle} on={r.wa} lit={i < lit} label="WhatsApp" />
                        <ContactChip icon={AtSign} on={r.mail} lit={i < lit} label="Email" />
                        <ContactChip icon={Globe} on={r.web} lit={i < lit} label="Website" />
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="relative mt-4 text-center text-[11px] text-slate-500">Example preview — the businesses and numbers are made up.</p>
    </div>
  );
}
