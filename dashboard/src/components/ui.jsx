import { forwardRef, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, animate } from 'framer-motion';
import { Loader2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { cn } from '../lib/utils';

// ---------------- Button ----------------
const VARIANTS = {
  primary: 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-glow hover:from-indigo-500 hover:to-indigo-700 hover:shadow-glow-lg hover:-translate-y-px',
  outline: 'border border-slate-200 bg-white text-slate-700 shadow-[0_1px_2px_rgba(24,22,42,0.05)] hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/10',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white',
  danger: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-700',
  soft: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/20 dark:hover:bg-indigo-500/25',
  dark: 'bg-slate-900 text-white shadow-md shadow-slate-900/20 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100',
};
const SIZES = { sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg', md: 'h-10 px-4 text-sm gap-2 rounded-xl', lg: 'h-11 px-5 text-sm gap-2 rounded-xl', pill: 'h-10 px-5 text-sm gap-2 rounded-full', icon: 'h-9 w-9 rounded-xl' };

export const Button = forwardRef(function Button({ variant = 'outline', size = 'md', loading, className, children, disabled, ...props }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex cursor-pointer select-none items-center justify-center whitespace-nowrap font-semibold transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      <span className="inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
});

/** Primary CTA with a light sweep (same as the SMS app's "New campaign" button). */
export function ShimmerButton({ className, children, ...props }) {
  return (
    <button
      className={cn(
        'group relative inline-flex h-11 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-b from-indigo-500 to-indigo-600 px-5 text-sm font-semibold text-white shadow-glow transition-all hover:-translate-y-0.5 hover:shadow-glow-lg active:scale-[0.98] disabled:opacity-60',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent motion-safe:animate-shimmer" />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

// ---------------- Badge ----------------
const TONES = {
  slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
};
export function Badge({ tone = 'slate', dot, className, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full bg-current', dot === 'pulse' && 'animate-pulse')} />}
      {children}
    </span>
  );
}

// ---------------- Number ticker ----------------
export function NumberTicker({ value }) {
  const ref = useRef(null);
  const prev = useRef(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const to = Number(value) || 0;
    if (reduce) {
      node.textContent = to.toLocaleString('en-US');
      prev.current = to;
      return;
    }
    const controls = animate(prev.current, to, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString('en-US')),
    });
    prev.current = to;
    return () => controls.stop();
  }, [value]);
  return <span ref={ref} className="tabular-nums">0</span>;
}

// ---------------- KPI card ----------------
// each tone: the icon tile, and the thin bar at the bottom of the card
const KPI = {
  indigo: { tile: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow', bar: 'from-indigo-500 to-violet-500' },
  blue: { tile: 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-[0_8px_20px_-8px_rgba(14,165,233,0.55)]', bar: 'from-sky-400 to-indigo-500' },
  emerald: { tile: 'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-[0_8px_20px_-8px_rgba(16,185,129,0.55)]', bar: 'from-emerald-400 to-teal-500' },
  amber: { tile: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_8px_20px_-8px_rgba(245,158,11,0.55)]', bar: 'from-amber-400 to-orange-500' },
  rose: { tile: 'bg-gradient-to-br from-rose-500 to-pink-500 text-white shadow-[0_8px_20px_-8px_rgba(244,63,94,0.55)]', bar: 'from-rose-400 to-pink-500' },
};
// the calm icon: a soft circle in the card's tone (the card stays quiet; the number is the hero)
const KPI_SOFT = {
  indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/20',
  blue: 'bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/20',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20',
  rose: 'bg-rose-50 text-rose-600 ring-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20',
};
const TREND = {
  up: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20',
  ok: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20',
  down: 'bg-rose-50 text-rose-700 ring-rose-200/70 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20',
  flat: 'bg-slate-100 text-slate-600 ring-slate-200/70 dark:bg-white/[0.06] dark:text-slate-300 dark:ring-white/10',
  brand: 'bg-indigo-50 text-indigo-700 ring-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/20',
};
/**
 * A number card: label + a soft icon circle, the big number, one line under it.
 * `trend` ({ value, label, dir: up|down|flat|brand }) puts a small chip before that line ("↗ 412 read today");
 * `share` (0-100) fills a thin bar.
 */
export function KpiCard({ label, value, sub, icon: Icon, tone = 'indigo', suffix, share, to, trend }) {
  const t = KPI[tone] || KPI.indigo;
  // `to`: the card opens that list (e.g. the leads with an email)
  const Box = to ? Link : 'div';
  const TrendIcon = trend?.dir === 'down' ? TrendingDown : trend?.dir === 'up' ? TrendingUp : null;
  return (
    <Box {...(to ? { to } : {})} className={cn('card card-hover group relative flex h-full min-w-0 flex-col overflow-hidden p-4 sm:p-5', to && 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500')}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <span className="pt-0.5 text-[12px] font-medium text-slate-500 dark:text-slate-400 sm:text-[13px]">{label}</span>
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset transition group-hover:scale-105 sm:h-10 sm:w-10', KPI_SOFT[tone] || KPI_SOFT.indigo)}>
          <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 font-display text-[24px] font-extrabold leading-none tracking-tight text-slate-900 dark:text-white sm:text-[32px]">
        <NumberTicker value={value} />
        {suffix && <span className="text-lg font-bold text-slate-400">{suffix}</span>}
      </p>
      <div className="mt-auto pt-4">
        {share != null && (
          <div className="mb-2.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-700', t.bar)} style={{ width: `${Math.max(2, Math.min(100, share))}%` }} />
          </div>
        )}
        {trend ? (
          <p className="flex min-w-0 items-center gap-1.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
            <span className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ring-1 ring-inset', TREND[trend.dir] || TREND.flat)}>
              {TrendIcon && <TrendIcon className="h-3 w-3" aria-hidden="true" />}
              {trend.value}
            </span>
            <span className="truncate">{trend.label}</span>
          </p>
        ) : (
          sub && <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">{sub}</p>
        )}
      </div>
    </Box>
  );
}

// ---------------- Page header ----------------
export function PageHeader({ title, subtitle, icon: Icon, actions, eyebrow }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        {Icon && (
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-glow ring-1 ring-inset ring-white/25">
            <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-300">{eyebrow}</p>}
          <h1 className="font-display text-[26px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---------------- Modal ----------------
export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  // rendered on <body> so a parent with blur/transform (e.g. the sticky header) can't clip it
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <motion.div
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn('relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-6 shadow-dropdown dark:border-white/10 dark:bg-slate-900', width)}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
            {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Small prompt modal (rename / new folder). */
export function PromptModal({ open, title, label, initial = '', confirmText = 'Save', onClose, onSubmit }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(value.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-md">
      <form onSubmit={submit}>
        <label className="label" htmlFor="prompt-input">{label}</label>
        <input id="prompt-input" autoFocus className="input" value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!value.trim()}>{confirmText}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- misc ----------------
export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-slate-300/80 bg-white/60 px-6 py-16 text-center backdrop-blur dark:border-white/10 dark:bg-slate-900/40">
      {Icon && (
        <span className="icon-tile mb-4 h-14 w-14 rounded-2xl">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </span>
      )}
      <h3 className="font-display text-base font-bold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-[20px] bg-slate-200/60 dark:bg-white/5', className)} />;
}

export function Progress({ value }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className="h-full w-full origin-left rounded-full bg-gradient-to-r from-indigo-500 to-violet-400"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: Math.min(100, Math.max(0, value)) / 100 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
    </div>
  );
}
