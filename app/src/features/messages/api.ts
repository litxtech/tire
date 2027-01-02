import { trackAction } from '@/features/activity/tracker';
import { parseLocationMetadata } from '@/features/maps/api';
import { parseSellerOffer } from '@/features/sellers/parse';
import { parseStickerSnapshot } from '@/features/stickers/types';
import { toStickerError } from '@/features/stickers/api';
import { parseSupporterTier } from '@/features/supporter/types';
import { fetchIdentityBadges } from '@/features/profile/identityBadges';
import { mediaApiFetch } from '@/services/apiClient';
import { ApiError } from '@/services/errors';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import { announceConversationRead } from './readSignal';
import type { CallEndReason, CallStatus } from '@/features/calls/types';
import {
  DIRECT_MESSAGE_FEE_COINS,
  type AgencyAuthorStamp,
  type DirectMessageFee,
  type ChatMessage,
  type ChatPeer,
  type ChatRoom,
  type ConversationKind,
  type ConversationSummary,
  type MessageAttachment,
  type MessageKind,
  type MessageMentions,
  type MessageReceipt,
  type MessageReaction,
  type MessageStatus,
  type OutgoingAttachment,
  type QueuedMessage,
  type RoomNotifMode,
  type RoomRole,
} from './types';

interface RawPeer {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language?: string | null;
  supporter_tier?: string | null;
}

interface RawMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  client_id: string;
  body: string | null;
  kind: MessageKind;
  reply_to_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_for_all: boolean;
  view_once_consumed?: boolean | null;
  created_at: string;
  sender: RawPeer;
  gift: {
    gift_id: string;
    quantity: number;
    total_coins: number;
    rarity: string | null;
  } | null;
  call?: {
    call_id?: string;
    caller_id?: string;
    callee_id?: string;
    status?: string;
    end_reason?: string | null;
    duration_seconds?: number | null;
    answered_at?: string | null;
    ended_at?: string | null;
  } | null;
  attachments: {
    id: string;
    kind: MessageAttachment['kind'];
    /** view_once eklerde sunucu bilerek null döner; URL yalnızca açma RPC'siyle gelir. */
    url: string | null;
    file_name: string | null;
    content_type: string | null;
    size_bytes: number | null;
    duration_ms: number | null;
    width: number | null;
    height: number | null;
    metadata?: unknown;
    view_once?: boolean | null;
    viewed?: boolean | null;
    preview?: string | null;
  }[];
  reactions: { user_id: string; emoji: string }[];
  receipts: { user_id: string; delivered_at: string | null; read_at: string | null }[];
  translations: Record<string, string>;
  /** Oda göçünden sonra gelir; DM satırlarında yok/null. */
  mentions?: { all?: boolean; users?: string[] } | null;
  read_count?: number | null;
  pinned_at?: string | null;
  forwarded_from?: string | null;
  /** Yetkili satıcı teklif/sipariş kartı yükü (`messaging_message_json`). */
  seller_offer?: unknown;
  sent_as_agency?: string | null;
  sent_by_person?: string | null;
  /** @sigo adına yazan destek personelinin görünen adı (20270711000000). */
  support_name?: string | null;
  as_agency?: {
    id: string;
    name: string | null;
    slug: string | null;
    logo_url: string | null;
    username: string | null;
    by_person?: { id: string; username: string | null; first_name: string | null } | null;
  } | null;
}

/** `messaging_room_of` çıktısının istemci karşılığı (sunucu politikasının aynası). */
interface RawRoom {
  conversation_id?: string;
  kind?: string;
  title?: string | null;
  avatar_url?: string | null;
  owner_user_id?: string | null;
  agency_id?: string | null;
  is_primary?: boolean;
  is_platform?: boolean;
  archived?: boolean;
  settings?: Record<string, unknown> | null;
  created_at?: string | null;
  role?: string | null;
  banned?: boolean;
  left?: boolean;
  notif_mode?: string | null;
  mute_until?: string | null;
  muted?: boolean;
  member_count?: number;
  member_limit?: number;
  overflow?: boolean;
  can_send?: boolean;
  slow_mode_seconds?: number;
  invite_code?: string | null;
  my_rank?: number;
  agency_name?: string | null;
  agency_slug?: string | null;
  agency_username?: string | null;
  agency_logo_url?: string | null;
  agency_cover_url?: string | null;
  platform_room?: boolean;
  last_message_at?: string | null;
}

interface RawConversation {
  id: string;
  /** Odalarda null gelir (karşı kişi tanımsız, §11.2/2). */
  peer: RawPeer | null;
  kind?: string | null;
  room?: RawRoom | null;
  first_unread_at?: string | null;
  notif_mode?: string | null;
  mute_until?: string | null;
  online: boolean;
  last_seen_at: string | null;
  unread_count: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  last_read_at: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: MessageKind | null;
}

/**
 * Ne DM eşi ne oda politikası çözülebilmiş: liste satırını çökertmemek için
 * boş bir gösterim nesnesi. Tüketiciler `kind !== 'direct'` ile ayırır.
 */
const EMPTY_PEER: ChatPeer = {
  id: '',
  username: '',
  firstName: null,
  lastName: null,
  avatarUrl: null,
  countryCode: null,
  identityVerified: false,
  identityGender: null,
  language: null,
};

