// "Get free credits": up to 100, each way once per account — 20 welcome (given on the first visit), connect Facebook
// (+10), connect LinkedIn (+10), post about the map on social media and paste the link (+60). 1 credit opens one
// business in full: name, phone, WhatsApp, email, website. The server checks everything and gives each bonus once.
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Copy, Download, ExternalLink, Gift, Loader2, X } from 'lucide-react';
import { api, cn, distSlug, logEvent, num, track } from '../lib/util';

const BRAND = {
  facebook: { name: 'Facebook', bg: '#1877F2', d: 'M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z' },
  linkedin: { name: 'LinkedIn', bg: '#0A66C2', d: 'M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z' },
};
const Logo = ({ k }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="#fff" aria-hidden="true"><path d={BRAND[k].d} /></svg>
);

export default function EarnCredits({ acct, districts, total, dark, notice, onClaimed, onClose }) {
  const b = acct?.bonus;
  const [open, setOpen] = useState(() => (acct?.shareClaimed ? '' : 'post'));
  const [connecting, setConnecting] = useState('');
  const [cerr, setCerr] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const connect = async (provider) => {
    setCerr('');
    setConnecting(provider);
    try {
      const r = await api(`/map/connect/${provider}`, { method: 'POST', body: { client: 'web' } });
      track(`connect-${provider}`);
      window.location.href = r.url;
    } catch (x) {
      setCerr(x.message);
      setConnecting('');
    }
  };

  const totalFree = b?.total || 100;
  const earned = b ? ['welcome', 'facebook', 'linkedin', 'post'].reduce((n, k) => n + (b[k].done ? b[k].credits : 0), 0) : 0;
  const card = cn('rounded-2xl ring-1', dark ? 'bg-white/[0.04] ring-white/10' : 'bg-white ring-ink-200');
  const doneTag = (n) => (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"><Check className="h-3.5 w-3.5" /> +{n}</span>
  );

  const row = (k, icon, title, sub, right) => (
    <li key={k} className={cn(card, 'flex items-center gap-3 p-3.5')}>
      {icon}
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">{title}</p>
        <p className="text-xs opacity-60">{sub}</p>
      </div>
      {right}
    </li>
  );
  const social = (k) => {
    const s = b?.[k];
    if (!s) return null;
    const right = s.done ? (
      doneTag(s.credits)
    ) : s.ready === false ? (
      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', dark ? 'bg-white/10 text-white/70' : 'bg-ink-100 text-ink-500')}>Coming soon</span>
    ) : (
      <button onClick={() => connect(k)} disabled={!!connecting} className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-white disabled:opacity-60" style={{ background: BRAND[k].bg }}>
        {connecting === k ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Connect · +{s.credits}
      </button>
    );
    return row(k, <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: BRAND[k].bg }}><Logo k={k} /></span>, `Connect ${BRAND[k].name}`, s.done ? `Connected${s.name ? ` as ${s.name}` : ''}` : `+${s.credits} credits · just a login, we never post for you`, right);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/45 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-labelledby="earn-title">
      <div className={cn('max-h-[92svh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] shadow-2xl sm:rounded-[28px]', dark ? 'bg-night-800 text-white' : 'bg-ink-50 text-ink-900')}>
        <div className="relative bg-gradient-to-br from-brand-600 to-brand-800 p-6 text-white">
          <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20"><Gift className="h-5 w-5" /></span>
          <h2 id="earn-title" className="mt-3 font-display text-2xl font-extrabold tracking-tight">Earn up to {totalFree} free credits</h2>
          <p className="mt-1 text-sm text-white/85">1 credit unlocks one business: name, phone, WhatsApp, email, website and Facebook Page.</p>
          <div className="mt-4">
            <div className="flex justify-between text-xs font-semibold text-white/85">
              <span>{num(earned)} of {num(totalFree)} earned</span>
              <span>You have {num(acct?.credits || 0)} credits</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuemin={0} aria-valuemax={totalFree} aria-valuenow={earned} aria-label="Free credits earned">
              <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, (earned / totalFree) * 100)}%` }} />
            </div>
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-6">
          {notice && (
            <p role="status" className={cn('flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold', notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
              {notice.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              {notice.ok
                ? notice.credits > 0
                  ? `${BRAND[notice.provider]?.name || 'Account'} connected — you got ${notice.credits} credits.`
                  : `${BRAND[notice.provider]?.name || 'Account'} is connected.`
                : notice.error}
            </p>
          )}
          {cerr && <p role="alert" className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {cerr}</p>}

          <ul className="space-y-2.5">
            {b && row('welcome', <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white"><Gift className="h-5 w-5" /></span>, 'Welcome gift', `${b.welcome.credits} credits for joining`, doneTag(b.welcome.credits))}
            {social('facebook')}
            {social('linkedin')}
            <li className={card}>
              <button onClick={() => setOpen((o) => (o === 'post' ? '' : 'post'))} aria-expanded={open === 'post'} className="flex w-full items-center gap-3 p-3.5 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-ink-900"><Download className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">Post about the map</span>
                  <span className="block text-xs opacity-60">{acct?.shareClaimed ? 'Thanks for sharing — you can still post anytime' : `+${acct?.shareCredits || 60} credits · Facebook, LinkedIn, Instagram, X…`}</span>
                </span>
                {acct?.shareClaimed ? doneTag(acct.shareCredits || 60) : <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">+{acct?.shareCredits || 60}</span>}
                <ChevronDown className={cn('h-4 w-4 shrink-0 opacity-50 transition', open === 'post' && 'rotate-180')} />
              </button>
              {open === 'post' && <PostSteps acct={acct} districts={districts} total={total} dark={dark} onClaimed={onClaimed} />}
            </li>
          </ul>
          {freeDone(acct) && (
            <p className="pt-1 text-center text-sm opacity-70">You got every free credit. For every business in full, <a className="font-semibold text-brand-600 underline" href="https://specter.monster/billing" target="_blank" rel="noreferrer">see the plans</a>.</p>
          )}
        </div>
      </div>
    </div>
  );
}

const freeDone = (acct) => !!acct?.bonus && ['welcome', 'facebook', 'linkedin', 'post'].every((k) => acct.bonus[k].done || acct.bonus[k].ready === false) && acct.shareClaimed;

/** Download our poster, post it, paste the post's link. */
function PostSteps({ acct, districts, total, dark, onClaimed }) {
  const [dist, setDist] = useState(''); // '' = all of Bangladesh
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);
  const input = useRef(null);
  const claimed = acct?.shareClaimed || !!done;
  const n = acct?.shareCredits || 60;

  const q = dist ? `&district=${dist}` : '';
  const site = `${window.location.origin}${dist ? `/d/${dist}` : ''}`;
  const where = dist ? districts.find((d) => distSlug(d.en) === dist)?.en : 'Bangladesh';
  const caption = `${dist ? `Businesses in ${where}` : `${num(total)} businesses in Bangladesh`} are advertising on Facebook right now — see the live map: ${site}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the text is on screen to copy by hand */
    }
  };
  const claim = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const r = await api('/map/share-claim', { method: 'POST', body: { url: url.trim() } });
      setDone(r);
      track('share-claim');
      onClaimed(r.credits);
    } catch (x) {
      setErr(x.message);
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const step = (k, title, body) => (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{k}</span>
      <div className="min-w-0 flex-1 pb-1">
        <p className="font-semibold">{title}</p>
        {body}
      </div>
    </li>
  );
  const ghost = cn('inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-sm font-semibold ring-1 transition', dark ? 'ring-white/15 hover:bg-white/10' : 'bg-white ring-ink-200 hover:text-brand-700 hover:ring-brand-300');

  if (done) {
    return (
      <div className={cn('space-y-2 border-t p-5 text-center', dark ? 'border-white/10' : 'border-ink-100')}>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-6 w-6" /></span>
        <p className="font-display text-lg font-bold">You got {n} credits</p>
        <p className="text-sm opacity-70">You now have {num(done.credits)} credits. Click any business on the map, then “Unlock”.</p>
      </div>
    );
  }
  return (
    <ol className={cn('space-y-5 border-t p-4 sm:p-5', dark ? 'border-white/10' : 'border-ink-100')}>
      {step(1, 'Download the poster', (
        <div className="mt-2 space-y-3">
          <label className="block text-xs font-semibold opacity-60" htmlFor="poster-dist">Poster for</label>
          <select id="poster-dist" value={dist} onChange={(e) => setDist(e.target.value)} className={cn('w-full rounded-xl px-3 py-2.5 text-sm font-semibold ring-1 focus:outline-none focus:ring-2 focus:ring-brand-400', dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-ink-200')}>
            <option value="">All of Bangladesh</option>
            {[...districts].sort((a, c) => a.en.localeCompare(c.en)).map((d) => (
              <option key={d.en} value={distSlug(d.en)} className="text-ink-900">{d.en}</option>
            ))}
          </select>
          <img src={`/api/map/poster.png?size=square${q}`} alt={`Poster: businesses advertising on Facebook in ${where}`} width="1080" height="1080" className="aspect-square w-full rounded-2xl bg-brand-700 object-cover ring-1 ring-black/5" />
          <div className="grid grid-cols-2 gap-2">
            <a href={`/api/map/poster.png?size=square${q}&download=1`} download onClick={() => logEvent('poster-download', { size: 'square', district: dist || 'bd' })} className="btn-primary !py-2.5 text-sm"><Download className="h-4 w-4" /> Post size</a>
            <a href={`/api/map/poster.png?size=story${q}&download=1`} download onClick={() => logEvent('poster-download', { size: 'story', district: dist || 'bd' })} className={ghost}><Download className="h-4 w-4" /> Story size</a>
          </div>
        </div>
      ))}
      {step(2, 'Post it on your social media', (
        <div className="mt-2 space-y-2">
          <p className="text-sm opacity-70">Facebook, LinkedIn, Instagram, X or TikTok — as <b>Public</b>, with this text (or your own):</p>
          <div className={cn('rounded-xl p-3 text-sm', dark ? 'bg-white/5' : 'bg-ink-50')}>{caption}</div>
          <button onClick={copy} className={cn(ghost, 'w-full')}>{copied ? <><Check className="h-4 w-4 text-emerald-600" /> Copied</> : <><Copy className="h-4 w-4" /> Copy text</>}</button>
          <div className="grid grid-cols-2 gap-2">
            <a href="https://www.facebook.com/" target="_blank" rel="noreferrer" className={ghost}>Facebook <ExternalLink className="h-3.5 w-3.5 opacity-60" /></a>
            <a href="https://www.linkedin.com/feed/" target="_blank" rel="noreferrer" className={ghost}>LinkedIn <ExternalLink className="h-3.5 w-3.5 opacity-60" /></a>
          </div>
        </div>
      ))}
      {!claimed &&
        step(3, `Paste your post's link → ${n} credits`, (
          <form onSubmit={claim} className="mt-2 space-y-2" noValidate>
            <label htmlFor="post-url" className="text-sm opacity-70">On your post: <b>Share → Copy link</b>, then paste it here.</label>
            <input
              id="post-url"
              ref={input}
              type="url"
              inputMode="url"
              autoComplete="off"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.facebook.com/…"
              aria-invalid={!!err}
              aria-describedby={err ? 'post-url-err' : undefined}
              className={cn('w-full rounded-xl px-3 py-3 text-base ring-1 focus:outline-none focus:ring-2 focus:ring-brand-400', dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-ink-200', err && '!ring-rose-400')}
            />
            {err && <p id="post-url-err" role="alert" className="text-sm text-rose-600">{err}</p>}
            <button type="submit" disabled={busy || url.trim().length < 15} className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />} Get my {n} credits
            </button>
            <p className="text-center text-xs opacity-55">One time per account. Keep the post public — we check shared links.</p>
          </form>
        ))}
    </ol>
  );
}
