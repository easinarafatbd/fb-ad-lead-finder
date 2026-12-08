// Colourful icons for the places where a plain line icon is too quiet: the Chrome logo (drawn here, in Chrome's
// own colours) and "3D" tiles — a glossy gradient tile with a light top edge and a soft drop shadow.
import { cn } from '../lib/utils';

/** The Chrome logo: three 120° sectors whose edges run tangent to the centre circle, a white ring and the blue core. */
export function ChromeLogo({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#EA4335" d="M24 24 L16.21 28.5 L7.28 13.03 A20 20 0 0 1 41.86 15 L24 15 Z" />
      <path fill="#FBBC04" d="M24 24 L24 15 L41.86 15 A20 20 0 0 1 22.86 43.97 L31.79 28.5 Z" />
      <path fill="#34A853" d="M24 24 L31.79 28.5 L22.86 43.97 A20 20 0 0 1 7.28 13.03 L16.21 28.5 Z" />
      <circle cx="24" cy="24" r="9.6" fill="#fff" />
      <circle cx="24" cy="24" r="7.6" fill="#1A73E8" />
    </svg>
  );
}

/** The Google Ads mark: a yellow and a blue rounded bar leaning into an "A", and a green dot. */
export function GoogleAdsLogo({ className }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M23 11 L11.5 35" stroke="#FBBC04" strokeWidth="11" strokeLinecap="round" />
      <path d="M23 11 L35.5 35" stroke="#4285F4" strokeWidth="11" strokeLinecap="round" />
      <circle cx="11.5" cy="35" r="6" fill="#34A853" />
    </svg>
  );
}

const TONES = {
  brand: 'from-[#6D7BFF] to-[#7B4DF0] shadow-[0_12px_24px_-10px_rgba(91,108,255,0.75)]',
  emerald: 'from-emerald-400 to-teal-600 shadow-[0_12px_24px_-10px_rgba(16,185,129,0.7)]',
  amber: 'from-amber-300 to-orange-500 shadow-[0_12px_24px_-10px_rgba(245,158,11,0.7)]',
  sky: 'from-sky-400 to-blue-600 shadow-[0_12px_24px_-10px_rgba(14,165,233,0.7)]',
  slate: 'from-slate-300 to-slate-400 shadow-[0_10px_20px_-12px_rgba(24,22,42,0.5)] dark:from-slate-600 dark:to-slate-700',
  white: 'from-white to-slate-100 shadow-[0_12px_26px_-12px_rgba(24,22,42,0.45)] ring-1 ring-slate-200/80 dark:ring-white/10',
};
const SIZES = { sm: 'h-10 w-10 rounded-xl', md: 'h-14 w-14 rounded-2xl', lg: 'h-20 w-20 rounded-[26px]' };
const ICON = { sm: 'h-5 w-5', md: 'h-6 w-6', lg: 'h-9 w-9' };

/** A glossy "3D" tile: gradient body, a light sheen on the top half, an inner shade at the bottom, a coloured shadow. */
export function Icon3D({ icon: I, tone = 'brand', size = 'md', className, children }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br',
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-4px_8px_rgba(0,0,0,0.14)]',
        TONES[tone],
        SIZES[size],
        className,
      )}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-[6%] h-[45%] rounded-[inherit] bg-gradient-to-b from-white/45 to-white/0" />
      {children || (I && <I className={cn('relative text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.25)]', ICON[size])} strokeWidth={2.2} aria-hidden="true" />)}
    </span>
  );
}