function parsePeer(raw: RawPeer | null | undefined): ChatPeer {
  if (!raw) return EMPTY_PEER;
  return {
    id: raw.id,
    username: raw.username,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url,
    countryCode: raw.country_code,
    identityVerified: false,
    identityGender: null,
    language: raw.language ?? null,
    supporterTier: parseSupporterTier(raw.supporter_tier),
  };
}

function parseReceipt(raw: { user_id: string; delivered_at: string | null; read_at: string | null }): MessageReceipt {
  return { userId: raw.user_id, deliveredAt: raw.delivered_at, readAt: raw.read_at };
}

function parseReaction(raw: { user_id: string; emoji: string }): MessageReaction {
  return { userId: raw.user_id, emoji: raw.emoji };
}

function parseAttachment(raw: RawMessage['attachments'][number]): MessageAttachment {
  return {
    id: raw.id,
    kind: raw.kind,
    url: raw.url ?? '',
    fileName: raw.file_name,
    contentType: raw.content_type,
    sizeBytes: raw.size_bytes,
    durationMs: raw.duration_ms,
    width: raw.width,
    height: raw.height,
    metadata: parseLocationMetadata(raw.metadata),
    sticker: parseStickerSnapshot(raw.metadata),
    viewOnce: Boolean(raw.view_once),
    preview: raw.view_once ? (raw.preview ?? null) : null,
    viewed: raw.view_once ? Boolean(raw.viewed) : null,
  };
}

/**
 * Sunucu kaydından görüntüleyenin gördüğü durum: DM'de karşı tarafın makbuzu,
 * grupta tüm diğer üyelerin makbuzu esas alınır. Böylece grupta mesaj ancak
 * herkes okuyunca mavi çift tik olur (WhatsApp davranışı).
 */
export function resolveStatus(message: ChatMessage, viewerId: string | null): MessageStatus {
  if (message.status === 'sending' || message.status === 'queued' || message.status === 'failed') {
    return message.status;
  }
  if (!viewerId || message.senderId !== viewerId) return 'sent';
  const others = message.receipts.filter((receipt) => receipt.userId !== viewerId);
  if (others.length === 0) return 'sent';
  if (others.every((receipt) => Boolean(receipt.readAt))) return 'read';
  if (others.every((receipt) => Boolean(receipt.deliveredAt))) return 'delivered';
  return 'sent';
}

function parseGift(raw: RawMessage['gift']): ChatMessage['gift'] {
  if (!raw || typeof raw.gift_id !== 'string') return null;
  const rarity =
    raw.rarity === 'mini' || raw.rarity === 'premium' || raw.rarity === 'legendary'
      ? raw.rarity
      : null;
  return {
    giftId: raw.gift_id,
    quantity: Math.max(1, Number(raw.quantity ?? 1)),
    totalCoins: Math.max(0, Number(raw.total_coins ?? 0)),
    rarity,
  };
}

const CALL_STATUSES: CallStatus[] = [
  'ringing',
  'accepted',
  'rejected',
  'cancelled',
  'timeout',
  'ended',
  'failed',
];

const CALL_END_REASONS: CallEndReason[] = [
  'completed',
  'callee_rejected',
  'caller_cancelled',
  'timeout',
  'connection_lost',
  'failed',
  'blocked',
  'unavailable',
  'insufficient_balance',
];

function parseCall(raw: RawMessage['call']): ChatMessage['call'] {
  if (!raw || typeof raw.call_id !== 'string' || !raw.call_id) return null;
  if (typeof raw.caller_id !== 'string' || typeof raw.callee_id !== 'string') return null;
  if (!raw.caller_id || !raw.callee_id) return null;
  const status = CALL_STATUSES.includes(raw.status as CallStatus)
    ? (raw.status as CallStatus)
    : 'failed';
  const endReason = CALL_END_REASONS.includes(raw.end_reason as CallEndReason)
    ? (raw.end_reason as CallEndReason)
    : null;
  const duration = raw.duration_seconds == null ? null : Number(raw.duration_seconds);
  return {
    callId: raw.call_id,
    callerId: raw.caller_id,
    calleeId: raw.callee_id,
    status,
    endReason,
    durationSeconds: duration != null && Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : null,
    answeredAt: raw.answered_at ?? null,
    endedAt: raw.ended_at ?? null,
  };
}

export const ROOM_ROLES: RoomRole[] = ['owner', 'admin', 'member', 'guest'];
const NOTIF_MODES: RoomNotifMode[] = ['all', 'mentions', 'mute'];

function roomRole(value: string | null | undefined): RoomRole | null {
  return ROOM_ROLES.includes((value ?? '') as RoomRole) ? (value as RoomRole) : null;
}

function notifMode(value: string | null | undefined, fallback: RoomNotifMode = 'all'): RoomNotifMode {
  return NOTIF_MODES.includes((value ?? '') as RoomNotifMode) ? (value as RoomNotifMode) : fallback;
}

function conversationKind(value: string | null | undefined): ConversationKind {
  return value === 'group' || value === 'agency' ? value : 'direct';
}

