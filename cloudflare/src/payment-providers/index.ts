import { createUtopayAdapter } from "./utopay";
import {
  type PaymentAdapter,
  type ProviderEnv,
  ProviderOrderNotCreatedError,
} from "./types";

/**
 * Merkezi ödeme yönlendirmesi.
 *
 * - Kanal/öncelik çözümü veritabanındaki payment_routes tablosundan gelir.
 * - Her sağlayıcı kendi adaptöründe izole çalışır.
 * - Failover yalnızca sağlayıcı kesin olarak sipariş oluşturmadıysa yapılır;
 *   ağ hatası / belirsiz yanıt otomatik tekrar edilmez (çift tahsilat riski).
 * - Coin yükleme yalnızca imzası doğrulanmış webhook veya sunucudan
 *   doğrulanmış sipariş durumu ile yapılır; test işlemleri gerçek bakiyeye
 *   dokunmaz.
 */

export interface ProviderAuthUser {
  id: string;
  email: string | null;
  accessToken: string;
}

type JsonRecord = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_SITE_URL = "https://sigochat.com";
const MAX_ATTEMPTS = 3;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Max-Age": "86400",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function serviceKey(env: ProviderEnv): string {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_role_missing");
  return key;
}

async function supabaseSelect<T>(env: ProviderEnv, table: string, query: string): Promise<T[]> {
  const key = serviceKey(env);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`supabase_select_failed:${table}:${res.status}`);
  }
  const rows = (await res.json().catch(() => null)) as T[] | null;
  return Array.isArray(rows) ? rows : [];
}

async function supabaseRpcService<T = JsonRecord>(
  env: ProviderEnv,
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
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "message" in body
        ? String((body as { message?: unknown }).message ?? "")
        : `supabase_rpc_failed:${fn}:${res.status}`;
    throw new Error(message);
  }
  return body as T;
}

function siteUrl(env: ProviderEnv): string {
  const raw = (env.PUBLIC_SITE_URL ?? DEFAULT_SITE_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return DEFAULT_SITE_URL;
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

const ADAPTERS: Record<string, (env: ProviderEnv) => PaymentAdapter> = {
  utopay: createUtopayAdapter,
};

function adapterFor(env: ProviderEnv, code: string): PaymentAdapter | null {
  const factory = ADAPTERS[code];
  return factory ? factory(env) : null;
}

/** UTOPAY barındırılan ödeme sayfasının desteklediği diller. */
const CHECKOUT_LOCALES = new Set(["en", "ru", "es", "pt-br", "tr", "uk"]);

function normalizeCheckoutLocale(raw: string | null): string | null {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return null;
  const first = value.split(",")[0]?.split(";")[0]?.trim() ?? "";
  const base = first.split(/[-_]/)[0] ?? "";
  const candidate = base === "pt" ? "pt-br" : base;
  return CHECKOUT_LOCALES.has(candidate) ? candidate : null;
}

function withCheckoutLocale(url: string, locale: string | null): string {
  if (!locale) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("lang", locale);
    return parsed.toString();
  } catch {
    return url;
  }
}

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
  environment: string;
  checkout_url?: string | null;
  paid_at?: string | null;
  expires_at?: string | null;
  credit_mode?: string | null;
  test_credited_coins?: number | null;
}

interface RouteRow {
  provider_code: string;
  provider_name: string;
  provider_mode: string;
  priority: number;
}

/* ------------------------------------------------------------------------- */
/* Checkout                                                                   */
/* ------------------------------------------------------------------------- */

