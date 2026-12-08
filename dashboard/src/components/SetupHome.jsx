// Home for a new customer, before the Chrome extension is connected: nothing but the setup — what is done, the one
// thing to do now (connect the extension), and what it unlocks. The page checks by itself (Layout polls
// /onboarding) and turns into the normal Home the moment the extension links up; ReadyCard then says "you're ready".
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, AtSign, Check, Chrome, FileSpreadsheet, KeyRound, Lock, Mail, PlayCircle, Rocket, Search, Sparkles, UserPlus } from 'lucide-react';
import { cn, formatNumber, timeAgo } from '../lib/utils';

const STEP = {
  signup: { icon: UserPlus, title: 'Create your account' },
  email: { icon: Mail, title: 'Confirm your email' },
  extension: { icon: Chrome, title: 'Connect the Chrome extension' },
};
const EXAMPLES = ['skin care', 'dental clinic', 'real estate', 'gym', 'restaurant'];
const ease = [0.22, 1, 0.36, 1];

/** The left column: a vertical path of the setup steps, ending in the locked "ready to search". */
function Path({ steps }) {
  const list = [...steps.filter((s) => STEP[s.key]), { key: 'ready', locked: true }];
  return (
    <ol className="relative space-y-1" aria-label="Setup steps">
      {list.map((s, k) => {
        const current = !s.locked && !s.done && list.slice(0, k).every((x) => x.done);
        const meta = STEP[s.key] || { icon: Rocket, title: 'Ready to search' };
        const last = k === list.length - 1;
        return (
          <motion.li key={s.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + k * 0.08, ease }} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && <span aria-hidden="true" className={cn('absolute left-[19px] top-11 h-[calc(100%-2.5rem)] w-0.5 rounded-full', s.done ? 'bg-gradient-to-b from-emerald-400 to-emerald-300/60' : 'bg-slate-200 dark:bg-white/10')} />}
            <span
              className={cn(
                'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                s.done && 'bg-emerald-500 text-white shadow-[0_8px_20px_-8px_rgba(16,185,129,0.7)]',
                current && 'side-active text-white',
                !s.done && !current && 'bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200 dark:bg-white/[0.05] dark:text-slate-500 dark:ring-white/10',
              )}
            >
              {current && <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-indigo-400/40" />}
              {s.done ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" /> : s.locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <meta.icon className="relative h-[18px] w-[18px]" aria-hidden="true" />}
            </span>
            <div className="min-w-0 pt-1">
              <p className={cn('text-sm font-semibold', s.done ? 'text-slate-500 dark:text-slate-400' : current ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500')}>{meta.title}</p>
              <p className={cn('mt-0.5 text-xs', current ? 'font-semibold text-indigo-600 dark:text-indigo-300' : 'text-slate-400 dark:text-slate-500')}>
                {s.done ? `Done${s.at ? ` · ${timeAgo(s.at)}` : ''}` : current ? 'Do this now' : 'Unlocks next'}
              </p>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** The three moves of connecting, as a small strip: add it → link your account → done. */
function HowStrip() {
  const items = [
    [Chrome, 'Add to Chrome', 'From the Chrome Web Store'],
    [KeyRound, 'Link your account', 'One click, it signs in for you'],
    [Check, 'Done', 'This page unlocks by itself'],
  ];
  return (
    <ol className="grid gap-2.5 sm:grid-cols-3">
      {items.map(([I, t, sub], k) => (
        <motion.li
          key={t}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 + k * 0.1, ease }}
          className="relative rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <I className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold tabular-nums text-slate-300 dark:text-slate-600">0{k + 1}</span>
          </div>
          <p className="mt-2.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100">{t}</p>
          <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">{sub}</p>
        </motion.li>
      ))}
    </ol>
  );
}

export function SetupHome({ name, onboarding, credits, onTour }) {
  const steps = onboarding?.steps || [];
  const shown = steps.filter((s) => STEP[s.key]);
  const done = shown.filter((s) => s.done).length;
  const total = shown.length + 1; // + ready to search
  const pct = Math.round((done / total) * 100);
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const h = new Date().getHours();
  const hello = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-7">
      {/* hello — and where the account stands */}
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ease }}>
        <p className="text-[13px] font-medium text-slate-400 dark:text-slate-500">{date}</p>
        <h1 className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[32px]">
          {hello}
          {name && (
            <>
              , <span className="bg-gradient-to-r from-[#5B6CFF] to-violet-500 bg-clip-text text-transparent dark:from-indigo-300 dark:to-violet-300">{name}</span>
            </>
          )}
          !
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Your account is almost ready — one step left before your first search.</p>
      </motion.header>

      {/* the setup: the path (left) and the one thing to do now (right) */}
      <motion.section
        aria-labelledby="setup-h"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05, ease }}
        className="relative overflow-hidden rounded-[28px] border border-indigo-100/80 bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/70 dark:border-white/[0.07] dark:from-indigo-500/[0.09] dark:via-white/[0.02] dark:to-violet-500/[0.07]"
      >
        <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#5B6CFF]/15 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
        <div className="relative grid lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* path */}
          <div className="border-b border-indigo-100/70 p-6 dark:border-white/[0.06] sm:p-8 lg:border-b-0 lg:border-r">
            <div className="mb-6 flex items-center gap-3">
              <div className="relative h-12 w-12">
                <svg viewBox="0 0 36 36" className="h-12 w-12 -rotate-90" aria-hidden="true">
                  <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" className="stroke-indigo-100 dark:stroke-white/10" />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="15.5"
                    fill="none"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="url(#setup-g)"
                    strokeDasharray="97.4"
                    initial={{ strokeDashoffset: 97.4 }}
                    animate={{ strokeDashoffset: 97.4 * (1 - pct / 100) }}
                    transition={{ duration: 1, ease }}
                  />
                  <defs>
                    <linearGradient id="setup-g" x1="0" x2="1">
                      <stop offset="0" stopColor="#5B6CFF" />
                      <stop offset="1" stopColor="#8B5CF6" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold tabular-nums text-slate-700 dark:text-slate-200">
                  {done}/{total}
                </span>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Account setup</p>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{pct}% complete</p>
              </div>
            </div>
            <Path steps={steps} />
          </div>

          {/* the step to do now */}
          <div className="p-6 sm:p-8 lg:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-indigo-700 shadow-sm ring-1 ring-inset ring-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/20">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Last step · about 1 minute
            </span>
            <h2 id="setup-h" className="mt-4 font-display text-[26px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[32px]">
              Connect the Chrome extension
            </h2>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-slate-500 dark:text-slate-400">
              It finds the advertisers in the Meta Ad Library from your own Chrome — quietly, in the background.
            </p>

            <div className="mt-6">
              <HowStrip />
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/connect-extension"
                className="side-active inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-bold text-white transition hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
              >
                <Chrome className="h-[18px] w-[18px]" aria-hidden="true" /> Connect the extension <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={onTour}
                className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" /> How it works
              </button>
            </div>

            {/* live: the page notices the extension by itself */}
            <p className="mt-6 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400" role="status">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400/70" />
                <span className="relative h-2 w-2 rounded-full bg-amber-400" />
              </span>
              Waiting for your extension — this page updates by itself once it’s connected.
            </p>
          </div>
        </div>
      </motion.section>

      {/* what it unlocks */}
      <motion.section aria-labelledby="unlock-h" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, ease }}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="unlock-h" className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> Unlocks after setup
          </h2>
          {credits != null && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {formatNumber(credits)} free credits are waiting
            </span>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            [Search, 'Search by keyword', 'Any product or service, any country.'],
            [AtSign, 'Leads with contacts', 'Phone, WhatsApp, email and website.'],
            [FileSpreadsheet, 'Export anywhere', 'Excel, CSV or Google Sheets.'],
          ].map(([I, t, sub]) => (
            <div key={t} className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-200 p-4 dark:border-white/10">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-400 dark:bg-white/[0.04] dark:text-slate-500">
                <I className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">{t}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </motion.section>
    </div>
  );
}

/** Right after the extension connects (until the first search): the confirmation, and the way into a first search. */
export function ReadyCard() {
  return (
    <motion.section
      aria-labelledby="ready-h"
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ease }}
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#5B6CFF] via-indigo-500 to-violet-500 p-6 text-white shadow-glow-lg sm:p-8"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/20 blur-3xl" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-sky-300/30 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold ring-1 ring-inset ring-white/25">
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /> Extension connected
          </span>
          <h2 id="ready-h" className="mt-3 font-display text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">You’re ready to find leads</h2>
          <p className="mt-1.5 text-[15px] text-white/85">Type a keyword, pick a country — your first leads arrive in minutes.</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {EXAMPLES.map((k) => (
              <Link key={k} to={`/search?kw=${encodeURIComponent(k)}`} className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-white/20 transition hover:bg-white/25">
                + {k}
              </Link>
            ))}
          </div>
        </div>
        <Link to="/search?new=1" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-bold text-indigo-700 shadow-lg shadow-indigo-900/20 transition hover:-translate-y-0.5 active:scale-[0.98]">
          <Rocket className="h-[18px] w-[18px]" aria-hidden="true" /> Start your first search
        </Link>
      </div>
    </motion.section>
  );
}
