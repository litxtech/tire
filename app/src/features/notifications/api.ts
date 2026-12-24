import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  NotificationActor,
  NotificationItem,
  NotificationKind,
  NotificationSettings,
  NotificationSettingsPatch,
} from './types';

interface RawNotificationItem {
  id: string;
  kind: NotificationKind;
  created_at: string;
  read_at: string | null;
  group_key: string | null;
  preview_url: string | null;
  actor_id: string | null;
  actor_username: string | null;
  actor_first_name: string | null;
  actor_last_name: string | null;
  actor_avatar_url: string | null;
  data: Record<string, unknown> | null;
}

interface RawSettings {
  likes?: boolean;
  comments?: boolean;
  friend_requests?: boolean;
  profile_views?: boolean;
  messages?: boolean;
  calls?: boolean;
  tasks?: boolean;
  finance?: boolean;
  private_photo_sales?: boolean;
  gifts?: boolean;
  weekly_wealth?: boolean;
  announcements?: boolean;
}

function mapActor(raw: RawNotificationItem): NotificationActor | null {
  if (!raw.actor_id || !raw.actor_username) return null;
  return {
    id: raw.actor_id,
    username: raw.actor_username,
    firstName: raw.actor_first_name,
    lastName: raw.actor_last_name,
    avatarUrl: raw.actor_avatar_url,
  };
}

function mapItem(raw: RawNotificationItem): NotificationItem {
  return {
    id: raw.id,
    kind: raw.kind,
    createdAt: raw.created_at,
    readAt: raw.read_at,
    groupKey: raw.group_key,
    previewUrl: raw.preview_url,
    actor: mapActor(raw),
    data: raw.data ?? {},
  };
}

export async function listNotifications(
  before?: string | null,
  limit = 40
): Promise<{ items: NotificationItem[]; unread: number }> {
  const { data, error } = await supabase.rpc('notifications_list', {
    p_limit: limit,
    p_before: before ?? null,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = (data ?? {}) as { items?: RawNotificationItem[]; unread?: number };
  return {
    items: (raw.items ?? []).map(mapItem),
    unread: Number(raw.unread ?? 0),
  };
}

export async function fetchUnreadNotifications(): Promise<number> {
  const { data, error } = await supabase.rpc('notifications_unread_count');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return Number(data ?? 0);
}

/**
 * Uygulama ikonu rozeti için tek toplam: okunmamış bildirim merkezi satırları
 * + okunmamış sohbet mesajları. Mesajlar merkeze yazılmadığı için yalnızca
 * notifications_unread_count rozeti eksik bırakıyordu.
 */
export async function fetchBadgeTotal(): Promise<number> {
  const { data, error } = await supabase.rpc('unread_badge_total');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return Number(data ?? 0);
}

export async function markNotificationsRead(ids?: string[] | null): Promise<number> {
  const { data, error } = await supabase.rpc('notifications_mark_read', {
    p_ids: ids ?? null,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
  return Number(data ?? 0);
}

export async function deleteNotifications(
  ids: string[]
): Promise<{ deleted: number; unread: number }> {
  const { data, error } = await supabase.rpc('notifications_delete', { p_ids: ids });
  if (error) throw toDataError(error, 'errors.saveFailed');
  const raw = (data ?? {}) as { deleted?: number; unread?: number };
  return { deleted: Number(raw.deleted ?? 0), unread: Number(raw.unread ?? 0) };
}

/** Sunucudaki tercih demetini arayüz modeline çevirir; eksik alan açık kabul edilir. */
function mapSettings(raw: RawSettings): NotificationSettings {
  return {
    likes: raw.likes ?? true,
    comments: raw.comments ?? true,
    friendRequests: raw.friend_requests ?? true,
    profileViews: raw.profile_views ?? true,
    messages: raw.messages ?? true,
    calls: raw.calls ?? true,
    tasks: raw.tasks ?? true,
    finance: raw.finance ?? true,
    privatePhotoSales: raw.private_photo_sales ?? true,
    gifts: raw.gifts ?? true,
    weeklyWealth: raw.weekly_wealth ?? true,
    announcements: raw.announcements ?? true,
  };
}

export async function fetchNotificationSettings(): Promise<NotificationSettings> {
  const { data, error } = await supabase.rpc('get_notification_settings');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return mapSettings((data ?? {}) as RawSettings);
}

function patchPayload(patch: NotificationSettingsPatch): Record<string, boolean> {
  const raw: Record<string, boolean> = {};
  if (patch.likes !== undefined) raw.likes = patch.likes;
  if (patch.comments !== undefined) raw.comments = patch.comments;
  if (patch.friendRequests !== undefined) raw.friend_requests = patch.friendRequests;
  if (patch.profileViews !== undefined) raw.profile_views = patch.profileViews;
  if (patch.messages !== undefined) raw.messages = patch.messages;
  if (patch.calls !== undefined) raw.calls = patch.calls;
  if (patch.tasks !== undefined) raw.tasks = patch.tasks;
  if (patch.finance !== undefined) raw.finance = patch.finance;
  if (patch.privatePhotoSales !== undefined) raw.private_photo_sales = patch.privatePhotoSales;
  if (patch.gifts !== undefined) raw.gifts = patch.gifts;
  if (patch.weeklyWealth !== undefined) raw.weekly_wealth = patch.weeklyWealth;
  if (patch.announcements !== undefined) raw.announcements = patch.announcements;
  return raw;
}

export async function updateNotificationSettings(
  patch: NotificationSettingsPatch
): Promise<NotificationSettings> {
  const { data, error } = await supabase.rpc('set_notification_settings', {
    p_patch: patchPayload(patch),
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
  return mapSettings((data ?? {}) as RawSettings);
}
