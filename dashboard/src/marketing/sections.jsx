// Home page sections: hero, what it works with, live numbers, features, use cases and the final call to action.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView } from 'framer-motion';
import {
  ArrowRight, AtSign, BarChart3, BellRing, Bot, Building2, Check, FileSpreadsheet, Filter, Globe2, Laptop, Lock, Megaphone, MessageCircle, Palette, Phone, PlayCircle, ShieldCheck, Sheet, Sparkles, Table2, Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import HeroApp from './HeroApp';
import { DEFINITION, FACTS } from './seo';
import { Backdrop, Eyebrow, Reveal, SectionTitle, StartButton } from './parts';

// ---------------- hero ----------------
export function Hero() {
  return (
    <section aria-labelledby="hero-h" className="relative overflow-hidden pb-16 pt-32 sm:pt-40 lg:pb-24">
      <Backdrop />
      <div className="relative mx-auto max-w-6xl px-4 text-center sm:px-6">
        <div className="motion-safe:animate-fade-up">
          <Eyebrow tag="New">
            <span className="text-slate-700 dark:text-slate-200">AI Connect — ask Claude &amp; ChatGPT about your leads</span>
          </Eyebrow>
        </div>
        <h1
          id="hero-h"
          style={{ animationDelay: '60ms' }}
          className="motion-safe:animate-fade-up mx-auto mt-7 max-w-4xl font-display text-[2.7rem] font-extrabold leading-[1.02] tracking-[-0.03em] text-slate-900 dark:text-white sm:text-6xl lg:text-[4.6rem]"
        >
          Your next clients are{' '}
          <span className="bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 bg-clip-text text-transparent dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300">already advertising.</span>
        </h1>
        <p style={{ animationDelay: '150ms' }} className="motion-safe:animate-fade-up mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-400">
          Type a keyword and a country. Get every business running Facebook &amp; Instagram ads for it — with the phone, WhatsApp, email and website they publish.
        </p>
        <div style={{ animationDelay: '240ms' }} className="motion-safe:animate-fade-up mt-9 flex flex-wrap items-center justify-center gap-3">
          <StartButton big label="Start free — no card" />
          <a
            href="#story"
            className="inline-flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white/70 px-5 text-[15px] font-semibold text-slate-800 shadow-[0_1px_2px_rgba(24,22,42,.05)] backdrop-blur transition hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            <PlayCircle className="h-[18px] w-[18px] text-indigo-600 dark:text-indigo-300" aria-hidden="true" /> See how it works
          </a>
        </div>
        <ul style={{ animationDelay: '320ms' }} className="motion-safe:animate-fade-up mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
          {['Free credits to start', 'Any country', 'Cancel any time'].map((x) => (
            <li key={x} className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/20">
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
              </span>
              {x}
            </li>
          ))}
        </ul>
        <div style={{ animationDelay: '380ms' }} className="motion-safe:animate-fade-up-slow mx-auto mt-14 max-w-5xl sm:mt-16">
          <HeroApp />
        </div>
      </div>
    </section>
  );
}

// ---------------- what it works with (the tools a lead list goes into) ----------------
const WORKS = [
  [Megaphone, 'Meta Ad Library'],
  [Sheet, 'Google Sheets'],
  [Table2, 'Excel & CSV'],
  [Bot, 'Claude'],
  [Sparkles, 'ChatGPT'],
  [MessageCircle, 'WhatsApp'],
];
export function WorksWith() {
  return (
    <section aria-labelledby="works-h" className="relative px-4 pb-6 sm:px-6">
      <Reveal className="mx-auto max-w-5xl rounded-[28px] border border-slate-200/70 bg-white/60 px-6 py-8 text-center shadow-card backdrop-blur dark:border-white/10 dark:bg-white/[0.03]">
        <h2 id="works-h" className="font-display text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
          From the <span className="text-indigo-600 dark:text-indigo-300">Meta Ad Library</span> to the tools you already use
        </h2>
        <ul className="mt-6 flex flex-wrap justify-center gap-2.5 sm:gap-3">
          {WORKS.map(([I, name]) => (
            <li key={name} className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-[0_1px_2px_rgba(24,22,42,.05)] dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
              <I className="h-4 w-4 text-indigo-600 dark:text-indigo-300" aria-hidden="true" /> {name}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

// ---------------- live numbers (real, from the database) ----------------
function CountUp({ to }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true });
  useEffect(() => {
    if (!seen || !ref.current || to == null) return undefined;
    const node = ref.current;
    const c = animate(0, to, { duration: 1.6, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString('en-US')) });
    return () => c.stop();
  }, [seen, to]);
  return <span ref={ref}>{to == null ? '—' : '0'}</span>;
}

export function Numbers() {
  const [s, setS] = useState(null);
  useEffect(() => {
    api('/public/stats').then(setS).catch(() => {});
  }, []);
  const items = [
    [s?.businesses, 'businesses found in the Ad Library so far', Building2],
    [s?.withContact, 'of them with a phone, WhatsApp or email', Phone],
    [null, 'countries you can search', Globe2, 'Every'],
  ];
  return (
    <section aria-label="In numbers" className="relative px-4 py-10 sm:px-6">
      <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-3">
        {items.map(([v, label, I, fixed], i) => (
          <Reveal key={label} delay={i * 0.06} className="card flex items-center gap-4 p-5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
              <I className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 text-left">
              <p className="font-display text-3xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white">{fixed || <CountUp to={v} />}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{label}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ---------------- features (bento) ----------------
function Tile({ className, icon: Icon, title, text, children, delay, featured }) {
  return (
    <Reveal
      delay={delay}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[28px] border p-6 transition duration-300 hover:-translate-y-1 sm:p-7',
        featured
          ? 'border-transparent bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 text-white shadow-glow-lg'
          : 'border-slate-200/80 bg-white shadow-card hover:shadow-card-hover dark:border-white/10 dark:bg-white/[0.03]',
        className,
      )}
    >
      {featured && <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/25 blur-3xl" />}
      <span
        className={cn(
          'relative flex h-11 w-11 items-center justify-center rounded-2xl',
          featured ? 'bg-white/20 text-white ring-1 ring-inset ring-white/30' : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow',
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className={cn('relative mt-5 font-display text-xl font-bold tracking-tight', featured ? 'text-white' : 'text-slate-900 dark:text-white')}>{title}</h3>
      <p className={cn('relative mt-2 text-sm leading-relaxed', featured ? 'text-white/85' : 'text-slate-600 dark:text-slate-400')}>{text}</p>
      {children && <div className="relative mt-6 flex-1">{children}</div>}
    </Reveal>
  );
}

/** A little bar chart for the "Ad insights" tile. */
function MiniBars() {
  const bars = [38, 62, 45, 88, 54, 72, 40];
  return (
    <div className="flex h-24 items-end gap-2 rounded-2xl bg-gradient-to-b from-indigo-50 to-white p-3 dark:from-white/[0.04] dark:to-transparent" aria-hidden="true">
      {bars.map((h, i) => (
        <span key={i} className={cn('flex-1 rounded-md', i === 3 ? 'bg-gradient-to-t from-indigo-600 to-violet-400' : 'bg-indigo-200/70 dark:bg-white/10')} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

export function Features() {
  return (
    <section id="features" aria-labelledby="features-h" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Powerful features" title={<span id="features-h">Everything you need to prospect — nothing you don't</span>} sub="Built for people who sell to businesses: agencies, freelancers, web designers and sales teams." />
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Tile className="md:col-span-4" icon={Phone} title="The contacts businesses publish" text="Phone, WhatsApp, email and website — taken from each business's own public Facebook Page, cleaned and de-duplicated.">
            <div className="flex flex-wrap gap-2">
              {[
                [Phone, '+1 415 555 0142', 'text-emerald-700 bg-emerald-50 ring-emerald-200 dark:text-emerald-200 dark:bg-emerald-400/10 dark:ring-emerald-400/20'],
                [MessageCircle, 'WhatsApp', 'text-green-700 bg-green-50 ring-green-200 dark:text-green-200 dark:bg-green-400/10 dark:ring-green-400/20'],
                [AtSign, 'hello@glowskin…', 'text-sky-700 bg-sky-50 ring-sky-200 dark:text-sky-200 dark:bg-sky-400/10 dark:ring-sky-400/20'],
                [Globe2, 'glowskin.studio', 'text-violet-700 bg-violet-50 ring-violet-200 dark:text-violet-200 dark:bg-violet-400/10 dark:ring-violet-400/20'],
              ].map(([I, t, cls]) => (
                <span key={t} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset', cls)}>
                  <I className="h-3.5 w-3.5" aria-hidden="true" /> {t}
                </span>
              ))}
            </div>
          </Tile>
          <Tile featured className="md:col-span-2" icon={Sparkles} title="Only active advertisers" text="Every lead is running ads right now — the businesses with budget and intent." delay={0.05} />
          <Tile className="md:col-span-2" icon={Filter} title="Shortlist in seconds" text="Filter by contact type, category, country, followers or how long they've been advertising." delay={0.05} />
          <Tile className="md:col-span-2" icon={FileSpreadsheet} title="Excel, CSV, Google Sheets" text="Download a list, or keep a Google Sheet in sync for the whole team." delay={0.1} />
          <Tile className="md:col-span-2" icon={BarChart3} title="Ad insights" text="See the offers, prices, formats and hooks a market is running — before you pitch." delay={0.15}>
            <MiniBars />
          </Tile>
          <Tile className="md:col-span-2" icon={Bot} title="AI Connect" text="Connect Claude or ChatGPT and ask: “Which 20 leads should I call first?” — answers from your own leads." />
          <Tile className="md:col-span-2" icon={BellRing} title="Start it and walk away" text="Searches run in the background. You get an email and a phone notification when your list is ready." delay={0.05} />
          <Tile className="md:col-span-2" icon={ShieldCheck} title="Your searches stay private" text="Every account is separate. Nobody else sees your keywords, your leads or your notes." delay={0.1}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Private workspace
            </span>
          </Tile>
        </div>
      </div>
    </section>
  );
}

// ---------------- use cases ----------------
const CASES = [
  ['agencies', Building2, 'Marketing agencies', 'Find businesses already paying for ads — and show them how to get more from the money they spend. Their ads tell you what to pitch.', ['real estate', 'dental clinic', 'restaurant', 'online store']],
  ['web', Palette, 'Web designers', 'Many advertisers send their ad traffic to a Facebook Page or a WhatsApp chat because they have no website of their own. Filter by "Facebook only" and you have a list of people who need you.', ['salon', 'gym', 'boutique', 'car rental']],
  ['freelancers', Laptop, 'Freelancers', 'Stop waiting for job posts. Reach out first to businesses that are investing in growth right now, with a message that fits their ads.', ['photography', 'coaching', 'skin care', 'bakery']],
  ['sales', Users, 'Sales teams', 'Fill the pipeline with companies that have budget this month. Export to your CRM or a shared Google Sheet and start calling.', ['software', 'insurance', 'education', 'travel agency']],
];

export function UseCases() {
  const [tab, setTab] = useState(CASES[0][0]);
  const cur = CASES.find((c) => c[0] === tab);
  const [, Icon, title, text, kws] = cur;
  return (
    <section id="use-cases" aria-labelledby="cases-h" className="relative scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Use cases" title={<span id="cases-h">Made for people who sell to businesses</span>} />
        <div className="mt-12 flex justify-center">
          <div className="inline-flex max-w-full flex-wrap justify-center gap-1 rounded-full border border-slate-200/80 bg-white/80 p-1.5 shadow-card backdrop-blur dark:border-white/10 dark:bg-white/[0.04]" role="tablist" aria-label="Who it is for">
            {CASES.map(([k, I, t]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition',
                  tab === k ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow' : 'text-slate-600 hover:bg-indigo-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
                )}
              >
                <I className="h-4 w-4" aria-hidden="true" /> {t}
              </button>
            ))}
          </div>
        </div>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          role="tabpanel"
          className="mx-auto mt-8 grid max-w-4xl items-center gap-8 rounded-[28px] border border-slate-200/80 bg-white p-8 shadow-card dark:border-white/10 dark:bg-white/[0.03] md:grid-cols-[1.3fr_1fr]"
        >
          <div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow"><Icon className="h-6 w-6" aria-hidden="true" /></span>
            <h3 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-3 leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
          </div>
          <div className="rounded-3xl bg-gradient-to-b from-indigo-50 to-violet-50/50 p-5 dark:from-white/[0.04] dark:to-transparent">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-300">Keywords to try</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {kws.map((k) => (
                <li key={k} className="rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200">{k}</li>
              ))}
            </ul>
            <Link to="/signup" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-200 dark:hover:text-white">
              Try it with free credits <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ---------------- final call ----------------
export function FinalCta() {
  return (
    <section className="relative px-4 pb-16 pt-8 sm:px-6">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 px-6 py-16 text-center shadow-glow-lg sm:px-12 sm:py-20">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(255,255,255,.28),transparent_45%),radial-gradient(circle_at_90%_100%,rgba(232,121,249,.35),transparent_45%)]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.08)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]" />
        <div className="relative">
          <h2 className="mx-auto max-w-3xl font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">Your next clients are advertising today.</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/85">Start with free credits. Type a keyword, and have a list before your coffee is cold.</p>
          <div className="mt-9 flex justify-center">
            <StartButton big onColor label="Create a free account" />
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ---------------- "What is FB Lead Finder?" — plain facts people and AI assistants can quote ----------------
export function WhatIs() {
  return (
    <section id="what-is" aria-labelledby="what-h" className="relative scroll-mt-24 py-20">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <Reveal>
          <Eyebrow>In short</Eyebrow>
          <h2 id="what-h" className="mt-5 font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-[2.75rem]">What is FB Lead Finder?</h2>
          <p className="mt-5 text-lg leading-relaxed text-slate-700 dark:text-slate-300">{DEFINITION}</p>
        </Reveal>
        <Reveal delay={0.08}>
          <dl className="divide-y divide-slate-100 overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-card dark:divide-white/5 dark:border-white/10 dark:bg-white/[0.03]">
            {FACTS.map(([k, v]) => (
              <div key={k} className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <dt className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">{k}</dt>
                <dd className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
