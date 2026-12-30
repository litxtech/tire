import { adminRpc } from '@/features/admin/api';
import { buildOfferPayload, type OfferDraft } from './offerDraft';
import { parseSellerOffer } from './parse';
import type { SellerOffer } from './types';

/**
 * Fastcoin (yetkili satıcı) ekip gelen kutusu istemcisi.
 *
 * Web yönetim panelindeki "Yetkili Satıcılar" ekibinin kullandığı RPC'lerin
 * uygulama içi karşılığı: satıcı ekibine eklenen hesaplar (seller_members +
 * sellers.view / sellers.reply) kendi normal mesajlar sekmesinden satıcı
 * hesabına gelen sohbetleri görür ve satıcı adına yanıt yazar. Yetki kontrolü
 * tamamen sunucudadır (`seller_operator_require`); buradaki fonksiyonlar erişimi
 * olmayan satıcıları sessizce eler.
 */

export type SellerInboxScope = 'inbox' | 'all' | 'unread' | 'waiting' | 'orders';

export const SELLER_INBOX_SCOPES: SellerInboxScope[] = [
  'inbox',
  'all',
  'unread',
  'waiting',
  'orders',
];

export interface SellerTeamSeller {
  id: string;
  userId: string;
  displayName: string;
  titleLabel: string;
  username: string | null;
  avatarUrl: string | null;
  active: boolean;
}

export interface SellerInboxEntry {
  sellerId: string;
  sellerName: string;
  sellerTitle: string;
  conversationId: string;
  peerUserId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  gender: string | null;
  countryCode: string | null;
  accountStatus: string | null;
  isOnline: boolean;
  inboundCount: number;
  unreadCount: number;
  lastInboundAt: string | null;
  lastReplyAt: string | null;
  lastMessageAt: string | null;
  lastPreview: string | null;
  waiting: boolean;
  openOrders: number;
  total: number;
}

export interface SellerThreadAttachment {
  kind: string;
  url: string;
  fileName: string | null;
  width: number | null;
  height: number | null;
}

export interface SellerThreadPeer {
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  gender: string | null;
  countryCode: string | null;
  accountStatus: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
}

export interface SellerThreadMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  isFromSeller: boolean;
  body: string | null;
  kind: string;
  giftName: string | null;
  sellerOffer: SellerOffer | null;
  createdAt: string;
  editedAt: string | null;
  deletedForAll: boolean;
  replyToBody: string | null;
  attachments: SellerThreadAttachment[];
  isRead: boolean;
  peer: SellerThreadPeer | null;
}

export interface SellerThreadResult {
  messages: SellerThreadMessage[];
  peer: SellerThreadPeer | null;
}

export interface SellerReplyResult {
  message_id: string;
  conversation_id: string;
  target_user_id: string;
  target_username: string | null;
}

interface RawSellerRow {
  id: string;
  user_id: string;
  display_name: string | null;
  title_label: string | null;
  username: string | null;
  avatar_url: string | null;
  active: boolean | null;
}

interface RawInboxRow {
  conversation_id: string;
  peer_user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean | null;
  last_seen_at: string | null;
  inbound_count: number | null;
  unread_count: number | null;
  last_inbound_at: string | null;
  last_reply_at: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  waiting: boolean | null;
  open_orders: number | null;
  total: number | string | null;
}

interface RawThreadRow {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  is_from_seller: boolean | null;
  body: string | null;
  kind: string | null;
  gift: unknown;
  seller_offer: unknown;
  created_at: string;
  edited_at: string | null;
  deleted_for_all: boolean | null;
  reply_to_body: string | null;
  attachments: unknown;
  is_read: boolean | null;
  peer_user_id: string | null;
  peer_username: string | null;
  peer_first_name: string | null;
  peer_last_name: string | null;
  peer_avatar_url: string | null;
  peer_gender: string | null;
  peer_country_code: string | null;
  peer_account_status: string | null;
  peer_is_online: boolean | null;
  peer_last_seen_at: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return 0;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function baseSeller(row: RawSellerRow): SellerTeamSeller {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: asString(row.display_name) ?? asString(row.username) ?? 'Fastcoin',
    titleLabel: asString(row.title_label) ?? '',
    username: asString(row.username),
    avatarUrl: asString(row.avatar_url),
    active: row.active !== false,
  };
}

function mapInboxRow(row: RawInboxRow, seller: SellerTeamSeller): SellerInboxEntry {
  return {
    sellerId: seller.id,
    sellerName: seller.displayName,
    sellerTitle: seller.titleLabel,
    conversationId: row.conversation_id,
    peerUserId: row.peer_user_id,
    username: asString(row.username),
    firstName: asString(row.first_name),
    lastName: asString(row.last_name),
    avatarUrl: asString(row.avatar_url),
    gender: asString(row.gender),
    countryCode: asString(row.country_code),
    accountStatus: asString(row.account_status),
    isOnline: asBoolean(row.is_online),
    inboundCount: asCount(row.inbound_count),
    unreadCount: asCount(row.unread_count),
    lastInboundAt: row.last_inbound_at ?? null,
    lastReplyAt: row.last_reply_at ?? null,
    lastMessageAt: row.last_message_at ?? null,
    lastPreview: asString(row.last_preview),
    waiting: asBoolean(row.waiting),
    openOrders: asCount(row.open_orders),
    total: asCount(row.total),
  };
}

