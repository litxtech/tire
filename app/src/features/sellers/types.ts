/** Yetkili satıcı (Fastcoin) sohbet kartlarının istemci türleri. */

export const SELLER_ORDER_STATUSES = [
  'awaiting_payment',
  'receipt_sent',
  'completed',
  'cancelled',
] as const;

export type SellerOrderStatus = (typeof SELLER_ORDER_STATUSES)[number];

export type SellerPaymentMethod = 'card' | 'crypto' | 'bank_transfer';

export interface SellerOfferPackage {
  id: string;
  code: string;
  name: string;
  coins: number;
  /** Satıcının USD kuruş fiyatı; istemci yerel para birimine çevirir. */
  priceUsdMinor: number;
  /** Mağazadaki karşılaştırma fiyatı (USD kuruş); yoksa null. */
  storeUsdMinor: number | null;
  /** Mağazadaki karşılaştırma paketinin coin adedi; bilinmiyorsa null. */
  storeCoins: number | null;
  badge: string | null;
}

export interface SellerOfferMethod {
  method: string;
  title: string | null;
  /** Yönteme ait ödeme bilgileri (ör. banka havalesinde IBAN, hesap adı). */
  details: Record<string, string>;
}

/** Sohbetteki teklif kartı: satıcı paketleri + ödeme yöntemleri. */
export interface SellerOfferPayload {
  type: 'offer';
  /**
   * Mesaj gövdesi sunucuda bu dil koduna göre yazıldıysa o kod; panelden
   * yazılan serbest metinlerde null (istemci çevirisi uygulanır).
   */
  lang: string | null;
  sellerId: string;
  sellerName: string;
  sellerTitle: string;
  sellerUsername: string | null;
  sellerAvatarUrl: string | null;
  packages: SellerOfferPackage[];
  methods: SellerOfferMethod[];
}

export interface SellerOrderPackage {
  id: string;
  code: string;
  name: string;
  coins: number;
  priceUsdMinor: number;
}

/** Siparişe bağlı otomatik ödeme kaydı (kart/kripto). */
export interface SellerOrderPayment {
  id: string;
  provider: string;
  /** pending | requires_action | paid | failed | cancelled | refunded */
  status: string;
  /** Yalnızca ödeme beklenirken dolu; ödeme alınınca sunucu boşaltır. */
  checkoutUrl: string | null;
  amountMinor: number;
  currency: string;
  environment: string;
  expiresAt: string | null;
}

/** Sohbetteki sipariş kartı: oluşturma/onay/iptal anındaki özet. */
export interface SellerOrderPayload {
  type: 'order';
  orderId: string;
  orderNo: number;
  /** Mesaj gövdesi sunucuda bu dil koduna göre yazıldıysa o kod; yoksa null. */
  lang: string | null;
  status: SellerOrderStatus;
  package: SellerOrderPackage;
  method: string;
  methodTitle: string | null;
  instructions: string | null;
  /** Ödeme bilgileri (IBAN, hesap adı vb.) anahtar → değer. */
  details: Record<string, string>;
  createdAt: string | null;
  completedAt: string | null;
  cancelReason: string | null;
  /** Kart/kripto siparişlerinde otomatik ödeme bağlantısı; yoksa null. */
  payment: SellerOrderPayment | null;
}

export type SellerOffer = SellerOfferPayload | SellerOrderPayload;

/** `seller_public_list` satırı (cüzdan ekranındaki kart için). */
export interface PublicSeller {
  id: string;
  userId: string;
  displayName: string;
  titleLabel: string;
  username: string | null;
  avatarUrl: string | null;
}

/** `seller_start_order` yanıtı. */
export interface SellerOrderStartResult {
  orderId: string;
  orderNo: number;
  messageId: string | null;
  conversationId: string;
  /** Aynı paket + yöntem için 15 dakika içinde açık sipariş varsa true. */
  existing: boolean;
  payload: SellerOrderPayload | null;
}

/** Cüzdan hızlı satın alma: ödeme bekleyen sipariş + ait olduğu sohbet. */
export interface SellerOpenOrder {
  conversationId: string;
  sellerId: string;
  order: SellerOrderPayload;
}
