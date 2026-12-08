// Plan cards (live prices from /api/public/plans), the FAQ, and the /pricing page made of them.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Crown, Gem, Lock, Mail, Minus, Rocket, Sparkles, Wallet, Zap } from 'lucide-react';
import { Icon3D } from '../components/BrandIcons';
import { SUPPORT_EMAIL } from './contact';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { FAQ } from './seo';
import { Backdrop, Reveal, SectionTitle, SiteShell, StartButton } from './parts';
import { FinalCta } from './sections';

export function usePlans() {
  const [plans, setPlans] = useState(null);
  useEffect(() => {
    api('/public/plans').then(setPlans).catch(() => setPlans({ plans: [] }));
  }, []);
  return plans;
}

const n = (x) => formatNumber(x);
// the billing period is 30 days — shown to people as a month
const per = (data) => (data?.periodDays === 30 ? 'month' : `${data?.periodDays} days`);

/** The five things each card leads with; the full list is in the table below the cards. */
function benefits(p, prev, data) {
  const fresh = (p.perks || []).filter((k) => k.on && !prev?.perks?.find((q) => q.key === k.key)?.on).map((k) => k.name.replace(/ \(.*\)$/, ''));
  return [
    p.price ? `${n(p.credits)} credits / ${per(data)}` : `${n(p.credits)} credits to try, once`,
    `${n(p.searchesPerDay)} searches a day`,
    `Up to ${n(p.maxAdsPerSearch)} ads per search`,
    p.seats > 1 ? `${n(p.seats)} team seats` : '1 seat · CSV export',
    fresh.length ? fresh.slice(0, 2).join(' + ') : prev ? `Everything in ${prev.name}` : 'All contact types: phone, WhatsApp, email, website',
  ];
}

const PLAN_ICONS = [[Sparkles, 'slate'], [Zap, 'sky'], [Rocket, 'brand'], [Crown, 'amber'], [Gem, 'emerald']];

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
                  ? 'border-transparent bg-gradient-to-b from-indigo-600 via-violet-600 to-fuchsia-500 text-white shadow-glow-lg'
                  : 'border-slate-200/80 bg-white shadow-card hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]',
              )}
            >
              {p.popular && <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/25 blur-3xl" />}
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Icon3D icon={PLAN_ICONS[i % PLAN_ICONS.length][0]} tone={p.popular ? 'white' : PLAN_ICONS[i % PLAN_ICONS.length][1]} size="sm" className={p.popular ? '[&>svg]:text-indigo-600 [&>svg]:drop-shadow-none' : ''} />
                  <h3 className={cn('font-display text-lg font-bold', p.popular ? 'text-white' : 'text-slate-900 dark:text-white')}>{p.name}</h3>
                </div>
                {p.popular && <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white ring-1 ring-inset ring-white/30">Most popular</span>}
              </div>
              <p className="relative mt-4 flex items-baseline gap-1">
                <span className={cn('font-display text-[2.6rem] font-extrabold leading-none tracking-tight', p.popular ? 'text-white' : 'text-slate-900 dark:text-white')}>${n(p.price)}</span>
                <span className={cn('text-sm', p.popular ? 'text-white/75' : 'text-slate-500 dark:text-slate-400')}>{p.price ? `/ ${per(data)}` : 'free'}</span>
              </p>
              <ul className={cn('relative mt-6 flex-1 space-y-2.5 text-sm', p.popular ? 'text-white/90' : 'text-slate-700 dark:text-slate-300')}>
                {benefits(p, data.plans[i - 1], data).map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <Check className={cn('mt-0.5 h-4 w-4 shrink-0', p.popular ? 'text-white' : 'text-emerald-600 dark:text-emerald-400')} aria-hidden="true" /> {x}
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
      <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
        <b className="text-slate-900 dark:text-white">credits (1 credit = 1 page read)</b> — a Page that can't be read is free, and collecting ads is always free.
      </p>
      <ul className="mx-auto mt-6 grid max-w-3xl gap-3 sm:grid-cols-3">
        {[[Sparkles, 'Free credits, no card'], [Wallet, 'Cancel any time'], [Lock, 'Private workspace']].map(([I, t]) => (
          <li key={t} className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-card dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
            <I className="h-4 w-4 text-indigo-500" aria-hidden="true" /> {t}
          </li>
        ))}
      </ul>
      {data.packs?.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-sm text-slate-700 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">Need more? Credit packs that never expire:</span>
          {data.packs.map((k) => (
            <span key={k.id} className="rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 shadow-[0_1px_2px_rgba(24,22,42,.05)] dark:border-white/10 dark:bg-white/[0.03]">
              {n(k.credits)} credits · <b className="text-slate-900 dark:text-white">${n(k.price)}</b>
            </span>
          ))}
        </div>
      )}
      <CompareTable data={data} />
    </>
  );
}

