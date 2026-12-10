/**
 * SIX7 tasarım sistemi — beyaz, modern, premium.
 * UI dosyalarında ham renk/ölçü yazma; buradaki değerleri kullan.
 */
export const colors = {
  background: '#FFFFFF',
  surface: '#F6F7F9',
  surfaceStrong: '#EFF1F4',
  border: '#E8EAEE',
  borderStrong: '#D6DAE0',
  text: '#111418',
  textSecondary: '#5A6472',
  muted: '#939CAA',
  primary: '#111418',
  onPrimary: '#FFFFFF',
  accent: '#5B5BD6',
  accentSoft: '#EEEEFB',
  success: '#15803D',
  successSoft: '#EAF7EF',
  danger: '#D92D20',
  dangerSoft: '#FDECEA',
  warning: '#B45309',
  warningSoft: '#FEF3E2',
  coin: '#B8860B',
  coinSoft: '#FBF4DC',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  full: 999,
} as const;

export const typography = {
  display: { fontSize: 28, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  caption: { fontSize: 13, fontWeight: '400' },
  small: { fontSize: 11, fontWeight: '500' },
} as const;

export type TypographyVariant = keyof typeof typography;