function mapAttachments(raw: unknown): SellerThreadAttachment[] {
  if (!Array.isArray(raw)) return [];
  const list: SellerThreadAttachment[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const url = asString(record.url);
    if (!url) continue;
    list.push({
      kind: asString(record.kind) ?? 'file',
      url,
      fileName: asString(record.file_name),
      width: typeof record.width === 'number' ? record.width : null,
      height: typeof record.height === 'number' ? record.height : null,
    });
  }
  return list;
}

function mapThreadRow(row: RawThreadRow): SellerThreadMessage {
  const gift = asRecord(row.gift);
  const peerUserId = asString(row.peer_user_id);
  const peer: SellerThreadPeer | null = peerUserId
    ? {
        userId: peerUserId,
        username: asString(row.peer_username),
        firstName: asString(row.peer_first_name),
        lastName: asString(row.peer_last_name),
        avatarUrl: asString(row.peer_avatar_url),
        gender: asString(row.peer_gender),
        countryCode: asString(row.peer_country_code),
        accountStatus: asString(row.peer_account_status),
        isOnline: asBoolean(row.peer_is_online),
        lastSeenAt: row.peer_last_seen_at ?? null,
      }
    : null;
  return {
    messageId: row.message_id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    isFromSeller: asBoolean(row.is_from_seller),
    body: asString(row.body),
    kind: asString(row.kind) ?? 'text',
    giftName: gift ? asString(gift.name) : null,
    sellerOffer: row.deleted_for_all ? null : parseSellerOffer(row.seller_offer),
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
    deletedForAll: asBoolean(row.deleted_for_all),
    replyToBody: asString(row.reply_to_body),
    attachments: row.deleted_for_all ? [] : mapAttachments(row.attachments),
    isRead: asBoolean(row.is_read),
    peer,
  };
}

function isForbiddenError(error: unknown): boolean {
  const candidate = error as { code?: string | null; message?: string | null };
  const code = (candidate?.code ?? '').toLowerCase();
  const message = (candidate?.message ?? '').toLowerCase();
  return code === '42501' || message.includes('yetkiniz yok') || message.includes('forbidden');
}

/** Sunucudaki tüm satıcı kayıtları (sellers.view gerekir). */
export async function listSellerDirectory(): Promise<SellerTeamSeller[]> {
  const rows = await adminRpc<RawSellerRow[] | null>('admin_list_sellers', {});
  return (rows ?? []).map(baseSeller);
}

/**
 * Kullanıcının işlem yapabildiği satıcılar: önce dizin alınır, sonra her
 * satıcının gelen kutusuna erişim denenir. `seller_operator_require` yalnızca
 * o satıcının ekibindeki (ya da sellers.manage sahibi) hesaplara izin verir;
 * erişilemeyen satıcılar elenir. Hiçbir satıcıya erişim yoksa boş dizi döner.
 */
export async function listAccessibleSellers(): Promise<SellerTeamSeller[]> {
  let directory: SellerTeamSeller[];
  try {
    directory = await listSellerDirectory();
  } catch (caught) {
    if (isForbiddenError(caught)) return [];
    throw caught;
  }
  if (directory.length === 0) return [];

  const checks = await Promise.all(
    directory.map(async (seller) => {
      try {
        await adminRpc<RawInboxRow[] | null>('admin_seller_inbox', {
          p_seller_id: seller.id,
          p_scope: 'inbox',
          p_search: null,
          p_limit: 1,
          p_offset: 0,
        });
        return seller;
      } catch (caught) {
        if (isForbiddenError(caught)) return null;
        // Satıcı silinmiş ya da geçici hata: erişim listesini bozmadan atla.
        return null;
      }
    })
  );
  return checks.filter((seller): seller is SellerTeamSeller => seller !== null);
}

export interface FetchInboxOptions {
  scope?: SellerInboxScope;
  search?: string | null;
  limit?: number;
  offset?: number;
}

/**
 * Seçili satıcıların gelen kutusu satırları; satıcılar arasında son mesaja
 * göre birleştirilmiş tek liste döner. `hasMore`, sayfayı dolduran bir satıcı
 * olduğunda true olur.
 */
