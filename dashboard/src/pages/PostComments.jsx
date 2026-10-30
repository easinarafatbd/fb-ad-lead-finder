import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDownToLine, ExternalLink, FileSpreadsheet, Flame, Info, Loader2, MessageCircle, MessageSquareQuote,
  MessagesSquare, Phone, RefreshCw, Search, Store, Trash2, User, X
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, fmtDate, formatNumber, safeUrl, timeAgo } from '../lib/utils';
import { PageHeader, ShimmerButton, Skeleton } from '../components/ui';

// the sheet's columns: [title, width class, align]
const COLS = [
  ['Type', 'w-[104px]'],
  ['Name', 'w-[190px]'],
  ['Comment / Reply', 'min-w-[340px]'],
  ['Phone', 'w-[130px]'],
  ['Intent', 'w-[120px]'],
  ['Buyer lead', 'w-[92px]', 'center'],
  ['Reactions', 'w-[86px]', 'right'],
  ['Replies', 'w-[76px]', 'right'],
  ['Date', 'w-[96px]'],
  ['Profile', 'w-[70px]', 'center'],
];
const LETTERS = 'ABCDEFGHIJ';
const ALIGN = { center: 'text-center', right: 'text-right' };

const INTENT = {
  'Phone Found': ['Phone', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'],
  'High Intent (Order)': ['Wants to order', 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300'],
  'Interested (Price)': ['Asks price', 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'],
};

function Stat({ icon: Icon, label, value, hint, tone, onClick, active }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'rounded-2xl border bg-white p-3.5 text-left transition dark:bg-slate-900',
        active ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-white/10',
        onClick && 'hover:border-indigo-300 hover:shadow-sm'
      )}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <span className={cn('flex h-6 w-6 items-center justify-center rounded-lg', tone)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </div>
      <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">{formatNumber(value)}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{hint}</p>}
    </Tag>
  );
}

function SectionTitle({ n, title, children }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-bold text-white">{n}</span>
        {title}
      </h2>
      {children}
    </div>
  );
}

