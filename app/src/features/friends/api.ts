import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { toFeedError } from '@/features/feed/api';
import { parseAvatarCharacter } from '@/features/avatarBuilder/catalog';
import type {
  FriendItem,
  FriendKindPendingDirection,
  FriendListKind,
  FriendState,
  FriendStateResult,
  ProfileRelation,
  RelationKind,
} from './types';

interface RawFriendItem {
  request_id?: string;
  user_id?: string;
  username?: string;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  avatar_character?: unknown;
  /** Bazı RPC'ler `relation_kind`, profile_relations ise `kind` döndürür. */
  relation_kind?: string | null;
  kind?: string | null;
  created_at?: string | null;
  since?: string | null;
  is_online?: boolean | null;
  last_seen_at?: string | null;
  has_story?: boolean | null;
  story_unseen?: boolean | null;
  story_first_id?: string | null;
  restricted?: boolean | null;
}

function parseRelationKind(value: unknown): RelationKind | null {
  return value === 'friend' || value === 'dost' || value === 'partner' ? value : null;
}

function mapFriend(raw: RawFriendItem): FriendItem {
  return {
    requestId: raw.request_id ?? '',
    userId: raw.user_id ?? '',
    username: raw.username ?? '',
    firstName: raw.first_name ?? null,
    lastName: raw.last_name ?? null,
    avatarUrl: raw.avatar_url ?? null,
    avatarCharacter: parseAvatarCharacter(raw.avatar_character),
    relationKind: parseRelationKind(raw.relation_kind),
    createdAt: raw.created_at ?? raw.since ?? null,
    isOnline: Boolean(raw.is_online),
    lastSeenAt: raw.last_seen_at ?? null,
    hasStory: Boolean(raw.has_story),
    storyUnseen: Boolean(raw.story_unseen),
    storyFirstId: raw.story_first_id ?? null,
    restricted: Boolean(raw.restricted),
  };
}

function parseStateResult(
  raw: {
    state?: string;
    request_id?: string | null;
    kind?: string | null;
    pending_kind?: string | null;
    pending_direction?: string | null;
  } | null,
  fallback: FriendState
): FriendStateResult {
  const data = raw ?? {};
  const state = (['none', 'outgoing', 'incoming', 'friends', 'self', 'blocked'] as FriendState[]).includes(
    data.state as FriendState
  )
    ? (data.state as FriendState)
    : fallback;
  const pendingKind = parseRelationKind(data.pending_kind);
  const pendingDirection: FriendKindPendingDirection | null =
    pendingKind && (data.pending_direction === 'incoming' || data.pending_direction === 'outgoing')
      ? data.pending_direction
      : null;
  return {
    state,
    requestId: data.request_id ?? null,
    kind: parseRelationKind(data.kind),
    pendingKind: pendingDirection ? pendingKind : null,
    pendingDirection,
  };
}

export async function fetchFriendState(otherId: string): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_state', { p_other_id: otherId });
  if (error) throw toFeedError(error, 'friends.errors.load');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'none');
}

export async function sendFriendRequest(targetId: string): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_send_request', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.send');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'outgoing');
}

/** Arkadaş / dost / sevgili türüyle istek gönderir (bekleyen istekte türü günceller). */
export async function sendFriendRequestKind(
  targetId: string,
  kind: RelationKind
): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_send_request_kind', {
    p_target_id: targetId,
    p_kind: kind,
  });
  if (error) throw toFeedError(error, 'friends.errors.send');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'outgoing');
}

/**
 * Kabul edilmiş ilişkide tür değişikliği ister: yeni tür karşı tarafın onayına
 * gönderilir, ilişki türü onaylanana kadar değişmez.
 */
export async function setFriendKind(otherId: string, kind: RelationKind): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_set_kind', {
    p_other_id: otherId,
    p_kind: kind,
  });
  if (error) throw toFeedError(error, 'friends.errors.kind');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'friends');
}

/** Karşı tarafın gönderdiği ilişki türü isteğini kabul eder ya da reddeder. */
export async function respondFriendKind(otherId: string, accept: boolean): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_respond_kind', {
    p_other_id: otherId,
    p_accept: accept,
  });
  if (error) throw toFeedError(error, 'friends.errors.respond');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'friends');
}

/** Gönderdiğim bekleyen ilişki türü isteğini geri çeker. */
export async function cancelFriendKind(otherId: string): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_cancel_kind', { p_other_id: otherId });
  if (error) throw toFeedError(error, 'friends.errors.cancel');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], 'friends');
}

/**
 * İlişki listesindeki kişilerin ad/soyadları: arama isimle de çalışsın diye
 * profile_relations yanıtındaki kullanıcı kimlikleri üzerinden tek sorguda
 * tamamlanır. Profiller tablosu oturum açmış kullanıcılara okunur; sorgu
 * başarısız olursa yalnızca kullanıcı adıyla arama yapılabilir.
 */
const relationNamesCache = new Map<string, { firstName: string | null; lastName: string | null }>();

