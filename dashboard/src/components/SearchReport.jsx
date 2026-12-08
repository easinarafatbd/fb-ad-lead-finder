import { Link } from 'react-router-dom';
import { ArrowRight, Lock, Mail, MessageCircle, Phone } from 'lucide-react';
import { cn, formatNumber } from '../lib/utils';

// The report of one search: ads on Facebook → collected → advertisers → read, then what this account can see
// (unlocked / locked) and the contacts in it. Server: routes.js /jobs (unlocked = null for the team: all open).

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const STRIPES = { backgroundImage: 'repeating-linear-gradient(135deg, rgba(245,158,11,0.5) 0 4px, rgba(245,158,11,0.18) 4px 8px)' };

/** The numbers of a search the report shows, worked out once. */
export function reportOf(j) {
  const pages = j.pageCount || 0;
  const open = j.unlocked == null; // the team (or an unlimited plan): every page is open
  const unlocked = open ? j.scraped || 0 : j.unlocked;
  const locked = open ? 0 : j.locked || 0;
  return { pages, open, unlocked, locked, read: j.scraped || 0, ads: j.adsSeen || 0, onFb: j.totalResults != null ? Math.max(j.totalResults, j.adsSeen || 0) : null };
}

/** One bar for the pages of a search: unlocked | locked — and a short legend. */
export function PagesBar({ j, className }) {
  const r = reportOf(j);
  if (!r.pages) return <p className={cn('text-xs text-slate-400', className)}>—</p>;
  return (
    <div className={className}>
      <p className="text-sm tabular-nums">
        <b className="font-display text-base font-bold text-slate-900 dark:text-white">{formatNumber(r.unlocked)}</b>
        <span className="text-xs text-slate-400"> / {formatNumber(r.pages)}</span>
        {r.locked > 0 && (
          <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            <Lock className="h-3 w-3" aria-hidden="true" />{formatNumber(r.locked)}
          </span>
        )}
      </p>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="img" aria-label={`${r.unlocked} of ${r.pages} pages ${r.open ? 'read' : 'unlocked'}${r.locked ? `, ${r.locked} locked` : ''}`}>
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct(r.unlocked, r.pages)}%` }} />
        {r.locked > 0 && <div className="h-full" style={{ width: `${pct(r.locked, r.pages)}%`, ...STRIPES }} />}
      </div>
    </div>
  );
}

/** One step of the funnel: a label, a number, and a bar as wide as its share of the first step. */
function Stage({ label, value, share, first }) {
  return (
    <div className={cn('px-5 py-4', !first && 'border-l border-slate-100 dark:border-white/[0.06]')}>
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p>
      <p className="mt-1 font-display text-[26px] font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">{value}</p>
      <div className="mt-3 h-1 rounded-full bg-slate-100 dark:bg-white/10">
        <div className="h-full rounded-full bg-indigo-500/80" style={{ width: `${Math.max(2, Math.min(100, share))}%` }} />
      </div>
    </div>
  );
}

function Contact({ icon: Icon, label, n }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-inset ring-slate-200/80 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="whitespace-nowrap leading-tight">
        <p className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">{formatNumber(n)}</p>
        <p className="text-[11px] text-slate-400">{label}</p>
      </div>
    </div>
  );
}

/** The whole report of a search (opens under its row in Search history). */
export default function SearchReport({ j, flush = false, card = false }) {
  const r = reportOf(j);
  const links = j.kind === 'links';
  const top = links ? r.pages : r.onFb || r.ads || 1;
  const stages = [
    ...(links ? [] : [['Ads on Facebook', r.onFb ?? r.ads], ['Ads collected', r.ads]]),
    ['Advertisers', r.pages],
    ['Pages read', r.read],
  ];
  const seen = r.unlocked;
  return (
    <div className={flush ? '' : 'px-5 pb-5 pt-1'}>
      <div className={cn('overflow-hidden', (!flush || card) && 'rounded-2xl bg-white ring-1 ring-inset ring-slate-200/80 dark:bg-white/[0.02] dark:ring-white/10')}>
        <div className={cn('grid grid-cols-2', stages.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-2')}>
          {stages.map(([label, n], i) => <Stage key={label} label={label} value={formatNumber(n)} share={pct(n, top)} first={i === 0} />)}
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
          {/* what this account can see, and what is locked */}
          <div className="px-5 py-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">{r.open ? 'Leads' : 'Unlocked'}</p>
                <p className="mt-1 font-display text-[26px] font-extrabold leading-none tabular-nums text-indigo-600 dark:text-indigo-300">
                  {formatNumber(seen)}<span className="text-sm font-semibold text-slate-400"> / {formatNumber(r.pages)}</span>
                </p>
              </div>
              {r.locked > 0 && (
                <Link to="/billing" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[12.5px] font-semibold text-white transition hover:bg-indigo-600 dark:bg-white dark:text-slate-900 dark:hover:bg-indigo-200">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Unlock {formatNumber(r.locked)} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct(seen, r.pages)}%` }} />
              {r.locked > 0 && <div className="h-full" style={{ width: `${pct(r.locked, r.pages)}%`, ...STRIPES }} />}
            </div>
          </div>

          {/* the contacts in it */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">With contact</p>
              <p className="mt-1 font-display text-[26px] font-extrabold leading-none tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatNumber(j.withContact)}<span className="text-sm font-semibold text-slate-400"> · {pct(j.withContact, seen)}%</span>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-6">
              <Contact icon={Phone} label="Phone" n={j.phones || 0} />
              <Contact icon={MessageCircle} label="WhatsApp" n={j.whatsapp || 0} />
              <Contact icon={Mail} label="Email" n={j.emails || 0} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
