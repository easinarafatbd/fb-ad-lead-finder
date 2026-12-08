// Google Ads plugin — Leads: every advertiser the account's searches found, with filters (in the address bar, like
// the FB Leads page), sorting, pages and CSV export.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowDownWideNarrow, Check, ChevronDown, Download, Globe, Phone, PhoneOff, Radio, RotateCcw, Search, Sheet, SlidersHorizontal, Users, X } from 'lucide-react';
import { api, download, qs } from '../../lib/api';
import { cn, formatNumber } from '../../lib/utils';
import { Button, PageHeader, Skeleton } from '../../components/ui';
import { AdvertiserTable, Pager, regionName } from './shared';

const EMPTY = { q: '', region: '', website: '', contact: '', active: '', format: '', found: '', from: '', to: '', project: '', search: '', sort: 'ads', dir: '', page: '1' };
const SORTS = [
  ['ads:', 'Most ads'],
  ['ads:asc', 'Fewest ads'],
  ['recent:', 'Latest ad'],
  ['first:asc', 'Advertising longest'],
  ['added:', 'Newest found'],
  ['added:asc', 'Oldest found'],
  ['name:', 'Name A–Z'],
  ['name:desc', 'Name Z–A'],
];
const CHIPS = [
  ['website', 'Website', Globe, 'website'],
  ['contact', 'Contact', Phone, 'contact'],
  ['active', 'Advertising now', Radio, 'active'],
];
const CHIP_ON = 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-100';
const FOUND = [['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']];
const FORMATS = [['video', 'Has video ads'], ['image', 'Has image ads'], ['text', 'Has text ads']];

