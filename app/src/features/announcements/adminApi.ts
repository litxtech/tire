/**
 * Mobil admin — Duyuru Yönetimi API katmanı.
 *
 * Sunucu sözleşmesi: 20270228740000_app_announcements_admin_rpc.sql. Her işlev
 * admin_require ile yetkisini, admin_log ile denetim kaydını kendisi yazar;
 * istemcinin tek yapması gereken doğru parametre setini göndermek ve DÖNEN
 * gaps/checks yükünü panele yansıtmaktır. Kapı doğrulaması sunucuda kaldığı için
 * burada hiçbir "yayınlanabilir" hesabı YAPILMAZ — yalnızca sunucunun cevabı
 * tiplenir (istemci yanılırsa yönetici yanlışlıkla yayınlar).
 */

import { adminRpc } from '@/features/admin/api';
import type {
  AnnouncementBlock,
  AnnouncementCategory,
  AnnouncementChipKind,
  AnnouncementChipStyle,
  AnnouncementTargetKind,
  AnnouncementUrgency,
} from './types';

export type AnnouncementStatus =
  | 'draft'
  | 'scheduled'
  | 'live'
  | 'paused'
  | 'expired'
  | 'archived';

export type TranslationStatus = 'completed' | 'draft' | 'machine' | 'missing';

/** Panelin 2. adımındaki 17 satırlık tablonun hücresi (app_announcement_coverage). */
export interface LocaleCoverage {
  status: TranslationStatus;
  machine: boolean;
  title: string;
  excerpt: string;
  blocks: AnnouncementBlock[];
  tokens: string[];
  translated_at: string | null;
}

/** app_announcement_token_gaps: çip kimliği ile metin konumu iki yönde denetlenir. */
export interface ChipGaps {
  missing: { locale: string; token: string; approved: boolean }[];
  orphaned: { token: string }[];
}

/** app_announcement_publish_checks tek satırı. */
export interface PublishCheck {
  key: string;
  level: 'block' | 'warn';
  ok: boolean;
  detail: string;
  items?: unknown;
}

export interface AdminAnnouncementRow {
  id: string;
  code: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  urgency: AnnouncementUrgency;
  weight: number;
  source_locale: string;
  title: string;
  excerpt: string | null;
  cover_url: string | null;
  show_in_banner: boolean;
  show_in_center: boolean;
  push_enabled: boolean;
  starts_at: string;
  ends_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  banner_shows: number;
  detail_views: number;
  link_taps: number;
  inline_taps: number;
  readers: number;
  chips: number;
  /** Yalnızca draft/scheduled/paused satırlarında hesaplanır; yayında null. */
  blocking: number | null;
  translations: { completed: number; machine: number; draft: number; total: number };
}

export interface AdminAnnouncementSummary {
  total: number;
  live: number;
  scheduled: number;
  draft: number;
  paused: number;
  expired: number;
  archived: number;
  push_on: number;
  pending_machine: number;
  banner_shows: number;
  detail_views: number;
  link_taps: number;
  inline_taps: number;
  readers: number;
  locales: number;
}

export interface AdminListResult {
  items: AdminAnnouncementRow[];
  limit: number;
  offset: number;
  total: number;
  summary: AdminAnnouncementSummary;
}

/** admin_get_app_announcement: sihirbazın tüm adımları bu tek yükle dolar. */
export interface AdminAnnouncementRecord {
  id: string;
  code: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  urgency: AnnouncementUrgency;
  weight: number;
  source_locale: string;
  title: string;
  excerpt: string | null;
  blocks: AnnouncementBlock[];
  cover_url: string | null;
  cover_kind: 'image' | 'video' | null;
  video_url: string | null;
  show_in_banner: boolean;
  show_in_center: boolean;
  push_enabled: boolean;
  audience: AnnouncementAudience;
  starts_at: string;
  ends_at: string | null;
  /** FAZ 6: NULL = küresel varsayılanı devral (to_jsonb ile otomatik gelir). */
  banner_theme: string | null;
  banner_accent: string | null;
  banner_icon: string | null;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  banner_shows: number;
  detail_views: number;
  link_taps: number;
  inline_taps: number;
  links: {
    id: string;
    token: string;
    kind: AnnouncementChipKind;
    target_kind: AnnouncementTargetKind;
    target_key: string | null;
    target_route: string | null;
    url: string | null;
    labels: Record<string, string>;
    style: AnnouncementChipStyle;
    icon: string | null;
    position: number;
    enabled: boolean;
  }[];
  media: {
    id: string;
    kind: 'image' | 'video';
    url: string;
    poster_url: string | null;
    alt: string | null;
    position: number;
  }[];
  coverage: Record<string, LocaleCoverage>;
  used_tokens: { token: string; in_source: boolean; locales: string[] }[];
  gaps: ChipGaps;
  checks: PublishCheck[];
  blocking: number;
  metrics: {
    banner_shows: number;
    detail_views: number;
    link_taps: number;
    inline_taps: number;
    readers: number;
  };
  audit: { action: string; actor: string | null; created_at: string; reason: string | null }[];
}

