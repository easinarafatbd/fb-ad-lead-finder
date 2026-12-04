// A picker you can type into: a button shows the choice; it opens a search box over the list (thousands of items —
// only the first matches are drawn). Keyboard: ↑ ↓ to move, Enter to choose, Esc to close.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn, formatNumber } from '../lib/utils';

const SHOW = 80;
const norm = (s) => String(s || '').toLowerCase();

/**
 * items: [{ value, label, count? }] · value: '' = everything (allLabel) · onChange(value)
 */
export default function SearchPicker({ label, items, value, onChange, allLabel, placeholder, icon: Icon, className, loading }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const chosen = items?.find((x) => x.value === value);

  const matches = useMemo(() => {
    const all = [{ value: '', label: allLabel }, ...(items || [])];
    const n = norm(q.trim());
    if (!n) return all;
    // names that start with the words first, then the ones that only contain them
    const hits = (items || []).filter((x) => norm(x.label).includes(n));
    return hits.sort((a, b) => Number(!norm(a.label).startsWith(n)) - Number(!norm(b.label).startsWith(n)));
  }, [items, q, allLabel]);
  const shown = matches.slice(0, SHOW);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setAt(0);
    setTimeout(() => input.current?.focus(), 0);
    const close = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => setAt(0), [q]);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const pick = (v) => {
    onChange(v);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAt((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAt((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[at]) pick(shown[at].value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={box} className={cn('relative', className)}>
      <span id={`${id}-l`} className="mb-1 block text-xs font-semibold text-slate-500">{label}</span>
      <div className="flex">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${id}-l ${id}-v`}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            'flex h-10 w-full min-w-0 items-center gap-2 border bg-white px-3 text-left text-sm transition hover:border-indigo-300 dark:bg-white/5',
            value ? 'rounded-l-xl border-indigo-300 dark:border-indigo-500/50' : 'rounded-xl border-slate-200 dark:border-white/10',
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
          <span id={`${id}-v`} className={cn('min-w-0 flex-1 truncate', value ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300')}>
            {loading ? 'Loading…' : chosen?.label || (value ? value : allLabel)}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Clear — ${allLabel}`}
            title={allLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-r-xl border border-l-0 border-indigo-300 bg-white text-slate-500 hover:text-rose-600 dark:border-indigo-500/50 dark:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-full min-w-[280px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-dropdown dark:border-white/10 dark:bg-slate-900">
          <div className="relative border-b border-slate-100 p-2 dark:border-white/5">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              ref={input}
              type="search"
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={shown[at] ? `${id}-o${at}` : undefined}
              aria-label={`Search ${label.toLowerCase()}`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder={placeholder}
              className="h-9 w-full rounded-lg bg-slate-50 pl-8 pr-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 dark:bg-white/5"
            />
          </div>
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1">
            {shown.map((x, i) => (
              <li
                key={x.value || '__all'}
                id={`${id}-o${i}`}
                data-i={i}
                role="option"
                aria-selected={x.value === value}
                onMouseEnter={() => setAt(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(x.value)}
                className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm', i === at && 'bg-indigo-50 dark:bg-indigo-500/15', !x.value && 'font-semibold')}
              >
                <Check className={cn('h-3.5 w-3.5 shrink-0 text-indigo-600', x.value === value ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{x.label}</span>
                {x.count != null && <span className="shrink-0 text-xs tabular-nums text-slate-400">{formatNumber(x.count)}</span>}
              </li>
            ))}
            {!shown.length && <li className="px-3 py-6 text-center text-sm text-slate-500">Nothing matches “{q}”</li>}
          </ul>
          {matches.length > SHOW && <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400 dark:border-white/5">{formatNumber(matches.length - SHOW)} more — type to narrow it down</p>}
        </div>
      )}
    </div>
  );
}
