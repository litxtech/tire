interface Env {
  BUCKET: R2Bucket;
  PUBLIC_BASE_URL: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  LIVEKIT_URL: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
  AI_BASE_URL?: string;
  AI_MODEL?: string;
  AI_API_KEY?: string;
  AI_ENCRYPTION_KEY?: string;
  MAPBOX_SECRET_TOKEN?: string;
}

interface AuthUser {
  id: string;
  email: string | null;
  accessToken: string;
}

interface CallRow {
  id: string;
  room_name: string;
  caller_id: string;
  callee_id: string;
  status: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TERMINAL_CALL_STATUSES = ["ended", "rejected", "cancelled", "timeout", "failed"];

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, x-file-name, x-folder",
  "Access-Control-Max-Age": "86400",
};

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

async function authenticate(req: Request, env: Env): Promise<AuthUser | null> {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { authorization: `Bearer ${token}`, apikey: env.SUPABASE_ANON_KEY },
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  const user = (await res.json().catch(() => null)) as { id?: string; email?: string } | null;
  return user?.id ? { id: user.id, email: user.email ?? null, accessToken: token } : null;
}

async function fetchCallForUser(
  env: Env,
  accessToken: string,
  callId: string
): Promise<CallRow | null> {
  if (!UUID_PATTERN.test(callId)) return null;
  let res: Response;
  try {
    res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/calls?id=eq.${encodeURIComponent(callId)}` +
        "&select=id,room_name,caller_id,callee_id,status",
      {
        headers: {
          apikey: env.SUPABASE_ANON_KEY,
          authorization: `Bearer ${accessToken}`,
        },
      }
    );
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => null)) as CallRow[] | null;
  return rows?.[0] ?? null;
}

function avatarPrefix(user: AuthUser): string {
  return `avatars/${user.id}`;
}

function isOwnKey(key: string, user: AuthUser): boolean {
  return key.startsWith(`${avatarPrefix(user)}/`);
}

function safeName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "file"
  );
}

function buildKey(fileName: string, folder: string): string {
  const now = new Date();
  const stamp =
    now.getUTCFullYear().toString() +
    String(now.getUTCMonth() + 1).padStart(2, "0") +
    String(now.getUTCDate()).padStart(2, "0");
  const random = crypto.randomUUID().slice(0, 8);
  return `${folder}/${stamp}-${random}-${safeName(fileName)}`;
}

function publicUrl(key: string, env: Env): string {
  return `${env.PUBLIC_BASE_URL}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

function base64url(data: Uint8Array): string {
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const encode = (obj: unknown) => base64url(encoder.encode(JSON.stringify(obj)));
  const data = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return `${data}.${base64url(new Uint8Array(signature))}`;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/health" && req.method === "GET") {
      return json({ ok: true });
    }

    // Ödeme sağlayıcısı seçilmeden hiçbir webhook başarılı sayılmaz.
    if (path === "/payments/webhook" && req.method === "POST") {
      return json({ error: "payment_not_configured" }, 503);
    }
    if (path === "/payouts/webhook" && req.method === "POST") {
      return json({ error: "payout_provider_not_configured" }, 503);
    }

    const user = await authenticate(req, env);
    if (!user) {
      return json({ error: "unauthorized" }, 401);
    }

    try {
      if (path === "/upload" && req.method === "POST") {
        return await handleUpload(req, env, user);
      }
      if (path === "/files" && req.method === "GET") {
        const prefix = url.searchParams.get("prefix") ?? `${avatarPrefix(user)}/`;
        if (!prefix.startsWith(`${avatarPrefix(user)}/`)) {
          return json({ error: "forbidden" }, 403);
        }
        const list = await env.BUCKET.list({
          prefix,
          cursor: url.searchParams.get("cursor") ?? undefined,
          limit: Math.min(Number(url.searchParams.get("limit") ?? 100), 1000),
        });
        return json({
          objects: list.objects.map((o) => ({
            key: o.key,
            size: o.size,
            uploaded: o.uploaded.toISOString(),
            contentType: o.httpMetadata?.contentType ?? null,
            url: publicUrl(o.key, env),
          })),
          truncated: list.truncated,
          cursor: list.truncated ? list.cursor : null,
        });
      }
      if (path === "/livekit/status" && req.method === "GET") {
        return json({ ok: true });
      }
      if (path === "/livekit/token" && req.method === "POST") {
        return await handleLivekitToken(req, env, user);
      }
      if (path === "/livekit/close" && req.method === "POST") {
        return await handleLivekitClose(req, env, user);
      }
      if (path === "/billing/heartbeat" && req.method === "POST") {
        return await handleBillingHeartbeat(req, env, user);
      }
      if (path === "/payments/status" && req.method === "GET") {
        return json({
          configured: false,
          provider: null,
          reason: "payment_provider_not_configured",
        });
      }
      if (path === "/payouts/status" && req.method === "GET") {
        return json({
          configured: false,
          provider: null,
          reason: "payout_provider_not_configured",
        });
      }
      if (path === "/fx/rates" && req.method === "GET") {
        return await handleFxRates(env, url);
      }
      if (path === "/ai/status" && req.method === "GET") {
        return await handleAiStatus(env, user);
      }
      if (path === "/ai/config" && req.method === "POST") {
        return await handleAiConfig(req, env, user);
      }
      if (path === "/ai/config/test" && req.method === "POST") {
        return await handleAiConfigTest(env, user);
      }
      if (path === "/ai/context" && req.method === "GET") {
        return await handleAiContext(env, user);
      }
      if (path === "/ai/chat" && req.method === "POST") {
        return await handleAiChat(req, env, user);
      }
      if (path === "/ai/translate" && req.method === "POST") {
        return await handleAiTranslate(req, env, user);
      }
      if (path === "/messages/translate" && req.method === "POST") {
        return await handleMessageTranslate(req, env, user);
      }
      if (path === "/maps/reverse" && req.method === "GET") {
        return await handleMapReverse(url, env);
      }
      if (path === "/ai/translations" && req.method === "GET") {
        return await handleGetTranslations(url, env, user);
      }
      if (path === "/ai/translations" && req.method === "PUT") {
        return await handlePutTranslations(req, env, user);
      }
      if (path === "/payments/checkout" && req.method === "POST") {
        return await handlePaymentCheckout(req);
      }
      if (path === "/file" && req.method === "DELETE") {
        const key = url.searchParams.get("key");
        if (!key) return json({ error: "key is required" }, 400);
        if (!isOwnKey(key, user)) return json({ error: "forbidden" }, 403);
        await env.BUCKET.delete(key);
        return json({ deleted: key });
      }
      return json({ error: "not found" }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : "unknown error";
      return json({ error: message }, 500);
    }
  },
};

async function handleLivekitToken(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { callId?: string } | null;
  const callId = typeof body?.callId === "string" ? body.callId : "";
  if (!UUID_PATTERN.test(callId)) return json({ error: "valid callId is required" }, 400);

  const call = await fetchCallForUser(env, user.accessToken, callId);
  if (!call || (call.caller_id !== user.id && call.callee_id !== user.id)) {
    return json({ error: "call_not_found" }, 403);
  }
  if (call.status !== "accepted") {
    return json({ error: "call_not_active" }, 409);
  }
  if (!call.room_name.startsWith("six7_")) {
    return json({ error: "invalid_room" }, 409);
  }

  const now = Math.floor(Date.now() / 1000);
  const token = await signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: user.id,
      name: user.id,
      nbf: now - 10,
      // Token yalnızca bağlantı kurmak için kısa ömürlüdür; bağlı oturumun süresini sınırlamaz.
      exp: now + 300,
      video: {
        roomJoin: true,
        room: call.room_name,
        canPublish: true,
        canSubscribe: true,
      },
      // Oda ilk katılımda bu yapılandırmayla oluşturulur; üçüncü katılımcı reddedilir.
      roomConfig: {
        maxParticipants: 2,
      },
    },
    env.LIVEKIT_API_SECRET
  );

  return json({ token, url: env.LIVEKIT_URL, identity: user.id, room: call.room_name });
}

