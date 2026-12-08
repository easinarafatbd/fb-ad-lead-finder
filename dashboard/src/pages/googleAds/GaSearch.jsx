// Google Ads plugin — Search: start a search with keywords and/or websites, follow it, and see what each line found.
//   keyword  → the Bangladeshi advertisers Google suggests for it, and the websites it suggests
//   website  → everyone whose ads lead to that site (brand, agency, shop), Google's ad count and brand name,
//              and the phone / email / WhatsApp / social pages on the site itself
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, ChevronDown, Clock, ExternalLink, FolderOpen, Globe, Hash, Loader2, Play, Plus, Search, Square, X, XCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { cn, formatNumber, timeAgo } from '../../lib/utils';
import { Badge, Button, PageHeader, Skeleton } from '../../components/ui';
import { AdvertiserTable, Contacts, STATE, day, isLive, stopSearch, usePoll } from './shared';

// the same rule as the server (googleAds.js isDomain / normDomain)
const normDomain = (s) => String(s || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0].replace(/\.$/, '');
const isDomain = (s) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(normDomain(s)) && !/\s/.test(String(s).trim());
const lines = (t) => t.split(/[\n,]+/).map((x) => x.trim()).filter((x) => x.length >= 2);
const tl = 'https://adstransparency.google.com';

