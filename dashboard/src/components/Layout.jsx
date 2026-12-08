import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  BadgeDollarSign, Bot, ChevronDown, Coins, Megaphone, CreditCard, FolderOpen, Gauge, KeyRound, LayoutDashboard, Link2, LogOut, Radio, MailCheck, Menu, Moon, Pause, Play, Plus, Receipt, Search, ScrollText, Settings, Square, Sun, UserCog, Users, X, MessageSquareQuote,
  MapPinned, Contact, Puzzle, Radar, PanelLeftClose, PanelLeftOpen, ArrowLeftRight, Sparkles, Facebook, Lock, Chrome, UserRound,
} from 'lucide-react';
import { api } from '../lib/api';
import { activePlugins } from '../lib/plugins';
import { useAuth } from '../lib/auth';
import { cn, formatNumber } from '../lib/utils';
import { Button, Modal } from './ui';
import TodayCounter from './TodayCounter';
import NotificationBell from './NotificationBell';
import { AdCheckPill } from './AdCheck';
import { useOnboarding } from './Onboarding';

// the Facebook tools a new customer reaches only after connecting the Chrome extension
const LOCKED_PAGE = /^\/(search|leads|projects|links|ad-tracker)(\/|$)/;

// ---------------- live stats shared by every page ----------------
const StatsCtx = createContext({ stats: null, refresh: () => {}, onb: null, locked: false });
export const useStats = () => useContext(StatsCtx);

// Two spaces: the WORKSPACE (doing the work — everybody) and, for the team, the ADMIN console (customers, money,
// the engine). The admin switches between them at the top of the menu; the address decides which one is shown.
// Each product is one dropdown with its own pages: Facebook Ads (the core tool) and the plugins this account
// turned on (lib/plugins.js, e.g. Google Ads) — then the account.
const WORKSPACE_NAV = (admin, plugins = []) => [
  {
    label: 'Tools',
    items: [
      {
        to: '/dashboard',
        key: 'facebook-ads',
        label: 'Facebook Ads',
        icon: Facebook,
        children: [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/search', label: 'Searches', icon: Search, lock: true },
          // what the searches bring in — shown one step in, under Searches
          { to: '/leads', label: 'Leads', icon: Users, lock: true, nested: true },
          { to: '/projects', label: 'Projects', icon: FolderOpen, lock: true, nested: true },
          { to: '/links', label: 'Paste links', icon: Link2, lock: true },
          // uses the team's own Facebook account — the team only
          ...(admin ? [{ to: '/comments', label: 'Post comments', icon: MessageSquareQuote }] : []),
          ...(admin ? [{ to: '/ad-tracker', label: 'Ad Tracker', icon: Radar, lock: true }] : []),
        ],
      },
      ...plugins.map((p) => ({ to: p.path, label: p.label, icon: p.icon, children: p.children })),
    ],
  },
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
  return <img src="/favicon.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-[22%] shadow-lg shadow-indigo-500/30 ring-1 ring-white/10" />;
}
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