/**
 * Boş/eksik anahtar = sınırsız (app_announcement_audience_match). Panel "tüm
 * kullanıcılar" seçtiğinde dört liste de boş gönderilir; filtre yazmak
 * daraltır, silmek genişletir.
 */
export interface AnnouncementAudience {
  countries?: string[];
  locales?: string[];
  segments?: string[];
  user_ids?: string[];
}

export interface SaveAnnouncementInput {
  id?: string | null;
  code: string;
  category: AnnouncementCategory;
  urgency: AnnouncementUrgency;
  weight: number;
  source_locale: string;
  title: string;
  excerpt?: string | null;
  blocks: AnnouncementBlock[];
  cover_url?: string | null;
  cover_kind?: string | null;
  video_url?: string | null;
  show_in_banner: boolean;
  show_in_center: boolean;
  push_enabled: boolean;
  audience: AnnouncementAudience;
  starts_at: string;
  ends_at?: string | null;
  /** Boş/undefined = küresel varsayılan; sunucu '' değerini de NULL aynalar. */
  banner_theme?: string | null;
  banner_accent?: string | null;
  banner_icon?: string | null;
}

export interface AdminWriteResult {
  id: string;
  warnings?: { key: string; items?: unknown }[];
  gaps?: ChipGaps;
  checks?: PublishCheck[];
}

export interface AdminTranslationResult {
  id: string;
  locale: string;
  status: TranslationStatus;
  tokens: string[];
  unknown_tokens: { token: string }[];
  gaps: ChipGaps;
  coverage: Record<string, LocaleCoverage>;
  blocking: number;
}

export interface AdminLinksResult extends AdminWriteResult {
  links: AdminAnnouncementRecord['links'];
}

export interface AdminMediaResult {
  id: string;
  media: AdminAnnouncementRecord['media'];
}

export interface AdminValidation {
  id: string;
  checks: PublishCheck[];
  blocking: number;
  publishable: boolean;
  gaps: ChipGaps;
  coverage: Record<string, LocaleCoverage>;
}

export interface AdminStatusResult {
  id: string;
  status: AnnouncementStatus;
  blocking: number;
  /** Yalnızca live geçişinde dolar: {queued, notified, targets, reason}. */
  push: { queued?: number; notified?: number; targets?: number; reason?: string } | null;
  validation: { checks: PublishCheck[]; publishable: boolean };
}

export interface AdminStats {
  id: string;
  days: number;
  counters: {
    banner_shows: number;
    detail_views: number;
    link_taps: number;
    inline_taps: number;
    readers: number;
  };
  events: { event: string; unique_user_days: number; raw_hits: number }[];
  daily: { day: string; event: string; unique_user_days: number; raw_hits: number }[];
  chips: {
    token: string;
    kind: AnnouncementChipKind;
    target_key: string | null;
    enabled: boolean;
    unique_user_days: number;
    raw_hits: number;
  }[];
  locales: { locale: string; uniques: number }[];
  countries: { country: string; uniques: number }[];
  readers_by_source: { source: string; readers: number }[];
}

export interface AdminPushStatus {
  id: string;
  announcement_status: AnnouncementStatus;
  push_enabled: boolean;
  /** push_queue durum histogramı: queued/sending/sent/failed/skipped. */
  status: Record<string, number>;
  pending: number;
  recipients: number;
  bells: number;
  bell_reads: number;
}

