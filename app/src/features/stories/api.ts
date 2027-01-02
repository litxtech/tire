import { supabase } from '@/services/supabase';
import { DataError, toDataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import {
  STORY_SHARD_LIFETIME_MS,
  type Story,
  type StoryLocationInput,
  type StoryMedia,
  type StoryMediaInput,
  type StoryMediaKind,
  type StoryOverlay,
  type StoryReplier,
  type StorySettings,
  type StoryStatus,
  type StoryTextAlign,
  type StoryTrayEntry,
  type StoryViewer,
  type StoryViewerCursor,
  type StoryViewerPage,
} from './types';
import {
  CALL_DEFAULT_SCALE,
  DEFAULT_TEXT_SIZE,
  STORE_DEFAULT_SCALE,
  clampCallScale,
  clampStoreScale,
  clampTextSize,
} from './overlays';

/** Sunucu hata tokenlarını çeviri anahtarına çevirir (feed/api.ts deseni). */
const ERROR_KEYS: Record<string, TranslationKey> = {
  story_disabled: 'story.errors.disabled',
  story_not_found: 'story.errors.notFound',
  content_not_found: 'story.errors.notFound',
  story_daily_limit_reached: 'story.errors.dailyLimit',
  media_required: 'story.errors.mediaRequired',
  invalid_media: 'story.errors.invalidMedia',
  media_not_owned: 'story.errors.invalidMedia',
  too_many_media: 'story.errors.tooManySegments',
  too_many_overlays: 'story.errors.tooManyOverlays',
  invalid_overlays: 'story.errors.invalidOverlays',
  store_forbidden: 'story.errors.storeForbidden',
  invalid_link: 'story.errors.invalidLink',
  link_disabled: 'story.errors.linkDisabled',
  location_disabled: 'story.errors.locationDisabled',
  invalid_location: 'story.errors.invalidLocation',
  image_too_large: 'story.errors.imageTooLarge',
  video_too_large: 'story.errors.videoTooLarge',
  video_too_long: 'story.errors.videoTooLong',
  video_duration_required: 'story.errors.videoDuration',
  caption_too_long: 'story.errors.captionTooLong',
  reply_empty: 'story.errors.replyEmpty',
  reply_too_long: 'story.errors.replyTooLong',
  cannot_reply_self: 'story.errors.replySelf',
  cannot_report_self: 'story.errors.reportSelf',
  details_too_long: 'story.errors.reportDetails',
  invalid_country: 'story.errors.load',
  invalid_cursor: 'story.errors.load',
  invalid_status: 'story.errors.load',
  invalid_patch: 'story.errors.load',
  invalid_user: 'story.errors.load',
  forbidden: 'story.errors.forbidden',
  not_authenticated: 'errors.sessionRequired',
  rate_limited: 'story.errors.rateLimited',
  reservations_disabled: 'story.errors.reservationsDisabled',
  reservation_disabled: 'story.errors.reservationsDisabled',
  story_not_available: 'story.errors.load',
  invalid_price: 'story.errors.priceRange',
  call_price_missing: 'story.errors.callPriceMissing',
  reservation_in_use: 'story.errors.reservationInUse',
  reservation_not_found: 'story.errors.reservationNotFound',
  idempotency_conflict: 'story.errors.rateLimited',
  slot_taken: 'story.errors.slotTaken',
  reservation_open: 'story.errors.openExists',
  too_many_open: 'story.errors.tooManyOpen',
  ambiguous_time: 'story.errors.invalidTime',
  invalid_time: 'story.errors.invalidTime',
  author_unavailable: 'story.errors.authorUnavailable',
  insufficient_balance: 'story.errors.balanceShort',
  self_reservation: 'story.errors.selfReservation',
};

export function toStoryError(error: unknown, fallback: TranslationKey = 'errors.unknown'): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string } | undefined;
  const message = (raw?.message ?? '').toLowerCase();
  for (const [needle, key] of Object.entries(ERROR_KEYS)) {
    if (message.includes(needle)) return new DataError(key, raw?.code, error);
  }
  return toDataError(error, fallback);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asInt(value: unknown, fallback = 0): number {
  const parsed = asNumber(value);
  return parsed === null ? fallback : Math.trunc(parsed);
}

