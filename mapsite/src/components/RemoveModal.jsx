// "Remove my business from the map" — a request the team reviews (POST /api/map/remove).
import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { api } from '../lib/util';

export default function RemoveModal({ onClose }) {
  const [f, setF] = useState({ pageUrl: '', email: '', reason: '' });
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const send = async (e) => {
    e.preventDefault();
    setState('busy');
    setErr('');
    try {
      await api('/map/remove', { method: 'POST', body: f });
      setState('done');
    } catch (x) {
      setErr(x.message);
      setState('');
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18162A]/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="rm-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={send} className="relative w-full max-w-md rounded-[28px] bg-white p-7 shadow-2xl ring-1 ring-[#E4E2EF]">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-[#6E6A88] hover:bg-[#F0EFF7]"><X className="h-5 w-5" /></button>
        <h2 id="rm-title" className="font-display text-xl font-extrabold">Remove my business from the map</h2>
        {state === 'done' ? (
          <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-700">Request received. We'll check it and remove the business within 2–3 working days.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-[#6E6A88]">Send the link of your Facebook Page and your email. We'll confirm and remove it.</p>
            <div className="mt-5 space-y-3">
              <input required placeholder="https://facebook.com/your-page" value={f.pageUrl} onChange={(e) => setF({ ...f, pageUrl: e.target.value })} className="field" aria-label="Facebook Page link" />
              <input required type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="field" aria-label="Email" />
              <textarea rows={3} placeholder="Reason (optional)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className="field resize-none" aria-label="Reason" />
            </div>
            {err && <p role="alert" className="mt-3 text-sm text-rose-600">{err}</p>}
            <button disabled={state === 'busy'} className="btn-primary mt-5 w-full">{state === 'busy' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Send request'}</button>
          </>
        )}
      </form>
    </div>
  );
}
