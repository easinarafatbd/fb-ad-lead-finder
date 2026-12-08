// Home page sections: hero, what it works with, live numbers, features, use cases and the final call to action.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView } from 'framer-motion';
import {
  ArrowRight, AtSign, BarChart3, BellRing, Bot, Building2, Check, FileSpreadsheet, Filter, Globe2, Laptop, Lock, Megaphone, MessageCircle, Palette, Phone, PlayCircle, Radar, ShieldCheck, Sheet, Sparkles, Table2, Users,
} from 'lucide-react';
import { cn } from '../lib/utils';
import HeroVideo from './HeroVideo';
import { FacebookMark, GmailMark, InstagramMark, MessengerMark, SheetsMark, WhatsAppMark } from './HeroLogos';
import { FACTS } from './seo';
import { fmt, usePublicStats } from './stats';
import { Backdrop, Eyebrow, Reveal, SectionTitle, StartButton } from './parts';

// ---------------- hero ----------------
/** "● N businesses detected today" — today's real count (Pages read since midnight UTC), +1 on each radar ping. */
function TodayCounter({ base }) {
  return (
    <p className={cn('inline-flex items-center gap-2.5 text-sm text-slate-600 transition-opacity duration-500 dark:text-slate-300', base == null && 'opacity-0')} aria-live="off">
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      <span>
        <b className="font-display font-extrabold tabular-nums text-slate-900 dark:text-white">{fmt(base)}</b> businesses found today
      </span>
    </p>
  );
}

/** One floating logo tile around the headline. */
function LogoTile({ children, className, delay = 0, label }) {
  return (
    <motion.span
      aria-hidden="true"
      title={label}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1, y: [0, -8, 0] }}
      transition={{ opacity: { duration: 0.6, delay }, scale: { duration: 0.6, delay }, y: { duration: 6, repeat: Infinity, ease: 'easeInOut', delay } }}
      className={cn(
        'absolute hidden h-[68px] w-[68px] items-center justify-center rounded-[22px] bg-white shadow-[0_18px_40px_-14px_rgba(24,22,42,0.28)] ring-1 ring-slate-200/60 dark:bg-slate-900 dark:ring-white/10 lg:flex',
        className,
      )}
    >
      {children}
    </motion.span>
  );
}