/** "Compare all features": every plan, every limit and perk, in one table (scrolls sideways inside itself on a phone). */
function CompareTable({ data }) {
  const [open, setOpen] = useState(false);
  const plans = data.plans;
  const yes = <Check className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-label="Included" />;
  const no = <Minus className="mx-auto h-4 w-4 text-slate-300 dark:text-slate-600" aria-label="Not included" />;
  const rows = [
    ['Price', (p) => (p.price ? `$${n(p.price)} / ${per(data)}` : 'Free')],
    ['Credits (1 credit = 1 page read)', (p) => (p.price ? `${n(p.credits)} / ${per(data)}` : `${n(p.credits)} once`)],
    ['Searches a day', (p) => n(p.searchesPerDay)],
    ['Ads per search', (p) => `up to ${n(p.maxAdsPerSearch)}`],
    ['Team seats', (p) => n(p.seats)],
    ['Phone, WhatsApp, email & website', () => yes],
    ['CSV export', () => yes],
    ...(plans[0]?.perks || []).map((k, i) => [k.name, (p) => (p.perks?.[i]?.on ? yes : no)]),
  ];
  return (
    <div className="mt-10 text-center">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 transition hover:border-indigo-200 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10">
        Compare all features <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-6 overflow-x-auto rounded-[24px] border border-slate-200/80 bg-white text-left shadow-card dark:border-white/10 dark:bg-white/[0.03]">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-white/10">
                <th scope="col" className="px-5 py-4 font-semibold text-slate-500">Feature</th>
                {plans.map((p) => (
                  <th key={p.id} scope="col" className={cn('px-4 py-4 text-center font-display font-bold', p.popular ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-900 dark:text-white')}>{p.name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {rows.map(([label, cell]) => (
                <tr key={label}>
                  <th scope="row" className="px-5 py-3 font-medium text-slate-700 dark:text-slate-300">{label}</th>
                  {plans.map((p) => (
                    <td key={p.id} className={cn('px-4 py-3 text-center tabular-nums text-slate-700 dark:text-slate-300', p.popular && 'bg-indigo-50/50 dark:bg-indigo-500/[0.06]')}>{cell(p)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function PricingSection({ data, id = 'pricing', heading = 'h2' }) {
  return (
    <section id={id} aria-label="Pricing" className="relative scroll-mt-24 py-14 lg:py-[60px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {heading === 'h1' ? (
          <Reveal className="mx-auto max-w-2xl text-center">
            <h1 className="mt-5 font-display text-[2.6rem] font-extrabold leading-[1.05] tracking-[-0.02em] text-slate-900 dark:text-white sm:text-6xl">
              Simple, <span className="bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 bg-clip-text text-transparent dark:from-indigo-300 dark:to-fuchsia-300">fair</span> pricing
            </h1>
            <p className="mt-5 text-lg text-slate-600 dark:text-slate-400">Pay in <b className="text-slate-900 dark:text-white">credits (1 credit = 1 page read)</b>. Pages that can't be read are free. Collecting ads is always free.</p>
          </Reveal>
        ) : (
          <SectionTitle eyebrow="Pricing" title="Simple, fair pricing" sub="Pay in credits (1 credit = 1 page read). Start free, upgrade when the leads start paying for themselves." />
        )}
        <div className="mt-14"><Plans data={data} /></div>
      </div>
    </section>
  );
}

export function FaqSection({ intro }) {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" aria-labelledby="faq-h" className="relative scroll-mt-24 py-14 lg:py-[60px]">
      {intro && <div className="mx-auto mb-20 max-w-6xl px-4 sm:px-6">{intro}</div>}
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.7fr]">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <span className="inline-flex items-center rounded-full border border-indigo-200/80 bg-white/70 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-sm dark:border-white/10 dark:bg-white/[0.05] dark:text-indigo-200">FAQ</span>
          <h2 id="faq-h" className="mt-5 font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-[2.75rem]">Questions, answered</h2>
          <p className="mt-4 text-slate-600 dark:text-slate-400">Everything people ask before they start.</p>
          <div className="mt-8 rounded-[24px] bg-gradient-to-br from-indigo-600 to-violet-600 p-6 text-white shadow-glow-lg">
            <Icon3D icon={SUPPORT_EMAIL ? Mail : Sparkles} tone="white" size="sm" className="[&>svg]:text-indigo-600 [&>svg]:drop-shadow-none" />
            <p className="mt-4 font-display text-lg font-bold">{SUPPORT_EMAIL ? 'Still have a question?' : 'The quickest answer?'}</p>
            <p className="mt-1 text-sm text-white/80">{SUPPORT_EMAIL ? 'Write to us — we read every message.' : 'Try it with free credits. No card needed.'}</p>
            {SUPPORT_EMAIL ? (
              <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-bold text-indigo-700 transition hover:-translate-y-0.5">Email support</a>
            ) : (
              <StartButton onColor className="mt-4" label="Start free" />
            )}
          </div>
        </Reveal>
        {/* one reveal for the whole list: per-item reveals left the last questions faded until scrolled far past */}
        <Reveal y={10} className="space-y-3">
          {FAQ.map(([q, a], i) => (
            <div key={q}>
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
            </div>
          ))}
        </Reveal>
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
