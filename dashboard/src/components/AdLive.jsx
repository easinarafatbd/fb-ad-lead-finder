// Ad Tracker → Live check: the Ad check engine (on / off, its own IPs) and the check running now — how far it is,
// how fast, each project's progress, the pages just checked (server: adCheck.js liveCheck). Opens by itself when a
// check is started.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Radar, RotateCw, Save, Square } from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatNumber, safeUrl } from '../lib/utils';
import { Badge, Button, Skeleton } from './ui';

const RESULT = {
  live: ['Running ads', 'emerald', 'bg-emerald-500'],
  ran: ['Ran before', 'amber', 'bg-amber-500'],
  none: ['No ads', 'slate', 'bg-slate-400'],
  noid: ['No Ad Library page', 'slate', 'bg-slate-300 dark:bg-slate-600'],
  failed: ['Could not check', 'rose', 'bg-rose-400'],
};
const timeLeft = (min) => (min == null ? '' : min < 1 ? 'less than a minute left' : min < 90 ? `about ${min} min left` : `about ${Math.round(min / 60)} h left`);
const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

/** The engine: its switch, its IPs (the admin sets how many). */
function Engine({ e, admin, onSwitch, onIps, busy }) {
  const [edit, setEdit] = useState(false);
  const [n, setN] = useState(String(e.reserve || 10));
  useEffect(() => setN(String(e.reserve || 10)), [e.reserve]);
  const on = e.ready;
  const state = e.why === 'no-ips' ? ['Needs its own IPs', 'bg-amber-500'] : e.paused ? ['Off', 'bg-slate-400'] : ['On', 'bg-emerald-500'];
  return (
    <section className={cn('card p-6', on ? 'ring-1 ring-emerald-200 dark:ring-emerald-500/30' : '')} aria-labelledby="eng-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white', on ? 'bg-emerald-500' : 'bg-slate-400')}>
            <Radar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="eng-title" className="flex items-center gap-2 font-display text-lg font-bold">
              Ad check engine
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold dark:bg-white/10">
                <span className={cn('h-2 w-2 rounded-full', state[1], on && 'animate-pulse')} aria-hidden="true" /> {state[0]}
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {e.own ? `${formatNumber(e.ips)} IPs of its own · ${e.lanes} pages at a time — it never uses the searches' IPs.` : 'It works only on IPs of its own, so the searches are never slowed down.'}
            </p>
            {admin && e.own && !edit && (
              <button type="button" onClick={() => setEdit(true)} className="mt-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">Change the number of IPs</button>
            )}
          </div>
        </div>
        {e.own && (
          <button
            type="button"
            role="switch"
            aria-checked={!e.paused}
            aria-label="Ad check engine on or off"
            disabled={busy}
            onClick={() => onSwitch(e.paused)}
            className={cn('relative h-8 w-14 shrink-0 rounded-full transition', !e.paused ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-white/20', busy && 'opacity-60')}
          >
            <span className={cn('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', !e.paused ? 'left-7' : 'left-1')} />
          </button>
        )}
      </div>

      {(!e.own || edit) &&
        (admin ? (
          <div className="mt-5 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-4 dark:bg-white/5">
            <div>
              <label htmlFor="eng-ips" className="label">IPs only for the engine</label>
              <input id="eng-ips" type="number" min={1} max={50} className="input w-36 tabular-nums" value={n} onChange={(x) => setN(x.target.value)} />
            </div>
            <Button variant="primary" loading={busy} disabled={!(Number(n) > 0)} onClick={() => onIps(Number(n)).then(() => setEdit(false))}>
              <Save className="h-4 w-4" aria-hidden="true" /> Save
            </Button>
            {edit && <Button variant="ghost" onClick={() => setEdit(false)}>Cancel</Button>}
            <p className="w-full text-xs text-slate-500">Up to 50 — taken from the end of your static IP list. 50 IPs check about 8 pages at a time.</p>
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">An admin has to give the engine its own IPs first.</p>
        ))}
    </section>
  );
}

// one lane's step: what the engine is doing with that page right now
const STEP = {
  read: ['Reading the Facebook page', 'to find its Ad Library ID', 'bg-amber-400', 'text-amber-800 dark:text-amber-200'],
  library: ['Asking the Ad Library', 'is it running ads now?', 'bg-indigo-500', 'text-indigo-700 dark:text-indigo-200'],
  save: ['Saving the result', 'into the lead and this round', 'bg-emerald-500', 'text-emerald-700 dark:text-emerald-300'],
};
const slug = (l) => {
  try {
    const u = new URL(l.url);
    return decodeURIComponent(u.pathname.replace(/\/+$/, '').split('/').pop() || u.searchParams.get('id') || l.pageId);
  } catch {
    return l.pageId || 'a page';
  }
};

const hhmm = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const mmss = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Is the engine working or resting, and what Facebook answered in the last 5 minutes (per kind of try, per IP). */
function EngineHealth({ h, ips, busy, lanes }) {
  const [now, setNow] = useState(Date.now());
  const resting = h.restUntil && new Date(h.restUntil).getTime() > now;
  const readPause = h.readPauseUntil && new Date(h.readPauseUntil).getTime() > now;
  useEffect(() => {
    if (!resting && !readPause) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [resting, readPause]);
  const t = h.tries || {};
  const reads = (t.read || 0) + (t.wall || 0) + (t.neterr || 0);
  const libs = (t.lib || 0) + (t.libfail || 0);
  const tiles = [
    ['Pages opened', t.read || 0, reads, 'bg-emerald-500', 'Facebook pages read to find the Ad Library ID'],
    ['Login walls', t.wall || 0, reads, 'bg-rose-500', 'Facebook sent the login page instead of the Page'],
    ['Connection errors', t.neterr || 0, reads, 'bg-amber-500', 'the proxy IP did not answer'],
    ['Ad Library answered', t.lib || 0, libs, 'bg-indigo-500', 'the Ad Library opened'],
    ['Ad Library failed', t.libfail || 0, libs, 'bg-rose-400', 'the Ad Library did not open on that IP'],
    ['Put back for later', t.deferred || 0, 0, 'bg-slate-400', 'pages known only by name, waiting because of the login wall (not failed)'],
  ];
  const state = resting
    ? ['Resting', 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30', 'bg-amber-500']
    : busy > 0
      ? ['Working', 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30', 'bg-emerald-500 animate-pulse']
      : ['Idle', 'bg-slate-50 text-slate-700 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10', 'bg-slate-400'];
  return (
    <div className="mt-4 space-y-3">
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-3 text-sm ring-1', state[1])} role="status">
        <span className="flex items-center gap-2 font-semibold">
          <span className={cn('h-2.5 w-2.5 rounded-full', state[2])} aria-hidden="true" /> {state[0]}
        </span>
        {resting ? (
          <span>
            Back at <b>{hhmm(h.restUntil)}</b> — <b className="tabular-nums">{mmss(new Date(h.restUntil).getTime() - now)}</b> left. {h.breakAfter} pages failed in a row
            {h.restWhy ? ` (${h.restWhy})` : ''}.{h.restCount > 1 ? ` Rest number ${h.restCount} since the engine started.` : ''}
          </span>
        ) : (
          <span>
            {busy} of {lanes} lanes busy · failures in a row: <b className="tabular-nums">{h.failStreak}</b> of {h.breakAfter} (at {h.breakAfter} it rests 10 min)
            {h.restCount > 0 ? ` · rested ${h.restCount}× since the engine started` : ''}
          </span>
        )}
      </div>
      {readPause ? (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/30" role="status">
          <b>Page reads paused</b> — Facebook showed its login wall {h.readPauseAfter} times in a row. Pages known only by name wait until <b>{hhmm(h.readPauseUntil)}</b> (
          <b className="tabular-nums">{mmss(new Date(h.readPauseUntil).getTime() - now)}</b> left); pages that already have their Ad Library ID are still checked.
          {h.readPauses > 1 ? ` Pause number ${h.readPauses} since the engine started.` : ''}
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Page reads that met the login wall in a row: <b className="tabular-nums">{h.wallStreak ?? 0}</b> of {h.readPauseAfter ?? 5} (then name-only pages wait 15 min — they are put back, not failed)
          {h.readPauses > 0 ? ` · paused ${h.readPauses}× since the engine started` : ''}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map(([label, n, of, dot, hint]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-white/5" title={hint}>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden="true" /> {label}
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">
              {formatNumber(n)}
              {of > 0 && <span className="ml-1 text-xs font-normal text-slate-500">{Math.round((n / of) * 100)}%</span>}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Tries in the last 5 min. IPs in the last 15 min (an IP that met the wall is left out of page reads for 15 min): <b className="text-rose-600">{h.wallIps}</b> of {ips} got a login wall, <b className="text-amber-600">{h.errIps}</b> had a connection error.
      </p>
    </div>
  );
}

/** The engine at work: one box per lane — the page in it, its step, how long it has been on it. */
function EngineWork({ lanes, work }) {
  const boxes = Array.from({ length: Math.max(lanes, work.lanes.length) }, (_, i) => work.lanes[i] || null);
  const busy = work.lanes.length;
  const resting = !!work.health?.restUntil && new Date(work.health.restUntil).getTime() > Date.now();
  return (
    <section className="card p-6" aria-labelledby="work-title">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="work-title" className="font-display text-lg font-bold">The engine at work</h2>
        <span className="text-sm text-slate-500">
          {busy} of {lanes} lanes busy{work.perMin > 0 ? ` · ${formatNumber(work.perMin)} pages a minute (last 5 min)` : ''}
        </span>
      </div>
      {work.health && <EngineHealth h={work.health} ips={work.ips} busy={busy} lanes={lanes} />}
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {boxes.map((l, i) => {
          const s = l ? STEP[l.step] || STEP.library : null;
          const slow = l && l.secs > 20;
          return (
            <li key={i} className={cn('rounded-xl border p-3.5', l ? 'border-slate-200 bg-white dark:border-white/10 dark:bg-white/5' : 'border-dashed border-slate-200 dark:border-white/10')}>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Lane {i + 1}</span>
                {l && <span className={cn('tabular-nums', slow && 'text-amber-600')}>{l.secs} s</span>}
              </div>
              {l ? (
                <>
                  <p className={cn('mt-1.5 flex items-center gap-1.5 text-sm font-semibold', s[3])}>
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', s[2], 'animate-pulse')} aria-hidden="true" /> {s[0]}
                  </p>
                  <p className="text-[11px] text-slate-500">{s[1]}</p>
                  <p className="mt-1.5 truncate text-xs text-slate-700 dark:text-slate-200" title={l.url || ''}>{l.url ? slug(l) : 'another account’s page'}</p>
                </>
              ) : (
                <p className={cn('mt-1.5 text-sm', resting ? 'text-amber-600' : 'text-slate-400')}>{resting ? 'Resting — engine paused' : 'Waiting for a page'}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-slate-500">
        A page known only by its name is read on Facebook first (about 3 s) to find its Ad Library ID, then the Ad Library is asked (about 4 s). A lane on one page for over 20 s is waiting on Facebook.
      </p>
    </section>
  );
}

function Projects({ rows, count, done }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 12);
  return (
    <div>
      <h3 className="text-sm font-semibold">
        Projects <span className="font-normal text-slate-500">— {formatNumber(done)} of {formatNumber(count)} finished</span>
      </h3>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/5">
        {shown.map((p) => {
          const finished = p.done >= p.total;
          return (
            <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_auto]">
              <span className="min-w-0 truncate text-sm font-medium" title={p.name}>{p.name}</span>
              <span className="order-3 col-span-2 flex items-center gap-2 sm:order-none sm:col-span-1">
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <span className={cn('block h-full rounded-full transition-[width] duration-700', finished ? 'bg-emerald-500' : 'bg-indigo-500')} style={{ width: `${Math.max(2, pct(p.done, p.total))}%` }} />
                </span>
                <span className="w-10 text-right text-xs tabular-nums text-slate-500">{pct(p.done, p.total)}%</span>
              </span>
              <span className="text-right text-xs tabular-nums text-slate-500">
                {formatNumber(p.done)} / {formatNumber(p.total)}
                {p.live > 0 && <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-300">{formatNumber(p.live)} running ads</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {rows.length > 12 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-2 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
          {all ? 'Show fewer' : `Show all ${formatNumber(rows.length)}`}
        </button>
      )}
    </div>
  );
}

export default function AdLive({ admin, onStop, onEngine, goOverview }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef();
  const load = useCallback(() => api('/ad-check/live').then(setD).catch(() => {}), []);
  // every 3 s while a check runs, every 15 s otherwise
  useEffect(() => {
    let stop = false;
    const loop = async () => {
      if (!document.hidden) await load();
      if (!stop) timer.current = setTimeout(loop, d?.current ? 3000 : 15000);
    };
    loop();
    return () => {
      stop = true;
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, !!d?.current]);

  const switchEngine = async (on) => {
    setBusy(true);
    try {
      setD(await api('/ad-check/engine', { method: 'PUT', body: { on } }));
      toast.success(on ? 'The engine is on' : 'The engine is off — checking waits until it is on again');
      onEngine?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const setIps = async (reserve) => {
    setBusy(true);
    try {
      await api('/ad-check/admin/engine', { method: 'PUT', body: { reserve } });
      await load();
      toast.success(`${reserve} IPs set aside for the engine`);
      onEngine?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!d) return <Skeleton className="h-72" />;
  const c = d.current;
  const p = c ? pct(c.done, c.total) : 0;
  return (
    <div className="space-y-5">
      <Engine e={d.engine} admin={admin} onSwitch={switchEngine} onIps={setIps} busy={busy} />
      {d.engine.ready && d.work && (c || d.work.lanes.length > 0) && <EngineWork lanes={d.engine.lanes} work={d.work} />}

      {c && !c.mine && (
        <section className="card p-6">
          <h2 className="font-display text-lg font-bold">Another check is running</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {formatNumber(c.done)} of {formatNumber(c.total)} pages ({p}%). Only one check runs at a time — yours can start when it is done.
          </p>
        </section>
      )}

      {c && c.mine && (
        <section className="card p-6" aria-labelledby="live-title" aria-live="polite">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="live-title" className="font-display text-lg font-bold">Checking now</h2>
            {d.engine.ready ? <Badge tone="indigo" dot="pulse">Running</Badge> : <Badge tone="amber">Waiting — the engine is off</Badge>}
            <span className="text-xs text-slate-500">started {new Date(c.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · runs on the server, you can close this page</span>
            <Button size="sm" variant="ghost" className="ml-auto text-rose-600" onClick={() => onStop(c.id).then(load)}>
              <Square className="h-3 w-3 fill-current" aria-hidden="true" /> Stop
            </Button>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2">
            <p className="font-display text-5xl font-extrabold tabular-nums tracking-tight">{p}%</p>
            <p className="pb-1.5 text-sm text-slate-600 dark:text-slate-300">
              <b className="tabular-nums">{formatNumber(c.done)}</b> of <b className="tabular-nums">{formatNumber(c.total)}</b> pages checked
              {c.perMin > 0 && <> · {formatNumber(c.perMin)} a minute · {timeLeft(c.minutesLeft)}</>}
            </p>
          </div>
          <div className="mt-3 h-4 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-label="Pages checked" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-[width] duration-700" style={{ width: `${Math.max(1, p)}%` }} />
          </div>

          {/* what it found so far */}
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Object.entries(RESULT).map(([k, [label, , dot]]) => (
              <li key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                <span className="flex items-center gap-1.5 text-xs text-slate-500"><span className={cn('h-2 w-2 rounded-full', dot)} aria-hidden="true" />{label}</span>
                <span className="mt-0.5 block font-display text-xl font-extrabold tabular-nums">{formatNumber(c.counts?.[k] || 0)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 grid gap-6 xl:grid-cols-[3fr_2fr]">
            {c.projects?.length > 0 && <Projects rows={c.projects} count={c.projectCount} done={c.projectsDone} />}
            {c.recent?.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold">Just checked</h3>
                <ul className="mt-3 space-y-1.5">
                  {c.recent.map((r, i) => (
                    <li key={`${r.pageId}-${i}`} className="flex items-center gap-2 text-sm">
                      <Badge tone={RESULT[r.status]?.[1] || 'slate'}>{RESULT[r.status]?.[0] || r.status}</Badge>
                      {safeUrl(r.url) ? (
                        <a href={safeUrl(r.url)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 truncate hover:text-indigo-600">
                          <span className="truncate">{r.name}</span> <ExternalLink className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="truncate">{r.name}</span>
                      )}
                      {r.status === 'live' && <span className="ml-auto shrink-0 text-xs tabular-nums text-slate-500">{formatNumber(r.adsNow)} ads</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {!c && (
        <section className="card p-8 text-center">
          <h2 className="font-display text-lg font-bold">Nothing is being checked right now</h2>
          {d.last ? (
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-300">
              The last check ({new Date(d.last.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, {formatNumber(d.last.total)} pages) {d.last.state === 'stopped' ? 'was stopped' : 'finished'}:{' '}
              {formatNumber(d.last.counts?.live || 0)} running ads, {formatNumber((d.last.counts?.ran || 0) + (d.last.counts?.none || 0))} without ads.
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Start a check from the Overview tab — it shows here while it runs.</p>
          )}
          <Button className="mt-4" onClick={goOverview}>
            <RotateCw className="h-4 w-4" aria-hidden="true" /> Go to Overview
          </Button>
        </section>
      )}
    </div>
  );
}
