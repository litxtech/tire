interface PushEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_KEY_P8?: string;
  APNS_TOPIC?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  /** FCM v1 proje kimliği (Firebase/GCP proje kimliği, ör. sigo-5594b). */
  FCM_PROJECT_ID?: string;
  /**
   * Ayrı bir FCM anahtarı yoksa mevcut Google Play hizmet hesabı kullanılabilir.
   * Bu hesabın Firebase projesinde Cloud Messaging yetkisi olmalıdır.
   */
  GOOGLE_PLAY_SA_EMAIL?: string;
  GOOGLE_PLAY_SA_PRIVATE_KEY?: string;
  /** Tek çağrıda işlenecek kuyruk satırı sayısı (varsayılan 6). */
  PUSH_BATCH_LIMIT?: string;
}

interface QueueRow {
  id: string;
  user_id: string;
  dedupe_key: string;
  payload: {
    title?: string;
    body?: string;
    data?: Record<string, unknown>;
  };
  /**
   * Hesabı silinen kullanıcının cihazları `push_devices` ile birlikte silindiği
   * için tek seferlik gönderimde kullanılan açık cihaz listesi. Satır terminal
   * duruma geçtiğinde temizlenir.
   */
  direct_devices?: DirectDevice[] | null;
  attempts: number;
  created_at: string;
}

interface DirectDevice {
  token: string;
  platform: "ios" | "android";
  environment: "production" | "sandbox";
}

interface DeviceRow extends DirectDevice {
  /** Silinen hesapta cihaz satırı yoktur; yalnızca gönderim için kullanılır. */
  id: string | null;
  /**
   * Android yapıda native tam ekran gelen çağrı bildirimi var mı? Eski
   * yapılarda false; onlara eski `notification` bloklu payload gider.
   */
  native_fullscreen_calls?: boolean;
}

type SendResult =
  | { ok: true }
  | {
      ok: false;
      invalid: boolean;
      configMissing: boolean;
      // APNs, token'ın diğer ortama (sandbox/production) ait olduğunu söylüyor.
      // İstemci __DEV__ bayrağına göre yanlış ortam bildirebilir.
      wrongEnvironment?: boolean;
      error: string;
    };

const MAX_ATTEMPTS = 5;

/**
 * "Sigo Yayıncılar" gibi sistem odalarının bildirimleri normal sohbetlerden ayrı
 * bir Android kanalına ve kendi çalmasına yönlendirilir. Sunucu, oda
 * `settings.notify_channel/notify_sound` değerlerini push yüküne `data.channel`
 * ve `data.sound` olarak yazar. Buradaki iki liste güvenlik beyaz listesidir:
 * sunucudan gelen rastgele bir metin doğrudan sisteme yazılmaz, yalnızca
 * istemcide gerçekten oluşturulmuş kanal/paket içi ses kabul edilir.
 */
const QUIET_ANDROID_CHANNELS = new Set(["publishers"]);
const BUNDLED_PUSH_SOUNDS = new Set(["publisher_chime.wav"]);

function quietChannelOf(data: Record<string, unknown> | undefined): string | null {
  const channel = typeof data?.channel === "string" ? data.channel.trim() : "";
  return QUIET_ANDROID_CHANNELS.has(channel) ? channel : null;
}

/** iOS ses dosyası adı; beyaz listede yoksa null (bildirim "default" ile çalar). */
function pushSoundOf(data: Record<string, unknown> | undefined): string | null {
  const sound = typeof data?.sound === "string" ? data.sound.trim() : "";
  return BUNDLED_PUSH_SOUNDS.has(sound) ? sound : null;
}

/** İstemcide kayıtlı mesaj hızlı yanıt kategorisi (app/src/features/notifications/push.ts). */
const MESSAGE_REPLY_CATEGORY = "sigo_message_reply";

/** İstemcide kayıtlı gelen arama kategorisi: "Cevapla" / "Reddet" eylemleri. */
const INCOMING_CALL_CATEGORY = "sigo_incoming_call";

/** İstemcide kayıtlı "geri döndüm" kategorisi: tek "Ara" eylemi. */
const CALL_RETURN_CATEGORY = "sigo_call_return";

/**
 * Android'de gelen arama tam ekran bildirimini kuran yerel servisin kanalı
 * (app/android/.../SigoFirebaseMessagingService.kt). Kanal adı tek yerde tutulur ki
 * JS'teki eski `incoming_call` kanalından ayrı kalsın.
 */
const ANDROID_INCOMING_CALL_CHANNEL = "incoming_call_v2";

/**
 * Yalnızca bir sohbete ait mesaj push'larına hızlı yanıt kategorisi eklenir.
 * iOS bunu `aps.category`, Android `data.categoryId` alanından okur; kategori
 * istemcide kayıtlı değilse sistem eylemsiz normal bildirim gösterir.
 */
