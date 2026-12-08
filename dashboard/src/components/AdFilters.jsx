import { useState } from 'react';
import { ArrowDownWideNarrow, CalendarRange, Check, ChevronDown, Image, Languages, MonitorSmartphone, Radio, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * The Ad Library's own filters and sort. They go into the Ad Library link (server: util.js adLibraryUrl),
 * so the search opens with them already applied — the same as choosing them on facebook.com.
 */
export const EMPTY_FILTERS = { status: 'active', media: 'all', platforms: [], languages: [], from: '', to: '', exact: false, sort: '' };

const STATUS = [['active', 'Active ads'], ['inactive', 'Inactive ads'], ['all', 'All ads']];
const MEDIA = [['all', 'All media'], ['image', 'Images'], ['video', 'Videos'], ['meme', 'Memes'], ['none', 'Text only']];
const PLATFORMS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['messenger', 'Messenger'], ['audience_network', 'Audience Network'], ['threads', 'Threads']];
const SORTS = [['', 'Default'], ['impressions', 'Most seen'], ['impressions_asc', 'Least seen'], ['recent', 'Newest']];
export const LANGUAGES = [
  ['bn', 'Bengali'], ['en', 'English'], ['hi', 'Hindi'], ['ur', 'Urdu'], ['ar', 'Arabic'], ['es', 'Spanish'], ['fr', 'French'],
  ['de', 'German'], ['pt', 'Portuguese'], ['id', 'Indonesian'], ['ms', 'Malay'], ['tr', 'Turkish'], ['ru', 'Russian'],
  ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['th', 'Thai'], ['vi', 'Vietnamese'], ['it', 'Italian'], ['nl', 'Dutch'],
];

/** How many filters differ from the Ad Library's defaults. */
export const filterCount = (f) =>
  (f.status && f.status !== 'active' ? 1 : 0) + (f.media && f.media !== 'all' ? 1 : 0) + (f.platforms?.length ? 1 : 0) +
  (f.languages?.length ? 1 : 0) + (f.from || f.to ? 1 : 0) + (f.exact ? 1 : 0) + (f.sort ? 1 : 0);

/** A short line for a search card: "Videos · Instagram · Bengali · Most recent". */
export function filterSummary(f) {
  if (!f) return '';
  const name = (list, k) => list.find((x) => x[0] === k)?.[1] || k;
  const out = [];
  if (f.status && f.status !== 'active') out.push(name(STATUS, f.status));
  if (f.media && f.media !== 'all') out.push(name(MEDIA, f.media));
  if (f.platforms?.length) out.push(f.platforms.map((p) => name(PLATFORMS, p)).join('+'));
  if (f.languages?.length) out.push(f.languages.map((l) => name(LANGUAGES, l)).join('+'));
  if (f.from || f.to) out.push(`started ${f.from || '…'} – ${f.to || 'now'}`);
  if (f.exact) out.push('exact phrase');
  if (f.sort) out.push(name(SORTS, f.sort));
  return out.join(' · ');
}

function Pills({ options, value, onChange, multi, label }) {
  const on = (k) => (multi ? value.includes(k) : value === k);
  const click = (k) => (multi ? onChange(on(k) ? value.filter((x) => x !== k) : [...value, k]) : onChange(k));
  return (
    <div className="flex flex-wrap gap-1.5" role={multi ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map(([k, text]) => (
        <button
          key={k || 'default'}
          type="button"
          role={multi ? undefined : 'radio'}
          aria-checked={multi ? undefined : on(k)}
          aria-pressed={multi ? on(k) : undefined}
          onClick={() => click(k)}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold ring-1 ring-inset transition',
            on(k)
              ? 'bg-indigo-50 text-indigo-700 ring-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/40'
              : 'bg-white text-slate-600 ring-slate-200 hover:ring-indigo-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
          )}
        >
          {on(k) && <Check className="h-3 w-3" aria-hidden="true" />}
          {text}
        </button>
      ))}
    </div>
  );
}

/** A group in the open panel: a small icon and a one- or two-word name. */
function Group({ icon: Icon, label, htmlFor, children }) {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div>
      <Tag htmlFor={htmlFor} className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
      </Tag>
      {children}
    </div>
  );
}