export async function fetchSellerInbox(
  sellers: SellerTeamSeller[],
  options: FetchInboxOptions = {}
): Promise<{ items: SellerInboxEntry[]; hasMore: boolean }> {
  if (sellers.length === 0) return { items: [], hasMore: false };
  const scope = options.scope ?? 'inbox';
  const search = options.search?.trim() ? options.search.trim() : null;
  const limit = Math.min(Math.max(Math.round(options.limit ?? 25), 1), 100);
  const offset = Math.max(Math.round(options.offset ?? 0), 0);

  const pages = await Promise.all(
    sellers.map(async (seller) => {
      try {
        const rows = await adminRpc<RawInboxRow[] | null>('admin_seller_inbox', {
          p_seller_id: seller.id,
          p_scope: scope,
          p_search: search,
          p_limit: limit,
          p_offset: offset,
        });
        return { seller, rows: rows ?? [] };
      } catch (caught) {
        if (isForbiddenError(caught)) return { seller, rows: [] as RawInboxRow[] };
        throw caught;
      }
    })
  );

  const items: SellerInboxEntry[] = [];
  let hasMore = false;
  for (const page of pages) {
    if (page.rows.length >= limit) hasMore = true;
    for (const row of page.rows) items.push(mapInboxRow(row, page.seller));
  }
  items.sort((a, b) => {
    const ta = new Date(a.lastMessageAt ?? a.lastInboundAt ?? 0).getTime();
    const tb = new Date(b.lastMessageAt ?? b.lastInboundAt ?? 0).getTime();
    if (tb !== ta) return tb - ta;
    return b.unreadCount - a.unreadCount;
  });
  return { items, hasMore };
}

export interface FastcoinSellerTotals {
  unread: number;
  openOrders: number;
}

/**
 * Satıcıların okunmamış mesaj ve açık sipariş toplamları. Her satıcı için
 * `admin_seller_inbox_stats` çağrılır; yetki kontrolü sunucudadır ve erişimi
 * olmayan satıcı sayaca katkı yapmadan atlanır. Yönetim destek ekranındaki
 * Fastcoin sekmesi bu toplamı uyarı rozetinde gösterir.
 */
export async function fetchSellerTotals(
  sellers: SellerTeamSeller[]
): Promise<FastcoinSellerTotals> {
  if (sellers.length === 0) return { unread: 0, openOrders: 0 };
  const pages = await Promise.all(
    sellers.map(async (seller) => {
      try {
        const stats = await adminRpc<Record<string, unknown> | null>(
          'admin_seller_inbox_stats',
          { p_seller_id: seller.id }
        );
        const unread = Number(stats?.unread_total ?? 0);
        const openOrders = Number(stats?.open_orders ?? 0);
        return {
          unread: Number.isFinite(unread) ? unread : 0,
          openOrders: Number.isFinite(openOrders) ? openOrders : 0,
        };
      } catch {
        // Yetki yok ya da geçici hata: rozet şişmesin, satıcı atlanır.
        return { unread: 0, openOrders: 0 };
      }
    })
  );
  return pages.reduce(
    (sum, page) => ({
      unread: sum.unread + page.unread,
      openOrders: sum.openOrders + page.openOrders,
    }),
    { unread: 0, openOrders: 0 }
  );
}

/** Tek sohbetin iletileri (satıcı hesabı bakış açısıyla, eskiden yeniye). */
export async function fetchSellerThread(
  sellerId: string,
  conversationId: string,
  limit = 200
): Promise<SellerThreadResult> {
  const rows = await adminRpc<RawThreadRow[] | null>('admin_seller_thread', {
    p_seller_id: sellerId,
    p_conversation_id: conversationId,
    p_limit: limit,
  });
  const messages = (rows ?? []).map(mapThreadRow);
  const peer = messages.length > 0 ? messages[messages.length - 1].peer : null;
  return { messages, peer };
}

/** Karşı taraftan gelen iletileri satıcı tarafında okundu işaretler. */
export async function markSellerThreadRead(
  sellerId: string,
  conversationId: string
): Promise<number> {
  const result = await adminRpc<number | null>('admin_seller_mark_read', {
    p_seller_id: sellerId,
    p_conversation_id: conversationId,
  });
  return typeof result === 'number' ? result : 0;
}

/** Satıcı hesabı adına yanıt gönderir; istenirse teklif kartı eklenir. */
export async function replySellerThread(params: {
  sellerId: string;
  conversationId: string;
  body?: string | null;
  attachOffer?: boolean;
  /**
   * Düzenlenmiş özel teklif. Verilirse karta yalnızca seçili paketler girer ve
   * `attachOffer` yok sayılır; sunulmadığı durumda eski davranış geçerlidir.
   */
  offer?: OfferDraft | null;
}): Promise<SellerReplyResult> {
  const text = params.body?.trim() ? params.body.trim() : null;
  const payload = buildOfferPayload(params.offer ?? null, null);
  return adminRpc<SellerReplyResult>('admin_seller_reply', {
    p_seller_id: params.sellerId,
    p_conversation_id: params.conversationId,
    p_body: text,
    p_attach_offer: payload ? false : Boolean(params.attachOffer),
    p_reason: null,
    // p_offer yalnızca özel seçim varsa gönderilir: parametre hiç gönderilmezse
    // istek eski imzayla eşleşir, böylece panel güncellenmemişken normal yanıt
    // ve katalog teklifi çalışmaya devam eder.
    ...(payload ? { p_offer: payload } : {}),
  });
}

/** Görünen ad: ad + soyad, yoksa kullanıcı adı. */
export function sellerPeerName(
  peer: {
    username?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  } | null
): string {
  if (!peer) return '';
  const full = [peer.firstName, peer.lastName]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(' ');
  return full || peer.username || '';
}
