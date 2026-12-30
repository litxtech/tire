// ---------------------------------------------------------------------------
// SIGO Canlı Yayın — LiveKit token uçları
//
// Üç uç:
//   POST /live/token   -> tek oda girişi (yayıncı veya izleyici)
//   POST /live/tokens  -> keşfet ekranındaki odalar için toplu ön-imala
//   POST /live/close   -> yayıncı odayı kapattığında LiveKit odasını siler
//
// Gizli anahtar yalnızca Worker'dadır. Oda adı ve yayıncılık hakkı veri-
// tabanından okunur; istemcinin gönderdiği odaya değil. Sıradan izleyici
// yayın yapamaz, yalnızca abone olur ve sohbet veri kanalına yazar; ortak
// yayın davetini kabul eden izleyici ise aynı odada ikinci yüz olarak basar
// (hak: public.live_publish_flags).
// ---------------------------------------------------------------------------

import { pairBlockState } from "./security";
import { allowRate } from "./ratelimit";

interface LiveEnv {
  SUPABASE_URL: string;
  /**
   * PostgREST isteklerinde `apikey` başlığı projenin yayın anahtarıdır; kullanıcı
   * JWT'si yalnızca `authorization`da taşınır. Supabase ağ geçidi `apikey`i API
   * anahtarı olarak doğruladığı için erişim anahtarını oraya koymak isteği 401
   * ile düşürür: oda okunamaz, token 404, toplu önbellek 502 döner.
   */
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  /** pairBlockState'in imzası için gerekir; canlı yayın akışı R2'ye dokunmaz. */
  BUCKET: R2Bucket;
  LIVEKIT_URL: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
}

interface LiveUser {
  id: string;
  accessToken: string;
}

interface LiveRoomRow {
  id: string;
  room_name: string;
  host_id: string;
  status: string;
}

const ROOM_PATTERN = /^sigo_live_[0-9a-f]{32}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_TTL_SECONDS = 3600;
const MAX_BATCH_ROOMS = 24;
/** Yayın odasının taşıyabileceği eşzamanlı izleyici üst sınırı. */
const MAX_ROOM_PARTICIPANTS = 400;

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

function livekitAdminToken(env: LiveEnv): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: "six7-server",
      nbf: now - 10,
      exp: now + 300,
      video: { roomAdmin: true, room: "" },
    },
    env.LIVEKIT_API_SECRET
  );
}

function livekitHttpBase(env: LiveEnv): string {
  return env.LIVEKIT_URL.replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/$/, "");
}

async function deleteLiveRoom(env: LiveEnv, room: string): Promise<boolean> {
  if (!ROOM_PATTERN.test(room)) return false;
  try {
    const res = await fetch(`${livekitHttpBase(env)}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${await livekitAdminToken(env)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ room }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Odayı kullanıcı bakış açısıyla doğrular. RLS, `live_rooms` satırını
 * yalnızca yayındaysa veya oda kendine aitse gösterir; kapalı ve yabancı
 * oda burada null döner. Servis anahtarı istemci talebinde kullanılmaz.
 */
async function fetchLiveRoom(
  env: LiveEnv,
  user: LiveUser,
  liveId: string
): Promise<LiveRoomRow | null> {
  if (!UUID_PATTERN.test(liveId)) return null;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/live_rooms` +
        `?select=id,room_name,host_id,status&id=eq.${encodeURIComponent(liveId)}&limit=1`,
      {
        headers: {
          apikey: env.SUPABASE_ANON_KEY,
          authorization: `Bearer ${user.accessToken}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json().catch(() => null)) as LiveRoomRow[] | null;
    const row = rows?.find((r) => r.id === liveId) ?? null;
    if (row && !ROOM_PATTERN.test(row.room_name)) return null;
    return row;
  } catch {
    return null;
  }
}

/**
 * "Bu kullanıcı bu odada kamera basabilir mi?" sorusunun tek kaynağı
 * veritabanıdır: yayıncı kendi odasında, ortak yayın konuğu ise daveti
 * kabul edildiği sürece. Yanıt yalnızca çağıranın kendi hakkını taşır.
 */
async function publishFlagSet(
  env: LiveEnv,
  user: LiveUser,
  liveIds: string[]
): Promise<Set<string>> {
  const allowed = new Set<string>();
  if (!liveIds.length) return allowed;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/live_publish_flags`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${user.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_live_ids: liveIds }),
    });
    if (!res.ok) return allowed;
    const payload = (await res.json().catch(() => null)) as
      | { flags?: Record<string, boolean> }
      | null;
    for (const [id, flag] of Object.entries(payload?.flags ?? {})) {
      if (flag) allowed.add(id);
    }
    return allowed;
  } catch {
    return allowed;
  }
}

