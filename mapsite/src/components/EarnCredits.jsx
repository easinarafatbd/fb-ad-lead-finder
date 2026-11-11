// "Get 10 free credits": download our poster, post it on Facebook, paste the post's link. Each credit opens one
// business ("View details"). The server checks the link and gives the credits once per account.
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Gift, Loader2, X } from 'lucide-react';
import { api, cn, distSlug, logEvent, num, track } from '../lib/util';

export default function EarnCredits({ acct, districts, total, dark, onClaimed, onClose }) {
  const [dist, setDist] = useState(''); // '' = all of Bangladesh
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);
  const input = useRef(null);
  const claimed = acct?.shareClaimed || !!done;
  const n = acct?.shareCredits || 10;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/45 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-labelledby="earn-title">
      <div className={cn('max-h-[92svh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] shadow-2xl sm:rounded-[28px]', dark ? 'bg-night-800 text-white' : 'bg-white text-ink-900')}>
        <div className="relative bg-gradient-to-br from-brand-600 to-brand-800 p-6 text-white">
          <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20"><Gift className="h-5 w-5" /></span>
          <h2 id="earn-title" className="mt-3 font-display text-2xl font-extrabold tracking-tight">{claimed ? 'Share the live map' : `Get ${n} free credits`}</h2>
          <p className="mt-1 text-sm text-white/85">
            {claimed ? 'Post the poster anywhere — it is free to share.' : `Share our poster on Facebook. Each credit shows one business in full: its name, ad text and Facebook Page.`}
          </p>
        </div>

        {done ? (
          <div className="space-y-4 p-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-7 w-7" /></span>
            <p className="font-display text-xl font-bold">You got {n} credits</p>
            <p className="text-sm opacity-70">You now have {num(done.credits)} credits. Click any business on the map, then “View details”.</p>
            <button onClick={onClose} className="btn-primary w-full">Back to the map</button>
          </div>
        ) : (
          <ol className="space-y-5 p-6">
            {step(1, 'Download the poster', (
              <div className="mt-2 space-y-3">
                <label className="block text-xs font-semibold opacity-60" htmlFor="poster-dist">Poster for</label>
                <select id="poster-dist" value={dist} onChange={(e) => setDist(e.target.value)} className={cn('w-full rounded-xl px-3 py-2.5 text-sm font-semibold ring-1 focus:outline-none focus:ring-2 focus:ring-brand-400', dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-ink-200')}>
                  <option value="">All of Bangladesh</option>
                  {[...districts].sort((a, b) => a.en.localeCompare(b.en)).map((d) => (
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
            {step(2, 'Post it on your Facebook', (
              <div className="mt-2 space-y-2">
                <p className="text-sm opacity-70">Post it as <b>Public</b>, with this text (or your own):</p>
                <div className={cn('rounded-xl p-3 text-sm', dark ? 'bg-white/5' : 'bg-ink-50')}>{caption}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={copy} className={ghost}>{copied ? <><Check className="h-4 w-4 text-emerald-600" /> Copied</> : <><Copy className="h-4 w-4" /> Copy text</>}</button>
                  <a href="https://www.facebook.com/" target="_blank" rel="noreferrer" className={ghost}>Open Facebook <ExternalLink className="h-3.5 w-3.5 opacity-60" /></a>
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
                  <p className="text-center text-xs opacity-55">One time per account. Keep the post public — we review shared links.</p>
                </form>
              ))}
            {claimed && <p className="text-center text-sm opacity-70">You already got your free credits. For every business in full, <a className="font-semibold text-brand-600 underline" href="https://specter.monster/billing" target="_blank" rel="noreferrer">see the plans</a>.</p>}
          </ol>
        )}
      </div>
    </div>
  );
}
