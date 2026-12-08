import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Gift, Lock, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import { DEMO_ROWS } from '../marketing/HeroDemo';
import { FacebookMark, GmailMark, InstagramMark, MessengerMark, PhoneMark, SheetsMark, WhatsAppMark } from '../marketing/HeroLogos';
import { fmt, usePublicStats } from '../marketing/stats';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/utils';
import PhoneField from '../components/PhoneField';

export function BrandMark({ size = 36 }) {
  return <img src="/favicon.png" alt="" width={size} height={size} className="shrink-0 rounded-[22%] shadow-lg shadow-indigo-500/25" />;
}

const TEXT = {
  login: ['Welcome back', 'Log in to see your leads.', 'Log in'],
  signup: ['Create your free account', 'Start finding businesses that run ads right now.', 'Create free account'],
  forgot: ['Forgot your password?', 'Enter your email — we send you a link to choose a new one.', 'Send me the link'],
  reset: ['Choose a new password', 'At least 8 characters.', 'Save and log in'],
};

/** How strong a new password looks: 0–4. */
function strength(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
}
const STRENGTH = [['Too short', 'bg-rose-500'], ['Weak', 'bg-rose-500'], ['Okay', 'bg-amber-500'], ['Good', 'bg-emerald-500'], ['Strong', 'bg-emerald-500']];

/** An input with an icon on the left. */
function Field({ id, label, icon: I, right, children, className }) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-end justify-between">
        <label htmlFor={id} className="text-[13px] font-semibold text-slate-700 dark:text-slate-300">{label}</label>
        {right}
      </div>
      <div className="group relative">
        {I && <I className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 transition group-focus-within:text-indigo-500" aria-hidden="true" />}
        {children}
      </div>
    </div>
  );
}
const INPUT = 'input h-12 rounded-2xl bg-slate-50/80 pl-11 text-[15px] focus:bg-white dark:bg-white/[0.04] dark:focus:bg-white/[0.06]';

