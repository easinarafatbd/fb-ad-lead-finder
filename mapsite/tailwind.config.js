/** @type {import('tailwindcss').Config} */
// The map site's own look: a clean SaaS blue on a cool off-white, deep navy ink for text.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#EEF4FF', 100: '#DCE8FF', 200: '#BBD3FF', 300: '#8DB5FF', 400: '#5A90FF', 500: '#3170FF', 600: '#1A56F0', 700: '#1443C7', 800: '#16399E', 900: '#18347D', 950: '#111F4A' },
        ink: { 50: '#F5F7FB', 100: '#EDF1F7', 200: '#E2E8F0', 300: '#CBD5E1', 400: '#94A3B8', 500: '#64748B', 600: '#475569', 700: '#334155', 800: '#1E293B', 900: '#0F172A' },
        night: { 950: '#07060F', 900: '#0B0A18', 800: '#120F26', 700: '#1A1636', 600: '#251F4A' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(18px)' }, '100%': { opacity: '1', transform: 'none' } },
        'panel-in': { '0%': { opacity: '0', transform: 'translateX(24px)' }, '100%': { opacity: '1', transform: 'none' } },
        'row-in': { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        float: { '0%,100%': { transform: 'translateY(0) rotate(var(--r, 0deg))' }, '50%': { transform: 'translateY(-12px) rotate(var(--r, 0deg))' } },
        knob: { '0%,100%': { transform: 'translateX(0)' }, '50%': { transform: 'translateX(var(--k, 0.7em))' } },
      },
      animation: {
        'fade-up': 'fade-up 0.8s cubic-bezier(0.22, 1, 0.36, 1) both',
        'panel-in': 'panel-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'row-in': 'row-in 200ms ease-out both',
        marquee: 'marquee 50s linear infinite',
        float: 'float 7s ease-in-out infinite',
        knob: 'knob 3.2s ease-in-out infinite',
      },
      boxShadow: {
        glow: '0 1px 0 rgba(255,255,255,0.3) inset, 0 12px 30px -10px rgba(26,86,240,0.65)',
        'glow-lg': '0 1px 0 rgba(255,255,255,0.3) inset, 0 22px 50px -14px rgba(26,86,240,0.7)',
        card: '0 1px 2px rgba(15,23,42,0.04), 0 12px 32px -16px rgba(15,23,42,0.18)',
        float: '0 2px 6px rgba(15,23,42,0.05), 0 24px 48px -18px rgba(26,86,240,0.35)',
        tile: '0 14px 30px -10px rgba(26,86,240,0.6), inset 0 2px 0 rgba(255,255,255,0.35), inset 0 -6px 12px rgba(10,40,140,0.35)',
      },
    },
  },
  plugins: [],
};
