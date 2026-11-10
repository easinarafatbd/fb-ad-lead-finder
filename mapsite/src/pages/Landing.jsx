// The landing page: a live hexagon map of Bangladesh and the numbers behind it, for agencies and freelancers looking
// for clients who already spend on Facebook ads. Names and contacts are locked — free access opens the map.
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Building2, Crosshair, Eye, Lock, MapPin, Phone, Search, ShieldCheck, Sparkles, Target, TrendingUp, Trophy, Users,
} from 'lucide-react';
import HexMap from '../components/HexMap';
import RemoveModal from '../components/RemoveModal';
import { ago, api, categoryColors, cn, compact, num, pct } from '../lib/util';

// placeholder names for the locked preview cards — made up, and blurred anyway
const FAKE = ['Rupkotha Fashion House', 'Dhaka Kitchen Express', 'Glow Beauty Studio', 'Smart Gadget Point', 'Nogor Furniture Mart', 'Shikkha Coaching Center'];
const PILL = ['from-[#7F63FB] to-[#6A47F0]', 'from-[#8E72FA] to-[#7656F2]', 'from-[#9B7CFF] to-[#8361F7]', 'from-[#FF8A65] to-[#F97352]', 'from-[#FF9C6E] to-[#FB8256]', 'from-[#FBBF24] to-[#F5A524]', 'from-[#FCC63A] to-[#F7B32B]', 'from-[#34D399] to-[#10B981]'];

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= 1024);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 1024);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return wide;
}

