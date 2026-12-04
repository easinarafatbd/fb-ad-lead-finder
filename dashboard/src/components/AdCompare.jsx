// Ad Tracker → Compare: two check rounds side by side, page by page — who started running ads, who stopped, who
// kept going (server: adCheck.js compareRounds). Each group opens its pages and downloads as CSV.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Download, ExternalLink, Minus, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import { api, download, qs } from '../lib/api';
import { cn, formatNumber, safeUrl } from '../lib/utils';
import { Badge, Button, Skeleton } from './ui';

const GROUPS = [
  ['started', 'Started ads', 'No ads before → running now', TrendingUp, 'text-emerald-700 dark:text-emerald-300', 'ring-emerald-300 dark:ring-emerald-500/40'],
  ['stopped', 'Stopped ads', 'Running before → no ads now', TrendingDown, 'text-rose-700 dark:text-rose-300', 'ring-rose-300 dark:ring-rose-500/40'],
  ['continued', 'Still running', 'Running in both rounds', Zap, 'text-indigo-700 dark:text-indigo-300', 'ring-indigo-300 dark:ring-indigo-500/40'],
  ['quiet', 'Still no ads', 'No ads in both rounds', Minus, 'text-slate-600 dark:text-slate-300', 'ring-slate-300 dark:ring-white/20'],
  ['notCompared', 'Not compared', 'In one round only, or the check could not tell', Minus, 'text-slate-500', 'ring-slate-300 dark:ring-white/20'],
];
const STATUS = { live: ['Running', 'emerald'], ran: ['Ran before', 'amber'], none: ['No ads', 'slate'], noid: ['No page', 'slate'], failed: ['Failed', 'rose'] };
const ONLY = { checked: 'With Ad Library data', unchecked: 'No Ad Library data', all: 'Every lead' };
const when = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const comparable = (r) => r.state !== 'running' && Object.values(r.counts || {}).some(Boolean);

function Result({ x }) {
  if (!x) return <span className="text-xs text-slate-400">not checked</span>;
  const [label, tone] = STATUS[x.status] || [x.status, 'slate'];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={tone}>{label}</Badge>
      {x.status === 'live' && <span className="text-xs tabular-nums text-slate-500">{formatNumber(x.ads)} ads</span>}
    </span>
  );
}

