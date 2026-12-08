import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Activity, ArrowRight, ChevronDown, FolderOpen, Link2, Plus, Search, Workflow } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { cn, formatNumber, PHASE, timeAgo } from '../lib/utils';
import { Badge, EmptyState, Skeleton } from '../components/ui';
import { ActivityFeed, HealthPanel, IP_HEALTH_KEYS, LiveBoard, NowLine, PipelineSteps, ProxyCard } from '../components/Pipeline';
import { useStats } from '../components/Layout';
import { GettingStarted, WelcomeTour } from '../components/Onboarding';
import { ReadyCard, SetupHome } from '../components/SetupHome';
import HomeStats from '../components/HomeStats';
import { CountryFlag } from '../components/CountryPicker';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/**
 * The top of Home, written on the canvas (no banner): the date, a warm hello with the name in the brand colour,
 * the totals in one quiet line, and the two main actions on the right.
 */
function Welcome({ name, stats, onSearch, admin }) {
  const today = stats?.workerVisitsToday ?? 0;
  const limit = stats?.dailyLimit;
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <section aria-labelledby="hello-h" className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-400 dark:text-slate-500">{date}</p>
        <h1 id="hello-h" className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[32px]">
          {greeting()}
          {name && (
            <>
              , <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent dark:from-indigo-300 dark:to-violet-300">{name}</span>
            </>
          )}
          !
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {stats ? (
            <>
              <b className="font-semibold text-slate-800 dark:text-slate-100">{formatNumber(stats.total || 0)}</b> leads ·{' '}
              <b className="font-semibold text-slate-800 dark:text-slate-100">{formatNumber(stats.withPhone || 0)}</b> with phone or WhatsApp
              {admin && limit != null && (
                <>
                  {' '}· <b className="font-semibold text-slate-800 dark:text-slate-100">{formatNumber(today)}</b> / {formatNumber(limit)} pages read today
                </>
              )}
            </>
          ) : (
            <span className="inline-block h-4 w-56 animate-pulse rounded bg-slate-200 align-middle dark:bg-white/10" />
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/leads" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 hover:text-slate-900 dark:bg-white/[0.04] dark:text-slate-200 dark:ring-white/10 dark:hover:bg-white/[0.08]">
          <Search className="h-4 w-4" aria-hidden="true" /> Browse leads
        </Link>
        <button
          type="button"
          onClick={onSearch}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-5 text-sm font-bold text-white shadow-glow transition hover:-translate-y-0.5 hover:shadow-glow-lg active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> New search
        </button>
      </div>
    </section>
  );
}

/** One project as a row: name and state, its numbers, and a bar for how much is read. */
function ProjectRow({ p }) {
  const read = Math.max(0, p.leads - p.pending);
  const pct = p.leads ? Math.round((read / p.leads) * 100) : 0;
  const contactPct = p.leads ? Math.round((p.withContact / p.leads) * 100) : 0;
  const Icon = p.source === 'links' ? Link2 : FolderOpen;
  return (
    <Link to={`/projects/${p.id}`} className="group flex items-start gap-3 rounded-2xl p-3 transition hover:bg-slate-50 dark:hover:bg-white/5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 ring-1 ring-inset ring-indigo-100 transition group-hover:from-indigo-500 group-hover:to-violet-600 group-hover:text-white group-hover:ring-0 dark:from-indigo-500/15 dark:to-violet-500/15 dark:text-indigo-300 dark:ring-white/10">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-[14px] font-bold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-300">{p.name}</p>
          <Badge tone={PHASE[p.phase]?.tone} dot={p.phase === 'done' ? true : 'pulse'} className="shrink-0 text-[10px]">
            {PHASE[p.phase]?.label}
          </Badge>
        </div>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] tabular-nums text-slate-500">
          <span><b className="font-semibold text-slate-700 dark:text-slate-200">{formatNumber(p.leads)}</b> leads</span>
          <span aria-hidden="true">·</span>
          <span><b className="font-semibold text-emerald-700 dark:text-emerald-300">{formatNumber(p.withContact)}</b> with contact ({contactPct}%)</span>
          <span aria-hidden="true">·</span>
          <span>{timeAgo(p.lastRunAt)}</span>
        </p>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div className={cn('h-full rounded-full bg-gradient-to-r', pct >= 100 ? 'from-emerald-400 to-teal-500' : 'from-indigo-500 to-violet-500')} style={{ width: `${pct}%` }} />
          </div>
          <span className="w-16 shrink-0 text-right text-[11px] font-medium tabular-nums text-slate-400">{pct}% read</span>
        </div>
      </div>
    </Link>
  );
}

/** Something is moving: a search collecting, pages waiting or being read. */
const isBusy = (p) => !!p && (!!p.collecting || p.pendingAll > 0 || (p.live?.lanes?.length || 0) > 0);
const ACTIVITY_SHOWN = 8;

