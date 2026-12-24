import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { toFeedError } from '@/features/feed/api';
import type { FriendItem, FriendListKind, FriendState, FriendStateResult } from './types';

interface RawFriendItem {
  request_id?: string;
  user_id?: string;
  username?: string;
  avatar_url?: string | null;
  created_at?: string | null;
  since?: string | null;
}

function mapFriend(raw: RawFriendItem): FriendItem {
  return {
    requestId: raw.request_id ?? '',
    userId: raw.user_id ?? '',
    username: raw.username ?? '',
    avatarUrl: raw.avatar_url ?? null,
    createdAt: raw.created_at ?? raw.since ?? null,
  };
}

export async function fetchFriendState(otherId: string): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_state', { p_other_id: otherId });
  if (error) throw toFeedError(error, 'friends.errors.load');
  const raw = (data ?? {}) as { state?: string; request_id?: string | null };
  const state = (['none', 'outgoing', 'incoming', 'friends', 'self', 'blocked'] as FriendState[]).includes(
    raw.state as FriendState
  )
    ? (raw.state as FriendState)
    : 'none';
  return { state, requestId: raw.request_id ?? null };
}

export async function sendFriendRequest(targetId: string): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_send_request', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.send');
  const raw = (data ?? {}) as { state?: string; request_id?: string | null };
  return { state: (raw.state as FriendState) ?? 'outgoing', requestId: raw.request_id ?? null };
}

export async function respondFriendRequest(requestId: string, accept: boolean): Promise<FriendStateResult> {
  const { data, error } = await supabase.rpc('friend_respond', {
    p_request_id: requestId,
    p_accept: accept,
  });
  if (error) throw toFeedError(error, 'friends.errors.respond');
  const raw = (data ?? {}) as { state?: string; request_id?: string | null };
  return { state: (raw.state as FriendState) ?? (accept ? 'friends' : 'none'), requestId: raw.request_id ?? null };
}

export async function cancelFriendRequest(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('friend_cancel', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.cancel');
}

export async function removeFriend(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('friend_remove', { p_target_id: targetId });
  if (error) throw toFeedError(error, 'friends.errors.remove');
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
