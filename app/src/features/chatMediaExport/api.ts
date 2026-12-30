/**
 * Yöneticinin sohbetteki tüm eklerini (resim/video/ses/dosya) listeleme.
 *
 * Web paneliyle AYNI sunucu arayüzü kullanılır: `admin_get_chat_conversation_media`
 * fonksiyonun ilk satırında `admin_require('chats.view')` çalıştırır, yani yetki
 * kararı sunucudadır. Uygulamadaki "admin mi" kontrolü yalnızca butonu göstermek
 * içindir; normal kullanıcı RPC'yi çağırsa da reddedilir.
 *
 * Sunucu sayfa başına en fazla 120 satır döndürür (P0001'i yutmak için try/catch
 * KULLANILMAZ): limit sabitimiz 120'nin katı olmalı ki kırpma sessizce olmasın.
 */
import { adminRpc } from '@/features/admin/api';

/** Sunucu sınırının birebir karşılığı. */
export const MEDIA_PAGE_LIMIT = 120;

export interface ChatMediaRow {
  id: string;
  kind: string;
  url: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  message_id: string;
  message_created_at: string;
  message_body: string | null;
  deleted: boolean;
  sender_id: string | null;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
}

export interface ChatMediaCounts {
  image?: number;
  video?: number;
  audio?: number;
  file?: number;
}

export interface ChatMediaPage {
  total: number;
  limit: number;
  offset: number;
  counts?: ChatMediaCounts | null;
  rows: ChatMediaRow[];
}

export interface ListChatMediaOptions {
  /** image | video | audio | file | other; null = sohbetin tüm medyası. */
  kind?: string | null;
  /** Toplam çekilecek en fazla satır. */
  maxFiles: number;
  /** true dönerse sayfa döngüsü güvenle durur. */
  isAborted?: () => boolean;
}

export interface ListChatMediaResult {
  rows: ChatMediaRow[];
  total: number;
  counts: ChatMediaCounts;
  /** Sunucuda toplam satır, çektiğimizden fazlaysa kırpılmış demektir. */
  truncated: boolean;
}

/** Tek sayfa çeker; `rows` newest→oldest sıralıdır. */
export function fetchChatMediaPage(
  conversationId: string,
  input: { kind?: string | null; limit?: number; offset?: number } = {}
): Promise<ChatMediaPage> {
  return adminRpc<ChatMediaPage>('admin_get_chat_conversation_media', {
    p_conversation_id: conversationId,
    p_kind: input.kind ?? null,
    p_limit: input.limit ?? MEDIA_PAGE_LIMIT,
    p_offset: input.offset ?? 0,
  });
}

/**
 * Arşive alınacak tüm medya satırlarını toplar. `maxFiles` aşılmaz; istenirse
 * `isAborted` ile iptal edilir ve o ana kadar toplanan liste döner.
 */
export async function listChatMedia(
  conversationId: string,
  options: ListChatMediaOptions
): Promise<ListChatMediaResult> {
  const kind = options.kind ?? null;
  const maxFiles = Math.max(1, Math.floor(options.maxFiles));
  const isAborted = options.isAborted ?? (() => false);
  const rows: ChatMediaRow[] = [];
  let total = Number.POSITIVE_INFINITY;
  let counts: ChatMediaCounts = {};
  let offset = 0;

  while (rows.length < total && rows.length < maxFiles && !isAborted()) {
    const page = await fetchChatMediaPage(conversationId, {
      kind,
      limit: MEDIA_PAGE_LIMIT,
      offset,
    });
    const pageRows = Array.isArray(page.rows) ? page.rows : [];
    if (Number.isFinite(page.total)) total = page.total;
    if (page.counts) counts = page.counts;
    if (!pageRows.length) break;
    rows.push(...pageRows);
    offset += pageRows.length;
  }

  const resolvedTotal = Number.isFinite(total) ? total : rows.length;
  const kept = rows.slice(0, maxFiles);
  return {
    rows: kept,
    total: resolvedTotal,
    counts,
    truncated: resolvedTotal > kept.length,
  };
}
