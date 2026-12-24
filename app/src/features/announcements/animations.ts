import { colors } from '@/constants/theme';
import { WHITE, resolveBannerSkin, type AnnouncementBannerTheme, type BannerSkin } from './bannerTheme';
import type { AnnouncementAnimationStyle, AnnouncementPresentation } from './types';

export type { AnnouncementBannerTheme } from './bannerTheme';

/**
 * Yedi. bölümün hazır stilleri. Panelde görünen değerler GERÇEK banner'a uygulanır:
 * hem simülasyon önizlemesi hem Keşfet şeridi bu tek çözümleyiciyi kullanır.
 *
 * Hareket yalnız opacity/transform ile sınırlıdır (useNativeDriver:true). Gradyan
 * renk dizileri kare başına hesaplanırsa iş JS iş parçacığına ve GPU'ya biner; bunun
 * yerine renkler katmanlar arasında YUMUŞAK GEÇİŞLE değişir ve katmanlar sabit kalır.
 * Bu, "sürekli GPU/pil tüketme" kuralının uygulanma biçimidir.
 *
 * FAZ 6: renklerin KAYNAĞI artık palettir (bannerTheme.ts). Yönetici hem paleti hem
 * tek bir HEX vurgu rengini seçer; metin/rozet/çerçeve renkleri o palete göre
 * kontrasttan çözülür, böylece serbest renk seçimi okunurluğu bozamaz.
 */

export const PINK = colors.lobbyGlowWarm;
export const PURPLE = colors.lobbyGlow;
export const TURQUOISE = colors.lobbyGlowAlt;

/**
 * expo-linear-gradient en az iki renk ister (tuple), bu yüzden diziyi düz
 * string[] olarak değil, “iki ve üzeri” biçiminde tutuyoruz. Böylece panel,
 * şerit ve önizleme aynı nesneyi tip hatası almadan çizer.
 */
export type GradientColors = [string, string, ...string[]];

export interface GradientLayer {
  colors: GradientColors;
  start: { x: number; y: number };
  end: { x: number; y: number };
}

export interface BannerMotion {
  style: AnnouncementAnimationStyle;
  /** Çizilen palet (yönetici seçmediyse 'brand'). */
  theme: AnnouncementBannerTheme;
  /** Renk seti: şerit, rozet ve önizleme aynı nesneden boyanır. */
  skin: BannerSkin;
  /** Şerit üstündeki ana metin rengi (beyaz veya koyu mürekkep). */
  ink: string;
  /** Bir duyurunun şeritte kaç saniye duracağı. */
  dwellMs: number;
  /** Katmanlar arası akış periyodu (shine sweep, neon flow). */
  cycleMs: number;
  slideMs: number;
  fadeMs: number;
  transition: 'slide' | 'fade';
  /** Alt taban gradyanı (her zaman çizilir). */
  base: GradientLayer;
  /** Hareket eden üst katmanlar; boş dizi = duraş banner. */
  overlays: GradientLayer[];
  /** Üst katmanların tepe opaklığı (glow_intensity). */
  glowOpacity: number;
  /** Kenar çizgisinin opaklığı (edge_glow). */
  edgeAlpha: number;
  /** elegant_pulse için ölçek adımı. */
  pulseScale: number;
}

export interface AnimationPreset {
  id: AnnouncementAnimationStyle;
  label: string;
  description: string;
  swatches: string[];
}

export const ANIMATION_PRESETS: AnimationPreset[] = [
  {
    id: 'soft_glow',
    label: 'Soft Glow',
    description: 'Yavaş parlama; en sade ve en az pil tüketen seçenek.',
    swatches: [PINK, PURPLE],
  },
  {
    id: 'premium_shine',
    label: 'Premium Shine',
    description: 'Şeridin üzerinden geçen ince ışık bandı.',
    swatches: [PURPLE, TURQUOISE, '#FFFFFF'],
  },
  {
    id: 'neon_flow',
    label: 'Neon Flow',
    description: 'Pembe-mor-turkuaz renk akışı; en dikkat çekici seçenek.',
    swatches: [PINK, PURPLE, TURQUOISE],
  },
  {
    id: 'aurora',
    label: 'Aurora',
    description: 'Zıt yönde süzülen iki gradyan; yumuşak ama hareketli.',
    swatches: [TURQUOISE, PURPLE, PINK],
  },
  {
    id: 'elegant_pulse',
    label: 'Elegant Pulse',
    description: 'Nefes alan kenar çizgisi ve çok hafif ölçek dalması.',
    swatches: [PINK, '#FFFFFF'],
  },
];