/** Header: the credits left — a click opens Billing. Red when empty. (On a wide screen the menu's plan card shows it.) */
function CreditsPill({ className }) {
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
        className,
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

/** One menu row. The page you are on gets the menu's single bright pill (blue → violet; it slides between rows). */
function NavItem({ item, mini, hideMini, onClose, stats, small }) {
  const { locked } = useStats();
  const navigate = useNavigate();
  if (item.lock && locked) {
    // not yet: the Chrome extension comes first — a quiet row with a lock that says why
    const why = 'Connect the Chrome extension first';
    return (
      <li>
        <button
          type="button"
          aria-disabled="true"
          title={mini ? `${item.label} — ${why}` : why}
          onClick={() => toast(why, { description: 'It collects the ads for your searches. It unlocks Searches, Leads and Projects.', action: { label: 'Connect', onClick: () => navigate('/connect-extension') } })}
          className={cn(
            'flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 text-slate-500 transition-colors hover:bg-white/[0.03]',
            small ? 'h-9 text-[13px]' : 'h-10 text-[13.5px]',
            mini && 'lg:h-11 lg:justify-center lg:px-0',
          )}
        >
          <item.icon className={cn('shrink-0 opacity-60', small ? 'h-4 w-4' : 'h-[18px] w-[18px]')} aria-hidden="true" />
          <span className={cn('truncate opacity-70', hideMini)}>{item.label}</span>
          <Lock className={cn('ml-auto h-3.5 w-3.5 shrink-0 text-slate-500', hideMini)} aria-hidden="true" />
          <span className="sr-only">(locked — {why})</span>
        </button>
      </li>
    );
  }
  return (
    <li>
      <NavLink to={item.to} end={item.end} onClick={onClose} title={mini ? item.label : undefined} aria-label={item.label} className="group block rounded-xl">
        {({ isActive }) => (
          <span
            className={cn(
              'relative flex items-center gap-3 rounded-xl px-3 transition-colors',
              small ? 'h-9 text-[13px]' : 'h-10 text-[13.5px]',
              mini && 'lg:h-11 lg:justify-center lg:px-0',
              isActive
                ? 'font-semibold text-white'
                : 'font-medium text-slate-600 group-hover:bg-indigo-50/70 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:bg-white/[0.06] dark:group-hover:text-white',
            )}
          >
            {isActive && <motion.span layoutId="sidebar-active" className="side-active absolute inset-0 rounded-xl" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
            <item.icon
              className={cn(
                'relative shrink-0',
                small ? 'h-4 w-4' : 'h-[18px] w-[18px]',
                mini && 'lg:h-[18px] lg:w-[18px]',
                isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300',
              )}
              aria-hidden="true"
            />
            <span className={cn('relative truncate', hideMini)}>{item.label}</span>
            {/* pages still being read: a small pulsing dot (a number here looked like "new leads") */}
            {item.to === '/leads' && stats?.pending > 0 && (
              <span className={cn('h-2 w-2', mini ? 'absolute right-2.5 top-2 hidden lg:flex' : 'relative ml-auto flex')} title={`${formatNumber(stats.pending)} pages still being read — their contacts arrive by themselves`}>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400/60" />
                <span className="relative h-2 w-2 rounded-full bg-amber-400" />
                <span className="sr-only">{formatNumber(stats.pending)} pages still being read</span>
              </span>
            )}
          </span>
        )}
      </NavLink>
    </li>
  );
}

const onPage = (pathname, c) => (c.end ? pathname === c.to : pathname === c.to || pathname.startsWith(`${c.to}/`));

/**
 * A product with its own pages (Facebook Ads: Dashboard / Searches / Leads …; a plugin like Google Ads): a button that
 * opens and closes its list. Open by itself while you are on one of its pages. The slim menu shows the pages as icons.
 */
function NavGroup({ item, mini, hideMini, onClose, pathname, stats }) {
  const inside = item.children.some((c) => onPage(pathname, c));
  const [open, setOpen] = useState(inside);
  useEffect(() => {
    if (inside) setOpen(true);
  }, [inside]);
  const listId = `nav-${(item.key || item.to).replace(/\W/g, '')}`;
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={listId}
        className={cn(
          'group flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] transition-colors',
          mini && 'lg:hidden',
          inside
            ? 'font-semibold text-slate-900 dark:text-white'
            : 'font-medium text-slate-600 hover:bg-indigo-50/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white',
        )}
      >
        <span
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset transition',
            inside
              ? 'bg-gradient-to-br from-indigo-500 to-violet-500 text-white ring-white/20'
              : 'bg-slate-50 text-slate-500 ring-slate-200/80 group-hover:text-indigo-600 dark:bg-white/[0.05] dark:text-slate-300 dark:ring-white/10',
          )}
        >
          <item.icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="truncate">{item.label}</span>
        <ChevronDown className={cn('ml-auto h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <ul id={listId} className={cn('mt-1 space-y-0.5', !open && 'hidden', mini ? 'lg:block' : 'ml-[26px] border-l border-slate-200 pl-2.5 dark:border-white/10')}>
        {item.children.map((c, i) => {
          if (c.nested && !mini) {
            // pages that belong to the one above (Leads, Projects under Searches): one step further in, drawn once as a group
            if (item.children[i - 1]?.nested) return null;
            const run = [];
            for (let k = i; k < item.children.length && item.children[k].nested; k++) run.push(item.children[k]);
            return (
              <li key={`nest-${c.to}`}>
                <ul className="ml-[18px] space-y-0.5 border-l border-slate-200 pl-2 dark:border-white/10">
                  {run.map((n) => (
                    <NavItem key={n.to + n.label} item={n} mini={mini} hideMini={hideMini} onClose={onClose} stats={stats} small />
                  ))}
                </ul>
              </li>
            );
          }
          return <NavItem key={c.to + c.label} item={{ ...c, label: mini ? `${item.label} · ${c.label}` : c.label }} mini={mini} hideMini={hideMini} onClose={onClose} stats={stats} small />;
        })}
      </ul>
    </li>
  );
}

/** The menu's search: find a lead by name, phone, email or keyword — opens Leads with it. Ctrl/⌘ K jumps here. */
function SideSearch({ mini, onExpand, onClose, inputRef }) {
  const navigate = useNavigate();
  const { locked } = useStats();
  const [q, setQ] = useState('');
  if (locked) return null; // nothing to find before the extension is connected
  const submit = (e) => {
    e.preventDefault();
    const v = q.trim();
    navigate(v ? `/leads?q=${encodeURIComponent(v)}` : '/leads');
    setQ('');
    inputRef.current?.blur();
    onClose();
  };
  return (
    <>
      {mini && (
        <button
          type="button"
          onClick={onExpand}
          title={`Find a lead (${IS_MAC ? '⌘K' : 'Ctrl K'})`}
          aria-label="Find a lead"
          className="mx-auto hidden h-11 w-11 items-center justify-center rounded-xl text-slate-500 ring-1 ring-inset ring-slate-200 transition hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:ring-white/10 dark:hover:bg-white/[0.06] dark:hover:text-white lg:flex"
        >
          <Search className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      )}
      <form onSubmit={submit} role="search" className={cn('relative', mini && 'lg:hidden')}>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a lead…"
          aria-label="Find a lead — name, phone, email or keyword"
          title="Name, phone, email or keyword"
          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-16 text-[13px] text-slate-900 transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-white dark:hover:border-white/15 dark:focus:bg-white/[0.08] [&::-webkit-search-cancel-button]:hidden"
        />
        {!q && (
          <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-500 shadow-sm dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 sm:block">
            {IS_MAC ? '⌘ K' : 'Ctrl K'}
          </kbd>
        )}
      </form>
    </>
  );
}

/** The bottom of the menu for a customer: their plan and credits, with the way to buy more — the brand gradient. */
function PlanCard({ account, onClose }) {
  if (!account) return null;
  const empty = !account.unlimited && account.credits <= 0;
  const low = !account.unlimited && account.credits > 0 && account.credits < 50;
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#5B6CFF] via-indigo-500 to-violet-500 p-4 text-white shadow-glow">
      <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/25 blur-2xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 -left-6 h-24 w-24 rounded-full bg-sky-300/30 blur-2xl" />
      <p className="relative flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/80">
        <Sparkles className="h-3 w-3" aria-hidden="true" /> {account.planName || 'Free'} plan
      </p>
      <p className="relative mt-1.5 font-display text-[26px] font-extrabold leading-none tracking-tight tabular-nums">
        {account.unlimited ? 'Unlimited' : account.credits.toLocaleString()}
        {!account.unlimited && <span className="ml-1.5 text-xs font-semibold tracking-normal text-white/75">credits</span>}
      </p>
      <p className={cn('relative mt-1 text-[11px]', empty || low ? 'font-semibold text-amber-200' : 'text-white/75')}>
        {empty ? 'No credits — searches paused' : low ? 'Running low' : '1 credit = 1 Page read'}
      </p>
      {!account.unlimited && (
        <Link to="/billing" onClick={onClose} className="relative mt-3 flex h-9 items-center justify-center gap-1.5 rounded-xl bg-white text-[13px] font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50">
          <Coins className="h-3.5 w-3.5" aria-hidden="true" /> {empty || low ? 'Buy credits' : 'Top up'}
        </Link>
      )}
    </div>
  );
}

