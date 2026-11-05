import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Bot, Check, Copy, KeyRound, Link2, MessageSquareText, Plug, Plus, Sparkles, Trash2, Wrench } from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Button, Modal, PageHeader, Skeleton } from '../components/ui';
import { LockedFeature } from '../components/PlanGate';

const ago = (d) => {
  if (!d) return 'never';
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};

function CopyBox({ value, label, mono = true, multiline }) {
  const [done, setDone] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(value).then(() => {
      setDone(true);
      toast.success(`${label || 'Copied'} copied`);
      setTimeout(() => setDone(false), 1500);
    });
  return (
    <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 pl-3 dark:border-white/10 dark:bg-white/5">
      <code className={cn('min-w-0 flex-1 text-[13px] text-slate-700 dark:text-slate-200', mono && 'font-mono', multiline ? 'whitespace-pre-wrap break-all' : 'truncate leading-8')}>{value}</code>
      <button type="button" onClick={copy} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-white hover:text-indigo-600 dark:hover:bg-white/10" aria-label={`Copy ${label || ''}`}>
        {done ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

const APPS = {
  claude: {
    name: 'Claude',
    steps: (url) => [
      <>Open <b>claude.ai</b> (or the Claude app) → <b>Settings</b> → <b>Connectors</b>.</>,
      <>Click <b>Add custom connector</b>. Name it <b>FB Lead Finder</b> and paste this address: <CopyBox value={url} label="Address" /></>,
      <>Click <b>Add</b>, then <b>Connect</b>. This site opens — click <b>Allow</b>.</>,
      <>In a new chat, turn on <b>FB Lead Finder</b> in the tools menu and ask away.</>,
    ],
  },
  chatgpt: {
    name: 'ChatGPT',
    steps: (url) => [
      <>In ChatGPT open <b>Settings</b> → <b>Apps &amp; Connectors</b> → <b>Advanced settings</b> and turn on <b>Developer mode</b>.</>,
      <>Back in <b>Apps &amp; Connectors</b> click <b>Create</b>. Name: <b>FB Lead Finder</b>, MCP server URL: <CopyBox value={url} label="Address" /> Authentication: <b>OAuth</b>.</>,
      <>Click <b>Create</b>. This site opens — click <b>Allow</b>.</>,
      <>In a chat, pick <b>FB Lead Finder</b> from the <b>+</b> menu (Developer mode) and ask.</>,
    ],
  },
  code: {
    name: 'Cursor · Claude Code · others',
    steps: (url) => [
      <>Make an <b>API key</b> below (it is shown once — keep it like a password).</>,
      <>
        <b>Claude Code</b> — run in a terminal:
        <CopyBox multiline label="Command" value={`claude mcp add --transport http fb-lead-finder ${url} --header "Authorization: Bearer YOUR_KEY"`} />
      </>,
      <>
        <b>Cursor</b> and most other apps — add to <i>mcp.json</i>:
        <CopyBox multiline label="Config" value={JSON.stringify({ mcpServers: { 'fb-lead-finder': { url, headers: { Authorization: 'Bearer YOUR_KEY' } } } }, null, 2)} />
      </>,
      <>Put your key in place of <b>YOUR_KEY</b>. Apps that support OAuth can use the address alone.</>,
    ],
  },
};

const EXAMPLES = [
  'Which 20 of my leads are most worth contacting for Facebook ads management? Why each one?',
  'Make a market report for the keyword "restaurant": hooks, offers, prices, how they take orders.',
  'How many of my leads have WhatsApp but no website? Group them by category.',
  'Write a short Bangla WhatsApp message for page 1234567890 offering a Shopify website.',
  'Which advertisers have run ads the longest in my "skincare" project?',
];

/** /ai-connect — connect Claude, ChatGPT, Cursor … to this account's leads (MCP). */
export default function AiConnect() {
  const [d, setD] = useState(null);
  const [app, setApp] = useState('claude');
  const [newKey, setNewKey] = useState(null);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/ai').then(setD).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  if (!d) return <Skeleton className="h-96 w-full" />;
  const header = <PageHeader icon={Bot} title="AI Connect" subtitle="Use your leads inside Claude, ChatGPT, Cursor and other AI apps — ask in plain words" />;
  if (!d.allowed) {
    return (
      <div className="mx-auto max-w-4xl">
        {header}
        <LockedFeature perk="aiConnect" />
        <p className="mt-4 text-center text-sm text-slate-500">{d.plansWith.length ? `Included in ${d.plansWith.join(', ')}.` : 'Included in the paid plans.'}</p>
      </div>
    );
  }

  const makeKey = async () => {
    setBusy(true);
    try {
      const r = await api('/ai/keys', { method: 'POST', body: { label: label || 'API key' } });
      setNewKey(r.key);
      setLabel('');
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const removeKey = async (k) => {
    if (!window.confirm(`Remove the key "${k.label}"? Apps using it stop working.`)) return;
    await api(`/ai/keys/${k.id}`, { method: 'DELETE' }).catch((e) => toast.error(e.message));
    load();
  };
  const removeConn = async (c) => {
    if (!window.confirm(`Disconnect ${c.name}? It loses access at once.`)) return;
    await api(`/ai/connections/${c.id}`, { method: 'DELETE' }).catch((e) => toast.error(e.message));
    load();
  };
  const pct = d.usage.limit ? Math.min(100, Math.round((d.usage.today * 100) / d.usage.limit)) : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {header}

      <section className="card relative overflow-hidden p-6">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="relative grid gap-6 md:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">Your MCP server address</p>
            <div className="mt-2">
              <CopyBox value={d.mcpUrl} label="Address" />
            </div>
            <p className="mt-3 text-sm text-slate-500">
              Paste it into your AI app once. The AI can then read your leads, contacts, searches and ad insights — only this account's, and it can't
              change or delete anything. <b className="text-slate-700 dark:text-slate-200">Reading costs no credits.</b>
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">AI calls today</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">
              {d.usage.today}
              <span className="text-base font-semibold text-slate-400"> / {d.usage.limit || '∞'}</span>
            </p>
            {d.usage.limit ? (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div className={cn('h-full rounded-full', pct > 90 ? 'bg-rose-500' : 'bg-indigo-500')} style={{ width: `${pct}%` }} />
              </div>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">Each question may use a few calls. Starts again every day.</p>
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Plug className="h-5 w-5 text-indigo-500" /> Connect your AI app</h2>
        <div className="mt-4 flex flex-wrap gap-2" role="tablist">
          {Object.entries(APPS).map(([k, a]) => (
            <button key={k} type="button" role="tab" aria-selected={app === k} onClick={() => setApp(k)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', app === k ? 'bg-indigo-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300')}>
              {a.name}
            </button>
          ))}
        </div>
        <ol className="mt-5 space-y-3">
          {APPS[app].steps(d.mcpUrl).map((s, i) => (
            <li key={i} className="flex gap-3 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-2">{s}</div>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><MessageSquareText className="h-5 w-5 text-indigo-500" /> Try asking</h2>
          <ul className="mt-4 space-y-2">
            {EXAMPLES.map((x) => (
              <li key={x}>
                <button type="button" onClick={() => navigator.clipboard.writeText(x).then(() => toast.success('Copied — paste it in your AI app'))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-sm text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5">
                  “{x}”
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Ready-made tasks in your AI app: {d.prompts.map((p) => p.title).join(' · ')}.
          </p>
        </section>

        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Wrench className="h-5 w-5 text-indigo-500" /> What the AI can do</h2>
          <ul className="mt-4 space-y-3">
            {d.tools.map((t) => (
              <li key={t.name} className="text-sm">
                <p className="font-semibold text-slate-800 dark:text-slate-100">{t.title}</p>
                <p className="text-xs text-slate-500">{t.description.replace(/^Start here\. /, '').split('. ')[0].replace(/\.$/, '')}.</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Link2 className="h-5 w-5 text-indigo-500" /> Connected apps</h2>
        {d.connections.length ? (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-white/10">
            {d.connections.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-3 text-sm">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-slate-500">Connected {ago(c.createdAt)} · last used {ago(c.lastUsed)}</p>
                </div>
                <Button size="sm" onClick={() => removeConn(c)}><Trash2 className="h-4 w-4" /> Disconnect</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">None yet — connect Claude or ChatGPT with the steps above.</p>
        )}
      </section>

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><KeyRound className="h-5 w-5 text-indigo-500" /> API keys</h2>
        <p className="mt-1 text-sm text-slate-500">For apps without OAuth (Cursor, Claude Code, your own scripts). A key works only for your account. Keep it secret.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <input className="input max-w-xs" placeholder="Name, e.g. Cursor on my laptop" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
          <Button variant="primary" loading={busy} onClick={makeKey}><Plus className="h-4 w-4" /> New key</Button>
        </div>
        {d.keys.length ? (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-white/10">
            {d.keys.map((k) => (
              <li key={k.id} className="flex items-center gap-3 py-3 text-sm">
                <KeyRound className="h-4 w-4 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{k.label} <span className="font-mono text-xs font-normal text-slate-400">fblf_…{k.hint}</span></p>
                  <p className="text-xs text-slate-500">Made {ago(k.createdAt)} · last used {ago(k.lastUsed)}</p>
                </div>
                <Button size="sm" onClick={() => removeKey(k)}><Trash2 className="h-4 w-4" /> Remove</Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <Modal open={!!newKey} onClose={() => setNewKey(null)} title="Your new API key" footer={<Button variant="primary" onClick={() => setNewKey(null)}>I saved it</Button>}>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Copy it now — it is shown only once. Use it as <b>Authorization: Bearer …</b></p>
        {newKey && <CopyBox value={newKey} label="Key" />}
      </Modal>
    </div>
  );
}
