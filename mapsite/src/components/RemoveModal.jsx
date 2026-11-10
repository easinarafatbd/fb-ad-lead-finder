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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="rm-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={send} className="relative w-full max-w-md rounded-[28px] bg-night-800 p-7 font-bn ring-1 ring-white/10">
        <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="absolute right-4 top-4 rounded-full p-2 text-white/60 hover:bg-white/10"><X className="h-5 w-5" /></button>
        <h2 id="rm-title" className="text-xl font-bold">আমার ব্যবসা ম্যাপ থেকে সরান</h2>
        {state === 'done' ? (
          <p className="mt-4 rounded-xl bg-emerald-500/15 px-4 py-3 text-emerald-200">অনুরোধ পেয়েছি। যাচাই করে ২–৩ কর্মদিবসের মধ্যে সরিয়ে দেওয়া হবে।</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-white/60">আপনার Facebook পেজের লিংক আর ইমেইল দিন। আমরা যাচাই করে সরিয়ে দেব।</p>
            <div className="mt-5 space-y-3">
              <input required placeholder="https://facebook.com/আপনার-পেজ" value={f.pageUrl} onChange={(e) => setF({ ...f, pageUrl: e.target.value })} className="field" aria-label="Facebook পেজের লিংক" />
              <input required type="email" placeholder="ইমেইল" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="field" aria-label="ইমেইল" />
              <textarea rows={3} placeholder="কারণ (ঐচ্ছিক)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className="field resize-none" aria-label="কারণ" />
            </div>
            {err && <p role="alert" className="mt-3 text-sm text-rose-300">{err}</p>}
            <button disabled={state === 'busy'} className="btn-primary mt-5 w-full">{state === 'busy' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'অনুরোধ পাঠান'}</button>
          </>
        )}
      </form>
    </div>
  );
}
