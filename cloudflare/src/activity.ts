import { allowRate, clientIp } from "./ratelimit";
import {
  editTelegramText,
  fetchProfileRow,
  istanbulDay,
  istanbulTimestamp,
  jsonResponse,
  sendTelegramText,
  type ProfileRow,
  type TelegramEnv,
} from "./telegram";

interface ActivityUser {
  id: string;
  accessToken: string;
}

interface CfRequest extends Request {
  cf?: { country?: string; city?: string };
}

interface GeoInfo {
  country: string | null;
  city: string | null;
}

interface EventRow {
  type: "page_view" | "page_leave" | "action";
  name: string;
  page: string | null;
  durationMs: number | null;
  metadata: Record<string, string | number | boolean | null>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTRIBUTION_KEYS = new Set([
  "ref", "src", "source", "via", "from", "campaign", "content", "link",
  "channel", "post", "tg", "entry", "placement", "creative",
]);
const SESSION_IDLE_MS = 30 * 60 * 1000;
const ACTIVE_WINDOW_MS = 2 * 60 * 1000;
const NEW_MEMBER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function cleanPath(value: unknown): string | null {
  const text = cleanText(value, 200);
  if (!text) return null;
  return text.startsWith("/") ? text : `/${text}`;
}

function cleanQuery(value: unknown): string | null {
  const raw = cleanText(value, 500);
  if (!raw) return null;
  try {
    const params = new URLSearchParams(raw.replace(/^\?/, ""));
    const parts: string[] = [];
    for (const [key, paramValue] of params) {
      if (parts.length >= 8) break;
      const lower = key.toLowerCase();
      if (!/^utm_[a-z0-9_]{1,24}$/.test(lower) && !ATTRIBUTION_KEYS.has(lower)) continue;
      const cleaned = paramValue.trim().slice(0, 120);
      if (!cleaned) continue;
      parts.push(`${encodeURIComponent(lower)}=${encodeURIComponent(cleaned)}`);
    }
    if (parts.length === 0) return null;
    return parts.join("&").slice(0, 400);
  } catch {
    return null;
  }
}

function cleanUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return UUID_PATTERN.test(value) ? value : null;
}

/**
 * Temizlenmiş sorgu dizesinden (cleanQuery yalnızca utm ve attribution anahtarlarını
 * bırakır) oturuma yazılacak utm alanlarını çözer. Kanal türetmesi veritabanında
 * yapılır (acquisition_classify); burada tekrarlanmaz.
 */
function utmFields(query: string | null): {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
} {
  const empty = { utmSource: null, utmMedium: null, utmCampaign: null };
  if (!query) return empty;
  try {
    const params = new URLSearchParams(query);
    return {
      utmSource: params.get("utm_source")?.slice(0, 60) || null,
      utmMedium: params.get("utm_medium")?.slice(0, 60) || null,
      utmCampaign: params.get("utm_campaign")?.slice(0, 120) || null,
    };
  } catch {
    return empty;
  }
}

/** Telegram bildiriminde kullanılan kısa Türkçe kanal adları. */
const CHANNEL_LABELS: Record<string, string> = {
  ai_assistant: "Yapay zekâ asistanı",
  organic_search: "Arama motoru",
  app_store: "Uygulama mağazası",
  direct: "Direkt giriş",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  twitter_x: "X",
  threads: "Threads",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  reddit: "Reddit",
  discord: "Discord",
  snapchat: "Snapchat",
  email: "E-posta",
  paid_ads: "Ücretli reklam",
  campaign: "Kampanya linki",
  referral_site: "Başka site",
  app_open: "Uygulama içi",
  unknown: "Bilinmiyor",
};

const AI_SUB_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  copilot: "Copilot",
  claude: "Claude",
  grok: "Grok",
  deepseek: "DeepSeek",
  meta_ai: "Meta AI",
  le_chat: "Le Chat",
  other_ai: "Yapay zekâ",
};

function channelLabel(channel: string | null | undefined, sub: string | null | undefined): string {
  if (!channel) return "Bilinmiyor";
  const base = CHANNEL_LABELS[channel] ?? channel;
  if (channel === "ai_assistant" && sub) return AI_SUB_LABELS[sub] ?? `${base} · ${sub}`;
  if (channel === "direct" && sub === "oauth") return "Direkt giriş (oturum yönlendirmesi)";
  return base;
}

function geoOf(req: Request): GeoInfo {
  const cf = (req as CfRequest).cf;
  const headerCountry = (req.headers.get("cf-ipcountry") ?? "").toUpperCase();
  const cfCountry = (cf?.country ?? "").toUpperCase();
  const country = /^[A-Z]{2}$/.test(cfCountry)
    ? cfCountry
    : /^[A-Z]{2}$/.test(headerCountry)
      ? headerCountry
      : null;
  const city = cf?.city ? cf.city.slice(0, 80) : null;
  return { country, city };
}

