// Plan cards (live prices from /api/public/plans), the FAQ, and the /pricing page made of them.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, X } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { FAQ } from './seo';
import { Backdrop, Reveal, SectionTitle, SiteShell } from './parts';
import { FinalCta } from './sections';

export function usePlans() {
  const [plans, setPlans] = useState(null);
  useEffect(() => {
    api('/public/plans').then(setPlans).catch(() => setPlans({ plans: [] }));
  }, []);
  return plans;
}

export function Plans({ data }) {
  if (!data) return <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[30rem] animate-pulse rounded-3xl bg-slate-50 dark:bg-white/[0.04]" />)}</div>;
  if (!data.plans?.length) return <p className="text-center text-slate-600 dark:text-slate-400">Prices are loading — please refresh in a moment.</p>;
  return (
    <>
      <div className={cn('grid gap-5 md:grid-cols-2', data.plans.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>
        {data.plans.map((p, i) => (
          <Reveal key={p.id} delay={i * 0.06}>
            <div
              className={cn(
                'relative flex h-full flex-col rounded-3xl border p-6 transition duration-300 hover:-translate-y-1',
                p.popular
                  ? 'border-indigo-300 bg-gradient-to-b from-indigo-50 to-white shadow-[0_0_60px_-20px_rgba(99,102,241,.55)] dark:border-indigo-400/50 dark:from-indigo-500/[0.16] dark:to-white/[0.02]'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] hover:border-slate-300 dark:hover:border-white/20',
              )}
            >
              {p.popular && <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 px-3 py-1 text-xs font-bold text-white shadow-lg">Most popular</span>}
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{p.name}</h3>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">${formatNumber(p.price)}</span>
                <span className="text-sm text-slate-600 dark:text-slate-400">{p.price ? `/ ${data.periodDays} days` : 'once'}</span>
              </p>
              <p className="mt-2 text-sm font-semibold text-indigo-600 dark:text-indigo-200">{formatNumber(p.credits)} page reads {p.price ? 'every period' : 'to try it'}</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[...(p.features || []), `${formatNumber(p.searchesPerDay)} searches a day`, `Up to ${formatNumber(p.maxAdsPerSearch)} ads per search`, 'CSV export'].map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> {x}
                  </li>
                ))}
                {(p.perks || []).map((k) => (
                  <li key={k.key} className={cn('flex gap-2.5', !k.on && 'text-slate-600')}>
                    {k.on ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <X className="mt-0.5 h-4 w-4 shrink-0" aria-label="Not included" />} {k.name}
                  </li>
                ))}
              </ul>
              <Link
                to={p.price ? `/signup?plan=${p.id}` : '/signup'}
                className={cn(
                  'mt-7 flex h-11 items-center justify-center rounded-xl text-sm font-bold transition',
                  p.popular ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-indigo-50' : 'border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white hover:border-slate-300 dark:hover:border-white/30 hover:bg-slate-100 dark:hover:bg-white/5',
                )}
              >
                {p.price ? `Choose ${p.name}` : 'Start free'}
              </Link>
            </div>
          </Reveal>
        ))}
      </div>
      {data.packs?.length > 0 && (
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-sm text-slate-700 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">Need more? Credit packs that never expire:</span>
          {data.packs.map((k) => (
            <span key={k.id} className="rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3.5 py-1.5">
              {formatNumber(k.credits)} pages · <b className="text-slate-900 dark:text-white">${formatNumber(k.price)}</b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export function PricingSection({ data, id = 'pricing', heading = 'h2' }) {
  return (
    <section id={id} aria-label="Pricing" className="relative scroll-mt-16 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {heading === 'h1' ? (
          <Reveal className="mx-auto max-w-2xl text-center">
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">Simple, fair pricing</h1>
            <p className="mt-5 text-lg text-slate-600 dark:text-slate-400"><b className="text-slate-900 dark:text-white">1 credit = 1 Facebook Page read.</b> Pages that can't be read are free. Collecting ads is always free.</p>
          </Reveal>
        ) : (
          <SectionTitle eyebrow="Pricing" title="Simple, fair pricing" sub="1 credit = 1 Facebook Page read. Pages that can't be read are free, and collecting ads is always free." />
        )}
        <div className="mt-14"><Plans data={data} /></div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" aria-labelledby="faq-h" className="relative scroll-mt-16 py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Reveal className="text-center">
          <h2 id="faq-h" className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">Questions, answered</h2>
        </Reveal>
        <div className="mt-12 space-y-3">
          {FAQ.map(([q, a], i) => (
            <Reveal key={q} delay={i * 0.04}>
              <div className={cn('rounded-2xl border transition-colors', open === i ? 'border-indigo-400/30 bg-indigo-500/[0.06]' : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/20')}>
                <h3>
                  <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-slate-900 dark:text-white">
                    {q}
                    <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400 transition-transform duration-300', open === i && 'rotate-180 text-indigo-600 dark:text-indigo-300')} aria-hidden="true" />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {open === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                      <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/** /pricing */
export default function PricingPage() {
  const plans = usePlans();
  return (
    <SiteShell>
      <div className="relative pt-16">
        <Backdrop />
        <div className="relative">
          <PricingSection data={plans} heading="h1" />
        </div>
      </div>
      <FaqSection />
      <FinalCta />
    </SiteShell>
  );
}
