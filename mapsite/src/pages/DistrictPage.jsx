// One district's page (/d/<slug>): how many businesses there advertise on Facebook, in what, where, what they lack,
// and its poster to share. Anyone can open it; the server also puts this text in the HTML for search engines.
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, Download, Globe, Loader2, MapPin, Megaphone, MessageCircle, MessagesSquare, Share2, Sparkles, Trophy } from 'lucide-react';
import { api, cn, num, pct, track } from '../lib/util';

const SIG = [
  ['noWebsite', 'Have no website', Globe, 'Website and online-store clients'],
  ['messenger', 'Take orders on Messenger', MessagesSquare, 'Chatbot and auto-reply clients'],
  ['whatsappOrders', 'Take orders on WhatsApp', MessageCircle, 'WhatsApp automation clients'],
  ['imageOnly', 'Run image ads only', Sparkles, 'Video and reels clients'],
  ['longRunning', 'Advertising 6+ months', Calendar, 'Steady ad budgets'],
];

export default function DistrictPage({ slug, me, go, onOpenMap, onLogin }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setD(null);
    setErr('');
    api(`/map/district/${slug}`)
      .then((x) => {
        setD(x);
        document.title = `${num(x.pages)} businesses in ${x.en} advertising on Facebook — BD Live Ad Map`;
        track('district', { district: slug });
      })
      .catch((e) => setErr(e.message));
  }, [slug]);

  const url = `${window.location.origin}/d/${slug}`;
  const poster = (s) => `/api/map/poster.png?size=${s}&district=${slug}&pv=p3d`;
  const maxCat = d ? Math.max(1, ...d.top.map(([, n]) => n)) : 1;
  const maxArea = d ? Math.max(1, ...d.areas.map(([, n]) => n)) : 1;

  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="/" onClick={(e) => { e.preventDefault(); go('/'); }} className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" className="h-8 w-8 rounded-[22%]" />
            <span className="whitespace-nowrap font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
          </a>
          <div className="flex items-center gap-1.5">
            {!me?.user && <button onClick={onLogin} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-ink-600 hover:text-ink-900">Log in</button>}
            <button onClick={() => onOpenMap()} className="btn-primary whitespace-nowrap !px-4 !py-2 text-sm">{me?.user ? 'Open the map' : 'Get started'}</button>
          </div>
        </div>
      </header>

      {err && (
        <div className="mx-auto max-w-xl px-5 py-24 text-center">
          <h1 className="font-display text-3xl font-extrabold">We couldn't find this district</h1>
          <button onClick={() => go('/')} className="btn-primary mt-8">See the map of Bangladesh</button>
        </div>
      )}
      {!d && !err && <div className="grid h-[70vh] place-items-center text-brand-700"><Loader2 className="h-6 w-6 animate-spin" /></div>}

      {d && (
        <>
          <section className="relative isolate overflow-hidden text-white">
            <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(135deg, #0E36C9 0%, #1A56F0 55%, #4F8BFF 100%)' }} />
            <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-50" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 2px, transparent 2px 64px)' }} />
            <div className="mx-auto max-w-6xl px-5 pb-40 pt-12">
              <a href="/" onClick={(e) => { e.preventDefault(); go('/'); }} className="inline-flex items-center gap-1.5 text-sm text-white/75 hover:text-white"><ArrowLeft className="h-4 w-4" /> Bangladesh Live Ad Map</a>
              <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25"><MapPin className="h-4 w-4" /> {d.division} division · #{d.rank} of 64 districts</p>
              <h1 className="mt-4 max-w-4xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-6xl">
                {num(d.pages)} businesses in {d.en} are advertising on Facebook
              </h1>
              <p className="mt-4 max-w-2xl text-lg text-white/80">
                {d.top.length ? `Most of them sell ${d.top.slice(0, 3).map(([c]) => c).join(', ')}. ` : ''}Live from Meta's Ad Library, updated every 15 minutes.
              </p>
            </div>
          </section>

          <div className="relative z-10 mx-auto -mt-28 grid max-w-6xl gap-6 px-5 pb-20 lg:grid-cols-[1fr_1.1fr]">
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3">
                <Stat icon={Megaphone} big={num(d.ads)} label="ads collected" />
                <Stat icon={Sparkles} big={`+${num(d.new30 ?? d.new7)}`} label="new in the last 30 days" />
                <Stat icon={Globe} big={`${pct(d.sig.noWebsite || 0, d.pages)}%`} label="have no website" />
                <Stat icon={Trophy} big={`#${d.rank}`} label="of 64 districts" />
              </div>

              <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                <h2 className="font-display text-lg font-bold">What {d.en} advertises</h2>
                <Rows rows={d.top.slice(0, 8)} max={maxCat} />
              </div>
              {d.areas.length > 0 && (
                <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                  <h2 className="font-display text-lg font-bold">Busiest areas in {d.en}</h2>
                  <Rows rows={d.areas} max={maxArea} />
                </div>
              )}
              <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                <h2 className="font-display text-lg font-bold">Opportunities in {d.en}</h2>
                <p className="mt-1 text-sm text-ink-500">For agencies and freelancers: businesses that already spend on ads and may need you.</p>
                <ul className="mt-4 space-y-2">
                  {SIG.map(([k, label, Icon, who]) => (
                    <li key={k} className="flex items-center gap-3 rounded-2xl bg-ink-50 px-3.5 py-3">
                      <Icon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-ink-500">{who}</span></span>
                      <span className="font-display text-lg font-extrabold tabular-nums">{num(d.sig[k] || 0)}</span>
                    </li>
                  ))}
                </ul>
                <button onClick={() => onOpenMap()} className="btn-primary mt-5 w-full">See them on the map — free <ArrowRight className="h-4 w-4" /></button>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-[32px] bg-white p-4 shadow-float ring-1 ring-ink-200/70 sm:p-6">
                <p className="mb-4 font-display text-lg font-bold">{d.en}'s poster</p>
                <img src={poster('square')} alt={`${num(d.pages)} businesses in ${d.en} are advertising on Facebook`} width="1080" height="1080" className="aspect-square w-full rounded-2xl bg-brand-700 shadow-card" />
                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  <a href={`${poster('square')}&download=1`} download onClick={() => track('poster-download', { size: 'square', district: slug })} className="btn-primary"><Download className="h-4 w-4" /> Post size</a>
                  <a href={`${poster('story')}&download=1`} download onClick={() => track('poster-download', { size: 'story', district: slug })} className="btn-dark"><Download className="h-4 w-4" /> Story size</a>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#1877F2] px-3.5 py-2 text-sm font-semibold text-white hover:brightness-110"><Share2 className="h-4 w-4" /> Facebook</a>
                  <a href={`https://wa.me/?text=${encodeURIComponent(`${num(d.pages)} businesses in ${d.en} are advertising on Facebook — ${url}`)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-3.5 py-2 text-sm font-semibold text-white hover:brightness-110"><Share2 className="h-4 w-4" /> WhatsApp</a>
                </div>
                <p className="mt-3 text-center text-xs text-ink-500">Signed in? Post it on Facebook and get <b>60 of your 100 free credits</b> on the map.</p>
              </div>

              {d.near.length > 0 && (
                <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                  <h2 className="font-display text-lg font-bold">More districts in {d.division}</h2>
                  <ul className="mt-3 grid grid-cols-2 gap-2">
                    {d.near.map((x) => (
                      <li key={x.slug}>
                        <a href={`/d/${x.slug}`} onClick={(e) => { e.preventDefault(); go(`/d/${x.slug}`); }} className="flex items-center justify-between rounded-2xl bg-ink-50 px-3.5 py-2.5 text-sm font-semibold hover:bg-brand-50 hover:text-brand-700">
                          {x.en} <span className="tabular-nums text-ink-500">{num(x.pages)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ icon: Icon, big, label }) {
  return (
    <div className="rounded-[24px] bg-white p-5 shadow-card ring-1 ring-ink-200/70">
      <Icon className="h-5 w-5 text-brand-600" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-extrabold tabular-nums">{big}</p>
      <p className="text-sm text-ink-500">{label}</p>
    </div>
  );
}

function Rows({ rows, max }) {
  return (
    <ul className="mt-4 space-y-3">
      {rows.map(([l, n]) => (
        <li key={l}>
          <div className="flex justify-between text-sm"><span className="font-semibold">{l}</span><span className="font-bold tabular-nums">{num(n)}</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100"><div className={cn('h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600')} style={{ width: `${Math.max(4, (Math.log1p(n) / Math.log1p(max)) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
