import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import { parseMessage, parseRoom, postAgencyMessage, toMessageError } from './api';
import { announceConversationsChanged } from './conversationsSignal';
import type { ChatMessage, ChatRoom, RoomNotifMode, RoomRole } from './types';

/**
 * Ajans/grup odaları istemcisi.
 *
 * Sunucu tarafı sözleşme `20270229640000_agency_group_chats.sql` +
 * `20270229645000_agency_room_post_as_agency.sql` göçlerindedir. Kural: hiçbir
 * yetki istemcide hesaplanmaz — her yanıt `messaging_room_of` politikasının
 * çıktısıdır, anahtarlar olduğu gibi haritalanır.
 */

// ---------------------------------------------------------------------------
// Tipler
// ---------------------------------------------------------------------------

export interface RoomAgency {
  id: string;
  name: string | null;
  slug: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  username: string | null;
  status: string | null;
  verificationStatus: string | null;
}

export interface RoomPerson {
  id: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

/** `group_read_list` satırı: kişi bilgisi + mesajı okuduğu an. */
export interface RoomReaderPerson extends RoomPerson {
  readAt: string | null;
}

export interface RoomMember {
  userId: string;
  role: RoomRole | null;
  notifMode: RoomNotifMode;
  muteUntil: string | null;
  muted: boolean;
  joinedAt: string | null;
  leftAt: string | null;
  bannedAt: string | null;
  isMe: boolean;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
  online: boolean;
  lastSeenAt: string | null;
}

export interface RoomSearchUser {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
  role: RoomRole | null;
  inRoom: boolean;
  banned: boolean;
  left: boolean;
}

/** Yeni bireysel grup kurarken üye seçimi için kişi adayı. */
export interface GroupMemberSearchCandidate {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
}

export interface RoomPin {
  messageId: string;
  pinnedAt: string | null;
  pinnedBy: string | null;
}

export interface RoomInfo {
  room: ChatRoom;
  agency: RoomAgency | null;
  /** Ajans odasının sahibi kişi; ajans odası değilse ya da sahip yoksa null. */
  agencyOwner: RoomPerson | null;
  owner: RoomPerson | null;
  admins: RoomPerson[];
  pins: RoomPin[];
}

/** `group_rooms` satırı: panel/oda seçici kartı. */
export interface RoomCard {
  conversationId: string;
  kind: 'group' | 'agency';
  title: string;
  avatarUrl: string | null;
  isPrimary: boolean;
  archived: boolean;
  createdAt: string | null;
  lastMessageAt: string | null;
  memberCount: number;
  memberLimit: number;
  myRole: RoomRole | null;
  unreadCount: number;
}

export interface RoomMemberResult {
  conversationId: string;
  myRole: RoomRole | null;
  total: number;
  members: RoomMember[];
}

/** "Ajans olarak yaz" anahtarının dürüst durumu. */
export interface AsAgencyStatus {
  allowed: boolean;
  reason: string | null;
  agencyId: string | null;
  agencyName: string | null;
  agencyLogoUrl: string | null;
  agencyUserId: string | null;
  identityInRoom: boolean;
  dailyCap: number;
  dailyUsed: number;
  minSeconds: number;
  myRank: number;
}

export type RoomAddState =
  | 'added'
  | 'promoted'
  | 'existing'
  | 'revived'
  | 'banned'
  | 'left'
  | 'overflow'
  | 'unavailable'
  | 'not_affiliated'
  | 'skipped'
  | 'gender_blocked'
  | 'missing_room';

// ---------------------------------------------------------------------------
// Ham satır yardımcıları
// ---------------------------------------------------------------------------

function str(value: unknown, fallback: string | null = null): string | null {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const ROLES: RoomRole[] = ['owner', 'admin', 'member', 'guest'];

function role(value: unknown): RoomRole | null {
  const r = String(value ?? '');
  return ROLES.includes(r as RoomRole) ? (r as RoomRole) : null;
}

const MODES: RoomNotifMode[] = ['all', 'mentions', 'mute'];

function mode(value: unknown, fallback: RoomNotifMode = 'all'): RoomNotifMode {
  const m = String(value ?? '');
  return MODES.includes(m as RoomNotifMode) ? (m as RoomNotifMode) : fallback;
}

type Raw = Record<string, unknown>;

function parsePerson(raw: Raw | null | undefined): RoomPerson | null {
  if (!raw || !raw.id) return null;
  return {
    id: String(raw.id),
    username: str(raw.username),
    firstName: str(raw.first_name),
    lastName: str(raw.last_name),
    avatarUrl: str(raw.avatar_url),
  };
}

function parseAgency(raw: Raw | null | undefined): RoomAgency | null {
  if (!raw || !raw.id) return null;
  return {
    id: String(raw.id),
    name: str(raw.name),
    slug: str(raw.slug),
    logoUrl: str(raw.logo_url),
    coverUrl: str(raw.cover_url),
    username: str(raw.username),
    status: str(raw.status),
    verificationStatus: str(raw.verification_status),
  };
}

function parseMember(raw: Raw): RoomMember {
  return {
    userId: String(raw.user_id),
    role: role(raw.role),
    notifMode: mode(raw.notif_mode),
    muteUntil: str(raw.mute_until),
    muted: Boolean(raw.muted),
    joinedAt: str(raw.joined_at),
    leftAt: str(raw.left_at),
    bannedAt: str(raw.banned_at),
    isMe: Boolean(raw.is_me),
    username: String(raw.username ?? ''),
    firstName: str(raw.first_name),
    lastName: str(raw.last_name),
    avatarUrl: str(raw.avatar_url),
    countryCode: str(raw.country_code),
    identityVerified: Boolean(raw.identity_verified),
    online: Boolean(raw.online),
    lastSeenAt: str(raw.last_seen_at),
  };
}

/** Oda RPC'leri hata durumunda `null` dönebilir; sessiz "boş" yerine hata veriri. */
async function call(
  fn: string,
  args: Record<string, unknown>,
  fallback: TranslationKey = 'rooms.loadFailed'
): Promise<Raw | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toMessageError(error, fallback);
  return (data ?? null) as Raw | null;
}

// ---------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------

export async function fetchRoomInfo(conversationId: string): Promise<RoomInfo | null> {
  const data = await call('group_info', { p_conversation_id: conversationId });
  const room = parseRoom((data?.room ?? null) as Raw, conversationId);
  if (!room) return null;
  const agency = parseAgency(data?.agency as Raw);
  if (agency) {
    // Ajans kartı logoyu kök URL'e göre verir; https dışında logo çizilmez.
    if (agency.logoUrl && !agency.logoUrl.startsWith('https://')) agency.logoUrl = null;
    room.agencyName = room.agencyName ?? agency.name;
    room.agencyLogoUrl = room.agencyLogoUrl ?? agency.logoUrl;
    room.agencySlug = room.agencySlug ?? agency.slug;
    room.agencyUsername = room.agencyUsername ?? agency.username;
  }
  return {
    room,
    agency,
    agencyOwner: parsePerson(data?.agency_owner as Raw),
    owner: parsePerson(data?.owner as Raw),
    admins: Array.isArray(data?.admins) ? (data!.admins as Raw[]).map((r) => parsePerson(r)).filter(Boolean) as RoomPerson[] : [],
    pins: Array.isArray(data?.pins)
      ? (data!.pins as Raw[]).map((p) => ({
          messageId: String(p.message_id ?? ''),
          pinnedAt: str(p.pinned_at),
          pinnedBy: str(p.pinned_by),
        }))
      : [],
  };
}

export async function fetchRoomMembers(
  conversationId: string,
  options: { q?: string; limit?: number; offset?: number } = {}
): Promise<RoomMemberResult> {
  const data = await call('group_members', {
    p_conversation_id: conversationId,
    p_q: options.q ?? null,
    p_limit: options.limit ?? 100,
    p_offset: options.offset ?? 0,
  });
  const out = (data?.result ?? data) as Raw | null;
  // Gruptan ayrılan/çıkarılan satırlar (left_at dolu) üye listesinde hiç görünmez.
  const members = Array.isArray(out?.members)
    ? (out!.members as Raw[]).map(parseMember).filter((member) => !member.leftAt)
    : [];
  return {
    conversationId,
    myRole: role(out?.my_role ?? (out?.room as Raw | undefined)?.role),
    total: num(out?.total, members.length),
    members,
  };
}

/**
 * Odaya üye eklerken kullanıcı arama (`group_search_users`).
 * Yalnız oda moderatörü/sahibi çağırabilir; sunucu ajans odalarında ajansla
 * ilişkili olmayan hesapları zaten süzer. Sorgu en az 2 karakter olmalıdır.
 */
export async function searchRoomUsers(
  conversationId: string,
  query: string,
  limit = 20
): Promise<RoomSearchUser[]> {
  const data = await call(
    'group_search_users',
    { p_conversation_id: conversationId, p_query: query.trim(), p_limit: limit },
    'rooms.loadFailed'
  );
  const rows = Array.isArray(data?.users) ? (data!.users as Raw[]) : [];
  return rows.map((row) => ({
    id: String(row.id),
    username: String(row.username ?? ''),
    firstName: str(row.first_name),
    lastName: str(row.last_name),
    avatarUrl: str(row.avatar_url),
    countryCode: str(row.country_code),
    identityVerified: Boolean(row.identity_verified),
    role: role(row.role),
    inRoom: Boolean(row.in_room),
    banned: Boolean(row.banned),
    left: Boolean(row.left),
  }));
}

/**
 * Yeni bireysel grup kurarken üye arama (`group_member_search`).
 *
 * Keşfet aramasından farklı olarak cinsiyet, keşfedilebilirlik, fiyat veya
 * yaş doğrulama kapısı uygulamaz: hesabı aktif ve silinmemiş tüm kullanıcılar
 * (erkek/kadın fark etmeksizin) sonuçlara girer. Sunucu kendini ve resmi Sigo
 * hesabını zaten dışarıda bırakır; sorgu en az 2 karakter olmalıdır.
 */
export async function searchGroupMemberCandidates(
  query: string,
  limit = 20
): Promise<GroupMemberSearchCandidate[]> {
  const data = await call(
    'group_member_search',
    { p_query: query.trim(), p_limit: limit },
    'rooms.loadFailed'
  );
  const rows = Array.isArray(data?.users) ? (data!.users as Raw[]) : [];
  return rows.map((row) => ({
    id: String(row.id),
    username: String(row.username ?? ''),
    firstName: str(row.first_name),
    lastName: str(row.last_name),
    avatarUrl: str(row.avatar_url),
    countryCode: str(row.country_code),
    identityVerified: Boolean(row.identity_verified),
  }));
}

/** Ajansın odaları (ana oda + ek gruplar). Yalnız ajans yöneticisi doldurur. */
export async function fetchAgencyRooms(agencyId: string): Promise<RoomCard[]> {
  const { data, error } = await supabase.rpc('group_rooms', { p_agency_id: agencyId });
  if (error) throw toMessageError(error, 'rooms.loadFailed');
  const rows = Array.isArray(data) ? (data as Raw[]) : Array.isArray((data as Raw)?.rows) ? ((data as Raw).rows as Raw[]) : [];
  return rows.map((row) => ({
    conversationId: String(row.conversation_id),
    kind: row.kind === 'agency' ? 'agency' : 'group',
    title: String(row.title ?? '').trim() || 'Oda',
    avatarUrl: str(row.avatar_url),
    isPrimary: Boolean(row.is_primary),
    archived: Boolean(row.archived),
    createdAt: str(row.created_at),
    lastMessageAt: str(row.last_message_at),
    memberCount: num(row.member_count),
    memberLimit: num(row.member_limit),
    myRole: role(row.my_role),
    unreadCount: num(row.unread_count),
  }));
}

export async function fetchRoomMessages(
  conversationId: string,
  options: { before?: string | null; limit?: number; viewerId?: string | null } = {}
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const { data, error } = await supabase.rpc('get_messages', {
    p_conversation_id: conversationId,
    p_before: options.before ?? null,
    p_limit: options.limit ?? 30,
  });
  if (error) throw toMessageError(error, 'rooms.loadFailed');
  const raw = (data ?? {}) as Raw;
  const rows = Array.isArray(raw.messages) ? (raw.messages as Raw[]) : [];
  return {
    messages: rows
      .filter((row) => !row.view_once_consumed)
      .map((row) => parseMessage(row as never, options.viewerId ?? null)),
    hasMore: Boolean(raw.has_more),
  };
}

export async function fetchRoomFirstUnread(
  conversationId: string
): Promise<{ messageId: string | null; createdAt: string | null; unreadCount: number }> {
  const data = await call('group_first_unread', { p_conversation_id: conversationId }, 'rooms.loadFailed');
  return {
    messageId: data?.message_id ? String(data.message_id) : null,
    createdAt: data?.created_at ? String(data.created_at) : null,
    unreadCount: num(data?.unread_count),
  };
}

/**
 * Görenler listesi (`group_read_list`).
 *
 * İmza iki kimlik ister: oda ve mesaj. Oda kimliği istemcide hiç gönderilmiyordu,
 * bu yüzden PostgREST zorunlu parametreyi eksik görüp yanıtı baştan reddediyor ve
 * arayüz yalnızca "liste alınamadı" gösteriyordu. Sıra artık sözleşmeye uygun.
 *
 * Sunucu listeyi ilgilisinden başkasına vermez (`restricted: true`); çağıran
 * taraf bunu bilerek yerel makbuz çözümüne düşer.
 */
export async function fetchMessageReaders(
  conversationId: string,
  messageId: string
): Promise<{
  readCount: number;
  restricted: boolean;
  members: RoomReaderPerson[];
}> {
  const data = await call(
    'group_read_list',
    { p_conversation_id: conversationId, p_message_id: messageId, p_limit: 100 },
    'rooms.loadFailed'
  );
  const members = Array.isArray(data?.members)
    ? ((data!.members as Raw[])
        .map((r) => {
          const person = parsePerson(r);
          return person ? { ...person, readAt: str(r.read_at) } : null;
        })
        .filter(Boolean) as RoomReaderPerson[])
    : [];
  return {
    readCount: num(data?.read_count),
    restricted: Boolean(data?.restricted),
    members,
  };
}

// ---------------------------------------------------------------------------
// Kurma / katılma
// ---------------------------------------------------------------------------

export interface CreateRoomInput {
  title: string;
  avatarUrl?: string | null;
  agencyId?: string | null;
  memberIds?: string[];
  adminIds?: string[];
  isPrimary?: boolean;
  firstMessage?: string | null;
}

export async function createRoom(input: CreateRoomInput): Promise<{ room: ChatRoom | null; conversationId: string }> {
  const data = await call(
    'group_create',
    {
      p_title: input.title.trim(),
      p_avatar_url: input.avatarUrl ?? null,
      p_agency_id: input.agencyId ?? null,
      p_member_ids: input.memberIds ?? [],
      p_admin_ids: input.adminIds ?? [],
      p_kind: input.agencyId ? 'agency' : 'group',
      p_is_primary: Boolean(input.isPrimary),
      p_message: input.firstMessage?.trim() ? input.firstMessage.trim().slice(0, 4000) : null,
    },
    'rooms.createFailed'
  );
  const conversationId = String(data?.conversation_id ?? '');
  if (conversationId) announceConversationsChanged();
  return { room: parseRoom((data?.room ?? null) as Raw, conversationId), conversationId };
}

/** Ajans panelindeki "Ajans Odası" dokunuşu: ana odayı kur/getir (idempotent). */
export async function ensureAgencyRoom(
  agencyId: string,
  options: { title?: string | null; isPrimary?: boolean } = {}
): Promise<{ conversationId: string; created: boolean; room: ChatRoom | null }> {
  const data = await call(
    'agency_group_create',
    {
      p_agency_id: agencyId,
      p_title: options.title?.trim() ? options.title.trim() : null,
      p_is_primary: options.isPrimary !== false,
    },
    'rooms.createFailed'
  );
  const conversationId = String(data?.conversation_id ?? '');
  if (conversationId) announceConversationsChanged();
  return {
    conversationId,
    created: Boolean(data?.created),
    room: parseRoom((data?.room ?? null) as Raw, conversationId),
  };
}

export async function joinRoomByCode(code: string): Promise<{ conversationId: string; room: ChatRoom | null; state: string }> {
  const data = await call('group_join_by_code', { p_code: code.trim() }, 'rooms.joinFailed');
  const conversationId = String(data?.conversation_id ?? '');
  if (conversationId) announceConversationsChanged();
  return {
    conversationId,
    room: parseRoom((data?.room ?? null) as Raw, conversationId),
    state: String(data?.state ?? ''),
  };
}

/**
 * Grubun paylaşılabilir davet bağlantısı.
 *
 * Bağlantı `sigochat.com/sigo/chat/<oda>?code=<kod>` biçimindedir: uygulama
 * kuruluysa evrensel bağlantı doğrudan uygulamayı açar, değilse web açılış
 * sayfası mağaza rozetlerini gösterir. Kod, mevcut `group_invite_reset`
 * sözleşmesindeki davet kodudur; bağlantı istemcide kurulur.
 */
export function groupInviteLink(conversationId: string, code: string): string {
  return `https://sigochat.com/sigo/chat/${conversationId}?code=${encodeURIComponent(code.trim())}`;
}

export async function resetRoomInvite(conversationId: string): Promise<{ code: string; shareUrl: string }> {
  const data = await call('group_invite_reset', { p_conversation_id: conversationId }, 'rooms.inviteFailed');
  return { code: String(data?.invite_code ?? ''), shareUrl: String(data?.share_url ?? '') };
}

// ---------------------------------------------------------------------------
// Kadro
// ---------------------------------------------------------------------------

export async function addRoomMembers(
  conversationId: string,
  userIds: string[],
  r: 'admin' | 'member' | 'guest' = 'member'
): Promise<{ userId: string; state: RoomAddState }[]> {
  const data = await call(
    'group_add_members',
    { p_conversation_id: conversationId, p_user_ids: userIds, p_role: r },
    'rooms.addFailed'
  );
  const rows = Array.isArray(data?.result) ? (data!.result as Raw[]) : [];
  return rows.map((row) => ({ userId: String(row.user_id), state: String(row.state ?? 'skipped') as RoomAddState }));
}

export async function removeRoomMember(
  conversationId: string,
  userId: string,
  ban = false,
  reason?: string | null
): Promise<void> {
  await call(
    'group_remove_member',
    { p_conversation_id: conversationId, p_user_id: userId, p_ban: ban, p_reason: reason ?? null },
    'rooms.removeFailed'
  );
}

export async function unbanRoomMember(conversationId: string, userId: string): Promise<void> {
  await call('group_unban', { p_conversation_id: conversationId, p_user_id: userId }, 'rooms.removeFailed');
}

export async function setRoomMemberRole(
  conversationId: string,
  userId: string,
  next: 'owner' | 'admin' | 'member' | 'guest'
): Promise<void> {
  await call('group_set_role', { p_conversation_id: conversationId, p_user_id: userId, p_role: next }, 'rooms.roleFailed');
}

export async function muteRoomMember(
  conversationId: string,
  options: { userId?: string | null; until?: string | null; forever?: boolean } = {}
): Promise<string | null> {
  const data = await call(
    'group_mute',
    {
      p_conversation_id: conversationId,
      p_user_id: options.userId ?? null,
      p_until: options.until ?? null,
      p_forever: Boolean(options.forever),
    },
    'rooms.muteFailed'
  );
  return data?.mute_until ? String(data.mute_until) : null;
}

export async function leaveRoom(conversationId: string): Promise<string | null> {
  const data = await call('group_leave', { p_conversation_id: conversationId }, 'rooms.leaveFailed');
  announceConversationsChanged();
  return data?.transferred_to ? String(data.transferred_to) : null;
}

/**
 * Sohbet geçmişini yalnız bu kullanıcı için temizler (grup/DM fark etmez).
 * Odadan ayrılmaz, oda listelerde kalır; diğer üyeler etkilenmez.
 */
export async function clearRoomHistory(conversationId: string): Promise<number> {
  const data = await call(
    'clear_conversation_history',
    { p_conversation_id: conversationId },
    'rooms.clearHistoryFailed'
  );
  return Number(data?.cleared ?? 0);
}

export async function setRoomNotifMode(conversationId: string, next: RoomNotifMode): Promise<void> {
  await call('group_set_notif_mode', { p_conversation_id: conversationId, p_mode: next }, 'rooms.settingsFailed');
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

export async function renameRoom(
  conversationId: string,
  title: string,
  avatarUrl?: string | null
): Promise<ChatRoom | null> {
  const data = await call(
    'group_rename',
    { p_conversation_id: conversationId, p_title: title.trim(), p_avatar_url: avatarUrl ?? null },
    'rooms.settingsFailed'
  );
  return parseRoom((data?.room ?? null) as Raw, conversationId);
}

export interface RoomSettingsPatch {
  canSend?: 'all' | 'members' | 'admins';
  slowModeSeconds?: number;
  allowMedia?: boolean;
  allowMemberList?: boolean;
  announcementOnly?: boolean;
  /** Yalnız "Sigo Yayıncılar" odası: erkek yükleme önerileri şeridi. */
  publisherSuggestions?: boolean;
  memberLimit?: number;
  /** Ajans damgalı balonların rengi; `ROOM_BUBBLE_COLORS` anahtarı. */
  bubbleColor?: string;
}

export async function updateRoomSettings(
  conversationId: string,
  patch: RoomSettingsPatch
): Promise<ChatRoom | null> {
  const payload: Raw = {};
  if (patch.canSend) payload.can_send = patch.canSend;
  if (patch.slowModeSeconds !== undefined) payload.slow_mode_seconds = Math.max(0, Math.floor(patch.slowModeSeconds));
  if (patch.allowMedia !== undefined) payload.allow_media = patch.allowMedia;
  if (patch.allowMemberList !== undefined) payload.allow_member_list = patch.allowMemberList;
  if (patch.announcementOnly !== undefined) payload.announcement_only = patch.announcementOnly;
  if (patch.publisherSuggestions !== undefined) payload.publisher_suggestions = patch.publisherSuggestions;
  if (patch.memberLimit !== undefined) payload.member_limit = Math.max(1, Math.floor(patch.memberLimit));
  if (patch.bubbleColor) payload.bubble_color = patch.bubbleColor;
  const data = await call(
    'group_update_settings',
    { p_conversation_id: conversationId, p_patch: payload },
    'rooms.settingsFailed'
  );
  return parseRoom((data?.room ?? null) as Raw, conversationId);
}

export async function archiveRoom(conversationId: string, archive: boolean): Promise<void> {
  await call('group_archive', { p_conversation_id: conversationId, p_archive: archive }, 'rooms.settingsFailed');
}

export async function pinRoomMessage(conversationId: string, messageId: string): Promise<void> {
  await call('group_pin', { p_conversation_id: conversationId, p_message_id: messageId }, 'rooms.pinFailed');
}

export async function unpinRoomMessage(conversationId: string, messageId: string): Promise<void> {
  await call('group_unpin', { p_conversation_id: conversationId, p_message_id: messageId }, 'rooms.pinFailed');
}

// ---------------------------------------------------------------------------
// Ajans adına yazma (karar: sahip + yönetici, açık anahtar)
// ---------------------------------------------------------------------------

export async function fetchAsAgencyStatus(conversationId: string): Promise<AsAgencyStatus | null> {
  const data = await call('group_as_agency_status', { p_conversation_id: conversationId }, 'rooms.loadFailed');
  if (!data) return null;
  return {
    allowed: Boolean(data.allowed),
    reason: str(data.reason),
    agencyId: str(data.agency_id),
    agencyName: str(data.agency_name),
    agencyLogoUrl: str(data.agency_logo_url),
    agencyUserId: str(data.agency_user_id),
    identityInRoom: Boolean(data.identity_in_room),
    dailyCap: num(data.daily_cap, 20),
    dailyUsed: num(data.daily_used),
    minSeconds: num(data.min_seconds, 3),
    myRank: num(data.my_rank),
  };
}

/**
 * Ajans kimliğiyle metin gönderir. Tek gerçek uygulama `api.postAgencyMessage`;
 * burası yalnızca eski çağrı imzasını koruyan ince bir katmandır. Gönderim
 * kuyruğa da girebildiği için (`QueuedMessage.asAgency`) iki yolun aynı sözleşmeyi
 * kullanması şarttır — yoksa çevrimdışı yeniden denemelerde kimlik kaybolur.
 */
export async function postAsAgency(
  conversationId: string,
  clientId: string,
  body: string,
  replyToId?: string | null,
  viewerId?: string | null
): Promise<ChatMessage> {
  return postAgencyMessage({
    conversationId,
    clientId,
    body,
    kind: 'text',
    replyToId: replyToId ?? null,
    createdAt: new Date().toISOString(),
    attempts: 0,
  }, viewerId ?? null);
}
