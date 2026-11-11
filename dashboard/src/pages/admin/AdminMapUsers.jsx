// Admin → Map users: who signs up on the public map site (map.specter.monster), what they do for a living, how
// they found us, and what they do on the map — plus blocking, map credits and fake-share checks.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Ban, Coins, Download, Eye, ExternalLink, Gift, Globe2, Map as MapIcon, MapPinned, MousePointerClick, Search, Share2, ShieldCheck, SlidersHorizontal, UserPlus, Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { cn, formatNumber, safeUrl, timeAgo } from '../../lib/utils';
import { Badge, Button, EmptyState, KpiCard, Modal, PageHeader, Skeleton } from '../../components/ui';

const WORK = { freelancer: 'Freelancer', agency: 'Agency owner', marketer: 'Digital marketer', business: 'Business owner', student: 'Student', job: 'Job holder', other: 'Other', '': 'Not asked' };
const HEARD = { facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', linkedin: 'LinkedIn', google: 'Google search', friend: 'A friend', whatsapp: 'WhatsApp group', other: 'Somewhere else', '': 'Not asked' };
const EVENTS = {
  'open-map': ['Opened the map', MapIcon],
  'view-business': ['Looked at a business', Eye],
  reveal: ['Opened a business (1 credit)', Coins],
  'poster-download': ['Downloaded the poster', Download],
  'card-download': ['Downloaded a card', Download],
  'earn-open': ['Opened "free credits"', Gift],
  'share-claim': ['Shared on Facebook (+10 credits)', Share2],
  search: ['Searched', Search],
  filter: ['Used a filter', SlidersHorizontal],
  'near-me': ['Used "Near me"', MapPinned],
  district: ['Opened a district page', Globe2],
};
const evLabel = (t) => EVENTS[t]?.[0] || t;
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dt = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function AdminMapUsers() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState(null);
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState({ work: '', heard: '', status: '', sort: 'new', page: 0 });
  const [open, setOpen] = useState(null);

  useEffect(() => {
    setStats(null);
    api(`/admin/map-users/stats?days=${days}`).then(setStats).catch((e) => toast.error(e.message));
  }, [days]);
  const load = () => {
    const p = new URLSearchParams({ q, work: f.work, heard: f.heard, status: f.status, sort: f.sort === 'seen' ? 'seen' : '', page: String(f.page) });
    return api(`/admin/map-users?${p}`).then(setList).catch((e) => toast.error(e.message));
  };
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, f]);
  const setFilter = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, page: 0 }));
  const changed = (u) => {
    setList((l) => l && { ...l, users: l.users.map((x) => (x.id === u.id ? { ...x, ...u } : x)) });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        icon={Users}
        title="Map users"
        subtitle="Everyone using map.specter.monster — who they are, how they found us and what they do there"
        actions={
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold dark:border-white/10 dark:bg-slate-900">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        }
      />

      <SiteStats days={days} />

      {/* ---------- numbers ---------- */}
      <h2 className="mb-3 mt-8 font-display text-lg font-bold tracking-tight">Signed-up users</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats ? (
          <>
            <KpiCard label="Map users" value={stats.total} icon={Users} sub={`${formatNumber(stats.blocked)} blocked`} />
            <KpiCard label={`New, ${stats.days} days`} value={stats.newIn} icon={UserPlus} tone="emerald" sub="Signed up" />
            <KpiCard label="Active this week" value={stats.activeWeek} icon={MousePointerClick} tone="blue" sub="Opened the map in 7 days" share={stats.total ? (stats.activeWeek / stats.total) * 100 : 0} />
            <KpiCard label="Businesses opened" value={stats.reveals} icon={Coins} tone="amber" sub="With credits (all time)" />
            <KpiCard label="Facebook shares" value={stats.shares} icon={Share2} tone="rose" sub="Posters posted for credits" />
          </>
        ) : (
          [0, 1, 2, 3, 4].map((k) => <Skeleton key={k} className="h-[150px] rounded-3xl" />)
        )}
      </div>

      {stats && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Sign-ups per day">
            <Bars rows={fill(stats.byDay, stats.days)} value={(x) => x.n} label={(x) => `${day(x.day)}: ${x.n} sign-ups`} />
          </Card>
          <Card title="People using the map per day">
            <Bars rows={fill(stats.activity, stats.days, 'users')} value={(x) => x.users} label={(x) => `${day(x.day)}: ${x.users} people, ${x.n} actions`} tone="bg-sky-500" />
          </Card>
          <Card title="What they do">
            <Split rows={stats.work.map((x) => [WORK[x.key] ?? x.key, x.n])} />
          </Card>
          <Card title="Where they heard about us">
            <Split rows={stats.heard.map((x) => [HEARD[x.key] ?? x.key, x.n])} />
            {stats.utm.some((x) => x.key) && (
              <>
                <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">From links (utm_source)</p>
                <Split rows={stats.utm.filter((x) => x.key).map((x) => [x.key, x.n])} tone="bg-violet-500" />
              </>
            )}
          </Card>
          <Card title={`What they did, ${stats.days} days`} className="lg:col-span-2">
            {stats.events.length ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {stats.events.map((e) => {
                  const Icon = EVENTS[e.type]?.[1] || MousePointerClick;
                  return (
                    <div key={e.type} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-3 dark:bg-white/5">
                      <Icon className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{evLabel(e.type)}</span>
                      <span className="text-right text-xs text-slate-500"><b className="text-sm text-slate-900 dark:text-white">{formatNumber(e.n)}</b> · {formatNumber(e.users)} people</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Nothing yet.</p>
            )}
          </Card>
        </div>
      )}

      {/* ---------- the list ---------- */}
      <div className="card mt-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setF((x) => ({ ...x, page: 0 })); }} placeholder="Name, email or phone" aria-label="Search map users" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm dark:border-white/10 dark:bg-slate-900" />
          </label>
          <Sel value={f.work} onChange={setFilter('work')} label="What they do" options={[['', 'Anyone'], ...Object.entries(WORK).filter(([k]) => k).map(([k, v]) => [k, v]), ['none', 'Not asked']]} />
          <Sel value={f.heard} onChange={setFilter('heard')} label="Heard from" options={[['', 'Any source'], ...Object.entries(HEARD).filter(([k]) => k), ['none', 'Not asked']]} />
          <Sel value={f.status} onChange={setFilter('status')} label="Status" options={[['', 'Everyone'], ['active', 'Active this week'], ['unverified', 'Email not confirmed'], ['blocked', 'Blocked']]} />
          <Sel value={f.sort} onChange={setFilter('sort')} label="Sort" options={[['new', 'Newest first'], ['seen', 'Last seen first']]} />
        </div>

        {!list ? (
          <div className="mt-4 space-y-2">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-14 rounded-2xl" />)}</div>
        ) : !list.users.length ? (
          <EmptyState icon={Users} title="No map users here" text="Nobody matches — clear the search or the filters." />
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">User</th>
                    <th className="px-3 py-2 font-semibold">Phone</th>
                    <th className="px-3 py-2 font-semibold">Does</th>
                    <th className="px-3 py-2 font-semibold">Heard from</th>
                    <th className="px-3 py-2 font-semibold">Joined</th>
                    <th className="px-3 py-2 font-semibold">Last seen</th>
                    <th className="px-3 py-2 text-right font-semibold">Credits</th>
                    <th className="px-3 py-2 text-right font-semibold">Opened</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {list.users.map((u) => (
                    <tr key={u.id} onClick={() => setOpen(u.id)} className="cursor-pointer transition hover:bg-indigo-50/50 dark:hover:bg-white/5">
                      <td className="px-3 py-3">
                        <button className="text-left" onClick={(e) => { e.stopPropagation(); setOpen(u.id); }}>
                          <span className="block font-semibold text-slate-900 dark:text-white">{u.name || '—'}</span>
                          <span className="block text-xs text-slate-500">{u.email}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 tabular-nums">{u.phone || '—'}</td>
                      <td className="px-3 py-3">{WORK[u.work] ?? u.work}</td>
                      <td className="px-3 py-3">{HEARD[u.heardFrom] ?? u.heardFrom}{u.utm?.source ? <span className="block text-xs text-slate-400">utm: {u.utm.source}</span> : null}</td>
                      <td className="px-3 py-3 text-slate-500">{timeAgo(u.createdAt)}</td>
                      <td className="px-3 py-3 text-slate-500">{u.mapSeenAt ? timeAgo(u.mapSeenAt) : 'Never'}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatNumber(u.credits)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatNumber(u.reveals)}</td>
                      <td className="px-3 py-3"><Status u={u} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
              <span>{formatNumber(list.total)} users · page {list.page + 1} of {Math.max(1, Math.ceil(list.total / list.per))}</span>
              <div className="flex gap-2">
                <Button size="sm" disabled={!list.page} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))}>Previous</Button>
                <Button size="sm" disabled={(list.page + 1) * list.per >= list.total} onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))}>Next</Button>
              </div>
            </div>
          </>
        )}
      </div>

      <UserModal id={open} onClose={() => setOpen(null)} onChanged={changed} />
    </div>
  );
}

