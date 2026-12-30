/**
 * Hikâye (story) veri tipleri. Sunucu sözleşmesi `story_*` RPC'leridir;
 * alan adları oradaki jsonb anahtarlarıyla birebir eşleşir (camelCase'e
 * çevirme api.ts içinde yapılır).
 */

export type StoryMediaKind = 'photo' | 'video';

export type StoryStatus = 'visible' | 'under_review' | 'removed' | 'deleted';

export type StoryTextAlign = 'left' | 'center' | 'right';

/**
 * Medyanın üstüne basılan katman. `x`/`y` yüzde biriminden değil 0..1
 * biriminden gelir; böylece ekran boyutundan bağımsız olarak her cihazda
 * aynı yere oturur. Sunucu story_validate_overlays bu sınırı zorlar.
 */
export type StoryOverlay =
  | {
      t: 'text';
      text: string;
      x: number;
      y: number;
      s: number;
      c: string;
      bg: string | null;
      align: StoryTextAlign;
    }
  | { t: 'location'; label: string; lat: number | null; lng: number | null; x: number; y: number }
  | { t: 'link'; url: string; label: string; x: number; y: number }
  /**
   * Uygulamanın App Store / Google Play rozetleri tek bir çıkartma olarak.
   * Sunucu bu türü yalnızca yönetici hesabına kabul eder. `s` rozet satırının
   * medya kutusu genişliğine oranıdır (0.25..0.95), iki parmakla ölçeklenir.
   */
  | { t: 'store'; x: number; y: number; s: number }
  /**
   * "Ara" düğmesi: her kullanıcı ekleyebilir. Dakika/ücret hikâyede yazılmaz;
   * hikâye sahibinin profilindeki dakika başı coin (`profiles.price_per_minute`)
   * geçerlidir ve sunucu aramayı onun üzerinden faturalar. `s` düğme
   * genişliğinin medya kutusuna oranıdır (0.30..0.95). İzleyici düğmeye
   * dokununca hikâye sahibini arar.
   */
  | { t: 'call'; x: number; y: number; s: number };

export interface StoryMedia {
  id: string;
  kind: StoryMediaKind;
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  position: number;
  overlays: StoryOverlay[];
}

export interface Story {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  caption: string | null;
  status: StoryStatus;
  createdAt: string;
  expiresAt: string;
  countryCode: string | null;
  locationLabel: string | null;
  locationLat: number | null;
  locationLng: number | null;
  isOwner: boolean;
  likeCount: number;
  replyCount: number;
  viewCount: number;
  viewedByMe: boolean;
  likedByMe: boolean;
  media: StoryMedia[];
}

/** Şerit kartı: bir yazarın o anki tüm aktif hikâyelerinin özeti. */
export interface StoryTrayEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  storyCount: number;
  segmentCount: number;
  unreadCount: number;
  viewedByMe: boolean;
  latestStoryId: string | null;
  firstStoryId: string | null;
  previewThumbUrl: string | null;
  previewKind: StoryMediaKind | null;
  latestAt: string;
  totalMs: number;
}

export interface StoryViewer {
  userId: string;
  username: string;
  avatarUrl: string | null;
  viewedAt: string;
  viewCount: number;
}

export interface StoryReplier {
  userId: string;
  username: string;
  avatarUrl: string | null;
  body: string;
  conversationId: string | null;
  createdAt: string;
}

export interface StoryViewerCursor {
  lastViewedAt: string;
  viewerId: string;
}

export interface StoryViewerPage {
  items: StoryViewer[];
  nextCursor: StoryViewerCursor | null;
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

/** `story_client_settings` — sunucunun yüklemeye izin verdiği sınırlar. */
export interface StorySettings {
  enabled: boolean;
  maxSegments: number;
  imageMs: number;
  maxVideoSeconds: number;
  maxImageBytes: number;
  maxVideoBytes: number;
  dailyLimit: number;
  linkAllowed: boolean;
  locationAllowed: boolean;
  ttlHours: number;
}

/** `story_create`'a giden ham media öğesi (anahtarlar snake_case). */
export interface StoryMediaInput {
  kind: StoryMediaKind;
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  overlays: StoryOverlay[];
}

export interface StoryLocationInput {
  label: string;
  lat: number | null;
  lng: number | null;
}

export const STORY_SHARD_LIFETIME_MS = 120_000;