function NewSearch({ onStarted }) {
  const [params] = useSearchParams();
  const [info, setInfo] = useState(null);
  const [projects, setProjects] = useState([]);
  const [kw, setKw] = useState('');
  const [sites, setSites] = useState(params.get('site') || '');
  const [project, setProject] = useState(params.get('project') || '');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/google-ads').then(setInfo, (e) => toast.error(e.message));
    api('/google-ads/projects').then((d) => setProjects(d.projects), () => {});
  }, []);

  // what will be searched: keyword lines (one that looks like a website is searched as a website) + website lines
  const items = useMemo(() => {
    const seen = new Set();
    const out = [];
    const add = (q, type) => {
      const v = type === 'site' ? normDomain(q) : q.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(`${type}:${v}`)) return;
      seen.add(`${type}:${v}`);
      out.push({ q: v, type });
    };
    for (const l of lines(kw)) add(l, isDomain(l) ? 'site' : 'keyword');
    for (const l of lines(sites)) if (isDomain(l)) add(l, 'site');
    return out;
  }, [kw, sites]);
  const badSites = lines(sites).filter((l) => !isDomain(l));
  const nKw = items.filter((x) => x.type === 'keyword').length;
  const nSite = items.length - nKw;
  const max = info?.maxKeywords || 100;
  const minutes = Math.max(1, Math.round((nKw * 15 + nSite * 60) / 60));

  const start = async () => {
    setBusy(true);
    try {
      const s = await api('/google-ads/searches', { method: 'POST', body: { items, ...(project === 'new' ? { projectName: newName } : project ? { projectId: project } : {}) } });
      setKw('');
      setSites('');
      toast.success('Search started', { description: 'It runs on the server — you can close this page.' });
      onStarted(s.id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const box = 'input min-h-[150px] py-2.5 font-mono text-sm';
  return (
    <section className="card overflow-hidden" aria-labelledby="gs-new">
      <div className="border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
        <h2 id="gs-new" className="font-display text-lg font-bold">New search</h2>
        <p className="mt-0.5 text-sm text-slate-500">Keywords, websites, or both — one per line. Everything runs on the server, one search at a time.</p>
      </div>
      <div className="grid gap-5 p-5 lg:grid-cols-2">
        <div>
          <label htmlFor="gs-kw" className="label flex items-center gap-1.5"><Hash className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" /> Keywords</label>
          <textarea id="gs-kw" rows={6} className={box} placeholder={'real estate\nskin care\nstudy abroad'} value={kw} onChange={(e) => setKw(e.target.value)} aria-describedby="gs-kw-help" />
          <p id="gs-kw-help" className="mt-1.5 text-xs text-slate-500">Up to 10 Bangladeshi advertisers per keyword, with their websites and contacts.</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500">Ready lists:</span>
            {(info?.packs || []).map((p) => (
              <button key={p.id} type="button" onClick={() => setKw((t) => [...new Set([...lines(t), ...p.keywords])].join('\n'))} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-indigo-500/15">
                + {p.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="gs-sites" className="label flex items-center gap-1.5"><Globe className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" /> Websites</label>
          <textarea id="gs-sites" rows={6} className={box} placeholder={'foodie.com.bd\nhttps://www.example.com/shop'} value={sites} onChange={(e) => setSites(e.target.value)} aria-describedby="gs-sites-help" />
          <p id="gs-sites-help" className={cn('mt-1.5 text-xs', badSites.length ? 'text-rose-600' : 'text-slate-500')}>
            {badSites.length ? `Not a website: ${badSites.slice(0, 3).join(', ')}` : 'Who runs Google ads to this site, how many, since when — and the site’s phone, email and social pages. A full link works too.'}
          </p>
        </div>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-5 py-3 dark:border-white/[0.06]" aria-label="Will be searched">
          {items.slice(0, 40).map((x) => (
            <span key={`${x.type}${x.q}`} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', x.type === 'site' ? 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200' : 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200')}>
              {x.type === 'site' ? <Globe className="h-3 w-3" aria-hidden="true" /> : <Hash className="h-3 w-3" aria-hidden="true" />}
              {x.q}
            </span>
          ))}
          {items.length > 40 && <span className="text-xs text-slate-400">+{items.length - 40} more</span>}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 dark:border-white/[0.06] dark:bg-white/[0.02]">
        <div className="min-w-[180px]">
          <label htmlFor="gs-project" className="label">Project</label>
          <select id="gs-project" className="input" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Its own new project</option>
            <option value="new">New project with a name…</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        {project === 'new' && (
          <div className="min-w-[200px]">
            <label htmlFor="gs-pname" className="label">New project name</label>
            <input id="gs-pname" className="input" value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Real estate Dhaka" />
          </div>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className={cn('text-xs', items.length > max ? 'text-rose-600' : 'text-slate-500')}>
            {nKw} keyword{nKw === 1 ? '' : 's'} · {nSite} website{nSite === 1 ? '' : 's'}
            {items.length > max ? ` — at most ${max}` : items.length ? ` · about ${minutes} min` : ''}
          </span>
          <Button variant="primary" size="lg" loading={busy} disabled={!items.length || items.length > max || (project === 'new' && !newName.trim())} onClick={start}>
            <Play className="h-4 w-4" aria-hidden="true" /> Start search
          </Button>
        </div>
      </div>
      {info?.inLine > 0 && <p className="border-t border-amber-100 bg-amber-50 px-5 py-2 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">{info.inLine} search{info.inLine > 1 ? 'es' : ''} in line on the server — a new one starts after {info.inLine > 1 ? 'them' : 'it'}.</p>}
    </section>
  );
}

const adsLabel = (n) => (n >= 2000 ? '2,000+' : formatNumber(n));
const fmt = (f = {}) => [['video', f.video], ['image', f.image], ['text', f.text]].filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(' · ') || '—';

/** a website line: the site, who advertises it, and its contacts */
function SiteResult({ r }) {
  const s = r.site;
  const owner = s.everyone.find((a) => a.id === s.ownerId);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Google ads leading here</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">{adsLabel(s.adsTotal)}</p>
          <p className="text-xs text-slate-500">from {formatNumber(s.everyone.length)}{s.everyone.length >= 30 ? '+' : ''} advertiser{s.everyone.length === 1 ? '' : 's'} · shown in Bangladesh</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Owner</p>
          {owner ? (
            <>
              <p className="mt-1 font-semibold">{owner.name}</p>
              <p className="text-xs text-slate-500">{s.ownerHow === 'name' ? 'Its name matches the website' : 'The only advertiser on this site'}</p>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-500">{s.everyone.length ? 'Not sure — no advertiser’s name matches the site (agencies or shops run these ads).' : '—'}</p>
          )}
          {s.brandName && <p className="mt-1 text-xs text-slate-500">Google names the brand: <b className="text-slate-700 dark:text-slate-200">{s.brandName}</b></p>}
        </div>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">On the website</p>
          <div className="mt-1">
            {s.opened ? <Contacts r={{ ...s, websites: [s.domain] }} max={8} /> : <p className="text-sm text-slate-500">The website did not open.</p>}
          </div>
        </div>
      </div>

      {s.everyone.length > 0 ? (
        <div className="overflow-x-auto">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Everyone advertising {s.domain}</p>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Advertiser</th>
                <th scope="col" className="px-3 py-2 font-semibold">Ads to this site</th>
                <th scope="col" className="px-3 py-2 font-semibold">Formats</th>
                <th scope="col" className="px-3 py-2 font-semibold">First – last</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {s.everyone.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">
                    <a href={`${tl}/advertiser/${a.id}?region=BD&domain=${encodeURIComponent(s.domain)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:text-indigo-600">
                      {a.name} <ExternalLink className="h-3 w-3 opacity-50" aria-hidden="true" />
                    </a>
                    {a.id === s.ownerId && <Badge tone="emerald" className="ml-2">Owner</Badge>}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{a.ads >= 100 ? `${a.ads}+` : a.ads}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{fmt(a.formats)}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{day(a.first)} – {day(a.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <a href={`${tl}/?region=BD&domain=${encodeURIComponent(s.domain)}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
            Open this site in Google’s ad library <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-500 dark:border-white/15">
          <p>Google shows no ads leading to {s.domain} in Bangladesh.</p>
          {s.adsElsewhere > 0 ? (
            <p className="mt-1">
              It does advertise outside Bangladesh — <b className="text-slate-700 dark:text-slate-200">{adsLabel(s.adsElsewhere)} ads</b>
              {s.elsewhereBy.length > 0 && <> by {s.elsewhereBy.join(', ')}</>}.{' '}
              <a href={`${tl}/?domain=${encodeURIComponent(s.domain)}`} target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300">See them</a>
            </p>
          ) : s.adsElsewhere === 0 ? (
            <p className="mt-1">No Google ads anywhere either. Check the spelling (.com.bd vs .com), or try the business name as a keyword.</p>
          ) : null}
        </div>
      )}

      {r.advertisers.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Added to your leads ({r.advertisers.length} with the most ads) — open a row for everything</p>
          <AdvertiserTable rows={r.advertisers} />
        </div>
      )}
    </div>
  );
}

function KeywordResult({ r }) {
  return (
    <div className="space-y-3">
      {r.domains.length > 0 && (
        <p className="text-xs text-slate-500">
          Websites Google suggested:{' '}
          {r.domains.map((d) => <a key={d} href={`https://${d}`} target="_blank" rel="noreferrer" className="mr-2 text-indigo-600 hover:underline dark:text-indigo-300">{d}</a>)}
        </p>
      )}
      {r.advertisers.length ? <AdvertiserTable rows={r.advertisers} /> : <p className="py-4 text-center text-sm text-slate-500">No Bangladeshi advertiser for this keyword.</p>}
    </div>
  );
}

/** one line of the search: a foldable card */
function ResultCard({ r, open, onToggle }) {
  const site = r.type === 'site';
  const n = r.advertisers.length;
  return (
    <li className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03]">
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', site ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200')}>
          {site ? <Globe className="h-4 w-4" aria-hidden="true" /> : <Hash className="h-4 w-4" aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{r.q}</span>
          <span className="block text-xs text-slate-500">
            {r.error
              ? <span className="text-rose-600">{r.error}</span>
              : site
                ? `${adsLabel(r.site.adsTotal)} ads · ${formatNumber(r.site.everyone.length)} advertiser${r.site.everyone.length === 1 ? '' : 's'}${r.site.ownerName ? ` · owner ${r.site.ownerName}` : ''}`
                : `${n} advertiser${n === 1 ? '' : 's'} · ${r.domains.length} website${r.domains.length === 1 ? '' : 's'} suggested`}
          </span>
        </span>
        <span className="text-xs text-slate-400">{timeAgo(r.at)}</span>
        <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && !r.error && <div className="border-t border-slate-100 p-4 dark:border-white/[0.06]">{site ? <SiteResult r={r} /> : <KeywordResult r={r} />}</div>}
    </li>
  );
}

function Results({ id }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState({});
  const load = useCallback(() => api(`/google-ads/searches/${id}/results`).then(setD, (e) => toast.error(e.message)), [id]);
  usePoll(load, isLive(d?.search), [load]);
  if (!d) return <Skeleton className="h-72" />;
  const s = d.search;
  const [label, tone] = STATE[s.state] || [s.state, 'slate'];
  const doneQs = new Set(d.results.map((r) => `${r.type}:${r.q}`));
  const waiting = s.keywords.map((q, i) => ({ q, type: s.types[i] })).filter((x) => !doneQs.has(`${x.type}:${x.q}`));
  // newest result first; the first one (or a lone one) open
  const results = [...d.results].reverse();
  const isOpen = (r, i) => open[`${r.type}:${r.q}`] ?? (i === 0 && results.length <= 3);
  return (
    <section className="card p-5" aria-labelledby="gs-res">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="gs-res" className="min-w-0 flex-1 truncate font-display text-lg font-bold">{s.name}</h2>
        <Badge tone={tone} dot={s.state === 'running' ? 'pulse' : undefined}>{label}</Badge>
        {isLive(s) && <Button size="sm" className="text-rose-600" onClick={() => stopSearch(s, load)}>Stop</Button>}
        <Link to={`/google-ads/leads?search=${s.id}`} className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-300">All its leads →</Link>
      </div>
      {isLive(s) && (
        <div className="mb-4">
          <div className="flex justify-between text-xs text-slate-500">
            <span aria-live="polite">{s.step || 'Waiting for the server…'}</span>
            <span className="tabular-nums">{s.done}/{s.total}{s.etaMin != null ? ` · ~${s.etaMin} min left` : ''}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={s.done} aria-valuemin={0} aria-valuemax={s.total} aria-label="Lines searched">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-700" style={{ width: `${Math.max(2, (s.done / s.total) * 100)}%` }} />
          </div>
        </div>
      )}
      {s.error && <p className="mb-3 text-sm text-rose-600">{s.error}</p>}
      {!results.length && !isLive(s) && <p className="py-8 text-center text-sm text-slate-500">This search has no per-line results (it ran before they were kept). Its leads are in Leads.</p>}
      <ul className="space-y-2.5">
        {results.map((r, i) => (
          <ResultCard key={`${r.type}${r.q}`} r={r} open={isOpen(r, i)} onToggle={() => setOpen((o) => ({ ...o, [`${r.type}:${r.q}`]: !isOpen(r, i) }))} />
        ))}
      </ul>
      {waiting.length > 0 && isLive(s) && (
        <p className="mt-3 text-xs text-slate-400">Still to search: {waiting.slice(0, 8).map((x) => x.q).join(', ')}{waiting.length > 8 ? ` +${waiting.length - 8}` : ''}</p>
      )}
    </section>
  );
}

// ---------------- Working now: every line by where it is ----------------
const COLS = [
  ['waiting', 'Waiting', 'Runs on the server one line at a time — searches of other accounts take turns too'],
  ['google', 'Searching Google', 'Asking Google’s ad library who advertises'],
  ['sites', 'Reading websites', 'Reading the advertisers’ sites for phone, email & social pages'],
  ['done', 'Done', `Finished in the last 6 hours`],
];
const TypeIcon = ({ type, className }) => (type === 'site' ? <Globe className={className} aria-hidden="true" /> : <Hash className={className} aria-hidden="true" />);
const folderLink = (x) => (x.projectId ? `/google-ads/projects/${x.projectId}/f/${encodeURIComponent(x.q)}` : `/google-ads/search/${x.searchId}`);

function Stat({ label, value, tone = 'text-slate-900 dark:text-white' }) {
  return (
    <div className="px-2 py-1.5 text-center">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={cn('font-display text-base font-bold tabular-nums', tone)}>{value}</p>
    </div>
  );
}

function WorkCard({ x, onStop }) {
  const secs = Math.max(0, Math.round((Date.now() - new Date(x.startedAt).getTime()) / 1000));
  return (
    <div className="rounded-xl border-2 border-indigo-200 bg-white p-3.5 shadow-sm dark:border-indigo-500/30 dark:bg-slate-900">
      <p className="flex items-center gap-1.5 font-display font-bold"><TypeIcon type={x.type} className="h-4 w-4 text-indigo-500" /> <span className="truncate">{x.q}</span></p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{x.type === 'site' ? 'Website' : 'Keyword'} · started {secs < 60 ? `${secs}s` : `${Math.round(secs / 60)} min`} ago · {x.projectName ? <span className="text-indigo-600 dark:text-indigo-300">{x.projectName}</span> : x.searchName}</p>
      <div className="mt-3 grid grid-cols-2 divide-x divide-slate-100 rounded-lg bg-slate-50 dark:divide-white/10 dark:bg-white/5">
        {x.type === 'site' ? (
          <>
            <Stat label="Advertisers" value={formatNumber(x.advertisers)} tone="text-indigo-600 dark:text-indigo-300" />
            <Stat label="Google ads" value={x.ads ? adsLabel(x.ads) : '…'} />
          </>
        ) : (
          <>
            <Stat label="Advertisers" value={formatNumber(x.advertisers)} tone="text-indigo-600 dark:text-indigo-300" />
            <Stat label="Websites" value={formatNumber(x.sites)} />
          </>
        )}
      </div>
      <p className="mt-2.5 truncate text-xs text-slate-500" aria-live="polite">
        <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500 align-middle" />
        {x.step || 'Working…'}
      </p>
      <div className="mt-2 flex items-center justify-between text-xs font-semibold">
        <Link to={`/google-ads/search/${x.searchId}`} className="text-indigo-600 hover:underline dark:text-indigo-300">Open results</Link>
        <button type="button" onClick={() => onStop(x)} className="inline-flex items-center gap-1 text-rose-600 hover:underline"><X className="h-3 w-3" aria-hidden="true" /> Stop</button>
      </div>
    </div>
  );
}

function Board({ b, onStop }) {
  const cols = {
    waiting: b.waiting,
    google: b.working.filter((x) => x.phase !== 'sites'),
    sites: b.working.filter((x) => x.phase === 'sites'),
    done: b.done,
  };
  return (
    <section aria-labelledby="gs-now">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="gs-now" className="flex items-center gap-2 font-display text-xl font-bold">
          <span className={cn('h-2.5 w-2.5 rounded-full', b.working.length ? 'animate-pulse bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600')} /> Working now
        </h2>
        <p className="text-xs text-slate-500">
          {formatNumber(b.stats.inProgress)} line{b.stats.inProgress === 1 ? '' : 's'} in progress · {formatNumber(b.stats.inLine)} search{b.stats.inLine === 1 ? '' : 'es'} in line on the server · updates every 5 s
        </p>
      </div>
      {b.resting && <p role="status" className="mb-3 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Google asked us to slow down — it goes on by itself at {new Date(b.resting).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map(([k, title, sub], ci) => (
          <div key={k} className="card flex min-h-[220px] flex-col p-4">
            <div className="flex items-center gap-2">
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white', k === 'done' ? 'bg-emerald-500' : k === 'waiting' ? 'bg-slate-400' : 'bg-indigo-500')}>{ci + 1}</span>
              <h3 className={cn('font-semibold', k === 'done' ? 'text-emerald-700 dark:text-emerald-300' : k !== 'waiting' && 'text-indigo-700 dark:text-indigo-300')}>{title}</h3>
              <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300">{cols[k].length}</span>
            </div>
            <p className="mb-3 mt-1 text-xs text-slate-500">{sub}</p>
            <ul className="-mr-2 max-h-[440px] flex-1 space-y-2.5 overflow-y-auto pr-2">
              {!cols[k].length && <li className="py-6 text-center text-xs text-slate-400">{k === 'waiting' ? 'Nothing waiting' : k === 'done' ? 'Nothing finished lately' : 'Idle'}</li>}
              {k === 'waiting' &&
                cols.waiting.map((x, i) => (
                  <li key={`${x.searchId}${x.i}`} className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-white/10">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span className="rounded-md bg-slate-100 px-1.5 text-[11px] text-slate-500 dark:bg-white/10">#{i + 1}</span>
                      <TypeIcon type={x.type} className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{x.q}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{x.projectName || x.searchName} · added {timeAgo(x.addedAt)}{x.place > 0 ? ` · ${x.place} search${x.place > 1 ? 'es' : ''} ahead` : ''}</p>
                  </li>
                ))}
              {(k === 'google' || k === 'sites') && cols[k].map((x) => <li key={`${x.searchId}${x.i}`}><WorkCard x={x} onStop={onStop} /></li>)}
              {k === 'done' &&
                cols.done.map((x) => (
                  <li key={`${x.searchId}${x.type}${x.q}`} className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-white/10">
                    <p className="flex items-center gap-1.5 font-semibold"><TypeIcon type={x.type} className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{x.q}</span></p>
                    <p className="text-[11px] text-slate-500">{x.type === 'site' ? 'Website' : 'Keyword'} · {timeAgo(x.at)}</p>
                    {x.error ? (
                      <p className="mt-1 text-xs text-rose-600">{x.error}</p>
                    ) : (
                      <p className="mt-1 text-xs">
                        <b className="text-indigo-600 dark:text-indigo-300">{formatNumber(x.advertisers)}</b> advertisers · <b className="text-emerald-600 dark:text-emerald-400">{formatNumber(x.contacts)}</b> with contacts · {formatNumber(x.websites)} websites
                        {x.type === 'site' && x.siteAds != null && <span className="block text-slate-500">{adsLabel(x.siteAds)} Google ads lead to this site</span>}
                      </p>
                    )}
                    <Link to={folderLink(x)} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" /> {x.projectId ? 'Open folder' : 'Open results'}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------- Batches: the searches, each line's state ----------------
function Ring({ pct, done }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 52 52" className="h-14 w-14 shrink-0" role="img" aria-label={`${pct}% done`}>
      <circle cx="26" cy="26" r={r} fill="none" strokeWidth="5" className="stroke-slate-200 dark:stroke-white/10" />
      <circle cx="26" cy="26" r={r} fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 26 26)" className={done ? 'stroke-emerald-500' : 'stroke-indigo-500'} />
      <text x="26" y="30" textAnchor="middle" className="fill-slate-800 text-[11px] font-bold dark:fill-white">{pct}%</text>
    </svg>
  );
}
const CHIP = {
  done: [CheckCircle2, 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'],
  running: [Loader2, 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-100'],
  waiting: [Clock, 'border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'],
  failed: [XCircle, 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'],
  skipped: [Square, 'border-dashed border-slate-300 bg-white text-slate-400 dark:border-white/15 dark:bg-transparent'],
};
function Batches({ list, shown }) {
  const [tab, setTab] = useState('all');
  const TABS = [
    ['all', 'All', list.length],
    ['live', 'Running', list.filter(isLive).length],
    ['stopped', 'Stopped', list.filter((s) => s.state === 'stopped' || s.state === 'failed').length],
    ['done', 'All done', list.filter((s) => s.state === 'done').length],
  ];
  const rows = list.filter((s) => tab === 'all' || (tab === 'live' ? isLive(s) : tab === 'done' ? s.state === 'done' : s.state === 'stopped' || s.state === 'failed'));
  return (
    <section aria-labelledby="gs-batches">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="gs-batches" className="font-display text-xl font-bold">Batches</h2>
          <p className="text-xs text-slate-500">Keywords and websites you started together — click one to see what each line found.</p>
        </div>
        <div role="tablist" aria-label="Show" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
          {TABS.map(([k, l, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={cn('rounded-lg px-3 py-1 text-xs font-semibold transition', tab === k ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-200' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400')}>
              {l} <span className="tabular-nums opacity-70">{n}</span>
            </button>
          ))}
        </div>
      </div>
      {!rows.length ? (
        <div className="card p-8 text-center text-sm text-slate-500">Nothing here.</div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((s) => {
            const pct = s.total ? Math.round((s.counts.done + s.counts.failed) / s.total * 100) : 0;
            const nSite = s.lines.filter((l) => l.type === 'site').length;
            const what = nSite === s.total ? 'websites' : nSite ? 'lines' : 'keywords';
            return (
              <li key={s.id} className={cn('card p-4 transition', s.id === shown && 'ring-2 ring-indigo-300 dark:ring-indigo-500/40')}>
                <Link to={`/google-ads/search/${s.id}`} className="flex items-center gap-3">
                  <Ring pct={pct} done={s.state === 'done'} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-display text-base font-bold">
                      {s.total} {what}
                      {s.state === 'done' && <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="All done" />}
                      {isLive(s) && <Badge tone="indigo" dot="pulse">{s.state === 'running' ? 'Running' : 'Waiting'}</Badge>}
                    </p>
                    <p className="truncate text-xs text-slate-500">{new Date(s.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {timeAgo(s.createdAt)}{s.projectName ? ` · ${s.projectName}` : ''}</p>
                    <p className="mt-0.5 text-xs">
                      <span className="text-emerald-600 dark:text-emerald-400">● {s.counts.done} done</span>
                      {s.counts.running > 0 && <span className="ml-2 text-indigo-600 dark:text-indigo-300">● {s.counts.running} searching</span>}
                      {s.counts.waiting > 0 && <span className="ml-2 text-slate-500">● {s.counts.waiting} waiting</span>}
                      {s.counts.failed > 0 && <span className="ml-2 text-rose-600">● {s.counts.failed} failed</span>}
                      <span className="ml-2 text-slate-500">· {formatNumber(s.found)} new leads</span>
                    </p>
                  </div>
                </Link>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {s.lines.slice(0, 10).map((l, i) => {
                    const [Icon, tone] = CHIP[l.status] || CHIP.waiting;
                    return (
                      <Link key={`${l.type}${l.q}${i}`} to={s.projectId && l.status === 'done' ? `/google-ads/projects/${s.projectId}/f/${encodeURIComponent(l.type === 'site' ? normDomain(l.q) : l.q)}` : `/google-ads/search/${s.id}`} title={`${l.q} — ${l.status}${l.advertisers != null ? ` · ${l.advertisers} advertisers` : ''}`} className={cn('inline-flex max-w-[180px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium', tone)}>
                        <Icon className={cn('h-3 w-3 shrink-0', l.status === 'running' && 'animate-spin')} aria-hidden="true" />
                        <span className="truncate">{l.q}</span>
                      </Link>
                    );
                  })}
                  {s.lines.length > 10 && <span className="rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-xs text-slate-500 dark:border-white/15">+{s.lines.length - 10} more</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function GaSearch() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [b, setB] = useState(null);
  const [form, setForm] = useState(() => params.has('new') || params.has('project') || params.has('site'));
  const load = useCallback(() => api('/google-ads/board').then(setB, (e) => toast.error(e.message)), []);
  usePoll(load, !!(b && (b.working.length || b.waiting.length)));
  useEffect(() => {
    if (b && !b.batches.length) setForm(true); // first time: show the form
  }, [b]);
  const stop = (x) => stopSearch({ id: x.searchId, name: x.searchName }, load);
  return (
    <div className="space-y-8">
      <PageHeader
        icon={Search}
        eyebrow="Google Ads"
        title="Search"
        subtitle="Find Bangladeshi businesses advertising on Google — by keyword or by website."
        actions={
          <Button variant={form ? 'outline' : 'primary'} onClick={() => setForm((v) => !v)} aria-expanded={form}>
            {form ? <><X className="h-4 w-4" aria-hidden="true" /> Close</> : <><Plus className="h-4 w-4" aria-hidden="true" /> New search</>}
          </Button>
        }
      />
      {form && <NewSearch onStarted={(sid) => { setForm(false); load(); navigate(`/google-ads/search/${sid}`); }} />}
      {!b ? <Skeleton className="h-72" /> : <Board b={b} onStop={stop} />}
      {id && (
        <div>
          <div className="mb-2 flex justify-end">
            <Link to="/google-ads/search" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"><X className="h-3.5 w-3.5" aria-hidden="true" /> Close results</Link>
          </div>
          <Results key={id} id={id} />
        </div>
      )}
      {b && <Batches list={b.batches} shown={id} />}
    </div>
  );
}