export default function PostComments() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [filterTag, setFilterTag] = useState('all');
  const [search, setSearch] = useState('');
  const [showReplies, setShowReplies] = useState(true);
  const [cell, setCell] = useState(null); // the selected sheet cell, "row:col"

  const loadList = () => {
    api('/comments')
      .then(setItems)
      .catch((e) => toast.error(e.message));
  };

  useEffect(() => {
    loadList();
  }, []);

  // a read runs in the background on the server (a hidden browser scrolls the post) — refresh until it ends
  const running = (items || []).some((it) => it.status === 'running') || selected?.status === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => {
      api('/comments').then(setItems).catch(() => {});
      if (selected?.id && selected.status === 'running') {
        api(`/comments/${selected.id}`)
          .then((s) => {
            setSelected(s);
            if (s.status === 'done') toast.success(`Done — ${s.extractedCount} comments read`);
            if (s.status === 'error') toast.error(s.note || 'Reading failed');
          })
          .catch(() => {});
      }
    }, 4000);
    return () => clearInterval(t);
  }, [running, selected?.id, selected?.status]);

  const stopRead = async (id) => {
    try {
      await api(`/comments/${id}/stop`, { method: 'POST' });
      toast.success('Stopping — the comments read so far are kept');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const resetView = () => {
    setFilterTag('all');
    setSearch('');
    setCell(null);
  };

  const handleScrape = async (e) => {
    e?.preventDefault();
    const cleanUrl = url.trim();
    if (!cleanUrl || !/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.watch)\//i.test(cleanUrl)) {
      toast.error('Please paste a valid Facebook post, reel, or video link');
      return;
    }

    setBusy(true);
    try {
      const res = await api('/comments', {
        method: 'POST',
        body: { url: cleanUrl }
      });
      toast.success('Reading all comments in the background — this can take a few minutes');
      setUrl('');
      loadList();
      resetView();
      setSelected(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openDetails = (id) => {
    setLoadingDetails(true);
    resetView();
    api(`/comments/${id}`)
      .then(setSelected)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoadingDetails(false));
  };

  const deleteItem = async (e, id) => {
    e.stopPropagation();
    if (!confirm('Delete this comment scrape?')) return;
    try {
      await api(`/comments/${id}`, { method: 'DELETE' });
      toast.success('Deleted');
      if (selected?.id === id) setSelected(null);
      loadList();
    } catch (e) {
      toast.error(e.message);
    }
  };

  // the counts on the filter buttons are worked out from the same rules as the filter, so they always match
  const comments = selected?.comments || [];
  const phonesOf = (c) => (c.phones || [c.phone]).filter(Boolean);
  const passes = {
    all: () => true,
    intent: (c) => Boolean(c.isLead),
    phone: (c) => phonesOf(c).length > 0,
    replies: (c) => (c.replies || []).length > 0,
  };
  const counts = Object.fromEntries(Object.entries(passes).map(([k, fn]) => [k, comments.filter(fn).length]));
  const replyTotal = comments.reduce((n, c) => n + (c.replies || []).length, 0);
  const pageReplies = comments.reduce((n, c) => n + (c.replies || []).filter((r) => r.isSeller).length, 0);
  const q = search.trim().toLowerCase();
  const found = (c) =>
    !q || [c.authorName, c.commentText, ...(c.replies || []).flatMap((r) => [r.authorName, r.text])].some((v) => String(v || '').toLowerCase().includes(q));
  const shown = comments.filter((c) => (passes[filterTag] || passes.all)(c) && found(c));
  // one sheet row per comment, then a row per reply under it (like the Excel file)
  const rows = shown.flatMap((c) => [{ kind: 'comment', c }, ...(showReplies ? (c.replies || []).map((r) => ({ kind: 'reply', r, c })) : [])]);

  const FILTERS = [
    ['all', 'All comments', counts.all],
    ['intent', 'Buyer leads', counts.intent],
    ['phone', 'With phone', counts.phone],
    ['replies', 'With replies', counts.replies],
  ];

  /** The cells of one sheet row, in COLS order. */
  const cellsOf = (row) => {
    if (row.kind === 'comment') {
      const { c } = row;
      const intent = INTENT[c.intentTag];
      return [
        c.isSeller ? (
          <span className="inline-flex items-center gap-1 font-semibold text-violet-600 dark:text-violet-300"><Store className="h-3 w-3" /> Page</span>
        ) : (
          <span className="font-semibold text-slate-700 dark:text-slate-200">Comment</span>
        ),
        <span className="flex items-center gap-2">
          {c.authorPic ? (
            <img src={c.authorPic} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-white/10"><User className="h-3 w-3 text-slate-400" /></span>
          )}
          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{c.authorName || 'Facebook User'}</span>
        </span>,
        <span className="line-clamp-3 whitespace-pre-line text-slate-700 dark:text-slate-200" title={c.commentText}>{c.commentText}</span>,
        phonesOf(c).length ? <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">{phonesOf(c).join(', ')}</span> : null,
        !c.isSeller && intent ? <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-bold', intent[1])}>{intent[0]}</span> : null,
        c.isLead ? <span className="inline-flex items-center gap-0.5 font-bold text-orange-600 dark:text-orange-400"><Flame className="h-3.5 w-3.5" /> Yes</span> : null,
        c.reactionsCount || 0,
        c.replyCount || (c.replies || []).length || 0,
        <span title={c.createdTime ? fmtDate(c.createdTime) : ''}>{c.createdTime ? timeAgo(c.createdTime) : ''}</span>,
        safeUrl(c.authorUrl) ? (
          <a href={safeUrl(c.authorUrl)} target="_blank" rel="noreferrer" className="inline-flex text-indigo-600 hover:text-indigo-800 dark:text-indigo-400" title="Open Facebook profile">
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null,
      ];
    }
    const { r } = row;
    return [
      <span className={cn('pl-2', r.isSeller ? 'text-violet-500 dark:text-violet-300' : 'text-slate-500')}>↳ {r.isSeller ? 'Page reply' : 'Reply'}</span>,
      <span className={cn('block truncate pl-2', r.isSeller ? 'text-violet-600 dark:text-violet-300' : 'text-slate-700 dark:text-slate-200')}>{r.authorName || 'Facebook User'}</span>,
      <span className={cn('line-clamp-3 whitespace-pre-line pl-2', r.isSeller ? 'text-slate-400' : 'text-slate-600 dark:text-slate-300')} title={r.text}>{r.text}</span>,
      !r.isSeller && r.phone ? <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">{r.phone}</span> : null,
      !r.isSeller && INTENT[r.intentTag] ? <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-bold', INTENT[r.intentTag][1])}>{INTENT[r.intentTag][0]}</span> : null,
      null,
      r.reactions || 0,
      '',
      <span title={r.createdTime ? fmtDate(r.createdTime) : ''}>{r.createdTime ? timeAgo(r.createdTime) : ''}</span>,
      safeUrl(r.authorUrl) ? (
        <a href={safeUrl(r.authorUrl)} target="_blank" rel="noreferrer" className="inline-flex text-indigo-600 hover:text-indigo-800 dark:text-indigo-400" title="Open Facebook profile">
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : null,
    ];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={MessageCircle}
        title="Post Comments & Profile Extractor"
        subtitle="Extract comments, replies, reactions and direct Facebook profile links from any Post, Reel or Video"
      />

      {/* ---------- 1. paste a link ---------- */}
      <form onSubmit={handleScrape} className="card relative overflow-hidden p-5">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl" />
        <SectionTitle n={1} title="Paste a Facebook post, reel or video link" />
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="post-url"
            type="url"
            aria-label="Facebook link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.facebook.com/share/p/…  or  https://www.facebook.com/reel/…"
            className="input flex-1 font-mono text-sm"
            required
          />
          <ShimmerButton type="submit" disabled={busy || !url.trim()} className="shrink-0">
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Starting…
              </>
            ) : (
              <>
                <MessageSquareQuote className="h-4 w-4" /> Extract Comments
              </>
            )}
          </ShimmerButton>
        </div>
        <p className="mt-2 text-xs text-slate-500">Every comment and reply is read in the background — a post with 100–150 comments takes 2–3 minutes.</p>
      </form>

      {/* ---------- 2. earlier reads ---------- */}
      <section className="card p-5">
        <SectionTitle n={2} title={`Your reads (${items?.length || 0})`}>
          <button onClick={loadList} title="Refresh list" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </SectionTitle>
        {!items ? (
          <div className="flex gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-60 shrink-0" />
            ))}
          </div>
        ) : !items.length ? (
          <p className="py-6 text-center text-xs text-slate-400">No reads yet. Paste a link above.</p>
        ) : (
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {items.map((it) => {
              const isCur = selected?.id === it.id;
              return (
                <div
                  key={it.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDetails(it.id)}
                  onKeyDown={(e) => e.key === 'Enter' && openDetails(it.id)}
                  className={cn(
                    'group relative w-60 shrink-0 cursor-pointer rounded-xl border p-3 transition-all',
                    isCur
                      ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-white/10 dark:bg-slate-900'
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <p className="line-clamp-2 min-h-[2rem] text-xs font-semibold leading-tight text-slate-800 dark:text-slate-100">{it.title || 'Facebook Post'}</p>
                    <button
                      onClick={(e) => deleteItem(e, it.id)}
                      title="Delete"
                      className="rounded p-1 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {it.status === 'running' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                        <Loader2 className="h-3 w-3 animate-spin" /> Reading… {it.extractedCount || 0}
                      </span>
                    ) : it.status === 'error' ? (
                      <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">Failed</span>
                    ) : (
                      <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        {it.extractedCount} comments
                      </span>
                    )}
                    {it.buyerIntentCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-orange-100 px-1.5 py-0.5 font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                        <Flame className="h-3 w-3" /> {it.buyerIntentCount}
                      </span>
                    )}
                    {it.phonesCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        <Phone className="h-3 w-3" /> {it.phonesCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400">{timeAgo(it.createdAt)}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ---------- 3. the selected read ---------- */}
      {loadingDetails ? (
        <div className="card flex h-72 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      ) : !selected ? (
        <div className="card flex h-64 flex-col items-center justify-center p-6 text-center">
          <MessageSquareQuote className="mb-3 h-12 w-12 text-slate-300" />
          <h3 className="font-display font-bold text-slate-700 dark:text-slate-200">Pick a read</h3>
          <p className="mt-1 max-w-sm text-xs text-slate-400">Click one of your reads above, or paste a new Facebook link, to see every comment and reply as a sheet.</p>
        </div>
      ) : (
        <>
          <section className="card p-5">
            <SectionTitle n={3} title="Summary">
              <div className="flex items-center gap-2">
                <a
                  href={`/api/comments/${selected.id}/export.xlsx`}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow transition hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </a>
                <a
                  href={`/api/comments/${selected.id}/export.csv`}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" /> CSV
                </a>
              </div>
            </SectionTitle>

            <div className="flex flex-wrap items-center gap-2">
              {selected.status === 'running' ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                    <Loader2 className="h-3 w-3 animate-spin" /> Reading… {selected.extractedCount || 0} so far
                  </span>
                  <button type="button" onClick={() => stopRead(selected.id)} className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300">
                    Stop
                  </button>
                </>
              ) : selected.status === 'error' ? (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">Failed</span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">✓ Done</span>
              )}
              <h3 className="font-display text-base font-bold text-slate-800 dark:text-slate-100">{selected.title}</h3>
              <span className="text-xs text-slate-400">· {timeAgo(selected.createdAt)}</span>
              {safeUrl(selected.url || selected.originalUrl) && (
                <a href={safeUrl(selected.url || selected.originalUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                  View on Facebook <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Stat icon={MessageCircle} tone="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300" label="Comments" value={counts.all} hint="Top-level, one row each" onClick={() => setFilterTag('all')} active={filterTag === 'all'} />
              <Stat icon={MessagesSquare} tone="bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300" label="Replies" value={replyTotal} hint="Shown under their comment" />
              <Stat icon={Flame} tone="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" label="Buyer leads" value={counts.intent} hint="Asked price, wants to order or left a phone" onClick={() => setFilterTag('intent')} active={filterTag === 'intent'} />
              <Stat icon={Phone} tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" label="With phone" value={counts.phone} hint="A number in the comment or a reply" onClick={() => setFilterTag('phone')} active={filterTag === 'phone'} />
              <Stat icon={Store} tone="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" label="Page replies" value={pageReplies} hint="The page's own answers — not leads" />
              <Stat icon={Info} tone="bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" label="Facebook count" value={selected.totalComments || 0} hint="Includes deleted and hidden ones" />
            </div>

            {selected.note && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{selected.note}</span>
              </div>
            )}
          </section>

          {/* ---------- 4. the sheet ---------- */}
          <section className="card overflow-hidden p-0">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-white/10">
              <h2 className="mr-2 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-bold text-white">4</span>
                Comments sheet
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map(([k, label, n]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterTag(k)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                      filterTag === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300'
                    )}
                  >
                    {label} <span className={cn('ml-0.5 tabular-nums', filterTag === k ? 'text-indigo-100' : 'text-slate-400')}>{n}</span>
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={showReplies} onChange={(e) => setShowReplies(e.target.checked)} className="h-3.5 w-3.5 rounded accent-indigo-600" />
                  Show replies
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or text"
                    aria-label="Search comments"
                    className="h-8 w-52 rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-slate-900"
                  />
                  {search && (
                    <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* a Google-Sheets-like grid: column letters, row numbers, gridlines, a frozen header */}
            <div className="max-h-[70vh] overflow-auto bg-white dark:bg-slate-950">
              <table className="w-full border-separate border-spacing-0 text-[13px]">
                <thead className="sticky top-0 z-20">
                  <tr>
                    <th className="sticky left-0 z-30 w-10 border-b border-r border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-slate-800" />
                    {COLS.map(([, w], i) => (
                      <th key={i} className={cn(w, 'border-b border-r border-slate-200 bg-slate-100 py-0.5 text-center text-[10px] font-medium text-slate-400 dark:border-white/10 dark:bg-slate-800')}>
                        {LETTERS[i]}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <th className="sticky left-0 z-30 border-b border-r border-slate-300 bg-slate-100 dark:border-white/15 dark:bg-slate-800" />
                    {COLS.map(([title, w, align], i) => (
                      <th
                        key={title}
                        className={cn(w, ALIGN[align], 'border-b border-r border-slate-300 bg-[#e8f0fe] px-2 py-1.5 text-left text-xs font-bold text-slate-700 dark:border-white/15 dark:bg-indigo-500/15 dark:text-slate-200', align && ALIGN[align])}
                      >
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, ri) => {
                    const key = row.kind === 'comment' ? row.c.id : `${row.c.id}-${row.r.id}`;
                    const lead = row.kind === 'comment' && row.c.isLead;
                    return (
                      <tr key={key} className="group">
                        <td className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-1 text-center align-top text-[11px] tabular-nums text-slate-400 group-hover:bg-slate-100 dark:border-white/10 dark:bg-slate-900">
                          <span className="block py-1.5">{ri + 1}</span>
                        </td>
                        {cellsOf(row).map((v, ci) => {
                          const id = `${ri}:${ci}`;
                          return (
                            <td
                              key={ci}
                              onClick={() => setCell(id)}
                              className={cn(
                                'border-b border-r border-slate-200 px-2 py-1.5 align-top dark:border-white/10',
                                ALIGN[COLS[ci][2]],
                                COLS[ci][2] === 'right' && 'tabular-nums',
                                row.kind === 'reply' ? 'bg-slate-50/70 dark:bg-white/[0.02]' : lead ? 'bg-orange-50/60 dark:bg-orange-500/[0.06]' : 'bg-white dark:bg-slate-950',
                                'group-hover:bg-indigo-50/50 dark:group-hover:bg-indigo-500/[0.06]',
                                cell === id && 'outline outline-2 -outline-offset-2 outline-[#1a73e8]'
                              )}
                            >
                              {v}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length && (
                <p className="py-10 text-center text-xs text-slate-400">
                  {selected.status === 'running' ? 'Comments appear here when the read is done.' : q ? 'Nothing matches this search.' : 'No comments in this view.'}
                </p>
              )}
            </div>

            {/* a sheet-tab footer */}
            <div className="flex items-center gap-3 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900">
              <span className="rounded-t-md border-b-2 border-emerald-600 bg-white px-3 py-1 font-semibold text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-300">Comments</span>
              <span className="text-slate-500">
                {formatNumber(rows.length)} rows · {formatNumber(shown.length)} comments{showReplies ? ` · ${formatNumber(rows.length - shown.length)} replies` : ''}
              </span>
              <span className="ml-auto hidden items-center gap-3 text-slate-400 sm:flex">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-orange-100 ring-1 ring-orange-200" /> Buyer lead</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-slate-100 ring-1 ring-slate-200" /> Reply</span>
                <span className="inline-flex items-center gap-1"><Store className="h-3 w-3 text-violet-500" /> The page itself</span>
              </span>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
