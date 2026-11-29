// Getting started for a new account (server: onboarding.js):
//   WelcomeTour — opens once on the dashboard: 1 what it does · 2 the extension · 3 the first search · 4 the leads
//   GettingStarted — the checklist card; each step ticks itself when it really happened (no ticking by hand)
// Every step read, the finish and a skip are recorded, so the admin sees how far each customer came.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, AtSign, Check, CheckCircle2, Chrome, Download, FileSpreadsheet, Filter, Mail, MessageCircle, Phone, PlayCircle, Rocket, Search, Sparkles, UserPlus, Users, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber, timeAgo } from '../lib/utils';

export const useOnboarding = () => {
  const [o, setO] = useState(null);
  const load = () => api('/onboarding').then(setO).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  const send = (action, step) => api('/onboarding', { method: 'POST', body: { action, step } }).then(setO).catch(() => {});
  return { o, setO, load, send };
};

// ---------------- the welcome tour ----------------
const EXAMPLES = ['skin care', 'dental clinic', 'real estate', 'gym', 'online store', 'restaurant'];

function Art({ children, className }) {
  return <div className={cn('relative flex h-full min-h-[220px] items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d1330] to-[#0a0f25] p-5', className)}>{children}</div>;
}

function ArtWelcome() {
  const rows = [
    ['Glow Skin Studio', 'from-pink-500 to-rose-500', 46],
    ['Bright Smile Dental', 'from-sky-500 to-violet-500', 23],
    ['UrbanFit Gym', 'from-amber-500 to-orange-500', 112],
  ];
  return (
    <Art>
      <div className="w-full space-y-2">
        {rows.map(([n, tone, d], i) => (
          <motion.div key={n} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.15 }} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-bold text-white', tone)}>{n[0]}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">{n}</p>
              <p className="text-[11px] text-emerald-300/90">Advertising for {d} days</p>
            </div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 + i * 0.15 }} className="flex gap-1 text-emerald-300">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.div>
          </motion.div>
        ))}
      </div>
    </Art>
  );
}

function ArtExtension({ connected }) {
  return (
    <Art>
      <div className="w-full max-w-xs">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center gap-2 border-b border-white/5 pb-2">
            <span className="h-2 w-2 rounded-full bg-rose-400/70" />
            <span className="h-2 w-2 rounded-full bg-amber-400/70" />
            <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
            <span className="ml-auto flex items-center gap-1 rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-200">
              <img src="/favicon.png" alt="" className="h-3 w-3 rounded" /> FB Lead Finder
            </span>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">Meta Ad Library · collecting in the background…</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-300" initial={{ width: '10%' }} animate={{ width: ['10%', '85%', '10%'] }} transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }} />
          </div>
        </div>
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className={cn('mt-4 flex items-center justify-center gap-1.5 text-sm font-semibold', connected ? 'text-emerald-300' : 'text-amber-200')}
        >
          {connected ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <Chrome className="h-4 w-4" aria-hidden="true" />}
          {connected ? 'Your extension is connected' : 'Not connected yet'}
        </motion.p>
      </div>
    </Art>
  );
}

