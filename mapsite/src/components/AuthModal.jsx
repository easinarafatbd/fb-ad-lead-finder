// Sign up / log in / confirm the email — a real FB Lead Finder account (the same login works on specter.monster).
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Lock, Mail, MapPinned, Phone, User, X } from 'lucide-react';
import { api, cn } from '../lib/util';

export default function AuthModal({ mode, setMode, me, onAuthed, onClose }) {
  const [f, setF] = useState({ firstName: '', lastName: '', phone: '', email: '', password: '' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const first = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    setErr('');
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
    run(async () => {
      const phone = f.phone.trim().startsWith('+') ? f.phone.trim() : `+880${f.phone.trim().replace(/^(\+?880|0)/, '')}`;
      const m = await api('/auth/signup', { method: 'POST', body: { ...f, phone, country: 'BD' } });
      if (m.codeSent === false) setNote('ইমেইল পাঠাতে সমস্যা হয়েছে — "আবার কোড পাঠান" চাপুন।');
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
      setNote('নতুন কোড পাঠানো হয়েছে।');
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#18162A]/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="auth-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative w-full max-w-md animate-fade-up overflow-hidden rounded-t-[32px] bg-white font-bn ring-1 ring-[#E4E2EF] sm:rounded-[32px]">
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
        <button onClick={onClose} aria-label="বন্ধ করুন" className="absolute right-4 top-4 z-10 rounded-full p-2 text-[#6E6A88] hover:bg-[#F0EFF7] hover:text-[#18162A]">
          <X className="h-5 w-5" />
        </button>
        <div className="relative max-h-[92svh] overflow-y-auto p-6 sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-fuchsia-500 shadow-glow">
            <MapPinned className="h-6 w-6" />
          </span>

          {mode === 'verify' ? (
            <form onSubmit={verify}>
              <h2 id="auth-title" className="mt-5 text-2xl font-bold">ইমেইল নিশ্চিত করুন</h2>
              <p className="mt-2 text-[#6E6A88]">
                <b className="text-[#18162A]">{me?.user?.email || f.email}</b>-এ একটা ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটা নিচে লিখুন।
              </p>
              <input
                ref={first}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                aria-label="৬ সংখ্যার কোড"
                className="field mt-6 text-center font-display text-3xl tracking-[0.5em]"
              />
              <Err err={err} note={note} />
              <button disabled={busy || code.length < 6} className="btn-primary mt-5 w-full disabled:opacity-50">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>ম্যাপ খুলুন <ArrowRight className="h-5 w-5" /></>}
              </button>
              <button type="button" onClick={resend} disabled={busy} className="mt-3 w-full py-2 text-sm text-[#6E6A88] hover:text-[#18162A]">
                কোড পাননি? আবার কোড পাঠান
              </button>
            </form>
          ) : mode === 'login' ? (
            <form onSubmit={login}>
              <h2 id="auth-title" className="mt-5 text-2xl font-bold">আবার স্বাগতম</h2>
              <p className="mt-2 text-[#6E6A88]">FB Lead Finder-এর একই অ্যাকাউন্ট দিয়ে লগইন করুন।</p>
              <div className="mt-6 space-y-3">
                <Field icon={Mail}><input ref={first} type="email" required autoComplete="email" placeholder="ইমেইল" value={f.email} onChange={set('email')} className="field pl-11" /></Field>
                <Field icon={Lock}><input type="password" required autoComplete="current-password" placeholder="পাসওয়ার্ড" value={f.password} onChange={set('password')} className="field pl-11" /></Field>
              </div>
              <Err err={err} note={note} />
              <button disabled={busy} className="btn-primary mt-5 w-full disabled:opacity-60">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : 'লগইন'}</button>
              <p className="mt-4 text-center text-sm text-[#6E6A88]">
                অ্যাকাউন্ট নেই? <button type="button" onClick={() => setMode('signup')} className="font-semibold text-brand-700 hover:text-[#18162A]">ফ্রি সাইন আপ</button>
              </p>
            </form>
          ) : (
            <form onSubmit={signup}>
              <h2 id="auth-title" className="mt-5 text-2xl font-bold">ফ্রি তে ম্যাপ খুলুন</h2>
              <p className="mt-2 text-[#6E6A88]">১ মিনিটের অ্যাকাউন্ট — বাংলাদেশের সব বিজ্ঞাপনদাতার নাম ও এলাকা দেখুন।</p>
              <div className="mt-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field icon={User}><input ref={first} required autoComplete="given-name" placeholder="নামের প্রথম অংশ" value={f.firstName} onChange={set('firstName')} className="field pl-11" /></Field>
                  <input required autoComplete="family-name" placeholder="শেষ অংশ" value={f.lastName} onChange={set('lastName')} className="field" aria-label="নামের শেষ অংশ" />
                </div>
                <Field icon={Phone} prefix="+880">
                  <input required type="tel" inputMode="tel" autoComplete="tel-national" placeholder="1712 345678" value={f.phone} onChange={set('phone')} className="field pl-[88px]" aria-label="মোবাইল নম্বর" />
                </Field>
                <Field icon={Mail}><input type="email" required autoComplete="email" placeholder="ইমেইল" value={f.email} onChange={set('email')} className="field pl-11" /></Field>
                <Field icon={Lock}><input type="password" required minLength={8} autoComplete="new-password" placeholder="পাসওয়ার্ড (অন্তত ৮ অক্ষর)" value={f.password} onChange={set('password')} className="field pl-11" /></Field>
              </div>
              <Err err={err} note={note} />
              <button disabled={busy} className="btn-primary mt-5 w-full disabled:opacity-60">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <>অ্যাকাউন্ট খুলুন <ArrowRight className="h-5 w-5" /></>}
              </button>
              <p className="mt-3 text-center text-xs leading-relaxed text-[#9C98B3]">
                সাইন আপ করলে আপনি FB Lead Finder-এর <a href="https://specter.monster/terms" className="underline hover:text-[#18162A]" target="_blank" rel="noreferrer">শর্তাবলী</a> ও{' '}
                <a href="https://specter.monster/privacy.html" className="underline hover:text-[#18162A]" target="_blank" rel="noreferrer">প্রাইভেসি নীতি</a> মেনে নিচ্ছেন।
              </p>
              <p className="mt-4 text-center text-sm text-[#6E6A88]">
                আগে থেকেই অ্যাকাউন্ট আছে? <button type="button" onClick={() => setMode('login')} className="font-semibold text-brand-700 hover:text-[#18162A]">লগইন</button>
              </p>
            </form>
          )}
        </div>
      </div>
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
