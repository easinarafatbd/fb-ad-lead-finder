import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, AtSign, Clock, FolderOpen, Hourglass, MessageCircleMore, Phone, Radar, Sparkles, TrendingUp, Users } from 'lucide-react';
import { cn, formatNumber } from '../lib/utils';
import { Icon3D } from './BrandIcons';

const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);
const dayLabel = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** One share on the brand card: icon, label, % and a thin bar. */
function Share({ icon: Icon, label, value, total }) {
  const p = pct(value, total);
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-white/85">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> <span className="truncate">{label}</span>
        </span>
        <span className="tabular-nums text-white">{p}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.7)] transition-[width] duration-700" style={{ width: `${p}%` }} />
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-white/65">{formatNumber(value || 0)} leads</p>
    </div>
  );
}

/** New leads per day, the last 14 days: white columns, today the brightest. */
function Trend({ trend }) {
  const days = trend?.length ? trend : Array.from({ length: 14 }, () => ({ d: '', n: 0 }));
  const max = Math.max(1, ...days.map((x) => x.n));
  const sum = days.reduce((a, x) => a + x.n, 0);
  return (
    <div className="relative mt-5">
      <div className="mb-2 flex items-center justify-between text-[12px] font-semibold text-white/80">
        <span className="inline-flex items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> New leads · last 14 days
        </span>
        <span className="tabular-nums text-white">{formatNumber(sum)}</span>
      </div>
      <div className="flex h-24 items-end gap-1 sm:gap-1.5" role="img" aria-label={`${formatNumber(sum)} new leads in the last 14 days`}>
        {days.map((x, i) => {
          const last = i === days.length - 1;
          return (
            <div key={x.d || i} className="group/bar relative flex h-full flex-1 items-end" title={x.d ? `${dayLabel(x.d)}: ${formatNumber(x.n)} new` : undefined}>
              <div
                className={cn('w-full rounded-t-md transition-[height] duration-700', last ? 'bg-white shadow-[0_0_14px_rgba(255,255,255,0.8)]' : 'bg-white/30 group-hover/bar:bg-white/60')}
                style={{ height: `${Math.max(4, (x.n / max) * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] font-medium text-white/55">
        <span>{days[0]?.d ? dayLabel(days[0].d) : ''}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

/** The main card: every lead found, today, the last 14 days, and how many have a phone / email / live ads. */
function LeadsHero({ stats, projects }) {
  const today = stats.scrapedToday || 0;
  return (
    <Link
      to="/leads"
      className="group relative col-span-2 flex flex-col overflow-hidden rounded-[24px] bg-gradient-to-br from-[#5B6CFF] via-[#6A5BF7] to-[#8B5CF6] p-5 text-white shadow-[0_24px_48px_-24px_rgba(91,108,255,0.9)] transition hover:-translate-y-0.5 sm:p-6 xl:row-span-2"
    >
      {/* soft light and a fine dot grid */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-fuchsia-300/20 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white/90">Total leads</p>
            <p className="text-[12px] text-white/70">
              from {formatNumber(projects ?? 0)} {projects === 1 ? 'project' : 'projects'}
            </p>
          </div>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 transition group-hover:bg-white group-hover:text-indigo-600">
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <div className="relative mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
        <p className="font-display text-[52px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[64px]">{formatNumber(stats.total || 0)}</p>
        {today > 0 ? (
          <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-bold ring-1 ring-white/25">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> +{formatNumber(today)} today
          </span>
        ) : (
          !stats.total && <span className="mb-2 text-[13px] text-white/80">Your first search fills this up.</span>
        )}
      </div>

      <Trend trend={stats.trend} />

      <div className="relative mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm sm:gap-4 sm:p-4">
        <Share icon={Phone} label="Phone" value={stats.withPhone} total={stats.total} />
        <Share icon={AtSign} label="Email" value={stats.withEmail} total={stats.total} />
        <Share icon={Radar} label="Live ads" value={stats.adLive} total={stats.total} />
      </div>
    </Link>
  );
}

const TONE = {
  emerald: { bar: 'from-emerald-400 to-teal-500', glow: 'bg-emerald-400/15', chip: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10' },
  sky: { bar: 'from-sky-400 to-blue-500', glow: 'bg-sky-400/15', chip: 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-500/10' },
  amber: { bar: 'from-amber-300 to-orange-500', glow: 'bg-amber-400/15', chip: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10' },
  brand: { bar: 'from-indigo-400 to-violet-500', glow: 'bg-indigo-400/15', chip: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/10' },
};

/** A number card: icon, label, the count, and its share of all leads as a bar. */
function KpiCard({ to, label, hint, value, total, icon, tone }) {
  const t = TONE[tone];
  const p = pct(value, total);
  return (
    <Link
      to={to}
      className="group relative flex min-h-[168px] flex-col overflow-hidden rounded-[22px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(24,22,42,0.04),0_12px_28px_-20px_rgba(24,22,42,0.25)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-20px_rgba(91,108,255,0.45)] dark:border-white/10 dark:bg-white/[0.03] sm:p-5"
    >
      <span aria-hidden="true" className={cn('pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl', t.glow)} />
      <div className="relative flex items-start justify-between gap-2">
        <Icon3D icon={icon} tone={tone} size="sm" />
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', t.chip)}>{p}%</span>
      </div>
      <p className="relative mt-auto pt-4 font-display text-[30px] font-extrabold leading-none tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-[34px]">
        {formatNumber(value || 0)}
      </p>
      <div className="relative mt-1.5 flex items-center justify-between gap-2">
        <p className="truncate text-[13px] font-semibold text-slate-600 dark:text-slate-300">{label}</p>
        <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" aria-hidden="true" />
      </div>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true">
        <div className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-700', t.bar)} style={{ width: `${p}%` }} />
      </div>
      <p className="relative mt-1.5 truncate text-[11px] text-slate-400">{hint}</p>
    </Link>
  );
}

/** One number in the projects card. */
function Lane({ icon: Icon, label, value, tone, live }) {
  return (
    <div className={cn('relative rounded-2xl p-3 ring-1', tone)}>
      <div className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-semibold opacity-80">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> <span className="truncate">{label}</span>
        {live && <span className="ml-auto h-2 w-2 shrink-0 animate-pulse rounded-full bg-current" />}
      </div>
      <p className="mt-1.5 font-display text-[24px] font-extrabold leading-none tabular-nums">{formatNumber(value || 0)}</p>
    </div>
  );
}

/** The projects strip: what is searching, queued and still waiting to be read. */
function ProjectsCard({ stats, projects }) {
  const searching = stats.collecting || 0;
  const queued = stats.queuedJobs || 0;
  const waiting = stats.pending || 0;
  const busy = searching + queued + waiting > 0;
  return (
    <div className="col-span-2 grid items-center gap-4 rounded-[22px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(24,22,42,0.04),0_12px_28px_-20px_rgba(24,22,42,0.25)] dark:border-white/10 dark:bg-white/[0.03] sm:p-5 xl:col-span-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] xl:gap-6">
      <div className="flex min-w-0 items-center gap-3">
        <Icon3D icon={FolderOpen} tone="brand" size="sm" />
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-slate-900 dark:text-white">
            Projects <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300">{formatNumber(projects ?? 0)}</span>
          </p>
          <p className="truncate text-[12px] text-slate-500">
            {busy ? (stats.activeName ? <>Working on “{stats.activeName}”</> : 'Working now') : 'All caught up'}
          </p>
        </div>
        <span className={cn('ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold xl:hidden', busy ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300')}>
          <span className={cn('h-1.5 w-1.5 rounded-full bg-current', busy && 'animate-pulse')} /> {busy ? 'Live' : 'Idle'}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Lane icon={Radar} label="Searching" value={searching} live={searching > 0} tone="bg-violet-50/70 text-violet-700 ring-violet-100 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/20" />
        <Lane icon={Hourglass} label="In queue" value={queued} tone="bg-sky-50/70 text-sky-700 ring-sky-100 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/20" />
        <Lane icon={Clock} label="Pages waiting" value={waiting} live={waiting > 0} tone="bg-amber-50/70 text-amber-700 ring-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20" />
      </div>
      <div className="flex items-center gap-3 xl:flex-col xl:items-end">
        <span className={cn('hidden shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold xl:inline-flex', busy ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300')}>
          <span className={cn('h-1.5 w-1.5 rounded-full bg-current', busy && 'animate-pulse')} /> {busy ? 'Live' : 'Idle'}
        </span>
        <Link to="/projects" className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3.5 py-2 text-[13px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25">
          View projects <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

/** Home's totals as a bento: the leads card on the left, four number cards on the right, projects below. */
export default function HomeStats({ stats, projects }) {
  const total = stats.total || 0;
  return (
    <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <LeadsHero stats={stats} projects={projects} />
      <KpiCard to="/leads?need=phone" label="Phone or WhatsApp" hint="Ready to call or message" value={stats.withPhone} total={total} icon={Phone} tone="emerald" />
      <KpiCard to="/leads?need=email" label="With email" hint="Ready for an email" value={stats.withEmail} total={total} icon={AtSign} tone="sky" />
      <KpiCard to="/leads?ads=live" label="Running ads now" hint="Spending on Facebook ads today" value={stats.adLive} total={total} icon={Radar} tone="amber" />
      <KpiCard to="/leads" label="Contacted" hint="Status changed from New" value={stats.contacted} total={total} icon={MessageCircleMore} tone="brand" />
      <ProjectsCard stats={stats} projects={projects} />
    </section>
  );
}
