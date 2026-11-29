// A business's own page (/b/<slug>): its shareable "Advertiser Card" in three sizes, download and one-tap sharing,
// its rankings, and a link to verify on Meta's own Ad Library. Anyone can open it — it shows only public facts.
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, Check, Copy, Download, ExternalLink, Loader2, MapPin, Megaphone, Share2, Trophy, Users } from 'lucide-react';
import BizSearch from '../components/BizSearch';
import { api, cn, num } from '../lib/util';

const SIZES = [
  ['square', 'Post', '1:1'],
  ['story', 'Story', '9:16'],
  ['og', 'Link', '1.91:1'],
];
/** Ads running per month, the last 12 months — small bars (adCheck.js on the server). */
function AdMonths({ history }) {
  const list = Array.isArray(history) ? history : [];
  if (!list.length) return null;
  const byMonth = new Map(list.map((x) => [x.m, x.n]));
  const months = [];
  const d = new Date();
  d.setUTCDate(1);
  for (let i = 11; i >= 0; i--) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    months.push(x.toISOString().slice(0, 7));
  }
  const max = Math.max(1, ...months.map((m) => byMonth.get(m) || 0));
  const label = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  return (
    <div className="mt-5">
      <p className="text-xs font-semibold text-ink-500">Ads running per month</p>
      <div className="mt-2 flex h-16 items-end gap-1" role="img" aria-label={months.map((m) => `${label(m)}: ${byMonth.get(m) || 0} ads`).join(', ')}>
        {months.map((m) => {
          const n = byMonth.get(m) || 0;
          return (
            <div key={m} className="flex h-full flex-1 flex-col justify-end" title={`${label(m)} ${m.slice(0, 4)}: ${n} ad${n === 1 ? '' : 's'}`}>
              <div className={cn('w-full rounded-t', n ? 'bg-brand-500' : 'bg-ink-100')} style={{ height: `${n ? Math.max(8, (n / max) * 100) : 6}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-ink-400">
        <span>{label(months[0])}</span>
        <span>{label(months[11])}</span>
      </div>
    </div>
  );
}

const month = (ym) => (ym ? new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—');

export default function BusinessPage({ slug, me, go, onOpenMap, onLogin }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const [size, setSize] = useState('square');
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    setP(null);
    setErr('');
    api(`/map/b/${slug}`)
      .then((x) => {
        setP(x);
        document.title = `${x.name} is on BD Live Ad Map`;
      })
      .catch((e) => setErr(e.message));
  }, [slug]);

  const url = `${window.location.origin}/b/${slug}`;
  const img = (s) => `/api/map/card/${slug}.png?size=${s}`;
  const text = p ? `${p.name} is one of the most active advertisers in ${p.district} on BD Live Ad Map` : '';
  const copy = async () => {
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  // phones: share the picture itself (Facebook / Instagram / WhatsApp pick it up as a photo)
  const shareFile = async () => {
    setSharing(true);
    try {
      const blob = await fetch(img(size)).then((r) => r.blob());
      const file = new File([blob], `${slug}-${size}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: text, text: `${text} — ${url}` });
      else await navigator.share?.({ title: text, url });
    } catch {
      /* cancelled */
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button onClick={() => go('/')} className="flex items-center gap-2.5">
            <img src="/favicon.png" alt="" className="h-8 w-8 rounded-[22%]" />
            <span className="whitespace-nowrap font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
          </button>
          <div className="flex items-center gap-1.5">
            {!me?.user && <button onClick={onLogin} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-ink-600 hover:text-ink-900">Log in</button>}
            <button onClick={() => onOpenMap()} className="btn-primary whitespace-nowrap !px-4 !py-2 text-sm">{me?.user ? 'Open the map' : 'Get started'}</button>
          </div>
        </div>
      </header>

      {err && (
        <div className="mx-auto max-w-xl px-5 py-24 text-center">
          <h1 className="font-display text-3xl font-extrabold">We couldn't find this business</h1>
          <p className="mt-3 text-ink-500">It may not be advertising on Facebook right now, or it was removed from the map. Try searching:</p>
          <BizSearch go={go} className="mt-8" autoFocus />
        </div>
      )}
      {!p && !err && <div className="grid h-[70vh] place-items-center text-brand-700"><Loader2 className="h-6 w-6 animate-spin" /></div>}

      {p && (
        <>
          {/* blue band with the headline */}
          <section className="relative isolate overflow-hidden text-white">
            <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(135deg, #0E36C9 0%, #1A56F0 55%, #4F8BFF 100%)' }} />
            <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-50" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 2px, transparent 2px 64px)' }} />
            <div className="mx-auto max-w-6xl px-5 pb-40 pt-12">
              <button onClick={() => go('/')} className="inline-flex items-center gap-1.5 text-sm text-white/75 hover:text-white"><ArrowLeft className="h-4 w-4" /> Bangladesh Live Ad Map</button>
              <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25"><BadgeCheck className="h-4 w-4" /> Featured advertiser</p>
              <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-6xl">{p.name} is on the map</h1>
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg text-white/80">
                <span>{p.category}</span>
                <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {p.place}</span>
              </p>
            </div>
          </section>

          <div className="relative z-10 mx-auto -mt-28 grid max-w-6xl gap-6 px-5 pb-20 lg:grid-cols-[1.25fr_1fr]">
            {/* the card */}
            <div className="rounded-[32px] bg-white p-4 shadow-float ring-1 ring-ink-200/70 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-lg font-bold">Your Advertiser Card</p>
                <div className="flex rounded-full bg-ink-100 p-1" role="tablist" aria-label="Card size">
                  {SIZES.map(([k, l, r]) => (
                    <button key={k} role="tab" aria-selected={size === k} onClick={() => setSize(k)} className={cn('rounded-full px-3.5 py-1.5 text-xs font-semibold transition', size === k ? 'bg-white text-brand-700 shadow-sm' : 'text-ink-500 hover:text-ink-900')}>
                      {l} <span className="opacity-50">{r}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-center rounded-3xl bg-ink-50 p-3 sm:p-5">
                <img key={size} src={img(size)} alt={`${p.name} — Advertiser Card`} className={cn('animate-fade-up rounded-2xl shadow-card', size === 'story' ? 'max-h-[560px] w-auto' : 'w-full')} />
              </div>
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                <a href={`${img(size)}&download=1`} download className="btn-primary"><Download className="h-4 w-4" /> Download image</a>
                {'share' in navigator ? (
                  <button onClick={shareFile} className="btn-dark">{sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Share the picture</button>
                ) : (
                  <button onClick={copy} className="btn-dark">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Link copied' : 'Copy link'}</button>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <ShareLink href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} label="Facebook" color="#1877F2" />
                <ShareLink href={`https://wa.me/?text=${encodeURIComponent(`${text} — ${url}`)}`} label="WhatsApp" color="#25D366" />
                <ShareLink href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} label="LinkedIn" color="#0A66C2" />
                <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-3.5 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-200">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>

            {/* the facts + what next */}
            <div className="space-y-6">
              <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                <p className="text-sm font-bold">How {p.name.split(' ')[0]} ranks</p>
                <ul className="mt-4 space-y-3">
                  <Fact icon={Trophy} big={`#${num(p.rankDistrict)}`} label={`of ${num(p.districtTotal)} advertisers in ${p.district}`} />
                  <Fact icon={Users} big={`#${num(p.rankCategoryDistrict)}`} label={`of ${num(p.categoryDistrictTotal)} ${p.category} advertisers in ${p.district}`} />
                  <Fact icon={BadgeCheck} big={`Top ${p.topPercent}%`} label="of all advertisers in Bangladesh" />
                  <Fact icon={Megaphone} big={num(p.ads)} label={`ads${p.active ? ' — running now' : ''} · advertising since ${month(p.since)}`} />
                </ul>
                <AdMonths history={p.history} />
                <a href={p.adLibrary} target="_blank" rel="noreferrer" className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-ink-50 px-4 py-3 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 transition hover:text-brand-700">
                  Verify on Meta Ad Library <ExternalLink className="h-4 w-4" />
                </a>
                <p className="mt-2 text-center text-xs text-ink-400">Numbers come from public ads in Meta's Ad Library, updated every 15 minutes.</p>
              </div>

              <div className="rounded-[28px] bg-gradient-to-br from-brand-600 to-brand-800 p-6 text-white shadow-glow-lg">
                <p className="font-display text-xl font-bold">Who else advertises in {p.district}?</p>
                <p className="mt-2 text-sm text-white/80">See all {num(p.districtTotal)} advertisers near you — your competitors, their ads and how long they've been running them.</p>
                <button onClick={() => onOpenMap()} className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-brand-700 transition hover:scale-[1.02]">
                  Open the map — free <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70">
                <p className="text-sm font-bold">Find another business</p>
                <BizSearch go={go} className="mt-3" placeholder="Business name…" />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Fact({ icon: Icon, big, label }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block font-display text-xl font-extrabold tabular-nums">{big}</span>
        <span className="block text-sm text-ink-500">{label}</span>
      </span>
    </li>
  );
}

function ShareLink({ href, label, color }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-white transition hover:brightness-110" style={{ background: color }}>
      <Share2 className="h-4 w-4" /> {label}
    </a>
  );
}