/** app_announcement_settings satırı; id/updated_at/updated_by + 16 ayar alanı. */
export interface AdminSettingsRow {
  id: number;
  center_enabled: boolean;
  banner_enabled: boolean;
  animation_style: string;
  banner_theme: string;
  banner_accent: string | null;
  banner_icon: string | null;
  glow_intensity: number;
  edge_glow: number;
  rotate_seconds: number;
  slide_ms: number;
  fade_ms: number;
  transition: 'slide' | 'fade';
  unread_badge_enabled: boolean;
  max_banner_items: number;
  push_default_enabled: boolean;
  fallback_to_source: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

export interface ChipDraft {
  token: string;
  kind: AnnouncementChipKind;
  target_kind: AnnouncementTargetKind;
  target_key: string | null;
  target_route: string | null;
  url: string | null;
  labels: Record<string, string>;
  style: AnnouncementChipStyle;
  icon: string | null;
  enabled: boolean;
}

export interface MediaDraft {
  kind: 'image' | 'video';
  url: string;
  poster_url?: string | null;
  alt?: string | null;
  mime?: string | null;
  bytes?: number | null;
  width?: number | null;
  height?: number | null;
}

// ---------------------------------------------------------------------------
// Seçenek listeleri — sunucudaki check kısıtlarının birebir karşılığı.
// ---------------------------------------------------------------------------

export const ANNOUNCEMENT_STATUSES: AnnouncementStatus[] = [
  'draft',
  'scheduled',
  'live',
  'paused',
  'expired',
  'archived',
];

export const STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: 'Taslak',
  scheduled: 'Planlandı',
  live: 'Yayında',
  paused: 'Duraklatıldı',
  expired: 'Süresi doldu',
  archived: 'Arşivde',
};

export const STATUS_TONES: Record<AnnouncementStatus, 'neutral' | 'accent' | 'success' | 'warning' | 'danger'> = {
  draft: 'neutral',
  scheduled: 'accent',
  live: 'success',
  paused: 'warning',
  expired: 'neutral',
  archived: 'neutral',
};

export const CATEGORY_OPTIONS: { value: AnnouncementCategory; label: string; hint: string }[] = [
  { value: 'general', label: 'Genel', hint: 'Kritik olmayan platform haberleri; varsayılan seçim.' },
  { value: 'feature', label: 'Yeni Özellik', hint: 'Yeni açılan özelliktin tanıtımı — hedefin uygulama içi buton olması beklenir.' },
  { value: 'campaign', label: 'Kampanya', hint: 'Etkinlik ve promosyon duyurusu; kapak görseli banner yüksekliğini korur.' },
  { value: 'important', label: 'Önemli', hint: 'Kullanıcının kaçınması gereken bilgi; listede öne alınır.' },
  { value: 'security', label: 'Güvenlik', hint: 'Hesap güvenliği uyarısı; acil öncelikle birlikte push önerilir.' },
  { value: 'maintenance', label: 'Bakım', hint: 'Kısa kesinti bildirimi; bitiş penceresi mutlaka doldurulmalı.' },
  { value: 'event', label: 'Etkinlik', hint: 'Canlı etkinlik veya yarışma duyurusu.' },
  { value: 'coin_vip', label: 'Coin & VIP', hint: 'Fiyat, paket veya ayrıcalık değişikliği.' },
];

export const URGENCY_OPTIONS: { value: AnnouncementUrgency; label: string; hint: string }[] = [
  { value: 'normal', label: 'Normal', hint: 'Sadece banner ve merkezde görünür; push için önerilmez.' },
  { value: 'important', label: 'Önemli', hint: 'Kartta rozet taşır ve listede öne alınır.' },
  { value: 'urgent', label: 'Acil', hint: 'Yönetici onaylı bildirim: push açıldığında bekleyenler gönderilir.' },
];

export const SEGMENT_OPTIONS: { value: string; label: string; hint: string }[] = [
  { value: 'new_7d', label: 'Yeni üyeler', hint: 'Kayıt tarihi son 7 gün içinde olanlar.' },
  { value: 'active_14d', label: 'Aktif kullanıcılar', hint: 'Son görülmesi 14 günü geçmeyenler.' },
  { value: 'dormant_30d', label: '30+ gündür sessiz', hint: 'Geri dönüş kampanyaları için.' },
];