function messageReplyCategory(data: Record<string, unknown>): string {
  const type = typeof data.type === "string" ? data.type : "";
  if (type !== "message") return "";
  const conversationId =
    typeof data.conversation_id === "string" ? data.conversation_id.trim() : "";
  const deepLink = typeof data.deep_link === "string" ? data.deep_link : "";
  return conversationId || deepLink.startsWith("/chat/") ? MESSAGE_REPLY_CATEGORY : "";
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlText(text: string): string {
  return base64Url(new TextEncoder().encode(text));
}

function pemBody(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, "")
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function serviceHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    authorization: `Bearer ${key}`,
    "content-type": "application/json",
  };
}

async function supabaseRpc(env: PushEnv, fn: string): Promise<unknown> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_role_not_configured");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: serviceHeaders(key),
    body: "{}",
  });
  if (!res.ok) {
    throw new Error(`${fn}_failed:${res.status}:${(await res.text()).slice(0, 300)}`);
  }
  return res.json().catch(() => null);
}

export async function runWeeklyWealthJobs(env: PushEnv): Promise<unknown> {
  const result = await supabaseRpc(env, "run_weekly_wealth_jobs");
  console.log("weekly_wealth_jobs", JSON.stringify(result));
  return result;
}

// ---------------------------------------------------------------------------
// APNs (token auth, ES256)
// ---------------------------------------------------------------------------

let apnsAuth: { token: string; expiresAt: number } | null = null;

async function apnsConfig(
  env: PushEnv
): Promise<{ keyId: string; teamId: string; keyP8: string; topic: string } | null> {
  const keyId = env.APNS_KEY_ID?.trim();
  const teamId = env.APNS_TEAM_ID?.trim();
  const keyP8 = env.APNS_KEY_P8?.trim();
  if (!keyId || !teamId || !keyP8) return null;
  return { keyId, teamId, keyP8, topic: env.APNS_TOPIC?.trim() || "com.sigo.litxtech" };
}

async function apnsJwt(config: { keyId: string; teamId: string; keyP8: string }): Promise<string> {
  if (apnsAuth && apnsAuth.expiresAt > Date.now() + 60_000) return apnsAuth.token;

  const header = base64UrlText(JSON.stringify({ alg: "ES256", kid: config.keyId }));
  const claims = base64UrlText(
    JSON.stringify({ iss: config.teamId, iat: Math.floor(Date.now() / 1000) })
  );
  const signingInput = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemBody(config.keyP8),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput)
  );

  const token = `${signingInput}.${base64Url(new Uint8Array(signature))}`;
  apnsAuth = { token, expiresAt: Date.now() + 50 * 60_000 };
  return token;
}

