/**
 * SIGO VIP mağaza doğrulama katmanı.
 *
 * Kurallar:
 * - İstemciden gelen "vip=true" asla güvenilmez; yetki yalnızca Apple/Google
 *   sunucu API'lerinden doğrulanan işlemle `vip_apply_store_subscription`
 *   üzerinden yazılır.
 * - Webhook imzaları doğrulanır (Apple JWS zinciri, Google Pub/Sub OIDC).
 * - Tüm yazımlar idempotenttir; mağaza tekrar denemeleri çift olay üretmez.
 * - Coin cüzdanı ve kazanç sistemine hiçbir yazım yapılmaz.
 */

export interface VipEnv {
  PUBLIC_BASE_URL?: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GOOGLE_PLAY_SA_EMAIL?: string;
  GOOGLE_PLAY_SA_PRIVATE_KEY?: string;
  GOOGLE_PLAY_PACKAGE_NAME?: string;
  APPLE_ISSUER_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY_P8?: string;
  APPLE_BUNDLE_ID?: string;
  GOOGLE_PUBSUB_AUDIENCE?: string;
  GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL?: string;
}

type VipPlatform = "apple" | "google";
type VipStatus =
  | "trialing"
  | "active"
  | "grace_period"
  | "billing_retry"
  | "cancelled"
  | "expired"
  | "refunded"
  | "revoked";

interface ApplyInput {
  userId: string;
  platform: VipPlatform;
  productCode: string;
  storeTransactionId: string;
  originalTransactionId: string;
  status: VipStatus;
  expiresAt: string | null;
  startedAt: string | null;
  autoRenew: boolean | null;
  environment: "production" | "sandbox";
  raw: Record<string, unknown>;
}

interface GoogleLineItem {
  productId?: string;
  expiryTime?: string;
  autoRenewingPlan?: { autoRenewEnabled?: boolean };
  offerDetails?: { basePlanId?: string; offerId?: string; offerTags?: string[] };
}

interface GoogleSubscriptionV2 {
  subscriptionState?: string;
  lineItems?: GoogleLineItem[];
  startTime?: string;
  latestOrderId?: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  externalAccountIdentifiers?: {
    obfuscatedExternalAccountId?: string;
    obfuscatedExternalProfileId?: string;
  };
  testPurchase?: Record<string, unknown> | null;
}

export interface AppleTransactionPayload {
  transactionId?: string;
  originalTransactionId?: string;
  bundleId?: string;
  productId?: string;
  purchaseDate?: number;
  originalPurchaseDate?: number;
  expiresDate?: number;
  type?: string;
  appAccountToken?: string;
  currency?: string;
  price?: number;
  offerType?: number;
  revocationDate?: number;
  revocationReason?: number;
  inAppOwnershipType?: string;
  environment?: string;
  signedDate?: number;
}

interface AppleRenewalPayload {
  autoRenewStatus?: number;
  expirationIntent?: number;
  gracePeriodExpiresDate?: number;
  isInBillingRetryPeriod?: boolean;
  environment?: string;
}

interface AppleNotificationPayload {
  notificationType?: string;
  subtype?: string;
  notificationUUID?: string;
  signedDate?: number;
  data?: {
    appAppleId?: number;
    bundleId?: string;
    environment?: string;
    signedTransactionInfo?: string;
    signedRenewalInfo?: string;
    status?: number;
  };
}

interface DecodedJws<T> {
  header: Record<string, unknown>;
  payload: T;
  signingInput: Uint8Array;
  signature: Uint8Array;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GOOGLE_SUBS_URL = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const APPLE_PROD = "https://api.storekit.itunes.apple.com";
const APPLE_SANDBOX = "https://api.storekit-sandbox.itunes.apple.com";
const APPLE_ROOT_G3_URL = "https://www.apple.com/certificateauthority/AppleRootCA-G3.cer";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

/* ------------------------------------------------------------------------- */
/* Kodlama yardımcıları                                                      */
/* ------------------------------------------------------------------------- */

function base64urlEncode(data: Uint8Array): string {
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJws<T>(token: string): DecodedJws<T> | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0]))) as Record<
      string,
      unknown
    >;
    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1]))) as T;
    return {
      header,
      payload,
      signingInput: new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
      signature: base64urlDecode(parts[2]),
    };
  } catch {
    return null;
  }
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\\n/g, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function isoFromMs(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return new Date(value).toISOString();
}

function isoFromString(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function accountIdWithoutDashes(id: string): string {
  return id.replace(/-/g, "").toLowerCase();
}

function uuidFromAccountId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const compact = value.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(compact)) return null;
  const uuid = `${compact.slice(0, 8)}-${compact.slice(8, 12)}-${compact.slice(12, 16)}-${compact.slice(
    16,
    20
  )}-${compact.slice(20)}`;
  return UUID_PATTERN.test(uuid) ? uuid : null;
}

/* ------------------------------------------------------------------------- */
/* Supabase (service_role) yardımcıları                                      */
/* ------------------------------------------------------------------------- */

async function supabaseServiceFetch(
  env: VipEnv,
  path: string,
  init?: RequestInit
): Promise<Response | null> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;
  try {
    return await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    return null;
  }
}

async function rpcVip(
  env: VipEnv,
  fn: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("service_key_missing");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`rpc_${fn}_failed:${res.status}:${text.slice(0, 200)}`);
  }
  return res.json().catch(() => null);
}