export function Hero() {
  const stats = usePublicStats();
  return (
    <section aria-labelledby="hero-h" className="relative overflow-hidden pb-16 pt-36 sm:pb-20 sm:pt-44">
      {/* clean light background, a soft top light */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#fbfaff] via-white to-white dark:from-[#0d0c1a] dark:via-[#0b0a16] dark:to-[#0b0a16]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[-18rem] h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(127,99,251,0.14),transparent)]" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* ---------- the words, with the logos floating around ---------- */}
        <div className="relative mx-auto max-w-5xl text-center">
          <LogoTile className="left-[2%] top-[4%]" delay={0.2} label="Facebook"><FacebookMark className="h-9 w-9" /></LogoTile>
          <LogoTile className="-left-[3%] top-[40%]" delay={0.5} label="Instagram"><InstagramMark className="h-9 w-9" /></LogoTile>
          <LogoTile className="left-[9%] top-[76%]" delay={0.8} label="Messenger"><MessengerMark className="h-9 w-9" /></LogoTile>
          <LogoTile className="right-[2%] top-[4%]" delay={0.35} label="WhatsApp"><WhatsAppMark className="h-9 w-9" /></LogoTile>
          <LogoTile className="-right-[3%] top-[40%]" delay={0.65} label="Email"><GmailMark className="h-9 w-9" /></LogoTile>
          <LogoTile className="right-[9%] top-[76%]" delay={0.95} label="Google Sheets"><SheetsMark className="h-9 w-9" /></LogoTile>

          <div className="motion-safe:animate-fade-up">
            <Eyebrow tag="New">
              <span className="text-slate-700 dark:text-slate-200">AI Connect — ask Claude &amp; ChatGPT about your leads</span>
            </Eyebrow>
          </div>
          <h1
            id="hero-h"
            style={{ animationDelay: '60ms' }}
            className="motion-safe:animate-fade-up mx-auto mt-7 max-w-3xl font-display text-[2.6rem] font-extrabold leading-[1.06] tracking-[-0.035em] text-slate-900 dark:text-white sm:text-6xl lg:text-[4.25rem]"
          >
            Your next <span className="text-indigo-600 dark:text-indigo-400">clients</span> are already <span className="text-indigo-600 dark:text-indigo-400">advertising</span>
          </h1>
          <p style={{ animationDelay: '150ms' }} className="motion-safe:animate-fade-up mx-auto mt-6 max-w-xl text-lg leading-relaxed text-slate-500 dark:text-slate-400">
            Find every business running Facebook &amp; Instagram ads — with their phone, WhatsApp and email.
          </p>
          <div style={{ animationDelay: '240ms' }} className="motion-safe:animate-fade-up mt-9 flex flex-wrap items-center justify-center gap-3">
            <StartButton big label="Start free — no card" />
            <a
              href="#story"
              className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-white py-1.5 pl-1.5 pr-5 text-[15px] font-semibold text-slate-800 shadow-[0_8px_24px_-12px_rgba(24,22,42,0.3)] ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 dark:bg-white/5 dark:text-white dark:ring-white/10"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                <PlayCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              See how it works
            </a>
          </div>
          <div style={{ animationDelay: '320ms' }} className="motion-safe:animate-fade-up mt-7 flex justify-center">
            <TodayCounter base={stats?.today} />
          </div>
        </div>

        {/* ---------- the app, rising out of a soft colour glow ---------- */}
        <div className="relative z-20 mx-auto mt-16 max-w-5xl sm:mt-20">
          <div aria-hidden="true" className="pointer-events-none absolute -inset-x-40 -top-32 bottom-1/3 max-sm:bottom-0 max-sm:[mask-image:linear-gradient(to_bottom,#000_55%,transparent)]">
            <div className="absolute left-0 top-10 h-72 w-[28rem] rounded-full bg-[#5B8CFF]/45 blur-[90px] dark:bg-[#5B8CFF]/25" />
            <div className="absolute left-1/2 top-0 h-64 w-[30rem] -translate-x-1/2 rounded-full bg-[#FFD27A]/50 blur-[90px] dark:bg-[#FFD27A]/15" />
            <div className="absolute right-0 top-10 h-72 w-[28rem] rounded-full bg-[#4FD1E8]/45 blur-[90px] dark:bg-[#4FD1E8]/20" />
            <div className="absolute left-1/4 top-24 h-56 w-[24rem] rounded-full bg-[#A78BFA]/35 blur-[90px]" />
          </div>
          <div style={{ animationDelay: '380ms' }} className="motion-safe:animate-fade-up-slow relative">
            <HeroVideo />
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

// ---------------- the tools a lead list goes into + live numbers (real, from the database) ----------------
// brand marks drawn small and simple; grey until hovered, then their own colour
const LOGOS = [
  ['Google Sheets', (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="#0F9D58" />
      <path d="M14 2v6h6z" fill="#87CEAC" />
      <rect x="7.5" y="11" width="9" height="7" rx=".6" fill="#fff" />
      <path d="M7.5 13.3h9M7.5 15.7h9M11.2 11v7" stroke="#0F9D58" strokeWidth="1" />
    </>
  )],
  ['Excel', (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3.5" fill="#107C41" />
      <path d="M8.2 7.5h2.3l1.5 2.7 1.5-2.7h2.3l-2.6 4.5 2.7 4.5h-2.3L12 13.7l-1.6 2.8H8.1l2.7-4.5z" fill="#fff" />
    </>
  )],
  ['Claude', (
    <g stroke="#D97757" strokeWidth="2.3" strokeLinecap="round">
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a, i) => {
        const r = (a * Math.PI) / 180;
        const L = i % 2 ? 7.2 : 9.4;
        return <path key={a} d={`M${12 + 2.2 * Math.sin(r)} ${12 - 2.2 * Math.cos(r)}L${12 + L * Math.sin(r)} ${12 - L * Math.cos(r)}`} />;
      })}
    </g>
  )],
  ['ChatGPT', (
    <g stroke="#10A37F" strokeWidth="1.9" fill="none">
      {[0, 60, 120].map((a) => <ellipse key={a} cx="12" cy="12" rx="3.6" ry="8.6" transform={`rotate(${a} 12 12)`} />)}
    </g>
  )],
  ['WhatsApp', (
    <>
      <path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5z" fill="#25D366" />
      <path d="M9.3 7.4c-.2-.5-.4-.5-.6-.5h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.3 5.2 4.6 2.6 1 3.1.8 3.6.8.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.4l-1.9-.9c-.3-.1-.4-.2-.6.2-.2.3-.7.9-.9 1.1-.2.2-.3.2-.6.1-.3-.2-1.2-.4-2.2-1.3-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5z" fill="#fff" />
    </>
  )],
];

