import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CheckCircle2, Chrome, Copy, Loader2, PlugZap } from 'lucide-react';
import { api, extensionHere } from '../lib/api';
import { Button, PageHeader } from '../components/ui';
import { useStats } from '../components/Layout';

// the extension in the Chrome Web Store (the server can override it: /api/public/extension → storeUrl)
const STORE = 'https://chromewebstore.google.com/detail/pcdmbdeopbhleoojonmkkliclnllmkcg';

/** "Add to Chrome": opens the Chrome Web Store page. Works in Chrome, Brave and Edge. */
function StoreButton({ url }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700">
      <Chrome className="h-4 w-4" /> Add to Chrome — free
    </a>
  );
}

/**
 * /connect-extension — links the Chrome extension on this computer to this account, without copying keys:
 * the page makes a key and hands it to the extension (extension/content/dashboard.js → background).
 */
export default function ConnectExtension() {
  const { refresh } = useStats();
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
  }, [refresh]);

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

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader icon={PlugZap} title="Connect the Chrome extension" subtitle="Your searches run in your own Chrome — connect it once on each computer you use" />
      <div className="card p-7">
        <ol className="space-y-5">
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">1</span>
            <div>
              <p className="font-semibold">Install the extension in Chrome</p>
              {here && !outdated ? (
                <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-emerald-600"><CheckCircle2 className="h-4 w-4" /> Installed on this computer (v{here})</p>
              ) : (
                <>
                  {outdated ? (
                    <p className="mt-0.5 text-sm text-amber-700 dark:text-amber-400">
                      You have v{here}, the latest is v{ext.version}. Chrome updates it by itself — to update now open <b>chrome://extensions</b> → <b>Developer mode</b> → <b>Update</b>. Still on the old downloaded (ZIP) copy? Remove it there, then add it from the store:
                    </p>
                  ) : (
                    <p className="mt-0.5 text-sm text-slate-500">Free, from the Chrome Web Store. Works in Chrome, Brave and Edge. After adding it, come back and reload this page (F5).</p>
                  )}
                  <StoreButton url={ext?.storeUrl || STORE} />
                </>
              )}
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">2</span>
            <div className="flex-1">
              <p className="font-semibold">Connect it to your account</p>
              {state === 'connected' ? (
                <div key="connected-box">
                  <p className="mt-2 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    <span>Connected — searches you start now open in this Chrome.</span>
                  </p>
                </div>
              ) : (
                <div key="connect-btn-box">
                  <Button variant="primary" className="mt-2" onClick={connect} loading={state === 'connecting'} disabled={state === 'connecting'}>
                    {state !== 'connecting' && <PlugZap className="h-4 w-4 shrink-0" />}
                    <span>Connect this computer</span>
                  </Button>
                </div>
              )}
              {state === 'no-extension' && manualKey && (
                <div className="mt-4 rounded-xl border border-slate-200 p-4 text-sm dark:border-white/10">
                  <p className="text-slate-600 dark:text-slate-300">
                    The extension didn't answer from this page. Open the extension's window (its icon in Chrome), and paste this key under <b>Worker key</b>, with <b>Server URL</b> {window.location.origin}:
                  </p>
                  <div className="mt-3 flex gap-2">
                    <code className="flex-1 truncate rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs dark:bg-white/10">{manualKey}</code>
                    <Button size="sm" onClick={() => navigator.clipboard.writeText(manualKey).then(() => toast.success('Key copied'))}><Copy className="h-3.5 w-3.5" /> Copy</Button>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">The key is shown once. It only works for your account — you can remove it in Settings → Extension.</p>
                </div>
              )}
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">3</span>
            <div>
              <p className="font-semibold">Start your first search</p>
              <p className="mt-0.5 text-sm text-slate-500">Type a keyword — the Ad Library opens in a tab and collects in the background. <Link to="/search?new=1" className="font-semibold text-indigo-600 hover:underline">Go to Searches →</Link></p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