async function findVipProductCode(
  env: VipEnv,
  platform: VipPlatform,
  storeProductId: string
): Promise<string | null> {
  const column = platform === "apple" ? "apple_product_id" : "google_product_id";
  const res = await supabaseServiceFetch(
    env,
    `vip_products?${column}=eq.${encodeURIComponent(storeProductId)}` +
      "&is_active=eq.true&select=code&limit=1"
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as { code?: string }[] | null;
  return typeof rows?.[0]?.code === "string" ? rows[0].code : null;
}

async function findSubscriptionOwner(
  env: VipEnv,
  platform: VipPlatform,
  storeTransactionId: string
): Promise<string | null> {
  const res = await supabaseServiceFetch(
    env,
    `vip_subscriptions?platform=eq.${platform}` +
      `&store_transaction_id=eq.${encodeURIComponent(storeTransactionId)}` +
      "&select=user_id&limit=1"
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as { user_id?: string }[] | null;
  const id = rows?.[0]?.user_id;
  return typeof id === "string" && UUID_PATTERN.test(id) ? id : null;
}

async function applySubscription(
  env: VipEnv,
  input: ApplyInput
): Promise<Record<string, unknown>> {
  const raw = await rpcVip(env, "vip_apply_store_subscription", {
    p_user_id: input.userId,
    p_platform: input.platform,
    p_product_code: input.productCode,
    p_store_transaction_id: input.storeTransactionId.slice(0, 500),
    p_original_transaction_id: input.originalTransactionId.slice(0, 500),
    p_status: input.status,
    p_expires_at: input.expiresAt,
    p_started_at: input.startedAt,
    p_auto_renew: input.autoRenew,
    p_environment: input.environment,
    p_country_code: null,
    p_currency: null,
    p_price_minor: null,
    p_raw: input.raw,
  });
  const data = (raw ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    isVip: Boolean(data.is_vip),
    event: typeof data.event === "string" ? data.event : null,
    subscription: data.subscription ?? null,
  };
}

function mapApplyError(err: unknown): Response {
  const message = err instanceof Error ? err.message : "";
  if (message.includes("subscription_owned_by_other")) {
    return json({ error: "subscription_owned_by_other" }, 409);
  }
  if (message.includes("unknown_product")) return json({ error: "product_unmapped" }, 409);
  if (message.includes("profile_not_found")) return json({ error: "profile_not_found" }, 404);
  return json({ error: "subscription_apply_failed" }, 500);
}

/* ------------------------------------------------------------------------- */
/* Google Play                                                               */
/* ------------------------------------------------------------------------- */

let googlePlayTokenCache: { token: string; expiresAt: number } | null = null;

async function googlePlayAccessToken(env: VipEnv): Promise<string | null> {
  const email = env.GOOGLE_PLAY_SA_EMAIL?.trim();
  const privateKey = env.GOOGLE_PLAY_SA_PRIVATE_KEY;
  if (!email || !privateKey) return null;

  const now = Math.floor(Date.now() / 1000);
  if (googlePlayTokenCache && googlePlayTokenCache.expiresAt - 60 > now) {
    return googlePlayTokenCache.token;
  }

  const encoder = new TextEncoder();
  const encode = (obj: unknown) => base64urlEncode(encoder.encode(JSON.stringify(obj)));
  const claims = {
    iss: email,
    scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const data = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      pemToArrayBuffer(privateKey),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"]
    );
  } catch {
    return null;
  }
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    encoder.encode(data)
  );
  const assertion = `${data}.${base64urlEncode(new Uint8Array(signature))}`;

  let res: Response;
  try {
    res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  const payload = (await res.json().catch(() => null)) as
    | { access_token?: string; expires_in?: number }
    | null;
  if (!payload?.access_token) return null;
  googlePlayTokenCache = {
    token: payload.access_token,
    expiresAt: now + (payload.expires_in ?? 3600),
  };
  return payload.access_token;
}

async function fetchGoogleSubscription(
  env: VipEnv,
  purchaseToken: string
): Promise<{ purchase: GoogleSubscriptionV2 | null; status: number }> {
  const accessToken = await googlePlayAccessToken(env);
  if (!accessToken) return { purchase: null, status: 503 };
  const packageName = (env.GOOGLE_PLAY_PACKAGE_NAME ?? "com.sigo.litxtech").trim();
  let res: Response;
  try {
    res = await fetch(
      `${GOOGLE_SUBS_URL}/${encodeURIComponent(packageName)}` +
        `/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
  } catch {
    return { purchase: null, status: 502 };
  }
  if (res.status === 401 || res.status === 403) {
    googlePlayTokenCache = null;
    return { purchase: null, status: 502 };
  }
  if (res.status === 404) return { purchase: null, status: 404 };
  if (!res.ok) return { purchase: null, status: 502 };
  const purchase = (await res.json().catch(() => null)) as GoogleSubscriptionV2 | null;
  return { purchase, status: purchase ? 200 : 502 };
}

function googleStatus(state: string | undefined): VipStatus | null {
  switch (state) {
    case "SUBSCRIPTION_STATE_ACTIVE":
      return "active";
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return "grace_period";
    case "SUBSCRIPTION_STATE_ON_HOLD":
      return "billing_retry";
    case "SUBSCRIPTION_STATE_PAUSED":
      return "cancelled";
    case "SUBSCRIPTION_STATE_CANCELED":
      return "cancelled";
    case "SUBSCRIPTION_STATE_EXPIRED":
      return "expired";
    default:
      return null;
  }
}

function latestExpiry(lineItems: GoogleLineItem[]): string | null {
  let latest: number | null = null;
  for (const item of lineItems) {
    const time = item.expiryTime ? new Date(item.expiryTime).getTime() : NaN;
    if (Number.isFinite(time) && (latest === null || time > latest)) latest = time;
  }
  return latest === null ? null : new Date(latest).toISOString();
}

/** Doğrulama akışında ürün ve abonelik hattı kullanıcıya bağlanır. */
export async function handleGoogleVipVerify(
  req: Request,
  env: VipEnv,
  userId: string
): Promise<Response> {
  if (
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    !env.GOOGLE_PLAY_SA_EMAIL ||
    !env.GOOGLE_PLAY_SA_PRIVATE_KEY
  ) {
    return json({ error: "payment_not_configured" }, 503);
  }

  const body = (await req.json().catch(() => null)) as
    | { productId?: string; purchaseToken?: string }
    | null;
  const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
  const purchaseToken =
    typeof body?.purchaseToken === "string" ? body.purchaseToken.trim() : "";
  if (!productId || productId.length > 100 || !purchaseToken || purchaseToken.length > 6000) {
    return json({ error: "invalid_purchase" }, 400);
  }

  const { purchase, status } = await fetchGoogleSubscription(env, purchaseToken);
  if (status === 503) return json({ error: "payment_not_configured" }, 503);
  if (status === 404) return json({ error: "purchase_not_found" }, 404);
  if (!purchase) return json({ error: "play_api_error" }, 502);

  const state = purchase.subscriptionState ?? "";
  if (state === "SUBSCRIPTION_STATE_PENDING") return json({ error: "purchase_pending" }, 409);
  if (state === "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED") {
    return json({ error: "purchase_cancelled" }, 409);
  }

  const lineItems = Array.isArray(purchase.lineItems) ? purchase.lineItems : [];
  const lineItem =
    lineItems.find((item) => item.productId === productId) ?? lineItems[0] ?? null;
  if (!lineItem?.productId) return json({ error: "product_unmapped" }, 409);
  if (lineItem.productId !== productId) return json({ error: "product_mismatch" }, 409);

  // Satın alma, uygulama hesabına bağlanmışsa başka kullanıcıya devredilemez.
  const obfuscated = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (
    typeof obfuscated === "string" &&
    obfuscated &&
    obfuscated.toLowerCase() !== accountIdWithoutDashes(userId)
  ) {
    return json({ error: "subscription_owned_by_other" }, 409);
  }

  const mappedStatus = googleStatus(state);
  if (!mappedStatus) return json({ error: "purchase_invalid" }, 402);

  const productCode = await findVipProductCode(env, "google", lineItem.productId);
  if (!productCode) return json({ error: "product_unmapped" }, 409);

  const fingerprint = await sha256Hex(`google:${purchaseToken}`);
  const autoRenew = Boolean(lineItem.autoRenewingPlan?.autoRenewEnabled);
  try {
    const result = await applySubscription(env, {
      userId,
      platform: "google",
      productCode,
      storeTransactionId: fingerprint,
      originalTransactionId: fingerprint,
      status: mappedStatus,
      expiresAt: latestExpiry(lineItems),
      startedAt: isoFromString(purchase.startTime),
      autoRenew,
      environment: purchase.testPurchase ? "sandbox" : "production",
      raw: {
        source: "verify",
        product_id: lineItem.productId,
        base_plan_id: lineItem.offerDetails?.basePlanId ?? null,
        subscription_state: state,
        order_id: purchase.latestOrderId ?? null,
        fingerprint,
      },
    });
    return json(result);
  } catch (err) {
    return mapApplyError(err);
  }
}

/** Pub/Sub push gövdesindeki abonelik bildirimini işler. */
export async function handleGoogleVipWebhook(
  req: Request,
  env: VipEnv
): Promise<Response> {
  const audience = env.GOOGLE_PUBSUB_AUDIENCE?.trim();
  const expectedEmail = env.GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL?.trim();
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !audience || !expectedEmail) {
    return json({ error: "webhook_not_configured" }, 503);
  }

  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  const idToken = auth.slice(7).trim();
  if (!idToken) return json({ error: "unauthorized" }, 401);

  let tokenInfo: { aud?: string; email?: string; email_verified?: string | boolean } | null;
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!res.ok) return json({ error: "unauthorized" }, 401);
    tokenInfo = (await res.json().catch(() => null)) as typeof tokenInfo;
  } catch {
    return json({ error: "auth_unavailable" }, 502);
  }
  const emailVerified =
    tokenInfo?.email_verified === true || tokenInfo?.email_verified === "true";
  if (tokenInfo?.aud !== audience || tokenInfo?.email !== expectedEmail || !emailVerified) {
    return json({ error: "unauthorized" }, 401);
  }

  const body = (await req.json().catch(() => null)) as
    | { message?: { data?: string; messageId?: string } }
    | null;
  const encoded = body?.message?.data;
  if (!encoded) return json({ error: "invalid_message" }, 400);

  let notification: Record<string, unknown>;
  try {
    notification = JSON.parse(new TextDecoder().decode(base64urlDecode(encoded))) as Record<
      string,
      unknown
    >;
  } catch {
    return json({ error: "invalid_message" }, 400);
  }

  if (notification.testNotification) return json({ ok: true, test: true });
  const expectedPackage = (env.GOOGLE_PLAY_PACKAGE_NAME ?? "com.sigo.litxtech").trim();
  if (
    typeof notification.packageName === "string" &&
    notification.packageName !== expectedPackage
  ) {
    return json({ ok: true, ignored: "package_mismatch" });
  }
  if (notification.voidedPurchaseNotification) {
    return await handleGoogleVoided(env, notification.voidedPurchaseNotification);
  }

  const sub = notification.subscriptionNotification as
    | { purchaseToken?: string; subscriptionId?: string; notificationType?: number }
    | undefined;
  const purchaseToken = typeof sub?.purchaseToken === "string" ? sub.purchaseToken : "";
  if (!purchaseToken) return json({ ok: true, ignored: "no_subscription" });

  const { purchase, status } = await fetchGoogleSubscription(env, purchaseToken);
  if (status === 503) return json({ error: "webhook_not_configured" }, 503);
  if (status === 404) return json({ ok: true, ignored: "purchase_not_found" });
  if (!purchase) return json({ error: "play_api_error" }, 502);

  const state = purchase.subscriptionState ?? "";
  if (state === "SUBSCRIPTION_STATE_PENDING") return json({ ok: true, ignored: "pending" });
  if (state === "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED") {
    return json({ ok: true, ignored: "pending_cancelled" });
  }

  const lineItems = Array.isArray(purchase.lineItems) ? purchase.lineItems : [];
  const lineItem =
    lineItems.find((item) => item.productId === sub?.subscriptionId) ??
    lineItems[0];
  if (!lineItem?.productId) return json({ ok: true, ignored: "no_line_item" });

  const fingerprint = await sha256Hex(`google:${purchaseToken}`);
  const externalId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  const userId =
    (await findSubscriptionOwner(env, "google", fingerprint)) ??
    uuidFromAccountId(externalId);
  // İlk satın alma doğrulaması istemciden gelir; hesap eşleşmesi yoksa
  // webhook tek başına yetki yazmaz.
  if (!userId) return json({ ok: true, ignored: "unbound" });

  const productCode = await findVipProductCode(env, "google", lineItem.productId);
  if (!productCode) return json({ ok: true, ignored: "unmapped_product" });

  const mappedStatus = googleStatus(state);
  if (!mappedStatus) return json({ ok: true, ignored: "state" });

  try {
    const result = await applySubscription(env, {
      userId,
      platform: "google",
      productCode,
      storeTransactionId: fingerprint,
      originalTransactionId: fingerprint,
      status: mappedStatus,
      expiresAt: latestExpiry(lineItems),
      startedAt: isoFromString(purchase.startTime),
      autoRenew: Boolean(lineItem.autoRenewingPlan?.autoRenewEnabled),
      environment: purchase.testPurchase ? "sandbox" : "production",
      raw: {
        source: "webhook",
        product_id: lineItem.productId,
        base_plan_id: lineItem.offerDetails?.basePlanId ?? null,
        subscription_state: state,
        notification_type: sub?.notificationType ?? null,
        order_id: purchase.latestOrderId ?? null,
        fingerprint,
      },
    });
    return json(result);
  } catch (err) {
    return mapApplyError(err);
  }
}

async function handleGoogleVoided(env: VipEnv, raw: unknown): Promise<Response> {
  const voided = (raw ?? {}) as {
    purchaseToken?: string;
    orderId?: string;
    productType?: number;
  };
  const purchaseToken = typeof voided.purchaseToken === "string" ? voided.purchaseToken : "";
  if (!purchaseToken) return json({ ok: true, ignored: "no_token" });
  const fingerprint = await sha256Hex(`google:${purchaseToken}`);
  const userId = await findSubscriptionOwner(env, "google", fingerprint);
  if (!userId) return json({ ok: true, ignored: "unbound" });

  // İade edilen aboneliğin ürünü mevcut kayıttan bulunur.
  const res = await supabaseServiceFetch(
    env,
    `vip_subscriptions?platform=eq.google&store_transaction_id=eq.${fingerprint}` +
      "&select=vip_products(code)&limit=1"
  );
  const rows = res?.ok
    ? ((await res.json().catch(() => null)) as
        | { vip_products?: { code?: string } | null }[]
        | null)
    : null;
  const productCode = rows?.[0]?.vip_products?.code;
  if (!productCode) return json({ ok: true, ignored: "unmapped_product" });

  try {
    const result = await applySubscription(env, {
      userId,
      platform: "google",
      productCode,
      storeTransactionId: fingerprint,
      originalTransactionId: fingerprint,
      status: "refunded",
      expiresAt: new Date().toISOString(),
      startedAt: null,
      autoRenew: false,
      environment: "production",
      raw: { source: "webhook", voided: true, order_id: voided.orderId ?? null, fingerprint },
    });
    return json(result);
  } catch (err) {
    return mapApplyError(err);
  }
}

/* ------------------------------------------------------------------------- */
/* Apple App Store                                                           */
/* ------------------------------------------------------------------------- */

let appleJwtCache: { token: string; expiresAt: number } | null = null;

function appleConfigured(env: VipEnv): boolean {
  return Boolean(
    env.SUPABASE_SERVICE_ROLE_KEY &&
      env.APPLE_ISSUER_ID &&
      env.APPLE_KEY_ID &&
      env.APPLE_PRIVATE_KEY_P8
  );
}

async function appleServerToken(env: VipEnv): Promise<string | null> {
  if (!appleConfigured(env)) return null;
  const now = Math.floor(Date.now() / 1000);
  if (appleJwtCache && appleJwtCache.expiresAt - 30 > now) return appleJwtCache.token;

  const encoder = new TextEncoder();
  const encode = (obj: unknown) => base64urlEncode(encoder.encode(JSON.stringify(obj)));
  const header = { alg: "ES256", kid: env.APPLE_KEY_ID!.trim(), typ: "JWT" };
  const claims = {
    iss: env.APPLE_ISSUER_ID!.trim(),
    iat: now,
    exp: now + 600,
    aud: "appstoreconnect-v1",
    bid: (env.APPLE_BUNDLE_ID ?? "com.sigo.litxtech").trim(),
  };
  const signingInput = `${encode(header)}.${encode(claims)}`;

  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      pemToArrayBuffer(env.APPLE_PRIVATE_KEY_P8!),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"]
    );
  } catch {
    return null;
  }
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    encoder.encode(signingInput)
  );
  const token = `${signingInput}.${base64urlEncode(new Uint8Array(signature))}`;
  appleJwtCache = { token, expiresAt: now + 540 };
  return token;
}

async function appleGet(
  env: VipEnv,
  path: string,
  sandbox: boolean
): Promise<{ body: unknown; status: number }> {
  const token = await appleServerToken(env);
  if (!token) return { body: null, status: 503 };
  const base = sandbox ? APPLE_SANDBOX : APPLE_PROD;
  try {
    const res = await fetch(`${base}${path}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { body: null, status: res.status };
    return { body: await res.json().catch(() => null), status: res.status };
  } catch {
    return { body: null, status: 502 };
  }
}

interface AppleStatusResponse {
  data?: Array<{
    subscriptionGroupIdentifier?: string;
    lastTransactions?: Array<{
      status?: number;
      originalTransactionId?: string;
      signedRenewalInfo?: string;
      signedTransactionInfo?: string;
    }>;
  }>;
}

interface AppleTransactionResponse {
  signedTransactionInfo?: string;
}

async function appleTransaction(
  env: VipEnv,
  transactionId: string,
  preferSandbox: boolean
): Promise<{ payload: AppleTransactionPayload | null; status: number; sandbox: boolean }> {
  let result = await appleGet(
    env,
    `/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,
    preferSandbox
  );
  let sandbox = preferSandbox;
  if (result.status === 404 && !preferSandbox) {
    result = await appleGet(
      env,
      `/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,
      true
    );
    sandbox = true;
  }
  if (!result.body) return { payload: null, status: result.status, sandbox };
  const body = result.body as AppleTransactionResponse;
  const decoded = typeof body.signedTransactionInfo === "string"
    ? decodeJws<AppleTransactionPayload>(body.signedTransactionInfo)
    : null;
  return { payload: decoded?.payload ?? null, status: result.status, sandbox };
}

async function appleSubscriptionState(
  env: VipEnv,
  originalTransactionId: string,
  sandbox: boolean
): Promise<{ status: number | null; renewal: AppleRenewalPayload | null }> {
  const result = await appleGet(
    env,
    `/inApps/v1/subscriptions/${encodeURIComponent(originalTransactionId)}`,
    sandbox
  );
  if (!result.body) return { status: null, renewal: null };
  const body = result.body as AppleStatusResponse;
  const transaction = body.data?.[0]?.lastTransactions?.[0];
  if (!transaction) return { status: null, renewal: null };
  const renewal = typeof transaction.signedRenewalInfo === "string"
    ? (decodeJws<AppleRenewalPayload>(transaction.signedRenewalInfo)?.payload ?? null)
    : null;
  return {
    status: typeof transaction.status === "number" ? transaction.status : null,
    renewal,
  };
}

function appleStatus(status: number | null, transaction: AppleTransactionPayload): VipStatus {
  if (typeof transaction.revocationDate === "number") {
    return transaction.revocationReason === 0 ? "refunded" : "revoked";
  }
  switch (status) {
    case 1:
      return "active";
    case 2:
      return "expired";
    case 3:
      return "billing_retry";
    case 4:
      return "grace_period";
    case 5:
      return "revoked";
    default:
      break;
  }
  const expires = typeof transaction.expiresDate === "number" ? transaction.expiresDate : 0;
  return expires > Date.now() ? "active" : "expired";
}

/**
 * İstemciden gelen JWS/işlem kimliğini doğrular. App Store Server API
 * anahtarları tanımlıysa işlem Apple API'sinden tazelenir; tanımlı değilse
 * StoreKit 2 işlem JWS'i coin doğrulamasındaki gibi yerel olarak Apple kök
 * sertifikasına kadar doğrulanır (webhook ile aynı güven zinciri).
 */
export async function handleAppleVipVerify(
  req: Request,
  env: VipEnv,
  userId: string
): Promise<Response> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "payment_not_configured" }, 503);
  }

  const body = (await req.json().catch(() => null)) as
    | {
        productId?: string;
        purchaseToken?: string;
        transactionId?: string | null;
        environment?: string | null;
        appAccountToken?: string | null;
      }
    | null;
  const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
  const purchaseToken =
    typeof body?.purchaseToken === "string" ? body.purchaseToken.trim() : "";
  if (!productId || productId.length > 100 || !purchaseToken || purchaseToken.length > 12000) {
    return json({ error: "invalid_purchase" }, 400);
  }

  // expo-iap iOS'te purchaseToken StoreKit 2 işlem JWS'idir; işlem kimliği
  // buradan okunur. JWS'in kendisi yetki kanıtı sayılmaz.
  const jws = decodeJws<AppleTransactionPayload>(purchaseToken);
  const transactionId =
    (typeof jws?.payload.transactionId === "string" && jws.payload.transactionId) ||
    (typeof body?.transactionId === "string" && body.transactionId.trim()) ||
    "";
  if (!transactionId || transactionId.length > 100) {
    return json({ error: "invalid_transaction" }, 400);
  }

  const preferSandbox = body?.environment === "Sandbox";
  const useAppleApi = appleConfigured(env);
  let transaction: AppleTransactionPayload | null = null;
  let sandbox = preferSandbox;
  let state: { status: number | null; renewal: AppleRenewalPayload | null } = {
    status: null,
    renewal: null,
  };

  if (useAppleApi) {
    const verified = await appleTransaction(env, transactionId, preferSandbox);
    if (verified.status === 503) return json({ error: "payment_not_configured" }, 503);
    if (verified.status === 404) return json({ error: "purchase_not_found" }, 404);
    if (!verified.payload) return json({ error: "apple_api_error" }, 502);
    transaction = verified.payload;
    sandbox = verified.sandbox;
  } else {
    const verified = await verifyAppleJws<AppleTransactionPayload>(purchaseToken);
    if (!verified) return json({ error: "invalid_signature" }, 401);
    transaction = verified;
    sandbox = (verified.environment ?? (preferSandbox ? "Sandbox" : "Production")) === "Sandbox";
  }

  const bundleId = (env.APPLE_BUNDLE_ID ?? "com.sigo.litxtech").trim();
  if (transaction.bundleId && transaction.bundleId !== bundleId) {
    return json({ error: "bundle_mismatch" }, 409);
  }
  if (transaction.productId !== productId) return json({ error: "product_mismatch" }, 409);
  if (transaction.type && transaction.type !== "Auto-Renewable Subscription") {
    return json({ error: "purchase_invalid" }, 402);
  }

  // Yeni satın almalarda appAccountToken zorunludur; imzalı işlemde hesap
  // bağı yoksa işlem başka bir kullanıcıya yazılamaz.
  const boundAccount =
    typeof transaction.appAccountToken === "string"
      ? transaction.appAccountToken.toLowerCase()
      : "";
  if (!boundAccount) return json({ error: "account_unbound" }, 409);
  if (boundAccount !== userId.toLowerCase()) {
    return json({ error: "subscription_owned_by_other" }, 409);
  }

  const originalTransactionId =
    typeof transaction.originalTransactionId === "string"
      ? transaction.originalTransactionId
      : transactionId;
  if (useAppleApi) {
    state = await appleSubscriptionState(env, originalTransactionId, sandbox);
  }
  const status = appleStatus(state.status, transaction);
  const autoRenew =
    typeof state.renewal?.autoRenewStatus === "number"
      ? state.renewal.autoRenewStatus === 1
      : null;

  const productCode = await findVipProductCode(env, "apple", productId);
  if (!productCode) return json({ error: "product_unmapped" }, 409);

  const environment: "production" | "sandbox" = sandbox ? "sandbox" : "production";

  try {
    const result = await applySubscription(env, {
      userId,
      platform: "apple",
      productCode,
      storeTransactionId: originalTransactionId,
      originalTransactionId,
      status,
      expiresAt:
        isoFromMs(state.renewal?.gracePeriodExpiresDate) ??
        isoFromMs(transaction.expiresDate),
      startedAt: isoFromMs(transaction.originalPurchaseDate ?? transaction.purchaseDate),
      autoRenew,
      environment,
      raw: {
        source: useAppleApi ? "verify" : "verify_jws",
        product_id: productId,
        transaction_id: transaction.transactionId ?? transactionId,
        original_transaction_id: originalTransactionId,
        apple_status: state.status,
        environment,
      },
    });
    return json(result);
  } catch (err) {
    return mapApplyError(err);
  }
}

