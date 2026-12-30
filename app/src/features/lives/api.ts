import * as Crypto from 'expo-crypto';
import { trackAction } from '@/features/activity/tracker';
import type { GiftRarity } from '@/features/gifts/types';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { mediaApiFetch } from '@/services/apiClient';
import { supabase } from '@/services/supabase';
import type {
  LiveCoBroadcast,
  LiveCoBroadcastEndReason,
  LiveCoBroadcastStatus,
  LiveCoHostCandidate,
  LiveEndReason,
  LiveGiftEarner,
  LiveGiftEvent,
  LiveHost,
  LivePkBattle,
  LivePkLeaderEntry,
  LivePkLeaderboard,
  LiveRoom,
  LiveState,
  LiveToken,
  LiveTokenBatch,
  LiveTokenRole,
  LiveViewer,
} from './types';

/** Yayıncı ile izleyici arasındaki sohbet paketleri bu konudan geçer. */
export const LIVE_CHAT_TOPIC = 'sigo.livechat';
/**wire sürümü; şema değişirse alıcı eski paketi sessizce düşürür. */
export const LIVE_WIRE_VERSION = 1;

const END_REASONS: LiveEndReason[] = ['host_ended', 'moderator_ended', 'connection_lost'];

/**
 * Token isteğinin üst sınırı. Worker normal koşulla yüz milisaniyelerde döner;
 * bu süre aşılırsa istek kesilir ve sahne yeniden denemeye ya da hataya düşer.
 * Sunucunun varlık penceresinden (75 sn) kısa kalmalı ki bağlantı kurulurken
 * oda düşmanca süpürülmesin.
 */
const LIVE_TOKEN_TIMEOUT_MS = 9_000;
/** Ön-imala fırsatçıdır; bekleme pahasına değil, erken vazgeçer. */
const LIVE_TOKEN_BATCH_TIMEOUT_MS = 7_000;

const LIVE_ERROR_KEYS: { needle: string; key: TranslationKey }[] = [
  { needle: 'not_authenticated', key: 'errors.sessionRequired' },
  { needle: 'insufficient_balance', key: 'gifts.error.balance' },
  { needle: 'live_not_found', key: 'live.error.notFound' },
  { needle: 'live_not_active', key: 'live.error.ended' },
  { needle: 'live_call_active', key: 'live.busyCall' },
  { needle: 'live_unavailable', key: 'live.error.unavailable' },
  { needle: 'already_live', key: 'live.error.alreadyLive' },
  { needle: 'rate_limited', key: 'live.error.rateLimited' },
  { needle: 'blocked', key: 'live.error.blocked' },
  { needle: 'invalid_gift', key: 'gifts.error.invalid' },
  { needle: 'invalid_quantity', key: 'gifts.error.invalid' },
  { needle: 'pk_busy', key: 'live.pkBusy' },
  { needle: 'pk_not_found', key: 'live.error.pkGone' },
  { needle: 'pk_expired', key: 'live.error.pkGone' },
  { needle: 'pk_disabled', key: 'live.pkTargetDisabled' },
  // Ortak yayın: davet kapısı, hedefin durumu ve ödül bölüşümü hataları.
  { needle: 'cobroadcast_busy', key: 'live.error.coBusy' },
  { needle: 'cobroadcast_expired', key: 'live.error.coExpired' },
  { needle: 'cobroadcast_not_found', key: 'live.error.coGone' },
  { needle: 'not_cobroadcast_party', key: 'live.error.coGone' },
  { needle: 'not_cohost', key: 'live.error.coGone' },
  { needle: 'cohost_busy', key: 'live.error.coHostBusy' },
  { needle: 'cohost_unavailable', key: 'live.error.coUnavailable' },
  { needle: 'cohost_not_present', key: 'live.error.coNotPresent' },
  { needle: 'self_invite', key: 'live.error.coSelfInvite' },
  { needle: 'invalid_recipient', key: 'live.error.coTargetGone' },
  { needle: 'self_gift', key: 'live.error.coSelfGift' },
  { needle: 'target_not_live', key: 'live.error.targetNotLive' },
  { needle: 'not_live_host', key: 'live.error.forbidden' },
  { needle: 'forbidden', key: 'live.error.forbidden' },
];

