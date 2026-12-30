import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { Href } from 'expo-router';
import { APP_STORE_URL, ANDROID_DOWNLOAD_URL, PLAY_STORE_URL } from '@/config/links';
import { androidInstallInfo } from '../../../modules/sigo-play-integrity';

/**
 * Uygulama güncelleme kapısı.
 *
 * Sunucu tarafı (supabase/migrations/20270228800000_app_update_gate.sql)
 * `platform_settings` üzerinde üç alan tutar ve bunları zaten her açılışta
 * okunan `get_app_launch_config()` yüküne ekler:
 *   min_supported_version → bu değerin altındaki yapımlar "eski" sayılır
 *   update_note_tr/en     → kapı ekranının yönetici mesajı (boşsa yerleşik metin)
 *
 * İstemci kapıyı iki yerde kurar:
 *   1) Bildirim `data.min_version` taşıyorsa ve kullanıcı yapımla kıyaslanınca
 *      daha yeni istiyorsa bağlantı hiç açılmaz, güncelleme ekranı açılır.
 *   2) Kullanıcının yapımla olmayan bir rotaya giden derin bağlantısı
 *      expo-router'da çözülemez ve +not-found aynı ekranı karşılar.
 *
 * ÖNEMLİ: Uygulamanın OTA (js sürüm) kanalı yok; kapı yalnızca bu kodu içeren
 * yapımlardan itibaren çalışır. Eski yapımlar kendi bildirim metnine düşer.
 */

/** Mağaza adresleri tek kaynaktan (`src/config/links.ts`) gelir; buradan da dışa açılır. */
export { APP_STORE_URL, PLAY_STORE_URL };

/** Güncelleme karşılama ekranının rotası. */
export const UPDATE_ROUTE = '/update-required';

/**
 * Toplu duyuruda kullanılan hazır bağlantı: yönetici yolu elle yazmaz,
 * "Güncelleme ekranı" düğmesi bu değeri bağlantı alanına doldurur.
 */
export const UPDATE_BROADCAST_LINK = `${UPDATE_ROUTE}?reason=version`;

/** Sunucudaki platform_settings.min_supported_version varsayılanı ile birebir aynı. */
export const DEFAULT_MIN_SUPPORTED_VERSION = '1.0.0';

/** Yönetici mesajının üst sınırı; sunucu kısıtıyla (char_length <= 280) aynı. */
export const MAX_UPDATE_NOTE = 280;

/**
 * Güncelleme ekranının hedef işletim sistemi. `all` iki platformu da kapsar;
 * `android` / `ios` yalnızca o işletim sistemindeki eski yapımlara gösterilir.
 */
export type UpdateGatePlatform = 'all' | 'android' | 'ios';

export const UPDATE_GATE_PLATFORMS: { value: UpdateGatePlatform; label: string }[] = [
  { value: 'all', label: 'Tümü (Android + iOS)' },
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'iOS' },
];

export function normalizeUpdateGatePlatform(value: unknown): UpdateGatePlatform {
  return value === 'android' || value === 'ios' ? value : 'all';
}

export function updateGatePlatformLabel(value: unknown): string {
  const platform = normalizeUpdateGatePlatform(value);
  return UPDATE_GATE_PLATFORMS.find((item) => item.value === platform)?.label ?? 'Tümü (Android + iOS)';
}

export interface UpdateGateConfig {
  minSupportedVersion: string;
  updateNoteTr: string | null;
  updateNoteEn: string | null;
  platform: UpdateGatePlatform;
}

const FALLBACK_CONFIG: UpdateGateConfig = {
  minSupportedVersion: DEFAULT_MIN_SUPPORTED_VERSION,
  updateNoteTr: null,
  updateNoteEn: null,
  platform: 'all',
};

/**
 * `AppLaunchProvider` tek istekte hem açılış ekranını hem kapı ayarını okuyor.
 * Ayar React ağacının dışında da (bildirim zinciri, PushBridge) gerektiği için
 * modül düzeyinde tutulur; provider tazelendiğinde buraya yazılır.
 */