/** /login · /signup · /forgot · /reset-password */
export default function Auth({ mode, onLogin }) {
  const { me } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [signupOpen, setSignupOpen] = useState(null);
  const [freeCredits, setFreeCredits] = useState(null);
  const [f, setF] = useState({ firstName: '', lastName: '', country: '', phone: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/public/plans')
      .then((p) => {
        setSignupOpen(!!p.signupOpen);
        if (p.country) setF((x) => (x.country ? x : { ...x, country: p.country }));
        setFreeCredits(p.plans.find((x) => x.id === 'free')?.credits ?? null);
      })
      .catch(() => setSignupOpen(false));
  }, []);
  useEffect(() => {
    setError('');
    setSent(false);
  }, [mode]);

  // only a path on this site: "//evil.com" or "/\evil.com" would leave it (open redirect)
  const next = /^\/(?![/\\])/.test(params.get('next') || '') ? params.get('next') : '/dashboard';
  if (me && (mode === 'login' || mode === 'signup')) return <Navigate to={next} replace />;

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'forgot') {
        await api('/auth/forgot', { method: 'POST', body: { email: f.email } });
        setSent(true);
      } else if (mode === 'reset') {
        const out = await api('/auth/reset', { method: 'POST', body: { token: params.get('token'), password: f.password } });
        onLogin(out);
        navigate('/dashboard', { replace: true });
      } else {
        const out = await api(mode === 'login' ? '/auth/login' : '/auth/signup', { method: 'POST', body: f });
        onLogin(out);
        // a new account confirms its email with the code first (/verify-email), then the dashboard
        navigate(mode === 'signup' ? '/verify-email' : next, { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const [title, sub, button] = TEXT[mode];
  const needsPassword = mode !== 'forgot';
  const needsEmail = mode !== 'reset';
  const newPassword = mode === 'signup' || mode === 'reset';
  const st = strength(f.password);
  const tabs = (mode === 'login' || mode === 'signup') && signupOpen !== false;
  const disabled = busy || (needsEmail && !f.email.trim()) || (needsPassword && !f.password) || (mode === 'signup' && (!f.firstName.trim() || !f.lastName.trim() || !f.country || !f.phone.trim()));

  return (
    <div className="grid min-h-dvh bg-[#f7f6fc] text-slate-700 dark:bg-[#0b0a16] dark:text-slate-200 lg:grid-cols-[1.08fr_1fr] lg:p-3">
      <AuthStory mode={mode} freeCredits={freeCredits} />

      <div className="relative flex flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
        {/* soft colour light behind the card */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#A78BFA]/30 blur-[90px] dark:bg-[#A78BFA]/15" />
          <div className="absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-[#4FD1E8]/25 blur-[90px] dark:bg-[#4FD1E8]/10" />
          <div className="absolute bottom-1/3 right-0 h-56 w-56 rounded-full bg-[#FFD27A]/30 blur-[90px] dark:bg-[#FFD27A]/10" />
        </div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 26 }} className="relative w-full max-w-[440px]">
          <Link to="/" className="mb-7 flex items-center justify-center gap-3 lg:hidden">
            <BrandMark size={40} />
            <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">FB Lead Finder</span>
          </Link>

          {mode === 'signup' && signupOpen === false ? (
            <div className="rounded-[32px] border border-white bg-white/90 p-8 text-center shadow-[0_40px_90px_-40px_rgba(76,52,200,.45)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow"><Sparkles className="h-6 w-6" aria-hidden="true" /></span>
              <h1 className="mt-5 font-display text-2xl font-extrabold text-slate-900 dark:text-white">Sign-up opens soon</h1>
              <p className="mt-2 text-sm text-slate-500">We are getting ready for new customers. Already have an account?</p>
              <Link to="/login" className="mt-6 inline-flex h-11 items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white dark:bg-white dark:text-slate-900">Log in</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="rounded-[32px] border border-white bg-white/90 p-6 shadow-[0_40px_90px_-40px_rgba(76,52,200,.45)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] dark:shadow-black/40 sm:p-9">
              {/* Log in / Sign up switch */}
              {tabs && (
                <div className="relative mb-7 grid grid-cols-2 rounded-full bg-slate-100 p-1 dark:bg-white/[0.06]" role="tablist" aria-label="Log in or sign up">
                  {[['login', 'Log in', '/login'], ['signup', 'Sign up', '/signup']].map(([k, t, to]) => (
                    <Link
                      key={k}
                      to={to + (params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : '')}
                      role="tab"
                      aria-selected={mode === k}
                      className={cn('relative z-10 flex h-10 items-center justify-center rounded-full text-sm font-bold transition-colors', mode === k ? 'text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400')}
                    >
                      {mode === k && <motion.span layoutId="auth-tab" transition={{ type: 'spring', stiffness: 400, damping: 32 }} className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_4px_14px_-6px_rgba(24,22,42,0.35)] dark:bg-white/10" />}
                      {t}
                    </Link>
                  ))}
                </div>
              )}

              {!tabs && (
                <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to log in
                </Link>
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
                  <h1 className="font-display text-[1.85rem] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[2.1rem]">{title}</h1>
                  <p className="mt-1.5 text-[15px] text-slate-500 dark:text-slate-400">{sub}</p>

                  {mode === 'signup' && freeCredits > 0 && (
                    <div className="mt-5 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 p-3 ring-1 ring-inset ring-emerald-200/70 dark:from-emerald-500/10 dark:to-teal-500/5 dark:ring-emerald-400/20">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md"><Gift className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                      <p className="text-sm text-emerald-900 dark:text-emerald-100"><b>{freeCredits} free credits</b> to try — no card needed</p>
                    </div>
                  )}
                  {mode === 'login' && params.get('verify') === 'expired' && (
                    <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">That confirmation link has expired. Log in and ask for a new one.</p>
                  )}

                  {sent ? (
                    <div className="mt-6 rounded-2xl bg-emerald-50 p-5 text-center dark:bg-emerald-500/10">
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white shadow"><GmailMark className="h-7 w-7" /></span>
                      <p className="mt-3 text-sm text-emerald-900 dark:text-emerald-100">If <b>{f.email}</b> has an account, the link is on its way. Check your inbox (and the spam folder).</p>
                    </div>
                  ) : (
                    <div className="mt-6 space-y-4">
                      {mode === 'signup' && (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <Field id="first" label="First name" icon={User}>
                              <input id="first" className={INPUT} autoComplete="given-name" value={f.firstName} onChange={set('firstName')} required autoFocus />
                            </Field>
                            <Field id="last" label="Last name">
                              <input id="last" className={cn(INPUT, 'pl-4')} autoComplete="family-name" value={f.lastName} onChange={set('lastName')} required />
                            </Field>
                          </div>
                          <div className="-mt-4 [&_.input]:h-12 [&_.input]:rounded-2xl [&_.input]:bg-slate-50/80 dark:[&_.input]:bg-white/[0.04]"><PhoneField country={f.country} onCountry={(v) => setF((x) => ({ ...x, country: v }))} phone={f.phone} onPhone={(v) => setF((x) => ({ ...x, phone: v }))} /></div>
                        </>
                      )}
                      {needsEmail && (
                        <Field id="email" label="Email" icon={Mail}>
                          <input id="email" type="email" autoComplete="email" placeholder="you@company.com" className={INPUT} value={f.email} onChange={set('email')} autoFocus={mode !== 'signup'} required />
                        </Field>
                      )}
                      {needsPassword && (
                        <Field
                          id="password"
                          label={mode === 'reset' ? 'New password' : 'Password'}
                          icon={Lock}
                          right={mode === 'login' && <Link to="/forgot" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Forgot it?</Link>}
                        >
                          <input
                            id="password"
                            type={show ? 'text' : 'password'}
                            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                            placeholder={newPassword ? 'At least 8 characters' : '••••••••'}
                            className={cn(INPUT, 'pr-12')}
                            value={f.password}
                            onChange={set('password')}
                            minLength={mode === 'login' ? undefined : 8}
                            required
                            autoFocus={mode === 'reset'}
                            aria-invalid={!!error}
                            aria-describedby={error ? 'auth-err' : newPassword ? 'pw-hint' : undefined}
                          />
                          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </Field>
                      )}
                      {newPassword && (
                        <div id="pw-hint" className="-mt-1">
                          <div className="flex gap-1.5" aria-hidden="true">
                            {[1, 2, 3, 4].map((k) => (
                              <span key={k} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', f.password && st >= k ? STRENGTH[st][1] : 'bg-slate-200 dark:bg-white/10')} />
                            ))}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-500">{f.password ? `${STRENGTH[st][0]} password` : 'At least 8 characters.'}</p>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {error && <p id="auth-err" role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}

              {!sent && (
                <button
                  type="submit"
                  disabled={disabled}
                  className="group relative mt-6 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 text-[15px] font-bold text-white shadow-[0_18px_40px_-14px_rgba(106,71,240,0.8)] transition hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-12px_rgba(106,71,240,0.9)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0"
                >
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent motion-safe:animate-shimmer" />
                  <span className="relative">{busy ? 'Please wait…' : button}</span>
                  {!busy && <ArrowRight className="relative h-[18px] w-[18px] transition-transform group-hover:translate-x-1" aria-hidden="true" />}
                </button>
              )}

              {mode === 'signup' && (
                <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
                  By creating an account you agree to our <a href="/privacy.html" className="underline hover:text-slate-600">privacy policy</a>.
                </p>
              )}

              <div className="mt-6 flex items-center justify-center gap-4 border-t border-slate-100 pt-5 text-xs font-medium text-slate-500 dark:border-white/10">
                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" /> Secure log in</span>
                <span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-indigo-500" aria-hidden="true" /> Private workspace</span>
              </div>
            </form>
          )}
          <p className="mt-6 text-center text-xs text-slate-500">
            <Link to="/" className="hover:text-slate-700 dark:hover:text-slate-300">← Back to the website</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

const STORY = {
  login: ['Welcome back.', 'Your leads are waiting for you.'],
  signup: ['Your next clients are already advertising.', 'Find them — with their phone, WhatsApp and email.'],
  forgot: ['It happens to everyone.', "We'll email you a link to choose a new password."],
  reset: ['Almost there.', 'Choose a new password and you are back in.'],
};

/** One floating brand tile on the dark panel. */
function Orbit({ children, className, delay = 0 }) {
  const still = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      initial={{ opacity: 0, scale: 0.7 }}
      animate={still ? { opacity: 1, scale: 1 } : { opacity: 1, scale: 1, y: [0, -10, 0] }}
      transition={{ opacity: { delay, duration: 0.6 }, scale: { delay, duration: 0.6 }, y: { duration: 6, repeat: Infinity, ease: 'easeInOut', delay } }}
      className={cn('absolute flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-[0_20px_40px_-12px_rgba(0,0,0,0.5)]', className)}
    >
      {children}
    </motion.span>
  );
}

/** A lead card: the business and which contacts it published. */
function LeadCard({ r }) {
  const marks = [[PhoneMark, r.phone], [WhatsAppMark, r.wa], [GmailMark, r.mail]];
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.08] px-4 py-3 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] backdrop-blur-md">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-bold text-white ${r.tone}`}>{r.name[0]}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{r.name}</p>
        <p className="flex items-center gap-1.5 text-xs text-white/60">
          <FacebookMark className="h-3 w-3" /> {r.cat} · <span className="font-semibold text-emerald-300">{r.days} days of ads</span>
        </p>
      </div>
      <div className="flex gap-1.5">
        {marks.map(([M, on], i) => (
          <span key={i} className={cn('flex h-7 w-7 items-center justify-center rounded-lg bg-white transition', !on && 'opacity-25 grayscale')}><M className="h-[18px] w-[18px]" /></span>
        ))}
      </div>
    </div>
  );
}

/** The left half on a wide screen: a dark panel with colour light, floating brand tiles and leads arriving live. */
function AuthStory({ mode, freeCredits }) {
  const [title, sub] = STORY[mode];
  const stats = usePublicStats();
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still) return undefined;
    const t = setInterval(() => setN((x) => x + 1), 2600);
    return () => clearInterval(t);
  }, [still]);
  const rows = [0, 1, 2].map((k) => ({ ...DEMO_ROWS[(n + k) % DEMO_ROWS.length], key: n + k }));

  return (
    <aside className="dark relative hidden overflow-hidden rounded-[32px] bg-[#0e0c22] text-white lg:flex lg:flex-col">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 bottom-[-6rem] h-80 w-[26rem] rounded-full bg-[#5B8CFF]/50 blur-[100px]" />
        <div className="absolute bottom-[-8rem] left-1/3 h-72 w-[24rem] rounded-full bg-[#FFD27A]/35 blur-[100px]" />
        <div className="absolute -right-20 bottom-[-5rem] h-80 w-[26rem] rounded-full bg-[#4FD1E8]/40 blur-[100px]" />
        <div className="absolute -top-32 left-1/4 h-80 w-[30rem] rounded-full bg-[#7C5CFF]/35 blur-[110px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.12)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:radial-gradient(ellipse_at_50%_30%,#000_20%,transparent_70%)]" />
      </div>

      <Orbit className="right-[12%] top-[9%]" delay={0.2}><FacebookMark className="h-8 w-8" /></Orbit>
      <Orbit className="right-[4%] top-[30%] h-12 w-12 rounded-xl" delay={0.5}><InstagramMark className="h-7 w-7" /></Orbit>
      <Orbit className="right-[22%] top-[22%] h-11 w-11 rounded-xl" delay={0.8}><MessengerMark className="h-6 w-6" /></Orbit>
      <Orbit className="bottom-[24%] right-[6%] h-12 w-12 rounded-xl" delay={1.1}><SheetsMark className="h-7 w-7" /></Orbit>

      <div className="relative flex flex-1 flex-col px-12 py-10 xl:px-16">
        <Link to="/" className="flex items-center gap-3">
          <BrandMark size={36} />
          <span className="font-display text-lg font-extrabold tracking-tight text-white">FB Lead Finder</span>
        </Link>

        <div className="my-auto max-w-lg py-10">
          {stats?.today != null && (
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" /><span className="relative h-2 w-2 rounded-full bg-emerald-400" /></span>
              {fmt(stats.today)} businesses found today
            </p>
          )}
          <motion.h2 key={title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] xl:text-[3.25rem]">
            {title}
          </motion.h2>
          <motion.p key={sub} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-4 text-lg leading-relaxed text-white/70">{sub}</motion.p>

          {/* leads arriving, one after another */}
          <div className="relative mt-10 h-[13.5rem]">
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> New leads</p>
            <ul className="space-y-2.5">
              <AnimatePresence initial={false} mode="popLayout">
                {rows.map((r, i) => (
                  <motion.li
                    key={r.key}
                    layout
                    initial={{ opacity: 0, y: -24, scale: 0.96 }}
                    animate={{ opacity: 1 - i * 0.22, y: 0, scale: 1 - i * 0.02 }}
                    exit={{ opacity: 0, y: 20, scale: 0.94 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <LeadCard r={r} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        </div>

        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
          {[mode === 'signup' && freeCredits > 0 ? `${freeCredits} free credits` : 'Free credits to start', 'No card needed', 'Cancel any time'].map((x) => (
            <li key={x} className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" /> {x}
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[11px] text-white/45">Example businesses shown. Not affiliated with Meta Platforms, Inc.</p>
      </div>
    </aside>
  );
}
