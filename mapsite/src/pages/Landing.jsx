// The landing page — built to spread. Two ways in:
//   • agencies & freelancers: "Find clients" → free account → the full map (and, later, FB Lead Finder for contacts)
//   • business owners: "Find my business" → their own page with a shareable Advertiser Card (our brand on every share)
// Everything here is counts and public facts; names behind the map need an account, contacts are never shown.
import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, Bell, Briefcase, Building2, CalendarClock, Clapperboard, Crosshair, Globe, Layers, Mail,
  MapPin, Megaphone, MessageCircle, MessagesSquare, PhoneCall, Radar, Rocket, Search, ShieldCheck, Sparkles, Store, Target, TrendingUp, Users, Wrench, Download, Gift,
} from 'lucide-react';
import HexMap from '../components/HexMap';
import BizSearch from '../components/BizSearch';
import RemoveModal from '../components/RemoveModal';
import AppPromo from '../components/AppPromo';
import { api, categoryColors, cn, compact, distSlug, num, pct, track } from '../lib/util';

const COUNTRIES = [
  ['BD', 'Bangladesh', true], ['IN', 'India'], ['PK', 'Pakistan'], ['NP', 'Nepal'], ['LK', 'Sri Lanka'], ['AE', 'UAE'], ['SA', 'Saudi Arabia'], ['MY', 'Malaysia'], ['ID', 'Indonesia'], ['PH', 'Philippines'], ['EG', 'Egypt'], ['NG', 'Nigeria'],
];

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= 1024);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 1024);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return wide;
}

