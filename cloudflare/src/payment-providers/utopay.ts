import {
  type CreateCheckoutInput,
  type CreatedOrder,
  type PaymentAdapter,
  type ProviderEnv,
  type ProviderOrderStatus,
  type TestConnectionResult,
  type WebhookEvent,
  type WebhookVerification,
  ProviderOrderNotCreatedError,
} from "./types";

/**
 * UTOPAY API v1 adaptörü.
 *
 * - Gizli anahtar yalnızca Worker ortamından okunur; yanıtlara/loglara yazılmaz.
 * - Test anahtarı (utopay_sk_test_…) ile canlı anahtar (utopay_sk_live_…)
 *   hiçbir koşulda birbirinin yerine kullanılmaz.
 * - Webhook imzası ham gövde üzerinden HMAC-SHA256 ile doğrulanır
 *   (x-utopay-signature: t=…,v1=…).
 */

const DEFAULT_BASE = "https://api.utopay.app";
const SIGNATURE_TOLERANCE_SECONDS = 300;
const REQUEST_TIMEOUT_MS = 15_000;

function apiBase(env: ProviderEnv): string {
  const raw = (env.UTOPAY_API_BASE ?? DEFAULT_BASE).trim().replace(/\/+$/, "");
  return /^https:\/\//i.test(raw) ? raw : DEFAULT_BASE;
}

function testKey(env: ProviderEnv): string | null {
  const key = env.UTOPAY_SECRET_KEY?.trim() ?? "";
  return key.startsWith("utopay_sk_test_") ? key : null;
}

function liveKey(env: ProviderEnv): string | null {
  // Canlı anahtar ayrıca açık bir sunucu anahtarıyla etkinleştirilmelidir.
  if ((env.UTOPAY_LIVE_ENABLED ?? "").trim().toLowerCase() !== "true") return null;
  const key = env.UTOPAY_LIVE_SECRET_KEY?.trim() ?? "";
  return key.startsWith("utopay_sk_live_") ? key : null;
}

function keyForMode(env: ProviderEnv, mode: "test" | "live"): string | null {
  return mode === "test" ? testKey(env) : liveKey(env);
}

