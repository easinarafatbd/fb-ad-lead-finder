import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, ArrowUp, CheckCircle2, ChevronDown, Coins, FileUp, FolderOpen, Info, Link2, Loader2, Play, Sparkles, Zap } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import { Button, Progress } from '../components/ui';
import { useStats } from '../components/Layout';
import { UploadLinksModal, UploadsCard } from '../components/LinkUpload';

const EXAMPLE = [
  'https://www.facebook.com/ShopName',
  'https://www.facebook.com/profile.php?id=100064123456789',
  'https://www.facebook.com/p/Shop-Name-100064123456789/',
  'm.facebook.com/AnotherShop',
].join('\n');

const WORKS = [
  ['facebook.com/ShopName', true],
  ['profile.php?id=1000…', true],
  ['facebook.com/p/Shop-Name-1000…/', true],
  ['m.facebook.com / fb.com / web.facebook.com', true],
  ['A post or photo link of the Page', true],
  ['Just the username or the number', true],
  ['Group, event, share/short link', false],
];

/** One number of the preview. */
function Tile({ label, value, tone, hint }) {
  const tones = {
    green: 'text-emerald-600 dark:text-emerald-400',
    slate: 'text-slate-700 dark:text-slate-200',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
    sky: 'text-sky-600 dark:text-sky-400',
  };
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10" title={hint}>
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <span className={cn('mt-0.5 block font-display text-2xl font-extrabold tabular-nums', tones[tone])}>{formatNumber(value)}</span>
    </div>
  );
}

