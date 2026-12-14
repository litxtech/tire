/**
 * SIGO VIP görsel kimliği: koyu mor/siyah zemin, kontrollü altın vurgu,
 * hafif pembe ışıma. Işık/karanlık tema tercihinden bağımsızdır.
 */
export const VIP_COLORS = {
  background: '#0A0612',
  backgroundAlt: '#150B24',
  surface: 'rgba(255,255,255,0.06)',
  surfaceStrong: 'rgba(255,255,255,0.10)',
  border: 'rgba(245,196,81,0.20)',
  borderSoft: 'rgba(255,255,255,0.10)',
  gold: '#F5C451',
  goldDeep: '#D9A128',
  goldInk: '#2B1A00',
  goldSoft: 'rgba(245,196,81,0.14)',
  purple: '#7C3AED',
  purpleDeep: '#3B1D7A',
  pink: '#F472B6',
  pinkSoft: 'rgba(244,114,182,0.16)',
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.74)',
  textMuted: 'rgba(255,255,255,0.48)',
  success: '#4ADE80',
  warning: '#FBBF24',
  danger: '#F87171',
} as const;

export const VIP_BACKGROUND_GRADIENT = ['#1B0B31', '#0A0612', '#12071F'] as const;
export const VIP_GOLD_GRADIENT = ['#F7D67A', '#E4B33F'] as const;
export const VIP_HEADER_GLOW = ['rgba(124,58,237,0.55)', 'rgba(244,114,182,0.22)', 'rgba(10,6,18,0)'] as const;
