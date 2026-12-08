// Ad Tracker (Results): the leads in two groups — with Ad Library data / without — a one-click re-check of each
// group, and every check run kept as its own round (server: adCheck.js rounds + adresults).
// Tabs (?tab=): Overview (here) · Live check (AdLive — the engine and the check running now; opens when a check
// starts) · Calendar · Analysis · Compare. A check needs the engine on (its own IPs); only one runs at a time.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ArrowLeftRight, ArrowRight, CalendarDays, FolderOpen, Tags, History, LineChart, Radar, RotateCw, Square } from 'lucide-react';
import { api, qs } from '../lib/api';
import { cn, formatNumber } from '../lib/utils';
import { Badge, Button, Modal, PageHeader, Skeleton } from '../components/ui';
import { AD_STATUS } from '../components/AdStatus';
import { useAdCheck } from '../components/AdCheck';
import AdCalendar from '../components/AdCalendar';
import AdAnalysis from '../components/AdAnalysis';
import AdCompare from '../components/AdCompare';
import SearchPicker from '../components/SearchPicker';
import AdLive from '../components/AdLive';
import { useIsAdmin } from '../lib/auth';

const GROUPS = {
  checked: { title: 'With Ad Library data', ads: 'live,ran,none', verb: 'Re-check' },
  unchecked: { title: 'No Ad Library data', ads: 'unchecked', verb: 'Check' },
  all: { title: 'Every lead', ads: '', verb: 'Check' },
};
const ROUND_STATUS = [
  ['live', 'Live ads', 'bg-emerald-500'],
  ['ran', 'Ran before', 'bg-amber-500'],
  ['none', 'No ads', 'bg-slate-400'],
  ['noid', 'No Ad Library page', 'bg-slate-300 dark:bg-slate-600'],
  ['failed', 'Could not check', 'bg-rose-400'],
];
// one page takes about 3 s per lane: 8 lanes (50 IPs) ≈ 2.7 pages a second
const timeFor = (n, lanes = 4) => {
  const min = Math.max(1, Math.round(n / (Math.max(1, lanes) / 3) / 60));
  return min < 90 ? `about ${min} min` : `about ${Math.round(min / 60)} h`;
};
const dayTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

const TABS = [
  ['overview', 'Overview', History, true],
  ['live', 'Live check', Activity, true],
  ['calendar', 'Calendar', CalendarDays, true],
  ['analysis', 'Analysis', LineChart, true],
  ['compare', 'Compare', ArrowLeftRight, true],
];
function Tabs({ tab, onTab, running }) {
  return (
    <div role="tablist" aria-label="Ad Tracker" className="mb-6 inline-flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
      {TABS.map(([key, label, Icon, ready]) => {
        const on = tab === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={!ready}
            onClick={() => onTab(key)}
            title={ready ? undefined : 'Coming next'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
              on ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-200' : ready ? 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white' : 'cursor-not-allowed text-slate-400',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            {key === 'live' && running && (
              <span className="relative ml-0.5 flex h-2 w-2" title="A check is running">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70" />
                <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            )}
            {!ready && <span className="rounded bg-slate-200 px-1 text-[10px] font-bold uppercase text-slate-500 dark:bg-white/10">soon</span>}
          </button>
        );
      })}
    </div>
  );
}