/** Paste Facebook Page links → their contacts, in a project of its own (Projects → Pasted links). */
export default function PasteLinks() {
  const navigate = useNavigate();
  const { refresh } = useStats();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showBad, setShowBad] = useState(false);
  const [recent, setRecent] = useState([]);
  const seq = useRef(0);

  // the preview follows the text (half a second after typing stops)
  useEffect(() => {
    if (!text.trim()) {
      setPreview(null);
      return undefined;
    }
    const n = ++seq.current;
    setChecking(true);
    const t = setTimeout(() => {
      api('/links/preview', { method: 'POST', body: { text } })
        .then((r) => n === seq.current && setPreview(r))
        .catch((e) => n === seq.current && toast.error(e.message))
        .finally(() => n === seq.current && setChecking(false));
    }, 500);
    return () => clearTimeout(t);
  }, [text]);

  // the batches of an uploaded file are shown with their file (Uploaded files), not one by one here
  const [continuing, setContinuing] = useState(null);
  // a list's stopped pages → read again (POST /jobs/:id/continue)
  const continueList = async (j) => {
    setContinuing(j.id);
    try {
      const r = await api(`/jobs/${j.id}/continue`, { method: 'POST' });
      toast.success(`${formatNumber(r.pages)} pages of "${j.keyword}" are being read again`);
      loadRecent();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setContinuing(null);
    }
  };
  const loadRecent = () => api('/jobs').then((jobs) => setRecent(jobs.filter((j) => j.kind === 'links' && !j.dripId).slice(0, 8))).catch(() => {});
  const [uploads, setUploads] = useState({ allowed: false, drips: [] });
  const [uploadOpen, setUploadOpen] = useState(false);
  const loadUploads = () => api('/links/drips').then(setUploads).catch(() => {});
  useEffect(() => {
    loadRecent();
    loadUploads();
    const t = setInterval(() => {
      if (document.hidden) return;
      loadRecent();
      loadUploads();
    }, 8000);
    return () => clearInterval(t);
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api('/links/import', { method: 'POST', body: { text, name } });
      toast.success(`"${r.name}" — ${formatNumber(r.pages)} Pages`, {
        description: r.alreadyRead ? `${formatNumber(r.alreadyRead)} were read already and are ready now; ${formatNumber(r.toRead)} are being read.` : `${formatNumber(r.toRead)} Pages are being read. You get a notification when it is done.`,
      });
      refresh();
      navigate(`/projects/${r.projectId}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const p = preview;
  const short = p && p.credits != null && p.toRead > p.credits;
  const canSubmit = p && p.valid > 0 && !p.tooMany && !checking && !busy;

  return (
    <div className="pb-16">
      {/* ---------- hero: a headline and one big "AI style" box to paste into ---------- */}
      <div className="relative mx-auto max-w-3xl pt-6 text-center sm:pt-10">
        <span aria-hidden="true" className="pointer-events-none absolute -top-10 left-1/2 h-56 w-[38rem] max-w-[90vw] -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-400/25 via-violet-400/25 to-fuchsia-400/20 blur-3xl" />
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-[12px] font-semibold text-indigo-700 shadow-sm ring-1 ring-indigo-100 backdrop-blur dark:bg-white/5 dark:text-indigo-300 dark:ring-white/10">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Facebook Pages → phone, email, website
        </span>
        <h1 className="relative mt-4 font-display text-[30px] font-extrabold leading-[1.1] tracking-tight text-slate-900 dark:text-white sm:text-[42px]">
          Paste Page links.{' '}
          <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300">Get their contacts.</span>
        </h1>
        <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-slate-500 dark:text-slate-400">
          Drop in up to 500 Facebook Page links — one per line, any format. We read each Page and hand you its contacts in a project of its own.
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-4xl">
        <div className="space-y-6">
          <section className="relative mx-auto max-w-3xl">
            {/* the composer: a glowing gradient edge around a big text box, actions inside its bottom bar */}
            <div
              className={cn(
                'rounded-[28px] bg-gradient-to-br p-[1.5px] transition-shadow duration-300',
                text.trim() ? 'from-indigo-500 via-violet-500 to-fuchsia-500 shadow-[0_24px_60px_-28px_rgba(124,58,237,0.75)]' : 'from-slate-200 via-indigo-200 to-violet-200 shadow-[0_20px_50px_-30px_rgba(91,108,255,0.6)] dark:from-white/10 dark:via-indigo-500/30 dark:to-violet-500/30',
              )}
            >
              <div className="rounded-[26.5px] bg-white dark:bg-slate-900">
                <label htmlFor="links" className="sr-only">Page links, one per line</label>
                <textarea
                  id="links"
                  rows={9}
                  spellCheck={false}
                  autoFocus
                  className="block w-full resize-y rounded-t-[26.5px] border-0 bg-transparent px-5 pb-2 pt-5 font-mono text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0 dark:text-slate-100 sm:px-6"
                  placeholder={EXAMPLE}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && canSubmit && submit()}
                />
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-3 dark:border-white/5 sm:px-4">
                  {/* what the box holds right now */}
                  <span
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold',
                      checking ? 'bg-slate-100 text-slate-500 dark:bg-white/10' : p?.valid ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30' : 'bg-slate-50 text-slate-400 dark:bg-white/5',
                    )}
                    aria-live="polite"
                  >
                    {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Link2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    {checking ? 'Checking…' : p ? `${formatNumber(p.valid)} Page${p.valid === 1 ? '' : 's'} found` : 'One link per line'}
                  </span>
                  <input
                    id="lname"
                    aria-label="Name of the list (optional)"
                    className="h-9 min-w-[160px] flex-1 rounded-full border border-slate-200 bg-slate-50/60 px-3.5 text-[13px] text-slate-700 placeholder:text-slate-400 transition focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                    maxLength={120}
                    placeholder="Name this list (optional)"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  {uploads.allowed && (
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      title="Upload a CSV / TXT file for more than 500"
                      aria-label="Upload a file"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 ring-1 ring-inset ring-slate-200 transition hover:bg-indigo-50 hover:text-indigo-600 dark:ring-white/10 dark:hover:bg-white/10"
                    >
                      <FileUp className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!canSubmit}
                    title="Get contacts (Ctrl + Enter)"
                    className="group ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 pl-4 pr-1.5 text-[13.5px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(124,58,237,0.9)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:from-slate-300 disabled:via-slate-300 disabled:to-slate-300 disabled:shadow-none disabled:hover:translate-y-0 dark:disabled:from-white/10 dark:disabled:via-white/10 dark:disabled:to-white/10"
                  >
                    {p?.valid ? `Get contacts · ${formatNumber(p.valid)}` : 'Get contacts'}
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-4 w-4 transition group-hover:-translate-y-0.5" aria-hidden="true" />}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* the rules, as small chips under the box; the full list on demand */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
              {[
                [CheckCircle2, 'Page, post or username links'],
                [Zap, 'Read in the last 30 days = ready at once'],
                [Coins, '1 credit = 1 Page'],
              ].map(([I, t]) => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-200 dark:bg-white/5 dark:ring-white/10">
                  <I className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" /> {t}
                </span>
              ))}
            </div>
            <details className="group mx-auto mt-3 max-w-2xl text-xs">
              <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-300">
                <Info className="h-3.5 w-3.5" aria-hidden="true" /> Which links work?
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="mt-3 grid gap-4 rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200 dark:bg-white/5 dark:ring-white/10 sm:grid-cols-2">
                <ul className="space-y-1.5">
                  {WORKS.map(([t, ok]) => (
                    <li key={t} className="flex items-start gap-2">
                      <span className={cn('font-bold', ok ? 'text-emerald-600' : 'text-rose-500')} aria-label={ok ? 'works' : 'does not work'}>{ok ? '✓' : '✗'}</span>
                      <span className={cn(!ok && 'text-slate-500')}>{t}</span>
                    </li>
                  ))}
                </ul>
                <ul className="list-disc space-y-1.5 pl-4 text-slate-600 dark:text-slate-300">
                  <li>Business Pages only — a personal profile shows nothing without a login.</li>
                  <li>Text around the links is fine; only the links are taken.</li>
                  <li>Each list becomes its own project (Projects → Pasted links).</li>
                  <li>Pages read in the last 30 days are ready at once. 1 credit = 1 Page.</li>
                </ul>
              </div>
            </details>
          </section>

          {(p || checking) && (
            <section className="card p-5" aria-live="polite">
              <div className="mb-3 flex items-center gap-2">
                <h2 className="font-display font-bold">What will happen</h2>
                {checking && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Checking" />}
              </div>
              {p && (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Tile label="Pages" value={p.valid} tone="green" hint="Different Facebook Pages found in the text" />
                    <Tile label="Ready now" value={p.alreadyRead} tone="sky" hint={`Read in the last 30 days — handed over at once`} />
                    <Tile label="To read" value={p.toRead} tone="slate" hint="Read now through the proxy IPs" />
                    <Tile label="Duplicates" value={p.duplicates} tone="slate" hint="The same Page more than once — counted once" />
                    <Tile label="Not a Page" value={p.invalidCount} tone={p.invalidCount ? 'rose' : 'slate'} hint="Lines that are not a Facebook Page link" />
                    <Tile label="Already in your leads" value={p.inLeads} tone="amber" hint="Not added twice — they also join this list" />
                  </div>
                  {p.tooMany > 0 && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> At most {p.max} Pages at a time — remove {formatNumber(p.tooMany)} and paste them as another list.
                    </p>
                  )}
                  {short && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        You have {formatNumber(p.credits)} credits and {formatNumber(p.toRead)} Pages to read (1 credit = 1 Page). The rest waits until you <Link to="/billing" className="font-semibold underline">add credits</Link>.
                      </span>
                    </p>
                  )}
                  {p.invalidCount > 0 && (
                    <div className="mt-3 rounded-xl border border-rose-200 dark:border-rose-500/30">
                      <button type="button" onClick={() => setShowBad((v) => !v)} aria-expanded={showBad} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-semibold text-rose-700 dark:text-rose-300">
                        {formatNumber(p.invalidCount)} line{p.invalidCount === 1 ? '' : 's'} will be skipped — why
                        <ChevronDown className={cn('h-4 w-4 transition-transform', showBad && 'rotate-180')} />
                      </button>
                      {showBad && (
                        <ul className="max-h-56 divide-y divide-rose-100 overflow-auto border-t border-rose-200 text-xs dark:divide-rose-500/10 dark:border-rose-500/30">
                          {p.invalid.map((x, i) => (
                            <li key={i} className="flex gap-3 px-3 py-1.5">
                              <span className="min-w-0 flex-1 truncate font-mono text-slate-600 dark:text-slate-300" title={x.input}>{x.input}</span>
                              <span className="shrink-0 text-rose-600 dark:text-rose-300">{x.reason}</span>
                            </li>
                          ))}
                          {p.invalidCount > p.invalid.length && <li className="px-3 py-1.5 text-slate-500">… and {formatNumber(p.invalidCount - p.invalid.length)} more</li>}
                        </ul>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <UploadsCard drips={uploads.drips} onChange={loadUploads} />

          {recent.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 font-display font-bold">Your pasted lists</h2>
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {recent.map((j) => {
                  const done = j.pageCount && j.scraped >= j.pageCount;
                  return (
                    <li key={j.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <Link2 className="h-4 w-4 shrink-0 text-sky-500" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{j.keyword}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatNumber(j.pageCount)} Pages · {formatNumber(j.withContact)} with contact · {timeAgo(j.createdAt)}
                        </p>
                      </div>
                      <div className="w-32">
                        {done ? (
                          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Done</span>
                        ) : (
                          <>
                            <Progress value={j.pageCount ? (j.scraped / j.pageCount) * 100 : 0} />
                            <span className="mt-1 block text-[11px] tabular-nums text-slate-500">{formatNumber(j.scraped)}/{formatNumber(j.pageCount)} read</span>
                            {j.stoppedPages > 0 && !j.pending && <span className="block text-[11px] font-medium tabular-nums text-rose-500">{formatNumber(j.stoppedPages)} stopped</span>}
                          </>
                        )}
                      </div>
                      {j.stoppedPages > 0 && !j.pending && (
                        <Button size="sm" variant="soft" loading={continuing === j.id} onClick={() => continueList(j)}>
                          {continuing !== j.id && <Play className="h-3.5 w-3.5" />} Continue
                        </Button>
                      )}
                      {j.projectId && (
                        <Link to={`/projects/${j.projectId}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10">
                          <FolderOpen className="h-3.5 w-3.5" /> Open
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Link to="/projects?source=links" className="mt-2 inline-block text-xs font-semibold text-slate-500 hover:text-indigo-600">All pasted lists in Projects →</Link>
            </section>
          )}
        </div>

        <UploadLinksModal open={uploadOpen} onClose={() => setUploadOpen(false)} onStarted={loadUploads} />

      </div>
    </div>
  );
}
