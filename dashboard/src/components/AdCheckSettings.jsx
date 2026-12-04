import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Radar, RefreshCw, Save } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { Button, Skeleton } from './ui';
import { AD_STATUS, AD_STATUS_ORDER } from './AdStatus';

// Settings → Ad check (admin): the automatic re-check with the mixed rule, its switch and its numbers
// (server: adCheck.js, /api/ad-check/admin).

const FIELDS = [
  ['liveDays', 'Running ads', 'days', 'Pages running ads are checked again after this many days'],
  ['idleDays', 'No ads now', 'days', 'Pages with no ads now (ran before, or never) — again after this many days'],
  ['sleepDays', 'Quiet pages', 'days', 'No ads several checks in a row — checked less often, after this many days'],
  ['sleepAfter', '“Quiet” after', 'checks', 'How many checks in a row without ads make a page quiet'],
  ['perDay', 'Automatic checks a day', 'pages', 'At most this many automatic checks a day (manual “Check ads” is not counted)'],
  ['lanes', 'Pages at the same time', 'pages', 'More = faster, but uses more of the Ad Library IPs (searches always go first)'],
];

/** The Ad check's own IPs: a separate engine that never takes the searches' IPs (server: proxies.js adCheckReserved). */
function EngineIps({ d, onSaved }) {
  const e = d.engine || { own: false, ips: 0, reserve: 0, mainIps: 0 };
  const [n, setN] = useState(String(e.reserve));
  const [busy, setBusy] = useState(false);
  useEffect(() => setN(String(e.reserve)), [e.reserve]);
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await api('/ad-check/admin/engine', { method: 'PUT', body: { reserve: Number(n) || 0 } }));
      toast.success(Number(n) ? `${n} IPs set aside for the Ad check` : 'The Ad check shares the IPs again');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display font-bold">Its own engine</h2>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', e.own ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300')}>
          {e.own ? `Own IPs: ${e.ips} · ${e.lanes} pages at a time` : 'Shares the IPs with the searches'}
        </span>
      </div>
      <p className="mt-0.5 max-w-2xl text-xs text-slate-500">
        Set some static IPs aside for the Ad check alone. The searches and the page reader then never use them, and a big re-check (tens of thousands of
        pages) runs at full speed without slowing the main engine. Without a proxy Facebook blocks the server after a dozen pages, so the check always needs IPs.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="ac-reserve" className="label">IPs only for the Ad check</label>
          <input id="ac-reserve" type="number" min={0} max={50} className="input w-40 tabular-nums" value={n} onChange={(x) => setN(x.target.value)} aria-describedby="ac-reserve-help" />
        </div>
        <Button variant="primary" loading={busy} disabled={Number(n) === e.reserve} onClick={save}>
          <Save className="h-4 w-4" /> Save
        </Button>
      </div>
      <p id="ac-reserve-help" className="mt-1.5 text-[11px] text-slate-500">
        Up to 50. Every 6 IPs carry one page at a time (50 IPs → 8 pages at once, about 3 pages a second), each IP used in turn. 0 = share them (like before).
        The last IPs of the static list are taken, at most half of it. The main engine keeps {formatNumber(e.mainIps)} IPs.
      </p>
    </section>
  );
}

