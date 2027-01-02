// ---------------------------------------------------------------------------
// SIGO Grup Müziği — YouTube keşfet çalma listesi, araması ve ortak çalma durumu
//
// Uçlar (hepsi Supabase JWT'si ister):
//   GET  /rooms/music/state?conversationId=<uuid>[&fresh=1]
//   GET  /rooms/music/playlist?conversationId=<uuid>
//   POST /rooms/music/search   { conversationId, query }
//   POST /rooms/music/control  { conversationId, action, ... }
//
// Durum veritabanına değil özel R2'ye (`private/_system/room-music/<id>.json`)
// yazılır; böylece canlı migration gerekmez. Odaya katılan herkes 3 saniyede
// bir hafif durumu okur (çalma listesi dizisi her yoklamada gönderilmez),
// çalma listesi yalnız revizyonu değişince ayrı uçtan alınır. Sesli odadaki
// istemciler ayrıca LiveKit veri kanalıyla ("sigo.roommusic") anında haberleşir.
//
// Yetki: grup lideri (owner) veya moderatörü (admin) şarkı başlatabilir,
// sıradakine/öncekine geçebilir, duraklatabilir, konum değiştirebilir,
// durdurabilir ve çalma listesini düzenleyebilir. Rol her zaman kullanıcının
// kendi JWT'siyle `group_info` RPC'sinden okunur; istemcinin gönderdiği role
// güvenilmez. Okuma için rol 30 sn önbelleğe alınır, yazma taze rol ister.
//
// Trafik/ kota: Varsayılan "Keşfet" listesi YouTube'dan önceden alınır ve
// R2'de 24 saat önbelleğe yazılır (Türkiye popüler, LVBEL C5, Kejoo Beats,
// Kolombiya, Venezuela, Nijerya, Filipinler). Aynı aramalar da R2'de
// önbelleğe alınır; böylece her açılışta YouTube kotası harcanmaz.
// ---------------------------------------------------------------------------

import { allowRate } from "./ratelimit";

interface RoomMusicEnv {
  BUCKET: R2Bucket;
  ARCHIVE?: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  YOUTUBE_API_KEY?: string;
  GOOGLE_API_KEY?: string;
}

interface RoomMusicUser {
  id: string;
  accessToken: string;
}

export interface RoomMusicTrack {
  video_id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration_seconds: number | null;
}

interface StoredRoomMusicState {
  conversation_id: string;
  video_id: string | null;
  title: string;
  author: string;
  thumbnail: string;
  duration_seconds: number | null;
  is_playing: boolean;
  position_ms: number;
  playing_since: number | null;
  updated_at: number;
  updated_by: string | null;
  revision: number;
  playlist: RoomMusicTrack[];
  current_index: number;
  playlist_revision: number;
  /** Liste bitince başa sarmaz: son parça bitince müzik kendiliğinden kapanır. */
  repeat: boolean;
  /** Lider "Herkese aç" dedikçe artar; istemciler artışı görünce musikiyi açar. */
  listeners_revision: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MUSIC_PREFIX = "private/_system/room-music/";
const ROLE_CACHE_TTL_MS = 30_000;
const STATE_CACHE_TTL_MS = 1_200;
const MAX_TRACK_MS = 12 * 60 * 60 * 1000;
const MAX_PLAYLIST = 120;
const SOURCE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CURATED_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const roleCache = new Map<string, { role: string | null; expiresAt: number }>();
const stateCache = new Map<string, { state: StoredRoomMusicState | null; expiresAt: number }>();

type CuratedSource =
  | {
      key: string;
      kind: "chart";
      region: string;
      countryName: string;
      limit: number;
    }
  | { key: string; kind: "search"; query: string; limit: number };

// "Keşfet" listesi: en sevilen kopma parçaları + istenen sanatçı ve ülkeler.
const CURATED_SOURCES: CuratedSource[] = [
  { key: "tr-trending", kind: "chart", region: "TR", countryName: "Türkiye", limit: 12 },
  { key: "lvbel-c5", kind: "search", query: "LVBEL C5", limit: 12 },
  { key: "kejoo-beats", kind: "search", query: "Kejoo Beats", limit: 10 },
  { key: "colombia", kind: "chart", region: "CO", countryName: "Kolombiya", limit: 10 },
  { key: "venezuela", kind: "chart", region: "VE", countryName: "Venezuela", limit: 10 },
  { key: "nigeria", kind: "chart", region: "NG", countryName: "Nijerya", limit: 10 },
  { key: "philippines", kind: "chart", region: "PH", countryName: "Filipinler", limit: 10 },
];

const CURATED_CACHE_KEY = `${MUSIC_PREFIX}cache/curated-v1.json`;
const SEARCH_CACHE_PREFIX = `${MUSIC_PREFIX}cache/search-v3-`;
const SEARCH_LIMIT = 20;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function musicBucket(env: RoomMusicEnv): R2Bucket {
  return env.ARCHIVE ?? env.BUCKET;
}

function musicKey(conversationId: string): string {
  return `${MUSIC_PREFIX}${conversationId.toLowerCase()}.json`;
}

function emptyState(conversationId: string): StoredRoomMusicState {
  return {
    conversation_id: conversationId,
    video_id: null,
    title: "",
    author: "",
    thumbnail: "",
    duration_seconds: null,
    is_playing: false,
    position_ms: 0,
    playing_since: null,
    updated_at: 0,
    updated_by: null,
    revision: 0,
    playlist: [],
    current_index: -1,
    playlist_revision: 0,
    repeat: false,
    listeners_revision: 0,
  };
}

function normalizeTrack(raw: unknown): RoomMusicTrack | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const videoId =
    typeof row.video_id === "string" && VIDEO_ID_PATTERN.test(row.video_id)
      ? row.video_id
      : "";
  if (!videoId) return null;
  const title =
    typeof row.title === "string" && row.title.trim()
      ? row.title.trim().slice(0, 200)
      : "YouTube videosu";
  const author = typeof row.author === "string" ? row.author.trim().slice(0, 160) : "";
  const durationRaw = Number(row.duration_seconds);
  return {
    video_id: videoId,
    title,
    author,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    duration_seconds:
      Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.min(Math.round(MAX_TRACK_MS / 1000), Math.round(durationRaw))
        : null,
  };
}