export function liveErrorMessage(error: unknown): TranslationKey {
  if (error instanceof DataError) return error.messageKey;
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : error instanceof Error
        ? error.message
        : '';
  const lower = message.toLowerCase();
  if (/network request failed|failed to fetch|networkerror|timeout/.test(lower)) {
    return 'errors.network';
  }
  const match = LIVE_ERROR_KEYS.find(({ needle }) => lower.includes(needle));
  return match?.key ?? 'live.error.generic';
}

function toLiveError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : undefined;
  return new DataError(liveErrorMessage(error), code, error);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asDate(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function asRarity(value: unknown): GiftRarity {
  return value === 'mini' || value === 'premium' || value === 'legendary' ? value : 'premium';
}

function parseHost(raw: unknown): LiveHost | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = asString(row.id);
  if (!id) return null;
  return {
    id,
    username: typeof row.username === 'string' ? row.username : null,
    displayName: asString(row.display_name, 'SIGO'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    countryCode: typeof row.country_code === 'string' ? row.country_code : null,
    verified: asBoolean(row.verified),
  };
}

export function parseLiveRoom(raw: unknown): LiveRoom | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const liveId = asString(row.live_id);
  const roomName = asString(row.room_name);
  const hostId = asString(row.host_id);
  if (!liveId || !roomName || !hostId) return null;
  const status = asString(row.status);
  const endReason = asString(row.end_reason);
  return {
    liveId,
    roomName,
    hostId,
    host: parseHost(row.host),
    title: asString(row.title, 'SIGO'),
    description: typeof row.description === 'string' && row.description.trim() ? row.description.trim() : null,
    status: status === 'ended' ? 'ended' : 'live',
    startedAt: asDate(row.started_at) ?? new Date().toISOString(),
    endedAt: asDate(row.ended_at),
    hostSeenAt: asDate(row.host_seen_at),
    endReason: END_REASONS.includes(endReason as LiveEndReason)
      ? (endReason as LiveEndReason)
      : null,
    viewerCount: Math.max(0, asNumber(row.viewer_count)),
    peakViewers: Math.max(0, asNumber(row.peak_viewers)),
    giftCoins: Math.max(0, asNumber(row.gift_coins)),
    giftCount: Math.max(0, asNumber(row.gift_count)),
    pkBattleId: typeof row.pk_battle_id === 'string' ? row.pk_battle_id : null,
    cobroadcastId: typeof row.cobroadcast_id === 'string' ? row.cobroadcast_id : null,
    cohostId: typeof row.cohost_id === 'string' ? row.cohost_id : null,
    cohost: parseHost(row.cohost),
    onCamera: Math.max(1, Math.min(2, asNumber(row.on_camera, 1))),
    isHost: asBoolean(row.is_host),
  };
}

export function parseLivePkBattle(raw: unknown): LivePkBattle | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  // Realtime satırı sütun adıyla (`id`) gelir; RPC paketi `battle_id` taşır.
  const battleId = asString(row.battle_id) || asString(row.id);
  if (!battleId) return null;
  const status = asString(row.status);
  return {
    battleId,
    status: (['invited', 'active', 'declined', 'expired', 'cancelled', 'ended'].includes(status)
      ? status
      : 'invited') as LivePkBattle['status'],
    initiatedBy: asString(row.initiated_by),
    roomA: asString(row.room_a),
    roomB: asString(row.room_b),
    hostA: asString(row.host_a),
    hostAName: asString(row.host_a_name, 'SIGO'),
    hostAAvatar: typeof row.host_a_avatar === 'string' ? row.host_a_avatar : null,
    hostAVerified: asBoolean(row.host_a_verified),
    hostB: asString(row.host_b),
    hostBName: asString(row.host_b_name, 'SIGO'),
    hostBAvatar: typeof row.host_b_avatar === 'string' ? row.host_b_avatar : null,
    hostBVerified: asBoolean(row.host_b_verified),
    viewerCountA: Math.max(0, asNumber(row.viewer_count_a)),
    viewerCountB: Math.max(0, asNumber(row.viewer_count_b)),
    scoreA: Math.max(0, asNumber(row.score_a)),
    scoreB: Math.max(0, asNumber(row.score_b)),
    winnerHostId: typeof row.winner_host_id === 'string' ? row.winner_host_id : null,
    endReason: typeof row.end_reason === 'string' ? row.end_reason : null,
    createdAt: asDate(row.created_at),
    expiresAt: asDate(row.expires_at),
    startedAt: asDate(row.started_at),
    endsAt: asDate(row.ends_at),
    endedAt: asDate(row.ended_at),
  };
}

