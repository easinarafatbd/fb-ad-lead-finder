import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Feather, Laptop, Loader2, MousePointer2, Play, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { cn, timeAgo } from '../lib/utils';
import { Skeleton } from './ui';
import { Icon3D } from './BrandIcons';

/** "3.6.1" >= "3.6.1" — the version a computer runs against the one a feature needs. */
const atLeast = (v, min) => {
  const a = String(v || '0').split('.').map(Number);
  const b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];
  return true;
};

/** One setting of a computer: icon, name, a few words, and its switch. The long explanation is the tooltip. */
function Option({ icon: I, label, hint, title, on, color, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      title={title}
      className={cn(
        'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition',
        on ? 'border-indigo-200 bg-indigo-50/60 dark:border-indigo-500/30 dark:bg-indigo-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20',
      )}
    >
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', on ? `${color} text-white` : 'bg-slate-100 text-slate-400 dark:bg-white/10')}>
        <I className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
        <span className="block text-[11px] text-slate-500">{hint}</span>
      </span>
      <span className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', on ? color : 'bg-slate-200 dark:bg-white/10')}>
        <span className={cn('absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform', on && 'translate-x-4')} />
      </span>
    </button>
  );
}

/**
 * Every computer that runs the extension. Name them, and choose which ones run the searches started in the
 * Dashboard (the others can still press "Collect" in their own Ad Library tab).
 */
export default function PcsCard() {
  const [pcs, setPcs] = useState(null);
  const [names, setNames] = useState({});
  const load = () => api('/pcs').then(setPcs).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
    const t = setInterval(() => !document.hidden && load(), 15000);
    return () => clearInterval(t);
  }, []);

  const save = async (pc, body, msg) => {
    try {
      setPcs(await api(`/pcs/${encodeURIComponent(pc.id)}`, { method: 'PUT', body }));
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(e.message);
    }
  };
  const forget = async (pc) => {
    try {
      setPcs(await api(`/pcs/${encodeURIComponent(pc.id)}`, { method: 'DELETE' }));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const online = (pcs || []).filter((p) => p.online).length;
  const takers = (pcs || []).filter((p) => p.takeQueue && p.online).length;
  return (
    <section className="card p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Icon3D icon={Laptop} tone="sky" size="sm" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Your computers</h2>
          <p className="text-xs text-slate-500">Searches open on a computer with <b>Run searches</b> on.</p>
        </div>
        {pcs?.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {online} of {pcs.length} online
          </span>
        )}
      </div>

      {!pcs ? (
        <Skeleton className="h-28" />
      ) : !pcs.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-white/10">No computer connected yet.</div>
      ) : (
        <>
          {takers > 1 && (
            <p className="mb-3 rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              {takers} computers run searches — keep it on for one, so you know where each search opens.
            </p>
          )}
          <ul className="space-y-3">
            {pcs.map((p) => (
              <li key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="flex items-center gap-3">
                  <span className="relative">
                    <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl', p.online ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-400 dark:bg-white/10')}>
                      <Laptop className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5" title={p.online ? 'Online' : 'Offline'}>
                      {p.online && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" />}
                      <span className={cn('relative h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-slate-900', p.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600')} />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <input
                      className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 font-display font-bold hover:border-slate-200 focus:border-indigo-400 focus:outline-none dark:hover:border-white/10"
                      placeholder={p.label}
                      aria-label="Computer name"
                      title="Click to rename"
                      value={names[p.id] ?? p.name}
                      onChange={(e) => setNames((n) => ({ ...n, [p.id]: e.target.value }))}
                      onBlur={(e) => e.target.value.trim() !== p.name && save(p, { name: e.target.value }, 'Name saved')}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    />
                    <p className="px-1 text-xs text-slate-500" title={p.ip}>
                      {p.browser} · v{p.version} · <span className={p.online ? 'font-semibold text-emerald-600 dark:text-emerald-400' : ''}>{p.online ? 'online now' : `seen ${timeAgo(p.lastSeen)}`}</span>
                    </p>
                  </div>
                  {p.collecting.length > 0 && (
                    <span className="hidden items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 sm:inline-flex">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> {p.collecting.join(', ')}
                    </span>
                  )}
                  {!p.online && (
                    <button type="button" onClick={() => forget(p)} title="Forget this computer" aria-label="Forget this computer" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <Option
                    icon={Play}
                    label="Run searches"
                    hint="Opens Dashboard searches"
                    title="A search started in the Dashboard opens the Ad Library on this computer. Off: its user can still press Collect in their own Ad Library tab."
                    on={p.takeQueue}
                    color="bg-indigo-600"
                    onClick={() => save(p, { takeQueue: !p.takeQueue }, p.takeQueue ? `${p.label} won't open Dashboard searches` : `${p.label} runs Dashboard searches`)}
                  />
                  <Option
                    icon={Feather}
                    label="Gentle mode"
                    hint="Slower, safer"
                    title="For a server (datacenter) computer: at most 2,000 ads per search, slower pages, 10 minutes between searches, and a 1-hour rest when Facebook asks to slow down"
                    on={p.gentle}
                    color="bg-amber-500"
                    onClick={() => save(p, { gentle: !p.gentle }, p.gentle ? `${p.label}: normal speed` : `${p.label}: gentle mode on`)}
                  />
                  <Option
                    icon={MousePointer2}
                    label="Scroll to collect"
                    hint="Scrolls like a person"
                    title="Scrolls the Ad Library like a person and takes the ads Facebook loads. Keep its Ad Library tab in front. Needs extension 3.6.1+."
                    on={p.scrollCollect}
                    color="bg-sky-500"
                    onClick={() => save(p, { scrollCollect: !p.scrollCollect }, p.scrollCollect ? `${p.label}: collects page by page again` : `${p.label}: collects by scrolling`)}
                  />
                </div>

                {p.oldVersion && <p className="mt-3 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Old extension — update it.</p>}
                {p.scrollCollect && !atLeast(p.version, '3.6.1') && (
                  <p className="mt-3 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Needs extension 3.6.1+ to scroll (this one is v{p.version}).</p>
                )}
                {p.restingUntil && (
                  <p className="mt-3 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    Resting — next search after {new Date(p.restingUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