async function sendApns(
  env: PushEnv,
  device: DeviceRow,
  payload: QueueRow["payload"],
  badge: number | null,
  environmentOverride?: "production" | "sandbox"
): Promise<SendResult> {
  const config = await apnsConfig(env);
  if (!config) {
    return { ok: false, invalid: false, configMissing: true, error: "apns_not_configured" };
  }

  try {
    const jwt = await apnsJwt(config);
    const environment = environmentOverride ?? device.environment;
    const host =
      environment === "sandbox"
        ? "https://api.sandbox.push.apple.com"
        : "https://api.push.apple.com";

    const data = payload.data ?? {};
    const type = typeof data.type === "string" ? data.type : "";
    // Gelen arama iOS'ta "Cevapla"/"Reddet" aksiyon butonlarıyla gelir; kategori
    // istemcide PushBridge/push.ts içinde kayıtlıdır.
    const category =
      type === "incoming_call"
        ? INCOMING_CALL_CATEGORY
        : type === "call_return"
          ? CALL_RETURN_CATEGORY
          : messageReplyCategory(data);
    const collapseKey = typeof data.collapse_key === "string" ? data.collapse_key : "";
    const expiration =
      type === "incoming_call"
        ? Math.floor(Date.now() / 1000) + 45
        : type === "missed_call" || type === "call_return"
          ? Math.floor(Date.now() / 1000) + 86_400
          : null;

    const body: Record<string, unknown> = {
      aps: {
        alert: { title: payload.title ?? "Sigo", body: payload.body ?? "" },
        // Sessiz kanal işaretli (yayıncı odası) bildirimler paket içindeki
        // kısa çalma ile çalar; diğer her şey eskisi gibi "default".
        sound: pushSoundOf(data) ?? "default",
        // Mesaj bildirimlerinde "Yanıtla" metin girişi eylemini gösterir.
        ...(category ? { category } : {}),
        // Rozet gönderilmezse uygulama arka plandayken ikon sayısı hiç değişmez.
        ...(badge !== null ? { badge } : {}),
      },
      ...data,
    };

    const headers: Record<string, string> = {
      authorization: `bearer ${jwt}`,
      "apns-topic": config.topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    };
    if (collapseKey) headers["apns-collapse-id"] = collapseKey.slice(0, 64);
    if (expiration !== null) headers["apns-expiration"] = String(expiration);

    const res = await fetch(`${host}/3/device/${device.token}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    if (res.status === 200) return { ok: true };

    const text = (await res.text().catch(() => "")).slice(0, 300);
    // BadDeviceToken çoğu zaman ortam uyuşmazlığıdır (sandbox token'ına
    // production sunucusuna yazmak gibi) ya da gerçekten geçersiz tokendır.
    // Çağıran taraf diğer ortamı dener; o da reddederse cihaz kapatılır.
    const wrongEnvironment = /BadDeviceToken/.test(text);
    const invalid =
      res.status === 410 ||
      /Unregistered|DeviceTokenNotForTopic/.test(text);
    return {
      ok: false,
      invalid,
      configMissing: false,
      wrongEnvironment,
      error: `apns_${res.status}:${text}`,
    };
  } catch (error) {
    return {
      ok: false,
      invalid: false,
      configMissing: false,
      error: `apns_error:${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// FCM HTTP v1 (service account, RS256)
// ---------------------------------------------------------------------------

let fcmAuth: { token: string; expiresAt: number } | null = null;

interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function fcmConfig(env: PushEnv): FcmServiceAccount | null {
  const raw = env.FCM_SERVICE_ACCOUNT_JSON?.trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<FcmServiceAccount>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key,
          token_uri: parsed.token_uri || "https://oauth2.googleapis.com/token",
        };
      }
    } catch {
      // Bozuk JSON aşağıdaki yedek kimliğe düşer.
    }
  }

  // Ayrı FCM hizmet hesabı yoksa Play hizmet hesabıyla imzalanır. FCM v1
  // yetkisi proje tarafında verilmişse anahtar olmadan da gönderim yapılır.
  const email = env.GOOGLE_PLAY_SA_EMAIL?.trim();
  const privateKey = env.GOOGLE_PLAY_SA_PRIVATE_KEY?.trim();
  const projectId = env.FCM_PROJECT_ID?.trim();
  if (!email || !privateKey || !projectId) return null;
  return {
    project_id: projectId,
    client_email: email,
    private_key: privateKey,
    token_uri: "https://oauth2.googleapis.com/token",
  };
}