const CO_STATUSES: LiveCoBroadcastStatus[] = [
  'invited',
  'active',
  'declined',
  'expired',
  'cancelled',
  'ended',
];
const CO_END_REASONS: LiveCoBroadcastEndReason[] = [
  'declined',
  'expired',
  'cancelled',
  'host_ended',
  'guest_left',
  'room_closed',
];

/**
 * Ortak yayın makbuzu. RPC paketi `cobroadcast_id`/`live_id` taşır; Realtime
 * satırı sütun adlarıyla (`id`, `live_room_id`) gelir. İkisini de tek biçime
 * çeviririz ki davet kartı anında, etiketler ise taze yoklamada dolsun.
 */
export function parseLiveCoBroadcast(raw: unknown): LiveCoBroadcast | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const cobroadcastId = asString(row.cobroadcast_id) || asString(row.id);
  const liveId = asString(row.live_id) || asString(row.live_room_id);
  const hostId = asString(row.host_id);
  const guestId = asString(row.guest_id);
  if (!cobroadcastId || !liveId || !hostId || !guestId) return null;
  const status = asString(row.status);
  const endReason = asString(row.end_reason);
  return {
    cobroadcastId,
    liveId,
    roomName: asString(row.room_name),
    status: (CO_STATUSES.includes(status as LiveCoBroadcastStatus)
      ? status
      : 'invited') as LiveCoBroadcastStatus,
    initiatedBy: asString(row.initiated_by),
    hostId,
    hostName: asString(row.host_name, 'SIGO'),
    hostAvatar: typeof row.host_avatar === 'string' ? row.host_avatar : null,
    guestId,
    guestName: asString(row.guest_name, 'SIGO'),
    guestAvatar: typeof row.guest_avatar === 'string' ? row.guest_avatar : null,
    coinsHost: Math.max(0, asNumber(row.coins_host)),
    coinsGuest: Math.max(0, asNumber(row.coins_guest)),
    endReason: CO_END_REASONS.includes(endReason as LiveCoBroadcastEndReason)
      ? (endReason as LiveCoBroadcastEndReason)
      : null,
    createdAt: asDate(row.created_at),
    expiresAt: asDate(row.expires_at),
    decidedAt: asDate(row.decided_at),
    startedAt: asDate(row.started_at),
    endedAt: asDate(row.ended_at),
  };
}

export function parseLiveCoHostCandidate(raw: unknown): LiveCoHostCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const userId = asString(row.user_id);
  if (!userId) return null;
  return {
    userId,
    displayName: asString(row.display_name, 'SIGO'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    seenAt: asDate(row.seen_at),
  };
}

export function parseLiveViewer(raw: unknown): LiveViewer | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const userId = asString(row.user_id);
  if (!userId) return null;
  return {
    userId,
    username: typeof row.username === 'string' ? row.username : null,
    displayName: asString(row.display_name, 'SIGO'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    verified: asBoolean(row.verified),
    joinedAt: asDate(row.joined_at),
  };
}

export function parseLiveGiftEvent(raw: unknown): LiveGiftEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const eventId = asString(row.event_id);
  const giftId = asString(row.gift_id);
  const liveId = asString(row.live_id);
  const senderId = asString(row.sender_id);
  const recipientId = asString(row.recipient_id);
  if (!eventId || !giftId || !liveId || !senderId || !recipientId) return null;
  const durationMs = asNumber(row.duration_ms);
  const quantity = Math.max(1, asNumber(row.quantity, 1));
  if (durationMs < 500) return null;
  return {
    eventId,
    giftId,
    giftAssetKey: asString(row.gift_asset_key, `sigo_gift_${giftId}`),
    giftNameTr: asString(row.gift_name_tr),
    giftNameEn: asString(row.gift_name_en),
    senderId,
    senderDisplayName: asString(row.sender_display_name, 'SIGO'),
    recipientId,
    recipientDisplayName: asString(row.recipient_display_name, 'SIGO'),
    liveId,
    roomId: asString(row.room_id),
    quantity,
    unitPrice: asNumber(row.unit_price),
    totalCoins: asNumber(row.total_coins),
    rarity: asRarity(row.rarity),
    durationMs,
    createdAt: asString(row.created_at) || new Date().toISOString(),
    serverSequence: asNumber(row.server_sequence),
    earners: parseLiveGiftEarners(row.earners, recipientId, asString(row.recipient_display_name, 'SIGO'), asNumber(row.total_coins)),
    split: row.split === true,
  };
}

