import { fetchProfileRow, istanbulTimestamp, sendTelegramText } from "./telegram";
import { normalizeCampaignCode } from "./campaignCode";

/**
 * Web ödeme altyapısı: Stripe Checkout (coin paketleri + VIP abonelik),
 * imzalı Stripe webhook doğrulaması, anında coin/VIP yükleme ve Telegram
 * satın alma bildirimi.
 *
 * Güvenlik ilkeleri:
 * - Coin/VIP bakiyesi hiçbir zaman istemci yanıtına güvenilerek yazılmaz.
 * - Checkout oturumu fiyatı sunucudaki coin_packages / vip_prices kaydından
 *   okunur; istemciden tutar/coin kabul edilmez.
 * - Webhook imzası (Stripe-Signature HMAC-SHA256), livemode eşleşmesi, tutar,
 *   para birimi ve metadata sahipliği doğrulanır.
 * - Tüm yazımlar service_role RPC'leri üzerinden idempotent yürür.
 */

export interface PaymentsEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Virgülle ayrılmış Stripe payment_method_types (örn. card,alipay,link).
   *  Boşsa Stripe hesabının uygun/etkin ödeme yöntemleri dinamik gösterilir. */
  STRIPE_PAYMENT_METHOD_TYPES?: string;
  /** sigochat.com dönüş adresleri için kök URL. */
  PUBLIC_SITE_URL?: string;
  /** Yalnızca test amaçlı Stripe API kökü. */
  STRIPE_API_BASE?: string;
  /** UTOPAY test gizli anahtarı (utopay_sk_test_…); canlı anahtar ayrı tutulur. */
  UTOPAY_SECRET_KEY?: string;
  /** UTOPAY canlı gizli anahtarı (utopay_sk_live_…); ayrıca UTOPAY_LIVE_ENABLED gerekir. */
  UTOPAY_LIVE_SECRET_KEY?: string;
  UTOPAY_WEBHOOK_SECRET?: string;
  UTOPAY_API_BASE?: string;
  UTOPAY_LIVE_ENABLED?: string;
  /** "utopay" ise uygulama merkezi /payments/charge akışını kullanır. */
  PAYMENTS_PRIMARY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Play Billing doğrulaması (androidpublisher) için servis hesabı. */
  GOOGLE_PLAY_SA_EMAIL?: string;
  GOOGLE_PLAY_SA_PRIVATE_KEY?: string;
}

export interface PaymentsAuthUser {
  id: string;
  email: string | null;
  accessToken: string;
}

type JsonRecord = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_SITE_URL = "https://sigochat.com";
const STRIPE_API_DEFAULT = "https://api.stripe.com";
const SIGNATURE_TOLERANCE_SECONDS = 300;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, x-file-name, x-folder",
  "Access-Control-Max-Age": "86400",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

class StripeApiError extends Error {
  status: number;
  code: string | null;
  constructor(message: string, status = 502, code: string | null = null) {
    super(message);
    this.name = "StripeApiError";
    this.status = status;
    this.code = code;
  }
}

class WebhookError extends Error {
  status: number;
  code: string;
  constructor(code: string, status = 400) {
    super(code);
    this.name = "WebhookError";
    this.code = code;
    this.status = status;
  }
}

function cleanText(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeMetadata(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, raw] of Object.entries(value as JsonRecord)) {
    if (typeof raw === "string") out[key] = raw.slice(0, 500);
    else if (typeof raw === "number" || typeof raw === "boolean") out[key] = String(raw);
  }
  return out;
}

function stripeSiteUrl(env: PaymentsEnv): string {
  const raw = (env.PUBLIC_SITE_URL ?? DEFAULT_SITE_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return DEFAULT_SITE_URL;
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

function stripeMode(env: PaymentsEnv): "live" | "test" | null {
  const secret = env.STRIPE_SECRET_KEY ?? "";
  if (!secret) return null;
  return secret.startsWith("sk_live_") || secret.startsWith("rk_live_") ? "live" : "test";
}

function isStripeConfigured(env: PaymentsEnv): boolean {
  return Boolean(
    env.STRIPE_SECRET_KEY &&
      env.STRIPE_WEBHOOK_SECRET &&
      env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function utopayKeyForMode(env: PaymentsEnv, mode: "live" | "test"): string | null {
  if (mode === "live") {
    const key = env.UTOPAY_LIVE_SECRET_KEY?.trim() ?? "";
    if ((env.UTOPAY_LIVE_ENABLED ?? "").trim().toLowerCase() !== "true") return null;
    return key.startsWith("utopay_sk_live_") ? key : null;
  }
  const key = env.UTOPAY_SECRET_KEY?.trim() ?? "";
  return key.startsWith("utopay_sk_test_") ? key : null;
}

function utopayMode(env: PaymentsEnv): "live" | "test" | null {
  if (utopayKeyForMode(env, "live")) return "live";
  if (utopayKeyForMode(env, "test")) return "test";
  return null;
}

function isUtopayConfigured(env: PaymentsEnv, mode?: "live" | "test" | null): boolean {
  const resolved = mode ?? utopayMode(env);
  if (!resolved) return false;
  return Boolean(
    utopayKeyForMode(env, resolved) &&
      env.SUPABASE_SERVICE_ROLE_KEY &&
      (env.UTOPAY_WEBHOOK_SECRET?.trim() ?? "") !== ""
  );
}

function configuredMethods(env: PaymentsEnv): string[] | "automatic" {
  const raw = (env.STRIPE_PAYMENT_METHOD_TYPES ?? "").trim();
  if (!raw) return "automatic";
  const list = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => /^[a-z0-9_]+$/.test(item));
  return list.length > 0 ? [...new Set(list)] : "automatic";
}

/* ------------------------------------------------------------------------- */
/* Supabase service_role yardımcıları                                         */
/* ------------------------------------------------------------------------- */

function serviceKey(env: PaymentsEnv): string {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("supabase_service_role_missing");
  return key;
}

async function supabaseSelect<T>(
  env: PaymentsEnv,
  table: string,
  query: string
): Promise<T[]> {
  const key = serviceKey(env);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 500);
    throw new Error(`supabase_select_failed:${table}:${res.status}:${body}`);
  }
  const rows = (await res.json().catch(() => null)) as T[] | null;
  return Array.isArray(rows) ? rows : [];
}

async function supabaseRpcService<T = JsonRecord>(
  env: PaymentsEnv,
  fn: string,
  args: Record<string, unknown>
): Promise<T> {
  const key = serviceKey(env);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "message" in body
        ? String((body as { message?: unknown }).message ?? "")
        : JSON.stringify(body ?? {}).slice(0, 300);
    throw new Error(message || `supabase_rpc_failed:${fn}:${res.status}`);
  }
  return body as T;
}

