import { createUtopayAdapter, resolveUtopayCardProvider, steerUtopayCardCheckoutUrl } from "./utopay";
import { normalizeCampaignCode } from "../campaignCode";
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
const PURCHASE_APP_VERSION_PATTERN = /^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$/;

function normalizePurchaseAppVersion(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().replace(/^v/i, "");
  return clean.length > 0 && clean.length <= 40 && PURCHASE_APP_VERSION_PATTERN.test(clean)
    ? clean
    : null;
}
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

/** Cloudflare'ın eklediği alıcı ülkesi; geçersiz/anonim değerler yok sayılır. */
function buyerCountryFrom(req: Request): string | null {
  const raw = req.headers.get("cf-ipcountry");
  if (!raw) return null;
  const value = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(value) || value === "XX") return null;
  return value;
}

/** Paket kartının ön kontrolü; sipariş veya ödeme kaydı açmaz. */
export async function handleCardAvailability(req: Request, env: ProviderEnv, url: URL): Promise<Response> {
  const amountMinor = Number(url.searchParams.get("amountMinor"));
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1 || amountMinor > 100_000_000) {
    return json({ error: "invalid_amount" }, 400);
  }
  const buyerCountry = buyerCountryFrom(req);
  if (!buyerCountry) return json({ available: null });
  try {
    const route = await resolveUtopayCardProvider(env, { amountMinor, currency: "USD", buyerCountry });
    return json({ available: Boolean(route) });
  } catch {
    return json({ error: "card_route_lookup_failed" }, 503);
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
  // Seçilen kanal, rotayı belirleyen `method`'tan ayrıdır: finansal kayıt ve
  // payment_routes hâlâ "card" görür, yalnızca sağlayıcının ödeme sayfasında
  // gösterdiği yöntem listesi daralır. Tanınmayan değer "kart" gibi davranır.
  const railRaw = typeof body?.rail === "string" ? body.rail.trim().toLowerCase() : "";
  const preferredRail: "card" | "crypto" | null = railRaw === "crypto" ? "crypto" : "card";
  const locale = normalizeCheckoutLocale(
    typeof body?.locale === "string" ? body.locale : req.headers.get("accept-language")
  );
  const buyerCountry = buyerCountryFrom(req);
  // Görüşme sırası paket satışı: aktif 1:1 görüşmenin kimliği (opsiyonel).
  // Geçersiz/boş değer yok sayılır; atıf sunucuda taraflılık ve süre
  // kurallarıyla ayrıca doğrulanır.
  const callIdRaw = typeof body?.callId === "string" ? body.callId.trim() : "";
  const callId = UUID_PATTERN.test(callIdRaw) ? callIdRaw : "";
  const appVersion = normalizePurchaseAppVersion(body?.appVersion);
  const campaignCode = normalizeCampaignCode(body?.campaignCode);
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

    if (appVersion) {
      // Sürüm ek bilgidir; kaydedilemese bile ödeme akışı kesilmez.
      try {
        await supabaseRpcService(env, "payments_set_app_version", {
          p_payment_id: payment.id,
          p_user_id: user.id,
          p_app_version: appVersion,
        });
      } catch (err) {
        console.warn("provider_checkout_app_version_failed", {
          paymentId: payment.id,
          message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
        });
      }
    }

    if (callId) {
      // Satış atfı yalnızca ek bilgidir: bağlama başarısız olsa da ödeme akışı
      // kesilmez, kullanıcı ödemeye devam eder.
      try {
        await supabaseRpcService(env, "payments_attach_call", {
          p_payment_id: payment.id,
          p_call_id: callId,
          p_user_id: user.id,
        });
      } catch (err) {
        console.warn("provider_checkout_call_attach_failed", {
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
        console.warn("provider_checkout_campaign_attach_failed", {
          paymentId: payment.id,
          message: err instanceof Error ? err.message.slice(0, 200) : "unknown",
        });
      }
    }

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
        preferredRail,
        buyerCountry,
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

      if (order.cardUnavailable) {
        await failPayment(env, payment.id, "card_unavailable");
        return json({ error: "card_unavailable" }, 409);
      }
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

  if (lastError === "card_unavailable") return json({ error: "card_unavailable" }, 409);
  if (lastError === "card_route_lookup_failed") return json({ error: lastError }, 503);
  return json({ error: lastError || "checkout_unavailable" }, 502);
}

/* ------------------------------------------------------------------------- */
/* Fastcoin sohbet siparişi: otomatik ödeme bağlantısı                        */
/* ------------------------------------------------------------------------- */

interface SellerOrderRow {
  id: string;
  order_no: number | string;
  buyer_id: string;
  conversation_id: string;
  package_name: string;
  coins: number;
  price_minor: number;
  currency: string;
  payment_method: string;
  status: string;
  payment_id?: string | null;
}

function rpcErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "";
}

function sellerOrderCheckoutPayload(
  payment: PaymentRow,
  redirectUrl: string,
  order: SellerOrderRow
): JsonRecord {
  return {
    paymentId: payment.id,
    status: "requires_action",
    redirectUrl,
    provider: payment.provider,
    mode: payment.environment,
    test: payment.environment === "test",
    orderId: order.id,
    orderNo: String(order.order_no),
  };
}

/** Sipariş kartına bağlantıyı yazar; başarısız olsa da ödeme akışı sürer. */
async function attachSellerPaymentLink(
  env: ProviderEnv,
  orderId: string,
  paymentId: string
): Promise<void> {
  try {
    await supabaseRpcService(env, "seller_order_attach_payment_link", {
      p_order_id: orderId,
      p_payment_id: paymentId,
    });
  } catch {
    // Kart bir sonraki açılış/dokunuşta aynı bağlantıyı gösterecek.
  }
}

/**
 * POST /payments/seller-order
 *
 * Sohbetteki Fastcoin sipariş kartından "Kart / Kripto" seçilerek oluşturulan
 * sipariş için ödeme bağlantısı üretir. Aynı sipariş için açık bir bağlantı
 * varsa yenisi açılmaz, mevcut bağlantı döner.
 */
export async function handleSellerOrderCheckout(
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
  const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
  if (!UUID_PATTERN.test(orderId)) return json({ error: "invalid_order" }, 400);
  const locale = normalizeCheckoutLocale(
    typeof body?.locale === "string" ? body.locale : req.headers.get("accept-language")
  );
  const buyerCountry = buyerCountryFrom(req);

  let orders: SellerOrderRow[];
  try {
    orders = await supabaseSelect<SellerOrderRow>(
      env,
      "seller_orders",
      `id=eq.${encodeURIComponent(orderId)}&buyer_id=eq.${encodeURIComponent(
        user.id
      )}&select=id,order_no,buyer_id,conversation_id,package_name,coins,price_minor,currency,payment_method,status,payment_id&limit=1`
    );
  } catch {
    return json({ error: "order_lookup_failed" }, 503);
  }
  const order = orders[0];
  if (!order) return json({ error: "order_not_found" }, 404);
  if (order.status === "completed") return json({ error: "order_already_paid" }, 409);
  if (order.status === "cancelled") return json({ error: "order_cancelled" }, 409);
  if (order.payment_method !== "card" && order.payment_method !== "crypto") {
    return json({ error: "method_not_link" }, 409);
  }
  const amountMinor = Number(order.price_minor);
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    return json({ error: "invalid_order_price" }, 409);
  }
  const currency = (order.currency || "USD").trim() || "USD";

  // Ödeme kaydı ve sağlayıcı yönlendirmesi finansal olarak "card" kanalıyla
  // yürür; kripto seçimi yalnızca sağlayıcı ödeme sayfasındaki yöntem
  // listesini daraltır (preferredRail).
  let routes: RouteRow[] = [];
  try {
    routes = await supabaseRpcService<RouteRow[]>(env, "resolve_payment_providers", {
      p_method: "card",
      p_amount_minor: amountMinor,
      p_currency: currency,
    });
  } catch {
    return json({ error: "routing_unavailable" }, 503);
  }
  if (!Array.isArray(routes) || routes.length === 0) {
    return json({ error: "payment_not_configured" }, 503);
  }

  const preferredRail: "card" | "crypto" = order.payment_method === "crypto" ? "crypto" : "card";
  const site = siteUrl(env);
  let lastError = "checkout_unavailable";

  const prepareErrorResponse = (err: unknown): Response => {
    const message = rpcErrorMessage(err);
    for (const code of ["order_already_paid", "order_cancelled", "method_not_link", "order_not_found"]) {
      if (message.includes(code)) {
        return json({ error: code }, code === "order_not_found" ? 404 : 409);
      }
    }
    return json({ error: "payment_record_failed" }, 500);
  };

  /**
   * Açık bir ödeme bağlantısını döner. UTOPAY kart siparişi ise bağlantı
   * alıcının ülkesine göre doğrulanmış sağlayıcıya yönlendirilir ve kalıcı
   * olarak güncellenir; böylece daha önce açılmış eski (Stix) bağlantı bir
   * daha açılmaz. Doğrulanmış kart sağlayıcısı yoksa bağlantı düşürülür.
   */
  const reusePendingPayment = async (pending: PaymentRow): Promise<Response> => {
    const providerOrderId = pending.provider_payment_id as string;
    let checkoutUrl = pending.checkout_url as string;
    let current = pending;
    if (pending.provider === "utopay" && pending.environment === "live" && preferredRail === "card") {
      let steered: string | null;
      try {
        steered = await steerUtopayCardCheckoutUrl(env, {
          checkoutUrl,
          amountMinor: pending.amount_minor,
          currency: pending.currency,
          buyerCountry,
        });
      } catch {
        return json({ error: "card_route_lookup_failed" }, 503);
      }
      if (!steered) {
        // Önceden açılan bağlantıdan tahsilat yolda olabilir. Yeni konumdaki
        // yöntem yokluğu mevcut bir ödemeyi başarısız kılmaz.
        return json({ error: "card_unavailable" }, 409);
      }
      const nextUrl = withCheckoutLocale(steered, locale);
      if (nextUrl !== checkoutUrl) {
        try {
          const updated = await supabaseRpcService<PaymentRow>(
            env,
            "attach_payment_provider_order",
            {
              p_payment_id: pending.id,
              p_provider_payment_id: providerOrderId,
              p_checkout_url: nextUrl,
              p_environment: pending.environment,
              p_payment_method: "card",
              p_expires_at: pending.expires_at ?? null,
            }
          );
          if (updated && updated.id) current = updated;
        } catch {
          // Kalıcı yazılamazsa yanıt yine yönlendirilmiş adresle döner.
        }
        checkoutUrl = nextUrl;
      }
    }
    await attachSellerPaymentLink(env, order.id, current.id);
    return json(sellerOrderCheckoutPayload(current, checkoutUrl, order));
  };

  for (const route of routes.slice(0, MAX_ATTEMPTS)) {
    const routeMode: "live" | "test" = route.provider_mode === "live" ? "live" : "test";
    const routeAdapter = adapterFor(env, route.provider_code);
    if (!routeAdapter) continue;
    if (!routeAdapter.isConfigured(routeMode)) {
      lastError = "provider_not_configured";
      continue;
    }

    const prepareArgs = {
      p_order_id: order.id,
      p_user_id: user.id,
      p_provider: route.provider_code,
      p_environment: routeMode,
    };

    let payment: PaymentRow;
    try {
      payment = await supabaseRpcService<PaymentRow>(env, "seller_prepare_payment", prepareArgs);
    } catch (err) {
      return prepareErrorResponse(err);
    }
    if (!payment?.id) return json({ error: "payment_record_failed" }, 500);

    // Aynı sipariş için açık bağlantı varsa (ikinci dokunuş / sayfadan dönüş)
    // yeni sağlayıcı siparişi açmadan mevcut bağlantı döner.
    if (payment.status === "requires_action" && payment.checkout_url && payment.provider_payment_id) {
      const expiresAt = payment.expires_at ? new Date(payment.expires_at).getTime() : 0;
      if (!expiresAt || expiresAt > Date.now()) {
        return reusePendingPayment(payment);
      }
      // Süresi dolmuş bağlantı: kaydı düşür, yeni deneme aç.
      try {
        await supabaseRpcService(env, "apply_payment_failure", {
          p_payment_id: payment.id,
          p_failure_code: "expired",
        });
      } catch {
        // Düşürülemezse aşağıdaki yeni kayıt denemesi yine de denenir.
      }
      try {
        payment = await supabaseRpcService<PaymentRow>(env, "seller_prepare_payment", prepareArgs);
      } catch (err) {
        return prepareErrorResponse(err);
      }
      if (!payment?.id) return json({ error: "payment_record_failed" }, 500);
      if (payment.status === "requires_action" && payment.checkout_url && payment.provider_payment_id) {
        return reusePendingPayment(payment);
      }
    }

    const mode: "live" | "test" = payment.environment === "live" ? "live" : "test";
    const adapter = adapterFor(env, payment.provider) ?? routeAdapter;
    if (!adapter.isConfigured(mode)) {
      lastError = "provider_not_configured";
      continue;
    }

    const successUrl = `${site}/app/coins?checkout=success&payment_id=${payment.id}&provider=${encodeURIComponent(
      payment.provider
    )}&seller_order=${order.id}`;
    const cancelUrl = `${site}/app/coins?checkout=cancelled&payment_id=${payment.id}&seller_order=${order.id}`;

    try {
      const created = await adapter.createCheckout({
        amountMinor: payment.amount_minor,
        currency: payment.currency,
        email: user.email,
        description: `Fastcoin Order #FC-${order.order_no} — ${order.coins} Coins`,
        successUrl,
        cancelUrl,
        method: "card",
        preferredRail,
        buyerCountry,
        mode,
      });

      // Yönlendirmeden önce sağlayıcı siparişi ve URL kalıcı olarak yazılır.
      const checkoutUrl =
        payment.provider === "utopay"
          ? withCheckoutLocale(created.checkoutUrl, locale)
          : created.checkoutUrl;
      const attached = await supabaseRpcService<PaymentRow>(
        env,
        "attach_payment_provider_order",
        {
          p_payment_id: payment.id,
          p_provider_payment_id: created.providerOrderId,
          p_checkout_url: checkoutUrl,
          p_environment: created.mode,
          p_payment_method: "card",
          p_expires_at: created.expiresAt,
        }
      );

      if (created.cardUnavailable) {
        await failPayment(env, payment.id, "card_unavailable");
        return json({ error: "card_unavailable" }, 409);
      }
      await attachSellerPaymentLink(env, order.id, payment.id);
      return json(
        sellerOrderCheckoutPayload(
          attached && attached.id ? attached : payment,
          checkoutUrl,
          order
        )
      );
    } catch (err) {
      // Eşzamanlı ikinci dokunuş aynı ödeme kaydına bağlantıyı yazmış olabilir;
      // bu durumda kaydı başarısız saymadan onun bağlantısı döner.
      const current = await fetchPaymentForUser(env, payment.id, user.id).catch(() => null);
      if (
        current &&
        current.status === "requires_action" &&
        current.checkout_url &&
        current.provider_payment_id
      ) {
        return reusePendingPayment(current);
      }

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
      return json({ error: "payment_ambiguous", provider: payment.provider }, 502);
    }
  }

  if (lastError === "card_unavailable") return json({ error: "card_unavailable" }, 409);
  if (lastError === "card_route_lookup_failed") return json({ error: lastError }, 503);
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