function CatBars({ title, rows, bar }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      {!rows.length ? (
        <p className="mt-2 text-xs text-slate-500">None.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex justify-between gap-3 text-xs">
                <span className="truncate font-medium">{r.name}</span>
                <b className="tabular-nums">{formatNumber(r.n)}</b>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                <div className={cn('h-full rounded-full', bar)} style={{ width: `${(r.n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdCompare({ projectId, category, names }) {
  const [rounds, setRounds] = useState(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [group, setGroup] = useState('started');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRounds(null);
    api(`/ad-check/rounds?${qs({ projectId, category })}`).then(
      (x) => {
        const list = x.rounds.filter(comparable);
        setRounds(list);
        setB(list[0]?.id || '');
        setA(list[1]?.id || '');
      },
      () => setRounds([]),
    );
  }, [projectId, category]);
  useEffect(() => setPage(1), [a, b, group]);
  useEffect(() => {
    if (!a || !b || a === b) return setD(null);
    let live = true;
    setD((x) => (x && x.a.id === a && x.b.id === b ? x : null));
    api(`/ad-check/compare?${qs({ a, b, group, page })}`).then((x) => live && setD(x), (e) => live && (toast.error(e.message), setD(null)));
    return () => {
      live = false;
    };
  }, [a, b, group, page]);

  const label = useMemo(() => (r) => `${when(r.createdAt)} · ${r.projectId ? names.get(r.projectId) || 'A project' : 'All projects'}${r.category ? ` · ${r.category}` : ''} · ${formatNumber(r.total)} pages`, [names]);
  const csv = async () => {
    setBusy(true);
    try {
      await download(`/ad-check/compare.csv?${qs({ a, b, group })}`, `ad-rounds-${group}.csv`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!rounds) return <Skeleton className="h-64" />;
  if (rounds.length < 2) {
    return (
      <section className="card p-8 text-center">
        <h2 className="font-display text-lg font-bold">Two rounds are needed</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          {rounds.length ? 'There is one finished round so far.' : 'No finished round yet.'} Run a check from the Overview tab now, and again later (next week, next month) —
          then compare them here: who started running ads, who stopped, who kept going.
        </p>
      </section>
    );
  }

  const g = d?.groups;
  const active = GROUPS.find(([k]) => k === group);
  return (
    <div className="space-y-5">
      <section className="card grid gap-4 p-4 md:grid-cols-[1fr_auto_1fr] md:items-end" aria-label="Rounds to compare">
        <div>
          <label htmlFor="cmp-a" className="label">Earlier round</label>
          <select id="cmp-a" className="input h-10 w-full text-sm" value={a} onChange={(e) => setA(e.target.value)}>
            {rounds.map((r) => <option key={r.id} value={r.id} disabled={r.id === b}>{label(r)}</option>)}
          </select>
        </div>
        <ArrowRight className="mx-auto hidden h-5 w-5 text-slate-400 md:mb-2.5 md:block" aria-hidden="true" />
        <div>
          <label htmlFor="cmp-b" className="label">Later round</label>
          <select id="cmp-b" className="input h-10 w-full text-sm" value={b} onChange={(e) => setB(e.target.value)}>
            {rounds.map((r) => <option key={r.id} value={r.id} disabled={r.id === a}>{label(r)}</option>)}
          </select>
        </div>
      </section>

      {!d ? (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">{GROUPS.map(([k]) => <Skeleton key={k} className="h-28" />)}</div>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {when(d.a.createdAt)} ({ONLY[d.a.only] || d.a.only}) → {when(d.b.createdAt)} ({ONLY[d.b.only] || d.b.only}). Only pages checked in both rounds are compared.
          </p>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="Groups">
            {GROUPS.map(([k, title, hint, Icon, cls, ring]) => (
              <button
                key={k}
                type="button"
                aria-pressed={group === k}
                onClick={() => setGroup(k)}
                className={cn('card p-4 text-left transition hover:-translate-y-0.5', group === k && `ring-2 ${ring}`)}
              >
                <span className={cn('flex items-center gap-1.5 text-sm font-semibold', cls)}><Icon className="h-4 w-4" aria-hidden="true" /> {title}</span>
                <span className="mt-1 block font-display text-3xl font-extrabold tabular-nums">{formatNumber(g[k].n)}</span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {k === 'continued' && g[k].n ? `ads now ${formatNumber(g[k].aAds)} → ${formatNumber(g[k].bAds)}` : hint}
                </span>
              </button>
            ))}
          </div>

          {(d.categories.started.length > 0 || d.categories.stopped.length > 0) && (
            <section className="card grid gap-6 p-5 md:grid-cols-2" aria-label="Categories">
              <CatBars title="Categories that started ads" rows={d.categories.started} bar="bg-emerald-500" />
              <CatBars title="Categories that stopped ads" rows={d.categories.stopped} bar="bg-rose-400" />
            </section>
          )}

          <section className="card p-5" aria-labelledby="cmp-list">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="cmp-list" className="font-display font-bold">{active[1]} <span className="text-sm font-semibold text-slate-400">{formatNumber(g[group].n)}</span></h3>
              <Button size="sm" className="ml-auto" loading={busy} disabled={!g[group].n} onClick={csv}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> CSV with contacts
              </Button>
            </div>
            {!d.rows.length ? (
              <p className="py-8 text-center text-sm text-slate-500">No pages in this group.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-semibold">Page</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Category</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Earlier</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Later</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {d.rows.map((r) => (
                      <tr key={r.pageId}>
                        <td className="max-w-[260px] px-3 py-2">
                          {safeUrl(r.url) ? (
                            <a href={safeUrl(r.url)} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium hover:text-indigo-600">
                              <span className="truncate">{r.name}</span> <ExternalLink className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="truncate font-medium">{r.name}</span>
                          )}
                        </td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-xs text-slate-500">{r.category || '—'}</td>
                        <td className="px-3 py-2"><Result x={r.a} /></td>
                        <td className="px-3 py-2"><Result x={r.b} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {d.pages > 1 && (
              <nav className="mt-4 flex items-center justify-end gap-2 text-sm" aria-label="Pages">
                <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <span className="tabular-nums text-slate-500">{page} / {d.pages}</span>
                <Button size="sm" disabled={page >= d.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </nav>
            )}
          </section>
        </>
      )}
    </div>
  );
}
