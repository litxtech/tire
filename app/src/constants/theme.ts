/**
 * SIX7 tasarım sistemi.
 * Renkler çalışma zamanında tema paletine göre değişir; UI dosyalarında ham
 * renk yazma, buradaki `colors` değerlerini kullan.
 */
export type ThemeMode = 'light' | 'dark' | 'pink';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceStrong: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  coin: string;
  coinSoft: string;
  brandGoogle: string;
  /** Okundu bilgisi (WhatsApp tarzı mavi çift tik). */
  readTick: string;
  /** Sesli odadaki tahta koltuk malzemesi (açık, orta, koyu, kenar). */
  woodLight: string;
  woodMid: string;
  woodDark: string;
  woodEdge: string;
  lobbyBackground: string;
  lobbyBackgroundAlt: string;
  lobbyGlow: string;
  lobbyGlowAlt: string;
  lobbyGlowWarm: string;
  lobbyGlowFade: string;
  lobbyGlowAltFade: string;
  lobbyGlowWarmFade: string;
  lobbyText: string;
  lobbyTextSecondary: string;
  lobbyTextMuted: string;
  lobbyBorder: string;
  lobbySurface: string;
  lobbySurfaceStrong: string;
  lobbyCardBorder: string;
  lobbyLive: string;
  lobbyFade: string;
  lobbyFadeStrong: string;
}

const LOBBY = {
  lobbyBackground: '#080A14',
  lobbyBackgroundAlt: '#12172E',
  lobbyGlow: '#5B5BD6',
  lobbyGlowAlt: '#22D3EE',
  lobbyGlowWarm: '#F472B6',
  lobbyGlowFade: 'rgba(91,91,214,0)',
  lobbyGlowAltFade: 'rgba(34,211,238,0)',
  lobbyGlowWarmFade: 'rgba(244,114,182,0)',
  lobbyText: '#FFFFFF',
  lobbyTextSecondary: 'rgba(255,255,255,0.72)',
  lobbyTextMuted: 'rgba(255,255,255,0.46)',
  lobbyBorder: 'rgba(255,255,255,0.14)',
  lobbySurface: 'rgba(255,255,255,0.08)',
  lobbySurfaceStrong: 'rgba(255,255,255,0.14)',
  lobbyCardBorder: 'rgba(255,255,255,0.18)',
  lobbyLive: '#4ADE80',
  lobbyFade: 'rgba(8,10,20,0)',
  lobbyFadeStrong: 'rgba(8,10,20,0.5)',
  woodLight: '#C08A5A',
  woodMid: '#A9744F',
  woodDark: '#8A5B38',
  woodEdge: '#6B4426',
} as const;

export const THEME_PALETTES: Record<ThemeMode, ThemeColors> = {
  light: {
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
    brandGoogle: '#4285F4',
    readTick: '#38BDF8',
    ...LOBBY,
  },
  dark: {
    background: '#000000',
    surface: '#121212',
    surfaceStrong: '#1E1E1E',
    border: '#262626',
    borderStrong: '#3A3A3A',
    text: '#F5F5F5',
    textSecondary: '#A8A8A8',
    muted: '#737373',
    primary: '#0095F6',
    onPrimary: '#FFFFFF',
    accent: '#0095F6',
    accentSoft: 'rgba(0,149,246,0.18)',
    success: '#2ECC71',
    successSoft: 'rgba(46,204,113,0.14)',
    danger: '#FF4D4F',
    dangerSoft: 'rgba(255,77,79,0.16)',
    warning: '#F5A623',
    warningSoft: 'rgba(245,166,35,0.16)',
    coin: '#E7B94B',
    coinSoft: 'rgba(231,185,75,0.16)',
    brandGoogle: '#4285F4',
    readTick: '#7DD3FC',
    ...LOBBY,
  },
  /**
   * Pembe palet: metinler WCAG AA'yı geçecek şekilde kurulur. Parlak #FF2D78
   * açık zeminde 3.4:1 altında kaldığı için vurgu rengi koyu gül pembesine
   * çekildi; böylece vurgu rengiyle yazılan metinler (124 çağrı noktası) ve
   * beyaz düğme etiketleri 4.5:1 üzerine çıkar. Canlı pembe kimliği arka plan,
   * yüzeyler ve çerçeve renkleri taşır.
   */
  pink: {
    background: '#FFF7FB',
    surface: '#FFEDF5',
    surfaceStrong: '#FBE2ED',
    border: '#F9CFE1',
    borderStrong: '#F2AFCB',
    text: '#26001A',
    textSecondary: '#6E3550',
    muted: '#955C74',
    primary: '#C6005C',
    onPrimary: '#FFFFFF',
    accent: '#C6005C',
    accentSoft: '#FADCE9',
    success: '#12682F',
    successSoft: '#E4F4E9',
    danger: '#B91D12',
    dangerSoft: '#FCE8E6',
    warning: '#9A4A05',
    warningSoft: '#FDEEDC',
    coin: '#7A5500',
    coinSoft: '#FBF1D9',
    brandGoogle: '#4285F4',
    readTick: '#38BDF8',
    ...LOBBY,
  },
};

/** Aktif palet; tema değişince yerinde güncellenir. Varsayılan: pembe. */
export const colors: ThemeColors = { ...THEME_PALETTES.pink };

let styleEpoch = 0;

export function applyTheme(mode: ThemeMode): void {
  Object.assign(colors, THEME_PALETTES[mode]);
  styleEpoch += 1;
}

/**
 * Modül seviyesindeki StyleSheet nesnelerini tema değişiminde taze tutar.
 * Palet değişmediği sürece oluşturulan stil tablosu yeniden kullanılır.
 */
export function themedStyles<T extends object>(factory: () => T): T {
  let cached: { epoch: number; value: T } | null = null;
  return new Proxy({} as T, {
    get(_target, property) {
      if (!cached || cached.epoch !== styleEpoch) {
        cached = { epoch: styleEpoch, value: factory() };
      }
      return cached.value[property as keyof T];
    },
    ownKeys() {
      if (!cached || cached.epoch !== styleEpoch) {
        cached = { epoch: styleEpoch, value: factory() };
      }
      return Reflect.ownKeys(cached.value);
    },
    getOwnPropertyDescriptor() {
      return { configurable: true, enumerable: true };
    },
  });
}

export function isDarkTheme(mode: ThemeMode): boolean {
  return mode === 'dark';
}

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