function clampUnit(value: unknown, fallback: number): number {
  const parsed = asNumber(value);
  if (parsed === null) return fallback;
  return Math.min(1, Math.max(0, parsed));
}

function mapKind(value: unknown): StoryMediaKind {
  return value === 'video' ? 'video' : 'photo';
}

/**
 * Katmanları okurken tanınmayan tür atılır, sayılar 0..1'e sıkıştırılır.
 * Sunucu zaten doğruluyor; bu katman yalnızca eski/bozuk satırların
 * izleme ekranını çökertmemesi için.
 */
export function mapOverlays(value: unknown): StoryOverlay[] {
  if (!Array.isArray(value)) return [];
  const out: StoryOverlay[] = [];
  for (const raw of value as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object') continue;
    const x = clampUnit(raw.x, 0.5);
    const y = clampUnit(raw.y, 0.5);
    const t = raw.t;
    if (t === 'text') {
      const align: StoryTextAlign =
        raw.align === 'left' || raw.align === 'right' ? (raw.align as StoryTextAlign) : 'center';
      out.push({
        t: 'text',
        text: asString(raw.text),
        x,
        y,
        s: clampTextSize(asNumber(raw.s) ?? DEFAULT_TEXT_SIZE),
        c: asString(raw.c) || '#FFFFFF',
        bg: typeof raw.bg === 'string' && raw.bg ? raw.bg : null,
        align,
      });
    } else if (t === 'location') {
      out.push({
        t: 'location',
        label: asString(raw.label),
        lat: asNumber(raw.lat),
        lng: asNumber(raw.lng),
        x,
        y,
      });
    } else if (t === 'link') {
      out.push({
        t: 'link',
        url: asString(raw.url),
        label: asString(raw.label),
        x,
        y,
      });
    } else if (t === 'store') {
      // Ölçek sunucuda da kırpılır; istemci eski/bozuk satırda aynı sınırı uygular.
      out.push({
        t: 'store',
        x,
        y,
        s: clampStoreScale(asNumber(raw.s) ?? STORE_DEFAULT_SCALE),
      });
    } else if (t === 'call') {
      // Eski satırlardaki dakika etiketi (`m`) bilerek yok sayılır: ücret
      // hikâyede değil, yazarın profilindeki dakika başı coinden gelir.
      out.push({
        t: 'call',
        x,
        y,
        s: clampCallScale(asNumber(raw.s) ?? CALL_DEFAULT_SCALE),
      });
    }
  }
  return out;
}

function mapMedia(raw: Record<string, unknown>, index: number): StoryMedia {
  return {
    id: asString(raw.id) || `s-${index}`,
    kind: mapKind(raw.kind),
    url: asString(raw.url),
    thumbUrl: typeof raw.thumb_url === 'string' && raw.thumb_url ? raw.thumb_url : null,
    width: asNumber(raw.width),
    height: asNumber(raw.height),
    durationMs: asNumber(raw.duration_ms),
    position: asNumber(raw.position) ?? index,
    overlays: mapOverlays(raw.overlays),
  };
}

const STORY_STATUSES: StoryStatus[] = ['visible', 'under_review', 'removed', 'deleted'];

function mapStatus(value: unknown): StoryStatus {
  return STORY_STATUSES.includes(value as StoryStatus) ? (value as StoryStatus) : 'visible';
}

