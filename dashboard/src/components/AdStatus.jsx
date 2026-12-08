import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn, fmtDate, formatNumber, timeAgo } from '../lib/utils';

// Is the page running ads (server: adCheck.js). One look for each status, used everywhere.
export const AD_STATUS = {
  live: { label: 'Live ads', long: 'Running ads (when last seen)', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30', dot: 'bg-emerald-500' },
  ran: { label: 'Ran before', long: 'Ran ads before — none now', cls: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30', dot: 'bg-amber-500' },
  none: { label: 'No ads', long: 'No ads found', cls: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/10 dark:text-slate-300 dark:ring-white/10', dot: 'bg-slate-400' },
  unchecked: { label: 'Not checked', long: 'Not checked yet', cls: 'bg-white text-slate-500 ring-slate-300 dark:bg-transparent dark:text-slate-400 dark:ring-white/20', dot: 'bg-slate-300 dark:bg-slate-600' },
};
export const AD_STATUS_ORDER = ['live', 'ran', 'none', 'unchecked'];
export const adStatusOf = (l) => (l?.adStatus && AD_STATUS[l.adStatus] ? l.adStatus : 'unchecked');

const monthLabel = (m, opts = { month: 'short' }) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });

/** The last `n` months (YYYY-MM), oldest first. */
function lastMonths(n) {
  const d = new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return out;
}

/** Ads running per month as small bars (the last 12 months). */
export function AdMonths({ history, months = 12, className, tall = false }) {
  const by = new Map((history || []).map((x) => [x.m, x.n]));
  const list = lastMonths(months);
  const max = Math.max(1, ...list.map((m) => by.get(m) || 0));
  return (
    <div className={className}>
      <div className={cn('flex items-end gap-[3px]', tall ? 'h-20' : 'h-10')} role="img" aria-label={`Ads per month: ${list.map((m) => `${monthLabel(m)} ${by.get(m) || 0}`).join(', ')}`}>
        {list.map((m) => {
          const n = by.get(m) || 0;
          return (
            <div key={m} className="group/bar relative flex h-full flex-1 flex-col justify-end" title={`${monthLabel(m, { month: 'long', year: 'numeric' })}: ${n} ad${n === 1 ? '' : 's'}`}>
              {tall && n > 0 && <span className="mb-0.5 text-center text-[9px] font-semibold tabular-nums text-slate-500">{n}</span>}
              <div className={cn('w-full rounded-[3px]', n ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-slate-200 dark:bg-white/10')} style={{ height: `${n ? Math.max(12, (n / max) * (tall ? 80 : 100)) : 8}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[9px] font-medium text-slate-400">
        <span>{monthLabel(list[0])}</span>
        {tall && <span>{monthLabel(list[Math.floor(list.length / 2)])}</span>}
        <span>{monthLabel(list[list.length - 1])}</span>
      </div>
    </div>
  );
}

/** What the tooltip (and the lead's details) say about the ads. */
export function AdStatusDetails({ lead }) {
  const st = adStatusOf(lead);
  const s = AD_STATUS[st];
  const lines = [];
  if (st === 'live') lines.push(<><b className="tabular-nums">{formatNumber(lead.adsNow || 0)}</b> ad{lead.adsNow === 1 ? '' : 's'} running right now</>);
  if (lead.lastAdAt && st !== 'live') lines.push(<>Last seen running on <b>{fmtDate(lead.lastAdAt).split(',')[0]}</b></>);
  if (lead.adCheckedAt) lines.push(<>Checked {timeAgo(lead.adCheckedAt)}</>);
  if (st === 'unchecked') lines.push(<>Use <b>Check ads</b> on its project, or turn on the automatic check</>);
  const history = lead.adHistory || [];
  return (
    <div className="w-64">
      <div className="flex items-center gap-2">
        <span className={cn('h-2 w-2 rounded-full', s.dot)} aria-hidden="true" />
        <p className="text-sm font-semibold">{s.long}</p>
      </div>
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
          {lines.map((x, i) => <li key={i}>{x}</li>)}
        </ul>
      )}
      {history.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-white/10">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Ads running per month</p>
          <AdMonths history={history} />
        </div>
      )}
    </div>
  );
}

/** The tag, with the details in a tooltip on hover / keyboard focus. */
export function AdStatusTag({ lead, onClick, className }) {
  const st = adStatusOf(lead);
  const s = AD_STATUS[st];
  const [tip, setTip] = useState(null);
  const ref = useRef(null);
  const timer = useRef(null);
  const id = useId();
  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const below = r.bottom + 220 < window.innerHeight;
      setTip({ left: Math.min(Math.max(8, r.left + r.width / 2 - 136), window.innerWidth - 280), top: below ? r.bottom + 8 : r.top - 8, below });
    }, 120);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setTip(null);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        aria-describedby={tip ? id : undefined}
        className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ring-1 ring-inset transition hover:brightness-95', st === 'unchecked' && 'border border-dashed border-slate-300 ring-0 dark:border-white/20', s.cls, className)}
      >
        <span className="relative flex h-2 w-2" aria-hidden="true">
          {st === 'live' && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />}
          <span className={cn('relative inline-flex h-2 w-2 rounded-full', s.dot)} />
        </span>
        {s.label}
        {st === 'live' && lead.adsNow > 0 && <span className="tabular-nums opacity-70">· {formatNumber(lead.adsNow)}</span>}
      </button>
      {tip &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{ left: tip.left, top: tip.top, transform: tip.below ? undefined : 'translateY(-100%)' }}
            className="pointer-events-none fixed z-[100] rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-xl shadow-slate-900/10 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
          >
            <AdStatusDetails lead={lead} />
          </div>,
          document.body,
        )}
    </>
  );
}
