import { useEffect, useMemo, useRef, useState } from 'react';
import { getCountries } from 'libphonenumber-js';
import { Check, ChevronDown, Globe2, Search } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { cn, formatNumber } from '../lib/utils';

const names = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    return null;
  }
})();

// short names people search by; Intl gives the long official ones for these
const SHORT = { AE: 'UAE', GB: 'United Kingdom', US: 'United States' };
// other names a country is searched by (typing "ksa" or "emirates" finds it)
const ALIASES = { SA: 'ksa saudi', AE: 'emirates dubai abu dhabi', GB: 'uk england britain', US: 'usa america', BD: 'bd' };

export const countryName = (code) => {
  if (!code) return '';
  if (code === 'ALL') return 'All countries';
  return SHORT[code] || names?.of(code) || code;
};

/** The countries Facebook ads run in, by name (codes that are not real countries are left out). */
export const ALL_COUNTRIES = getCountries()
  .filter((c) => !['AC', 'TA'].includes(c))
  .map((code) => ({ code, name: countryName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name));

// shown first, in this order
export const POPULAR = ['BD', 'SA', 'AE', 'QA', 'KW', 'OM', 'IN', 'PK', 'US', 'GB', 'CA', 'AU', 'MY', 'SG'];

/** A flag picture (Windows shows no flag emoji), or a globe for "all countries". */
export function CountryFlag({ code, className }) {
  if (!code || code === 'ALL' || !/^[A-Z]{2}$/.test(code)) return <Globe2 className={cn('h-4 w-4 shrink-0 text-slate-400', className)} aria-hidden="true" />;
  return <span className={cn('fi shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]', `fi-${code.toLowerCase()}`, className)} aria-hidden="true" />;
}

const match = (c, q) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q || (ALIASES[c.code] || '').includes(q);

/**
 * A country select with a search box and flags.
 * options: the codes to offer (default: every country, the popular ones first); counts: { code: n } shown on the right;
 * allOption: [value, label] for an "everything" row at the top (e.g. ['ALL', 'All countries']).
 */
export default function CountryPicker({ id, value, onChange, options, counts, allOption, className, buttonClassName, placeholder = 'Choose a country' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const input = useRef(null);
  const listRef = useRef(null);

  // the rows: [ { code, name, group } ]
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    const base = options
      ? options.map((code) => ({ code, name: countryName(code) })).sort((a, b) => (counts ? (counts[b.code] || 0) - (counts[a.code] || 0) : 0) || a.name.localeCompare(b.name))
      : ALL_COUNTRIES;
    const out = [];
    if (allOption && (!query || allOption[1].toLowerCase().includes(query))) out.push({ code: allOption[0], name: allOption[1], all: true });
    if (!options && !query) {
      POPULAR.forEach((code) => out.push({ code, name: countryName(code), group: 'Popular' }));
      base.forEach((c) => out.push({ ...c, group: 'All countries' }));
    } else base.filter((c) => match(c, query)).forEach((c) => out.push(c));
    return out;
  }, [q, options, counts, allOption]);

  const current = value ? (allOption && value === allOption[0] ? { code: value, name: allOption[1] } : { code: value, name: countryName(value) }) : null;

  useEffect(() => {
    if (!open) return;
    setQ('');
    const i = rows.findIndex((r) => r.code === value);
    setActive(Math.max(0, i));
    setTimeout(() => input.current?.focus(), 0);
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (code) => {
    onChange(code);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (rows[active]) pick(rows[active].code);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={box} className={cn('relative', className)}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn('input flex items-center gap-2.5 text-left', buttonClassName)}
      >
        {current ? <CountryFlag code={current.code} /> : <Globe2 className="h-4 w-4 text-slate-400" aria-hidden="true" />}
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-slate-400')}>{current?.name || placeholder}</span>
        {counts && current && counts[current.code] != null && <span className="text-xs tabular-nums text-slate-400">{formatNumber(counts[current.code])}</span>}
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 min-w-[240px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-white/10 dark:bg-slate-900">
          <div className="relative border-b border-slate-100 p-2 dark:border-white/10">
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" style={{ left: 18 }} aria-hidden="true" />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder="Search country…"
              aria-label="Search country"
              aria-controls={`${id || 'country'}-list`}
              aria-activedescendant={rows[active] ? `${id || 'country'}-opt-${active}` : undefined}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:focus:ring-indigo-500/20"
            />
          </div>
          <ul ref={listRef} id={`${id || 'country'}-list`} role="listbox" className="max-h-72 overflow-auto py-1">
            {rows.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">No country matches "{q}"</li>}
            {rows.map((r, i) => (
              <li key={`${r.group || ''}${r.code}`} role="presentation">
                {r.group && (i === 0 || rows[i - 1].group !== r.group) && (
                  <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{r.group}</p>
                )}
                <button
                  type="button"
                  role="option"
                  id={`${id || 'country'}-opt-${i}`}
                  data-i={i}
                  aria-selected={r.code === value}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(r.code)}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors',
                    i === active ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-100' : 'text-slate-700 dark:text-slate-200',
                  )}
                >
                  <CountryFlag code={r.all ? 'ALL' : r.code} />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  {counts && !r.all && counts[r.code] != null && <span className="text-xs tabular-nums text-slate-400">{formatNumber(counts[r.code])}</span>}
                  {r.code === value && <Check className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
