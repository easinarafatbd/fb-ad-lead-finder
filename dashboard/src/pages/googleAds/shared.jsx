// Google Ads plugin — pieces its three pages share (Dashboard, Leads, Projects). Server: server/src/googleAds.js.
import { Fragment, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ExternalLink, Globe, Mail, MessageCircle, Phone, Square, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { cn, formatNumber, safeUrl, timeAgo } from '../../lib/utils';
import { Badge, Button } from '../../components/ui';

export const STATE = {
  queued: ['Waiting', 'amber'],
  running: ['Running', 'indigo'],
  done: ['Done', 'emerald'],
  stopped: ['Stopped', 'slate'],
  failed: ['Stopped by Google', 'rose'],
};
export const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const isLive = (s) => s?.state === 'running' || s?.state === 'queued';
export const REGION_NAME = { BD: 'Bangladesh' };
export const regionName = (cc) => REGION_NAME[cc] || cc || 'Unknown';
const SOCIAL_LABEL = { facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok' };
const SOCIALS = Object.keys(SOCIAL_LABEL);
// Google gives big ad counts in rounded steps (100, 200, 1,000, 3,000…): shown as about
export const approxAds = (n) => (n >= 100 ? `~${formatNumber(n)}` : formatNumber(n));
const adsText = (r) => approxAds(r.totalAds);
const formatsText = (f = {}) => [['video', f.video], ['image', f.image], ['text', f.text]].filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(' · ');

/** "every few seconds while something runs, slower otherwise" — pauses while the tab is hidden */
export function usePoll(fn, fast, deps = []) {
  useEffect(() => {
    fn();
    const t = setInterval(() => !document.hidden && fn(), fast ? 5000 : 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fast, ...deps]);
}

/** phone, WhatsApp, email and social pages from the advertiser's website */
export function Contacts({ r, max = 6 }) {
  const items = [
    ...r.phones.map((p) => ({ k: `p${p}`, icon: Phone, text: p, href: `tel:${p}` })),
    ...r.whatsapp.map((w) => ({ k: `w${w}`, icon: MessageCircle, text: `WhatsApp ${w}`, href: `https://wa.me/${w}` })),
    ...r.emails.map((m) => ({ k: `m${m}`, icon: Mail, text: m, href: `mailto:${m}` })),
    ...SOCIALS.flatMap((s) => (r[s] || []).map((u) => ({ k: `${s}${u}`, icon: Users, text: `${SOCIAL_LABEL[s]} · ${u.replace(/^https?:\/\/(www\.)?[^/]+\//, '')}`, href: safeUrl(u) }))),
  ];
  if (!items.length) return <span className="text-xs text-slate-400">{r.websites.length ? 'None on the website' : 'No website found'}</span>;
  return (
    <ul className="space-y-0.5">
      {items.slice(0, max).map((x) => (
        <li key={x.k} className="flex min-w-0 items-center gap-1.5 text-xs">
          <x.icon className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
          <a href={x.href} target={x.href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="truncate text-slate-700 hover:text-indigo-600 hover:underline dark:text-slate-200">{x.text}</a>
        </li>
      ))}
      {items.length > max && <li className="text-[11px] text-slate-400">+{items.length - max} more</li>}
    </ul>
  );
}

/** everything collected for one advertiser (the open row of a table) */
function Details({ r }) {
  const facts = [
    ['Google advertiser ID', r.id],
    ['Region', regionName(r.region)],
    ['Ads', r.adsMin != null && r.adsMax != null && r.adsMin !== r.adsMax ? `${formatNumber(r.adsMin)}–${formatNumber(r.adsMax)} (Google’s range) · ${adsText(r)} counted` : adsText(r)],
    ['Formats', formatsText(r.formats) || '—'],
    ['First ad', day(r.firstShown)],
    ['Last ad', day(r.lastShown)],
    ['Found', `${day(r.addedAt)} · by ${r.keywords.join(', ') || '—'}`],
    ['Ads checked', r.checkedAt ? timeAgo(r.checkedAt) : '—'],
    ['Website read', r.sitesReadAt ? timeAgo(r.sitesReadAt) : r.websites.length ? 'not yet' : '—'],
  ];
  return (
    <div className="grid gap-5 bg-slate-50/70 px-4 py-4 dark:bg-white/[0.02] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
          {facts.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="font-semibold text-slate-500">{k}</dt>
              <dd className="min-w-0 break-words text-slate-800 dark:text-slate-200">{v}</dd>
            </Fragment>
          ))}
          <dt className="font-semibold text-slate-500">Websites</dt>
          <dd className="min-w-0">
            {r.websites.length ? r.websites.map((w) => <a key={w} href={`https://${w}`} target="_blank" rel="noreferrer" className="mr-3 text-indigo-600 hover:underline dark:text-indigo-300">{w}</a>) : '—'}
          </dd>
          {r.adsFor?.length > 0 && (
            <>
              <dt className="font-semibold text-slate-500">Also advertises</dt>
              <dd className="min-w-0 text-slate-700 dark:text-slate-300" title="Other websites its ads lead to (an agency or a shop advertising there)">{r.adsFor.join(', ')}</dd>
            </>
          )}
        </dl>
        <div className="mt-3">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Contacts</p>
          <Contacts r={r} max={20} />
        </div>
      </div>
      <div className="min-w-0">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Latest ads</p>
        {r.samples?.length ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {r.samples.map((s) => (
              <li key={s.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900">
                {s.img ? (
                  <img src={s.img} alt={`${s.format} ad`} loading="lazy" referrerPolicy="no-referrer" className="h-20 w-full object-contain" />
                ) : (
                  <div className="flex h-20 items-center justify-center text-xs text-slate-400">{s.format || 'ad'}</div>
                )}
                <p className="border-t border-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:border-white/5">{s.format} · {day(s.last)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">No previews.</p>
        )}
        <a href={r.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
          All ads in Google’s ad library <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/** The advertisers table (Leads page and a project): click a row to see everything collected for it. */
export function AdvertiserTable({ rows }) {
  const [open, setOpen] = useState('');
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-semibold">Advertiser</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Ads</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Advertising</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Website</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Contacts</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Found</th>
            <th scope="col" className="w-10 px-2 py-2.5"><span className="sr-only">Details</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
          {rows.map((r) => {
            const isOpen = open === r.id;
            return (
              <Fragment key={r.id}>
                <tr className={cn('align-top transition hover:bg-slate-50/60 dark:hover:bg-white/[0.03]', isOpen && 'bg-indigo-50/40 dark:bg-indigo-500/5')}>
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
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">{regionName(r.region)}{r.keywords.length > 0 && ` · found by: ${r.keywords.slice(0, 3).join(', ')}`}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    <span className="font-semibold">{adsText(r)}</span>
                    <p className="text-[11px] text-slate-400">{formatsText(r.formats) || '—'}</p>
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
                  <td className="max-w-[260px] px-3 py-3"><Contacts r={r} max={4} /></td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500" title={new Date(r.addedAt).toLocaleString()}>{timeAgo(r.addedAt)}</td>
                  <td className="px-2 py-3">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? '' : r.id)}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? 'Hide' : 'Show'} everything collected for ${r.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10"
                    >
                      <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={7} className="p-0"><Details r={r} /></td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Pages: ← Previous · 3 / 9 · Next → */
export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-end gap-2 text-sm" aria-label="Pages">
      <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="tabular-nums text-slate-500">{page} / {pages}</span>
      <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}

/** One search: name, progress, state, stop. */
export function SearchRow({ s, onStop, extra, as: Tag = 'li' }) {
  const [label, tone] = STATE[s.state] || [s.state, 'slate'];
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const live = isLive(s);
  const sites = (s.types || []).filter((t) => t === 'site').length;
  return (
    <Tag className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold" title={s.keywords?.join(', ')}>{s.name}</span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {formatNumber(s.found)} new leads · {s.done}/{s.total} {sites ? (sites === s.total ? 'websites' : 'lines') : 'keywords'} · {timeAgo(s.createdAt)}
          </span>
        </div>
        {extra}
        <Badge tone={tone} dot={s.state === 'running' ? 'pulse' : undefined}>{label}</Badge>
        {live && onStop && (
          <button type="button" onClick={() => onStop(s)} className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" aria-label={`Stop ${s.name}`} title="Stop">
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
    </Tag>
  );
}

export async function stopSearch(s, then) {
  try {
    await api(`/google-ads/searches/${s.id}`, { method: 'DELETE' });
    toast.message('Search stopped — everything found so far is kept');
    then?.();
  } catch (e) {
    toast.error(e.message);
  }
}