/**
 * Oda kartı. Sunucu politikayı (can_send, rol, taşma) çözer; istemci yalnız
 * gösterir — bu yüzden varsayılanlar "engelli" yönde değil, sunucudan gelen
 * alana sadık tutulur.
 */
export function parseRoom(raw: RawRoom | null | undefined, fallbackId: string): ChatRoom | null {
  if (!raw) return null;
  const settings = (raw.settings ?? {}) as Record<string, unknown>;
  const canSendRaw = String(settings.can_send ?? 'all');
  const slow = Number(settings.slow_mode_seconds ?? raw.slow_mode_seconds ?? 0);
  return {
    conversationId: String(raw.conversation_id ?? fallbackId),
    kind: raw.kind === 'agency' ? 'agency' : 'group',
    title: String(raw.title ?? '').trim() || 'Oda',
    avatarUrl: raw.avatar_url ? String(raw.avatar_url) : null,
    ownerUserId: raw.owner_user_id ? String(raw.owner_user_id) : null,
    agencyId: raw.agency_id ? String(raw.agency_id) : null,
    isPrimary: Boolean(raw.is_primary),
    isPlatform: Boolean(raw.is_platform ?? raw.platform_room),
    archived: Boolean(raw.archived),
    role: roomRole(raw.role),
    myRank: Number(raw.my_rank ?? 0),
    banned: Boolean(raw.banned),
    left: Boolean(raw.left),
    notifMode: notifMode(raw.notif_mode),
    muteUntil: raw.mute_until ? String(raw.mute_until) : null,
    muted: Boolean(raw.muted),
    memberCount: Number(raw.member_count ?? 0),
    memberLimit: Number(raw.member_limit ?? 0),
    overflow: Boolean(raw.overflow),
    canSend: Boolean(raw.can_send),
    slowModeSeconds: Number.isFinite(slow) && slow > 0 ? Math.floor(slow) : 0,
    inviteCode: raw.invite_code ? String(raw.invite_code) : null,
    settings: {
      canSend: canSendRaw === 'members' || canSendRaw === 'admins' ? (canSendRaw as 'members' | 'admins') : 'all',
      allowMedia: settings.allow_media === undefined ? true : Boolean(settings.allow_media),
      allowMemberList: settings.allow_member_list === undefined ? true : Boolean(settings.allow_member_list),
      announcementOnly: Boolean(settings.announcement_only),
      publisherSuggestions: settings.publisher_suggestions !== false,
      slowModeSeconds: Number.isFinite(slow) && slow > 0 ? Math.floor(slow) : 0,
      bubbleColor: settings.bubble_color ? String(settings.bubble_color) : 'default',
      oversight: settings.oversight === true,
      court: settings.court === true,
      // Sistem odası işaretleri: sunucu `system_room` yazan odayı yönetir;
      // kanal/ses alanları yalnız bildirim yönlendirmesini gösterir.
      systemRoom:
        settings.system_room === 'publishers' ? 'publishers' : settings.system_room
          ? String(settings.system_room)
          : null,
      notifyChannel: settings.notify_channel ? String(settings.notify_channel) : null,
      notifySound: settings.notify_sound ? String(settings.notify_sound) : null,
    },
    agencyName: raw.agency_name ? String(raw.agency_name) : null,
    agencySlug: raw.agency_slug ? String(raw.agency_slug) : null,
    agencyUsername: raw.agency_username ? String(raw.agency_username) : null,
    agencyLogoUrl: raw.agency_logo_url ? String(raw.agency_logo_url) : null,
    agencyCoverUrl: raw.agency_cover_url ? String(raw.agency_cover_url) : null,
    createdAt: raw.created_at ? String(raw.created_at) : null,
    lastMessageAt: raw.last_message_at ? String(raw.last_message_at) : null,
  };
}

/**
 * Oda için DM uyumlu "karşı taraf" üretir. Ekrandaki eski tüketiciler
 * (sohbet listesi satırı, ilerletme hedefi) `peer` alanını boş saymaz; oda
 * başlığı ve logosu buradan akar. Gerçek kişi kimliği değildir: id, odanın
 * kendi id'sidir ve hiçbir DM/arama akışına taşınmaz.
 */
function roomPeer(conversationId: string, room: ChatRoom): ChatPeer {
  return {
    id: conversationId,
    username: room.agencyUsername ?? '',
    firstName: room.title,
    lastName: null,
    avatarUrl: room.avatarUrl ?? room.agencyLogoUrl,
    countryCode: null,
    identityVerified: Boolean(room.agencyId),
    identityGender: null,
    language: null,
  };
}

export function parseMessage(raw: RawMessage, viewerId?: string | null): ChatMessage {
  const message: ChatMessage = {
    id: raw.id,
    conversationId: raw.conversation_id,
    senderId: raw.sender_id,
    clientId: raw.client_id,
    body: raw.body,
    kind: raw.kind,
    replyToId: raw.reply_to_id,
    editedAt: raw.edited_at,
    deletedAt: raw.deleted_at,
    deletedForAll: raw.deleted_for_all,
    viewOnceConsumed: Boolean(raw.view_once_consumed),
    createdAt: raw.created_at,
    sender: parsePeer(raw.sender),
    gift: parseGift(raw.gift),
    call: parseCall(raw.call),
    sellerOffer: parseSellerOffer(raw.seller_offer),
    attachments: (raw.attachments ?? []).map(parseAttachment),
    reactions: (raw.reactions ?? []).map(parseReaction),
    receipts: (raw.receipts ?? []).map(parseReceipt),
    translations: raw.translations ?? {},
    status: 'sent',
    asAgency: parseAgencyStamp(raw),
    sentByPerson: raw.sent_by_person ? String(raw.sent_by_person) : null,
    supportName: raw.support_name ? String(raw.support_name).slice(0, 80) : null,
    mentions: parseMentions(raw.mentions),
    readCount: raw.read_count == null ? null : Number(raw.read_count),
    pinnedAt: raw.pinned_at ? String(raw.pinned_at) : null,
  };
  message.status = resolveStatus(message, viewerId ?? null);
  return message;
}