/** Everyone who visits the site (signed up or not): from Umami, read by the server. */
function SiteStats({ days }) {
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setS(null);
    setErr('');
    api(`/admin/map-users/site-stats?days=${days}`).then(setS).catch((e) => setErr(e.message));
  }, [days]);
  const mins = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s` : `${Math.round(sec)}s`);
  const rows = (a) => (a || []).map((x) => [x.x || '(direct)', x.y]);

  if (err) return <div className="card p-5 text-sm text-rose-600">Website analytics: {err}</div>;
  if (!s) return <Skeleton className="h-[150px] rounded-3xl" />;
  if (!s.configured) {
    return (
      <div className="card flex items-center gap-3 p-5 text-sm text-slate-500">
        <Globe2 className="h-5 w-5 text-indigo-500" aria-hidden="true" /> Website analytics (all visitors, not only sign-ups) start once Umami is set up on the server.
      </div>
    );
  }
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold tracking-tight">
        Website visitors <Badge tone="emerald" dot="pulse">{formatNumber(s.now)} on the site now</Badge>
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Visitors" value={s.visitors} icon={Users} tone="blue" sub={`${s.days} days, each person once`} />
        <KpiCard label="Page views" value={s.pageviews} icon={Eye} sub={`${s.visits ? (s.pageviews / s.visits).toFixed(1) : 0} pages per visit`} />
        <KpiCard label="Visits" value={s.visits} icon={MousePointerClick} tone="emerald" sub={`${s.visits ? Math.round((s.bounces / s.visits) * 100) : 0}% left after one page`} />
        <KpiCard label="Time per visit" value={s.visits ? Math.round(s.totaltime / s.visits) : 0} suffix="s" icon={Globe2} tone="amber" sub={s.visits ? mins(s.totaltime / s.visits) : '—'} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Visitors per day" className="lg:col-span-2">
          <Bars rows={fill(s.series.map((x) => ({ day: x.day, n: x.views, users: x.visitors })), s.days, 'users')} value={(x) => x.users} label={(x) => `${day(x.day)}: ${x.users} visitors, ${x.n} page views`} tone="bg-sky-500" />
        </Card>
        <Card title="Where visitors come from"><Split rows={rows(s.referrers)} tone="bg-violet-500" /></Card>
        <Card title="Most visited pages"><Split rows={rows(s.pages)} /></Card>
        <Card title="Countries"><Split rows={rows(s.countries)} tone="bg-emerald-500" /></Card>
        <Card title="Devices"><Split rows={rows(s.devices)} tone="bg-amber-500" /></Card>
        {s.events?.length > 0 && <Card title="Button clicks (events)" className="lg:col-span-2"><Split rows={rows(s.events)} tone="bg-rose-500" /></Card>}
      </div>
    </section>
  );
}

function Status({ u }) {
  if (u.disabled) return <Badge tone="rose">Blocked</Badge>;
  if (!u.emailVerified) return <Badge tone="amber">Email not confirmed</Badge>;
  if (u.share) return <Badge tone="indigo">Shared</Badge>;
  return <Badge tone="emerald" dot>Active</Badge>;
}

function Sel({ value, onChange, label, options }) {
  return (
    <select value={value} onChange={onChange} aria-label={label} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold dark:border-white/10 dark:bg-slate-900">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function Card({ title, children, className }) {
  return (
    <section className={cn('card p-5', className)}>
      <h2 className="mb-4 font-display text-base font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** every day of the period, 0 where nothing happened */
function fill(rows, days, key = 'n') {
  const by = new Map(rows.map((r) => [r.day, r]));
  const out = [];
  for (let k = days - 1; k >= 0; k--) {
    const d = new Date(Date.now() - k * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    out.push(by.get(d) || { day: d, n: 0, [key]: 0 });
  }
  return out;
}

function Bars({ rows, value, label, tone = 'bg-indigo-500' }) {
  const max = Math.max(1, ...rows.map(value));
  const total = rows.reduce((s, r) => s + value(r), 0);
  return (
    <div>
      <p className="mb-3 text-sm text-slate-500"><b className="font-display text-2xl text-slate-900 dark:text-white">{formatNumber(total)}</b> in total · best day {formatNumber(max === 1 && !total ? 0 : max)}</p>
      <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={`${formatNumber(total)} in total`}>
        {rows.map((r) => (
          <div key={r.day} title={label(r)} className="group relative flex h-full flex-1 items-end">
            <div className={cn('w-full rounded-t-[3px] transition-opacity group-hover:opacity-70', value(r) ? tone : 'bg-slate-100 dark:bg-white/5')} style={{ height: `${Math.max(3, (value(r) / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-400"><span>{day(rows[0].day)}</span><span>Today</span></div>
    </div>
  );
}

function Split({ rows, tone = 'bg-indigo-500' }) {
  const total = rows.reduce((s, [, n]) => s + n, 0) || 1;
  if (!rows.length) return <p className="text-sm text-slate-500">Nothing yet.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map(([l, n]) => (
        <li key={l}>
          <div className="flex justify-between text-sm"><span className="font-semibold">{l}</span><span className="tabular-nums text-slate-500">{formatNumber(n)} · {Math.round((n / total) * 100)}%</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"><div className={cn('h-full rounded-full', tone)} style={{ width: `${(n / total) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function UserModal({ id, onClose, onChanged }) {
  const [u, setU] = useState(null);
  const [busy, setBusy] = useState('');
  const [delta, setDelta] = useState('');
  const [tab, setTab] = useState('activity');
  useEffect(() => {
    setU(null);
    setTab('activity');
    if (id) api(`/admin/map-users/${id}`).then(setU).catch((e) => toast.error(e.message));
  }, [id]);
  const counts = useMemo(() => {
    const c = {};
    for (const e of u?.events || []) c[e.type] = (c[e.type] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [u]);

  const act = async (what, fn) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const block = () =>
    act('block', async () => {
      const next = !u.disabled;
      if (next && !window.confirm(`Block ${u.email}? They are logged out everywhere and cannot log in (map and app).`)) return;
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { disabled: next } });
      setU((x) => ({ ...x, disabled: next }));
      onChanged({ id: u.id, disabled: next });
      toast.success(next ? 'Blocked — logged out everywhere' : 'Unblocked');
    });
  const credits = (e) => {
    e.preventDefault();
    act('credits', async () => {
      const r = await api(`/admin/map-users/${u.id}/map-credits`, { method: 'POST', body: { delta: Number(delta) } });
      setU((x) => ({ ...x, credits: r.credits }));
      onChanged({ id: u.id, credits: r.credits });
      setDelta('');
      toast.success(`Map credits now ${r.credits}`);
    });
  };
  const revoke = () =>
    act('revoke', async () => {
      if (!window.confirm('Take back the 10 share credits (as far as unspent)? They can share again.')) return;
      const r = await api(`/admin/map-users/${u.id}/share-revoke`, { method: 'POST' });
      setU((x) => ({ ...x, credits: r.credits, share: null }));
      onChanged({ id: u.id, credits: r.credits, share: null });
      toast.success('Share taken back');
    });

  return (
    <Modal open={!!id} onClose={onClose} title={u ? u.name || u.email : 'Map user'} width="max-w-3xl">
      {!u ? (
        <div className="space-y-3">{[0, 1, 2].map((k) => <Skeleton key={k} className="h-16 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Status u={u} />
            <Badge>{u.site === 'map' ? 'Signed up on the map' : 'Signed up on the app'}</Badge>
            {u.plan && <Badge tone="indigo">Plan: {u.plan}</Badge>}
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <Info label="Email" value={u.email} />
            <Info label="Phone" value={u.phone || '—'} />
            <Info label="What they do" value={WORK[u.work] ?? u.work} />
            <Info label="Heard about us" value={`${HEARD[u.heardFrom] ?? u.heardFrom}${u.heardOther ? ` — ${u.heardOther}` : ''}`} />
            <Info label="Came from" value={[u.utm?.source && `utm: ${u.utm.source}${u.utm.medium ? ` / ${u.utm.medium}` : ''}${u.utm.campaign ? ` / ${u.utm.campaign}` : ''}`, u.referrer && `link: ${u.referrer}`].filter(Boolean).join(' · ') || 'Direct'} />
            <Info label="Joined · last seen" value={`${day(u.createdAt)} · ${u.mapSeenAt ? timeAgo(u.mapSeenAt) : 'never opened the map'}`} />
          </dl>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <p className="text-xs font-semibold text-slate-500">Map credits</p>
              <p className="font-display text-2xl font-extrabold">{formatNumber(u.credits)}</p>
              <form onSubmit={credits} className="mt-2 flex gap-2">
                <input value={delta} onChange={(e) => setDelta(e.target.value.replace(/[^\d-]/g, ''))} placeholder="+10 or -5" aria-label="Credits to add or take" className="h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-white/10 dark:bg-slate-900" />
                <Button size="sm" variant="soft" loading={busy === 'credits'} disabled={!Number(delta)}>Apply</Button>
              </form>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <p className="text-xs font-semibold text-slate-500">Facebook share</p>
              {u.share ? (
                <>
                  <a href={safeUrl(u.share.url)} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 truncate text-sm font-semibold text-indigo-600 hover:underline">Open the post <ExternalLink className="h-3.5 w-3.5 shrink-0" /></a>
                  <p className="text-xs text-slate-500">{dt(u.share.at)}</p>
                  <Button size="sm" variant="ghost" className="mt-1 !px-0 text-rose-600" loading={busy === 'revoke'} onClick={revoke}>Fake or deleted? Take back</Button>
                </>
              ) : (
                <p className="mt-1 text-sm text-slate-500">Not shared yet</p>
              )}
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
              <p className="text-xs font-semibold text-slate-500">Access</p>
              <p className="mt-1 text-sm">{u.disabled ? 'Blocked: cannot log in' : 'Can use the map and the app'}</p>
              <Button size="sm" className="mt-2" variant={u.disabled ? 'soft' : 'danger'} loading={busy === 'block'} onClick={block}>
                {u.disabled ? <><ShieldCheck className="h-4 w-4" /> Unblock</> : <><Ban className="h-4 w-4" /> Block user</>}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-slate-900" role="tablist">
            {[['activity', `Activity (${u.events.length})`], ['opened', `Businesses opened (${u.revealed.length})`], ['devices', 'Logins & devices']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold transition', tab === k ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white')}>{l}</button>
            ))}
          </div>

          {tab === 'activity' && (
            <div>
              {counts.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {counts.map(([t, n]) => <Badge key={t} tone="indigo">{evLabel(t)} · {n}</Badge>)}
                </div>
              )}
              {u.events.length ? (
                <ol className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
                  {u.events.map((e, k) => {
                    const Icon = EVENTS[e.type]?.[1] || MousePointerClick;
                    const extra = Object.entries(e.data).filter(([key]) => key !== 'pageId').map(([, v]) => v).filter(Boolean).join(' · ');
                    return (
                      <li key={k} className="flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 dark:hover:bg-white/5">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                        <span className="min-w-0 flex-1 text-sm"><b className="font-semibold">{evLabel(e.type)}</b>{extra && <span className="text-slate-500"> — {extra}</span>}</span>
                        <span className="shrink-0 text-xs text-slate-400">{dt(e.at)}</span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">No activity recorded yet.</p>
              )}
            </div>
          )}
          {tab === 'opened' && (
            u.revealed.length ? (
              <ul className="max-h-[340px] divide-y divide-slate-100 overflow-y-auto dark:divide-white/5">
                {u.revealed.map((r) => (
                  <li key={r.pageId} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0"><b className="block truncate">{r.name}</b><span className="text-xs text-slate-500">{r.category}</span></span>
                    <span className="shrink-0 text-xs text-slate-400">{dt(r.at)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">Has not opened any business with a credit.</p>
          )}
          {tab === 'devices' && (
            u.sessions.length ? (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {u.sessions.map((s, k) => (
                  <li key={k} className="py-2 text-sm"><b>{dt(s.at)}</b> <span className="text-slate-500">· {s.ip || 'unknown IP'}</span><span className="block truncate text-xs text-slate-400">{s.ua}</span></li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">No logins kept.</p>
          )}
        </div>
      )}
    </Modal>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-100 px-4 py-3 dark:border-white/10">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold">{value}</dd>
    </div>
  );
}
