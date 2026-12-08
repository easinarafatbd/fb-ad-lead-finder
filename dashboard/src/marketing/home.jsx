// Home page sections after the hero (Dec 2026 redesign): the tools strip + live numbers, the feature bento with
// small animated pictures, "old way vs now", use cases, why people can trust it, and the final call.
// Only real numbers (usePublicStats) and true facts — no invented customers or reviews.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, BarChart3, BellRing, Building2, Check, Clock3, CreditCard, EyeOff, Filter, Globe2, Laptop, Lock, Palette, Phone, Radar,
  ShieldCheck, Sparkles, Users, X, Zap, Database, BadgeCheck, Wallet,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Icon3D, GoogleAdsLogo } from '../components/BrandIcons';
import {
  ChatGPTMark, ClaudeMark, ExcelMark, FacebookMark, GmailMark, InstagramMark, MessengerMark, PhoneMark, SheetsMark, WhatsAppMark,
} from './HeroLogos';
import { fmt, usePublicStats } from './stats';
import { Eyebrow, Reveal, SectionTitle, StartButton } from './parts';

const EASE = [0.22, 1, 0.36, 1];

function CountUp({ to }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true });
  useEffect(() => {
    if (!seen || !ref.current || to == null) return undefined;
    const node = ref.current;
    const c = animate(0, to, { duration: 1.6, ease: EASE, onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString('en-US')) });
    return () => c.stop();
  }, [seen, to]);
  return <span ref={ref}>{to == null ? '—' : '0'}</span>;
}

// ============ 1. works with + live numbers ============
const BRANDS = [
  ['Facebook', FacebookMark], ['Instagram', InstagramMark], ['Messenger', MessengerMark], ['WhatsApp', WhatsAppMark],
  ['Gmail', GmailMark], ['Google Sheets', SheetsMark], ['Excel', ExcelMark], ['Claude', ClaudeMark], ['ChatGPT', ChatGPTMark], ['Google Ads', GoogleAdsLogo],
];

function Marquee() {
  const still = useReducedMotion();
  const row = [...BRANDS, ...BRANDS];
  return (
    <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
      <motion.ul
        className="flex w-max gap-3"
        animate={still ? undefined : { x: ['0%', '-50%'] }}
        transition={{ duration: 38, ease: 'linear', repeat: Infinity }}
      >
        {row.map(([name, M], i) => (
          <li
            key={name + i}
            aria-hidden={i >= BRANDS.length}
            className="flex items-center gap-2.5 rounded-full border border-slate-200/80 bg-white py-2 pl-2 pr-4 text-sm font-semibold text-slate-700 shadow-[0_6px_18px_-12px_rgba(24,22,42,0.35)] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 dark:bg-white/10"><M className="h-5 w-5" /></span>
            {name}
          </li>
        ))}
      </motion.ul>
    </div>
  );
}