function parseMentions(raw: RawMessage['mentions']): MessageMentions | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    all: Boolean(raw.all),
    users: Array.isArray(raw.users) ? raw.users.map((u) => String(u)) : [],
  };
}

/** Ajans adına yazma damgası; sunucu `as_agency` nesnesi tek doğruluk kaynağı. */
function parseAgencyStamp(raw: RawMessage): AgencyAuthorStamp | null {
  const stamp = raw.as_agency;
  if (!stamp || !stamp.id) return null;
  return {
    id: String(stamp.id),
    name: stamp.name ? String(stamp.name) : null,
    slug: stamp.slug ? String(stamp.slug) : null,
    logoUrl: stamp.logo_url ? String(stamp.logo_url) : null,
    username: stamp.username ? String(stamp.username) : null,
    byPerson: stamp.by_person?.id
      ? {
          id: String(stamp.by_person.id),
          username: stamp.by_person.username ? String(stamp.by_person.username) : null,
          firstName: stamp.by_person.first_name ? String(stamp.by_person.first_name) : null,
        }
      : null,
  };
}

function parseConversation(raw: RawConversation): ConversationSummary {
  const kind = conversationKind(raw.kind);
  const room = kind === 'direct' ? null : parseRoom(raw.room, raw.id);
  return {
    id: raw.id,
    kind,
    room,
    peer: raw.peer ? parsePeer(raw.peer) : room ? roomPeer(raw.id, room) : EMPTY_PEER,
    firstUnreadAt: raw.first_unread_at ?? null,
    notifMode: raw.notif_mode ? notifMode(raw.notif_mode) : room?.notifMode,
    muteUntil: raw.mute_until ? String(raw.mute_until) : room?.muteUntil ?? null,
    online: Boolean(raw.online),
    lastSeenAt: raw.last_seen_at,
    unreadCount: Number(raw.unread_count ?? 0),
    pinned: Boolean(raw.pinned),
    // Sistem odası listenin başına sabitlenir; sabitleme kullanıcıya bırakılmaz.
    systemRoom: room?.settings.systemRoom === 'publishers' ? 'publishers' : null,
    archived: Boolean(raw.archived),
    muted: Boolean(raw.muted),
    lastReadAt: raw.last_read_at,
    lastMessageAt: raw.last_message_at,
    lastMessagePreview: raw.last_message_preview,
    lastMessageKind: raw.last_message_kind,
  };
}

function errorKeyFor(message: string): TranslationKey | null {
  if (message.includes('insufficient_balance')) return 'messages.insufficientCoins';
  if (message.includes('blocked')) return 'messages.blocked';
  if (message.includes('restricted')) return 'messages.restricted';
  if (message.includes('message_daily_limit_reached')) return 'messages.dailyLimitReached';
  if (message.includes('agency_daily_limit')) return 'rooms.agencyDailyLimit';
  if (message.includes('rate_limited') || message.includes('slow_down')) return 'messages.rateLimited';
  if (message.includes('peer_unavailable')) return 'messages.peerUnavailable';
  if (message.includes('empty_message') || message.includes('invalid_body')) {
    return 'messages.emptyMessage';
  }
  // Oda hataları: sunucu politika token'ları (§11.4) kullanıcıya tek dille döner.
  if (message.includes('room_read_only')) return 'rooms.readOnly';
  if (message.includes('room_archived') || message.includes('room_closed')) return 'rooms.archived';
  if (message.includes('room_media_disabled')) return 'rooms.mediaDisabled';
  if (message.includes('slow_mode')) return 'rooms.slowModeError';
  if (message.includes('room_full')) return 'rooms.full';
  if (message.includes('banned_from_room') || message.includes('room_banned')) return 'rooms.banned';
  if (message.includes('mention_all_denied')) return 'rooms.mentionAllDenied';
  if (message.includes('not_a_member')) return 'rooms.notMember';
  if (message.includes('group_limit_reached')) return 'rooms.limitReached';
  if (message.includes('group_daily_limit')) return 'rooms.dailyLimit';
  // Ajans adına yazma: kota ayrı söylenir, yetki reddi tek dile düşer.
  if (message.includes('agency_daily_limit')) return 'rooms.agencyDailyLimit';
  if (message.includes('agency_identity_banned')) return 'rooms.banned';
  if (message.includes('agency_posting_disabled') || message.includes('not_room_admin')
      || message.includes('agency_identity_missing') || message.includes('not_agency_room')) {
    return 'rooms.asAgencyDenied';
  }
  if (message.includes('feature_disabled')) return 'rooms.featureDisabled';
  if (message.includes('invalid_reply')) return 'messages.sendFailed';
  if (message.includes('already_viewed')) return 'messages.viewOnceAlreadyOpened';
  if (message.includes('view_once_sender')) return 'messages.viewOnceSenderCannotOpen';
  if (message.includes('not_view_once')) return 'messages.viewOnceOpenFailed';
  if (message.includes('message_deleted')) return 'messages.viewOnceOpenFailed';
  if (message.includes('restore_window_expired')) return 'messages.undoExpired';
  if (message.includes('no_edit_history')) return 'messages.noEditHistory';
  return null;
}