export async function handleProviderCheckout(
  req: Request,
  env: ProviderEnv,
  user: ProviderAuthUser
): Promise<Response> {
  let body: JsonRecord | null = null;
  try {
    body = (await req.json()) as JsonRecord;
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const packageId = typeof body?.packageId === "string" ? body.packageId.trim() : "";
  const methodRaw = typeof body?.method === "string" ? body.method.trim().toLowerCase() : "card";
  const method = methodRaw || "card";
  const locale = normalizeCheckoutLocale(
    typeof body?.locale === "string" ? body.locale : req.headers.get("accept-language")
  );
  if (!UUID_PATTERN.test(packageId)) return json({ error: "invalid_package" }, 400);
  if (!/^[a-z0-9_]{2,24}$/.test(method)) return json({ error: "invalid_method" }, 400);

  const packages = await supabaseSelect<CoinPackageRow>(
    env,
    "coin_packages",
    `id=eq.${encodeURIComponent(packageId)}&web_visible=eq.true&or=(active.eq.true,web_only.eq.true)&select=id,code,name,price_minor,web_price_minor,currency,base_coins,bonus_coins,total_coins&limit=1`
  );
  const pkg = packages[0];
  if (!pkg) return json({ error: "package_not_found" }, 404);
  // Web fiyatı varsa ödeme ve yönlendirme onu kullanır; mağaza fiyatı değişmez.
  const amountMinor = pkg.web_price_minor ?? pkg.price_minor;
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    return json({ error: "invalid_package_price" }, 409);
  }

  let routes: RouteRow[] = [];
  try {
    routes = await supabaseRpcService<RouteRow[]>(env, "resolve_payment_providers", {
      p_method: method,
      p_amount_minor: amountMinor,
      p_currency: pkg.currency,
    });
  } catch {
    return json({ error: "routing_unavailable" }, 503);
  }
  if (!Array.isArray(routes) || routes.length === 0) {
    return json({ error: "payment_not_configured" }, 503);
  }

  const site = siteUrl(env);
  let lastError = "checkout_unavailable";

  for (const route of routes.slice(0, MAX_ATTEMPTS)) {
    const mode = route.provider_mode === "live" ? "live" : "test";
    const adapter = adapterFor(env, route.provider_code);
    if (!adapter) continue;
    if (!adapter.isConfigured(mode)) {
      lastError = "provider_not_configured";
      continue;
    }

    let payment: PaymentRow;
    try {
      payment = await supabaseRpcService<PaymentRow>(env, "create_web_payment_record", {
        p_user_id: user.id,
        p_package_id: pkg.id,
        p_provider: route.provider_code,
        p_idempotency_key: `${route.provider_code}:${user.id}:${pkg.id}:${crypto.randomUUID()}`,
      });
    } catch {
      return json({ error: "payment_record_failed" }, 500);
    }
    if (!payment?.id) return json({ error: "payment_record_failed" }, 500);

    const successUrl = `${site}/app/coins?checkout=success&payment_id=${payment.id}&provider=${encodeURIComponent(route.provider_code)}`;
    const cancelUrl = `${site}/app/coins?checkout=cancelled&payment_id=${payment.id}`;

    try {
      const order = await adapter.createCheckout({
        amountMinor: payment.amount_minor,
        currency: payment.currency,
        email: user.email,
        description: "Sigo Coin Package",
        successUrl,
        cancelUrl,
        method,
        mode,
      });

      // Yönlendirmeden önce sipariş kimliği ve URL kalıcı olarak yazılır.
      const checkoutUrl =
        route.provider_code === "utopay"
          ? withCheckoutLocale(order.checkoutUrl, locale)
          : order.checkoutUrl;
      await supabaseRpcService(env, "attach_payment_provider_order", {
        p_payment_id: payment.id,
        p_provider_payment_id: order.providerOrderId,
        p_checkout_url: checkoutUrl,
        p_environment: order.mode,
        p_payment_method: method,
        p_expires_at: order.expiresAt,
      });

      return json({
        paymentId: payment.id,
        status: "requires_action",
        redirectUrl: checkoutUrl,
        provider: route.provider_code,
        mode: order.mode,
        test: order.test,
      });
    } catch (err) {
      const failureCode =
        err instanceof ProviderOrderNotCreatedError
          ? err.message.slice(0, 60)
          : "provider_error";
      try {
        await supabaseRpcService(env, "apply_payment_failure", {
          p_payment_id: payment.id,
          p_failure_code: failureCode,
        });
      } catch {
        // Kayıt pending kalabilir; sipariş oluşmadıysa coin yüklenmez.
      }

      if (err instanceof ProviderOrderNotCreatedError && err.definitive) {
        lastError = err.message;
        continue;
      }
      // Belirsiz sonuç: aynı sipariş için başka sağlayıcı denenmez.
      return json({ error: "payment_ambiguous", provider: route.provider_code }, 502);
    }
  }

  return json({ error: lastError || "checkout_unavailable" }, 502);
}

/* ------------------------------------------------------------------------- */
/* Sipariş durumu                                                             */
/* ------------------------------------------------------------------------- */

interface CaptureError extends Error {
  code: string;
}

function captureError(code: string): CaptureError {
  const err = new Error(code) as CaptureError;
  err.code = code;
  return err;
}

async function capturePaidPayment(
  env: ProviderEnv,
  payment: PaymentRow,
  providerOrderId: string,
  amountMinor: number | null,
  currency: string | null,
  test: boolean
): Promise<{ captured: boolean; duplicate: boolean }> {
  if (payment.provider_payment_id && payment.provider_payment_id !== providerOrderId) {
    throw captureError("payment_mismatch");
  }
  if (amountMinor === null) throw captureError("payment_amount_missing");
  if (amountMinor !== payment.amount_minor) throw captureError("payment_amount_mismatch");
  if (!currency || currency.toUpperCase() !== payment.currency.toUpperCase()) {
    throw captureError("payment_currency_mismatch");
  }
  if (payment.environment !== (test ? "test" : "live")) {
    throw captureError("environment_mismatch");
  }
  if (payment.status === "paid") return { captured: false, duplicate: true };
  if (payment.status !== "pending" && payment.status !== "requires_action") {
    // failed/expired/refunded kayıtlar otomatik yüklenmez.
    return { captured: false, duplicate: false };
  }

  await supabaseRpcService(
    env,
    test ? "apply_test_payment_capture" : "apply_payment_capture",
    {
      p_payment_id: payment.id,
      p_provider_payment_id: providerOrderId,
      p_amount_minor: amountMinor,
    }
  );
  return { captured: true, duplicate: false };
}