function serviceKey(env: TelegramEnv): string | null {
  return env.SUPABASE_SERVICE_ROLE_KEY ?? null;
}

async function rest(
  env: TelegramEnv,
  path: string,
  init: RequestInit = {}
): Promise<Response | null> {
  const key = serviceKey(env);
  if (!key) return null;
  const headers: Record<string, string> = {
    apikey: key,
    authorization: `Bearer ${key}`,
    ...((init.headers as Record<string, string> | undefined) ?? {}),
  };
  try {
    return await fetch(`${env.SUPABASE_URL}/rest/v1${path}`, { ...init, headers });
  } catch {
    return null;
  }
}

async function countSessions(
  env: TelegramEnv,
  visitorKey: string,
  source: "app" | "web"
): Promise<number | null> {
  const res = await rest(
    env,
    `/visitor_sessions?select=id&visitor_key=eq.${encodeURIComponent(visitorKey)}&source=eq.${source}&limit=1`,
    { method: "GET", headers: { prefer: "count=exact" } }
  );
  if (!res || !res.ok) return null;
  const range = res.headers.get("content-range") ?? "";
  const match = /\/(\d+|\*)$/.exec(range);
  if (!match) return null;
  if (match[1] === "*") return 0;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function sanitizeMetadata(raw: unknown): Record<string, string | number | boolean | null> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean | null> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 10) break;
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(key)) continue;
    if (typeof value === "string") {
      out[key] = value.slice(0, 120);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value;
    } else if (typeof value === "boolean" || value === null) {
      out[key] = value;
    } else {
      continue;
    }
    count += 1;
  }
  return out;
}

function sanitizeEvent(raw: unknown): EventRow | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as {
    type?: unknown;
    name?: unknown;
    page?: unknown;
    durationMs?: unknown;
    metadata?: unknown;
  };
  if (item.type !== "page_view" && item.type !== "page_leave" && item.type !== "action") {
    return null;
  }
  const name = cleanText(item.name, 200);
  if (!name) return null;
  const duration =
    typeof item.durationMs === "number" && Number.isFinite(item.durationMs)
      ? Math.max(0, Math.min(Math.round(item.durationMs), 86_400_000))
      : null;
  return {
    type: item.type,
    name,
    page: cleanPath(item.page),
    durationMs: duration,
    metadata: sanitizeMetadata(item.metadata),
  };
}

async function insertEvents(
  env: TelegramEnv,
  sessionId: string,
  userId: string | null,
  source: "app" | "web",
  events: unknown[]
): Promise<boolean> {
  const rows = events
    .slice(0, 50)
    .map(sanitizeEvent)
    .filter((row): row is EventRow => row !== null)
    .map((row) => ({
      session_id: sessionId,
      user_id: userId,
      source,
      type: row.type,
      name: row.name,
      page: row.page,
      duration_ms: row.durationMs,
      metadata: row.metadata,
    }));
  if (rows.length === 0) return true;
  const res = await rest(env, "/visitor_events", {
    method: "POST",
    headers: { prefer: "return=minimal", "content-type": "application/json" },
    body: JSON.stringify(rows),
  });
  return Boolean(res && res.ok);
}

function parseUserAgent(ua: string | null): {
  platform: string | null;
  osName: string | null;
  osVersion: string | null;
  browser: string | null;
} {
  if (!ua) return { platform: null, osName: null, osVersion: null, browser: null };
  let platform = "web";
  let osName: string | null = null;
  let osVersion: string | null = null;
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const android = /Android/i.test(ua);
  if (ios) {
    platform = "ios";
    osName = "iOS";
    const m = /OS (\d+)[_.](\d+)/.exec(ua);
    if (m) osVersion = `${m[1]}.${m[2]}`;
  } else if (android) {
    platform = "android";
    osName = "Android";
    const m = /Android (\d+(?:\.\d+)?)/i.exec(ua);
    if (m) osVersion = m[1];
  } else if (/Windows/i.test(ua)) {
    platform = "windows";
    osName = "Windows";
    const m = /Windows NT (\d+\.\d+)/.exec(ua);
    if (m) osVersion = m[1];
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    platform = "macos";
    osName = "macOS";
    const m = /Mac OS X (\d+)[_.](\d+)/.exec(ua);
    if (m) osVersion = `${m[1]}.${m[2]}`;
  } else if (/CrOS/i.test(ua)) {
    platform = "chromeos";
    osName = "ChromeOS";
  } else if (/Linux/i.test(ua)) {
    platform = "linux";
    osName = "Linux";
  }
  let browser: string | null = null;
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua)) browser = "Opera";
  else if (/YaBrowser/i.test(ua)) browser = "Yandex";
  else if (/Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";
  return { platform, osName, osVersion, browser };
}