export default function GaLeads() {
  const [params, setParams] = useSearchParams();
  const f = useMemo(() => Object.fromEntries(Object.entries(EMPTY).map(([k, v]) => [k, params.get(k) ?? v])), [params]);
  const [data, setData] = useState(null);
  const [projects, setProjects] = useState([]);
  const [more, setMore] = useState(() => !!(f.region || f.format || f.found || f.from || f.to || f.project));
  const [qText, setQText] = useState(f.q);
  const qTimer = useRef();

  const query = useMemo(() => qs(Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== '' && !(k === 'page' && v === '1')))), [f]);
  const load = useCallback(() => api(`/google-ads/leads?${query}`).then(setData, (e) => toast.error(e.message)), [query]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api('/google-ads/projects').then((d) => setProjects(d.projects), () => {});
  }, []);

  const setFilters = (changes) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries({ page: '', ...changes })) {
          if (v === '' || v == null || v === EMPTY[k]) n.delete(k);
          else n.set(k, v);
        }
        return n;
      },
      { replace: true },
    );
  const onSearch = (v) => {
    setQText(v);
    clearTimeout(qTimer.current);
    qTimer.current = setTimeout(() => setFilters({ q: v.trim() }), 300);
  };
  const toggleChip = (k) => setFilters({ [k]: f[k] === 'yes' ? '' : 'yes' });
  const projectName = projects.find((p) => p.id === f.project)?.name;
  const active = [
    f.q && ['q', `“${f.q}”`],
    f.website && ['website', f.website === 'yes' ? 'Has website' : 'No website'],
    f.contact && ['contact', f.contact === 'yes' ? 'Has contact' : 'No contact'],
    f.active && ['active', f.active === 'yes' ? 'Advertising now' : 'Not advertising now'],
    f.region && ['region', `Region: ${regionName(f.region)}`],
    f.format && ['format', FORMATS.find(([v]) => v === f.format)?.[1] || f.format],
    f.found && ['found', `Found: ${FOUND.find(([v]) => v === f.found)?.[1] || f.found}`],
    f.from && ['from', `Found from ${f.from}`],
    f.to && ['to', `Found until ${f.to}`],
    f.project && ['project', `Project: ${projectName || '…'}`],
    f.search && ['search', 'One search'],
  ].filter(Boolean);
  const changed = active.length > 0 || f.sort !== 'ads' || f.dir;
  const resetAll = () => {
    setQText('');
    setParams(new URLSearchParams(), { replace: true });
  };
  const exportCsv = async () => {
    const { page, ...rest } = f;
    try {
      await download(`/google-ads/leads.csv?${qs(Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== '')))}`, `google-ads-leads-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      toast.error(e.message);
    }
  };
  const fc = data?.facets;
  const select = 'input';
  const on = (v) => v && 'border-indigo-300 bg-indigo-50/60 font-semibold text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200';

  return (
    <div>
      <PageHeader
        icon={Users}
        eyebrow="Google Ads"
        title="Leads"
        subtitle="Every advertiser your Google Ads searches found — open a row to see everything collected for it."
        actions={
          <div className="flex gap-2">
            <Link to={`/google-ads/sheet?${qs({ project: f.project, sort: f.sort })}`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"><Sheet className="h-4 w-4" aria-hidden="true" /> Open as sheet</Link>
            <Button onClick={exportCsv} disabled={!data?.total}><Download className="h-4 w-4" aria-hidden="true" /> Export CSV{data?.total ? ` (${formatNumber(data.total)})` : ""}</Button>
          </div>
        }
      />

      <div className="card mb-5 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 p-4 sm:p-5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50/60 pl-11 pr-4 text-sm text-slate-900 transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
              placeholder="Search name, website, phone, email, keyword…"
              aria-label="Search leads"
              value={qText}
              onChange={(e) => onSearch(e.target.value)}
            />
          </div>
          <label className="relative flex items-center">
            <ArrowDownWideNarrow className="pointer-events-none absolute left-3.5 h-4 w-4 text-indigo-500" aria-hidden="true" />
            <span className="sr-only">Sort</span>
            <select
              className="h-11 cursor-pointer appearance-none rounded-full border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              value={`${f.sort}:${f.dir}`}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(':');
                setFilters({ sort, dir });
              }}
            >
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          </label>
          <button
            type="button"
            onClick={() => setMore((o) => !o)}
            aria-expanded={more}
            className={cn('inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition', more ? 'bg-indigo-600 text-white shadow-glow' : 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/20')}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters
            <ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetAll}
            disabled={!changed}
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:bg-rose-500/10"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
          </button>
        </div>

        {/* has */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3 dark:border-white/[0.06] dark:bg-white/[0.02] sm:px-5">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Has</span>
          {CHIPS.map(([k, label, Icon, fk]) => {
            const isOn = f[k] === 'yes';
            return (
              <button
                key={k}
                type="button"
                onClick={() => toggleChip(k)}
                aria-pressed={isOn}
                className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border pl-3 pr-1.5 text-sm font-semibold transition', isOn ? CHIP_ON : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300')}
              >
                {isOn ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                {label}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums text-slate-500 dark:bg-white/10 dark:text-slate-400">{fc ? formatNumber(fc[fk]) : '…'}</span>
              </button>
            );
          })}
          <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button
            type="button"
            onClick={() => setFilters({ contact: f.contact === 'no' ? '' : 'no' })}
            aria-pressed={f.contact === 'no'}
            className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border pl-3 pr-1.5 text-sm font-semibold transition', f.contact === 'no' ? 'border-slate-400 bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-white' : 'border-dashed border-slate-300 bg-white/60 text-slate-500 hover:border-slate-400 dark:border-white/15 dark:bg-transparent')}
          >
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" /> No contact
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums text-slate-500 dark:bg-white/10 dark:text-slate-400">{fc ? formatNumber(fc.noContact) : '…'}</span>
          </button>
        </div>

        {/* region, date, format, project */}
        {more && (
          <div className="grid gap-2.5 border-t border-slate-100 px-4 py-4 dark:border-white/[0.06] sm:grid-cols-2 sm:px-5 lg:grid-cols-3 xl:grid-cols-6">
            <select className={cn(select, on(f.region))} aria-label="Region" value={f.region} onChange={(e) => setFilters({ region: e.target.value })}>
              <option value="">Any region</option>
              {(fc?.regions || []).map(([cc, n]) => <option key={cc} value={cc}>{regionName(cc)} ({formatNumber(n)})</option>)}
            </select>
            <select className={cn(select, on(f.website))} aria-label="Website" value={f.website} onChange={(e) => setFilters({ website: e.target.value })}>
              <option value="">Website: any</option>
              <option value="yes">Has a website</option>
              <option value="no">No website</option>
            </select>
            <select className={cn(select, on(f.format))} aria-label="Ad format" value={f.format} onChange={(e) => setFilters({ format: e.target.value })}>
              <option value="">Any ad format</option>
              {FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className={cn(select, on(f.found))} aria-label="Found" value={f.found} onChange={(e) => setFilters({ found: e.target.value, from: '', to: '' })}>
              <option value="">Found: any time</option>
              {FOUND.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <div className="flex items-center gap-1.5">
              <label className="sr-only" htmlFor="ga-from">Found from</label>
              <input id="ga-from" type="date" className={cn(select, 'px-2', on(f.from))} value={f.from} max={f.to || undefined} onChange={(e) => setFilters({ from: e.target.value, found: '' })} title="Found from" />
              <span className="text-slate-400">–</span>
              <label className="sr-only" htmlFor="ga-to">Found until</label>
              <input id="ga-to" type="date" className={cn(select, 'px-2', on(f.to))} value={f.to} min={f.from || undefined} onChange={(e) => setFilters({ to: e.target.value, found: '' })} title="Found until" />
            </div>
            <select className={cn(select, on(f.project))} aria-label="Project" value={f.project} onChange={(e) => setFilters({ project: e.target.value })}>
              <option value="">Any project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}

        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm dark:border-white/[0.06] sm:px-5">
            <span className="text-xs font-semibold text-slate-500">Active:</span>
            {active.map(([key, label]) => (
              <button key={key} type="button" onClick={() => (key === 'q' ? (setQText(''), setFilters({ q: '' })) : setFilters({ [key]: '' }))} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200">
                {label} <X className="h-3 w-3" aria-label="Remove" />
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="card min-w-0 p-5" aria-labelledby="ga-leads-h">
        <h2 id="ga-leads-h" className="mb-3 font-display text-lg font-bold">
          {data ? `${formatNumber(data.total)} ${data.total === 1 ? 'advertiser' : 'advertisers'}` : 'Advertisers'}
          {data && data.total !== data.all && <span className="ml-2 text-sm font-semibold text-slate-400">of {formatNumber(data.all)}</span>}
        </h2>
        {!data ? (
          <Skeleton className="h-64" />
        ) : !data.rows.length ? (
          <p className="py-12 text-center text-sm text-slate-500">{data.all === 0 ? 'No leads yet — start a search on the Google Ads dashboard.' : 'Nothing matches these filters.'}</p>
        ) : (
          <AdvertiserTable rows={data.rows} />
        )}
        {data && <Pager page={data.page} pages={data.pages} onPage={(p) => setFilters({ page: String(p) })} />}
      </section>
    </div>
  );
}