function normalizeState(raw: unknown, conversationId: string): StoredRoomMusicState {
  const base = emptyState(conversationId);
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Record<string, unknown>;
  const videoId =
    typeof row.video_id === "string" && VIDEO_ID_PATTERN.test(row.video_id) ? row.video_id : null;
  const isPlaying = row.is_playing === true && videoId !== null;
  const positionRaw = Number(row.position_ms);
  const position = Number.isFinite(positionRaw)
    ? Math.min(MAX_TRACK_MS, Math.max(0, Math.round(positionRaw)))
    : 0;
  const sinceRaw = Number(row.playing_since);
  const playingSince = isPlaying && Number.isFinite(sinceRaw) && sinceRaw > 0 ? sinceRaw : null;
  const updatedRaw = Number(row.updated_at);
  const revisionRaw = Number(row.revision);
  const repeat = row.repeat === true;
  const listenersRevisionRaw = Number(row.listeners_revision);
  const listenersRevision =
    Number.isFinite(listenersRevisionRaw) && listenersRevisionRaw > 0
      ? Math.round(listenersRevisionRaw)
      : 0;

  const playlist: RoomMusicTrack[] = [];
  const seen = new Set<string>();
  if (Array.isArray(row.playlist)) {
    for (const item of row.playlist) {
      const track = normalizeTrack(item);
      if (!track || seen.has(track.video_id)) continue;
      seen.add(track.video_id);
      playlist.push(track);
      if (playlist.length >= MAX_PLAYLIST) break;
    }
  }

  const currentTitle = videoId && typeof row.title === "string" ? row.title.slice(0, 200) : "";
  const currentAuthor = videoId && typeof row.author === "string" ? row.author.slice(0, 160) : "";
  const durationRaw = Number(row.duration_seconds);
  const currentDuration =
    videoId && Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.min(Math.round(MAX_TRACK_MS / 1000), Math.round(durationRaw))
      : null;

  // Eski tek parça kayıtlarını çalma listesine dönüştür.
  if (!playlist.length && videoId) {
    const legacy = normalizeTrack({
      video_id: videoId,
      title: currentTitle,
      author: currentAuthor,
      duration_seconds: currentDuration,
    });
    if (legacy) playlist.push(legacy);
  }

  let currentIndex = -1;
  if (videoId) {
    const found = playlist.findIndex((track) => track.video_id === videoId);
    if (found >= 0) {
      currentIndex = found;
    } else if (playlist.length) {
      const rawIndex = Number(row.current_index);
      currentIndex =
        Number.isFinite(rawIndex) && rawIndex >= 0 && rawIndex < playlist.length
          ? Math.round(rawIndex)
          : 0;
      const fallbackTrack = playlist[currentIndex];
      return {
        conversation_id: conversationId,
        video_id: fallbackTrack.video_id,
        title: fallbackTrack.title,
        author: fallbackTrack.author,
        thumbnail: fallbackTrack.thumbnail,
        duration_seconds: fallbackTrack.duration_seconds,
        is_playing: isPlaying,
        position_ms: position,
        playing_since: playingSince,
        updated_at: Number.isFinite(updatedRaw) && updatedRaw > 0 ? updatedRaw : 0,
        updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
        revision: Number.isFinite(revisionRaw) && revisionRaw > 0 ? Math.round(revisionRaw) : 0,
        playlist,
        current_index: currentIndex,
        playlist_revision:
          Number.isFinite(Number(row.playlist_revision)) && Number(row.playlist_revision) > 0
            ? Math.round(Number(row.playlist_revision))
            : 1,
        repeat,
        listeners_revision: listenersRevision,
      };
    }
  }

  const playlistRevisionRaw = Number(row.playlist_revision);
  const playlistRevision =
    Number.isFinite(playlistRevisionRaw) && playlistRevisionRaw > 0
      ? Math.round(playlistRevisionRaw)
      : playlist.length > 0
        ? 1
        : 0;

  return {
    conversation_id: conversationId,
    video_id: videoId,
    title: videoId ? currentTitle : "",
    author: videoId ? currentAuthor : "",
    thumbnail: videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : "",
    duration_seconds: videoId ? currentDuration : null,
    is_playing: isPlaying,
    position_ms: position,
    playing_since: playingSince,
    updated_at: Number.isFinite(updatedRaw) && updatedRaw > 0 ? updatedRaw : 0,
    updated_by: typeof row.updated_by === "string" ? row.updated_by : null,
    revision: Number.isFinite(revisionRaw) && revisionRaw > 0 ? Math.round(revisionRaw) : 0,
    playlist,
    current_index: currentIndex,
    playlist_revision: playlistRevision,
    repeat,
    listeners_revision: listenersRevision,
  };
}

function effectivePosition(state: StoredRoomMusicState, now: number): number {
  if (!state.is_playing || !state.playing_since) return state.position_ms;
  return Math.min(MAX_TRACK_MS, state.position_ms + Math.max(0, now - state.playing_since));
}

function publicState(state: StoredRoomMusicState, now: number, role: string | null) {
  return {
    conversation_id: state.conversation_id,
    video_id: state.video_id,
    title: state.title,
    author: state.author,
    thumbnail: state.thumbnail,
    duration_seconds: state.duration_seconds,
    is_playing: state.is_playing,
    position_ms: state.position_ms,
    playing_since: state.playing_since,
    current_position_ms: effectivePosition(state, now),
    updated_at: state.updated_at > 0 ? new Date(state.updated_at).toISOString() : null,
    updated_by: state.updated_by,
    revision: state.revision,
    playlist_count: state.playlist.length,
    playlist_revision: state.playlist_revision,
    current_index: state.current_index,
    repeat: state.repeat === true,
    listeners_revision: state.listeners_revision,
    server_now: now,
    role,
    can_control: role === "owner" || role === "admin",
  };
}

async function readState(
  env: RoomMusicEnv,
  conversationId: string,
  fresh = false
): Promise<StoredRoomMusicState | null> {
  const now = Date.now();
  const cached = stateCache.get(conversationId);
  if (!fresh && cached && cached.expiresAt > now) return cached.state;
  try {
    const object = await musicBucket(env).get(musicKey(conversationId));
    const state = object
      ? normalizeState(await object.json().catch(() => null), conversationId)
      : null;
    stateCache.set(conversationId, { state, expiresAt: now + STATE_CACHE_TTL_MS });
    if (stateCache.size > 500) {
      for (const [key, value] of stateCache) {
        if (value.expiresAt <= now) stateCache.delete(key);
      }
    }
    return state;
  } catch {
    return null;
  }
}

