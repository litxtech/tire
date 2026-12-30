/**
 * Uygulama güncelleme kapısı sabitleri (web yönetim paneli kopyası).
 *
 * Aynı değer üç yerde tutulur ve örtüşmek zorundadır:
 *  - sunucu: platform_settings CHECK kısıtları
 *    (supabase/migrations/20270228800000_app_update_gate.sql)
 *  - mobil uygulama + mobil yönetim paneli: app/src/features/appUpdate/config.ts
 *  - bu dosya
 *
 * Kapı, kullanıcının yapımla olmayan bir özelliğe dokunması durumunda
 * uygulamanın açtığı güncelleme ekranını besler; mağaza bağlantısı işletim
 * sistemine göre istemcide seçilir.
 */
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sigo.litxtech';
export const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';

export const DEFAULT_MIN_SUPPORTED_VERSION = '1.0.0';

/** Güncelleme ekranının hedef işletim sistemi (sunucu CHECK kısıtıyla aynı). */
export type UpdateGatePlatform = 'all' | 'android' | 'ios';

export const UPDATE_GATE_PLATFORMS: { value: UpdateGatePlatform; label: string }[] = [
  { value: 'all', label: 'Tümü (Android + iOS)' },
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'iOS' },
];

export function updateGatePlatformOr(value: unknown): UpdateGatePlatform {
  return value === 'android' || value === 'ios' ? value : 'all';
}

export function updateGatePlatformLabel(value: unknown): string {
  const platform = updateGatePlatformOr(value);
  return UPDATE_GATE_PLATFORMS.find((item) => item.value === platform)?.label ?? 'Tümü (Android + iOS)';
}

/** Sunucu kısıtı: char_length(update_note_tr/en) <= 280. */
export const MAX_UPDATE_NOTE = 280;

const VERSION_PATTERN = /^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$/;

export function isValidVersion(value: unknown): boolean {
  return typeof value === 'string' && VERSION_PATTERN.test(value.trim());
}

export function versionOr(value: unknown, fallback = DEFAULT_MIN_SUPPORTED_VERSION): string {
  return isValidVersion(value) ? String(value).trim() : fallback;
}

export function noteOr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