async function mayPublish(env: LiveEnv, user: LiveUser, liveId: string): Promise<boolean> {
  return (await publishFlagSet(env, user, [liveId])).has(liveId);
}

async function mintToken(
  env: LiveEnv,
  user: LiveUser,
  room: LiveRoomRow
): Promise<Response> {
  if (room.status !== "live") return json({ error: "live_not_active" }, 409);

  const isHost = room.host_id === user.id;
  if (!isHost && (await pairBlockState(env, user.id, room.host_id)) !== "none") {
    return json({ error: "blocked" }, 403);
  }
  // Ortak yayın: daveti kabul edilen izleyici de aynı odada kamera basar.
  // Hakkı veri tabanı verir (davet hâlâ aktif mi?), istemci değil.
  const canPublish = isHost || (await mayPublish(env, user, room.id));

  const now = Math.floor(Date.now() / 1000);
  const token = await signJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: user.id,
      name: user.id,
      nbf: now - 10,
      // Oturuma bağlı kalıcı kimlik: bağlantı koptuğunda yeniden alınır.
      exp: now + TOKEN_TTL_SECONDS,
      video: {
        roomJoin: true,
        room: room.room_name,
        // Yayıncı ve ortak yayın konuğu kamera/mikrofonu basar; izleyici
        // yalnızca abone olur.
        canPublish,
        canSubscribe: true,
        // Sohbet baloncukları ve hediye yankısı veri kanalından gider.
        canPublishData: true,
      },
      // Oda ilk bağlantıda bu yapıyla kurulur: boşalınca hızlı kapanır,
      // böylece "bitir" dokunuşundan sonra hayalet oda kalmaz.
      roomConfig: isHost
        ? {
            maxParticipants: MAX_ROOM_PARTICIPANTS,
            emptyTimeout: 30,
            departureTimeout: 20,
          }
        : undefined,
    },
    env.LIVEKIT_API_SECRET
  );

  return json({
    token,
    url: env.LIVEKIT_URL,
    identity: user.id,
    room: room.room_name,
    liveId: room.id,
    hostId: room.host_id,
    role: isHost ? "host" : canPublish ? "cohost" : "viewer",
  });
}

export async function handleLiveToken(
  req: Request,
  env: LiveEnv,
  user: LiveUser
): Promise<Response> {
  if (!env.LIVEKIT_API_SECRET || !env.LIVEKIT_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "live_not_configured" }, 503);
  }
  const body = (await req.json().catch(() => null)) as { liveId?: string } | null;
  const liveId = typeof body?.liveId === "string" ? body.liveId : "";
  if (!UUID_PATTERN.test(liveId)) return json({ error: "valid liveId is required" }, 400);

  // Token basit bir HMAC olsa da uç, oda keşfini tekrarlayarak yüklenemez.
  if (!allowRate(`live-token:${user.id}`, 120, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }

  const room = await fetchLiveRoom(env, user, liveId);
  if (!room) return json({ error: "live_not_found" }, 404);
  return await mintToken(env, user, room);
}

/**
 * Keşfet ekranındaki görünen odalar için toplu token. "Tıkla ve hemen izle"
 * gereksiniminin sunucu tarafı ayağı: bağlantı gecikmesi LiveKit'e kalır,
 * token round-trip'i ekran kaydırılırken çoktan tamamlanır.
 */
