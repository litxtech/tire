/**
 * Caps (çıkartma) sisteminin istemci tipleri.
 *
 * `Sticker` sunucudaki `sticker_json` çıktısının karşılığıdır. `StickerSnapshot`
 * ise gönderilen mesajın ek metadata'sına yazılan küçük üretici özetidir:
 * çıkartma sonradan silinse bile mesajda "kimin cap'i" bilgisi korunur.
 */

export interface StickerSnapshot {
  id: string;
  packId: string;
  packTitle: string;
  name: string | null;
  creatorId: string;
  creatorUsername: string | null;
  creatorName: string | null;
  url: string;
}

export interface Sticker extends StickerSnapshot {
  packShared: boolean;
  ownerId: string;
  storageKey: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: string;
  usedAt?: string | null;
  /** Toplam gönderim sayısı (sunucu `sticker_usage` sayacı). */
  useCount?: number;
  /** Bu cap'i en az bir kez gönderen farklı kullanıcı sayısı. */
  userCount?: number;
}

export interface StickerPack {
  id: string;
  title: string;
  isShared: boolean;
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
  stickerCount: number;
  useCount?: number;
  userCount?: number;
  creatorId?: string | null;
  creatorUsername?: string | null;
  creatorName?: string | null;
  stickers: Sticker[];
}

export const STICKER_MAX_SIDE = 512;
export const STICKER_MAX_BYTES = 400 * 1024;

/**
 * Görüntüleme ölçüleri sabittir: kullanıcı görseli istediği oranda kırpabilir
 * ama seçici, ayarlar, keşfet ve mesaj balonundaki kutu her zaman aynı kare
 * boyuttadır (görsel `contain` ile oranı korunarak sığdırılır).
 */
export const STICKER_TILE_SIZE = 76;
export const STICKER_MESSAGE_SIZE = 148;
export const STICKER_ACTION_PREVIEW_SIZE = 54;
export const STICKER_INFO_PREVIEW_SIZE = 190;

/**
 * Sunucunun `conversations.last_message_preview` alanına yazdığı caps işareti.
 * Sohbet listesinde ham işaret yerine yerelleştirilmiş "sana caps gönderdi"
 * metni gösterilir (bkz. ConversationRow).
 */
export const CAPS_PREVIEW_MARKER = '[caps]';

/** Mesaj ek metadata'sındaki `sticker` özetini güvenli biçimde okur. */
export function parseStickerSnapshot(value: unknown): StickerSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const container = value as Record<string, unknown>;
  const raw = container.sticker;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id : '';
  const url = typeof row.url === 'string' ? row.url : '';
  const creatorId = typeof row.creatorId === 'string' ? row.creatorId : '';
  if (!id && !url) return null;
  return {
    id,
    packId: typeof row.packId === 'string' ? row.packId : '',
    packTitle: typeof row.packTitle === 'string' ? row.packTitle : '',
    name: typeof row.name === 'string' && row.name.trim() ? row.name.trim() : null,
    creatorId,
    creatorUsername:
      typeof row.creatorUsername === 'string' && row.creatorUsername.trim()
        ? row.creatorUsername.trim()
        : null,
    creatorName:
      typeof row.creatorName === 'string' && row.creatorName.trim()
        ? row.creatorName.trim()
        : null,
    url,
  };
}

export function stickerSnapshotOf(sticker: Sticker): StickerSnapshot {
  return {
    id: sticker.id,
    packId: sticker.packId,
    packTitle: sticker.packTitle,
    name: sticker.name,
    creatorId: sticker.creatorId,
    creatorUsername: sticker.creatorUsername,
    creatorName: sticker.creatorName,
    url: sticker.url,
  };
}

/** "Kimin cap'i?" satırı için görünen ad: isim varsa isim, yoksa @kullanıcıadı. */
export function stickerCreatorLabel(
  sticker: Pick<StickerSnapshot, 'creatorUsername' | 'creatorName'>
): string {
  const name = sticker.creatorName?.trim();
  if (name) return name;
  const username = sticker.creatorUsername?.trim();
  return username ? `@${username}` : '';
}
