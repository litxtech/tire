import { THEME_PALETTES, type ThemeColors } from '@/constants/theme';

/**
 * Ajans portalının kendi paleti.
 *
 * Panel, uygulamanın geri kalanından bilinçli olarak ayrışan koyu "royal" bir
 * kimlik taşır: mor-siyah zemin, fuşya vurgu, yumuşak cam yüzeyler. Bu yüzden
 * portal ekranları `@/constants/theme` yerine bu dosyadan `colors` alır. Global
 * `colors` nesnesi tema sağlayıcısı tarafından render sırasında yeniden
 * yazıldığı için (ThemeProvider satır 47) portalı global temayı çevirerek
 * karartmak mümkün değildi; bunun yerine aynı `ThemeColors` biçiminde sabit bir
 * palet tutulur. Uygulamanın geri kalanı kullanıcısının temasında kalır.
 *
 * Erişilebilirlik notu: dolgulu butonlar `primary` (#D6147A) kullanır ve beyaz
 * etiket 4.6:1'i geçer. `accent` grafik/çizgi rengidir; tonlu çip üzerindeki
 * yazılar için `AGENCY.ink` kullanılır.
 */
export const colors: ThemeColors = {
  ...THEME_PALETTES.dark,
  background: '#0B0616',
  surface: '#160D27',
  surfaceStrong: '#1E1333',
  border: 'rgba(255,255,255,0.10)',
  borderStrong: 'rgba(255,255,255,0.20)',
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.72)',
  muted: 'rgba(255,255,255,0.46)',
  primary: '#D6147A',
  onPrimary: '#FFFFFF',
  accent: '#FF4FA8',
  accentSoft: 'rgba(255,79,168,0.16)',
  success: '#2BE08A',
  successSoft: 'rgba(43,224,138,0.14)',
  danger: '#FF6B7E',
  dangerSoft: 'rgba(255,107,126,0.16)',
  warning: '#FFA23A',
  warningSoft: 'rgba(255,162,58,0.16)',
  coin: '#F5C451',
  coinSoft: 'rgba(245,196,81,0.16)',
};

/**
 * Portalın sabit dekoratif değerleri: gradyanlar, parlamalar ve tonlu çiplerin
 * koyu zeminde 4.5:1'e yakın kalan yazı renkleri.
 */
export const AGENCY = {
  /** Ekranın en arkası; hero bandı ve parlama bunun üzerine oturur. */
  canvas: '#0B0616',
  canvasGlow: '#2A0E46',
  canvasGlowFade: 'rgba(42,14,70,0)',
  /** Hero bandının mor→fuşya geçişi. */
  heroTop: '#2B1048',
  heroMid: '#1A0B2E',
  heroBottom: '#120820',
  /** Kart ve karo yüzeyleri: dolu renk yerine kırılgan cam. */
  glass: 'rgba(255,255,255,0.055)',
  glassStrong: 'rgba(255,255,255,0.09)',
  hairline: 'rgba(255,255,255,0.10)',
  hairlineStrong: 'rgba(255,255,255,0.18)',
  /** Doğrulama bandının dolu fuşya geçişi. */
  bannerFrom: '#FF2D9F',
  bannerTo: '#8A1BB0',
  /** Grafik çizgisi ve altındaki dolgu. */
  line: '#FF2D9F',
  lineGlow: 'rgba(255,45,159,0.55)',
  fillFrom: 'rgba(255,45,159,0.34)',
  fillTo: 'rgba(255,45,159,0)',
  grid: 'rgba(255,255,255,0.08)',
  /** Taç ve logo halkası. */
  crown: '#FF7AC6',
  crownDeep: '#C1348F',
  ring: 'rgba(255,79,168,0.55)',
  /** Tonlu çip/rozet yazıları (koyu zeminde okunur halleri). */
  ink: {
    accent: '#FF8CC8',
    success: '#63EDAB',
    warning: '#FFC078',
    danger: '#FF98A6',
    coin: '#F8D482',
  },
  /** Alt sekme çubuğunun zemini. */
  barBg: 'rgba(16,9,28,0.92)',
  barBorder: 'rgba(255,255,255,0.10)',
} as const;

export { radius, spacing, typography } from '@/constants/theme';
export type { TypographyVariant } from '@/constants/theme';