export function mapStory(raw: unknown): Story | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const id = asString(value.id);
  if (!id) return null;
  return {
    id,
    userId: asString(value.user_id),
    username: asString(value.username),
    avatarUrl: typeof value.avatar_url === 'string' && value.avatar_url ? value.avatar_url : null,
    caption: typeof value.caption === 'string' && value.caption ? value.caption : null,
    status: mapStatus(value.status),
    createdAt: asString(value.created_at),
    expiresAt: asString(value.expires_at),
    countryCode:
      typeof value.country_code === 'string' && /^[A-Z]{2}$/.test(value.country_code)
        ? value.country_code
        : null,
    locationLabel:
      typeof value.location_label === 'string' && value.location_label
        ? value.location_label
        : null,
    locationLat: asNumber(value.location_lat),
    locationLng: asNumber(value.location_lng),
    isOwner: Boolean(value.is_owner),
    likeCount: asInt(value.like_count),
    replyCount: asInt(value.reply_count),
    viewCount: asInt(value.view_count),
    viewedByMe: Boolean(value.viewed_by_me),
    likedByMe: Boolean(value.liked_by_me),
    media: Array.isArray(value.media)
      ? (value.media as Record<string, unknown>[]).map(mapMedia).filter((m) => m.url.length > 0)
      : [],
  };
}

function mapTrayEntry(raw: Record<string, unknown>): StoryTrayEntry | null {
  const userId = asString(raw.user_id);
  if (!userId) return null;
  return {
    userId,
    username: asString(raw.username),
    avatarUrl: typeof raw.avatar_url === 'string' && raw.avatar_url ? raw.avatar_url : null,
    storyCount: asInt(raw.story_count),
    segmentCount: asInt(raw.segment_count),
    unreadCount: asInt(raw.unread_count),
    viewedByMe: Boolean(raw.viewed_by_me),
    latestStoryId: typeof raw.latest_story_id === 'string' ? raw.latest_story_id : null,
    firstStoryId: typeof raw.first_story_id === 'string' ? raw.first_story_id : null,
    previewThumbUrl: typeof raw.preview_thumb_url === 'string' && raw.preview_thumb_url ? raw.preview_thumb_url : null,
    previewKind: raw.preview_kind === 'video' || raw.preview_kind === 'photo' ? mapKind(raw.preview_kind) : null,
    latestAt: asString(raw.latest_at),
    totalMs: asNumber(raw.total_ms) ?? 0,
  };
}

function mapViewer(raw: Record<string, unknown>): StoryViewer | null {
  const userId = asString(raw.user_id);
  if (!userId) return null;
  return {
    userId,
    username: asString(raw.username),
    avatarUrl: typeof raw.avatar_url === 'string' && raw.avatar_url ? raw.avatar_url : null,
    viewedAt: asString(raw.viewed_at),
    viewCount: asInt(raw.view_count, 1),
  };
}

function mapReplier(raw: Record<string, unknown>): StoryReplier | null {
  const userId = asString(raw.user_id);
  if (!userId) return null;
  return {
    userId,
    username: asString(raw.username),
    avatarUrl: typeof raw.avatar_url === 'string' && raw.avatar_url ? raw.avatar_url : null,
    body: asString(raw.body),
    conversationId: typeof raw.conversation_id === 'string' ? raw.conversation_id : null,
    createdAt: asString(raw.created_at),
  };
}

// ---------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------

/** Şerit: `{ enabled, items }`. Kapalıysa ekranda hiç yer kaplamaz. */
export async function fetchStoryTray(): Promise<{ enabled: boolean; items: StoryTrayEntry[] }> {
  const { data, error } = await supabase.rpc('story_tray');
  if (error) throw toStoryError(error, 'story.errors.load');
  const payload = (data ?? {}) as { enabled?: unknown; items?: unknown };
  const rows = Array.isArray(payload.items) ? (payload.items as Record<string, unknown>[]) : [];
  return {
    enabled: payload.enabled !== false,
    items: rows.map(mapTrayEntry).filter((entry): entry is StoryTrayEntry => entry !== null),
  };
}

/** Bir yazarın aktif hikâyeleri, eskiden yeniye (izleme kuyruğu). */
export async function fetchAuthorStories(userId: string): Promise<Story[]> {
  const { data, error } = await supabase.rpc('story_list_for_user', { p_user_id: userId });
  if (error) throw toStoryError(error, 'story.errors.load');
  const rows = Array.isArray((data as { items?: unknown })?.items)
    ? ((data as { items: unknown[] }).items as unknown[])
    : [];
  return rows.map(mapStory).filter((story): story is Story => story !== null);
}