async function claimPaymentEvent(
  env: PaymentsEnv,
  eventId: string,
  eventType: string
): Promise<boolean> {
  const key = serviceKey(env);
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/payment_events?on_conflict=provider,event_id`,
    {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify([
        {
          provider: "stripe",
          event_id: eventId.slice(0, 200),
          payment_id: null,
          event_type: eventType.slice(0, 200),
        },
      ]),
    }
  );
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`payment_event_claim_failed:${res.status}:${body}`);
  }
  const rows = (await res.json().catch(() => null)) as unknown[] | null;
  return Array.isArray(rows) && rows.length > 0;
}

async function attachPaymentEvent(
  env: PaymentsEnv,
  eventId: string,
  paymentId: string
): Promise<void> {
  if (!UUID_PATTERN.test(paymentId)) return;
  try {
    const key = serviceKey(env);
    await fetch(
      `${env.SUPABASE_URL}/rest/v1/payment_events?provider=eq.stripe&event_id=eq.${encodeURIComponent(
        eventId
      )}`,
      {
        method: "PATCH",
        headers: {
          apikey: key,
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
          prefer: "return=minimal",
        },
        body: JSON.stringify({ payment_id: paymentId }),
      }
    );
  } catch {
    // Kayıt izi ikincil; asıl işlem başarısını etkilemez.
  }
}

async function releasePaymentEvent(env: PaymentsEnv, eventId: string): Promise<void> {
  try {
    const key = serviceKey(env);
    await fetch(
      `${env.SUPABASE_URL}/rest/v1/payment_events?provider=eq.stripe&event_id=eq.${encodeURIComponent(
        eventId
      )}`,
      {
        method: "DELETE",
        headers: {
          apikey: key,
          authorization: `Bearer ${key}`,
          prefer: "return=minimal",
        },
      }
    );
  } catch {
    // Serbest bırakma başarısız olursa Stripe tekrar denemesi olayı atlar;
    // asıl RPC'ler zaten idempotenttir.
  }
}

/* ------------------------------------------------------------------------- */
/* Stripe API yardımcıları                                                    */
/* ------------------------------------------------------------------------- */

function encodeStripeParams(params: Record<string, unknown>): URLSearchParams {
  const search = new URLSearchParams();
  const add = (key: string, value: unknown): void => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => add(`${key}[${index}]`, item));
      return;
    }
    if (typeof value === "object") {
      for (const [childKey, childValue] of Object.entries(value as JsonRecord)) {
        add(`${key}[${childKey}]`, childValue);
      }
      return;
    }
    search.append(key, String(value));
  };
  for (const [key, value] of Object.entries(params)) add(key, value);
  return search;
}

async function stripeRequest<T = JsonRecord>(
  env: PaymentsEnv,
  method: "GET" | "POST",
  path: string,
  params?: Record<string, unknown>,
  options: { idempotencyKey?: string } = {}
): Promise<T> {
  const secret = env.STRIPE_SECRET_KEY;
  if (!secret) throw new StripeApiError("stripe_not_configured", 503, "stripe_not_configured");
  const base = (env.STRIPE_API_BASE ?? STRIPE_API_DEFAULT).trim().replace(/\/+$/, "");
  const headers: Record<string, string> = {
    authorization: `Bearer ${secret}`,
  };
  let url = `${base}${path}`;
  let body: string | undefined;
  if (method === "GET") {
    if (params) {
      const query = encodeStripeParams(params).toString();
      if (query) url += `?${query}`;
    }
  } else {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = encodeStripeParams(params ?? {}).toString();
  }
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body });
  } catch (err) {
    throw new StripeApiError(
      err instanceof Error ? err.message.slice(0, 200) : "stripe_unreachable",
      502,
      "stripe_unreachable"
    );
  }
  const payload = (await res.json().catch(() => null)) as JsonRecord | null;
  if (!res.ok) {
    const error = (payload?.error ?? {}) as JsonRecord;
    throw new StripeApiError(
      cleanText(error.message, 300) || `stripe_http_${res.status}`,
      res.status,
      cleanText(error.code, 80) || null
    );
  }
  return (payload ?? {}) as T;
}

interface StripeCheckoutSession {
  id?: string;
  mode?: string;
  payment_status?: string;
  status?: string | null;
  amount_total?: number | null;
  amount_subtotal?: number | null;
  currency?: string | null;
  payment_intent?: string | { id?: string } | null;
  subscription?: string | { id?: string } | null;
  metadata?: Record<string, string> | null;
  customer_email?: string | null;
  customer_details?: { email?: string | null; address?: { country?: string | null; city?: string | null } | null } | null;
  created?: number;
  url?: string | null;
}

interface StripeSubscriptionItem {
  current_period_start?: number;
  current_period_end?: number;
  price?: {
    id?: string;
    currency?: string;
    unit_amount?: number | null;
    recurring?: { interval?: string; interval_count?: number } | null;
  } | null;
}

interface StripeSubscription {
  id?: string;
  status?: string;
  customer?: string | { id?: string } | null;
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  cancel_at?: number | null;
  canceled_at?: number | null;
  start_date?: number;
  created?: number;
  metadata?: Record<string, string> | null;
  items?: { data?: StripeSubscriptionItem[] | null } | null;
}

interface StripeInvoice {
  id?: string;
  subscription?: string | { id?: string } | null;
  parent?: { subscription_details?: { subscription?: string | null; metadata?: Record<string, string> | null } | null } | null;
  amount_paid?: number;
  amount_due?: number;
  currency?: string;
  paid?: boolean;
  billing_reason?: string | null;
  lines?: { data?: { period?: { start?: number; end?: number } | null }[] | null } | null;
}

interface StripeCharge {
  id?: string;
  payment_intent?: string | { id?: string } | null;
  amount?: number;
  amount_refunded?: number;
  refunded?: boolean;
  currency?: string;
  invoice?: string | { id?: string } | null;
  description?: string | null;
  metadata?: Record<string, string> | null;
  refunds?: { data?: { id?: string; amount?: number }[] | null } | null;
}

interface StripePaymentIntent {
  id?: string;
  payment_method_types?: string[];
  charges?: {
    data?: {
      payment_method_details?: {
        type?: string;
        card?: {
          brand?: string;
          last4?: string;
          wallet?: { type?: string | null } | null;
        } | null;
      } | null;
    }[] | null;
  } | null;
}

function stripeId(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === "string" ? id.trim() : "";
  }
  return "";
}

function isoFromUnix(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000).toISOString();
}

function isPaidStatus(status: unknown): boolean {
  const value = typeof status === "string" ? status.toLowerCase() : "";
  return value === "paid" || value === "no_payment_required";
}

/* ------------------------------------------------------------------------- */
/* İstemci konumu (Cloudflare geo + bağlantı IP)                              */
/* ------------------------------------------------------------------------- */

interface ClientOrigin {
  country: string | null;
  city: string | null;
  region: string | null;
  ip: string | null;
  source: string;
}

function extractOrigin(req: Request): ClientOrigin {
  const cf = ((req as unknown as { cf?: JsonRecord }).cf ?? {}) as JsonRecord;
  const cfCountry = cleanText(cf.country, 2).toUpperCase();
  const headerCountry = (req.headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
  const country = /^[A-Z]{2}$/.test(cfCountry)
    ? cfCountry
    : /^[A-Z]{2}$/.test(headerCountry)
      ? headerCountry
      : null;
  const city = cleanText(cf.city, 80) || null;
  const region = cleanText(cf.region, 80) || null;
  const forwarded = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  const ip = cleanText(req.headers.get("cf-connecting-ip") ?? forwarded, 64) || null;
  return { country, city, region, ip, source: "sigochat.com web" };
}

function originMetadata(origin: ClientOrigin): Record<string, string> {
  return {
    origin_country: origin.country ?? "",
    origin_city: origin.city ?? "",
    origin_region: origin.region ?? "",
    origin_ip: origin.ip ?? "",
    origin_source: origin.source,
  };
}

function originFromMetadata(metadata: Record<string, string>): ClientOrigin {
  return {
    country: cleanText(metadata.origin_country, 2).toUpperCase() || null,
    city: cleanText(metadata.origin_city, 80) || null,
    region: cleanText(metadata.origin_region, 80) || null,
    ip: cleanText(metadata.origin_ip, 64) || null,
    source: cleanText(metadata.origin_source, 80) || "sigochat.com web",
  };
}

function describeOrigin(origin: ClientOrigin): string {
  const parts: string[] = [];
  if (origin.country) parts.push(origin.country);
  if (origin.region && origin.region !== origin.city) parts.push(origin.region);
  if (origin.city) parts.push(origin.city);
  const place = parts.length > 0 ? parts.join(", ") : "bilinmiyor";
  const ip = origin.ip ? ` · IP: ${origin.ip}` : "";
  return `${place}${ip} (${origin.source})`;
}

/* ------------------------------------------------------------------------- */
/* Telegram satın alma bildirimleri                                           */
/* ------------------------------------------------------------------------- */

function formatMoney(minor: number, currency: string): string {
  const code = (currency || "usd").toUpperCase();
  try {
    const formatted = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(minor / 100);
    return `${formatted} ${code}`;
  } catch {
    return `${(minor / 100).toFixed(2)} ${code}`;
  }
}

function displayName(profile: Awaited<ReturnType<typeof fetchProfileRow>>): string {
  if (!profile) return "";
  const full = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
  return full ? ` (${full})` : "";
}

async function userLine(env: PaymentsEnv, userId: string): Promise<string[]> {
  const profile = await fetchProfileRow(env, userId).catch(() => null);
  const lines: string[] = [];
  if (profile?.username) {
    lines.push(`Kullanıcı: @${profile.username}${displayName(profile)}`);
  } else {
    lines.push("Kullanıcı: (profil okunamadı)");
  }
  lines.push(`Kullanıcı ID: ${userId}`);
  if (profile?.country_code) lines.push(`Profil ülkesi: ${profile.country_code}`);
  return lines;
}

async function notifyCoinPurchase(
  env: PaymentsEnv,
  input: {
    userId: string;
    paymentId: string;
    packageName: string;
    packageCode: string;
    baseCoins: number;
    bonusCoins: number;
    totalCoins: number;
    amountMinor: number;
    currency: string;
    providerPaymentId: string;
    methodLabel: string;
    origin: ClientOrigin;
  }
): Promise<void> {
  const lines = [
    "💰 Yeni coin satın alımı",
    ...(await userLine(env, input.userId)),
    `Paket: ${input.packageName || input.packageCode || "Coin paketi"}${
      input.packageCode ? ` [${input.packageCode}]` : ""
    }`,
    `Tutar: ${formatMoney(input.amountMinor, input.currency)}`,
    `Yüklenen coin: ${input.totalCoins.toLocaleString("en-US")} (baz ${input.baseCoins.toLocaleString(
      "en-US"
    )}${input.bonusCoins > 0 ? ` + bonus ${input.bonusCoins.toLocaleString("en-US")}` : ""})`,
    `Ödeme yöntemi: ${input.methodLabel}`,
    `Sağlayıcı: Stripe (web)`,
    `Ödeme kaydı: ${input.paymentId}`,
    `Stripe işlem: ${input.providerPaymentId}`,
    `Nereden: ${describeOrigin(input.origin)}`,
    `Zaman: ${istanbulTimestamp()} (UTC+3)`,
  ];
  const result = await sendTelegramText(env, lines.join("\n"));
  if (!result.ok) {
    console.warn("telegram_coin_purchase_notify_failed", { error: result.error });
  }
}

async function notifyVipEvent(
  env: PaymentsEnv,
  input: {
    userId: string;
    event: string;
    productName: string;
    productCode: string;
    amountMinor: number | null;
    currency: string | null;
    subscriptionId: string;
    origin: ClientOrigin;
  }
): Promise<void> {
  const label =
    input.event === "started"
      ? "⭐ Yeni VIP abonelik başladı"
      : input.event === "renewed"
        ? "⭐ VIP abonelik yenilendi"
        : input.event === "reactivated"
          ? "⭐ VIP abonelik yeniden aktif"
          : input.event === "cancelled"
            ? "⚠️ VIP abonelik iptal edildi"
            : input.event === "payment_failed"
              ? "⚠️ VIP ödeme başarısız"
              : input.event === "refunded" || input.event === "revoked"
                ? "↩️ VIP abonelik iade/iptal edildi"
                : "⭐ VIP abonelik güncellendi";
  const lines = [
    label,
    ...(await userLine(env, input.userId)),
    `Plan: ${input.productName || input.productCode}`,
  ];
  if (input.amountMinor !== null && input.currency) {
    lines.push(`Tutar: ${formatMoney(input.amountMinor, input.currency)}`);
  }
  lines.push("Sağlayıcı: Stripe (web abonelik)");
  lines.push(`Abonelik: ${input.subscriptionId}`);
  lines.push(`Nereden: ${describeOrigin(input.origin)}`);
  lines.push(`Zaman: ${istanbulTimestamp()} (UTC+3)`);
  const result = await sendTelegramText(env, lines.join("\n"));
  if (!result.ok) {
    console.warn("telegram_vip_notify_failed", { error: result.error, event: input.event });
  }
}

async function notifyPaymentReview(
  env: PaymentsEnv,
  input: {
    reason: string;
    paymentId: string;
    paymentStatus: string;
    userId: string;
    amountMinor: number;
    currency: string;
    providerPaymentId: string;
    origin: ClientOrigin;
  }
): Promise<void> {
  const lines = [
    "🚨 Stripe ödemesi manuel kontrol bekliyor",
    `Sebep: ${input.reason}`,
    ...(await userLine(env, input.userId)),
    `Tutar: ${formatMoney(input.amountMinor, input.currency)}`,
    `Sigo ödeme durumu: ${input.paymentStatus}`,
    `Ödeme kaydı: ${input.paymentId}`,
    `Stripe işlem: ${input.providerPaymentId}`,
    `Nereden: ${describeOrigin(input.origin)}`,
    `Zaman: ${istanbulTimestamp()} (UTC+3)`,
  ];
  const result = await sendTelegramText(env, lines.join("\n"));
  if (!result.ok) {
    console.warn("telegram_payment_review_notify_failed", { error: result.error });
  }
}

async function notifyRefundAlert(
  env: PaymentsEnv,
  input: {
    chargeId: string;
    paymentIntentId: string;
    paymentId: string | null;
    userId: string | null;
    amountMinor: number;
    currency: string;
    refundIds: string[];
  }
): Promise<void> {
  const lines = [
    "↩️ Stripe iadesi alındı — manuel kontrol gerekli",
    input.userId
      ? `Kullanıcı ID: ${input.userId}`
      : "Kullanıcı: (eşleşen Sigo ödemesi bulunamadı)",
  ];
  if (input.paymentId) lines.push(`Ödeme kaydı: ${input.paymentId}`);
  lines.push(`Tutar: ${formatMoney(input.amountMinor, input.currency)}`);
  lines.push(`Stripe charge: ${input.chargeId || "-"}`);
  if (input.paymentIntentId) lines.push(`Stripe PI: ${input.paymentIntentId}`);
  if (input.refundIds.length > 0) lines.push(`Refund: ${input.refundIds.join(", ")}`);
  lines.push(`Zaman: ${istanbulTimestamp()} (UTC+3)`);
  const result = await sendTelegramText(env, lines.join("\n"));
  if (!result.ok) {
    console.warn("telegram_refund_notify_failed", { error: result.error });
  }
}

/* ------------------------------------------------------------------------- */
/* İmza doğrulama                                                             */
/* ------------------------------------------------------------------------- */

function safeEqualHex(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (left.length !== right.length || left.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyStripeSignature(
  payload: string,
  header: string,
  secret: string
): Promise<boolean> {
  if (!header || !secret) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const rawPart of header.split(",")) {
    const part = rawPart.trim();
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (!/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > SIGNATURE_TOLERANCE_SECONDS) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${payload}`))
  );
  let expected = "";
  for (const byte of mac) expected += byte.toString(16).padStart(2, "0");
  return signatures.some((candidate) => safeEqualHex(candidate, expected));
}

