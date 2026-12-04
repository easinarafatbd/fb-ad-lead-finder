// Google Ads Leads (plugin): search Google's public ad library by keyword → Bangladeshi advertisers, their ads and
// the contacts on their websites. The search runs on the server (server/src/googleAds.js); this page follows it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, ExternalLink, Globe, Mail, MessageCircle, Phone, Play, Radio, Search, Square, Users, X } from 'lucide-react';
import { api, download, qs } from '../lib/api';
import { cn, formatNumber, safeUrl, timeAgo } from '../lib/utils';
import { Badge, Button, KpiCard, PageHeader, Skeleton } from '../components/ui';

const STATE = {
  queued: ['Waiting', 'amber'],
  running: ['Running', 'indigo'],
  done: ['Done', 'emerald'],
  stopped: ['Stopped', 'slate'],
  failed: ['Stopped by Google', 'rose'],
};
const FILTERS = [
  ['all', 'All'],
  ['active', 'Advertising now'],
  ['contact', 'With contacts'],
  ['website', 'With website'],
];
const SORTS = [
  ['ads', 'Most ads'],
  ['recent', 'Latest ad'],
  ['added', 'Newest found'],
  ['name', 'Name'],
];
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function NewSearch({ info, onStarted }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const keywords = [...new Set(text.split(/[\n,]+/).map((k) => k.trim().toLowerCase()).filter((k) => k.length >= 2))];
  const over = keywords.length > (info?.maxKeywords || 100);
  const start = async () => {
    setBusy(true);
    try {
      await api('/google-ads/searches', { method: 'POST', body: { keywords } });
      setText('');
      toast.success(`Search started — ${keywords.length} keyword${keywords.length > 1 ? 's' : ''}`, { description: 'It runs on the server. You can close this page.' });
      onStarted();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-5" aria-labelledby="gs-new">
      <h2 id="gs-new" className="font-display text-lg font-bold">New search</h2>
      <p className="mt-1 text-sm text-slate-500">
        Type what businesses would advertise — a product, a service, a city. One keyword per line. Each keyword finds up to 10 Bangladeshi advertisers.
      </p>
      <label htmlFor="gs-keywords" className="label mt-4">Keywords</label>
      <textarea
        id="gs-keywords"
        rows={5}
        className="input min-h-[120px] py-2.5 font-mono text-sm"
        placeholder={'real estate\nskin care\nstudy abroad'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="gs-help"
      />
      <div id="gs-help" className={cn('mt-1.5 text-xs', over ? 'text-rose-600' : 'text-slate-500')}>
        {keywords.length} keyword{keywords.length === 1 ? '' : 's'}{over ? ` — at most ${info.maxKeywords}` : keywords.length ? ` · about ${Math.max(1, Math.round((keywords.length * 15) / 60))} min` : ''}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">Ready lists:</span>
        {(info?.packs || []).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setText((t) => [...new Set([...t.split('\n').filter((x) => x.trim()), ...p.keywords])].join('\n'))}
            className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-indigo-500/15"
          >
            + {p.name}
          </button>
        ))}
        {text && (
          <button type="button" onClick={() => setText('')} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 hover:text-rose-600">
            <X className="h-3 w-3" aria-hidden="true" /> Clear
          </button>
        )}
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" loading={busy} disabled={!keywords.length || over} onClick={start}>
          <Play className="h-4 w-4" aria-hidden="true" /> Start search
        </Button>
      </div>
    </section>
  );
}

function SearchRow({ s, selected, onSelect, onStop }) {
  const [label, tone] = STATE[s.state] || [s.state, 'slate'];
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const live = s.state === 'running' || s.state === 'queued';
  return (
    <li>
      <div className={cn('rounded-xl border p-3 transition', selected ? 'border-indigo-300 bg-indigo-50/60 dark:border-indigo-500/40 dark:bg-indigo-500/10' : 'border-slate-200 dark:border-white/10')}>
        <div className="flex items-start gap-2">
          <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left" aria-pressed={selected} title="Show only the leads of this search">
            <span className="block truncate text-sm font-semibold">{s.name}</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              {formatNumber(s.found)} new leads · {s.done}/{s.total} keywords · {timeAgo(s.createdAt)}
            </span>
          </button>
          <Badge tone={tone} dot={s.state === 'running' ? 'pulse' : undefined}>{label}</Badge>
          {live && (
            <button type="button" onClick={onStop} className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" aria-label={`Stop ${s.name}`} title="Stop">
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </button>
          )}
        </div>
        {live && (
          <div className="mt-2">
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Keywords searched">
              <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-700" style={{ width: `${Math.max(3, pct)}%` }} />
            </div>
            {s.step && <p className="mt-1 truncate text-[11px] text-slate-500">{s.step}</p>}
          </div>
        )}
        {s.error && <p className="mt-1.5 text-xs text-rose-600">{s.error}</p>}
      </div>
    </li>
  );
}