function toMinor(value: unknown): number | null {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

function isoFromMs(value: unknown): string | null {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(num) || num <= 0) return null;
  const date = new Date(num);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function mapStatus(value: unknown): ProviderOrderStatus["status"] {
  switch (typeof value === "string" ? value.trim().toLowerCase() : "") {
    case "pending":
      return "pending";
    case "paid":
      return "paid";
    case "failed":
      return "failed";
    case "expired":
      return "expired";
    case "underpaid":
      return "underpaid";
    default:
      return "unknown";
  }
}

function isTestOrder(orderId: string, flag: unknown): boolean {
  return flag === true || orderId.startsWith("ord_test_");
}

function sanitizeError(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text.slice(0, 160);
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * UTOPAY barındırılan sayfasında kart sekmesinin doğrulanmış sağlayıcı
 * sırası. Stix (`applepay` / `creditcard`) Türkiye'de sayfayı açsa da
 * Stripe Crypto Onramp'ta "No payment methods are available" çıkmazına
 * düşürüyor; `rampnetwork` bağlantı kuramıyor, `coinbase` Türkiye'den
 * kullanılamıyor. Stripe gerçekten desteklenen ülkelerde ilk tercih; kalan
 * ülkelerde UTOPAY'ın `transak` yönlendirmesi (thirdweb Pay) kart/Apple Pay
 * akışını açan tek kanal.
 */
const CARD_PROVIDER_ORDER = ["stripe", "transak"] as const;
type CardProviderId = (typeof CARD_PROVIDER_ORDER)[number];

function normalizeCountry(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(value) || value === "XX") return null;
  return value;
}

async function fetchActiveProviderIds(
  env: ProviderEnv,
  amountMinor: number,
  currency: string,
  country: string | null
): Promise<string[]> {
  const query = new URLSearchParams({
    amount: Number((amountMinor / 100).toFixed(2)).toString(),
    currency: currency.toUpperCase(),
  });
  if (country) query.set("country", country);

  let response: Response;
  try {
    response = await fetchWithTimeout(`${apiBase(env)}/v1/providers?${query.toString()}`, {
      method: "GET",
      headers: { accept: "application/json" },
    });
  } catch {
    throw new ProviderOrderNotCreatedError("card_route_lookup_failed", true, 502);
  }
  if (!response.ok) {
    throw new ProviderOrderNotCreatedError("card_route_lookup_failed", true, 502);
  }
  const payload = (await response.json().catch(() => null)) as { providers?: unknown } | null;
  const rows = Array.isArray(payload?.providers) ? payload.providers : [];
  const ids: string[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as { id?: unknown; status?: unknown };
    const id = typeof record.id === "string" ? record.id.trim().toLowerCase() : "";
    const status = typeof record.status === "string" ? record.status.trim().toLowerCase() : "";
    if (id && (!status || status === "active")) ids.push(id);
  }
  return ids;
}

function pickCardProvider(providerIds: string[]): CardProviderId | null {
  const listed = new Set(providerIds);
  for (const id of CARD_PROVIDER_ORDER) {
    if (listed.has(id)) return id;
  }
  return null;
}

/** Ülke/tutar için UTOPAY'da doğrulanmış kart sağlayıcısını döner; yoksa null. */
export async function resolveUtopayCardProvider(
  env: ProviderEnv,
  input: { amountMinor: number; currency: string; buyerCountry?: string | null }
): Promise<CardProviderId | null> {
  const ids = await fetchActiveProviderIds(
    env,
    input.amountMinor,
    input.currency,
    normalizeCountry(input.buyerCountry)
  );
  return pickCardProvider(ids);
}

/**
 * Sipariş bağlantısını seçilen kart sağlayıcısına doğrudan yönlendirir
 * (`/pay/:id/go?provider=…`). UTOPAY bu adresi mevcut bir siparişte de kabul
 * ediyor; dil parametresi korunur.
 */
export function withUtopayCardProvider(url: string, provider: string): string {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\/pay\/(ord_[A-Za-z0-9_-]+)(?:\/go)?$/);
    if (!match) return url;
    parsed.pathname = `/pay/${match[1]}/go`;
    parsed.searchParams.set("provider", provider);
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Açık bir UTOPAY kart siparişinin bağlantısını doğrulanmış sağlayıcıya
 * yönlendirir. Sağlayıcı yoksa null (çıkmaz sokak bağlantı kullanılmamalı).
 */
export async function steerUtopayCardCheckoutUrl(
  env: ProviderEnv,
  input: {
    checkoutUrl: string;
    amountMinor: number;
    currency: string;
    buyerCountry?: string | null;
  }
): Promise<string | null> {
  const target = new URL(input.checkoutUrl);
  if (target.origin !== new URL(apiBase(env)).origin || target.username || target.password ||
      !/^\/pay\/ord_[A-Za-z0-9_-]+(?:\/go)?$/.test(target.pathname)) return null;
  const provider = await resolveUtopayCardProvider(env, input);
  if (!provider) return null;
  return withUtopayCardProvider(input.checkoutUrl, provider);
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}

async function sha256Hex(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Panelde gösterilen whsec_… ve sipariş başına türetilmiş anahtar kabul edilir. */
async function signatureSecrets(env: ProviderEnv): Promise<string[]> {
  const secrets: string[] = [];
  const panel = env.UTOPAY_WEBHOOK_SECRET?.trim() ?? "";
  if (panel) secrets.push(panel);
  for (const key of [testKey(env), liveKey(env)]) {
    if (key) secrets.push(await sha256Hex(key));
  }
  return secrets;
}

function parseSignature(header: string | null): {
  timestamp: number | null;
  signatures: string[];
} {
  if (!header) return { timestamp: null, signatures: [] };
  const signatures: string[] = [];
  let timestamp: number | null = null;
  for (const part of header.split(",")) {
    const [rawKey, ...rest] = part.split("=");
    const key = rawKey?.trim();
    const value = rest.join("=").trim();
    if (key === "t" && /^\d{1,12}$/.test(value)) timestamp = Number(value);
    else if (key === "v1" && /^[0-9a-f]{32,128}$/i.test(value)) signatures.push(value.toLowerCase());
  }
  return { timestamp, signatures };
}

export function createUtopayAdapter(env: ProviderEnv): PaymentAdapter {
  return {
    code: "utopay",

    isConfigured(mode) {
      return Boolean(keyForMode(env, mode));
    },

    async createCheckout(input: CreateCheckoutInput): Promise<CreatedOrder> {
      const key = keyForMode(env, input.mode);
      if (!key) {
        throw new ProviderOrderNotCreatedError("provider_not_configured", true, 503);
      }
      if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
        throw new ProviderOrderNotCreatedError("invalid_amount", true, 400);
      }

      // Kart kanalı: alıcının ülkesinde/tutarında gerçekten çalışan sağlayıcı
      // yoksa sipariş açmadan reddet (Stix'in çıkmaz sayfasına göndermeyiz).
      let cardProvider: CardProviderId | null = null;
      if (input.preferredRail !== "crypto") {
        cardProvider = await resolveUtopayCardProvider(env, input);
        if (!cardProvider) {
          throw new ProviderOrderNotCreatedError("card_unavailable", true, 409);
        }
      }

      let response: Response;
      try {
        response = await fetchWithTimeout(`${apiBase(env)}/v1/payments`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${key}`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({
            amount: Number((input.amountMinor / 100).toFixed(2)),
            currency: input.currency.toUpperCase(),
            description: input.description,
            ...(input.email ? { email: input.email } : {}),
            success_url: input.successUrl,
            cancel_url: input.cancelUrl,
            // Yöntemi sipariş açılırken bildir. Kart reddinde kullanıcıyı
            // kripto transferi bekleyen bir ekrana düşürme.
            payment_methods: input.preferredRail === "crypto" ? "crypto" : "cards",
            ...(cardProvider ? { provider: cardProvider } : {}),
          }),
        });
      } catch {
        // Ağ hatasında sipariş oluşmuş olabilir; otomatik tekrar/failover yapılmaz.
        throw new ProviderOrderNotCreatedError("provider_unreachable", false, 502);
      }

      const text = await response.text();
      let payload: Record<string, unknown> | null = null;
      try {
        payload = text ? (JSON.parse(text) as Record<string, unknown>) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const definitive =
          response.status >= 400 && response.status < 500 && response.status !== 429;
        const message =
          sanitizeError(payload?.error) || `provider_http_${response.status}`;
        throw new ProviderOrderNotCreatedError(message, definitive, response.status);
      }
      if (!payload) {
        throw new ProviderOrderNotCreatedError("provider_invalid_response", false, 502);
      }

      const orderId = typeof payload.id === "string" ? payload.id.trim() : "";
      const checkoutUrl = typeof payload.checkout_url === "string" ? payload.checkout_url.trim() : "";
      if (!orderId || !/^https:\/\//i.test(checkoutUrl)) {
        throw new ProviderOrderNotCreatedError("provider_invalid_response", false, 502);
      }

      const test = isTestOrder(orderId, payload.is_test);
      if (test !== (input.mode === "test")) {
        // Test/canlı karışması hiçbir koşulda kabul edilmez.
        throw new ProviderOrderNotCreatedError("provider_mode_mismatch", false, 409);
      }

      // Sağlayıcı istenen yöntemi reddettiyse /go ekleyip zorlamayız.
      // Bu durumda oluşan siparişi yine kaydedip müşteriye URL vermeyiz.
      const target = new URL(checkoutUrl);
      if (target.origin !== new URL(apiBase(env)).origin || target.username || target.password ||
          !/^ord_[A-Za-z0-9_-]{3,120}$/.test(orderId) ||
          (test && target.pathname !== `/sandbox/${orderId}`) ||
          (!test && !cardProvider && target.pathname !== `/pay/${orderId}`)) {
        throw new ProviderOrderNotCreatedError("provider_invalid_response", false, 502);
      }
      const cardUnavailable = Boolean(cardProvider && !test && (
        target.pathname !== `/pay/${orderId}/go` ||
        target.searchParams.getAll("provider").join(",") !== cardProvider
      ));
      return {
        providerOrderId: orderId,
        checkoutUrl,
        cardUnavailable,
        mode: input.mode,
        test,
        expiresAt: isoFromMs(payload.expires_at),
      };
    },

    async fetchOrder(providerOrderId: string, mode: "test" | "live"): Promise<ProviderOrderStatus> {
      const key = keyForMode(env, mode);
      if (!key) throw new ProviderOrderNotCreatedError("provider_not_configured", true, 503);
      if (!/^ord_[A-Za-z0-9_-]{3,120}$/.test(providerOrderId)) {
        throw new ProviderOrderNotCreatedError("invalid_order", true, 400);
      }

      let response: Response;
      try {
        response = await fetchWithTimeout(
          `${apiBase(env)}/v1/payments/${encodeURIComponent(providerOrderId)}`,
          {
            method: "GET",
            headers: { authorization: `Bearer ${key}`, accept: "application/json" },
          }
        );
      } catch {
        throw new ProviderOrderNotCreatedError("provider_unreachable", false, 502);
      }
      if (!response.ok) {
        throw new ProviderOrderNotCreatedError(
          `provider_http_${response.status}`,
          response.status >= 400 && response.status < 500 && response.status !== 429,
          response.status
        );
      }
      const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!payload || payload.id !== providerOrderId) {
        throw new ProviderOrderNotCreatedError("provider_invalid_response", false, 502);
      }
      const test = isTestOrder(payload.id, payload.is_test);
      if (test !== (mode === "test")) {
        throw new ProviderOrderNotCreatedError("provider_mode_mismatch", false, 409);
      }
      return {
        providerOrderId: payload.id,
        status: mapStatus(payload.status),
        amountMinor: toMinor(payload.amount),
        currency: typeof payload.currency === "string" ? payload.currency.toUpperCase() : null,
        test,
        expiresAt: isoFromMs(payload.expires_at),
      };
    },

    async verifyWebhook(
      rawBody: string,
      signatureHeader: string | null
    ): Promise<WebhookVerification> {
      const secrets = await signatureSecrets(env);
      if (secrets.length === 0) return { ok: false, reason: "not_configured" };
      if (!signatureHeader) return { ok: false, reason: "missing_signature" };

      const { timestamp, signatures } = parseSignature(signatureHeader);
      if (timestamp === null || signatures.length === 0) {
        return { ok: false, reason: "malformed_signature" };
      }
      const now = Math.floor(Date.now() / 1000);
      if (Math.abs(now - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
        return { ok: false, reason: "stale_timestamp" };
      }

      const payload = `${timestamp}.${rawBody}`;
      for (const secret of secrets) {
        const expected = await hmacHex(secret, payload);
        for (const candidate of signatures) {
          if (timingSafeEqualHex(expected, candidate)) return { ok: true, reason: "ok" };
        }
      }
      return { ok: false, reason: "invalid_signature" };
    },

    parseWebhook(rawBody: string, eventHeader: string | null): WebhookEvent | null {
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        return null;
      }
      if (!body || typeof body !== "object") return null;

      const event =
        (typeof body.event === "string" && body.event.trim()) ||
        (typeof eventHeader === "string" && eventHeader.trim()) ||
        "";
      if (!event) return null;

      const data =
        body.data && typeof body.data === "object"
          ? (body.data as Record<string, unknown>)
          : null;
      const order =
        data?.order && typeof data.order === "object"
          ? (data.order as Record<string, unknown>)
          : data;
      if (!order) return null;

      const orderId =
        (typeof order.id === "string" && order.id.trim()) ||
        (typeof order.order_id === "string" && order.order_id.trim()) ||
        "";
      if (!orderId) return null;

      const status: ProviderOrderStatus["status"] =
        event === "payment.succeeded"
          ? "paid"
          : event === "payment.failed"
            ? "failed"
            : event === "payment.expired"
              ? "expired"
              : event === "payment.underpaid"
                ? "underpaid"
                : mapStatus(order.status);

      return {
        event,
        orderId,
        status,
        amountMinor: toMinor(order.amount),
        currency: typeof order.currency === "string" ? order.currency.toUpperCase() : null,
        test: isTestOrder(orderId, order.is_test),
        createdAt: isoFromMs(body.created_at) ?? isoFromMs(order.created_at),
      };
    },

    async testConnection(): Promise<TestConnectionResult> {
      const mode: "test" | "live" | null = testKey(env) ? "test" : liveKey(env) ? "live" : null;
      if (!mode) {
        return { ok: false, latencyMs: null, mode: null, error: "utopay_key_missing" };
      }
      const key = keyForMode(env, mode);
      if (!key) {
        return { ok: false, latencyMs: null, mode, error: "utopay_key_missing" };
      }
      const started = Date.now();
      try {
        // Salt-okunur çağrı: ödeme oluşturmadan anahtarı ve ağı doğrular.
        const response = await fetchWithTimeout(`${apiBase(env)}/v1/payments?limit=1`, {
          method: "GET",
          headers: { authorization: `Bearer ${key}`, accept: "application/json" },
        });
        const latencyMs = Date.now() - started;
        if (response.ok) return { ok: true, latencyMs, mode, error: null };
        return {
          ok: false,
          latencyMs,
          mode,
          error: response.status === 401 ? "invalid_key" : `http_${response.status}`,
        };
      } catch {
        return { ok: false, latencyMs: Date.now() - started, mode, error: "unreachable" };
      }
    },
  };
}