function ArtSearch() {
  const [n, setN] = useState(0);
  const word = 'skin care';
  useEffect(() => {
    const t = setTimeout(() => setN((x) => (x >= word.length + 12 ? 0 : x + 1)), 110);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <Art>
      <div className="w-full max-w-xs">
        <div className="flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-white/[0.04] p-2 shadow-[0_0_40px_-12px_rgba(99,102,241,.7)]">
          <Search className="ml-1 h-4 w-4 text-indigo-300" aria-hidden="true" />
          <span className="flex-1 text-sm text-white">
            {word.slice(0, n)}
            <span className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-indigo-300" />
          </span>
          <span className="rounded-lg bg-indigo-500 px-2.5 py-1 text-[11px] font-bold text-white">Search</span>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5 text-[11px]">
          {['🇺🇸 US', '🇬🇧 UK', '🇧🇩 BD', '🇮🇳 IN', '🇦🇪 UAE'].map((c, i) => (
            <span key={c} className={cn('rounded-full border px-2 py-0.5', i === 0 ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-100' : 'border-white/10 text-slate-400')}>{c}</span>
          ))}
        </div>
      </div>
    </Art>
  );
}

function ArtLeads() {
  return (
    <Art>
      <div className="grid w-full max-w-xs grid-cols-3 gap-2">
        {[
          [Filter, 'Filter', 'text-indigo-200 bg-indigo-500/15'],
          [FileSpreadsheet, 'Excel', 'text-emerald-200 bg-emerald-500/15'],
          [Download, 'CSV', 'text-sky-200 bg-sky-500/15'],
        ].map(([I, label, cls], i) => (
          <motion.div key={label} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.12 }} className={cn('flex flex-col items-center gap-1.5 rounded-xl py-4 text-xs font-semibold', cls)}>
            <I className="h-5 w-5" aria-hidden="true" /> {label}
          </motion.div>
        ))}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="col-span-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-center text-[11px] text-slate-300">
          1 credit = 1 Facebook Page read · unread pages are free
        </motion.div>
      </div>
    </Art>
  );
}

export function WelcomeTour({ open, onboarding, credits, firstName, onClose, onStep, onDone }) {
  const [i, setI] = useState(0);
  const navigate = useNavigate();
  const ext = onboarding?.steps.find((s) => s.key === 'extension');
  useEffect(() => {
    if (open) {
      setI(0);
      onStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const steps = [
    {
      tag: 'Welcome',
      icon: Sparkles,
      title: `Welcome${firstName ? `, ${firstName}` : ''}! Let's find your next clients.`,
      text: 'FB Lead Finder shows you businesses that are running Facebook & Instagram ads right now — and the phone, WhatsApp, email and website they publish. A business that advertises has a budget and wants customers: the best lead there is.',
      points: ['Only active advertisers', 'Their own public contacts', 'Ready to call or export'],
      art: <ArtWelcome />,
    },
    {
      tag: 'Step 1',
      icon: Chrome,
      title: ext?.done ? 'Your Chrome extension is connected' : 'Connect the Chrome extension',
      text: 'The extension collects the advertisers from the Meta Ad Library in your own Chrome, quietly in the background — you keep working in other tabs. Reading their Facebook Pages for contacts happens on our servers.',
      points: ['Takes about a minute', 'Works in the background', 'Needed once per computer'],
      art: <ArtExtension connected={!!ext?.done} />,
      action: ext && !ext.done ? { label: 'Connect the extension', to: '/connect-extension' } : null,
    },
    {
      tag: 'Step 2',
      icon: Search,
      title: 'Start your first search',
      text: 'Type what your clients sell — a product, a service or a type of business — and pick a country. Add up to 500 keywords at once; each one becomes its own project.',
      examples: true,
      art: <ArtSearch />,
      action: { label: 'Start my first search', to: '/search?new=1' },
    },
    {
      tag: 'Step 3',
      icon: Users,
      title: 'Your leads, ready to use',
      text: `New leads appear in Projects and All Leads as each page is read — you get a notification when a search is done. Filter by phone, WhatsApp or email and export to Excel, CSV or Google Sheets.${credits != null ? ` You have ${formatNumber(credits)} credits to start.` : ''}`,
      points: ['Filter in seconds', 'Export anywhere', 'Pay only for pages read'],
      art: <ArtLeads />,
    },
  ];
  const s = steps[i];
  const last = i === steps.length - 1;
  const go = (n) => {
    setI(n);
    onStep(n + 1);
  };
  const leave = (to) => {
    onDone();
    navigate(to);
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
          <motion.div className="absolute inset-0 bg-slate-950/70 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-h"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="relative max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900"
          >
            {/* progress */}
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/10 sm:px-7">
              <ol className="flex flex-1 gap-1.5" aria-label="Tour progress">
                {steps.map((x, k) => (
                  <li key={x.tag} className="flex-1">
                    <button type="button" onClick={() => go(k)} className="group w-full text-left" aria-current={k === i ? 'step' : undefined}>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <span className={cn('block h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-all duration-500', k <= i ? 'w-full' : 'w-0')} />
                      </span>
                      <span className={cn('mt-1.5 hidden text-[11px] font-semibold sm:block', k === i ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-400 group-hover:text-slate-600')}>{x.tag}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={onClose} aria-label="Close the tour" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={i}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="grid gap-6 p-5 sm:p-7 md:grid-cols-[1fr_1.05fr] md:items-center"
              >
                <div className="order-2 md:order-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
                    <s.icon className="h-3.5 w-3.5" aria-hidden="true" /> {s.tag}
                  </span>
                  <h2 id="tour-h" className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-tight">{s.title}</h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{s.text}</p>
                  {s.points && (
                    <ul className="mt-4 space-y-1.5 text-sm">
                      {s.points.map((p) => (
                        <li key={p} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                          <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" /> {p}
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.examples && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold text-slate-500">Try one — click to start with it:</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {EXAMPLES.map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => leave(`/search?kw=${encodeURIComponent(k)}`)}
                            className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/10 dark:text-slate-300 dark:hover:bg-indigo-500/10"
                          >
                            + {k}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {s.action && (
                    <button type="button" onClick={() => leave(s.action.to)} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-600 hover:underline dark:text-indigo-300">
                      {s.action.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="order-1 md:order-2">{s.art}</div>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-4 dark:border-white/10 sm:px-7">
              <button type="button" onClick={onClose} className="text-sm font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                Skip the tour
              </button>
              <span className="ml-auto text-xs tabular-nums text-slate-400">{i + 1} / {steps.length}</span>
              {i > 0 && (
                <button type="button" onClick={() => go(i - 1)} className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (last ? leave(onboarding?.steps.find((x) => x.key === 'search')?.done ? '/leads' : '/search?new=1') : go(i + 1))}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-sm font-bold text-white shadow-md shadow-indigo-600/25 transition hover:-translate-y-0.5"
              >
                {last ? (
                  <>
                    <Rocket className="h-4 w-4" aria-hidden="true" /> Let's go
                  </>
                ) : (
                  <>
                    Next <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------------- the checklist ----------------
const STEP_UI = {
  signup: { icon: UserPlus, title: 'Create your account', text: 'Done — welcome aboard.' },
  email: { icon: Mail, title: 'Confirm your email', text: 'Enter the code we emailed you.', to: '/verify-email', cta: 'Confirm' },
  extension: { icon: Chrome, title: 'Connect the Chrome extension', text: 'It collects the advertisers in your Chrome, in the background.', to: '/connect-extension', cta: 'Connect' },
  search: { icon: Search, title: 'Start your first search', text: 'A keyword and a country — that is all.', to: '/search?new=1', cta: 'Search' },
  leads: { icon: Users, title: 'Get your first leads', text: 'They appear as each Facebook Page is read.', to: '/leads', cta: 'See leads' },
  export: { icon: FileSpreadsheet, title: 'Export your leads', text: 'To Excel, CSV or Google Sheets.', to: '/leads', cta: 'Export' },
};

export function GettingStarted({ onboarding, credits, onHide, onTour }) {
  if (!onboarding?.showChecklist) return null;
  const { steps, done, total } = onboarding;
  const next = steps.find((s) => !s.done);
  const pct = Math.round((done / total) * 100);
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden" aria-labelledby="gs-h">
      <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-500 px-6 py-5 text-white">
        <div aria-hidden="true" className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-fuchsia-300/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="relative h-14 w-14 shrink-0" role="img" aria-label={`${pct}% done`}>
            <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
              <circle cx="24" cy="24" r="20" fill="none" strokeWidth="5" className="stroke-white/20" />
              <circle cx="24" cy="24" r="20" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-white transition-all duration-700" strokeDasharray={`${(pct / 100) * 125.7} 125.7`} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-extrabold">{done}/{total}</span>
          </div>
          <div className="min-w-[12rem] flex-1">
            <h2 id="gs-h" className="font-display text-lg font-bold">Getting started</h2>
            <p className="text-sm text-white/80">
              {next ? `Next: ${STEP_UI[next.key].title.toLowerCase()}.` : 'All done!'}
              {credits != null && ` You have ${formatNumber(credits)} credits — 1 credit = 1 Facebook Page read.`}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onTour} className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25">
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" /> Show the tour
            </button>
            <button type="button" onClick={onHide} aria-label="Hide getting started" title="Hide" className="rounded-lg p-1.5 text-white/70 hover:bg-white/15 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      <ol className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-3 dark:bg-white/10">
        {steps.map((st, i) => {
          const ui = STEP_UI[st.key];
          const isNext = next?.key === st.key;
          return (
            <li key={st.key} className={cn('relative bg-white p-5 dark:bg-slate-900', isNext && 'bg-indigo-50/60 dark:bg-indigo-500/[0.07]')}>
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition',
                    st.done ? 'bg-emerald-500 text-white' : isNext ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300',
                  )}
                >
                  {st.done ? <Check className="h-4 w-4" aria-hidden="true" /> : <ui.icon className="h-4 w-4" aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <p className={cn('text-sm font-semibold', st.done && 'text-slate-400 line-through decoration-slate-300 dark:text-slate-500')}>
                    <span className="mr-1 text-xs text-slate-400">{i + 1}.</span>
                    {ui.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{st.done && st.at ? `Done ${timeAgo(st.at)}` : ui.text}</p>
                  {!st.done && ui.to && (
                    <Link to={ui.to} className={cn('mt-2 inline-flex items-center gap-1 text-xs font-bold hover:underline', isNext ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500')}>
                      {ui.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </motion.section>
  );
}

// ---------------- the admin's view of one account ----------------
const DUR = (ms) => {
  if (ms == null || ms < 0) return '';
  const m = Math.round(ms / 60000);
  if (m < 1) return 'within a minute';
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} days`;
};

export function OnboardingTimeline({ onboarding }) {
  if (!onboarding) return null;
  const { steps, done, total, tour } = onboarding;
  const start = steps.find((s) => s.key === 'signup')?.at;
  const tourText = tour.doneAt
    ? `Finished the welcome tour ${timeAgo(tour.doneAt)}`
    : tour.skippedAt
      ? `Closed the welcome tour at step ${tour.step || 1} of ${tour.of} (${timeAgo(tour.skippedAt)})`
      : tour.startedAt
        ? `Reading the welcome tour — step ${tour.step} of ${tour.of}`
        : onboarding.team
          ? 'Team account — no welcome tour'
          : 'Has not opened the welcome tour yet';
  return (
    <section className="card p-5" aria-labelledby="onb-h">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="onb-h" className="flex items-center gap-2 font-display font-bold">
          <Rocket className="h-4 w-4 text-indigo-500" aria-hidden="true" /> Getting started
        </h2>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', done === total ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200')}>
          {done} of {total} steps
        </span>
        <span className="text-xs text-slate-500">{tourText}</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <ol className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s, i) => {
          const ui = STEP_UI[s.key];
          return (
            <li key={s.key} className="flex items-start gap-3">
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', s.done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400 dark:bg-white/10')}>
                {s.done ? <Check className="h-4 w-4" aria-hidden="true" /> : <ui.icon className="h-4 w-4" aria-hidden="true" />}
              </span>
              <div className="min-w-0 text-sm">
                <p className={cn('font-semibold', !s.done && 'text-slate-500')}>
                  {i + 1}. {s.title}
                </p>
                <p className="text-xs text-slate-500">
                  {s.done
                    ? s.at
                      ? `${new Date(s.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${start && s.key !== 'signup' ? ` · ${DUR(new Date(s.at) - new Date(start))} after sign-up` : ''}`
                      : 'Done'
                    : 'Not yet'}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A small progress pill for the customer list. */
export function OnboardingPill({ onboarding }) {
  if (!onboarding) return null;
  const { done, total, steps, tour } = onboarding;
  const tip = [...steps.map((s) => `${s.done ? '✓' : '·'} ${s.title}`), tour.doneAt ? '✓ Finished the tour' : tour.skippedAt ? `· Closed the tour at step ${tour.step || 1}` : tour.startedAt ? `· Tour step ${tour.step}/${tour.of}` : ''].filter(Boolean).join('\n');
  return (
    <span title={tip} className="inline-flex items-center gap-2">
      <span className="flex gap-0.5" aria-hidden="true">
        {steps.map((s) => (
          <span key={s.key} className={cn('h-2 w-2 rounded-full', s.done ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-white/15')} />
        ))}
      </span>
      <span className={cn('text-xs font-semibold tabular-nums', done === total ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500')}>
        {done}/{total}
      </span>
    </span>
  );
}