/** One of the two groups: its number, what it holds, its leads, its check. */
function GroupCard({ kind, counts, total, leadsLink, canCheck, busy, onCheck }) {
  const withData = kind === 'checked';
  const n = withData ? counts.live + counts.ran + counts.none : counts.unchecked;
  const pct = total ? Math.round((n / total) * 100) : 0;
  return (
    <section
      aria-labelledby={`g-${kind}`}
      className={cn('card flex flex-col p-6', withData ? 'ring-1 ring-emerald-200 dark:ring-emerald-500/30' : 'border-2 border-dashed border-slate-300 dark:border-white/15')}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={`g-${kind}`} className="font-display text-lg font-bold">{GROUPS[kind].title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {withData ? 'Ads seen in a search, or the page was checked in the Ad Library' : 'Leads only — the Ad Library was never asked about these pages'}
          </p>
        </div>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', withData ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
          <Radar className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 font-display text-4xl font-extrabold tabular-nums tracking-tight">
        {formatNumber(n)} <span className="text-base font-bold text-slate-400">{pct}% of {formatNumber(total)}</span>
      </p>
      {withData ? (
        <ul className="mt-4 space-y-1.5">
          {/* "live" is what we saw at the last look — split by how long ago, so an old status never passes for "now" */}
          {[
            ['live', `Running ads — seen in the last ${counts.freshDays || 15} days`, counts.liveRecent || 0, 'bg-emerald-500', leadsLink('live', 'recent')],
            ['live', `Running ads — seen earlier, may have stopped`, counts.live - (counts.liveRecent || 0), 'bg-emerald-300 dark:bg-emerald-700', leadsLink('live', 'old')],
            ['ran', 'Ran ads before — none when last seen', counts.ran, AD_STATUS.ran.dot, leadsLink('ran')],
            ['none', 'No ads found', counts.none, AD_STATUS.none.dot, leadsLink('none')],
          ]
            .filter(([, , n]) => n > 0)
            .map(([k, label, n, dot, to]) => (
              <li key={label}>
                <Link to={to} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition hover:bg-slate-50 dark:hover:bg-white/5">
                  <span className={cn('h-2.5 w-2.5 rounded-full', dot)} aria-hidden="true" />
                  <span className="flex-1 text-slate-600 dark:text-slate-300">{label}</span>
                  <span className="font-semibold tabular-nums">{formatNumber(n)}</span>
                </Link>
              </li>
            ))}
          {counts.live - (counts.liveRecent || 0) > 0 && (
            <li className="px-2 pt-1 text-[11px] text-slate-500">Re-check them to know who is running ads today.</li>
          )}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
          Mostly pasted links. One check tells for each page: running ads now, ran before, or never.
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <Link to={leadsLink(withData ? 'live,ran,none' : 'unchecked')} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
          Open leads <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {canCheck && (
          <Button variant={withData ? 'primary' : 'dark'} disabled={!n || busy} onClick={onCheck} title={busy ? 'A check is running — wait for it or stop it' : undefined}>
            <RotateCw className="h-4 w-4" aria-hidden="true" /> {GROUPS[kind].verb} {formatNumber(n)} pages
          </Button>
        )}
      </div>
    </section>
  );
}

function RoundBar({ counts, total }) {
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true">
      {ROUND_STATUS.map(([k, , dot]) => (counts?.[k] ? <div key={k} className={dot} style={{ width: `${(counts[k] / Math.max(1, total)) * 100}%` }} /> : null))}
    </div>
  );
}

function Rounds({ rounds, projects, current, onStop }) {
  if (!rounds) return <Skeleton className="h-40" />;
  if (!rounds.length) return <p className="py-6 text-center text-sm text-slate-500">No check has run yet. Each check you start is kept here as its own round.</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-white/5">
      {rounds.map((r) => {
        const live = r.state === 'running';
        const done = ROUND_STATUS.reduce((n, [k]) => n + (r.counts?.[k] || 0), 0);
        return (
          <li key={r.id} className="py-3.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold">{dayTime(r.createdAt)}</span>
              <Badge tone={live ? 'indigo' : r.state === 'stopped' ? 'slate' : 'emerald'} dot={live ? 'pulse' : undefined}>{live ? 'Running' : r.state === 'stopped' ? 'Stopped' : 'Done'}</Badge>
              <span className="text-xs text-slate-500">
                {r.projectId ? projects.get(r.projectId) || 'A project' : 'All projects'}{r.category ? ` · ${r.category}` : ''} · {GROUPS[r.only]?.title || r.only} · {formatNumber(r.total)} pages
              </span>
              {live && current?.id === r.id && (
                <button type="button" onClick={() => onStop(r.id)} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline">
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" /> Stop
                </button>
              )}
            </div>
            <div className="mt-2"><RoundBar counts={r.counts} total={Math.max(r.total, done)} /></div>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              {ROUND_STATUS.filter(([k]) => r.counts?.[k]).map(([k, label, dot]) => (
                <li key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden="true" />
                  {label} <b className="tabular-nums">{formatNumber(r.counts[k])}</b>
                </li>
              ))}
              {live && <li className="text-slate-400">{formatNumber(r.done)} of {formatNumber(r.total)} done</li>}
              {!done && !live && <li className="text-slate-400">Results are kept from Ad Tracker’s start — older checks only show their total</li>}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

export default function AdTracker() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project') || '';
  const category = params.get('cat') || '';
  const tab = TABS.some(([k, , , ready]) => k === params.get('tab') && ready) ? params.get('tab') : 'overview';
  // the address keeps the tab and the project (a reload or a shared link opens the same view)
  const setView = (patch) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v && !(k === 'tab' && v === 'overview') ? n.set(k, v) : n.delete(k));
    setParams(n, { replace: true });
  };
  const [projects, setProjects] = useState(null);
  const [counts, setCounts] = useState(null);
  const [rounds, setRounds] = useState(null);
  const [ask, setAsk] = useState(null); // the group a check is about to start for
  const [needEngine, setNeedEngine] = useState(false); // "turn the engine on first"
  const [starting, setStarting] = useState(false);
  const isAdmin = useIsAdmin();
  const [cats, setCats] = useState(null);

  const load = useCallback(() => {
    const q = `?${qs({ projectId, category })}`;
    api(`/ad-check/counts${q}`).then(setCounts, () => setCounts(null));
    api(`/ad-check/rounds${q}`).then((d) => setRounds(d.rounds), () => setRounds([]));
  }, [projectId, category]);
  // the categories of the leads in view (one project or all) — the category picker
  useEffect(() => {
    setCats(null);
    api(`/ad-check/categories${projectId ? `?projectId=${projectId}` : ''}`).then((d) => setCats(d.categories), () => setCats([]));
  }, [projectId]);
  const adCheck = useAdCheck({ onDone: load });
  useEffect(() => {
    setCounts(null);
    setRounds(null);
    load();
  }, [load]);
  // while a check runs: the rounds list follows it
  useEffect(() => {
    if (!adCheck.current) return;
    const t = setInterval(() => !document.hidden && load(), 8000);
    return () => clearInterval(t);
  }, [adCheck.current, load]);
  useEffect(() => {
    api('/projects').then((l) => setProjects(l), () => setProjects([]));
  }, []);

  const names = useMemo(() => new Map((projects || []).map((p) => [p.id, p.name])), [projects]);
  const total = counts ? counts.live + counts.ran + counts.none + counts.unchecked : 0;
  const leadsLink = (ads, seen = '') => `/leads?${qs({ ads, seen, project: projectId, cat: category === 'No category' ? '' : category })}`;
  const sizeOf = (kind) => (!counts ? 0 : kind === 'checked' ? counts.live + counts.ran + counts.none : kind === 'unchecked' ? counts.unchecked : total);
  const scopeName = [projectId ? names.get(projectId) || 'this project' : 'all projects', category].filter(Boolean).join(' · ');
  const projectItems = useMemo(() => (projects || []).map((p) => ({ value: p.id, label: p.name, count: p.leads })), [projects]);
  const catItems = useMemo(() => (cats || []).map((c) => ({ value: c.name, label: c.name, count: c.leads })), [cats]);
  // a check needs the engine on (its own IPs): otherwise say so first, and point to the Live check tab
  const askCheck = (group) => (adCheck.engine && !adCheck.engine.ready ? setNeedEngine(true) : setAsk(group));
  const start = async () => {
    setStarting(true);
    const ok = await adCheck.start({ projectId: projectId || null, only: ask, category });
    setStarting(false);
    setAsk(null);
    if (ok) setView({ tab: 'live' }); // follow it live
    else adCheck.refreshEngine();
    load();
  };

  return (
    <div>
      <PageHeader
        icon={Radar}
        title="Ad Tracker"
        subtitle="Your leads with and without Ad Library data — check them again in one click. Every check is kept as its own round."
      />
      <Tabs tab={tab} onTab={(t) => setView({ tab: t })} running={!!adCheck.current} />

      {/* the scope: type a project's or a category's name to find it */}
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <SearchPicker
          className="w-full sm:w-80"
          label="Project"
          icon={FolderOpen}
          items={projectItems}
          loading={!projects}
          value={projectId}
          onChange={(v) => setView({ project: v, cat: '' })}
          allLabel="All projects"
          placeholder="Search projects by name…"
        />
        <SearchPicker
          className="w-full sm:w-72"
          label="Category"
          icon={Tags}
          items={catItems}
          loading={!cats}
          value={category}
          onChange={(v) => setView({ cat: v })}
          allLabel="All categories"
          placeholder="Search categories…"
        />
        {!adCheck.allowed && <span className="pb-2.5 text-xs text-slate-500">Checking is done by the team — you see every result here.</span>}
      </div>

      {adCheck.current && tab !== 'live' && (
        <section className="card mb-5 p-5 ring-1 ring-indigo-200 dark:ring-indigo-500/30" aria-live="polite">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="indigo" dot="pulse">Checking</Badge>
            <span className="text-sm font-semibold">
              {formatNumber(adCheck.current.done)} of {formatNumber(adCheck.current.total)} pages
            </span>
            <span className="text-xs text-slate-500">
              {[adCheck.current.projectId ? names.get(adCheck.current.projectId) || 'A project' : 'All projects', adCheck.current.category].filter(Boolean).join(' · ')} · runs on the server, you can close this page
            </span>
            <Button size="sm" variant="ghost" className="ml-auto text-rose-600" onClick={() => adCheck.stop(adCheck.current.id)}>
              <Square className="h-3 w-3 fill-current" aria-hidden="true" /> Stop
            </Button>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-label="Pages checked" aria-valuenow={Math.round((adCheck.current.done / Math.max(1, adCheck.current.total)) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-700" style={{ width: `${Math.max(2, (adCheck.current.done / Math.max(1, adCheck.current.total)) * 100)}%` }} />
          </div>
        </section>
      )}

      {tab === 'live' ? (
        <AdLive admin={isAdmin} onStop={adCheck.stop} onEngine={adCheck.refreshEngine} goOverview={() => setView({ tab: 'overview' })} />
      ) : tab === 'calendar' ? (
        <AdCalendar projectId={projectId} category={category} names={names} />
      ) : tab === 'analysis' ? (
        <AdAnalysis projectId={projectId} category={category} onCategory={(c) => setView({ cat: c })} />
      ) : tab === 'compare' ? (
        <AdCompare projectId={projectId} category={category} names={names} />
      ) : (
      <>
      {!counts ? (
        <div className="grid gap-5 md:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {['checked', 'unchecked'].map((k) => (
            <GroupCard key={k} kind={k} counts={counts} total={total} leadsLink={leadsLink} canCheck={adCheck.allowed} busy={!!adCheck.current} onCheck={() => askCheck(k)} />
          ))}
        </div>
      )}

      <section className="card mt-6 p-5" aria-labelledby="at-rounds">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="at-rounds" className="font-display text-lg font-bold">Check rounds</h2>
            <p className="text-xs text-slate-500">Every check is kept apart — this month’s results never overwrite last month’s.</p>
          </div>
          {adCheck.allowed && counts && (
            <Button size="sm" disabled={!!adCheck.current || !total} onClick={() => askCheck('all')}>
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Check every lead
            </Button>
          )}
        </div>
        <div className="mt-3">
          <Rounds rounds={rounds} projects={names} current={adCheck.current} onStop={adCheck.stop} />
        </div>
      </section>
      </>
      )}

      {/* the engine is off / has no IPs: a check can't start */}
      <Modal
        open={needEngine}
        onClose={() => setNeedEngine(false)}
        title="Turn the engine on first"
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNeedEngine(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => { setNeedEngine(false); setView({ tab: 'live' }); }}>
              <Activity className="h-4 w-4" aria-hidden="true" /> Open Live check
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {adCheck.engine?.why === 'no-ips'
            ? 'The Ad check engine has no IPs of its own yet. Give it some in the Live check tab — then the check runs there without slowing your searches.'
            : 'The Ad check engine is off. Switch it on in the Live check tab, then start the check again.'}
        </p>
      </Modal>

      <Modal
        open={!!ask}
        onClose={() => setAsk(null)}
        title={ask ? `${GROUPS[ask].verb} ${formatNumber(sizeOf(ask))} pages?` : ''}
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button>
            <Button variant="primary" loading={starting} onClick={start}>
              <RotateCw className="h-4 w-4" aria-hidden="true" /> Start
            </Button>
          </>
        }
      >
        {ask && (
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>
              <b>{GROUPS[ask].title}</b> in <b>{scopeName}</b>: each page is looked up in the Meta Ad Library —
              running ads now, ran before, or none.
            </p>
            <ul className="space-y-1 text-xs text-slate-500">
              <li>• Takes {timeFor(sizeOf(ask), adCheck.engine?.lanes)} — it runs on the server, you can close the page.</li>
              <li>• This run is saved as a new round; earlier rounds stay as they were.</li>
              <li>• Each lead shows its newest status; you can stop at any time.</li>
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}
