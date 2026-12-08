import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowDownWideNarrow, ArrowLeft, ArrowUp, ChevronRight, ExternalLink, FolderOpen, FolderPlus, FilePlus2, HardDrive, LayoutGrid, List,
  Pencil, Play, RefreshCw, Search, Trash2, RotateCw, Plus, Globe2, Lightbulb, Link2, Radar, Users, Phone, MousePointerClick, MoreHorizontal, Lock, Crown, Sparkles,
} from 'lucide-react';
import { api, kickExtension } from '../lib/api';
import { useFolderNav } from '../lib/nav';
import { clockTime, cn, fmtDate, formatNumber, PHASE, timeAgo } from '../lib/utils';
import { Badge, Button, EmptyState, Modal, Progress, PromptModal, Skeleton } from '../components/ui';
import { FolderIcon, SheetIcon } from '../components/FileIcons';
import { Icon3D } from '../components/BrandIcons';
import CountryPicker, { CountryFlag, countryName } from '../components/CountryPicker';
import { AdStatusCounts, useAdCheck } from '../components/AdCheck';

const VIEW_KEY = 'fblf_view';
const PAGE_STEP = 120; // projects drawn at a time
const SORT_KEY = 'fblf_project_sort';
const ADVIEW_KEY = 'fblf_project_adview';
// The projects page by Ad Library data: every lead, only the leads we have Ad Library data for (seen in a search
// or checked: live / ran / none), or only the leads never checked. Tiles count that group; opening one shows those leads.
const AD_VIEWS = {
  all: { label: 'All leads' },
  with: { label: 'With Ad Library data', ads: 'live,ran,none', word: 'with ad data' },
  without: { label: 'No Ad Library data', ads: 'unchecked', word: 'no ad data' },
};
const withAdData = (p) => (p.adLive || 0) + (p.adRan || 0) + (p.adNone || 0);
// How the project folders are ordered. `rank` = show #1, #2, #3… on the tiles (it means "biggest first").
const byTime = (i) => new Date(i.createdAt || 0).getTime();
const SORTS = {
  contacts: { label: 'Most contacts first', rank: true, cmp: (a, b) => (b.withContact || 0) - (a.withContact || 0) || (b.leads || 0) - (a.leads || 0) },
  leads: { label: 'Most leads first', rank: true, cmp: (a, b) => (b.leads || 0) - (a.leads || 0) || (b.withContact || 0) - (a.withContact || 0) },
  fewest: { label: 'Fewest leads first', cmp: (a, b) => (a.leads || 0) - (b.leads || 0) },
  newest: { label: 'Newest first', cmp: (a, b) => byTime(b) - byTime(a) },
  oldest: { label: 'Oldest first', cmp: (a, b) => byTime(a) - byTime(b) },
  name: { label: 'Name A → Z', cmp: (a, b) => a.name.localeCompare(b.name) },
};
const MEDAL = ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-950'];
const adLibUrl = (p) =>
  `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${p.country}&media_type=all&q=${encodeURIComponent(p.keyword)}&search_type=keyword_unordered`;

function subtitle(item) {
  if (item.type === 'project' && item.adView) return `${formatNumber(item.leads)} ${item.adView} · of ${formatNumber(item.allLeads)} leads`;
  if (item.type === 'project') return `${formatNumber(item.leads)} leads · ${formatNumber(item.withContact)} contact`;
  if (item.type === 'folder') return `${item.count} item${item.count === 1 ? '' : 's'}`;
  return `${formatNumber(item.count)} ${item.kind === 'ads' ? 'ads' : 'rows'}`;
}

/** "● 80 live · ● 12 ran · ● 40 no ad data" under a project — its leads by ad status (adCheck.js); "no ad data" = never checked. */
function ProjectAdLine({ item, className }) {
  const unchecked = Math.max(0, (item.allLeads ?? item.leads ?? 0) - withAdData(item));
  const parts = [
    ['adLive', 'live', 'bg-emerald-500'],
    ['adRan', 'ran before', 'bg-amber-500'],
    ['adNone', 'no ads', 'bg-slate-400'],
    ['unchecked', 'no ad data', 'bg-white ring-1 ring-slate-300 dark:bg-transparent dark:ring-white/30'],
  ].map(([k, label, dot]) => [k, label, dot, k === 'unchecked' ? unchecked : item[k]]).filter((p) => p[3] > 0);
  if (item.type !== 'project' || !parts.length) return null;
  return (
    <span className={cn('flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400', className)}>
      {parts.map(([k, label, dot, n]) => (
        <span key={k} className="inline-flex items-center gap-1 tabular-nums">
          <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden="true" />
          {formatNumber(n)} {label}
        </span>
      ))}
    </span>
  );
}