async function fcmAccessToken(config: FcmServiceAccount): Promise<string> {
  if (fcmAuth && fcmAuth.expiresAt > Date.now() + 60_000) return fcmAuth.token;

  const tokenUri = config.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64UrlText(
    JSON.stringify({
      iss: config.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemBody(config.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${base64Url(new Uint8Array(signature))}`;

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });

  if (!res.ok) {
    throw new Error(`fcm_oauth_${res.status}:${(await res.text()).slice(0, 300)}`);
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("fcm_oauth_missing_token");

  fcmAuth = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000,
  };
  return data.access_token;
}

async function sendFcm(
  env: PushEnv,
  device: DeviceRow,
  payload: QueueRow["payload"],
  badge: number | null,
  options?: { validateOnly?: boolean }
): Promise<SendResult> {
  const config = fcmConfig(env);
  if (!config) {
    return { ok: false, invalid: false, configMissing: true, error: "fcm_not_configured" };
  }

  try {
    const accessToken = await fcmAccessToken(config);
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(payload.data ?? {})) {
      if (value !== null && value !== undefined) data[key] = String(value);
    }

    const type = data.type ?? "";
    const category =
      type === "call_return" ? CALL_RETURN_CATEGORY : messageReplyCategory(payload.data ?? {});
    if (category && !data.categoryId) data.categoryId = category;
    const collapseKey = data.collapse_key ?? "";
    const ttl =
      type === "incoming_call"
        ? "45s"
        : type === "missed_call"
          ? "3600s"
          : type === "call_return"
            ? "86400s"
            : undefined;
    const isIncomingCall = type === "incoming_call";

    // Android'de gelen arama bildirimi yalnızca native tam ekran bildirimi
    // destekleyen yeni yapılarda `notification` bloğu OLMADAN (data-only,
    // yüksek öncelik) gönderilir. Sistem tepeden bildirimi doğrudan gösterse
    // full-screen intent ve özel zil sesi kanalı uygulanamaz; data-only mesaj
    // uygulamayı uyandırır ve SigoFirebaseMessagingService tam ekran arama
    // bildirimini (zil sesi + yanıtla/reddet) kendisi kurar. Eski yapılarda bu
    // servis/kanal olmadığından onlara eski `notification` bloklu payload gider
    // (arka planda sistem bildirimi ve zili çalışır).
    const nativeFullscreen = isIncomingCall && device.native_fullscreen_calls === true;
    // Sessiz kanal yalnızca sistem odası mesajlarında gelir; çağrı bildirimleri
    // her zaman kendi yüksek öncelikli kanalını kullanır.
    const quietChannel = nativeFullscreen || isIncomingCall ? null : quietChannelOf(data);
    const androidMessage = nativeFullscreen
      ? {
          data: {
            ...data,
            title: payload.title ?? "Sigo",
            message: payload.body ?? "",
            channelId: ANDROID_INCOMING_CALL_CHANNEL,
            // Yeni istemcilerdeki SigoFirebaseMessagingService tam ekran çağrı
            // bildirimini yalnızca bu bayraklı data-only mesajlarda kurar.
            fullscreen: "1",
          },
          android: {
            priority: "high",
            ttl: "45s",
          },
        }
      : {
          notification: {
            title: payload.title ?? "Sigo",
            body: payload.body ?? "",
          },
          data,
          android: {
            // Sessiz kanal bildirimi arka planda sakin kalsın diye normal
            // öncelikle gider; çağrı/normal mesaj davranışı değişmez.
            priority: quietChannel ? "normal" : "high",
            ...(collapseKey ? { collapse_key: collapseKey } : {}),
            ...(ttl ? { ttl } : {}),
            notification: quietChannel
              ? {
                  // Kanal, ses ve titreşim istemcideki `publishers` kanalının
                  // kendi tanımıdır: alçak önem, kısa çalma, titreşimsiz.
                  channel_id: quietChannel,
                  default_sound: true,
                  default_vibrate_timings: false,
                  notification_priority: "PRIORITY_LOW",
                  ...(badge !== null && badge > 0 ? { notification_count: badge } : {}),
                }
              : {
                  // Kanal ve öncelik AndroidNotification altında olmalı; üst
                  // seviye notification alanına yazılırsa FCM bu alanları yok sayar
                  // ve 8+ sürümlerde tepeden bildirim (heads-up) çıkmaz.
                  channel_id: type === "incoming_call" ? "incoming_call" : "default",
                  sound: "default",
                  default_vibrate_timings: true,
                  notification_priority: "PRIORITY_MAX",
                  ...(badge !== null && badge > 0 ? { notification_count: badge } : {}),
                },
          },
        };

    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${config.project_id}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          ...(options?.validateOnly ? { validate_only: true } : {}),
          message: {
            token: device.token,
            ...androidMessage,
          },
        }),
      }
    );

    if (res.ok) return { ok: true };

    const text = (await res.text().catch(() => "")).slice(0, 300);
    const invalid = res.status === 404 || /UNREGISTERED/.test(text);
    // 401/403: anahtar geçersiz ya da hizmet hesabının projede FCM yetkisi
    // yok. Yapılandırma eksikliği sayılır; kuyruk denemeyi tüketmeden bekler.
    const configMissing = res.status === 401 || res.status === 403;
    return { ok: false, invalid, configMissing, error: `fcm_${res.status}:${text}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Kimlik doğrulama (imza/izin) hataları yapılandırma sayılır.
    const configMissing = message.startsWith("fcm_oauth_");
    return { ok: false, invalid: false, configMissing, error: `fcm_error:${message}` };
  }
}

/**
 * Yeni Android yapılarında native tam ekran zil bildirimini susturur. Data-only
 * ve yüksek öncelikli mesajdır; uygulama kapalıyken SigoFirebaseMessagingService
 * `incoming_call_cancel` tipini yakalayıp yalnızca o çağrının bildirimini
 * kapatır, kullanıcıya bildirim göstermez. En iyi çaba: başarısız olsa da çağrı
 * zili 45 saniyelik timeout ile zaten sonlanır.
 */
async function sendFcmCallCancel(
  env: PushEnv,
  device: DeviceRow,
  callId: string
): Promise<void> {
  const config = fcmConfig(env);
  if (!config) return;
  try {
    const accessToken = await fcmAccessToken(config);
    await fetch(
      `https://fcm.googleapis.com/v1/projects/${config.project_id}/messages:send`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: device.token,
            data: {
              type: "incoming_call_cancel",
              call_id: callId,
              collapse_key: `call:${callId}`,
            },
            android: {
              priority: "high",
              ttl: "10s",
            },
          },
        }),
      }
    );
  } catch {
    // İptal sinyali gönderilemedi; zil timeout ile susar.
  }
}

// ---------------------------------------------------------------------------
// Kuyruk boşaltma
// ---------------------------------------------------------------------------