/**
 * Bölüşüm listesi kazanç defterinden gelir. Eski paketlerde ya da defter
 * satırı henüz görünmezse tek alıcı, ödülün tamamıyla yazılır — animasyon
 * hiçbir zaman hedefsiz kalmaz.
 */
function parseLiveGiftEarners(
  raw: unknown,
  recipientId: string,
  recipientName: string,
  totalCoins: number
): LiveGiftEarner[] {
  const rows = Array.isArray(raw) ? raw : [];
  const earners = rows
    .map((item): LiveGiftEarner | null => {
      if (!item || typeof item !== 'object') return null;
      const entry = item as Record<string, unknown>;
      const userId = asString(entry.user_id);
      if (!userId) return null;
      return {
        userId,
        displayName: asString(entry.display_name, recipientName),
        coins: Math.max(0, asNumber(entry.coins)),
      };
    })
    .filter((item): item is LiveGiftEarner => item !== null);
  if (earners.length) return earners;
  return [{ userId: recipientId, displayName: recipientName, coins: totalCoins }];
}

/** Sunucu şeması (snake_case) veri kanalına da aynı biçimde yazılır. */
export function liveGiftEventToWire(event: LiveGiftEvent) {
  return {
    v: LIVE_WIRE_VERSION,
    event_id: event.eventId,
    gift_id: event.giftId,
    gift_asset_key: event.giftAssetKey,
    gift_name_tr: event.giftNameTr,
    gift_name_en: event.giftNameEn,
    sender_id: event.senderId,
    sender_display_name: event.senderDisplayName,
    recipient_id: event.recipientId,
    recipient_display_name: event.recipientDisplayName,
    live_id: event.liveId,
    room_id: event.roomId,
    quantity: event.quantity,
    unit_price: event.unitPrice,
    total_coins: event.totalCoins,
    rarity: event.rarity,
    duration_ms: event.durationMs,
    created_at: event.createdAt,
    server_sequence: event.serverSequence,
    earners: event.earners.map((earner) => ({
      user_id: earner.userId,
      display_name: earner.displayName,
      coins: earner.coins,
    })),
    split: event.split,
  };
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args as Record<string, unknown>);
  if (error) throw toLiveError(error);
  return data as T;
}

// ---------------------------------------------------------------------------
// Yaşam döngüsü
// ---------------------------------------------------------------------------

export const LIVE_TITLE_MAX = 60;
export const LIVE_DESCRIPTION_MAX = 200;

export async function startLive(
  title?: string,
  description?: string
): Promise<LiveRoom> {
  const data = await rpc<unknown>('start_live', {
    p_title: title?.trim() ? title.trim().slice(0, LIVE_TITLE_MAX) : null,
    p_description: description?.trim() ? description.trim().slice(0, LIVE_DESCRIPTION_MAX) : null,
  });
  const live = parseLiveRoom(data);
  if (!live) throw new DataError('live.error.generic');
  trackAction('live_started', { has_description: Boolean(live.description) });
  return live;
}

export async function endLive(liveId: string, reason: LiveEndReason = 'host_ended'): Promise<LiveRoom> {
  const data = await rpc<unknown>('end_live', { p_live_id: liveId, p_reason: reason });
  const live = parseLiveRoom(data);
  if (!live) throw new DataError('live.error.generic');
  return live;
}

export async function getMyLive(): Promise<LiveRoom | null> {
  const data = await rpc<{ live?: unknown } | null>('get_my_live', {});
  return parseLiveRoom(data?.live) ?? null;
}

export async function fetchLiveState(liveId: string): Promise<LiveState> {
  const data = await rpc<{ live?: unknown; pk?: unknown; co?: unknown }>('get_live', {
    p_live_id: liveId,
  });
  const live = parseLiveRoom(data?.live);
  if (!live) throw new DataError('live.error.notFound');
  return { live, pk: parseLivePkBattle(data?.pk), co: parseLiveCoBroadcast(data?.co) };
}