/* --------------------------- Apple JWS doğrulama -------------------------- */

interface DerNode {
  tag: number;
  start: number;
  contentStart: number;
  end: number;
}

function readDer(bytes: Uint8Array, offset: number): DerNode | null {
  if (offset < 0 || offset + 2 > bytes.length) return null;
  const tag = bytes[offset];
  let cursor = offset + 1;
  let length = bytes[cursor];
  cursor += 1;
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count === 0 || count > 4 || cursor + count > bytes.length) return null;
    length = 0;
    for (let i = 0; i < count; i += 1) length = (length << 8) | bytes[cursor + i];
    cursor += count;
  }
  const end = cursor + length;
  if (end > bytes.length) return null;
  return { tag, start: offset, contentStart: cursor, end };
}

function derChildren(bytes: Uint8Array, node: DerNode): DerNode[] {
  const children: DerNode[] = [];
  let cursor = node.contentStart;
  while (cursor < node.end) {
    const child = readDer(bytes, cursor);
    if (!child) break;
    children.push(child);
    cursor = child.end;
  }
  return children;
}

function derOid(bytes: Uint8Array, node: DerNode): string | null {
  if (node.tag !== 0x06 || node.contentStart >= node.end) return null;
  const octets = bytes.slice(node.contentStart, node.end);
  const arcs: number[] = [];
  let value = 0;
  for (let i = 0; i < octets.length; i += 1) {
    value = (value << 7) | (octets[i] & 0x7f);
    if ((octets[i] & 0x80) === 0) {
      if (arcs.length === 0) {
        arcs.push(Math.min(2, Math.floor(value / 40)), value % 40);
      } else {
        arcs.push(value);
      }
      value = 0;
    }
  }
  return arcs.length > 0 ? arcs.join(".") : null;
}