export function ProofRow() {
  const s = usePublicStats();
  const items = [
    [s?.businesses, 'businesses found in the Ad Library so far', Building2],
    [s?.withContact, 'of them with a phone, WhatsApp or email', Phone],
    [s?.today, 'Pages read today', Radar],
    [null, 'country you can search', Globe2, 'Any'],
  ];
  return (
    <section aria-labelledby="works-h" className="relative px-4 py-14 sm:px-6 lg:py-[60px]">
      <Reveal className="mx-auto max-w-5xl overflow-hidden rounded-[28px] border border-slate-200/70 bg-white/70 shadow-card backdrop-blur dark:border-white/10 dark:bg-white/[0.03]">
        <div className="px-6 pb-7 pt-8 text-center">
          <h2 id="works-h" className="font-display text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            From the <span className="text-indigo-600 dark:text-indigo-300">Meta Ad Library</span> to the tools you already use
          </h2>
          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            {LOGOS.map(([name, art]) => (
              <li key={name} className="group flex cursor-default items-center gap-2 text-[15px] font-semibold text-slate-500 transition-colors duration-300 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                <svg viewBox="0 0 24 24" className="h-7 w-7 opacity-60 grayscale transition duration-300 group-hover:opacity-100 group-hover:grayscale-0 dark:opacity-70 dark:brightness-150 dark:group-hover:brightness-100" aria-hidden="true">{art}</svg>
                {name}
              </li>
            ))}
          </ul>
        </div>
        <dl className="grid grid-cols-2 border-t border-slate-200/70 dark:border-white/[0.07] lg:grid-cols-4">
          {items.map(([v, label, I, fixed], i) => (
            <div key={label} className={cn('flex items-center gap-3.5 px-5 py-5 sm:px-6', i % 2 && 'border-l border-slate-200/70 dark:border-white/[0.07]', i > 1 && 'border-t lg:border-t-0', i === 2 && 'lg:border-l')}>
              <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-glow sm:flex">
                <I className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 text-left">
                <dd className="font-display text-2xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white sm:text-[1.75rem]">{fixed || <CountUp to={v} />}</dd>
                <dt className="text-[13px] leading-snug text-slate-600 dark:text-slate-400">{label}</dt>
              </div>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}

// ---------------- social proof, just before the prices: only real numbers ----------------
// Real customer quotes go here when the owner has them — an empty list shows nothing (no invented testimonials).
const TESTIMONIALS = [];

export function SocialProof() {
  const s = usePublicStats();
  if (!s) return <div className="h-[132px]" aria-hidden="true" />;
  const facts = [
    [Users, s.users, 'accounts have signed up'],
    [Globe2, s.countries, 'countries searched so far'],
    [Building2, s.businesses, 'advertisers in the database'],
  ];
  return (
    <section aria-label="Who uses it" className="relative px-4 pt-14 sm:px-6 lg:pt-[60px]">
      <Reveal className="mx-auto max-w-5xl">
        <ul className="grid gap-3 sm:grid-cols-3">
          {facts.map(([I, n, label]) => (
            <li key={label} className="flex items-center justify-center gap-3 rounded-2xl border border-violet-200/60 bg-gradient-to-b from-white to-violet-50/60 px-5 py-4 dark:border-white/10 dark:from-white/[0.05] dark:to-white/[0.02]">
              <I className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-300" aria-hidden="true" />
              <span className="text-sm text-slate-600 dark:text-slate-400">
                <b className="font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{fmt(n)}</b> {label}
              </span>
            </li>
          ))}
        </ul>
        {TESTIMONIALS.length > 0 && (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <figure key={t.name} className="card p-6">
                <blockquote className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">“{t.quote}”</blockquote>
                <figcaption className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">{t.name} <span className="font-normal text-slate-500">· {t.role}</span></figcaption>
              </figure>
            ))}
          </div>
        )}
      </Reveal>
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
    <section id="features" aria-labelledby="features-h" className="relative scroll-mt-24 py-14 lg:py-[60px]">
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
    <section id="use-cases" aria-labelledby="cases-h" className="relative scroll-mt-24 py-14 lg:py-[60px]">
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

// the final call now lives in home.jsx (also used by /pricing)
export { FinalCta } from './home';

// ---------------- "In short" — plain facts people and AI assistants can quote (sits on top of the FAQ) ----------------
export function InShort() {
  const s = usePublicStats();
  return (
    <div id="what-is" className="grid scroll-mt-24 grid-cols-1 gap-8 lg:grid-cols-[1fr_1.25fr] lg:items-stretch">
      <Reveal className="flex flex-col">
        <Eyebrow>In short</Eyebrow>
        <h2 id="what-h" className="mt-5 font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-[2.6rem]">What is FB Lead Finder?</h2>
        {/* a small picture with one real number, so this side is not empty */}
        <div className="relative mt-7 flex flex-1 items-center gap-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 p-6 text-white shadow-glow-lg">
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 text-white/20" fill="none" stroke="currentColor" aria-hidden="true">
            {[12, 24, 36, 48].map((r) => <circle key={r} cx="50" cy="50" r={r} strokeWidth=".6" />)}
            <path d="M50 2v96M2 50h96" strokeWidth=".6" />
            <circle cx="72" cy="30" r="2.2" fill="currentColor" stroke="none" />
            <circle cx="30" cy="64" r="1.8" fill="currentColor" stroke="none" />
          </svg>
          <div className="relative">
            <p className="font-display text-4xl font-extrabold tabular-nums tracking-tight sm:text-5xl"><CountUp to={s?.withContact} /></p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/85">advertisers found so far that publish a phone, WhatsApp or email on their Facebook Page.</p>
          </div>
        </div>
      </Reveal>
      <Reveal delay={0.08}>
        <dl className="h-full divide-y divide-slate-100 overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-card dark:divide-white/5 dark:border-white/10 dark:bg-white/[0.03]">
          {FACTS.map(([k, v]) => (
            <div key={k} className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <dt className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">{k}</dt>
              <dd className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{v}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </div>
  );
}