function deviceLine(input: {
  deviceModel?: string | null;
  osName?: string | null;
  osVersion?: string | null;
  appVersion?: string | null;
}): string | null {
  const parts = [
    input.deviceModel ?? null,
    [input.osName, input.osVersion].filter(Boolean).join(" ") || null,
    input.appVersion ? `Uygulama ${input.appVersion}` : null,
  ].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" · ") : null;
}

function profileName(profile: ProfileRow | null): string {
  if (!profile?.username) return "(kullanıcı)";
  const full = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
  return `@${profile.username}${full ? ` (${full})` : ""}`;
}

async function markNotified(
  env: TelegramEnv,
  visitorKey: string,
  source: "app" | "web",
  day: string
): Promise<void> {
  await rest(
    env,
    `/visitor_daily_firsts?visitor_key=eq.${encodeURIComponent(visitorKey)}&source=eq.${source}&day=eq.${day}`,
    {
      method: "PATCH",
      headers: { prefer: "return=minimal", "content-type": "application/json" },
      body: JSON.stringify({ notified_at: new Date().toISOString() }),
    }
  );
}

/**
 * Uygulamada yeni bir oturum açar. İlk kez giren yeni hesap "Yeni üye",
 * aynı kullanıcının günün ilk oturumu "Günün ilk girişi" olarak Telegram'a
 * gider; aynı gün sonraki girişler sessizce kaydedilir.
 */
export async function handleAppActivityStart(
  req: Request,
  env: TelegramEnv,
  user: ActivityUser
): Promise<Response> {
  if (!serviceKey(env)) return jsonResponse({ error: "service_role_missing" }, 503);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonResponse({ error: "invalid_body" }, 400);

  const platform = (cleanText(body.platform, 24) ?? "unknown").toLowerCase();
  const osName = cleanText(body.osName, 40);
  const osVersion = cleanText(body.osVersion, 40);
  const deviceModel = cleanText(body.deviceModel, 80);
  const appVersion = cleanText(body.appVersion, 40);
  const entryPage = cleanPath(body.entryPage) ?? "/";
  const visitorKey = `user:${user.id}`;
  const geo = geoOf(req);
  const nowIso = new Date().toISOString();

  const prior = await countSessions(env, visitorKey, "app");

  const insertRes = await rest(env, "/visitor_sessions", {
    method: "POST",
    headers: { prefer: "return=representation", "content-type": "application/json" },
    body: JSON.stringify({
      source: "app",
      user_id: user.id,
      visitor_key: visitorKey,
      country: geo.country,
      city: geo.city,
      platform,
      os_name: osName,
      os_version: osVersion,
      device_model: deviceModel,
      app_version: appVersion,
      entry_page: entryPage,
      current_page: entryPage,
      started_at: nowIso,
      last_seen_at: nowIso,
    }),
  });
  if (!insertRes || !insertRes.ok) return jsonResponse({ error: "session_insert_failed" }, 502);
  const inserted = (await insertRes.json().catch(() => null)) as { id?: string }[] | null;
  const sessionId = Array.isArray(inserted) ? inserted[0]?.id ?? null : null;
  if (!sessionId) return jsonResponse({ error: "session_insert_failed" }, 502);

  const day = istanbulDay();
  const firstRes = await rest(env, "/visitor_daily_firsts?on_conflict=visitor_key,source,day", {
    method: "POST",
    headers: { prefer: "resolution=ignore-duplicates,return=representation", "content-type": "application/json" },
    body: JSON.stringify([
      {
        visitor_key: visitorKey,
        source: "app",
        day,
        user_id: user.id,
        first_session_id: sessionId,
      },
    ]),
  });
  let firstToday = false;
  if (firstRes && firstRes.ok) {
    const firstRows = (await firstRes.json().catch(() => null)) as unknown[] | null;
    firstToday = Array.isArray(firstRows) && firstRows.length > 0;
  }

  const profile = await fetchProfileRow(env, user.id);
  const createdAt = profile?.created_at ? Date.parse(profile.created_at) : NaN;
  const isNewMember =
    prior === 0 && Number.isFinite(createdAt) && Date.now() - createdAt < NEW_MEMBER_WINDOW_MS;
  const totalVisits = (prior ?? 0) + 1;

  if ((isNewMember || firstToday) && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    const lines = [isNewMember ? "Yeni üye" : "Günün ilk girişi"];
    lines.push(`Kullanıcı: ${profileName(profile)}`);
    lines.push(`ID: ${user.id}`);
    lines.push(`Ülke: ${geo.country ?? "bilinmiyor"}${geo.city ? ` · ${geo.city}` : ""}`);
    const device = deviceLine({ deviceModel, osName, osVersion, appVersion });
    if (device) lines.push(`Cihaz: ${device}`);
    lines.push(`Zaman: ${istanbulTimestamp()}`);
    lines.push(`Toplam giriş: ${totalVisits}${firstToday && !isNewMember ? " · Bugün ilk" : ""}`);
    const sent = await sendTelegramText(env, lines.join("\n"));
    if (sent.ok) await markNotified(env, visitorKey, "app", day);
  }

  return jsonResponse({ ok: true, sessionId, visitCount: totalVisits, firstToday, newMember: isNewMember });
}

