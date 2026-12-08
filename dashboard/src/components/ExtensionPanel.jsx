import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, KeyRound, PlugZap, Trash2, TriangleAlert } from 'lucide-react';
import { api, extensionHere } from '../lib/api';
import { timeAgo } from '../lib/utils';
import { Button, Skeleton } from './ui';
import { ChromeLogo, Icon3D } from './BrandIcons';
import PcsCard from './PcsCard';

/** Settings → Extension: connect Chrome on this computer, see the computers and keys of this account. */
export default function ExtensionPanel() {
  const [keys, setKeys] = useState(null);
  const load = () => api('/extension/keys').then(setKeys).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);
  const remove = async (k) => {
    try {
      await api(`/extension/keys/${k.id}`, { method: 'DELETE' });
      toast.success('Disconnected — that extension can no longer use your account');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const here = extensionHere();
  return (
    <div className="space-y-6">
      {/* ---------- this computer ---------- */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#5B6CFF] via-[#6D4DF0] to-[#8B3DF0] p-6 text-white shadow-xl shadow-indigo-600/20 sm:p-7">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white shadow-lg">
            <ChromeLogo className="h-10 w-10" />
          </span>
          <div className="min-w-[200px] flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-white/70">This computer</p>
            <h2 className="mt-0.5 font-display text-2xl font-extrabold">{here ? 'Extension is ready' : 'Extension not found'}</h2>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              {here ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />}
              {here ? `Installed · v${here}` : 'Not installed in this browser'}
            </span>
          </div>
          <Link to="/connect-extension">
            <span className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-lg transition hover:bg-indigo-50">
              <PlugZap className="h-4 w-4" aria-hidden="true" /> {here ? 'Connect this computer' : 'Install & connect'}
            </span>
          </Link>
        </div>
      </section>

      {/* ---------- every computer ---------- */}
      <PcsCard />

      {/* ---------- keys ---------- */}
      <section className="card p-6">
        <div className="mb-5 flex items-center gap-3">
          <Icon3D icon={KeyRound} tone="amber" size="sm" />
          <div>
            <h2 className="font-display text-lg font-bold">Access keys</h2>
            <p className="text-xs text-slate-500">Remove the ones you no longer use.</p>
          </div>
        </div>
        {!keys ? (
          <Skeleton className="h-16" />
        ) : !keys.length ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-white/10">No keys yet.</div>
        ) : (
          <ul className="space-y-2">
            {keys.map((k) => (
              <li key={k.id} className="group flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm transition hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-white/10">
                  <ChromeLogo className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <b className="truncate">{k.label || 'Chrome'}</b>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-white/10">…{k.hint}</span>
                  </span>
                  <span className="block text-xs text-slate-500">Added {timeAgo(k.createdAt)} · {k.lastUsed ? `used ${timeAgo(k.lastUsed)}` : 'not used yet'}</span>
                </span>
                <Button size="sm" variant="ghost" className="text-rose-600 opacity-70 group-hover:opacity-100" onClick={() => remove(k)}>
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