export async function fetchStory(storyId: string): Promise<Story> {
  const { data, error } = await supabase.rpc('story_get', { p_story_id: storyId });
  if (error) throw toStoryError(error, 'story.errors.load');
  const story = mapStory(data);
  if (!story) throw new DataError('story.errors.notFound');
  return story;
}

/** İzleyenler — yalnızca sahip görür. Sayfalı. */
export async function fetchStoryViewers(
  storyId: string,
  cursor: StoryViewerCursor | null = null,
  limit = 30
): Promise<StoryViewerPage> {
  const { data, error } = await supabase.rpc('story_viewers', {
    p_story_id: storyId,
    p_cursor: cursor?.lastViewedAt ?? null,
    p_cursor_id: cursor?.viewerId ?? null,
    p_limit: limit,
  });
  if (error) throw toStoryError(error, 'story.errors.load');
  const payload = (data ?? {}) as { items?: unknown; next_cursor?: Record<string, unknown> | null };
  const rows = Array.isArray(payload.items) ? (payload.items as Record<string, unknown>[]) : [];
  const next = payload.next_cursor;
  return {
    items: rows.map(mapViewer).filter((v): v is StoryViewer => v !== null),
    nextCursor:
      next && typeof next.last_viewed_at === 'string' && typeof next.viewer_id === 'string'
        ? { lastViewedAt: next.last_viewed_at, viewerId: next.viewer_id }
        : null,
  };
}

/** Yanıt verenler — yalnızca sahip. */
export async function fetchStoryRepliers(storyId: string, limit = 30): Promise<StoryReplier[]> {
  const { data, error } = await supabase.rpc('story_repliers', { p_story_id: storyId, p_limit: limit });
  if (error) throw toStoryError(error, 'story.errors.load');
  const rows = Array.isArray((data as { items?: unknown })?.items)
    ? ((data as { items: unknown[] }).items as Record<string, unknown>[])
    : [];
  return rows.map(mapReplier).filter((r): r is StoryReplier => r !== null);
}

const SETTINGS_TTL_MS = 60_000;
let settingsCache: { value: StorySettings; loadedAt: number } | null = null;
let settingsInflight: Promise<StorySettings> | null = null;

async function requestSettings(): Promise<StorySettings> {
  const { data, error } = await supabase.rpc('story_client_settings');
  if (error) throw toStoryError(error, 'story.errors.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    enabled: raw.enabled !== false,
    maxSegments: Math.max(1, asInt(raw.max_segments, 20)),
    imageMs: Math.max(1000, asInt(raw.image_ms, STORY_SHARD_LIFETIME_MS)),
    maxVideoSeconds: Math.max(1, asInt(raw.max_video_seconds, 180)),
    maxImageBytes: Math.max(1, asInt(raw.max_image_bytes, 8 * 1024 * 1024)),
    maxVideoBytes: Math.max(1, asInt(raw.max_video_bytes, 40 * 1024 * 1024)),
    dailyLimit: Math.max(0, asInt(raw.daily_limit, 20)),
    linkAllowed: raw.link_allowed !== false,
    locationAllowed: raw.location_allowed !== false,
    ttlHours: Math.max(1, asInt(raw.ttl_hours, 24)),
  };
}

/**
 * Ayarlar yöneticinin küresel yapılandırmasıdır; aynı karede birden fazla
 * ekran istese tek istek atılır (feed ayarlarıyla aynı kısayol).
 */
export async function fetchStorySettings(options?: { force?: boolean }): Promise<StorySettings> {
  const cached = settingsCache;
  if (!options?.force && cached && Date.now() - cached.loadedAt < SETTINGS_TTL_MS) return cached.value;
  if (!options?.force && settingsInflight) return settingsInflight;
  const request = requestSettings()
    .then((value) => {
      settingsCache = { value, loadedAt: Date.now() };
      return value;
    })
    .finally(() => {
      if (settingsInflight === request) settingsInflight = null;
    });
  settingsInflight = request;
  return request;
}

