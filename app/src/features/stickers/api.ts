import type { TranslationKey } from '@/i18n';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { Sticker, StickerPack } from './types';

const STICKER_ERROR_KEYS: [string, TranslationKey][] = [
  ['sticker_too_large', 'stickers.errors.tooLarge'],
  ['invalid_dimensions', 'stickers.errors.invalidDimensions'],
  ['invalid_type', 'stickers.errors.invalidType'],
  ['stickers_only_images', 'stickers.errors.invalidType'],
  ['invalid_title', 'stickers.errors.invalidTitle'],
  ['invalid_name', 'stickers.errors.invalidName'],
  ['pack_not_found', 'stickers.errors.packNotFound'],
  ['sticker_not_found', 'stickers.errors.stickerNotFound'],
  ['rate_limited', 'stickers.errors.rateLimited'],
];

export function toStickerError(
  error: unknown,
  fallback: TranslationKey = 'stickers.errors.save'
): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string } | undefined;
  const message = (raw?.message ?? '').toLowerCase();
  for (const [needle, key] of STICKER_ERROR_KEYS) {
    if (message.includes(needle)) return new DataError(key, raw?.code, error);
  }
  return toDataError(error, fallback);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function parseSticker(raw: unknown): Sticker | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = asString(row.id);
  const url = asString(row.url);
  if (!id || !url) return null;
  return {
    id,
    packId: asString(row.packId),
    packTitle: asString(row.packTitle),
    packShared: row.packShared === true,
    ownerId: asString(row.ownerId),
    name: asNullableString(row.name),
    url,
    storageKey: asString(row.storageKey),
    contentType: asString(row.contentType, 'image/jpeg'),
    sizeBytes: asNumber(row.sizeBytes),
    width: asNumber(row.width, 512),
    height: asNumber(row.height, 512),
    createdAt: asString(row.createdAt, new Date().toISOString()),
    creatorId: asString(row.creatorId, asString(row.ownerId)),
    creatorUsername: asNullableString(row.creatorUsername),
    creatorName: asNullableString(row.creatorName),
    usedAt: asNullableString(row.usedAt),
    useCount: row.useCount == null ? undefined : asNumber(row.useCount),
    userCount: row.userCount == null ? undefined : asNumber(row.userCount),
  };
}

function parsePack(raw: unknown): StickerPack | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = asString(row.id);
  if (!id) return null;
  const stickersRaw = Array.isArray(row.stickers) ? row.stickers : [];
  const stickers = stickersRaw
    .map(parseSticker)
    .filter((item): item is Sticker => item !== null);
  return {
    id,
    title: asString(row.title),
    isShared: row.isShared === true,
    isMine: row.isMine === true,
    createdAt: asString(row.createdAt, new Date().toISOString()),
    updatedAt: asString(row.updatedAt, new Date().toISOString()),
    stickerCount: asNumber(row.stickerCount, stickers.length),
    useCount: row.useCount == null ? undefined : asNumber(row.useCount),
    userCount: row.userCount == null ? undefined : asNumber(row.userCount),
    creatorId: asNullableString(row.creatorId),
    creatorUsername: asNullableString(row.creatorUsername),
    creatorName: asNullableString(row.creatorName),
    stickers,
  };
}

function parsePackList(data: unknown): StickerPack[] {
  if (!Array.isArray(data)) return [];
  return data.map(parsePack).filter((pack): pack is StickerPack => pack !== null);
}

function parseStickerList(data: unknown): Sticker[] {
  if (!Array.isArray(data)) return [];
  return data.map(parseSticker).filter((sticker): sticker is Sticker => sticker !== null);
}

export async function fetchMyStickerPacks(): Promise<StickerPack[]> {
  const { data, error } = await supabase.rpc('my_sticker_packs');
  if (error) throw toStickerError(error, 'stickers.errors.load');
  return parsePackList(data);
}