export default function Landing({ me, go, onOpenMap, onLogin, onLogout }) {
  const [t, setT] = useState(null);
  const [tab, setTab] = useState('clients');
  const [remove, setRemove] = useState(false);
  const wide = useWide();
  useEffect(() => {
    api('/map/teaser').then(setT).catch(() => {});
  }, []);

  const top = useMemo(() => (t ? t.districts.map((d, i) => ({ ...d, i })).sort((a, b) => b.pages - a.pages) : []), [t]);
  const districtsAll = useMemo(() => top.filter((d) => d.pages > 0).sort((a, b) => a.en.localeCompare(b.en)), [top]);
  const cats = t?.categories?.filter((c) => c.name !== 'Other').slice(0, 8) || [];
  const colors = useMemo(() => categoryColors(t?.categories?.length || 2), [t]);
  const T = t?.totals;
  const S = t?.signals || {};
  const signedIn = me && me.user;

  return (
    <div className="min-h-screen overflow-x-hidden bg-ink-50 text-ink-900">
      {/* ================= HERO ================= */}
      <section className="relative isolate overflow-hidden pb-28 text-white" style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 64px), 62% calc(100% - 64px), 50% 100%, 38% calc(100% - 64px), 0 calc(100% - 64px))' }}>
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(180deg, #0E36C9 0%, #1A56F0 42%, #3D7BFF 100%)' }} />
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-60" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 2px, transparent 2px 70px)', maskImage: 'linear-gradient(180deg, transparent, #000 25%, #000 75%, transparent)' }} />
        <div aria-hidden="true" className="absolute left-1/2 top-[34%] -z-10 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-white/20 blur-[120px]" />

        <Nav signedIn={signedIn} onLogin={onLogin} onLogout={onLogout} onOpenMap={() => onOpenMap()} />

        <FloatTile className="left-[6%] top-40 hidden lg:flex" r="-10deg" icon={Megaphone} />
        <FloatTile className="left-[11%] top-[370px] hidden lg:flex" r="8deg" icon={MapPin} small />
        <FloatTile className="right-[7%] top-36 hidden lg:flex" r="9deg" icon={BarChart3} />
        <FloatTile className="right-[12%] top-[360px] hidden lg:flex" r="-7deg" icon={Store} small />

        <div className="relative mx-auto max-w-5xl px-5 pt-32 text-center sm:pt-36">
          <p className="mx-auto inline-flex animate-fade-up items-center gap-2 rounded-full bg-white/15 py-1 pl-1 pr-3 text-xs font-semibold ring-1 ring-white/25 backdrop-blur">
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">Live</span>
            Bangladesh's ad map · updated every 15 min
          </p>
          <h1 className="mt-7 animate-fade-up font-display text-[2.5rem] font-extrabold leading-[1.04] tracking-[-0.035em] [animation-delay:60ms] sm:text-6xl lg:text-[4.5rem]">
            Every business <LiveToggle /> running
            <br className="hidden sm:block" /> Facebook ads, on one map
          </h1>
          <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-[17px] leading-relaxed text-white/80 [animation-delay:120ms]">
            {T ? num(T.businesses) : 'Thousands of'} advertisers across all 64 districts — who they are, where they are and what they need. Agencies find clients. Businesses get featured.
          </p>

          {/* two ways in */}
          <div className="mx-auto mt-9 max-w-xl animate-fade-up [animation-delay:180ms]">
            <div className="mx-auto mb-3 flex w-fit rounded-full bg-white/15 p-1 ring-1 ring-white/25 backdrop-blur" role="tablist" aria-label="What are you looking for?">
              {[['clients', 'Find clients', Target], ['business', 'Find my business', Store]].map(([k, l, Icon]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition', tab === k ? 'bg-white text-brand-700 shadow' : 'text-white/85 hover:text-white')}>
                  <Icon className="h-4 w-4" /> {l}
                </button>
              ))}
            </div>
            {tab === 'clients' ? <EmailCapture onSubmit={onOpenMap} /> : <BizSearch go={go} dark placeholder="Type your business or Facebook Page name…" />}
            <p className="mt-4 flex items-center justify-center gap-4 text-[13px] text-white/75">
              {tab === 'clients' ? (
                <>
                  <span className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4" /> Free during launch</span>
                  <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> No card needed</span>
                </>
              ) : (
                <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4" /> Get a free Advertiser Card to share with your customers</span>
              )}
            </p>
          </div>
        </div>

        {/* three cards; the middle one is the live map */}
        <div className="relative mx-auto mt-14 grid max-w-6xl items-end gap-5 px-5 lg:grid-cols-[250px_1fr_250px]">
          <div className="hidden animate-fade-up [animation-delay:500ms] lg:block">
            <div className="rotate-[-3deg] rounded-[26px] bg-white p-5 text-ink-900 shadow-float ring-4 ring-white/30">
              <p className="text-[13px] font-bold">New advertisers</p>
              <p className="text-[11px] text-ink-400">this week</p>
              <p className="mt-2 font-display text-4xl font-extrabold tracking-tight text-brand-600 tabular-nums">+{T ? num(T.newThisWeek) : '—'}</p>
              <Spark weeks={t?.weeks} />
              <button onClick={() => onOpenMap()} className="mt-3 flex w-full items-center gap-2 rounded-2xl bg-ink-50 p-2 text-left text-[12px] font-semibold">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-white"><Sparkles className="h-3.5 w-3.5" /></span>
                See who they are <ArrowRight className="ml-auto h-4 w-4 text-ink-400" />
              </button>
            </div>
          </div>
          <div className="relative animate-fade-up rounded-[34px] bg-white/25 p-2.5 ring-1 ring-white/50 backdrop-blur [animation-delay:350ms]">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-white to-[#EEF4FF] text-ink-900">
              <div className="flex items-start justify-between gap-4 p-5 pb-0 sm:p-6 sm:pb-0">
                <div className="text-left">
                  <p className="chip"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live map · 64 districts</p>
                  <p className="mt-3 font-display text-xl font-bold tracking-tight sm:text-2xl">
                    Tracking <span className="text-brand-600">{T ? num(T.businesses) : '—'}</span>
                    <br /> advertisers in real time
                  </p>
                </div>
                <Ring value={T ? pct(T.reachable, T.businesses) : 0} label="reachable" />
              </div>
              <div className="relative h-[340px] sm:h-[420px]">{t && <HexMap teaser={t} wide={wide} zoom={wide ? 6.05 : 5.5} cards={wide ? 4 : 3} />}</div>
            </div>
          </div>
          <div className="hidden animate-fade-up [animation-delay:650ms] lg:block">
            <div className="rotate-[3deg] rounded-[26px] bg-gradient-to-b from-white/25 to-white/10 p-5 shadow-float ring-1 ring-white/40 backdrop-blur-xl">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold"><Globe className="h-3.5 w-3.5" /> No website yet</p>
              <p className="mt-4 font-display text-4xl font-extrabold tabular-nums">{T ? `${pct(S.noWebsite, T.businesses)}%` : '—'}</p>
              <p className="mt-1 text-[13px] leading-snug text-white/85">of advertisers sell only on Facebook or WhatsApp — {S.noWebsite ? num(S.noWebsite) : '—'} businesses that may need a website.</p>
              <button onClick={() => onOpenMap()} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-brand-700">Find them <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= districts marquee ================= */}
      <section className="py-12">
        <p className="text-center text-sm font-semibold text-ink-500">Covering <span className="text-brand-600">all 64 districts</span> of Bangladesh</p>
        <div className="relative mt-6 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
          <div className="flex w-max animate-marquee gap-3 pr-3">
            {[...top.slice(0, 24), ...top.slice(0, 24)].map((d, i) => (
              <span key={i} className="flex items-center gap-2 whitespace-nowrap rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold shadow-card ring-1 ring-ink-200/70">
                <MapPin className="h-4 w-4 text-brand-600" /> {d.en} <span className="font-normal text-ink-400">{compact(d.pages)}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ================= opportunity signals ================= */}
      <section id="signals" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16">
        <Head eyebrow="Opportunity signals" title={<>Know exactly <span className="text-brand-600">what each business needs</span></>} sub="We read every advertiser's ads, page and website. These signals tell you who to pitch — and what to pitch them." center />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [Globe, 'noWebsite', 'advertise with no website', 'Pitch a website or online store', true],
            [MessagesSquare, 'messenger', 'take orders on Messenger', 'Pitch a chatbot or auto-replies'],
            [MessageCircle, 'whatsappOrders', 'take orders on WhatsApp', 'Pitch WhatsApp automation'],
            [Clapperboard, 'imageOnly', 'run image ads only — no video', 'Pitch video ads and reels'],
            [Wrench, 'wordpress', 'run WordPress / WooCommerce', 'Pitch speed, plugins and care plans'],
            [CalendarClock, 'longRunning', 'have advertised for 6+ months', 'Steady budgets — the best clients'],
          ].map(([Icon, k, label, pitch, hot]) => (
            <button key={k} onClick={() => onOpenMap()} className={cn('group rounded-[26px] p-6 text-left transition hover:-translate-y-1', hot ? 'bg-gradient-to-br from-brand-700 to-brand-900 text-white shadow-glow-lg' : 'bg-white shadow-card ring-1 ring-ink-200/70 hover:shadow-float')}>
              <div className="flex items-center justify-between">
                <span className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', hot ? 'bg-white/15' : 'bg-brand-50 text-brand-600 ring-1 ring-brand-100')}><Icon className="h-5 w-5" /></span>
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', hot ? 'bg-white/15' : 'bg-brand-50 text-brand-700')}>{T ? `${pct(S[k], T.businesses)}%` : '—'}</span>
              </div>
              <p className="mt-5 font-display text-4xl font-extrabold tabular-nums">{S[k] != null ? num(S[k]) : '—'}</p>
              <p className={cn('mt-1 text-[15px]', hot ? 'text-white/85' : 'text-ink-600')}>businesses {label}</p>
              <p className={cn('mt-4 flex items-center gap-1.5 text-sm font-semibold', hot ? 'text-white' : 'text-brand-600')}>
                <Target className="h-4 w-4" /> {pitch} <ArrowRight className="ml-auto h-4 w-4 transition group-hover:translate-x-0.5" />
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* ================= the Advertiser Card (for business owners) ================= */}
      <section id="card" className="relative isolate scroll-mt-24 overflow-hidden py-20">
        <div aria-hidden="true" className="absolute inset-x-0 top-10 -z-10 mx-auto h-[520px] max-w-5xl rounded-full bg-gradient-to-b from-brand-100 to-transparent blur-2xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
          <div>
            <Head eyebrow="For business owners" title={<>Is your business <span className="text-brand-600">on the map?</span></>} sub="Find your business and get a free Advertiser Card — your rank in your district, your ad activity, ready to post on Facebook, Instagram and WhatsApp. Show your customers you're one of the most active brands in your area." />
            <BizSearch go={go} className="mt-8 max-w-lg" />
            <ul className="mt-6 space-y-2 text-sm text-ink-600">
              {['Free — no account needed', 'Post, story and link sizes', 'Only public facts from your own ads'].map((x) => (
                <li key={x} className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-brand-600" /> {x}</li>
              ))}
            </ul>
          </div>
          <SampleCard />
        </div>
      </section>

      {/* ================= the big map + districts ================= */}
      <section id="districts" className="scroll-mt-24 py-16">
        <div className="mx-auto max-w-7xl px-5">
          <Head eyebrow="Districts" title={<>Where Bangladesh <span className="text-brand-600">advertises</span></>} sub="Each tile is about 8 km across. Taller and warmer means more businesses running ads." center />
          <div className="mt-6 grid items-center gap-6 lg:grid-cols-[1fr_340px]">
            <div className="relative h-[460px] sm:h-[600px]">{t && <HexMap teaser={t} wide={wide} zoom={wide ? 6.7 : 5.8} cards={wide ? 5 : 3} />}</div>
            <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
              <p className="text-sm font-bold">Most active districts</p>
              <ol className="mt-4 space-y-3">
                {top.slice(0, 7).map((d, n) => (
                  <li key={d.en} className="flex items-center gap-3">
                    <span className="w-5 text-right text-xs font-bold text-ink-400">{n + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between text-sm"><a href={`/d/${distSlug(d.en)}`} onClick={(e) => { e.preventDefault(); go(`/d/${distSlug(d.en)}`); }} className="font-semibold hover:text-brand-700 hover:underline">{d.en}</a><span className="font-bold tabular-nums">{num(d.pages)}</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.max(4, (Math.log1p(d.pages) / Math.log1p(top[0]?.pages || 1)) * 100)}%` }} /></div>
                    </div>
                  </li>
                ))}
              </ol>
              <button onClick={() => onOpenMap()} className="btn-primary mt-6 w-full">Explore all 64 <ArrowRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= the poster: download, post, 10 free credits ================= */}
      <section id="poster" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16">
        <div className="grid items-center gap-10 rounded-[36px] bg-white p-6 shadow-card ring-1 ring-ink-200/70 sm:p-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="chip"><Gift className="h-3.5 w-3.5" /> 10 free credits</p>
            <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] sm:text-4xl">Post the live map. <span className="text-brand-600">Get 10 businesses free.</span></h2>
            <ol className="mt-6 space-y-4">
              {[
                ['Download the poster', 'All of Bangladesh, or your own district.'],
                ['Post it on your Facebook', 'Public, with a line about it.'],
                ['Paste the post link on the map', 'You get 10 credits. 1 credit shows one business in full — name, ad text and Facebook Page.'],
              ].map(([a, b], k) => (
                <li key={a} className="flex gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{k + 1}</span>
                  <span><b className="block">{a}</b><span className="text-sm text-ink-500">{b}</span></span>
                </li>
              ))}
            </ol>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <a href="/api/map/poster.png?size=square&download=1" download onClick={() => track('poster-download', { size: 'square', district: 'bd', from: 'home' })} className="btn-primary"><Download className="h-4 w-4" /> Download the poster</a>
              <a href="/api/map/poster.png?size=story&download=1" download onClick={() => track('poster-download', { size: 'story', district: 'bd', from: 'home' })} className="btn-dark"><Download className="h-4 w-4" /> Story size</a>
            </div>
            <button onClick={() => onOpenMap()} className="mt-4 text-sm font-semibold text-brand-700 hover:underline">{me?.user ? 'Open the map to claim your credits →' : 'Sign up free to claim your credits →'}</button>
          </div>
          <img src="/api/map/poster.png?size=square" alt="Poster: businesses advertising on Facebook across Bangladesh, live" width="1080" height="1080" loading="lazy" className="aspect-square w-full rounded-[28px] bg-brand-700 shadow-float" />
        </div>
        {districtsAll.length > 0 && (
          <nav aria-label="All districts" className="mt-10">
            <p className="text-center text-sm font-semibold text-ink-500">Every district's own page and poster</p>
            <ul className="mt-4 flex flex-wrap justify-center gap-2">
              {districtsAll.map((d) => (
                <li key={d.en}>
                  <a href={`/d/${distSlug(d.en)}`} onClick={(e) => { e.preventDefault(); go(`/d/${distSlug(d.en)}`); }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 transition hover:text-brand-700 hover:ring-brand-300">
                    {d.en} <span className="text-xs text-ink-400">{num(d.pages)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </section>

      <AppPromo go={go} />

      {/* ================= market intelligence ================= */}
      <section id="market" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16">
        <Head eyebrow="Market intelligence" title={<>How Bangladesh <span className="text-brand-600">sells on Facebook</span></>} center />
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <BarsCard title="Top categories" rows={cats.slice(0, 6).map((c) => [c.name, c.pages, colors[t.categories.indexOf(c)]])} total={T?.businesses} />
          <BarsCard title="How they take orders" rows={(t?.market?.orderVia || []).slice(0, 5).map(([k, n]) => [k, n])} total={T?.businesses} />
          <BarsCard title="What they offer" rows={(t?.market?.offers || []).slice(0, 6).map(([k, n]) => [k, n])} total={T?.businesses} />
        </div>
      </section>

      {/* ================= who it's for ================= */}
      <section id="agencies" className="scroll-mt-24 py-16">
        <div className="mx-auto max-w-6xl px-5">
          <Head eyebrow="Who it's for" title={<>Built for people who <span className="text-brand-600">sell to businesses</span></>} sub="A business that pays for Facebook ads has a budget, a product and a reason to grow." center />
          <div className="mt-12 grid items-center gap-5 md:grid-cols-3">
            {[
              [Users, 'Freelancers', 'Find small businesses in your city that already advertise — and offer better ads, design or pages.', false],
              [Briefcase, 'Agencies', 'Build a pipeline by district and industry. Pitch with proof: their ad count and how long they have run ads.', true],
              [Rocket, 'Suppliers & start-ups', 'See which shops are growing in each area and bring them your product, service or software.', false],
            ].map(([Icon, h, p, on]) => (
              <div key={h} className={cn('rounded-[28px] p-7', on ? 'bg-gradient-to-br from-brand-500 to-brand-700 py-10 text-white shadow-glow-lg md:scale-105' : 'bg-white shadow-card ring-1 ring-ink-200/70')}>
                <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl', on ? 'bg-white/20' : 'bg-brand-50 text-brand-600')}><Icon className="h-6 w-6" /></span>
                <h3 className="mt-5 font-display text-xl font-bold">{h}</h3>
                <p className={cn('mt-2 leading-relaxed', on ? 'text-white/80' : 'text-ink-500')}>{p}</p>
                <button onClick={() => onOpenMap()} className={cn('mt-6 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold', on ? 'bg-white text-brand-700' : 'bg-brand-600 text-white')}>Start free <ArrowRight className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= steps ================= */}
      <section className="mx-auto max-w-7xl px-5 py-16">
        <Head eyebrow="How it works" title={<>From sign-up to <span className="text-brand-600">first client</span> in minutes</>} center />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Mail, 'Create your free account', 'Name, phone and email. One minute, no card. Explore the whole map.'],
            [Crosshair, 'Filter the map', 'District, area, category and opportunity signals.'],
            [ShieldCheck, 'Check the proof', 'Every business links to its ads in Meta’s Ad Library.'],
            [PhoneCall, 'Unlock and reach out', 'A plan shows every name, their Facebook Page, phone and email.'],
          ].map(([Icon, h, p], i) => (
            <div key={h} className="relative rounded-[24px] bg-white p-6 pt-8 shadow-card ring-1 ring-ink-200/70">
              <span className="absolute -top-3 left-6 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-bold text-white shadow-glow">Step {i + 1}</span>
              <h3 className="font-display text-[17px] font-bold">{h}</h3>
              <p className="mt-2 text-sm text-ink-500">{p}</p>
              <span className="mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100"><Icon className="h-5 w-5" /></span>
            </div>
          ))}
        </div>
      </section>

      {/* ================= countries ================= */}
      <section id="countries" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-16">
        <Head eyebrow="Countries" title={<>Live in Bangladesh. <span className="text-brand-600">More countries coming.</span></>} sub="Tell us where you want the map next — we'll email you the day it goes live." center />
        <Countries />
      </section>

      {/* ================= final call + footer ================= */}
      <section className="relative isolate mt-10 overflow-hidden text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(80% 60% at 50% 0%, #4F8BFF 0%, #1A56F0 45%, #0E36C9 100%)' }} />
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-50" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 2px, transparent 2px 70px)' }} />
        <div className="mx-auto max-w-4xl px-5 pb-16 pt-24 text-center">
          <div className="mb-8 flex justify-center gap-3">
            {[Megaphone, MapPin, Store, BarChart3, Target].map((Icon, i) => (
              <span key={i} className="flex h-14 w-14 animate-float items-center justify-center rounded-2xl bg-white text-brand-600 shadow-[0_18px_40px_-14px_rgba(5,20,90,0.55)]" style={{ '--r': `${(i - 2) * 6}deg`, animationDelay: `${i * 0.4}s` }}>
                <Icon className="h-6 w-6" />
              </span>
            ))}
          </div>
          <h2 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Ready to find your next client?</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-white/80">{T ? num(T.businesses) : ''} businesses are advertising in Bangladesh right now. Explore the map free — names and contacts come with a plan.</p>
          <EmailCapture onSubmit={onOpenMap} className="mx-auto mt-8 max-w-xl" />
        </div>
        <footer className="border-t border-white/15">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 border-b border-white/15 px-5 py-6 text-center sm:flex-row sm:text-left">
            <img src="/app-qr.svg" alt="QR code: map.specter.monster/app" width="80" height="80" className="h-20 w-20 shrink-0 rounded-xl bg-white p-1.5" loading="lazy" />
            <div className="flex-1">
              <p className="font-display text-lg font-bold">Get the BD Ad Map app</p>
              <p className="text-sm text-white/70">Scan with your phone's camera, or download it straight to your Android phone.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <a href="/download/bd-ad-map.apk" onClick={() => track('app-download', { from: 'footer' })} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-brand-700 transition hover:scale-[1.02]">
                <Download className="h-4 w-4" aria-hidden="true" /> Download for Android
              </a>
              <a href="/app" onClick={(e) => { e.preventDefault(); go('/app'); }} className="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-white ring-1 ring-white/40 transition hover:bg-white/10">How to install</a>
            </div>
          </div>
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 text-sm text-white/70 md:flex-row md:items-center md:justify-between">
            <p className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Data from public ads in the Meta Ad Library. Contacts are never shown on this site.</p>
            <div className="flex flex-wrap items-center gap-5">
              <button onClick={() => setRemove(true)} className="hover:text-white">Remove my business</button>
              <a href="https://specter.monster" className="flex items-center gap-1.5 hover:text-white"><Building2 className="h-4 w-4" /> FB Lead Finder</a>
            </div>
          </div>
        </footer>
      </section>

      {remove && <RemoveModal onClose={() => setRemove(false)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ pieces */

function Nav({ signedIn, onLogin, onLogout, onOpenMap }) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 px-3 pt-4">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <a href="/" className="flex items-center gap-2.5">
          <img src="/favicon.png" alt="" className="h-9 w-9 rounded-[22%] ring-2 ring-white/40" />
          <span className="whitespace-nowrap font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
        </a>
        <nav className="hidden items-center gap-1 rounded-full bg-white/10 p-1 text-sm font-medium ring-1 ring-white/20 backdrop-blur lg:flex">
          {[['#signals', 'Signals'], ['#card', 'For businesses'], ['#districts', 'Districts'], ['#poster', 'Free credits'], ['#app', 'App'], ['#market', 'Market']].map(([h, l]) => (
            <a key={h} href={h} className="rounded-full px-4 py-1.5 text-white/85 transition hover:bg-white/15 hover:text-white">{l}</a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          {signedIn ? (
            <button onClick={onLogout} className="hidden whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-white/85 hover:text-white sm:block">Log out</button>
          ) : (
            <button onClick={onLogin} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-white/90 hover:text-white">Log in</button>
          )}
          <button onClick={onOpenMap} className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-bold text-brand-700 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.35)] transition hover:scale-[1.03]">
            {signedIn ? 'Open the map' : 'Get started'}
          </button>
        </div>
      </div>
    </header>
  );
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
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your work email" aria-label="Your work email" className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-ink-900 placeholder-ink-400 focus:outline-none" />
      <button className="btn-dark shrink-0 !px-5 !py-3 text-sm">Get free access <ArrowUpRight className="h-4 w-4" /></button>
    </form>
  );
}

function Head({ eyebrow, title, sub, center }) {
  return (
    <div className={cn('max-w-3xl', center && 'mx-auto text-center')}>
      <p className="section-eyebrow"><span className="h-1.5 w-1.5 rounded-full bg-brand-600" /> {eyebrow}</p>
      <h2 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] sm:text-[2.6rem]">{title}</h2>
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

function Spark({ weeks }) {
  const all = weeks || [];
  const first = all.findIndex((v) => v > 0);
  const w = first < 0 ? [] : all.slice(first);
  const max = Math.max(1, ...w);
  return (
    <div className="mt-3 flex h-12 items-end gap-1.5" aria-hidden="true">
      {w.map((v, i) => (
        <span key={i} className={cn('flex-1 rounded-t-md', i === w.length - 1 ? 'bg-brand-600' : 'bg-brand-100')} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function BarsCard({ title, rows, total }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="rounded-[26px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
      <p className="font-display text-lg font-bold">{title}</p>
      <ul className="mt-5 space-y-3.5">
        {rows.map(([label, n, color]) => (
          <li key={label}>
            <div className="flex justify-between gap-2 text-sm"><span className="truncate font-medium">{label}</span><span className="shrink-0 tabular-nums text-ink-500">{num(n)} · {pct(n, total)}%</span></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${Math.max(4, (n / max) * 100)}%`, background: color || 'linear-gradient(90deg, #5A90FF, #1A56F0)' }} /></div>
          </li>
        ))}
        {!rows.length && <li className="text-sm text-ink-400">Loading…</li>}
      </ul>
    </div>
  );
}

/** A made-up example of the Advertiser Card (the real one is a picture made for each business). */
function SampleCard() {
  return (
    <div className="relative mx-auto w-full max-w-[520px]">
      <div className="absolute -inset-4 -z-10 rotate-3 rounded-[40px] bg-gradient-to-br from-brand-200 to-brand-400 opacity-60 blur-xl" />
      <div className="overflow-hidden rounded-[32px] p-6 text-white shadow-glow-lg" style={{ background: 'linear-gradient(135deg, #0E36C9, #1A56F0 55%, #4F8BFF)' }}>
        <div className="flex items-center gap-2 text-sm font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-600"><MapPin className="h-4 w-4" /></span> BD Live Ad Map</div>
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
          <p className="mt-4 inline-flex rounded-full bg-gradient-to-r from-brand-600 to-brand-400 px-4 py-2 text-sm font-bold text-white">Top 4% advertiser in Bangladesh</p>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-white/80"><span>map.specter.monster</span><span className="flex items-center gap-1"><Bell className="h-3.5 w-3.5" /> Share on Facebook · Instagram · WhatsApp</span></div>
      </div>
    </div>
  );
}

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
    <div className="mt-10">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {COUNTRIES.map(([code, name, live]) => (
          <button
            key={code}
            disabled={live || done[name]}
            onClick={() => setOpen(name)}
            className={cn('flex items-center gap-3 rounded-2xl p-3.5 text-left transition', live ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-glow' : 'bg-white shadow-card ring-1 ring-ink-200/70 hover:ring-brand-300', open === name && 'ring-2 ring-brand-500')}
          >
            {/* the flag as a picture (flag emoji don't show on Windows) */}
            <span className={cn('relative flex h-10 w-14 shrink-0 overflow-hidden rounded-lg shadow-sm ring-1', live ? 'ring-white/60' : 'ring-ink-200')}>
              <img src={`/flags/${code.toLowerCase()}.svg`} alt={`${name} flag`} width="56" height="40" loading="lazy" className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className={cn('block text-xs', live ? 'text-white/80' : 'text-ink-400')}>{live ? 'Live now' : done[name] ? 'You’re on the list ✓' : 'Coming soon · notify me'}</span>
            </span>
          </button>
        ))}
      </div>
      {open && (
        <form onSubmit={send} className="mx-auto mt-6 flex max-w-lg animate-fade-up items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-card ring-1 ring-ink-200">
          <Mail className="h-4 w-4 shrink-0 text-ink-400" />
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={`Email me when ${open} goes live`} aria-label="Your email" className="min-w-0 flex-1 bg-transparent py-2 text-[15px] focus:outline-none" />
          <button className="btn-primary shrink-0 !px-5 !py-3 text-sm">Notify me</button>
        </form>
      )}
      {err && <p className="mt-3 text-center text-sm text-rose-600">{err}</p>}
    </div>
  );
}