/** Ekran görüntüleme/aksiyon olaylarını yazar ve oturumun son görülme bilgisini tazeler. */
export async function handleAppActivitySync(
  req: Request,
  env: TelegramEnv,
  user: ActivityUser
): Promise<Response> {
  if (!serviceKey(env)) return jsonResponse({ error: "service_role_missing" }, 503);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonResponse({ error: "invalid_body" }, 400);
  const sessionId = cleanUuid(body.sessionId);
  if (!sessionId) return jsonResponse({ error: "invalid_session" }, 400);
  const page = cleanPath(body.page);
  const events = Array.isArray(body.events) ? body.events : [];

  const ownership = await rest(
    env,
    `/visitor_sessions?select=id&id=eq.${sessionId}&user_id=eq.${user.id}`,
    { method: "GET" }
  );
  if (!ownership || !ownership.ok) return jsonResponse({ error: "session_lookup_failed" }, 502);
  const owned = (await ownership.json().catch(() => null)) as { id?: string }[] | null;
  if (!Array.isArray(owned) || owned.length === 0) {
    return jsonResponse({ error: "session_not_found" }, 404);
  }

  await insertEvents(env, sessionId, user.id, "app", events);

  const patch: Record<string, unknown> = { last_seen_at: new Date().toISOString() };
  if (page) patch.current_page = page;
  await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
    method: "PATCH",
    headers: { prefer: "return=minimal", "content-type": "application/json" },
    body: JSON.stringify(patch),
  });

  return jsonResponse({ ok: true, activeWindowMs: ACTIVE_WINDOW_MS, idleSessionMs: SESSION_IDLE_MS });
}

/**
 * Oturumu kapatır. Yalnızca "logout" nedeniyle ve bu oturum kullanıcının
 * günün ilk oturumuysa bir kez "Çıkış" bildirimi gönderilir.
 */
export async function handleAppActivityEnd(
  req: Request,
  env: TelegramEnv,
  user: ActivityUser
): Promise<Response> {
  if (!serviceKey(env)) return jsonResponse({ error: "service_role_missing" }, 503);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonResponse({ error: "invalid_body" }, 400);
  const sessionId = cleanUuid(body.sessionId);
  if (!sessionId) return jsonResponse({ error: "invalid_session" }, 400);
  const events = Array.isArray(body.events) ? body.events : [];
  const page = cleanPath(body.page);
  const reason = cleanText(body.reason, 24) ?? "timeout";

  const ownership = await rest(
    env,
    `/visitor_sessions?select=id&id=eq.${sessionId}&user_id=eq.${user.id}`,
    { method: "GET" }
  );
  if (!ownership || !ownership.ok) return jsonResponse({ error: "session_lookup_failed" }, 502);
  const owned = (await ownership.json().catch(() => null)) as { id?: string }[] | null;
  if (!Array.isArray(owned) || owned.length === 0) {
    return jsonResponse({ error: "session_not_found" }, 404);
  }

  await insertEvents(env, sessionId, user.id, "app", events);
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = { last_seen_at: nowIso, ended_at: nowIso };
  if (page) patch.current_page = page;
  await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
    method: "PATCH",
    headers: { prefer: "return=minimal", "content-type": "application/json" },
    body: JSON.stringify(patch),
  });

  if (reason === "logout" && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    const visitorKey = `user:${user.id}`;
    const day = istanbulDay();
    const firstRes = await rest(
      env,
      `/visitor_daily_firsts?select=first_session_id,exit_notified_at&visitor_key=eq.${encodeURIComponent(visitorKey)}&source=eq.app&day=eq.${day}`,
      { method: "GET" }
    );
    if (firstRes && firstRes.ok) {
      const rows = (await firstRes.json().catch(() => null)) as {
        first_session_id?: string | null;
        exit_notified_at?: string | null;
      }[] | null;
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row && row.first_session_id === sessionId && !row.exit_notified_at) {
        const profile = await fetchProfileRow(env, user.id);
        const geo = geoOf(req);
        const osName = cleanText(body.osName, 40);
        const osVersion = cleanText(body.osVersion, 40);
        const deviceModel = cleanText(body.deviceModel, 80);
        const appVersion = cleanText(body.appVersion, 40);
        const lines = ["Çıkış"];
        lines.push(`Kullanıcı: ${profileName(profile)}`);
        lines.push(`ID: ${user.id}`);
        lines.push(`Ülke: ${geo.country ?? "bilinmiyor"}${geo.city ? ` · ${geo.city}` : ""}`);
        const device = deviceLine({ deviceModel, osName, osVersion, appVersion });
        if (device) lines.push(`Cihaz: ${device}`);
        lines.push(`Zaman: ${istanbulTimestamp()}`);
        const sent = await sendTelegramText(env, lines.join("\n"));
        if (sent.ok) {
          await rest(
            env,
            `/visitor_daily_firsts?visitor_key=eq.${encodeURIComponent(visitorKey)}&source=eq.app&day=eq.${day}`,
            {
              method: "PATCH",
              headers: { prefer: "return=minimal", "content-type": "application/json" },
              body: JSON.stringify({ exit_notified_at: nowIso }),
            }
          );
        }
      }
    }
  }

  return jsonResponse({ ok: true });
}

function formatVisitDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec} saniye`;
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes} dk ${seconds} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return remMin > 0 ? `${hours} sa ${remMin} dk` : `${hours} sa`;
}

interface WebVisitMessageInput {
  visitorKey: string;
  total: number | null;
  country: string | null;
  city: string | null;
  device: { osName: string | null; osVersion: string | null; browser: string | null };
  path: string;
  referrer: string | null;
  query: string | null;
  channel?: string | null;
  subChannel?: string | null;
  visitMs: number | null;
  startedAt?: string | null;
}

function buildWebVisitMessage(input: WebVisitMessageInput): string {
  const lines = ["Site girişi — sigochat.com"];
  lines.push(
    `Durum: ${
      input.total === 1 ? "Yeni ziyaretçi" : `Tekrar ziyaret · toplam ${input.total ?? "?"} giriş`
    }`
  );
  lines.push(`Nereden: ${channelLabel(input.channel, input.subChannel)}`);
  lines.push(`Ülke: ${input.country ?? "bilinmiyor"}${input.city ? ` · ${input.city}` : ""}`);
  const deviceParts = [
    input.device.osName
      ? [input.device.osName, input.device.osVersion].filter(Boolean).join(" ")
      : null,
    input.device.browser,
  ].filter((part): part is string => Boolean(part));
  if (deviceParts.length) lines.push(`Cihaz: ${deviceParts.join(" · ")}`);
  lines.push(`Giriş sayfası: ${input.path}`);
  const landing = `https://sigochat.com${input.path}${input.query ? `?${input.query}` : ""}`;
  lines.push(`Giriş linki: ${landing}`);
  if (input.query) lines.push(`Link parametreleri: ${input.query}`);
  lines.push(`Kaynak: ${input.referrer ?? "yok (referrer gelmedi)"}`);
  lines.push(`Ziyaretçi No: ${input.visitorKey.slice(-8)}`);
  lines.push(
    input.visitMs == null
      ? "Sitede kalma süresi: devam ediyor…"
      : `Sitede kalma süresi: ${formatVisitDuration(input.visitMs)}`
  );
  const started = input.startedAt ? new Date(input.startedAt) : null;
  lines.push(`Zaman: ${istanbulTimestamp(started && !Number.isNaN(started.getTime()) ? started : new Date())}`);
  return lines.join("\n");
}

/**
 * Yeni bir web oturumu (siteye giriş) açıldığında tek bir Telegram bildirimi
 * gönderir. Aynı oturumdaki sayfa geçişleri bildirim üretmez; mesajın süresi
 * ziyaretçi ayrılırken sessizce güncellenir.
 */
async function notifyWebSessionEntry(
  env: TelegramEnv,
  input: {
    visitorKey: string;
    sessionId: string;
    path: string;
    referrer: string | null;
    query: string | null;
    channel: string | null;
    subChannel: string | null;
    country: string | null;
    city: string | null;
    device: { osName: string | null; osVersion: string | null; browser: string | null };
    startedAt: string;
  }
): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    console.error("web_visit_telegram_missing_config");
    return;
  }
  const total = await countSessions(env, input.visitorKey, "web");
  const text = buildWebVisitMessage({ ...input, total, visitMs: null });

  let sent = await sendTelegramText(env, text);
  if (!sent.ok) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    sent = await sendTelegramText(env, text);
  }
  if (sent.ok && typeof sent.messageId === "number") {
    await insertEvents(env, input.sessionId, null, "web", [
      {
        type: "action",
        name: "telegram_entry",
        page: input.path,
        metadata: { message_id: sent.messageId },
      },
    ]);
  } else if (!sent.ok) {
    console.error("web_visit_telegram_failed", sent.error ?? "unknown");
  }
}

/**
 * Ziyaretçi siteden ayrılırken giriş bildiriminin süre satırını günceller.
 * Yeni mesaj gönderilmez; mevcut Telegram mesajı düzenlenir (sessiz güncelleme).
 */
