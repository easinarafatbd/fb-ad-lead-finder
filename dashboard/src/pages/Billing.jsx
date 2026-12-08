import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Building2, CalendarDays, Check, Coins, CreditCard, Crown, Gift, History, Layers, Plus, Receipt, Rocket, Search, X, Zap } from 'lucide-react';
import { Icon3D } from '../components/BrandIcons';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useStats } from '../components/Layout';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import { Button, Modal, PageHeader, Skeleton } from '../components/ui';

const money = (n, c = 'USD') => (c === 'USD' ? `$${formatNumber(n)}` : `${formatNumber(n)} ${c}`);
const STATUS = {
  trial: ['Free trial', 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'],
  active: ['Active', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'],
  expired: ['Ended — renew to keep the limits', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
};
// a look for each paid plan, in order (the popular one gets the brand gradient)
const PLAN_LOOK = [
  { icon: Zap, tone: 'sky' },
  { icon: Crown, tone: 'brand' },
  { icon: Building2, tone: 'amber' },
];
/** 2,000 → 2K, 30,000 → 30K */
const short = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(n % 1000 ? 1 : 0)}K` : formatNumber(n));
/** a perk without its long note in brackets: "AI Connect (Claude, ChatGPT … via MCP)" → "AI Connect" */
const shortPerk = (t) => String(t).replace(/\s*\(.*\)\s*$/, '');
const KIND = { usage: 'Used', grant: 'Gift', plan: 'Plan', purchase: 'Bought', adjust: 'Adjusted' };

/** /billing — the customer's plan, credits, history and orders. */
export default function Billing() {
  const { refreshMe } = useAuth();
  const { refresh } = useStats();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null); // { order, message }
  const load = () => api('/billing').then(setD).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  const buy = async (kind, id) => {
    setBusy(`${kind}:${id}`);
    try {
      const r = await api('/billing/checkout', { method: 'POST', body: { kind, id } });
      if (r.url) window.location.href = r.url; // a payment gateway takes over
      else setResult(r);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy('');
    }
  };
  const cancel = async (o) => {
    try {
      await api(`/billing/orders/${o.id}/cancel`, { method: 'POST' });
      toast.success('Order canceled');
      load();
      refresh();
      refreshMe?.();
    } catch (e) {
      toast.error(e.message);
    }
  };

  // /billing#plans or #packs (from a locked feature): go straight there once the page is drawn
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (d && id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }, [!!d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return <Skeleton className="h-96" />;
  const a = d.account;
  const [statusText, statusCls] = STATUS[a.planStatus] || STATUS.trial;
  const pending = d.orders.find((o) => o.status === 'pending');

  const usable = d.plans.filter((p) => p.price > 0);
  const per1k = (price, credits) => (credits ? `$${((price / credits) * 1000).toFixed(2)}` : '—');
  const bestPack = d.packs.length ? d.packs.reduce((x, y) => (y.price / y.credits < x.price / x.credits ? y : x)) : null;
  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="space-y-10">
      <PageHeader icon={CreditCard} title="Billing" subtitle="1 credit = 1 Facebook Page read" />

      {/* ---------- balance + plan ---------- */}
      <div className="grid gap-5 lg:grid-cols-5">
        {/* the balance: the brand card */}
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#5B6CFF] via-[#6A5BF7] to-[#8B5CF6] p-6 text-white shadow-[0_24px_48px_-24px_rgba(91,108,255,0.9)] lg:col-span-2">
          <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full bg-white/15 blur-3xl" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
          <div className="relative flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-white/90">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/30"><Coins className="h-[18px] w-[18px]" /></span>
              Credits
            </span>
            {!a.unlimited && (
              <button type="button" onClick={() => scrollTo('packs')} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-indigo-700 shadow-sm transition hover:-translate-y-0.5">
                <Plus className="h-4 w-4" /> Top up
              </button>
            )}
          </div>
          <p className={cn('relative mt-5 font-display text-[60px] font-extrabold leading-none tracking-tight tabular-nums', !a.unlimited && a.credits <= 0 && 'text-rose-200')}>
            {a.unlimited ? '∞' : formatNumber(a.credits)}
          </p>
          <p className="relative mt-2 text-[13px] text-white/75">
            {a.unlimited ? 'Team account — no limit' : a.credits < 0 ? `On credit — paid back from your next credits` : 'Pages you can still read'}
          </p>
          <div className="relative mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
            {[
              ['Today', d.usage.today],
              ['This month', d.usage.month],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-[11.5px] font-semibold text-white/70">{k}</p>
                <p className="font-display text-xl font-extrabold tabular-nums">{formatNumber(v)} <span className="text-[11px] font-semibold text-white/60">used</span></p>
              </div>
            ))}
          </div>
        </div>

        {/* the plan */}
        <div className="card relative flex flex-col overflow-hidden p-6 lg:col-span-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <Icon3D icon={a.plan === 'free' ? Gift : Crown} tone={a.plan === 'free' ? 'sky' : 'brand'} size="md" />
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wider text-slate-400">Your plan</p>
                <p className="font-display text-[28px] font-extrabold leading-tight text-slate-900 dark:text-white">{a.planName}</p>
              </div>
            </div>
            <span className={cn('rounded-full px-3 py-1 text-xs font-bold', statusCls)}>{statusText}</span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              [Search, 'Searches / day', formatNumber(a.searchesPerDay), 'emerald'],
              [Layers, 'Ads / search', formatNumber(a.maxAdsPerSearch), 'amber'],
              [CalendarDays, a.periodEnd ? (a.planStatus === 'expired' ? 'Ended' : 'Renews') : 'Period', a.periodEnd ? new Date(a.periodEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'One-time', 'sky'],
            ].map(([I, k, v, tone]) => (
              <div key={k} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-white/5">
                <Icon3D icon={I} tone={tone} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold text-slate-500">{k}</p>
                  <p className="font-display text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">{v}</p>
                </div>
              </div>
            ))}
          </div>
          {pending ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              <Receipt className="h-4 w-4 shrink-0" />
              <span className="flex-1">Waiting for payment: <b>{pending.name}</b> · {money(pending.amount, pending.currency)}</span>
              <button type="button" onClick={() => cancel(pending)} className="text-xs font-semibold underline">Cancel</button>
            </div>
          ) : (
            !a.unlimited &&
            a.plan === 'free' && (
              <button type="button" onClick={() => scrollTo('plans')} className="group mt-auto flex items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-3.5 pt-3.5 text-left ring-1 ring-inset ring-indigo-100 transition hover:ring-indigo-300 dark:from-indigo-500/10 dark:to-violet-500/10 dark:ring-indigo-500/20 [&]:mt-5">
                <Rocket className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                <span className="flex-1 text-[13.5px] font-semibold text-slate-800 dark:text-slate-100">Unlock Excel, Ad insights and more searches</span>
                <span className="inline-flex items-center gap-1 text-[13px] font-bold text-indigo-600 dark:text-indigo-300">See plans <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
              </button>
            )
          )}
        </div>
      </div>

      {/* ---------- plans ---------- */}
      {!a.unlimited && (
        <section id="plans" className="scroll-mt-24">
          <div className="mb-5 text-center">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Pick a plan</h2>
            <p className="mt-1 text-sm text-slate-500">Every {d.periodDays} days · cancel any time</p>
          </div>
          <div className={cn('mx-auto grid max-w-5xl gap-5', usable.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
            {usable.map((p, i) => {
              const current = a.plan === p.id && a.planStatus === 'active';
              const look = PLAN_LOOK[i % PLAN_LOOK.length];
              const card = (
                <div className={cn('relative flex h-full flex-col rounded-[22px] bg-white p-6 dark:bg-slate-900', !p.popular && 'border border-slate-200 shadow-[0_1px_2px_rgba(24,22,42,0.04),0_14px_30px_-24px_rgba(24,22,42,0.35)] dark:border-white/10')}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <Icon3D icon={look.icon} tone={p.popular ? 'brand' : look.tone} size="sm" />
                      <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">{p.name}</h3>
                    </div>
                    {current && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Current</span>}
                  </div>
                  <p className="mt-5 flex items-end gap-1.5">
                    <span className="font-display text-[44px] font-extrabold leading-none tracking-tight text-slate-900 dark:text-white">{money(p.price, d.currency)}</span>
                    <span className="mb-1 text-sm text-slate-400">/ {d.periodDays} days</span>
                  </p>
                  <p className="mt-2 text-[12px] font-semibold text-slate-500">{per1k(p.price, p.credits)} per 1,000 pages</p>
                  {/* the three numbers that matter */}
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    {[
                      [p.credits, 'credits'],
                      [p.searchesPerDay, 'searches / day'],
                      [p.maxAdsPerSearch, 'ads / search'],
                    ].map(([v, k]) => (
                      <div key={k} className="rounded-xl bg-slate-50 px-2 py-2.5 text-center dark:bg-white/5">
                        <p className="font-display text-[15px] font-extrabold tabular-nums text-slate-900 dark:text-white">{short(v)}</p>
                        <p className="text-[10.5px] text-slate-500">{k}</p>
                      </div>
                    ))}
                  </div>
                  <ul className="mt-5 flex-1 space-y-2 text-[13.5px]">
                    {[...p.features.slice(1).map((x) => ({ key: x, name: x, on: true })), ...(p.perks || [])].map((k) => (
                      <li key={k.key} className={cn('flex items-center gap-2.5', k.on ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 line-through decoration-slate-300 dark:text-slate-500')}>
                        <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', k.on ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-400 dark:bg-white/10')}>
                          {k.on ? <Check className="h-3 w-3" strokeWidth={3} /> : <X className="h-3 w-3" strokeWidth={3} aria-label="Not included" />}
                        </span>
                        {shortPerk(k.name)}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={busy === `plan:${p.id}`}
                    onClick={() => buy('plan', p.id)}
                    className={cn(
                      'mt-6 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold transition hover:-translate-y-0.5 disabled:opacity-60',
                      p.popular ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-[0_12px_26px_-12px_rgba(124,58,237,0.9)]' : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900',
                    )}
                  >
                    {busy === `plan:${p.id}` ? 'One moment…' : current ? 'Renew' : a.plan === p.id ? 'Renew' : `Get ${p.name}`} <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              );
              return p.popular ? (
                <div key={p.id} className="relative rounded-[24px] bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 p-[2px] shadow-[0_28px_60px_-30px_rgba(124,58,237,0.8)] md:-translate-y-2">
                  <span className="absolute -top-3 left-1/2 z-[1] -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-3 py-1 text-[11px] font-bold text-white shadow-md">★ Most popular</span>
                  {card}
                </div>
              ) : (
                <div key={p.id}>{card}</div>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- packs ---------- */}
      {!a.unlimited && d.packs.length > 0 && (
        <section id="packs" className="scroll-mt-24">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">Credit packs</h2>
              <p className="mt-0.5 text-sm text-slate-500">One-time · never expire</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {d.packs.map((k) => {
              const best = bestPack?.id === k.id && d.packs.length > 1;
              return (
                <div key={k.id} className={cn('relative flex flex-col rounded-[22px] border bg-white p-5 transition hover:-translate-y-0.5 dark:bg-slate-900', best ? 'border-amber-300 shadow-[0_18px_40px_-26px_rgba(245,158,11,0.8)] dark:border-amber-500/40' : 'border-slate-200 dark:border-white/10')}>
                  {best && <span className="absolute right-4 top-4 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Best value</span>}
                  <Icon3D icon={Coins} tone="amber" size="sm" />
                  <p className="mt-4 font-display text-[26px] font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">{formatNumber(k.credits)}</p>
                  <p className="text-[12px] font-semibold text-slate-500">credits</p>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white">{money(k.price, d.currency)}</p>
                      <p className="text-[11px] text-slate-400">{per1k(k.price, k.credits)} / 1K</p>
                    </div>
                    <Button size="sm" variant={best ? 'primary' : undefined} loading={busy === `pack:${k.id}`} onClick={() => buy('pack', k.id)}>Buy</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- history + orders ---------- */}
      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <section className="card p-5">
          <div className="mb-3 flex items-center gap-3">
            <Icon3D icon={History} tone="brand" size="sm" />
            <h2 className="font-display text-[16px] font-bold">Credit history</h2>
          </div>
          {!d.ledger.length ? (
            <p className="py-6 text-center text-sm text-slate-400">Nothing yet</p>
          ) : (
            <ul className="max-h-[440px] space-y-1 overflow-y-auto pr-1">
              {d.ledger.map((l) => {
                const up = l.delta > 0;
                return (
                  <li key={l.id} className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm transition hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', up ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300')}>
                      {up ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100" title={l.reason}>{l.reason}</p>
                      <p className="text-[11px] text-slate-400">{KIND[l.kind] || l.kind} · {timeAgo(l.at)}</p>
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-bold tabular-nums', up ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-300')}>
                      {up ? '+' : ''}{formatNumber(l.delta)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center gap-3">
            <Icon3D icon={Receipt} tone="sky" size="sm" />
            <h2 className="font-display text-[16px] font-bold">Orders</h2>
          </div>
          {!d.orders.length ? (
            <div className="flex flex-col items-center py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/10"><Receipt className="h-6 w-6" /></span>
              <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">No orders yet</p>
              <p className="text-xs text-slate-400">Your invoices show up here</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {d.orders.map((o) => (
                <li key={o.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 text-sm dark:border-white/10">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{o.name}</p>
                    <p className="text-xs text-slate-500">{o.invoiceNo || 'No invoice yet'} · {new Date(o.createdAt).toLocaleDateString()}</p>
                  </div>
                  <span className="font-bold tabular-nums">{money(o.amount, o.currency)}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', o.status === 'paid' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : o.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' : 'bg-slate-100 text-slate-500 dark:bg-white/10')}>
                    {o.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Modal
        open={!!result}
        onClose={() => setResult(null)}
        title="Order saved"
        width="max-w-md"
        footer={<Button variant="primary" onClick={() => setResult(null)}>OK</Button>}
      >
        {result && (
          <div className="text-sm text-slate-600 dark:text-slate-300">
            <p className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Check className="h-4 w-4 text-emerald-500" /> {result.order.name} — {money(result.order.amount, result.order.currency)}
            </p>
            <p className="mt-3">{result.message}</p>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400"><X className="h-3 w-3" /> You can cancel it any time on this page.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
