// Home page sections: hero, live numbers, features, use cases and the final call to action.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView, useMotionTemplate, useMotionValue } from 'framer-motion';
import {
  ArrowRight, AtSign, BarChart3, BellRing, Building2, Check, FileSpreadsheet, Filter, Globe2, Laptop, Lock, MessageCircle, Palette, Phone, ShieldCheck, Sparkles, Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import HeroDemo from './HeroDemo';
import { DEFINITION, FACTS } from './seo';
import { Backdrop, Eyebrow, Reveal, SectionTitle, StartButton } from './parts';

// ---------------- hero ----------------
export function Hero() {
  // a soft light that follows the pointer
  const mx = useMotionValue(50);
  const my = useMotionValue(30);
  const glow = useMotionTemplate`radial-gradient(600px circle at ${mx}% ${my}%, rgba(99,102,241,0.18), transparent 60%)`;
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width) * 100);
    my.set(((e.clientY - r.top) / r.height) * 100);
  };
  return (
    <section onMouseMove={onMove} aria-labelledby="hero-h" className="relative overflow-hidden pb-20 pt-32 sm:pt-36 lg:pb-28">
      <Backdrop />
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: glow }} />
      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <div className="motion-safe:animate-fade-up">
            <Eyebrow>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Leads from the Meta Ad Library
            </Eyebrow>
          </div>
          <h1
            id="hero-h"
            style={{ animationDelay: '60ms' }}
            className="motion-safe:animate-fade-up mt-6 font-display text-[2.6rem] font-extrabold leading-[1.04] tracking-tight text-slate-900 dark:text-white sm:text-6xl lg:text-[4.1rem]"
          >
            Your next clients are{' '}
            <span className="bg-gradient-to-r from-indigo-600 via-cyan-600 to-emerald-500 bg-clip-text dark:from-indigo-300 dark:via-cyan-200 dark:to-emerald-200 text-transparent">already advertising.</span>
          </h1>
          <p style={{ animationDelay: '150ms' }} className="motion-safe:animate-fade-up mt-6 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400">
            Type a keyword and a country. Get every business running Facebook &amp; Instagram ads for it — with the phone, WhatsApp, email and website they publish. Ready to call, ready to export.
          </p>
          <div style={{ animationDelay: '240ms' }} className="motion-safe:animate-fade-up mt-9 flex flex-wrap items-center gap-4">
            <StartButton big label="Start free — no card" />
            <a href="#story" className="inline-flex h-12 items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 px-5 text-[15px] font-semibold text-slate-900 dark:text-white transition hover:border-slate-300 dark:hover:border-white/30 hover:bg-slate-100 dark:hover:bg-white/5">
              See how it works
            </a>
          </div>
          <ul style={{ animationDelay: '380ms' }} className="motion-safe:animate-fade-up mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
            {['Free credits to start', 'Any country', 'Cancel any time'].map((x) => (
              <li key={x} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> {x}
              </li>
            ))}
          </ul>
        </div>
        <div style={{ animationDelay: '200ms' }} className="motion-safe:animate-fade-up-slow">
          <div className="dark">
            <HeroDemo />
          </div>
        </div>
      </div>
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
    [s?.businesses, 'businesses found in the Ad Library so far'],
    [s?.withContact, 'of them with a phone, WhatsApp or email'],
    [null, 'countries you can search', 'Every'],
  ];
  return (
    <section aria-label="In numbers" className="relative border-y border-slate-200/70 dark:border-white/5 bg-slate-50 dark:bg-white/[0.015]">
      <div className="mx-auto grid max-w-6xl divide-slate-200 dark:divide-white/5 px-4 sm:grid-cols-3 sm:divide-x sm:px-6">
        {items.map(([v, label, fixed]) => (
          <Reveal key={label} className="px-2 py-9 text-center sm:px-6">
            <p className="font-display text-4xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white">{fixed || <CountUp to={v} />}</p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{label}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ---------------- features (bento) ----------------
function Tile({ className, icon: Icon, title, text, children, delay }) {
  return (
    <Reveal delay={delay} className={cn('group relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-gradient-to-b from-white dark:from-white/[0.05] to-slate-50 dark:to-white/[0.01] p-6 transition duration-300 hover:border-slate-300 dark:hover:border-white/20', className)}>
      <div aria-hidden="true" className="absolute -right-20 -top-20 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl transition-opacity duration-500 group-hover:opacity-100 sm:opacity-0" />
      <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/20">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="relative mt-5 font-display text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="relative mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
      {children && <div className="relative mt-6">{children}</div>}
    </Reveal>
  );
}

export function Features() {
  return (
    <section id="features" aria-labelledby="features-h" className="relative scroll-mt-16 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Features" title={<span id="features-h">Everything you need to prospect — nothing you don't</span>} sub="Built for people who sell to businesses: agencies, freelancers, web designers and sales teams." />
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Tile className="md:col-span-4" icon={Phone} title="The contacts businesses publish" text="Phone, WhatsApp, email and website — taken from each business's own public Facebook Page, cleaned and de-duplicated.">
            <div className="flex flex-wrap gap-2">
              {[
                [Phone, '+1 415 555 0142', 'text-emerald-700 dark:text-emerald-200 bg-emerald-400/10 ring-emerald-400/20'],
                [MessageCircle, 'WhatsApp', 'text-green-700 dark:text-green-200 bg-green-400/10 ring-green-400/20'],
                [AtSign, 'hello@glowskin…', 'text-sky-700 dark:text-sky-200 bg-sky-400/10 ring-sky-400/20'],
                [Globe2, 'glowskin.studio', 'text-violet-700 dark:text-violet-200 bg-violet-400/10 ring-violet-400/20'],
              ].map(([I, t, cls]) => (
                <span key={t} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset', cls)}>
                  <I className="h-3.5 w-3.5" aria-hidden="true" /> {t}
                </span>
              ))}
            </div>
          </Tile>
          <Tile className="md:col-span-2" icon={Sparkles} title="Only active advertisers" text="Every lead is running ads right now — the businesses with budget and intent." delay={0.05} />
          <Tile className="md:col-span-2" icon={Filter} title="Shortlist in seconds" text="Filter by contact type, category, country, followers or how long they've been advertising." delay={0.05} />
          <Tile className="md:col-span-2" icon={FileSpreadsheet} title="Excel, CSV, Google Sheets" text="Download a list, or keep a Google Sheet in sync for the whole team." delay={0.1} />
          <Tile className="md:col-span-2" icon={BarChart3} title="Ad insights" text="See the offers, prices, formats and hooks a market is running — before you pitch." delay={0.15} />
          <Tile className="md:col-span-3" icon={BellRing} title="Start it and walk away" text="Searches run in the background. You get an email and a phone notification when your list is ready." />
          <Tile className="md:col-span-3" icon={ShieldCheck} title="Your searches stay private" text="Every account is separate. Nobody else sees your keywords, your leads or your notes." delay={0.05}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-white/5 px-3 py-1 text-xs text-slate-700 dark:text-slate-300 ring-1 ring-inset ring-slate-200 dark:ring-white/10">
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
    <section id="use-cases" aria-labelledby="cases-h" className="relative scroll-mt-16 py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow="Use cases" title={<span id="cases-h">Made for people who sell to businesses</span>} />
        <div className="mt-12 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Who it is for">
          {CASES.map(([k, I, t]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition', tab === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/25 hover:text-slate-900 dark:hover:text-white')}
            >
              <I className="h-4 w-4" aria-hidden="true" /> {t}
            </button>
          ))}
        </div>
        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} role="tabpanel" className="mx-auto mt-10 grid max-w-4xl items-center gap-8 rounded-3xl border border-slate-200 dark:border-white/10 bg-gradient-to-br from-indigo-500/[0.08] to-cyan-400/[0.04] p-8 md:grid-cols-[1.3fr_1fr]">
          <div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white"><Icon className="h-6 w-6" aria-hidden="true" /></span>
            <h3 className="mt-5 font-display text-2xl font-extrabold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-3 leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Keywords to try</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {kws.map((k) => (
                <li key={k} className="rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-3 py-1.5 text-sm text-slate-700 dark:text-slate-200">{k}</li>
              ))}
            </ul>
            <Link to="/signup" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-200 hover:text-slate-900 dark:hover:text-white">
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
    // the indigo panel looks the same in both themes, so its text uses the dark-theme colours
    <section className="dark relative px-4 pb-24 pt-8 sm:px-6">
      <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200 dark:border-white/10 bg-gradient-to-br from-indigo-600 via-indigo-700 to-[#0b1a4a] px-6 py-16 text-center shadow-[0_30px_120px_-30px_rgba(99,102,241,.8)] sm:px-12">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(34,211,238,.35),transparent_45%),radial-gradient(circle_at_90%_100%,rgba(236,72,153,.25),transparent_45%)]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,#000_30%,transparent_75%)]" />
        <div className="relative">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">Your next clients are advertising today.</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-indigo-100/80">Start with free credits. Type a keyword, and have a list before your coffee is cold.</p>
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
    <section id="what-is" aria-labelledby="what-h" className="relative scroll-mt-16 py-20">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <Reveal>
          <Eyebrow>In short</Eyebrow>
          <h2 id="what-h" className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">What is FB Lead Finder?</h2>
          <p className="mt-5 text-lg leading-relaxed text-slate-700 dark:text-slate-300">{DEFINITION}</p>
        </Reveal>
        <Reveal delay={0.08}>
          <dl className="divide-y divide-slate-200 dark:divide-white/5 overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02]">
            {FACTS.map(([k, v]) => (
              <div key={k} className="grid grid-cols-1 gap-1 px-5 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <dt className="text-sm font-semibold text-indigo-600 dark:text-indigo-200">{k}</dt>
                <dd className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