export const CHIP_KIND_OPTIONS: { value: AnnouncementChipKind; label: string; hint: string }[] = [
  { value: 'inline', label: 'Metin içi buton', hint: 'Cümlenin içinde istediğin karaktere yerleştirilir; ⟦token⟧ metnin kendisidir.' },
  { value: 'cta', label: 'Blok butonu', hint: 'Metnin içinde ayrı bir satırda, tam genişlik buton olarak durur.' },
  { value: 'link', label: 'Alt bağlantı', hint: 'Gövdenin altında “Ek bağlantılar” listesinde gösterilir.' },
];

export const TARGET_KIND_OPTIONS: { value: AnnouncementTargetKind; label: string; hint: string }[] = [
  { value: 'route', label: 'Uygulama ekranı', hint: 'Hedef özellik kapalıysa buton pasif çizilir; hedef yine de açılmaz.' },
  { value: 'in_app_web', label: 'Uygulama içi web', hint: 'Adres ekranın altından yükselen sayfada açılır, harici tarayıcıya gitmez.' },
  { value: 'external', label: 'Dış bağlantı', hint: 'Sistem tarayıcısında açılır; onay isteği gelebilir.' },
];

export const CHIP_STYLE_OPTIONS: { value: AnnouncementChipStyle; label: string }[] = [
  { value: 'pill', label: 'Hap' },
  { value: 'underline', label: 'Altı çizili' },
  { value: 'soft', label: 'Yumuşak' },
];

export const CHECK_LABELS: Record<string, string> = {
  source_content: 'Kaynak gövde',
  chips_ready: 'Buton hedefleri',
  translations_valid: 'Çeviri yapısı',
  english_ready: 'İngilizce hazır',
  surface: 'Görünürlük',
  window: 'Yayın penceresi',
  chip_unused: 'Kullanılmayan buton',
  chip_draft_locale: 'Onaysız dilde buton',
  machine_pending: 'Onay bekleyen çeviri',
  cover: 'Kapak görseli',
  push: 'Push önceliği',
};

export const WARNING_LABELS: Record<string, string> = {
  chip_target_missing: 'Bazı dillerde butonu olmayan çip var; o dil butonu düz metin görür.',
  chip_text_orphaned: 'Tanımlı ama hiçbir metinde kullanılmayan buton var; o buton hiç görünmez.',
  no_surface: 'Ne bannerda ne merkezde görünüyor: yayınlanırsa kimse göremez.',
  push_without_urgency: 'Push normal öncelikli duyuruda önerilmez.',
};

export const EVENT_LABELS: Record<string, string> = {
  banner_shown: 'Banner gösterimi',
  center_opened: 'Merkezden açma',
  detail_viewed: 'Detay görüntüleme',
  link_tapped: 'Alt bağlantı dokunuşu',
  cta_tapped: 'Blok butonu dokunuşu',
  inline_tapped: 'Metin içi buton dokunuşu',
  push_opened: 'Push’tan açma',
};

export const READ_SOURCE_LABELS: Record<string, string> = {
  banner: 'Banner',
  center: 'Duyuru merkezi',
  detail: 'Detay',
  push: 'Push',
};

export const PUSH_STATE_LABELS: Record<string, string> = {
  queued: 'Sırada',
  sending: 'Gönderiliyor',
  sent: 'Gönderildi',
  failed: 'Başarısız',
  skipped: 'Atlandı',
};

// ---------------------------------------------------------------------------
// Çağrılar
// ---------------------------------------------------------------------------

export function listAnnouncements(input: {
  status?: string | null;
  category?: string | null;
  q?: string | null;
  limit?: number;
  offset?: number;
} = {}): Promise<AdminListResult> {
  return adminRpc<AdminListResult>('admin_list_app_announcements', {
    p_status: input.status ?? null,
    p_category: input.category ?? null,
    p_q: input.q ?? null,
    p_limit: input.limit ?? 40,
    p_offset: input.offset ?? 0,
  });
}

export function getAnnouncementRecord(id: string): Promise<AdminAnnouncementRecord> {
  return adminRpc<AdminAnnouncementRecord>('admin_get_app_announcement', { p_id: id });
}

