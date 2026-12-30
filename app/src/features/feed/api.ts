import { trackAction } from '@/features/activity/tracker';
import type { TranslationKey } from '@/i18n';
import { supabase } from '@/services/supabase';
import { DataError, toDataError } from '@/services/dataErrors';
import {
  FEED_PAGE_SIZE,
  type FeedComment,
  type FeedContentType,
  type FeedCursor,
  type FeedMedia,
  type FeedMediaInput,
  type FeedMyReport,
  type FeedPage,
  type FeedPost,
  type FeedPostState,
  type FeedProfileTab,
  type FeedSettings,
  type FeedUserSummary,
} from './types';

interface RawMedia {
  id?: string;
  kind?: string;
  url?: string;
  thumb_url?: string | null;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
  position?: number | null;
}

interface RawMyReport {
  status?: string;
  reason?: string;
  created_at?: string;
  resolution?: string | null;
  resolved_at?: string | null;
}

interface RawPost {
  id?: string;
  user_id?: string;
  username?: string;
  avatar_url?: string | null;
  caption?: string | null;
  country_code?: string | null;
  status?: string;
  report_count?: number | null;
  created_at?: string;
  like_count?: number | null;
  comment_count?: number | null;
  view_count?: number | null;
  liked_by_me?: boolean | null;
  is_owner?: boolean | null;
  removal_reason?: string | null;
  my_report?: RawMyReport | null;
  star_rating_count?: number | null;
  star_average?: number | null;
  star_weighted?: number | null;
  star_my_rating?: number | null;
  media?: RawMedia[] | null;
}

interface RawComment {
  id?: string;
  user_id?: string;
  username?: string;
  avatar_url?: string | null;
  body?: string;
  parent_id?: string | null;
  is_owner?: boolean | null;
  can_delete?: boolean | null;
  edited_at?: string | null;
  like_count?: number | null;
  liked_by_me?: boolean | null;
  created_at?: string;
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  feed_disabled: 'feed.errors.disabled',
  media_required: 'feed.errors.mediaRequired',
  invalid_media: 'feed.errors.invalidMedia',
  invalid_media_mix: 'feed.errors.mix',
  too_many_media: 'feed.errors.tooMany',
  too_many_photos: 'feed.errors.tooMany',
  media_not_owned: 'feed.errors.invalidMedia',
  image_too_large: 'feed.errors.imageTooLarge',
  video_too_large: 'feed.errors.videoTooLarge',
  video_too_long: 'feed.errors.videoTooLong',
  video_duration_required: 'feed.errors.videoDuration',
  caption_too_long: 'feed.errors.captionTooLong',
  comment_too_long: 'feed.errors.commentTooLong',
  comment_empty: 'feed.errors.commentEmpty',
  post_not_found: 'feed.errors.notFound',
  comment_not_found: 'feed.errors.notFound',
  content_not_found: 'feed.errors.notFound',
  cannot_report_self: 'feed.errors.reportSelf',
  content_not_available: 'feed.errors.reportUnavailable',
  details_too_long: 'feed.errors.reportDetails',
  invalid_content_type: 'feed.errors.report',
  invalid_parent: 'feed.errors.invalidParent',
  forbidden: 'feed.errors.forbidden',
  posting_restricted: 'feed.errors.postingRestricted',
  post_daily_limit_reached: 'feed.errors.postDailyLimitReached',
  not_authenticated: 'errors.sessionRequired',
  rate_limited: 'feed.errors.rateLimited',
  target_not_found: 'friends.errors.notFound',
  target_inactive: 'friends.errors.notFound',
  cannot_friend_self: 'friends.errors.self',
  users_blocked: 'friends.errors.blocked',
  already_friends: 'friends.errors.alreadyFriends',
  request_not_found: 'friends.errors.notFound',
  request_not_allowed: 'friends.errors.notAllowed',
  invalid_target: 'friends.errors.notFound',
  invalid_country: 'feed.errors.load',
  invalid_state: 'feed.errors.state',
  invalid_tab: 'feed.errors.state',
  post_not_editable: 'feed.errors.notEditable',
  bulk_send_disabled: 'bulkMessage.errors.disabled',
  bulk_send_empty: 'bulkMessage.errors.empty',
  bulk_send_link_not_allowed: 'bulkMessage.errors.link',
  bulk_send_too_long: 'bulkMessage.errors.tooLong',
  bulk_send_not_eligible: 'bulkMessage.errors.notEligible',
  bulk_send_active: 'bulkMessage.errors.active',
  bulk_send_not_found: 'bulkMessage.errors.notFound',
  bulk_send_cooling_down: 'bulkMessage.errors.cooling',
  bulk_send_template_limit: 'bulkMessage.errors.templateLimit',
};

