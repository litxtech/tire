import { type ProviderEnv } from "./types";

/**
 * Shopier webhook işleyicisi (tire-media-api).
 *
 * Shopier REST API'si ödeme başlatmaya izin vermediği için model şudur:
 *  - Alıcı, sigochat.com adına açılmış Shopier mağazasındaki dijital ürün
 *    sayfasından TL ile ödeme yapar ve sipariş notuna Sigo kullanıcı adını
 *    yazar (ürün açıklamasında isteniyor: "@kullaniciadi").
 *  - Shopier, sipariş ödendiğinde `Shopier-Signature` başlığıyla imzaladığı
 *    bir sipariş olayı gönderir. İmza, panel/PAT üzerinden kaydedilen webhook
 *    subscription'ının `token` değeri ile HMAC-SHA256(JSON.stringify(payload))
 *    olup hex olarak karşılaştırılır (resmî Node.js tarifi).
 *  - İşleyici satır bazlı ürün -> coin paketi eşlemesini DB'de doğrular ve
 *    `shopier_process_paid_order` RPC'si ile idempotent coin yükler.
 *
 * Güvenlik notları:
 *  - İmza doğrulanmayan hiçbir yük işlenmez.
 *  - Ham gövde sabit zamanlı karşılaştırma öncesi sınırlı boyutta okunur.
 *  - JSON.parse -> JSON.stringify turu anahtar sırasını koruduğu için resmi
 *    tarifle uyumlu; gövde-üzerinden-imza da (aynı baytlar gelirse) kabul
 *    edilir. İkisi de tutmazsa 400.
 */

type JsonRecord = Record<string, unknown>;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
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

async function supabaseRpcService<T = JsonRecord>(
  env: ProviderEnv,
  fn: string,
  args: JsonRecord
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
  if (!res.ok) {
    throw new Error(`rpc_${fn}_${res.status}`);
  }
  return (await res.json()) as T;
}

/** payment_events'e denetim kaydı; duplicate'te false döner. */
async function claimShopierEvent(
  env: ProviderEnv,
  orderId: string,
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
            provider: "shopier",
            event_id: eventId.slice(0, 160),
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
    return false;
  }
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Sipariş notundan '@kullaniciadi' veya tek başına kullanıcı adı token'ı. */
export function extractShopierUsername(note: string | null): string | null {
  if (!note) return null;
  const mention = note.match(/@([A-Za-z0-9._]{2,32})/);
  if (mention) return mention[1];
  // "@" yoksa: notun tamamı kısa ve kullanıcı adı karakter setine uygunsa
  // doğrudan kullanıcı adı kabul edilir (örn. tek kelime notlar).
  const whole = note.trim();
  if (/^[A-Za-z0-9._]{3,32}$/.test(whole)) return whole;
  return null;
}

function lineItemAmountMinor(line: JsonRecord): number | null {
  const raw = line.price;
  const value =
    typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.replace(",", ".")) : NaN;
  if (!Number.isFinite(value) || value <= 0) return null;
  const qty = typeof line.quantity === "number" && line.quantity > 0 ? line.quantity : 1;
  if (qty !== 1) return null; // çoklu adet eşlemesi tanımlı değil
  return Math.round(value * 100);
}

export async function handleShopierWebhook(
  req: Request,
  env: ProviderEnv
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });

  const token = env.SHOPIER_WEBHOOK_TOKEN;
  if (!token) return json({ error: "webhook_not_configured" }, 503);

  const rawBody = await req.text();
  if (!rawBody || rawBody.length > 200_000) return json({ error: "invalid_body" }, 400);

  const provided = (req.headers.get("shopier-signature") ?? "").trim().toLowerCase();
  if (!provided || provided.length > 128) return json({ error: "invalid_signature" }, 400);

  let payload: JsonRecord;
  try {
    payload = JSON.parse(rawBody) as JsonRecord;
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }

  const hashRaw = await hmacHex(token, rawBody);
  const hashCanonical = await hmacHex(token, JSON.stringify(payload));
  if (
    !timingSafeEqualHex(hashRaw, provided) &&
    !timingSafeEqualHex(hashCanonical, provided)
  ) {
    return json({ error: "invalid_signature" }, 400);
  }

  const eventHeader = (req.headers.get("shopier-event") ?? "").trim().toLowerCase();
  if (eventHeader && !eventHeader.startsWith("order")) {
    return json({ ok: true, ignored: "unsupported_event" }, 200);
  }

  const orderId = String(payload.id ?? "").trim();
  if (!orderId || orderId.length > 64) return json({ error: "invalid_order" }, 400);

  const paymentStatus = String(payload.paymentStatus ?? "").toLowerCase();
  if (paymentStatus !== "paid") {
    // Ödenmemiş/iptal olayları yalnızca denetimdir; coin yüklenmez.
    return json({ ok: true, ignored: "not_paid", paymentStatus }, 200);
  }

  const note = typeof payload.note === "string" ? payload.note : null;
  const buyerEmail =
    typeof payload.billingInfo === "object" && payload.billingInfo
      ? String((payload.billingInfo as JsonRecord).email ?? "") || null
      : null;

  const lineItems = Array.isArray(payload.lineItems)
    ? (payload.lineItems as JsonRecord[]).filter((l) => l && typeof l === "object")
    : [];
  const mapped = lineItems
    .map((l) => ({
      productId: Number(l.productId),
      amountMinor: lineItemAmountMinor(l),
    }))
    .filter((l) => Number.isFinite(l.productId) && l.productId > 0);

  if (mapped.length === 0) {
    return json({ ok: true, ignored: "no_line_items" }, 200);
  }

  const username = extractShopierUsername(note);
  const results: JsonRecord[] = [];
  for (const item of mapped) {
    // Tek paketlik siparişlerde anahtar sipariş ID'si; çok satırlıda ürün
    // bazlı ayrıştırılır (payments_provider_payment_uidx ile çakışmasın).
    const orderKey =
      mapped.length === 1 ? orderId : `${orderId}:${item.productId}`.slice(0, 64);
    const amountMinor = item.amountMinor ?? 0;
    if (amountMinor <= 0) {
      results.push({ productId: item.productId, status: "invalid_amount" });
      continue;
    }
    // RPC idempotent'tir (payments üzerindeki benzersiz
    // provider+provider_payment_id + paid durumu). Claim yalnızca denetim
    // izidir; duplicate claim işlemi engellemez, böylece "claim yazdı ama
    // RPC düşürüldü" kenar durumunda Shopier tekrarı yeniden deneyebilir.
    await claimShopierEvent(env, orderId, `${orderKey}:paid`, eventHeader || "order.paid");
    try {
      const rpcResult = await supabaseRpcService<JsonRecord>(env, "shopier_process_paid_order", {
        p_provider_order_id: orderKey,
        p_shopier_product_id: item.productId,
        p_username: username,
        p_amount_minor: amountMinor,
        p_currency: "TRY",
        p_raw_note: note,
        p_buyer_email: buyerEmail,
        p_payload: payload,
      });
      results.push({ productId: item.productId, ...rpcResult });
    } catch {
      // Geçici DB hatası: 500 dönerek Shopier'in 9 yeniden denemesinden
      // faydalanılır; RPC idempotent olduğu için tekrar güvenlidir.
      return json({ error: "temporarily_unavailable" }, 500);
    }
  }

  return json({ ok: true, orderId, results }, 200);
}