/** Four numbers over the projects: how many, leads, with contact, running ads — each with a glossy icon. */
function ProjectTotals({ projects, adData }) {
  const sum = (k) => projects.reduce((n, p) => n + (p[k] || 0), 0);
  const leads = sum('leads');
  const contact = sum('withContact');
  const live = sum('adLive');
  const busy = projects.filter((p) => p.phase && p.phase !== 'done').length;
  const tiles = [
    { icon: FolderOpen, tone: 'brand', label: 'Projects', value: formatNumber(projects.length), hint: busy ? `${formatNumber(busy)} working now` : 'All caught up' },
    { icon: Users, tone: 'sky', label: 'Leads', value: formatNumber(leads), hint: 'Across every project' },
    { icon: Phone, tone: 'emerald', label: 'With contact', value: formatNumber(contact), hint: leads ? `${Math.round((contact / leads) * 100)}% of the leads` : '—' },
    ...(adData ? [{ icon: Radar, tone: 'amber', label: 'Running ads now', value: formatNumber(live), hint: leads ? `${Math.round((live / leads) * 100)}% advertising today` : '—' }] : []),
  ];
  return (
    <div className={cn('mb-4 grid grid-cols-2 gap-3', tiles.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {tiles.map((t) => (
        <div key={t.label} className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(24,22,42,0.04),0_10px_24px_-20px_rgba(24,22,42,0.3)] dark:border-white/10 dark:bg-white/[0.03]">
          <Icon3D icon={t.icon} tone={t.tone} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-slate-500 dark:text-slate-400">{t.label}</p>
            <p className="font-display text-[22px] font-extrabold leading-tight tabular-nums text-slate-900 dark:text-white">{t.value}</p>
            <p className="truncate text-[11px] text-slate-400">{t.hint}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ItemIcon({ item, size }) {
  if (item.type === 'sheet') return <SheetIcon size={size} tone={item.kind === 'ads' ? 'blue' : 'green'} />;
  return <FolderIcon size={size} peek={item.type === 'project' ? item.leads > 0 : item.count > 0} accent={item.type === 'project'} />;
}

// #1 gold, #2 silver, #3 bronze, the rest plain
function RankBadge({ rank, className }) {
  return (
    <span
      title={`#${rank}`}
      className={cn(
        'inline-flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums shadow-sm',
        MEDAL[rank - 1] || 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300',
        className,
      )}
    >
      #{rank}
    </span>
  );
}

// ---------------- "Remove empty projects" ----------------
/**
 * The empty projects as a list to check before removing: each with what is (not) in it and a link that opens
 * the folder in a new tab, ticked by default — untick the ones to keep.
 */
function EmptyProjectsModal({ open, projects, busy, onClose, onRemove }) {
  const [picked, setPicked] = useState(() => new Set());
  useEffect(() => {
    if (open) setPicked(new Set(projects.map((p) => p.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const all = picked.size === projects.length;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${formatNumber(projects.length)} empty projects`}
      width="max-w-2xl"
      footer={
        <>
          <span className="mr-auto self-center text-xs text-slate-500">{formatNumber(picked.size)} of {formatNumber(projects.length)} selected</span>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" loading={busy} disabled={!picked.size} onClick={() => onRemove([...picked])}>
            <Trash2 className="h-4 w-4" /> Remove {formatNumber(picked.size)}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">
        These projects have <b>0 leads</b>. Open one to check it — untick the ones you want to keep. Projects still searching, and projects
        with a sheet you typed into, are never listed here.
      </p>
      <div className="mt-3 flex items-center justify-between text-xs">
        <button type="button" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400" onClick={() => setPicked(all ? new Set() : new Set(projects.map((p) => p.id)))}>
          {all ? 'Select none' : 'Select all'}
        </button>
        <span className="text-slate-400">Open ↗ opens the folder in a new tab</span>
      </div>
      <ul className="mt-2 max-h-[52vh] divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 dark:divide-white/5 dark:border-white/10">
        {projects.map((p) => (
          <li key={p.id} className={cn('flex items-center gap-3 px-3 py-2.5 transition-colors', picked.has(p.id) ? 'bg-rose-50/50 dark:bg-rose-500/5' : 'bg-white dark:bg-slate-900')}>
            <input
              type="checkbox"
              checked={picked.has(p.id)}
              onChange={() => toggle(p.id)}
              aria-label={`Remove ${p.name}`}
              className="h-4 w-4 shrink-0 rounded accent-rose-600"
            />
            <FolderIcon size={34} peek={false} accent className="shrink-0" />
            <button type="button" onClick={() => toggle(p.id)} className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {p.name} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/10">{p.country}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                <span className="font-semibold text-rose-600">0 leads</span> · {formatNumber(p.ads)} ads · {p.searches} search{p.searches === 1 ? '' : 'es'} · created {timeAgo(p.createdAt)}
              </p>
            </button>
            <a
              href={`/projects/${p.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// ---------------- context menu ----------------
function ContextMenu({ menu, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => !ref.current?.contains(e.target) && onClose();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    window.addEventListener('scroll', onClose, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', onClose, true);
    };
  }, [menu, onClose]);
  return (
    <AnimatePresence>
      {menu && (
        <motion.div
          ref={ref}
          role="menu"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{ duration: 0.12 }}
          style={{ left: Math.min(menu.x, window.innerWidth - 220), top: Math.min(menu.y, window.innerHeight - menu.actions.length * 40 - 16) }}
          className="fixed z-50 w-52 origin-top-left rounded-xl border border-slate-200 bg-white p-1.5 shadow-dropdown dark:border-white/10 dark:bg-slate-900"
        >
          {menu.actions.map((a, i) =>
            a === '-' ? (
              <div key={i} className="my-1 h-px bg-slate-100 dark:bg-white/10" />
            ) : (
              <button
                key={a.label}
                role="menuitem"
                onClick={() => {
                  onClose();
                  a.run();
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors',
                  a.danger ? 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5',
                )}
              >
                <a.icon className="h-4 w-4 opacity-70" aria-hidden="true" />
                <span className="flex-1">{a.label}</span>
                {a.hint && <kbd className="text-[10px] font-semibold text-slate-400">{a.hint}</kbd>}
              </button>
            ),
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------- details pane ----------------
/** Confirm dialog. For a project it first shows exactly what will be removed everywhere. */
function DeleteModal({ item, onClose, onConfirm }) {
  const [impact, setImpact] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setImpact(null);
    if (item?.type === 'project') api(`/projects/${item.id}/impact`).then(setImpact).catch(() => {});
  }, [item]);
  const go = async () => {
    setBusy(true);
    await onConfirm(item);
    setBusy(false);
    onClose();
  };
  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title={item?.type === 'project' ? 'Delete the whole project?' : 'Delete?'}
      width="max-w-md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={go}>
            {!busy && <Trash2 className="h-4 w-4" />} {item?.type === 'project' ? 'Delete everything' : 'Delete'}
          </Button>
        </>
      }
    >
      {item?.type === 'project' ? (
        <div className="text-sm text-slate-600 dark:text-slate-300">
          <p>
            <b>"{item.name}"</b> and everything in it will be removed <b>everywhere</b> — All Leads, sheets and Excel/Sheet exports:
          </p>
          {impact ? (
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {[
                ['Leads', impact.leads],
                ['Ads', impact.ads],
                ['Searches', impact.searches],
                ['Folders & sheets', impact.items],
              ].map(([k, v]) => (
                <li key={k} className="rounded-xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
                  <span className="block font-display text-lg font-extrabold tabular-nums text-rose-700 dark:text-rose-300">{formatNumber(v)}</span>
                  <span className="text-xs text-rose-700/80 dark:text-rose-300/80">{k}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="mt-3 h-24" />
          )}
          {impact?.shared > 0 && <p className="mt-3 text-xs text-slate-500">{impact.shared} leads also belong to another project — they stay there and are only removed from this one.</p>}
          <p className="mt-3 text-xs font-semibold text-rose-600">This cannot be undone.</p>
        </div>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <b>"{item?.name}"</b> {item?.type === 'folder' ? 'folder and every sheet inside it will be deleted.' : 'sheet and all edits in it will be deleted.'}{' '}
          <span className="text-slate-500">(The leads stay in the project — to delete a lead completely, delete its row in a sheet.)</span>
        </p>
      )}
    </Modal>
  );
}

function ProjectDetails({ project, onCollect, onDelete, onContinue, adKey, tracker }) {
  if (!project) return null;
  const phase = PHASE[project.phase] || PHASE.done;
  // a limited account: leads/withContact count only the paid leads; `found` = every lead found, `locked` = not paid yet
  const found = project.found ?? project.leads;
  const locked = project.locked || 0;
  const scraped = Math.max(0, found - project.pending);
  const links = project.source === 'links';
  return (
    <div className="card sticky top-24 overflow-hidden">
      <div className="relative flex flex-col items-center bg-gradient-to-br from-indigo-50 via-white to-violet-50 px-5 pb-5 pt-6 text-center dark:from-indigo-500/10 dark:via-slate-900 dark:to-violet-500/10">
        <FolderIcon size={88} peek={project.leads > 0} accent />
        <h2 className="mt-3 font-display text-lg font-extrabold leading-tight">{project.name}</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          {links ? (
            <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-300"><Link2 className="h-3.5 w-3.5" /> Pasted links</span>
          ) : (
            <><CountryFlag code={project.country} className="mr-1 inline-block h-3 w-3.5 align-[-2px]" />{countryName(project.country)} · {project.runs} search run{project.runs === 1 ? '' : 's'}</>
          )}
        </p>
        <Badge tone={phase.tone} dot={project.phase === 'done' ? true : 'pulse'} className="mt-3">
          {phase.label}
        </Badge>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-slate-100 dark:bg-white/5">
        {[
          ['Leads', project.leads],
          ['With contact', project.withContact],
          links ? ['Read', scraped] : ['Ads', project.ads],
          locked ? ['Locked', locked, true] : ['In queue', project.pending],
        ].map(([k, v, lock]) => (
          <div key={k} className="bg-white p-3.5 dark:bg-slate-900">
            <dt className={cn('flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider', lock ? 'text-indigo-500' : 'text-slate-400')}>
              {lock && <Lock className="h-3 w-3" aria-hidden="true" />}{k}
            </dt>
            <dd className={cn('mt-0.5 font-display text-xl font-extrabold tabular-nums', lock && 'text-indigo-600 dark:text-indigo-300')}>{formatNumber(v)}</dd>
          </div>
        ))}
      </dl>
      {locked > 0 && (
        <div className="border-b border-slate-100 p-4 dark:border-white/5">
          <p className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">{formatNumber(locked)} more lead{locked === 1 ? '' : 's'} locked</p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">1 credit unlocks 1 lead.</p>
          <Link to="/billing" className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-indigo-500 to-indigo-600 text-[13px] font-bold text-white shadow-glow">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Buy credits
          </Link>
        </div>
      )}
      {tracker && <div className="border-b border-slate-100 p-4 dark:border-white/5">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ad status</p>
          {/* checking (and every past check) lives in the Ad Tracker now */}
          <Link
            to={`/ad-tracker?project=${project.id}`}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30"
            title="Check this project's pages again and see every past check"
          >
            <Radar className="h-3.5 w-3.5" aria-hidden="true" /> Ad Tracker
          </Link>
        </div>
        <AdStatusCounts projectId={project.id} refreshKey={adKey} />
      </div>}
      <div className="space-y-3 p-4">
        <div>
          <div className="mb-1.5 flex justify-between text-xs font-medium text-slate-500">
            <span>{locked ? 'Leads unlocked' : 'Pages scraped'}</span>
            <span className="tabular-nums">{locked ? `${project.leads}/${found}` : `${scraped}/${found}`}</span>
          </div>
          <Progress value={found ? ((locked ? project.leads : scraped) / found) * 100 : 0} />
        </div>
        {project.stopped > 0 && (
          <Button variant="primary" className="w-full" onClick={onContinue}>
            <Play className="h-4 w-4" /> Restart {project.stopped} stopped pages
          </Button>
        )}
        {links ? (
          <Link to="/links" className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
            <Link2 className="h-4 w-4" /> Paste more links
          </Link>
        ) : (
          <>
            {project.insightsLocked ? (
              <Link to="/billing" title="Ad insights come with a paid plan" className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-500 ring-1 ring-inset ring-slate-200 transition hover:text-amber-700 hover:ring-amber-300 dark:bg-white/5 dark:ring-white/10">
                <Lock className="h-4 w-4" /> Ad insights <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30"><Crown className="h-3 w-3" /> Upgrade</span>
              </Link>
            ) : (
              <Link to={`/projects/${project.id}/insights`} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
                <Lightbulb className="h-4 w-4" /> Ad insights — hooks, offers, prices
              </Link>
            )}
            <Button variant="soft" className="w-full" onClick={onCollect}>
              <RotateCw className="h-4 w-4" /> Collect more ads
            </Button>
          </>
        )}
        <Button variant="ghost" className="w-full text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10" onClick={onDelete}>
          <Trash2 className="h-4 w-4" /> Delete project
        </Button>
        {!links && (
          <a href={adLibUrl(project)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600">
            View in the Ad Library <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <p className="text-center text-[11px] text-slate-400">Created {clockTime(project.createdAt)} · {timeAgo(project.createdAt)}</p>
      </div>
    </div>
  );
}

// ---------------- main ----------------
export default function Explorer() {
  const { pid, fid } = useParams();
  const navigate = useNavigate();
  const { openTo, upTo, upClick } = useFolderNav();
  const [data, setData] = useState(null); // { project, path, items }
  const [projects, setProjects] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('');
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem(VIEW_KEY) || 'grid';
    } catch {
      return 'grid';
    }
  });
  const [sort, setSort] = useState(() => {
    try {
      const s = localStorage.getItem(SORT_KEY);
      return SORTS[s] ? s : 'newest';
    } catch {
      return 'newest';
    }
  });
  const [adView, setAdViewState] = useState(() => {
    try {
      const v = localStorage.getItem(ADVIEW_KEY);
      return AD_VIEWS[v] ? v : 'all';
    } catch {
      return 'all';
    }
  });
  const setAdView = (v) => {
    setAdViewState(v);
    try {
      localStorage.setItem(ADVIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };
  const setSortMode = (s) => {
    setSort(s);
    try {
      localStorage.setItem(SORT_KEY, s);
    } catch {
      /* ignore */
    }
  };
  const [menu, setMenu] = useState(null);
  // a running ad check (started in the Ad Tracker): its progress toast, and the counts refresh when it ends
  const [adKey, setAdKey] = useState(0);
  const adCheck = useAdCheck({ onDone: () => setAdKey((k) => k + 1) });
  const [prompt, setPrompt] = useState(null); // {title,label,initial,onSubmit}
  const [confirm, setConfirm] = useState(null); // {item}
  // "Remove empty projects": projects with 0 leads (the server decides which — see emptyProjects)
  const [empty, setEmpty] = useState(null); // { count, names }
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [removingEmpty, setRemovingEmpty] = useState(false);

  const atRoot = !pid;
  // Projects tabs: every project, the keyword searches, or the lists made from pasted links (in the address bar)
  const [params, setParams] = useSearchParams();
  const source = ['search', 'links'].includes(params.get('source')) ? params.get('source') : 'all';
  const setSource = (s) => setParams((p) => { const n = new URLSearchParams(p); if (s === 'all') n.delete('source'); else n.set('source', s); return n; }, { replace: true });
  // country filter: ?country=SA (projects are one per keyword + country, so Saudi and Bangladesh searches never mix)
  const countryF = /^[A-Z]{2,3}$/.test(params.get('country') || '') ? params.get('country') : '';
  const setCountryF = (c) => setParams((p) => { const n = new URLSearchParams(p); if (!c) n.delete('country'); else n.set('country', c); return n; }, { replace: true });

  // a project that is collecting or reading pages refreshes every 10 s, otherwise every 30 s
  const busyRef = useRef(false);
  const working = (p) => p && ['collecting', 'queued', 'scraping'].includes(p.phase);
  const load = useCallback(
    async (quiet) => {
      if (!quiet) setLoading(true);
      try {
        if (atRoot) {
          // the "empty projects" check reads every lead — only when the page opens (and after removing), not on every refresh
          const [list, e] = await Promise.all([api('/projects'), quiet ? Promise.resolve(undefined) : api('/projects/empty').catch(() => null)]);
          busyRef.current = list.some(working);
          setProjects(list);
          if (e !== undefined) setEmpty(e);
        } else {
          const d = await api(`/projects/${pid}/items${fid ? `?parent=${fid}` : ''}`);
          busyRef.current = working(d.project);
          setData(d);
        }
      } catch (e) {
        if (!quiet) toast.error(e.message);
      } finally {
        setLoading(false);
      }
    },
    [atRoot, pid, fid],
  );

  useEffect(() => {
    setSelected(null);
    setFilter('');
    load();
  }, [load]);

  const removeEmpty = async (ids) => {
    setRemovingEmpty(true);
    try {
      const r = await api('/projects/delete-empty', { method: 'POST', body: { ids } });
      toast.success(`${formatNumber(r.deleted)} empty project${r.deleted === 1 ? '' : 's'} removed`);
      setConfirmEmpty(false);
      setSelected(null);
      await load(); // the empty-projects list is checked again too
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRemovingEmpty(false);
    }
  };
  useEffect(() => {
    let timer;
    const loop = () => {
      timer = setTimeout(async () => {
        if (!document.hidden) await load(true);
        loop();
      }, busyRef.current ? 10000 : 30000);
    };
    loop();
    return () => clearTimeout(timer);
  }, [load]);

  const items = useMemo(() => {
    const list = atRoot
      ? (projects || [])
          .filter((p) => (source === 'all' || (p.source || 'search') === source) && (!countryF || p.country === countryF))
          .map((p) => {
            if (adView === 'all') return { ...p, type: 'project' };
            // count only this group: "Most leads first" then sorts by it, and empty projects drop out
            const n = adView === 'with' ? withAdData(p) : Math.max(0, (p.leads || 0) - withAdData(p));
            return { ...p, type: 'project', allLeads: p.leads || 0, leads: n, adView: AD_VIEWS[adView].word };
          })
          .filter((p) => adView === 'all' || p.leads > 0)
      : data?.items || [];
    // projects are ranked over the whole list, so "#3" stays #3 while you type in the search box
    if (atRoot) [...list].sort(SORTS[sort].cmp).forEach((p, i) => (p.rank = i + 1));
    const q = filter.trim().toLowerCase();
    const shown = q ? list.filter((i) => i.name.toLowerCase().includes(q)) : list;
    return atRoot ? shown.sort((a, b) => a.rank - b.rank) : shown;
  }, [atRoot, projects, data, filter, sort, source, countryF, adView]);
  // thousands of projects: draw the first ones, more on "Show more" (drawing 4,500 folders at once froze the page)
  const [limit, setLimit] = useState(PAGE_STEP);
  useEffect(() => setLimit(PAGE_STEP), [atRoot, pid, fid, filter, sort, source, countryF, adView]);
  const visible = useMemo(() => items.slice(0, limit), [items, limit]);
  const countOf = (s) => (projects || []).filter((p) => (s === 'all' || (p.source || 'search') === s) && (!countryF || p.country === countryF)).length;
  // projects per country, for the filter (only shown when there is more than one country)
  const countryCounts = useMemo(() => {
    const m = {};
    for (const p of projects || []) if (p.country) m[p.country] = (m[p.country] || 0) + 1;
    return m;
  }, [projects]);
  const countryCodes = Object.keys(countryCounts);
  const showRank = atRoot && SORTS[sort].rank;

  const setViewMode = (v) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };

  // ---------- actions ----------
  const open = (item) => {
    if (item.type === 'project' && item.adView) navigate(`/leads?project=${item.id}&ads=${AD_VIEWS[adView].ads}`); // just that group's leads
    else if (item.type === 'project') openTo(`/projects/${item.id}`);
    else if (item.type === 'folder') openTo(`/projects/${pid}/f/${item.id}`);
    else openTo(`/projects/${pid}/s/${item.id}`);
  };
  const goUp = () => {
    if (atRoot) return;
    const path = data?.path || [];
    if (!fid) upTo('/projects');
    else if (path.length > 1) upTo(`/projects/${pid}/f/${path[path.length - 2].id}`);
    else upTo(`/projects/${pid}`);
  };

  const rename = (item) =>
    setPrompt({
      title: 'Rename',
      label: 'New name',
      initial: item.name,
      onSubmit: async (name) => {
        await api(item.type === 'project' ? `/projects/${item.id}` : `/items/${item.id}`, { method: 'PATCH', body: { name } });
        toast.success('Renamed');
        load(true);
      },
    });
  const create = (type) =>
    setPrompt({
      title: type === 'folder' ? 'New folder' : 'New sheet',
      label: 'Name',
      initial: type === 'folder' ? 'New folder' : 'Untitled sheet',
      confirmText: 'Create',
      onSubmit: async (name) => {
        const it = await api('/items', { method: 'POST', body: { projectId: pid, parentId: fid || null, type, name } });
        toast.success(`${type === 'folder' ? 'Folder' : 'Sheet'} created`);
        await load(true);
        setSelected(it.id);
      },
    });
  const remove = async (item) => {
    const r = await api(item.type === 'project' ? `/projects/${item.id}` : `/items/${item.id}`, { method: 'DELETE' });
    toast.success(`"${item.name}" deleted`, {
      description: item.type === 'project' ? `${r.leads} leads, ${r.ads} ads and ${r.searches} searches removed everywhere` : undefined,
    });
    setSelected(null);
    if (item.type === 'project' && pid === item.id) navigate('/projects');
    else load(true);
  };
  const collectMore = async (project) => {
    try {
      await api(`/projects/${project.id}/search`, { method: 'POST', body: {} });
      kickExtension();
      toast.success(`"${project.name}" queued to search again`, { description: 'The worker opens the Ad Library within a minute.' });
      load(true);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const itemActions = (item) => [
    { label: 'Open', icon: FolderOpen, hint: 'Enter', run: () => open(item) },
    { label: 'Rename', icon: Pencil, hint: 'F2', run: () => rename(item) },
    ...(item.type === 'project' && item.source !== 'links' ? [{ label: 'Collect more ads', icon: RotateCw, run: () => collectMore(item) }] : []),
    ...(item.type === 'project' && adCheck.allowed ? [{ label: 'Ad Tracker', icon: Radar, run: () => navigate(`/ad-tracker?project=${item.id}`) }] : []),
    '-',
    { label: 'Delete', icon: Trash2, hint: 'Del', danger: true, run: () => setConfirm({ item }) },
  ];
  const backgroundActions = () =>
    atRoot
      ? [
          { label: 'New search', icon: Plus, run: () => navigate('/search?new=1') },
          { label: 'Refresh', icon: RefreshCw, run: () => load() },
        ]
      : [
          { label: 'New folder', icon: FolderPlus, run: () => create('folder') },
          { label: 'New sheet', icon: FilePlus2, run: () => create('sheet') },
          '-',
          { label: 'Refresh', icon: RefreshCw, run: () => load() },
        ];

  const onTileKey = (e, item) => {
    if (e.key === 'Enter') open(item);
    else if (e.key === 'F2') {
      e.preventDefault();
      rename(item);
    } else if (e.key === 'Delete') setConfirm({ item });
  };

  const selectedItem = items.find((i) => i.id === selected);
  // the details panel always shows the whole project (the ad-data view only changes what the tiles count)
  const detailProject = atRoot ? (selectedItem?.type === 'project' ? (selectedItem.adView ? { ...selectedItem, leads: selectedItem.allLeads, adView: undefined } : selectedItem) : null) : data?.project;
  const crumbs = [
    { label: 'Projects', to: '/projects', icon: HardDrive },
    ...(data && !atRoot ? [{ label: data.project.name, to: `/projects/${pid}` }] : []),
    ...(!atRoot ? (data?.path || []).map((p) => ({ label: p.name, to: `/projects/${pid}/f/${p.id}` })) : []),
  ];

  return (
    <div>
      {/* ---------- address bar ---------- */}
      <div className="card mb-5 flex flex-wrap items-center gap-2 p-2">
        <div className="flex items-center">
          {/* ← walks up the path (sheet → Leads → project → Projects), like the user expects — not browser
              history, which bounced between a sheet and its folder */}
          <button onClick={goUp} disabled={atRoot} aria-label="Back" title="Back to the folder above" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button onClick={goUp} disabled={atRoot} aria-label="Up one level" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white">
            <ArrowUp className="h-4 w-4" />
          </button>
          <button onClick={() => load()} aria-label="Refresh" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white">
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </button>
        </div>
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5">
          {crumbs.map((c, i) => (
            <span key={c.to} className="flex shrink-0 items-center gap-1">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
              <Link
                to={c.to}
                onClick={upClick(c.to)}
                className={cn('flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium transition hover:bg-white dark:hover:bg-white/10', i === crumbs.length - 1 ? 'text-slate-900 dark:text-white' : 'text-slate-500')}
                aria-current={i === crumbs.length - 1 ? 'page' : undefined}
              >
                {c.icon && <c.icon className="h-4 w-4 text-indigo-500" aria-hidden="true" />}
                {c.label}
              </Link>
            </span>
          ))}
        </nav>
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Search ${crumbs[crumbs.length - 1].label}`} aria-label="Filter items" className="input h-9 pl-9" />
        </div>
      </div>

      {/* ---------- the totals of every project ---------- */}
      {atRoot && projects?.length > 0 && <ProjectTotals projects={projects} adData={adCheck.allowed} />}

      {/* ---------- command bar ---------- */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {atRoot ? (
          <>
            <Button variant="primary" onClick={() => navigate('/search?new=1')}>
              <Plus className="h-4 w-4" /> New search
            </Button>
            <Button onClick={() => navigate('/links')}>
              <Link2 className="h-4 w-4 text-sky-500" /> Paste links
            </Button>
            <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-slate-900" role="tablist" aria-label="Show projects">
              {[
                ['all', 'All'],
                ['search', 'Searches'],
                ['links', 'Pasted links'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={source === k}
                  onClick={() => setSource(k)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                    source === k ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white',
                  )}
                >
                  {k === 'links' && <Link2 className="h-3.5 w-3.5" />}
                  {k === 'search' && <Search className="h-3.5 w-3.5" />}
                  {label}
                  <span className="tabular-nums text-[10px] opacity-70">{projects ? countOf(k) : ''}</span>
                </button>
              ))}
            </div>
            {adCheck.allowed && (
              <Link
                to="/ad-tracker"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-[0_1px_2px_rgba(24,22,42,0.05)] transition hover:border-emerald-200 hover:bg-emerald-50/40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                title="Leads with and without Ad Library data — check them again, see every past check"
              >
                <Radar className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Ad Tracker
              </Link>
            )}
            {(countryCodes.length > 1 || countryF) && (
              <CountryPicker
                id="project-country"
                value={countryF || '*'}
                onChange={(c) => setCountryF(c === '*' ? '' : c)}
                options={countryCodes}
                counts={countryCounts}
                allOption={['*', 'All countries']}
                className="w-52"
                buttonClassName="h-9 py-0 text-sm font-medium"
              />
            )}
            {empty?.count > 0 && (
              <Button
                variant="ghost"
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                onClick={() => setConfirmEmpty(true)}
                title="Delete every project with 0 leads (not the ones still searching)"
              >
                <Trash2 className="h-4 w-4" /> Remove empty projects ({formatNumber(empty.count)})
              </Button>
            )}
          </>
        ) : (
          <>
            <Button onClick={() => create('folder')}>
              <FolderPlus className="h-4 w-4 text-amber-500" /> New folder
            </Button>
            <Button onClick={() => create('sheet')}>
              <FilePlus2 className="h-4 w-4 text-emerald-500" /> New sheet
            </Button>
          </>
        )}
        {selectedItem && (
          <>
            <span className="mx-1 h-6 w-px bg-slate-200 dark:bg-white/10" />
            <Button variant="ghost" size="sm" onClick={() => rename(selectedItem)}>
              <Pencil className="h-3.5 w-3.5" /> Rename
            </Button>
            <Button variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setConfirm({ item: selectedItem })}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          </>
        )}
        {atRoot && (
          <label className="ml-auto flex items-center gap-2 text-xs font-medium text-slate-500" title="Show projects by Ad Library data — opening a project then lists only those leads">
            <Radar className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Ad data</span>
            <select
              value={adView}
              onChange={(e) => setAdView(e.target.value)}
              aria-label="Show projects by Ad Library data"
              className={cn(
                'h-9 rounded-xl border bg-white px-2.5 text-sm font-medium outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:bg-slate-900 dark:focus:ring-indigo-500/20',
                adView === 'all' ? 'border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-200' : 'border-emerald-300 text-emerald-800 dark:border-emerald-500/40 dark:text-emerald-200',
              )}
            >
              {Object.entries(AD_VIEWS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {atRoot && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ArrowDownWideNarrow className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sort</span>
            <select
              value={sort}
              onChange={(e) => setSortMode(e.target.value)}
              aria-label="Sort projects"
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:focus:ring-indigo-500/20"
            >
              {Object.entries(SORTS).map(([k, s]) => (
                <option key={k} value={k}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className={cn('flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-slate-900', !atRoot && 'ml-auto')} role="group" aria-label="View">
          {[
            ['grid', LayoutGrid, 'Large icons'],
            ['list', List, 'Details'],
          ].map(([v, Icon, label]) => (
            <button
              key={v}
              onClick={() => setViewMode(v)}
              aria-pressed={view === v}
              aria-label={label}
              title={label}
              className={cn('rounded-lg p-1.5 transition', view === v ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300' : 'text-slate-400 hover:text-slate-700')}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        {/* ---------- items ---------- */}
        <section
          aria-label="Files"
          className="min-h-[420px] rounded-2xl border border-slate-200 bg-white p-4 shadow-card dark:border-white/10 dark:bg-slate-900"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
          onContextMenu={(e) => {
            if (e.target.closest('[data-item]')) return;
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, actions: backgroundActions() });
          }}
        >
          {loading && !items.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center gap-2 p-3">
                  <Skeleton className="h-20 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
              ))}
            </div>
          ) : !items.length ? (
            <EmptyState
              icon={atRoot ? Globe2 : FolderOpen}
              title={filter ? 'Nothing found' : atRoot ? (source === 'links' ? 'No pasted lists yet' : 'No projects yet') : 'This folder is empty'}
              text={
                atRoot
                  ? source === 'links'
                    ? 'Paste Facebook Page links — each list becomes its own project here.'
                    : 'Start a search with a keyword. Each keyword gets its own project folder.'
                  : 'Right-click to create a new folder or sheet.'
              }
              action={
                atRoot ? (
                  source === 'links' ? (
                    <Button variant="primary" onClick={() => navigate('/links')}>
                      <Link2 className="h-4 w-4" /> Paste links
                    </Button>
                  ) : (
                    <Button variant="primary" onClick={() => navigate('/search?new=1')}>
                      <Plus className="h-4 w-4" /> New search
                    </Button>
                  )
                ) : null
              }
            />
          ) : view === 'grid' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
              {visible.map((item, i) => (
                <motion.li key={item.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.2 }}>
                  <button
                    data-item
                    onClick={() => setSelected(item.id)}
                    onDoubleClick={() => open(item)}
                    onKeyDown={(e) => onTileKey(e, item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSelected(item.id);
                      setMenu({ x: e.clientX, y: e.clientY, actions: itemActions(item) });
                    }}
                    title={`${item.name} — double-click to open${item.adView ? ` its ${formatNumber(item.leads)} leads ${item.adView}` : ''}`}
                    className={cn(
                      'group relative flex w-full flex-col items-center rounded-2xl border px-2 pb-3 pt-3 text-center transition-all duration-200',
                      selected === item.id
                        ? 'border-indigo-300 bg-indigo-50 shadow-[0_12px_28px_-18px_rgba(91,108,255,0.8)] dark:border-indigo-500/40 dark:bg-indigo-500/15'
                        : 'border-transparent hover:-translate-y-0.5 hover:border-slate-200 hover:bg-white hover:shadow-[0_14px_30px_-20px_rgba(24,22,42,0.45)] dark:hover:border-white/10 dark:hover:bg-white/5',
                    )}
                  >
                    {showRank && <RankBadge rank={item.rank} className="absolute left-2 top-2" />}
                    <span className="transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95">
                      <ItemIcon item={item} size={84} />
                    </span>
                    <span className="mt-1.5 line-clamp-2 w-full break-words text-[13px] font-semibold leading-snug text-slate-800 dark:text-slate-100">{item.name}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.type === 'project' && item.country && <CountryFlag code={item.country} className="h-3 w-3" />}
                      {subtitle(item)}
                    </span>
                    {item.type === 'project' && item.leads > 0 && (
                      <span className="mt-1.5 block h-1 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" title={`${Math.round(((item.withContact || 0) / item.leads) * 100)}% with contact`}>
                        <span className="block h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500" style={{ width: `${Math.min(100, Math.round(((item.withContact || 0) / item.leads) * 100))}%` }} />
                      </span>
                    )}
                    {adCheck.allowed && <ProjectAdLine item={item} className="mt-1" />}
                    {item.type === 'project' && item.source === 'links' && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                        <Link2 className="h-3 w-3" /> Pasted links
                      </span>
                    )}
                    {item.type === 'project' && item.phase !== 'done' && (
                      <Badge tone={PHASE[item.phase]?.tone} dot="pulse" className="mt-1.5 px-2 py-0 text-[10px]">
                        {PHASE[item.phase]?.label}
                      </Badge>
                    )}
                  </button>
                </motion.li>
              ))}
              {atRoot && !filter && (
                <li>
                  <button
                    type="button"
                    onClick={() => navigate(source === 'links' ? '/links' : '/search?new=1')}
                    className="group flex h-full min-h-[150px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 px-2 py-3 text-center transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-white/10 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/5"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 transition group-hover:scale-105 group-hover:bg-gradient-to-br group-hover:from-indigo-500 group-hover:to-violet-600 group-hover:text-white group-hover:shadow-glow dark:bg-white/10">
                      {source === 'links' ? <Link2 className="h-5 w-5" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
                    </span>
                    <span className="text-[13px] font-semibold text-slate-600 group-hover:text-indigo-700 dark:text-slate-300">{source === 'links' ? 'Paste links' : 'New search'}</span>
                    <span className="text-[11px] text-slate-400">{source === 'links' ? 'A list of Page links' : 'Any keyword'}</span>
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 dark:border-white/10">
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Contents</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Created</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr
                    key={item.id}
                    data-item
                    tabIndex={0}
                    onClick={() => setSelected(item.id)}
                    onDoubleClick={() => open(item)}
                    onKeyDown={(e) => onTileKey(e, item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSelected(item.id);
                      setMenu({ x: e.clientX, y: e.clientY, actions: itemActions(item) });
                    }}
                    className={cn('cursor-default border-b border-slate-50 transition-colors last:border-0 dark:border-white/5', selected === item.id ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'hover:bg-slate-50 dark:hover:bg-white/5')}
                  >
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2.5 font-medium">
                        {showRank && <RankBadge rank={item.rank} />}
                        <ItemIcon item={item} size={28} />
                        {item.name}
                        {item.type === 'project' && item.country && (
                          <span className="ml-1 inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-white/10" title={countryName(item.country)}>
                            <CountryFlag code={item.country} className="h-2.5 w-3" /> {item.country}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-500">{item.type === 'sheet' ? 'Sheet' : item.type === 'project' ? (item.source === 'links' ? 'Pasted links' : 'Search') : 'Folder'}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-500">
                      {subtitle(item)}
                      {adCheck.allowed && <ProjectAdLine item={item} className="mt-0.5 justify-start" />}
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2 sm:table-cell" title={fmtDate(item.createdAt)}>
                      <span className="block tabular-nums text-slate-600 dark:text-slate-300">{clockTime(item.createdAt)}</span>
                      <span className="block text-[11px] text-slate-400">{timeAgo(item.createdAt)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {items.length > visible.length && (
            <div className="mt-4 flex flex-col items-center gap-1">
              <Button onClick={() => setLimit((n) => n + PAGE_STEP)}>Show more</Button>
              <span className="text-[11px] tabular-nums text-slate-400">
                Showing {formatNumber(visible.length)} of {formatNumber(items.length)} — or type in the search box
              </span>
            </div>
          )}
        </section>

        {/* ---------- details ---------- */}
        <aside className="hidden lg:block" aria-label="Details">
          {detailProject ? (
            <ProjectDetails
              project={detailProject}
              onCollect={() => collectMore(detailProject)}
              adKey={adKey}
              tracker={adCheck.allowed}
              onDelete={() => setConfirm({ item: { ...detailProject, type: 'project' } })}
              onContinue={async () => {
                try {
                  const r = await api(`/projects/${detailProject.id}/continue`, { method: 'POST' });
                  toast.success(`${r.pages} pages queued again`);
                  load(true);
                } catch (e) {
                  toast.error(e.message);
                }
              }}
            />
          ) : (
            <div className="card sticky top-24 overflow-hidden p-0">
              <div className="flex flex-col items-center bg-gradient-to-b from-indigo-50/80 to-transparent px-6 pb-4 pt-6 text-center dark:from-indigo-500/10">
                <FolderIcon size={72} />
                <p className="mt-3 text-[15px] font-bold text-slate-900 dark:text-white">Pick a project</p>
                <p className="mt-1 text-xs text-slate-500">Its numbers, ad status and actions show up here.</p>
              </div>
              <ul className="space-y-2.5 px-5 pb-5 pt-1 text-[12.5px] text-slate-600 dark:text-slate-300">
                {[
                  [MousePointerClick, 'Click once', 'see the details'],
                  [FolderOpen, 'Double-click', 'open its sheets'],
                  [MoreHorizontal, 'Right-click', 'rename, delete and more'],
                ].map(([I, a, b]) => (
                  <li key={a} className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300">
                      <I className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span><b className="font-semibold text-slate-800 dark:text-slate-100">{a}</b> — {b}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <ContextMenu menu={menu} onClose={() => setMenu(null)} />
      <PromptModal
        open={!!prompt}
        title={prompt?.title}
        label={prompt?.label}
        initial={prompt?.initial}
        confirmText={prompt?.confirmText}
        onClose={() => setPrompt(null)}
        onSubmit={async (v) => {
          try {
            await prompt.onSubmit(v);
          } catch (e) {
            toast.error(e.message);
            throw e;
          }
        }}
      />
      <EmptyProjectsModal
        open={confirmEmpty}
        projects={empty?.projects || []}
        busy={removingEmpty}
        onClose={() => !removingEmpty && setConfirmEmpty(false)}
        onRemove={removeEmpty}
      />
      <DeleteModal
        item={confirm?.item}
        onClose={() => setConfirm(null)}
        onConfirm={async (it) => {
          try {
            await remove(it);
          } catch (e) {
            toast.error(e.message);
          }
        }}
      />
    </div>
  );
}