export async function fetchDiscoverStickerPacks(
  query: string,
  limit = 30,
  offset = 0
): Promise<StickerPack[]> {
  const { data, error } = await supabase.rpc('discover_sticker_packs', {
    p_query: query.trim() || null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw toStickerError(error, 'stickers.errors.load');
  return parsePackList(data);
}

export async function fetchRecentStickers(limit = 48): Promise<Sticker[]> {
  const { data, error } = await supabase.rpc('my_recent_stickers', { p_limit: limit });
  if (error) throw toStickerError(error, 'stickers.errors.load');
  return parseStickerList(data);
}

export async function createStickerPack(title: string): Promise<StickerPack> {
  const { data, error } = await supabase.rpc('create_sticker_pack', { p_title: title });
  if (error) throw toStickerError(error, 'stickers.errors.save');
  const pack = parsePack(data);
  if (!pack) throw new DataError('stickers.errors.save');
  return pack;
}

export async function renameStickerPack(packId: string, title: string): Promise<void> {
  const { error } = await supabase.rpc('rename_sticker_pack', {
    p_pack_id: packId,
    p_title: title,
  });
  if (error) throw toStickerError(error, 'stickers.errors.save');
}

export async function setStickerPackShared(packId: string, shared: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_sticker_pack_shared', {
    p_pack_id: packId,
    p_shared: shared,
  });
  if (error) throw toStickerError(error, 'stickers.errors.save');
}

export interface AddStickerInput {
  packId: string;
  name?: string | null;
  url: string;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export async function addSticker(input: AddStickerInput): Promise<Sticker> {
  const { data, error } = await supabase.rpc('add_sticker', {
    p_pack_id: input.packId,
    p_name: input.name ?? null,
    p_url: input.url,
    p_storage_key: input.storageKey,
    p_content_type: input.contentType,
    p_size_bytes: input.sizeBytes,
    p_width: input.width,
    p_height: input.height,
  });
  if (error) throw toStickerError(error, 'stickers.errors.save');
  const sticker = parseSticker(data);
  if (!sticker) throw new DataError('stickers.errors.save');
  return sticker;
}

export async function renameSticker(stickerId: string, name: string | null): Promise<Sticker> {
  const { data, error } = await supabase.rpc('rename_sticker', {
    p_sticker_id: stickerId,
    p_name: name,
  });
  if (error) throw toStickerError(error, 'stickers.errors.save');
  const sticker = parseSticker(data);
  if (!sticker) throw new DataError('stickers.errors.save');
  return sticker;
}

/**
 * R2'deki çıkartma dosyasını Worker'ın sahiplik denetimli silme uç noktasıyla
 * temizler. Başarısız olsa bile veritabanı kaydı zaten silinmiştir; sessizce
 * yutulur (en iyi çaba).
 */
export async function deleteStickerFiles(keys: string[]): Promise<void> {
  await Promise.all(
    keys
      .filter((key) => key.length > 0)
      .map((key) =>
        mediaApiFetch<{ deleted?: string }>(`/file?key=${encodeURIComponent(key)}`, {
          method: 'DELETE',
        }).catch(() => undefined)
      )
  );
}

export async function deleteSticker(stickerId: string): Promise<void> {
  const { data, error } = await supabase.rpc('delete_sticker', { p_sticker_id: stickerId });
  if (error) throw toStickerError(error, 'stickers.errors.delete');
  const row = asRecord(data);
  const key = asString(row?.storageKey);
  if (key) await deleteStickerFiles([key]);
}

export async function deleteStickerPack(packId: string): Promise<void> {
  const { data, error } = await supabase.rpc('delete_sticker_pack', { p_pack_id: packId });
  if (error) throw toStickerError(error, 'stickers.errors.delete');
  const row = asRecord(data);
  const keys = Array.isArray(row?.keys)
    ? row.keys.filter((item): item is string => typeof item === 'string')
    : [];
  if (keys.length > 0) await deleteStickerFiles(keys);
}