export function toMessageError(error: unknown, fallback: TranslationKey) {
  const message = (error as { message?: string } | null)?.message ?? '';
  const key = errorKeyFor(message);
  return toDataError(error, key ?? fallback);
}

export async function fetchDirectMessageFee(conversationId: string): Promise<DirectMessageFee> {
  const { data, error } = await supabase.rpc('get_direct_message_fee', {
    p_conversation_id: conversationId,
  });
  if (error) throw toMessageError(error, 'errors.loadFailed');
  const raw = (data ?? {}) as Record<string, unknown>;
  const price = Number(raw.price_coins);
  const balance = Number(raw.balance_total);
  return {
    enabled: raw.enabled === true,
    eligible: raw.eligible === true,
    required: raw.required === true,
    unlocked: raw.unlocked === true,
    priceCoins: Number.isFinite(price) && price > 0 ? price : DIRECT_MESSAGE_FEE_COINS,
    balanceTotal: Number.isFinite(balance) ? balance : 0,
  };
}

export async function startDirectConversation(peerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_direct_conversation', { p_peer: peerId });
  if (error) throw toMessageError(error, 'messages.startFailed');
  const id = (data as { conversation_id?: string } | null)?.conversation_id;
  if (!id) throw toMessageError(new Error('missing conversation'), 'messages.startFailed');
  return id;
}

export interface ListConversationsOptions {
  /** Kimlik rozetleri ayrı istekte tamamlanır; liste ilk boyamayı bekletmemek için kapatılabilir. */
  includeBadges?: boolean;
}

export async function listConversations(
  conversationId?: string,
  options: ListConversationsOptions = {}
): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('list_conversations', {
    p_conversation_id: conversationId ?? null,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const conversations = ((data ?? []) as RawConversation[]).map(parseConversation);
  if (options.includeBadges !== false && conversations.length > 0) {
    return hydrateConversationIdentities(conversations);
  }
  return conversations;
}

/** Sohbet listesindeki eşlerin doğrulama rozetlerini ayrı istekle birleştirir. */
export async function hydrateConversationIdentities(
  conversations: ConversationSummary[]
): Promise<ConversationSummary[]> {
  // Rozet istekleri Kişi içindir; oda satırları (peer = conversation id)
  // sorguya taşınırsa gereksiz id'ler için bakılır ve hiçbir şey bulunamaz.
  const dmIds = conversations.filter((item) => item.kind === 'direct').map((item) => item.peer.id);
  if (dmIds.length === 0) return conversations;
  const badges = await fetchIdentityBadges(dmIds);
  if (badges.size === 0) return conversations;
  return conversations.map((conversation) => {
    if (conversation.kind !== 'direct') return conversation;
    const badge = badges.get(conversation.peer.id);
    if (!badge) return conversation;
    return {
      ...conversation,
      peer: {
        ...conversation.peer,
        identityVerified: badge.verified,
        identityGender: badge.gender,
        // Aynı sorgu dakikalık fiyatı da taşıdığı için arama göstergesi ek
        // istek gerektirmez.
        pricePerMinute: badge.pricePerMinute ?? null,
      },
    };
  });
}

interface RawLastMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  created_at: string;
  message_receipts: { user_id: string; delivered_at: string | null; read_at: string | null }[] | null;
}

/**
 * Sohbet listesindeki son mesajın makbuz durumunu getirir.
 *
 * Yalnızca son mesajı görüntüleyenin kendisi gönderdiyse durum döner; böylece
 * Mesajlar listesinde sohbete girmeden tek/çift tik görünür. Sunucu RPC'si
 * değiştirilmeden `messages` + `message_receipts` tablolarından (RLS katılımcı
 * politikası) tek sorguyla okunur.
 */
