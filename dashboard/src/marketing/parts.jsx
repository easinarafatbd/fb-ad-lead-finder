// Shared pieces of the public website (home, pricing, and the pages added later): the top bar, the footer,
// section headings, the theme button and the fade-in-on-scroll wrapper. Light or dark follows the visitor's
// choice (the sun/moon button, saved as fblf_theme like the app's own) or else the computer's setting.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/utils';

export function Logo({ size = 32 }) {
  return <img src="/favicon.png" alt="" width={size} height={size} className="shrink-0 rounded-[22%] shadow-lg shadow-indigo-500/30" />;
}

/** Fades and lifts its content in once it scrolls into view. */
export function Reveal({ children, delay = 0, y = 18, className, as = 'div' }) {
  const M = motion[as] || motion.div;
  return (
    <M initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }} className={className}>
      {children}
    </M>
  );
}

export function Eyebrow({ children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 backdrop-blur dark:border-white/10 dark:bg-white/[0.04] dark:text-indigo-200', className)}>
      {children}
    </span>
  );
}

export function SectionTitle({ eyebrow, title, sub, center = true }) {
  return (
    <Reveal className={cn('max-w-2xl', center && 'mx-auto text-center')}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">{title}</h2>
      {sub && <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">{sub}</p>}
    </Reveal>
  );
}

/** The primary call to action: Start free (or Dashboard when logged in). */
export function StartButton({ big, label, className, onColor }) {
  const { me } = useAuth();
  return (
    <Link
      to={me ? '/dashboard' : '/signup'}
      className={cn(
        'group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl font-bold shadow-[0_8px_30px_-6px_rgba(99,102,241,.6)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_40px_-6px_rgba(99,102,241,.8)]',
        // dark ink on a light page, white on a dark page — and always white on a coloured panel
        onColor ? 'bg-white text-slate-900' : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
        big ? 'h-12 px-6 text-[15px]' : 'h-10 px-4 text-sm',
        className,
      )}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-indigo-200/60 to-transparent motion-safe:animate-shimmer" />
      <span className="relative">{me ? 'Open your dashboard' : label || 'Start free'}</span>
      <ArrowRight className="relative h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

const NAV = [
  ['/#story', 'How it works'],
  ['/#features', 'Features'],
  ['/#use-cases', 'Use cases'],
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
      className={cn('flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white', className)}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}

export function SiteNav() {
  const { me } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 transition-all duration-300', scrolled || open ? 'border-b border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#060816]/80 backdrop-blur-xl' : 'border-b border-transparent')}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="FB Lead Finder home">
          <Logo size={30} />
          <span className="font-display text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white">FB Lead Finder</span>
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-300 md:flex">
          {NAV.map(([to, label]) =>
            to.includes('#') ? (
              <a key={to} href={to} className="rounded-lg px-3 py-1.5 transition hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white">{label}</a>
            ) : (
              <Link key={to} to={to} className="rounded-lg px-3 py-1.5 transition hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white">{label}</Link>
            ),
          )}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {!me && <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white">Log in</Link>}
          <ThemeButton />
          <StartButton />
        </div>
        <ThemeButton className="ml-auto md:hidden" />
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="rounded-lg p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 md:hidden">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav aria-label="Main" className="border-t border-slate-200 dark:border-white/10 px-4 pb-5 pt-2 md:hidden">
          {NAV.map(([to, label]) => (
            <a key={to} href={to} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-[15px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5">{label}</a>
          ))}
          <div className="mt-3 flex gap-2">
            {!me && <Link to="/login" className="flex h-10 flex-1 items-center justify-center rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-900 dark:text-white">Log in</Link>}
            <StartButton className="flex-1" />
          </div>
        </nav>
      )}
    </header>
  );
}

const FOOT = [
  ['Product', [['/#story', 'How it works'], ['/#features', 'Features'], ['/pricing', 'Pricing'], ['/#faq', 'FAQ']]],
  ['Use cases', [['/#use-cases', 'Marketing agencies'], ['/#use-cases', 'Web designers'], ['/#use-cases', 'Freelancers'], ['/#use-cases', 'Sales teams']]],
  ['Account', [['/signup', 'Create a free account'], ['/login', 'Log in'], ['/privacy.html', 'Privacy policy']]],
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#04060f]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Link to="/" className="flex items-center gap-2.5">
            <Logo size={28} />
            <span className="font-display text-base font-extrabold text-slate-900 dark:text-white">FB Lead Finder</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600 dark:text-slate-400">Your next clients are already advertising. Find them in the Meta Ad Library — with the contacts they publish.</p>
        </div>
        {FOOT.map(([head, links]) => (
          <div key={head}>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{head}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {links.map(([to, label]) => (
                <li key={label}>
                  {to.startsWith('/#') || to.endsWith('.html') ? (
                    <a href={to} className="text-slate-700 dark:text-slate-300 transition hover:text-slate-900 dark:hover:text-white">{label}</a>
                  ) : (
                    <Link to={to} className="text-slate-700 dark:text-slate-300 transition hover:text-slate-900 dark:hover:text-white">{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-200/70 dark:border-white/5">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs leading-relaxed text-slate-500 sm:px-6">
          © {new Date().getFullYear()} FB Lead Finder · specter.monster · Not affiliated with, endorsed or sponsored by Meta Platforms, Inc. Facebook and Instagram are trademarks of Meta Platforms, Inc.
        </p>
      </div>
    </footer>
  );
}

/** The page shell every public page sits in (light or dark). */
export function SiteShell({ children }) {
  return (
    <div className="min-h-dvh overflow-x-clip bg-white dark:bg-[#060816] font-sans text-slate-700 dark:text-slate-200 antialiased selection:bg-indigo-500/40 selection:text-white">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900">Skip to content</a>
      <SiteNav />
      <main id="content">{children}</main>
      <SiteFooter />
    </div>
  );
}

/** Soft glow + faint grid behind a section (a darker grid on the light theme). */
export function Backdrop({ className }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute left-1/2 top-[-18rem] opacity-50 dark:opacity-100 h-[42rem] w-[70rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.35),transparent)]" />
      <div className="absolute right-[-12rem] top-[10rem] opacity-60 dark:opacity-100 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(closest-side,rgba(34,211,238,0.18),transparent)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.06)_1px,transparent_1px)] dark:bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_60%_55%_at_50%_30%,#000_40%,transparent_100%)]" />
    </div>
  );
}
