// The look: clean white surfaces over a soft sky, one brand blue, ink for primary actions, quiet greys.
export const C = {
  sky0: '#DCEBFF',
  sky1: '#EAF2FF',
  sky2: '#F6F9FF',
  bg: '#F4F6FA',
  brand: '#1A56F0',
  brand2: '#3170FF',
  brandDark: '#0E36C9',
  brandSoft: '#EAF0FF',
  amber: '#F59E0B',
  lime: '#D9F46A',
  ink: '#0F172A',
  ink2: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E8ECF2',
  field: '#F1F4F9',
  card: '#FFFFFF',
  glass: 'rgba(255,255,255,0.94)',
  green: '#10B981',
  greenSoft: '#E7F8F0',
  red: '#EF4444',
  pin: '#EA4335',
};

export const F = {
  display: 'PlusJakartaSans_800ExtraBold',
  bold: 'PlusJakartaSans_700Bold',
  semi: 'Inter_600SemiBold',
  medium: 'Inter_500Medium',
  body: 'Inter_400Regular',
  strong: 'Inter_700Bold',
};

// one type scale for the whole app
export const TYPE = {
  h1: { fontFamily: F.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: C.ink },
  h2: { fontFamily: F.bold, fontSize: 18, lineHeight: 24, color: C.ink },
  title: { fontFamily: F.semi, fontSize: 15, lineHeight: 20, color: C.ink },
  body: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: C.muted },
  small: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: C.muted },
  label: { fontFamily: F.semi, fontSize: 11, lineHeight: 14, letterSpacing: 0.8, color: C.faint },
};

export const R = { s: 10, m: 14, l: 20, xl: 28, pill: 999 };

// soft, wide shadows (Android elevation + iOS shadow)
export const shadow = (k = 1) => ({
  shadowColor: '#1E293B',
  shadowOpacity: 0.06 + 0.03 * k,
  shadowRadius: 8 * k,
  shadowOffset: { width: 0, height: 3 * k },
  elevation: 2 * k,
});