export function WorksWith() {
  const s = usePublicStats();
  const items = [
    [s?.businesses, 'advertisers found so far', Building2, 'brand'],
    [s?.withContact, 'with phone, WhatsApp or email', Phone, 'emerald'],
    [s?.today, 'Pages read today', Radar, 'sky'],
    [s?.countries, 'countries searched', Globe2, 'amber'],
  ];
  return (
    <section
      aria-labelledby="works-h"
      className="relative z-10 -mt-28 rounded-t-[40px] bg-[#f7f7fb] pb-14 pt-40 shadow-[0_-30px_70px_-40px_rgba(76,52,200,0.45)] dark:bg-[#0b0a16] sm:-mt-36 sm:rounded-t-[64px] sm:pt-52 lg:pb-[64px]"
    >
      {/* a soft light along the rounded top edge */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px rounded-t-[inherit] bg-gradient-to-r from-transparent via-white to-transparent dark:via-white/20" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[8%] top-0 h-40 rounded-t-[inherit] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(127,99,251,0.10),transparent)]" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="text-center">
          <h2 id="works-h" className="font-display text-base font-bold text-slate-500 dark:text-slate-400">
            From the <span className="text-slate-900 dark:text-white">Meta Ad Library</span> straight into the tools you already use
          </h2>
        </Reveal>
        <Reveal delay={0.05} className="mt-6"><Marquee /></Reveal>
        <dl className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {items.map(([v, label, I, tone], i) => (
            <Reveal key={label} delay={i * 0.06} className="group relative overflow-hidden rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]">
              <Icon3D icon={I} tone={tone} size="sm" />
              <dd className="mt-4 font-display text-[1.9rem] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 dark:text-white"><CountUp to={v} /></dd>
              <dt className="mt-1.5 text-[13px] leading-snug text-slate-500 dark:text-slate-400">{label}</dt>
              <span className="absolute right-4 top-5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> live
              </span>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

// ============ 2. features bento ============
function Card({ className, children, delay = 0, dark }) {
  return (
    <Reveal
      delay={delay}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[28px] border p-6 transition duration-300 hover:-translate-y-1 sm:p-7',
        dark
          ? 'border-transparent bg-[#14122a] text-white shadow-[0_30px_60px_-30px_rgba(40,30,120,0.8)]'
          : 'border-slate-200/80 bg-white shadow-card hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]',
        className,
      )}
    >
      {children}
    </Reveal>
  );
}

function Head({ icon, tone = 'brand', title, text, dark, mark }) {
  return (
    <>
      <div className="flex items-center gap-3">
        {mark || <Icon3D icon={icon} tone={tone} size="sm" />}
      </div>
      <h3 className={cn('mt-5 font-display text-xl font-bold tracking-tight', dark ? 'text-white' : 'text-slate-900 dark:text-white')}>{title}</h3>
      <p className={cn('mt-2 text-sm leading-relaxed', dark ? 'text-white/70' : 'text-slate-600 dark:text-slate-400')}>{text}</p>
    </>
  );
}

/** A lead card whose contacts light up one by one. */
function ContactsArt() {
  const rows = [
    [PhoneMark, 'Phone', '+1 415 555 0142'],
    [WhatsAppMark, 'WhatsApp', 'Chat ready'],
    [GmailMark, 'Email', 'hello@glowskin.studio'],
    [Globe2, 'Website', 'glowskin.studio'],
  ];
  return (
    <div className="relative mt-6 flex-1 rounded-3xl bg-gradient-to-b from-slate-50 to-white p-4 ring-1 ring-inset ring-slate-100 dark:from-white/[0.04] dark:to-transparent dark:ring-white/5" aria-hidden="true">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-rose-500 font-display text-sm font-bold text-white">GS</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">Glow Skin Studio</p>
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><FacebookMark className="h-3.5 w-3.5" /><InstagramMark className="h-3.5 w-3.5" /> 3 ads running now</p>
        </div>
        <span className="ml-auto rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/20">Active</span>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map(([M, k, v], i) => (
          <motion.li
            key={k}
            initial={{ opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.25 + i * 0.15, ease: EASE }}
            className="flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2.5 shadow-[0_4px_14px_-10px_rgba(24,22,42,0.4)] ring-1 ring-slate-100 dark:bg-white/[0.04] dark:ring-white/10"
          >
            {M === Globe2 ? <span className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500 text-white"><Globe2 className="h-3.5 w-3.5" /></span> : <M className="h-6 w-6" />}
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{k}</span>
              <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{v}</span>
            </span>
            <Check className="ml-auto h-4 w-4 shrink-0 text-emerald-500" />
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** Claude / ChatGPT answering a question about your own leads. */
function AiArt() {
  return (
    <div className="mt-6 space-y-2.5" aria-hidden="true">
      <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.2 }} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-white/10 px-3.5 py-2 text-xs text-white/90 ring-1 ring-inset ring-white/15">
        Which 20 dentists should I call first?
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.7 }} className="flex max-w-[92%] gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white"><ClaudeMark className="h-4 w-4" /></span>
        <span className="rounded-2xl rounded-tl-md bg-gradient-to-br from-indigo-500 to-violet-600 px-3.5 py-2 text-xs leading-relaxed text-white">
          Here are 20 with WhatsApp and 30+ days of ads — newest first.
        </span>
      </motion.div>
    </div>
  );
}

/** Bars that grow when seen. */
function BarsArt() {
  const bars = [38, 62, 45, 88, 54, 72, 40];
  return (
    <div className="mt-6 flex h-24 items-end gap-2 rounded-2xl bg-gradient-to-b from-amber-50 to-white p-3 dark:from-white/[0.04] dark:to-transparent" aria-hidden="true">
      {bars.map((h, i) => (
        <motion.span
          key={i}
          initial={{ scaleY: 0 }}
          whileInView={{ scaleY: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.1 + i * 0.07, ease: EASE }}
          style={{ height: `${h}%`, originY: 1 }}
          className={cn('flex-1 rounded-md', i === 3 ? 'bg-gradient-to-t from-orange-500 to-amber-300' : 'bg-amber-200/70 dark:bg-white/10')}
        />
      ))}
    </div>
  );
}

/** Rows dropping into a Google Sheet. */
function SheetArt() {
  return (
    <div className="mt-6 overflow-hidden rounded-2xl ring-1 ring-slate-200 dark:ring-white/10" aria-hidden="true">
      <div className="flex items-center gap-2 bg-[#0F9D58] px-3 py-2 text-[11px] font-bold text-white">
        <SheetsMark className="h-4 w-4 rounded-sm bg-white p-px" /> Leads — dentists, USA
      </div>
      {['Bright Smile Dental', 'Oak Dental Care', 'Pure Teeth Clinic'].map((t, i) => (
        <motion.div
          key={t}
          initial={{ opacity: 0, y: -6 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.3 + i * 0.2 }}
          className="grid grid-cols-[1fr_auto] gap-2 border-t border-slate-100 bg-white px-3 py-1.5 text-[11px] dark:border-white/5 dark:bg-white/[0.03]"
        >
          <span className="truncate font-semibold text-slate-700 dark:text-slate-200">{t}</span>
          <span className="flex gap-1"><WhatsAppMark className="h-3.5 w-3.5" /><GmailMark className="h-3.5 w-3.5" /></span>
        </motion.div>
      ))}
    </div>
  );
}

/** A "your list is ready" notification sliding in. */
function NotifyArt() {
  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay: 0.3, ease: EASE }}
      className="mt-6 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_14px_30px_-16px_rgba(24,22,42,0.45)] ring-1 ring-slate-100 dark:bg-white/[0.05] dark:ring-white/10"
      aria-hidden="true"
    >
      <GmailMark className="h-8 w-8 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 dark:text-white">Your list is ready</p>
        <p className="truncate text-[11px] text-slate-500">248 dentists · 191 with contacts</p>
      </div>
      <span className="ml-auto text-[10px] text-slate-400">now</span>
    </motion.div>
  );
}

function FilterArt() {
  const chips = [['Has WhatsApp', true], ['USA', true], ['Facebook only', false], ['30+ days of ads', true], ['1k+ followers', false]];
  return (
    <div className="mt-6 flex flex-wrap gap-2" aria-hidden="true">
      {chips.map(([t, on], i) => (
        <motion.span
          key={t}
          initial={{ opacity: 0, scale: 0.85 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.35, delay: 0.15 + i * 0.08 }}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset',
            on ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
          )}
        >
          {on && <Check className="h-3 w-3" />} {t}
        </motion.span>
      ))}
    </div>
  );
}