export async function fetchLives(limit = 24): Promise<{ items: LiveRoom[]; serverTime: string | null }> {
  const data = await rpc<{ items?: unknown; server_time?: unknown }>('list_lives', { p_limit: limit });
  const items = (Array.isArray(data?.items) ? data.items : [])
    .map((row) => parseLiveRoom(row))
    .filter((row): row is LiveRoom => row !== null);
  return { items, serverTime: asDate(data?.server_time) };
}

export async function joinLive(liveId: string): Promise<{ roomName: string; viewerCount: number }> {
  const data = await rpc<{ room_name?: unknown; viewer_count?: unknown }>('join_live', {
    p_live_id: liveId,
  });
  return {
    roomName: asString(data?.room_name),
    viewerCount: Math.max(0, asNumber(data?.viewer_count)),
  };
}

export async function heartbeatLive(
  liveId: string
): Promise<{
  status: LiveRoom['status'];
  viewerCount: number;
  endReason: LiveEndReason | null;
  pk: LivePkBattle | null;
  co: LiveCoBroadcast | null;
} | null> {
  try {
    const data = await rpc<{
      status?: unknown;
      viewer_count?: unknown;
      end_reason?: unknown;
      pk?: unknown;
      co?: unknown;
    }>('heartbeat_live', { p_live_id: liveId });
    const reason = asString(data?.end_reason);
    return {
      status: asString(data?.status) === 'ended' ? 'ended' : 'live',
      viewerCount: Math.max(0, asNumber(data?.viewer_count)),
      endReason:
        reason === 'moderator_ended' || reason === 'connection_lost' || reason === 'host_ended'
          ? reason
          : null,
      pk: parseLivePkBattle(data?.pk),
      co: parseLiveCoBroadcast(data?.co),
    };
  } catch {
    // Kalp atışı en iyi çabadır; tek seferlik düşüş yayını kapatmaz.
    return null;
  }
}

export async function leaveLive(liveId: string): Promise<void> {
  await rpc('leave_live', { p_live_id: liveId }).catch(() => undefined);
}

/** Odadaki etkin izleyiciler; sayım penceresi dışındakiler sunucuda süzülür. */
export async function listLiveViewers(liveId: string): Promise<LiveViewer[]> {
  const data = await rpc<{ items?: unknown }>('list_live_viewers', { p_live_id: liveId });
  const rows = Array.isArray(data?.items) ? data.items : [];
  return rows
    .map((row) => parseLiveViewer(row))
    .filter((row): row is LiveViewer => row !== null);
}

/**
 * Yayıncının PK daveti alma tercihi. Kapalıyken sunucu hedefe davet satırı
 * açmaz (`pk_disabled`); istemci aynı alanı yayın ayarları ekranında yönetir.
 */
export async function fetchLivePkAllowed(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('profiles_private')
    .select('allow_live_pk')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new DataError('errors.loadFailed', error.code, error);
  const row = data as { allow_live_pk?: boolean } | null;
  return row?.allow_live_pk !== false;
}

export async function setLivePkAllowed(userId: string, allowed: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('profiles_private')
    .update({ allow_live_pk: allowed })
    .eq('user_id', userId)
    .select('allow_live_pk');
  if (error) throw new DataError('errors.saveFailed', error.code, error);
  if (Array.isArray(data) && data.length === 0) {
    throw new DataError('errors.saveFailed');
  }
}

// ---------------------------------------------------------------------------
// Token
// ---------------------------------------------------------------------------

export function fetchLiveToken(liveId: string): Promise<LiveToken> {
  return mediaApiFetch<LiveToken>('/live/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ liveId }),
    // Sahne bu isteği bekler: süresi dolan istek yeniden denemeye düşer,
    // ekran sonsuza kadar "Bağlanıyor"da durmaz.
    timeoutMs: LIVE_TOKEN_TIMEOUT_MS,
  });
}

/**
 * Kaydırırken ön-imala: tuşa basıldığında token round-trip'i beklenmez,
 * LiveKit bağlantısı anında başlar.
 */
export async function prefetchLiveTokens(liveIds: string[]): Promise<Record<string, LiveToken>> {
  const ids = [...new Set(liveIds.filter(Boolean))].slice(0, 24);
  if (!ids.length) return {};
  const data = await mediaApiFetch<LiveTokenBatch>('/live/tokens', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ liveIds: ids }),
    timeoutMs: LIVE_TOKEN_BATCH_TIMEOUT_MS,
  });
  const out: Record<string, LiveToken> = {};
  for (const [liveId, entry] of Object.entries(data?.items ?? {})) {
    if (!entry?.token || !entry.room) continue;
    out[liveId] = {
      token: entry.token,
      url: data.url,
      identity: data.identity,
      room: entry.room,
      liveId,
      role: asTokenRole(entry.role),
    };
  }
  return out;
}

