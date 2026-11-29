// Who is signed in (the same account as the website and specter.monster), and the map credits.
import { createContext, createElement, useCallback, useContext, useEffect, useState } from 'react';
import { api, forgetSession } from './api';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [me, setMe] = useState(undefined); // undefined = checking, null = signed out
  const [acct, setAcct] = useState(null); // { names, credits, shareClaimed, shareCredits, revealed }

  const refresh = useCallback(async () => {
    try {
      const m = await api('/auth/me');
      setMe(m);
      if (m?.user?.emailVerified !== false) setAcct(await api('/map/me').catch(() => null));
      return m;
    } catch {
      setMe(null);
      setAcct(null);
      return null;
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = {
    me,
    acct,
    setAcct,
    refresh,
    ready: !!me?.user && me.user.emailVerified !== false,
    login: async (email, password) => {
      const m = await api('/auth/login', { method: 'POST', body: { email: email.trim(), password } });
      setMe(m);
      if (m?.user?.emailVerified !== false) setAcct(await api('/map/me').catch(() => null));
      return m;
    },
    signup: async (f) => {
      const raw = f.phone.trim().replace(/\s+/g, '');
      const phone = raw.startsWith('+') ? raw : `+880${raw.replace(/^(\+?880|0)/, '')}`;
      const m = await api('/auth/signup', {
        method: 'POST',
        body: { ...f, email: f.email.trim(), phone, country: 'BD', utm: { source: 'android-app', medium: 'app', campaign: '' }, landing: 'app' },
      });
      setMe(m);
      return m;
    },
    verify: async (code) => {
      const m = await api('/auth/verify-code', { method: 'POST', body: { code } });
      setMe(m);
      setAcct(await api('/map/me').catch(() => null));
      return m;
    },
    resend: () => api('/auth/verify/resend', { method: 'POST' }),
    logout: async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      await forgetSession();
      setMe(null);
      setAcct(null);
    },
  };
  return createElement(Ctx.Provider, { value }, children);
}

export const useAuth = () => useContext(Ctx);

/** Free credits this account can still earn (welcome, connect Facebook / LinkedIn, one post; "coming soon" ones don't count). */
export function freeLeft(acct) {
  const b = acct?.bonus;
  if (!b) return acct && !acct.shareClaimed ? acct.shareCredits || 0 : 0;
  return ['welcome', 'facebook', 'linkedin', 'post'].reduce((n, k) => n + (b[k] && !b[k].done && b[k].ready !== false ? b[k].credits : 0), 0);
}