export default function Dashboard() {
  // onb: getting started, loaded once by the Layout (it also locks the menu until the extension is connected)
  const { stats, refresh: refreshStats, onb, locked } = useStats();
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

  // customers see what is found and how far it is; the engine's inner workings are for the team only
  const admin = me?.user.role === 'admin';
  const firstName = me?.user.firstName || (me?.user.name || '').split(' ')[0];
  const activity = pipe?.activity || [];
  // a new customer: just connected the extension, no search yet → "you're ready" instead of the checklist
  const steps = onb?.o?.steps || [];
  const searched = !!steps.find((s) => s.key === 'search')?.done;
  const ready = !admin && !!steps.find((s) => s.key === 'extension')?.done && !searched;

  const tourEl = (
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
  );

  // before the extension is connected, Home is only the setup — no totals, no projects
  if (locked) {
    return (
      <>
        <SetupHome name={firstName} onboarding={onb.o} credits={credits} onTour={() => setTour(true)} />
        {tourEl}
      </>
    );
  }
  // a customer's Home waits for their setup state, so the totals don't flash before the setup screen
  if (!admin && !onb?.o) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Welcome name={firstName} stats={stats} admin={admin} onSearch={() => navigate('/search?new=1')} />

      {/* a new account: "you're ready" right after connecting; later the getting-started checklist (each step ticks itself) */}
      {ready ? <ReadyCard /> : <GettingStarted onboarding={onb.o} credits={credits} onHide={() => onb.send('hide-checklist')} onTour={() => setTour(true)} />}
      {tourEl}

      {/* 1 — the totals; each card opens the matching leads */}
      {stats ? (
        <HomeStats stats={stats} projects={recent?.total} />
      ) : (
        <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Skeleton className="col-span-2 h-[260px] xl:row-span-2 xl:h-auto" />
          <Skeleton className="h-[160px]" />
          <Skeleton className="h-[160px]" />
          <Skeleton className="h-[160px]" />
          <Skeleton className="h-[160px]" />
          <Skeleton className="col-span-2 h-[120px] xl:col-span-4" />
        </section>
      )}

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
            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/50 px-5 py-4 dark:border-white/5 dark:from-indigo-500/10 dark:via-transparent dark:to-violet-500/5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
                    <Workflow className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">Latest search</p>
                    <h2 className="truncate font-display text-xl font-extrabold leading-tight text-slate-900 dark:text-white">{pipe.focus.name}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                      {pipe.focus.country && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
                          <CountryFlag code={pipe.focus.country} className="h-3 w-3" /> {pipe.focus.country}
                        </span>
                      )}
                      <span className="rounded-full bg-white px-2 py-0.5 tabular-nums text-slate-600 ring-1 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">{formatNumber(pipe.focus.leads)} advertisers</span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 tabular-nums text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">{formatNumber(pipe.focus.withContact)} with contact</span>
                      {pipe.focus.failed > 0 && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 tabular-nums text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">{formatNumber(pipe.focus.failed)} could not be read</span>
                      )}
                    </div>
                  </div>
                </div>
                <Link to={`/projects/${pipe.focus.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-indigo-700 shadow-sm ring-1 ring-indigo-100 transition hover:-translate-y-0.5 hover:bg-indigo-600 hover:text-white dark:bg-white/5 dark:text-indigo-300 dark:ring-white/10">
                  Open project <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="p-5">
              <PipelineSteps data={pipe} simple={!admin} />
              {pipe.queued.length > 0 && (
                <p className="mt-4 truncate text-xs text-slate-500" title={pipe.queued.map((q) => q.keyword).join(', ')}>
                  Next: {pipe.queued.slice(0, 4).map((q) => `“${q.keyword}”`).join(', ')}
                  {pipe.queued.length > 4 && ` +${formatNumber(pipe.queued.length - 4)}`}
                </p>
              )}
              </div>
            </div>
          ) : !pipe ? (
            <Skeleton className="h-56" />
          ) : null}
          {/* the live board only when there is something to watch — for the team */}
          {admin && pipe && (isBusy(pipe) || pipe.live?.recent?.length > 0) && <LiveBoard data={pipe} updatedAt={updatedAt} />}
        </div>

        <section aria-labelledby="proj-h" className="card p-4 sm:p-5">
          <div className="mb-2 flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <FolderOpen className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <h2 id="proj-h" className="font-display text-[16px] font-bold">Recent projects</h2>
            </div>
            <Link to="/projects" className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">
              All {recent ? formatNumber(recent.total) : ''} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {!recent ? (
            <div className="space-y-2 p-1">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : !recent.projects.length ? (
            <EmptyState icon={Plus} title="No projects yet" text="Start your first search with a keyword — e.g. “organic food”." />
          ) : (
            <div className="-mx-2 space-y-0.5">
              {recent.projects.map((p, i) => (
                <motion.div key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <ProjectRow p={p} />
                </motion.div>
              ))}
              {recent.projects.length < 4 && (
                <button
                  type="button"
                  onClick={() => navigate('/search?new=1')}
                  className="group mt-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-3 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-white/15 dark:hover:border-indigo-400/60 dark:hover:bg-indigo-500/5"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition group-hover:bg-indigo-600 group-hover:text-white dark:bg-white/10 dark:text-slate-300">
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold text-slate-800 dark:text-slate-100">Start another search</span>
                    <span className="block text-[12px] text-slate-500">Any keyword — e.g. “cosmetics”, “furniture”</span>
                  </span>
                </button>
              )}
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