export async function fetchLastMessageStatuses(
  conversations: ConversationSummary[],
  viewerId: string
): Promise<Map<string, MessageStatus>> {
  const result = new Map<string, MessageStatus>();
  const expected = new Map<string, string>();
  for (const item of conversations) {
    if (!item.lastMessageAt) continue;
    // Geçmişi temizlenen satırda son mesaj özeti/türü null döner.
    if (item.lastMessagePreview == null && item.lastMessageKind == null) continue;
    expected.set(item.id, item.lastMessageAt);
  }
  if (expected.size === 0) return result;

  const entries = [...expected.entries()];
  // Uzun listelerde URL sınırına takılmamak için parçalı sorgulanır.
  const chunks: [string, string][][] = [];
  for (let index = 0; index < entries.length; index += 60) {
    chunks.push(entries.slice(index, index + 60));
  }
  const pages = await Promise.all(
    chunks.map(async (chunk) => {
      const conversationIds = chunk.map(([id]) => id);
      const stamps = [...new Set(chunk.map(([, stamp]) => stamp))];
      const { data, error } = await supabase
        .from('messages')
        .select(
          'id, conversation_id, sender_id, created_at, message_receipts(user_id, delivered_at, read_at)'
        )
        .in('conversation_id', conversationIds)
        .in('created_at', stamps);
      if (error) throw toDataError(error, 'errors.loadFailed');
      return (data ?? []) as unknown as RawLastMessageRow[];
    })
  );

  for (const raw of pages.flat()) {
    if (raw.sender_id !== viewerId) continue;
    if (expected.get(raw.conversation_id) !== raw.created_at) continue;
    const others = (raw.message_receipts ?? []).filter((receipt) => receipt.user_id !== viewerId);
    let status: MessageStatus = 'sent';
    if (others.length > 0) {
      if (others.every((receipt) => Boolean(receipt.read_at))) status = 'read';
      else if (others.every((receipt) => Boolean(receipt.delivered_at))) status = 'delivered';
    }
    result.set(raw.conversation_id, status);
  }
  return result;
}

export async function fetchConversation(
  conversationId: string,
  options: ListConversationsOptions = {}
): Promise<ConversationSummary | null> {
  const rows = await listConversations(conversationId, options);
  return rows[0] ?? null;
}

export async function fetchMessages(
  conversationId: string,
  before: string | null,
  limit = 30
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const { data, error } = await supabase.rpc('get_messages', {
    p_conversation_id: conversationId,
    p_before: before,
    p_limit: limit,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const payload = data as { messages?: RawMessage[]; has_more?: boolean } | null;
  return {
    messages: (payload?.messages ?? [])
      .filter((row) => !row.view_once_consumed)
      .map((row) => parseMessage(row)),
    hasMore: Boolean(payload?.has_more),
  };
}

export async function fetchMessage(messageId: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('get_message', { p_message_id: messageId });
  if (error) throw toMessageError(error, 'errors.loadFailed');
  return parseMessage(data as RawMessage);
}

/**
 * Veritabanındaki sayısal ek alanları integer'dır; iOS video süresi ondalıklı
 * milisaniye dönebildiği için `::integer` dönüşümü patlar (22P02). Gönderimden
 * önce tüm sayısal alanları en yakın tam sayıya yuvarlarız.
 */
function wholeNumber(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value);
}

function attachmentPayload(attachment: OutgoingAttachment) {
  return {
    kind: attachment.kind,
    url: attachment.url,
    storage_key: attachment.storageKey ?? null,
    file_name: attachment.fileName ?? null,
    content_type: attachment.contentType ?? null,
    size_bytes: wholeNumber(attachment.sizeBytes),
    duration_ms: wholeNumber(attachment.durationMs),
    width: wholeNumber(attachment.width),
    height: wholeNumber(attachment.height),
    // view_once yalnızca fotoğraf/video için anlamlıdır; sunucu diğer türlerde yok sayar.
    ...(attachment.viewOnce ? { view_once: true } : {}),
    ...(attachment.viewOnce && attachment.preview ? { preview: attachment.preview } : {}),
    ...(attachment.metadata
      ? {
          latitude: attachment.metadata.latitude,
          longitude: attachment.metadata.longitude,
          label: attachment.metadata.label,
        }
      : {}),
  };
}

/**
 * Ajans adına metin yazar (`group_post_as_agency`). Sunucu karar verir: oda
 * sahibi/yöneticisi + ajans kadrosu + `agencies.posting_enabled`; gönderen
 * ajans hesabı olarak yazılır, anahtarı çeviren kişi denetim satırına işlenir.
 * Kuyruktan geçen mesajlar da bu yoldan gider, böylece çevrimdışıyken yazılan
 * bir ajans mesajı sonradan kişi kimliğine dönmez.
 */
export async function postAgencyMessage(
  item: QueuedMessage,
  viewerId?: string | null
): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('group_post_as_agency', {
    p_conversation_id: item.conversationId,
    p_client_id: item.clientId,
    p_body: item.body ?? '',
    p_reply_to: item.replyToId ?? null,
  });
  if (error) throw toMessageError(error, 'rooms.asAgencyFailed');
  trackAction('message_sent', { kind: 'text', agency: true });
  return parseMessage(data as RawMessage, viewerId ?? null);
}