async function updateWebVisitDuration(
  env: TelegramEnv,
  sessionId: string,
  suppliedVisitMs: number | null
): Promise<void> {
  const eventRes = await rest(
    env,
    `/visitor_events?select=id,metadata&session_id=eq.${sessionId}&type=eq.action&name=eq.telegram_entry&order=created_at.asc&limit=1`,
    { method: "GET" }
  );
  if (!eventRes || !eventRes.ok) return;
  const eventRows = (await eventRes.json().catch(() => null)) as
    | { id?: number | string; metadata?: { message_id?: number; last_duration_ms?: number } }[]
    | null;
  const eventRow = Array.isArray(eventRows) ? eventRows[0] : null;
  const messageId =
    typeof eventRow?.metadata?.message_id === "number" ? eventRow.metadata.message_id : null;
  if (!eventRow?.id || messageId == null) return;

  const sessionRes = await rest(
    env,
    `/visitor_sessions?select=visitor_key,country,city,entry_page,started_at,os_name,os_version,browser,channel,sub_channel&id=eq.${sessionId}&limit=1`,
    { method: "GET" }
  );
  if (!sessionRes || !sessionRes.ok) return;
  const sessionRows = (await sessionRes.json().catch(() => null)) as
    | {
        visitor_key?: string;
        country?: string | null;
        city?: string | null;
        entry_page?: string | null;
        started_at?: string | null;
        os_name?: string | null;
        os_version?: string | null;
        browser?: string | null;
        channel?: string | null;
        sub_channel?: string | null;
      }[]
    | null;
  const sessionRow = Array.isArray(sessionRows) ? sessionRows[0] : null;
  if (!sessionRow?.visitor_key) return;

  let visitMs = suppliedVisitMs;
  if (visitMs == null && sessionRow.started_at) {
    const started = Date.parse(sessionRow.started_at);
    if (Number.isFinite(started)) visitMs = Math.max(0, Date.now() - started);
  }
  if (visitMs == null || !Number.isFinite(visitMs)) return;
  visitMs = Math.max(0, Math.min(Math.round(visitMs), 86_400_000));
  const previous =
    typeof eventRow.metadata?.last_duration_ms === "number"
      ? eventRow.metadata.last_duration_ms
      : null;
  if (previous != null && visitMs <= previous) return;

  const pageViewRes = await rest(
    env,
    `/visitor_events?select=metadata&session_id=eq.${sessionId}&type=eq.page_view&order=created_at.asc&limit=1`,
    { method: "GET" }
  );
  let pageViewMeta: Record<string, unknown> | null = null;
  if (pageViewRes && pageViewRes.ok) {
    const rows = (await pageViewRes.json().catch(() => null)) as
      | { metadata?: Record<string, unknown> }[]
      | null;
    pageViewMeta = Array.isArray(rows) && rows[0]?.metadata ? rows[0].metadata : null;
  }

  const total = await countSessions(env, sessionRow.visitor_key, "web");
  const text = buildWebVisitMessage({
    visitorKey: sessionRow.visitor_key,
    total,
    country: sessionRow.country ?? null,
    city: sessionRow.city ?? null,
    device: {
      osName: sessionRow.os_name ?? null,
      osVersion: sessionRow.os_version ?? null,
      browser: sessionRow.browser ?? null,
    },
    path: sessionRow.entry_page ?? "/",
    referrer: typeof pageViewMeta?.referrer === "string" ? pageViewMeta.referrer : null,
    query: typeof pageViewMeta?.query === "string" ? pageViewMeta.query : null,
    channel: sessionRow.channel ?? null,
    subChannel: sessionRow.sub_channel ?? null,
    visitMs,
    startedAt: sessionRow.started_at ?? null,
  });
  const edited = await editTelegramText(env, messageId, text);
  if (!edited.ok) {
    console.warn("web_visit_duration_edit_failed", edited.error ?? "unknown");
    return;
  }
  await rest(env, `/visitor_events?id=eq.${String(eventRow.id)}`, {
    method: "PATCH",
    headers: { prefer: "return=minimal", "content-type": "application/json" },
    body: JSON.stringify({
      metadata: {
        message_id: messageId,
        last_duration_ms: visitMs,
      },
    }),
  });
}

/**
 * sigochat.com sayfalarından gelen anonim ziyaretçi sinyalleri. Oturumlar
 * 30 dakikalık hareketsizlikten sonra yeni oturum sayılır. Yalnızca yeni
 * oturum açıldığında (siteye giriş) tek Telegram bildirimi gider; aynı
 * oturumdaki sayfa geçişleri bildirim üretmez, ayrılışta süre güncellenir.
 */
