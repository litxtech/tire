import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  GiftLeaderboard,
  GiftLeaderboardEntry,
  PushPreferences,
  RawGiftLeaderboard,
  RawLeaderboard,
  RawWeek,
  WealthEntry,
  WealthLeaderboard,
  WealthWeek,
} from './types';

function mapEntry(raw: RawLeaderboard['me'] | RawLeaderboard['entries'][number]): WealthEntry | null {
  if (!raw) return null;
  return {
    rank: Number(raw.rank),
    userId: raw.user_id ?? null,
    username: raw.username,
    avatarUrl: raw.avatar_url,
    coins: Number(raw.coins),
    levelCode: raw.level_code,
    levelName: raw.level_name,
  };
}

function mapLeaderboard(raw: RawLeaderboard): WealthLeaderboard {
  return {
    weekStart: raw.week_start,
    weekEnd: raw.week_end,
    isCurrent: raw.is_current,
    isFinalized: raw.is_finalized,
    participantCount: raw.participant_count,
    totalCoins: Number(raw.total_coins),
    entries: (raw.entries ?? []).map((entry) => mapEntry(entry)).filter((entry): entry is WealthEntry => Boolean(entry)),
    me: mapEntry(raw.me),
    settingsEnabled: raw.settings_enabled,
  };
}

export async function fetchWealthLeaderboard(week?: string | null): Promise<WealthLeaderboard> {
  const { data, error } = await supabase.rpc('get_wealth_leaderboard', { p_week: week ?? null });
  if (error) throw toDataError(error, 'wealth.errors.load');
  return mapLeaderboard(data as RawLeaderboard);
}

export async function fetchWealthWeeks(): Promise<WealthWeek[]> {
  const { data, error } = await supabase.rpc('get_wealth_weeks');
  if (error) throw toDataError(error, 'wealth.errors.load');
  const raw = (data ?? { weeks: [] }) as { weeks?: RawWeek[] };
  return (raw.weeks ?? []).map((week) => ({
    weekStart: week.week_start,
    participantCount: week.participant_count,
    totalCoins: Number(week.total_coins),
    finalized: week.finalized,
    isCurrent: week.is_current,
  }));
}

function mapGiftEntry(
  raw: RawGiftLeaderboard['me'] | RawGiftLeaderboard['entries'][number]
): GiftLeaderboardEntry | null {
  if (!raw) return null;
  return {
    rank: Number(raw.rank),
    userId: raw.user_id ?? null,
    username: raw.username,
    avatarUrl: raw.avatar_url,
    coins: Number(raw.coins),
    giftCount: Number(raw.gift_count),
    levelCode: raw.level_code,
    levelName: raw.level_name,
  };
}

export async function fetchGiftLeaderboard(week?: string | null): Promise<GiftLeaderboard> {
  const { data, error } = await supabase.rpc('get_gift_leaderboard', { p_week: week ?? null });
  if (error) throw toDataError(error, 'wealth.errors.load');
  const raw = data as RawGiftLeaderboard;
  return {
    weekStart: raw.week_start,
    weekEnd: raw.week_end,
    isCurrent: raw.is_current,
    isFinalized: raw.is_finalized,
    participantCount: raw.participant_count,
    totalCoins: Number(raw.total_coins),
    entries: (raw.entries ?? [])
      .map((entry) => mapGiftEntry(entry))
      .filter((entry): entry is GiftLeaderboardEntry => Boolean(entry)),
    me: mapGiftEntry(raw.me),
    settingsEnabled: raw.settings_enabled,
  };
}

export async function fetchGiftWeeks(): Promise<WealthWeek[]> {
  const { data, error } = await supabase.rpc('get_gift_weeks');
  if (error) throw toDataError(error, 'wealth.errors.load');
  const raw = (data ?? { weeks: [] }) as { weeks?: RawWeek[] };
  return (raw.weeks ?? []).map((week) => ({
    weekStart: week.week_start,
    participantCount: week.participant_count,
    totalCoins: Number(week.total_coins),
    finalized: week.finalized,
    isCurrent: week.is_current,
  }));
}

export async function fetchPushPreferences(): Promise<PushPreferences> {
  const { data, error } = await supabase.rpc('get_push_preferences');
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = data as { weekly_wealth?: boolean; friend_requests?: boolean; active_devices?: number } | null;
  return {
    weeklyWealth: raw?.weekly_wealth ?? true,
    friendRequests: raw?.friend_requests ?? true,
    activeDevices: Number(raw?.active_devices ?? 0),
  };
}

export async function setWeeklyWealthPush(enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_push_preferences', { p_weekly_wealth: enabled });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function registerPushDevice(
  token: string,
  platform: 'ios' | 'android',
  environment?: 'production' | 'sandbox'
): Promise<void> {
  const { error } = await supabase.rpc('register_push_device', {
    p_token: token,
    p_platform: platform,
    p_environment: environment ?? null,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function unregisterPushDevice(token: string): Promise<void> {
  const { error } = await supabase.rpc('unregister_push_device', { p_token: token });
  if (error) throw new DataError('errors.saveFailed');
}

/**
 * Cihazın Android native tam ekran gelen çağrı bildirimini desteklediğini
 * işaretler. Sunucu bu bayrağa göre data-only fullscreen push gönderir; eski
 * yapılar bildirim bloğuyla gönderilmeye devam eder.
 */
export async function markPushDeviceNativeCalls(token: string): Promise<void> {
  const { error } = await supabase.rpc('set_push_device_native_calls', {
    p_token: token,
    p_enabled: true,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}
