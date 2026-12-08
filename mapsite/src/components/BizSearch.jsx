// "Is your business on the map?" — click the box: Bangladesh's top 100 advertisers; type: suggestions as you go.
// The server compares names spelling-blind (case, spaces, punctuation and, for big brands, one typo don't matter).
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Crown, Loader2, MapPin, Search, Store } from 'lucide-react';
import { api, cn, compact, num } from '../lib/util';

// the top brands are the same for every box on the page: read them once
let brandsOnce = null;
const topBrands = () => (brandsOnce ||= api('/map/top-brands').then((r) => r.results).catch(() => {
  brandsOnce = null;
  return [];
}));

export default function BizSearch({ go, className, dark, autoFocus, placeholder = 'Type your business or Facebook Page name…' }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null); // search results (null = nothing typed)
  const [brands, setBrands] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1); // the highlighted row (arrow keys)
  const box = useRef(null);
  const listId = useRef(`biz-${Math.random().toString(36).slice(2, 8)}`).current;
  const typed = q.trim().length >= 2;

  useEffect(() => {
    const s = q.trim();
    setHi(-1);
    if (s.length < 2) {
      setRes(null);
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    let stale = false;
    const t = setTimeout(() => {
      api(`/map/search?q=${encodeURIComponent(s)}`)
        .then((r) => !stale && setRes(r.results))
        .catch(() => !stale && setRes([]))
        .finally(() => !stale && setBusy(false));
    }, 180);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q]);
  useEffect(() => {
    const out = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);
  const openList = () => {
    setOpen(true);
    if (!brands) topBrands().then(setBrands);
  };

  const rows = typed ? res || [] : brands || [];
  const pick = (r) => r && go(`/b/${r.slug}`);
  const onKey = (e) => {
    if (!open || !rows.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((h) => Math.min(rows.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => Math.max(-1, h - 1));
    } else if (e.key === 'Escape') setOpen(false);
  };
  useEffect(() => {
    if (hi >= 0) document.getElementById(`${listId}-${hi}`)?.scrollIntoView({ block: 'nearest' });
  }, [hi, listId]);

  return (
    <div ref={box} className={cn('relative', className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (hi >= 0) pick(rows[hi]);
          else if (typed && res?.[0]) pick(res[0]);
          else openList();
        }}
        className={cn('flex items-center gap-2 rounded-full p-1.5 pl-5', dark ? 'bg-white shadow-[0_18px_40px_-16px_rgba(5,20,90,0.5)]' : 'bg-white shadow-card ring-1 ring-ink-200')}
      >
        <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
        <input
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            openList();
          }}
          onFocus={openList}
          onClick={openList}
          onKeyDown={onKey}
          placeholder={placeholder}
          aria-label="Search your business"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={hi >= 0 ? `${listId}-${hi}` : undefined}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-ink-900 placeholder-ink-400 focus:outline-none"
        />
        <button className="btn-primary shrink-0 !px-5 !py-3 text-sm">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Searching" /> : <>Find it <ArrowRight className="h-4 w-4" aria-hidden="true" /></>}
        </button>
      </form>
      {open && (typed ? res : brands) && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-3xl bg-white text-left text-ink-900 shadow-float ring-1 ring-ink-200">
          <p className="flex items-center gap-1.5 border-b border-ink-100 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
            {typed ? <><Search className="h-3.5 w-3.5" aria-hidden="true" /> {rows.length ? 'Best matches' : 'No match yet'}</> : <><Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> Top {rows.length} brands advertising in Bangladesh</>}
          </p>
          <ul id={listId} role="listbox" className="max-h-[360px] overflow-y-auto overscroll-contain">
            {rows.map((r, k) => (
              <li key={r.slug} id={`${listId}-${k}`} role="option" aria-selected={hi === k}>
                <button type="button" onMouseEnter={() => setHi(k)} onClick={() => pick(r)} className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left transition', hi === k ? 'bg-brand-50' : 'hover:bg-brand-50')}>
                  {typed ? (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Store className="h-5 w-5" aria-hidden="true" /></span>
                  ) : (
                    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-extrabold tabular-nums', k < 3 ? 'bg-amber-100 text-amber-700' : 'bg-ink-100 text-ink-500')}>#{k + 1}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold"><Mark text={r.name} q={typed ? q : ''} /></span>
                    <span className="flex items-center gap-1 truncate text-xs text-ink-500"><MapPin className="h-3 w-3 shrink-0" aria-hidden="true" /> {r.category} · {r.place}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs font-semibold text-brand-600">
                    {num(r.ads)} ads
                    {r.followers > 0 && <span className="block font-normal text-ink-400">{compact(r.followers)} followers</span>}
                  </span>
                </button>
              </li>
            ))}
            {typed && !rows.length && !busy && (
              <li className="px-5 py-4 text-sm text-ink-500">No business found with that name yet. Try the name of your Facebook Page as it is written there.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The typed part in bold, found spelling-blind (case and spaces ignored). */
function Mark({ text, q }) {
  const flat = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const want = flat(q);
  if (!want) return text;
  // map each letter of the flat name back to its place in the real name
  const at = [];
  for (let i = 0; i < text.length; i++) if (flat(text[i])) at.push(i);
  const hay = at.map((i) => text[i].toLowerCase()).join('');
  const k = hay.indexOf(want);
  if (k < 0) return text;
  const a = at[k];
  const b = at[k + want.length - 1] + 1;
  return <>{text.slice(0, a)}<b className="text-brand-700">{text.slice(a, b)}</b>{text.slice(b)}</>;
}