export function FeatureBento() {
  return (
    <section id="features" aria-labelledby="features-h" className="relative scroll-mt-24 py-14 lg:py-[64px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Features" title={<span id="features-h">Everything you need to find clients</span>} sub="One search gives you the business, its ads and the way to reach it." />
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Card className="md:col-span-4">
            <Head icon={Phone} tone="emerald" title="Real contacts, ready to use" text="Phone, WhatsApp, email and website — from each business's own public Facebook Page." />
            <ContactsArt />
          </Card>
          <Card dark className="md:col-span-2" delay={0.05}>
            <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-violet-500/40 blur-3xl" />
            <div className="relative">
              <Head
                dark
                mark={<span className="flex -space-x-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white ring-2 ring-[#14122a]"><ClaudeMark className="h-6 w-6" /></span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white ring-2 ring-[#14122a]"><ChatGPTMark className="h-6 w-6" /></span></span>}
                title="AI Connect"
                text="Ask Claude or ChatGPT about your own leads."
              />
              <AiArt />
            </div>
          </Card>
          <Card className="md:col-span-2" delay={0.05}>
            <Head icon={Filter} tone="brand" title="Shortlist in seconds" text="Filter by contact, country, category or ad age." />
            <FilterArt />
          </Card>
          <Card className="md:col-span-2" delay={0.1}>
            <Head mark={<span className="flex gap-1.5"><SheetsMark className="h-10 w-10" /><ExcelMark className="h-10 w-10" /></span>} title="Sheets, Excel, CSV" text="Download a list or keep a Google Sheet in sync." />
            <SheetArt />
          </Card>
          <Card className="md:col-span-2" delay={0.15}>
            <Head icon={BarChart3} tone="amber" title="Ad insights" text="See the offers, prices and hooks a market runs." />
            <BarsArt />
          </Card>
          <Card className="md:col-span-3">
            <Head icon={BellRing} tone="sky" title="Start it and walk away" text="Searches run in the background. You get an email and a phone notification when the list is ready." />
            <NotifyArt />
          </Card>
          <Card className="md:col-span-3" delay={0.05}>
            <Head icon={Lock} tone="slate" title="Your searches stay private" text="Every account is separate. Nobody else sees your keywords, leads or notes." />
            <div className="mt-6 flex flex-wrap gap-2" aria-hidden="true">
              {[[EyeOff, 'Hidden from others'], [ShieldCheck, 'Private workspace'], [Users, 'Team seats on paid plans']].map(([I, t]) => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
                  <I className="h-3.5 w-3.5" /> {t}
                </span>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

// ============ 3. old way vs now ============
export function Compare() {
  const old = ['Scroll the Ad Library by hand', 'Open every Page, one by one', 'Copy numbers into a sheet', 'Hours for 30 leads', 'Miss half the contacts'];
  const now = ['Type a keyword, pick a country', 'Every advertiser collected for you', 'Phone, WhatsApp & email found', 'Hundreds of leads in minutes', 'Send to Google Sheets in one click'];
  return (
    <section aria-labelledby="compare-h" className="relative py-14 lg:py-[64px]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <SectionTitle eyebrow="Why switch" title={<span id="compare-h">Stop copying. Start calling.</span>} />
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <Reveal className="rounded-[28px] border border-slate-200/80 bg-slate-50/80 p-7 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <Icon3D icon={Clock3} tone="slate" size="sm" />
              <div>
                <p className="font-display text-lg font-bold text-slate-500 dark:text-slate-400">The old way</p>
                <p className="text-xs text-slate-400">by hand, every day</p>
              </div>
            </div>
            <ul className="mt-6 space-y-3">
              {old.map((t) => (
                <li key={t} className="flex items-center gap-3 text-[15px] text-slate-500 dark:text-slate-400">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-500 dark:bg-rose-500/15"><X className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span className="line-through decoration-slate-300 dark:decoration-slate-600">{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.08} className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 p-7 text-white shadow-glow-lg">
            <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/25 blur-3xl" />
            <div className="relative flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-lg"><img src="/favicon.png" alt="" className="h-7 w-7 rounded-lg" /></span>
              <div>
                <p className="font-display text-lg font-bold">With FB Lead Finder</p>
                <p className="text-xs text-white/75">a few minutes, done</p>
              </div>
            </div>
            <ul className="relative mt-6 space-y-3">
              {now.map((t, i) => (
                <motion.li
                  key={t}
                  initial={{ opacity: 0, x: 12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: 0.2 + i * 0.08, ease: EASE }}
                  className="flex items-center gap-3 text-[15px] font-medium"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  {t}
                </motion.li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ============ 4. use cases ============
const CASES = [
  [Building2, 'brand', 'Marketing agencies', 'Pitch businesses already paying for ads — their ads tell you what to offer.', ['real estate', 'dental', 'restaurant'], [FacebookMark, InstagramMark]],
  [Palette, 'amber', 'Web designers', 'Filter "Facebook only" to find advertisers with no website of their own.', ['salon', 'gym', 'boutique'], [FacebookMark, MessengerMark]],
  [Laptop, 'emerald', 'Freelancers', 'Reach out first to businesses investing in growth right now.', ['coaching', 'skin care', 'bakery'], [WhatsAppMark, GmailMark]],
  [Users, 'sky', 'Sales teams', 'Fill the pipeline with companies that have budget this month.', ['software', 'insurance', 'travel'], [SheetsMark, ExcelMark]],
];

export function UseCaseCards() {
  return (
    <section id="use-cases" aria-labelledby="cases-h" className="relative scroll-mt-24 py-14 lg:py-[64px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Use cases" title={<span id="cases-h">Made for people who sell to businesses</span>} />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CASES.map(([I, tone, title, text, kws, marks], i) => (
            <Reveal key={title} delay={i * 0.06} className="group relative flex flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-card transition duration-300 hover:-translate-y-1.5 hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]">
              <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-indigo-100/70 opacity-0 blur-2xl transition duration-500 group-hover:opacity-100 dark:bg-indigo-500/20" />
              <div className="relative flex items-start justify-between">
                <Icon3D icon={I} tone={tone} size="md" className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
                <span className="flex -space-x-1.5" aria-hidden="true">
                  {marks.map((M, k) => <span key={k} className="flex h-8 w-8 items-center justify-center rounded-full bg-white ring-2 ring-white shadow-sm dark:bg-slate-800 dark:ring-slate-800"><M className="h-5 w-5" /></span>)}
                </span>
              </div>
              <h3 className="relative mt-5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">{title}</h3>
              <p className="relative mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
              <ul className="relative mt-5 flex flex-wrap gap-1.5">
                {kws.map((k) => <li key={k} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-white/5 dark:text-slate-300">{k}</li>)}
              </ul>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-8 text-center">
          <Link to="/signup" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-white">
            Try your own keyword with free credits <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

// ============ 5. why trust it (true facts + real numbers) ============
const TRUST = [
  [Database, 'sky', 'Official public data', "Ads come from Meta's own public Ad Library — the same one anyone can open."],
  [BadgeCheck, 'emerald', 'Contacts they publish', "Only what a business puts on its own Facebook Page. Nothing guessed or bought."],
  [Lock, 'slate', 'Private by default', 'Your keywords, leads and notes are seen by your account only.'],
  [CreditCard, 'brand', 'No card to start', 'Sign up and get free credits. Pay only if it works for you.'],
  [Zap, 'amber', 'Pay for results only', "1 credit = 1 Page read. A Page that can't be read costs nothing."],
  [Wallet, 'emerald', 'Cancel any time', 'No contract. Extra credit packs never expire.'],
];

export function Trust() {
  const s = usePublicStats();
  return (
    <section aria-labelledby="trust-h" className="relative py-14 lg:py-[64px]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[36px] border border-slate-200/70 bg-gradient-to-b from-[#f7f5ff] to-white px-5 py-12 dark:border-white/10 dark:from-white/[0.04] dark:to-transparent sm:px-10 sm:py-14">
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-64 w-[40rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(127,99,251,0.18),transparent)]" />
          <SectionTitle eyebrow="Built on trust" title={<span id="trust-h">Honest data. Simple rules.</span>} sub="No fake reviews here — just how it works and the real numbers." />

          <div className="relative mt-10 grid gap-3 sm:grid-cols-3">
            {[[s?.businesses, 'advertisers found', Building2], [s?.withContact, 'with phone, WhatsApp or email', Phone], [s?.countries, 'countries searched', Globe2]].map(([v, l, I]) => (
              <Reveal key={l} className="flex items-center gap-4 rounded-2xl bg-white/90 px-5 py-4 shadow-card ring-1 ring-slate-200/70 dark:bg-white/[0.04] dark:ring-white/10">
                <I className="h-6 w-6 text-indigo-500" aria-hidden="true" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  <b className="block font-display text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white"><CountUp to={v} /></b>
                  {l}
                </p>
              </Reveal>
            ))}
          </div>

          <div className="relative mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TRUST.map(([I, tone, t, d], i) => (
              <Reveal key={t} delay={i * 0.05} className="flex gap-4 rounded-[24px] bg-white p-5 shadow-card ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1 hover:shadow-card-hover dark:bg-white/[0.03] dark:ring-white/10">
                <Icon3D icon={I} tone={tone} size="sm" />
                <div>
                  <h3 className="font-display font-bold text-slate-900 dark:text-white">{t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ============ 6. final call ============
function Float({ children, className, delay = 0 }) {
  const still = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      animate={still ? undefined : { y: [0, -10, 0], rotate: [0, 3, 0] }}
      transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay }}
      className={cn('absolute hidden h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-[0_18px_40px_-14px_rgba(10,5,40,0.55)] md:flex', className)}
    >
      {children}
    </motion.span>
  );
}

export function FinalCta() {
  return (
    <section className="relative px-4 py-14 sm:px-6 lg:py-[64px]">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 px-6 py-16 text-center shadow-glow-lg sm:px-12 sm:py-20">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(255,255,255,.28),transparent_45%),radial-gradient(circle_at_90%_100%,rgba(232,121,249,.35),transparent_45%)]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.08)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]" />
        <Float className="left-[6%] top-[16%]"><FacebookMark className="h-8 w-8" /></Float>
        <Float className="left-[11%] bottom-[16%]" delay={0.8}><WhatsAppMark className="h-8 w-8" /></Float>
        <Float className="right-[6%] top-[16%]" delay={0.4}><SheetsMark className="h-8 w-8" /></Float>
        <Float className="right-[11%] bottom-[16%]" delay={1.2}><GmailMark className="h-8 w-8" /></Float>
        <div className="relative">
          <Eyebrow className="border-white/30 bg-white/15 text-white dark:text-white">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Free credits waiting
          </Eyebrow>
          <h2 className="mx-auto mt-6 max-w-3xl font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">Find your first 100 clients this week.</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/85">Type a keyword. Have a list before your coffee is cold.</p>
          <div className="mt-9 flex justify-center">
            <StartButton big onColor label="Create a free account" />
          </div>
          <ul className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-white/85">
            {['No card needed', 'Free credits to try', 'Cancel any time'].map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4" aria-hidden="true" /> {t}</li>
            ))}
          </ul>
        </div>
      </Reveal>
    </section>
  );
}