async function handleLivekitClose(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { callId?: string } | null;
  const callId = typeof body?.callId === "string" ? body.callId : "";
  if (!UUID_PATTERN.test(callId)) return json({ error: "valid callId is required" }, 400);

  const call = await fetchCallForUser(env, user.accessToken, callId);
  if (!call || (call.caller_id !== user.id && call.callee_id !== user.id)) {
    return json({ error: "call_not_found" }, 403);
  }
  if (!TERMINAL_CALL_STATUSES.includes(call.status)) {
    return json({ error: "call_still_active" }, 409);
  }
  if (!call.room_name.startsWith("six7_")) {
    return json({ error: "invalid_room" }, 409);
  }

  const closed = await deleteLivekitRoom(env, call.room_name);
  return json({ closed });
}

async function handleBillingHeartbeat(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { callId?: string } | null;
  const callId = typeof body?.callId === "string" ? body.callId : "";
  if (!UUID_PATTERN.test(callId)) return json({ error: "valid callId is required" }, 400);

  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return json({ error: "billing_not_configured" }, 503);

  const call = await fetchCallForUser(env, user.accessToken, callId);
  if (!call || (call.caller_id !== user.id && call.callee_id !== user.id)) {
    return json({ error: "call_not_found" }, 403);
  }
  if (call.status !== "accepted") {
    return json({ error: "call_not_active" }, 409);
  }
  if (!call.room_name.startsWith("six7_")) {
    return json({ error: "invalid_room" }, 409);
  }

  // Ücret yalnızca iki gerçek katılımcı da LiveKit odasındayken doğrulanır.
  const identities = await listRoomIdentities(env, call.room_name);
  if (
    !identities ||
    identities.size !== 2 ||
    !identities.has(call.caller_id) ||
    !identities.has(call.callee_id)
  ) {
    return json({ error: "participants_not_verified" }, 409);
  }

  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/record_call_billing_heartbeat`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_call_id: callId }),
    });
  } catch {
    return json({ error: "billing_unavailable" }, 502);
  }
  if (!res.ok) return json({ error: "billing_rpc_failed" }, 502);

  const rows = (await res.json().catch(() => null)) as
    | Array<{
        started_at?: string | null;
        last_verified_at?: string | null;
        elapsed_seconds?: number;
      }>
    | null;
  const row = rows?.[0];
  if (!row) return json({ error: "billing_rpc_failed" }, 502);

  return json({
    ok: true,
    startedAt: row.started_at ?? null,
    lastVerifiedAt: row.last_verified_at ?? null,
    elapsedSeconds: row.elapsed_seconds ?? 0,
  });
}

async function listRoomIdentities(env: Env, room: string): Promise<Set<string> | null> {
  const base = env.LIVEKIT_URL.replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/$/, "");
  const now = Math.floor(Date.now() / 1000);
  const adminToken = await signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: "six7-server",
      nbf: now - 10,
      exp: now + 60,
      video: { roomAdmin: true, room },
    },
    env.LIVEKIT_API_SECRET
  );

  try {
    const res = await fetch(`${base}/twirp/livekit.RoomService/ListParticipants`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ room }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as
      | { participants?: Array<{ identity?: string }> }
      | null;
    const identities = new Set<string>();
    for (const participant of data?.participants ?? []) {
      if (participant.identity) identities.add(participant.identity);
    }
    return identities;
  } catch {
    return null;
  }
}

async function handleFxRates(env: Env, url: URL): Promise<Response> {
  const quote = (url.searchParams.get("quote") ?? "").trim().toUpperCase();
  if (quote && !/^[A-Z]{3}$/.test(quote)) {
    return json({ error: "invalid_quote" }, 400);
  }

  // Kur tablosu yalnızca servis anahtarıyla okunur; istemciye doğrudan açılmaz.
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return json({ configured: false, base: "USD", rates: [] });
  }

  const filter = quote ? `&quote=eq.${quote}` : "";
  let res: Response;
  try {
    res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/exchange_rates?base=eq.USD${filter}` +
        "&select=base,quote,rate_micros,source,fetched_at",
      {
        headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
      }
    );
  } catch {
    return json({ error: "fx_unavailable" }, 502);
  }
  if (!res.ok) return json({ error: "fx_unavailable" }, 502);

  const rows = (await res.json().catch(() => null)) as
    | Array<{ quote?: string; rate_micros?: number | string; source?: string; fetched_at?: string }>
    | null;
  if (!rows) return json({ error: "fx_unavailable" }, 502);

  return json({
    configured: true,
    base: "USD",
    rates: rows
      .filter((row) => row.quote && row.rate_micros !== undefined && row.source && row.fetched_at)
      .map((row) => ({
        quote: row.quote,
        rate_micros: Number(row.rate_micros),
        source: row.source,
        fetched_at: row.fetched_at,
      })),
  });
}

