import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Activity, ArrowRight, AtSign, ChevronDown, Clock, FolderOpen, Link2, Phone, Plus, Search, Users, Workflow } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { cn, formatNumber, PHASE, timeAgo } from '../lib/utils';
import { Badge, EmptyState, KpiCard, Skeleton } from '../components/ui';
import { ActivityFeed, HealthPanel, IP_HEALTH_KEYS, LiveBoard, NowLine, PipelineSteps, ProxyCard } from '../components/Pipeline';
import { useStats } from '../components/Layout';
import { GettingStarted, WelcomeTour, useOnboarding } from '../components/Onboarding';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** The top of Home: hello, the totals in one line, and the main action. Compact — the numbers follow below. */
function Welcome({ name, stats, onSearch, admin }) {
  const today = stats?.workerVisitsToday ?? 0;
  const limit = stats?.dailyLimit;
  return (
    <section aria-labelledby="hello-h" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 px-6 py-5 text-white shadow-glow-lg sm:px-7">
      <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 id="hello-h" className="font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-[28px]">
            {greeting()}{name ? `, ${name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-white/85">
            {stats ? (
              <>
                <b className="font-bold text-white">{formatNumber(stats.total || 0)}</b> leads ·{' '}
                <b className="font-bold text-white">{formatNumber(stats.withPhone || 0)}</b> with phone or WhatsApp
                {admin && limit != null && (
                  <>
                    {' '}· <b className="font-bold text-white">{formatNumber(today)}</b> / {formatNumber(limit)} pages read today
                  </>
                )}
              </>
            ) : (
              <span className="inline-block h-4 w-56 animate-pulse rounded bg-white/25 align-middle" />
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onSearch}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-900/20 transition hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> New search
          </button>
          <Link to="/leads" className="inline-flex h-10 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/25">
            <Search className="h-4 w-4" aria-hidden="true" /> Browse leads
          </Link>
        </div>
      </div>
    </section>
  );
}

/** One project as a compact row: name, leads, how many read, state. */
function ProjectRow({ p }) {
  const read = Math.max(0, p.leads - p.pending);
  const pct = p.leads ? Math.round((read / p.leads) * 100) : 0;
  const Icon = p.source === 'links' ? Link2 : FolderOpen;
  return (
    <Link to={`/projects/${p.id}`} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold group-hover:text-indigo-700 dark:group-hover:text-indigo-300">{p.name}</p>
        <p className="text-[11px] tabular-nums text-slate-500">
          {formatNumber(p.leads)} leads · {formatNumber(p.withContact)} with contact · {timeAgo(p.lastRunAt)}
        </p>
      </div>
      <div className="hidden w-28 shrink-0 sm:block">
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-right text-[10px] tabular-nums text-slate-400">{pct}% read</p>
      </div>
      <Badge tone={PHASE[p.phase]?.tone} dot={p.phase === 'done' ? true : 'pulse'} className="shrink-0 text-[10px]">
        {PHASE[p.phase]?.label}
      </Badge>
    </Link>
  );
}

/** Something is moving: a search collecting, pages waiting or being read. */
const isBusy = (p) => !!p && (!!p.collecting || p.pendingAll > 0 || (p.live?.lanes?.length || 0) > 0);
const ACTIVITY_SHOWN = 8;

export default function Dashboard() {
  const { stats, refresh: refreshStats } = useStats();
  const [pipe, setPipe] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [recent, setRecent] = useState(null); // { total, projects } — the newest few, not every project
  const [allActivity, setAllActivity] = useState(false);
  const navigate = useNavigate();
  const { me, refreshMe } = useAuth();
  const [params, setParams] = useSearchParams();
  // after sign-up / after the email link
  useEffect(() => {
    if (params.get('welcome')) toast.success('Welcome! Your free credits are ready', { description: 'Confirm your email (link in your inbox) and start your first keyword search.' });
    if (params.get('verified')) {
      toast.success('Email confirmed — you can start searching');
      refreshMe?.();
    }
    if (params.get('welcome') || params.get('verified')) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live: every 4 s while the engine works, every 15 s when idle; the recent projects every third round
  useEffect(() => {
    let stop = false;
    let timer;
    let rounds = 0;
    const loadRecent = () => api('/projects/recent?limit=6').then((x) => !stop && setRecent(x)).catch(() => {});
    loadRecent();
    const loop = async () => {
      let busy = false;
      if (!document.hidden) {
        try {
          const p = await api('/pipeline');
          if (stop) return;
          setPipe(p);
          setUpdatedAt(Date.now());
          busy = isBusy(p);
          if (rounds % 3 === 2) {
            refreshStats();
            loadRecent();
          }
        } catch {
          /* offline for a moment — try again */
        }
      }
      rounds++;
      if (!stop) timer = setTimeout(loop, busy ? 4000 : 15000);
    };
    loop();
    const wake = () => !document.hidden && (clearTimeout(timer), loop());
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // getting started (components/Onboarding.jsx): the tour opens by itself once, for a new account
  const onb = useOnboarding();
  const [tour, setTour] = useState(false);
  const tourDone = useRef(false);
  const autoOpened = useRef(false);
  useEffect(() => {
    if (onb.o?.showTour && !autoOpened.current) {
      autoOpened.current = true;
      setTour(true);
    }
  }, [onb.o?.showTour]);
  // the checklist follows what happens (a search started, leads found) without reloading
  useEffect(() => {
    if (!onb.o?.showChecklist) return undefined;
    const t = setInterval(() => !document.hidden && onb.load(), 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onb.o?.showChecklist]);
  const credits = pipe?.account ? (pipe.account.unlimited ? null : pipe.account.credits) : stats?.account && !stats.account.unlimited ? stats.account.credits : null;

  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  // customers see what is found and how far it is; the engine's inner workings are for the team only
  const admin = me?.user.role === 'admin';
  const firstName = me?.user.firstName || (me?.user.name || '').split(' ')[0];
  const activity = pipe?.activity || [];

  return (
    <div className="space-y-6">
      <Welcome name={firstName} stats={stats} admin={admin} onSearch={() => navigate('/search?new=1')} />

      {/* a new account: the getting-started checklist (each step ticks itself) — and the welcome tour once */}
      <GettingStarted onboarding={onb.o} credits={credits} onHide={() => onb.send('hide-checklist')} onTour={() => setTour(true)} />
      <WelcomeTour
        open={tour}
        onboarding={onb.o}
        credits={credits}
        firstName={firstName}
        onStep={(n) => onb.send('tour-step', n)}
        onClose={() => {
          setTour(false);
          if (!tourDone.current) onb.send('tour-skip');
        }}
        onDone={() => {
          tourDone.current = true;
          setTour(false);
          onb.send('tour-done');
        }}
      />

      {/* 1 — the totals; each card opens the matching leads */}
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats ? (
          <>
            <KpiCard to="/leads" label="Leads" value={stats.total} icon={Users} tone="indigo" sub={recent ? `in ${formatNumber(recent.total)} projects` : '…'} />
            <KpiCard to="/leads?need=phone" label="Phone or WhatsApp" value={stats.withPhone} icon={Phone} tone="emerald" share={pct(stats.withPhone, stats.total)} sub={`${pct(stats.withPhone, stats.total)}% of leads`} />
            <KpiCard to="/leads?need=email" label="With email" value={stats.withEmail} icon={AtSign} tone="blue" share={pct(stats.withEmail, stats.total)} sub={`${pct(stats.withEmail, stats.total)}% of leads`} />
            <KpiCard to="/search" label="Pages waiting" value={stats.pending} icon={Clock} tone="amber" sub={stats.pending ? 'Being read now' : 'All pages read'} />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[140px]" />)
        )}
      </section>

      {/* 2 — what is happening right now, and anything that needs you */}
      <section aria-labelledby="now-h" className="space-y-3">
        <h2 id="now-h" className="sr-only">What is happening now</h2>
        {pipe ? <NowLine data={pipe} simple={!admin} /> : <Skeleton className="h-12" />}
        {pipe && <HealthPanel items={pipe.health} hide={IP_HEALTH_KEYS} />}
      </section>

      {/* 3 — the project being worked on (left) and the newest projects (right) */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-6">
          {pipe?.focus ? (
            <div className="card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
                    <Workflow className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-bold leading-tight">{pipe.focus.name}</h2>
                    <p className="text-xs text-slate-500">
                      {pipe.focus.country} · now
                      {pipe.focus.failed > 0 && <> · <span className="text-rose-600">{formatNumber(pipe.focus.failed)} could not be read</span></>}
                    </p>
                  </div>
                </div>
                <Link to={`/projects/${pipe.focus.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400">
                  Open <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <PipelineSteps data={pipe} simple={!admin} />
              {pipe.queued.length > 0 && (
                <p className="mt-4 truncate text-xs text-slate-500" title={pipe.queued.map((q) => q.keyword).join(', ')}>
                  Next: {pipe.queued.slice(0, 4).map((q) => `“${q.keyword}”`).join(', ')}
                  {pipe.queued.length > 4 && ` +${formatNumber(pipe.queued.length - 4)}`}
                </p>
              )}
            </div>
          ) : !pipe ? (
            <Skeleton className="h-56" />
          ) : null}
          {/* the live board only when there is something to watch — for the team */}
          {admin && pipe && (isBusy(pipe) || pipe.live?.recent?.length > 0) && <LiveBoard data={pipe} updatedAt={updatedAt} />}
        </div>

        <section aria-labelledby="proj-h" className="card p-4">
          <div className="mb-1 flex items-center justify-between px-1">
            <h2 id="proj-h" className="font-display font-bold">Recent projects</h2>
            <Link to="/projects" className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">
              All {recent ? formatNumber(recent.total) : ''} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!recent ? (
            <div className="space-y-2 p-1">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : !recent.projects.length ? (
            <EmptyState icon={Plus} title="No projects yet" text="Start your first search with a keyword — e.g. “organic food”." />
          ) : (
            <div className="-mx-1 divide-y divide-slate-100 dark:divide-white/5">
              {recent.projects.map((p, i) => (
                <motion.div key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <ProjectRow p={p} />
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4 — the team only: the proxy IPs and what happened lately */}
      {admin && (
        <div className={cn('grid items-start gap-6', pipe?.server && 'xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <section className="card p-5" aria-labelledby="act-h">
            <div className="mb-3 flex items-center gap-3">
              <span className="icon-tile h-9 w-9">
                <Activity className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <h2 id="act-h" className="font-display font-bold">Activity</h2>
            </div>
            {pipe ? <ActivityFeed items={allActivity ? activity : activity.slice(0, ACTIVITY_SHOWN)} /> : <Skeleton className="h-64" />}
            {activity.length > ACTIVITY_SHOWN && (
              <button
                type="button"
                onClick={() => setAllActivity((v) => !v)}
                aria-expanded={allActivity}
                className="mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5"
              >
                {allActivity ? 'Show less' : `Show all ${activity.length}`} <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', allActivity && 'rotate-180')} />
              </button>
            )}
          </section>
          {pipe?.server && <ProxyCard server={pipe.server} />}
        </div>
      )}
    </div>
  );
}
