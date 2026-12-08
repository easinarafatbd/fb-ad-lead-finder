import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowRight, Check, ChevronRight, Copy, Home, Link2, Lock, Loader2, RefreshCw, Rocket } from 'lucide-react';
import { api, extensionHere } from '../lib/api';
import { cn } from '../lib/utils';
import { useStats } from '../components/Layout';
import { ChromeLogo, Icon3D } from '../components/BrandIcons';

// the extension in the Chrome Web Store (the server can override it: /api/public/extension → storeUrl)
const STORE = 'https://chromewebstore.google.com/detail/pcdmbdeopbhleoojonmkkliclnllmkcg';
const ease = [0.22, 1, 0.36, 1];

/** Where you are: Home › Getting started › Connect extension. */
function Crumbs() {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
        <li>
          <Link to="/dashboard" className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white">
            <Home className="h-3.5 w-3.5" aria-hidden="true" /> Home
          </Link>
        </li>
        <ChevronRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" aria-hidden="true" />
        <li className="px-1.5 py-1 font-medium text-slate-500 dark:text-slate-400">Getting started</li>
        <ChevronRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" aria-hidden="true" />
        <li aria-current="page" className="rounded-lg bg-indigo-50 px-2 py-1 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
          Connect extension
        </li>
      </ol>
    </nav>
  );
}

