// The landing page. The story in the order a buyer thinks: what it is → proof it is real → how it works → what you
// find → what it costs → the rest. Two ways in:
//   • agencies & freelancers: "Find clients" → free account → the full map
//   • business owners: "Find my business" → their own page with a shareable Advertiser Card
// Every number on this page is live: /map/teaser (rebuilt every 15 minutes, read again every 2 minutes while the page
// is open) and /public/plans (the real prices). Nothing is typed in by hand. Counts and public facts only — names and
// contacts are opened on the map (1 credit per business, or every business on a plan).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, Briefcase, Building2, CalendarClock, Check, ChevronDown, CircleHelp, Clapperboard, Crosshair, Download, Eye, Gift, Globe,
  Lock, Mail, MapPin, Megaphone, MessageCircle, MessagesSquare, PhoneCall, Rocket, Share2, ShieldCheck, Sparkles, Store, Target, ThumbsUp, Users, Wrench,
} from 'lucide-react';
import HexMap from '../components/HexMap';
import BizSearch from '../components/BizSearch';
import RemoveModal from '../components/RemoveModal';
import AppPromo from '../components/AppPromo';
import { ago, api, cn, compact, distSlug, num, pct, track } from '../lib/util';

const APP = 'https://specter.monster';
const COUNTRIES = [
  ['BD', 'Bangladesh', true], ['IN', 'India'], ['PK', 'Pakistan'], ['NP', 'Nepal'], ['LK', 'Sri Lanka'], ['AE', 'UAE'], ['SA', 'Saudi Arabia'], ['MY', 'Malaysia'], ['ID', 'Indonesia'], ['PH', 'Philippines'], ['EG', 'Egypt'], ['NG', 'Nigeria'],
];
// the opportunity signals: the server's name (geo/publicMap.js SIG) → the map opens with it on (/map?signal=…)
// Each signal wears the mark people know it by (WhatsApp green, Messenger's gradient bolt, the WordPress W …), drawn
// here as small inline SVGs, so no logo files are loaded.
const LogoWhatsApp = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
    <path fill="#fff" d="M16 3.5A12.4 12.4 0 0 0 5.3 22.2L3.6 28.4l6.4-1.7A12.4 12.4 0 1 0 16 3.5z" />
    <path fill="#25D366" d="M16 5.6a10.3 10.3 0 0 0-8.7 15.8l.3.4-1 3.7 3.8-1 .4.2A10.3 10.3 0 1 0 16 5.6z" />
    <path fill="#fff" d="M12.3 10.2c-.3-.6-.5-.6-.8-.6h-.7c-.2 0-.6.1-.9.4-.3.4-1.2 1.2-1.2 2.9s1.2 3.3 1.4 3.6c.2.2 2.4 3.8 5.9 5.2 2.9 1.1 3.5.9 4.1.9.6-.1 2-.8 2.3-1.6.3-.8.3-1.5.2-1.6l-.6-.4-2.3-1.1c-.3-.1-.5-.2-.8.2l-1 1.3c-.2.2-.4.3-.7.1-.4-.2-1.5-.5-2.8-1.7-1-.9-1.7-2-1.9-2.4-.2-.3 0-.5.2-.7l.5-.6.3-.6v-.6l-1-2.4z" />
  </svg>
);
const LogoMessenger = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
    <path fill="#fff" d="M16 3.5C9 3.5 3.6 8.6 3.6 15.4c0 3.6 1.5 6.7 3.9 8.8v4.3l4-2.2c1.4.4 2.9.6 4.5.6 7 0 12.4-5.1 12.4-11.9S23 3.5 16 3.5z" />
    <path fill="#7B3FF2" d="M8.6 19.2l3.7-5.9c.6-.9 1.8-1.2 2.7-.5l2.9 2.2c.3.2.6.2.9 0l4-3c.5-.4 1.2.2.8.8l-3.7 5.9c-.6.9-1.8 1.2-2.7.5l-2.9-2.2a.7.7 0 0 0-.9 0l-4 3c-.5.4-1.2-.2-.8-.8z" />
  </svg>
);
const LogoWordPress = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
    <circle cx="16" cy="16" r="12.5" fill="none" stroke="#fff" strokeWidth="2" />
    <text x="16" y="21.6" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="16" fill="#fff">W</text>
  </svg>
);
const LogoNoSite = () => (
  <span className="relative">
    <Globe className="h-7 w-7 text-white" strokeWidth={1.8} aria-hidden="true" />
    <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-[2.5px] w-9 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-white shadow-[0_0_0_2px_#F43F5E]" />
  </span>
);
const LogoReels = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
    <rect x="4" y="4" width="24" height="24" rx="7" fill="none" stroke="#fff" strokeWidth="2.2" />
    <path stroke="#fff" strokeWidth="2.2" d="M4.5 11h23M11 4.5l3.5 6.5M18.5 4.5l3.5 6.5" />
    <path fill="#fff" d="M13.5 15.2v7.6c0 .6.6.9 1.1.6l6-3.8c.4-.3.4-.9 0-1.2l-6-3.8c-.5-.3-1.1 0-1.1.6z" />
  </svg>
);
const LogoSteady = () => <CalendarClock className="h-7 w-7 text-white" strokeWidth={1.8} aria-hidden="true" />;
// [logo, server key, label, pitch, tile background, accent colour, tag]
const SIGNAL_CARDS = [
  [LogoNoSite, 'noWebsite', 'advertise with no website', 'Pitch a website or online store', 'linear-gradient(135deg,#FB7185,#E11D48)', '#E11D48', 'No website'],
  [LogoMessenger, 'messenger', 'take orders on Messenger', 'Pitch a chatbot or auto-replies', 'linear-gradient(45deg,#0A7CFF,#A033FF 60%,#FF5C87)', '#7B3FF2', 'Messenger'],
  [LogoWhatsApp, 'whatsappOrders', 'take orders on WhatsApp', 'Pitch WhatsApp automation', '#25D366', '#128C4A', 'WhatsApp'],
  [LogoReels, 'imageOnly', 'run image ads only, no video', 'Pitch video ads and reels', 'linear-gradient(45deg,#F9A825,#F4511E 45%,#D81B60 80%)', '#D84315', 'No video'],
  [LogoWordPress, 'wordpress', 'run WordPress / WooCommerce', 'Pitch speed, plugins and care plans', '#21759B', '#21759B', 'WordPress'],
  [LogoSteady, 'longRunning', 'have advertised for 6+ months', 'Steady budgets: the best clients', 'linear-gradient(135deg,#FBBF24,#D97706)', '#B45309', '6+ months'],
];
const REFRESH_MS = 2 * 60e3;
// The home page gives the picture, not the data: rounded numbers ("64K+") and rounded shares ("about 40%"). The exact
// numbers, and who the businesses are, are what the map is for.
const about = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${Math.floor(v / 1e5) / 10}M+`;
  if (v >= 1e4) return `${Math.floor(v / 1e3)}K+`;
  if (v >= 1e3) return `${Math.floor(v / 100) / 10}K+`;
  if (v >= 100) return `${Math.floor(v / 10) * 10}+`;
  return String(v);
};
const roundPct = (a, b) => {
  const p = b ? (a / b) * 100 : 0;
  return p < 1 ? 'under 1%' : p < 10 ? `${Math.round(p)}%` : `${Math.round(p / 5) * 5}%`;
};

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= 1024);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 1024);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return wide;
}

/** The live numbers: read now, then again every 2 minutes while the tab is visible. */
function useTeaser() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let stop = false;
    const load = () => document.visibilityState !== 'hidden' && api('/map/teaser').then((x) => !stop && setT(x)).catch(() => {});
    load();
    const id = setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  return t;
}

/** Re-renders every 30 s, so "updated 3 min ago" keeps counting. */
function useTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), 30e3);
    return () => clearInterval(id);
  }, []);
}

export default function Landing({ me, go, onOpenMap, onLogin, onLogout }) {
  const t = useTeaser();
  const [plans, setPlans] = useState(null);
  const [tab, setTab] = useState('clients');
  const [remove, setRemove] = useState(false);
  const wide = useWide();
  useTick();
  useEffect(() => {
    api('/public/plans').then(setPlans).catch(() => setPlans({ plans: [] }));
  }, []);

  const top = useMemo(() => (t ? t.districts.map((d, i) => ({ ...d, i })).sort((a, b) => b.pages - a.pages) : []), [t]);
  const growing = useMemo(() => [...top].filter((d) => d.new30 > 0).sort((a, b) => b.new30 - a.new30).slice(0, 6), [top]);
  const districtsAll = useMemo(() => top.filter((d) => d.pages > 0).sort((a, b) => a.en.localeCompare(b.en)), [top]);
  const cats = t?.categories?.filter((c) => c.name !== 'Other') || [];
  const T = t?.totals;
  const S = t?.signals || {};
  const signedIn = me && me.user;
  const open = (to) => onOpenMap(undefined, to);
  const districts = T?.districts || 64;

  return (
    <div className="min-h-screen overflow-x-hidden bg-ink-50 text-ink-900">
      <Nav signedIn={signedIn} onLogin={onLogin} onLogout={onLogout} onOpenMap={() => onOpenMap()} />

      {/* ================= 1. HERO ================= */}
      <section className="relative isolate overflow-hidden pb-28 text-white" style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 64px), 62% calc(100% - 64px), 50% 100%, 38% calc(100% - 64px), 0 calc(100% - 64px))' }}>
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(180deg, #0E36C9 0%, #1A56F0 42%, #3D7BFF 100%)' }} />
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-60" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 2px, transparent 2px 70px)', maskImage: 'linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent)' }} />
        <div aria-hidden="true" className="absolute left-1/2 top-[34%] -z-10 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-white/20 blur-[120px]" />

        <FloatTile className="left-[6%] top-40 hidden lg:flex" r="-10deg" icon={Megaphone} />
        <FloatTile className="left-[11%] top-[370px] hidden lg:flex" r="8deg" icon={MapPin} small />
        <FloatTile className="right-[7%] top-36 hidden lg:flex" r="9deg" icon={BarChart3} />
        <FloatTile className="right-[12%] top-[360px] hidden lg:flex" r="-7deg" icon={Store} small />

        <div className="relative z-20 mx-auto max-w-5xl px-4 pt-32 text-center sm:px-5 sm:pt-36">
          <p className="mx-auto inline-flex animate-fade-up items-center gap-2 rounded-full bg-white/15 py-1 pl-1 pr-3 text-xs font-semibold ring-1 ring-white/25 backdrop-blur">
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">Live</span>
            Bangladesh's ad map · {t ? `updated ${ago(t.builtAt)}` : 'updated every 15 min'}
          </p>
          <h1 className="mt-7 animate-fade-up font-display text-[2.5rem] font-extrabold leading-[1.04] tracking-[-0.035em] [animation-delay:60ms] sm:text-6xl lg:text-[4.5rem]">
            Every business <LiveToggle /> running
            <br className="hidden sm:block" /> Facebook ads, <span className="bg-gradient-to-r from-white to-amber-200 bg-clip-text text-transparent">on one map</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-[17px] leading-relaxed text-white/80 [animation-delay:120ms]">
            {T ? num(T.businesses) : 'Thousands of'} advertisers across all {districts} districts: who they are, where they are and what they need. Agencies find clients. Businesses get featured.
          </p>

          {/* two ways in */}
          <div className="mx-auto mt-9 max-w-xl animate-fade-up [animation-delay:180ms]">
            <div className="mx-auto mb-3 flex w-fit rounded-full bg-white/15 p-1 ring-1 ring-white/25 backdrop-blur" role="tablist" aria-label="What are you looking for?">
              {[['clients', 'Find clients', Target], ['business', 'Find my business', Store]].map(([k, l, Icon]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition', tab === k ? 'bg-white text-brand-700 shadow' : 'text-white/85 hover:text-white')}>
                  <Icon className="h-4 w-4" aria-hidden="true" /> {l}
                </button>
              ))}
            </div>
            {tab === 'clients' ? <EmailCapture onSubmit={onOpenMap} /> : <BizSearch go={go} dark placeholder="Type your business or Facebook Page name…" />}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-white/80">
              {tab === 'clients' ? (
                <>
                  <span className="flex items-center gap-1.5"><Gift className="h-4 w-4" aria-hidden="true" /> Up to 100 free credits</span>
                  <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> No card needed</span>
                  <button onClick={() => onOpenMap()} className="flex items-center gap-1 font-semibold text-white underline-offset-4 hover:underline">Explore the map <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
                </>
              ) : (
                <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4" aria-hidden="true" /> Free Advertiser Card to share with your customers, no account needed</span>
              )}
            </div>
          </div>
        </div>

        {/* the live map, with the two numbers that matter on either side */}
        <div className="relative z-10 mx-auto mt-14 grid max-w-6xl items-end gap-5 px-4 sm:px-5 lg:grid-cols-[240px_1fr_240px]">
          <div className="hidden animate-fade-up [animation-delay:500ms] lg:block">
            {T?.new30 > 0 && (
              <div className="rotate-[-3deg] rounded-[26px] bg-white p-5 text-ink-900 shadow-float ring-4 ring-white/30">
                <p className="text-[13px] font-bold">New advertisers</p>
                <p className="text-[11px] text-ink-400">in the last 30 days</p>
                <p className="mt-2 font-display text-4xl font-extrabold tracking-tight text-brand-600 tabular-nums">+<CountUp value={T.new30} /></p>
                <Spark weeks={t.weeks} />
                <button onClick={() => open('/map?signal=newThisWeek')} className="mt-3 flex min-h-[44px] w-full items-center gap-2 rounded-2xl bg-ink-50 p-2 text-left text-[12px] font-semibold transition hover:bg-brand-50">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-white"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  See who they are <ArrowRight className="ml-auto h-4 w-4 text-ink-400" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <div className="relative animate-fade-up rounded-[34px] bg-white/25 p-2.5 ring-1 ring-white/50 backdrop-blur [animation-delay:350ms]">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-white to-[#EEF4FF] text-ink-900">
              <div className="flex items-start justify-between gap-4 p-5 pb-0 sm:p-6 sm:pb-0">
                <div className="text-left">
                  <p className="chip"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live map · {districts} districts</p>
                  <p className="mt-3 font-display text-xl font-bold tracking-tight sm:text-2xl">
                    Tracking <span className="text-brand-600"><CountUp value={T?.businesses} /></span>
                    <br /> advertisers in real time
                  </p>
                </div>
                <Ring value={T ? pct(T.reachable, T.businesses) : 0} label="reachable" />
              </div>
              <div className="relative h-[320px] sm:h-[420px]">{t && <HexMap teaser={t} wide={wide} zoom={wide ? 6.05 : 5.5} cards={wide ? 4 : 3} />}</div>
            </div>
          </div>
          <div className="hidden animate-fade-up [animation-delay:650ms] lg:block">
            <div className="rotate-[3deg] rounded-[26px] bg-gradient-to-b from-white/25 to-white/10 p-5 shadow-float ring-1 ring-white/40 backdrop-blur-xl">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Globe className="h-3.5 w-3.5" aria-hidden="true" /> No website yet</p>
              <p className="mt-4 font-display text-4xl font-extrabold tabular-nums">{T ? `${pct(S.noWebsite, T.businesses)}%` : '—'}</p>
              <p className="mt-1 text-[13px] leading-snug text-white/85">of advertisers sell only on Facebook or WhatsApp: {S.noWebsite ? about(S.noWebsite) : '—'} businesses that may need a website.</p>
              <button onClick={() => open('/map?signal=noWebsite')} className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-brand-700 transition hover:scale-[1.03]">Find them <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. live stats bar ================= */}
      <section aria-label="Live numbers" className="relative z-10 mx-auto mt-10 max-w-6xl px-4 sm:px-5">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[26px] bg-ink-200/70 shadow-float ring-1 ring-ink-200/70 md:grid-cols-4">
          {[
            ['Advertisers on the map', T?.businesses],
            ['Ads collected', T?.ads],
            ['Running ads now', T?.active],
            ['Districts covered', T ? districts : null],
          ].map(([l, v]) => (
            <div key={l} className="bg-white px-5 py-5 text-center">
              <dt className="text-xs font-semibold text-ink-500">{l}</dt>
              <dd className="mt-1 font-display text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl"><CountUp value={v} /></dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-500">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
          {t ? <>Rebuilt from Meta’s Ad Library every 15 minutes · last update {ago(t.builtAt)}</> : 'Loading the live numbers…'}
        </p>
      </section>

      {/* ================= 3. how it works ================= */}
      <Reveal as="section" id="how" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-5">
        <Head eyebrow="How it works" title={<>From sign-up to <span className="text-brand-600">first client</span> in minutes</>} center />
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Mail, 'Create your free account', 'Name, phone and email. One minute, no card. You get free credits right away.'],
            [Crosshair, 'Filter the map', 'District, area, category and opportunity signals.'],
            [ShieldCheck, 'Check the proof', 'Every business links to its own ads in Meta’s Ad Library.'],
            [PhoneCall, 'Open a business, reach out', '1 credit opens one business: name, phone, WhatsApp, email, website. A plan opens them all.'],
          ].map(([Icon, h, p], i) => (
            <li key={h} className="relative rounded-[24px] bg-white p-6 pt-8 shadow-card ring-1 ring-ink-200/70">
              <span className="absolute -top-3 left-6 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-bold text-white shadow-glow">Step {i + 1}</span>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <h3 className="mt-5 font-display text-[17px] font-bold">{h}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{p}</p>
            </li>
          ))}
        </ol>
      </Reveal>

      {/* ================= 4. opportunity signals ================= */}
      <Reveal as="section" id="signals" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-5">
        <Head eyebrow="Opportunity signals" title={<>Know exactly <span className="text-brand-600">what each business needs</span></>} sub="We read every advertiser’s ads, Page and website. These signals tell you who to pitch, and what to pitch them. Tap one to open the map with it on." center />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SIGNAL_CARDS.map(([Logo, k, label, pitch, tile, accent, tag]) => (
            <button key={k} onClick={() => open(`/map?signal=${k}`)} style={{ '--c': accent }} className="group relative isolate overflow-hidden rounded-[28px] bg-white p-6 text-left shadow-card ring-1 ring-ink-200/70 transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_60px_-24px_var(--c)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
              {/* the brand's colour, as a soft glow in the corner, stronger on hover */}
              <span aria-hidden="true" className="absolute -right-16 -top-16 -z-10 h-48 w-48 rounded-full opacity-[0.10] blur-2xl transition-opacity duration-500 group-hover:opacity-25" style={{ background: tile }} />
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 transition-transform duration-500 group-hover:scale-x-100" style={{ background: tile }} />
              <div className="flex items-start justify-between">
                <span className="flex h-14 w-14 items-center justify-center rounded-[18px] shadow-[0_10px_24px_-10px_var(--c)] ring-4 ring-white transition duration-300 group-hover:-rotate-6 group-hover:scale-105" style={{ background: tile }}>
                  <Logo />
                </span>
              </div>
              <p className="mt-5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide" style={{ color: accent, background: `${accent}14`, boxShadow: `inset 0 0 0 1px ${accent}33` }}>{tag}</p>
              <p className="mt-2 font-display text-[2.6rem] font-extrabold leading-none tracking-tight tabular-nums text-ink-900">{S[k] != null ? about(S[k]) : '—'}</p>
              <p className="mt-1.5 text-[15px] text-ink-600">businesses {label}</p>
              <div className="mt-5 flex items-center gap-2 border-t border-dashed border-ink-200 pt-4 text-sm font-semibold text-ink-800">
                <Target className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
                <span>{pitch}</span>
                <span className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-50 text-ink-500 transition duration-300 group-hover:translate-x-0.5 group-hover:bg-[color:var(--c)] group-hover:text-white">
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </Reveal>

      {/* ================= 5. product tour: one business, opened ================= */}
      <Reveal as="section" id="tour" className="relative isolate scroll-mt-24 overflow-hidden bg-ink-900 py-20 text-white">
        <div aria-hidden="true" className="absolute -left-40 top-0 -z-10 h-[500px] w-[500px] rounded-full bg-brand-600/40 blur-[120px]" />
        <div aria-hidden="true" className="absolute -right-32 bottom-0 -z-10 h-[400px] w-[400px] rounded-full bg-amber-400/20 blur-[120px]" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-5 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/15"><Eye className="h-3.5 w-3.5" aria-hidden="true" /> Inside the map</p>
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] sm:text-[2.6rem]">Tap a dot. Know <span className="text-amber-300">why to pitch</span> and <span className="text-amber-300">how to reach</span> them.</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-white/70">Every business opens into one card: what it sells, how long it has advertised, how many ads run now, what it is missing, and every way to contact it.</p>
            <ul className="mt-7 space-y-3 text-[15px]">
              {[
                [Megaphone, 'Ads running now and month by month, checked against Meta’s Ad Library'],
                [Target, 'Why pitch them: the signals, with what to offer'],
                [PhoneCall, 'Phone, WhatsApp, email, website and Facebook Page'],
              ].map(([I, x]) => (
                <li key={x} className="flex items-start gap-3"><span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10"><I className="h-4 w-4" aria-hidden="true" /></span>{x}</li>
              ))}
            </ul>
            <button onClick={() => onOpenMap()} className="btn-primary mt-8">Open the map free <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <TourCard />
        </div>
      </Reveal>

      {/* ================= 6. districts ================= */}
      <Reveal as="section" id="districts" className="scroll-mt-24 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-5">
          <Head eyebrow="Districts" title={<>Where Bangladesh <span className="text-brand-600">advertises</span></>} sub={`All ${districts} districts, ranked live. Each one has its own page and poster.`} center />
        </div>
        <div className="relative mt-10 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
          <div className="flex w-max animate-marquee gap-3 pr-3 hover:[animation-play-state:paused]">
            {[...top.slice(0, 24), ...top.slice(0, 24)].map((d, i) => (
              <a key={i} href={`/d/${distSlug(d.en)}`} onClick={(e) => { e.preventDefault(); go(`/d/${distSlug(d.en)}`); }} tabIndex={i >= 24 ? -1 : undefined} aria-hidden={i >= 24 ? 'true' : undefined} className="flex items-center gap-2 whitespace-nowrap rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold shadow-card ring-1 ring-ink-200/70 transition hover:text-brand-700">
                <MapPin className="h-4 w-4 text-brand-600" aria-hidden="true" /> {d.en} <span className="font-normal text-ink-400">{compact(d.pages)}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-10 grid max-w-6xl gap-5 px-4 sm:px-5 lg:grid-cols-2">
          <RankCard title="Most active districts" sub="Where most businesses advertise" rows={top.slice(0, 5).map((d) => [d.en, d.pages])} total={T?.businesses} go={go} />
          <RankCard title="Growing fastest" sub="Most new advertisers in the last 30 days" rows={growing.slice(0, 5).map((d) => [d.en, d.new30])} total={T?.new30} go={go} plus empty="No new advertisers were placed on the map in the last 30 days." />
        </div>
        {districtsAll.length > 0 && (
          <details className="group mx-auto mt-6 max-w-6xl px-4 sm:px-5">
            <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-ink-700 shadow-card ring-1 ring-ink-200 transition hover:text-brand-700 [&::-webkit-details-marker]:hidden">
              See all {districtsAll.length} districts <ChevronDown className="h-4 w-4 transition group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="mt-5 flex flex-wrap justify-center gap-2">
              {districtsAll.map((d) => (
                <li key={d.en}>
                  <a href={`/d/${distSlug(d.en)}`} onClick={(e) => { e.preventDefault(); go(`/d/${distSlug(d.en)}`); }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 transition hover:text-brand-700 hover:ring-brand-300">
                    {d.en} <span className="text-xs text-ink-400">{num(d.pages)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Reveal>

      {/* ================= 7. market intelligence ================= */}
      <Reveal as="section" id="market" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-5">
        <Head eyebrow="Market intelligence" title={<>How Bangladesh <span className="text-brand-600">sells on Facebook</span></>} center />
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <BarsCard title="Top categories" icon={Store} tone="blue" lead={(x) => `are ${x}, the biggest category`} rows={cats.slice(0, 6).map((c) => [c.name, c.pages])} total={T?.businesses} />
          <BarsCard title="How they take orders" icon={MessagesSquare} tone="violet" lead={(x) => `take orders on ${x}`} rows={(t?.market?.orderVia || []).slice(0, 6)} total={T?.businesses} />
          <BarsCard title="What they offer" icon={Gift} tone="teal" lead={(x) => `offer ${x.toLowerCase()} in their ads`} rows={(t?.market?.offers || []).slice(0, 6)} total={T?.businesses} />
        </div>
      </Reveal>

      {/* ================= 8. who it's for ================= */}
      <Reveal as="section" id="agencies" className="scroll-mt-24 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-5">
          <Head eyebrow="Who it’s for" title={<>Built for people who <span className="text-brand-600">sell to businesses</span></>} sub="A business that pays for Facebook ads has a budget, a product and a reason to grow." center />
          <div className="mt-12 grid items-center gap-5 md:grid-cols-3">
            {[
              [Users, 'Freelancers', 'Find small businesses in your city that already advertise, and offer better ads, design or pages.', 'Find clients near me', '/map', false],
              [Briefcase, 'Agencies', 'Build a pipeline by district and industry. Pitch with proof: their ad count and how long they have run ads.', 'Build my pipeline', '/map?signal=longRunning', true],
              [Rocket, 'Suppliers & start-ups', 'See which shops just started advertising in each area and bring them your product, service or software.', 'See new shops', '/map?signal=newThisWeek', false],
            ].map(([Icon, h, p, cta, to, on]) => (
              <div key={h} className={cn('rounded-[28px] p-7', on ? 'bg-gradient-to-br from-brand-500 to-brand-700 py-10 text-white shadow-glow-lg md:scale-105' : 'bg-white shadow-card ring-1 ring-ink-200/70')}>
                <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', on ? 'bg-white/20' : 'bg-brand-50 text-brand-600')}><Icon className="h-6 w-6" aria-hidden="true" /></span>
                <h3 className="mt-5 font-display text-xl font-bold">{h}</h3>
                <p className={cn('mt-2 leading-relaxed', on ? 'text-white/80' : 'text-ink-500')}>{p}</p>
                <button onClick={() => open(to)} className={cn('mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2 text-sm font-bold transition hover:scale-[1.03]', on ? 'bg-white text-brand-700' : 'bg-brand-600 text-white')}>{cta} <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      {/* ================= 9. pricing: credits or a plan ================= */}
      <Reveal as="section" id="pricing" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-5">
        <Head eyebrow="Pricing" title={<>Start free. <span className="text-brand-600">Open every business</span> when you need more.</>} sub="Two ways to see who a business is: open one at a time with a credit, or see every business on the map with a plan." center />
        <Pricing plans={plans} onOpenMap={() => onOpenMap()} />

        {/* the biggest free gift: post the poster */}
        <PosterStudio t={t} districtsAll={districtsAll} me={me} onOpenMap={() => onOpenMap()} />
      </Reveal>

      {/* ================= 10. for business owners ================= */}
      <Reveal as="section" id="card" className="relative isolate scroll-mt-24 overflow-hidden py-20">
        <div aria-hidden="true" className="absolute inset-x-0 top-10 -z-10 mx-auto h-[520px] max-w-5xl rounded-full bg-gradient-to-b from-brand-100 to-transparent blur-2xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-5 lg:grid-cols-2">
          <div>
            <Head eyebrow="For business owners" title={<>Is your business <span className="text-brand-600">on the map?</span></>} sub="Find your business and get a free Advertiser Card: your rank in your district and your ad activity, ready to post on Facebook, Instagram and WhatsApp." />
            <BizSearch go={go} className="mt-8 max-w-lg" />
            <ul className="mt-6 space-y-2 text-sm text-ink-600">
              {['Free, no account needed', 'Post, story and link sizes', 'Only public facts from your own ads'].map((x) => (
                <li key={x} className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> {x}</li>
              ))}
            </ul>
          </div>
          <SampleCard total={T?.businesses} />
        </div>
      </Reveal>

      {/* ================= 11. app, countries, FAQ ================= */}
      <AppPromo go={go} />

      <Reveal as="section" id="countries" className="mx-auto max-w-5xl scroll-mt-24 px-4 py-14 sm:px-5">
        <Countries />
      </Reveal>

      <Reveal as="section" id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-16 sm:px-5">
        <Head eyebrow="FAQ" title={<>Questions, <span className="text-brand-600">answered</span></>} center />
        <Faq onRemove={() => setRemove(true)} />
      </Reveal>

      {/* ================= final call + footer ================= */}
      <section className="relative isolate mt-10 overflow-hidden text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(160deg, #0B2BA8 0%, #1A56F0 50%, #4338CA 100%)' }} />
        <div aria-hidden="true" className="absolute -right-32 -top-32 -z-10 h-[420px] w-[420px] rounded-full opacity-50 blur-[100px]" style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.6), transparent 70%)' }} />
        <div className="mx-auto max-w-4xl px-4 pb-16 pt-20 text-center sm:px-5">
          <h2 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Ready to find your next client?</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-white/80">{T ? `${num(T.active)} businesses are running Facebook ads in Bangladesh right now.` : ''} Explore the map free, with up to 100 free credits.</p>
          <EmailCapture onSubmit={onOpenMap} className="mx-auto mt-8 max-w-xl" />
        </div>
        <Footer go={go} onOpenMap={() => onOpenMap()} onRemove={() => setRemove(true)} />
      </section>

      {remove && <RemoveModal onClose={() => setRemove(false)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ pieces */

/** Fixed on top: see-through over the hero, a white glass bar once the page scrolls; "Get started" always there. */
function Nav({ signedIn, onLogin, onLogout, onOpenMap }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={cn('fixed inset-x-0 top-0 z-40 px-3 transition-all duration-300', solid ? 'py-2' : 'pt-4')}>
      <div className={cn('mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full transition-all duration-300', solid ? 'bg-white/80 py-1.5 pl-3 pr-1.5 text-ink-900 shadow-card ring-1 ring-ink-200/80 backdrop-blur-xl' : 'text-white')}>
        <a href="/" className="flex min-w-0 items-center gap-2.5">
          <img src="/favicon.png" alt="" width="36" height="36" className={cn('h-9 w-9 shrink-0 rounded-[22%]', solid ? 'ring-1 ring-ink-200' : 'ring-2 ring-white/40')} />
          <span className="truncate font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
        </a>
        <nav aria-label="Sections" className={cn('hidden items-center gap-0.5 rounded-full p-1 text-sm font-medium lg:flex', !solid && 'bg-white/10 ring-1 ring-white/20 backdrop-blur')}>
          {[['#how', 'How it works'], ['#signals', 'Signals'], ['#districts', 'Districts'], ['#pricing', 'Pricing'], ['#card', 'For businesses'], ['#faq', 'FAQ']].map(([h, l]) => (
            <a key={h} href={h} className={cn('rounded-full px-3.5 py-1.5 transition', solid ? 'text-ink-600 hover:bg-ink-100 hover:text-ink-900' : 'text-white/85 hover:bg-white/15 hover:text-white')}>{l}</a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5">
          {signedIn ? (
            <button onClick={onLogout} className={cn('hidden min-h-[40px] whitespace-nowrap rounded-full px-3 text-sm font-semibold sm:block', solid ? 'text-ink-600 hover:text-ink-900' : 'text-white/85 hover:text-white')}>Log out</button>
          ) : (
            <button onClick={onLogin} className={cn('min-h-[40px] whitespace-nowrap rounded-full px-3 text-sm font-semibold', solid ? 'text-ink-600 hover:text-ink-900' : 'text-white/90 hover:text-white')}>Log in</button>
          )}
          <button onClick={onOpenMap} className={cn('min-h-[40px] whitespace-nowrap rounded-full px-4 text-sm font-bold transition hover:scale-[1.03]', solid ? 'bg-brand-600 text-white shadow-glow' : 'bg-white text-brand-700 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.35)]')}>
            {signedIn ? 'Open the map' : 'Get started'}
          </button>
        </div>
      </div>
    </header>
  );
}

/** Fades a section up the first time it scrolls into view (only opacity and transform). */
function Reveal({ as: Tag = 'div', className, children, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setShown(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setShown(true);
        io.disconnect();
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={cn('transition duration-700 ease-out motion-reduce:transition-none', shown ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0', className)} {...rest}>{children}</Tag>;
}

/** A number that counts up to its new value (and from the old one when the live data changes). */
function CountUp({ value }) {
  const [shown, setShown] = useState(value ?? null);
  const from = useRef(0);
  useEffect(() => {
    if (value == null) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      from.current = value;
      return undefined;
    }
    const start = performance.now();
    const a = from.current;
    let raf;
    const step = (now) => {
      const k = Math.min(1, (now - start) / 1100);
      const e = 1 - (1 - k) ** 3;
      setShown(Math.round(a + (value - a) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{shown == null ? '—' : num(shown)}</span>;
}

function LiveToggle() {
  return (
    <span aria-hidden="true" className="relative mx-1 inline-flex h-[0.78em] w-[1.5em] translate-y-[0.06em] items-center rounded-full bg-white/20 p-[0.08em] align-baseline ring-2 ring-white/40">
      <span className="h-[0.62em] w-[0.62em] animate-knob rounded-full bg-white shadow-[0_0_24px_rgba(255,255,255,0.9)]" style={{ '--k': '0.72em' }} />
    </span>
  );
}

function FloatTile({ className, r, icon: Icon, small }) {
  return (
    <span className={cn('absolute z-0 animate-float items-center justify-center rounded-[22px] bg-white text-brand-600 shadow-[0_18px_40px_-14px_rgba(5,20,90,0.55),inset_0_-5px_10px_rgba(26,86,240,0.12)]', small ? 'h-14 w-14' : 'h-20 w-20', className)} style={{ '--r': r }} aria-hidden="true">
      <Icon className={small ? 'h-6 w-6' : 'h-9 w-9'} strokeWidth={2.2} />
    </span>
  );
}

function EmailCapture({ onSubmit, className }) {
  const [email, setEmail] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(email.trim());
      }}
      className={cn('flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-[0_18px_40px_-16px_rgba(5,20,90,0.5)]', className)}
    >
      <Mail className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your work email" aria-label="Your work email" className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-ink-900 placeholder-ink-400 focus:outline-none" />
      <button className="btn-dark shrink-0 !px-5 !py-3 text-sm">Get free access <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
    </form>
  );
}

function Head({ eyebrow, title, sub, center }) {
  return (
    <div className={cn('max-w-3xl', center && 'mx-auto text-center')}>
      <p className="section-eyebrow"><span className="h-1.5 w-1.5 rounded-full bg-brand-600" /> {eyebrow}</p>
      <h2 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] [text-wrap:balance] sm:text-[2.6rem]">{title}</h2>
      {sub && <p className="mt-4 text-[17px] leading-relaxed text-ink-500">{sub}</p>}
    </div>
  );
}

function Ring({ value, label }) {
  const C = 2 * Math.PI * 24;
  return (
    <div className="flex shrink-0 flex-col items-center">
      <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90" aria-hidden="true">
        <circle cx="30" cy="30" r="24" fill="none" stroke="#DCE8FF" strokeWidth="5" />
        <circle cx="30" cy="30" r="24" fill="none" stroke="#1A56F0" strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - value / 100)} style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(0.22,1,0.36,1)' }} />
        <text x="30" y="34.5" textAnchor="middle" transform="rotate(90 30 30)" className="fill-ink-900 font-display text-[13px] font-bold">{value}%</text>
      </svg>
      <span className="mt-1 text-[11px] font-semibold text-ink-500">{label}</span>
    </div>
  );
}

/** New advertisers in each of the last 8 weeks (7-day windows ending now; the dark bar is the last 7 days). */
function Spark({ weeks }) {
  const w = (weeks || []).slice(-8);
  const max = Math.max(1, ...w);
  return (
    <div className="mt-3 flex h-12 items-end gap-1.5" role="img" aria-label={`New advertisers per week, last 8 weeks: ${w.map(num).join(', ')}`}>
      {w.map((v, i) => (
        <span key={i} title={`${i === w.length - 1 ? 'Last 7 days' : `${w.length - 1 - i} week${w.length - 1 - i > 1 ? 's' : ''} before`}: ${num(v)}`} className={cn('flex-1 rounded-t-[4px]', i === w.length - 1 ? 'bg-brand-600' : 'bg-brand-200')} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

// one blue per rank, darkest for #1 (the same hue, lighter as the rank drops); "everywhere else" is grey
const RANK_BLUES = ['#16399E', '#1443C7', '#1A56F0', '#3170FF', '#5A90FF', '#8DB5FF', '#A9C6FF', '#BBD3FF'];
const HEX = 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0 50%)';

/** A leaderboard: one strip showing each district's rough share of the country, then the districts with a hexagon
 *  rank badge (the map's own shape) and a rounded number. */
function RankCard({ title, sub, rows, total, go, plus, empty }) {
  const sum = rows.reduce((a, r) => a + r[1], 0);
  const whole = Math.max(total || 0, sum, 1);
  const rest = whole - sum;
  return (
    <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
      <p className="font-display text-lg font-bold">{title}</p>
      <p className="text-xs text-ink-500">{sub}</p>

      {rows.length > 0 && (
        <div className="mt-5">
          <div className="flex h-3.5 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
            {rows.map(([en, n], k) => (
              <span key={en} className="h-full min-w-[3px] first:rounded-l-full" style={{ width: `${(n / whole) * 100}%`, background: RANK_BLUES[k] }} />
            ))}
            {rest > 0 && <span className="h-full min-w-[3px] flex-1 rounded-r-full bg-ink-200" />}
          </div>
          <p className="mt-2 text-[11px] font-semibold text-ink-400">{rows[0][0]} alone: about {roundPct(rows[0][1], whole)}</p>
        </div>
      )}

      <ol className="mt-4 divide-y divide-ink-100">
        {rows.map(([en, n], k) => (
          <li key={en}>
            <a href={`/d/${distSlug(en)}`} onClick={(e) => { e.preventDefault(); go(`/d/${distSlug(en)}`); }} className="group -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-brand-50/70">
              <span className="flex h-9 w-10 shrink-0 items-center justify-center font-display text-sm font-extrabold tabular-nums" style={{ clipPath: HEX, background: k < 3 ? RANK_BLUES[k] : '#EEF4FF', color: k < 3 ? '#fff' : '#1443C7' }}>
                {k + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold group-hover:text-brand-700">{en}</span>
              <span className="shrink-0 font-display font-extrabold tabular-nums">{plus ? '+' : ''}{about(n)}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden="true" />
            </a>
          </li>
        ))}
        {!rows.length && <li className="py-3 text-sm text-ink-400">{empty || 'Loading…'}</li>}
      </ol>
    </div>
  );
}

// each market card has one colour of its own; text always stays in ink colours
const MARKET_TONES = {
  blue: { fill: '#DCE8FF', strong: '#1443C7', soft: '#EEF4FF' },
  violet: { fill: '#E9E3FF', strong: '#5B3FD6', soft: '#F4F1FF' },
  teal: { fill: '#CFF3EA', strong: '#0B7A66', soft: '#ECFAF6' },
};

/** A market card: the leading answer as a big number, then each answer as a row whose own background fills to its
 *  size (the biggest = a full row). One colour per card; rows under 1% are left out (they read as noise). */
function BarsCard({ title, icon: Icon, tone = 'blue', lead, rows, total }) {
  const c = MARKET_TONES[tone];
  const list = rows.filter(([, n]) => !total || n / total >= 0.01).slice(0, 4);
  const max = Math.max(1, ...list.map((r) => r[1]));
  const first = list[0];
  return (
    <div className="flex flex-col rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: c.soft, color: c.strong }}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="font-display text-lg font-bold leading-tight">{title}</p>
          <p className="text-xs text-ink-500">Share of advertisers, rounded</p>
        </div>
      </div>

      {first && (
        <div className="mt-5 rounded-2xl p-4" style={{ background: c.soft }}>
          <p className="font-display text-4xl font-extrabold tracking-tight tabular-nums" style={{ color: c.strong }}>{roundPct(first[1], total)}</p>
          <p className="mt-1 text-sm text-ink-600">{lead(first[0])}</p>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {list.map(([label, n], k) => (
          <li key={label} className="relative isolate overflow-hidden rounded-xl">
            <span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 rounded-xl transition-[width] duration-700" style={{ width: `${Math.max(3, (n / max) * 100)}%`, background: c.fill }} />
            <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <span className="w-4 text-xs font-bold text-ink-400 tabular-nums">{k + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium text-ink-800">{label}</span>
              <span className="shrink-0 text-right font-bold tabular-nums text-ink-900">{roundPct(n, total)}</span>
            </div>
          </li>
        ))}
        {!list.length && <li className="text-sm text-ink-400">Loading…</li>}
      </ul>
    </div>
  );
}

/** What one business looks like on the map once opened. An example: the name and numbers are hidden on purpose. */
function TourCard() {
  return (
    <div className="relative mx-auto w-full max-w-[500px]">
      <div aria-hidden="true" className="absolute -inset-3 -z-10 rounded-[40px] bg-gradient-to-br from-brand-500/50 to-amber-300/30 blur-2xl" />
      <div className="overflow-hidden rounded-[30px] bg-white text-ink-900 shadow-2xl">
        <div className="flex items-start gap-3 border-b border-ink-100 p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#7C6CF6]/15 text-[#5B4CD6]"><Store className="h-6 w-6" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-extrabold tracking-tight">S•••• F•••••• H••••</p>
            <p className="text-sm text-ink-500">Clothing (Brand) · Mirpur, Dhaka</p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Ads running</span>
        </div>
        <div className="grid grid-cols-3 gap-2 p-5 pb-3">
          {[['14', 'ads now'], ['Mar 2025', 'advertising since'], ['#12', 'in Mirpur']].map(([b, s]) => (
            <div key={s} className="rounded-2xl bg-ink-50 p-3 ring-1 ring-ink-200/80">
              <p className="font-display text-lg font-extrabold text-brand-600">{b}</p>
              <p className="text-[11px] text-ink-500">{s}</p>
            </div>
          ))}
        </div>
        <div className="px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Why pitch them</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[[Globe, 'No website'], [MessageCircle, 'WhatsApp orders'], [Clapperboard, 'Image ads only']].map(([I, l]) => (
              <span key={l} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100"><I className="h-3.5 w-3.5" aria-hidden="true" /> {l}</span>
            ))}
          </div>
        </div>
        <div className="m-5 rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-200/80">
          <ul className="space-y-2 text-sm">
            {[[PhoneCall, '017•• ••• •••'], [MessageCircle, '+880 1•••• ••••'], [Mail, 's•••@g••••.com']].map(([I, v]) => (
              <li key={v} className="flex items-center gap-2.5 text-ink-500"><I className="h-4 w-4 text-ink-400" aria-hidden="true" /> <span className="select-none blur-[0.5px]">{v}</span> <Lock className="ml-auto h-3.5 w-3.5" aria-hidden="true" /></li>
            ))}
          </ul>
          <p className="mt-3 flex items-center justify-center gap-2 rounded-full bg-brand-600 px-4 py-2.5 text-sm font-bold text-white">Open with 1 credit</p>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-white/50">Example card. On the map you see the real business.</p>
    </div>
  );
}

// the poster design's version: part of every poster address, so a new design is never hidden by an old cached picture
export const POSTER_V = 'p3d';

/** "Post the live map": pick a place and a size, see the poster as it will look in a Facebook feed, download it. */
function PosterStudio({ t, districtsAll, me, onOpenMap }) {
  const [of, setOf] = useState(''); // '' = all of Bangladesh, 'division=…' or 'district=…'
  const [size, setSize] = useState('square');
  const divisions = t?.divisions || [];
  const q = `${of ? `&${of}` : ''}&pv=${POSTER_V}${t ? `&v=${encodeURIComponent(t.builtAt)}` : ''}`;
  const placeName = !of ? 'Bangladesh' : of.startsWith('division=') ? `${divisions.find((v) => `division=${distSlug(v.en)}` === of)?.en || ''} division` : districtsAll.find((d) => `district=${distSlug(d.en)}` === of)?.en || '';
  const isDistrict = of.startsWith('district=');
  return (
    <div id="poster" className="relative isolate mt-10 scroll-mt-24 overflow-hidden rounded-[36px] p-6 ring-1 ring-brand-100 sm:p-10" style={{ background: 'radial-gradient(90% 70% at 100% 0%, #DCE8FF 0%, rgba(220,232,255,0) 60%), radial-gradient(60% 60% at 0% 100%, #FFF4DC 0%, rgba(255,244,220,0) 60%), #FFFFFF' }}>
      <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-[0.35]" style={{ backgroundImage: 'radial-gradient(#BBD3FF 1px, transparent 1px)', backgroundSize: '22px 22px', maskImage: 'linear-gradient(90deg, #000, transparent 55%)' }} />
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200"><Gift className="h-3.5 w-3.5" aria-hidden="true" /> 60 of your 100 free credits</p>
          <h3 className="mt-4 font-display text-3xl font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[2.5rem]">Post the live map.<br /><span className="text-brand-600">Open 60 businesses free.</span></h3>

          {/* the three steps as one line */}
          <ol className="mt-7 grid grid-cols-3 gap-2">
            {[[Download, 'Download'], [Share2, 'Post on Facebook'], [Gift, 'Paste the link, get 60']].map(([I, l], k) => (
              <li key={l} className="relative flex flex-col items-center text-center">
                {k < 2 && <span aria-hidden="true" className="absolute left-[calc(50%+26px)] right-[calc(-50%+26px)] top-5 h-0.5 bg-gradient-to-r from-brand-300 to-brand-100" />}
                <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-glow"><I className="h-[18px] w-[18px]" aria-hidden="true" /><span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-brand-700 ring-1 ring-brand-200">{k + 1}</span></span>
                <span className="mt-2 text-[13px] font-semibold leading-tight text-ink-700">{l}</span>
              </li>
            ))}
          </ol>

          {/* where: the country, a division, or a district */}
          <p className="mt-8 text-xs font-bold uppercase tracking-[0.12em] text-ink-500">Poster for</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Poster for">
            {[['', 'Bangladesh'], ...divisions.map((v) => [`division=${distSlug(v.en)}`, v.en])].map(([v, l]) => (
              <button key={l} role="radio" aria-checked={of === v} onClick={() => setOf(v)} className={cn('min-h-[38px] rounded-full px-3.5 text-[13px] font-semibold ring-1 transition', of === v ? 'bg-brand-600 text-white shadow-glow ring-brand-500' : 'bg-white text-ink-700 ring-ink-200 hover:ring-brand-300')}>{l}</button>
            ))}
          </div>
          <label className="relative mt-2.5 flex items-center">
            <MapPin className="pointer-events-none absolute left-4 h-4 w-4 text-brand-600" aria-hidden="true" />
            <select value={isDistrict ? of : ''} onChange={(e) => setOf(e.target.value)} aria-label="Or a district" className={cn('h-11 w-full appearance-none rounded-2xl pl-11 pr-10 text-[14px] font-semibold ring-1 focus:outline-none focus:ring-2 focus:ring-brand-400', isDistrict ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white ring-ink-200')}>
              <option value="">…or pick your district</option>
              {districtsAll.map((d) => <option key={d.en} value={`district=${distSlug(d.en)}`}>{d.en}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 h-4 w-4 text-ink-400" aria-hidden="true" />
          </label>

          {/* size and download */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex rounded-full bg-ink-100 p-1" role="radiogroup" aria-label="Size">
              {[['square', 'Post'], ['story', 'Story']].map(([v, l]) => (
                <button key={v} role="radio" aria-checked={size === v} onClick={() => setSize(v)} className={cn('min-h-[38px] rounded-full px-4 text-[13px] font-bold transition', size === v ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800')}>{l}</button>
              ))}
            </div>
            <a href={`/api/map/poster.png?size=${size}&download=1${q}`} download onClick={() => track('poster-download', { size, district: of || 'bd', from: 'home' })} className="btn-primary"><Download className="h-4 w-4" aria-hidden="true" /> Download</a>
          </div>
          <button onClick={onOpenMap} className="mt-4 text-sm font-semibold text-brand-700 hover:underline">{me?.user ? 'Posted it? Open the map to claim your 60 credits →' : 'Sign up free to claim your credits →'}</button>
        </div>

        {/* the poster as it will look in a Facebook feed */}
        <div className="relative mx-auto w-full max-w-[440px]">
          <span aria-hidden="true" className="absolute -right-3 -top-4 z-10 rotate-6 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 px-3.5 py-2 font-display text-lg font-extrabold text-amber-950 shadow-[0_14px_30px_-10px_rgba(217,119,6,0.6)]">+60 credits</span>
          <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_30px_70px_-30px_rgba(16,40,120,0.45)] ring-1 ring-ink-200/80">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-bold text-white">You</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Your name</span>
                <span className="flex items-center gap-1 text-xs text-ink-400">Just now · <Globe className="h-3 w-3" aria-hidden="true" /></span>
              </span>
            </div>
            <p className="px-4 pb-3 text-sm text-ink-700">Every business running Facebook ads in {placeName}, on one live map.</p>
            <div className={cn('relative bg-brand-50', size === 'story' ? 'mx-auto aspect-[9/16] max-h-[520px]' : 'aspect-square')}>
              <img key={`${of}${size}`} src={`/api/map/poster.png?size=${size}${q}`} alt={`Poster: businesses advertising on Facebook in ${placeName}, live`} width={1080} height={size === 'story' ? 1920 : 1080} loading="lazy" className="h-full w-full animate-fade-up object-contain" />
            </div>
            <div className="flex items-center justify-around border-t border-ink-100 px-2 py-2.5 text-[13px] font-semibold text-ink-500">
              {[[ThumbsUp, 'Like'], [MessageCircle, 'Comment'], [Share2, 'Share']].map(([I, l]) => (
                <span key={l} className="flex items-center gap-1.5"><I className="h-4 w-4" aria-hidden="true" /> {l}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Free credits vs. a plan: the plans and prices come live from the billing settings (Admin → Billing). */
function Pricing({ plans, onOpenMap }) {
  const paid = (plans?.plans || []).filter((p) => p.price > 0 && p.perks?.some((x) => x.key === 'mapNames' && x.on));
  const cheapest = paid.length ? Math.min(...paid.map((p) => p.price)) : null;
  const money = (n) => `${plans?.currency === 'USD' ? '$' : ''}${num(n)}${plans?.currency && plans.currency !== 'USD' ? ` ${plans.currency}` : ''}`;
  return (
    <div className="mt-12 grid gap-5 lg:grid-cols-2">
      <div className="flex flex-col rounded-[30px] bg-white p-7 shadow-card ring-1 ring-ink-200/70 sm:p-9">
        <p className="text-sm font-bold text-brand-700">Free</p>
        <p className="mt-2 font-display text-4xl font-extrabold tracking-tight">Up to 100 credits</p>
        <p className="mt-2 text-ink-500">1 credit opens one business for good: name, phone, WhatsApp, email, website and Facebook Page. Opening it again never costs.</p>
        <ul className="mt-6 space-y-3 text-[15px]">
          {[
            [Check, '20 credits when you sign up'],
            [Share2, '+10 for connecting Facebook, +10 for LinkedIn'],
            [Gift, '+60 for posting the live map (below)'],
            [Eye, 'The whole map, every filter and signal, free'],
          ].map(([I, x]) => (
            <li key={x} className="flex items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><I className="h-4 w-4" aria-hidden="true" /></span>{x}</li>
          ))}
        </ul>
        <div className="flex-1" />
        <button onClick={onOpenMap} className="btn-dark mt-8 w-full">Start free <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      <div className="flex flex-col rounded-[30px] bg-gradient-to-br from-brand-600 to-[#4338CA] p-7 text-white shadow-glow-lg sm:p-9">
        <p className="text-sm font-bold text-amber-200">Plans</p>
        <p className="mt-2 font-display text-4xl font-extrabold tracking-tight">{cheapest != null ? <>From {money(cheapest)}<span className="text-lg font-bold text-white/70"> / {plans.periodDays} days</span></> : 'Every business, open'}</p>
        <p className="mt-2 text-white/80">Every business on the map open at once, with no credits to count, plus the full FB Lead Finder: searches, exports and more.</p>
        <ul className="mt-6 space-y-2.5">
          {paid.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3 ring-1 ring-white/15">
              <span className="font-semibold">{p.name}{p.popular && <span className="ml-2 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase text-ink-900">Popular</span>}</span>
              <span className="font-display font-extrabold tabular-nums">{money(p.price)}<span className="text-xs font-semibold text-white/70"> / {plans.periodDays} days</span></span>
            </li>
          ))}
          {plans && !paid.length && <li className="text-sm text-white/70">See the plans on FB Lead Finder.</li>}
          {!plans && <li className="h-32 animate-pulse rounded-2xl bg-white/10" />}
        </ul>
        <div className="flex-1" />
        <a href={`${APP}/pricing`} className="mt-8 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-white px-6 font-bold text-brand-700 transition hover:scale-[1.01]">Compare plans <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
      </div>
    </div>
  );
}

/** A made-up example of the Advertiser Card (the real one is a picture made for each business). */
function SampleCard({ total }) {
  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div className="absolute -inset-4 -z-10 rotate-2 rounded-[40px] bg-gradient-to-br from-brand-200 to-brand-400 opacity-60 blur-xl" />
      <div className="overflow-hidden rounded-[32px] p-6 text-white shadow-glow-lg" style={{ background: 'linear-gradient(135deg, #0B2BA8, #1A56F0 55%, #4338CA)' }}>
        <div className="flex items-center gap-2 text-sm font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-600"><MapPin className="h-4 w-4" aria-hidden="true" /></span> BD Live Ad Map</div>
        <div className="mt-5 rounded-[24px] bg-white p-6 text-ink-900">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold tracking-wider text-brand-700"><span className="h-1.5 w-1.5 rounded-full bg-brand-600" /> FEATURED ON BD LIVE AD MAP</p>
          <p className="mt-4 font-display text-3xl font-extrabold tracking-tight">Your Business Name</p>
          <p className="mt-1 text-ink-500">Clothing (Brand) · Mirpur, Dhaka</p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[['18', 'ads running'], ['Mar 2026', 'advertising since'], ['#3', 'in Dhaka']].map(([b, s]) => (
              <div key={s} className="rounded-2xl bg-ink-50 p-3 ring-1 ring-ink-200">
                <p className="font-display text-xl font-extrabold text-brand-600">{b}</p>
                <p className="text-[11px] text-ink-500">{s}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 inline-flex rounded-full bg-gradient-to-r from-brand-600 to-brand-400 px-4 py-2 text-sm font-bold text-white">Top 4% of {total ? num(total) : 'all'} advertisers</p>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-white/80"><span>map.specter.monster</span><span>Share on Facebook · Instagram · WhatsApp</span></div>
      </div>
      <p className="mt-3 text-center text-xs text-ink-400">Example. Yours shows your own numbers.</p>
    </div>
  );
}

/** Live in Bangladesh; a small row of the next countries, each with "notify me". */
function Countries() {
  const [open, setOpen] = useState(null);
  const [email, setEmail] = useState('');
  const [done, setDone] = useState({});
  const [err, setErr] = useState('');
  const send = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/map/waitlist', { method: 'POST', body: { email, country: open } });
      setDone((d) => ({ ...d, [open]: true }));
      setOpen(null);
    } catch (x) {
      setErr(x.message);
    }
  };
  return (
    <div className="rounded-[30px] bg-white p-6 text-center shadow-card ring-1 ring-ink-200/70 sm:p-8">
      <p className="font-display text-2xl font-extrabold tracking-tight">Live in Bangladesh. <span className="text-brand-600">More countries coming.</span></p>
      <p className="mt-2 text-sm text-ink-500">Pick a country and we’ll email you the day its map goes live.</p>
      <ul className="mt-6 flex flex-wrap justify-center gap-2">
        {COUNTRIES.map(([code, name, live]) => (
          <li key={code}>
            <button
              disabled={live || done[name]}
              onClick={() => setOpen(name)}
              aria-pressed={open === name}
              className={cn('flex min-h-[40px] items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition', live ? 'bg-brand-600 text-white' : 'bg-ink-50 text-ink-700 ring-1 ring-ink-200 hover:ring-brand-300', open === name && 'ring-2 ring-brand-500')}
            >
              {/* the flag as a picture (flag emoji don't show on Windows) */}
              <img src={`/flags/${code.toLowerCase()}.svg`} alt="" width="28" height="20" loading="lazy" className="h-5 w-7 rounded-[4px] object-cover ring-1 ring-black/10" />
              {name}
              {live ? <span className="text-xs font-bold text-white/80">· live</span> : done[name] ? <Check className="h-4 w-4 text-emerald-600" aria-label="on the list" /> : null}
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <form onSubmit={send} className="mx-auto mt-6 flex max-w-lg animate-fade-up items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-card ring-1 ring-ink-200">
          <Mail className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={`Email me when ${open} goes live`} aria-label="Your email" className="min-w-0 flex-1 bg-transparent py-2 text-[16px] focus:outline-none" />
          <button className="btn-primary shrink-0 !px-5 !py-3 text-sm">Notify me</button>
        </form>
      )}
      {err && <p className="mt-3 text-sm text-rose-600" role="alert">{err}</p>}
    </div>
  );
}

function Faq({ onRemove }) {
  const items = [
    ['Where does the data come from?', 'From public ads in Meta’s Ad Library, and the public details each advertiser shows on its own Facebook Page and website. The map is rebuilt every 15 minutes.'],
    ['What does a credit do?', '1 credit opens one business for good: its name, phone, WhatsApp, email, website and Facebook Page. Opening the same business again never costs another credit.'],
    ['How do I get free credits?', '20 when you sign up, 10 for connecting Facebook, 10 for connecting LinkedIn and 60 for posting the live map: up to 100 in all, each once per account.'],
    ['What does a plan add?', 'Every business on the map is open at once, with no credits to count, plus the full FB Lead Finder: searches, exports and more.'],
    ['How fresh is “running ads now”?', 'Each business is checked again in Meta’s Ad Library on a schedule. Its card shows when it was last seen running ads.'],
    ['Can I take my business off the map?', <>Yes. <button onClick={onRemove} className="font-semibold text-brand-700 underline underline-offset-2">Ask to remove your business</button> and we take it off after a quick check.</>],
  ];
  return (
    <div className="mt-10 divide-y divide-ink-200 overflow-hidden rounded-[26px] bg-white shadow-card ring-1 ring-ink-200/70">
      {items.map(([q, a]) => (
        <details key={q} className="group">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-6 py-4 font-semibold transition hover:text-brand-700 [&::-webkit-details-marker]:hidden">
            <CircleHelp className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="flex-1">{q}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-ink-400 transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="px-6 pb-5 pl-14 leading-relaxed text-ink-600">{a}</p>
        </details>
      ))}
    </div>
  );
}

function Footer({ go, onOpenMap, onRemove }) {
  const link = 'text-white/70 transition hover:text-white';
  const inner = (to) => (e) => {
    e.preventDefault();
    go(to);
  };
  return (
    <footer className="border-t border-white/15">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-5 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <a href="/" className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" width="36" height="36" className="h-9 w-9 rounded-[22%] ring-2 ring-white/30" />
            <span className="font-display text-[15px] font-extrabold">BD Live Ad Map</span>
          </a>
          <p className="mt-4 max-w-xs text-sm text-white/70">Every business running Facebook ads in Bangladesh, on one live map.</p>
          <div className="mt-5 flex items-center gap-3">
            <img src="/app-qr.svg" alt="QR code: map.specter.monster/app" width="64" height="64" className="h-16 w-16 rounded-xl bg-white p-1" loading="lazy" />
            <a href="/download/bd-ad-map.apk" onClick={() => track('app-download', { from: 'footer' })} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-brand-700 transition hover:scale-[1.02]">
              <Download className="h-4 w-4" aria-hidden="true" /> Android app
            </a>
          </div>
        </div>
        {[
          ['Product', [['The live map', 'open'], ['Districts', '#districts'], ['Opportunity signals', '#signals'], ['Android app', '/app', true], ['Pricing', '#pricing']]],
          ['For businesses', [['Find my business', '#card'], ['Advertiser Card', '#card'], ['Remove my business', null]]],
          ['Company', [['FB Lead Finder', APP], ['Contact us', `${APP}/contact`], ['FAQ', '#faq']]],
          ['Legal', [['Privacy policy', `${APP}/privacy`], ['Terms of service', `${APP}/terms`]]],
        ].map(([h, rows]) => (
          <nav key={h} aria-label={h}>
            <p className="text-sm font-bold">{h}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {rows.map(([l, to, inApp]) => (
                <li key={l}>
                  {to == null ? <button onClick={onRemove} className={link}>{l}</button> : to === 'open' ? <button onClick={onOpenMap} className={link}>{l}</button> : <a href={to} onClick={inApp ? inner(to) : undefined} className={link}>{l}</a>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-white/60 sm:px-5 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Data from public ads in the Meta Ad Library. Not affiliated with Meta.</p>
          <p className="flex items-center gap-1.5"><Building2 className="h-4 w-4" aria-hidden="true" /> © {new Date().getFullYear()} BD Live Ad Map · a FB Lead Finder product</p>
        </div>
      </div>
    </footer>
  );
}
