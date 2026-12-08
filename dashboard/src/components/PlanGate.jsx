import { Link } from 'react-router-dom';
import { ArrowRight, Bot, Check, Crown, FileSpreadsheet, Filter, BellRing, Lock, MapPinned } from 'lucide-react';
import { useStats } from './Layout';
import { Icon3D } from './BrandIcons';

export const PERK_TEXT = {
  excelExport: ['Excel export', 'Download your leads as an Excel file. CSV export is on every plan.'],
  notifications: ['Email & phone alerts', 'Get an email and a phone notification the moment a search is done.'],
  minAdsFilter: ['Bigger-advertisers filter', 'Collect only pages running 2+, 5+ or 10+ ads.'],
  sheetSync: ['Google Sheet sync', 'Keep a Google Sheet in sync with your leads, for your whole team.'],
  mapNames: ['Names on the live map', 'See the name of every business advertising on map.specter.monster — not only where they are and what they sell.'],
  aiConnect: ['AI Connect', 'Connect Claude, ChatGPT or Cursor to your leads: ask questions, find the best leads, get market reports and write messages — in plain words.'],
};

/** The locked screen of each perk: an icon, one short line, three points. */
const PERK_LOOK = {
  notifications: { icon: BellRing, tone: 'amber', line: 'Know the moment a search is done.', points: ['Email when it finishes', 'Phone notification', 'No need to keep the tab open'] },
  sheetSync: { icon: FileSpreadsheet, tone: 'emerald', line: 'Your leads, live in a Google Sheet.', points: ['Syncs every 5 minutes', 'Your team edits Status & Notes', 'Nothing gets overwritten'] },
  aiConnect: { icon: Bot, tone: 'brand', line: 'Talk to your leads with AI.', points: ['Claude, ChatGPT or Cursor', 'Find the best leads in plain words', 'Market reports & messages'] },
  minAdsFilter: { icon: Filter, tone: 'sky', line: 'Only the bigger advertisers.', points: ['2+, 5+ or 10+ ads', 'Less noise', 'Saves credits'] },
  mapNames: { icon: MapPinned, tone: 'sky', line: 'See who is advertising, by name.', points: ['Every business on the map', 'What they sell', 'Where they are'] },
  excelExport: { icon: FileSpreadsheet, tone: 'emerald', line: 'Download leads as Excel.', points: ['Ready-to-use columns', 'Works with any filter', 'CSV stays free'] },
};

/** Does the plan include this? (true while the plan is still loading — the server checks anyway) */
export function usePerk(key) {
  const { stats } = useStats();
  const perks = stats?.account?.perks;
  return perks ? !!perks[key] : true;
}

/** The place of a feature the plan doesn't include: what it does, and the way to get it. */
export function LockedFeature({ perk }) {
  const [title, text] = PERK_TEXT[perk] || [perk, ''];
  const look = PERK_LOOK[perk] || { icon: Lock, tone: 'brand', line: text, points: [] };
  return (
    <section className="card relative overflow-hidden p-0">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.12),transparent_60%)]" />
      <div className="relative flex flex-col items-center px-6 pb-8 pt-10 text-center sm:px-10">
        <div className="relative">
          <Icon3D icon={look.icon} tone={look.tone} size="lg" />
          <span className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white ring-4 ring-white dark:bg-white dark:text-slate-900 dark:ring-slate-900">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
        <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          <Crown className="h-3.5 w-3.5" aria-hidden="true" /> Paid plans
        </span>
        <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight">{title}</h2>
        <p className="mt-1.5 text-slate-500">{look.line}</p>

        {look.points.length > 0 && (
          <ul className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-3">
            {look.points.map((p) => (
              <li key={p} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-left text-xs font-semibold text-slate-700 ring-1 ring-slate-200/70 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        )}

        <Link
          to="/billing#plans"
          className="group mt-7 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-110"
        >
          <Crown className="h-4 w-4" aria-hidden="true" /> Unlock with a plan
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