let gateConfig: UpdateGateConfig = FALLBACK_CONFIG;
const listeners = new Set<() => void>();

function versionEquals(a: UpdateGateConfig, b: UpdateGateConfig): boolean {
  return (
    a.minSupportedVersion === b.minSupportedVersion &&
    a.updateNoteTr === b.updateNoteTr &&
    a.updateNoteEn === b.updateNoteEn &&
    a.platform === b.platform
  );
}

export function setUpdateGateConfig(next: UpdateGateConfig): void {
  if (versionEquals(next, gateConfig)) return;
  gateConfig = next;
  for (const listener of Array.from(listeners)) listener();
}

export function updateGateConfig(): UpdateGateConfig {
  return gateConfig;
}

export function useUpdateGateConfig(): UpdateGateConfig {
  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  };
  return useSyncExternalStore(subscribe, updateGateConfig);
}

/** `1.3`, `v1.2.0` gibi girdileri sunucu kısıtıyla (20270228800000) birebir desene indirger. */
export function normalizeVersion(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().replace(/^v/i, '');
  if (!/^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$/.test(clean)) return null;
  return clean;
}

/** Kullanıcının kurulu native yapımla sürümü (app.json `version`). */
export function installedVersion(): string {
  return normalizeVersion(Constants.expoConfig?.version) ?? '0.0.0';
}

/** Sayısal bölümleri sırayla karşılaştırır; eksik bölüm 0 sayılır. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const right = b.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index] ?? 0;
    const r = right[index] ?? 0;
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}

/** Kurulum sürümü `required`ın altındaysa true; geçersiz/boş gereklilik kapı kurmaz. */
export function isBehind(required: string | null | undefined): boolean {
  const target = normalizeVersion(required);
  if (!target) return false;
  return compareVersions(installedVersion(), target) < 0;
}

/**
 * Android'de uygulama Google Play dışından kurulduysa (Huawei gibi Play'siz
 * cihazlar veya doğrudan APK) güncelleme Play bağlantısıyla açılamaz; ekran
 * web indirme sayfasına yönlendirir. Karar yalnızca yerel kurulum bilgisidir,
 * güvenlik denetimi değildir.
 */
export function usesExternalAndroidDownload(): boolean {
  if (Platform.OS !== 'android') return false;
  const info = androidInstallInfo();
  if (!info) return false;
  return info.installer !== 'com.android.vending' || !info.playStore;
}

/** İşletim sistemine (ve Android'de kurulum kaynağına) göre akıllı bağlantı. */
export function storeUrl(): string {
  if (Platform.OS !== 'android') return APP_STORE_URL;
  return usesExternalAndroidDownload() ? ANDROID_DOWNLOAD_URL : PLAY_STORE_URL;
}

export function storeName(): string {
  if (Platform.OS !== 'android') return 'App Store';
  return usesExternalAndroidDownload() ? 'sigochat.com' : 'Google Play';
}

/**
 * `get_app_launch_config()` ham yükünden kapı alanlarını çözer. Açılış ekranı
 * ayarıyla aynı çağrı geldiği için istemci fazladan istek atmaz; alanlar yoksa
 * (migration öncesi önbellek) güvenli varsayılanlara düşülür.
 */
export function normalizeUpdateGateConfig(input: unknown): UpdateGateConfig {
  const row = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const note = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const clean = value.trim();
    return clean ? clean.slice(0, MAX_UPDATE_NOTE) : null;
  };
  return {
    minSupportedVersion: normalizeVersion(row.min_supported_version) ?? DEFAULT_MIN_SUPPORTED_VERSION,
    updateNoteTr: note(row.update_note_tr),
    updateNoteEn: note(row.update_note_en),
    platform: normalizeUpdateGatePlatform(row.update_gate_platform),
  };
}

/** Hedef işletim sistemi bu cihazı kapsıyor mu? (web'de açılış kapısı çalışmaz.) */
export function updateGateTargetsPlatform(
  config: UpdateGateConfig | null | undefined,
  platform: string = Platform.OS
): boolean {
  if (platform !== 'android' && platform !== 'ios') return false;
  const target = normalizeUpdateGatePlatform(config?.platform);
  return target === 'all' || target === platform;
}

