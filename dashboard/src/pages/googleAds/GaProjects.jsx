// Google Ads plugin — Projects: a project groups searches (keywords); its page shows everything collected for each
// advertiser those searches found, and can read their websites again for phone, email and social pages.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Clock, Download, FolderOpen, FolderPlus, Globe, Hash, Loader2, Pencil, Phone, Plus, Radio, RefreshCw, Search, Sheet, Square, Trash2, Users, X, XCircle } from 'lucide-react';
import { api, download, qs } from '../../lib/api';
import { cn, formatNumber, timeAgo } from '../../lib/utils';
import { Badge, Button, EmptyState, KpiCard, Modal, PageHeader, PromptModal, Skeleton } from '../../components/ui';
import { AdvertiserTable, Pager, SearchRow, isLive, stopSearch, usePoll } from './shared';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function ProjectList() {
  const [d, setD] = useState(null);
  const [create, setCreate] = useState(false);
  const navigate = useNavigate();
  const load = useCallback(() => api('/google-ads/projects').then(setD, (e) => toast.error(e.message)), []);
  usePoll(load, d?.projects?.some((p) => p.running || p.enrich === 'running' || p.enrich === 'queued'));
  const make = async (name) => {
    try {
      const p = await api('/google-ads/projects', { method: 'POST', body: { name } });
      setCreate(false);
      navigate(`/google-ads/projects/${p.id}`);
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <PageHeader
        icon={FolderOpen}
        eyebrow="Google Ads"
        title="Projects"
        subtitle="A project groups Google Ads searches — and shows everything found for each advertiser."
        actions={<Button variant="primary" onClick={() => setCreate(true)}><FolderPlus className="h-4 w-4" aria-hidden="true" /> New project</Button>}
      />
      {!d ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : !d.projects.length ? (
        <div className="card p-6">
          <EmptyState icon={FolderPlus} title="No projects yet" text="Make one, then start searches in it — or put searches you already ran into it." action={<Button variant="primary" onClick={() => setCreate(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New project</Button>} />
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {d.projects.map((p, i) => (
            <motion.li key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Link to={`/google-ads/projects/${p.id}`} className="card block h-full p-5 transition hover:-translate-y-0.5 hover:shadow-glow">
                <div className="flex items-start gap-3">
                  <span className="icon-tile h-10 w-10"><FolderOpen className="h-5 w-5" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-base font-bold">{p.name}</h2>
                    <p className="text-xs text-slate-500">{p.searches} search{p.searches === 1 ? '' : 'es'} · {formatNumber(p.keywords)} keywords · {timeAgo(p.updatedAt)}</p>
                  </div>
                  {p.running && <Badge tone="indigo" dot="pulse">Running</Badge>}
                </div>
                <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[
                    ['Advertisers', p.leads],
                    ['Now', p.active],
                    ['Sites', p.sites],
                    ['Contacts', p.contact],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-slate-50 py-2 dark:bg-white/5">
                      <dd className="font-display text-lg font-bold tabular-nums">{formatNumber(v)}</dd>
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{k}</dt>
                    </div>
                  ))}
                </dl>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
      <PromptModal open={create} title="New project" label="Project name" confirmText="Create" onClose={() => setCreate(false)} onSubmit={make} />
    </div>
  );
}

/** put an earlier search (not in any project) into this one */
function AddSearchModal({ open, onClose, projectId, onDone }) {
  const [loose, setLoose] = useState(null);
  useEffect(() => {
    if (open) api('/google-ads/projects').then((d) => setLoose(d.loose), (e) => toast.error(e.message));
  }, [open]);
  const add = async (s) => {
    try {
      await api(`/google-ads/searches/${s.id}`, { method: 'PATCH', body: { projectId } });
      toast.success(`“${s.name}” added`);
      setLoose((l) => l.filter((x) => x.id !== s.id));
      onDone();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add earlier searches" footer={<Button onClick={onClose}>Done</Button>}>
      <p className="mb-3 text-sm text-slate-500">Searches not in any project. Adding one brings the advertisers it found into this project.</p>
      {!loose ? (
        <Skeleton className="h-32" />
      ) : !loose.length ? (
        <p className="py-6 text-center text-sm text-slate-500">Every search is already in a project.</p>
      ) : (
        <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
          {loose.map((s) => (
            <SearchRow key={s.id} s={s} extra={<Button size="sm" onClick={() => add(s)}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add</Button>} />
          ))}
        </ul>
      )}
    </Modal>
  );
}

const CHIPS = [
  ['website', 'Website', Globe],
  ['contact', 'Contact', Phone],
  ['active', 'Advertising now', Radio],
];

const FSTATE = {
  done: [CheckCircle2, 'text-emerald-500', 'Done'],
  running: [Loader2, 'animate-spin text-indigo-500', 'Searching now'],
  waiting: [Clock, 'text-slate-400', 'Waiting'],
  failed: [XCircle, 'text-rose-500', 'Failed'],
  skipped: [Square, 'text-slate-300', 'Not searched (stopped)'],
};
/** the project's folders: one per keyword / website, with what it found */
function Folders({ id, folders, total }) {
  const [q, setQ] = useState('');
  const list = folders.filter((x) => !q || x.q.includes(q.toLowerCase())).sort((a, b) => b.leads - a.leads || a.q.localeCompare(b.q));
  return (
    <section className="card min-w-0 p-5" aria-labelledby="gp-f">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <h2 id="gp-f" className="font-display text-lg font-bold">Folders <span className="text-sm font-semibold text-slate-400">{folders.length}</span></h2>
        <p className="text-xs text-slate-500">One per keyword or website — open one to see everything it found.</p>
        {folders.length > 8 && (
          <div className="relative ml-auto w-full sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a folder" aria-label="Find a folder" className="input h-9 pl-9 text-sm" />
          </div>
        )}
      </div>
      {!folders.length ? (
        <p className="py-12 text-center text-sm text-slate-500">No folders yet — start a search in this project.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          <li>
            <Link to={`/google-ads/projects/${id}/f/*`} className="flex h-full items-center gap-3 rounded-xl border border-dashed border-indigo-300 p-3.5 transition hover:bg-indigo-50/60 dark:border-indigo-500/40 dark:hover:bg-indigo-500/10">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-200"><Users className="h-5 w-5" aria-hidden="true" /></span>
              <span><span className="block font-semibold">All advertisers</span><span className="text-xs text-slate-500">{formatNumber(total)} in this project</span></span>
            </Link>
          </li>
          {list.map((x) => {
            const [Icon, tone, label] = FSTATE[x.status] || FSTATE.waiting;
            return (
              <li key={`${x.type}${x.q}`} className="overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-sm dark:border-white/10 dark:hover:border-indigo-500/30">
                <Link to={`/google-ads/projects/${id}/f/${encodeURIComponent(x.q)}`} className="block p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                      <FolderOpen className="h-5 w-5" aria-hidden="true" />
                      <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow dark:bg-slate-800">
                        {x.type === 'site' ? <Globe className="h-2.5 w-2.5 text-sky-600" aria-hidden="true" /> : <Hash className="h-2.5 w-2.5 text-indigo-600" aria-hidden="true" />}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold" title={x.q}>{x.q}</p>
                      <p className="text-[11px] text-slate-500">{x.type === 'site' ? 'Website' : 'Keyword'}{x.searchedAt ? ` · ${timeAgo(x.searchedAt)}` : ''}</p>
                    </div>
                    <Icon className={cn('h-4 w-4 shrink-0', tone)} aria-label={label} />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                    {[
                      ['Advertisers', x.leads],
                      ['Contacts', x.contact],
                      [x.type === 'site' ? 'Google ads' : 'Now', x.type === 'site' ? (x.siteAds ?? 0) : x.active],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-slate-50 py-1.5 dark:bg-white/5">
                        <dd className="font-display text-sm font-bold tabular-nums">{k === 'Google ads' && v >= 2000 ? '2,000+' : formatNumber(v)}</dd>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{k}</dt>
                      </div>
                    ))}
                  </dl>
                </Link>
                <div className="flex border-t border-slate-100 text-xs font-semibold dark:border-white/[0.06]">
                  <Link to={`/google-ads/projects/${id}/f/${encodeURIComponent(x.q)}`} className="flex-1 py-2 text-center text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5">Table</Link>
                  <Link to={`/google-ads/sheet?${new URLSearchParams({ project: id, keyword: x.q })}`} className="inline-flex flex-1 items-center justify-center gap-1 border-l border-slate-100 py-2 text-emerald-700 hover:bg-emerald-50 dark:border-white/[0.06] dark:text-emerald-300 dark:hover:bg-emerald-500/10"><Sheet className="h-3.5 w-3.5" aria-hidden="true" /> Sheet</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ProjectPage({ id, folder }) {
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [f, setF] = useState({ q: '', website: '', contact: '', active: '', sort: 'ads', page: 1, keyword: folder && folder !== '*' ? folder : '' });
  const [q, setQ] = useState('');
  const [modal, setModal] = useState('');
  const load = useCallback(
    () =>
      api(`/google-ads/projects/${id}?${qs(f)}`).then(setD, (e) => {
        toast.error(e.message);
        if (/not found/i.test(e.message)) navigate('/google-ads/projects', { replace: true });
      }),
    [id, f, navigate],
  );
  const busy = d && (d.searches.some(isLive) || d.project.enrich === 'running' || d.project.enrich === 'queued');
  usePoll(load, busy, [load]);
  useEffect(() => {
    const t = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q, page: 1 })), 350);
    return () => clearTimeout(t);
  }, [q]);

  const p = d?.project;
  const rename = async (name) => {
    try {
      await api(`/google-ads/projects/${id}`, { method: 'PATCH', body: { name } });
      setModal('');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const remove = async () => {
    try {
      await api(`/google-ads/projects/${id}`, { method: 'DELETE' });
      toast.success('Project deleted — its searches and leads are still in Leads');
      navigate('/google-ads/projects', { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const enrich = async () => {
    try {
      await api(`/google-ads/projects/${id}/enrich`, { method: 'POST' });
      toast.success('Websites will be read again', { description: 'On the server, after any running search. Phone, email, WhatsApp and social pages.' });
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const takeOut = async (s) => {
    try {
      await api(`/google-ads/searches/${s.id}`, { method: 'PATCH', body: { projectId: null } });
      toast.message(`“${s.name}” taken out of the project`);
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const exportCsv = async () => {
    try {
      const { page, ...rest } = f;
      await download(`/google-ads/leads.csv?${qs({ ...rest, project: id })}`, `google-ads-${(p?.name || 'project').replace(/[^\w-]+/g, '-').toLowerCase()}.csv`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (!d) return <Skeleton className="h-[60vh]" />;
  const enriching = p.enrich === 'running' || p.enrich === 'queued';
  return (
    <div className="space-y-6">
      <div>
        <Link to="/google-ads/projects" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-indigo-600">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Projects
        </Link>
        <PageHeader
          icon={FolderOpen}
          eyebrow="Google Ads project"
          title={p.name}
          subtitle={`${d.searches.length} search${d.searches.length === 1 ? '' : 'es'} · ${p.keywords.length} keywords · made ${timeAgo(p.createdAt)}`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => navigate(`/google-ads/search?project=${id}`)}><Plus className="h-4 w-4" aria-hidden="true" /> New search</Button>
              <Button onClick={exportCsv} disabled={!d.total}><Download className="h-4 w-4" aria-hidden="true" /> CSV</Button>
              <Button onClick={() => setModal('rename')} aria-label="Rename project"><Pencil className="h-4 w-4" aria-hidden="true" /></Button>
              <Button onClick={() => setModal('delete')} aria-label="Delete project" className="text-rose-600"><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          }
        />
      </div>

      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Advertisers" value={p.leads} icon={Users} sub={`${formatNumber(p.ads)} ads in all`} />
        <KpiCard label="Advertising now" value={p.active} icon={Radio} tone="emerald" share={pct(p.active, p.leads)} sub="An ad in the last 7 days" />
        <KpiCard label="Websites" value={p.sites} icon={Globe} tone="blue" share={pct(p.website, p.leads)} sub={`${formatNumber(p.website)} advertisers have one`} />
        <KpiCard label="With contacts" value={p.contact} icon={Phone} tone="amber" share={pct(p.contact, p.leads)} sub={`${formatNumber(p.phone)} phone · ${formatNumber(p.email)} email`} />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="card p-4" aria-labelledby="gp-s">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 id="gp-s" className="font-display font-bold">Searches</h2>
              <button type="button" onClick={() => setModal('add')} className="rounded-full px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">+ Add earlier</button>
            </div>
            {!d.searches.length ? (
              <p className="px-1 py-4 text-sm text-slate-500">No searches yet — start one, or add an earlier one.</p>
            ) : (
              <ul className="space-y-2">
                {d.searches.map((s) => (
                  <SearchRow
                    key={s.id}
                    s={s}
                    onStop={(x) => stopSearch(x, load)}
                    extra={!isLive(s) && (
                      <button type="button" onClick={() => takeOut(s)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10" aria-label={`Take ${s.name} out of the project`} title="Take out of the project">
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4" aria-labelledby="gp-e">
            <h2 id="gp-e" className="mb-1 px-1 font-display font-bold">Website contacts</h2>
            <p className="px-1 text-xs text-slate-500">Read the advertisers’ websites again for phone, email, WhatsApp and Facebook / Instagram / LinkedIn / YouTube pages. No Google calls — it only reads the sites.</p>
            {enriching && (
              <div className="mt-3 px-1">
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={pct(p.enrichDone, p.enrichTotal)} aria-valuemin={0} aria-valuemax={100} aria-label="Websites read">
                  <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-700" style={{ width: `${Math.max(3, pct(p.enrichDone, p.enrichTotal))}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{p.enrich === 'queued' ? 'Waiting for the server…' : `${p.enrichDone} / ${p.enrichTotal} websites`}</p>
              </div>
            )}
            <div className="mt-3 flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] text-slate-400">{p.enrichedAt ? `Last read ${timeAgo(p.enrichedAt)}` : ''}</span>
              <Button size="sm" onClick={enrich} disabled={enriching || !p.website}>
                <RefreshCw className={cn('h-3.5 w-3.5', enriching && 'animate-spin')} aria-hidden="true" /> {enriching ? 'Reading…' : 'Read websites'}
              </Button>
            </div>
          </section>

          {p.keywords.length > 0 && (
            <section className="card p-4" aria-labelledby="gp-k">
              <h2 id="gp-k" className="mb-2 px-1 font-display font-bold">Keywords</h2>
              <div className="flex flex-wrap gap-1.5">
                {p.keywords.slice(0, 80).map((k) => <span key={k} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">{k}</span>)}
                {p.keywords.length > 80 && <span className="text-xs text-slate-400">+{p.keywords.length - 80}</span>}
              </div>
            </section>
          )}
        </div>

        {!folder ? (
          <Folders id={id} folders={d.folders} total={p.leads} />
        ) : (
        <section className="card min-w-0 p-5" aria-labelledby="gp-a">
          <nav aria-label="Folder" className="mb-3 flex items-center gap-1.5 text-sm">
            <Link to={`/google-ads/projects/${id}`} className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-300"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Folders</Link>
            <span className="text-slate-300">/</span>
            <span className="inline-flex min-w-0 items-center gap-1 font-semibold">
              <FolderOpen className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
              <span className="truncate">{folder === '*' ? 'All advertisers' : folder}</span>
            </span>
            <Link
              to={`/google-ads/sheet?${new URLSearchParams({ project: id, ...(folder !== '*' ? { keyword: folder } : {}) })}`}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              <Sheet className="h-3.5 w-3.5" aria-hidden="true" /> Open as sheet
            </Link>
          </nav>
          {(() => {
            const fx = d.folders.find((x) => x.q === folder);
            return fx?.type === 'site' ? (
              <p className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:bg-sky-500/10 dark:text-sky-100">
                Website folder: advertisers whose Google ads lead to <b>{folder}</b>. <Link to="/google-ads/search" className="font-semibold underline">Search it again</Link> for the site’s full advertiser list and contacts.
              </p>
            ) : null;
          })()}
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="gp-a" className="font-display text-lg font-bold">
              Advertisers <span className="text-sm font-semibold text-slate-400">{formatNumber(d.total)}</span>
            </h2>
            <div className="relative ml-auto w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, website, phone…" aria-label="Find an advertiser" className="input h-9 pl-9 text-sm" />
            </div>
            <label className="sr-only" htmlFor="gp-sort">Sort</label>
            <select id="gp-sort" className="input h-9 w-auto text-sm" value={f.sort} onChange={(e) => setF((x) => ({ ...x, sort: e.target.value, page: 1 }))}>
              <option value="ads">Most ads</option>
              <option value="recent">Latest ad</option>
              <option value="added">Newest found</option>
              <option value="name">Name</option>
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Has">
            {CHIPS.map(([k, label, Icon]) => {
              const isOn = f[k] === 'yes';
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => setF((x) => ({ ...x, [k]: isOn ? '' : 'yes', page: 1 }))}
                  className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition', isOn ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10')}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                </button>
              );
            })}
          </div>
          <div className="mt-4">
            {!d.rows.length ? (
              <p className="py-12 text-center text-sm text-slate-500">{p.leads ? 'Nothing matches.' : 'No advertisers yet — start a search in this project.'}</p>
            ) : (
              <AdvertiserTable rows={d.rows} />
            )}
          </div>
          <Pager page={d.page} pages={d.pages} onPage={(n) => setF((x) => ({ ...x, page: n }))} />
        </section>
        )}
      </div>

      <AddSearchModal open={modal === 'add'} onClose={() => setModal('')} projectId={id} onDone={load} />
      <PromptModal open={modal === 'rename'} title="Rename project" label="Project name" initial={p.name} onClose={() => setModal('')} onSubmit={rename} />
      <Modal
        open={modal === 'delete'}
        onClose={() => setModal('')}
        title="Delete this project?"
        footer={
          <>
            <Button onClick={() => setModal('')}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Delete project</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">Only the project goes. Its searches and the {formatNumber(p.leads)} advertisers they found stay in Leads.</p>
      </Modal>
    </div>
  );
}

export default function GaProjects() {
  const { id, folder } = useParams();
  // a new key per folder: its own filters and page
  return id ? <ProjectPage key={`${id}/${folder || ""}`} id={id} folder={folder} /> : <ProjectList />;
}