export async function handleWebActivity(req: Request, env: TelegramEnv): Promise<Response> {
  if (!serviceKey(env)) return jsonResponse({ ok: false }, 503);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonResponse({ error: "invalid_body" }, 400);

  const visitorRaw = cleanText(body.visitorId, 80);
  if (!visitorRaw || !/^[a-zA-Z0-9_-]{6,80}$/.test(visitorRaw)) {
    return jsonResponse({ error: "invalid_visitor" }, 400);
  }
  const type =
    body.type === "view"
      ? "view"
      : body.type === "leave"
        ? "leave"
        : body.type === "ping"
          ? "ping"
          : body.type === "action"
            ? "action"
            : null;
  if (!type) return jsonResponse({ error: "invalid_type" }, 400);
  const path = cleanPath(body.path) ?? "/";
  const visitorKey = `web:${visitorRaw}`;
  const cfGeo = geoOf(req);
  const suppliedCountry = (cleanText(body.country, 2) ?? "").toUpperCase();
  // Cloudflare'in kendi coğrafi verisi varsa istemcinin gönderdiği değer yok
  // sayılır; yalnızca Worker'lar arası proxy'de cf geo boşsa yedeğe düşülür.
  const country = cfGeo.country ?? (/^[A-Z]{2}$/.test(suppliedCountry) ? suppliedCountry : null);
  const city = cfGeo.city ?? cleanText(body.city, 80);
  const ip = clientIp(req);
  const ua = cleanText(body.userAgent, 400);
  const parsed = parseUserAgent(ua);
  const nowIso = new Date().toISOString();
  const sinceIso = new Date(Date.now() - SESSION_IDLE_MS).toISOString();

  const lookup = await rest(
    env,
    `/visitor_sessions?select=id&visitor_key=eq.${encodeURIComponent(visitorKey)}&source=eq.web&ended_at=is.null&last_seen_at=gte.${encodeURIComponent(sinceIso)}&order=last_seen_at.desc&limit=1`,
    { method: "GET" }
  );
  let sessionId: string | null = null;
  let sessionChannel: string | null = null;
  let sessionSubChannel: string | null = null;
  if (lookup && lookup.ok) {
    const rows = (await lookup.json().catch(() => null)) as { id?: string }[] | null;
    sessionId = Array.isArray(rows) && rows.length > 0 ? rows[0]?.id ?? null : null;
  }

  let createdSession = false;
  if (type === "view") {
    const referrer = cleanText(body.referrer, 500);
    const query = cleanQuery(body.query);
    const utm = utmFields(query);
    if (!sessionId) {
      // Tek IP'den rastgele ziyaretçi kimlikleriyle sınırsız oturum ve
      // Telegram bildirimi üretilmesini engelle.
      if (!allowRate(`web-session:${ip}`, 10, 10 * 60_000)) {
        return jsonResponse({ ok: true, throttled: true });
      }
      const insertRes = await rest(env, "/visitor_sessions", {
        method: "POST",
        headers: { prefer: "return=representation", "content-type": "application/json" },
        body: JSON.stringify({
          source: "web",
          visitor_key: visitorKey,
          country,
          city,
          platform: parsed.platform,
          os_name: parsed.osName,
          os_version: parsed.osVersion,
          browser: parsed.browser,
          entry_page: path,
          current_page: path,
          user_agent: ua,
          referrer,
          source_query: query,
          utm_source: utm.utmSource,
          utm_medium: utm.utmMedium,
          utm_campaign: utm.utmCampaign,
          started_at: nowIso,
          last_seen_at: nowIso,
        }),
      });
      if (insertRes && insertRes.ok) {
        const rows = (await insertRes.json().catch(() => null)) as
          | { id?: string; channel?: string | null; sub_channel?: string | null }[]
          | null;
        const row = Array.isArray(rows) ? rows[0] : null;
        sessionId = row?.id ?? null;
        sessionChannel = row?.channel ?? null;
        sessionSubChannel = row?.sub_channel ?? null;
      }
      if (sessionId) {
        createdSession = true;
        await rest(env, "/visitor_daily_firsts?on_conflict=visitor_key,source,day", {
          method: "POST",
          headers: { prefer: "resolution=ignore-duplicates,return=minimal", "content-type": "application/json" },
          body: JSON.stringify([
            {
              visitor_key: visitorKey,
              source: "web",
              day: istanbulDay(),
              first_session_id: sessionId,
            },
          ]),
        });
      }
    } else {
      await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
        method: "PATCH",
        headers: { prefer: "return=minimal", "content-type": "application/json" },
        body: JSON.stringify({ last_seen_at: nowIso, current_page: path }),
      });
    }
    if (sessionId) {
      const metadata: Record<string, string> = {};
      if (referrer) metadata.referrer = referrer;
      if (query) metadata.query = query;
      await insertEvents(env, sessionId, null, "web", [
        {
          type: "page_view",
          name: path,
          page: path,
          metadata,
        },
      ]);
      // Telegram bildirimi yalnızca yeni oturumun ilk girişinde gider; aynı
      // oturum içindeki diğer sayfa görüntülemeleri sessizce kaydedilir.
      if (createdSession && allowRate("web-notify:global", 120, 60_000)) {
        await notifyWebSessionEntry(env, {
          visitorKey,
          sessionId,
          path,
          referrer,
          query,
          channel: sessionChannel,
          subChannel: sessionSubChannel,
          country,
          city,
          device: parsed,
          startedAt: nowIso,
        });
      }
    }
  } else if (type === "ping") {
    if (sessionId) {
      await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
        method: "PATCH",
        headers: { prefer: "return=minimal", "content-type": "application/json" },
        body: JSON.stringify({ last_seen_at: nowIso, current_page: path }),
      });
    }
  } else if (type === "action") {
    // Birinci taraf dönüşüm sinyali (mağaza tıklaması gibi). GA4 ve consent
    // banner'ından bağımsızdır: sayı kendi veritabanımızda da satır olur.
    const actionName = cleanText(body.name, 60);
    if (!actionName || !/^[a-z0-9][a-z0-9_.:-]{0,59}$/.test(actionName)) {
      return jsonResponse({ error: "invalid_name" }, 400);
    }
    if (!allowRate("web-action:global", 6000, 60_000) || !allowRate(`web-action:${ip}`, 120, 60_000)) {
      return jsonResponse({ ok: true, throttled: true });
    }
    if (!sessionId) {
      // Oturum hareketsizlikten kapandıysa tıklama kaybolmasın: sessiz oturum.
      if (!allowRate(`web-session:${ip}`, 10, 10 * 60_000)) {
        return jsonResponse({ ok: true, throttled: true });
      }
      const created = await rest(env, "/visitor_sessions", {
        method: "POST",
        headers: { prefer: "return=representation", "content-type": "application/json" },
        body: JSON.stringify({
          source: "web",
          visitor_key: visitorKey,
          country,
          city,
          platform: parsed.platform,
          os_name: parsed.osName,
          os_version: parsed.osVersion,
          browser: parsed.browser,
          entry_page: path,
          current_page: path,
          user_agent: ua,
          started_at: nowIso,
          last_seen_at: nowIso,
        }),
      });
      if (created && created.ok) {
        const rows = (await created.json().catch(() => null)) as { id?: string }[] | null;
        sessionId = Array.isArray(rows) && rows.length > 0 ? rows[0]?.id ?? null : null;
      }
    }
    if (sessionId) {
      await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
        method: "PATCH",
        headers: { prefer: "return=minimal", "content-type": "application/json" },
        body: JSON.stringify({ last_seen_at: nowIso, current_page: path }),
      });
      await insertEvents(env, sessionId, null, "web", [
        {
          type: "action",
          name: actionName,
          page: path,
          metadata: sanitizeMetadata(body.meta ?? body.metadata),
        },
      ]);
    }
  } else if (sessionId) {
    await rest(env, `/visitor_sessions?id=eq.${sessionId}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal", "content-type": "application/json" },
      body: JSON.stringify({ last_seen_at: nowIso, current_page: path }),
    });
    const duration =
      typeof body.durationMs === "number" && Number.isFinite(body.durationMs)
        ? Math.max(0, Math.min(Math.round(body.durationMs), 86_400_000))
        : null;
    await insertEvents(env, sessionId, null, "web", [
      { type: "page_leave", name: path, page: path, durationMs: duration },
    ]);
    const visitMs =
      typeof body.visitMs === "number" && Number.isFinite(body.visitMs)
        ? Math.max(0, Math.min(Math.round(body.visitMs), 86_400_000))
        : null;
    // SPA içi sayfa geçişleri bildirimi güncellemez; yalnızca sayfadan/siteden
    // ayrılışta tek giriş mesajının süre satırı sessizce güncellenir.
    if (body.pageChange !== true) {
      await updateWebVisitDuration(env, sessionId, visitMs);
    }
  }

  return jsonResponse({ ok: true });
}

const VISITOR_RETENTION_DAYS = 180;

/** Gizlilik politikasındaki 180 günlük saklama süresini uygular (saatlik cron). */
export async function pruneVisitorActivity(env: TelegramEnv): Promise<void> {
  if (!serviceKey(env)) return;
  const cutoff = new Date(Date.now() - VISITOR_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const encoded = encodeURIComponent(cutoff);
  await rest(env, `/visitor_events?created_at=lt.${encoded}`, { method: "DELETE" });
  await rest(env, `/visitor_sessions?started_at=lt.${encoded}`, { method: "DELETE" });
  await rest(env, `/visitor_daily_firsts?created_at=lt.${encoded}`, { method: "DELETE" });
}