interface QueueUpdate {
  status: "queued" | "sending" | "sent" | "failed" | "skipped";
  attempts?: number;
  next_attempt_at?: string;
  last_error?: string | null;
  sent_at?: string;
  /** Terminal durumda tek seferlik cihaz token'ları temizlenir. */
  direct_devices?: null;
}

async function patchQueue(
  env: PushEnv,
  id: string,
  update: QueueUpdate,
  expectedStatus?: string,
  supportsDirectDevices = true
): Promise<boolean> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY as string;
  const filter = expectedStatus
    ? `?id=eq.${id}&status=eq.${expectedStatus}`
    : `?id=eq.${id}`;
  // `direct_devices` kolonu henüz yoksa (migration uygulanmadan önce) gövdeden
  // çıkarılır; aksi halde PostgREST bilinmeyen kolon hatası verir, satır terminal
  // duruma geçemez ve kuyruk aynı bildirimi tekrar tekrar gönderir.
  const body: QueueUpdate = { ...update };
  if (!supportsDirectDevices) delete body.direct_devices;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/push_queue${filter}`, {
    method: "PATCH",
    headers: { ...serviceHeaders(key), prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error("push_queue_update_failed", res.status, (await res.text()).slice(0, 200));
    return false;
  }
  const rows = (await res.json().catch(() => [])) as unknown[];
  return rows.length > 0;
}

async function disableDevice(env: PushEnv, id: string): Promise<void> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY as string;
  await fetch(`${env.SUPABASE_URL}/rest/v1/push_devices?id=eq.${id}`, {
    method: "PATCH",
    headers: serviceHeaders(key),
    body: JSON.stringify({ disabled: true }),
  }).catch(() => undefined);
}

/** İstemcinin bildirdiği APNs ortamı yanlışsa doğrusunu kalıcı yazar. */
async function updateDeviceEnvironment(
  env: PushEnv,
  id: string,
  environment: "production" | "sandbox"
): Promise<void> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY as string;
  await fetch(`${env.SUPABASE_URL}/rest/v1/push_devices?id=eq.${id}`, {
    method: "PATCH",
    headers: serviceHeaders(key),
    body: JSON.stringify({ environment }),
  }).catch(() => undefined);
}

async function loadDevices(env: PushEnv, userId: string): Promise<DeviceRow[]> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/push_devices?user_id=eq.${userId}&disabled=eq.false&select=id,token,platform,environment,native_fullscreen_calls`,
    { headers: serviceHeaders(key) }
  );
  if (!res.ok) throw new Error(`push_devices_${res.status}`);
  return (await res.json()) as DeviceRow[];
}

function directDevices(row: QueueRow): DeviceRow[] {
  const list = row.direct_devices;
  if (!Array.isArray(list)) return [];
  const devices: DeviceRow[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const token = typeof item.token === "string" ? item.token.trim() : "";
    const platform = item.platform === "ios" || item.platform === "android" ? item.platform : null;
    if (!token || !platform) continue;
    devices.push({
      id: null,
      token,
      platform,
      environment: item.environment === "sandbox" ? "sandbox" : "production",
      native_fullscreen_calls: false,
    });
  }
  return devices;
}

/**
 * Okunmamış toplam: bildirim merkezi + sohbet mesajları. APNs `badge` ve FCM
 * `notification_count` için kullanılır. Mesajlar bildirim merkezine
 * yazılmadığından yalnızca notifications tablosunu saymak mesaj rozetini
 * kaçırıyordu; sayım unread_badge_total RPC'sinde tek yerde yapılır.
 * Sayı alınamazsa rozet alanı gönderilmez, mevcut rozet korunur.
 */
async function loadUnreadBadge(env: PushEnv, userId: string): Promise<number | null> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/unread_badge_total`, {
      method: "POST",
      headers: serviceHeaders(key),
      body: JSON.stringify({ p_user_id: userId }),
    });
    if (!res.ok) return null;
    const value: unknown = await res.json().catch(() => null);
    const total = typeof value === "number" ? value : Number(value);
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

/**
 * Kuyruğun tek kapısı: `push_tick` RPC'si bayat claim'leri kurtarır, 20 dakikadan
 * eski bekleyen bildirimleri düşürür ve işlenecek satırları atomik olarak
 * "sending" durumuna alır. Böylece dakikada 3-4 REST isteği (ikisi tam tablo
 * taraması yapıyordu) tek isteğe iner; Free plandaki 10 bağlantılık PostgREST
 * havuzu uygulama isteklerine kalır.
 */
async function claimDueQueue(
  env: PushEnv,
  options?: { dedupeKey?: string }
): Promise<QueueRow[]> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY as string;
  // Cloudflare, tek bir Worker çağrısında sınırlı sayıda alt isteğe izin verir.
  // Her satır en az 4 istek harcadığı için parti boyutu küçük tutulur; aksi
  // halde "Too many subrequests" hatası kuyruğun tamamını durdurur.
  const rawLimit = Number(env.PUSH_BATCH_LIMIT);
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.trunc(rawLimit), 12)
      : 6;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/push_tick`, {
    method: "POST",
    headers: serviceHeaders(key),
    body: JSON.stringify({ p_limit: limit, p_dedupe_key: options?.dedupeKey ?? null }),
  });
  if (!res.ok) throw new Error(`push_tick_${res.status}`);
  const data = (await res.json().catch(() => null)) as { rows?: QueueRow[] } | null;
  return Array.isArray(data?.rows) ? data.rows : [];
}

