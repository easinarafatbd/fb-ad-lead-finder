import { Link } from 'react-router-dom';
import { Crown, Lock, Sparkles } from 'lucide-react';
import { cn, formatNumber } from '../lib/utils';

// Leads found but not paid for yet (server: billing.js lockedView). The server never sends their name, link or
// contacts — these rows are only a picture of "there is more here", with the way to unlock it.

const FAKE = [
  ['w-32', 'w-24', 'w-28', 'w-36'],
  ['w-24', 'w-28', 'w-20', 'w-32'],
  ['w-36', 'w-20', 'w-32', 'w-24'],
];

/** A few blurred rows: the shape of real data, no real data. */
export function BlurredRows({ rows = 3, className }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none select-none space-y-2 blur-[3px]', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          {FAKE[i % FAKE.length].map((w, j) => (
            <span key={j} className={cn('h-3 rounded-full', w, j === 0 ? 'bg-slate-300 dark:bg-white/25' : j === 1 ? 'bg-indigo-200 dark:bg-indigo-400/30' : 'bg-slate-200 dark:bg-white/15')} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** "N more leads are locked" with blurred rows and the two ways to unlock them. compact: one line (in a header). */
export function LockedStrip({ count, className }) {
  if (!count) return null;
  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-fuchsia-50 ring-1 ring-inset ring-indigo-200/70 dark:from-indigo-500/10 dark:via-violet-500/10 dark:to-fuchsia-500/10 dark:ring-indigo-500/25', className)}>
      <div className="flex flex-wrap items-center gap-4 p-3.5 sm:p-4">
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#5B6CFF] to-[#8B5CF6] text-white shadow-[0_10px_20px_-10px_rgba(91,108,255,0.9)]">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-bold text-slate-900 dark:text-white">
            {formatNumber(count)} more lead{count === 1 ? '' : 's'} locked
          </p>
          <p className="text-[12.5px] text-slate-600 dark:text-slate-300">1 credit unlocks 1 lead — name, link, phone, WhatsApp and email.</p>
        </div>
        <BlurredRows rows={2} className="hidden w-64 lg:block" />
        <div className="flex w-full gap-2 sm:w-auto">
          <Link to="/billing" className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-4 text-[13px] font-bold text-white shadow-glow transition hover:-translate-y-0.5 sm:flex-none">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Buy credits
          </Link>
          <Link to="/billing" className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200 transition hover:ring-amber-300 dark:bg-white/5 dark:text-amber-300 dark:ring-amber-500/30 sm:flex-none">
            <Crown className="h-4 w-4" aria-hidden="true" /> Upgrade
          </Link>
        </div>
      </div>
    </div>
  );
}

/** One locked lead in a list: blurred, with a small "Unlock" link. */
export function LockedCell({ unavailable }) {
  if (unavailable) return <span className="text-xs italic text-slate-400">Page not available — no charge</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="h-3 w-28 rounded-full bg-slate-300/80 blur-[3px] dark:bg-white/25" />
      <Link to="/billing" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30">
        <Lock className="h-3 w-3" aria-hidden="true" /> Unlock
      </Link>
    </span>
  );
}