async function failPayment(env: ProviderEnv, paymentId: string, code: string): Promise<void> {
  try {
    await supabaseRpcService(env, "apply_payment_failure", {
      p_payment_id: paymentId,
      p_failure_code: code.slice(0, 60),
    });
  } catch {
    // Idempotent; webhook tekrarında yeniden denenir.
  }
}

async function findPaymentByOrder(
  env: ProviderEnv,
  provider: string,
  providerOrderId: string
): Promise<PaymentRow | null> {
  const rows = await supabaseSelect<PaymentRow>(
    env,
    "payments",
    `provider=eq.${encodeURIComponent(provider)}&provider_payment_id=eq.${encodeURIComponent(
      providerOrderId
    )}&select=id,user_id,package_id,provider,status,amount_minor,currency,base_coins,bonus_coins,total_coins,provider_payment_id,environment,checkout_url,paid_at,expires_at,credit_mode,test_credited_coins&limit=1`
  );
  return rows[0] ?? null;
}

async function fetchPaymentForUser(
  env: ProviderEnv,
  paymentId: string,
  userId: string
): Promise<PaymentRow | null> {
  const rows = await supabaseSelect<PaymentRow>(
    env,
    "payments",
    `id=eq.${encodeURIComponent(paymentId)}&user_id=eq.${encodeURIComponent(
      userId
    )}&select=id,user_id,package_id,provider,status,amount_minor,currency,base_coins,bonus_coins,total_coins,provider_payment_id,environment,checkout_url,paid_at,expires_at,credit_mode,test_credited_coins&limit=1`
  );
  return rows[0] ?? null;
}

function paymentStatusPayload(payment: PaymentRow): JsonRecord {
  return {
    paymentId: payment.id,
    status: payment.status,
    provider: payment.provider,
    mode: payment.environment,
    test: payment.environment === "test",
    amountMinor: payment.amount_minor,
    currency: payment.currency,
    coins: payment.base_coins + payment.bonus_coins,
    testCreditedCoins: payment.test_credited_coins ?? 0,
    creditMode: payment.credit_mode ?? null,
    checkoutUrl: payment.status === "requires_action" ? payment.checkout_url ?? null : null,
    paidAt: payment.paid_at ?? null,
    expiresAt: payment.expires_at ?? null,
  };
}

export async function handlePaymentOrderStatus(
  env: ProviderEnv,
  user: ProviderAuthUser,
  url: URL
): Promise<Response> {
  const paymentId = (url.searchParams.get("id") ?? "").trim();
  if (!UUID_PATTERN.test(paymentId)) return json({ error: "invalid_payment" }, 400);
  const refresh = url.searchParams.get("refresh") === "1";

  let payment = await fetchPaymentForUser(env, paymentId, user.id);
  if (!payment) return json({ error: "payment_not_found" }, 404);

  if (refresh && (payment.status === "pending" || payment.status === "requires_action")) {
    const adapter = adapterFor(env, payment.provider);
    if (
      adapter &&
      payment.provider_payment_id &&
      (payment.environment === "test" || payment.environment === "live") &&
      adapter.isConfigured(payment.environment as "test" | "live")
    ) {
      try {
        const order = await adapter.fetchOrder(
          payment.provider_payment_id,
          payment.environment as "test" | "live"
        );
        if (order.status === "paid") {
          await capturePaidPayment(
            env,
            payment,
            order.providerOrderId,
            order.amountMinor,
            order.currency,
            order.test
          );
        } else if (
          order.status === "failed" ||
          order.status === "expired" ||
          order.status === "underpaid"
        ) {
          await failPayment(env, payment.id, order.status);
        }
        payment = (await fetchPaymentForUser(env, paymentId, user.id)) ?? payment;
      } catch {
        // Sunucu doğrulaması geçici olarak başarısızsa mevcut kayıt döner.
      }
    }
  }

  return json(paymentStatusPayload(payment));
}

/* ------------------------------------------------------------------------- */
/* Webhook                                                                    */
/* ------------------------------------------------------------------------- */

