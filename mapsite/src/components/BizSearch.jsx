// "Is your business on the map?" — type 3+ letters, pick your business, get its page and card.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, MapPin, Search, Store } from 'lucide-react';
import { api, cn, num } from '../lib/util';

export default function BizSearch({ go, className, dark, autoFocus, placeholder = 'Type your business or Facebook Page name…' }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 3) {
      setRes(null);
      return undefined;
    }
    setBusy(true);
    const t = setTimeout(() => {
      api(`/map/search?q=${encodeURIComponent(s)}`)
        .then((r) => setRes(r.results))
        .catch(() => setRes([]))
        .finally(() => setBusy(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const out = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);

  return (
    <div ref={box} className={cn('relative', className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (res?.[0]) go(`/b/${res[0].slug}`);
        }}
        className={cn('flex items-center gap-2 rounded-full p-1.5 pl-5', dark ? 'bg-white shadow-[0_18px_40px_-16px_rgba(5,20,90,0.5)]' : 'bg-white shadow-card ring-1 ring-ink-200')}
      >
        <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
        <input
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label="Search your business"
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-ink-900 placeholder-ink-400 focus:outline-none"
        />
        <button className="btn-primary shrink-0 !px-5 !py-3 text-sm">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Find it <ArrowRight className="h-4 w-4" /></>}
        </button>
      </form>
      {open && res && (
        <ul className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-3xl bg-white text-left text-ink-900 shadow-float ring-1 ring-ink-200">
          {res.map((r) => (
            <li key={r.slug}>
              <button onClick={() => go(`/b/${r.slug}`)} className="flex w-full items-center gap-3 px-4 py-3 transition hover:bg-brand-50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Store className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="flex items-center gap-1 truncate text-xs text-ink-500"><MapPin className="h-3 w-3" /> {r.category} · {r.place}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-brand-600">{num(r.ads)} ads</span>
              </button>
            </li>
          ))}
          {!res.length && <li className="px-5 py-4 text-sm text-ink-500">No business found with that name yet. Try the exact name of your Facebook Page.</li>}
        </ul>
      )}
    </div>
  );
}
