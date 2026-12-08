// The home page's real numbers (/api/public/stats — counted in the database, never invented), fetched once
// and shared by every section that shows them: { businesses, withContact, users, countries, today }.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';

let pending = null;
export function usePublicStats() {
  const [s, setS] = useState(null);
  useEffect(() => {
    let live = true;
    pending ||= api('/public/stats').catch(() => {
      pending = null;
      return null;
    });
    pending.then((v) => live && v && setS(v));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

export const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