async function handlePaymentCheckout(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => null)) as
    | { packageId?: string; platform?: string }
    | null;
  const packageId = typeof body?.packageId === "string" ? body.packageId : "";
  const platform = typeof body?.platform === "string" ? body.platform : "";
  if (!UUID_PATTERN.test(packageId)) return json({ error: "valid packageId is required" }, 400);
  if (!["ios", "android", "web"].includes(platform)) {
    return json({ error: "valid platform is required" }, 400);
  }

  // Sağlayıcı seçilmeden ödeme kaydı veya başarı yanıtı üretilmez.
  return json({ error: "payment_not_configured" }, 503);
}

async function deleteLivekitRoom(env: Env, room: string): Promise<boolean> {
  const base = env.LIVEKIT_URL.replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/$/, "");
  const now = Math.floor(Date.now() / 1000);
  const adminToken = await signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: "six7-server",
      nbf: now - 10,
      exp: now + 60,
      video: { roomAdmin: true, room },
    },
    env.LIVEKIT_API_SECRET
  );

  try {
    const res = await fetch(`${base}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ room }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function handleUpload(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const contentType = req.headers.get("content-type") ?? "";
  let file: ReadableStream | Blob | null = null;
  let fileName = "";
  let fileType = "";
  let folder: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const entry = form.get("file");
    if (!(entry instanceof File)) {
      return json({ error: "multipart alanı 'file' eksik" }, 400);
    }
    if (entry.size > MAX_FILE_BYTES) {
      return json({ error: "dosya çok büyük (en fazla 5 MB)" }, 413);
    }
    file = entry;
    fileName = entry.name || "upload";
    fileType = entry.type || "application/octet-stream";
    folder = (form.get("folder") as string | null) || null;
  } else {
    const name = req.headers.get("x-file-name");
    if (!name) {
      return json({ error: "multipart body ya da x-file-name header gerekli" }, 400);
    }
    const declared = req.headers.get("content-length");
    if (declared && Number(declared) > MAX_FILE_BYTES) {
      return json({ error: "dosya çok büyük (en fazla 5 MB)" }, 413);
    }
    fileName = name;
    fileType = contentType || "application/octet-stream";
    folder = req.headers.get("x-folder");
    file = req.body;
    if (!file) return json({ error: "body boş" }, 400);
  }

  if (!ALLOWED_TYPES.includes(fileType)) {
    return json({ error: `bu dosya tipi yüklenemez: ${fileType}` }, 415);
  }

  const ownPrefix = avatarPrefix(user);
  if (!folder) {
    folder = ownPrefix;
  } else if (folder !== ownPrefix && !folder.startsWith(`${ownPrefix}/`)) {
    return json({ error: "forbidden" }, 403);
  }

  const key = buildKey(fileName, folder);
  const object = await env.BUCKET.put(key, file, {
    httpMetadata: { contentType: fileType, cacheControl: "public, max-age=31536000, immutable" },
  });
  if (object.size > MAX_FILE_BYTES) {
    await env.BUCKET.delete(key);
    return json({ error: "dosya çok büyük (en fazla 5 MB)" }, 413);
  }

  return json({
    key,
    size: object.size,
    contentType: fileType,
    url: publicUrl(key, env),
  });
}

/* ------------------------------------------------------------------ */
/* Yönetim yapay zekâsı: bağlantı, asistan, canlı bağlam ve çeviri      */
/* ------------------------------------------------------------------ */

interface AdminIdentity {
  user_id: string;
  role: string;
  active: boolean;
  mfa_required: boolean;
  permissions: string[];
}

interface AiRuntimeConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  source: "panel" | "server";
}

interface StoredAiConfig {
  v: 1;
  base_url: string | null;
  model: string | null;
  key_cipher: string | null;
  key_iv: string | null;
  updated_at: string;
  updated_by: string | null;
  last_test_at?: string | null;
  last_test_ok?: boolean | null;
}

interface AiActionSpec {
  label: string;
  permission: string;
  danger: boolean;
  args: string[];
}

interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface AiAction {
  rpc: string;
  args: Record<string, unknown>;
  summary: string;
  reason: string;
  label: string;
  danger: boolean;
}

const AI_CONFIG_OBJECT = "_system/ai-config.json";
const AI_TRANSLATIONS_PREFIX = "_system/translations/";
const AI_DEFAULT_BASE_URL = "https://api.deepseek.com/v1";
const AI_DEFAULT_MODEL = "deepseek-chat";
const AI_MAX_CONTEXT_CHARS = 24000;

const AI_ACTIONS: Record<string, AiActionSpec> = {
  admin_set_user_status: {
    label: "Kullanıcı durumunu değiştir",
    permission: "users.manage",
    danger: true,
    args: ["p_user_id", "p_status", "p_reason"],
  },
  admin_update_report: {
    label: "Şikayeti sonuçlandır",
    permission: "reports.manage",
    danger: false,
    args: ["p_report_id", "p_status", "p_admin_note", "p_resolution", "p_reason"],
  },
  admin_review_kyc_verification: {
    label: "KYC kararını uygula",
    permission: "kyc.review",
    danger: false,
    args: ["p_user_id", "p_status", "p_reason", "p_provider_reference"],
  },
  admin_transition_withdrawal: {
    label: "Çekim talebini sonuçlandır",
    permission: "withdrawals.manage",
    danger: true,
    args: ["p_withdrawal_id", "p_status", "p_reason", "p_provider_reference", "p_idempotency_key"],
  },
  admin_reply_support_ticket: {
    label: "Destek talebine yanıt ver",
    permission: "support.manage",
    danger: false,
    args: ["p_ticket_id", "p_body", "p_new_status", "p_assign_to_me", "p_reason"],
  },
  admin_assign_support_ticket: {
    label: "Destek talebini ata",
    permission: "support.manage",
    danger: false,
    args: ["p_ticket_id", "p_assigned_to", "p_reason"],
  },
  admin_adjust_coin_wallet: {
    label: "Coin bakiyesi düzelt",
    permission: "finance.adjust",
    danger: true,
    args: ["p_user_id", "p_purchased_delta", "p_bonus_delta", "p_reason", "p_idempotency_key"],
  },
  admin_set_price_limits: {
    label: "Görüşme fiyat sınırlarını değiştir",
    permission: "settings.manage",
    danger: false,
    args: ["p_min_call_price", "p_max_call_price", "p_reason"],
  },
  admin_schedule_commission: {
    label: "Komisyon oranını planla",
    permission: "commission.manage",
    danger: false,
    args: ["p_rate_bps", "p_effective_from", "p_reason"],
  },
  admin_set_usd_per_coin: {
    label: "Coin USD değerini değiştir",
    permission: "finance.settings",
    danger: true,
    args: ["p_usd_per_coin_micros", "p_reason"],
  },
  admin_update_payout_settings: {
    label: "Ödeme/çekim parametrelerini değiştir",
    permission: "finance.settings",
    danger: true,
    args: [
      "p_payout_provider",
      "p_earnings_hold_hours",
      "p_min_withdrawal_minor",
      "p_max_withdrawal_minor",
      "p_reason",
    ],
  },
  admin_upsert_coin_package: {
    label: "Coin paketini kaydet",
    permission: "coin_packages.manage",
    danger: false,
    args: [
      "p_id",
      "p_code",
      "p_name",
      "p_price_minor",
      "p_base_coins",
      "p_bonus_coins",
      "p_active",
      "p_sort_order",
      "p_highlighted",
      "p_store_product_id",
      "p_reason",
    ],
  },
  admin_upsert_country: {
    label: "Ülke kaydını kaydet",
    permission: "localization.manage",
    danger: false,
    args: [
      "p_code",
      "p_alpha3",
      "p_name_en",
      "p_name_tr",
      "p_dial_code",
      "p_currency_code",
      "p_suggested_language",
      "p_active",
      "p_reason",
    ],
  },
  admin_set_country_active: {
    label: "Ülkeyi aktif/pasif yap",
    permission: "localization.manage",
    danger: false,
    args: ["p_code", "p_active", "p_reason"],
  },
  admin_update_language: {
    label: "Dil ayarlarını güncelle",
    permission: "localization.manage",
    danger: false,
    args: ["p_code", "p_active", "p_rtl", "p_english_name", "p_native_name", "p_sort_order", "p_reason"],
  },
  admin_set_default_language: {
    label: "Varsayılan dili değiştir",
    permission: "localization.manage",
    danger: false,
    args: ["p_code", "p_reason"],
  },
  admin_update_platform_settings: {
    label: "Platform ayarlarını değiştir",
    permission: "settings.manage",
    danger: false,
    args: ["p_default_language", "p_support_email", "p_maintenance_mode", "p_reason"],
  },
  admin_upsert_admin_member: {
    label: "Yönetici kaydını kaydet",
    permission: "admins.manage",
    danger: true,
    args: ["p_user_id", "p_role", "p_active", "p_mfa_required", "p_display_name", "p_permissions", "p_reason"],
  },
  admin_deactivate_admin_member: {
    label: "Yöneticiyi devre dışı bırak",
    permission: "admins.manage",
    danger: true,
    args: ["p_user_id", "p_reason"],
  },
};

class AiHttpError extends Error {
  constructor(readonly status: number) {
    super("ai_http");
  }
}

async function supabaseRpcAsUser(
  env: Env,
  token: string,
  fn: string,
  args: Record<string, unknown>
): Promise<unknown | null> {
  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(args),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function fetchAdminIdentity(env: Env, user: AuthUser): Promise<AdminIdentity | null> {
  const data = await supabaseRpcAsUser(env, user.accessToken, "admin_me", {});
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  if (row.active !== true) return null;
  return {
    user_id: typeof row.user_id === "string" ? row.user_id : user.id,
    role: typeof row.role === "string" ? row.role : "",
    active: true,
    mfa_required: row.mfa_required === true,
    permissions: Array.isArray(row.permissions)
      ? row.permissions.filter((item): item is string => typeof item === "string")
      : [],
  };
}

function hasAdminPermission(admin: AdminIdentity, permission: string): boolean {
  return admin.role === "super_admin" || admin.permissions.includes(permission);
}

function jwtAal(token: string): string | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const padded =
      part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { aal?: unknown };
    return typeof payload.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

async function requireAiAdmin(
  env: Env,
  user: AuthUser,
  permission: string
): Promise<AdminIdentity | Response> {
  const admin = await fetchAdminIdentity(env, user);
  if (!admin) return json({ error: "forbidden" }, 403);
  if (!hasAdminPermission(admin, permission)) return json({ error: "forbidden" }, 403);
  if (admin.mfa_required && jwtAal(user.accessToken) !== "aal2") {
    return json({ error: "mfa_required" }, 403);
  }
  return admin;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

// Panel anahtarı şifrelemesi için ayrı sır tanımlı değilse mevcut yüksek entropili
// sunucu sırrından alan ayrımlı bir anahtar türetilir; böylece anahtar eklemek yeterlidir.
function aiEncryptionSecret(env: Env): string | null {
  const explicit = env.AI_ENCRYPTION_KEY?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const fallback = env.LIVEKIT_API_SECRET?.trim();
  return fallback ? `sigo-ai-config:v1:${fallback}` : null;
}

async function importEncryptionKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptSecret(
  secret: string,
  plain: string
): Promise<{ iv: string; cipher: string }> {
  const key = await importEncryptionKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain)
  );
  return { iv: bytesToBase64(iv), cipher: bytesToBase64(new Uint8Array(encrypted)) };
}

async function decryptSecret(secret: string, cipher: string, iv: string): Promise<string> {
  const key = await importEncryptionKey(secret);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(iv) },
    key,
    base64ToBytes(cipher)
  );
  return new TextDecoder().decode(decrypted);
}

function normalizeAiBaseUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    const localDev =
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (url.protocol !== "https:" && !localDev) return null;
    if (["169.254.169.254", "0.0.0.0"].includes(url.hostname)) return null;
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isValidAiModel(value: string): boolean {
  return /^[A-Za-z0-9._:/-]{1,80}$/.test(value);
}

async function loadStoredAiConfig(env: Env): Promise<StoredAiConfig | null> {
  const object = await env.BUCKET.get(AI_CONFIG_OBJECT);
  if (!object) return null;
  const data = (await object.json().catch(() => null)) as unknown;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  return {
    v: 1,
    base_url: typeof row.base_url === "string" ? row.base_url : null,
    model: typeof row.model === "string" ? row.model : null,
    key_cipher: typeof row.key_cipher === "string" ? row.key_cipher : null,
    key_iv: typeof row.key_iv === "string" ? row.key_iv : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : new Date(0).toISOString(),
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
    last_test_at: typeof row.last_test_at === "string" ? row.last_test_at : null,
    last_test_ok: typeof row.last_test_ok === "boolean" ? row.last_test_ok : null,
  };
}

async function resolveAiConfig(env: Env): Promise<AiRuntimeConfig | null> {
  const stored = await loadStoredAiConfig(env);
  const encryptionSecret = aiEncryptionSecret(env);
  let panelKey: string | null = null;
  if (stored?.key_cipher && stored.key_iv && encryptionSecret) {
    try {
      panelKey = await decryptSecret(encryptionSecret, stored.key_cipher, stored.key_iv);
    } catch {
      panelKey = null;
    }
  }
  const envKey = env.AI_API_KEY?.trim() || null;
  const apiKey = panelKey || envKey;
  if (!apiKey) return null;
  const baseUrl = normalizeAiBaseUrl(stored?.base_url || env.AI_BASE_URL || AI_DEFAULT_BASE_URL);
  if (!baseUrl) return null;
  return {
    baseUrl,
    model: stored?.model || env.AI_MODEL || AI_DEFAULT_MODEL,
    apiKey,
    source: panelKey ? "panel" : "server",
  };
}

function aiStatusPayload(
  admin: AdminIdentity,
  stored: StoredAiConfig | null,
  config: AiRuntimeConfig | null,
  env: Env
) {
  return {
    configured: Boolean(config),
    source: config?.source ?? null,
    panel_key_saved: Boolean(stored?.key_cipher),
    encryption_ready: Boolean(aiEncryptionSecret(env)),
    updated_at: stored?.updated_at ?? null,
    last_test_at: stored?.last_test_at ?? null,
    last_test_ok: stored?.last_test_ok ?? null,
    can_manage: hasAdminPermission(admin, "settings.manage"),
  };
}

async function handleAiStatus(env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "dashboard.view");
  if (admin instanceof Response) return admin;
  const stored = await loadStoredAiConfig(env);
  const config = await resolveAiConfig(env);
  return json(aiStatusPayload(admin, stored, config, env));
}

async function handleAiConfig(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "settings.manage");
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "invalid_body" }, 400);

  const fallback: StoredAiConfig = {
    v: 1,
    base_url: null,
    model: null,
    key_cipher: null,
    key_iv: null,
    updated_at: new Date(0).toISOString(),
    updated_by: null,
    last_test_at: null,
    last_test_ok: null,
  };
  const stored = (await loadStoredAiConfig(env)) ?? fallback;
  const next: StoredAiConfig = { ...stored, v: 1 };

  if ("baseUrl" in body) {
    const raw = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
    if (!raw) {
      next.base_url = null;
    } else {
      const normalized = normalizeAiBaseUrl(raw);
      if (!normalized) return json({ error: "invalid_base_url" }, 400);
      next.base_url = normalized;
    }
  }

  if ("model" in body) {
    const raw = typeof body.model === "string" ? body.model.trim() : "";
    if (!raw) {
      next.model = null;
    } else if (!isValidAiModel(raw)) {
      return json({ error: "invalid_model" }, 400);
    } else {
      next.model = raw;
    }
  }

  if ("apiKey" in body) {
    const raw = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (!raw) {
      next.key_cipher = null;
      next.key_iv = null;
    } else {
      if (raw.length < 8 || raw.length > 300 || /\s/.test(raw)) {
        return json({ error: "invalid_api_key" }, 400);
      }
      const encryptionSecret = aiEncryptionSecret(env);
      if (!encryptionSecret) {
        return json({ error: "ai_secret_not_configured" }, 503);
      }
      const encrypted = await encryptSecret(encryptionSecret, raw);
      next.key_cipher = encrypted.cipher;
      next.key_iv = encrypted.iv;
    }
  }

  next.updated_at = new Date().toISOString();
  next.updated_by = admin.user_id;
  await env.BUCKET.put(AI_CONFIG_OBJECT, JSON.stringify(next), {
    httpMetadata: { contentType: "application/json" },
  });
  const config = await resolveAiConfig(env);
  return json(aiStatusPayload(admin, next, config, env));
}

async function handleAiConfigTest(env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "settings.manage");
  if (admin instanceof Response) return admin;
  const config = await resolveAiConfig(env);
  if (!config) return json({ error: "ai_not_configured" }, 503);

  const started = Date.now();
  let ok = false;
  try {
    await callAi(
      config,
      [{ role: "user", content: "Reply with exactly: OK" }],
      { maxTokens: 8, temperature: 0, signalMs: 30000 }
    );
    ok = true;
  } catch {
    ok = false;
  }

  const stored = await loadStoredAiConfig(env);
  if (stored) {
    stored.last_test_at = new Date().toISOString();
    stored.last_test_ok = ok;
    await env.BUCKET.put(AI_CONFIG_OBJECT, JSON.stringify(stored), {
      httpMetadata: { contentType: "application/json" },
    });
  }

  if (!ok) return json({ error: "ai_unavailable" }, 502);
  return json({ ok: true, latency_ms: Date.now() - started });
}

async function callAi(
  config: AiRuntimeConfig,
  messages: AiMessage[],
  options: { maxTokens?: number; temperature?: number; json?: boolean; signalMs?: number } = {}
): Promise<string> {
  const payload: Record<string, unknown> = {
    model: config.model,
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxTokens ?? 1200,
    messages,
  };
  if (options.json) payload.response_format = { type: "json_object" };

  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.signalMs ?? 60000),
    });
  } catch {
    throw new AiHttpError(0);
  }
  if (!res.ok) throw new AiHttpError(res.status);

  const data = (await res.json().catch(() => null)) as
    | { choices?: Array<{ message?: { content?: unknown } }> }
    | null;
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new AiHttpError(0);
  return content;
}

async function callAiJson(
  config: AiRuntimeConfig,
  messages: AiMessage[],
  options: { maxTokens?: number; temperature?: number; signalMs?: number } = {}
): Promise<string> {
  try {
    return await callAi(config, messages, { ...options, json: true });
  } catch (error) {
    // Bazı OpenAI uyumlu uçlar response_format desteklemez; aynı istek düz metin olarak tekrarlanır.
    if (error instanceof AiHttpError && error.status === 400) {
      return await callAi(config, messages, { ...options, json: false });
    }
    throw error;
  }
}

function parseAiObject(raw: string): Record<string, unknown> | null {
  let text = raw.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function extractRows(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) {
    return value.filter(
      (row): row is Record<string, unknown> => Boolean(row) && typeof row === "object"
    );
  }
  if (value && typeof value === "object") {
    const rows = (value as { rows?: unknown }).rows;
    if (Array.isArray(rows)) {
      return rows.filter(
        (row): row is Record<string, unknown> => Boolean(row) && typeof row === "object"
      );
    }
  }
  return [];
}

async function buildAdminContext(
  env: Env,
  user: AuthUser,
  admin: AdminIdentity
): Promise<Record<string, unknown>> {
  const token = user.accessToken;
  const [
    dashboard,
    finance,
    users,
    reports,
    kyc,
    withdrawals,
    tickets,
    audit,
    settings,
    packages,
    countries,
    languages,
    members,
  ] = await Promise.all([
    supabaseRpcAsUser(env, token, "admin_dashboard", {}),
    supabaseRpcAsUser(env, token, "admin_finance_overview", {}),
    supabaseRpcAsUser(env, token, "admin_list_users", { p_limit: 5, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_list_reports", { p_limit: 5, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_list_kyc", { p_limit: 5, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_list_withdrawals", { p_limit: 5, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_list_support_tickets", { p_limit: 5, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_list_audit", { p_limit: 8, p_offset: 0 }),
    supabaseRpcAsUser(env, token, "admin_get_platform_settings", {}),
    hasAdminPermission(admin, "coin_packages.view")
      ? supabaseRpcAsUser(env, token, "admin_list_coin_packages", {})
      : Promise.resolve(null),
    hasAdminPermission(admin, "localization.view")
      ? supabaseRpcAsUser(env, token, "admin_list_countries", {})
      : Promise.resolve(null),
    hasAdminPermission(admin, "localization.view")
      ? supabaseRpcAsUser(env, token, "admin_list_supported_languages", {})
      : Promise.resolve(null),
    hasAdminPermission(admin, "admins.manage")
      ? supabaseRpcAsUser(env, token, "admin_list_members", { p_limit: 10, p_offset: 0 })
      : Promise.resolve(null),
  ]);

  return {
    now: new Date().toISOString(),
    admin: { role: admin.role, permissions: admin.permissions },
    dashboard,
    finance,
    users: extractRows(users).slice(0, 5),
    reports: extractRows(reports).slice(0, 5),
    kyc: extractRows(kyc).slice(0, 5),
    withdrawals: extractRows(withdrawals).slice(0, 5),
    support: extractRows(tickets).slice(0, 5),
    recent_audit: extractRows(audit)
      .slice(0, 8)
      .map((row) => ({
        created_at: row.created_at ?? null,
        actor_role: row.actor_role ?? null,
        action: row.action ?? null,
        entity: row.entity ?? null,
        entity_id: row.entity_id ?? null,
        reason: row.reason ?? null,
      })),
    settings,
    coin_packages: extractRows(packages).slice(0, 10),
    countries: extractRows(countries).slice(0, 10),
    languages: extractRows(languages).slice(0, 20),
    admin_members: extractRows(members).slice(0, 10),
  };
}

function takeRows(value: unknown, count: number): unknown {
  return Array.isArray(value) ? value.slice(0, count) : value;
}

function contextToPrompt(context: Record<string, unknown>): string {
  const full = JSON.stringify(context);
  if (full.length <= AI_MAX_CONTEXT_CHARS) return full;

  const base = {
    now: context.now,
    admin: context.admin,
    dashboard: context.dashboard,
    finance: context.finance,
    settings: context.settings,
    recent_audit: takeRows(context.recent_audit, 3),
    note: "Liste ayrıntıları boyut sınırı nedeniyle kısaltıldı; ilgili sayfadan incelenebilir.",
  };
  const withLists = JSON.stringify({
    ...base,
    users: takeRows(context.users, 3),
    reports: takeRows(context.reports, 3),
    kyc: takeRows(context.kyc, 3),
    withdrawals: takeRows(context.withdrawals, 3),
    support: takeRows(context.support, 3),
    coin_packages: takeRows(context.coin_packages, 5),
    countries: takeRows(context.countries, 5),
    languages: takeRows(context.languages, 20),
    admin_members: takeRows(context.admin_members, 5),
  });
  if (withLists.length <= AI_MAX_CONTEXT_CHARS) return withLists;
  return JSON.stringify(base);
}

function buildAssistantPrompt(admin: AdminIdentity, context: Record<string, unknown>): string {
  const actions = Object.entries(AI_ACTIONS)
    .filter(([, spec]) => hasAdminPermission(admin, spec.permission))
    .map(
      ([rpc, spec]) =>
        `- ${rpc}(${spec.args.join(", ")}) — ${spec.label}; izin: ${spec.permission}; risk: ${
          spec.danger ? "yüksek" : "normal"
        }`
    )
    .join("\n");
  return [
    "Sen Sigo yönetim panelinin yapay zeka asistanısın. Operatörün platformu izlemesine ve yönetmesine yardım edersin.",
    "Yanıtlarını Türkçe ver. Sağlayıcı, model veya altyapı adı verme; yalnızca Sigo yönetim asistanı olarak konuş.",
    "Yalnızca aşağıdaki canlı bağlamdaki gerçek verileri kullan. Bağlamda olmayan bir konuda tahmin yürütme; açıkça söyle.",
    "Gizli anahtar, token, şifre veya servis sırrı isteme ve yanıtına koyma. Kişisel verileri yalnızca operatörün izinleri kapsamında özetle.",
    'Yanıtını SADECE bir JSON nesnesi olarak ver: {"reply": "...", "actions": [{"rpc": "...", "args": {}, "summary": "...", "reason": "..."}]}.',
    "actions boş olabilir. Bir işlem öneriyorsan en fazla 5 eylem ekle. rpc mutlaka aşağıdaki listeden olmalı. args yalnızca o fonksiyonun parametrelerini içermeli. reason en az 3 karakter, Türkçe ve denetim kaydına uygun olmalı. summary en fazla 160 karakter.",
    "Eylemleri sen uygulamazsın; operatör onaylar. Tehlikeli işlemlerde (ban, para, çekim, yetki) kısa bir uyarı ekle.",
    "İzinli eylemler:",
    actions,
    "Canlı yönetim bağlamı (JSON):",
    contextToPrompt(context),
  ].join("\n");
}

function sanitizeChatMessages(raw: unknown): AiMessage[] {
  if (!Array.isArray(raw)) return [];
  const messages: AiMessage[] = [];
  for (const item of raw.slice(-12)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.role !== "user" && row.role !== "assistant") continue;
    const content = typeof row.content === "string" ? row.content.trim() : "";
    if (!content) continue;
    messages.push({ role: row.role, content: content.slice(0, 4000) });
  }
  return messages;
}

function validateAiActions(raw: unknown, admin: AdminIdentity): AiAction[] {
  if (!Array.isArray(raw)) return [];
  const actions: AiAction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const rpc = typeof row.rpc === "string" ? row.rpc : "";
    const spec = AI_ACTIONS[rpc];
    if (!spec || !hasAdminPermission(admin, spec.permission)) continue;
    const rawArgs =
      row.args && typeof row.args === "object" && !Array.isArray(row.args)
        ? (row.args as Record<string, unknown>)
        : {};
    const args: Record<string, unknown> = {};
    for (const key of spec.args) {
      if (key in rawArgs) args[key] = rawArgs[key];
    }
    const summary =
      typeof row.summary === "string" && row.summary.trim()
        ? row.summary.trim().slice(0, 160)
        : spec.label;
    const reason = typeof row.reason === "string" ? row.reason.trim().slice(0, 300) : "";
    actions.push({
      rpc,
      args,
      summary,
      reason,
      label: spec.label,
      danger: spec.danger,
    });
    if (actions.length >= 5) break;
  }
  return actions;
}

async function handleAiContext(env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "dashboard.view");
  if (admin instanceof Response) return admin;
  return json(await buildAdminContext(env, user, admin));
}

async function handleAiChat(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "dashboard.view");
  if (admin instanceof Response) return admin;
  const config = await resolveAiConfig(env);
  if (!config) return json({ error: "ai_not_configured" }, 503);

  const body = (await req.json().catch(() => null)) as { messages?: unknown } | null;
  const messages = sanitizeChatMessages(body?.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "invalid_messages" }, 400);
  }

  const context = await buildAdminContext(env, user, admin);
  let raw: string;
  try {
    raw = await callAiJson(
      config,
      [{ role: "system", content: buildAssistantPrompt(admin, context) }, ...messages],
      { maxTokens: 1600, temperature: 0.2, signalMs: 90000 }
    );
  } catch {
    return json({ error: "ai_unavailable" }, 502);
  }

  const parsed = parseAiObject(raw);
  if (!parsed) return json({ error: "ai_invalid_response" }, 502);
  const reply = typeof parsed.reply === "string" ? parsed.reply.trim().slice(0, 8000) : "";
  if (!reply) return json({ error: "ai_invalid_response" }, 502);
  return json({ reply, actions: validateAiActions(parsed.actions, admin) });
}

function placeholders(value: string): string {
  return [...value.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1])
    .sort()
    .join(",");
}

function buildTranslationPrompt(label: string, tone: string): string {
  return (
    `You are a professional software localization translator. Translate the JSON values into ${label}. ${tone} ` +
    "Keep the same JSON keys exactly. Keep strings concise and natural for mobile UI, not word-for-word. " +
    "Preserve all placeholders such as {name}, {count}, {amount} exactly. " +
    'Never translate these product terms: Sigo, LiveKit, Supabase, Cloudflare, USD, IBAN, KYC, RTL, coin/coins (keep the product word "coin"). ' +
    "Do not translate or change keys. Return only one JSON object with every key from the input."
  );
}

async function handleAiTranslate(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "localization.manage");
  if (admin instanceof Response) return admin;
  const config = await resolveAiConfig(env);
  if (!config) return json({ error: "ai_not_configured" }, 503);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "invalid_body" }, 400);

  const lang = typeof body.lang === "string" ? body.lang.trim().toLowerCase() : "";
  if (!/^[a-z]{2,3}$/.test(lang)) return json({ error: "invalid_language" }, 400);
  const label = typeof body.label === "string" ? body.label.trim().slice(0, 120) : "";
  const tone = typeof body.tone === "string" ? body.tone.trim().slice(0, 240) : "";
  if (!label) return json({ error: "invalid_language" }, 400);

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length || rawItems.length > 40) return json({ error: "invalid_items" }, 400);

  const items: Array<[string, string]> = [];
  let chars = 0;
  for (const entry of rawItems) {
    if (!Array.isArray(entry) || entry.length < 2) return json({ error: "invalid_items" }, 400);
    const key = typeof entry[0] === "string" ? entry[0] : "";
    const value = typeof entry[1] === "string" ? entry[1] : "";
    if (!/^[A-Za-z0-9_.-]{1,120}$/.test(key) || !value || value.length > 600) {
      return json({ error: "invalid_items" }, 400);
    }
    chars += value.length;
    items.push([key, value]);
  }
  if (chars > 6000) return json({ error: "items_too_large" }, 400);

  let parsed: Record<string, unknown> | null = null;
  try {
    const content = await callAiJson(
      config,
      [
        { role: "system", content: buildTranslationPrompt(label, tone) },
        { role: "user", content: JSON.stringify(Object.fromEntries(items)) },
      ],
      { maxTokens: 8000, temperature: 0.1, signalMs: 150000 }
    );
    parsed = parseAiObject(content);
  } catch {
    return json({ error: "ai_unavailable" }, 502);
  }
  if (!parsed) return json({ error: "ai_invalid_response" }, 502);

  const translations: Record<string, string> = {};
  for (const [key, source] of items) {
    const translated = parsed[key];
    if (typeof translated !== "string" || !translated.trim()) continue;
    if (placeholders(source) !== placeholders(translated)) continue;
    translations[key] = translated.trim().slice(0, 600);
  }
  return json({ translations, skipped: items.length - Object.keys(translations).length });
}

const MESSAGE_TRANSLATION_LANGUAGES: Record<string, string> = {
  en: "English",
  tr: "Turkish",
  es: "Spanish",
  fil: "Filipino",
  ko: "Korean",
  zh: "Simplified Chinese",
  ar: "Arabic",
  pt: "Brazilian Portuguese",
  hi: "Hindi",
  ja: "Japanese",
  fr: "French",
  de: "German",
  ru: "Russian",
  id: "Indonesian",
  th: "Thai",
  ms: "Malay",
  fa: "Persian",
};

function cleanTranslatedText(raw: string): string {
  let value = raw.trim();
  value = value.replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "").trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("“") && value.endsWith("”"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value.slice(0, 4000);
}

async function handleMessageTranslate(
  req: Request,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const config = await resolveAiConfig(env);
  if (!config) return json({ error: "ai_not_configured" }, 503);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "invalid_body" }, 400);

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const target = typeof body.target === "string" ? body.target.trim().toLowerCase() : "";
  const label = MESSAGE_TRANSLATION_LANGUAGES[target];
  if (!text || text.length > 2000) return json({ error: "invalid_text" }, 400);
  if (!label) return json({ error: "invalid_language" }, 400);

  const allowed = await supabaseRpcAsUser(
    env,
    user.accessToken,
    "consume_translation_quota",
    {}
  );
  if (allowed === false) return json({ error: "translation_quota_exceeded" }, 429);
  if (allowed !== true) return json({ error: "translation_unavailable" }, 503);

  let raw: string;
  try {
    raw = await callAi(
      config,
      [
        {
          role: "system",
          content:
            `You translate chat messages into ${label}. Preserve meaning, tone, names, emojis, ` +
            "numbers, links and line breaks. Never add explanations, notes or quotation marks. " +
            `If the message is already in ${label}, return it unchanged. Return only the translated text.`,
        },
        { role: "user", content: text },
      ],
      { maxTokens: 1200, temperature: 0.1, signalMs: 30000 }
    );
  } catch {
    return json({ error: "ai_unavailable" }, 502);
  }

  const translation = cleanTranslatedText(raw);
  if (!translation) return json({ error: "ai_invalid_response" }, 502);
  return json({ translation, target, source_length: text.length });
}

async function handleMapReverse(url: URL, env: Env): Promise<Response> {
  const token = env.MAPBOX_SECRET_TOKEN;
  if (!token) return json({ error: "maps_not_configured" }, 503);

  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return json({ error: "invalid_location" }, 400);
  }

  const requested = (url.searchParams.get("lang") ?? "en").trim().toLowerCase();
  const language = MESSAGE_TRANSLATION_LANGUAGES[requested] ? requested : "en";
  const target = new URL(
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${longitude},${latitude}.json`
  );
  target.searchParams.set("types", "place,locality,region,country");
  target.searchParams.set("limit", "1");
  target.searchParams.set("language", language);
  target.searchParams.set("access_token", token);

  let res: Response;
  try {
    res = await fetch(target.toString(), { headers: { accept: "application/json" } });
  } catch {
    return json({ error: "geocode_unavailable" }, 502);
  }
  if (!res.ok) return json({ error: "geocode_failed" }, 502);

  const data = (await res.json().catch(() => null)) as {
    features?: { place_name?: unknown }[];
  } | null;
  const placeName = data?.features?.[0]?.place_name;
  const label = typeof placeName === "string" ? placeName.trim().slice(0, 120) : null;
  return json({ label });
}

