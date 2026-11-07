import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Activity, ArrowRight, AtSign, Clock, Phone, Plus, Search, Sparkles, Users, Workflow } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { cn, formatNumber, PHASE, timeAgo } from '../lib/utils';
import { Badge, EmptyState, KpiCard, NumberTicker, Progress, Skeleton } from '../components/ui';
import { FolderIcon } from '../components/FileIcons';
import { ActivityFeed, HealthPanel, IP_HEALTH_KEYS, LiveBoard, NowLine, PipelineSteps, ProxyCard } from '../components/Pipeline';
import { useStats } from '../components/Layout';
import { GettingStarted, WelcomeTour, useOnboarding } from '../components/Onboarding';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** The top of the dashboard: hello, what today brought, and the one main action. */
function Welcome({ name, stats, onSearch }) {
  const today = stats?.workerVisitsToday ?? 0;
  const limit = stats?.dailyLimit;
  const pct = limit ? Math.min(100, Math.round((today / Math.max(1, limit)) * 100)) : null;
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <section aria-labelledby="hello-h" className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 p-6 text-white shadow-glow-lg sm:p-8">
      {/* soft light and a faint grid, for depth */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-fuchsia-300/25 blur-3xl" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/25 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 id="hello-h" className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[34px]">
            {greeting()}{name ? `, ${name}` : ''}
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-white/85">
            {stats ? (
              <>
                You have <b className="font-bold text-white">{(stats.total || 0).toLocaleString()} leads</b> —{' '}
                <b className="font-bold text-white">{(stats.withPhone || 0).toLocaleString()}</b> with a phone or WhatsApp.{' '}
                {stats.active ? 'Your searches are running now.' : 'Start a search to find more businesses running ads.'}
              </>
            ) : (
              'Loading your numbers…'
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onSearch}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-900/20 transition hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> New search
            </button>
            <Link
              to="/leads"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold text-white ring-1 ring-inset ring-white/30 backdrop-blur transition hover:bg-white/25"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Browse leads
            </Link>
          </div>
        </div>

        {/* today: pages read (the team: against the server's daily limit) */}
        {stats && (
          <div className="flex items-center gap-4 rounded-3xl bg-white/12 p-4 pr-6 ring-1 ring-inset ring-white/25 backdrop-blur-md">
            <div className="relative h-[84px] w-[84px] shrink-0">
              <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle cx="42" cy="42" r={R} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="8" />
                <circle
                  cx="42" cy="42" r={R} fill="none" stroke="white" strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={C} strokeDashoffset={C - (C * (pct ?? (today ? 100 : 0))) / 100}
                  className="transition-[stroke-dashoffset] duration-700"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-display text-sm font-extrabold">{pct != null ? `${pct}%` : today ? '✓' : '0'}</span>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Pages read today</p>
              <p className="font-display text-3xl font-extrabold leading-tight">
                <NumberTicker value={today} />
              </p>
              <p className="text-xs text-white/75">{limit != null ? `of ${limit.toLocaleString()} today` : 'for you, with contacts'}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Something is moving: a search collecting, pages waiting or being read. */
const isBusy = (p) => !!p && (!!p.collecting || p.pendingAll > 0 || (p.live?.lanes?.length || 0) > 0);

export default function Dashboard() {
  const { stats, refresh: refreshStats } = useStats();
  const [pipe, setPipe] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [projects, setProjects] = useState(null);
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

  // Live: every 2 s while the engine works, every 10 s when idle — no reloading by hand
  useEffect(() => {
    let stop = false;
    let timer;
    let rounds = 0;
    const loop = async () => {
      let busy = false;
      if (!document.hidden) {
        try {
          const p = await api('/pipeline');
          if (stop) return;
          setPipe(p);
          setUpdatedAt(Date.now());
          busy = isBusy(p);
          // the numbers in the cards and the project list follow along
          if (busy || rounds % 3 === 0) {
            refreshStats();
            api('/projects').then((x) => !stop && setProjects(x)).catch(() => {});
          }
        } catch {
          /* offline for a moment — try again */
        }
      }
      rounds++;
      if (!stop) timer = setTimeout(loop, busy ? 2000 : 10000);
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

  return (
    <div className="space-y-8">
      <Welcome name={me?.user.firstName || (me?.user.name || '').split(' ')[0]} stats={stats} onSearch={() => navigate('/search?new=1')} />

      {/* a new account: the getting-started checklist (each step ticks itself) — and the welcome tour once */}
      <GettingStarted onboarding={onb.o} credits={credits} onHide={() => onb.send('hide-checklist')} onTour={() => setTour(true)} />
      <WelcomeTour
        open={tour}
        onboarding={onb.o}
        credits={credits}
        firstName={me?.user.firstName || (me?.user.name || '').split(' ')[0]}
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

      {/* 1 — one line: what is happening right now, and anything that needs you */}
      <section aria-labelledby="now-h" className="-mt-2 space-y-3">
        <h2 id="now-h" className="sr-only">What is happening now</h2>
        {pipe ? <NowLine data={pipe} simple={!admin} /> : <Skeleton className="h-12" />}
        {pipe && <HealthPanel items={pipe.health} hide={IP_HEALTH_KEYS} />}
      </section>

      {/* 2 — totals */}
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats ? (
          <>
            <KpiCard label="Total leads" value={stats.total} icon={Users} tone="indigo" sub={`across ${formatNumber(projects?.length || 0)} projects`} />
            <KpiCard label="Phone / WhatsApp" value={stats.withPhone} icon={Phone} tone="emerald" share={pct(stats.withPhone, stats.total)} sub={`${pct(stats.withPhone, stats.total)}% of leads have a number`} />
            <KpiCard label="Email" value={stats.withEmail} icon={AtSign} tone="blue" share={pct(stats.withEmail, stats.total)} sub={`${pct(stats.withEmail, stats.total)}% of leads have an email`} />
            <KpiCard label="Pages waiting" value={stats.pending} icon={Clock} tone="amber" sub={stats.pending ? 'Being read now — contacts arrive by themselves' : 'Nothing waiting — all pages read'} />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[140px]" />)
        )}
      </section>

      {/* 3 — the engine: the current project step by step + the live board, and the proxy IPs beside it */}
      <div className={cn('grid items-start gap-6', pipe?.server && 'xl:grid-cols-[1fr_340px]')}>
        <div className="min-w-0 space-y-6">
          {pipe?.focus && (
            <div className="card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow">
                    <Workflow className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold leading-tight">{pipe.focus.name}</h2>
                    <p className="text-xs text-slate-500">
                      {pipe.focus.country} · where this project is right now
                      {pipe.focus.failed > 0 && <> · <span className="text-rose-600">{pipe.focus.failed} pages could not be read</span></>}
                    </p>
                  </div>
                </div>
                <Link to={`/projects/${pipe.focus.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400">
                  Open project <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <PipelineSteps data={pipe} simple={!admin} />
              {pipe.queued.length > 0 && (
                <p className="mt-4 text-xs text-slate-500">
                  Next in queue: {pipe.queued.slice(0, 5).map((q) => `“${q.keyword}”`).join(', ')}
                  {pipe.queued.length > 5 && ` +${pipe.queued.length - 5}`}
                </p>
              )}
            </div>
          )}
          {/* the live board only when there is something to watch — an empty "idle" box says nothing */}
          {admin && pipe && (isBusy(pipe) || pipe.live?.recent?.length > 0) && <LiveBoard data={pipe} updatedAt={updatedAt} />}
        </div>
        {pipe?.server && <ProxyCard server={pipe.server} />}
      </div>

      {/* 4 — timeline + projects */}
      <div className={cn('grid gap-6', admin && 'xl:grid-cols-[1fr_380px]')}>
        {admin && (
        <section className="card p-5" aria-labelledby="act-h">
          <div className="mb-3 flex items-center gap-3">
            <span className="icon-tile h-9 w-9">
              <Activity className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2 id="act-h" className="font-display font-bold">Activity</h2>
              <p className="text-xs text-slate-500">Newest first · updates every 10 seconds</p>
            </div>
          </div>
          <div className="max-h-[520px] overflow-y-auto pr-1">{pipe ? <ActivityFeed items={pipe.activity} /> : <Skeleton className="h-64" />}</div>
        </section>
        )}

        <section aria-labelledby="proj-h">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 id="proj-h" className="font-display text-lg font-bold tracking-tight">Recent projects</h2>
              <p className="text-xs text-slate-500">One per keyword and country — open one to see its leads</p>
            </div>
            <Link to="/projects" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {!projects ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
          ) : !projects.length ? (
            <EmptyState icon={Plus} title="No projects yet" text="Start your first search with a keyword — e.g. “organic food”." />
          ) : (
            <div className={cn('grid gap-3', !admin && 'md:grid-cols-2 2xl:grid-cols-3')}>
              {projects.slice(0, admin ? 5 : 6).map((p, i) => {
                const scraped = p.leads - p.pending;
                return (
                  <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                    <Link
                      to={`/projects/${p.id}`}
                      className="card card-hover group flex h-full gap-4 p-4"
                    >
                      <FolderIcon size={56} peek={p.leads > 0} accent className="shrink-0 transition-transform group-hover:scale-105" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate font-display font-bold">{p.name}</h3>
                          <Badge tone={PHASE[p.phase]?.tone} dot={p.phase === 'done' ? true : 'pulse'} className="shrink-0 text-[10px]">
                            {PHASE[p.phase]?.label}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatNumber(p.leads)} leads · {formatNumber(p.withContact)} contact
                        </p>
                        <div className="mt-2.5">
                          <Progress value={p.leads ? (scraped / p.leads) * 100 : 0} />
                          <p className="mt-1 text-[11px] text-slate-400">{scraped}/{p.leads} read · {timeAgo(p.lastRunAt)}</p>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
