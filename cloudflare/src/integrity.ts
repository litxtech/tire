/**
 * Play Integrity cihaz beyanı (Android) — sunucu tarafı doğrulama.
 *
 * Kural: istemcinin "cihazım temiz" demesi hiçbir şey ifade etmez. İstemci
 * Google'dan imzalı bir token alır ve buraya getirir; token yalnızca Google'ın
 * `decodeIntegrityToken` ucuyla çözülebilir. Yargı buradan çıkıp
 * `user_device_integrity` satırına yazılır; ödül RPC'leri o satırı okur.
 *
 * Gereksinimler (Play Console / Cloud):
 *   - GOOGLE_PLAY_SA_EMAIL / GOOGLE_PLAY_SA_PRIVATE_KEY: satın alma doğrulaması
 *     ile aynı servis hesabı kullanılabilir; hesabın bağlı Cloud projesinde
 *     "Play Integrity API" etkin olmalıdır.
 *   - Klasik (classic) istek akışı seçildi: Google Cloud proje numarasının
 *     istemciye gömülmesi ve Play Console'da proje eşleştirme adımı gerekmez.
 *   - Varsayılan kota günde 10.000 token + 10.000 çözme isteğidir.
 *
 * Bu modül hiçbir coin/ödül yazımı yapmaz; yalnızca ölçüm satırı yazar.
 */

export interface IntegrityEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GOOGLE_PLAY_SA_EMAIL?: string;
  GOOGLE_PLAY_SA_PRIVATE_KEY?: string;
  GOOGLE_PLAY_PACKAGE_NAME?: string;
}

export type IntegrityVerdict = "pass" | "fail" | "unknown";

const PACKAGE_FALLBACK = "com.sigo.litxtech";
const INTEGRITY_SCOPE = "https://www.googleapis.com/auth/playintegrity";

interface TokenCache {
  token: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function base64urlEncode(data: Uint8Array): string {
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

function packageName(env: IntegrityEnv): string {
  return env.GOOGLE_PLAY_PACKAGE_NAME?.trim() || PACKAGE_FALLBACK;
}

/** Yapılandırma durumu: /integrity/status ve mağaza hazırlık kontrolü için. */
export function integrityReadiness(env: IntegrityEnv): {
  configured: boolean;
  reason: string | null;
  packageName: string;
} {
  const email = env.GOOGLE_PLAY_SA_EMAIL?.trim();
  const key = env.GOOGLE_PLAY_SA_PRIVATE_KEY;
  if (!email || !key) {
    return { configured: false, reason: "service_account_missing", packageName: packageName(env) };
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return { configured: false, reason: "service_key_missing", packageName: packageName(env) };
  }
  return { configured: true, reason: null, packageName: packageName(env) };
}

async function integrityAccessToken(env: IntegrityEnv): Promise<string | null> {
  const email = env.GOOGLE_PLAY_SA_EMAIL?.trim();
  const privateKey = env.GOOGLE_PLAY_SA_PRIVATE_KEY;
  if (!email || !privateKey) return null;

  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.expiresAt - 60 > now) return tokenCache.token;

  const encoder = new TextEncoder();
  const encode = (obj: unknown) => base64urlEncode(encoder.encode(JSON.stringify(obj)));
  const claims = {
    iss: email,
    scope: INTEGRITY_SCOPE,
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
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, encoder.encode(data));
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
  tokenCache = {
    token: payload.access_token,
    expiresAt: now + Number(payload.expires_in ?? 3600),
  };
  return tokenCache.token;
}

interface GoogleIntegrityPayload {
  appIntegrity?: {
    appRecognitionVerdict?: string;
    requestPackageName?: string;
  };
  deviceIntegrity?: {
    deviceRecognitionVerdict?: string[];
  };
  accountDetails?: {
    appLicensingVerdict?: string;
  };
  requestDetails?: {
    nonce?: string;
    requestPackageName?: string;
    timestampMicros?: string;
  };
}

export interface ClassifiedIntegrity {
  verdict: IntegrityVerdict;
  licensing: string | null;
  recognition: string | null;
  device: string | null;
  reason: string | null;
}

/**
 * Yargıyı sınıflandırır. `unknown` kasıtlı olarak `fail` değildir: sertifikasız
 * Play sürümü, eski cihaz, kota/ağ hatası gibi durumlarda gerçek kullanıcıyı
 * cezalandırmamak için yalnızca açık red işaretleri fail sayılır.
 */
export function classifyIntegrity(
  payload: GoogleIntegrityPayload,
  expectedNonce: string,
  expectedPackage: string
): ClassifiedIntegrity {
  const licensing = payload.accountDetails?.appLicensingVerdict ?? null;
  const recognition = payload.appIntegrity?.appRecognitionVerdict ?? null;
  const labels = payload.deviceIntegrity?.deviceRecognitionVerdict ?? [];
  const device = labels.length ? labels.join(",") : null;
  const nonce = payload.requestDetails?.nonce ?? "";

  if (expectedNonce && nonce && nonce !== expectedNonce) {
    return { verdict: "fail", licensing, recognition, device, reason: "nonce_mismatch" };
  }
  const issuedFor = payload.requestDetails?.requestPackageName ?? payload.appIntegrity?.requestPackageName;
  if (issuedFor && issuedFor !== expectedPackage) {
    return { verdict: "fail", licensing, recognition, device, reason: "package_mismatch" };
  }
  if (licensing === "UNLICENSED" || recognition === "UNRECOGNIZED_VERSION") {
    return { verdict: "fail", licensing, recognition, device, reason: "unlicensed_or_tampered" };
  }
  const trusted =
    labels.includes("MEETS_DEVICE_INTEGRITY") ||
    labels.includes("MEETS_STRONG_INTEGRITY") ||
    labels.includes("MEETS_VIRTUAL_INTEGRITY");
  if (licensing === "LICENSED" && recognition === "PLAY_RECOGNIZED" && trusted) {
    return { verdict: "pass", licensing, recognition, device, reason: null };
  }
  if (!labels.length && (licensing === "UNEVALUATED" || recognition === "UNEVALUATED")) {
    return { verdict: "unknown", licensing, recognition, device, reason: "not_evaluated" };
  }
  if (!labels.length) {
    // Cihaz tanıma boş döndü: Google bunu saldırı/kompromi işareti olarak belgeler.
    return { verdict: "fail", licensing, recognition, device, reason: "device_untrusted" };
  }
  return { verdict: "unknown", licensing, recognition, device, reason: "partial_verdict" };
}

async function decodeGoogleToken(
  env: IntegrityEnv,
  token: string
): Promise<{ ok: true; payload: GoogleIntegrityPayload } | { ok: false; status: number; reason: string }> {
  const access = await integrityAccessToken(env);
  if (!access) return { ok: false, status: 503, reason: "integrity_not_configured" };
  const endpoint = `https://playintegrity.googleapis.com/v1/${packageName(
    env
  )}:decodeIntegrityToken`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${access}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ integrity_token: token }),
    });
  } catch {
    return { ok: false, status: 502, reason: "integrity_network_error" };
  }
  if (!res.ok) {
    return { ok: false, status: res.status === 401 ? 503 : 400, reason: `integrity_decode_${res.status}` };
  }
  const payload = (await res.json().catch(() => null)) as GoogleIntegrityPayload | null;
  if (!payload) return { ok: false, status: 502, reason: "integrity_empty_payload" };
  return { ok: true, payload };
}