export default function AdCheckSettings() {
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState('');
  const load = () =>
    api('/ad-check/admin')
      .then((x) => {
        setD(x);
        setForm((f) => f || x.settings);
      })
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  if (!d || !form) return <Skeleton className="h-96" />;

  const save = async (patch, what) => {
    setBusy(what);
    try {
      const x = await api('/ad-check/admin', { method: 'PUT', body: patch });
      setD(x);
      setForm(x.settings);
      toast.success(what === 'auto' ? (x.settings.auto ? 'Automatic ad check is on' : 'Automatic ad check is off') : 'Saved');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const dirty = FIELDS.some(([k]) => Number(form[k]) !== Number(d.settings[k]));
  const total = AD_STATUS_ORDER.reduce((n, k) => n + (d.pages[k] || 0), 0);
  const maxDay = Math.max(1, ...d.days.map((x) => x.auto + x.manual));
  const on = d.settings.auto;

  return (
    <div className="space-y-6">
      {/* the switch */}
      <section className={cn('card p-6 transition', on && 'ring-1 ring-emerald-200 dark:ring-emerald-500/30')}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', on ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
              <Radar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display font-bold">Automatic ad check</h2>
              <p className="mt-0.5 max-w-xl text-xs text-slate-500">
                Every page is looked up in the Meta Ad Library again and again, so each lead always shows whether it is running ads now — and how many
                ads it ran each month. Runs in the background behind the keyword searches.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Automatic ad check"
            disabled={busy === 'auto'}
            onClick={() => save({ auto: !on }, 'auto')}
            className={cn('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20', busy === 'auto' && 'opacity-60')}
          >
            <span className={cn('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} />
          </button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          {[
            ['Checking now', d.running],
            ['Checked today', d.today.auto + d.today.manual],
            ['Waiting (manual)', d.waiting.manual],
            ['Due (automatic)', d.waiting.due],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{k}</p>
              <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums">{formatNumber(v)}</p>
            </div>
          ))}
        </div>
        {!on && d.waiting.due > 0 && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            {formatNumber(d.waiting.due)} pages are due for a check. Turn the switch on and they are checked — up to {formatNumber(d.settings.perDay)} a day.
          </p>
        )}
        {d.today.failed > 0 && <p className="mt-3 text-xs text-slate-500">{formatNumber(d.today.failed)} checks could not reach the Ad Library today — they are tried again later.</p>}
      </section>

      <EngineIps d={d} onSaved={(x) => setD(x)} />

      {/* the mixed rule */}
      <section className="card p-6">
        <h2 className="font-display font-bold">The rule — how often a page is checked</h2>
        <p className="mt-0.5 text-xs text-slate-500">Pages that advertise are checked more often; pages that stay quiet less often. Changes apply after Save.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {FIELDS.map(([k, label, unit, help]) => (
            <div key={k}>
              <label htmlFor={`ac-${k}`} className="label">{label}</label>
              <div className="relative">
                <input
                  id={`ac-${k}`}
                  type="number"
                  min={1}
                  className="input pr-16 tabular-nums"
                  value={form[k] ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">{unit}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{help}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-2">
          <Button variant="primary" disabled={!dirty} loading={busy === 'rule'} onClick={() => save(Object.fromEntries(FIELDS.map(([k]) => [k, Number(form[k])])), 'rule')}>
            <Save className="h-4 w-4" /> Save
          </Button>
          {dirty && <Button variant="ghost" onClick={() => setForm(d.settings)}>Undo</Button>}
        </div>
      </section>

      {/* where every page stands */}
      <section className="card p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold">All pages</h2>
            <p className="mt-0.5 text-xs text-slate-500">Every page in the system, shared by all accounts — one check serves everyone who has it</p>
          </div>
          <Button variant="ghost" size="sm" onClick={load}><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>
        </div>
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true">
          {AD_STATUS_ORDER.map((k) => (d.pages[k] ? <div key={k} className={cn('h-full', AD_STATUS[k].dot)} style={{ width: `${(d.pages[k] / Math.max(1, total)) * 100}%` }} /> : null))}
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-4">
          {AD_STATUS_ORDER.map((k) => (
            <li key={k} className="flex items-center gap-2 text-sm">
              <span className={cn('h-2.5 w-2.5 rounded-full', AD_STATUS[k].dot)} aria-hidden="true" />
              <span className="text-slate-600 dark:text-slate-300">{AD_STATUS[k].label}</span>
              <span className="ml-auto font-semibold tabular-nums">{formatNumber(d.pages[k] || 0)}</span>
            </li>
          ))}
        </ul>

        {d.days.length > 0 && (
          <div className="mt-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Checks per day — last 14 days</p>
            <div className="mt-2 flex h-24 items-end gap-1.5">
              {d.days.map((x) => (
                <div key={x.day} className="flex h-full flex-1 flex-col justify-end" title={`${x.day}: ${x.auto} automatic, ${x.manual} manual, ${x.failed} failed · ${x.live} running ads`}>
                  <div className="w-full rounded-t bg-indigo-400 dark:bg-indigo-500" style={{ height: `${(x.manual / maxDay) * 100}%` }} />
                  <div className="w-full bg-emerald-500" style={{ height: `${(x.auto / maxDay) * 100}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex items-center gap-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> automatic</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-indigo-400" /> manual</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