async function writeState(env: RoomMusicEnv, state: StoredRoomMusicState): Promise<boolean> {
  try {
    await musicBucket(env).put(musicKey(state.conversation_id), JSON.stringify(state), {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
    stateCache.set(state.conversation_id, { state, expiresAt: Date.now() + STATE_CACHE_TTL_MS });
    return true;
  } catch {
    return false;
  }
}

async function readJsonCache<T>(
  env: RoomMusicEnv,
  key: string
): Promise<{ fresh: T | null; stale: T | null }> {
  try {
    const object = await musicBucket(env).get(key);
    if (!object) return { fresh: null, stale: null };
    const raw = (await object.json().catch(() => null)) as
      | { expires_at?: unknown; data?: unknown }
      | null;
    if (!raw || typeof raw !== "object" || !("data" in raw)) return { fresh: null, stale: null };
    const data = (raw.data ?? null) as T | null;
    const expiresAt = Number(raw.expires_at);
    const fresh = Number.isFinite(expiresAt) && expiresAt > Date.now() ? data : null;
    return { fresh, stale: data };
  } catch {
    return { fresh: null, stale: null };
  }
}

async function writeJsonCache<T>(
  env: RoomMusicEnv,
  key: string,
  data: T,
  ttlMs: number
): Promise<void> {
  try {
    await musicBucket(env).put(
      key,
      JSON.stringify({ expires_at: Date.now() + ttlMs, data }),
      { httpMetadata: { contentType: "application/json; charset=utf-8" } }
    );
  } catch {
    // Önbellek yazılamazsa istek yine de sonuç dönebilir.
  }
}

async function fetchGroupRole(
  env: RoomMusicEnv,
  user: RoomMusicUser,
  conversationId: string,
  allowCache: boolean
): Promise<{ ok: boolean; role: string | null }> {
  const cacheKey = `${user.id}:${conversationId}`;
  const now = Date.now();
  if (allowCache) {
    const cached = roleCache.get(cacheKey);
    if (cached && cached.expiresAt > now) return { ok: true, role: cached.role };
  }
  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/group_info`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${user.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_conversation_id: conversationId }),
    });
  } catch {
    return { ok: false, role: null };
  }
  if (!res.ok) {
    // 4xx (üye değil / oturum yok) kesin "üye değil" cevabıdır; 5xx sunucu sorunudur.
    if (res.status >= 400 && res.status < 500) {
      roleCache.set(cacheKey, { role: null, expiresAt: now + 5_000 });
      return { ok: true, role: null };
    }
    return { ok: false, role: null };
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return { ok: false, role: null };
  const room =
    data.room && typeof data.room === "object" && !Array.isArray(data.room)
      ? (data.room as Record<string, unknown>)
      : data;
  const rawRole =
    typeof room.role === "string"
      ? room.role
      : typeof room.my_role === "string"
        ? room.my_role
        : null;
  // Banlı veya odadan ayrılmış üyenin eski rolü geçerli sayılmaz.
  const inactive = room.banned === true || room.left === true || room.banned === 1 || room.left === 1;
  const role = !inactive && rawRole && rawRole.length <= 20 ? rawRole : null;
  roleCache.set(cacheKey, { role, expiresAt: now + ROLE_CACHE_TTL_MS });
  if (roleCache.size > 2000) {
    for (const [key, value] of roleCache) if (value.expiresAt <= now) roleCache.delete(key);
  }
  return { ok: true, role };
}

function parseBody(req: Request): Promise<Record<string, unknown> | null> {
  return req
    .json()
    .then((value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null
    )
    .catch(() => null);
}

/* ------------------------------------------------------------------ */
/* YouTube araması ve önceden alınan keşfet listesi                    */
/* ------------------------------------------------------------------ */

function youtubeApiKey(env: RoomMusicEnv): string {
  return (env.YOUTUBE_API_KEY ?? env.GOOGLE_API_KEY ?? "").trim();
}

function parseIsoDuration(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const total = Math.round(hours * 3600 + minutes * 60 + seconds);
  return Number.isFinite(total) && total > 0 ? total : null;
}

function parseClockDuration(value: string): number | null {
  const parts = value
    .trim()
    .split(":")
    .map((part) => Number(part));
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part) || part < 0)) {
    return null;
  }
  let total = 0;
  for (const part of parts) total = total * 60 + part;
  return total > 0 ? Math.round(total) : null;
}

function trackFromVideo(
  videoId: string,
  title: unknown,
  author: unknown,
  durationSeconds: number | null
): RoomMusicTrack | null {
  if (!VIDEO_ID_PATTERN.test(videoId)) return null;
  const cleanTitle =
    typeof title === "string" && title.trim()
      ? title.trim().slice(0, 180)
      : "YouTube videosu";
  const cleanAuthor = typeof author === "string" ? author.trim().slice(0, 120) : "";
  return {
    video_id: videoId,
    title: cleanTitle,
    author: cleanAuthor,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    duration_seconds: durationSeconds,
  };
}

async function searchWithYoutubeApi(
  apiKey: string,
  query: string,
  maxResults = SEARCH_LIMIT
): Promise<RoomMusicTrack[]> {
  const limit = Math.max(1, Math.min(25, maxResults));
  const runSearch = async (categoryId: string | null): Promise<RoomMusicTrack[]> => {
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("videoEmbeddable", "true");
    searchUrl.searchParams.set("order", "relevance");
    if (categoryId) searchUrl.searchParams.set("videoCategoryId", categoryId);
    searchUrl.searchParams.set("maxResults", String(limit));
    searchUrl.searchParams.set("q", query);
    searchUrl.searchParams.set("key", apiKey);

    const res = await fetch(searchUrl.toString(), {
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`youtube_search_${res.status}`);
    const data = (await res.json().catch(() => null)) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
        };
      }>;
    } | null;
    const items = Array.isArray(data?.items) ? data.items : [];
    const ids: string[] = [];
    const base = new Map<string, RoomMusicTrack>();
    for (const item of items) {
      const videoId = typeof item.id?.videoId === "string" ? item.id.videoId : "";
      const track = trackFromVideo(videoId, item.snippet?.title, item.snippet?.channelTitle, null);
      if (track && !base.has(track.video_id)) {
        base.set(track.video_id, track);
        ids.push(track.video_id);
      }
    }
    if (!ids.length) return [];

    // Süre ve gömülebilirlik için tek ek videos çağrısı (kotayı düşük tutar).
    try {
      const detailUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      detailUrl.searchParams.set("part", "contentDetails,status");
      detailUrl.searchParams.set("id", ids.join(","));
      detailUrl.searchParams.set("key", apiKey);
      const detailRes = await fetch(detailUrl.toString(), {
        signal: AbortSignal.timeout(8_000),
      });
      if (detailRes.ok) {
        const detailData = (await detailRes.json().catch(() => null)) as {
          items?: Array<{
            id?: string;
            contentDetails?: { duration?: string };
            status?: { embeddable?: boolean; privacyStatus?: string };
          }>;
        } | null;
        for (const item of detailData?.items ?? []) {
          const videoId = typeof item.id === "string" ? item.id : "";
          const track = base.get(videoId);
          if (!track) continue;
          if (item.status?.embeddable === false || item.status?.privacyStatus === "private") {
            base.delete(videoId);
            continue;
          }
          base.set(videoId, {
            ...track,
            duration_seconds: parseIsoDuration(item.contentDetails?.duration),
          });
        }
      }
    } catch {
      // Ayrıntı çağrısı başarısız olursa temel sonuçlar yine döner.
    }
    return ids.map((id) => base.get(id)).filter((track): track is RoomMusicTrack => Boolean(track));
  };

  // Önce Müzik kategorisiyle ara; sonuç gelmezse kategori filtresini kaldır.
  let tracks = await runSearch("10");
  if (!tracks.length) tracks = await runSearch(null);
  return tracks.slice(0, limit);
}

async function fetchChartWithYoutubeApi(
  apiKey: string,
  regionCode: string,
  maxResults: number
): Promise<RoomMusicTrack[]> {
  const chartUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  chartUrl.searchParams.set("part", "snippet,contentDetails,status");
  chartUrl.searchParams.set("chart", "mostPopular");
  chartUrl.searchParams.set("regionCode", regionCode);
  chartUrl.searchParams.set("videoCategoryId", "10");
  chartUrl.searchParams.set("maxResults", String(Math.max(1, Math.min(50, maxResults))));
  chartUrl.searchParams.set("key", apiKey);
  const res = await fetch(chartUrl.toString(), { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`youtube_chart_${res.status}`);
  const data = (await res.json().catch(() => null)) as {
    items?: Array<{
      id?: string;
      snippet?: { title?: string; channelTitle?: string };
      contentDetails?: { duration?: string };
      status?: { embeddable?: boolean; privacyStatus?: string };
    }>;
  } | null;
  const tracks: RoomMusicTrack[] = [];
  const seen = new Set<string>();
  for (const item of data?.items ?? []) {
    if (item.status?.embeddable === false || item.status?.privacyStatus === "private") continue;
    const videoId = typeof item.id === "string" ? item.id : "";
    const track = trackFromVideo(
      videoId,
      item.snippet?.title,
      item.snippet?.channelTitle,
      parseIsoDuration(item.contentDetails?.duration)
    );
    if (!track || seen.has(track.video_id)) continue;
    seen.add(track.video_id);
    tracks.push(track);
    if (tracks.length >= maxResults) break;
  }
  return tracks;
}

function collectVideoRenderers(
  node: unknown,
  out: Array<Record<string, unknown>>,
  limit: number
): void {
  if (!node || out.length >= limit) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= limit) return;
      collectVideoRenderers(item, out, limit);
    }
    return;
  }
  if (typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  const renderer = obj.videoRenderer;
  if (renderer && typeof renderer === "object" && !Array.isArray(renderer)) {
    out.push(renderer as Record<string, unknown>);
    if (out.length >= limit) return;
  }
  for (const value of Object.values(obj)) {
    if (out.length >= limit) return;
    if (value && typeof value === "object") collectVideoRenderers(value, out, limit);
  }
}

function runsText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const obj = value as Record<string, unknown>;
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((part) => {
        if (!part || typeof part !== "object") return "";
        const text = (part as Record<string, unknown>).text;
        return typeof text === "string" ? text : "";
      })
      .join("");
  }
  return "";
}

const SEARCH_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function collectSearchTracks(data: unknown, limit: number): RoomMusicTrack[] {
  const renderers: Array<Record<string, unknown>> = [];
  collectVideoRenderers(data, renderers, Math.max(24, limit * 2));
  const tracks: RoomMusicTrack[] = [];
  const seen = new Set<string>();
  for (const renderer of renderers) {
    const videoId = typeof renderer.videoId === "string" ? renderer.videoId : "";
    if (!videoId || seen.has(videoId)) continue;
    const title = runsText(renderer.title);
    const author = runsText(renderer.ownerText) || runsText(renderer.longBylineText);
    const lengthText = runsText(renderer.lengthText);
    const track = trackFromVideo(
      videoId,
      title,
      author,
      lengthText ? parseClockDuration(lengthText) : null
    );
    if (!track) continue;
    seen.add(videoId);
    tracks.push(track);
    if (tracks.length >= limit) break;
  }
  return tracks;
}

function extractYtInitialData(html: string): unknown {
  const marker = "ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const jsonStart = start + marker.length;
  const tail = html.slice(jsonStart, jsonStart + 4_000_000);
  const close = /;\s*<\/script>/.exec(tail);
  if (!close || close.index <= 0) return null;
  try {
    return JSON.parse(tail.slice(0, close.index));
  } catch {
    return null;
  }
}

/** Innertube arama uç noktası: her ortamdan açılır, ancak Worker IP'lerinde
 * YouTube 403 "Sorry..." sayfası dönebiliyor (2027-01 gözlemi). */
async function searchKeylessInnertube(query: string, limit: number): Promise<RoomMusicTrack[]> {
  const res = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": SEARCH_UA,
      "accept-language": "tr-TR,tr;q=0.9",
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: "WEB",
          clientVersion: "2.20250101.00.00",
          hl: "tr",
          gl: "TR",
        },
      },
      query,
      // Yalnız video sonuçları (kanal/oynatma listesi dışı) ve daha geniş havuz.
      params: "EgIQAQ%3D%3D",
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`youtube_fallback_${res.status}`);
  const data = (await res.json().catch(() => null)) as unknown;
  return collectSearchTracks(data, limit);
}

/** YouTube'un normal sonuç sayfası (ytInitialData gömülü). Worker'dan
 * doğrulandı: 200 döner ve video sonuçlarını içerir. */
async function searchKeylessHtml(query: string, limit: number): Promise<RoomMusicTrack[]> {
  const url =
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}` +
    `&hl=tr&gl=TR`;
  const res = await fetch(url, {
    headers: { "user-agent": SEARCH_UA, "accept-language": "tr-TR,tr;q=0.9" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`youtube_html_${res.status}`);
  const html = await res.text();
  return collectSearchTracks(extractYtInitialData(html), limit);
}

async function searchKeyless(query: string, limit = SEARCH_LIMIT): Promise<RoomMusicTrack[]> {
  let innertubeError: unknown = null;
  try {
    const tracks = await searchKeylessInnertube(query, limit);
    if (tracks.length > 0) return tracks;
  } catch (error) {
    innertubeError = error;
  }
  try {
    return await searchKeylessHtml(query, limit);
  } catch (error) {
    throw innertubeError ?? error;
  }
}

async function searchYouTube(env: RoomMusicEnv, query: string): Promise<{
  tracks: RoomMusicTrack[];
  source: "youtube_api" | "fallback";
}> {
  const normalized = query.trim().replace(/\s+/g, " ").toLowerCase();
  const cacheKey = `${SEARCH_CACHE_PREFIX}${encodeURIComponent(normalized).slice(0, 120)}.json`;
  const cached = await readJsonCache<{
    tracks: RoomMusicTrack[];
    source: "youtube_api" | "fallback";
  }>(env, cacheKey);
  if (cached.fresh && Array.isArray(cached.fresh.tracks)) return cached.fresh;

  const key = youtubeApiKey(env);
  let result: { tracks: RoomMusicTrack[]; source: "youtube_api" | "fallback" };
  try {
    if (key) {
      let tracks: RoomMusicTrack[] = [];
      try {
        tracks = await searchWithYoutubeApi(key, query, SEARCH_LIMIT);
      } catch {
        tracks = [];
      }
      if (tracks.length > 0) {
        result = { tracks, source: "youtube_api" };
      } else {
        // API boş döndü (ör. tüm sonuçlar gömülemeyen/özel video) ise
        // kullanıcıyı boş ekranla bırakmadan anahtarsız aramaya düş.
        const fallbackTracks = await searchKeyless(query, SEARCH_LIMIT);
        result = {
          tracks: fallbackTracks,
          source: fallbackTracks.length > 0 ? "fallback" : "youtube_api",
        };
      }
    } else {
      const tracks = await searchKeyless(query, SEARCH_LIMIT);
      result = { tracks, source: "fallback" };
    }
  } catch (error) {
    if (cached.stale && Array.isArray(cached.stale.tracks)) return cached.stale;
    throw error;
  }
  await writeJsonCache(env, cacheKey, result, SEARCH_CACHE_TTL_MS);
  return result;
}

async function getCuratedSourceTracks(
  env: RoomMusicEnv,
  source: CuratedSource
): Promise<RoomMusicTrack[]> {
  const cacheKey = `${MUSIC_PREFIX}cache/source-${source.key}.json`;
  const cached = await readJsonCache<RoomMusicTrack[]>(env, cacheKey);
  if (cached.fresh && Array.isArray(cached.fresh)) return cached.fresh.filter(Boolean);
  try {
    let tracks: RoomMusicTrack[] = [];
    const apiKey = youtubeApiKey(env);
    if (apiKey) {
      try {
        if (source.kind === "chart") {
          tracks = await fetchChartWithYoutubeApi(apiKey, source.region, source.limit);
        } else {
          tracks = await searchWithYoutubeApi(apiKey, source.query, source.limit);
        }
      } catch {
        tracks = [];
      }
    }
    if (!tracks.length) {
      const fallbackQuery =
        source.kind === "search"
          ? source.query
          : `${source.countryName} popular music hits`;
      tracks = (await searchKeyless(fallbackQuery)).slice(0, source.limit);
    }
    if (tracks.length) {
      await writeJsonCache(env, cacheKey, tracks, SOURCE_CACHE_TTL_MS);
      return tracks;
    }
    return cached.stale && Array.isArray(cached.stale) ? cached.stale.filter(Boolean) : [];
  } catch {
    return cached.stale && Array.isArray(cached.stale) ? cached.stale.filter(Boolean) : [];
  }
}

function mergeCuratedTracks(sources: RoomMusicTrack[][]): RoomMusicTrack[] {
  const merged: RoomMusicTrack[] = [];
  const seen = new Set<string>();
  let cursor = 0;
  while (merged.length < 60) {
    let addedAny = false;
    for (const list of sources) {
      const track = list[cursor];
      if (!track) continue;
      addedAny = true;
      if (seen.has(track.video_id)) continue;
      const normalized = normalizeTrack(track);
      if (!normalized) continue;
      seen.add(normalized.video_id);
      merged.push(normalized);
      if (merged.length >= 60) break;
    }
    if (!addedAny) break;
    cursor += 1;
  }
  return merged;
}

async function getCuratedPlaylist(env: RoomMusicEnv): Promise<RoomMusicTrack[]> {
  const cached = await readJsonCache<RoomMusicTrack[]>(env, CURATED_CACHE_KEY);
  if (cached.fresh && Array.isArray(cached.fresh) && cached.fresh.length > 0) {
    return cached.fresh;
  }
  const lists = await Promise.all(
    CURATED_SOURCES.map((source) => getCuratedSourceTracks(env, source))
  );
  const merged = mergeCuratedTracks(lists);
  if (merged.length > 0) {
    await writeJsonCache(env, CURATED_CACHE_KEY, merged, CURATED_CACHE_TTL_MS);
    return merged;
  }
  if (cached.stale && Array.isArray(cached.stale)) return cached.stale;
  return [];
}

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function applyTrackToState(
  base: StoredRoomMusicState,
  track: RoomMusicTrack,
  index: number,
  now: number,
  playing: boolean,
  playingSince: number | null,
  positionMs: number,
  revision: number
): StoredRoomMusicState {
  return {
    ...base,
    video_id: track.video_id,
    title: track.title,
    author: track.author,
    thumbnail: track.thumbnail,
    duration_seconds: track.duration_seconds,
    is_playing: playing,
    position_ms: positionMs,
    playing_since: playing ? playingSince : null,
    current_index: index,
    revision,
    updated_at: now,
  };
}

function clearCurrentTrack(
  base: StoredRoomMusicState,
  now: number,
  revision: number
): StoredRoomMusicState {
  return {
    ...base,
    video_id: null,
    title: "",
    author: "",
    thumbnail: "",
    duration_seconds: null,
    is_playing: false,
    position_ms: 0,
    playing_since: null,
    current_index: -1,
    revision,
    updated_at: now,
  };
}

/**
 * Parça süresi dolduysa çalma listesindeki sıradaki parçaya geçer.
 * Süre bilgisi bilinen parçalarda lider çevrimdışı olsa bile liste devam eder;
 * geçiş zamanı (`playing_since = eski bitiş`) korunduğu için geç girenler de
 * doğru saniyeden başlar.
 */
async function autoAdvanceIfNeeded(
  env: RoomMusicEnv,
  state: StoredRoomMusicState
): Promise<StoredRoomMusicState> {
  if (
    !state.is_playing ||
    !state.playing_since ||
    !state.duration_seconds ||
    state.playlist.length === 0
  ) {
    return state;
  }
  let next = state;
  let changed = false;
  let safety = 0;
  while (
    next.is_playing &&
    next.playing_since &&
    next.duration_seconds &&
    next.playlist.length > 0 &&
    Date.now() >= next.playing_since + next.duration_seconds * 1000 + 300 &&
    safety < next.playlist.length + 2
  ) {
    const endAt = next.playing_since + next.duration_seconds * 1000;
    const length = next.playlist.length;
    const rawNextIndex = next.current_index >= 0 ? next.current_index + 1 : 0;
    if (rawNextIndex >= length && next.repeat !== true) {
      // Tekrar kapalıyken liste bitti: müzik kendiliğinden kapanır (çalma
      // listesi korunur, yalnız çalan parça temizlenir).
      next = clearCurrentTrack(next, Date.now(), next.revision + 1);
      changed = true;
      break;
    }
    const nextIndex = rawNextIndex % length;
    const track = next.playlist[nextIndex];
    if (!track) break;
    next = applyTrackToState(
      next,
      track,
      nextIndex,
      Date.now(),
      true,
      endAt,
      0,
      next.revision + 1
    );
    changed = true;
    safety += 1;
    if (!track.duration_seconds) break;
  }
  if (changed) await writeState(env, next);
  return next;
}

/* ------------------------------------------------------------------ */
/* Uç noktalar                                                         */
/* ------------------------------------------------------------------ */

export async function handleRoomMusicState(
  req: Request,
  env: RoomMusicEnv,
  user: RoomMusicUser,
  url: URL
): Promise<Response> {
  const conversationId = (url.searchParams.get("conversationId") ?? "").trim();
  if (!UUID_PATTERN.test(conversationId)) {
    return json({ error: "valid conversationId is required" }, 400);
  }
  if (!allowRate(`room-music-state:${user.id}`, 180, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }
  const access = await fetchGroupRole(env, user, conversationId, true);
  if (!access.ok) return json({ error: "music_unavailable" }, 502);
  if (!access.role) return json({ error: "not_a_member" }, 403);

  const fresh = url.searchParams.get("fresh") === "1";
  let stored = (await readState(env, conversationId, fresh)) ?? emptyState(conversationId);
  stored = await autoAdvanceIfNeeded(env, stored);
  return json({
    state: publicState(stored, Date.now(), access.role),
    youtube_api_connected: Boolean(youtubeApiKey(env)),
  });
}

export async function handleRoomMusicPlaylist(
  req: Request,
  env: RoomMusicEnv,
  user: RoomMusicUser,
  url: URL
): Promise<Response> {
  const conversationId = (url.searchParams.get("conversationId") ?? "").trim();
  if (!UUID_PATTERN.test(conversationId)) {
    return json({ error: "valid conversationId is required" }, 400);
  }
  if (!allowRate(`room-music-playlist:${user.id}`, 120, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }
  const access = await fetchGroupRole(env, user, conversationId, false);
  if (!access.ok) return json({ error: "music_unavailable" }, 502);
  if (!access.role) return json({ error: "not_a_member" }, 403);
  if (access.role !== "owner" && access.role !== "admin") {
    return json({ error: "music_forbidden" }, 403);
  }

  const now = Date.now();
  let stored = (await readState(env, conversationId, true)) ?? emptyState(conversationId);
  stored = await autoAdvanceIfNeeded(env, stored);

  // Boş çalma listesini lider/moderatör ilk açtığında önceden alınmış
  // "Keşfet" listesi odaya yazılır (YouTube kotası önbellekten okunur).
  if (stored.playlist.length === 0 && (access.role === "owner" || access.role === "admin")) {
    let curated: RoomMusicTrack[] = [];
    try {
      curated = await getCuratedPlaylist(env);
    } catch {
      curated = [];
    }
    if (curated.length > 0) {
      stored = {
        ...stored,
        playlist: curated,
        current_index: stored.video_id
          ? curated.findIndex((track) => track.video_id === stored.video_id)
          : -1,
        playlist_revision: stored.playlist_revision + 1,
        revision: stored.revision + 1,
        updated_at: now,
        updated_by: user.id,
      };
      if (stored.current_index < 0) stored.current_index = -1;
      const saved = await writeState(env, stored);
      if (!saved) return json({ error: "music_save_failed" }, 500);
    }
  }

  return json({
    state: publicState(stored, Date.now(), access.role),
    youtube_api_connected: Boolean(youtubeApiKey(env)),
    playlist: stored.playlist,
  });
}

export async function handleRoomMusicSearch(
  req: Request,
  env: RoomMusicEnv,
  user: RoomMusicUser
): Promise<Response> {
  const body = await parseBody(req);
  const conversationId =
    typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
  const query = typeof body?.query === "string" ? body.query.trim().slice(0, 80) : "";
  if (!UUID_PATTERN.test(conversationId)) {
    return json({ error: "valid conversationId is required" }, 400);
  }
  if (query.length < 2) {
    return json({ error: "query_too_short" }, 400);
  }
  if (!allowRate(`room-music-search:${user.id}`, 30, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }
  const access = await fetchGroupRole(env, user, conversationId, false);
  if (!access.ok) return json({ error: "music_unavailable" }, 502);
  if (!access.role) return json({ error: "not_a_member" }, 403);
  if (access.role !== "owner" && access.role !== "admin") {
    return json({ error: "music_forbidden" }, 403);
  }

  try {
    const { tracks, source } = await searchYouTube(env, query);
    return json({
      conversation_id: conversationId,
      query,
      tracks,
      source,
      youtube_api_connected: Boolean(youtubeApiKey(env)),
    });
  } catch {
    return json({ error: "youtube_unavailable" }, 502);
  }
}

export async function handleRoomMusicControl(
  req: Request,
  env: RoomMusicEnv,
  user: RoomMusicUser
): Promise<Response> {
  const body = await parseBody(req);
  const conversationId =
    typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
  const action = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";
  if (!UUID_PATTERN.test(conversationId)) {
    return json({ error: "valid conversationId is required" }, 400);
  }
  const allowedActions = [
    "play",
    "pause",
    "resume",
    "seek",
    "stop",
    "next",
    "prev",
    "play_index",
    "playlist_add",
    "playlist_remove",
    "playlist_move",
    "playlist_load_curated",
    "set_repeat",
    "enable_for_all",
  ];
  if (!allowedActions.includes(action)) {
    return json({ error: "invalid_music_action" }, 400);
  }
  if (!allowRate(`room-music-control:${user.id}`, 60, 60_000)) {
    return json({ error: "rate_limited" }, 429);
  }
  // Yazma işlemi rolü önbelleksiz doğrular: yetki geri alınınca anında kesilir.
  const access = await fetchGroupRole(env, user, conversationId, false);
  if (!access.ok) return json({ error: "music_unavailable" }, 502);
  if (!access.role) return json({ error: "not_a_member" }, 403);
  if (access.role !== "owner" && access.role !== "admin") {
    return json({ error: "music_forbidden" }, 403);
  }

  const current = (await readState(env, conversationId, true)) ?? emptyState(conversationId);
  const now = Date.now();
  const next: StoredRoomMusicState = { ...current, playlist: [...current.playlist] };
  next.updated_at = now;
  next.updated_by = user.id;

  const respondUnchanged = () =>
    json({
      state: publicState(current, Date.now(), access.role),
      youtube_api_connected: Boolean(youtubeApiKey(env)),
    });

  if (action === "play") {
    const videoId = typeof body?.videoId === "string" ? body.videoId.trim() : "";
    if (!VIDEO_ID_PATTERN.test(videoId)) {
      return json({ error: "invalid_video_id" }, 400);
    }
    const title =
      typeof body?.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 180)
        : "YouTube videosu";
    const author = typeof body?.author === "string" ? body.author.trim().slice(0, 120) : "";
    const durationRaw = Number(body?.durationSeconds);
    const duration =
      Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.min(Math.round(MAX_TRACK_MS / 1000), Math.round(durationRaw))
        : null;
    const track: RoomMusicTrack = {
      video_id: videoId,
      title,
      author,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      duration_seconds: duration,
    };
    let index = next.playlist.findIndex((item) => item.video_id === videoId);
    if (index < 0) {
      if (next.playlist.length >= MAX_PLAYLIST) return json({ error: "playlist_full" }, 409);
      next.playlist.push(track);
      index = next.playlist.length - 1;
      next.playlist_revision = current.playlist_revision + 1;
    }
    const applied = applyTrackToState(
      next,
      next.playlist[index] ?? track,
      index,
      now,
      true,
      now,
      0,
      current.revision + 1
    );
    Object.assign(next, applied);
  } else if (action === "play_index") {
    const indexRaw = Number(body?.index);
    if (!Number.isInteger(indexRaw) || indexRaw < 0 || indexRaw >= next.playlist.length) {
      return json({ error: "invalid_index" }, 400);
    }
    const track = next.playlist[indexRaw];
    if (!track) return json({ error: "no_track" }, 409);
    Object.assign(
      next,
      applyTrackToState(next, track, indexRaw, now, true, now, 0, current.revision + 1)
    );
  } else if (action === "next" || action === "prev") {
    // Otomatik bitişte birden çok cihaz aynı anda "next" çağırabilir; gönderilen
    // video/revizyon artık güncel değilse istek zararsız şekilde yok sayılır.
    const expectedVideo =
      typeof body?.fromVideoId === "string" ? body.fromVideoId.trim() : "";
    const expectedRevisionRaw = Number(body?.fromRevision);
    if (
      expectedVideo &&
      (current.video_id !== expectedVideo ||
        (Number.isFinite(expectedRevisionRaw) &&
          expectedRevisionRaw > 0 &&
          current.revision !== Math.round(expectedRevisionRaw)))
    ) {
      return respondUnchanged();
    }
    if (next.playlist.length === 0) return json({ error: "no_track" }, 409);
    const length = next.playlist.length;
    // Tekrar kapalıyken listedeki son parça bitince (ya da "sonraki" denince)
    // başa sarmaz; müzik otomatik kapanır.
    if (
      action === "next" &&
      next.repeat !== true &&
      current.current_index >= 0 &&
      current.current_index >= length - 1
    ) {
      Object.assign(next, clearCurrentTrack(next, now, current.revision + 1));
    } else {
      const step = action === "next" ? 1 : -1;
      const baseIndex =
        current.current_index >= 0 && current.current_index < length
          ? current.current_index
          : action === "next"
            ? -1
            : 0;
      const targetIndex = (baseIndex + step + length) % length;
      const track = next.playlist[targetIndex];
      if (!track) return json({ error: "no_track" }, 409);
      Object.assign(
        next,
        applyTrackToState(next, track, targetIndex, now, true, now, 0, current.revision + 1)
      );
    }
  } else if (action === "pause") {
    if (next.video_id) {
      next.position_ms = effectivePosition(current, now);
      next.is_playing = false;
      next.playing_since = null;
      next.revision = current.revision + 1;
    }
  } else if (action === "resume") {
    if (!next.video_id) return json({ error: "no_track" }, 409);
    if (!current.is_playing) {
      next.is_playing = true;
      next.position_ms = current.position_ms;
      next.playing_since = now;
      next.revision = current.revision + 1;
    }
  } else if (action === "seek") {
    if (!next.video_id) return json({ error: "no_track" }, 409);
    const positionRaw = Number(body?.positionMs);
    if (!Number.isFinite(positionRaw) || positionRaw < 0) {
      return json({ error: "invalid_position" }, 400);
    }
    let position = Math.min(MAX_TRACK_MS, Math.max(0, Math.round(positionRaw)));
    if (next.duration_seconds) {
      position = Math.min(position, next.duration_seconds * 1000);
    }
    next.position_ms = position;
    next.playing_since = current.is_playing ? now : null;
    next.revision = current.revision + 1;
  } else if (action === "stop") {
    Object.assign(next, clearCurrentTrack(next, now, current.revision + 1));
  } else if (action === "playlist_add") {
    const videoId = typeof body?.videoId === "string" ? body.videoId.trim() : "";
    if (!VIDEO_ID_PATTERN.test(videoId)) {
      return json({ error: "invalid_video_id" }, 400);
    }
    if (next.playlist.some((item) => item.video_id === videoId)) {
      return respondUnchanged();
    }
    if (next.playlist.length >= MAX_PLAYLIST) {
      return json({ error: "playlist_full" }, 409);
    }
    const title =
      typeof body?.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 180)
        : "YouTube videosu";
    const author = typeof body?.author === "string" ? body.author.trim().slice(0, 120) : "";
    const durationRaw = Number(body?.durationSeconds);
    const track: RoomMusicTrack = {
      video_id: videoId,
      title,
      author,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      duration_seconds:
        Number.isFinite(durationRaw) && durationRaw > 0
          ? Math.min(Math.round(MAX_TRACK_MS / 1000), Math.round(durationRaw))
          : null,
    };
    next.playlist.push(track);
    next.playlist_revision = current.playlist_revision + 1;
    next.revision = current.revision + 1;
  } else if (action === "playlist_remove") {
    const indexRaw = Number(body?.index);
    if (!Number.isInteger(indexRaw) || indexRaw < 0 || indexRaw >= next.playlist.length) {
      return json({ error: "invalid_index" }, 400);
    }
    const wasPlaying = current.is_playing;
    next.playlist.splice(indexRaw, 1);
    next.playlist_revision = current.playlist_revision + 1;
    next.revision = current.revision + 1;
    if (next.playlist.length === 0) {
      Object.assign(next, clearCurrentTrack(next, now, next.revision));
    } else if (indexRaw === current.current_index) {
      const newIndex = Math.min(indexRaw, next.playlist.length - 1);
      const track = next.playlist[newIndex];
      Object.assign(
        next,
        applyTrackToState(
          next,
          track,
          newIndex,
          now,
          wasPlaying,
          wasPlaying ? now : null,
          0,
          next.revision
        )
      );
    } else if (current.current_index >= 0 && indexRaw < current.current_index) {
      next.current_index = current.current_index - 1;
    }
  } else if (action === "playlist_move") {
    const fromRaw = Number(body?.fromIndex);
    const toRaw = Number(body?.toIndex);
    if (
      !Number.isInteger(fromRaw) ||
      !Number.isInteger(toRaw) ||
      fromRaw < 0 ||
      toRaw < 0 ||
      fromRaw >= next.playlist.length ||
      toRaw >= next.playlist.length
    ) {
      return json({ error: "invalid_index" }, 400);
    }
    if (fromRaw === toRaw) return respondUnchanged();
    const [moved] = next.playlist.splice(fromRaw, 1);
    if (!moved) return json({ error: "invalid_index" }, 400);
    next.playlist.splice(toRaw, 0, moved);
    next.playlist_revision = current.playlist_revision + 1;
    next.revision = current.revision + 1;
    // Çalan parça listede taşındıysa yeni sırasını takip et.
    if (current.video_id) {
      const found = next.playlist.findIndex((item) => item.video_id === current.video_id);
      if (found >= 0) next.current_index = found;
    }
  } else if (action === "set_repeat") {
    const enabled = body?.enabled === true;
    if ((next.repeat === true) === enabled) return respondUnchanged();
    next.repeat = enabled;
    next.revision = current.revision + 1;
  } else if (action === "enable_for_all") {
    // Lider/modaratör "herkese aç" dediğinde sürüm artar; o an grupta/sesli
    // odada olan tüm istemciler bu artışı görüp müziği kendi cihazlarında açar.
    next.listeners_revision = (current.listeners_revision ?? 0) + 1;
    next.revision = current.revision + 1;
  } else if (action === "playlist_load_curated") {
    let curated: RoomMusicTrack[] = [];
    try {
      curated = await getCuratedPlaylist(env);
    } catch {
      curated = [];
    }
    if (!curated.length) return json({ error: "youtube_unavailable" }, 502);
    const existing = new Set(next.playlist.map((item) => item.video_id));
    let added = 0;
    for (const track of curated) {
      if (next.playlist.length >= MAX_PLAYLIST) break;
      if (existing.has(track.video_id)) continue;
      existing.add(track.video_id);
      next.playlist.push(track);
      added += 1;
    }
    if (added > 0) {
      next.playlist_revision = current.playlist_revision + 1;
      next.revision = current.revision + 1;
    } else {
      return respondUnchanged();
    }
  }

  const saved = await writeState(env, next);
  if (!saved) return json({ error: "music_save_failed" }, 500);
  return json({
    state: publicState(next, now, access.role),
    youtube_api_connected: Boolean(youtubeApiKey(env)),
  });
}

/* ------------------------------------------------------------------ */
/* Gömülü oynatıcı sayfası                                             */
/* ------------------------------------------------------------------ */

/**
 * YouTube gömme oynatıcısının barındırıldığı HTTPS sayfası.
 *
 * YouTube, gömülü oynatıcıyı geçerli bir HTTP `Referer` başlığı olmadan
 * açıldığında "Video Player Configuration Error" (hata kodu 153) verir.
 * WebView'a doğrudan HTML (`source={{ html }}`) yüklemek Referer üretmediği
 * için ses hiç çıkmıyordu. Sayfa artık bu Worker'dan gerçek bir HTTPS adresi
 * olarak sunulur; içindeki youtube.com iframe isteği `Referer:
 * https://tire.litxtech.com/` başlığıyla gider ve oynatıcı açılır.
 *
 * Oturum gerektirmez; yalnızca sorgu parametreleriyle yapılandırılır ve
 * istemciyle aynı köprüyü kullanır (`ready`, `ytstate:<kod>`, `yterror:<kod>`,
 * `window.__sigoMusicCommand`).
 */
export function handleRoomMusicPlayerPage(req: Request, url: URL): Response {
  const rawVideo = (url.searchParams.get("v") ?? "").trim();
  const videoId = rawVideo && VIDEO_ID_PATTERN.test(rawVideo) ? rawVideo : "";
  if (rawVideo && !videoId) {
    return new Response("<!DOCTYPE html><html><body></body></html>", {
      status: 400,
      headers: htmlHeaders(),
    });
  }
  const startRaw = Number(url.searchParams.get("start") ?? "0");
  const start = Number.isFinite(startRaw)
    ? Math.min(MAX_TRACK_MS / 1000, Math.max(0, startRaw))
    : 0;
  const play = url.searchParams.get("play") === "1";
  const volumeRaw = Number(url.searchParams.get("volume") ?? "100");
  const volume = Number.isFinite(volumeRaw) ? Math.min(100, Math.max(0, Math.round(volumeRaw))) : 100;
  const config = JSON.stringify({
    videoId,
    start: Math.round(start * 1000) / 1000,
    play,
    volume,
  }).replace(/</g, "\\u003c");

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  #player { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: hidden; background: #000; }
  iframe { position: absolute; left: 0; top: 0; width: 100%; height: 100%; border: 0; }
</style>
</head>
<body>
<div id="player"></div>
<script>
(function () {
  var cfg = ${config};
  var player = null;
  var ready = false;
  var queue = [];
  var currentVideoId = cfg.videoId || '';
  var wantPlaying = false;
  var currentVolume = typeof cfg.volume === 'number' ? cfg.volume : 100;

  function post(message) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(String(message));
      }
    } catch (e) {}
  }

  window.__sigoMusicApiFailed = function () {
    post('yterror:api');
  };

  function safe(fn, fallback) {
    try {
      var value = fn();
      return typeof value === 'undefined' || value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  function setVolume(value) {
    if (typeof value !== 'number' || !isFinite(value)) return;
    currentVolume = Math.max(0, Math.min(100, Math.round(value)));
    try { player.setVolume(currentVolume); } catch (e) {}
  }

  function currentTime() {
    var value = safe(function () { return player.getCurrentTime(); }, 0);
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0;
  }

  function loadTrack(videoId, startValue, playing) {
    var startSeconds = Math.max(
      0,
      typeof startValue === 'number' && isFinite(startValue) ? startValue : 0
    );
    currentVideoId = videoId;
    wantPlaying = playing;
    if (playing) {
      player.loadVideoById({ videoId: videoId, startSeconds: startSeconds });
      try { player.playVideo(); } catch (e) {}
    } else {
      player.cueVideoById({ videoId: videoId, startSeconds: startSeconds });
    }
  }

  function apply(cmd) {
    if (!cmd || typeof cmd !== 'object') return;
    if (!player || !ready) {
      queue.push(cmd);
      return;
    }
    try {
      var func = cmd.func;
      if (func === 'stop') {
        wantPlaying = false;
        currentVideoId = '';
        player.stopVideo();
        return;
      }
      if (typeof cmd.volume === 'number') setVolume(cmd.volume);

      if (func === 'play' || func === 'pause' || func === 'sync') {
        var playing = func === 'pause' ? false : func === 'play' ? true : cmd.playing !== false;
        var startSec =
          typeof cmd.start === 'number' && isFinite(cmd.start) ? Math.max(0, cmd.start) : null;
        var vid = typeof cmd.videoId === 'string' ? cmd.videoId : '';
        if (vid && vid !== currentVideoId) {
          if (!playing) {
            currentVideoId = vid;
            wantPlaying = false;
            player.cueVideoById({ videoId: vid, startSeconds: startSec || 0 });
          } else {
            loadTrack(vid, startSec || 0, true);
          }
          return;
        }
        if (!currentVideoId) return;
        if (func === 'play') {
          wantPlaying = true;
          if (startSec !== null) player.seekTo(startSec, true);
          player.playVideo();
          return;
        }
        if (func === 'pause') {
          wantPlaying = false;
          if (startSec !== null) {
            try { player.seekTo(startSec, true); } catch (e) {}
          }
          player.pauseVideo();
          return;
        }
        // sync: yalnız belirgin gecikme/sapmada konumu düzelt; her seferinde
        // seek etmemek oynatmanın takılmamasını sağlar.
        var playerState = safe(function () { return player.getPlayerState(); }, -1);
        if (playing) {
          wantPlaying = true;
          if (playerState !== 1) player.playVideo();
          if (startSec !== null) {
            var drift = currentTime() - startSec;
            var allowed = playerState === 3 ? 1.2 : 2.2;
            if (Math.abs(drift) > allowed) player.seekTo(startSec, true);
          }
        } else {
          wantPlaying = false;
          if (playerState === 1 || playerState === 3) player.pauseVideo();
          if (startSec !== null && Math.abs(currentTime() - startSec) > 1.2) {
            try { player.seekTo(startSec, true); } catch (e) {}
          }
        }
        return;
      }

      if (func === 'seek') {
        var seekStart =
          typeof cmd.start === 'number' && isFinite(cmd.start) ? Math.max(0, cmd.start) : null;
        if (seekStart !== null && currentVideoId) player.seekTo(seekStart, true);
      }
    } catch (e) {
      post('yterror:js');
    }
  }

  function flush() {
    var pending = queue.slice();
    queue = [];
    for (var i = 0; i < pending.length; i += 1) apply(pending[i]);
  }

  window.__sigoMusicCommand = apply;

  window.onYouTubeIframeAPIReady = function () {
    if (ready) return;
    var options = {
      width: '100%',
      height: '100%',
      host: 'https://www.youtube.com',
      playerVars: {
        autoplay: cfg.play ? 1 : 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        iv_load_policy: 3,
        enablejsapi: 1,
        origin: window.location.origin,
        widget_referrer: window.location.origin
      },
      events: {
        onReady: function () {
          ready = true;
          if (typeof cfg.volume === 'number') setVolume(cfg.volume);
          if (cfg.videoId) {
            if (cfg.play) {
              wantPlaying = true;
              try { player.seekTo(cfg.start || 0, true); } catch (e) {}
              try { player.playVideo(); } catch (e) {}
            } else {
              wantPlaying = false;
              try {
                player.cueVideoById({ videoId: cfg.videoId, startSeconds: cfg.start || 0 });
              } catch (e) {}
            }
          }
          post('ready');
          flush();
        },
        onStateChange: function (event) {
          if (event.data === 5 && wantPlaying) {
            try { player.playVideo(); } catch (e) {}
          }
          if (event.data === 0) wantPlaying = false;
          if (event.data === 1) wantPlaying = true;
          post('ytstate:' + event.data);
        },
        onError: function (event) {
          post('yterror:' + event.data);
        }
      }
    };
    if (cfg.videoId) options.videoId = cfg.videoId;
    player = new YT.Player('player', options);
  };

  // IFrame API veya oynatıcı hiç hazır olmazsa sessiz kalma; hatayı bildir.
  setTimeout(function () {
    if (!ready) post('yterror:api');
  }, 18000);

  function handleMessage(event) {
    try {
      var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data && data.__sigoMusic && data.cmd) apply(data.cmd);
    } catch (e) {}
  }
  document.addEventListener('message', handleMessage);
  window.addEventListener('message', handleMessage);
})();
</script>
<script src="https://www.youtube.com/iframe_api" onerror="window.__sigoMusicApiFailed && window.__sigoMusicApiFailed()"></script>
</body>
</html>`;

  return new Response(req.method === "HEAD" ? null : html, {
    status: 200,
    headers: htmlHeaders(),
  });
}

function htmlHeaders(): Record<string, string> {
  return {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "private, max-age=60",
    "referrer-policy": "strict-origin-when-cross-origin",
  };
}
