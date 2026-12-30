import { supabase } from '@/services/supabase';
import { DataError, toDataError } from '@/services/dataErrors';
import { parseSellerOffer } from './parse';
import type {
  PublicSeller,
  SellerOfferPayload,
  SellerOpenOrder,
  SellerOrderStartResult,
} from './types';

interface RawPublicSeller {
  id?: string | null;
  user_id?: string | null;
  display_name?: string | null;
  title_label?: string | null;
  username?: string | null;
  avatar_url?: string | null;
}

/**
 * Kullanıcının kısa Sigo ID'si (profiles.public_id). Sohbet içinde birden çok
 * sipariş kartı olabildiği için sonuç modül düzeyinde tutulur; boş/ hatalı
 * okuma önbelleğe alınmaz, sonraki kart yeniden dener.
 */
let sigoIdCache: string | null | undefined;

export async function fetchMySigoId(userId: string): Promise<string | null> {
  if (sigoIdCache !== undefined) return sigoIdCache;
  const { data, error } = await supabase
    .from('profiles')
    .select('public_id')
    .eq('id', userId)
    .maybeSingle();
  const value = error ? null : String((data as { public_id?: string | null } | null)?.public_id ?? '').trim();
  if (!value) return null;
  sigoIdCache = value;
  return value;
}

/** Aktif yetkili satıcıların herkese açık listesi (cüzdan kartı için). */
export async function listPublicSellers(): Promise<PublicSeller[]> {
  const { data, error } = await supabase.rpc('seller_public_list');
  if (error) throw toDataError(error, 'errors.loadFailed');
  const rows = Array.isArray(data) ? (data as RawPublicSeller[]) : [];
  const sellers: PublicSeller[] = [];
  for (const row of rows) {
    if (!row?.id || !row?.user_id) continue;
    sellers.push({
      id: String(row.id),
      userId: String(row.user_id),
      displayName: (row.display_name ?? '').trim() || 'Fastcoin',
      titleLabel: (row.title_label ?? '').trim(),
      username: row.username ?? null,
      avatarUrl: row.avatar_url ?? null,
    });
  }
  return sellers;
}

/**
 * Yetkili satıcının alıcıya açık teklif belgesi (paketler + ödeme yöntemleri).
 * Cüzdandaki hızlı satın alma kartı sohbete girmeden paket seçebilsin diye
 * çağrılır; satıcı pasif ya da profili etkin değilse null döner.
 */
export async function fetchPublicSellerOffer(sellerId: string): Promise<SellerOfferPayload | null> {
  const { data, error } = await supabase.rpc('seller_public_offer', { p_seller_id: sellerId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const parsed = parseSellerOffer(data);
  return parsed && parsed.type === 'offer' ? parsed : null;
}

/**
 * Çağıran kullanıcının bu satıcıda ödeme bekleyen (awaiting_payment) ya da
 * dekont gönderilmiş (receipt_sent) en güncel siparişi. Sipariş oluşturulduğu
 * anda kaydedildiği için ekran kapansa da "ödeme bekliyor" durumu geri gelir.
 */
export async function fetchMyOpenSellerOrder(sellerId: string): Promise<SellerOpenOrder | null> {
  const { data, error } = await supabase.rpc('seller_my_open_order', { p_seller_id: sellerId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const parsed = parseSellerOffer(data);
  if (!parsed || parsed.type !== 'order') return null;
  const record = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const conversationId = typeof record.conversation_id === 'string' ? record.conversation_id : '';
  if (!conversationId) return null;
  return { conversationId, sellerId, order: parsed };
}

function orderError(error: unknown): DataError {
  const message = (error as { message?: string } | null)?.message ?? '';
  const lower = message.toLowerCase();
  if (lower.includes('rate_limited')) {
    return new DataError('fastcoin.orderRateLimited', undefined, error);
  }
  if (lower.includes('blocked')) {
    return new DataError('fastcoin.orderBlocked', undefined, error);
  }
  if (lower.includes('payment_method_not_found')) {
    return new DataError('fastcoin.orderMethodMissing', undefined, error);
  }
  if (lower.includes('package_not_found')) {
    return new DataError('fastcoin.orderPackageMissing', undefined, error);
  }
  if (
    lower.includes('seller_not_found') ||
    lower.includes('conversation_not_found') ||
    lower.includes('invalid_order') ||
    lower.includes('message_not_delivered')
  ) {
    return new DataError('fastcoin.orderUnavailable', undefined, error);
  }
  return toDataError(error, 'fastcoin.orderFailed');
}

/**
 * Satıcı sohbetinde seçilen paket + ödeme yöntemiyle sipariş açar. Sipariş
 * kartı satıcı hesabından sohbete düşer; aynı paket için açık sipariş varsa
 * sunucu yenisini oluşturmadan mevcut siparişi döndürür (`existing: true`).
 * `messageId`, kullanıcının tıkladığı teklif kartı mesajıdır: kampanya fiyatı
 * varsa sipariş o kartta yazan fiyattan açılır.
 */
export async function startSellerOrder(
  conversationId: string,
  packageId: string,
  method: string,
  messageId?: string | null
): Promise<SellerOrderStartResult> {
  const { data, error } = await supabase.rpc('seller_start_order', {
    p_conversation_id: conversationId,
    p_package_id: packageId,
    p_method: method,
    p_message_id: messageId ?? null,
  });
  if (error) throw orderError(error);
  const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const orderId = typeof row.order_id === 'string' ? row.order_id : '';
  const orderNo = Number(row.order_no);
  if (!orderId || !Number.isFinite(orderNo)) throw new DataError('fastcoin.orderFailed');
  const payload = parseSellerOffer(row.payload);
  return {
    orderId,
    orderNo: Math.round(orderNo),
    messageId: typeof row.message_id === 'string' ? row.message_id : null,
    conversationId: typeof row.conversation_id === 'string' ? row.conversation_id : conversationId,
    existing: Boolean(row.existing),
    payload: payload && payload.type === 'order' ? payload : null,
  };
}
