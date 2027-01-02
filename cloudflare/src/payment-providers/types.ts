/**
 * Ödeme sağlayıcısı adaptör sözleşmesi.
 *
 * Her sağlayıcı kendi dosyasında, yalnızca bu arayüzü uygular. Yönlendirme,
 * idempotency, coin yükleme ve admin kayıtları ortak katmanda tutulur; böylece
 * yeni bir sağlayıcı eklemek mevcut olanları etkilemez.
 */

export interface ProviderEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  PUBLIC_SITE_URL?: string;
  /** UTOPAY test gizli anahtarı: utopay_sk_test_… (yalnızca sunucu). */
  UTOPAY_SECRET_KEY?: string;
  /** UTOPAY canlı gizli anahtarı: utopay_sk_live_… (varsayılan olarak kapalı). */
  UTOPAY_LIVE_SECRET_KEY?: string;
  /** UTOPAY panelindeki webhook imza anahtarı: whsec_… */
  UTOPAY_WEBHOOK_SECRET?: string;
  UTOPAY_API_BASE?: string;
  /** Canlı anahtar kullanımı için ek sunucu emniyeti; "true" değilse live reddedilir. */
  UTOPAY_LIVE_ENABLED?: string;
  /** SHOPIER webhook subscription token'ı: Shopier-Signature HMAC anahtarı (yalnızca sunucu). */
  SHOPIER_WEBHOOK_TOKEN?: string;
}

export interface CreateCheckoutInput {
  amountMinor: number;
  currency: string;
  email: string | null;
  description: string;
  successUrl: string;
  cancelUrl: string;
  method: string;
  /**
   * Alıcının arayüzde seçtiği kanal. Yönlendirme anahtarı (`method`) değildir:
   * ödeme raporu ve sağlayıcı rotası `method`'a bağlı kaldığı için ikisi ayrı
   * tutulur. Uygun olmadığı sağlayıcıda yoksa alan sessizce yok sayılır.
   */
  preferredRail?: "card" | "crypto" | null;
  /**
   * Alıcının IP ülkesi (Cloudflare `cf-ipcountry`). Sağlayıcı, ülkeye göre
   * çalışan ödeme yöntemini seçmek için kullanır; boşsa sağlayıcının kendi
   * coğrafi varsayımına bırakılır.
   */
  buyerCountry?: string | null;
  mode: "test" | "live";
}

export interface CreatedOrder {
  providerOrderId: string;
  cardUnavailable?: boolean;
  checkoutUrl: string;
  mode: "test" | "live";
  test: boolean;
  expiresAt: string | null;
}

export interface ProviderOrderStatus {
  providerOrderId: string;
  status: "pending" | "paid" | "failed" | "expired" | "underpaid" | "unknown";
  amountMinor: number | null;
  currency: string | null;
  test: boolean;
  expiresAt: string | null;
}

export interface WebhookEvent {
  event: string;
  orderId: string;
  status: ProviderOrderStatus["status"];
  amountMinor: number | null;
  currency: string | null;
  test: boolean;
  createdAt: string | null;
}

export interface WebhookVerification {
  ok: boolean;
  reason:
    | "ok"
    | "missing_signature"
    | "malformed_signature"
    | "stale_timestamp"
    | "invalid_signature"
    | "not_configured";
}

export interface TestConnectionResult {
  ok: boolean;
  latencyMs: number | null;
  mode: "test" | "live" | null;
  error: string | null;
}

export interface PaymentAdapter {
  code: string;
  /** Mevcut moda göre gizli anahtar var mı? */
  isConfigured(mode: "test" | "live"): boolean;
  createCheckout(input: CreateCheckoutInput): Promise<CreatedOrder>;
  fetchOrder(providerOrderId: string, mode: "test" | "live"): Promise<ProviderOrderStatus>;
  verifyWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookVerification>;
  parseWebhook(rawBody: string, eventHeader: string | null): WebhookEvent | null;
  testConnection(): Promise<TestConnectionResult>;
}

/** Sağlayıcı isteği kesin olarak sipariş oluşturmadıysa failover güvenlidir. */
export class ProviderOrderNotCreatedError extends Error {
  definitive: boolean;
  status: number;
  constructor(message: string, definitive: boolean, status = 502) {
    super(message);
    this.name = "ProviderOrderNotCreatedError";
    this.definitive = definitive;
    this.status = status;
  }
}