export const ANIMATION_STYLE_LABELS: Record<AnnouncementAnimationStyle, string> = {
  soft_glow: 'Soft Glow',
  premium_shine: 'Premium Shine',
  neon_flow: 'Neon Flow',
  aurora: 'Aurora',
  elegant_pulse: 'Elegant Pulse',
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** rgba yaz: 0..1 alfa ile; overlay/border opaklığından renk üretir. */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`.toLowerCase();
}

function overlay(colorsList: GradientColors, start: [number, number], end: [number, number]): GradientLayer {
  return {
    colors: colorsList,
    start: { x: start[0], y: start[1] },
    end: { x: end[0], y: end[1] },
  };
}

/**
 * Tema taşıyıcı: duyuru kartı (duyuru bazında seçim) veya sunucu ayar satırı
 * (küresel varsayılan). Sunucu devralmayı çözmüş olarak gönderir; burada yalnızca
 * ikisi birden NULL ise presentation'e düşülür.
 */
export interface BannerThemeSource {
  banner_theme?: string | null;
  banner_accent?: string | null;
}

/**
 * Sunucudaki app_announcement_settings satırını (0..100 kaydırıcılar) gerçek
 * animasyon parametrelerine çevirir. Kaydırıcı hareketi BOŞNA değildir: glow_intensity
 * overlay tepe opaklığını, edge_glow kenar çizgisini, rotate_seconds duruş süresini,
 * slide_ms/fade_ms geçiş süresini belirler.
 *
 * `theme` verilirse renkler O kaynaktan gelir — Keşfet şeridi kartı geçirir, ayar
 * paneli geçirmedeği için küresel varsayılanı kendi üzerinden alır.
 */
export function resolveBannerMotion(
  presentation?: AnnouncementPresentation | null,
  theme?: BannerThemeSource | null
): BannerMotion {
  const style: AnnouncementAnimationStyle = ANIMATION_PRESETS.some((p) => p.id === presentation?.animation_style)
    ? (presentation!.animation_style as AnnouncementAnimationStyle)
    : 'soft_glow';
  const glow = clampInt(presentation?.glow_intensity, 0, 100, 60);
  const edge = clampInt(presentation?.edge_glow, 0, 100, 40);
  const rotateSeconds = clampInt(presentation?.rotate_seconds, 4, 60, 10);
  const slideMs = clampInt(presentation?.slide_ms, 120, 1200, 420);
  const fadeMs = clampInt(presentation?.fade_ms, 120, 1200, 320);
  const transition: 'slide' | 'fade' = presentation?.transition === 'fade' ? 'fade' : 'slide';

  const skin = resolveBannerSkin(
    theme?.banner_theme ?? presentation?.banner_theme,
    theme?.banner_accent ?? presentation?.banner_accent
  );

  const glowOpacity = 0.06 + (glow / 100) * 0.34;
  const edgeAlpha = 0.10 + (edge / 100) * 0.45;
  // Akış periyodu duruş süasına bağlı kalır: yönetici "hız"ı rotate_seconds ile ayarlar.
  const cycleMs = Math.round(rotateSeconds * 1000 * (style === 'neon_flow' ? 0.5 : 1));

  const base = overlay([skin.from, skin.mid], [0, 0], [1, 1]);
  const common = {
    theme: skin.id,
    skin,
    ink: skin.ink,
    dwellMs: rotateSeconds * 1000,
    cycleMs,
    slideMs,
    fadeMs,
    transition,
    edgeAlpha,
    pulseScale: 1,
  };

  switch (style) {
    case 'premium_shine':
      return {
        style,
        ...common,
        base,
        overlays: [
          overlay([withAlpha(WHITE, 0), withAlpha(WHITE, 0.85), withAlpha(WHITE, 0)], [0, 0], [1, 0.4]),
        ],
        glowOpacity,
      };
    case 'neon_flow':
      return {
        style,
        ...common,
        base: overlay([skin.mid, skin.to], [0, 0], [1, 1]),
        overlays: [overlay([skin.from, skin.mid], [0, 1], [1, 0]), overlay([skin.to, skin.from], [1, 0], [0, 1])],
        glowOpacity,
      };
    case 'aurora':
      return {
        style,
        ...common,
        base: overlay([skin.mid, skin.from], [0, 0], [1, 1]),
        overlays: [
          overlay([skin.to, withAlpha(skin.to, 0)], [0, 0], [1, 1]),
          overlay([withAlpha(skin.from, 0), skin.from], [1, 0], [0, 1]),
        ],
        glowOpacity,
      };
    case 'elegant_pulse':
      return {
        style,
        ...common,
        base: overlay([skin.from, skin.mid], [0, 0], [1, 0]),
        overlays: [overlay([withAlpha(WHITE, 0.5), withAlpha(WHITE, 0)], [0, 0], [0, 1])],
        glowOpacity: glowOpacity * 0.6,
        pulseScale: 1 + (glow / 100) * 0.012,
      };
    case 'soft_glow':
    default:
      return {
        style: 'soft_glow',
        ...common,
        base,
        overlays: [overlay([withAlpha(WHITE, 0.65), withAlpha(WHITE, 0)], [0, 0], [0.9, 1])],
        glowOpacity: glowOpacity * 0.7,
      };
  }
}