function Contacts({ r }) {
  const items = [
    ...r.phones.map((p) => ({ k: `p${p}`, icon: Phone, text: p, href: `tel:${p}` })),
    ...r.whatsapp.map((w) => ({ k: `w${w}`, icon: MessageCircle, text: `WhatsApp ${w}`, href: `https://wa.me/${w}` })),
    ...r.emails.map((m) => ({ k: `m${m}`, icon: Mail, text: m, href: `mailto:${m}` })),
    ...r.facebook.map((f) => ({ k: `f${f}`, icon: Users, text: f.replace(/^https?:\/\/(www\.)?facebook\.com\//, 'fb/'), href: safeUrl(f) })),
  ];
  if (!items.length) return <span className="text-xs text-slate-400">{r.websites.length ? 'None on the website' : 'No website found'}</span>;
  return (
    <ul className="space-y-0.5">
      {items.slice(0, 6).map((x) => (
        <li key={x.k} className="flex min-w-0 items-center gap-1.5 text-xs">
          <x.icon className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
          <a href={x.href} target={x.href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="truncate text-slate-700 hover:text-indigo-600 hover:underline dark:text-slate-200">{x.text}</a>
        </li>
      ))}
    </ul>
  );
}

function LeadsTable({ rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-semibold">Advertiser</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Ads</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Advertising</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Website</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Contacts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
          {rows.map((r) => (
            <tr key={r.id} className="align-top hover:bg-slate-50/60 dark:hover:bg-white/[0.03]">
              <td className="px-3 py-3">
                <div className="flex items-start gap-3">
                  {r.samples?.[0]?.img ? (
                    <img src={r.samples[0].img} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-12 w-16 shrink-0 rounded-md border border-slate-200 bg-white object-contain dark:border-white/10" />
                  ) : (
                    <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-400 dark:bg-white/5"><Globe className="h-4 w-4" aria-hidden="true" /></span>
                  )}
                  <div className="min-w-0">
                    <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-indigo-600 dark:text-white" title="Open in Google’s ad library">
                      {r.name} <ExternalLink className="h-3 w-3 opacity-50" aria-hidden="true" />
                    </a>
                    {r.keywords.length > 0 && <p className="mt-0.5 truncate text-[11px] text-slate-400">found by: {r.keywords.slice(0, 3).join(', ')}</p>}
                  </div>
                </div>
              </td>
              <td className="px-3 py-3 tabular-nums">
                <span className="font-semibold">{r.totalAds >= 100 ? '100+' : formatNumber(r.totalAds)}</span>
                <p className="text-[11px] text-slate-400">
                  {[['video', r.formats.video], ['image', r.formats.image], ['text', r.formats.text]].filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(' · ') || '—'}
                </p>
              </td>
              <td className="px-3 py-3">
                {r.active ? <Badge tone="emerald" dot="pulse">Now</Badge> : <Badge tone="slate">Stopped</Badge>}
                <p className="mt-1 text-[11px] text-slate-500">last {day(r.lastShown)}</p>
                <p className="text-[11px] text-slate-400">since {day(r.firstShown)}</p>
              </td>
              <td className="max-w-[200px] px-3 py-3">
                {r.websites.length ? (
                  r.websites.slice(0, 2).map((w) => (
                    <a key={w} href={`https://${w}`} target="_blank" rel="noreferrer" className="block truncate text-xs text-indigo-600 hover:underline dark:text-indigo-300">{w}</a>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
              <td className="max-w-[260px] px-3 py-3"><Contacts r={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function GoogleAds() {
  const [info, setInfo] = useState(null);
  const [leads, setLeads] = useState(null);
  const [f, setF] = useState({ filter: 'all', sort: 'ads', q: '', search: '', page: 1 });
  const [q, setQ] = useState('');
  const timer = useRef();

  const loadInfo = useCallback(() => api('/google-ads').then(setInfo, (e) => toast.error(e.message)), []);
  const loadLeads = useCallback(() => api(`/google-ads/leads?${qs(f)}`).then(setLeads, (e) => toast.error(e.message)), [f]);
  useEffect(() => {
    loadInfo();
  }, [loadInfo]);
  useEffect(() => {
    loadLeads();
  }, [loadLeads]);
  // while a search runs: follow it every 5 s
  const running = info?.searches?.some((s) => s.state === 'running' || s.state === 'queued');
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      loadInfo();
      loadLeads();
    }, 5000);
    return () => clearInterval(t);
  }, [running, loadInfo, loadLeads]);
  // the search box: wait until typing stops
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q, page: 1 })), 350);
    return () => clearTimeout(timer.current);
  }, [q]);

  const stop = async (s) => {
    try {
      await api(`/google-ads/searches/${s.id}`, { method: 'DELETE' });
      toast.message('Search stopped — everything found so far is kept');
      loadInfo();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const exportCsv = async () => {
    try {
      await download(`/google-ads/leads.csv?${qs({ filter: f.filter, sort: f.sort, q: f.q, search: f.search })}`, `google-ads-leads-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const c = info?.counts;
  const chosen = info?.searches?.find((s) => s.id === f.search);
  return (
    <div>
      <PageHeader
        icon={Globe}
        eyebrow="Plugin"
        title="Google Ads Leads"
        subtitle="Bangladeshi businesses advertising on Google — from Google’s public ad library, with the contacts on their websites."
        actions={<Button onClick={exportCsv} disabled={!leads?.total}><Download className="h-4 w-4" aria-hidden="true" /> Export CSV</Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Advertisers" value={c?.leads || 0} icon={Users} sub={`${formatNumber(c?.ads || 0)} ads in all`} />
        <KpiCard label="Advertising now" value={c?.active || 0} icon={Radio} tone="emerald" sub="An ad shown in the last 7 days" share={c?.leads ? (c.active / c.leads) * 100 : 0} />
        <KpiCard label="With a website" value={c?.website || 0} icon={Globe} tone="blue" share={c?.leads ? (c.website / c.leads) * 100 : 0} />
        <KpiCard label="With contacts" value={c?.contact || 0} icon={Phone} tone="amber" sub="Phone, email or WhatsApp" share={c?.leads ? (c.contact / c.leads) * 100 : 0} />
      </div>

      {info?.resting && (
        <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          Google asked us to slow down — the search goes on by itself at {new Date(info.resting).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          {info ? <NewSearch info={info} onStarted={loadInfo} /> : <Skeleton className="h-72" />}
          <section className="card p-5" aria-labelledby="gs-list">
            <h2 id="gs-list" className="font-display text-lg font-bold">Your searches</h2>
            {!info ? (
              <Skeleton className="mt-3 h-24" />
            ) : !info.searches.length ? (
              <p className="mt-2 text-sm text-slate-500">No searches yet. Start one above — try a ready list.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {info.searches.map((s) => (
                  <SearchRow key={s.id} s={s} selected={f.search === s.id} onSelect={() => setF((x) => ({ ...x, search: x.search === s.id ? '' : s.id, page: 1 }))} onStop={() => stop(s)} />
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="card min-w-0 p-5" aria-labelledby="gs-leads">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="gs-leads" className="font-display text-lg font-bold">
              Leads {leads && <span className="text-sm font-semibold text-slate-400">{formatNumber(leads.total)}</span>}
            </h2>
            {chosen && (
              <button type="button" onClick={() => setF((x) => ({ ...x, search: '', page: 1 }))} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
                Search: {chosen.name} <X className="h-3 w-3" aria-label="Show every search" />
              </button>
            )}
            <div className="relative ml-auto w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, website, phone…" aria-label="Find a lead" className="input h-9 pl-9 text-sm" />
            </div>
            <label className="sr-only" htmlFor="gs-sort">Sort</label>
            <select id="gs-sort" className="input h-9 w-auto text-sm" value={f.sort} onChange={(e) => setF((x) => ({ ...x, sort: e.target.value, page: 1 }))}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {FILTERS.map(([v, l]) => (
              <button
                key={v}
                type="button"
                aria-pressed={f.filter === v}
                onClick={() => setF((x) => ({ ...x, filter: v, page: 1 }))}
                className={cn('rounded-full px-3 py-1.5 text-xs font-semibold transition', f.filter === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10')}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="mt-4">
            {!leads ? (
              <Skeleton className="h-64" />
            ) : !leads.rows.length ? (
              <p className="py-12 text-center text-sm text-slate-500">{leads.total === 0 && f.filter === 'all' && !f.q ? 'No leads yet — start a search.' : 'Nothing matches.'}</p>
            ) : (
              <LeadsTable rows={leads.rows} />
            )}
          </div>
          {leads && leads.pages > 1 && (
            <nav className="mt-4 flex items-center justify-end gap-2 text-sm" aria-label="Pages">
              <Button size="sm" disabled={f.page <= 1} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))}>Previous</Button>
              <span className="tabular-nums text-slate-500">{f.page} / {leads.pages}</span>
              <Button size="sm" disabled={f.page >= leads.pages} onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))}>Next</Button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