/* ------------------------------------------------------------------------- */
/* Ödeme durumu / yapılandırma                                                */
/* ------------------------------------------------------------------------- */

interface RouteAvailabilityRow {
  method: string;
  priority: number;
  provider: {
    code: string;
    active: boolean;
    mode: string;
    live_approved: boolean;
  } | null;
}

interface ProviderAvailability {
  active: boolean;
  methods: string[];
  mode: "live" | "test";
}

/**
 * Admin panelindeki aktif/pasif ve test/live ayarlarını uygulama ödeme
 * seçeneklerine yansıtır. Sağlayıcı pasifse veya yönlendirmesi yoksa ödeme
 * yöntemi istemcide gösterilmez.
 */
async function loadProviderAvailability(env: PaymentsEnv): Promise<Record<string, ProviderAvailability>> {
  const availability: Record<string, ProviderAvailability> = {};
  try {
    const rows = await supabaseSelect<RouteAvailabilityRow>(
      env,
      "payment_routes",
      "active=eq.true&select=method,priority,provider:payment_providers!inner(code,active,mode,live_approved)&order=priority.asc"
    );
    for (const row of rows) {
      const provider = row.provider;
      if (!provider || !provider.active) continue;
      if (provider.mode !== "test" && !provider.live_approved) continue;
      const entry = availability[provider.code] ?? {
        active: false,
        methods: [],
        mode: provider.mode === "live" ? "live" : "test",
      };
      entry.active = true;
      if (provider.mode === "live") entry.mode = "live";
      if (!entry.methods.includes(row.method)) entry.methods.push(row.method);
      availability[provider.code] = entry;
    }
  } catch {
    // Şema hazır değilse veya DB geçici olarak erişilemezse ödeme seçeneği
    // gösterilmez; /payments/charge zaten sunucu tarafında aynı kontrolü yapar.
  }
  return availability;
}

