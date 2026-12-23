import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

export const CARD_MEDIA_LIMIT = 30;

export type CardMediaSource = 'avatar' | 'feed' | 'upload';

export interface CardMediaItem {
  id: string;
  kind: 'photo' | 'video';
  source: CardMediaSource;
  feedMediaId: string | null;
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

export interface CardMediaState {
  customized: boolean;
  items: CardMediaItem[];
}

interface RawCardMedia {
  id?: unknown;
  kind?: unknown;
  source?: unknown;
  feed_media_id?: unknown;
  url?: unknown;
  thumb_url?: unknown;
  width?: unknown;
  height?: unknown;
  duration_ms?: unknown;
}

const ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  profile_not_found: 'profile.cardMediaError',
  media_not_found: 'profile.cardMediaError',
  invalid_order: 'profile.cardMediaError',
  invalid_media: 'feed.errors.invalidMedia',
  media_not_owned: 'feed.errors.invalidMedia',
  too_many_media: 'feed.errors.tooMany',
  image_too_large: 'feed.errors.imageTooLarge',
  video_too_large: 'feed.errors.videoTooLarge',
  video_too_long: 'feed.errors.videoTooLong',
  video_duration_required: 'feed.errors.videoDuration',
  account_not_active: 'feed.errors.forbidden',
  forbidden: 'feed.errors.forbidden',
};

export function toCardMediaError(
  error: unknown,
  fallback: TranslationKey = 'profile.cardMediaError'
): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string } | undefined;
  const message = (raw?.message ?? '').toLowerCase();
  for (const [needle, key] of Object.entries(ERROR_KEYS)) {
    if (message.includes(needle)) return new DataError(key, raw?.code, error);
  }
  return new DataError(fallback, raw?.code, error);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asPositiveNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 ? number : null;
}

function mapCardMedia(raw: RawCardMedia): CardMediaItem | null {
  const id = asString(raw.id);
  const url = asString(raw.url).trim();
  if (!id || !url) return null;
  const source: CardMediaSource =
    raw.source === 'avatar' || raw.source === 'feed' ? raw.source : 'upload';
  const feedMediaId = asString(raw.feed_media_id) || null;
  const thumbUrl = asString(raw.thumb_url).trim() || null;
  return {
    id,
    kind: raw.kind === 'video' ? 'video' : 'photo',
    source,
    feedMediaId,
    url,
    thumbUrl,
    width: asPositiveNumber(raw.width),
    height: asPositiveNumber(raw.height),
    durationMs: asPositiveNumber(raw.duration_ms),
  };
}

function mapCardMediaState(data: unknown): CardMediaState {
  const payload = (data ?? {}) as { customized?: unknown; items?: unknown };
  const items = Array.isArray(payload.items)
    ? payload.items
        .map((entry) => mapCardMedia((entry ?? {}) as RawCardMedia))
        .filter((entry): entry is CardMediaItem => entry !== null)
    : [];
  return { customized: Boolean(payload.customized), items };
}

function mapSingleItem(data: unknown): CardMediaItem {
  const item = mapCardMedia((data ?? {}) as RawCardMedia);
  if (!item) throw new DataError('profile.cardMediaError');
  return item;
}

/** Bir kullanıcının özel kart medyasını getirir; özel değilse customized=false döner. */
export async function fetchProfileCardMedia(userId?: string | null): Promise<CardMediaState> {
  const { data, error } = await supabase.rpc('get_profile_card_media', {
    p_user_id: userId ?? null,
  });
  if (error) throw toCardMediaError(error);
  return mapCardMediaState(data);
}

/** Kartı düzenlemeye açar; özel değilse mevcut otomatik slaytları sunucuda karta kopyalar. */
export async function ensureProfileCardMedia(): Promise<CardMediaState> {
  const { data, error } = await supabase.rpc('profile_card_media_ensure');
  if (error) throw toCardMediaError(error);
  return mapCardMediaState(data);
}

export interface AddCardMediaInput {
  kind: 'photo' | 'video';
  url: string;
  thumbUrl?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  sizeBytes?: number | null;
  placeFirst?: boolean;
}

/** RPC tamsayı parametreleri: ondalıklı değerler (örn. iOS video süresi) 400 verir. */
function toIntParam(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value);
}

export async function addProfileCardMedia(input: AddCardMediaInput): Promise<CardMediaItem> {
  const { data, error } = await supabase.rpc('profile_card_media_add', {
    p_kind: input.kind,
    p_url: input.url,
    p_thumb_url: input.thumbUrl ?? null,
    p_width: toIntParam(input.width),
    p_height: toIntParam(input.height),
    p_duration_ms: toIntParam(input.durationMs),
    p_size_bytes: input.sizeBytes == null ? null : toIntParam(input.sizeBytes),
    p_place_first: Boolean(input.placeFirst),
  });
  if (error) throw toCardMediaError(error);
  return mapSingleItem(data);
}

export async function removeProfileCardMedia(id: string): Promise<void> {
  const { error } = await supabase.rpc('profile_card_media_remove', { p_id: id });
  if (error) throw toCardMediaError(error);
}

export async function reorderProfileCardMedia(ids: string[]): Promise<CardMediaState> {
  const { data, error } = await supabase.rpc('profile_card_media_reorder', {
    p_ids: ids,
  });
  if (error) throw toCardMediaError(error);
  return mapCardMediaState(data);
}
