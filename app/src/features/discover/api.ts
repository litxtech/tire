import { fetchIdentityBadges } from '@/features/profile/identityBadges';
import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  DiscoverCursor,
  DiscoverFilters,
  DiscoverPaginationMode,
  DiscoverUser,
  ProfilePresence,
} from './types';

interface DiscoverRow {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url?: string | null;
  country_code: string | null;
  price_per_minute: number;
  created_at: string;
  is_online: boolean;
  last_seen_at: string | null;
  is_vip?: boolean | null;
  is_rich?: boolean | null;
}

interface DiscoverPageRow extends DiscoverRow {
  sort_score?: number | null;
  snapshot_at?: string | null;
  has_avatar?: boolean | null;
}

export interface DiscoverPage {
  users: DiscoverUser[];
  /** Sonraki sayfanın devam edeceği konum; cursor RPC'si yoksa null. */
  nextCursor: DiscoverCursor | null;
  mode: DiscoverPaginationMode;
  /** Tekrar ayıklanmadan önce sunucudan dönen satır sayısı. */
  rawCount: number;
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
    coverUrl: row.cover_url ?? null,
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
    isRich: Boolean(row.is_rich),
  };
}

function cursorFromRow(row: DiscoverPageRow): DiscoverCursor | null {
  if (
    typeof row.sort_score !== 'number' ||
    typeof row.has_avatar !== 'boolean' ||
    !row.snapshot_at
  ) {
    return null;
  }
  return {
    snapshotAt: row.snapshot_at,
    hasAvatar: row.has_avatar,
    isOnline: Boolean(row.is_online),
    sortScore: row.sort_score,
    createdAt: row.created_at,
    id: row.id,
  };
}

function isMissingRpcError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null | undefined;
  const code = e?.code ?? '';
  const message = (e?.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    (message.includes('function') && message.includes('does not exist'))
  );
}

let cursorRpcUnavailable = false;

function filterArgs(filters: DiscoverFilters) {
  return {
    p_country_codes: filters.countryCodes.length > 0 ? filters.countryCodes : null,
    p_online_only: filters.onlineOnly,
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_search: filters.search.trim() || null,
    p_language_codes: filters.languageCodes.length > 0 ? filters.languageCodes : null,
    p_min_age: filters.minAge,
    p_max_age: filters.maxAge,
    p_video_ready: filters.videoReady,
  };
}

/**
 * Keşfet kullanıcılarının temel sayfasını getirir (presence/rozet beklemeden).
 * Öncelikle cursor tabanlı `discover_users_page` RPC'sini dener; bu fonksiyon
 * veritabanında yoksa eski `discover_users` + offset akışına düşer.
 */
export async function fetchDiscoverPageBase(
  filters: DiscoverFilters,
  limit: number,
  cursor: DiscoverCursor | null,
  offset: number
): Promise<DiscoverPage> {
  const args = filterArgs(filters);

  if (!cursorRpcUnavailable) {
    const { data, error } = await supabase.rpc('discover_users_page', {
      ...args,
      p_limit: limit,
      p_cursor_online: cursor?.isOnline ?? null,
      p_cursor_score: cursor?.sortScore ?? null,
      p_cursor_created_at: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
      p_snapshot_at: cursor?.snapshotAt ?? null,
      p_cursor_has_avatar: cursor?.hasAvatar ?? null,
      p_sort_version: 2,
    });

    if (!error) {
      const rows = (data ?? []) as DiscoverPageRow[];
      const last = rows[rows.length - 1];
      const nextCursor = last ? cursorFromRow(last) : null;
      const users = rows.map(mapUser);
      if (rows.length > 0 && !nextCursor) {
        // Beklenmeyen yanıt: sayfalamayı offset moduna düşür.
        cursorRpcUnavailable = true;
        return { users, nextCursor: null, mode: 'offset', rawCount: rows.length };
      }
      return { users, nextCursor, mode: 'cursor', rawCount: rows.length };
    }

    if (!isMissingRpcError(error)) throw toDataError(error, 'errors.loadFailed');
    cursorRpcUnavailable = true;
  }

  const { data, error } = await supabase.rpc('discover_users', {
    ...args,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const rows = (data ?? []) as DiscoverRow[];
  return { users: rows.map(mapUser), nextCursor: null, mode: 'offset', rawCount: rows.length };
}

/**
 * Çağrı durumu ve kimlik rozetlerini ikinci turda doldurur. Satırlar ilk
 * ağdan sonra hemen çizilebilsin diye temel sayfa çekiminden ayrıdır.
 */
export async function hydrateDiscoverUsers(users: DiscoverUser[]): Promise<DiscoverUser[]> {
  if (users.length === 0) return users;
  const ids = users.map((user) => user.id);
  const [inCallIds, badges] = await Promise.all([
    fetchInCallUserIds(ids),
    fetchIdentityBadges(ids),
  ]);
  return users.map((user) => {
    const badge = badges.get(user.id);
    return {
      ...user,
      inCall: inCallIds.has(user.id),
      identityVerified: badge?.verified ?? false,
      identityGender: badge?.gender ?? null,
    };
  });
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

/** Yönetici panelinden ayarlanan keşfet ülke çipi sırası; RPC yoksa null döner. */
export async function fetchDiscoverCountryOrder(): Promise<string[] | null> {
  const { data, error } = await supabase.rpc('get_discover_country_order');
  if (error) return null;
  if (!Array.isArray(data)) return null;
  const codes = data
    .filter((code): code is string => typeof code === 'string')
    .map((code) => code.trim().toUpperCase())
    .filter((code) => /^[A-Z]{2}$/.test(code));
  return Array.from(new Set(codes));
}