export async function sendMessage(item: QueuedMessage): Promise<ChatMessage> {
  // Ajans kimlikli yazı ayrı sözleşmeden geçer (metin-only; medya kişiye aittir).
  if (item.asAgency) return postAgencyMessage(item);

  const attachments =
    item.attachments && item.attachments.length > 0
      ? item.attachments
      : item.attachment
        ? [item.attachment]
        : [];

  // Caps (çıkartma) gönderimi: görsel zaten R2'de tek kez durur, yeniden
  // yüklenmez. Sunucu `send_sticker_message` mevcut `send_message` yolunu
  // çağırıp ek metadata'sına üretici anlık görüntüsünü yazar.
  const stickerId = attachments[0]?.stickerId;
  if (stickerId) {
    const { data, error } = await supabase.rpc('send_sticker_message', {
      p_conversation_id: item.conversationId,
      p_client_id: item.clientId,
      p_sticker_id: stickerId,
      p_reply_to: item.replyToId,
    });
    if (error) throw toStickerError(error, 'messages.sendFailed');
    trackAction('message_sent', { kind: 'image', sticker: true });
    return parseMessage(data as RawMessage);
  }

  // Birden fazla fotoğraf/video tek mesaj grubu olarak yazılır; tek ek eski
  // RPC'den geçmeye devam eder (eski istemcilerle aynı sözleşme).
  if (attachments.length > 1) {
    const { data, error } = await supabase.rpc('send_media_message', {
      p_conversation_id: item.conversationId,
      p_client_id: item.clientId,
      p_body: item.body,
      p_kind: item.kind,
      p_reply_to: item.replyToId,
      p_attachments: attachments.map(attachmentPayload),
    });
    if (error) throw toMessageError(error, 'messages.sendFailed');
    trackAction('message_sent', {
      kind: item.kind ?? null,
      attachments: attachments.length,
    });
    return parseMessage(data as RawMessage);
  }

  const attachment = attachments[0] ? attachmentPayload(attachments[0]) : null;
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: item.conversationId,
    p_client_id: item.clientId,
    p_body: item.body,
    p_kind: item.kind,
    p_reply_to: item.replyToId,
    p_attachment: attachment,
  });
  if (error) throw toMessageError(error, 'messages.sendFailed');
  trackAction('message_sent', {
    kind: item.kind ?? null,
    attachments: attachments.length,
  });
  return parseMessage(data as RawMessage);
}

export async function markMessagesDelivered(conversationId: string, upTo?: string): Promise<void> {
  const args: Record<string, unknown> = { p_conversation_id: conversationId };
  if (upTo) args.p_up_to = upTo;
  const { error } = await supabase.rpc('mark_messages_delivered', args);
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function markMessagesRead(conversationId: string, upTo?: string): Promise<void> {
  const args: Record<string, unknown> = { p_conversation_id: conversationId };
  if (upTo) args.p_up_to = upTo;
  const { error } = await supabase.rpc('mark_messages_read', args);
  if (error) throw toDataError(error, 'errors.unknown');
  // Okuma yalnızca veritabanında kalmasın: Mesajlar listesindeki okunmadı
  // rozeti aynı anda sıfırlansın (okunduktan sonra "okunmadı" görünüyordu).
  const { data: auth } = await supabase.auth.getSession();
  const readerId = auth.session?.user?.id;
  if (readerId) announceConversationRead(readerId, conversationId);
}

export async function editMessage(messageId: string, body: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('edit_message', {
    p_message_id: messageId,
    p_body: body,
  });
  if (error) throw toMessageError(error, 'messages.editFailed');
  return parseMessage(data as RawMessage);
}

export async function deleteMessage(messageId: string, forAll: boolean): Promise<void> {
  const { error } = await supabase.rpc('delete_message', {
    p_message_id: messageId,
    p_for_all: forAll,
  });
  if (error) throw toMessageError(error, 'messages.deleteFailed');
}

export async function deleteMessages(
  messageIds: string[],
  forAll = true
): Promise<{ forAll: number; forMe: number }> {
  const { data, error } = await supabase.rpc('delete_messages', {
    p_message_ids: messageIds,
    p_for_all: forAll,
  });
  if (error) throw toMessageError(error, 'messages.deleteFailed');
  const row = (data ?? {}) as { for_all?: number; for_me?: number };
  return { forAll: Number(row.for_all ?? 0), forMe: Number(row.for_me ?? 0) };
}

export async function restoreMessage(messageId: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('restore_message', { p_message_id: messageId });
  if (error) throw toMessageError(error, 'messages.deleteFailed');
  return parseMessage(data as RawMessage);
}

export async function restoreMessages(messageIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('restore_messages', { p_message_ids: messageIds });
  if (error) throw toMessageError(error, 'messages.deleteFailed');
  return Number((data as { restored?: number } | null)?.restored ?? 0);
}

export async function undoMessageEdit(messageId: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('undo_message_edit', { p_message_id: messageId });
  if (error) throw toMessageError(error, 'messages.editFailed');
  return parseMessage(data as RawMessage);
}

export async function toggleReaction(messageId: string, emoji: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_message_reaction', {
    p_message_id: messageId,
    p_emoji: emoji,
  });
  if (error) throw toDataError(error, 'errors.unknown');
  return Boolean((data as { active?: boolean } | null)?.active);
}