async function fetchRelationNames(ids: string[]): Promise<void> {
  const missing = Array.from(new Set(ids)).filter(
    (id) => id.length > 0 && !relationNamesCache.has(id)
  );
  if (missing.length === 0) return;
  const chunks: string[][] = [];
  for (let index = 0; index < missing.length; index += 150) {
    chunks.push(missing.slice(index, index + 150));
  }
  const results = await Promise.all(
    chunks.map((chunk) =>
      supabase.from('profiles').select('id, first_name, last_name').in('id', chunk)
    )
  );
  for (const { data, error } of results) {
    if (error || !Array.isArray(data)) continue;
    const rows = data as {
      id?: string;
      first_name?: string | null;
      last_name?: string | null;
    }[];
    for (const row of rows) {
      if (!row.id) continue;
      relationNamesCache.set(row.id, {
        firstName: row.first_name ?? null,
        lastName: row.last_name ?? null,
      });
    }
  }
}

/** Bir profilin kabul edilmiş ilişkileri ("Dostlar" kartı ve ilişkiler sayfası). */
export async function fetchProfileRelations(userId: string): Promise<ProfileRelation[]> {
  const { data, error } = await supabase.rpc('profile_relations', { p_user_id: userId });
  if (error) throw toFeedError(error, 'friends.errors.load');
  const raw = (data ?? {}) as { items?: RawFriendItem[] };
  if (!Array.isArray(raw.items)) return [];
  const items = raw.items
    .map((item) => {
      const kind = parseRelationKind(item.relation_kind ?? item.kind);
      if (!kind || !item.user_id || !item.username) return null;
      const mapped: ProfileRelation = {
        userId: item.user_id,
        username: item.username,
        firstName: item.first_name ?? relationNamesCache.get(item.user_id)?.firstName ?? null,
        lastName: item.last_name ?? relationNamesCache.get(item.user_id)?.lastName ?? null,
        avatarUrl: item.avatar_url ?? null,
        avatarCharacter: parseAvatarCharacter(item.avatar_character),
        kind,
        since: item.since ?? null,
      };
      return mapped;
    })
    .filter((item): item is ProfileRelation => item !== null);
  // Sunucu ad/soyad döndürmüyorsa (mevcut canlı RPC) adlar tek sorguda tamamlanır.
  if (items.some((item) => item.firstName === null && item.lastName === null)) {
    await fetchRelationNames(items.map((item) => item.userId)).catch(() => undefined);
    return items.map((item) => {
      if (item.firstName !== null || item.lastName !== null) return item;
      const cached = relationNamesCache.get(item.userId);
      return cached ? { ...item, firstName: cached.firstName, lastName: cached.lastName } : item;
    });
  }
  return items;
}

export async function respondFriendRequest(requestId: string, accept: boolean): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_respond', {
    p_request_id: requestId,
    p_accept: accept,
  });
  if (error) throw toFeedError(error, 'friends.errors.respond');
  return parseStateResult(data as Parameters<typeof parseStateResult>[0], accept ? 'friends' : 'none');
}

export async function cancelFriendRequest(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('friend_cancel', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.cancel');
}

export async function removeFriend(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('friend_remove', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.remove');
}

/**
 * Sessiz kısıt: kısıtlanan kişi sana mesaj atamaz, seni arayamaz; arkadaşlık
 * ve sohbet geçmişi korunur, kısıtlandığı kendisine bildirilmez.
 */
export async function restrictContact(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('restrict_contact', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.restrict');
}

export async function unrestrictContact(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('unrestrict_contact', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.unrestrict');
}

export async function setFriendRequestPush(enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_friend_request_push', { p_enabled: enabled });
  if (error) throw toFeedError(error, 'friends.errors.load');
}

export async function fetchFriendList(kind: FriendListKind): Promise<FriendItem[]> {
  const { data, error } = await supabase.rpc('friend_list', { p_kind: kind });
  if (error) throw toFeedError(error, 'friends.errors.load');
  const raw = (data ?? {}) as { items?: RawFriendItem[] };
  return Array.isArray(raw.items) ? raw.items.map(mapFriend).filter((item) => item.userId) : [];
}

/**
 * Arkadaşlık satırlarındaki değişiklikleri dinler (RLS yalnızca kendi satırlarını gönderir).
 * Tek bir Realtime kanalı paylaşılır: aynı konu adıyla ikinci kez `.on()` eklemek
 * (kanal zaten subscribe edilmişse) hata verdiği için dinleyiciler kayıt defterinde tutulur.
 */
let friendshipsChannel: RealtimeChannel | null = null;
let friendshipsSubscribers = 0;
const friendshipsListeners = new Set<() => void>();

export function subscribeFriendships(onChange: () => void): () => void {
  friendshipsListeners.add(onChange);
  if (!friendshipsChannel) {
    friendshipsChannel = supabase
      .channel(realtimeTopic('friendships-live'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
        friendshipsListeners.forEach((listener) => listener());
      })
      .subscribe();
  }
  friendshipsSubscribers += 1;

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    friendshipsListeners.delete(onChange);
    friendshipsSubscribers -= 1;
    if (friendshipsSubscribers === 0 && friendshipsChannel) {
      const channel = friendshipsChannel;
      friendshipsChannel = null;
      void supabase.removeChannel(channel);
    }
  };
}