/** service_role ile tek satır: kullanıcı başına en son yargı saklanır. */
async function upsertIntegrityRow(
  env: IntegrityEnv,
  row: Record<string, unknown>
): Promise<boolean> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return false;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/user_device_integrity`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify(row),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * POST /integrity/attest  { token: string, nonce: string }
 * Yalnızca oturum sahibi kullanıcı için çalışır; kullanıcı kimliği JWT'den alınır.
 */
export async function handleIntegrityAttest(
  req: Request,
  env: IntegrityEnv,
  userId: string
): Promise<Response> {
  const readiness = integrityReadiness(env);
  if (!readiness.configured) {
    return json({ ok: false, verdict: "unknown", reason: readiness.reason }, 503);
  }
  const body = (await req.json().catch(() => null)) as { token?: string; nonce?: string } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const nonce = typeof body?.nonce === "string" ? body.nonce.trim().slice(0, 64) : "";
  if (!token || token.length < 32) return json({ ok: false, verdict: "unknown", reason: "token_missing" }, 400);

  const decoded = await decodeGoogleToken(env, token);
  if (!decoded.ok) {
    console.warn("integrity_decode_failed", userId, decoded.reason);
    return json({ ok: false, verdict: "unknown", reason: decoded.reason }, decoded.status);
  }
  const classified = classifyIntegrity(decoded.payload, nonce, readiness.packageName);

  const stored = await upsertIntegrityRow(env, {
    user_id: userId,
    platform: "android",
    verdict: classified.verdict,
    licensing: classified.licensing,
    recognition: classified.recognition,
    device_labels: classified.device,
    reason: classified.reason,
    attested_at: new Date().toISOString(),
  });
  if (!stored) {
    // Tablo yoksa ya da servis anahtarı yazamıyorsa: yargı doğru ama kalıcı değil.
    console.warn("integrity_store_failed", userId, classified.verdict);
  }
  return json({ ok: stored, ...classified });
}