export function toFeedError(error: unknown, fallback: TranslationKey = 'errors.unknown'): DataError {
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

function mapMedia(raw: RawMedia, index: number): FeedMedia {
  return {
    id: asString(raw.id) || `m-${index}`,
    kind: raw.kind === 'video' ? 'video' : 'photo',
    url: asString(raw.url),
    thumbUrl: raw.thumb_url ?? null,
    width: raw.width ?? null,
    height: raw.height ?? null,
    durationMs: raw.duration_ms ?? null,
    position: raw.position ?? index,
  };
}

function mapMyReport(raw: RawMyReport | null | undefined): FeedMyReport | null {
  if (!raw) return null;
  const status = raw.status;
  if (status !== 'open' && status !== 'reviewing' && status !== 'resolved' && status !== 'dismissed') {
    return null;
  }
  return {
    status,
    reason: asString(raw.reason),
    createdAt: asString(raw.created_at),
    resolution: raw.resolution ?? null,
    resolvedAt: raw.resolved_at ?? null,
  };
}

export function mapFeedPost(raw: RawPost): FeedPost {
  return {
    id: asString(raw.id),
    userId: asString(raw.user_id),
    username: asString(raw.username),
    avatarUrl: raw.avatar_url ?? null,
    caption: raw.caption ?? null,
    countryCode:
      typeof raw.country_code === 'string' && /^[A-Z]{2}$/.test(raw.country_code)
        ? raw.country_code
        : null,
    status:
      raw.status === 'under_review' || raw.status === 'removed' || raw.status === 'deleted'
        ? raw.status
        : 'visible',
    reportCount: raw.report_count ?? 0,
    createdAt: asString(raw.created_at),
    likeCount: raw.like_count ?? 0,
    commentCount: raw.comment_count ?? 0,
    viewCount: raw.view_count ?? 0,
    likedByMe: Boolean(raw.liked_by_me),
    isOwner: Boolean(raw.is_owner),
    removalReason: raw.removal_reason ?? null,
    myReport: mapMyReport(raw.my_report),
    starRatingCount: raw.star_rating_count ?? 0,
    starAverage: raw.star_average ?? null,
    starWeighted: raw.star_weighted ?? null,
    starMyRating: raw.star_my_rating ?? null,
    media: Array.isArray(raw.media) ? raw.media.map(mapMedia).filter((m) => m.url.length > 0) : [],
  };
}

function mapComment(raw: RawComment): FeedComment {
  return {
    id: asString(raw.id),
    userId: asString(raw.user_id),
    username: asString(raw.username),
    avatarUrl: raw.avatar_url ?? null,
    body: asString(raw.body),
    parentId: raw.parent_id ?? null,
    isOwner: Boolean(raw.is_owner),
    canDelete: raw.can_delete === undefined || raw.can_delete === null ? Boolean(raw.is_owner) : Boolean(raw.can_delete),
    editedAt: raw.edited_at ?? null,
    likeCount: raw.like_count ?? 0,
    likedByMe: Boolean(raw.liked_by_me),
    createdAt: asString(raw.created_at),
  };
}

function mapFeedPage(data: unknown): FeedPage {
  const payload = (data ?? {}) as {
    items?: RawPost[];
    next_cursor?: { created_at?: string; id?: string } | null;
  };
  const next = payload.next_cursor;
  return {
    items: Array.isArray(payload.items) ? payload.items.map(mapFeedPost) : [],
    nextCursor: next?.created_at && next?.id ? { createdAt: next.created_at, id: next.id } : null,
  };
}

export async function fetchFeedPage(
  cursor: FeedCursor | null = null,
  userId: string | null = null,
  limit = FEED_PAGE_SIZE
): Promise<FeedPage> {
  const { data, error } = await supabase.rpc('feed_list', {
    p_cursor: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: limit,
    p_user_id: userId,
  });
  if (error) throw toFeedError(error, 'feed.errors.load');
  return mapFeedPage(data);
}

/** Ülke galerisi akışı; beğeni/yorum/izlenme mevcut feed RPC'lerini kullanır. */
export async function fetchCountryFeedPage(
  countryCode: string,
  cursor: FeedCursor | null = null,
  limit = FEED_PAGE_SIZE
): Promise<FeedPage> {
  const { data, error } = await supabase.rpc('feed_country_list', {
    p_country_code: countryCode.toUpperCase(),
    p_cursor: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: limit,
  });
  if (error) throw toFeedError(error, 'feed.errors.load');
  return mapFeedPage(data);
}

export interface CountryNewPostActivity {
  total: number;
  counts: Record<string, number>;
}

/** Genel ve ülke bazlı yeni gönderi sayıları; tek RPC ile döner. */
export async function fetchCountryNewPostActivity(input: {
  globalSinceIso: string;
  countryBaseIso: string;
  overrides: Record<string, string>;
}): Promise<CountryNewPostActivity> {
  const { data, error } = await supabase.rpc('feed_country_activity', {
    p_global_since: input.globalSinceIso,
    p_country_base: input.countryBaseIso,
    p_overrides: input.overrides,
  });
  if (error) throw toFeedError(error, 'feed.errors.load');
  const raw = (data ?? {}) as { global_count?: unknown; counts?: unknown };
  const totalRaw = Number(raw.global_count ?? 0);
  const counts: Record<string, number> = {};
  if (raw.counts && typeof raw.counts === 'object') {
    for (const [code, value] of Object.entries(raw.counts as Record<string, unknown>)) {
      const count = Number(value);
      if (/^[A-Z]{2}$/.test(code) && Number.isFinite(count) && count > 0) {
        counts[code] = Math.floor(count);
      }
    }
  }
  return {
    total: Number.isFinite(totalRaw) && totalRaw > 0 ? Math.floor(totalRaw) : 0,
    counts,
  };
}

/**
 * Akış ayarları yönetici tarafından belirlenen küresel bir yapılandırmadır;
 * kısa süreli bellekte tutulur, aynı karede birden fazla ekran istese de tek
 * istek atılır. Böylece profil/akış ekranları bu RPC'yi beklemez.
 */
const FEED_SETTINGS_TTL_MS = 60_000;
let feedSettingsCache: { value: FeedSettings; loadedAt: number } | null = null;
let feedSettingsInflight: Promise<FeedSettings> | null = null;

async function requestFeedSettings(): Promise<FeedSettings> {
  const { data, error } = await supabase.rpc('get_feed_settings');
  if (error) throw toFeedError(error, 'feed.errors.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    enabled: raw.enabled !== false,
    maxPhotos: Number(raw.max_photos ?? 10),
    maxImageBytes: Number(raw.max_image_bytes ?? 5 * 1024 * 1024),
    maxVideoBytes: Number(raw.max_video_bytes ?? 50 * 1024 * 1024),
    maxVideoSeconds: Number(raw.max_video_seconds ?? 180),
    maxCaptionLength: Number(raw.max_caption_length ?? 2200),
    maxCommentLength: Number(raw.max_comment_length ?? 1000),
    previewSeconds: Number(raw.preview_seconds ?? 3),
    restrictedContent: raw.restricted_content === true,
  };
}

export async function fetchFeedSettings(options?: { force?: boolean }): Promise<FeedSettings> {
  const cached = feedSettingsCache;
  if (!options?.force && cached && Date.now() - cached.loadedAt < FEED_SETTINGS_TTL_MS) {
    return cached.value;
  }
  if (!options?.force && feedSettingsInflight) return feedSettingsInflight;
  const request = requestFeedSettings()
    .then((value) => {
      feedSettingsCache = { value, loadedAt: Date.now() };
      return value;
    })
    .finally(() => {
      if (feedSettingsInflight === request) feedSettingsInflight = null;
    });
  feedSettingsInflight = request;
  return request;
}

export async function fetchFeedUserSummary(userId: string): Promise<FeedUserSummary> {
  const { data, error } = await supabase.rpc('feed_user_summary', { p_user_id: userId });
  if (error) throw toFeedError(error, 'feed.errors.load');
  const raw = (data ?? {}) as {
    post_count?: number;
    hidden_count?: number;
    archived_count?: number;
  };
  return {
    postCount: raw.post_count ?? 0,
    hiddenCount: raw.hidden_count ?? 0,
    archivedCount: raw.archived_count ?? 0,
  };
}

/** Sahibin gizlenen veya arşivlenen gönderileri; sayfalama diğer akışlarla aynıdır. */
export async function fetchFeedProfileTabList(
  tab: FeedProfileTab,
  cursor: FeedCursor | null = null,
  limit = FEED_PAGE_SIZE
): Promise<FeedPage> {
  const { data, error } = await supabase.rpc('feed_profile_tab_list', {
    p_tab: tab,
    p_cursor: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: limit,
  });
  if (error) throw toFeedError(error, 'feed.errors.load');
  return mapFeedPage(data);
}

/** Gönderiyi profilde gizle/arşivle veya yeniden görünür yap. */
export async function setFeedPostState(
  postId: string,
  state: FeedPostState
): Promise<FeedPostState> {
  const { data, error } = await supabase.rpc('feed_set_post_state', {
    p_post_id: postId,
    p_state: state,
  });
  if (error) throw toFeedError(error, 'feed.errors.state');
  const raw = (data ?? {}) as { state?: string };
  return raw.state === 'hidden' || raw.state === 'archived' ? raw.state : 'visible';
}

export async function fetchFeedPost(postId: string): Promise<FeedPost> {
  const { data, error } = await supabase.rpc('feed_post_get', { p_post_id: postId });
  if (error) throw toFeedError(error, 'feed.errors.notFound');
  return mapFeedPost((data ?? {}) as RawPost);
}

/** Gönderi açıldığında görüntülenmeyi kaydeder; sahibi ve tekrarlar sunucuda elenir. */
export async function recordFeedView(postId: string): Promise<number> {
  const { data, error } = await supabase.rpc('feed_record_view', { p_post_id: postId });
  if (error) throw toFeedError(error, 'feed.errors.load');
  const raw = (data ?? {}) as { view_count?: number };
  return raw.view_count ?? 0;
}

/** Cihazdan gelen süre/boyut değerleri ondalıklı olabilir; RPC integer cast'i bunlarda patlar. */
function roundInt(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
}

export async function createFeedPost(
  caption: string,
  media: FeedMediaInput[],
  countryCode: string | null = null
): Promise<{ id: string; status: FeedPost['status'] }> {
  const payload = media.map((item) => ({
    kind: item.kind,
    url: item.url,
    thumb_url: item.thumbUrl,
    width: roundInt(item.width),
    height: roundInt(item.height),
    duration_ms: roundInt(item.durationMs),
    size_bytes: roundInt(item.sizeBytes),
  }));
  const { data, error } = await supabase.rpc('feed_create_post', {
    p_caption: caption.trim() ? caption.trim() : null,
    p_media: payload,
    p_country_code: countryCode ? countryCode.toUpperCase() : null,
  });
  if (error) throw toFeedError(error, 'feed.errors.publish');
  const raw = (data ?? {}) as { id?: string; status?: string };
  if (!raw.id) throw new DataError('feed.errors.publish');
  trackAction('post_created', {
    mediaCount: payload.length,
    kind: media[0]?.kind ?? null,
    hasCaption: caption.trim().length > 0,
  });
  return { id: raw.id, status: raw.status === 'under_review' ? 'under_review' : 'visible' };
}

export async function deleteFeedPost(postId: string): Promise<void> {
  const { error } = await supabase.rpc('feed_delete_post', { p_post_id: postId });
  if (error) throw toFeedError(error, 'feed.errors.delete');
}

export async function editFeedCaption(postId: string, caption: string): Promise<void> {
  const { error } = await supabase.rpc('feed_edit_caption', { p_post_id: postId, p_caption: caption });
  if (error) throw toFeedError(error, 'feed.errors.edit');
}

export async function setFeedLike(postId: string, like: boolean): Promise<{ likeCount: number; liked: boolean }> {
  const { data, error } = await supabase.rpc('feed_like', { p_post_id: postId, p_like: like });
  if (error) throw toFeedError(error, 'feed.errors.like');
  const raw = (data ?? {}) as { like_count?: number; liked?: boolean };
  return { likeCount: raw.like_count ?? 0, liked: raw.liked ?? like };
}

export async function fetchFeedComments(postId: string): Promise<FeedComment[]> {
  const { data, error } = await supabase.rpc('feed_list_comments', { p_post_id: postId });
  if (error) throw toFeedError(error, 'feed.errors.load');
  const raw = (data ?? {}) as { items?: RawComment[] };
  return Array.isArray(raw.items) ? raw.items.map(mapComment) : [];
}

export async function addFeedComment(
  postId: string,
  body: string,
  parentId: string | null = null,
  clientKey: string | null = null
): Promise<{ id: string; commentCount: number; duplicate: boolean }> {
  const { data, error } = await supabase.rpc('feed_add_comment', {
    p_post_id: postId,
    p_body: body,
    p_parent_id: parentId,
    p_client_key: clientKey,
  });
  if (error) throw toFeedError(error, 'feed.errors.comment');
  const raw = (data ?? {}) as { id?: string; comment_count?: number; duplicate?: boolean };
  if (!raw.id) throw new DataError('feed.errors.comment');
  return { id: raw.id, commentCount: raw.comment_count ?? 0, duplicate: Boolean(raw.duplicate) };
}

export async function deleteFeedComment(commentId: string): Promise<void> {
  const { error } = await supabase.rpc('feed_delete_comment', { p_comment_id: commentId });
  if (error) throw toFeedError(error, 'feed.errors.delete');
}

export async function editFeedComment(
  commentId: string,
  body: string
): Promise<{ body: string; editedAt: string | null }> {
  const { data, error } = await supabase.rpc('feed_edit_comment', {
    p_comment_id: commentId,
    p_body: body,
  });
  if (error) throw toFeedError(error, 'feed.errors.commentEdit');
  const raw = (data ?? {}) as { body?: string; edited_at?: string | null };
  return {
    body: typeof raw.body === 'string' && raw.body.length > 0 ? raw.body : body.trim(),
    editedAt: raw.edited_at ?? new Date().toISOString(),
  };
}

export async function setFeedCommentLike(
  commentId: string,
  like: boolean
): Promise<{ likeCount: number; liked: boolean }> {
  const { data, error } = await supabase.rpc('feed_like_comment', {
    p_comment_id: commentId,
    p_like: like,
  });
  if (error) throw toFeedError(error, 'feed.errors.like');
  const raw = (data ?? {}) as { like_count?: number; liked?: boolean };
  return { likeCount: raw.like_count ?? 0, liked: raw.liked ?? like };
}

export async function reportFeedContent(
  contentType: FeedContentType,
  contentId: string,
  reason: string,
  details: string | null = null
): Promise<void> {
  const { error } = await supabase.rpc('report_feed_content', {
    p_content_type: contentType,
    p_content_id: contentId,
    p_reason: reason,
    p_details: details?.trim() ? details.trim() : null,
  });
  if (error) throw toFeedError(error, 'feed.errors.report');
}

/** Kullan�c�n�n ke�fet listesi kart� i�in se�ti�i medya kimli�i; yoksa null. */
export async function fetchMyDiscoverCover(): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('get_my_discover_cover');
    if (error) return null;
    return typeof data === 'string' && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

/** Ke�fet kart� i�in g�nderi foto�raf� se�er; null se�imi kald�r�r (profil foto�raf� g�r�n�r). */
export async function setDiscoverCover(mediaId: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_discover_cover', { p_media_id: mediaId });
  if (error) throw toFeedError(error, 'feed.discoverCoverError');
}