/** Chrome ↔ FB Lead Finder: two tiles joined by a line that flows while waiting and turns green once linked. */
function Bridge({ linked }) {
  return (
    <div className="flex items-center justify-center gap-3 sm:gap-4" aria-hidden="true">
      <Icon3D tone="white" size="lg">
        <ChromeLogo className="relative h-11 w-11" />
      </Icon3D>
      <div className="relative h-2 w-16 sm:w-24">
        <span className={cn('absolute inset-y-[3px] left-0 right-0 rounded-full', linked ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-white/10')} />
        {!linked &&
          [0, 1, 2].map((k) => (
            <motion.span
              key={k}
              className="absolute top-0 h-2 w-2 rounded-full bg-indigo-500"
              initial={{ left: '0%', opacity: 0 }}
              animate={{ left: ['0%', '92%'], opacity: [0, 1, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, delay: k * 0.6, ease: 'easeInOut' }}
            />
          ))}
        {linked && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-white dark:ring-[#121020]">
            <Check className="h-4 w-4" strokeWidth={3} />
          </motion.span>
        )}
      </div>
      <Icon3D tone="brand" size="lg">
        <img src="/favicon.png" alt="" className="relative h-12 w-12 rounded-[22%]" />
      </Icon3D>
    </div>
  );
}

/** One step card: a 3D icon, the title, ONE sentence, and its action — done / now / later. */
function Step({ n, icon, title, text, status, children }) {
  const done = status === 'done';
  const now = status === 'now';
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 + n * 0.08, ease }}
      className={cn(
        'relative flex flex-col rounded-[22px] border p-5 transition',
        now && 'border-indigo-200 bg-white shadow-card-hover ring-4 ring-indigo-500/10 dark:border-indigo-400/30 dark:bg-white/[0.04]',
        done && 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-400/20 dark:bg-emerald-500/[0.05]',
        !now && !done && 'border-slate-200/80 bg-slate-50/50 dark:border-white/[0.07] dark:bg-white/[0.02]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        {icon}
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold',
            done && 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
            now && 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200',
            !now && !done && 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400',
          )}
        >
          {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> : !now && <Lock className="h-3 w-3" aria-hidden="true" />}
          {done ? 'Done' : now ? `Step ${n}` : 'Next'}
        </span>
      </div>
      <h3 className={cn('mt-4 font-display text-[17px] font-bold tracking-tight', !now && !done ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white')}>{title}</h3>
      <p className="mt-1 text-[13px] leading-snug text-slate-500 dark:text-slate-400">{text}</p>
      <div className="mt-auto pt-4">{children}</div>
    </motion.li>
  );
}

/**
 * /connect-extension — links the Chrome extension on this computer to this account, without copying keys:
 * the page makes a key and hands it to the extension (extension/content/dashboard.js → background).
 */
export default function ConnectExtension() {
  const { refresh, onb } = useStats();
  const [state, setState] = useState('idle'); // idle | connecting | connected | no-extension
  const [manualKey, setManualKey] = useState('');
  const [ext, setExt] = useState(null); // { version, storeUrl }
  const stateRef = useRef('idle');
  const timerRef = useRef(null);
  const setStepState = (next) => {
    stateRef.current = next;
    setState(next);
  };
  const here = extensionHere();
  useEffect(() => {
    api('/public/extension').then(setExt).catch(() => {});
    return () => clearTimeout(timerRef.current);
  }, []);
  const outdated = here && ext?.version && here !== ext.version;

  useEffect(() => {
    const onMsg = (e) => {
      if (e.source !== window || !e.data || e.data.__fblf !== true) return;
      if (e.data.type === 'connected') {
        clearTimeout(timerRef.current);
        setStepState('connected');
        refresh?.();
        onb?.load?.(); // unlocks the menu right away
        toast.success('The extension is connected to your account');
      }
      if (e.data.type === 'connect-failed') {
        clearTimeout(timerRef.current);
        setStepState('idle');
        toast.error(e.data.error || 'The extension could not save the key');
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [refresh, onb]);

  const connect = async () => {
    clearTimeout(timerRef.current);
    setStepState('connecting');
    try {
      const { key } = await api('/extension/keys', { method: 'POST', body: {} });
      if (!extensionHere()) {
        setManualKey(key);
        setStepState('no-extension');
        return;
      }
      window.postMessage({ __fblf: true, type: 'connect', key, server: window.location.origin }, window.location.origin);
      // no answer in 5 s → an older extension that doesn't know "connect": show the key to paste
      timerRef.current = setTimeout(() => {
        if (stateRef.current === 'connecting') {
          setManualKey(key);
          setStepState('no-extension');
        }
      }, 5000);
    } catch (e) {
      toast.error(e.message);
      setStepState('idle');
    }
  };

  const installed = !!here;
  const linked = state === 'connected';
  const accountLinked = !!onb?.o?.steps?.find((s) => s.key === 'extension')?.done; // some computer of this account
  const storeUrl = ext?.storeUrl || STORE;

  return (
    <div className="mx-auto max-w-5xl">
      <Crumbs />

      {/* the hero: what this page is for, in one sentence, with the Chrome ↔ account bridge */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ease }}
        className="relative overflow-hidden rounded-[28px] border border-indigo-100/80 bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/70 px-6 py-9 text-center dark:border-white/[0.07] dark:from-indigo-500/[0.09] dark:via-white/[0.02] dark:to-violet-500/[0.07] sm:px-10"
      >
        <span aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#5B6CFF]/15 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-16 h-72 w-72 rounded-full bg-violet-400/15 blur-3xl" />
        <div className="relative">
          <Bridge linked={linked} />
          <h1 className="mt-7 font-display text-[28px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[34px]">
            {linked ? 'Your extension is connected' : 'Connect the Chrome extension'}
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-[15px] text-slate-500 dark:text-slate-400">
            {linked ? 'Searches you start now run in this Chrome, in the background.' : 'Add it to Chrome, then link it to your account — it takes about a minute.'}
          </p>
        </div>
      </motion.section>

      {/* the three steps */}
      <ol className="mt-6 grid gap-4 md:grid-cols-3">
        <Step
          n={1}
          icon={
            <Icon3D tone="white">
              <ChromeLogo className="relative h-8 w-8" />
            </Icon3D>
          }
          title="Add to Chrome"
          text={outdated ? `Update available — v${ext.version} (you have v${here}).` : installed ? `Installed on this computer · v${here}` : 'Install it free from the Chrome Web Store.'}
          status={installed && !outdated ? 'done' : 'now'}
        >
          {(!installed || outdated) && (
            <div className="space-y-2">
              <a
                href={storeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
              >
                <ChromeLogo className="h-5 w-5" /> {outdated ? 'Update in Chrome' : 'Add to Chrome — free'}
              </a>
              <button type="button" onClick={() => window.location.reload()} className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Added it? Reload this page
              </button>
            </div>
          )}
        </Step>

        <Step
          n={2}
          icon={<Icon3D icon={Link2} tone={linked ? 'emerald' : installed ? 'brand' : 'slate'} />}
          title="Link your account"
          text={linked ? 'This computer is linked to your account.' : 'One click — no keys to copy.'}
          status={linked ? 'done' : installed ? 'now' : 'later'}
        >
          {!linked && (
            <button
              type="button"
              onClick={connect}
              disabled={state === 'connecting'}
              className={cn(
                'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition active:scale-[0.98] disabled:opacity-70',
                installed ? 'side-active text-white hover:brightness-110' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300',
              )}
            >
              {state === 'connecting' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
              {state === 'connecting' ? 'Connecting…' : 'Connect this computer'}
            </button>
          )}
          {!linked && accountLinked && <p className="mt-2 text-center text-[11px] text-emerald-600 dark:text-emerald-400">Your account already has a connected computer.</p>}
        </Step>

        <Step
          n={3}
          icon={<Icon3D icon={Rocket} tone={linked || accountLinked ? 'amber' : 'slate'} />}
          title="Start searching"
          text="Type a keyword and pick a country."
          status={linked || accountLinked ? 'now' : 'later'}
        >
          {linked || accountLinked ? (
            <Link to="/search?new=1" className="side-active inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition hover:brightness-110">
              Start a search <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <p className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 text-xs font-semibold text-slate-400 dark:border-white/10">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Unlocks after step 2
            </p>
          )}
        </Step>
      </ol>

      {/* an older extension that doesn't answer this page: the key to paste by hand */}
      {state === 'no-extension' && manualKey && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-[22px] border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-400/20 dark:bg-amber-500/[0.06]">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">No answer from the extension — paste this key in its window (Worker key), with server {window.location.origin}.</p>
          <div className="mt-3 flex gap-2">
            <code className="flex-1 truncate rounded-xl bg-white px-3 py-2.5 font-mono text-xs text-slate-700 ring-1 ring-amber-200 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10">{manualKey}</code>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(manualKey).then(() => toast.success('Key copied'))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-slate-700 ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
            </button>
          </div>
          <p className="mt-2 text-xs text-amber-800/70 dark:text-amber-200/60">Shown once · remove it any time in Settings → Extension.</p>
        </motion.div>
      )}

      <p className="mt-6 text-center text-xs text-slate-400">Works in Chrome, Brave and Edge · connect once on each computer you use.</p>
    </div>
  );
}
