// Sign up / log in / confirm the email — a real FB Lead Finder account (the same login works on specter.monster).
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, MapPinned, Phone, User, X } from 'lucide-react';
import { api, cn, firstTouch, track } from '../lib/util';

// "What do you do?" and "Where did you hear about us?" (server: auth.js WORK / HEARD)
const WORK = [['freelancer', 'Freelancer'], ['agency', 'Agency owner'], ['marketer', 'Digital marketer'], ['business', 'Business owner'], ['student', 'Student'], ['job', 'Job holder'], ['other', 'Other']];
const HEARD = [['facebook', 'Facebook'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['google', 'Google search'], ['friend', 'A friend'], ['whatsapp', 'WhatsApp group'], ['other', 'Somewhere else']];

export default function AuthModal({ mode, setMode, me, prefill = '', initialErr = '', onAuthed, onClose }) {
  const [f, setF] = useState({ firstName: '', lastName: '', phone: '', email: prefill, password: '', work: '', heardFrom: '', heardOther: '' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(initialErr);
  const opened = useRef(false);
  const [note, setNote] = useState('');
  const first = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    if (opened.current) setErr('');
    opened.current = true;
    setTimeout(() => first.current?.focus(), 50);
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [mode]);

  const run = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      if (e.verify) setMode('verify');
      else setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const signup = (e) => {
    e.preventDefault();
    if (!f.work) return setErr('Choose what you do');
    if (!f.heardFrom) return setErr('Tell us where you heard about us');
    run(async () => {
      const phone = f.phone.trim().startsWith('+') ? f.phone.trim() : `+880${f.phone.trim().replace(/^(\+?880|0)/, '')}`;
      const m = await api('/auth/signup', { method: 'POST', body: { ...f, phone, country: 'BD', ...firstTouch() } });
      track('signup', { work: f.work, heard: f.heardFrom });
      if (m.codeSent === false) setNote('We could not send the email — press "Send a new code".');
      onAuthed(m);
    });
  };
  const login = (e) => {
    e.preventDefault();
    run(async () => onAuthed(await api('/auth/login', { method: 'POST', body: { email: f.email, password: f.password } })));
  };
  const verify = (e) => {
    e.preventDefault();
    run(async () => onAuthed(await api('/auth/verify-code', { method: 'POST', body: { code: code.trim() } })));
  };
  const resend = () =>
    run(async () => {
      await api('/auth/verify/resend', { method: 'POST' });
      setNote('A new code is on its way.');
    });
  // forgot password: email → a 6-digit code → the code + a new password → logged in
  const [pw2, setPw2] = useState('');
  const sendReset = (e) => {
    e?.preventDefault();
    run(async () => {
      await api('/auth/forgot-code', { method: 'POST', body: { email: f.email.trim() } });
      setCode('');
      setMode('reset');
      setNote('If this email has an account, a code is on its way. Check spam too.');
    });
  };
  const reset = (e) => {
    e.preventDefault();
    if (f.password !== pw2) return setErr('The two passwords are not the same');
    run(async () => onAuthed(await api('/auth/reset-code', { method: 'POST', body: { email: f.email.trim(), code: code.trim(), password: f.password } })));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#18162A]/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="auth-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative w-full max-w-md animate-fade-up overflow-hidden rounded-t-[32px] bg-white shadow-2xl ring-1 ring-[#E4E2EF] sm:rounded-[32px]">
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-200/60 blur-3xl" />
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full p-2 text-[#6E6A88] hover:bg-[#F0EFF7]">
          <X className="h-5 w-5" />
        </button>
        <div className="relative max-h-[92svh] overflow-y-auto p-6 sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white shadow-glow">
            <MapPinned className="h-6 w-6" />
          </span>

          {mode === 'verify' ? (
            <form onSubmit={verify}>
              <h2 id="auth-title" className="mt-5 font-display text-2xl font-extrabold tracking-tight">Confirm your email</h2>
              <p className="mt-2 text-[#6E6A88]">
                We sent a 6-digit code to <b className="text-[#18162A]">{me?.user?.email || f.email}</b>. Enter it below.
              </p>
              <input
                ref={first}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                aria-label="6-digit code"
                className="field mt-6 text-center font-display text-3xl tracking-[0.5em]"
              />
              <Err err={err} note={note} />
              <button disabled={busy || code.length < 6} className="btn-primary mt-5 w-full disabled:opacity-50">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Open the map <ArrowRight className="h-5 w-5" /></>}
              </button>
              <button type="button" onClick={resend} disabled={busy} className="mt-3 w-full py-2 text-sm text-[#6E6A88] hover:text-[#18162A]">
                Didn't get it? Send a new code
              </button>
            </form>
          ) : mode === 'forgot' ? (
            <form onSubmit={sendReset}>
              <h2 id="auth-title" className="mt-5 font-display text-2xl font-extrabold tracking-tight">Forgot your password?</h2>
              <p className="mt-2 text-[#6E6A88]">Enter your email. We'll send you a 6-digit code to set a new password.</p>
              <div className="mt-6">
                <Field icon={Mail}><input ref={first} type="email" required autoComplete="email" placeholder="Email" value={f.email} onChange={set('email')} className="field pl-11" /></Field>
              </div>
              <Err err={err} note={note} />
              <button disabled={busy} className="btn-primary mt-5 w-full disabled:opacity-60">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Send me a code <ArrowRight className="h-5 w-5" /></>}</button>
              <p className="mt-4 text-center text-sm text-[#6E6A88]">
                Remembered it? <button type="button" onClick={() => setMode('login')} className="font-semibold text-brand-700 hover:text-brand-800">Log in</button>
              </p>
            </form>
          ) : mode === 'reset' ? (
            <form onSubmit={reset}>
              <h2 id="auth-title" className="mt-5 font-display text-2xl font-extrabold tracking-tight">Set a new password</h2>
              <p className="mt-2 text-[#6E6A88]">
                Enter the code we sent to <b className="text-[#18162A]">{f.email}</b> and choose a new password.
              </p>
              <input
                ref={first}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                aria-label="6-digit code"
                className="field mt-6 text-center font-display text-3xl tracking-[0.5em]"
              />
              <div className="mt-3 space-y-3">
                <PasswordField autoComplete="new-password" minLength={8} placeholder="New password (8+ characters)" value={f.password} onChange={set('password')} />
                <PasswordField autoComplete="new-password" minLength={8} placeholder="Type it again" value={pw2} onChange={(e) => setPw2(e.target.value)} />
              </div>
              <Err err={err} note={note} />
              <button disabled={busy || code.length < 6} className="btn-primary mt-5 w-full disabled:opacity-50">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Save and open the map <ArrowRight className="h-5 w-5" /></>}</button>
              <button type="button" onClick={sendReset} disabled={busy} className="mt-3 w-full py-2 text-sm text-[#6E6A88] hover:text-[#18162A]">
                Didn't get it? Send a new code
              </button>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={login}>
              <h2 id="auth-title" className="mt-5 font-display text-2xl font-extrabold tracking-tight">Welcome back</h2>
              <p className="mt-2 text-[#6E6A88]">Log in with your FB Lead Finder account.</p>
              <GoogleButton />
              <div className="mt-6 space-y-3">
                <Field icon={Mail}><input ref={first} type="email" required autoComplete="email" placeholder="Email" value={f.email} onChange={set('email')} className="field pl-11" /></Field>
                <PasswordField autoComplete="current-password" placeholder="Password" value={f.password} onChange={set('password')} />
              </div>
              <div className="mt-2 text-right">
                <button type="button" onClick={() => { setNote(''); setMode('forgot'); }} className="text-sm font-semibold text-brand-700 hover:text-brand-800">Forgot password?</button>
              </div>
              <Err err={err} note={note} />
              <button disabled={busy} className="btn-primary mt-4 w-full disabled:opacity-60">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Log in'}</button>
              <p className="mt-4 text-center text-sm text-[#6E6A88]">
                New here? <button type="button" onClick={() => setMode('signup')} className="font-semibold text-brand-700 hover:text-brand-800">Get free access</button>
              </p>
            </form>
          ) : (
            <form onSubmit={signup}>
              <h2 id="auth-title" className="mt-5 font-display text-2xl font-extrabold tracking-tight">Get free access</h2>
              <p className="mt-2 text-[#6E6A88]">One minute — then explore every advertiser in Bangladesh by district, area, category and opportunity.</p>
              <GoogleButton signup />
              <div className="mt-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field icon={User}><input ref={first} required autoComplete="given-name" placeholder="First name" value={f.firstName} onChange={set('firstName')} className="field pl-11" /></Field>
                  <input required autoComplete="family-name" placeholder="Last name" value={f.lastName} onChange={set('lastName')} className="field" aria-label="Last name" />
                </div>
                <Field icon={Phone} prefix="+880">
                  <input required type="tel" inputMode="tel" autoComplete="tel-national" placeholder="1712 345678" value={f.phone} onChange={set('phone')} className="field pl-[88px]" aria-label="Mobile number" />
                </Field>
                <Field icon={Mail}><input type="email" required autoComplete="email" placeholder="Work email" value={f.email} onChange={set('email')} className="field pl-11" /></Field>
                <PasswordField minLength={8} autoComplete="new-password" placeholder="Password (8+ characters)" value={f.password} onChange={set('password')} />
              </div>
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold text-[#18162A]">What do you do?</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WORK.map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={f.work === v}
                      onClick={() => setF((x) => ({ ...x, work: v }))}
                      className={cn('min-h-[40px] rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition', f.work === v ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-[#3F3B57] ring-[#E4E2EF] hover:ring-brand-300')}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="mt-4 block text-sm font-semibold text-[#18162A]" htmlFor="heard">Where did you hear about us?</label>
              <select id="heard" required value={f.heardFrom} onChange={set('heardFrom')} className="field mt-2 cursor-pointer">
                <option value="" disabled>Choose one</option>
                {HEARD.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {['other', 'friend', 'whatsapp', 'facebook'].includes(f.heardFrom) && (
                <input value={f.heardOther} onChange={set('heardOther')} maxLength={80} placeholder={f.heardFrom === 'friend' ? "Friend's name (optional)" : f.heardFrom === 'other' ? 'Where? (optional)' : 'Which group or page? (optional)'} className="field mt-2" aria-label="More about where you heard about us" />
              )}
              <Err err={err} note={note} />
              <button disabled={busy} className="btn-primary mt-5 w-full disabled:opacity-60">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Create my account <ArrowRight className="h-5 w-5" /></>}
              </button>
              <p className="mt-3 text-center text-xs leading-relaxed text-[#9C98B3]">
                By signing up you accept the FB Lead Finder <a href="https://specter.monster/terms" className="underline hover:text-[#18162A]" target="_blank" rel="noreferrer">terms</a> and{' '}
                <a href="https://specter.monster/privacy.html" className="underline hover:text-[#18162A]" target="_blank" rel="noreferrer">privacy policy</a>.
              </p>
              <p className="mt-4 text-center text-sm text-[#6E6A88]">
                Already have an account? <button type="button" onClick={() => setMode('login')} className="font-semibold text-brand-700 hover:text-brand-800">Log in</button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Continue with Google": the server sends the visitor to Google and back, logged in (server: geo/googleLogin.js). */
function GoogleButton({ signup }) {
  return (
    <>
      <a
        href="/api/map/google?client=web"
        onClick={() => track(signup ? 'google_signup' : 'google_login')}
        className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full bg-white px-4 py-3 text-[15px] font-semibold text-[#18162A] ring-1 ring-[#DAD8E6] transition hover:bg-[#F7F6FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <GoogleLogo />
        Continue with Google
      </a>
      <div className="mt-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-[#9C98B3]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#E4E2EF]" />
        or with email
        <span className="h-px flex-1 bg-[#E4E2EF]" />
      </div>
    </>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** A password box with an eye button to show / hide what was typed. */
function PasswordField(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9C98B3]" aria-hidden="true" />
      <input {...props} type={show ? 'text' : 'password'} required className="field pl-11 pr-12" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
        className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#6E6A88] hover:bg-[#F0EFF7] hover:text-[#18162A]"
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

function Field({ icon: Icon, prefix, children }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9C98B3]" aria-hidden="true" />
      {prefix && <span className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 text-[15px] text-[#6E6A88]">{prefix}</span>}
      {children}
    </div>
  );
}

function Err({ err, note }) {
  if (!err && !note) return null;
  return (
    <p role={err ? 'alert' : 'status'} className={cn('mt-4 rounded-xl px-3.5 py-2.5 text-sm', err ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')}>
      {err || note}
    </p>
  );
}
