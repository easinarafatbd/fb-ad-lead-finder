import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  BadgeDollarSign, Bot, ChevronLeft, Coins, Megaphone, CreditCard, FolderOpen, Gauge, KeyRound, LayoutDashboard, Link2, LogOut, Radio, MailCheck, Menu, Moon, Pause, Play, Plus, Receipt, Search, ScrollText, Settings, Square, Sun, UserCog, Users, X, MessageSquareQuote,
  MapPinned, Contact, Puzzle, Radar,
} from 'lucide-react';
import { api } from '../lib/api';
import { activePlugins } from '../lib/plugins';
import { useAuth } from '../lib/auth';
import { cn, formatNumber } from '../lib/utils';
import { Button, Modal } from './ui';
import TodayCounter from './TodayCounter';
import NotificationBell from './NotificationBell';

// ---------------- live stats shared by every page ----------------
const StatsCtx = createContext({ stats: null, refresh: () => {} });
export const useStats = () => useContext(StatsCtx);

// Two spaces: the WORKSPACE (doing the work — everybody) and, for the team, the ADMIN console (customers, money,
// the engine). The admin switches between them at the top of the menu; the address decides which one is shown.
const WORKSPACE_NAV = (admin, plugins = []) => [
  { label: null, items: [{ to: '/dashboard', label: 'Home', icon: LayoutDashboard, end: true }] },
  {
    label: 'Collect',
    items: [
      { to: '/search', label: 'Searches', icon: Search },
      { to: '/links', label: 'Paste links', icon: Link2 },
      // uses the team's own Facebook account — the team only
      ...(admin ? [{ to: '/comments', label: 'Post comments', icon: MessageSquareQuote }] : []),
    ],
  },
  {
    label: 'Results',
    items: [
      { to: '/leads', label: 'Leads', icon: Users },
      { to: '/projects', label: 'Projects', icon: FolderOpen },
      { to: '/ad-tracker', label: 'Ad Tracker', icon: Radar },
    ],
  },
  // the plugins this account turned on (lib/plugins.js) — each its own item
  ...(plugins.length ? [{ label: 'Plugins', items: plugins.map((p) => ({ to: p.path, label: p.label, icon: p.icon })) }] : []),
  {
    label: 'Account',
    items: [
      { to: '/billing', label: 'Billing', icon: CreditCard },
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/ai-connect', label: 'AI Connect', icon: Bot },
      { to: '/plugins', label: 'Plugins', icon: Puzzle },
    ],
  },
];
const ADMIN_NAV = [
  {
    label: 'Operations',
    items: [
      { to: '/admin', label: 'Overview', icon: Gauge, end: true },
      { to: '/admin/live', label: 'Live activity', icon: Radio },
      { to: '/admin/logs', label: 'Server logs', icon: ScrollText },
    ],
  },
  {
    label: 'Business',
    items: [
      { to: '/admin/users', label: 'Customers', icon: UserCog },
      { to: '/admin/orders', label: 'Orders', icon: Receipt },
      { to: '/admin/plans', label: 'Plans & prices', icon: BadgeDollarSign },
      { to: '/admin/plugins', label: 'Plugins', icon: Puzzle },
      { to: '/admin/notices', label: 'Notices', icon: Megaphone },
    ],
  },
  {
    label: 'Analytics',
    items: [
      { to: '/admin/map', label: 'Market map', icon: MapPinned },
      { to: '/admin/map-users', label: 'Site visitors', icon: Contact },
    ],
  },
];
const navFor = (admin, adminMode, plugins) => (admin && adminMode ? ADMIN_NAV : WORKSPACE_NAV(admin, plugins));
function Logo() {
  return <img src="/favicon.png" alt="" width={36} height={36} className="h-9 w-9 rounded-[22%] shadow-lg shadow-indigo-500/25" />;
}

