// The landing page: a live 3D map of Bangladesh and the numbers behind it. Names and contacts are locked —
// signing up (free) opens the map.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, BarChart3, Briefcase, Building2, Eye, Lock, MapPin, Megaphone, Phone, Radio, Search, ShieldCheck, Sparkles, Store, TrendingUp, X,
} from 'lucide-react';
import HeroMap from '../components/HeroMap';
import RemoveModal from '../components/RemoveModal';
import { api, bn, bnAgo, bnShort, catBn, cn } from '../lib/util';

// placeholder names for the locked preview cards — made up, and blurred anyway
const FAKE = ['Rupkotha Fashion House', 'Dhaka Kitchen Express', 'Glow Beauty Studio', 'Smart Gadget Point', 'Nogor Furniture Mart', 'Shikkha Coaching Center'];

export default function Landing({ me, onOpenMap, onLogin, onLogout }) {
  const [t, setT] = useState(null);
  const [feed, setFeed] = useState([]);
  const [remove, setRemove] = useState(false);
  const [district, setDistrict] = useState(null);
  const subs = useRef(new Set());

  useEffect(() => {
    api('/map/teaser').then(setT).catch(() => {});
  }, []);

  // the live feed: the newest ads, one every few seconds (and a pulse on the map where it is)
  useEffect(() => {
    if (!t?.feed?.length) return;
    let i = 0;
    setFeed(t.feed.slice(0, 3));
    const id = setInterval(() => {
      const item = t.feed[(3 + i++) % t.feed.length];
      setFeed((f) => [{ ...item, key: `${item.at}-${i}` }, ...f].slice(0, 3));
      subs.current.forEach((fn) => fn(item));
    }, 3600);
    return () => clearInterval(id);
  }, [t]);
  const onPulse = useCallback((fn) => {
    subs.current.add(fn);
    return () => subs.current.delete(fn);
  }, []);

  const top = useMemo(() => (t ? [...t.districts].map((d, i) => ({ ...d, i })).sort((a, b) => b.pages - a.pages) : []), [t]);
  const cats = t?.categories?.filter((c) => c.name !== 'Other').slice(0, 14) || [];
  const signedIn = me && me.user;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F7F6FF] font-bn">
      {/* ---------- top bar */}
      <header className="fixed inset-x-0 top-0 z-30">
        <div className="mx-auto mt-3 flex max-w-6xl items-center justify-between gap-3 rounded-full px-3 py-2 glass sm:px-4" style={{ width: 'calc(100% - 24px)' }}>
          <a href="/" className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" className="h-8 w-8 rounded-[22%]" />
            <span className="font-display text-[15px] font-extrabold tracking-tight">
              BD Live Ad Map <span className="ml-1 hidden rounded-full bg-rose-500 px-1.5 text-white py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider sm:inline">Live</span>
            </span>
          </a>
          <nav className="hidden items-center gap-6 text-sm font-medium text-[#524E6B] md:flex">
            <a href="#districts" className="hover:text-[#18162A]">জেলা</a>
            <a href="#categories" className="hover:text-[#18162A]">ক্যাটাগরি</a>
            <a href="#how" className="hover:text-[#18162A]">কীভাবে কাজ করে</a>
          </nav>
          <div className="flex items-center gap-2">
            {signedIn ? (
              <button onClick={onLogout} className="hidden rounded-full px-3 py-2 text-sm font-semibold text-[#524E6B] hover:text-[#18162A] sm:block">লগআউট</button>
            ) : (
              <button onClick={onLogin} className="rounded-full px-3 py-2 text-sm font-semibold text-[#3D3A54] hover:text-[#18162A]">লগইন</button>
            )}
            <button onClick={onOpenMap} className="btn-primary !px-4 !py-2 text-sm">
              {signedIn ? 'ম্যাপ খুলুন' : 'ফ্রি সাইন আপ'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ---------- hero: the live map */}
      <section className="relative isolate flex min-h-[100svh] items-center overflow-hidden">
        {t && <HeroMap teaser={t} onPulse={onPulse} />}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F7F6FF] via-[#F7F6FF]/60 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#F7F6FF] to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#F7F6FF]/90 to-transparent" />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-24 pt-32">
          <div className="max-w-2xl">
            <p className="inline-flex animate-fade-up items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              লাইভ · প্রতি ১৫ মিনিটে আপডেট হয়
            </p>
            <h1 className="mt-6 animate-fade-up text-[2.6rem] font-bold leading-[1.12] tracking-tight [animation-delay:80ms] sm:text-6xl lg:text-[4.1rem]">
              এই মুহূর্তে <span className="grad-text">{t ? bn(t.totals.businesses) : '—'}টি</span> ব্যবসা Facebook-এ বিজ্ঞাপন দিচ্ছে
            </h1>
            <p className="mt-6 max-w-xl animate-fade-up text-lg leading-relaxed text-[#524E6B] [animation-delay:160ms]">
              কে, কোথায়, কী বিক্রি করছে — বাংলাদেশের প্রথম লাইভ বিজ্ঞাপন ম্যাপ। আপনার এলাকায় কারা অ্যাড দিচ্ছে, এক ক্লিকে দেখুন।
            </p>
            <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-3 [animation-delay:240ms]">
              <button onClick={onOpenMap} className="btn-primary px-7 py-4 text-lg">
                ফ্রি তে ম্যাপ খুলুন <ArrowRight className="h-5 w-5" />
              </button>
              <a href="#how" className="btn-ghost">কীভাবে কাজ করে</a>
            </div>
            <dl className="mt-12 grid max-w-xl animate-fade-up grid-cols-2 gap-3 [animation-delay:320ms] sm:grid-cols-4">
              {[
                ['ব্যবসা', t?.totals.businesses],
                ['বিজ্ঞাপন', t?.totals.ads],
                ['জেলা', t?.totals.districts],
                ['এখন চলছে', t?.totals.active],
              ].map(([l, v]) => (
                <div key={l} className="rounded-2xl px-4 py-3 glass">
                  <dt className="text-xs text-[#6E6A88]">{l}</dt>
                  <dd className="whitespace-nowrap font-display text-lg font-extrabold tabular-nums">{v != null ? bnShort(v) : '—'}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* the live feed */}
          <div className="absolute bottom-10 right-5 hidden w-[330px] animate-fade-up [animation-delay:400ms] xl:block">
            <div className="rounded-[28px] bg-white/85 shadow-[0_20px_50px_-20px_rgba(76,52,200,0.35)] p-3.5 ring-1 ring-inset ring-[#E4E2EF] backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Radio className="h-4 w-4 text-rose-400" /> নতুন বিজ্ঞাপন
                </p>
                <span className="text-xs text-[#9C98B3]">লাইভ ফিড</span>
              </div>
              <ul className="space-y-2.5">
                {feed.map((f, n) => (
                  <li key={f.key || f.at + n} className={cn('rounded-2xl bg-white p-3.5 ring-1 ring-inset ring-[#E4E2EF]', n === 0 && 'animate-fade-up')}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="select-none truncate text-[15px] font-semibold blur-[5px]" aria-hidden="true">{FAKE[n % FAKE.length]}</span>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#9C98B3]" aria-label="নাম লক করা" />
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#6E6A88]">
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-brand-700">{catBn(f.cat)}</span>
                      <MapPin className="h-3 w-3" /> {f.place}
                    </p>
                    <p className="mt-1 text-xs text-[#9C98B3]">{bnAgo(f.at)} · {bn(f.ads)}টি বিজ্ঞাপন</p>
                  </li>
                ))}
                {!feed.length && [0, 1, 2].map((i) => <li key={i} className="h-[86px] animate-pulse rounded-2xl bg-white/5" />)}
              </ul>
              <button onClick={onOpenMap} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-50 py-3 text-sm font-semibold text-[#3D3A54] transition hover:bg-brand-100">
                <Eye className="h-4 w-4" /> নাম ও বিস্তারিত দেখুন
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- categories marquee */}
      {cats.length > 0 && (
        <div className="relative border-y border-[#E4E2EF] bg-white/60 py-4" aria-label="ক্যাটাগরি">
          <div className="flex w-max animate-marquee gap-3 pr-3">
            {[...cats, ...cats].map((c, i) => (
              <span key={i} className="flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm glass">
                <span className="font-semibold">{catBn(c.name)}</span>
                <span className="text-[#9C98B3]">{bnShort(c.pages)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ---------- districts */}
      <section id="districts" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
        <div className="grid gap-12 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="section-eyebrow"><TrendingUp className="h-3.5 w-3.5" /> জেলা র‍্যাঙ্কিং</p>
            <h2 className="text-3xl font-bold leading-tight sm:text-4xl">কোন জেলায় সবচেয়ে বেশি ব্যবসা বিজ্ঞাপন দিচ্ছে?</h2>
            <ol className="mt-8 space-y-2.5">
              {top.slice(0, 10).map((d, n) => (
                <li key={d.en}>
                  <button onClick={() => setDistrict(d)} className="group w-full rounded-2xl px-4 py-3 text-left transition hover:bg-[#F7F7FB]">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex items-baseline gap-3">
                        <span className="w-6 text-right font-display text-sm font-bold text-[#9C98B3]">{bn(n + 1)}</span>
                        <span className="text-lg font-semibold">{d.bn}</span>
                        <span className="text-sm text-[#9C98B3]">{d.en}</span>
                      </span>
                      <span className="font-display text-lg font-bold tabular-nums">{bn(d.pages)}</span>
                    </div>
                    <div className="ml-9 mt-2 h-2 overflow-hidden rounded-full bg-[#F0EFF7]">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand-500 via-fuchsia-400 to-amber-300" style={{ width: `${Math.max(3, (Math.log1p(d.pages) / Math.log1p(top[0]?.pages || 1)) * 100)}%` }} />
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="lg:pt-14">
            <div className="sticky top-28 rounded-[28px] p-6 glass">
              <label className="text-sm font-semibold text-[#524E6B]" htmlFor="pick-district">আপনার জেলা বেছে নিন</label>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9C98B3]" />
                <select
                  id="pick-district"
                  value={district?.en || ''}
                  onChange={(e) => setDistrict(top.find((d) => d.en === e.target.value) || null)}
                  className="field cursor-pointer appearance-none pl-11"
                >
                  <option value="" className="bg-white">৬৪ জেলা থেকে একটি…</option>
                  {[...top].sort((a, b) => a.en.localeCompare(b.en)).map((d) => (
                    <option key={d.en} value={d.en} className="bg-white">{d.bn} — {d.en}</option>
                  ))}
                </select>
              </div>
              {(district || top[0]) && <DistrictCard d={district || top[0]} onOpenMap={onOpenMap} />}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- locked preview */}
      <section id="categories" className="relative scroll-mt-24 border-y border-[#E4E2EF] bg-white/50 py-24">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <p className="section-eyebrow"><Store className="h-3.5 w-3.5" /> কারা বিজ্ঞাপন দিচ্ছে</p>
            <h2 className="text-3xl font-bold leading-tight sm:text-4xl">প্রতিটি ব্যবসার নাম, এলাকা আর কতদিন ধরে বিজ্ঞাপন চলছে</h2>
            <p className="mt-4 text-[#6E6A88]">ফ্রি অ্যাকাউন্ট খুললেই ম্যাপে সব নাম দেখতে পাবেন। যোগাযোগের তথ্য FB Lead Finder-এ।</p>
          </div>
          <div className="relative mt-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(t?.feed || []).slice(0, 6).map((f, i) => (
                <article key={i} className="rounded-3xl bg-white p-5 ring-1 ring-inset ring-[#E4E2EF]">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 shrink-0 rounded-2xl bg-gradient-to-br from-brand-400 to-fuchsia-500 opacity-80" />
                    <div className="min-w-0">
                      <p className="select-none truncate font-semibold blur-[6px]" aria-hidden="true">{FAKE[i]}</p>
                      <p className="text-sm text-[#6E6A88]">{catBn(f.cat)}</p>
                    </div>
                  </div>
                  <p className="mt-4 flex items-center gap-1.5 text-sm text-[#524E6B]"><MapPin className="h-4 w-4 text-brand-600" /> {f.place}</p>
                  <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#F7F7FB] px-3.5 py-2.5 text-sm">
                    <span className="flex items-center gap-2 text-[#6E6A88]"><Phone className="h-4 w-4" /> <span className="select-none blur-[4px]">+880 17•• ••• •••</span></span>
                    <Lock className="h-4 w-4 text-[#9C98B3]" />
                  </div>
                  <p className="mt-3 text-xs text-[#9C98B3]">{bn(f.ads)}টি বিজ্ঞাপন · {bnAgo(f.at)}</p>
                </article>
              ))}
            </div>
            <div className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-[#F7F6FF] via-[#F7F6FF]/50 to-transparent pb-6">
              <button onClick={onOpenMap} className="btn-primary px-7 py-4 text-lg">
                <Lock className="h-5 w-5" /> ফ্রি সাইন আপ করে নাম দেখুন
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- who it is for + how */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
        <p className="section-eyebrow"><Sparkles className="h-3.5 w-3.5" /> কাদের জন্য</p>
        <h2 className="max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">যারা ব্যবসা খোঁজেন, বিক্রি করেন বা বাজার বোঝেন</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            [Megaphone, 'মার্কেটার ও এজেন্সি', 'যারা ইতিমধ্যে বিজ্ঞাপনে টাকা খরচ করছে — তারাই আপনার সেরা সম্ভাব্য ক্লায়েন্ট। এলাকা ধরে খুঁজুন।'],
            [Briefcase, 'সাপ্লায়ার ও হোলসেলার', 'কোন এলাকায় কোন পণ্যের দোকান বাড়ছে দেখুন, আর সঠিক দোকানে আপনার পণ্য নিয়ে যান।'],
            [BarChart3, 'উদ্যোক্তা', 'আপনার এলাকায় প্রতিযোগীরা কতদিন ধরে, কতগুলো বিজ্ঞাপন চালাচ্ছে — নিজের চোখে দেখুন।'],
          ].map(([Icon, h, p]) => (
            <div key={h} className="rounded-3xl p-6 glass">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Icon className="h-6 w-6" /></span>
              <h3 className="mt-5 text-xl font-semibold">{h}</h3>
              <p className="mt-2 leading-relaxed text-[#6E6A88]">{p}</p>
            </div>
          ))}
        </div>

        <div className="mt-20 grid gap-6 md:grid-cols-3">
          {[
            ['১', 'ফ্রি অ্যাকাউন্ট খুলুন', 'নাম, মোবাইল আর ইমেইল দিন — ১ মিনিট।'],
            ['২', 'ম্যাপে ঘুরে দেখুন', 'জেলা, এলাকা আর ক্যাটাগরি ধরে সব বিজ্ঞাপনদাতা।'],
            ['৩', 'যোগাযোগ করুন', 'নম্বর ও ইমেইল পেতে একই অ্যাকাউন্টে FB Lead Finder খুলুন।'],
          ].map(([n, h, p]) => (
            <div key={n} className="relative pl-14">
              <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-b from-brand-400 to-brand-600 font-display font-bold shadow-glow">{n}</span>
              <h3 className="text-lg font-semibold">{h}</h3>
              <p className="mt-1 text-[#6E6A88]">{p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- final call */}
      <section className="px-5 pb-24">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-gradient-to-br from-brand-600 via-violet-600 to-fuchsia-600 px-6 py-16 text-center shadow-glow-lg sm:px-12">
          <div aria-hidden="true" className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10" />
          <div aria-hidden="true" className="absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-white/10" />
          <h2 className="relative text-3xl font-bold leading-tight text-white sm:text-5xl">আপনার এলাকায় কারা বিজ্ঞাপন দিচ্ছে?</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/85">{t ? bn(t.totals.businesses) : ''}টি ব্যবসা ম্যাপে অপেক্ষা করছে। এখনই দেখুন — সম্পূর্ণ ফ্রি।</p>
          <button onClick={onOpenMap} className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-lg font-bold text-brand-700 shadow-xl transition hover:scale-[1.02]">
            ম্যাপ খুলুন <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </section>

      <footer className="border-t border-[#E4E2EF] px-5 py-10 text-sm text-[#9C98B3]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> তথ্য Meta Ad Library-র পাবলিক বিজ্ঞাপন থেকে। ফোন ও ইমেইল কখনো এই সাইটে প্রকাশ করা হয় না।</p>
          <div className="flex flex-wrap items-center gap-5">
            <button onClick={() => setRemove(true)} className="hover:text-[#18162A]">আমার ব্যবসা সরাতে চাই</button>
            <a href="https://specter.monster" className="flex items-center gap-1.5 hover:text-[#18162A]"><Building2 className="h-4 w-4" /> FB Lead Finder</a>
          </div>
        </div>
      </footer>

      {remove && <RemoveModal onClose={() => setRemove(false)} />}
    </div>
  );
}

function DistrictCard({ d, onOpenMap }) {
  return (
    <div className="mt-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-2xl font-bold">{d.bn}</p>
          <p className="text-sm text-[#9C98B3]">{d.en} জেলা</p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl font-extrabold tabular-nums grad-text">{bn(d.pages)}</p>
          <p className="text-xs text-[#9C98B3]">ব্যবসা বিজ্ঞাপন দিচ্ছে</p>
        </div>
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-[#9C98B3]">সবচেয়ে বেশি</p>
      <ul className="mt-2 space-y-2">
        {(d.top || []).map(([c, n]) => (
          <li key={c} className="flex items-center justify-between rounded-xl bg-[#F7F7FB] px-3.5 py-2.5 text-sm">
            <span>{catBn(c)}</span>
            <span className="tabular-nums text-[#6E6A88]">{bn(n)}</span>
          </li>
        ))}
        {!d.top?.length && <li className="text-sm text-[#9C98B3]">এখনো কোনো তথ্য নেই</li>}
      </ul>
      <button onClick={onOpenMap} className="btn-primary mt-5 w-full">
        {d.bn}-এর সব নাম দেখুন <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}
