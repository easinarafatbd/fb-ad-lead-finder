// Plugins: extra tools an account turns on. A plugin that is on gets its own place in the menu.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Check, Lock, Puzzle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PLUGINS } from '../lib/plugins';
import { Badge, Button, PageHeader, Skeleton } from '../components/ui';

export default function Plugins() {
  const { refreshMe } = useAuth();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    api('/plugins').then((d) => setList(d.plugins), (e) => toast.error(e.message));
  }, []);

  const toggle = async (p) => {
    setBusy(p.id);
    try {
      const d = await api(`/plugins/${p.id}`, { method: 'POST', body: { on: !p.installed } });
      setList(d.plugins);
      await refreshMe();
      toast.success(p.installed ? `${p.name} removed` : `${p.name} is on — find it in the menu`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div>
      <PageHeader icon={Puzzle} title="Plugins" subtitle="Extra tools for your account. Turn one on and it gets its own place in the menu." />
      {!list ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
      ) : !list.length ? (
        <p className="card p-8 text-center text-sm text-slate-500">No plugins yet — new tools will show up here.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((p) => {
            const Icon = PLUGINS[p.id]?.icon || Puzzle;
            return (
              <li key={p.id} className="card flex flex-col p-5">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-glow">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold">
                      {p.name}
                      {p.installed && <Badge tone="emerald" dot>On</Badge>}
                      {p.lock && <Badge tone="amber"><Lock className="h-3 w-3" aria-hidden="true" /> {p.lock}</Badge>}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{p.short}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{p.long}</p>
                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-4">
                  {p.installed && !p.lock && (
                    <Link to={p.path} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-white/5">
                      Open <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                  <Button variant={p.installed ? 'outline' : 'primary'} loading={busy === p.id} disabled={!p.installed && !!p.lock} onClick={() => toggle(p)}>
                    {p.installed ? 'Remove' : <><Check className="h-4 w-4" aria-hidden="true" /> Turn on</>}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