export async function setConversationFlags(
  conversationId: string,
  flags: { pinned?: boolean; archived?: boolean; muted?: boolean }
): Promise<void> {
  const { error } = await supabase.rpc('set_conversation_flags', {
    p_conversation_id: conversationId,
    p_pinned: flags.pinned ?? null,
    p_archived: flags.archived ?? null,
    p_muted: flags.muted ?? null,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function markConversationUnread(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_unread', {
    p_conversation_id: conversationId,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function deleteConversations(conversationIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('delete_conversations', {
    p_conversation_ids: conversationIds,
  });
  if (error) throw toDataError(error, 'messages.deleteFailed');
  return Number((data as { deleted?: number } | null)?.deleted ?? 0);
}

export async function restoreConversations(conversationIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('restore_conversations', {
    p_conversation_ids: conversationIds,
  });
  if (error) throw toDataError(error, 'messages.deleteFailed');
  return Number((data as { restored?: number } | null)?.restored ?? 0);
}

/** Sohbet geçmişini yalnız bu kullanıcı için temizler; sohbet listede kalır. */
export async function clearConversationHistory(conversationId: string): Promise<number> {
  const { data, error } = await supabase.rpc('clear_conversation_history', {
    p_conversation_id: conversationId,
  });
  if (error) throw toDataError(error, 'rooms.clearHistoryFailed');
  return Number((data as { cleared?: number } | null)?.cleared ?? 0);
}

export async function searchMessages(
  query: string,
  conversationId?: string
): Promise<{ conversationId: string; message: ChatMessage }[]> {
  const { data, error } = await supabase.rpc('search_messages', {
    p_query: query,
    p_conversation_id: conversationId ?? null,
    p_limit: 30,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as { conversation_id: string; message: RawMessage }[]).map((row) => ({
    conversationId: row.conversation_id,
    message: parseMessage(row.message),
  }));
}

export async function putTranslation(messageId: string, language: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('put_message_translation', {
    p_message_id: messageId,
    p_language: language,
    p_body: body,
  });
  if (error) throw toDataError(error, 'messages.translateFailed');
}

/** Worker'da hiç çeviri sağlayıcısı kullanılamıyor (bakiye/kota/timeout). */
export class TranslationUnavailableError extends Error {
  constructor() {
    super('translation_unavailable');
    this.name = 'TranslationUnavailableError';
  }
}

export async function translateText(
  text: string,
  target: string,
  context?: string[],
  options?: { force?: boolean }
): Promise<string> {
  try {
    const data = await mediaApiFetch<{ translation?: string }>('/messages/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text,
        target,
        ...(context && context.length > 0 ? { context } : {}),
        // Kullanıcının kendi dokunuşu: sunucu tarafındaki önbellekler kırılır ve
        // taze çeviri onların yerine yazılır.
        ...(options?.force ? { force: true } : {}),
      }),
    });
    if (!data.translation) throw new DataError('messages.translateFailed');
    return data.translation;
  } catch (error) {
    // Kapasite hatası ayrı tipte döner: çağıran kuyruğu durdurup bekler,
    // diğer hatalar tek mesajlık başarısızlıktır.
    if (
      error instanceof ApiError &&
      (error.status === 503 || error.status === 429 || error.message === 'translation_unavailable')
    ) {
      throw new TranslationUnavailableError();
    }
    throw toDataError(error, 'messages.translateFailed');
  }
}

/**
 * Tek kullanımlık (view once) ek: sunucu URL'yi yalnızca bu RPC ile, ilk açışta
 * döndürür ve görüntüleme kaydını yazar. İkinci açışta `already_viewed` hatası
 * gelir. Gönderen kendi tek kullanımlık ekini bu yoldan açamaz.
 */
export async function openViewOnceAttachment(attachmentId: string): Promise<MessageAttachment> {
  const { data, error } = await supabase.rpc('open_view_once_attachment', {
    p_attachment_id: attachmentId,
  });
  if (error) throw toMessageError(error, 'messages.viewOnceOpenFailed');
  const raw = data as {
    id?: string;
    kind?: MessageAttachment['kind'];
    url?: string | null;
    file_name?: string | null;
    content_type?: string | null;
    size_bytes?: number | null;
    duration_ms?: number | null;
    width?: number | null;
    height?: number | null;
  } | null;
  if (!raw?.url || !raw.id || !raw.kind) {
    throw new DataError('messages.viewOnceOpenFailed');
  }
  return {
    id: raw.id,
    kind: raw.kind,
    url: raw.url,
    fileName: raw.file_name ?? null,
    contentType: raw.content_type ?? null,
    sizeBytes: raw.size_bytes ?? null,
    durationMs: raw.duration_ms ?? null,
    width: raw.width ?? null,
    height: raw.height ?? null,
    metadata: null,
    viewOnce: true,
    viewed: true,
  };
}

/**
 * Alıcı görüntüleyiciyi kapattığında tek kullanımlık eki sunucuda tüketir:
 * ek satırı ve görüntüleme kaydı silinir, R2 temizliği kuyruğa alınır, mesaj
 * boş kaldıysa iki taraftan da kaldırılır. Çağrı idempotenttir.
 */
export async function consumeViewOnceAttachment(
  attachmentId: string
): Promise<{ messageDeleted: boolean }> {
  // İdempotenttir: kısa ağ kesintisinde sunucudaki silme tamamlanana kadar
  // birkaç kez denenir; böylece karşı taraftaki kopya da gecikmeden kalkar.
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await supabase.rpc('consume_view_once_attachment', {
      p_attachment_id: attachmentId,
    });
    if (!error) {
      const row = (data ?? {}) as { message_deleted?: boolean };
      return { messageDeleted: Boolean(row.message_deleted) };
    }
    if (attempt === maxAttempts - 1) {
      throw toMessageError(error, 'messages.viewOnceOpenFailed');
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  return { messageDeleted: false };
}

export type { OutgoingAttachment };
