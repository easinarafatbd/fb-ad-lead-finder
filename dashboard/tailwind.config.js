/** @type {import('tailwindcss').Config} */

// The brand: one violet-indigo (indigo-600 #6A47F0, 5.6:1 on white) and neutrals with a faint violet tint —
// so the whole app reads as one soft lavender product. Every page uses these two scales, so changing them here
// restyles all of it; other colours (emerald, amber, rose …) stay Tailwind's own for meaning (ok / wait / error).
const brand = {
  50: '#F4F2FF',
  100: '#EBE7FF',
  200: '#D9D1FF',
  300: '#BFB1FF',
  400: '#9F89FF',
  500: '#7F63FB',
  600: '#6A47F0',
  700: '#5935D6',
  800: '#4A2DAD',
  900: '#3D2988',
  950: '#251854',
};
const ink = {
  50: '#F7F7FB',
  100: '#F0EFF7',
  200: '#E4E2EF',
  300: '#CFCCDF',
  400: '#9C98B3',
  500: '#6E6A88',
  600: '#524E6B',
  700: '#3D3A54',
  800: '#27253A',
  900: '#18162A',
  950: '#0D0C1A',
};

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { indigo: brand, slate: ink },
      fontFamily: {
        sans: ['Inter', 'Nirmala UI', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'Nirmala UI', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        shimmer: { '0%': { transform: 'translateX(-100%)' }, '60%, 100%': { transform: 'translateX(100%)' } },
        // the public site's first screen: plain CSS, so it plays before the JavaScript has loaded
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(16px)' }, '100%': { opacity: '1', transform: 'none' } },
        'hero-draw': { to: { strokeDashoffset: '0' } },
      },
      animation: {
        shimmer: 'shimmer 3.2s ease-in-out infinite',
        'fade-up': 'fade-up 0.7s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-up-slow': 'fade-up 1s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      // one elevation scale, tinted with the brand: resting card → lifted card → menus → the primary button's glow
      boxShadow: {
        card: '0 1px 2px rgba(24, 22, 42, 0.04), 0 8px 24px -14px rgba(76, 52, 200, 0.16)',
        'card-hover': '0 2px 4px rgba(24, 22, 42, 0.05), 0 22px 44px -18px rgba(76, 52, 200, 0.28)',
        dropdown: '0 4px 6px -2px rgba(24, 22, 42, 0.05), 0 18px 40px -12px rgba(76, 52, 200, 0.22)',
        glow: '0 1px 0 rgba(255, 255, 255, 0.25) inset, 0 8px 22px -8px rgba(106, 71, 240, 0.6)',
        'glow-lg': '0 1px 0 rgba(255, 255, 255, 0.25) inset, 0 14px 30px -10px rgba(106, 71, 240, 0.7)',
      },
    },
  },
  plugins: [],
};
