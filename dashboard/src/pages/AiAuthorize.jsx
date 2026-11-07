import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Ban, Bot, CheckCircle2, Eye, Lock, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from '../components/ui';

/** /ai/authorize — an AI app (Claude, ChatGPT …) asks to connect to this account (OAuth). The user says yes or no. */
export default function AiAuthorize() {
  const { search } = useLocation();
  const params = Object.fromEntries(new URLSearchParams(search));
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api(`/ai/oauth/client?${new URLSearchParams(search)}`).then(setInfo, (e) => setErr(e.message));
  }, [search]);

  const answer = async (deny) => {
    setBusy(deny ? 'deny' : 'allow');
    try {
      const r = await api('/ai/oauth/approve', { method: 'POST', body: { ...params, ...(deny ? { deny: true } : {}) } });
      window.location.assign(r.redirect);
    } catch (e) {
      setErr(e.message);
      setBusy('');
    }
  };

  const shell = (children) => (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="card w-full max-w-md p-7">{children}</div>
    </div>
  );
  if (err) return shell(<><h1 className="font-display text-xl font-bold">Could not connect</h1><p className="mt-2 text-sm text-slate-500">{err}</p></>);
  if (!info) return shell(<p className="text-sm text-slate-500">Loading…</p>);
  if (!info.ok) return shell(<><h1 className="font-display text-xl font-bold">Could not connect</h1><p className="mt-2 text-sm text-slate-500">{info.error}</p></>);

  return shell(
    <>
      <div className="flex items-center justify-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-200"><Sparkles className="h-6 w-6" /></span>
        <span className="text-slate-300">⟷</span>
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25"><Bot className="h-6 w-6" /></span>
      </div>
      <h1 className="mt-5 text-center font-display text-xl font-bold">
        <span className="text-indigo-600 dark:text-indigo-300">{info.name}</span> wants to use your FB Lead Finder account
      </h1>
      <p className="mt-1 text-center text-xs text-slate-500">
        {info.email} · it returns to <b>{info.host}</b>
      </p>

      {info.allowed ? (
        <>
          <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex gap-2.5"><Eye className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /> Read your leads and their contacts, your projects, searches and ad insights</li>
            <li className="flex gap-2.5"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /> Only this account — never your password or anybody else's data</li>
            <li className="flex gap-2.5"><Ban className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /> It can't change, delete or start anything, and reading costs no credits</li>
          </ul>
          <div className="mt-7 flex gap-3">
            <Button className="flex-1" loading={busy === 'deny'} disabled={!!busy} onClick={() => answer(true)}>Cancel</Button>
            <Button variant="primary" className="flex-1" loading={busy === 'allow'} disabled={!!busy} onClick={() => answer(false)}><CheckCircle2 className="h-4 w-4" /> Allow</Button>
          </div>
          <p className="mt-4 text-center text-xs text-slate-400">You can disconnect it any time on the <Link to="/ai-connect" className="underline">AI Connect</Link> page.</p>
        </>
      ) : (
        <>
          <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            AI Connect is not in your plan ({info.plan}). It comes with the paid plans.
          </p>
          <div className="mt-6 flex gap-3">
            <Button className="flex-1" disabled={!!busy} onClick={() => answer(true)}>Cancel</Button>
            <Link to="/billing" className="flex flex-1 items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700">See plans</Link>
          </div>
        </>
      )}
    </>,
  );
}