async function handleGetTranslations(  url: URL,
  env: Env,
  user: AuthUser
): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "localization.view");
  if (admin instanceof Response) return admin;
  const lang = (url.searchParams.get("lang") ?? "").trim().toLowerCase();
  if (!/^[a-z]{2,3}$/.test(lang)) return json({ error: "invalid_language" }, 400);

  const object = await env.BUCKET.get(`${AI_TRANSLATIONS_PREFIX}${lang}.json`);
  if (!object) return json({ lang, entries: {}, updated_at: null });
  const data = (await object.json().catch(() => null)) as
    | { entries?: unknown; updated_at?: unknown }
    | null;
  const entries: Record<string, string> = {};
  if (data?.entries && typeof data.entries === "object" && !Array.isArray(data.entries)) {
    for (const [key, value] of Object.entries(data.entries as Record<string, unknown>)) {
      if (/^[A-Za-z0-9_.-]{1,120}$/.test(key) && typeof value === "string" && value.length <= 600) {
        entries[key] = value;
      }
    }
  }
  return json({
    lang,
    entries,
    updated_at: typeof data?.updated_at === "string" ? data.updated_at : null,
  });
}

async function handlePutTranslations(req: Request, env: Env, user: AuthUser): Promise<Response> {
  const admin = await requireAiAdmin(env, user, "localization.manage");
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "invalid_body" }, 400);

  const lang = typeof body.lang === "string" ? body.lang.trim().toLowerCase() : "";
  if (!/^[a-z]{2,3}$/.test(lang)) return json({ error: "invalid_language" }, 400);
  const raw =
    body.entries && typeof body.entries === "object" && !Array.isArray(body.entries)
      ? (body.entries as Record<string, unknown>)
      : null;
  if (!raw) return json({ error: "invalid_entries" }, 400);

  const entries: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^[A-Za-z0-9_.-]{1,120}$/.test(key)) continue;
    if (typeof value !== "string" || !value.trim() || value.length > 600) continue;
    entries[key] = value.trim();
    count += 1;
    if (count >= 2000) break;
  }

  const updated_at = new Date().toISOString();
  await env.BUCKET.put(
    `${AI_TRANSLATIONS_PREFIX}${lang}.json`,
    JSON.stringify({ v: 1, lang, entries, updated_at, updated_by: admin.user_id }),
    { httpMetadata: { contentType: "application/json" } }
  );
  return json({ ok: true, lang, count, updated_at });
}