/** Worker'ın rol sözü: 'cohost' kabul edilmiş ortak, o da kamera basar. */
function asTokenRole(value: unknown): LiveTokenRole {
  return value === 'host' || value === 'cohost' ? value : 'viewer';
}

/** Token kamerasız izleyici mi? Ortak yayın konuğu ve yayıncı basar. */
export function liveTokenPublishes(role: LiveTokenRole | undefined): boolean {
  return role === 'host' || role === 'cohost';
}

/** Yayıncı odayı kapattığında LiveKit odası da silinir (izleyici beklemez). */
export async function closeLiveRoom(liveId: string): Promise<void> {
  await mediaApiFetch<{ ok: boolean }>('/live/close', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ liveId }),
  }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Hediye
// ---------------------------------------------------------------------------

/**
 * Yayına hediye. `targetHostId` verilmezse sunucu ödülü ekrandaki yüzler
 * arasında yarı yarıya böler; verilirse tamamı seçilen yüze gider. Bölüşümün
 * parasal kaydı kazanç defterindedir, olay paketi oradan okur.
 */
export async function sendLiveGift(
  liveId: string,
  giftId: string,
  quantity: number,
  targetHostId: string | null = null,
  idempotencyKey: string = Crypto.randomUUID()
): Promise<LiveGiftEvent> {
  const data = await rpc<unknown>('send_live_gift', {
    p_live_id: liveId,
    p_gift_id: giftId,
    p_quantity: quantity,
    p_recipient_host_id: targetHostId,
    p_idempotency_key: idempotencyKey,
  });
  const event = parseLiveGiftEvent(data);
  if (!event) throw new DataError('gifts.error.failed');
  trackAction('gift_sent', {
    surface: 'live',
    quantity,
    split: event.split,
    targeted: targetHostId !== null,
  });
  return event;
}

/** Ağ hatasında aynı anahtarla tekrar dener; ikinci kez coin düşmez. */
export async function sendLiveGiftWithRetry(
  liveId: string,
  giftId: string,
  quantity: number,
  targetHostId: string | null = null
): Promise<LiveGiftEvent> {
  const idempotencyKey = Crypto.randomUUID();
  try {
    return await sendLiveGift(liveId, giftId, quantity, targetHostId, idempotencyKey);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return sendLiveGift(liveId, giftId, quantity, targetHostId, idempotencyKey);
  }
}

export async function fetchLiveGiftEvents(
  liveId: string,
  afterSequence = 0,
  limit = 30
): Promise<LiveGiftEvent[]> {
  const data = await rpc<unknown>('get_live_gift_events', {
    p_live_id: liveId,
    p_after_sequence: afterSequence,
    p_limit: limit,
  });
  const rows = Array.isArray(data) ? data : [];
  return rows
    .map((row) => parseLiveGiftEvent(row))
    .filter((row): row is LiveGiftEvent => row !== null);
}

// ---------------------------------------------------------------------------
// PK
// ---------------------------------------------------------------------------

export async function inviteLivePk(liveId: string, targetHostId: string): Promise<LivePkBattle> {
  const data = await rpc<unknown>('invite_live_pk', {
    p_live_id: liveId,
    p_target_host_id: targetHostId,
  });
  const battle = parseLivePkBattle(data);
  if (!battle) throw new DataError('live.error.generic');
  trackAction('live_pk_invite', {});
  return battle;
}

export async function respondLivePk(battleId: string, accept: boolean): Promise<LivePkBattle | null> {
  const data = await rpc<unknown>('respond_live_pk', {
    p_battle_id: battleId,
    p_accept: accept,
  });
  return parseLivePkBattle(data);
}

export async function cancelLivePk(battleId: string): Promise<LivePkBattle | null> {
  const data = await rpc<unknown>('cancel_live_pk', { p_battle_id: battleId });
  return parseLivePkBattle(data);
}

export async function endLivePk(battleId: string): Promise<LivePkBattle | null> {
  const data = await rpc<unknown>('end_live_pk', { p_battle_id: battleId });
  return parseLivePkBattle(data);
}