/**
 * The left menu: a white panel apart from the page (deep ink in dark mode). On a computer screen the panel button
 * makes it a slim icon rail or wide again; `mini` only applies there — on a phone it is always the slide-in drawer.
 */
function Sidebar({ open, onClose, mini, onToggleMini, searchRef, onSearchExpand }) {
  const navigate = useNavigate();
  const { stats, locked } = useStats();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const admin = me?.user.role === 'admin';
  const adminMode = admin && /^\/admin(\/|$)/.test(pathname);
  const NAV = navFor(admin, adminMode, activePlugins(me));
  const hideMini = mini && 'lg:hidden'; // text that the slim menu leaves out
  const iconBtn = 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-white';
  return (
    <aside
      aria-label="Menu"
      className={cn(
        'fixed inset-y-0 left-0 z-50 w-[288px] max-w-[86vw] shrink-0 p-2 transition-[transform,width] duration-300 lg:sticky lg:top-3 lg:z-auto lg:h-[calc(100vh-1.5rem)] lg:max-w-none lg:translate-x-0 lg:self-start lg:p-0',
        open ? 'translate-x-0' : '-translate-x-full',
        mini ? 'lg:w-[84px]' : 'lg:w-[264px]',
      )}
    >
      <div className="side-panel dark relative flex h-full flex-col rounded-[24px] text-slate-100">
        {/* brand + collapse */}
        <div className={cn('flex h-[76px] shrink-0 items-center gap-3 px-4', mini && 'lg:h-auto lg:flex-col lg:justify-center lg:gap-3 lg:px-0 lg:pb-3 lg:pt-5')}>
          <NavLink to={adminMode ? '/admin' : '/dashboard'} className="flex min-w-0 items-center gap-3 rounded-xl" onClick={onClose} title={mini ? 'FB Lead Finder' : undefined}>
            <Logo />
            <div className={cn('min-w-0 leading-tight', hideMini)}>
              <div className="truncate font-display text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">FB Lead Finder</div>
              <div className={cn('truncate text-[11px] font-medium', adminMode ? 'text-amber-600 dark:text-amber-300' : 'text-slate-400')}>{adminMode ? 'Admin console' : 'Leads from Meta ads'}</div>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={onToggleMini}
            aria-label={mini ? 'Expand the menu' : 'Collapse the menu'}
            aria-expanded={!mini}
            title={mini ? 'Expand the menu' : 'Collapse the menu'}
            className={cn('hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl transition lg:flex', iconBtn, !mini && 'ml-auto')}
          >
            {mini ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
          <button type="button" onClick={onClose} className={cn('ml-auto rounded-xl p-2 lg:hidden', iconBtn)} aria-label="Close the menu">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* the main action and the search */}
        <div className={cn('space-y-2.5 px-4', mini && 'lg:px-0')}>
          {!adminMode && locked && (
            // before the extension: the one thing to do, in place of "New search"
            <button
              type="button"
              onClick={() => {
                navigate('/connect-extension');
                onClose();
              }}
              title={mini ? 'Connect the Chrome extension' : undefined}
              aria-label="Connect the Chrome extension"
              aria-current={pathname.startsWith('/connect-extension') ? 'page' : undefined}
              className={cn(
                'side-active flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-[13.5px] font-bold text-white transition hover:brightness-110 active:scale-[0.98]',
                pathname.startsWith('/connect-extension') && 'ring-2 ring-white/60 ring-offset-2 ring-offset-[#24213B]',
                mini && 'lg:mx-auto lg:h-11 lg:w-11',
              )}
            >
              <Chrome className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={hideMini}>Connect extension</span>
            </button>
          )}
          {!adminMode && !locked && (
            <button
              type="button"
              onClick={() => {
                navigate('/search?new=1');
                onClose();
              }}
              title={mini ? 'New search' : undefined}
              aria-label="New search"
              className={cn(
                'group flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-50 text-[13.5px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100 transition hover:bg-indigo-100/80 active:scale-[0.98] dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/20 dark:hover:bg-indigo-500/25',
                mini && 'lg:mx-auto lg:h-11 lg:w-11',
              )}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#5B6CFF] to-violet-500 text-white shadow-sm transition group-hover:rotate-90">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className={hideMini}>New search</span>
            </button>
          )}
          <SideSearch mini={mini} onExpand={onSearchExpand} onClose={onClose} inputRef={searchRef} />
        </div>

        <nav aria-label="Main" className={cn('mt-3 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 pb-4 pt-2', mini && 'lg:space-y-3 lg:px-[18px]')}>
          {NAV.map((group, gi) => (
            <div key={gi}>
              {group.label && <p className={cn('px-3 pb-2 text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500', hideMini)}>{group.label}</p>}
              {group.label && mini && gi > 0 && <div aria-hidden="true" className="mx-2 mb-3 hidden h-px bg-slate-200 dark:bg-white/10 lg:block" />}
              <ul className="space-y-1">
                {group.items.map((item) =>
                  item.children ? (
                    <NavGroup key={item.key || item.to} item={item} mini={mini} hideMini={hideMini} onClose={onClose} pathname={pathname} stats={stats} />
                  ) : (
                    <NavItem key={item.to} item={item} mini={mini} hideMini={hideMini} onClose={onClose} stats={stats} />
                  ),
                )}
              </ul>
            </div>
          ))}
        </nav>

        {/* bottom: a customer's plan; pages read today (a customer's usage / the team's engine capacity in the admin console);
            and for the team, the switch between the workspace and the admin console */}
        <div className={cn('shrink-0 space-y-2.5 border-t border-slate-100 p-3 dark:border-white/[0.07]', mini && 'lg:hidden')}>
          {!admin && <PlanCard account={stats?.account} onClose={onClose} />}
          {stats && (!admin || adminMode) && <TodayCounter stats={stats} onNavigate={onClose} />}
          {admin && (
            <NavLink
              to={adminMode ? '/dashboard' : '/admin'}
              onClick={onClose}
              className={cn(
                'group flex items-center gap-3 rounded-2xl p-3 ring-1 ring-inset transition',
                adminMode
                  ? 'bg-indigo-50/70 ring-indigo-100 hover:bg-indigo-50 dark:bg-white/[0.04] dark:ring-white/10 dark:hover:bg-white/[0.08]'
                  : 'bg-amber-50 ring-amber-200/70 hover:bg-amber-100/70 dark:bg-amber-400/10 dark:ring-amber-300/20 dark:hover:bg-amber-400/15',
              )}
            >
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', adminMode ? 'bg-gradient-to-br from-[#5B6CFF] to-violet-500 text-white' : 'bg-amber-400 text-amber-950')}>
                {adminMode ? <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" /> : <Gauge className="h-[18px] w-[18px]" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[13px] font-semibold text-slate-900 dark:text-white">{adminMode ? 'Back to workspace' : 'Admin console'}</span>
                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{adminMode ? 'Searches, leads, projects' : 'Customers, orders, the engine'}</span>
              </span>
              <ArrowLeftRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-slate-700 dark:group-hover:text-white" aria-hidden="true" />
            </NavLink>
          )}
        </div>

        {/* the slim rail's bottom: credits / pages today / the space switch, as small buttons */}
        {mini && (
          <div className="hidden shrink-0 flex-col items-center gap-2 border-t border-slate-100 py-3 dark:border-white/[0.07] lg:flex">
            {!admin && stats?.account && !stats.account.unlimited && (
              <Link to="/billing" title={`${stats.account.credits} credits left · ${stats.account.planName} plan`} className="flex w-12 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold tabular-nums text-slate-600 transition hover:bg-indigo-50 dark:text-slate-200 dark:hover:bg-white/[0.08]">
                <Coins className="h-4 w-4 text-indigo-500 dark:text-indigo-300" aria-hidden="true" />
                {stats.account.credits >= 1000 ? `${(stats.account.credits / 1000).toFixed(1)}k` : stats.account.credits}
              </Link>
            )}
            {stats && (!admin || adminMode) && (
              <button
                type="button"
                onClick={onToggleMini}
                title={`Pages read today: ${stats.workerVisitsToday}${stats.dailyLimit != null ? `/${stats.dailyLimit}` : ''} — click to open the menu`}
                className="flex w-12 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold tabular-nums text-slate-500 transition hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-white/[0.08]"
              >
                {stats.workerVisitsToday >= 1000 ? `${(stats.workerVisitsToday / 1000).toFixed(1)}k` : stats.workerVisitsToday}
                {stats.dailyLimit != null && (
                  <span className="h-1 w-8 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <span className="block h-full rounded-full bg-gradient-to-r from-[#5B6CFF] to-violet-400" style={{ width: `${Math.min(100, (stats.workerVisitsToday / Math.max(1, stats.dailyLimit)) * 100)}%` }} />
                  </span>
                )}
              </button>
            )}
            {admin && (
              <NavLink
                to={adminMode ? '/dashboard' : '/admin'}
                title={adminMode ? 'Back to the workspace' : 'Admin console'}
                aria-label={adminMode ? 'Back to the workspace' : 'Admin console'}
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-xl transition',
                  adminMode ? 'text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-indigo-50 dark:text-slate-300 dark:ring-white/10 dark:hover:bg-white/[0.08]' : 'bg-amber-400 text-amber-950 hover:bg-amber-300',
                )}
              >
                {adminMode ? <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" /> : <Gauge className="h-[18px] w-[18px]" aria-hidden="true" />}
              </NavLink>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

/** Where you are, for the header: the menu group and the page's name (the longest menu address that matches). */
function usePlace() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const admin = me?.user.role === 'admin';
  const adminMode = admin && /^\/admin(\/|$)/.test(pathname);
  let best = null;
  for (const g of navFor(admin, adminMode, activePlugins(me))) {
    for (const it of g.items) {
      for (const x of [it, ...(it.children || []).map((c) => ({ ...c, parent: it.label }))]) {
        const hit = x.end ? pathname === x.to : pathname === x.to || pathname.startsWith(`${x.to}/`);
        if (hit && (!best || x.to.length >= best.to.length)) best = { to: x.to, title: x.label, group: x.parent || g.label };
      }
    }
  }
  // pages that are not in the menu still say where they are
  if (!best && pathname.startsWith('/connect-extension')) best = { title: 'Connect extension', group: 'Getting started' };
  return { ...(best || { title: '', group: '' }), adminMode };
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
  // a customer out of credits: searches are paused (server: billing.js pauseForCredits) — say so, and offer credits
  if (!admin && stats?.noCredits && (stats.active || stats.creditPaused)) {
    return (
      <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2">
        <Link
          to="/search"
          title="Your credits are used up — searches are paused until you buy credits"
          className="hidden items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200 sm:inline-flex dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
        >
          <Pause className="h-3 w-3" aria-hidden="true" /> Paused · no credits
        </Link>
        <Link
          to="/billing"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-3 text-xs font-bold text-white shadow-sm shadow-indigo-600/25 transition hover:shadow-md"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Buy credits
        </Link>
      </motion.div>
    );
  }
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

const HEADER_BTN = 'flex h-10 w-10 items-center justify-center rounded-full text-slate-500 ring-1 ring-inset ring-slate-200/80 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:ring-white/10 dark:hover:bg-white/[0.06] dark:hover:text-white';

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
    <button type="button" onClick={toggle} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Light mode' : 'Dark mode'} className={HEADER_BTN}>
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

export function PasswordModal({ open, onClose }) {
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

/** The header's user chip: avatar, name and email — opens the account menu. */
function UserMenu() {
  const { me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('click', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  if (!me) return null;
  const initials = (me.user.name || me.user.email).slice(0, 2).toUpperCase();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="flex items-center gap-2.5 rounded-full p-0.5 transition hover:bg-slate-50 dark:hover:bg-white/[0.06] xl:pr-3"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white shadow-glow ring-2 ring-white dark:ring-[#121020]">{initials}</span>
        <span className="hidden min-w-0 max-w-[180px] text-left leading-tight xl:block">
          <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-white">{me.user.name || me.user.email.split('@')[0]}</span>
          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{me.user.email}</span>
        </span>
        <ChevronDown className={cn('hidden h-4 w-4 text-slate-400 transition-transform xl:block', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" onClick={(e) => e.stopPropagation()} className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-dropdown dark:border-white/10 dark:bg-slate-900">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{me.user.name}</p>
            <p className="truncate text-xs text-slate-500">{me.user.email}</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">{me.user.role}</p>
          </div>
          <div className="my-1 h-px bg-slate-100 dark:bg-white/10" />
          <Link role="menuitem" to="/settings?tab=profile" onClick={() => setOpen(false)} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5">
            <UserRound className="h-4 w-4 opacity-70" /> My profile
          </Link>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5">
            <Settings className="h-4 w-4 opacity-70" /> Settings
          </Link>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); setPw(true); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5">
            <KeyRound className="h-4 w-4 opacity-70" /> Change password
          </button>
          <button type="button" role="menuitem" onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">
            <LogOut className="h-4 w-4 opacity-70" /> Log out
          </button>
        </div>
      )}
      <PasswordModal open={pw} onClose={() => setPw(false)} />
    </div>
  );
}

/** The header's left side: where you are (menu group · page). Not a heading — each page has its own h1. */
function Place() {
  const { title, group, adminMode } = usePlace();
  if (!title) return null;
  return (
    <div className="min-w-0 leading-tight">
      <p className={cn('hidden truncate text-[11px] font-semibold uppercase tracking-[0.12em] sm:block', adminMode ? 'text-amber-600 dark:text-amber-300' : 'text-slate-400 dark:text-slate-500')}>
        {adminMode ? `Admin · ${group}` : group}
      </p>
      <p className="truncate font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">{title}</p>
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const location = useLocation();
  const { me } = useAuth();
  const isAdmin = me?.user.role === 'admin';
  const fullBleed = /\/s\//.test(location.pathname); // sheet view uses the whole width
  const searchRef = useRef(null);

  // Slim menu: the user's own choice (remembered), but a project's sheet (its leads) folds it on its own
  // for more room — the button still opens it there, and leaving the sheet brings back the user's choice.
  const [miniPref, setMiniPref] = useState(() => {
    try {
      return localStorage.getItem('fblf_sidebar_mini') === '1';
    } catch {
      return false;
    }
  });
  // the Searches page folds it too: the search box and its conversation get the room
  const foldMenu = fullBleed || /^\/search(\/|$)/.test(location.pathname);
  const [sheetOverride, setSheetOverride] = useState(null); // the button pressed while on a sheet
  useEffect(() => setSheetOverride(null), [foldMenu]);
  const mini = foldMenu ? (sheetOverride ?? true) : miniPref;
  // the sheet grid sizes itself on window resize — tell it once the menu has finished sliding
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 330);
    return () => clearTimeout(t);
  }, [mini]);
  const setMini = (next) => {
    if (foldMenu) return setSheetOverride(next);
    try {
      localStorage.setItem('fblf_sidebar_mini', next ? '1' : '0');
    } catch {
      /* ignore */
    }
    setMiniPref(next);
  };
  const toggleMini = () => setMini(!mini);
  // the drawer closes when the page changes (a link inside it already closes it; this covers the back button)
  useEffect(() => setOpen(false), [location.pathname]);

  // Ctrl/⌘ K: the lead search in the menu (opens the drawer on a phone, widens the slim menu)
  const focusSearch = useCallback(() => {
    if (window.innerWidth < 1024) setOpen(true);
    else if (mini) setMini(false);
    setTimeout(() => searchRef.current?.focus(), 320);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mini, foldMenu]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focusSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusSearch]);

  const refresh = useCallback(async () => {
    try {
      setStats(await api('/stats'));
    } catch {
      /* auth errors are handled globally */
    }
  }, []);
  // Getting started (shared with Home). A new customer must connect the Chrome extension before the Facebook tools
  // open — it is what collects their ads. Until then those menu items are locked, and this checks every 6 s so the
  // menu opens by itself the moment the extension links up.
  const onb = useOnboarding();
  const extStep = onb.o?.steps?.find((s) => s.key === 'extension');
  const searched = !!onb.o?.steps?.find((s) => s.key === 'search')?.done;
  const locked = !!extStep && !extStep.done && !searched;
  const wasLocked = useRef(false);
  useEffect(() => {
    if (locked) wasLocked.current = true;
    else if (wasLocked.current && extStep?.done) {
      wasLocked.current = false;
      toast.success('Chrome extension connected', { description: 'You are ready — start your first search.' });
    }
    if (!locked) return undefined;
    const t = setInterval(() => !document.hidden && onb.load(), 6000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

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
    <StatsCtx.Provider value={{ stats, refresh, onb, locked }}>
      <div className="app-bg flex min-h-screen lg:gap-3 lg:p-3">
        {open && <div className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
        <Sidebar open={open} onClose={() => setOpen(false)} mini={mini} onToggleMini={toggleMini} searchRef={searchRef} onSearchExpand={focusSearch} />
        <div className="app-canvas flex min-h-screen min-w-0 flex-1 flex-col lg:min-h-[calc(100vh-1.5rem)]">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-slate-200/70 bg-white/85 px-3 backdrop-blur-xl dark:border-white/[0.06] dark:bg-[#121020]/85 sm:gap-3 sm:px-5 lg:h-[72px] lg:px-7">
            <button type="button" onClick={() => setOpen(true)} className={cn(HEADER_BTN, 'shrink-0 lg:hidden')} aria-label="Open the menu">
              <Menu className="h-5 w-5" />
            </button>
            <Place />
            <div className="flex-1" />
            {/* live work first (only while it runs), then the tools */}
            <div className="flex min-w-0 items-center gap-2">
              <RunnerPill />
              <AdCheckPill />
              {/* credits: the menu's plan card shows them on a wide screen; here on a phone or with the slim menu */}
              {/* out of credits: the "Paused · Buy credits" pill already says it — not twice */}
              {!stats?.account?.unlimited && !stats?.noCredits && <CreditsPill className={mini ? '' : 'lg:hidden'} />}
            </div>
            <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-slate-200 dark:bg-white/10 sm:block" />
            <ThemeToggle />
            <NotificationBell />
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
          <main id="main" className={cn('w-full min-w-0 flex-1', fullBleed ? 'p-0' : 'mx-auto max-w-[1600px] p-4 sm:p-6 lg:px-8 lg:py-8')}>
            {locked && LOCKED_PAGE.test(location.pathname) ? <Navigate to="/dashboard" replace /> : <Outlet />}
          </main>
        </div>
      </div>
    </StatsCtx.Provider>
  );
}
