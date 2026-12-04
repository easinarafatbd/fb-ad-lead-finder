import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Check, ChevronDown, Radar, Save } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { Button, Skeleton } from './ui';

// Settings → Ad check (admin): the Ad check engine's own IPs first; then the automatic re-check — one line while it
// is off (checks are started from the Ad Tracker), its numbers and the rule while it is on
// (server: adCheck.js, /api/ad-check/admin). Where every page stands lives in the Ad Tracker.

const FIELDS = [
  ['liveDays', 'Running ads', 'days', 'Pages running ads are checked again after this many days'],
  ['idleDays', 'No ads now', 'days', 'Pages with no ads now (ran before, or never) — again after this many days'],
  ['sleepDays', 'Quiet pages', 'days', 'No ads several checks in a row — checked less often, after this many days'],
  ['sleepAfter', '“Quiet” after', 'checks', 'How many checks in a row without ads make a page quiet'],
  ['perDay', 'Automatic checks a day', 'pages', 'At most this many automatic checks a day (manual “Check ads” is not counted)'],
  ['lanes', 'Pages at the same time', 'pages', 'More = faster, but uses more of the Ad Library IPs (searches always go first)'],
];

// the three ready schedules for the automatic re-check (Normal = the defaults)
const SCHEDULES = [
  { id: 'often', name: 'Often', hint: 'Fresh news fast — uses the IPs most', values: { liveDays: 7, idleDays: 15, sleepDays: 30, sleepAfter: 3, perDay: 8000 } },
  { id: 'normal', name: 'Normal', hint: 'The balance — recommended', values: { liveDays: 15, idleDays: 30, sleepDays: 60, sleepAfter: 3, perDay: 6000 } },
  { id: 'rarely', name: 'Rarely', hint: 'Light on the IPs — slower news', values: { liveDays: 30, idleDays: 60, sleepDays: 90, sleepAfter: 3, perDay: 3000 } },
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
  const on = d.settings.auto;
  // which of the three schedules is set now ('custom' = the admin's own numbers)
  const current = SCHEDULES.find((p) => Object.entries(p.values).every(([k, v]) => Number(d.settings[k]) === v))?.id || 'custom';

  return (
    <div className="space-y-6">
      {/* 1. the engine's own IPs — the setting that matters for every check */}
      <EngineIps d={d} onSaved={(x) => setD(x)} />

      {/* 2. the automatic re-check: one line while it is off (checks are started from the Ad Tracker) */}
      <section className={cn('card p-6 transition', on && 'ring-1 ring-emerald-200 dark:ring-emerald-500/30')}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', on ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
              <Radar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display font-bold">Automatic ad check <span className={cn('ml-1 text-xs font-semibold', on ? 'text-emerald-600' : 'text-slate-400')}>{on ? 'On' : 'Off'}</span></h2>
              <p className="mt-0.5 max-w-xl text-xs text-slate-500">
                {on
                  ? `Pages are checked again by themselves, by the rule below — up to ${formatNumber(d.settings.perDay)} a day.`
                  : 'Optional. Start checks yourself from the Ad Tracker — each one is kept as its own round. Turn this on only to re-check pages by themselves on a schedule.'}
              </p>
              {!on && (
                <Link to="/ad-tracker" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                  Open the Ad Tracker <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              )}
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

        {/* while it is on: what it is doing */}
        {on && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ['Checking now', d.running, ''],
              ['Checked today', d.today.auto + d.today.manual, d.today.failed ? `${formatNumber(d.today.failed)} could not be reached` : ''],
              ['Waiting for their turn', d.waiting.due, 'pages whose next check is due (every account)'],
            ].map(([k, v, hint]) => (
              <div key={k} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-white/5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{k}</p>
                <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums">{formatNumber(v)}</p>
                {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
              </div>
            ))}
          </div>
        )}

        {/* how often: three choices, one click each; your own numbers only behind "Set my own numbers" */}
        <div className="mt-6">
          <h3 className="text-sm font-semibold">
            How often pages are checked again {!on && <span className="font-normal text-slate-400">— used when the switch is on</span>}
          </h3>
          <div role="radiogroup" aria-label="How often" className="mt-3 grid gap-3 sm:grid-cols-3">
            {SCHEDULES.map((p) => {
              const picked = current === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  disabled={busy === 'rule'}
                  onClick={() => !picked && save(p.values, 'rule')}
                  className={cn(
                    'rounded-2xl border p-4 text-left transition',
                    picked ? 'border-indigo-400 bg-indigo-50/60 ring-2 ring-indigo-500/20 dark:border-indigo-400/60 dark:bg-indigo-500/10' : 'border-slate-200 hover:border-indigo-300 dark:border-white/10',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold">{p.name}</span>
                    {picked && <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{p.hint}</span>
                  <span className="mt-3 block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />Running ads — every <b>{p.values.liveDays} days</b></span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />No ads — every <b>{p.values.idleDays} days</b></span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />Quiet for a long time — every <b>{p.values.sleepDays} days</b></span>
                  </span>
                  <span className="mt-3 block text-[11px] text-slate-400">At most {formatNumber(p.values.perDay)} pages a day</span>
                </button>
              );
            })}
          </div>
          {current === 'custom' && (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
              Your own numbers: running ads every <b>{d.settings.liveDays} days</b>, no ads every <b>{d.settings.idleDays} days</b>, quiet pages every{' '}
              <b>{d.settings.sleepDays} days</b>, at most <b>{formatNumber(d.settings.perDay)}</b> a day.
            </p>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            A page that runs ads is worth watching closely; a page with no ads is looked at less often, and one that stays quiet ({d.settings.sleepAfter} checks in a row with no ads) even less.
            This saves the IPs for the pages that matter.
          </p>
        </div>

        <details className="group mt-4">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            Set my own numbers <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="mt-3 rounded-xl border border-slate-200 p-4 dark:border-white/10">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.filter(([k]) => !(k === 'lanes' && d.engine?.own)).map(([k, label, unit, help]) => (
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
          </div>
        </details>
      </section>
    </div>
  );
}
