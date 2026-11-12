// /app — where the QR code leads: download the Android app, and the three steps to install it.
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Download, QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { api, track } from '../lib/util';

const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

export default function AppPage({ go }) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    document.title = 'BD Ad Map for Android — download';
    api('/app-info').then(setInfo).catch(() => setInfo({ available: false }));
  }, []);
  const mb = info?.size ? `${(info.size / 1048576).toFixed(0)} MB` : '';
  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <section className="relative isolate overflow-hidden text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(135deg, #0E36C9 0%, #1A56F0 55%, #4F8BFF 100%)' }} />
        <div className="mx-auto max-w-3xl px-5 pb-36 pt-8 text-center">
          <a href="/" onClick={(e) => { e.preventDefault(); go('/'); }} className="inline-flex items-center gap-1.5 text-sm text-white/80 hover:text-white"><ArrowLeft className="h-4 w-4" /> BD Live Ad Map</a>
          <img src="/app-qr-icon.png" alt="" width="88" height="88" className="mx-auto mt-8 h-22 w-22 rounded-[26px] shadow-2xl ring-4 ring-white/30" style={{ width: 88, height: 88 }} />
          <h1 className="mt-6 font-display text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">BD Ad Map for Android</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-white/85">Every business advertising on Facebook in Bangladesh — on a live map in your pocket. Free.</p>
        </div>
      </section>

      <div className="relative z-10 mx-auto -mt-24 grid max-w-3xl gap-6 px-5 pb-20">
        <div className="rounded-[32px] bg-white p-6 text-center shadow-float ring-1 ring-ink-200/70 sm:p-8">
          {info && !info.available ? (
            <p className="text-ink-500">The app will be here very soon — check back in a little while.</p>
          ) : (
            <>
              <a
                href="/download/bd-ad-map.apk"
                onClick={() => track('app-download', { from: 'app-page' })}
                className="btn-primary mx-auto w-full max-w-sm !py-4 text-base"
              >
                <Download className="h-5 w-5" aria-hidden="true" /> Download the app {mb && <span className="opacity-75">· {mb}</span>}
              </a>
              <p className="mt-3 text-sm text-ink-500">Android 7 or newer{info?.version ? ` · version ${info.version}` : ''}</p>
              {!isAndroid && (
                <div className="mt-8 flex flex-col items-center gap-3 border-t border-ink-100 pt-8">
                  <p className="flex items-center gap-2 font-semibold"><QrCode className="h-4 w-4 text-brand-600" aria-hidden="true" /> On a computer? Scan this with your phone</p>
                  <img src="/app-qr.svg" alt="QR code: map.specter.monster/app" width="200" height="200" className="h-48 w-48" />
                </div>
              )}
            </>
          )}
        </div>

        <div className="rounded-[28px] bg-white p-6 shadow-card ring-1 ring-ink-200/70 sm:p-8">
          <h2 className="font-display text-xl font-bold">How to install</h2>
          <ol className="mt-5 space-y-4">
            {[
              ['Tap “Download the app”', 'The file BD-Ad-Map.apk downloads to your phone.'],
              ['Open the downloaded file', 'From the notification, or the Downloads folder.'],
              ['Allow it, then tap Install', 'Android asks once to allow installs from your browser — tap Settings → Allow, go back, and tap Install.'],
            ].map(([a, b], k) => (
              <li key={a} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{k + 1}</span>
                <span><b className="block">{a}</b><span className="text-sm text-ink-500">{b}</span></span>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-start gap-2 rounded-2xl bg-ink-50 p-4 text-sm text-ink-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            The app comes straight from us (map.specter.monster). It uses the same free account as the website — log in, or create one in the app.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {['Live map of 64 districts', 'Search any area or market', 'Near me, with one tap'].map((t) => (
            <div key={t} className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm font-semibold shadow-card ring-1 ring-ink-200/70">
              <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> {t}
            </div>
          ))}
        </div>
        <p className="flex items-center justify-center gap-2 text-sm text-ink-400"><Smartphone className="h-4 w-4" aria-hidden="true" /> iPhone app: coming later</p>
      </div>
    </div>
  );
}
