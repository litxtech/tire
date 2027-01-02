import type { TranslationKey } from '@/i18n';
import { ApiError } from '@/services/errors';

/**
 * Satıcı siparişi için ödeme bağlantısı oluşturma hatalarını kullanıcı
 * mesajına çevirir. Sohbetteki sipariş kartı ile cüzdandaki hızlı satın alma
 * kartı aynı eşlemeyi paylaşır.
 */
export function linkErrorKey(error: unknown): TranslationKey {
  const code = error instanceof ApiError ? error.message : '';
  if (code === 'order_already_paid') return 'fastcoin.offer.alreadyPaid';
  if (code === 'order_cancelled') return 'fastcoin.order.cancelledHint';
  if (code === 'method_not_link') return 'fastcoin.orderMethodMissing';
  if (code === 'card_unavailable') return 'fastcoin.offer.cardUnavailable';
  if (code === 'payment_ambiguous' || code === 'timeout') return 'wallet.paymentUnconfirmed';
  if (code === 'card_route_lookup_failed') return 'wallet.paymentPageUnavailable';
  if (
    code === 'payment_not_configured' ||
    code === 'routing_unavailable' ||
    code === 'checkout_unavailable' ||
    code === 'provider_not_configured' ||
    code === 'payment_record_failed' ||
    code === 'order_lookup_failed'
  ) {
    return 'fastcoin.offer.linkUnavailable';
  }
  return 'fastcoin.offer.linkFailed';
}
