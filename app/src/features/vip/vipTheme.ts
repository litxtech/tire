import type { VipTheme } from './types';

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

export interface VipProfilePalette {
  coverOverlay: [string, string, string];
  ringGradient: [string, string];
  /** Tema etiketi ve istatistik kartı gibi yüzeylerde kullanılan vurgu. */
  accent: string;
  accentSoft: string;
  accentBorder: string;
  accentText: string;
}

/** VIP profil temalarının kapak ve avatar halkası renkleri. */
export const VIP_PROFILE_PALETTES: Record<VipTheme, VipProfilePalette> = {
  gold: {
    coverOverlay: ['rgba(245,196,81,0.38)', 'rgba(217,161,40,0.16)', 'rgba(0,0,0,0)'],
    ringGradient: ['#F7D67A', '#D9A128'],
    accent: '#F7D67A',
    accentSoft: 'rgba(245,196,81,0.12)',
    accentBorder: 'rgba(245,196,81,0.42)',
    accentText: '#8A5A00',
  },
  midnight: {
    coverOverlay: ['rgba(124,58,237,0.48)', 'rgba(59,29,122,0.22)', 'rgba(0,0,0,0)'],
    ringGradient: ['#A78BFA', '#3B1D7A'],
    accent: '#A78BFA',
    accentSoft: 'rgba(124,58,237,0.12)',
    accentBorder: 'rgba(124,58,237,0.42)',
    accentText: '#5B21B6',
  },
  neon: {
    coverOverlay: ['rgba(34,211,238,0.40)', 'rgba(244,114,182,0.18)', 'rgba(0,0,0,0)'],
    ringGradient: ['#22D3EE', '#F472B6'],
    accent: '#22D3EE',
    accentSoft: 'rgba(34,211,238,0.12)',
    accentBorder: 'rgba(34,211,238,0.42)',
    accentText: '#0E7490',
  },
  rose: {
    coverOverlay: ['rgba(244,114,182,0.42)', 'rgba(190,24,93,0.16)', 'rgba(0,0,0,0)'],
    ringGradient: ['#F9A8D4', '#BE185D'],
    accent: '#F9A8D4',
    accentSoft: 'rgba(244,114,182,0.12)',
    accentBorder: 'rgba(244,114,182,0.42)',
    accentText: '#BE185D',
  },
};
