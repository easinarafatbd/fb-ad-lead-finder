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
  if (!data) return <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[30rem] animate-pulse rounded-[28px] bg-white/70 dark:bg-white/[0.04]" />)}</div>;
  if (!data.plans?.length) return <p className="text-center text-slate-600 dark:text-slate-400">Prices are loading — please refresh in a moment.</p>;
  return (
    <>
      <div className={cn('grid gap-5 md:grid-cols-2', data.plans.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>
        {data.plans.map((p, i) => (
          <Reveal key={p.id} delay={i * 0.06}>
            <div
              className={cn(
                'relative flex h-full flex-col overflow-hidden rounded-[28px] border p-6 transition duration-300 hover:-translate-y-1',
                p.popular
                  ? 'border-transparent bg-gradient-to-b from-indigo-600 via-indigo-500 to-violet-500 text-white shadow-glow-lg'
                  : 'border-slate-200/80 bg-white shadow-card hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]',
              )}
            >
              {p.popular && <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/25 blur-3xl" />}
              <div className="relative flex items-center justify-between gap-2">
                <h3 className={cn('font-display text-lg font-bold', p.popular ? 'text-white' : 'text-slate-900 dark:text-white')}>{p.name}</h3>
                {p.popular && <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white ring-1 ring-inset ring-white/30">Most popular</span>}
              </div>
              <p className="relative mt-4 flex items-baseline gap-1">
                <span className={cn('font-display text-[2.6rem] font-extrabold leading-none tracking-tight', p.popular ? 'text-white' : 'text-slate-900 dark:text-white')}>${formatNumber(p.price)}</span>
                <span className={cn('text-sm', p.popular ? 'text-white/75' : 'text-slate-500 dark:text-slate-400')}>{p.price ? `/ ${data.periodDays} days` : 'once'}</span>
              </p>
              <p className={cn('relative mt-3 inline-flex w-fit rounded-full px-3 py-1 text-xs font-bold', p.popular ? 'bg-white/15 text-white' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200')}>
                {formatNumber(p.credits)} page reads {p.price ? 'every period' : 'to try it'}
              </p>
              <ul className={cn('relative mt-6 flex-1 space-y-2.5 text-sm', p.popular ? 'text-white/90' : 'text-slate-700 dark:text-slate-300')}>
                {[...(p.features || []), `${formatNumber(p.searchesPerDay)} searches a day`, `Up to ${formatNumber(p.maxAdsPerSearch)} ads per search`, 'CSV export'].map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className={cn('mt-0.5 h-4 w-4 shrink-0', p.popular ? 'text-white' : 'text-emerald-600 dark:text-emerald-400')} aria-hidden="true" /> {x}
                  </li>
                ))}
                {(p.perks || []).map((k) => (
                  <li key={k.key} className={cn('flex gap-2.5', !k.on && (p.popular ? 'text-white/55' : 'text-slate-400 dark:text-slate-500'))}>
                    {k.on ? (
                      <Check className={cn('mt-0.5 h-4 w-4 shrink-0', p.popular ? 'text-white' : 'text-emerald-600 dark:text-emerald-400')} aria-hidden="true" />
                    ) : (
                      <X className="mt-0.5 h-4 w-4 shrink-0" aria-label="Not included" />
                    )}{' '}
                    {k.name}
                  </li>
                ))}
              </ul>
              <Link
                to={p.price ? `/signup?plan=${p.id}` : '/signup'}
                className={cn(
                  'relative mt-7 flex h-12 items-center justify-center rounded-full text-sm font-bold transition hover:-translate-y-0.5',
                  p.popular
                    ? 'bg-white text-indigo-700 shadow-lg shadow-indigo-950/20 hover:shadow-xl'
                    : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-indigo-50',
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
            <span key={k.id} className="rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 shadow-[0_1px_2px_rgba(24,22,42,.05)] dark:border-white/10 dark:bg-white/[0.03]">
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
    <section id={id} aria-label="Pricing" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {heading === 'h1' ? (
          <Reveal className="mx-auto max-w-2xl text-center">
            <h1 className="mt-5 font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-[-0.02em] text-slate-900 dark:text-white sm:text-6xl">
              Simple, <span className="bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 bg-clip-text text-transparent dark:from-indigo-300 dark:to-fuchsia-300">fair</span> pricing
            </h1>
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
    <section id="faq" aria-labelledby="faq-h" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Reveal className="text-center">
          <span className="inline-flex items-center rounded-full border border-indigo-200/80 bg-white/70 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-sm dark:border-white/10 dark:bg-white/[0.05] dark:text-indigo-200">FAQ</span>
          <h2 id="faq-h" className="mt-5 font-display text-[2rem] font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-[2.75rem]">Questions, answered</h2>
        </Reveal>
        <div className="mt-12 space-y-3">
          {FAQ.map(([q, a], i) => (
            <Reveal key={q} delay={i * 0.04}>
              <div className={cn('rounded-3xl border transition', open === i ? 'border-indigo-200 bg-white shadow-card-hover dark:border-indigo-400/30 dark:bg-indigo-500/[0.08]' : 'border-slate-200/80 bg-white/80 shadow-card hover:border-indigo-200 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20')}>
                <h3>
                  <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left font-semibold text-slate-900 dark:text-white">
                    {q}
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition', open === i ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300')}>
                      <ChevronDown className={cn('h-4 w-4 transition-transform duration-300', open === i && 'rotate-180')} aria-hidden="true" />
                    </span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {open === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                      <p className="px-6 pb-6 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{a}</p>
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
      <div className="relative pt-24">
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