export async function handleLiveTokens(
  req: Request,
  env: LiveEnv,
  user: LiveUser
): Promise<Response> {
  if (!env.LIVEKIT_API_SECRET || !env.LIVEKIT_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "live_not_configured" }, 503);
  }
  const body = (await req.json().catch(() => null)) as { liveIds?: unknown } | null;
  const requested = Array.isArray(body?.liveIds)
    ? (body!.liveIds as unknown[]).filter(
        (v): v is string => typeof v === "string" && UUID_PATTERN.test(v)
      )
    : [];
  const liveIds = [...new Set(requested)].slice(0, MAX_BATCH_ROOMS);
  if (!liveIds.length) return json({ error: "liveIds is required" }, 400);
  if (!allowRate(`live-tokens:${user.id}`, 30, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }

  const now = Math.floor(Date.now() / 1000);
  const items: Record<string, { token: string; room: string; role: string }> = {};

  // Tek istekte görünen odalar: RLS + blok filtresi veritabanında çalışır.
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/rpc/list_lives`,
    {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${user.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_limit: MAX_BATCH_ROOMS }),
    }
  ).catch(() => null);
  if (!res?.ok) return json({ error: "live_directory_unavailable" }, 502);
  const payload = (await res.json().catch(() => null)) as
    | { items?: Array<{ live_id?: string; room_name?: string; host_id?: string }> }
    | null;
  const visible = new Map<string, { room: string; host: string }>();
  for (const item of payload?.items ?? []) {
    if (
      typeof item.live_id === "string" &&
      typeof item.room_name === "string" &&
      typeof item.host_id === "string" &&
      ROOM_PATTERN.test(item.room_name)
    ) {
      visible.set(item.live_id, { room: item.room_name, host: item.host_id });
    }
  }

  // Kendi yayını list_lives'ta dönmez; yayıncı kendi odasına basabilmeli.
  const own = await fetch(
    `${env.SUPABASE_URL}/rest/v1/live_rooms?select=id,room_name,host_id,status&status=eq.live&host_id=eq.${encodeURIComponent(user.id)}&limit=1`,
    {
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${user.accessToken}`,
      },
    }
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const ownRow = Array.isArray(own) ? (own[0] as LiveRoomRow | undefined) : undefined;
  if (ownRow && ROOM_PATTERN.test(ownRow.room_name)) {
    visible.set(ownRow.id, { room: ownRow.room_name, host: ownRow.host_id });
  }

  const publishers = await publishFlagSet(
    env,
    user,
    liveIds.filter((id) => visible.get(id)?.host !== user.id)
  );

  await Promise.all(
    liveIds.map(async (liveId) => {
      const entry = visible.get(liveId);
      if (!entry) return;
      if (entry.host !== user.id) {
        if ((await pairBlockState(env, user.id, entry.host)) !== "none") return;
      }
      const isHost = entry.host === user.id;
      // Toplu imzada da ortak yayın hakkı tek yoklamayla gelir: keşfet
      // şeridi kaydırılırken her oda için ayrı sorgu açılmaz.
      const canPublish = isHost || publishers.has(liveId);
      const token = await signJwt(
        {
          iss: env.LIVEKIT_API_KEY,
          sub: user.id,
          name: user.id,
          nbf: now - 10,
          exp: now + TOKEN_TTL_SECONDS,
          video: {
            roomJoin: true,
            room: entry.room,
            canPublish,
            canSubscribe: true,
            canPublishData: true,
          },
        },
        env.LIVEKIT_API_SECRET
      );
      items[liveId] = {
        token,
        room: entry.room,
        role: isHost ? "host" : canPublish ? "cohost" : "viewer",
      };
    })
  );

  return json({ url: env.LIVEKIT_URL, identity: user.id, items, server_time: new Date().toISOString() });
}

/**
 * Yayıncı "bitir" dediğinde çağrılır. Yalnızca odanın sahibi, yayın veri-
 * tabanında kapandıysa odayı silebilir; böylece izleyiciler yarım kalmış
 * bir akışta bekemez.
 */
export async function handleLiveClose(
  req: Request,
  env: LiveEnv,
  user: LiveUser
): Promise<Response> {
  if (!env.LIVEKIT_URL || !env.LIVEKIT_API_SECRET) {
    return json({ error: "live_not_configured" }, 503);
  }
  const body = (await req.json().catch(() => null)) as { liveId?: string } | null;
  const liveId = typeof body?.liveId === "string" ? body.liveId : "";
  if (!UUID_PATTERN.test(liveId)) return json({ error: "valid liveId is required" }, 400);
  if (!allowRate(`live-close:${user.id}`, 20, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }

  // Kapanmış oda RLS ile yabancıya görünmez; sahiplik burada açıkça denetlenir.
  const room = await fetchLiveRoom(env, user, liveId);
  if (!room || room.host_id !== user.id) return json({ error: "not_live_host" }, 403);
  if (room.status !== "ended") return json({ error: "live_still_active" }, 409);

  const closed = await deleteLiveRoom(env, room.room_name);
  return json({ ok: true, closed, room: room.room_name });
}
