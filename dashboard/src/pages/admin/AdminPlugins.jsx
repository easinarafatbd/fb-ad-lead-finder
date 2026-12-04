// Admin → Plugins: which plugins customers see and who may turn them on; what the Google Ads collector is doing.
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Puzzle } from 'lucide-react';
import { api } from '../../lib/api';
import { PLUGINS } from '../../lib/plugins';
import { cn, formatNumber, timeAgo } from '../../lib/utils';
import { Badge, PageHeader, Skeleton } from '../../components/ui';

const ACCESS_TEXT = {
  everyone: 'Everyone (free plan too)',
  paid: 'Paid plans only',
  team: 'The team only',
};

function GoogleAdsStatus() {
  const [d, setD] = useState(null);
  const load = useCallback(() => api('/admin/google-ads').then(setD, () => {}), []);
  useEffect(() => {
    load();
    const t = setInterval(() => !document.hidden && load(), 10000);
    return () => clearInterval(t);
  }, [load]);
  if (!d) return <Skeleton className="h-40" />;
  const g = d.google;
  const cells = [
    ['BD advertisers known', d.advertisers],
    ['Advertising now', d.active],
    ['Websites linked', d.sites],
    ['Websites with contacts', d.withContact],
    ['Google calls today', g.requestsToday],
    ['Captchas today', g.blockedToday],
  ];
  return (
    <section className="card p-5" aria-labelledby="ga-status">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="ga-status" className="font-display text-lg font-bold">Google Ads collector</h2>
        {g.resting ? <Badge tone="amber" dot>Resting — Google asked to slow down</Badge> : d.line.length ? <Badge tone="indigo" dot="pulse">Working</Badge> : <Badge tone="slate">Idle</Badge>}
        <span className="ml-auto text-xs text-slate-500">{d.proxies ? `${d.proxies} proxies in use` : 'No proxies — calls go from the server’s own IP (Google blocks it fast)'}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cells.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
            <dt className="text-[11px] font-semibold text-slate-500">{k}</dt>
            <dd className="mt-0.5 font-display text-xl font-extrabold tabular-nums">{formatNumber(v)}</dd>
          </div>
        ))}
      </dl>
      {g.lastBlockAt && <p className="mt-3 text-xs text-slate-500">Last captcha: {timeAgo(g.lastBlockAt)}</p>}
      <h3 className="mt-5 text-sm font-semibold">In line ({d.line.length})</h3>
      {d.line.length ? (
        <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-white/5">
          {d.line.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
              <Badge tone={s.state === 'running' ? 'indigo' : 'amber'}>{s.state === 'running' ? 'Running' : 'Waiting'}</Badge>
              <span className="font-medium">{s.name}</span>
              <span className="text-xs text-slate-500">{s.done}/{s.total} keywords · {s.found} found{s.step ? ` · ${s.step}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-slate-500">Nothing running.</p>
      )}
    </section>
  );
}

export default function AdminPlugins() {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    api('/admin/plugins').then(setD, (e) => toast.error(e.message));
  }, []);
  const save = async (id, body) => {
    setBusy(id);
    try {
      setD(await api(`/admin/plugins/${id}`, { method: 'PUT', body }));
      toast.success('Saved');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  return (
    <div>
      <PageHeader icon={Puzzle} eyebrow="Admin" title="Plugins" subtitle="Extra tools customers turn on from their Plugins page. Choose who can see and use each one." />
      <div className="space-y-6">
        {!d ? (
          <Skeleton className="h-32" />
        ) : (
          <ul className="space-y-3">
            {d.plugins.map((p) => {
              const Icon = PLUGINS[p.id]?.icon || Puzzle;
              return (
                <li key={p.id} className={cn('card flex flex-wrap items-center gap-4 p-5', busy === p.id && 'opacity-60')}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.short}</p>
                    <p className="mt-1 text-xs text-slate-500">Turned on by <b>{formatNumber(p.installs)}</b> account{p.installs === 1 ? '' : 's'}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={!!p.published} disabled={busy === p.id} onChange={(e) => save(p.id, { published: e.target.checked })} />
                    Published
                  </label>
                  <div>
                    <label htmlFor={`acc-${p.id}`} className="sr-only">Who can use it</label>
                    <select id={`acc-${p.id}`} className="input h-9 w-auto text-sm" value={p.access} disabled={busy === p.id} onChange={(e) => save(p.id, { access: e.target.value })}>
                      {d.access.map((a) => <option key={a} value={a}>{ACCESS_TEXT[a] || a}</option>)}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <GoogleAdsStatus />
      </div>
    </div>
  );
}
