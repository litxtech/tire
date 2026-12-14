import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { fetchIdentityBadges } from '@/features/profile/identityBadges';
import type { DiscoverFilters, DiscoverUser, ProfilePresence } from './types';

interface DiscoverRow {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  price_per_minute: number;
  created_at: string;
  is_online: boolean;
  last_seen_at: string | null;
  is_vip?: boolean | null;
}

function mapUser(row: DiscoverRow): DiscoverUser {
  return {
    id: row.id,
    publicId: '',
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    countryCode: row.country_code,
    gender: null,
    identityVerified: false,
    identityGender: null,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
    isOnline: Boolean(row.is_online),
    lastSeenAt: row.last_seen_at,
    inCall: false,
    isVip: Boolean(row.is_vip),
  };
}

/** Verilen kullanıcılardan şu anda başkasıyla görüşmede olanların kimlikleri. */
export async function fetchInCallUserIds(userIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds)].slice(0, 100);
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase.rpc('get_users_presence', { p_user_ids: ids });
  if (error) return new Set();
  return new Set(
    ((data ?? []) as { user_id: string; in_call: boolean }[])
      .filter((row) => row.in_call)
      .map((row) => row.user_id)
  );
}

export async function fetchDiscoverUsers(
  filters: DiscoverFilters,
  limit: number,
  offset: number
): Promise<DiscoverUser[]> {
  const { data, error } = await supabase.rpc('discover_users', {
    p_country_codes: filters.countryCodes.length > 0 ? filters.countryCodes : null,
    p_online_only: filters.onlineOnly,
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_search: filters.search.trim() || null,
    p_limit: limit,
    p_offset: offset,
    p_language_codes: filters.languageCodes.length > 0 ? filters.languageCodes : null,
    p_min_age: filters.minAge,
    p_max_age: filters.maxAge,
    p_video_ready: filters.videoReady,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const users = ((data ?? []) as DiscoverRow[]).map(mapUser);
  if (users.length > 0) {
    const ids = users.map((user) => user.id);
    const [inCallIds, badges] = await Promise.all([
      fetchInCallUserIds(ids),
      fetchIdentityBadges(ids),
    ]);
    for (const user of users) {
      user.inCall = inCallIds.has(user.id);
      const badge = badges.get(user.id);
      user.identityVerified = badge?.verified ?? false;
      user.identityGender = badge?.gender ?? null;
    }
  }
  return users;
}

export async function fetchProfilePresence(userId: string): Promise<ProfilePresence | null> {
  const { data, error } = await supabase.rpc('get_profile_presence', { p_user_id: userId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = ((data ?? []) as { is_online: boolean; last_seen_at: string | null }[])[0];
  if (!row) return null;
  return { isOnline: Boolean(row.is_online), lastSeenAt: row.last_seen_at ?? null };
}

export interface CountryUserCount {
  countryCode: string;
  userCount: number;
}

export async function fetchCountryUserCounts(): Promise<CountryUserCount[]> {
  const { data, error } = await supabase.rpc('get_country_user_counts');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as { country_code: string; user_count: number }[]).map((row) => ({
    countryCode: row.country_code,
    userCount: Number(row.user_count) || 0,
  }));
}
