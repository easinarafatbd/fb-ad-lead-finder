// Google Ads plugin — Dashboard: what is running now, how fast, what was found, and the live feed.
// (Google Ads collection needs no proxies of yours, so there are no proxy panels here.)
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Activity, ArrowRight, CheckCircle2, Clock, FolderOpen, Gauge, Globe, Phone, Plus, Radio, Search, Users, XCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { cn, formatNumber, timeAgo } from '../../lib/utils';
import { Badge, Button, EmptyState, KpiCard, PageHeader, Skeleton } from '../../components/ui';
import { SearchRow, approxAds, isLive, stopSearch, usePoll } from './shared';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const mins = (m) => (m == null ? '…' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** the search being run (or waiting): progress, step, speed */
function NowCard({ s, onStop }) {
  const p = pct(s.done, s.total);
  const waiting = s.state === 'queued';
  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
            <Search className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-bold leading-tight" title={s.keywords.join(', ')}>{s.name}</h3>
            <p className="text-xs text-slate-500">{waiting ? (s.place > 0 ? `In line — ${s.place} search${s.place > 1 ? 'es' : ''} before it` : 'Starting…') : `Started ${timeAgo(s.startedAt)}`}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={waiting ? 'amber' : 'indigo'} dot={waiting ? undefined : 'pulse'}>{waiting ? 'Waiting' : 'Running'}</Badge>
          <Button size="sm" onClick={() => onStop(s)} className="text-rose-600">Stop</Button>
        </div>
      </div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold tabular-nums">{s.done} / {s.total} keywords</span>
        <span className="tabular-nums text-slate-500">{p}%</span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label="Keywords searched">
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-700" style={{ width: `${Math.max(2, p)}%` }} />
      </div>
      {s.step && <p className="mt-2 truncate text-xs text-slate-500" aria-live="polite">{s.step}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['New leads', formatNumber(s.found)],
          ['Keywords / hour', s.kwPerHour ?? '…'],
          ['Leads / hour', s.leadsPerHour ?? '…'],
          ['Time left', waiting ? '—' : mins(s.etaMin)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{k}</dt>
            <dd className="mt-0.5 font-display text-lg font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** leads found per day, the last 14 days */
function PerDay({ data }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((n, d) => n + d.n, 0);
  return (
    <section className="card p-5" aria-labelledby="ga-days">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="ga-days" className="font-display font-bold">Leads found per day</h2>
        <span className="text-xs text-slate-500">{formatNumber(total)} in 14 days</span>
      </div>
      <div className="flex h-28 items-end gap-1.5" role="img" aria-label={`Leads per day: ${data.map((d) => `${d.day} ${d.n}`).join(', ')}`}>
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${new Date(`${d.day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}: ${d.n}`}>
            <div className={cn('w-full rounded-t-md transition-colors', d.n ? 'bg-indigo-500/80 group-hover:bg-indigo-600' : 'bg-slate-200 dark:bg-white/10')} style={{ height: `${Math.max(4, (d.n / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">
        <span>{new Date(`${data[0].day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</span>
        <span>today</span>
      </div>
    </section>
  );
}

const ACT = {
  lead: [Users, 'text-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-300'],
  start: [Search, 'text-violet-600 bg-violet-50 dark:bg-violet-500/15 dark:text-violet-300'],
  done: [CheckCircle2, 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300'],
  stopped: [XCircle, 'text-slate-500 bg-slate-100 dark:bg-white/10'],
  failed: [XCircle, 'text-rose-600 bg-rose-50 dark:bg-rose-500/15 dark:text-rose-300'],
};
function Feed({ items }) {
  if (!items.length) return <p className="py-8 text-center text-sm text-slate-500">Nothing yet — start a search.</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-white/5" aria-live="polite">
      {items.map((a, i) => {
        const [Icon, tone] = ACT[a.kind] || ACT.stopped;
        return (
          <motion.li key={`${a.kind}${a.id}${a.at}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.02 }} className="flex items-start gap-3 py-2.5">
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', tone)}><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1 text-sm">
              {a.kind === 'lead' ? (
                <p className="truncate">
                  <b className="font-semibold">{a.name}</b>
                  <span className="text-slate-500"> found{a.keyword ? ` by “${a.keyword}”` : ''} · {approxAds(a.ads)} ads</span>
                </p>
              ) : (
                <p className="truncate">
                  Search <b className="font-semibold">{a.name}</b>{' '}
                  <span className="text-slate-500">{a.kind === 'start' ? 'started' : a.kind === 'done' ? `finished — ${formatNumber(a.found)} new leads` : a.kind === 'failed' ? `stopped by Google${a.error ? ` — ${a.error}` : ''}` : 'stopped'}</span>
                </p>
              )}
              {a.kind === 'lead' && (a.website || a.contact) && (
                <p className="truncate text-xs text-slate-400">
                  {a.website}
                  {a.contact && <span className="ml-2 text-emerald-600 dark:text-emerald-400">has contacts</span>}
                </p>
              )}
            </div>
            <time className="shrink-0 text-xs text-slate-400" dateTime={a.at}>{timeAgo(a.at)}</time>
          </motion.li>
        );
      })}
    </ul>
  );
}

export default function GaDashboard() {
  const [d, setD] = useState(null);
  const navigate = useNavigate();
  const newSearch = () => navigate('/google-ads/search');
  const load = useCallback(() => api('/google-ads/overview').then(setD, (e) => toast.error(e.message)), []);
  const running = d?.running?.length > 0;
  usePoll(load, running);

  const c = d?.counts;
  const old = d?.searches?.filter((s) => !isLive(s)).slice(0, 6) || [];
  return (
    <div className="space-y-6">
      <PageHeader
        icon={Globe}
        eyebrow="Google Ads"
        title="Dashboard"
        subtitle="Bangladeshi businesses advertising on Google — what is running, how fast, and what was found."
        actions={
          <Button variant="primary" onClick={newSearch}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New search
          </Button>
        }
      />

      {/* 1 — totals */}
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {c ? (
          <>
            <KpiCard to="/google-ads/leads" label="Advertisers" value={c.leads} icon={Users} tone="indigo" sub={`${formatNumber(c.ads)} ads · ${formatNumber(c.today)} new today`} />
            <KpiCard to="/google-ads/leads?active=yes" label="Advertising now" value={c.active} icon={Radio} tone="emerald" share={pct(c.active, c.leads)} sub="An ad shown in the last 7 days" />
            <KpiCard to="/google-ads/leads?website=yes" label="Websites" value={c.sites} icon={Globe} tone="blue" share={pct(c.website, c.leads)} sub={`${formatNumber(c.website)} advertisers have one`} />
            <KpiCard to="/google-ads/leads?contact=yes" label="With contacts" value={c.contact} icon={Phone} tone="amber" share={pct(c.contact, c.leads)} sub={`${pct(c.contact, c.leads)}% · phone, email or WhatsApp`} />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[140px]" />)
        )}
      </section>

      {/* 2 — now: one line, then the running search */}
      <section aria-labelledby="ga-now" className="space-y-3">
        <h2 id="ga-now" className="sr-only">What is happening now</h2>
        {d && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-slate-200 bg-white/70 px-4 py-2.5 text-sm dark:border-white/10 dark:bg-white/5">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className={cn('h-2 w-2 rounded-full', running ? 'animate-pulse bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600')} />
              {running ? `${d.running.length} search${d.running.length > 1 ? 'es' : ''} of yours active` : 'Nothing running'}
            </span>
            <span className="text-slate-500"><Gauge className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />{d.inLine} in line on the server</span>
            <span className="text-slate-500"><Clock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />{formatNumber(c.week)} found this week</span>
            {d.google?.resting && <span className="font-semibold text-amber-700 dark:text-amber-300">Google asked us to slow down — goes on at {new Date(d.google.resting).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
        )}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-6">
          {!d ? (
            <Skeleton className="h-56" />
          ) : running ? (
            d.running.map((s) => <NowCard key={s.id} s={s} onStop={(x) => stopSearch(x, load)} />)
          ) : (
            <div className="card p-5">
              <EmptyState icon={Search} title="No search running" text="Start one with keywords — e.g. “real estate” or a ready list." action={<Button variant="primary" onClick={newSearch}><Plus className="h-4 w-4" aria-hidden="true" /> New search</Button>} />
            </div>
          )}
          {d && <PerDay data={d.perDay} />}
          <section className="card p-5" aria-labelledby="ga-act">
            <div className="mb-2 flex items-center gap-3">
              <span className="icon-tile h-9 w-9"><Activity className="h-[18px] w-[18px]" aria-hidden="true" /></span>
              <h2 id="ga-act" className="font-display font-bold">Recent activity</h2>
              {running && <Badge tone="emerald" dot="pulse">Live</Badge>}
            </div>
            {d ? <Feed items={d.activity} /> : <Skeleton className="h-64" />}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-4" aria-labelledby="ga-proj">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 id="ga-proj" className="font-display font-bold">Projects</h2>
              <Link to="/google-ads/projects" className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">All <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
            {!d ? (
              <Skeleton className="h-32" />
            ) : !d.projects.length ? (
              <p className="px-1 py-4 text-sm text-slate-500">No projects yet — a project groups searches. Pick or make one when you start a search.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {d.projects.map((p) => (
                  <li key={p.id}>
                    <Link to={`/google-ads/projects/${p.id}`} className="flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-slate-50 dark:hover:bg-white/5">
                      <span className="icon-tile h-8 w-8"><FolderOpen className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="block text-xs text-slate-500">{formatNumber(p.leads)} advertisers · {timeAgo(p.updatedAt)}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-300" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4" aria-labelledby="ga-top">
            <h2 id="ga-top" className="mb-2 px-1 font-display font-bold">Most ads</h2>
            {!d ? (
              <Skeleton className="h-32" />
            ) : !d.top.length ? (
              <p className="px-1 py-4 text-sm text-slate-500">Nothing found yet.</p>
            ) : (
              <ol className="space-y-1">
                {d.top.map((a, i) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                    <span className="w-5 text-center text-xs font-bold text-slate-400">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <a href={a.url} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold hover:text-indigo-600">{a.name}</a>
                      {a.website && <span className="block truncate text-xs text-slate-400">{a.website}</span>}
                    </span>
                    <span className="text-sm font-bold tabular-nums">{approxAds(a.totalAds)}</span>
                    {a.active && <span className="h-2 w-2 rounded-full bg-emerald-500" title="Advertising now" />}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card p-4" aria-labelledby="ga-searches">
            <h2 id="ga-searches" className="mb-2 px-1 font-display font-bold">Latest searches</h2>
            {!d ? <Skeleton className="h-32" /> : !old.length ? <p className="px-1 py-4 text-sm text-slate-500">None finished yet.</p> : <ul className="space-y-2">{old.map((s) => <SearchRow key={s.id} s={s} />)}</ul>}
          </section>
        </div>
      </div>

    </div>
  );
}
