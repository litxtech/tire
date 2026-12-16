import { allowRate } from "./ratelimit";

export interface TelegramEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

interface TelegramUser {
  id: string;
  accessToken: string;
}

export interface ProfileRow {
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  country_code: string | null;
  created_at: string | null;
}

type TelegramEvent = "login" | "logout" | "signup";

const EVENT_LABELS: Record<TelegramEvent, string> = {
  signup: "Yeni üye",
  login: "Giriş",
  logout: "Çıkış",
};

/** Aynı kullanıcı için aynı olayın art arda iki kez gitmesini engeller. */
const recentEvents = new Map<string, number>();
const DEDUPE_MS = 10_000;

/** Türkiye 2016'dan beri kalıcı UTC+3 kullanıyor; ICU bağımlılığı olmadan biçimlenir. */
export function istanbulTimestamp(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return `${shifted.toISOString().slice(0, 10)} ${shifted.toISOString().slice(11, 19)}`;
}

/** Türkiye takvim günü (YYYY-MM-DD); günlük ilk giriş kaydı için. */
export function istanbulDay(date = new Date()): string {
  return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

export async function fetchProfileRow(env: TelegramEnv, userId: string): Promise<ProfileRow | null> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=username,first_name,last_name,country_code,created_at`,
      { headers: { apikey: key, authorization: `Bearer ${key}` } }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as ProfileRow[];
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  } catch {
    return null;
  }
}

function displayName(profile: ProfileRow | null): string | null {
  if (!profile) return null;
  const full = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
  return full || null;
}

function buildMessage(
  event: TelegramEvent,
  userId: string,
  profile: ProfileRow | null,
  platform: string
): string {
  const lines = [EVENT_LABELS[event]];
  if (profile?.username) {
    const name = displayName(profile);
    lines.push(`Kullanıcı: @${profile.username}${name ? ` (${name})` : ""}`);
  } else {
    lines.push("Kullanıcı: (profil okunamadı)");
  }
  lines.push(`ID: ${userId}`);
  if (profile?.country_code) lines.push(`Ülke: ${profile.country_code}`);
  lines.push(`Zaman: ${istanbulTimestamp()}`);
  if (platform) lines.push(`Platform: ${platform}`);
  return lines.join("\n");
}

export interface TelegramSendResult {
  ok: boolean;
  error?: string;
  messageId?: number;
}

export async function sendTelegramText(
  env: TelegramEnv,
  text: string
): Promise<TelegramSendResult> {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { ok: false, error: "telegram_not_configured" };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    } | null;
    if (res.ok && data?.ok !== false) {
      const messageId =
        typeof data?.result?.message_id === "number" ? data.result.message_id : undefined;
      return { ok: true, messageId };
    }
    return { ok: false, error: data?.description ?? `telegram_http_${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "telegram_unreachable" };
  }
}

/** Gönderilmiş bir Telegram mesajını sessizce günceller (yeni bildirim üretmez). */
export async function editTelegramText(
  env: TelegramEnv,
  messageId: number,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { ok: false, error: "telegram_not_configured" };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        disable_web_page_preview: true,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
    } | null;
    if (res.ok && data?.ok !== false) return { ok: true };
    const error = data?.description ?? `telegram_http_${res.status}`;
    if (/message is not modified/i.test(error)) return { ok: true };
    return { ok: false, error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "telegram_unreachable" };
  }
}

/**
 * Uygulamadaki giriş / çıkış / yeni üye olaylarını Telegram'a bildirir.
 * İstek Supabase oturumuyla doğrulanır; olay adı istemciden gelse de "yeni üye"
 * yalnızca profil gerçekten yeni oluşturulduysa kabul edilir.
 */
export async function handleTelegramNotify(
  req: Request,
  env: TelegramEnv,
  user: TelegramUser
): Promise<Response> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return jsonResponse({ ok: false, error: "telegram_not_configured" }, 503);
  }

  const body = (await req.json().catch(() => null)) as {
    event?: string;
    platform?: string;
  } | null;
  const requested = body?.event;
  if (requested !== "login" && requested !== "logout" && requested !== "signup") {
    return jsonResponse({ error: "invalid_event" }, 400);
  }

  const profile = await fetchProfileRow(env, user.id);

  let event: TelegramEvent = requested;
  if (event === "signup") {
    // Yalnızca son 30 dakikada açılmış profiller yeni üye sayılır; aksi hâlde
    // olay normal girişe düşürülür.
    const createdAt = profile?.created_at ? Date.parse(profile.created_at) : NaN;
    if (!Number.isFinite(createdAt) || Date.now() - createdAt > 30 * 60 * 1000) {
      event = "login";
    }
  }

  // Aynı kullanıcı giriş/çıkış olaylarını döngüye alıp Telegram grubunu
  // dolduramasın: pencere başına toplam olay sayısı sınırlıdır.
  if (!allowRate(`telegram-notify:${user.id}`, 8, 10 * 60_000)) {
    return jsonResponse({ ok: true, throttled: true });
  }

  const dedupeKey = `${user.id}:${event}`;
  const now = Date.now();
  const previous = recentEvents.get(dedupeKey);
  if (previous && now - previous < DEDUPE_MS) {
    return jsonResponse({ ok: true, duplicate: true });
  }
  recentEvents.set(dedupeKey, now);
  if (recentEvents.size > 500) {
    for (const [key, timestamp] of recentEvents) {
      if (now - timestamp > DEDUPE_MS) recentEvents.delete(key);
    }
  }

  const platform = typeof body?.platform === "string" ? body.platform.slice(0, 24) : "";
  const result = await sendTelegramText(env, buildMessage(event, user.id, profile, platform));
  return jsonResponse({ ok: result.ok, event, error: result.error }, result.ok ? 200 : 502);
}

/** Teşhis: bot ayarlarını ve Telegram erişimini kontrol eder. */
export async function handleTelegramStatus(env: TelegramEnv): Promise<Response> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return jsonResponse({ configured: false });
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`);
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: { username?: string };
    } | null;
    return jsonResponse({
      configured: true,
      reachable: data?.ok === true,
      botUsername: data?.result?.username ?? null,
    });
  } catch {
    return jsonResponse({ configured: true, reachable: false });
  }
}