export default function AdFilters({ value, onChange, bare = false }) {
  const count = filterCount(value);
  const [open, setOpen] = useState(false);
  const set = (k) => (v) => onChange({ ...value, [k]: v });
  const today = new Date().toISOString().slice(0, 10);
  const summary = filterSummary(value);

  return (
    <div className={bare ? '' : cn('rounded-2xl ring-1 ring-inset transition', open ? 'bg-white ring-indigo-200 dark:bg-white/[0.03] dark:ring-indigo-500/30' : 'ring-slate-200/80 hover:ring-indigo-200 dark:ring-white/10')}>
      {!bare && <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
        <span className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-sm dark:from-slate-500 dark:to-slate-700">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200">Filters</span>
        {count > 0 ? (
          <>
            <span className="rounded-full bg-indigo-600 px-1.5 py-px text-[10.5px] font-bold tabular-nums text-white">{count}</span>
            <span className="min-w-0 truncate text-xs text-slate-500">{summary}</span>
          </>
        ) : (
          <span className="truncate text-xs text-slate-400">Active ads · all media</span>
        )}
        <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} aria-hidden="true" />
      </button>}

      {(open || bare) && (
        <div className={cn('space-y-5', !bare && 'border-t border-slate-100 px-3 pb-3 pt-4 dark:border-white/10 sm:px-4')}>
          <div className="grid gap-5 md:grid-cols-2">
            <Group icon={Radio} label="Status">
              <Pills label="Active status" options={STATUS} value={value.status} onChange={set('status')} />
            </Group>
            <Group icon={Image} label="Media">
              <Pills label="Media type" options={MEDIA} value={value.media} onChange={set('media')} />
            </Group>
            <Group icon={MonitorSmartphone} label="Platforms">
              <Pills label="Platforms" multi options={PLATFORMS} value={value.platforms} onChange={set('platforms')} />
            </Group>
            <Group icon={ArrowDownWideNarrow} label="Sort">
              <Pills label="Sort by" options={SORTS} value={value.sort} onChange={set('sort')} />
            </Group>
            <Group icon={Languages} label="Language" htmlFor="adlang">
              <div className="flex flex-wrap items-center gap-1.5">
                {value.languages.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => set('languages')(value.languages.filter((x) => x !== l))}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-200"
                    aria-label={`Remove ${l}`}
                  >
                    {LANGUAGES.find((x) => x[0] === l)?.[1] || l} <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
                <select
                  id="adlang"
                  className="h-8 rounded-full border-0 bg-white py-0 pl-3 pr-8 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-indigo-400 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10"
                  value=""
                  onChange={(e) => e.target.value && set('languages')([...value.languages, e.target.value])}
                >
                  <option value="">{value.languages.length ? '+ Add' : 'All languages'}</option>
                  {LANGUAGES.filter(([k]) => !value.languages.includes(k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                </select>
              </div>
            </Group>
            <Group icon={CalendarRange} label="Started">
              <div className="flex items-center gap-2">
                <input type="date" aria-label="Started from" className="h-8 min-w-0 flex-1 rounded-full border-0 bg-white px-3 text-xs ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-indigo-400 dark:bg-white/5 dark:ring-white/10" max={value.to || today} value={value.from} onChange={(e) => set('from')(e.target.value)} />
                <span className="text-xs text-slate-400">→</span>
                <input type="date" aria-label="Started until" className="h-8 min-w-0 flex-1 rounded-full border-0 bg-white px-3 text-xs ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-indigo-400 dark:bg-white/5 dark:ring-white/10" min={value.from || undefined} max={today} value={value.to} onChange={(e) => set('to')(e.target.value)} />
              </div>
            </Group>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/10">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-slate-700 dark:text-slate-200" title="Only ads with the words in this order">
              <input type="checkbox" className="peer sr-only" checked={value.exact} onChange={(e) => set('exact')(e.target.checked)} />
              <span className="relative h-5 w-9 rounded-full bg-slate-200 transition after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition peer-checked:bg-indigo-600 peer-checked:after:translate-x-4 peer-focus-visible:ring-4 peer-focus-visible:ring-indigo-500/20 dark:bg-white/15" />
              Exact phrase
            </label>
            <button type="button" disabled={!count} onClick={() => onChange(EMPTY_FILTERS)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