export default function Landing({ me, onOpenMap, onLogin, onLogout }) {
  const [t, setT] = useState(null);
  const [remove, setRemove] = useState(false);
  const [district, setDistrict] = useState(null);
  const wide = useWide();

  useEffect(() => {
    api('/map/teaser').then(setT).catch(() => {});
  }, []);
  const top = useMemo(() => (t ? t.districts.map((d, i) => ({ ...d, i })).sort((a, b) => b.pages - a.pages) : []), [t]);
  const cats = t?.categories?.filter((c) => c.name !== 'Other').slice(0, 12) || [];
  const colors = useMemo(() => categoryColors(t?.categories?.length || 2), [t]);
  const signedIn = me && me.user;
  const T = t?.totals;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F7F6FF] text-[#18162A]">
      {/* ---------- top bar */}
      <header className="fixed inset-x-0 top-0 z-30 px-3 pt-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-2xl px-3 py-2 glass sm:px-4">
          <a href="/" className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" className="h-8 w-8 rounded-[22%]" />
            <span className="whitespace-nowrap font-display text-[14px] font-extrabold tracking-tight sm:text-[15px]">BD Live Ad Map</span>
            <span className="hidden items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 ring-1 ring-rose-100 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" /> Live
            </span>
          </a>
          <nav className="hidden items-center gap-7 text-sm font-medium text-[#6E6A88] md:flex">
            <a href="#districts" className="hover:text-[#18162A]">Districts</a>
            <a href="#categories" className="hover:text-[#18162A]">Categories</a>
            <a href="#agencies" className="hover:text-[#18162A]">For agencies</a>
          </nav>
          <div className="flex items-center gap-1.5">
            {signedIn ? (
              <button onClick={onLogout} className="hidden rounded-full px-3 py-2 text-sm font-semibold text-[#6E6A88] hover:text-[#18162A] sm:block">Log out</button>
            ) : (
              <button onClick={onLogin} className="whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-semibold text-[#3D3A54] hover:text-brand-700">Log in</button>
            )}
            <button onClick={onOpenMap} className="btn-primary whitespace-nowrap !px-4 !py-2 text-sm">
              {signedIn ? 'Open the map' : <><span className="sm:hidden">Free access</span><span className="hidden sm:inline">Get free access</span></>} <ArrowRight className="hidden h-4 w-4 sm:block" />
            </button>
          </div>
        </div>
      </header>

      {/* ---------- hero */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={{ background: 'radial-gradient(60% 70% at 72% 45%, #E4DDFF 0%, rgba(228,221,255,0) 70%), radial-gradient(40% 50% at 10% 10%, #EFEAFF 0%, rgba(239,234,255,0) 70%)' }} />
        <div className="mx-auto grid max-w-7xl px-5 pt-28 lg:min-h-[760px] lg:grid-cols-[minmax(0,500px)_1fr] lg:pt-32">
          <div className="relative z-10">
            <p className="inline-flex animate-fade-up items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#3D3A54] shadow-sm ring-1 ring-[#E4E2EF]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live · updated every 15 minutes
            </p>
            <h1 className="mt-6 animate-fade-up font-display text-[2.5rem] font-extrabold leading-[1.08] tracking-[-0.03em] [animation-delay:60ms] sm:text-[3.4rem]">
              Every business advertising on Facebook in Bangladesh, <span className="grad-text">on one live map.</span>
            </h1>
            <p className="mt-5 max-w-[460px] animate-fade-up text-[17px] leading-relaxed text-[#524E6B] [animation-delay:120ms]">
              See who is spending on ads, where they are and what they sell — district by district. Built for agencies, freelancers and marketers who want clients that already pay for growth.
            </p>

            <div className="mt-8 animate-fade-up [animation-delay:180ms]">
              <p className="text-[13px] font-semibold text-[#6E6A88]">Advertisers on the map</p>
              <p className="font-display text-[3.4rem] font-semibold leading-none tracking-[-0.03em] text-[#2A2550] tabular-nums sm:text-[4rem]">{T ? num(T.businesses) : '—'}</p>
            </div>
            <div className="mt-6 flex animate-fade-up flex-wrap gap-8 [animation-delay:240ms]">
              <RingStat value={T ? pct(T.active, T.businesses) : 0} color="#6A47F0" big={T ? num(T.active) : '—'} label="Running ads now" />
              <RingStat value={T ? pct(T.reachable, T.businesses) : 0} color="#10B981" big={T ? num(T.reachable) : '—'} label="Reachable (phone / email)" />
            </div>
            <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-3 [animation-delay:300ms]">
              <button onClick={onOpenMap} className="btn-primary px-7 py-4 text-base">
                Get free access <ArrowRight className="h-5 w-5" />
              </button>
              <a href="#agencies" className="btn-ghost">How agencies use it</a>
            </div>
          </div>

          {/* the map */}
          <div className="relative -mx-5 mt-6 h-[440px] lg:absolute lg:inset-y-0 lg:left-[36%] lg:right-0 lg:mx-0 lg:mt-0 lg:h-auto">
            {t && <HexMap teaser={t} wide={wide} />}
          </div>
        </div>

        {/* weekly trend strip */}
        <div className="relative z-10 mx-auto max-w-7xl px-5 pb-16 pt-6 lg:-mt-24">
          <TrendStrip t={t} />
        </div>
      </section>

      {/* ---------- districts */}
      <section id="districts" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20">
        <SectionHead icon={Trophy} eyebrow="Districts" title="Where businesses advertise the most" sub="Ranked by the number of businesses running Facebook ads — with how many started this week." />
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_-14px_rgba(76,52,200,0.25)] ring-1 ring-[#E4E2EF] sm:p-8">
            <p className="mb-5 text-sm font-semibold text-[#6E6A88]">Most active districts</p>
            <ol className="space-y-3">
              {top.slice(0, 8).map((d, n) => (
                <li key={d.en}>
                  <button onClick={() => setDistrict(d)} className="group flex w-full items-center gap-4 text-left">
                    <span
                      className={cn('flex h-11 items-center justify-between rounded-2xl bg-gradient-to-r px-4 text-[15px] font-semibold text-white shadow-sm transition group-hover:brightness-110', PILL[n % PILL.length])}
                      style={{ width: `${Math.max(34, (Math.log1p(d.pages) / Math.log1p(top[0]?.pages || 1)) * 74)}%` }}
                    >
                      <span className="truncate">{d.en}</span>
                      <Building2 className="ml-2 h-4 w-4 shrink-0 opacity-80" />
                    </span>
                    <span className="shrink-0">
                      <span className="block font-display text-[15px] font-bold tabular-nums">{num(d.pages)}</span>
                      <span className="block text-[11px] text-[#9C98B3]">{d.new7 ? `+${num(d.new7)} this week` : 'businesses'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_-14px_rgba(76,52,200,0.25)] ring-1 ring-[#E4E2EF] sm:p-8">
            <label htmlFor="pick-district" className="text-sm font-semibold text-[#6E6A88]">Explore any of the 64 districts</label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9C98B3]" />
              <select id="pick-district" value={district?.en || ''} onChange={(e) => setDistrict(top.find((d) => d.en === e.target.value) || null)} className="field cursor-pointer appearance-none pl-11">
                <option value="">Choose a district…</option>
                {[...top].sort((a, b) => a.en.localeCompare(b.en)).map((d) => (
                  <option key={d.en} value={d.en}>{d.en}</option>
                ))}
              </select>
            </div>
            {(district || top[0]) && <DistrictCard d={district || top[0]} total={T?.businesses} onOpenMap={onOpenMap} />}
          </div>
        </div>
      </section>

      {/* ---------- categories */}
      <section id="categories" className="scroll-mt-24 bg-white/60 py-20">
        <div className="mx-auto max-w-7xl px-5">
          <SectionHead icon={Sparkles} eyebrow="Categories" title="What they are selling" sub="The Facebook categories with the most advertisers right now." />
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cats.map((c) => {
              const i = t.categories.indexOf(c);
              return (
                <div key={c.name} className="rounded-2xl bg-white p-4 ring-1 ring-[#E4E2EF] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-16px_rgba(76,52,200,0.35)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[i] }} />
                      <span className="truncate text-sm font-semibold">{c.name}</span>
                    </span>
                    <span className="text-xs text-[#9C98B3]">{pct(c.pages, T?.businesses)}%</span>
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums">{num(c.pages)}</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F0EFF7]">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(4, (c.pages / (cats[0]?.pages || 1)) * 100)}%`, background: colors[i] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- locked preview */}
      <section className="mx-auto max-w-7xl px-5 py-20">
        <SectionHead icon={Eye} eyebrow="Inside the map" title="Every advertiser, by name and area" sub="Free access shows names, areas, ad counts and how long they have been advertising. Full contacts are in FB Lead Finder." />
        <div className="relative mt-10">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(t?.feed || []).slice(0, 6).map((f, i) => (
              <article key={i} className="rounded-3xl bg-white p-5 ring-1 ring-[#E4E2EF]">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 shrink-0 rounded-2xl bg-gradient-to-br from-brand-300 to-fuchsia-400" />
                  <div className="min-w-0">
                    <p className="select-none truncate font-semibold blur-[6px]" aria-hidden="true">{FAKE[i]}</p>
                    <p className="text-sm text-[#6E6A88]">{f.cat}</p>
                  </div>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-sm text-[#524E6B]"><MapPin className="h-4 w-4 text-brand-600" /> {f.place}</p>
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#F7F7FB] px-3.5 py-2.5 text-sm">
                  <span className="flex items-center gap-2 text-[#6E6A88]"><Phone className="h-4 w-4" /> <span className="select-none blur-[4px]">+880 17•• ••• •••</span></span>
                  <Lock className="h-4 w-4 text-[#9C98B3]" />
                </div>
                <p className="mt-3 text-xs text-[#9C98B3]">{num(f.ads)} ads · found {ago(f.at)}</p>
              </article>
            ))}
          </div>
          <div className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-[#F7F6FF] via-[#F7F6FF]/40 to-transparent pb-6">
            <button onClick={onOpenMap} className="btn-primary px-7 py-4 text-base"><Lock className="h-5 w-5" /> Unlock the names — free</button>
          </div>
        </div>
      </section>

      {/* ---------- for agencies */}
      <section id="agencies" className="scroll-mt-24 bg-white/60 py-20">
        <div className="mx-auto max-w-7xl px-5">
          <SectionHead icon={Target} eyebrow="For agencies & freelancers" title="Your next clients are already spending on ads" sub="A business that pays for Facebook ads has a budget, a product and a reason to grow. Find them before your competitors do." />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              [Crosshair, 'Target by district & category', 'Restaurants in Sylhet, clothing brands in Narayanganj, clinics in Chittagong — filter the map to exactly the clients you serve.'],
              [TrendingUp, 'Pitch with proof', 'Know how many ads they run and since when. Open the conversation with what they are already doing — not a cold guess.'],
              [Users, 'Fill your pipeline every week', `Around ${T ? compact(T.newThisWeek) : '—'} new advertisers appear every week. Be the first to reach them.`],
            ].map(([Icon, h, p]) => (
              <div key={h} className="rounded-3xl bg-white p-7 ring-1 ring-[#E4E2EF]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100"><Icon className="h-6 w-6" /></span>
                <h3 className="mt-5 font-display text-lg font-bold">{h}</h3>
                <p className="mt-2 leading-relaxed text-[#6E6A88]">{p}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              ['1', 'Create a free account', 'Name, phone and email — one minute.'],
              ['2', 'Explore the map', 'Every advertiser by district, area and category.'],
              ['3', 'Reach out', 'Get phone numbers and emails in FB Lead Finder with the same login.'],
            ].map(([n, h, p]) => (
              <div key={n} className="relative pl-14">
                <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-b from-brand-500 to-brand-600 font-display font-bold text-white shadow-glow">{n}</span>
                <h3 className="font-semibold">{h}</h3>
                <p className="mt-1 text-[#6E6A88]">{p}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- final call */}
      <section className="px-5 py-20">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[36px] bg-gradient-to-br from-[#6A47F0] via-[#7C4DEB] to-[#B23BD9] px-6 py-16 text-center text-white shadow-glow-lg sm:px-12">
          <div aria-hidden="true" className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10" />
          <div aria-hidden="true" className="absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-white/10" />
          <h2 className="relative font-display text-3xl font-extrabold tracking-tight sm:text-5xl">See who is advertising near you</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/85">{T ? num(T.businesses) : ''} businesses are on the map right now. Free access while we launch.</p>
          <button onClick={onOpenMap} className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-lg font-bold text-brand-700 shadow-xl transition hover:scale-[1.02]">
            Open the map <ArrowRight className="h-5 w-5" />
          </button>
          <p className="relative mt-5 flex items-center justify-center gap-2 text-sm text-white/75"><BadgeCheck className="h-4 w-4" /> No card needed</p>
        </div>
      </section>

      <footer className="border-t border-[#E4E2EF] px-5 py-10 text-sm text-[#9C98B3]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Data from public ads in the Meta Ad Library. Phone numbers and emails are never shown on this site.</p>
          <div className="flex flex-wrap items-center gap-5">
            <button onClick={() => setRemove(true)} className="hover:text-[#18162A]">Remove my business</button>
            <a href="https://specter.monster" className="flex items-center gap-1.5 hover:text-[#18162A]"><Building2 className="h-4 w-4" /> FB Lead Finder</a>
          </div>
        </div>
      </footer>

      {remove && <RemoveModal onClose={() => setRemove(false)} />}
    </div>
  );
}

function SectionHead({ icon: Icon, eyebrow, title, sub }) {
  return (
    <div className="max-w-2xl">
      <p className="section-eyebrow"><Icon className="h-3.5 w-3.5" /> {eyebrow}</p>
      <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-[17px] leading-relaxed text-[#6E6A88]">{sub}</p>}
    </div>
  );
}

/** A ring with a percentage inside, and the number beside it (like a dashboard KPI). */
function RingStat({ value, color, big, label }) {
  const C = 2 * Math.PI * 26;
  return (
    <div className="flex items-center gap-3.5">
      <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="none" stroke="#E9E6F5" strokeWidth="5" />
        <circle cx="32" cy="32" r="26" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - value / 100)} style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(0.22,1,0.36,1)' }} />
        <text x="32" y="36.5" textAnchor="middle" transform="rotate(90 32 32)" className="fill-[#18162A] font-display text-[13px] font-bold">{value}%</text>
      </svg>
      <div>
        <p className="font-display text-lg font-bold tabular-nums">{big}</p>
        <p className="text-[13px] text-[#6E6A88]">{label}</p>
      </div>
    </div>
  );
}

function TrendStrip({ t }) {
  // start at the first week that has data (the platform is younger than the 26 weeks the server sends)
  const all = t?.weeks || new Array(12).fill(0);
  const first = all.findIndex((v) => v > 0);
  const w = first < 0 ? all : all.slice(Math.min(first, all.length - 4));
  const max = Math.max(1, ...w);
  const total = w.reduce((a, b) => a + b, 0);
  return (
    <div className="rounded-[24px] bg-white/90 p-5 shadow-[0_14px_40px_-18px_rgba(76,52,200,0.35)] ring-1 ring-[#E4E2EF] backdrop-blur sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
        <div className="shrink-0 sm:w-56">
          <p className="text-[13px] font-semibold text-[#6E6A88]">New advertisers per week</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">{t ? `+${num(t.totals.newThisWeek)}` : '—'}</p>
          <p className="text-xs text-[#9C98B3]">this week · {t ? num(total) : '—'} in {w.length} weeks</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex h-20 items-end gap-2" role="img" aria-label={`New advertisers in each of the last ${w.length} weeks`}>
            {w.map((v, i) => (
              <div
                key={i}
                title={`${num(v)} new advertisers`}
                className={cn('max-w-[64px] flex-1 rounded-t-[6px] transition-all duration-700', i === w.length - 1 ? 'bg-gradient-to-t from-[#E0336E] to-[#F472B6]' : 'bg-[#DCD4FF]')}
                style={{ height: `${Math.max(4, (v / max) * 100)}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex h-1 overflow-hidden rounded-full">
            <span className="w-[30%] bg-[#F5A524]" />
            <span className="w-[55%] bg-[#E0336E]" />
            <span className="flex-1 bg-[#6A47F0]" />
          </div>
        </div>
      </div>
    </div>
  );
}

function DistrictCard({ d, total, onOpenMap }) {
  return (
    <div className="mt-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-display text-2xl font-extrabold">{d.en}</p>
          <p className="text-sm text-[#9C98B3]">{pct(d.pages, total)}% of all advertisers</p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl font-extrabold tabular-nums grad-text">{num(d.pages)}</p>
          <p className="text-xs text-[#9C98B3]">{d.new7 ? `+${num(d.new7)} this week` : 'businesses'}</p>
        </div>
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.12em] text-[#9C98B3]">Top categories</p>
      <ul className="mt-2 space-y-2">
        {(d.top || []).map(([c, n]) => (
          <li key={c} className="flex items-center justify-between rounded-xl bg-[#F7F7FB] px-3.5 py-2.5 text-sm">
            <span className="font-medium">{c}</span>
            <span className="tabular-nums text-[#6E6A88]">{num(n)}</span>
          </li>
        ))}
        {!d.top?.length && <li className="text-sm text-[#9C98B3]">No advertisers yet</li>}
      </ul>
      <button onClick={onOpenMap} className="btn-primary mt-6 w-full">
        See every advertiser in {d.en} <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}
