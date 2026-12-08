// Shared pieces of the public website (home, pricing, and the pages added later): the top bar, the footer,
// section headings, the theme button and the fade-in-on-scroll wrapper. Light by default (the lavender design);
// the sun/moon button switches to dark and is remembered (fblf_theme, the same as the app's).
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, Mail, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { SUPPORT_EMAIL, liveSocials } from './contact';
import { cn } from '../lib/utils';

export function Logo({ size = 32 }) {
  return <img src="/favicon.png" alt="" width={size} height={size} className="shrink-0 rounded-[22%] shadow-lg shadow-indigo-500/30" />;
}

/** Fades and lifts its content in once it scrolls into view. */
export function Reveal({ children, delay = 0, y = 18, className, as = 'div' }) {
  const M = motion[as] || motion.div;
  return (
    <M initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -60px 0px' }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }} className={className}>
      {children}
    </M>
  );
}

/** The small pill above a title; `tag` puts a white chip at its start ("New", "Fastest way"). */
export function Eyebrow({ children, className, tag }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/70 py-1 pl-1 pr-3.5 text-xs font-semibold text-indigo-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/[0.05] dark:text-indigo-200',
        !tag && 'pl-3.5',
        className,
      )}
    >
      {tag && <span className="rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-glow">{tag}</span>}
      {children}
    </span>
  );
}

export function SectionTitle({ eyebrow, title, sub, center = true }) {
  return (
    <Reveal className={cn('max-w-2xl', center && 'mx-auto text-center')}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-5 font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-[2.75rem]">{title}</h2>
      {sub && <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">{sub}</p>}
    </Reveal>
  );
}

/** The primary call to action — a dark pill with a round arrow: Start free (or the dashboard when logged in). */
export function StartButton({ big, label, className, onColor }) {
  const { me } = useAuth();
  return (
    <Link
      to={me ? '/dashboard' : '/signup'}
      className={cn(
        'group inline-flex items-center justify-center gap-3 rounded-full font-bold transition duration-300 hover:-translate-y-0.5',
        // ink on the light page, white on the dark page — and always white on a coloured panel
        onColor
          ? 'bg-white text-indigo-700 shadow-lg shadow-indigo-950/20 hover:shadow-xl'
          : 'bg-slate-900 text-white shadow-[0_10px_30px_-10px_rgba(24,22,42,.6)] hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-indigo-50',
        big ? 'h-12 pl-6 pr-1.5 text-[15px]' : 'h-10 pl-4 pr-1 text-sm',
        className,
      )}
    >
      <span>{me ? 'Open your dashboard' : label || 'Start free'}</span>
      <span
        aria-hidden="true"
        className={cn(
          'flex items-center justify-center rounded-full bg-gradient-to-b from-indigo-500 to-violet-600 text-white shadow-glow transition-transform duration-300 group-hover:rotate-45',
          big ? 'h-9 w-9' : 'h-8 w-8',
        )}
      >
        <ArrowUpRight className={big ? 'h-[18px] w-[18px]' : 'h-4 w-4'} />
      </span>
    </Link>
  );
}

const NAV = [
  ['/#story', 'How it works'],
  ['/#features', 'Features'],
  ['/#use-cases', 'Use cases'],
  ['/#map', 'Live map'],
  ['/pricing', 'Pricing'],
  ['/#faq', 'FAQ'],
];

/** Sun / moon: switches the whole site (and the app) between light and dark, and remembers it. */
export function ThemeButton({ className }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains('dark')), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('fblf_theme', next ? 'dark' : 'light');
    } catch {
      /* private window */
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className={cn('flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-sm dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white', className)}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}

const navLinkCls = (active) =>
  cn(
    'rounded-full px-4 py-2 transition',
    active
      ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 font-semibold text-white shadow-glow'
      : 'text-slate-600 hover:bg-indigo-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
  );

export function SiteNav() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <div
        className={cn(
          'mx-auto flex h-16 max-w-6xl items-center gap-4 rounded-full px-3 transition-all duration-300 sm:px-4',
          scrolled || open ? 'border border-white/70 bg-white/75 shadow-card backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70' : 'border border-transparent',
        )}
      >
        <Link to="/" className="flex items-center gap-2.5 pl-1" aria-label="FB Lead Finder home">
          <Logo size={32} />
          <span className="font-display text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white">FB Lead Finder</span>
        </Link>

        {/* the menu: one white pill in the middle */}
        <nav aria-label="Main" className="mx-auto hidden items-center gap-0.5 rounded-full border border-slate-200/70 bg-white/80 p-1 text-sm font-medium shadow-[0_1px_2px_rgba(24,22,42,.05)] backdrop-blur dark:border-white/10 dark:bg-white/[0.04] lg:flex">
          {NAV.map(([to, label]) =>
            to.includes('#') ? (
              <a key={to} href={to} className={navLinkCls(false)}>{label}</a>
            ) : (
              <Link key={to} to={to} className={navLinkCls(pathname === to)} aria-current={pathname === to ? 'page' : undefined}>{label}</Link>
            ),
          )}
        </nav>

        <div className="ml-auto hidden items-center gap-1.5 lg:ml-0 lg:flex">
          <ThemeButton />
          {!me && (
            <Link to="/login" className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white/80 px-4 text-sm font-semibold text-slate-800 transition hover:border-indigo-200 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10">
              Log in
            </Link>
          )}
          <StartButton label="Sign up free" />
        </div>
        <ThemeButton className="ml-auto lg:hidden" />
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-white/10 lg:hidden">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav aria-label="Main" className="mx-auto mt-2 max-w-6xl rounded-3xl border border-white/70 bg-white/95 p-3 shadow-dropdown backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/95 lg:hidden">
          {NAV.map(([to, label]) => (
            <a key={to} href={to} onClick={() => setOpen(false)} className="block rounded-2xl px-4 py-3 text-[15px] font-medium text-slate-700 hover:bg-indigo-50 dark:text-slate-200 dark:hover:bg-white/5">{label}</a>
          ))}
          <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
            {!me && <Link to="/login" className="flex h-12 flex-1 items-center justify-center rounded-full border border-slate-200 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white">Log in</Link>}
            <StartButton big className="flex-1" label="Sign up free" />
          </div>
        </nav>
      )}
    </header>
  );
}