export function saveAnnouncement(input: SaveAnnouncementInput): Promise<AdminWriteResult> {
  return adminRpc<AdminWriteResult>('admin_save_app_announcement', {
    p_id: input.id || null,
    p_code: input.code,
    p_category: input.category,
    p_urgency: input.urgency,
    // smallint: sunucu aralığı 1–1000, panel bunu sayı alanından alır.
    p_weight: Math.round(input.weight),
    p_source_locale: input.source_locale,
    p_title: input.title,
    p_excerpt: input.excerpt || null,
    p_blocks: input.blocks,
    p_cover_url: input.cover_url || null,
    p_cover_kind: input.cover_kind || null,
    p_video_url: input.video_url || null,
    p_show_in_banner: input.show_in_banner,
    p_show_in_center: input.show_in_center,
    p_push_enabled: input.push_enabled,
    p_audience: input.audience,
    p_starts_at: input.starts_at,
    p_ends_at: input.ends_at || null,
    p_banner_theme: input.banner_theme || null,
    p_banner_accent: input.banner_accent || null,
    p_banner_icon: input.banner_icon || null,
  });
}

export function saveTranslation(input: {
  id: string;
  locale: string;
  title?: string | null;
  excerpt?: string | null;
  blocks: AnnouncementBlock[];
  status: TranslationStatus;
  machine?: boolean;
}): Promise<AdminTranslationResult> {
  return adminRpc<AdminTranslationResult>('admin_upsert_app_announcement_translation', {
    p_id: input.id,
    p_locale: input.locale,
    p_title: input.title || null,
    p_excerpt: input.excerpt || null,
    p_blocks: input.blocks,
    p_status: input.status,
    p_machine: input.machine ?? false,
  });
}

export function setChips(id: string, links: ChipDraft[]): Promise<AdminLinksResult> {
  return adminRpc<AdminLinksResult>('admin_set_app_announcement_links', {
    p_id: id,
    // Sıra dizi pozisyonundan gelir: panel taşıma yapınca dizi yeniden yazılır,
    // payload’da tutulursa iki çipte aynı değer (announcement_id, position) çarpışır.
    p_links: links,
  });
}

export function setMedia(id: string, media: MediaDraft[]): Promise<AdminMediaResult> {
  return adminRpc<AdminMediaResult>('admin_set_app_announcement_media', { p_id: id, p_media: media });
}

export function validateAnnouncement(id: string): Promise<AdminValidation> {
  return adminRpc<AdminValidation>('admin_validate_app_announcement', { p_id: id });
}

export function setAnnouncementStatus(
  id: string,
  status: AnnouncementStatus,
  reason?: string | null
): Promise<AdminStatusResult> {
  return adminRpc<AdminStatusResult>('admin_set_app_announcement_status', {
    p_id: id,
    p_status: status,
    p_reason: reason || null,
  });
}

export function deleteAnnouncement(id: string, reason: string): Promise<{ id: string; deleted: boolean }> {
  return adminRpc<{ id: string; deleted: boolean }>('admin_delete_app_announcement', {
    p_id: id,
    p_reason: reason,
  });
}

export function announcementStats(id: string, days = 30): Promise<AdminStats> {
  return adminRpc<AdminStats>('admin_app_announcement_stats', { p_id: id, p_days: days });
}

export function announcementPushStatus(id: string): Promise<AdminPushStatus> {
  return adminRpc<AdminPushStatus>('admin_app_announcement_push_status', { p_id: id });
}

export function getAnnouncementSettings(): Promise<AdminSettingsRow> {
  return adminRpc<AdminSettingsRow>('admin_get_app_announcement_settings');
}

export function setAnnouncementSettings(
  patch: Partial<Omit<AdminSettingsRow, 'id' | 'updated_at' | 'updated_by'>>
): Promise<AdminSettingsRow> {
  return adminRpc<AdminSettingsRow>('admin_set_app_announcement_settings', { p_patch: patch });
}

// ---------------------------------------------------------------------------
// Alan doğrulamaları — sunucu kurallarıyla birebir; amaç yöneticiyi göndermeden
// önce uyarmak, yetkiyi istemciye taşımak değil (kapı yine sunucuda).
// ---------------------------------------------------------------------------