/**
 * Uygulama soğuk açılışta bu cihaza güncelleme ekranı göstermeli mi?
 * Yalnızca hedef platform eşleşiyorsa ve kurulu yapım gereken sürümün
 * altındaysa true döner. Ekranın ne zaman gösterileceğine LaunchUpdateGate
 * karar verir: yalnız süreç başına bir kez, açılış anında; görüşme/sohbet
 * sırasında veya arka plandan dönüşte asla.
 */
export function launchUpdateRequired(
  config: UpdateGateConfig | null | undefined,
  platform: string = Platform.OS
): boolean {
  if (!config) return false;
  const target = normalizeVersion(config.minSupportedVersion);
  if (!target) return false;
  return updateGateTargetsPlatform(config, platform) && isBehind(target);
}

/** Sağlayıcı tazelendiğinde çağrılır; değişim yoksa dinleyiciler uyanmaz. */
export function applyUpdateGateConfig(input: unknown): void {
  setUpdateGateConfig(normalizeUpdateGateConfig(input));
}

/** Yöneticinin canlı mesajı; hesap dili İngilizceyse önce İngilizce, yoksa Türkçe denenir. */
export function updateNote(
  config: UpdateGateConfig | null | undefined,
  language: string
): string | null {
  const turkish = language.startsWith('tr');
  const primary = turkish ? config?.updateNoteTr : config?.updateNoteEn;
  const secondary = turkish ? config?.updateNoteEn : config?.updateNoteTr;
  return primary ?? secondary ?? null;
}

/** Bildirim yükündeki sürüm gerekliliği (`data.min_version`). */
export function requiredVersionOf(data: Record<string, unknown> | null | undefined): string | null {
  return normalizeVersion(data?.min_version ?? data?.minVersion ?? null);
}

/**
 * Bildirim tıklaması kapıya takılıyor mu? Yalnızca bildirimin kendi gerekliliği
 * bakılır: küresel `min_supported_version` unrelated bildirimleri (mesaj, arama)
 * bloklamasın, onun yerine güncelleme kartında ve ekranın "gereken sürüm"
 * satırında kullanılır.
 */
export function notificationNeedsUpdate(
  data: Record<string, unknown> | null | undefined
): boolean {
  return isBehind(requiredVersionOf(data));
}

/** Kapı ekranının hedefi; açılmak istenen rota `from` olarak taşınır. */
export function updateGateHref(from: string | null | undefined, reason: 'version' | 'route'): Href {
  const params: Record<string, string> = { reason };
  if (from) params.from = from;
  return { pathname: UPDATE_ROUTE, params } as Href;
}

/**
 * Bir bağlantıyı sürüm gerekliliğine göre çözer: kapı takılırsa güncelleme
 * ekranı, değilse orijinal bağlantı döner. `link` null ise null döner.
 */
export function gateLink(link: Href | null, data: Record<string, unknown> | null | undefined): Href | null {
  if (!link) return null;
  if (!notificationNeedsUpdate(data)) return link;
  return updateGateHref(hrefPath(link), 'version');
}

/** {pathname, params} veya '/yol?x=1' biçimindeki hedefi kullanıcının göreceği yola çevirir. */
export function hrefPath(link: Href | null | undefined): string | null {
  if (!link) return null;
  if (typeof link === 'string') return link;
  const record = link as unknown as { pathname?: string; params?: Record<string, unknown> };
  if (typeof record.pathname !== 'string') return null;
  const entries = Object.entries(record.params ?? {}).filter(
    ([, value]) => value !== undefined && value !== null
  );
  let path = record.pathname;
  const query: string[] = [];
  for (const [key, value] of entries) {
    // Dinamik segment varsa ([id]) gerçek değeriyle yazılır; yoksa sorguya düşer.
    if (path.includes(`[${key}]`)) {
      path = path.replace(`[${key}]`, encodeURIComponent(String(value)));
    } else {
      query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return query.length > 0 ? `${path}?${query.join('&')}` : path;
}