function ecHashForOid(oid: string | null): string {
  switch (oid) {
    case "1.2.840.10045.4.3.3":
    case "1.2.840.113549.1.1.12":
      return "SHA-384";
    case "1.2.840.10045.4.3.4":
    case "1.2.840.113549.1.1.13":
      return "SHA-512";
    default:
      return "SHA-256";
  }
}

function certificateParts(bytes: Uint8Array): {
  tbs: Uint8Array;
  signature: Uint8Array;
  spki: Uint8Array;
  hash: string;
  curve: string;
  signatureBytes: number;
} | null {
  const cert = readDer(bytes, 0);
  if (!cert || cert.tag !== 0x30) return null;
  const certChildren = derChildren(bytes, cert);
  if (certChildren.length < 3) return null;
  const [tbsNode, sigAlgNode, sigNode] = certChildren;
  if (tbsNode.tag !== 0x30 || sigAlgNode.tag !== 0x30 || sigNode.tag !== 0x03) return null;

  const tbsChildren = derChildren(bytes, tbsNode);
  let index = 0;
  if (tbsChildren[index]?.tag === 0xa0) index += 1;
  // serial, signatureAlgorithm, issuer, validity, subject, subjectPublicKeyInfo
  const spkiNode = tbsChildren[index + 5];
  if (!spkiNode || spkiNode.tag !== 0x30) return null;

  const sigAlgChildren = derChildren(bytes, sigAlgNode);
  const oid = sigAlgChildren[0] ? derOid(bytes, sigAlgChildren[0]) : null;

  const spkiChildren = derChildren(bytes, spkiNode);
  const algorithm = spkiChildren[0] ? derChildren(bytes, spkiChildren[0]) : [];
  // AlgorithmIdentifier: id-ecPublicKey, curve OID
  const curveOid = algorithm[1] ? derOid(bytes, algorithm[1]) : null;
  let curve = "P-256";
  let signatureBytes = 32;
  if (curveOid === "1.3.132.0.34") {
    curve = "P-384";
    signatureBytes = 48;
  } else if (curveOid === "1.3.132.0.35") {
    curve = "P-521";
    signatureBytes = 66;
  }

  return {
    tbs: bytes.slice(tbsNode.start, tbsNode.end),
    signature: bytes.slice(sigNode.contentStart + 1, sigNode.end),
    spki: bytes.slice(spkiNode.start, spkiNode.end),
    hash: ecHashForOid(oid),
    curve,
    signatureBytes,
  };
}

