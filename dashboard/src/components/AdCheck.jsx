import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Radar, Square } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { Button, Modal } from './ui';
import { AD_STATUS, AD_STATUS_ORDER } from './AdStatus';

// "Check ads" — is each page running ads right now (server: adCheck.js, adCheckRoutes.js). A check runs in the
// background on the server; the page follows it with a progress toast and picks it up again after a reload.

const TOAST_ID = 'ad-check';

/** The header pill: a check running for this account — how far it is; a click opens Ad Tracker → Live check. */
export function AdCheckPill() {
  const [b, setB] = useState(null);
  useEffect(() => {
    let live = true;
    let t;
    const loop = async () => {
      if (!document.hidden) {
        try {
          const d = await api('/ad-check');
          if (live) setB(d.current?.state === 'running' ? d.current : null);
        } catch {
          /* try again later */
        }
      }
      if (live) t = setTimeout(loop, b ? 10000 : 60000);
    };
    loop();
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!b]);
  if (!b) return null;
  const pct = b.total ? Math.min(100, Math.floor((b.done / b.total) * 100)) : 0;
  return (
    <Link
      to="/ad-tracker?tab=live"
      title={`Checking ads: ${formatNumber(b.done)} of ${formatNumber(b.total)} pages — open the Live check`}
      className="inline-flex h-9 items-center gap-2 rounded-full bg-emerald-50 px-3 text-xs font-bold text-emerald-800 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30"
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70" />
        <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <span className="hidden sm:inline">Checking ads</span>
      <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-emerald-200/70 sm:block dark:bg-emerald-500/20" aria-hidden="true">
        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(4, pct)}%` }} />
      </span>
      <span className="tabular-nums">{pct}%</span>
    </Link>
  );
}
const resultLine = (r) => (r ? AD_STATUS_ORDER.filter((k) => r[k]).map((k) => `${formatNumber(r[k])} ${AD_STATUS[k].label.toLowerCase()}`).join(' · ') : '');

function CheckProgress({ b, onStop }) {
  const pct = b.total ? Math.min(100, Math.round((b.done / b.total) * 100)) : 0;
  return (
    <div className="mt-1 w-64 max-w-full">
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Pages checked">
        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs tabular-nums text-slate-500">
        <span>{formatNumber(b.done)} of {formatNumber(b.total)} pages ({pct}%)</span>
        <button type="button" onClick={onStop} className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline">
          <Square className="h-3 w-3" aria-hidden="true" /> Stop
        </button>
      </div>
      <div className="text-[11px] text-slate-400">Runs on the server — close this box any time; Ad Tracker → Live check shows it.</div>
    </div>
  );
}

/** The account's ad check: can it start one, the running one (followed with a toast), start / stop. */
export function useAdCheck({ onDone } = {}) {
  const [info, setInfo] = useState({ allowed: false, current: null, engine: null });
  const follow = useRef(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const stop = useCallback(async (id) => {
    try {
      const b = await api(`/ad-check/batches/${id}`, { method: 'DELETE' });
      follow.current++;
      toast.message('Ad check stopped', { id: TOAST_ID, description: `${formatNumber(b.done)} of ${formatNumber(b.total)} pages were checked`, duration: 5000 });
      setInfo((i) => ({ ...i, current: null }));
      doneRef.current?.();
    } catch (e) {
      toast.error(e.message);
    }
  }, []);

  const track = useCallback(
    (b) => {
      const me = ++follow.current;
      // no floating progress box: a running check shows in one fixed place — the header pill (AdCheckPill) and
      // Ad Tracker → Live check; only its end is told in a short message
      const show = () => {};
      const step = async (x) => {
        if (me !== follow.current) return;
        if (x.state !== 'running') {
          setInfo((i) => ({ ...i, current: null }));
          if (x.state === 'done') {
            toast.success(`Ad check done — ${formatNumber(x.total)} pages`, { id: TOAST_ID, duration: 8000, description: resultLine(x.result) });
          }
          doneRef.current?.();
          return;
        }
        setInfo((i) => ({ ...i, current: x }));
        show(x);
        setTimeout(async () => {
          try {
            step(await api(`/ad-check/batches/${x.id}`));
          } catch {
            setTimeout(() => step(x), 5000);
          }
        }, 3000);
      };
      step(b);
    },
    [stop],
  );

  useEffect(() => {
    let live = true;
    api('/ad-check')
      .then((d) => {
        if (!live) return;
        setInfo({ allowed: !!d.allowed, current: d.current?.state === 'running' ? d.current : null, engine: d.engine || null });
        if (d.current?.state === 'running') track(d.current);
      })
      .catch(() => {});
    return () => {
      live = false;
      follow.current++; // stop following when the page goes away (the toast stays until it is replaced)
    };
  }, [track]);

  const start = useCallback(
    async ({ projectId = null, only = 'unchecked', category = '' }) => {
      try {
        const b = await api('/ad-check/batches', { method: 'POST', body: { projectId, only, category } });
        if (!b.total) {
          toast.info(only === 'unchecked' ? 'Every page here is already checked — choose “Check all again”' : 'No pages to check');
          return false;
        }
        track(b);
        return true; // started
      } catch (e) {
        toast.error(e.message);
        return false;
      }
    },
    [track],
  );
  // the engine's state again (after it was switched on / off, or given IPs)
  const refreshEngine = useCallback(() => api('/ad-check').then((d) => setInfo((i) => ({ ...i, engine: d.engine || null }))).catch(() => {}), []);
  return { ...info, start, stop, refreshEngine };
}

/** The leads of a project (or all) by ad status — each number opens those leads. */
export function AdStatusCounts({ projectId = null, refreshKey = 0, compact = false }) {
  const [c, setC] = useState(null);
  useEffect(() => {
    let live = true;
    api(`/ad-check/counts${projectId ? `?projectId=${projectId}` : ''}`)
      .then((d) => live && setC(d))
      .catch(() => live && setC(null));
    return () => {
      live = false;
    };
  }, [projectId, refreshKey]);
  const total = c ? AD_STATUS_ORDER.reduce((n, k) => n + (c[k] || 0), 0) : 0;
  // the two groups: leads we have Ad Library data for (seen in a search, or checked) vs leads never checked
  const withData = c ? (c.live || 0) + (c.ran || 0) + (c.none || 0) : 0;
  const q = projectId ? `&project=${projectId}` : '';
  const groups = [
    { key: 'with', to: `/leads?ads=live,ran,none${q}`, n: withData, label: 'With Ad Library data', hint: 'Ads seen in the Ad Library, or checked', cls: 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10', num: 'text-emerald-700 dark:text-emerald-300' },
    { key: 'without', to: `/leads?ads=unchecked${q}`, n: c?.unchecked || 0, label: 'No Ad Library data', hint: 'Lead only — ads never checked', cls: 'border-dashed border-slate-300 bg-white hover:bg-slate-50 dark:border-white/20 dark:bg-transparent dark:hover:bg-white/5', num: 'text-slate-700 dark:text-slate-200' },
  ];
  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {groups.map((g) => (
          <Link key={g.key} to={g.to} className={cn('rounded-xl border p-2.5 transition', g.cls)} title={`Open these leads — ${g.hint.toLowerCase()}`}>
            <span className={cn('block text-lg font-bold tabular-nums leading-tight', g.num)}>{c ? formatNumber(g.n) : '…'}</span>
            <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">{g.label}</span>
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">{c && total ? `${Math.round((g.n / total) * 100)}% · ` : ''}{g.hint}</span>
          </Link>
        ))}
      </div>
      {/* the share of each status as one bar */}
      <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true">
        {c &&
          total > 0 &&
          AD_STATUS_ORDER.map((k) => (c[k] ? <div key={k} className={cn('h-full', AD_STATUS[k].dot)} style={{ width: `${(c[k] / total) * 100}%` }} /> : null))}
      </div>
      <ul className={cn('mt-2 grid gap-1', compact ? 'grid-cols-2' : 'grid-cols-2')}>
        {AD_STATUS_ORDER.map((k) => (
          <li key={k}>
            <Link
              to={`/leads?ads=${k}${projectId ? `&project=${projectId}` : ''}`}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition hover:bg-slate-50 dark:hover:bg-white/5"
              title={`Open the leads: ${AD_STATUS[k].long.toLowerCase()}`}
            >
              <span className={cn('h-2 w-2 shrink-0 rounded-full', AD_STATUS[k].dot)} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{AD_STATUS[k].label}</span>
              <span className="font-semibold tabular-nums">{c ? formatNumber(c[k] || 0) : '…'}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Check ads" dialog: a project or every project; only the ones never checked, or all again. */
export function AdCheckDialog({ open, onClose, projectId = null, projectName = '', onStart }) {
  const [only, setOnly] = useState('unchecked');
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setOnly('unchecked');
    setC(null);
    api(`/ad-check/counts${projectId ? `?projectId=${projectId}` : ''}`).then(setC).catch(() => {});
  }, [open, projectId]);
  const total = c ? AD_STATUS_ORDER.reduce((n, k) => n + (c[k] || 0), 0) : null;
  const options = [
    ['unchecked', 'Only the ones not checked yet', c ? `${formatNumber(c.unchecked)} leads` : '…', 'Pasted links and pages never checked — the quickest way to sort them'],
    ['all', 'Check every lead again', total != null ? `${formatNumber(total)} leads` : '…', 'Refreshes who is running ads right now — takes longer'],
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={projectId ? `Check ads — ${projectName || 'this project'}` : 'Check ads — all projects'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onStart({ projectId, only });
              setBusy(false);
              onClose();
            }}
          >
            <Radar className="h-4 w-4" /> Start checking
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
        Each page is looked up in the Meta Ad Library: is it running ads right now? It runs in the background on the server — about one page a second —
        and every lead gets its tag: <b>Live ads</b>, <b>Ran before</b> or <b>No ads</b>.
      </p>
      <fieldset className="space-y-2">
        <legend className="sr-only">Which leads</legend>
        {options.map(([v, label, n, help]) => (
          <label
            key={v}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition',
              only === v ? 'border-indigo-300 bg-indigo-50/60 dark:border-indigo-500/40 dark:bg-indigo-500/10' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5',
            )}
          >
            <input type="radio" name="ad-check-only" value={v} checked={only === v} onChange={() => setOnly(v)} className="mt-1 accent-indigo-600" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                {label} <span className="text-xs font-semibold tabular-nums text-slate-500">{n}</span>
              </span>
              <span className="mt-0.5 block text-xs text-slate-500">{help}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}