const CODE_PATTERN = /^ann-[a-z0-9][a-z0-9_-]{1,40}$/;
const TOKEN_PATTERN = /^a[1-9][0-9]{0,2}$/;
const TARGET_KEY_PATTERN = /^[a-z][a-z0-9_.]{1,63}$/;
const ICON_PATTERN = /^[a-z0-9_-]{1,40}$/;
const ROUTE_PATTERN = /^\/[A-Za-z0-9_/?=&.#-]{1,199}$/;
const URL_PATTERN = /^https:\/\/\S+$/;

export function isValidCode(value: string): boolean {
  return CODE_PATTERN.test(value.trim());
}

export function isValidChipToken(value: string): boolean {
  return TOKEN_PATTERN.test(value.trim().toLocaleLowerCase('en-US'));
}

export function isValidTargetKey(value: string | null): boolean {
  return Boolean(value && TARGET_KEY_PATTERN.test(value));
}

export function isValidIcon(value: string | null): boolean {
  return !value || ICON_PATTERN.test(value);
}

/**
 * Sunucudaki rota kuralının aynısı + dinamik segment yasağı: '[id]' biçimindeki
 * rotalar istemcide açılmaz, bu yüzden panele hiç girmemeli.
 */
export function isPublishableRoute(value: string | null): boolean {
  return Boolean(value && ROUTE_PATTERN.test(value) && !value.includes('['));
}

/** Uzunluk üst sınırı regex’te değil ayrıca: PostgreSQL tekrar üstü 255 ile sınırlı. */
export function isValidMediaUrl(value: string | null): boolean {
  const url = (value ?? '').trim();
  return URL_PATTERN.test(url) && url.length >= 12 && url.length <= 500;
}

const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u' };

function slugify(value: string): string {
  const lowered = value.toLocaleLowerCase('tr-TR').replace(/[çğıİöşü]/g, (char) => TR_MAP[char] ?? char);
  const base = lowered
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 3)
    .join('-');
  return base.length >= 2 ? base : 'duyuru';
}

/**
 * Kod alanını yöneticiye yazdırmıyoruz: `ann-` ön eki ve karakter kümesi tablo
 * kuralı, sonund damga ise aynı başlıkla ikinci kayıt açmayı engeller.
 */
export function newAnnouncementCode(title: string): string {
  const stamp = Date.now().toString(36).slice(-4);
  return `ann-${slugify(title)}-${stamp}`.slice(0, 44);
}

/** Taslak → kayıt yükü; boş string’ler null’a döner ki tablo check’ine takılmasın. */
export function emptyAudience(): AnnouncementAudience {
  return { countries: [], locales: [], segments: [], user_ids: [] };
}

export function hasAudienceFilter(audience: AnnouncementAudience): boolean {
  return (
    (audience.countries?.length ?? 0) > 0 ||
    (audience.locales?.length ?? 0) > 0 ||
    (audience.segments?.length ?? 0) > 0 ||
    (audience.user_ids?.length ?? 0) > 0
  );
}

/** Kayıt satırındaki çipleri düzenlenebilir taslağa çevirir (id/position düşer). */
export function chipsToDraft(record: AdminAnnouncementRecord): ChipDraft[] {
  return record.links.map((link) => ({
    token: link.token,
    kind: link.kind,
    target_kind: link.target_kind,
    target_key: link.target_key,
    target_route: link.target_route,
    url: link.url,
    labels: link.labels ?? {},
    style: link.style,
    icon: link.icon,
    enabled: link.enabled,
  }));
}

/**
 * Blok metinlerindeki token’ları dil bazına çıkarır: çeviri adımında “bu dilde
 * hangi butonlar var” sorusunun cevabı coverage.tokens, ama yönetici metni
 * düzenledikçe yerel değer de güncel kalmalı.
 */
export function tokensOfBlocks(blocks: AnnouncementBlock[]): string[] {
  const found = new Set<string>();
  for (const block of blocks) {
    if ('text' in block && typeof block.text === 'string') {
      for (const match of block.text.matchAll(/⟦(a[1-9][0-9]{0,2})⟧/g)) found.add(match[1]);
    }
    if (block.type === 'cta' && block.token) found.add(block.token);
    if (block.type === 'list') {
      for (const item of block.items) {
        for (const match of item.matchAll(/⟦(a[1-9][0-9]{0,2})⟧/g)) found.add(match[1]);
      }
    }
  }
  return [...found].sort();
}

/** Yayın kontrol listesinin özet cümlesi — panelde tek satırda gösterilir. */
export function checkSummary(checks: PublishCheck[]): { blocking: number; warnings: number } {
  return {
    blocking: checks.filter((check) => check.level === 'block' && !check.ok).length,
    warnings: checks.filter((check) => check.level === 'warn' && !check.ok).length,
  };
}
