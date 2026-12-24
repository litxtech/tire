import { ANIMATION_PRESETS } from '../animations';
import type { AnnouncementAnimationStyle, AnnouncementPresentation } from '../types';
import type { AdminSettingsRow } from '../adminApi';

/**
 * app_announcement_settings satırını banner’ın anladığı şekle çevirir.
 *
 * Tablo animation_style’ı TEXT olarak tutuyor (yeni stil eklemek migration
 * istemesin), o yüzden burada ANIMATION_PRESETS ile doğrulanır; tanınmayan
 * değer resolveBannerMotion’daki gibi Soft Glow’a düşer. Böylece panel,
 * Keşfet şeridi ve önizleme ÜÇÜ de aynı parametre setini görür.
 */
export function toPresentation(row: AdminSettingsRow | null | undefined): AnnouncementPresentation | null {
  if (!row) return null;
  const known = ANIMATION_PRESETS.some((preset) => preset.id === row.animation_style);
  return {
    center_enabled: row.center_enabled,
    banner_enabled: row.banner_enabled,
    animation_style: (known ? row.animation_style : 'soft_glow') as AnnouncementAnimationStyle,
    glow_intensity: row.glow_intensity,
    edge_glow: row.edge_glow,
    rotate_seconds: row.rotate_seconds,
    slide_ms: row.slide_ms,
    fade_ms: row.fade_ms,
    transition: row.transition,
    unread_badge_enabled: row.unread_badge_enabled,
    max_banner_items: row.max_banner_items,
    push_default_enabled: row.push_default_enabled,
    fallback_to_source: row.fallback_to_source,
    // FAZ 6: küresel şerit varsayılanları — resolveBannerMotion bunları okur.
    banner_theme: row.banner_theme,
    banner_accent: row.banner_accent,
    banner_icon: row.banner_icon,
  };
}