const FOOT = [
  ['Product', [['/#story', 'How it works'], ['/#features', 'Features'], ['/pricing', 'Pricing'], ['/#faq', 'FAQ'], ['/#map', 'BD Live Ad Map'], ['https://map.specter.monster/app', 'Android app']]],
  ['Use cases', [['/#use-cases', 'Marketing agencies'], ['/#use-cases', 'Web designers'], ['/#use-cases', 'Freelancers'], ['/#use-cases', 'Sales teams']]],
  ['Company', [['/contact', 'Contact'], ['/terms', 'Terms of service'], ['/refund', 'Refund policy'], ['/privacy.html', 'Privacy policy'], ['/signup', 'Create a free account'], ['/login', 'Log in']]],
];

export function SiteFooter() {
  return (
    <footer className="relative px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/80 shadow-card backdrop-blur dark:border-white/10 dark:bg-white/[0.03]">
        <div className="grid gap-10 px-6 py-12 sm:px-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Link to="/" className="flex items-center gap-2.5">
              <Logo size={30} />
              <span className="font-display text-base font-extrabold text-slate-900 dark:text-white">FB Lead Finder</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600 dark:text-slate-400">Your next clients are already advertising. Find them in the Meta Ad Library — with the contacts they publish.</p>
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <Mail className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
              {SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-200 dark:hover:text-white">{SUPPORT_EMAIL}</a> : <Link to="/contact" className="hover:text-indigo-600 dark:hover:text-white">Support email coming soon — contact us</Link>}
            </p>
            {liveSocials().length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {liveSocials().map(([name, url]) => (
                  <li key={name}>
                    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-600 dark:border-white/10 dark:text-slate-300 dark:hover:text-white">{name}</a>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex max-w-xs items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-white/10 dark:bg-white/[0.04]">
              <img src="/app-qr.svg" alt="QR code: map.specter.monster/app" width="72" height="72" className="h-[72px] w-[72px] shrink-0 rounded-lg bg-white p-1" loading="lazy" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">BD Ad Map app</p>
                <p className="text-xs text-slate-500">Scan, or tap to download</p>
                <a href="https://map.specter.monster/download/bd-ad-map.apk" className="mt-1.5 inline-flex items-center rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white transition hover:bg-indigo-700">Download for Android</a>
              </div>
            </div>
          </div>
          {FOOT.map(([head, links]) => (
            <div key={head}>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{head}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {links.map(([to, label]) => (
                  <li key={label}>
                    {to.startsWith('/#') || to.endsWith('.html') || to.startsWith('http') ? (
                      <a href={to} className="text-slate-700 transition hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white">{label}</a>
                    ) : (
                      <Link to={to} className="text-slate-700 transition hover:text-indigo-600 dark:text-slate-300 dark:hover:text-white">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200/70 dark:border-white/5">
          <p className="px-6 py-5 text-xs leading-relaxed text-slate-500 sm:px-10">
            © {new Date().getFullYear()} FB Lead Finder · specter.monster · Not affiliated with, endorsed or sponsored by Meta Platforms, Inc. Facebook and Instagram are trademarks of Meta Platforms, Inc.
          </p>
        </div>
      </div>
    </footer>
  );
}

/** The page shell every public page sits in (light lavender, or dark). */
export function SiteShell({ children }) {
  return (
    <div className="app-bg min-h-dvh overflow-x-clip font-sans text-slate-700 antialiased dark:text-slate-200">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900">Skip to content</a>
      <SiteNav />
      <main id="content">{children}</main>
      <SiteFooter />
    </div>
  );
}

/** Soft lavender light + a faint grid behind a section. */
export function Backdrop({ className }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute left-1/2 top-[-20rem] h-[46rem] w-[78rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(127,99,251,0.28),transparent)] dark:bg-[radial-gradient(closest-side,rgba(127,99,251,0.35),transparent)]" />
      <div className="absolute right-[-14rem] top-[8rem] h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(closest-side,rgba(217,70,239,0.12),transparent)]" />
      <div className="absolute left-[-14rem] top-[16rem] h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.14),transparent)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(76,52,200,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(76,52,200,0.07)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_25%,#000_35%,transparent_100%)] dark:bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)]" />
    </div>
  );
}