export async function listLivePkInvites(): Promise<LivePkBattle[]> {
  const data = await rpc<{ items?: unknown }>('list_live_pk_invites', {});
  const rows = Array.isArray(data?.items) ? data.items : [];
  return rows
    .map((row) => parseLivePkBattle(row))
    .filter((row): row is LivePkBattle => row !== null);
}

function parseLivePkLeaderEntry(raw: unknown): LivePkLeaderEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const userId = asString(row.user_id);
  if (!userId) return null;
  return {
    rank: Math.max(1, Math.round(asNumber(row.rank, 1))),
    userId,
    displayName: asString(row.display_name, 'SIGO'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    verified: asBoolean(row.verified),
    wins: Math.max(0, Math.round(asNumber(row.wins))),
    coins: Math.max(0, Math.round(asNumber(row.coins))),
    lastWinAt: asDate(row.last_win_at),
  };
}

/** PK galibiyet sıralaması: en çok kazanan yayıncılar ve istek sahibinin sırası. */
export async function fetchLivePkLeaderboard(limit = 20): Promise<LivePkLeaderboard> {
  const data = await rpc<{
    entries?: unknown;
    me?: unknown;
    total_hosts?: unknown;
    total_battles?: unknown;
  }>('get_live_pk_leaderboard', { p_limit: limit });
  const rows = Array.isArray(data?.entries) ? data.entries : [];
  return {
    totalHosts: Math.max(0, Math.round(asNumber(data?.total_hosts))),
    totalBattles: Math.max(0, Math.round(asNumber(data?.total_battles))),
    entries: rows
      .map((row) => parseLivePkLeaderEntry(row))
      .filter((row): row is LivePkLeaderEntry => row !== null),
    me: parseLivePkLeaderEntry(data?.me),
  };
}

// ---------------------------------------------------------------------------
// Ortak yayın (aynı odada iki yüz)
// ---------------------------------------------------------------------------

/** Yayıncının davet edebileceği, odada şu an görünen izleyiciler. */
export async function listLiveCoHostCandidates(liveId: string): Promise<LiveCoHostCandidate[]> {
  const data = await rpc<{ items?: unknown }>('list_live_cohost_candidates', {
    p_live_id: liveId,
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  return rows
    .map((row) => parseLiveCoHostCandidate(row))
    .filter((row): row is LiveCoHostCandidate => row !== null);
}

/** Davet açılır veya aynı davete tekrar basılırsa aynı makbuz döner. */
export async function inviteLiveCoHost(
  liveId: string,
  guestId: string
): Promise<LiveCoBroadcast> {
  const data = await rpc<unknown>('invite_live_cohost', {
    p_live_id: liveId,
    p_user_id: guestId,
  });
  const row = parseLiveCoBroadcast(data);
  if (!row) throw new DataError('live.error.generic');
  trackAction('live_cobroadcast_invite', {});
  return row;
}

export async function respondLiveCoHost(
  cobroadcastId: string,
  accept: boolean
): Promise<LiveCoBroadcast | null> {
  const data = await rpc<unknown>('respond_live_cohost', {
    p_cobroadcast_id: cobroadcastId,
    p_accept: accept,
  });
  const row = parseLiveCoBroadcast(data);
  if (accept && row) trackAction('live_cobroadcast_accept', {});
  return row;
}

/**
 * Taraf kimliğini sunucu çözer: yayıncı bitirir, konuk çıkar. Kapanışın
 * gerekçesi deftere yazılmaz, istemcinin uydurduğu sebep reddedilir.
 */
export async function endLiveCoHost(liveId: string): Promise<LiveCoBroadcast | null> {
  const data = await rpc<{ cobroadcast?: unknown }>('end_live_cohost', { p_live_id: liveId });
  return parseLiveCoBroadcast(data?.cobroadcast);
}

/** Konuğun bekleyen davetleri; Realtime kesilirse tek yoklama yakalar. */
export async function listLiveCoHostInvites(): Promise<LiveCoBroadcast[]> {
  const data = await rpc<{ items?: unknown }>('list_live_cohost_invites', {});
  const rows = Array.isArray(data?.items) ? data.items : [];
  return rows
    .map((row) => parseLiveCoBroadcast(row))
    .filter((row): row is LiveCoBroadcast => row !== null);
}
