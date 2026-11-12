// "Get the app": the Android app with a QR code (phones scan it, computers see it) and a download button.
// Used on the home page; /app (AppPage) is where the QR code leads.
import { Download, MapPinned, QrCode, Search, ShieldCheck, Smartphone } from 'lucide-react';
import { track } from '../lib/util';

export default function AppPromo({ go }) {
  return (
    <section id="app" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16">
      <div className="relative isolate overflow-hidden rounded-[36px] text-white shadow-float" style={{ background: 'linear-gradient(135deg, #0E36C9 0%, #1A56F0 55%, #4F8BFF 100%)' }}>
        <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-50" style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 2px, transparent 2px 64px)' }} />
        <div className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-[1.2fr_1fr] lg:p-14">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider ring-1 ring-white/25">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Android app
            </p>
            <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-[-0.02em] sm:text-5xl">The live map, in your pocket</h2>
            <p className="mt-4 max-w-lg text-lg text-white/85">Find who advertises near you while you're out — search any area or market, see the top advertisers around you, open a business with one tap.</p>
            <ul className="mt-6 space-y-3 text-[15px] font-semibold">
              {[[MapPinned, 'Near me: businesses around where you stand'], [Search, 'Search any area, market or mall'], [ShieldCheck, 'Same free account as the website']].map(([I, t]) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15"><I className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/download/bd-ad-map.apk" onClick={() => track('app-download', { from: 'home' })} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-brand-700 shadow-lg transition hover:scale-[1.02]">
                <Download className="h-4 w-4" aria-hidden="true" /> Download for Android
              </a>
              <a href="/app" onClick={(e) => { e.preventDefault(); go('/app'); }} className="inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm font-bold text-white ring-1 ring-white/40 transition hover:bg-white/10">
                How to install
              </a>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[300px] text-center">
            <div className="rounded-[32px] bg-white p-6 text-ink-900 shadow-2xl">
              <img src="/app-qr-icon.png" alt="" width="56" height="56" className="mx-auto h-14 w-14 rounded-2xl" loading="lazy" />
              <p className="mt-3 font-display text-lg font-extrabold">Scan to download</p>
              <p className="text-sm text-ink-500">Point your phone's camera here</p>
              <img src="/app-qr.svg" alt="QR code: map.specter.monster/app" width="200" height="200" className="mx-auto mt-4 h-48 w-48" loading="lazy" />
              <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-ink-400"><QrCode className="h-3.5 w-3.5" aria-hidden="true" /> map.specter.monster/app</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