// ---------------------------------------------------------------------------
// Yazma
// ---------------------------------------------------------------------------

function mediaPayload(input: StoryMediaInput): Record<string, unknown> {
  return {
    kind: input.kind,
    url: input.url,
    thumb_url: input.thumbUrl ?? '',
    width: input.width,
    height: input.height,
    duration_ms: input.durationMs,
    size_bytes: input.sizeBytes,
    overlays: input.overlays.map((overlay) => ({ ...overlay })),
  };
}

export async function createStory(input: {
  media: StoryMediaInput[];
  caption?: string | null;
  countryCode?: string | null;
  location?: StoryLocationInput | null;
}): Promise<{ id: string; status: StoryStatus; expiresAt: string }> {
  const { data, error } = await supabase.rpc('story_create', {
    p_media: input.media.map(mediaPayload),
    p_caption: input.caption ?? null,
    p_country_code: input.countryCode ?? null,
    p_location: input.location ?? null,
  });
  if (error) throw toStoryError(error, 'story.errors.create');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    id: asString(raw.id),
    status: mapStatus(raw.status),
    expiresAt: asString(raw.expires_at),
  };
}

/**
 * İzlenen parçaları tek istekte yazar. Boş dizi gönderilmez; böylece
 * kaydırarak geçen kullanıcı için fazladan bir tur olmaz.
 */
export async function recordStoryViews(storyIds: string[]): Promise<number> {
  const ids = storyIds.filter((id) => typeof id === 'string' && id.length > 0);
  if (ids.length === 0) return 0;
  const { data, error } = await supabase.rpc('story_record_views', { p_story_ids: ids });
  if (error) throw toStoryError(error, 'story.errors.load');
  return asInt((data as { written?: unknown })?.written);
}

export async function setStoryLike(
  storyId: string,
  like: boolean
): Promise<{ likeCount: number; likedByMe: boolean }> {
  const { data, error } = await supabase.rpc('story_like', { p_story_id: storyId, p_like: like });
  if (error) throw toStoryError(error, 'story.errors.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return { likeCount: asInt(raw.like_count), likedByMe: raw.liked_by_me !== false };
}

export interface StoryReplyResult {
  id: string;
  conversationId: string | null;
  createdAt: string;
}

/** Yanıt doğrudan DM'e düşer; dönüşte sohbet oturumunun kimliği vardır. */
export async function replyToStory(storyId: string, body: string): Promise<StoryReplyResult> {
  const { data, error } = await supabase.rpc('story_reply', { p_story_id: storyId, p_body: body });
  if (error) throw toStoryError(error, 'story.errors.reply');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    id: asString(raw.id),
    conversationId: typeof raw.conversation_id === 'string' ? raw.conversation_id : null,
    createdAt: asString(raw.created_at),
  };
}

export async function deleteStory(storyId: string): Promise<void> {
  const { error } = await supabase.rpc('story_delete', { p_story_id: storyId });
  if (error) throw toStoryError(error, 'story.errors.delete');
}

export async function reportStory(
  storyId: string,
  reason: string,
  details?: string | null
): Promise<'open' | 'duplicate'> {
  const { data, error } = await supabase.rpc('story_report', {
    p_story_id: storyId,
    p_reason: reason,
    p_details: details ?? null,
  });
  if (error) throw toStoryError(error, 'story.errors.report');
  return asString((data as { status?: unknown })?.status) === 'duplicate' ? 'duplicate' : 'open';
}

/** Sunucudaki sayaçla aynı davranış için yerel sayıları yeniden yazar. */
export function storyMediaLifetimeMs(story: Story, imageMs: number): number {
  return story.media.reduce(
    (sum, media) => sum + (media.kind === 'video' ? media.durationMs ?? imageMs : imageMs),
    0
  );
}

export function storyFirstThumb(story: Story): string | null {
  return story.media[0]?.thumbUrl ?? story.media[0]?.url ?? null;
}