export async function dispatchPushQueue(
  env: PushEnv,
  options?: { dedupeKey?: string }
): Promise<{ processed: number; sent: number; failed: number; skipped: number }> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return { processed: 0, sent: 0, failed: 0, skipped: 0 };
  }

  const stats = { processed: 0, sent: 0, failed: 0, skipped: 0 };
  const rows = await claimDueQueue(env, options);

  for (const row of rows) {
    try {
    // Satır `push_tick` içinde zaten "sending" durumuna alındı; burada yalnızca
    // alanın varlığına göre temizleme gövdesi kurulur.
    const hasDirectDevices = "direct_devices" in row;

    const devices =
      directDevices(row).length > 0
        ? directDevices(row)
        : await loadDevices(env, row.user_id).catch(() => []);
    if (devices.length === 0) {
      await patchQueue(
        env,
        row.id,
        {
          status: "skipped",
          last_error: "no_devices",
          direct_devices: null,
        },
        undefined,
        hasDirectDevices
      );
      stats.skipped += 1;
      continue;
    }

    // Silinen hesapta bildirim sayacı okunamaz; rozet gönderilmez.
    const badge = devices[0]?.id === null ? null : await loadUnreadBadge(env, row.user_id);

    let success = 0;
    let configMissing = 0;
    const errors: string[] = [];
    const payloadType =
      typeof row.payload.data?.type === "string" ? row.payload.data.type : "";
    const payloadCallId =
      typeof row.payload.data?.call_id === "string" ? row.payload.data.call_id.trim() : "";

    for (const device of devices) {
      if (
        device.platform === "android" &&
        device.native_fullscreen_calls === true &&
        payloadType === "missed_call" &&
        payloadCallId
      ) {
        // Cevapsız/iptal edilen çağrının native tam ekran zili hâlâ çalıyorsa
        // cevapsız çağrı bildiriminden önce susturulur.
        await sendFcmCallCancel(env, device, payloadCallId);
      }
      let result =
        device.platform === "ios"
          ? await sendApns(env, device, row.payload, badge)
          : await sendFcm(env, device, row.payload, badge);

      // İstemci __DEV__ bayrağıyla ortamı yanlış bildirmiş olabilir. APNs
      // BadDeviceToken döndüğünde diğer ortamı dene; başarılıysa cihazın
      // ortamını düzelt ki sonraki gönderimler doğrudan doğru host'a gitsin.
      if (
        !result.ok &&
        device.platform === "ios" &&
        result.wrongEnvironment &&
        !result.configMissing
      ) {
        const alternate = device.environment === "sandbox" ? "production" : "sandbox";
        const retry = await sendApns(env, device, row.payload, badge, alternate);
        if (retry.ok) {
          if (device.id) await updateDeviceEnvironment(env, device.id, alternate);
          result = retry;
        } else if (retry.wrongEnvironment && !retry.configMissing) {
          // Her iki ortam da BadDeviceToken verdi: token gerçekten geçersiz.
          result = { ...retry, invalid: true };
        } else {
          result = retry;
        }
      }

      if (result.ok) {
        success += 1;
      } else {
        if (result.invalid && device.id) await disableDevice(env, device.id);
        if (result.configMissing) configMissing += 1;
        errors.push(`${device.platform}:${result.error}`);
      }
    }

    if (success > 0 || (configMissing > 0 && errors.length === configMissing)) {
      if (success > 0) {
        await patchQueue(
          env,
          row.id,
          {
            status: "sent",
            sent_at: new Date().toISOString(),
            attempts: row.attempts + 1,
            last_error: errors.length > 0 ? errors.join(" | ").slice(0, 500) : null,
            direct_devices: null,
          },
          undefined,
          hasDirectDevices
        );
        stats.sent += 1;
      } else {
        // Sağlayıcı anahtarları yok/geçersiz: denemeyi tüketmeden kuyrukta
        // tut. Hata metni teşhis için saklanır (gizli değer içermez).
        await patchQueue(env, row.id, {
          status: "queued",
          next_attempt_at: new Date(Date.now() + 10 * 60_000).toISOString(),
          last_error: errors.join(" | ").slice(0, 500) || "push_not_configured",
        });
      }
    } else {
      const attempts = row.attempts + 1;
      const terminal = attempts >= MAX_ATTEMPTS;
      const delayMinutes = Math.min(60, 2 ** attempts);
      await patchQueue(
        env,
        row.id,
        {
          status: terminal ? "failed" : "queued",
          attempts,
          next_attempt_at: new Date(Date.now() + delayMinutes * 60_000).toISOString(),
          last_error: errors.join(" | ").slice(0, 500),
          // Terminal durumda açık cihaz token'ları saklanmaz.
          ...(terminal ? { direct_devices: null } : {}),
        },
        undefined,
        hasDirectDevices
      );
      stats.failed += 1;
    }

    stats.processed += 1;
    } catch (error) {
      // Alt istek bütçesi dolduğunda (Free plan) kalan satırları bu turda
      // göndermeye çalışma; satırı hemen kuyruğa geri bırak.
      console.error(
        "push_row_error",
        row.id,
        error instanceof Error ? error.message : error
      );
      await patchQueue(env, row.id, {
        status: "queued",
        next_attempt_at: new Date(Date.now() + 120_000).toISOString(),
        last_error: "dispatch_error",
      }).catch(() => undefined);
      break;
    }
  }

  return stats;
}