async function claimUtopayEvent(
  env: ProviderEnv,
  paymentId: string,
  eventId: string,
  eventType: string
): Promise<boolean> {
  try {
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
            provider: "utopay",
            event_id: eventId,
            payment_id: paymentId,
            event_type: eventType.slice(0, 60),
          },
        ]),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) return false;
    const rows = (await res.json().catch(() => null)) as unknown;
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    // Denetim kaydı yazılamasa bile capture idempotent olduğundan işlem sürer.
    return false;
  }
}

export async function handleUtopayWebhook(
  req: Request,
  env: ProviderEnv
): Promise<Response> {
  const adapter = adapterFor(env, "utopay");
  if (!adapter) return json({ error: "provider_not_found" }, 404);

  const rawBody = await req.text();
  if (!rawBody || rawBody.length > 200_000) {
    return json({ error: "invalid_body" }, 400);
  }

  const signature = req.headers.get("x-utopay-signature");
  const eventHeader = req.headers.get("x-utopay-event");
  const verification = await adapter.verifyWebhook(rawBody, signature);
  if (!verification.ok) {
    if (verification.reason === "not_configured") {
      return json({ error: "webhook_not_configured" }, 503);
    }
    return json({ error: "invalid_signature" }, 400);
  }

  const event = adapter.parseWebhook(rawBody, eventHeader);
  if (!event) return json({ error: "invalid_payload" }, 400);

  if (!["payment.succeeded", "payment.failed", "payment.expired", "payment.underpaid"].includes(event.event)) {
    return json({ ok: true, ignored: "unsupported_event" }, 200);
  }

  let payment: PaymentRow | null = null;
  try {
    payment = await findPaymentByOrder(env, "utopay", event.orderId);
  } catch {
    // Şema hazır değilse veya DB geçici olarak erişilemezse sağlayıcı
    // yeniden denesin diye 503 döneriz; ham hata gövdesi sızdırılmaz.
    return json({ error: "temporarily_unavailable" }, 503);
  }
  if (!payment) {
    // Sipariş bu projeye ait değil veya henüz kaydedilmedi; tekrar denemeyi
    // tetiklememek için 2xx döneriz, coin yüklenmez.
    return json({ ok: true, ignored: "unknown_order" }, 200);
  }

  if (payment.environment !== (event.test ? "test" : "live")) {
    return json({ error: "environment_mismatch" }, 400);
  }

  const eventId = `${event.orderId}:${event.event}`;
  const freshEvent = await claimUtopayEvent(env, payment.id, eventId, event.event);

  if (event.status === "paid") {
    try {
      const result = await capturePaidPayment(
        env,
        payment,
        event.orderId,
        event.amountMinor,
        event.currency,
        event.test
      );
      if (result.duplicate) {
        return json({ ok: true, status: "paid", duplicate: true, test: event.test }, 200);
      }
      if (!result.captured) {
        return json({ ok: true, ignored: "payment_not_capturable", test: event.test }, 200);
      }
      return json(
        { ok: true, status: "paid", test: event.test, firstDelivery: freshEvent },
        200
      );
    } catch (err) {
      const code = (err as CaptureError).code ?? "capture_failed";
      if (
        code === "payment_amount_mismatch" ||
        code === "payment_currency_mismatch" ||
        code === "environment_mismatch" ||
        code === "payment_mismatch" ||
        code === "payment_amount_missing"
      ) {
        return json({ error: code }, 400);
      }
      return json({ error: "capture_failed" }, 500);
    }
  }

  // Başarısız / süresi dolmuş / eksik ödemelerde coin yüklenmez.
  const failureCode =
    event.status === "expired"
      ? "expired"
      : event.status === "underpaid"
        ? "underpaid"
        : "provider_failed";
  await failPayment(env, payment.id, failureCode);
  return json(
    { ok: true, status: event.status === "unknown" ? "failed" : event.status, test: event.test },
    200
  );
}

/* ------------------------------------------------------------------------- */
/* Admin: bağlantı testi                                                      */
/* ------------------------------------------------------------------------- */

export async function handleProviderConnectionTest(
  req: Request,
  env: ProviderEnv
): Promise<Response> {
  let body: JsonRecord | null = null;
  try {
    body = (await req.json()) as JsonRecord;
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const code = typeof body?.code === "string" ? body.code.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,32}$/.test(code)) return json({ error: "invalid_provider" }, 400);

  const adapter = adapterFor(env, code);
  if (!adapter) return json({ error: "adapter_not_available" }, 501);

  const result = await adapter.testConnection();
  try {
    await supabaseRpcService(env, "admin_record_payment_provider_test", {
      p_code: code,
      p_ok: result.ok,
      p_latency_ms: result.latencyMs,
      p_error: result.error,
    });
  } catch {
    // Test sonucu kaydı başarısız olsa da yanıt döner.
  }

  return json({
    ok: result.ok,
    latencyMs: result.latencyMs,
    mode: result.mode,
    error: result.error,
  });
}
