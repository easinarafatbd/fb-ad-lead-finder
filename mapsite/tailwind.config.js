/** @type {import('tailwindcss').Config} */
// The same brand as the app (dashboard/tailwind.config.js): violet + faint-violet neutrals, on a night-sky base.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#F4F2FF', 100: '#EBE7FF', 200: '#D9D1FF', 300: '#BFB1FF', 400: '#9F89FF', 500: '#7F63FB', 600: '#6A47F0', 700: '#5935D6', 800: '#4A2DAD', 900: '#3D2988', 950: '#251854' },
        night: { 950: '#07060F', 900: '#0B0A18', 800: '#120F26', 700: '#1A1636', 600: '#251F4A' },
      },
      fontFamily: {
        sans: ['Inter', '"Hind Siliguri"', 'system-ui', 'sans-serif'],
        bn: ['"Hind Siliguri"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Hind Siliguri"', 'Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(18px)' }, '100%': { opacity: '1', transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        ping2: { '0%': { transform: 'scale(1)', opacity: '0.8' }, '100%': { transform: 'scale(2.6)', opacity: '0' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
      },
      animation: {
        'fade-up': 'fade-up 0.8s cubic-bezier(0.22, 1, 0.36, 1) both',
        marquee: 'marquee 60s linear infinite',
        ping2: 'ping2 1.8s cubic-bezier(0, 0, 0.2, 1) infinite',
        float: 'float 6s ease-in-out infinite',
      },
      boxShadow: {
        glow: '0 1px 0 rgba(255,255,255,0.25) inset, 0 10px 30px -8px rgba(106,71,240,0.7)',
        'glow-lg': '0 1px 0 rgba(255,255,255,0.25) inset, 0 20px 50px -12px rgba(106,71,240,0.8)',
      },
    },
  },
  plugins: [],
};
