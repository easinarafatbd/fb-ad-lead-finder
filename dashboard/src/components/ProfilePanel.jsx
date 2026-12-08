import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { getCountryCallingCode, isValidPhoneNumber, parsePhoneNumberFromString } from 'libphonenumber-js';
import { BadgeCheck, Building2, CalendarDays, Check, ChevronRight, Crown, KeyRound, LogOut, Mail, Phone, Save, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/utils';
import { Button } from './ui';
import { Icon3D } from './BrandIcons';
import { PasswordModal, useStats } from './Layout';
import CountryPicker, { CountryFlag } from './CountryPicker';
import { PHONE_COUNTRIES } from './PhoneField';

const since = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '—');
const national = (phone) => {
  const p = phone ? parsePhoneNumberFromString(phone) : null;
  return p ? p.formatNational() : phone || '';
};
const dial = (cc) => {
  try {
    return cc ? `+${getCountryCallingCode(cc)}` : '';
  } catch {
    return '';
  }
};

/** An input with an icon at the start. */
function Field({ id, label, icon: I, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold text-slate-700 dark:text-slate-200">
        {label} {hint && <span className="text-[11px] font-normal text-slate-400">{hint}</span>}
      </label>
      <div className="group relative">
        {I && <I className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition group-focus-within:text-indigo-500" aria-hidden="true" />}
        {children}
      </div>
    </div>
  );
}
const INPUT = 'h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-white/10 dark:bg-white/[0.03] dark:focus:bg-white/[0.06]';

/** Settings → Profile: who you are, your details, and the account's safety. */
export default function ProfilePanel() {
  const { me, setMe, logout } = useAuth();
  const { stats } = useStats();
  const u = me?.user || {};
  const start = useMemo(
    () => ({
      firstName: u.firstName || (u.name || '').split(' ')[0] || '',
      lastName: u.lastName || (u.name || '').split(' ').slice(1).join(' '),
      country: u.country || '',
      phone: national(u.phone),
      business: me?.workspace?.name || '',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me],
  );
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState(false);
  useEffect(() => setF(start), [start]);
  if (!me) return null;

  const dirty = JSON.stringify(f) !== JSON.stringify(start);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const phoneOk = !!(f.country && f.phone && isValidPhoneNumber(f.phone, f.country));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      setMe(await api('/auth/profile', { method: 'POST', body: f }));
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const name = u.name || u.email.split('@')[0];
  const initials = (u.firstName && u.lastName ? u.firstName[0] + u.lastName[0] : name.slice(0, 2)).toUpperCase();
  const acct = stats?.account;
  const countryName = PHONE_COUNTRIES.find((c) => c.code === u.country)?.name;
  const facts = [
    [Crown, 'Plan', acct ? acct.planName || acct.plan : '—', '/billing'],
    [CalendarDays, 'Member since', since(u.createdAt)],
    [null, 'Country', countryName || '—'],
  ];

  return (
    <div className="space-y-6">
      {/* ---------- who you are ---------- */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#5B6CFF] via-[#6D4DF0] to-[#A845E8] p-6 text-white shadow-xl shadow-indigo-600/20 sm:p-7">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-fuchsia-300/25 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />

        <div className="relative flex flex-wrap items-center gap-5">
          <div className="relative">
            <span className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-white/20 font-display text-3xl font-extrabold tracking-tight shadow-lg ring-1 ring-white/40 backdrop-blur">
              {initials}
            </span>
            {u.emailVerified && (
              <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-sky-500 shadow" title="Email confirmed">
                <BadgeCheck className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="min-w-[180px] flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Your profile</p>
            <h2 className="mt-0.5 truncate font-display text-[28px] font-extrabold leading-tight tracking-tight">{name}</h2>
            <p className="truncate text-sm text-white/75">{u.email}</p>
          </div>
        </div>

        <div className="relative mt-6 grid gap-2.5 sm:grid-cols-3">
          {facts.map(([I, label, value, to]) => {
            const body = (
              <>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  {I ? <I className="h-4 w-4" aria-hidden="true" /> : <CountryFlag code={u.country} className="h-3.5 w-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-white/60">{label}</span>
                  <span className="block truncate text-sm font-bold">{value}</span>
                </span>
                {to && <ChevronRight className="h-4 w-4 text-white/60" aria-hidden="true" />}
              </>
            );
            const cls = 'flex items-center gap-3 rounded-2xl bg-white/10 px-3.5 py-3 ring-1 ring-white/15 backdrop-blur-sm';
            return to ? (
              <Link key={label} to={to} className={cn(cls, 'transition hover:bg-white/15')}>{body}</Link>
            ) : (
              <div key={label} className={cls}>{body}</div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        {/* ---------- your details ---------- */}
        <form onSubmit={save} className="card p-6 sm:p-7">
          <div className="mb-6 flex items-center gap-3">
            <Icon3D icon={UserRound} tone="brand" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Your details</h2>
              <p className="text-xs text-slate-500">Keep them up to date.</p>
            </div>
          </div>

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field id="pf-first" label="First name" icon={UserRound}>
              <input id="pf-first" className={INPUT} autoComplete="given-name" value={f.firstName} onChange={set('firstName')} required maxLength={40} />
            </Field>
            <Field id="pf-last" label="Last name" icon={UserRound}>
              <input id="pf-last" className={INPUT} autoComplete="family-name" value={f.lastName} onChange={set('lastName')} required maxLength={40} />
            </Field>
            <Field id="pf-biz" label="Business" icon={Building2} hint="optional">
              <input id="pf-biz" className={INPUT} autoComplete="organization" placeholder="Company or agency" value={f.business} onChange={set('business')} maxLength={80} />
            </Field>
            <Field id="pf-email" label="Email" icon={Mail} hint="can't be changed">
              <input id="pf-email" className={cn(INPUT, 'cursor-not-allowed pr-20 text-slate-500')} value={u.email} readOnly />
              {u.emailVerified && (
                <span className="absolute right-2.5 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> Verified
                </span>
              )}
            </Field>
            <div>
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200">Country</span>
              <CountryPicker id="pf-country" value={f.country} onChange={set('country')} buttonClassName="h-11 rounded-xl" />
            </div>
            <Field id="pf-phone" label="Phone" icon={Phone}>
              <span className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">{dial(f.country)}</span>
              <input
                id="pf-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className={cn(INPUT, 'pr-9')}
                style={{ paddingLeft: f.country ? `${2.5 + dial(f.country).length * 0.55 + 0.5}rem` : undefined }}
                placeholder={f.country ? 'Your number' : 'Choose a country first'}
                disabled={!f.country}
                value={f.phone}
                onChange={(e) => set('phone')(e.target.value.replace(/[^\d+\s()-]/g, '').slice(0, 24))}
                required
              />
              {phoneOk && <Check className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" aria-label="Valid number" />}
            </Field>
          </div>

          <div className="mt-7 flex items-center justify-end gap-2 border-t border-slate-100 pt-5 dark:border-white/10">
            {dirty && <span className="mr-auto text-xs font-semibold text-amber-600">Unsaved changes</span>}
            {dirty && (
              <Button type="button" variant="ghost" onClick={() => setF(start)}>Cancel</Button>
            )}
            <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>
              <Save className="h-4 w-4" aria-hidden="true" /> Save changes
            </Button>
          </div>
        </form>

        {/* ---------- safety ---------- */}
        <section className="card self-start p-6">
          <div className="mb-5 flex items-center gap-3">
            <Icon3D icon={ShieldCheck} tone="emerald" size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold">Security</h2>
              <p className="text-xs text-slate-500">Keep your account safe.</p>
            </div>
          </div>
          <div className="space-y-2.5">
            <button type="button" onClick={() => setPw(true)} className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-white/10 dark:hover:bg-indigo-500/5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"><KeyRound className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Change password</span>
                <span className="block text-xs text-slate-500">Logs out other devices</span>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={logout} className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3.5 text-left transition hover:border-rose-300 hover:bg-rose-50/50 dark:border-white/10 dark:hover:bg-rose-500/5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-500 dark:bg-rose-500/10"><LogOut className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-rose-600">Log out</span>
                <span className="block text-xs text-slate-500">From this browser</span>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
      <PasswordModal open={pw} onClose={() => setPw(false)} />
    </div>
  );
}
