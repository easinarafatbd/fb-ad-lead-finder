import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { countryName } from '../components/CountryPicker';
import { toast } from 'sonner';
import {
  ArrowDownWideNarrow, AtSign, Check, ChevronDown, ChevronLeft, ChevronRight, CloudUpload, ExternalLink, Globe, MessageCircle, Pencil, Phone, PhoneOff,
  Clock, Crown, FileSpreadsheet, FileText, Lightbulb, Lock, MapPin, Megaphone, Plus, Store, RotateCcw, RotateCw, Search, SlidersHorizontal, Trash2, Users, X,
} from 'lucide-react';
import { AD_STATUS, AD_STATUS_ORDER, AdMonths, AdStatusTag, adStatusOf } from '../components/AdStatus';
import { api, qs } from '../lib/api';
import { STATUSES, cn, formatNumber, host, safeUrl } from '../lib/utils';
import { Badge, Button, EmptyState, Modal, PageHeader, Skeleton } from '../components/ui';
import { useStats } from '../components/Layout';
import { usePerk } from '../components/PlanGate';
import { BlurredRows, LockedCell, LockedStrip } from '../components/LockedLeads';

const SCRAPE_TONE = { done: 'emerald', pending: 'amber', working: 'indigo', failed: 'rose', stopped: 'slate' };
const STATUS_TONE = { New: 'slate', Contacted: 'indigo', Interested: 'emerald', 'Not Interested': 'rose', Closed: 'amber' };
const wa = (p) => `https://wa.me/${String(p).replace(/\D/g, '')}`;
const pageLink = (l) => safeUrl(l.pageUrl) || (/^\d+$/.test(l.pageId) ? `https://www.facebook.com/${l.pageId}` : '');

function LeadDetails({ pageId }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    api(`/leads/${encodeURIComponent(pageId)}`).then(setD).catch((e) => toast.error(e.message));
  }, [pageId]);
  if (!d) return <Skeleton className="h-32" />;
  const { lead: l, ads } = d;
  const a = l.about || {};
  const info = [
    ['Address', l.address], ['Bio', a.bio], ['Category', l.category], ['Hours', a.hours], ['Price range', a.priceRange],
    ['Service area', a.serviceArea], ['Services', a.services], ['Rating', a.rating], ['Page info', a.pageInfo],
  ].filter(([, v]) => v);
  const links = [l.instagram, ...(l.socials || [])].map(safeUrl).filter(Boolean);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(260px,380px)_1fr]">
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-slate-900">
        <h4 className="mb-2 font-display font-bold">Business info</h4>
        {info.length ? (
          <dl className="space-y-1.5">
            {info.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[96px_1fr] gap-2">
                <dt className="text-slate-500">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-slate-500">Not scraped yet.</p>
        )}
        {links.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {links.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
                {host(u)} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        )}
      </div>
      <div className="grid max-h-80 gap-3 overflow-y-auto sm:grid-cols-2">
        {ads.map((ad) => (
          <div key={ad.adId} className="rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-white/10 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{ad.startDate} · {(ad.platforms || []).join(', ')}</span>
              {ad.keyword && <Badge tone="indigo" className="text-[10px]">{ad.keyword}</Badge>}
            </div>
            {ad.title && <p className="mt-1.5 font-semibold">{ad.title}</p>}
            <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{ad.body}</p>
            <div className="mt-2 flex gap-3 text-xs font-semibold">
              {safeUrl(ad.linkUrl) && <a className="text-indigo-600 hover:underline" href={safeUrl(ad.linkUrl)} target="_blank" rel="noreferrer">{host(ad.linkUrl)}</a>}
              <a className="text-slate-500 hover:text-indigo-600" href={`https://www.facebook.com/ads/library/?id=${ad.adId}`} target="_blank" rel="noreferrer">View ad</a>
            </div>
          </div>
        ))}
        {!ads.length && <p className="text-sm text-slate-500">No ads saved</p>}
      </div>
    </div>
  );
}

function LeadForm({ lead, onClose, onSaved }) {
  const [f, setF] = useState(() => ({
    pageName: lead?.pageName || '', pageUrl: lead?.pageUrl || '', phones: (lead?.phones || []).join(', '), whatsapp: (lead?.whatsapp || []).join(', '),
    emails: (lead?.emails || []).join(', '), website: lead?.website || '', category: lead?.category || '', status: lead?.status || 'New', notes: lead?.notes || '',
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (lead) await api(`/leads/${encodeURIComponent(lead.pageId)}`, { method: 'PATCH', body: f });
      else await api('/leads', { method: 'POST', body: f });
      toast.success('Saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const fields = [
    ['pageName', 'Page name'], ['pageUrl', 'Page link'], ['phones', 'Phone(s)'], ['whatsapp', 'WhatsApp'],
    ['emails', 'Email(s)'], ['website', 'Website'], ['category', 'Category'],
  ];
  return (
    <form onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <div key={k}>
            <label className="label" htmlFor={`lf-${k}`}>{label}</label>
            <input id={`lf-${k}`} className="input" value={f[k]} onChange={set(k)} />
          </div>
        ))}
        <div>
          <label className="label" htmlFor="lf-status">Status</label>
          <select id="lf-status" className="input" value={f.status} onChange={set('status')}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <label className="label mt-4" htmlFor="lf-notes">Notes</label>
      <textarea id="lf-notes" rows={3} className="input" value={f.notes} onChange={set('notes')} />
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>Save</Button>
      </div>
    </form>
  );
}