/**
 * Çağrı zili push'unun kuyrukta gerçekten oluşup gönderilebilir olduğunu
 * bildirir. Tercih kapalıysa veya kayıtlı cihaz yoksa tetikleyici satır
 * oluşturmaz; bu durumda istemci "bildirim gönderildi" demez.
 */
export async function getCallPushNotified(env: PushEnv, callId: string): Promise<boolean> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/push_queue?dedupe_key=eq.${encodeURIComponent(`call:${callId}`)}&select=status&limit=1`,
      { headers: serviceHeaders(key) }
    );
    if (!res.ok) return false;
    const rows = (await res.json().catch(() => [])) as { status?: string }[];
    const status = rows[0]?.status;
    return status === "sent" || status === "sending" || status === "queued";
  } catch {
    return false;
  }
}

export async function runPushDiagnostics(env: PushEnv): Promise<unknown> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { error: "service_role_missing" };
  const headers = serviceHeaders(key);
  const counts: Record<string, number | null> = {};
  for (const status of ["queued", "sending", "sent", "failed", "skipped"]) {
    try {
      const res = await fetch(
        `${env.SUPABASE_URL}/rest/v1/push_queue?status=eq.${status}&select=id&limit=1`,
        { headers: { ...headers, prefer: "count=exact" } }
      );
      const range = res.headers.get("content-range") ?? "";
      counts[status] = Number(range.split("/")[1]) || 0;
    } catch {
      counts[status] = null;
    }
  }
  let recent: unknown[] = [];
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/push_queue?status=in.(queued,failed)&order=created_at.desc&limit=8&select=status,attempts,last_error,created_at,next_attempt_at`,
      { headers }
    );
    recent = (await res.json().catch(() => [])) as unknown[];
  } catch {
    recent = [];
  }
  let dueNow: number | null = null;
  try {
    const now = encodeURIComponent(new Date().toISOString());
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/push_queue?status=eq.queued&next_attempt_at=lte.${now}&select=id&limit=1`,
      { headers: { ...headers, prefer: "count=exact" } }
    );
    const range = res.headers.get("content-range") ?? "";
    dueNow = Number(range.split("/")[1]) || 0;
  } catch {
    dueNow = null;
  }
  let devices: { total: number; ios: number; android: number; iosEnvironments: Record<string, number> } = {
    total: 0,
    ios: 0,
    android: 0,
    iosEnvironments: {},
  };
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/push_devices?disabled=eq.false&limit=1000&select=platform,environment`,
      { headers }
    );
    const rows = (await res.json().catch(() => [])) as { platform: string; environment: string | null }[];
    devices = {
      total: rows.length,
      ios: rows.filter((r) => r.platform === "ios").length,
      android: rows.filter((r) => r.platform === "android").length,
      iosEnvironments: rows.reduce<Record<string, number>>((acc, r) => {
        if (r.platform === "ios") {
          const envName = r.environment ?? "unknown";
          acc[envName] = (acc[envName] ?? 0) + 1;
        }
        return acc;
      }, {}),
    };
  } catch {
    devices = { total: -1, ios: -1, android: -1, iosEnvironments: {} };
  }

  // Rozet sayacı canlı DB'de gerçekten var mı ve bildirim toplamıyla tutarlı
  // mı? Kullanıcı kimliği döndürülmez; yalnızca toplamlar raporlanır.
  let badgeProbe: unknown = null;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/push_devices?disabled=eq.false&select=user_id&limit=1000`,
      { headers }
    );
    const rows = (await res.json().catch(() => [])) as { user_id?: string }[];
    const seen = new Set<string>();
    const uids: string[] = [];
    for (const row of rows) {
      if (row.user_id && !seen.has(row.user_id)) {
        seen.add(row.user_id);
        uids.push(row.user_id);
      }
    }
    const out: unknown[] = [];
    for (const uid of uids.slice(0, 6)) {
      const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/unread_badge_total`, {
        method: "POST",
        headers,
        body: JSON.stringify({ p_user_id: uid }),
      });
      const text = await r.text();
      const total = Number(text);
      const n = await fetch(
        `${env.SUPABASE_URL}/rest/v1/notifications?user_id=eq.${uid}&read_at=is.null&select=id&limit=1`,
        { headers: { ...headers, prefer: "count=exact" } }
      );
      const range = n.headers.get("content-range") ?? "";
      out.push({
        status: r.status,
        total: Number.isFinite(total) ? total : null,
        unreadNotifications: Number(range.split("/")[1]) || 0,
      });
    }
    badgeProbe = out;
  } catch (error) {
    badgeProbe = { error: error instanceof Error ? error.message : String(error) };
  }

  const apnsConfigured = (await apnsConfig(env)) !== null;
  let apnsProbe: SendResult | null = null;
  if (apnsConfigured) {
    apnsProbe = await sendApns(
      env,
      { id: "probe", token: "d".repeat(64), platform: "ios", environment: "production" },
      { title: "probe", body: "probe" },
      null
    );
  }
  const fcmCfg = fcmConfig(env);
  let fcmProbe: SendResult | null = null;
  if (fcmCfg) {
    fcmProbe = await sendFcm(
      env,
      { id: "probe", token: "diag-invalid-token", platform: "android", environment: "production" },
      { title: "probe", body: "probe" },
      null
    );
  }
  // Gerçek bir Android token'a FCM dry-run: hata dönerse token/bildirim
  // yapısı sorunludur; ok ise cihaza görünür bir bildirim gitmeden uçtan uca
  // gönderim yolu doğrulanmış olur.
  let fcmDeviceProbe: SendResult | null = null;
  if (fcmCfg) {
    try {
      const res = await fetch(
        `${env.SUPABASE_URL}/rest/v1/push_devices?disabled=eq.false&platform=eq.android&select=id,token,platform,environment,native_fullscreen_calls&limit=1`,
        { headers }
      );
      const rows = (await res.json().catch(() => [])) as DeviceRow[];
      if (rows[0]) {
        fcmDeviceProbe = await sendFcm(
          env,
          rows[0],
          { title: "probe", body: "probe" },
          null,
          { validateOnly: true }
        );
      }
    } catch {
      fcmDeviceProbe = null;
    }
  }

  return {
    counts,
    dueNow,
    recent,
    badge: badgeProbe,
    devices,
    apns: { configured: apnsConfigured, probe: apnsProbe },
    fcm: {
      configured: fcmCfg !== null,
      projectId: fcmCfg?.project_id ?? null,
      email: fcmCfg?.client_email ?? null,
      probe: fcmProbe,
      deviceProbe: fcmDeviceProbe,
    },
  };
}

export async function runScheduledPushJobs(
  env: PushEnv,
  options?: { runWeekly?: boolean }
): Promise<{
  jobs: unknown;
  dispatch: unknown;
}> {
  // Push dağıtımı haftalık işlerin arkasında beklemez. Haftalık işler ağır
  // olduğu için ayrıca daha seyrek çalıştırılır.
  let dispatch: unknown = null;
  try {
    dispatch = await dispatchPushQueue(env);
    console.log("push_dispatch", JSON.stringify(dispatch));
  } catch (error) {
    console.error("push_dispatch_error", error instanceof Error ? error.message : error);
    dispatch = { error: "dispatch_failed" };
  }

  // Haftalık zenginlik işleri artık pg_cron içinde (job "wealth_jobs", */15)
  // koşuyor; Worker ancak açıkça istenirse dener, böylece dakikalık tikte DB'ye
  // fazladan bir HTTP+RPC yükü gitmez.
  let jobs: unknown = null;
  if (options?.runWeekly === true) {
    try {
      jobs = await runWeeklyWealthJobs(env);
    } catch (error) {
      console.error("weekly_wealth_jobs_error", error instanceof Error ? error.message : error);
      jobs = { error: "jobs_failed" };
    }
  }

  return { jobs, dispatch };
}
