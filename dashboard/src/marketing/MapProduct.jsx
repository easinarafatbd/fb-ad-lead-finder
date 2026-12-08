// Home page: our second product — BD Live Ad Map (map.specter.monster), on the web and as an Android app
// (scan the QR code, or tap "Download"). Static on first paint (the page is pre-rendered for search engines).
import { ArrowRight, Download, MapPinned, QrCode, Search, Smartphone, Sparkles, Store } from 'lucide-react';
import { Reveal } from './parts';

const MAP = 'https://map.specter.monster';

export default function MapProduct() {
  return (
    <section id="map" aria-labelledby="map-h" className="relative scroll-mt-24 px-4 py-14 sm:px-6 lg:py-[60px]">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] border border-violet-200/70 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 shadow-card dark:border-violet-400/15 dark:from-[#1d1538] dark:via-[#161129] dark:to-[#241232]">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgba(139,92,246,.16),transparent_45%),radial-gradient(circle_at_10%_100%,rgba(217,70,239,.12),transparent_40%)]" />
        <div className="relative grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:p-14">
          {/* the product */}
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700 ring-1 ring-inset ring-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/25">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> New from us
            </p>
            <h2 id="map-h" className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              BD Live Ad Map — every business advertising in Bangladesh, on one map
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              See who is running Facebook ads near you: by district, area and category, with what each business may need. Free to explore — on the web and on your phone.
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                [MapPinned, 'A live map of all 64 districts'],
                [Search, 'Search any area, market or mall'],
                [Store, 'Top advertisers in every area'],
                [Smartphone, 'Android app — scan and install'],
              ].map(([I, t], k) => (
                <li key={t} className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  <span className={k === 0 ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300' : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-violet-600 ring-1 ring-inset ring-violet-100 dark:bg-white/5 dark:text-violet-300 dark:ring-white/10'}>
                    <I className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={MAP} className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 px-6 text-sm font-bold text-white shadow-glow transition hover:-translate-y-px">
                Explore the map <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href={`${MAP}/app`} className="inline-flex h-12 items-center gap-2 rounded-full border border-slate-200 bg-white px-6 text-sm font-bold text-slate-800 transition hover:border-indigo-200 dark:border-white/10 dark:bg-white/5 dark:text-white">
                <Smartphone className="h-4 w-4" aria-hidden="true" /> Get the app
              </a>
            </div>
          </div>

          {/* the app: QR + download */}
          <div className="relative mx-auto w-full max-w-sm">
            <div className="rounded-[36px] bg-slate-900 p-3 shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10">
              <div className="rounded-[28px] bg-gradient-to-b from-[#DCEBFF] to-[#F6F9FF] px-6 pb-7 pt-6 text-center">
                <img src="/app-qr-icon.png" alt="" width="56" height="56" className="mx-auto h-14 w-14 rounded-2xl shadow-lg" loading="lazy" />
                <p className="mt-3 font-display text-lg font-extrabold text-slate-900">BD Ad Map for Android</p>
                <p className="text-sm text-slate-500">Scan with your phone's camera</p>
                <div className="mx-auto mt-5 w-48 rounded-2xl bg-white p-3 shadow-card ring-1 ring-slate-200">
                  <img src="/app-qr.svg" alt="QR code: download the BD Ad Map app from map.specter.monster/app" width="168" height="168" className="h-auto w-full" loading="lazy" />
                </div>
                <a href={`${MAP}/download/bd-ad-map.apk`} className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-slate-900 text-sm font-bold text-white transition hover:bg-slate-800">
                  <Download className="h-4 w-4" aria-hidden="true" /> Download for Android
                </a>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Free · the same login as FB Lead Finder
                </p>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
