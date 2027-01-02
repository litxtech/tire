// ---------------------------------------------------------------------------
// SIGO Grup Sesli Sohbet — LiveKit token ucu
//
// Tek uç: POST /rooms/voice-token
//   Gövde: { conversationId: string }
//   Yanıt: { token, url, identity, room }
//
// Grup sohbetinin üstündeki sesli sohbet şeridi "Katıl" dendiğinde buradan
// token alınır. Oda adı `sigo_voice_<conversation_id>` biçimindedir ve
// gizli anahtar yalnızca Worker'da durur.
//
// Yetki: "Bu kullanıcı bu odanın sesli sohbetine katılabilir mi?" sorusunun
// tek kaynağı veritabanıdır (`public.room_voice_can_join`). Kullanıcı JWT'siyle
// çağrılır; oda üyesi olmayan, atılmış/banlı ya da arşivlenmiş odanın token'ı
// kesilmez. Grupta olan herkes katılabilir — ayrı bir "oda açma" yetkisi yok.
// ---------------------------------------------------------------------------

import { allowRate } from "./ratelimit";

interface RoomVoiceEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  LIVEKIT_URL: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
}

interface RoomVoiceUser {
  id: string;
  accessToken: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_TTL_SECONDS = 3600;
/** Aynı anda sesli sohbette olabilecek üst sınır (veritabanı sınırı 40 + pay). */
const MAX_ROOM_PARTICIPANTS = 48;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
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

function voiceRoomName(conversationId: string): string {
  return `sigo_voice_${conversationId.replace(/-/g, "").toLowerCase()}`;
}

/**
 * Oda üyeliği kapısı. Kullanıcının kendi JWT'siyle RPC çağrılır; RPC
 * `auth.uid()` üzerinden çalışır, istemcinin gönderdiği kimliğe güvenilmez.
 * `null` dönerse (ağ/oturum sorunu) güvenli tarafta kalıp token verilmez.
 */
async function canJoinVoice(env: RoomVoiceEnv, user: RoomVoiceUser, conversationId: string): Promise<boolean | null> {
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/room_voice_can_join`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${user.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_conversation_id: conversationId }),
    });
    if (!res.ok) return null;
    const value = (await res.json().catch(() => null)) as unknown;
    return value === true;
  } catch {
    return null;
  }
}

export async function handleRoomVoiceToken(
  req: Request,
  env: RoomVoiceEnv,
  user: RoomVoiceUser
): Promise<Response> {
  if (!env.LIVEKIT_API_SECRET || !env.LIVEKIT_URL || !env.LIVEKIT_API_KEY) {
    return json({ error: "room_voice_not_configured" }, 503);
  }
  const body = (await req.json().catch(() => null)) as { conversationId?: string } | null;
  const conversationId = typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
  if (!UUID_PATTERN.test(conversationId)) {
    return json({ error: "valid conversationId is required" }, 400);
  }

  if (!allowRate(`room-voice-token:${user.id}`, 60, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }

  const allowed = await canJoinVoice(env, user, conversationId);
  if (allowed === null) return json({ error: "room_voice_unavailable" }, 502);
  if (!allowed) return json({ error: "not_a_member" }, 403);

  const room = voiceRoomName(conversationId);
  const now = Math.floor(Date.now() / 1000);
  const token = await signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: user.id,
      name: user.id,
      nbf: now - 10,
      exp: now + TOKEN_TTL_SECONDS,
      video: {
        roomJoin: true,
        room,
        // Sesli sohbet: herkes mikrofonunu basabilir ve diğerlerini dinler.
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
      // Oda ilk bağlantıda bu yapıyla kurulur; son kişi çıkınca hızlı kapanır.
      roomConfig: {
        maxParticipants: MAX_ROOM_PARTICIPANTS,
        emptyTimeout: 30,
        departureTimeout: 15,
      },
    },
    env.LIVEKIT_API_SECRET
  );

  return json({ token, url: env.LIVEKIT_URL, identity: user.id, room });
}