export async function handlePaymentStatus(env: PaymentsEnv): Promise<Response> {
  const stripeReady = isStripeConfigured(env);
  const primary = (env.PAYMENTS_PRIMARY ?? "").trim().toLowerCase();
  // Stripe hazırsa ve birincil sağlayıcı Stripe ise ek DB sorgusu yapılmaz.
  const needsAvailability = primary === "utopay" || !stripeReady;
  const availability = needsAvailability ? await loadProviderAvailability(env) : {};
  const utopayProviderMode = availability.utopay?.mode ?? null;
  const utopayReady = isUtopayConfigured(env, utopayProviderMode);
  const utopayActive = utopayReady && availability.utopay?.active === true;
  const utopayMethods = availability.utopay?.methods ?? [];

  let provider: "stripe" | "utopay" | null = null;
  if (primary === "utopay") {
    // UTOPAY test birincilken pasife alınırsa Stripe'a düşüp gerçek tahsilat
    // yapılmaz; ödeme seçeneği tamamen gizlenir.
    provider = utopayActive ? "utopay" : null;
  } else if (stripeReady) {
    provider = "stripe";
  } else if (utopayActive) {
    provider = "utopay";
  }

  const configured = provider !== null;
  const mode = provider === "utopay"
    ? utopayProviderMode ?? utopayMode(env)
    : provider === "stripe"
      ? stripeMode(env)
      : null;
  let reason: string | null = null;
  if (!configured) {
    if (!env.SUPABASE_SERVICE_ROLE_KEY) reason = "supabase_service_role_missing";
    else if (utopayProviderMode && !isUtopayConfigured(env, utopayProviderMode)) {
      reason = utopayProviderMode === "live" ? "utopay_live_key_missing" : "utopay_test_key_missing";
    } else if (utopayProviderMode && (env.UTOPAY_WEBHOOK_SECRET?.trim() ?? "") === "") {
      reason = "utopay_webhook_secret_missing";
    } else if (primary === "utopay" && !utopayActive) {
      reason = "payment_provider_disabled";
    } else if (!env.STRIPE_SECRET_KEY && !env.UTOPAY_SECRET_KEY && !env.UTOPAY_LIVE_SECRET_KEY) {
      reason = "payment_provider_not_configured";
    } else {
      reason = "payment_provider_not_configured";
    }
  }
  // Play satır içi satın alma, web kasasından bağımsız bir kanaldır ve eksik
  // servis hesabı istemcide "genel hata" olarak görünür. Hazırlık durumu burada
  // açıkça raporlanır; Aksi halde /payments/play/verify sessizce 503 döner.
  const playEmail = (env.GOOGLE_PLAY_SA_EMAIL ?? "").trim();
  const playKey = env.GOOGLE_PLAY_SA_PRIVATE_KEY ?? "";
  const playReady = Boolean(playEmail && playKey && env.SUPABASE_SERVICE_ROLE_KEY);
  const playReason = playReady
    ? null
    : !playEmail || !playKey
      ? "google_play_service_account_missing"
      : "supabase_service_role_missing";

  return json({
    configured,
    provider,
    reason,
    mode,
    methods:
      provider === "utopay"
        ? utopayMethods.length > 0
          ? utopayMethods
          : ["card"]
        : provider === "stripe"
          ? configuredMethods(env)
          : [],
    providers: {
      stripe: { configured: stripeReady, mode: stripeMode(env) },
      utopay: {
        configured: utopayReady,
        available: utopayActive,
        mode: utopayProviderMode ?? utopayMode(env),
      },
      google_play: { configured: playReady, reason: playReason },
    },
  });
}

/* ------------------------------------------------------------------------- */
/* Checkout: coin paketi                                                      */
/* ------------------------------------------------------------------------- */

interface CoinPackageRow {
  id: string;
  code: string;
  name: string;
  price_minor: number;
  web_price_minor?: number | null;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
}

interface PaymentRow {
  id: string;
  user_id: string;
  package_id: string;
  provider: string;
  status: string;
  amount_minor: number;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins?: number | null;
  provider_payment_id?: string | null;
  paid_at?: string | null;
}