/** X.509 imzası DER SEQUENCE{ r, s } taşır; WebCrypto raw r||s bekler. */
function ecdsaDerToRaw(signature: Uint8Array, size: number): Uint8Array | null {
  const sequence = readDer(signature, 0);
  if (!sequence || sequence.tag !== 0x30) return null;
  const integers = derChildren(signature, sequence);
  if (integers.length < 2) return null;
  const raw = new Uint8Array(size * 2);
  const write = (node: DerNode, offset: number): boolean => {
    let start = node.contentStart;
    let length = node.end - start;
    while (length > size && signature[start] === 0) {
      start += 1;
      length -= 1;
    }
    if (length > size) return false;
    raw.set(signature.slice(start, start + length), offset + size - length);
    return true;
  };
  if (!write(integers[0], 0) || !write(integers[1], size)) return null;
  return raw;
}

async function importEcKey(
  spki: Uint8Array,
  usage: string[],
  preferred?: string
): Promise<CryptoKey | null> {
  const curves = ["P-256", "P-384", "P-521"].filter((curve) => curve !== preferred);
  if (preferred) curves.unshift(preferred);
  for (const curve of curves) {
    try {
      return await crypto.subtle.importKey(
        "spki",
        spki,
        { name: "ECDSA", namedCurve: curve },
        false,
        usage
      );
    } catch {
      // Sıradaki eğri denenir.
    }
  }
  return null;
}

