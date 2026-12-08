// Plugins: extra tools an account turns on. A plugin that is on gets its own place in the menu.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, CalendarClock, Check, Clock, Contact, Megaphone, Plus, Puzzle, Radio, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { PLUGINS } from '../lib/plugins';
import { Button, PageHeader, Skeleton } from '../components/ui';
import { GoogleAdsLogo } from '../components/BrandIcons';
import { cn } from '../lib/utils';

/** How each plugin looks here: its real logo, a soft colour, one short line and three chips. */
const LOOK = {
  googleAds: {
    logo: GoogleAdsLogo,
    glow: 'from-sky-100 via-amber-50 to-emerald-100 dark:from-sky-500/15 dark:via-amber-500/5 dark:to-emerald-500/15',
    line: 'Businesses running Google ads — with contacts.',
    chips: [
      [Megaphone, 'Their ads'],
      [Radio, 'Live now'],
      [CalendarClock, 'Start dates'],
      [Contact, 'Phone · Email · WhatsApp'],
    ],
  },
};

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
      <PageHeader icon={Puzzle} title="Plugins" subtitle="Turn one on — it shows up in your menu." />
      {!list ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-80" /><Skeleton className="h-80" /></div>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const look = LOOK[p.id];
            const Logo = look?.logo;
            const Icon = PLUGINS[p.id]?.icon || Puzzle;
            return (
              <li key={p.id} className="card group flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-20px_rgba(24,22,42,0.3)]">
                {/* the banner with the logo */}
                <div className={cn('relative flex h-36 items-center justify-center bg-gradient-to-br', look?.glow || 'from-indigo-100 to-violet-100 dark:from-indigo-500/15 dark:to-violet-500/15')}>
                  <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.9),transparent_60%)] dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),transparent_60%)]" />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-white shadow-[0_14px_30px_-12px_rgba(24,22,42,0.35)] ring-1 ring-slate-200/70 transition group-hover:scale-105 dark:bg-slate-900 dark:ring-white/10">
                    {Logo ? <Logo className="h-11 w-11" /> : <Icon className="h-9 w-9 text-indigo-600" aria-hidden="true" />}
                  </span>
                  <span className="absolute right-3 top-3">
                    {p.installed ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> On
                      </span>
                    ) : p.lock ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-sm ring-1 ring-amber-200 dark:bg-slate-900/80 dark:text-amber-300 dark:ring-amber-500/30">
                        <Clock className="h-3 w-3" aria-hidden="true" /> Soon
                      </span>
                    ) : null}
                  </span>
                </div>

                {/* name, one line, what you get */}
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-display text-xl font-extrabold tracking-tight">{p.name}</h2>
                  <p className="mt-1 text-sm text-slate-500">{look?.line || p.short}</p>
                  {look?.chips && (
                    <ul className="mt-4 flex flex-wrap gap-1.5">
                      {look.chips.map(([I, t]) => (
                        <li key={t} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/70 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10">
                          <I className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" /> {t}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-auto flex items-center gap-2 pt-5">
                    {p.lock && !p.installed ? (
                      <span className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-100 text-sm font-bold text-slate-500 dark:bg-white/5" title={p.lock}>
                        <Clock className="h-4 w-4" aria-hidden="true" /> Coming soon
                      </span>
                    ) : p.installed ? (
                      <>
                        {!p.lock && (
                          <Link to={p.path} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-md shadow-indigo-600/20 hover:brightness-110">
                            Open <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        )}
                        <Button variant="outline" className="h-11" loading={busy === p.id} onClick={() => toggle(p)}>Remove</Button>
                      </>
                    ) : (
                      <Button variant="primary" className="h-11 w-full" loading={busy === p.id} onClick={() => toggle(p)}>
                        <Plus className="h-4 w-4" aria-hidden="true" /> Turn on
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}

          {/* more to come */}
          <li className="flex min-h-[18rem] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center dark:border-white/10">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/5">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 font-display font-bold text-slate-700 dark:text-slate-200">More tools coming</p>
            <p className="mt-1 text-xs text-slate-500">New plugins show up here.</p>
          </li>
        </ul>
      )}
    </div>
  );
}
