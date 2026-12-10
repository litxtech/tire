import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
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
}

function mapUser(row: DiscoverRow): DiscoverUser {
  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    countryCode: row.country_code,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
    isOnline: Boolean(row.is_online),
    lastSeenAt: row.last_seen_at,
  };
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
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as DiscoverRow[]).map(mapUser);
}

export async function fetchProfilePresence(userId: string): Promise<ProfilePresence | null> {
  const { data, error } = await supabase.rpc('get_profile_presence', { p_user_id: userId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = ((data ?? []) as { is_online: boolean; last_seen_at: string | null }[])[0];
  if (!row) return null;
  return { isOnline: Boolean(row.is_online), lastSeenAt: row.last_seen_at ?? null };
}