/** Header: the credits left — a click opens Billing. Red when empty. */
function CreditsPill() {
  const { stats } = useStats();
  const a = stats?.account;
  if (!a) return null;
  const empty = !a.unlimited && a.credits <= 0; // 0 or below (a running search may go down to -overdraft)
  const low = !a.unlimited && a.credits > 0 && a.credits < 50;
  return (
    <NavLink
      to="/billing"
      title={a.unlimited ? 'Unlimited (team account)' : `${a.credits} credits left · ${a.planName} plan — 1 credit = 1 page read`}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold ring-1 ring-inset transition',
        empty
          ? 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30'
          : low
            ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30'
            : 'bg-white text-slate-700 shadow-[0_1px_2px_rgba(24,22,42,0.05)] ring-slate-200 hover:ring-indigo-300 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10',
      )}
    >
      <Coins className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
      <span className="tabular-nums">{a.unlimited ? 'Unlimited' : a.credits.toLocaleString()}</span>
      {!a.unlimited && <span className="hidden font-medium opacity-70 sm:inline">credits</span>}
      {(empty || low) && <span className="hidden sm:inline">· Buy</span>}
    </NavLink>
  );
}

/** A new account: confirm the email first (searches wait until then). */
function VerifyBanner() {
  const { me } = useAuth();
  const [sent, setSent] = useState(false);
  if (!me || me.user.emailVerified !== false) return null;
  const resend = async () => {
    try {
      await api('/auth/verify/resend', { method: 'POST' });
      setSent(true);
      toast.success(`Link sent to ${me.user.email}`);
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100 sm:px-6">
      <MailCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span><b>Confirm your email</b> — we sent a link to {me.user.email}. Searches start once it is confirmed (check the spam folder too).</span>
      <button type="button" onClick={resend} disabled={sent} className="font-semibold underline disabled:no-underline disabled:opacity-60">{sent ? 'Sent' : 'Send it again'}</button>
    </div>
  );
}

/**
 * The left menu. On a computer screen the arrow on its edge makes it slim (icons only) or wide again;
 * `mini` only applies there — on a phone it is always the full slide-in menu.
 */
function Sidebar({ open, onClose, mini, onToggleMini }) {
  const navigate = useNavigate();
  const { stats } = useStats();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const admin = me?.user.role === 'admin';
  const adminMode = admin && /^\/admin(\/|$)/.test(pathname);
  const NAV = navFor(admin, adminMode, activePlugins(me));
  const hideMini = mini && 'lg:hidden'; // text that the slim menu leaves out
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-50 w-[272px] shrink-0 transition-[transform,width] duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:p-3 lg:pr-0',
        open ? 'translate-x-0' : '-translate-x-full',
        mini && 'lg:w-[88px]',
      )}
    >
      <div className="flex h-full flex-col overflow-hidden border-r border-slate-200/80 bg-white shadow-dropdown dark:border-white/10 dark:bg-slate-900 lg:rounded-[24px] lg:border lg:bg-white/80 lg:shadow-card lg:backdrop-blur-xl lg:dark:bg-slate-900/70">
      <button
        type="button"
        onClick={onToggleMini}
        aria-label={mini ? 'Expand the menu' : 'Collapse the menu'}
        aria-expanded={!mini}
        title={mini ? 'Expand the menu' : 'Collapse the menu'}
        className="absolute -right-3.5 top-[84px] z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-dropdown transition hover:scale-110 hover:border-indigo-300 hover:text-indigo-600 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-indigo-300 lg:flex"
      >
        <ChevronLeft className={cn('h-4 w-4 transition-transform duration-300', mini && 'rotate-180')} aria-hidden="true" />
      </button>

      <div className={cn('flex h-[68px] shrink-0 items-center justify-between px-5', mini && 'lg:justify-center lg:px-0')}>
        <NavLink to="/dashboard" className="flex items-center gap-3" onClick={onClose} title={mini ? 'FB Lead Finder' : undefined}>
          <Logo />
          <div className={cn('leading-tight', hideMini)}>
            <div className="font-display text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">FB Lead Finder</div>
            <div className="text-[11px] font-medium text-slate-400">Leads from Meta ads</div>
          </div>
        </NavLink>
        <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden" aria-label="Close navigation">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className={cn('px-4 pt-1', mini && 'lg:px-3')}>
        <button
          onClick={() => {
            navigate('/search?new=1');
            onClose();
          }}
          title={mini ? 'New search' : undefined}
          aria-label="New search"
          className="group relative flex h-11 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-b from-indigo-500 to-indigo-600 text-sm font-semibold text-white shadow-glow transition-all hover:-translate-y-0.5 hover:shadow-glow-lg active:scale-[0.98]"
        >
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent motion-safe:animate-shimmer" />
          <Plus className={cn('relative h-4 w-4', mini && 'lg:h-5 lg:w-5')} aria-hidden="true" />
          <span className={cn('relative', hideMini)}>New search</span>
        </button>

        {/* the team: switch between the work and the admin console */}
        {admin &&
          (mini ? (
            <NavLink
              to={adminMode ? '/dashboard' : '/admin'}
              onClick={onClose}
              title={adminMode ? 'Back to the workspace' : 'Admin console'}
              aria-label={adminMode ? 'Back to the workspace' : 'Admin console'}
              className={cn(
                'mt-2 hidden h-9 w-full items-center justify-center rounded-xl text-[10px] font-bold uppercase tracking-wider transition lg:flex',
                adminMode ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' : 'bg-slate-100 text-slate-500 hover:text-slate-800 dark:bg-white/5 dark:text-slate-400',
              )}
            >
              {adminMode ? 'Work' : 'Admin'}
            </NavLink>
          ) : null)}
        {admin && (
          <div role="tablist" aria-label="Menu" className={cn('mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5', mini && 'lg:hidden')}>
            {[
              ['Workspace', '/dashboard', !adminMode],
              ['Admin', '/admin', adminMode],
            ].map(([label, to, on]) => (
              <NavLink
                key={label}
                to={to}
                role="tab"
                aria-selected={on}
                onClick={onClose}
                className={cn(
                  'rounded-lg py-1.5 text-center text-xs font-semibold transition',
                  on
                    ? label === 'Admin'
                      ? 'bg-amber-400 text-amber-950 shadow-sm'
                      : 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-200'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </div>

      <nav aria-label="Main" className={cn('flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-5', mini && 'lg:space-y-3')}>
        {NAV.map((group, gi) => (
          <div key={gi}>
            {group.label && <p className={cn('px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500', hideMini)}>{group.label}</p>}
            {group.label && mini && <div aria-hidden="true" className="mx-3 mb-2 hidden h-px bg-slate-100 dark:bg-white/10 lg:block" />}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} onClick={onClose} title={mini ? item.label : undefined} aria-label={item.label}>
                    {({ isActive }) => (
                      <span
                        className={cn(
                          'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                          mini && 'lg:justify-center lg:px-0',
                          isActive ? 'font-semibold text-indigo-700 dark:text-white' : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
                        )}
                      >
                        {isActive && (
                          <motion.span layoutId="sidebar-active" className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-100/90 to-violet-50 ring-1 ring-inset ring-indigo-200/60 dark:from-indigo-500/25 dark:to-violet-500/10 dark:ring-indigo-400/20" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
                        )}
                        <item.icon className={cn('relative h-[18px] w-[18px]', isActive ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-400')} aria-hidden="true" />
                        <span className={cn('relative whitespace-nowrap', hideMini)}>{item.label}</span>
                        {/* pages still being read: a small pulsing dot (a number here looked like "new leads") */}
                        {item.to === '/leads' && stats?.pending > 0 && (
                          <span
                            className={cn('h-2 w-2', mini ? 'absolute right-3 top-1.5 hidden lg:flex' : 'relative ml-auto flex')}
                            title={`${formatNumber(stats.pending)} pages still being read — their contacts arrive by themselves`}
                          >
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400/60" />
                            <span className="relative h-2 w-2 rounded-full bg-amber-400" />
                            <span className="sr-only">{formatNumber(stats.pending)} pages still being read</span>
                          </span>
                        )}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* pages read today: a customer's own usage; for the team it is the engine's capacity — admin console only */}
      {stats && (!admin || adminMode) && (
        <div className={cn(hideMini)}>
          <TodayCounter stats={stats} onNavigate={onClose} />
        </div>
      )}
      {stats && mini && (!admin || adminMode) && (
        <button
          type="button"
          onClick={onToggleMini}
          title={`Pages read today: ${stats.workerVisitsToday}${stats.dailyLimit != null ? `/${stats.dailyLimit}` : ''} — click to open the menu`}
          className="mx-3 mb-3 hidden flex-col items-center gap-1 rounded-xl bg-slate-50 py-2 text-[10px] font-bold tabular-nums text-slate-500 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 lg:flex"
        >
          {stats.workerVisitsToday >= 1000 ? `${(stats.workerVisitsToday / 1000).toFixed(1)}k` : stats.workerVisitsToday}
          {stats.dailyLimit != null && (
            <span className="h-1 w-8 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <span className="block h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400" style={{ width: `${Math.min(100, (stats.workerVisitsToday / Math.max(1, stats.dailyLimit)) * 100)}%` }} />
            </span>
          )}
        </button>
      )}
      </div>
    </aside>
  );
}

/**
 * Work control in the header — only shown while a project is being worked on:
 *   running → "Running · <project>"  [Pause] [Stop]
 *   paused  → "Paused"               [Resume] [Stop]
 * Nothing to do → hidden.
 */
function RunnerPill() {
  const { stats, refresh } = useStats();
  const { me } = useAuth();
  const admin = me?.user.role === 'admin';
  const [busy, setBusy] = useState('');
  const [confirmStop, setConfirmStop] = useState(false);
  if (!stats?.active) return null;

  const toggle = async () => {
    // pausing stops the reading for every account — asked first
    if (stats.running && !window.confirm('Pause the engine? Reading stops for every account until you press Resume.')) return;
    setBusy('toggle');
    try {
      await api('/settings', { method: 'PUT', body: { worker: { running: !stats.running } } });
      await refresh();
      toast.success(stats.running ? 'Paused' : 'Resumed');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const stop = async () => {
    setBusy('stop');
    try {
      const r = await api('/runner/stop', { method: 'POST' });
      setConfirmStop(false);
      await refresh();
      toast.success('Stopped', { description: `${r.searches} searches and ${r.pages} pages cancelled. Everything found so far is kept.` });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  const waitUntil = stats.cooldownUntil ? new Date(stats.cooldownUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  // reading stops only at the end of the overdraft (e.g. -50)
  const noCredits = stats.account && !stats.account.unlimited && stats.account.credits <= -(stats.account.overdraft || 0);
  const doing = stats.collecting ? 'collecting ads' : noCredits && stats.pending ? 'waiting for credits' : waitUntil ? `break until ${waitUntil}` : stats.pending ? 'reading pages' : 'starting';
  const waiting = noCredits && stats.pending && !stats.collecting;
  return (
    <>
      <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2">
        {/* short: the state and the project; the rest in the tooltip — a click opens the searches */}
        <Link
          to="/search"
          className={cn(
            'hidden max-w-[260px] items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset transition hover:brightness-95 sm:inline-flex',
            stats.running && !waiting
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
              : 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
          )}
          title={[stats.activeName, stats.running ? doing : stats.pausedReason].filter(Boolean).join(' — ')}
        >
          <span className={cn('h-2 w-2 shrink-0 rounded-full bg-current', stats.running && !waiting && 'animate-pulse')} />
          <span className="shrink-0">{waiting ? 'Waiting' : stats.running ? 'Running' : 'Paused'}</span>
          {stats.activeName && <span className="truncate font-medium opacity-80">· {stats.activeName}</span>}
        </Link>
        {admin && (
          <button
            onClick={toggle}
            disabled={!!busy}
            title="Pauses the worker for every user"
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold shadow-sm transition disabled:opacity-50',
              stats.running
                ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/5'
                : 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-indigo-600/25 hover:shadow-md',
            )}
          >
            {stats.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {stats.running ? 'Pause' : 'Resume'}
          </button>
        )}
        <button
          onClick={() => setConfirmStop(true)}
          disabled={!!busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 shadow-sm transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:bg-slate-900 dark:hover:bg-rose-500/10"
        >
          <Square className="h-3 w-3 fill-current" /> Stop
        </button>
      </motion.div>

      <Modal
        open={confirmStop}
        onClose={() => setConfirmStop(false)}
        title="Stop the work?"
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setConfirmStop(false)}>No, keep going</Button>
            <Button variant="danger" loading={busy === 'stop'} onClick={stop}>
              {busy !== 'stop' && <Square className="h-3.5 w-3.5 fill-current" />} Stop
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <p>Work that hasn't happened yet will be cancelled:</p>
          <ul className="grid grid-cols-2 gap-2">
            <li className="rounded-xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
              <span className="block font-display text-lg font-extrabold tabular-nums text-rose-700 dark:text-rose-300">{stats.queuedJobs + stats.collecting}</span>
              <span className="text-xs text-rose-700/80 dark:text-rose-300/80">Search</span>
            </li>
            <li className="rounded-xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
              <span className="block font-display text-lg font-extrabold tabular-nums text-rose-700 dark:text-rose-300">{stats.pending}</span>
              <span className="text-xs text-rose-700/80 dark:text-rose-300/80">Unread pages</span>
            </li>
          </ul>
          <p className="text-xs text-slate-500">
            Only your own searches are stopped. All leads and contacts found so far are kept, and you can restart the stopped pages later from the project folder.
          </p>
        </div>
      </Modal>
    </>
  );
}

/** Top bar: find a lead by name, phone, email or keyword — opens All Leads with that search. */
function TopSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const v = q.trim();
    navigate(v ? `/leads?q=${encodeURIComponent(v)}` : '/leads');
  };
  return (
    <form onSubmit={submit} role="search" className="relative hidden w-full max-w-sm md:block">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find a lead — name, phone, email, keyword"
        aria-label="Find a lead"
        className="h-10 w-full rounded-full border border-slate-200/80 bg-white/80 pl-10 pr-4 text-sm text-slate-900 shadow-[0_1px_2px_rgba(24,22,42,0.04)] transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:focus:bg-slate-900"
      />
    </form>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('fblf_theme', next ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  };
  return (
    <button onClick={toggle} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Light mode' : 'Dark mode'} className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-sm dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white">
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

function PasswordModal({ open, onClose }) {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setF({ current: '', next: '', again: '' });
      setError('');
    }
  }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.again) return setError('The new passwords are not the same');
    setBusy(true);
    setError('');
    try {
      await api('/auth/password', { method: 'POST', body: { current: f.current, next: f.next } });
      toast.success('Password changed', { description: 'Other devices were logged out.' });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const field = (k, label, auto) => (
    <div>
      <label htmlFor={`pw-${k}`} className="label">{label}</label>
      <input id={`pw-${k}`} type="password" autoComplete={auto} className="input" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} required />
    </div>
  );
  return (
    <Modal open={open} onClose={onClose} title="Change password" width="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        {field('current', 'Current password', 'current-password')}
        {field('next', 'New password (8+ characters)', 'new-password')}
        {field('again', 'New password again', 'new-password')}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

function UserMenu() {
  const { me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [open]);
  if (!me) return null;
  const initials = (me.user.name || me.user.email).slice(0, 2).toUpperCase();
  return (
    <div className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white shadow-glow ring-2 ring-white dark:ring-slate-900"
      >
        {initials}
      </button>
      {open && (
        <div role="menu" onClick={(e) => e.stopPropagation()} className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-dropdown dark:border-white/10 dark:bg-slate-900">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{me.user.name}</p>
            <p className="truncate text-xs text-slate-500">{me.user.email}</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">{me.user.role}</p>
          </div>
          <div className="my-1 h-px bg-slate-100 dark:bg-white/10" />
          <button role="menuitem" onClick={() => { setOpen(false); setPw(true); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5">
            <KeyRound className="h-4 w-4 opacity-70" /> Change password
          </button>
          <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
            <LogOut className="h-4 w-4 opacity-70" /> Log out
          </button>
        </div>
      )}
      <PasswordModal open={pw} onClose={() => setPw(false)} />
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const location = useLocation();
  const isAdmin = useAuth().me?.user.role === 'admin';
  const fullBleed = /\/s\//.test(location.pathname); // sheet view uses the whole width

  // Slim menu: the user's own choice (remembered), but a project's sheet (its leads) folds it on its own
  // for more room — the arrow still opens it there, and leaving the sheet brings back the user's choice.
  const [miniPref, setMiniPref] = useState(() => {
    try {
      return localStorage.getItem('fblf_sidebar_mini') === '1';
    } catch {
      return false;
    }
  });
  const [sheetOverride, setSheetOverride] = useState(null); // the arrow pressed while on a sheet
  useEffect(() => setSheetOverride(null), [fullBleed]);
  const mini = fullBleed ? (sheetOverride ?? true) : miniPref;
  // the sheet grid sizes itself on window resize — tell it once the menu has finished sliding
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 330);
    return () => clearTimeout(t);
  }, [mini]);
  const toggleMini = () => {
    if (fullBleed) return setSheetOverride(!mini);
    setMiniPref((m) => {
      try {
        localStorage.setItem('fblf_sidebar_mini', m ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !m;
    });
  };

  const refresh = useCallback(async () => {
    try {
      setStats(await api('/stats'));
    } catch {
      /* auth errors are handled globally */
    }
  }, []);
  // the header pill and sidebar counter: every 5 s while something runs (the server keeps an answer 4 s), every 20 s when idle
  const activeRef = useRef(false);
  activeRef.current = !!stats?.active;
  useEffect(() => {
    let timer;
    const loop = async () => {
      if (!document.hidden) await refresh();
      timer = setTimeout(loop, activeRef.current ? 5000 : 20000);
    };
    loop();
    return () => clearTimeout(timer);
  }, [refresh]);

  return (
    <StatsCtx.Provider value={{ stats, refresh }}>
      <div className="app-bg flex min-h-screen">
        {open && <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
        <Sidebar open={open} onClose={() => setOpen(false)} mini={mini} onToggleMini={toggleMini} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-2 border-b border-slate-200/60 bg-slate-50/70 px-4 backdrop-blur-xl dark:border-white/[0.06] dark:bg-slate-950/60 sm:gap-3 sm:px-6 lg:mx-3 lg:mt-3 lg:h-16 lg:rounded-[20px] lg:border lg:border-slate-200/70 lg:bg-white/60 lg:px-4 lg:shadow-card lg:dark:border-white/[0.08] lg:dark:bg-slate-900/50">
            <button onClick={() => setOpen(true)} className="rounded-full p-2 text-slate-500 hover:bg-white lg:hidden" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <TopSearch />
            <div className="flex-1" />
            <RunnerPill />
            <CreditsPill />
            <NotificationBell />
            <ThemeToggle />
            <UserMenu />
          </header>
          <VerifyBanner />
          {isAdmin && stats?.worker?.outdated && stats.worker.seenAgo < 600 && (
            <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 sm:px-6">
              <b>An old extension version is running ({stats.worker.version}) — latest is {stats.worker.latest}.</b>
              {stats.worker.oldCopies?.length > 0 && (
                <span className="w-full text-xs">Online now: {stats.worker.oldCopies.join(' · ')}</span>
              )}
              <span>
                On that computer open <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">chrome://extensions</code>: press <b>Developer mode → Update</b>. If FB Ad Lead Finder is listed <b>twice</b>, Remove the old downloaded (ZIP) copy and keep the Chrome Web Store one.
              </span>
            </div>
          )}
          {!isAdmin && stats?.extensionOld && (
            <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 sm:px-6">
              <b>Your Chrome extension is out of date ({stats.extensionOld.running}) — the latest is {stats.extensionOld.latest}.</b>
              <span>
                It still works, and Chrome updates it by itself. To update now: open <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">chrome://extensions</code> → <b>Developer mode</b> → <b>Update</b>. Still on the old ZIP copy? <Link to="/connect-extension" className="font-semibold underline">Add it from the Chrome Web Store</Link>.
              </span>
            </div>
          )}
          <main id="main" className={cn('w-full flex-1', fullBleed ? 'p-0' : 'mx-auto max-w-[1680px] p-4 sm:p-6 lg:px-8 lg:py-7')}>
            <Outlet />
          </main>
        </div>
      </div>
    </StatsCtx.Provider>
  );
}