async function verifyCertSignature(
  cert: Uint8Array,
  issuer: Uint8Array
): Promise<boolean> {
  const child = certificateParts(cert);
  const parent = certificateParts(issuer);
  if (!child || !parent) return false;
  const key = await importEcKey(parent.spki, ["verify"], parent.curve);
  if (!key) return false;
  const rawSignature = ecdsaDerToRaw(child.signature, parent.signatureBytes);
  if (!rawSignature) return false;
  try {
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: child.hash },
      key,
      rawSignature,
      child.tbs
    );
  } catch {
    return false;
  }
}

let appleRootCache: Uint8Array | null = null;

async function appleRootCert(): Promise<Uint8Array | null> {
  if (appleRootCache) return appleRootCache;
  try {
    const res = await fetch(APPLE_ROOT_G3_URL, { cf: { cacheTtl: 86400 } } as RequestInit);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 500) return null;
    appleRootCache = bytes;
    return bytes;
  } catch {
    return null;
  }
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Apple JWS imzasını x5c zinciriyle doğrular. Kök sertifika Apple'ın
 * yayımladığı Apple Root CA - G3 dosyasıyla eşleşmek zorundadır.
 */
export async function verifyAppleJws<T>(token: string): Promise<T | null> {
  const decoded = decodeJws<T>(token);
  if (!decoded) return null;
  if (decoded.header.alg !== "ES256") return null;
  const chain = decoded.header.x5c;
  // Apple JWS zinciri tam olarak [leaf, intermediate, root] olmalıdır.
  if (!Array.isArray(chain) || chain.length !== 3) return null;

  const certs: Uint8Array[] = [];
  for (const entry of chain) {
    if (typeof entry !== "string") return null;
    try {
      certs.push(base64urlDecode(entry.replace(/\+/g, "-").replace(/\//g, "_")));
    } catch {
      return null;
    }
  }

  const root = await appleRootCert();
  if (!root) return null;
  if (!bytesEqual(certs[2], root)) return null;

  // Kök -> ara sertifika ve ara sertifika -> yaprak sertifika zinciri
  // doğrulanmadan JWS imzasına güvenilmez (fail-closed).
  if (!(await verifyCertSignature(certs[1], certs[2]))) return null;
  if (!(await verifyCertSignature(certs[0], certs[1]))) return null;

  const leaf = certificateParts(certs[0]);
  if (!leaf) return null;
  const key = await importEcKey(leaf.spki, ["verify"]);
  if (!key) return null;
  try {
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      decoded.signature,
      decoded.signingInput
    );
    return valid ? decoded.payload : null;
  } catch {
    return null;
  }
}

/* ----------------------- Apple webhook (V2) ------------------------------- */

function appleNotificationStatus(
  type: string,
  subtype: string,
  transaction: AppleTransactionPayload,
  renewal: AppleRenewalPayload | null
): VipStatus {
  if (type === "REFUND") return "refunded";
  if (type === "REVOKE") return "revoked";
  if (type === "EXPIRED" || type === "GRACE_PERIOD_EXPIRED") return "expired";
  if (type === "DID_FAIL_TO_RENEW") {
    return subtype === "GRACE_PERIOD" ? "grace_period" : "billing_retry";
  }
  if (type === "DID_CHANGE_RENEWAL_STATUS") {
    return renewal?.autoRenewStatus === 0 ? "cancelled" : "active";
  }
  if (
    type === "INITIAL_BUY" ||
    type === "DID_RENEW" ||
    type === "SUBSCRIBED" ||
    type === "OFFER_REDEEMED" ||
    type === "DID_CHANGE_RENEWAL_PREF"
  ) {
    if (typeof transaction.revocationDate === "number") {
      return transaction.revocationReason === 0 ? "refunded" : "revoked";
    }
    if (typeof transaction.expiresDate === "number" && transaction.expiresDate <= Date.now()) {
      return "expired";
    }
    if (renewal?.isInBillingRetryPeriod) return "billing_retry";
    if (renewal?.autoRenewStatus === 0) return "cancelled";
    return "active";
  }
  return "active";
}

export async function handleAppleVipWebhook(
  req: Request,
  env: VipEnv
): Promise<Response> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "webhook_not_configured" }, 503);
  }

  const body = (await req.json().catch(() => null)) as { signedPayload?: string } | null;
  const signedPayload = typeof body?.signedPayload === "string" ? body.signedPayload : "";
  if (!signedPayload) return json({ error: "invalid_payload" }, 400);

  const notification = await verifyAppleJws<AppleNotificationPayload>(signedPayload);
  if (!notification) return json({ error: "invalid_signature" }, 401);

  const type = typeof notification.notificationType === "string" ? notification.notificationType : "";
  const subtype = typeof notification.subtype === "string" ? notification.subtype : "";
  const transactionJws = notification.data?.signedTransactionInfo;
  if (!type || typeof transactionJws !== "string") {
    return json({ ok: true, ignored: "no_transaction" });
  }

  const transaction = await verifyAppleJws<AppleTransactionPayload>(transactionJws);
  if (!transaction) return json({ error: "invalid_signature" }, 401);
  const bundleId = (env.APPLE_BUNDLE_ID ?? "com.sigo.litxtech").trim();
  const notifiedBundle = notification.data?.bundleId ?? transaction.bundleId;
  if (notifiedBundle && notifiedBundle !== bundleId) {
    return json({ ok: true, ignored: "bundle_mismatch" });
  }
  const renewal = typeof notification.data?.signedRenewalInfo === "string"
    ? await verifyAppleJws<AppleRenewalPayload>(notification.data.signedRenewalInfo)
    : null;

  const productId = typeof transaction.productId === "string" ? transaction.productId : "";
  const originalTransactionId =
    typeof transaction.originalTransactionId === "string"
      ? transaction.originalTransactionId
      : typeof transaction.transactionId === "string"
        ? transaction.transactionId
        : "";
  if (!productId || !originalTransactionId) {
    return json({ ok: true, ignored: "no_product" });
  }

  const productCode = await findVipProductCode(env, "apple", productId);
  if (!productCode) return json({ ok: true, ignored: "unmapped_product" });

  const boundAccount = typeof transaction.appAccountToken === "string"
    ? transaction.appAccountToken.toLowerCase()
    : "";
  const userId =
    (UUID_PATTERN.test(boundAccount) ? boundAccount : null) ??
    (await findSubscriptionOwner(env, "apple", originalTransactionId));
  // appAccountToken taşımayan eski işlemlerde hesap bağı yoksa yetki yazılmaz.
  if (!userId) return json({ ok: true, ignored: "unbound" });

  const status = appleNotificationStatus(type, subtype, transaction, renewal);
  const environment: "production" | "sandbox" =
    (notification.data?.environment ?? transaction.environment) === "Sandbox"
      ? "sandbox"
      : "production";

  try {
    const result = await applySubscription(env, {
      userId,
      platform: "apple",
      productCode,
      storeTransactionId: originalTransactionId,
      originalTransactionId,
      status,
      expiresAt:
        status === "refunded" || status === "revoked"
          ? new Date().toISOString()
          : isoFromMs(renewal?.gracePeriodExpiresDate) ?? isoFromMs(transaction.expiresDate),
      startedAt: isoFromMs(transaction.originalPurchaseDate ?? transaction.purchaseDate),
      autoRenew:
        typeof renewal?.autoRenewStatus === "number" ? renewal.autoRenewStatus === 1 : null,
      environment,
      raw: {
        source: "webhook",
        notification_type: type,
        subtype: subtype || null,
        notification_uuid: notification.notificationUUID ?? null,
        product_id: productId,
        original_transaction_id: originalTransactionId,
        environment,
      },
    });
    return json(result);
  } catch (err) {
    return mapApplyError(err);
  }
}

/* ------------------------------------------------------------------------- */
/* Cron: süresi dolan abonelikler                                            */
/* ------------------------------------------------------------------------- */

export async function processVipExpirations(env: VipEnv): Promise<unknown> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    return await rpcVip(env, "vip_process_expirations", {});
  } catch {
    return null;
  }
}