async function createCoinCheckout(
  env: PaymentsEnv,
  user: PaymentsAuthUser,
  packageId: string,
  origin: ClientOrigin,
  callId: string | null = null,
  campaignCode: string | null = null
): Promise<Response> {
  if (!isStripeConfigured(env)) return json({ error: "payment_not_configured" }, 503);
  const packages = await supabaseSelect<CoinPackageRow>(
    env,
    "coin_packages",
    `id=eq.${encodeURIComponent(packageId)}&web_visible=eq.true&or=(active.eq.true,web_only.eq.true)&select=id,code,name,price_minor,web_price_minor,currency,base_coins,bonus_coins,total_coins&limit=1`
  );
  const pkg = packages[0];
  if (!pkg || !UUID_PATTERN.test(pkg.id)) {
    return json({ error: "package_not_found" }, 404);
  }
  const currency = cleanText(pkg.currency, 3).toLowerCase();
  const amountMinor = pkg.web_price_minor ?? pkg.price_minor;
  if (!/^[a-z]{3}$/.test(currency) || !Number.isInteger(amountMinor) || amountMinor <= 0) {
    return json({ error: "invalid_package_price" }, 409);
  }

  const idempotencyKey = `stripe:${user.id}:${pkg.id}:${crypto.randomUUID()}`;
  let payment: PaymentRow;
  try {
    payment = await supabaseRpcService<PaymentRow>(env, "create_web_payment_record", {
      p_user_id: user.id,
      p_package_id: pkg.id,
      p_provider: "stripe",
      p_idempotency_key: idempotencyKey,
    });
  } catch (err) {
    console.warn("stripe_checkout_payment_record_failed", {
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    return json({ error: "payment_record_failed" }, 500);
  }
  if (!payment?.id) return json({ error: "payment_record_failed" }, 500);

  if (callId) {
    // Görüşme sırası paket satışı: ödeme aktif görüşmeye bağlanır. Bağlama
    // başarısız olsa da ödeme akışı kesilmez; satış sadece atfedilmez.
    try {
      await supabaseRpcService(env, "payments_attach_call", {
        p_payment_id: payment.id,
        p_call_id: callId,
        p_user_id: user.id,
      });
    } catch (err) {
      console.warn("stripe_checkout_call_attach_failed", {
        paymentId: payment.id,
        message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
      });
    }
  }

  if (campaignCode) {
    // Kampanya atfı ek bilgidir: bağlama başarısız olsa da ödeme akışı sürer.
    try {
      await supabaseRpcService(env, "payments_attach_campaign", {
        p_payment_id: payment.id,
        p_campaign_code: campaignCode,
        p_user_id: user.id,
      });
    } catch (err) {
      console.warn("stripe_checkout_campaign_attach_failed", {
        paymentId: payment.id,
        message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
      });
    }
  }

  const totalCoins = payment.base_coins + payment.bonus_coins;
  const metadata: Record<string, string> = {
    kind: "coin_package",
    user_id: user.id,
    payment_id: payment.id,
    package_id: pkg.id,
    package_code: pkg.code,
    package_name: pkg.name,
    coins: String(totalCoins),
    ...(campaignCode ? { campaign_code: campaignCode } : {}),
    ...originMetadata(origin),
  };
  const site = stripeSiteUrl(env);
  const methods = configuredMethods(env);

  const params: Record<string, unknown> = {
    mode: "payment",
    client_reference_id: user.id,
    ...(user.email ? { customer_email: user.email } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency,
          unit_amount: payment.amount_minor,
          product_data: {
            name: `Sigo ${pkg.name} — ${totalCoins.toLocaleString("en-US")} coins`,
            description: `One-time coin pack (${pkg.base_coins.toLocaleString("en-US")}${
              pkg.bonus_coins > 0 ? ` + ${pkg.bonus_coins.toLocaleString("en-US")} bonus` : ""
            } coins)`,
          },
        },
      },
    ],
    success_url: `${site}/app/coins?checkout=success&payment_id=${payment.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/app/coins?checkout=cancelled&payment_id=${payment.id}`,
    metadata,
    payment_intent_data: {
      metadata,
      description: `Sigo coin purchase (${pkg.code})`,
    },
    allow_promotion_codes: false,
    locale: "auto",
  };
  if (Array.isArray(methods)) params.payment_method_types = methods;

  let session: StripeCheckoutSession;
  try {
    session = await stripeRequest<StripeCheckoutSession>(
      env,
      "POST",
      "/v1/checkout/sessions",
      params,
      { idempotencyKey: `checkout:${payment.id}` }
    );
  } catch (err) {
    console.warn("stripe_checkout_session_failed", {
      packageId,
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    try {
      await supabaseRpcService(env, "apply_payment_failure", {
        p_payment_id: payment.id,
        p_failure_code: "checkout_session_failed",
      });
    } catch {
      // Ödeme kaydı pending kalabilir; Stripe oturumu oluşmadıysa coin yüklenmez.
    }
    if (err instanceof StripeApiError && err.status === 503) {
      return json({ error: "payment_not_configured" }, 503);
    }
    return json({ error: "checkout_unavailable" }, 502);
  }
  if (!session?.url) {
    console.warn("stripe_checkout_session_missing_url", { packageId });
    return json({ error: "checkout_unavailable" }, 502);
  }

  console.log("stripe_checkout_created", {
    kind: "coin_package",
    paymentId: payment.id,
    packageCode: pkg.code,
    userId: user.id,
  });
  return json({
    paymentId: payment.id,
    status: "requires_action",
    redirectUrl: session.url,
  });
}

/* ------------------------------------------------------------------------- */
/* Checkout: VIP abonelik                                                     */
/* ------------------------------------------------------------------------- */

interface VipProductRow {
  id: string;
  code: string;
  display_name: string;
  billing_period: string;
}

interface VipPriceRow {
  country_code: string;
  currency: string;
  price_minor: number;
}

async function createVipCheckout(
  env: PaymentsEnv,
  user: PaymentsAuthUser,
  productCode: string,
  origin: ClientOrigin
): Promise<Response> {
  if (!isStripeConfigured(env)) return json({ error: "payment_not_configured" }, 503);
  const products = await supabaseSelect<VipProductRow>(
    env,
    "vip_products",
    `code=eq.${encodeURIComponent(productCode)}&is_active=eq.true&select=id,code,display_name,billing_period&limit=1`
  );
  const product = products[0];
  if (!product || !UUID_PATTERN.test(product.id)) {
    return json({ error: "product_not_found" }, 404);
  }
  const interval = product.billing_period === "year" ? "year" : product.billing_period === "month" ? "month" : "";
  if (!interval) return json({ error: "invalid_product_period" }, 409);

  const prices = await supabaseSelect<VipPriceRow>(
    env,
    "vip_prices",
    `product_id=eq.${product.id}&is_active=eq.true&select=country_code,currency,price_minor`
  );
  const profiles = await supabaseSelect<{ country_code: string | null }>(
    env,
    "profiles",
    `id=eq.${encodeURIComponent(user.id)}&select=country_code&limit=1`
  );
  const profileCountry = cleanText(profiles[0]?.country_code, 2).toUpperCase();
  const country = profileCountry || origin.country || "";
  const price =
    prices.find((row) => row.country_code.toUpperCase() === country) ??
    prices.find((row) => row.country_code === "*") ??
    prices[0];
  if (!price || !Number.isInteger(price.price_minor) || price.price_minor <= 0) {
    return json({ error: "product_price_unavailable" }, 409);
  }
  const currency = cleanText(price.currency, 3).toLowerCase();
  if (!/^[a-z]{3}$/.test(currency)) return json({ error: "product_price_unavailable" }, 409);

  const metadata: Record<string, string> = {
    kind: "vip_subscription",
    user_id: user.id,
    product_code: product.code,
    price_country: price.country_code,
    currency: price.currency.toUpperCase(),
    price_minor: String(price.price_minor),
    ...originMetadata(origin),
  };
  const site = stripeSiteUrl(env);
  const methods = configuredMethods(env);

  const params: Record<string, unknown> = {
    mode: "subscription",
    client_reference_id: user.id,
    ...(user.email ? { customer_email: user.email } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency,
          unit_amount: price.price_minor,
          recurring: { interval },
          product_data: {
            name: `Sigo VIP — ${product.display_name}`,
            description: interval === "year" ? "Annual VIP membership" : "Monthly VIP membership",
          },
        },
      },
    ],
    success_url: `${site}/app/vip?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/app/vip?checkout=cancelled`,
    metadata,
    subscription_data: { metadata },
    allow_promotion_codes: false,
    locale: "auto",
  };
  if (Array.isArray(methods)) params.payment_method_types = methods;

  let session: StripeCheckoutSession;
  try {
    session = await stripeRequest<StripeCheckoutSession>(
      env,
      "POST",
      "/v1/checkout/sessions",
      params,
      { idempotencyKey: `vip-checkout:${user.id}:${crypto.randomUUID()}` }
    );
  } catch (err) {
    console.warn("stripe_vip_checkout_failed", {
      productCode,
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    if (err instanceof StripeApiError && err.status === 503) {
      return json({ error: "payment_not_configured" }, 503);
    }
    return json({ error: "checkout_unavailable" }, 502);
  }
  if (!session?.url) return json({ error: "checkout_unavailable" }, 502);

  console.log("stripe_checkout_created", {
    kind: "vip_subscription",
    productCode: product.code,
    userId: user.id,
  });
  return json({
    paymentId: "",
    status: "requires_action",
    redirectUrl: session.url,
  });
}

/* ------------------------------------------------------------------------- */
/* Checkout giriş noktası                                                     */
/* ------------------------------------------------------------------------- */

export async function handlePaymentCheckout(
  req: Request,
  env: PaymentsEnv,
  user: PaymentsAuthUser
): Promise<Response> {
  const body = (await req.json().catch(() => null)) as
    | {
        packageId?: string;
        productCode?: string;
        platform?: string;
        callId?: string;
        campaignCode?: string;
      }
    | null;
  const platform = typeof body?.platform === "string" ? body.platform : "";
  if (!["ios", "android", "web"].includes(platform)) {
    return json({ error: "valid platform is required" }, 400);
  }
  if (platform !== "web") {
    return json({ error: "platform_not_supported" }, 400);
  }
  if (!isStripeConfigured(env)) return json({ error: "payment_not_configured" }, 503);

  const origin = extractOrigin(req);
  const packageId = typeof body?.packageId === "string" ? body.packageId.trim() : "";
  const productCode = typeof body?.productCode === "string" ? body.productCode.trim() : "";
  if (packageId && productCode) {
    return json({ error: "ambiguous_purchase" }, 400);
  }
  if (packageId) {
    if (!UUID_PATTERN.test(packageId)) return json({ error: "valid packageId is required" }, 400);
    // Görüşme sırası paket satışı: aktif 1:1 görüşmenin kimliği (opsiyonel).
    // Geçersiz değer yok sayılır; atıf sunucuda ayrıca doğrulanır.
    const callIdRaw = typeof body?.callId === "string" ? body.callId.trim() : "";
    const callId = UUID_PATTERN.test(callIdRaw) ? callIdRaw : null;
    const campaignCode = normalizeCampaignCode(body?.campaignCode);
    try {
      return await createCoinCheckout(env, user, packageId, origin, callId, campaignCode);
    } catch (err) {
      console.warn("stripe_coin_checkout_error", {
        message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
      });
      return json({ error: "checkout_unavailable" }, 502);
    }
  }
  if (productCode) {
    if (!/^[a-z0-9_]{3,64}$/i.test(productCode)) {
      return json({ error: "valid productCode is required" }, 400);
    }
    try {
      return await createVipCheckout(env, user, productCode, origin);
    } catch (err) {
      console.warn("stripe_vip_checkout_error", {
        message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
      });
      return json({ error: "checkout_unavailable" }, 502);
    }
  }
  return json({ error: "packageId or productCode is required" }, 400);
}

/* ------------------------------------------------------------------------- */
/* Stripe webhook işleme                                                      */
/* ------------------------------------------------------------------------- */

async function fetchPaymentById(env: PaymentsEnv, paymentId: string): Promise<PaymentRow | null> {
  const rows = await supabaseSelect<PaymentRow>(
    env,
    "payments",
    `id=eq.${encodeURIComponent(paymentId)}&select=id,user_id,package_id,provider,status,amount_minor,currency,base_coins,bonus_coins,provider_payment_id,paid_at&limit=1`
  );
  return rows[0] ?? null;
}

async function resolvePaymentMethodLabel(
  env: PaymentsEnv,
  paymentIntentId: string
): Promise<string> {
  if (!paymentIntentId.startsWith("pi_")) return "Stripe Checkout";
  try {
    const intent = await stripeRequest<StripePaymentIntent>(
      env,
      "GET",
      `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`,
      { expand: ["charges"] }
    );
    const details = intent.charges?.data?.[0]?.payment_method_details;
    if (!details) return "Stripe Checkout";
    const wallet = details.card?.wallet?.type;
    if (wallet === "apple_pay") return "Apple Pay";
    if (wallet === "google_pay") return "Google Pay";
    if (wallet === "link") return "Link";
    if (details.type === "card" && details.card) {
      const brand = (details.card.brand ?? "card").replace(/_/g, " ");
      const last4 = details.card.last4 ? ` •••• ${details.card.last4}` : "";
      return `Kart (${brand}${last4})`;
    }
    if (details.type) return details.type.replace(/_/g, " ");
    return "Stripe Checkout";
  } catch {
    return "Stripe Checkout";
  }
}

async function fulfillCoinSession(
  env: PaymentsEnv,
  session: StripeCheckoutSession,
  eventId: string
): Promise<Response> {
  const metadata = normalizeMetadata(session.metadata);
  if (metadata.kind !== "coin_package") return json({ ok: true, ignored: "kind" });

  // Gecikmeli/async yöntemlerde oturum önce "unpaid" kapanabilir; coinler
  // yalnızca ödeme kesinleştiğinde (paid / async_payment_succeeded) yüklenir.
  if (!isPaidStatus(session.payment_status)) {
    return json({ ok: true, pending: true, paymentStatus: session.payment_status ?? null });
  }

  const paymentId = cleanText(metadata.payment_id, 64);
  if (!UUID_PATTERN.test(paymentId)) throw new WebhookError("invalid_payment_metadata", 400);
  const payment = await fetchPaymentById(env, paymentId);
  if (!payment) throw new WebhookError("payment_not_found", 404);
  if (payment.provider !== "stripe") throw new WebhookError("provider_mismatch", 409);
  if (cleanText(metadata.user_id, 64) !== payment.user_id) {
    throw new WebhookError("user_mismatch", 409);
  }
  if (cleanText(metadata.package_id, 64) !== payment.package_id) {
    throw new WebhookError("package_mismatch", 409);
  }
  const sessionCurrency = cleanText(session.currency, 3).toUpperCase();
  if (sessionCurrency !== payment.currency.toUpperCase()) {
    throw new WebhookError("currency_mismatch", 409);
  }
  if (
    typeof session.amount_total !== "number" ||
    !Number.isInteger(session.amount_total) ||
    session.amount_total !== payment.amount_minor
  ) {
    throw new WebhookError("amount_mismatch", 409);
  }

  const providerPaymentId = (
    stripeId(session.payment_intent) ||
    cleanText(session.id, 200)
  ).slice(0, 200);
  if (!providerPaymentId) throw new WebhookError("missing_provider_payment_id", 400);

  await attachPaymentEvent(env, eventId, paymentId);

  if (payment.status === "paid") {
    if (payment.provider_payment_id && payment.provider_payment_id !== providerPaymentId) {
      await notifyPaymentReview(env, {
        reason: "Aynı ödeme kaydına farklı Stripe işlemi geldi",
        paymentId: payment.id,
        paymentStatus: payment.status,
        userId: payment.user_id,
        amountMinor: payment.amount_minor,
        currency: payment.currency,
        providerPaymentId,
        origin: originFromMetadata(metadata),
      });
      throw new WebhookError("payment_mismatch", 409);
    }
    return json({ ok: true, duplicate: true, paymentId: payment.id, status: "paid" });
  }
  if (!["pending", "requires_action"].includes(payment.status)) {
    // İptal/başarısız işaretlenmiş bir kayda gerçek Stripe tahsilatı geldiyse
    // otomatik coin yazılmaz; yönetici Telegram uyarısıyla elle inceler.
    await notifyPaymentReview(env, {
      reason: "Stripe ödemesi başarılı ancak Sigo ödeme kaydı kapalı durumda",
      paymentId: payment.id,
      paymentStatus: payment.status,
      userId: payment.user_id,
      amountMinor: payment.amount_minor,
      currency: payment.currency,
      providerPaymentId,
      origin: originFromMetadata(metadata),
    });
    return json({ ok: true, needsReview: true, paymentId: payment.id, status: payment.status });
  }

  let captured: PaymentRow;
  try {
    captured = await supabaseRpcService<PaymentRow>(env, "apply_payment_capture", {
      p_payment_id: payment.id,
      p_provider_payment_id: providerPaymentId,
      p_amount_minor: session.amount_total,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    console.warn("stripe_capture_failed", {
      paymentId: payment.id,
      message: message.slice(0, 300),
    });
    if (message.includes("payment_amount_mismatch")) throw new WebhookError("amount_mismatch", 409);
    throw new WebhookError("payment_capture_failed", 500);
  }

  const totalCoins = captured.base_coins + captured.bonus_coins;
  const methodLabel = await resolvePaymentMethodLabel(env, providerPaymentId);
  await notifyCoinPurchase(env, {
    userId: captured.user_id,
    paymentId: captured.id,
    packageName: cleanText(metadata.package_name, 120),
    packageCode: cleanText(metadata.package_code, 60),
    baseCoins: captured.base_coins,
    bonusCoins: captured.bonus_coins,
    totalCoins,
    amountMinor: captured.amount_minor,
    currency: captured.currency,
    providerPaymentId,
    methodLabel,
    origin: originFromMetadata(metadata),
  });

  console.log("stripe_coin_captured", {
    paymentId: captured.id,
    userId: captured.user_id,
    coins: totalCoins,
    packageCode: cleanText(metadata.package_code, 60),
  });
  return json({ ok: true, paymentId: captured.id, status: "paid", coins: totalCoins });
}

function subscriptionPeriodEnd(sub: StripeSubscription): string | null {
  const fromSub = isoFromUnix(sub.current_period_end);
  if (fromSub) return fromSub;
  const item = sub.items?.data?.[0];
  const fromItem = isoFromUnix(item?.current_period_end);
  if (fromItem) return fromItem;
  const cancelAt = isoFromUnix(sub.cancel_at);
  if (cancelAt) return cancelAt;
  const start = typeof sub.start_date === "number" ? sub.start_date : typeof sub.created === "number" ? sub.created : Math.floor(Date.now() / 1000);
  const interval = item?.price?.recurring?.interval ?? "month";
  const count = Math.max(1, item?.price?.recurring?.interval_count ?? 1);
  const days = interval === "year" ? 365 * count : interval === "week" ? 7 * count : interval === "day" ? count : 30 * count;
  return new Date((start + days * 86400) * 1000).toISOString();
}

function mapStripeSubscriptionStatus(sub: StripeSubscription): {
  status: string;
  autoRenew: boolean;
} {
  const stripeStatus = (sub.status ?? "").toLowerCase();
  const cancelAtPeriodEnd = Boolean(sub.cancel_at_period_end);
  if (stripeStatus === "active") {
    return { status: cancelAtPeriodEnd ? "cancelled" : "active", autoRenew: !cancelAtPeriodEnd };
  }
  if (stripeStatus === "trialing") {
    return { status: cancelAtPeriodEnd ? "cancelled" : "trialing", autoRenew: !cancelAtPeriodEnd };
  }
  if (stripeStatus === "past_due") {
    return { status: "billing_retry", autoRenew: true };
  }
  if (stripeStatus === "unpaid") {
    return { status: "billing_retry", autoRenew: false };
  }
  if (stripeStatus === "canceled") {
    const end = subscriptionPeriodEnd(sub);
    const stillActive = end ? Date.parse(end) > Date.now() : false;
    return { status: stillActive ? "cancelled" : "expired", autoRenew: false };
  }
  if (stripeStatus === "incomplete_expired") {
    return { status: "expired", autoRenew: false };
  }
  if (stripeStatus === "incomplete") {
    return { status: "expired", autoRenew: false };
  }
  if (stripeStatus === "paused") {
    return { status: "cancelled", autoRenew: false };
  }
  return { status: "billing_retry", autoRenew: false };
}

async function resolveSubscriptionIdentity(
  env: PaymentsEnv,
  subscription: StripeSubscription
): Promise<{ userId: string; productCode: string; metadata: Record<string, string> } | null> {
  const metadata = normalizeMetadata(subscription.metadata);
  let userId = cleanText(metadata.user_id, 64);
  let productCode = cleanText(metadata.product_code, 64);
  const subscriptionId = cleanText(subscription.id, 200);
  if ((!UUID_PATTERN.test(userId) || !productCode) && subscriptionId) {
    try {
      const rows = await supabaseSelect<{
        user_id: string;
        product_id: string;
        platform: string;
      }>(
        env,
        "vip_subscriptions",
        `platform=eq.web&store_transaction_id=eq.${encodeURIComponent(
          subscriptionId
        )}&select=user_id,product_id&limit=1`
      );
      const row = rows[0];
      if (row) {
        if (!UUID_PATTERN.test(userId)) userId = row.user_id;
        if (!productCode) {
          const products = await supabaseSelect<{ code: string }>(
            env,
            "vip_products",
            `id=eq.${encodeURIComponent(row.product_id)}&select=code&limit=1`
          );
          productCode = cleanText(products[0]?.code, 64);
        }
      }
    } catch {
      // Metadata yoksa ve kayıt bulunamazsa olay atlanır.
    }
  }
  if (!UUID_PATTERN.test(userId) || !productCode) return null;
  return { userId, productCode, metadata };
}

async function syncVipSubscription(
  env: PaymentsEnv,
  subscription: StripeSubscription,
  eventType: string,
  eventId: string
): Promise<Response> {
  const subscriptionId = cleanText(subscription.id, 200);
  if (!subscriptionId) return json({ ok: true, ignored: "no_subscription_id" });
  const identity = await resolveSubscriptionIdentity(env, subscription);
  if (!identity) {
    console.warn("stripe_vip_subscription_unmapped", { subscriptionId, eventType });
    return json({ ok: true, ignored: "unmapped_subscription" });
  }
  const metadata = identity.metadata;
  const mapped = mapStripeSubscriptionStatus(subscription);
  const expiresAt = subscriptionPeriodEnd(subscription);
  const startedAt =
    isoFromUnix(subscription.start_date) ??
    isoFromUnix(subscription.created) ??
    new Date().toISOString();

  const item = subscription.items?.data?.[0];
  const currency = cleanText(metadata.currency, 3).toUpperCase() || cleanText(item?.price?.currency, 3).toUpperCase() || null;
  const rawPriceMinor = metadata.price_minor ?? (typeof item?.price?.unit_amount === "number" ? String(item.price.unit_amount) : "");
  const priceMinor = /^\d+$/.test(rawPriceMinor) ? Number(rawPriceMinor) : null;
  const country = cleanText(metadata.price_country, 2).toUpperCase() || null;

  const products = await supabaseSelect<{ display_name: string }>(
    env,
    "vip_products",
    `code=eq.${encodeURIComponent(identity.productCode)}&select=display_name&limit=1`
  );
  const productName = products[0]?.display_name ?? identity.productCode;

  let result: {
    ok?: boolean;
    event?: string | null;
    is_vip?: boolean;
    subscription?: { id?: string; status?: string; expires_at?: string | null } | null;
  };
  try {
    result = await supabaseRpcService(env, "vip_apply_store_subscription", {
      p_user_id: identity.userId,
      p_platform: "web",
      p_product_code: identity.productCode,
      p_store_transaction_id: subscriptionId,
      p_original_transaction_id: subscriptionId,
      p_status: mapped.status,
      p_expires_at: expiresAt,
      p_started_at: startedAt,
      p_auto_renew: mapped.autoRenew,
      p_environment: stripeMode(env) === "live" ? "production" : "sandbox",
      p_country_code: country,
      p_currency: currency,
      p_price_minor: priceMinor,
      p_raw: {
        source: "stripe_webhook",
        event_id: eventId,
        event_type: eventType,
        stripe_status: subscription.status ?? null,
        subscription_id: subscriptionId,
        cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
        origin_country: metadata.origin_country ?? null,
        origin_city: metadata.origin_city ?? null,
        origin_ip: metadata.origin_ip ?? null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    console.warn("stripe_vip_apply_failed", {
      subscriptionId,
      eventType,
      message: message.slice(0, 300),
    });
    throw new WebhookError("vip_apply_failed", 500);
  }

  const appliedEvent = typeof result?.event === "string" ? result.event : null;
  if (
    appliedEvent &&
    ["started", "renewed", "reactivated", "cancelled", "payment_failed", "refunded", "revoked"].includes(
      appliedEvent
    )
  ) {
    await notifyVipEvent(env, {
      userId: identity.userId,
      event: appliedEvent,
      productName,
      productCode: identity.productCode,
      amountMinor: priceMinor,
      currency,
      subscriptionId,
      origin: originFromMetadata(metadata),
    });
  }
  console.log("stripe_vip_subscription_synced", {
    subscriptionId,
    userId: identity.userId,
    productCode: identity.productCode,
    stripeStatus: subscription.status ?? null,
    event: appliedEvent,
    eventType,
    isVip: Boolean(result?.is_vip),
  });
  return json({
    ok: true,
    subscriptionId,
    event: appliedEvent,
    isVip: Boolean(result?.is_vip),
  });
}

async function handleCheckoutSessionEvent(
  env: PaymentsEnv,
  eventType: string,
  session: StripeCheckoutSession,
  eventId: string
): Promise<Response> {
  const metadata = normalizeMetadata(session.metadata);
  if (metadata.kind === "coin_package") {
    if (eventType === "checkout.session.expired") {
      const paymentId = cleanText(metadata.payment_id, 64);
      if (!UUID_PATTERN.test(paymentId)) return json({ ok: true, ignored: "invalid_payment" });
      await attachPaymentEvent(env, eventId, paymentId);
      try {
        await supabaseRpcService(env, "cancel_payment", { p_payment_id: paymentId });
      } catch (err) {
        console.warn("stripe_checkout_expire_cancel_failed", {
          paymentId,
          message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
        });
      }
      return json({ ok: true, expired: true, paymentId });
    }
    if (eventType === "checkout.session.async_payment_succeeded" || isPaidStatus(session.payment_status)) {
      return await fulfillCoinSession(env, session, eventId);
    }
    if (eventType === "checkout.session.async_payment_failed") {
      const paymentId = cleanText(metadata.payment_id, 64);
      if (!UUID_PATTERN.test(paymentId)) return json({ ok: true, ignored: "invalid_payment" });
      await attachPaymentEvent(env, eventId, paymentId);
      try {
        await supabaseRpcService(env, "apply_payment_failure", {
          p_payment_id: paymentId,
          p_failure_code: "async_payment_failed",
        });
      } catch (err) {
        console.warn("stripe_async_payment_fail_mark_failed", {
          paymentId,
          message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
        });
      }
      return json({ ok: true, failed: true, paymentId });
    }
    return await fulfillCoinSession(env, session, eventId);
  }
  if (metadata.kind === "vip_subscription") {
    if (eventType === "checkout.session.async_payment_failed") {
      return json({ ok: true, ignored: "async_failed" });
    }
    const subscriptionId = stripeId(session.subscription);
    if (!subscriptionId) return json({ ok: true, ignored: "no_subscription" });
    const subscription = await stripeRequest<StripeSubscription>(
      env,
      "GET",
      `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`
    );
    // Oturum metadata'sı abonelik metadata'sına taşınamamışsa birleştir.
    subscription.metadata = {
      ...normalizeMetadata(subscription.metadata),
      ...metadata,
    };
    return await syncVipSubscription(env, subscription, eventType, eventId);
  }
  return json({ ok: true, ignored: "unknown_kind" });
}

async function handleSubscriptionEvent(
  env: PaymentsEnv,
  eventType: string,
  subscription: StripeSubscription,
  eventId: string
): Promise<Response> {
  return await syncVipSubscription(env, subscription, eventType, eventId);
}

async function handleInvoiceEvent(
  env: PaymentsEnv,
  eventType: string,
  invoice: StripeInvoice,
  eventId: string
): Promise<Response> {
  const subscriptionId =
    stripeId(invoice.subscription) ||
    cleanText(invoice.parent?.subscription_details?.subscription, 200);
  if (!subscriptionId) return json({ ok: true, ignored: "no_subscription" });
  try {
    const subscription = await stripeRequest<StripeSubscription>(
      env,
      "GET",
      `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`
    );
    if (subscription && !subscription.metadata) {
      subscription.metadata = normalizeMetadata(invoice.parent?.subscription_details?.metadata);
    }
    return await syncVipSubscription(env, subscription, eventType, eventId);
  } catch (err) {
    if (err instanceof StripeApiError && err.status === 404) {
      return json({ ok: true, ignored: "subscription_not_found" });
    }
    throw err;
  }
}

async function handleChargeRefunded(
  env: PaymentsEnv,
  charge: StripeCharge,
  eventId: string
): Promise<Response> {
  const paymentIntentId = stripeId(charge.payment_intent);
  const chargeId = cleanText(charge.id, 200);
  let payment: PaymentRow | null = null;
  if (paymentIntentId) {
    try {
      const rows = await supabaseSelect<PaymentRow>(
        env,
        "payments",
        `provider=eq.stripe&provider_payment_id=eq.${encodeURIComponent(
          paymentIntentId
        )}&select=id,user_id,status,amount_minor,currency,provider_payment_id&limit=1`
      );
      payment = rows[0] ?? null;
    } catch {
      payment = null;
    }
  }
  if (payment) {
    await attachPaymentEvent(env, eventId, payment.id);
  }
  const amountRefunded =
    typeof charge.amount_refunded === "number" && charge.amount_refunded > 0
      ? charge.amount_refunded
      : typeof charge.amount === "number"
        ? charge.amount
        : payment?.amount_minor ?? 0;
  const refundIds = (charge.refunds?.data ?? [])
    .map((row) => cleanText(row?.id, 200))
    .filter(Boolean);
  if (amountRefunded > 0) {
    await notifyRefundAlert(env, {
      chargeId,
      paymentIntentId,
      paymentId: payment?.id ?? null,
      userId: payment?.user_id ?? null,
      amountMinor: amountRefunded,
      currency: cleanText(charge.currency, 3).toUpperCase() || payment?.currency || "USD",
      refundIds,
    });
  }
  console.warn("stripe_refund_requires_admin_review", {
    chargeId,
    paymentIntentId,
    paymentId: payment?.id ?? null,
    amountRefunded,
  });
  return json({
    ok: true,
    alert: "refund_recorded",
    paymentId: payment?.id ?? null,
  });
}

export async function handleStripeWebhook(req: Request, env: PaymentsEnv): Promise<Response> {
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "webhook_not_configured" }, 503);
  }
  const payload = await req.text();
  if (!payload || payload.length > 512 * 1024) {
    return json({ error: "invalid_payload" }, 400);
  }
  const signature = req.headers.get("stripe-signature") ?? "";
  const valid = await verifyStripeSignature(payload, signature, webhookSecret).catch(() => false);
  if (!valid) return json({ error: "invalid_signature" }, 400);

  let event: JsonRecord;
  try {
    event = JSON.parse(payload) as JsonRecord;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const eventId = cleanText(event.id, 200);
  const eventType = cleanText(event.type, 200);
  if (!eventId || !eventType) return json({ error: "invalid_event" }, 400);

  const liveKey = stripeMode(env) === "live";
  if (typeof event.livemode === "boolean" && event.livemode !== liveKey) {
    console.warn("stripe_webhook_livemode_mismatch", {
      eventId,
      eventType,
      eventLivemode: event.livemode,
      keyMode: liveKey ? "live" : "test",
    });
    return json({ error: "livemode_mismatch" }, 400);
  }

  let claimed = false;
  try {
    claimed = await claimPaymentEvent(env, eventId, eventType);
  } catch (err) {
    console.warn("stripe_webhook_claim_failed", {
      eventId,
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    return json({ error: "event_store_unavailable" }, 500);
  }
  if (!claimed) {
    return json({ ok: true, duplicate: true });
  }

  const data = (event.data ?? {}) as JsonRecord;
  const object = (data.object ?? {}) as JsonRecord;

  try {
    let response: Response;
    if (
      eventType === "checkout.session.completed" ||
      eventType === "checkout.session.async_payment_succeeded" ||
      eventType === "checkout.session.async_payment_failed" ||
      eventType === "checkout.session.expired"
    ) {
      response = await handleCheckoutSessionEvent(
        env,
        eventType,
        object as StripeCheckoutSession,
        eventId
      );
    } else if (
      eventType === "customer.subscription.created" ||
      eventType === "customer.subscription.updated" ||
      eventType === "customer.subscription.deleted" ||
      eventType === "customer.subscription.paused" ||
      eventType === "customer.subscription.resumed"
    ) {
      response = await handleSubscriptionEvent(
        env,
        eventType,
        object as StripeSubscription,
        eventId
      );
    } else if (eventType === "invoice.paid" || eventType === "invoice.payment_failed" || eventType === "invoice.payment_action_required") {
      response = await handleInvoiceEvent(env, eventType, object as StripeInvoice, eventId);
    } else if (eventType === "charge.refunded") {
      response = await handleChargeRefunded(env, object as StripeCharge, eventId);
    } else {
      response = json({ ok: true, ignored: "unhandled_event" });
    }
    if (response.status >= 500) {
      await releasePaymentEvent(env, eventId);
    }
    return response;
  } catch (err) {
    if (err instanceof WebhookError) {
      // Deterministik doğrulama hatalarında olay kaydı korunur; Stripe'ın
      // aynı olayı tekrar tekrar işleyip uyarı üretmesi engellenir.
      if (err.status >= 500) await releasePaymentEvent(env, eventId);
      console.warn("stripe_webhook_rejected", { eventId, eventType, error: err.code });
      return json({ error: err.code }, err.status);
    }
    await releasePaymentEvent(env, eventId);
    if (err instanceof StripeApiError) {
      console.warn("stripe_webhook_stripe_error", {
        eventId,
        eventType,
        message: err.message.slice(0, 300),
        status: err.status,
      });
      return json({ error: "stripe_api_error" }, err.status >= 500 ? 502 : err.status);
    }
    console.warn("stripe_webhook_failed", {
      eventId,
      eventType,
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    return json({ error: "webhook_processing_failed" }, 500);
  }
}

/* ------------------------------------------------------------------------- */
/* Faturalandırma portalı (mevcut web aboneliğini yönet/iptal et)              */
/* ------------------------------------------------------------------------- */

export async function handlePaymentPortal(
  req: Request,
  env: PaymentsEnv,
  user: PaymentsAuthUser
): Promise<Response> {
  if (!isStripeConfigured(env)) return json({ error: "payment_not_configured" }, 503);
  // JSON gövdesi zorunlu değil; boş gövde kabul edilir.
  await req.text().catch(() => "");
  try {
    const rows = await supabaseSelect<{ store_transaction_id: string }>(
      env,
      "vip_subscriptions",
      `user_id=eq.${encodeURIComponent(
        user.id
      )}&platform=eq.web&status=in.(active,trialing,grace_period,cancelled,billing_retry)&order=created_at.desc&select=store_transaction_id&limit=1`
    );
    const subscriptionId = cleanText(rows[0]?.store_transaction_id, 200);
    if (!subscriptionId) return json({ error: "no_web_subscription" }, 404);
    const subscription = await stripeRequest<StripeSubscription>(
      env,
      "GET",
      `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`
    );
    const customerId = stripeId(subscription.customer);
    if (!customerId) return json({ error: "stripe_customer_missing" }, 409);
    const session = await stripeRequest<{ url?: string }>(
      env,
      "POST",
      "/v1/billing_portal/sessions",
      {
        customer: customerId,
        return_url: `${stripeSiteUrl(env)}/app/vip`,
      }
    );
    if (!session?.url) return json({ error: "portal_unavailable" }, 502);
    return json({ url: session.url });
  } catch (err) {
    if (err instanceof StripeApiError) {
      console.warn("stripe_portal_failed", { message: err.message.slice(0, 300), status: err.status });
      return json({ error: "portal_unavailable" }, 502);
    }
    console.warn("stripe_portal_failed", {
      message: err instanceof Error ? err.message.slice(0, 300) : "unknown",
    });
    return json({ error: "portal_unavailable" }, 502);
  }
}