// ---------------- shortlist: filters & sort ----------------
const EMPTY = { q: '', kw: '', status: '', need: '', has: '', scrape: '', cat: '', country: '', minFollowers: '', minAds: '', days: '', via: '', format: '', site: '', platform: '', minRunDays: '', offer: '', source: '', ads: '', project: '', day: '', seen: '', sort: 'updatedAt', dir: 'desc' };
const SORT_OPTIONS = [
  ['updatedAt:desc', 'Recently updated'],
  ['contacts:desc', 'Most contacts (phone + email)'],
  ['followers:desc', 'Most followers'],
  ['followers:asc', 'Fewest followers'],
  ['adCount:desc', 'Most ads running'],
  ['running:desc', 'Advertising the longest'],
  ['createdAt:desc', 'Newest added'],
  ['createdAt:asc', 'Oldest added'],
  ['scrapedAt:desc', 'Recently read'],
  ['pageName:asc', 'Name A → Z'],
];
const CHIPS = [
  ['phone', 'Phone', Phone, 'emerald'],
  ['whatsapp', 'WhatsApp', MessageCircle, 'green'],
  ['email', 'Email', AtSign, 'blue'],
  ['website', 'Website', Globe, 'indigo'],
];
// the glossy gradient of each chip's little icon tile
const TILE = {
  emerald: 'from-emerald-400 to-teal-600 shadow-[0_4px_10px_-4px_rgba(16,185,129,0.8)]',
  green: 'from-green-400 to-emerald-600 shadow-[0_4px_10px_-4px_rgba(34,197,94,0.8)]',
  blue: 'from-sky-400 to-blue-600 shadow-[0_4px_10px_-4px_rgba(59,130,246,0.8)]',
  indigo: 'from-indigo-400 to-violet-600 shadow-[0_4px_10px_-4px_rgba(99,102,241,0.8)]',
  slate: 'from-slate-300 to-slate-500 shadow-[0_4px_10px_-4px_rgba(71,85,105,0.6)]',
};
/** A small glossy "3D" icon tile (same look as Icon3D, chip-sized). */
function MiniTile({ icon: I, tone, className }) {
  return (
    <span className={cn('relative inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-white', TILE[tone], className)}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] top-[6%] h-[45%] rounded-[inherit] bg-gradient-to-b from-white/50 to-white/0" />
      <I className="relative h-3.5 w-3.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]" strokeWidth={2.4} aria-hidden="true" />
    </span>
  );
}
// the extra filters, in three labelled groups; each dropdown gets a short label above it
const FILTER_GROUPS = [
  { title: 'The lead', icon: Users, tone: 'indigo', keys: ['source', 'kw', 'status', 'days', 'country', 'scrape'] },
  { title: 'Their ads', icon: Megaphone, tone: 'emerald', keys: ['ads', 'minAds', 'minRunDays', 'format', 'offer', 'via'] },
  { title: 'The business', icon: Store, tone: 'blue', keys: ['minFollowers', 'site', 'platform'] },
];
const FILTER_LABEL = {
  source: 'Found from', kw: 'Keyword', status: 'Status', days: 'Added', country: 'Country', scrape: 'Read state',
  ads: 'Ad status', minAds: 'Number of ads', minRunDays: 'Advertising for', format: 'Ad format', offer: 'Offer', via: 'Takes orders by',
  minFollowers: 'Followers', site: 'Website', platform: 'Site platform',
};
const CHIP_ON = {
  emerald: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
  green: 'border-green-300 bg-green-50 text-green-800 dark:border-green-500/40 dark:bg-green-500/15 dark:text-green-200',
  blue: 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200',
  indigo: 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200',
  slate: 'border-slate-400 bg-slate-100 text-slate-800 dark:border-white/30 dark:bg-white/10 dark:text-white',
};
const SELECTS = (meta) => [
  // where the lead came from: a keyword search or a pasted list of links (server: leads.js buildFilter)
  ['source', 'From anywhere', [['search', 'From searches'], ['links', 'From pasted links']]],
  // is the page running ads (server: adCheck.js)
  // 'live,ran,none' = every lead we have Ad Library data for; 'unchecked' = the ones with none
  ['ads', 'Any ad status', [['live,ran,none', 'With Ad Library data'], ...AD_STATUS_ORDER.map((k) => [k, k === 'unchecked' ? 'No Ad Library data (not checked)' : AD_STATUS[k].long])]],
  ['kw', 'All keywords', meta.keywords.map((k) => [k, k])],
  ['status', 'Any status', STATUSES.map((s) => [s, s])],
  ['minFollowers', 'Any followers', [['1000', '1K+ followers'], ['10000', '10K+ followers'], ['100000', '100K+ followers'], ['1000000', '1M+ followers']]],
  ['minAds', 'Any ads', [['2', '2+ ads'], ['5', '5+ ads'], ['10', '10+ ads'], ['50', '50+ ads']]],
  ['days', 'Added any time', [['1', 'Added today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 3 months']]],
  // from the ads — real Facebook data (server: adFacts.js)
  ['via', 'Takes orders any way', [['WhatsApp', 'Orders via WhatsApp'], ['Messenger', 'Orders via Messenger'], ['Call', 'Orders by phone call'], ['Website', 'Orders on own website'], ['Marketplace', 'Sells on a marketplace'], ['App', 'Has an app']]],
  ['minRunDays', 'Advertising any time', [['7', 'Advertising 7+ days'], ['30', 'Advertising 30+ days'], ['90', 'Advertising 3+ months'], ['180', 'Advertising 6+ months'], ['365', 'Advertising 1+ year']]],
  // read from the ads' own text (server: insights.js)
  ['offer', 'Any offer', [['Free delivery', 'Free delivery'], ['Cash on delivery', 'Cash on delivery'], ['Discount', 'Discount / sale'], ['EMI', 'EMI / installments'], ['Warranty', 'Warranty'], ['Gift', 'Gift'], ['Buy 1 get 1', 'Buy 1 get 1'], ['Limited time', 'Limited-time offer']]],
  ['format', 'Any ad format', [['Video', 'Video ads'], ['Image', 'Image ads'], ['Carousel', 'Carousel ads'], ['Multi-image', 'Multi-image ads'], ['Catalog', 'Catalog ads']]],
  ['site', 'Any website', [['Own website', 'Has own website'], ['Marketplace', 'Marketplace only'], ['WhatsApp only', 'WhatsApp only'], ['Facebook only', 'Facebook only'], ['App', 'App']]],
  ['platform', 'Any site platform', [['Shopify', 'Shopify'], ['WooCommerce', 'WooCommerce'], ['WordPress', 'WordPress'], ['Wix', 'Wix'], ['Custom', 'Custom-built'], ['Squarespace', 'Squarespace'], ['Webflow', 'Webflow'], ['Magento', 'Magento'], ['OpenCart', 'OpenCart']]],
  ...(meta.countries?.length > 1 ? [['country', 'All countries', meta.countries.map((c) => [c, countryName(c)])]] : []),
  ['scrape', 'Any read state', [['done', 'Read'], ['pending', 'Waiting'], ['failed', 'Failed'], ['stopped', 'Stopped']]],
];
/** Days since the first ad started (YYYY-MM-DD) — counted today, so it is always current. */
const runDays = (d) => (d && !Number.isNaN(Date.parse(d)) ? Math.max(0, Math.floor((Date.now() - Date.parse(d)) / 86400e3)) : null);
// one segment of the export group in the header
const SEG = 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-wait disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/10';
const initials = (n) => (n || '?').trim().slice(0, 1).toUpperCase();
const AVATAR = ['from-indigo-500 to-violet-500', 'from-emerald-500 to-teal-500', 'from-amber-500 to-orange-500', 'from-sky-500 to-blue-500', 'from-rose-500 to-pink-500'];
const avatarTone = (s) => AVATAR[[...(s || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length];

export default function Leads() {
  // what the plan includes: CSV for everybody, Excel and Google Sheet on the paid plans
  const canExcel = usePerk('excelExport');
  const canSheet = usePerk('sheetSync');
  const navigateTo = useNavigate();
  const locked = (what) => toast.message(`${what} is not in your plan`, { description: 'CSV export works on every plan.', action: { label: 'See plans', onClick: () => navigateTo('/billing') } });
  const { stats, refresh: refreshStats } = useStats();
  // Ad insights come with a paid plan (server: billing.js insightsLockedFor) — the button stays, with a lock
  const acct = stats?.account;
  const insightsLocked = !!acct && !acct.unlimited && (acct.plan === 'free' || acct.planStatus === 'expired');
  // which export is running ('csv' | 'xlsx' | 'sheet'): its button spins, the others wait
  const [exporting, setExporting] = useState(null);
  const [meta, setMeta] = useState({ keywords: [], countries: [] });
  // the filters live in the address bar: a reload keeps them, and a shortlist can be shared as a link
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => Object.fromEntries(Object.entries(EMPTY).map(([k, v]) => [k, params.get(k) ?? v])), [params]);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [per, setPer] = useState(50);
  const [data, setData] = useState(null);
  const [counts, setCounts] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [expanded, setExpanded] = useState(null);
  const [edit, setEdit] = useState(undefined); // undefined = closed, null = new, lead = edit
  const [bulkStatus, setBulkStatus] = useState('Contacted');
  const [confirmDel, setConfirmDel] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const qTimer = useRef(null);
  const [qText, setQText] = useState(filters.q);

  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
  const load = useCallback(async () => {
    try {
      setData(await api(`/leads?${qs({ ...query, page, per })}`));
    } catch (e) {
      toast.error(e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString(), per]);
  const loadCounts = useCallback(() => {
    const { need, has, page: _p, ...rest } = query;
    api(`/leads/counts?${qs(rest)}`).then(setCounts).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify({ ...query, need: '', has: '', sort: '', dir: '' })]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadCounts();
  }, [loadCounts]);
  useEffect(() => {
    api('/meta').then(setMeta).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setInterval(() => {
      const a = document.activeElement;
      if (document.hidden || edit !== undefined || (a && ['TEXTAREA', 'SELECT'].includes(a.tagName))) return;
      load();
    }, 20000);
    return () => clearInterval(t);
  }, [load, edit]);

  const setFilters = (changes) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(changes)) (v === '' || v == null || v === EMPTY[k] ? n.delete(k) : n.set(k, v));
        if (!('page' in changes)) n.delete('page');
        return n;
      },
      { replace: true },
    );
  const setFilter = (k, v) => setFilters({ [k]: v });
  const setPage = (fn) => setFilters({ page: String(typeof fn === 'function' ? fn(page) : fn) });
  const onSearch = (v) => {
    setQText(v);
    clearTimeout(qTimer.current);
    qTimer.current = setTimeout(() => setFilter('q', v.trim()), 300);
  };
  // ?project= (from a project's "Ad status" numbers): its name for the filter tag
  const [projectName, setProjectName] = useState('');
  useEffect(() => {
    setProjectName('');
    if (!filters.project) return;
    api(`/projects/${filters.project}/items`).then((d) => setProjectName(d?.project?.name || '')).catch(() => {});
  }, [filters.project]);
  const needs = filters.need ? filters.need.split(',') : [];
  const toggleNeed = (k) => {
    const n = needs.includes(k) ? needs.filter((x) => x !== k) : [...needs, k];
    setFilters({ need: n.join(','), has: '' });
  };
  const toggleNone = () => setFilters({ has: filters.has === 'none' ? '' : 'none', need: '' });
  // the filters that narrow the list (not the sort) — shown as removable tags
  const active = [
    filters.q && ['q', `“${filters.q}”`],
    ...needs.map((n) => [`need:${n}`, `Has ${CHIPS.find((c) => c[0] === n)?.[1] || n}`]),
    filters.has === 'none' && ['has', 'No contact'],
    filters.has && filters.has !== 'none' && ['has', `Has ${filters.has}`],
    filters.cat && ['cat', `Category: ${filters.cat}`],
    filters.project && ['project', projectName ? `Project: ${projectName}` : 'One project'],
    // from the Ad Tracker: when the ad status was last seen
    filters.seen && ['seen', filters.seen === 'recent' ? 'Seen in the last 15 days' : 'Last seen over 15 days ago'],
    // a day from the Ad Tracker calendar
    filters.day && ['day', `Found on ${new Date(`${filters.day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`],
    ...SELECTS(meta)
      .filter(([k]) => filters[k])
      .map(([k, , opts]) => [k, opts.find(([v]) => v === filters[k])?.[1] || filters[k]]),
  ].filter(Boolean);
  const removeActive = (key) => {
    if (key === 'q') setQText('');
    if (key.startsWith('need:')) return toggleNeed(key.slice(5));
    setFilter(key, '');
  };
  const clearAll = () => {
    setQText('');
    setParams(new URLSearchParams(filters.sort !== EMPTY.sort || filters.dir !== EMPTY.dir ? { sort: filters.sort, dir: filters.dir } : {}), { replace: true });
  };
  // one click back to the start: every filter, the search box and the sort
  const changed = active.length > 0 || filters.sort !== EMPTY.sort || filters.dir !== EMPTY.dir;
  const resetAll = () => {
    clearTimeout(qTimer.current);
    setQText('');
    setParams(new URLSearchParams(), { replace: true });
    toast.success('Filters reset');
  };

  const patch = async (l, body, msg) => {
    try {
      await api(`/leads/${encodeURIComponent(l.pageId)}`, { method: 'PATCH', body });
      Object.assign(l, body);
      toast.success(msg);
      refreshStats();
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const bulk = async (action) => {
    try {
      await api('/leads/bulk', { method: 'POST', body: { ids: [...selected], action, value: bulkStatus } });
      if (action === 'delete') setSelected(new Set());
      toast.success('Done');
      load();
      refreshStats();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const items = data?.items || [];
  const total = data?.total || 0;
  const from = total ? (page - 1) * per + 1 : 0;
  const to = Math.min(total, page * per);
  // locked leads (not paid for) can't be selected — there is nothing of them to act on
  const selectable = items.filter((l) => !l.locked && !l.unavailable);
  const allSel = selectable.length > 0 && selectable.every((l) => selected.has(l.pageId));
  const today = new Date().toISOString().slice(0, 10);

  // the file is made on the server (any number of leads), its progress shown here, then downloaded straight to disk
  const exportRun = useRef(0);
  const followExport = useCallback(async (j) => {
    const run = ++exportRun.current;
    const label = j.kind === 'xlsx' ? 'Excel' : 'CSV';
    const started = new Date(j.createdAt).getTime() || Date.now();
    setExporting(j.kind);
    const t = toast.loading(`Making the ${label} file…`, { duration: Infinity });
    try {
      while (j.state === 'building') {
        toast.loading(`Making the ${label} file…`, { id: t, duration: Infinity, description: <ExportProgress job={j} started={started} /> });
        await new Promise((r) => setTimeout(r, 1500));
        if (run !== exportRun.current) return; // the page was left — the file is still made; it shows again on return
        j = await api(`/exports/${j.id}`);
      }
      if (j.state !== 'ready') throw new Error(j.error || 'The file could not be made — press Export again');
      const a = document.createElement('a');
      a.href = `/api/exports/${j.id}/file`;
      a.download = j.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
      toast.success(`${label} ready — downloading ✓`, {
        id: t,
        duration: 8000,
        description: `${formatNumber(j.leads)} leads${j.kind === 'xlsx' ? ` · ${formatNumber(j.ads)} ads` : ''} · ${fileSize(j.bytes)} · ${duration(secs)}. See your browser's downloads.`,
      });
    } catch (e) {
      toast.error(e.message || 'Export failed', { id: t, duration: 8000, description: undefined });
    } finally {
      if (run === exportRun.current) setExporting(null);
    }
  }, []);
  // an export started before a reload (or on another tab) shows again
  useEffect(() => {
    api('/exports/current').then((r) => r.export?.state === 'building' && followExport(r.export)).catch(() => {});
    return () => {
      exportRun.current++;
    };
  }, [followExport]);
  const runExport = async (kind) => {
    if (exporting) return;
    setExporting(kind);
    try {
      followExport(await api('/exports', { method: 'POST', body: { kind, query } }));
    } catch (e) {
      setExporting(null);
      toast.error(e.message || 'Export failed');
    }
  };

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Leads"
        subtitle={`${formatNumber(stats?.total ?? total)} leads · across all projects`}
        actions={
          <>
            <Button
              title={insightsLocked ? 'Ad insights come with a paid plan — see plans' : 'Hooks, offers, prices, formats and top advertisers of the leads in view (all leads when no filter is on)'}
              className={insightsLocked ? 'text-slate-500' : undefined}
              onClick={() => {
                if (insightsLocked) {
                  toast.message('Ad insights come with a paid plan', { description: 'See the hooks, offers, prices and top advertisers of your leads — upgrade to unlock.', action: { label: 'See plans', onClick: () => navigateTo('/billing') } });
                  return;
                }
                const { sort, dir, ...f } = query;
                const s = qs(f);
                navigateTo(`/leads/insights${s ? `?${s}` : ''}`);
              }}
            >
              {insightsLocked ? <Lock className="h-4 w-4 text-slate-400" /> : <Lightbulb className="h-4 w-4 text-amber-500" />} Ad insights
              {insightsLocked && (
                <span className="ml-0.5 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30">
                  <Crown className="h-3 w-3" aria-hidden="true" /> Upgrade
                </span>
              )}
            </Button>
            {/* the three ways out, as one group */}
            <div role="group" aria-label="Export" className="inline-flex h-10 items-center rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(24,22,42,0.05)] ring-1 ring-inset ring-slate-200 dark:bg-white/5 dark:ring-white/10">
              <button
                type="button"
                className={SEG}
                title={canSheet ? 'Send the leads to your Google Sheet' : 'Google Sheet sync is not in your plan'}
                disabled={!!exporting}
                onClick={async () => {
                  if (!canSheet) return locked('Google Sheet sync');
                  setExporting('sheet');
                  const t = toast.loading('Syncing to Google Sheet…', { description: 'This can take a minute for many leads — keep this tab open.' });
                  try {
                    const r = await api('/sheet/sync', { method: 'POST', body: {} });
                    toast.success(`Sheet sync ✓ ${r.inserted} new, ${r.updated} updated`, { id: t, description: undefined });
                  } catch (e) {
                    toast.error(e.message, { id: t, description: undefined });
                  } finally {
                    setExporting(null);
                  }
                }}
              >
                {canSheet ? <CloudUpload className="h-4 w-4 text-emerald-600" /> : <Lock className="h-3.5 w-3.5 text-slate-400" />} {exporting === 'sheet' ? 'Syncing…' : 'Sheet'}
              </button>
              <span className="h-5 w-px bg-slate-200 dark:bg-white/10" aria-hidden="true" />
              <button type="button" className={SEG} title="Download as CSV" disabled={!!exporting} onClick={() => runExport('csv')}>
                <FileText className="h-4 w-4 text-sky-600" /> {exporting === 'csv' ? 'Preparing…' : 'CSV'}
              </button>
              <span className="h-5 w-px bg-slate-200 dark:bg-white/10" aria-hidden="true" />
              <button
                type="button"
                className={SEG}
                title={canExcel ? 'Download as Excel' : 'Excel export is not in your plan — CSV is'}
                disabled={!!exporting}
                onClick={() => (canExcel ? runExport('xlsx') : locked('Excel export'))}
              >
                {canExcel ? <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> : <Lock className="h-3.5 w-3.5 text-slate-400" />} {exporting === 'xlsx' ? 'Preparing…' : 'Excel'}
              </button>
            </div>
            <Button variant="primary" onClick={() => setEdit(null)}><Plus className="h-4 w-4" /> Add lead</Button>
          </>
        }
      />

      {/* ---------- shortlist: search, sort, "must have" chips, more filters ---------- */}
      <div className="card mb-5 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 p-4 sm:p-5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50/60 pl-11 pr-4 text-sm text-slate-900 transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
              placeholder="Search name, phone, email, address, category, note…"
              aria-label="Search leads"
              value={qText}
              onChange={(e) => onSearch(e.target.value)}
            />
          </div>
          <label className="relative flex items-center">
            <ArrowDownWideNarrow className="pointer-events-none absolute left-3.5 h-4 w-4 text-indigo-500" aria-hidden="true" />
            <span className="sr-only">Sort</span>
            <select
              className="h-11 cursor-pointer appearance-none rounded-full border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-slate-700 shadow-[0_1px_2px_rgba(24,22,42,0.04)] transition hover:border-indigo-200 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              aria-label="Sort"
              value={`${filters.sort}:${filters.dir}`}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(':');
                setFilters({ sort, dir });
              }}
            >
              {SORT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          </label>
          <button
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition',
              moreOpen ? 'bg-indigo-600 text-white shadow-glow' : 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/20',
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters
            <ChevronDown className={cn('h-4 w-4 transition-transform', moreOpen && 'rotate-180')} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetAll}
            disabled={!changed}
            title={changed ? 'Clear every filter and the sort' : 'Nothing to reset'}
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:bg-rose-500/10"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset
          </button>
        </div>

        {/* must have */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3 dark:border-white/[0.06] dark:bg-white/[0.02] sm:px-5">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Must have</span>
          {CHIPS.map(([k, label, Icon, tone]) => {
            const on = needs.includes(k);
            return (
              <button
                key={k}
                onClick={() => toggleNeed(k)}
                aria-pressed={on}
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-1.5 text-sm font-semibold transition hover:-translate-y-px',
                  on ? CHIP_ON[tone] : 'border-slate-200 bg-white text-slate-600 shadow-[0_1px_2px_rgba(24,22,42,0.04)] hover:border-indigo-200 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300',
                )}
              >
                <MiniTile icon={on ? Check : Icon} tone={tone} />
                {label}
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] tabular-nums', on ? 'bg-white/60 dark:bg-white/10' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400')}>
                  {counts ? formatNumber(counts[k]) : '…'}
                </span>
              </button>
            );
          })}
          <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button
            onClick={toggleNone}
            aria-pressed={filters.has === 'none'}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-full border pl-1.5 pr-1.5 text-sm font-semibold transition hover:-translate-y-px',
              filters.has === 'none' ? CHIP_ON.slate : 'border-dashed border-slate-300 bg-white/60 text-slate-500 hover:border-slate-400 dark:border-white/15 dark:bg-transparent',
            )}
          >
            <MiniTile icon={PhoneOff} tone="slate" /> No contact
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums text-slate-500 dark:bg-white/10 dark:text-slate-400">{counts ? formatNumber(counts.none) : '…'}</span>
          </button>
        </div>

        {/* keyword, status, followers, ads, date, category… */}
        {(moreOpen || SELECTS(meta).some(([k]) => filters[k]) || filters.cat) && (
          <div className="grid gap-4 border-t border-slate-100 bg-gradient-to-b from-slate-50/60 to-transparent px-4 py-5 dark:border-white/[0.06] dark:from-white/[0.02] sm:px-5 lg:grid-cols-3">
            {FILTER_GROUPS.map((g) => {
              const sel = SELECTS(meta).filter(([k]) => g.keys.includes(k));
              const on = sel.filter(([k]) => filters[k]).length + (g.title === 'The business' && filters.cat ? 1 : 0);
              return (
                <fieldset key={g.title} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(24,22,42,0.04)] dark:border-white/10 dark:bg-white/[0.03]">
                  <legend className="sr-only">{g.title}</legend>
                  <div className="mb-3 flex items-center gap-2.5">
                    <MiniTile icon={g.icon} tone={g.tone} className="h-8 w-8 rounded-xl" />
                    <p className="text-[14px] font-bold text-slate-900 dark:text-white">{g.title}</p>
                    {on > 0 && <span className="ml-auto rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{on} on</span>}
                  </div>
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-3">
                    {sel.map(([k, all, opts]) => (
                      <label key={k} className="min-w-0">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">{FILTER_LABEL[k] || all}</span>
                        <select
                          className={cn(
                            'h-10 w-full cursor-pointer truncate rounded-xl border bg-white px-3 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:bg-white/5 dark:text-slate-200',
                            filters[k] ? 'border-indigo-300 bg-indigo-50/70 font-semibold text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-200' : 'border-slate-200 dark:border-white/10',
                          )}
                          aria-label={FILTER_LABEL[k] || all}
                          value={filters[k]}
                          onChange={(e) => setFilter(k, e.target.value)}
                        >
                          <option value="">{all}</option>
                          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                    ))}
                    {g.title === 'The business' && (
                      <label className="col-span-2 min-w-0">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Category</span>
                        <input
                          key={`cat-${filters.cat}`}
                          className={cn('h-10 w-full rounded-xl border bg-white px-3 text-[13px] text-slate-700 transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:bg-white/5 dark:text-slate-200', filters.cat ? 'border-indigo-300 bg-indigo-50/70 font-semibold dark:bg-indigo-500/10' : 'border-slate-200 dark:border-white/10')}
                          placeholder="Contains… e.g. Restaurant (Enter)"
                          aria-label="Category"
                          defaultValue={filters.cat}
                          onKeyDown={(e) => e.key === 'Enter' && setFilter('cat', e.currentTarget.value.trim())}
                          onBlur={(e) => e.target.value.trim() !== filters.cat && setFilter('cat', e.target.value.trim())}
                        />
                      </label>
                    )}
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}

        {/* result line + active filters */}
        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm dark:border-white/[0.06] sm:px-5">
            <span className="text-xs font-semibold text-slate-500">Active:</span>
            {active.map(([key, label]) => (
              <button
                key={key}
                onClick={() => removeActive(key)}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100 transition hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/20"
                title="Remove this filter"
              >
                {label} <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
            <button onClick={clearAll} className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-rose-600 hover:underline">
              Clear all
            </button>
            <span className="ml-auto hidden text-xs text-slate-400 md:inline">Excel / CSV export only these</span>
          </div>
        )}
      </div>

      {/* the count, and the selection's actions */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-sm text-slate-500">
          <b className="font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{data ? formatNumber(total) : '…'}</b>{' '}
          {active.length ? `matching lead${total === 1 ? '' : 's'}` : 'leads'}
        </p>
        {total > 0 && <p className="text-xs tabular-nums text-slate-400">Showing {formatNumber(from)}–{formatNumber(to)}</p>}
      </div>

      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl bg-slate-900 p-2 pl-4 text-white shadow-dropdown ring-1 ring-white/10 dark:bg-slate-800">
          <b className="pr-1 text-sm">{selected.size} selected</b>
          <select className="h-9 rounded-xl border-0 bg-white/10 px-3 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 [&>option]:text-slate-900" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} aria-label="Status for selected">
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" onClick={() => bulk('status')} className="h-9 rounded-xl bg-white px-3 text-sm font-semibold text-slate-900 transition hover:bg-indigo-50">Set status</button>
          <button type="button" onClick={() => bulk('rescrape')} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-semibold transition hover:bg-white/20"><RotateCw className="h-3.5 w-3.5" /> Re-scrape</button>
          <button type="button" onClick={() => setConfirmDel(true)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-500/90 px-3 text-sm font-semibold transition hover:bg-rose-500"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
          <button type="button" onClick={() => setSelected(new Set())} aria-label="Clear the selection" className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* leads found but not paid for: locked until credits unlock them */}
      {data?.locked > 0 && <LockedStrip count={data.locked} className="mb-3" />}

      {!data ? (
        <Skeleton className="h-96" />
      ) : !items.length ? (
        <EmptyState
          icon={Users}
          title="No leads found"
          text={active.length ? 'No lead matches all of these filters together.' : 'Start a new search to find leads.'}
          action={active.length ? <Button onClick={clearAll}><X className="h-4 w-4" /> Clear all filters</Button> : null}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] table-fixed text-sm">
              <colgroup>
                <col className="w-12" />
                <col className="w-[23%]" />
                <col className="w-[18%]" />
                <col className="w-[21%]" />
                <col className="w-[11%]" />
                <col className="w-[124px]" />
                <col />
                <col className="w-14" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200/70 bg-gradient-to-b from-slate-50 to-white text-left text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400 dark:border-white/[0.06] dark:from-white/[0.04] dark:to-transparent dark:text-slate-500">
                  <th className="py-3.5 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allSel}
                      onChange={(e) => setSelected((s) => { const n = new Set(s); selectable.forEach((l) => (e.target.checked ? n.add(l.pageId) : n.delete(l.pageId))); return n; })}
                      className="h-4 w-4 cursor-pointer rounded accent-indigo-600"
                    />
                  </th>
                  <th className="px-3 py-3.5">Business</th>
                  <th className="px-3 py-3.5">Contact</th>
                  <th className="px-3 py-3.5">Ads &amp; activity</th>
                  <th className="px-3 py-3.5">Website</th>
                  <th className="px-3 py-3.5">Status</th>
                  <th className="px-3 py-3.5">Notes</th>
                  <th className="px-3 py-3.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80 dark:divide-white/[0.05]">
                {items.map((l) => {
                  const link = pageLink(l);
                  const open = expanded === l.pageId;
                  const days = runDays(l.firstAdDate);
                  const extraWa = (l.whatsapp || []).filter((w) => !(l.phones || []).some((p) => p.replace(/\D/g, '').slice(-10) === w.replace(/\D/g, '').slice(-10)));
                  const hasWa = (p) => (l.whatsapp || []).some((w) => w.replace(/\D/g, '').slice(-10) === p.replace(/\D/g, '').slice(-10));
                  // the row shows 2 phones and 2 emails; the rest (and the ad details) when it is opened
                  const more = Math.max(0, (l.phones || []).length - 2) + Math.max(0, (l.emails || []).length - 2) + Math.max(0, extraWa.length - 1);
                  // not paid for yet: the server sent no name, link or contact — a blurred row with Unlock
                  if (l.locked || l.unavailable) {
                    return (
                      <tr key={l.pageId} className="align-top bg-slate-50/40 dark:bg-white/[0.015]">
                        <td className="py-3 pl-5 pr-2"><Lock className="mt-1 h-4 w-4 text-slate-300 dark:text-slate-600" aria-label="Locked" /></td>
                        <td className="px-3 py-4">
                          <div className="flex gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-slate-400 dark:bg-white/10" aria-hidden="true"><Lock className="h-4 w-4" /></span>
                            <div className="min-w-0 space-y-1.5">
                              <LockedCell unavailable={l.unavailable} />
                              <p className="truncate text-xs text-slate-500">{l.category}{l.adCount ? <>{l.category ? ' · ' : ''}{l.adCount} ads</> : null}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3" colSpan={6}>{!l.unavailable && <BlurredRows rows={2} className="pt-1" />}</td>
                      </tr>
                    );
                  }
                  return (
                    <Fragment key={l.pageId}>
                      <tr className={cn('group align-top transition-colors', selected.has(l.pageId) ? 'bg-indigo-50/70 dark:bg-indigo-500/10' : open ? 'bg-indigo-50/40 dark:bg-white/[0.03]' : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]')}>
                        <td className={cn('border-l-[3px] py-4 pl-[17px] pr-2 transition-colors', selected.has(l.pageId) || open ? 'border-indigo-500' : 'border-transparent group-hover:border-indigo-300')}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${l.pageName}`}
                            checked={selected.has(l.pageId)}
                            onChange={(e) => setSelected((s) => { const n = new Set(s); e.target.checked ? n.add(l.pageId) : n.delete(l.pageId); return n; })}
                            className="mt-1 h-4 w-4 cursor-pointer rounded accent-indigo-600"
                          />
                        </td>

                        {/* business */}
                        <td className="px-3 py-4">
                          <div className="flex gap-3">
                            <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br text-[15px] font-extrabold text-white shadow-[0_8px_16px_-8px_rgba(24,22,42,0.45)] ring-1 ring-inset ring-white/25', avatarTone(l.pageName))} aria-hidden="true">
                              {initials(l.pageName)}
                            </span>
                            <div className="min-w-0">
                              {link ? (
                                <a href={link} target="_blank" rel="noreferrer" className="group/n inline-flex max-w-full items-center gap-1 text-[14.5px] font-bold leading-snug text-slate-900 hover:text-indigo-600 dark:text-white">
                                  <span className="line-clamp-2">{l.pageName || l.pageId}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-0 transition group-hover/n:opacity-100" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="line-clamp-2 font-semibold leading-snug">{l.pageName || l.pageId}</span>
                              )}
                              <p className="mt-0.5 truncate text-xs text-slate-500" title={[l.category, l.address].filter(Boolean).join(" · ")}>
                                {l.category}
                                {l.followers && <span className="font-semibold text-slate-600 dark:text-slate-300">{l.category ? ' · ' : ''}{l.followers} followers</span>}
                              </p>
                              {(l.keywords || []).length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {l.keywords.slice(0, 1).map((k) => (
                                    <button key={k} onClick={() => setFilter('kw', k)} title="Show only this keyword" className="max-w-full truncate rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100 transition hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/20">
                                      {k}
                                    </button>
                                  ))}
                                  {l.keywords.length > 1 && <span className="self-center text-[10px] text-slate-400" title={l.keywords.slice(1).join(", ")}>+{l.keywords.length - 1}</span>}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* contact */}
                        <td className="px-3 py-4">
                          <div className="space-y-1.5">
                            {(l.phones || []).slice(0, 2).map((p) => (
                              <div key={p} className="flex items-center gap-2">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300"><Phone className="h-3 w-3" aria-hidden="true" /></span>
                                <a href={`tel:${p}`} className="truncate font-semibold tabular-nums text-slate-900 hover:text-indigo-600 dark:text-slate-100">{p}</a>
                                <a href={wa(p)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${p}`} title={hasWa(p) ? 'On WhatsApp — open a chat' : 'Open a WhatsApp chat'} className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition', hasWa(p) ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300' : 'text-slate-300 opacity-0 hover:bg-emerald-50 hover:text-emerald-600 focus:opacity-100 group-hover:opacity-100 dark:text-slate-600')}>
                                  <MessageCircle className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            ))}
                            {extraWa.slice(0, 1).map((w) => (
                              <a key={w} href={wa(w)} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><MessageCircle className="h-3 w-3" aria-hidden="true" /></span>
                                <span className="truncate tabular-nums">{w}</span>
                              </a>
                            ))}
                            {(l.emails || []).slice(0, 2).map((em) => (
                              <a key={em} href={`mailto:${em}`} title={em} className="flex items-center gap-2 text-slate-700 hover:text-indigo-600 dark:text-slate-200">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300"><AtSign className="h-3 w-3" aria-hidden="true" /></span>
                                <span className="truncate">{em}</span>
                              </a>
                            ))}
                            {more > 0 && (
                              <button onClick={() => setExpanded(open ? null : l.pageId)} className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
                                {open ? "Show less" : `+${more} more`}
                              </button>
                            )}
                            {!l.phones?.length && !l.emails?.length && !extraWa.length && <span className="text-xs text-slate-400">No contact yet</span>}
                          </div>
                        </td>

                        {/* ads & activity */}
                        <td className="px-3 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AdStatusTag lead={l} onClick={() => setFilter('ads', adStatusOf(l))} />
                            <button
                              onClick={() => setExpanded(open ? null : l.pageId)}
                              aria-expanded={open}
                              title={open ? 'Hide the ads and details' : 'Show the ads and details'}
                              className={cn('inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition', open ? 'bg-indigo-600 text-white shadow-glow' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:text-indigo-700 hover:ring-indigo-200 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10')}
                            >
                              {formatNumber(l.adCount || 0)} {l.adCount === 1 ? 'ad' : 'ads'} <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden="true" />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                            {days !== null && (
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300" title={`First ad started ${l.firstAdDate}`}>
                                <Clock className="h-3 w-3 text-emerald-500" aria-hidden="true" /> {days === 0 ? 'Started today' : `${formatNumber(days)} ${days === 1 ? 'day' : 'days'} running`}
                              </span>
                            )}
                            {(l.orderVia || []).map((v) => (
                              <button key={v} onClick={() => setFilter('via', v)} title={`Takes orders via ${v} — show only these`}>
                                <Badge tone={v === 'WhatsApp' ? 'emerald' : v === 'Messenger' ? 'indigo' : 'slate'} className="px-1.5 py-0 text-[10px]">{v}</Badge>
                              </button>
                            ))}
                            {(l.adFormats || []).length > 0 && <span className="text-slate-400">{l.adFormats.join(' · ')}</span>}
                          </div>
                        </td>

                        {/* website */}
                        <td className="px-3 py-4">
                          {safeUrl(l.website) ? (
                            <a href={safeUrl(l.website)} target="_blank" rel="noreferrer" title={l.website} className="group/w inline-flex max-w-full items-center gap-1.5 font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"><Globe className="h-3 w-3" aria-hidden="true" /></span>
                              <span className="truncate">{host(l.website)}</span>
                            </a>
                          ) : null}
                          {(l.siteType || l.sitePlatform) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                              {l.siteType && <button onClick={() => setFilter('site', l.siteType)} className="hover:text-indigo-600" title="Show only these">{l.siteType}</button>}
                              {l.sitePlatform && <button onClick={() => setFilter('platform', l.sitePlatform)} className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-white/10 dark:text-slate-300" title="Show only this platform">{l.sitePlatform}</button>}
                            </div>
                          )}
                          {!safeUrl(l.website) && !l.siteType && !l.sitePlatform && <span className="text-xs text-slate-300 dark:text-slate-600">No website</span>}
                        </td>

                        {/* status */}
                        <td className="px-3 py-4">
                          <select
                            key={`st-${l.status}`}
                            aria-label="Status"
                            defaultValue={l.status}
                            onChange={(e) => patch(l, { status: e.target.value }, 'Status saved')}
                            className={cn('h-8 w-full cursor-pointer rounded-full border-0 pl-3 pr-7 text-xs font-bold ring-1 ring-inset focus:ring-2 focus:ring-indigo-500', {
                              slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
                              indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30',
                              emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:ring-emerald-500/30',
                              rose: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30',
                              amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30',
                            }[STATUS_TONE[l.status] || 'slate'])}
                          >
                            {STATUSES.map((s) => <option key={s}>{s}</option>)}
                          </select>
                        </td>

                        {/* notes */}
                        <td className="px-3 py-4">
                          {/* one line; Enter or leaving the box saves */}
                          <input
                            key={`nt-${l.notes || ''}`}
                            aria-label="Notes"
                            defaultValue={l.notes}
                            placeholder="Add a note…"
                            title={l.notes || undefined}
                            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                            onBlur={(e) => e.target.value !== (l.notes || '') && patch(l, { notes: e.target.value }, 'Note saved')}
                            className="h-8 w-full truncate rounded-lg border border-transparent bg-transparent px-2.5 text-xs text-slate-700 transition placeholder:text-slate-300 group-hover:bg-slate-50 group-hover:placeholder:text-slate-400 hover:border-slate-200 dark:group-hover:bg-white/5 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:bg-white/5 dark:text-slate-200"
                          />
                        </td>

                        {/* actions */}
                        <td className="px-2 py-3">
                          <div className="flex flex-col items-center gap-1">
                            <button onClick={() => setEdit(l)} aria-label="Edit lead" title="Edit lead" className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 opacity-0 transition focus:opacity-100 group-hover:opacity-100 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-white/10">
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {/* "done" is the normal case — only the others are worth a badge */}
                            {l.scrapeStatus !== 'done' && <Badge tone={SCRAPE_TONE[l.scrapeStatus] || 'slate'} className="px-1.5 text-[9px]">{l.scrapeStatus === 'pending' ? 'waiting' : l.scrapeStatus}</Badge>}
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-gradient-to-b from-indigo-50/50 to-transparent dark:from-white/[0.03]">
                          <td colSpan={8} className="px-5 py-5">
                            {/* what the row leaves out: every contact, the address, the best ad line, offers and prices */}
                            {(more > 0 || l.address || l.ins?.bestHook || (l.ins?.offers || []).length > 0 || l.ins?.priceMin != null) && (
                              <div className="mb-4 grid gap-3 text-xs sm:grid-cols-2">
                                {more > 0 && (
                                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                                    {(l.phones || []).slice(2).map((p) => <a key={p} href={`tel:${p}`} className="inline-flex items-center gap-1 tabular-nums hover:text-indigo-600"><Phone className="h-3 w-3" aria-hidden="true" />{p}</a>)}
                                    {extraWa.slice(1).map((w) => <a key={w} href={wa(w)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 tabular-nums text-emerald-700 hover:underline dark:text-emerald-300"><MessageCircle className="h-3 w-3" aria-hidden="true" />{w}</a>)}
                                    {(l.emails || []).slice(2).map((em) => <a key={em} href={`mailto:${em}`} className="inline-flex items-center gap-1 hover:text-indigo-600"><AtSign className="h-3 w-3" aria-hidden="true" />{em}</a>)}
                                  </div>
                                )}
                                {l.address && (
                                  <p className="flex items-start gap-1 text-slate-500"><MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />{l.address}</p>
                                )}
                                {l.ins?.bestHook && (
                                  <p className="rounded-xl bg-white px-3 py-2 italic leading-snug text-slate-600 ring-1 ring-inset ring-slate-100 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10" title="Opening line of its longest-running ad">
                                    “{l.ins.bestHook}”
                                  </p>
                                )}
                                {((l.ins?.offers || []).length > 0 || l.ins?.priceMin != null) && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {(l.ins?.offers || []).map((o) => (
                                      <button key={o} onClick={() => setFilter('offer', o)} title={`Offers ${o} — show only these`}>
                                        <Badge tone="amber" className="px-1.5 py-0 text-[10px]">{o}</Badge>
                                      </button>
                                    ))}
                                    {l.ins?.priceMin != null && (
                                      <span className="font-semibold text-slate-500">
                                        ৳{l.ins.priceMin.toLocaleString('en')}{l.ins.priceMax !== l.ins.priceMin ? ` – ৳${l.ins.priceMax.toLocaleString('en')}` : ''}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                            {(l.adHistory || []).length > 0 && (
                              <div className="mb-4 max-w-md rounded-xl bg-white p-3 ring-1 ring-inset ring-slate-100 dark:bg-white/5 dark:ring-white/10">
                                <p className="mb-2 text-xs font-semibold text-slate-500">Ads running per month — last 12 months</p>
                                <AdMonths history={l.adHistory} tall />
                              </div>
                            )}
                            <LeadDetails pageId={l.pageId} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* pages */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-sm text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <span className="flex items-center gap-3">
              <span className="tabular-nums">{formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}</span>
              <select className="h-8 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300" aria-label="Rows per page" value={per} onChange={(e) => { setPer(Number(e.target.value)); setPage(1); }}>
                {[50, 100, 200].map((n) => <option key={n} value={n}>{n} per page</option>)}
              </select>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs tabular-nums">Page {page} of {formatNumber(Math.max(1, Math.ceil(total / per)))}</span>
              <Button size="sm" className="rounded-full" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /> Prev</Button>
              <Button size="sm" className="rounded-full" disabled={to >= total} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? 'Edit lead' : 'Add lead'} width="max-w-2xl">
        {edit !== undefined && <LeadForm lead={edit} onClose={() => setEdit(undefined)} onSaved={load} />}
      </Modal>
      <Modal
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title={`Delete ${selected.size} leads?`}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setConfirmDel(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { setConfirmDel(false); bulk('delete'); }}><Trash2 className="h-4 w-4" /> Delete</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">The leads and their ads will be removed everywhere — every project, sheet and export. This cannot be undone.</p>
      </Modal>
    </div>
  );
}

const fileSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const duration = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

/** Inside the export toast: how far the file is (leads of total, then the ads for Excel), and for how long. */
function ExportProgress({ job, started }) {
  const secs = Math.round((Date.now() - started) / 1000);
  const leadsPct = job.total ? Math.min(100, Math.round((job.leads / job.total) * 100)) : 0;
  const onAds = job.phase === 'ads' || job.phase === 'saving';
  const pct = job.kind === 'xlsx' ? (onAds ? 60 + (job.phase === 'saving' ? 35 : 0) : Math.round(leadsPct * 0.6)) : leadsPct;
  return (
    <div className="mt-1 w-64 max-w-full">
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn('h-full rounded-full bg-indigo-600 transition-[width] duration-700', onAds && 'animate-pulse')} style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <div className="mt-1.5 text-xs tabular-nums text-slate-500">
        {job.phase === 'saving'
          ? 'Saving the workbook…'
          : onAds
            ? `Leads done · ads ${formatNumber(job.ads)} so far`
            : `Leads ${formatNumber(job.leads)} of ${formatNumber(job.total)} (${leadsPct}%)`}
        {' · '}
        {duration(secs)}
      </div>
      <div className="text-[11px] text-slate-400">No row limit — big files take a few minutes. You can keep working.</div>
    </div>
  );
}
