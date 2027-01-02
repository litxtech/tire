import { fetchAgencyAccountIds } from '@/features/agencies/accountKind';
import { fetchIdentityBadges } from '@/features/profile/identityBadges';
import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { MAX_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE } from './constants';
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
    isPublisher: false,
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
    // Sıra v3 her zaman kullanılır (20270514000000): önce çevrimiçi adaylar
    // (fotoğrafı olmasa bile), sonra diğerleri fotoğraf-öncelikli düzende.
    // "Yalnızca çevrimiçi" filtresi kaldırıldığı için ülke filtresi olmadan da
    // bu sıra geçerlidir; v2'de fotoğrafsız çevrimiçiler listenin arkasına
    // düştüğü için bazı çevrimiçi kullanıcılar görünmüyordu.
    const { data, error } = await supabase.rpc('discover_users_page', {
      ...args,
      p_limit: limit,
      p_cursor_online: cursor?.isOnline ?? null,
      p_cursor_score: cursor?.sortScore ?? null,
      p_cursor_created_at: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
      p_snapshot_at: cursor?.snapshotAt ?? null,
      p_cursor_has_avatar: cursor?.hasAvatar ?? null,
      p_sort_version: 3,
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
  const [signals, badges] = await Promise.all([
    fetchPresenceSignals(ids),
    fetchIdentityBadges(ids),
    // Ajans rozeti harici store'a yazılır; DiscoverUser sözleşmesi değişmez.
    fetchAgencyAccountIds(ids),
  ]);
  return users.map((user) => {
    const badge = badges.get(user.id);
    const signal = signals.get(user.id);
    return {
      ...user,
      inCall: signal?.inCall ?? false,
      // Sunucu yalnızca çevrimiçi ve taze örnekli kullanıcı için ms döner;
      // diğerlerinde alan null kalır ve kart rozet çizmez.
      pingMs: signal?.pingMs ?? null,
      // Keşfet RPC'si cinsiyet sütunu döndürmez; kartın cinsiyet etiketi bu
      // tek toplu sorgudan gelir, böylece ek istek atılmamış olur.
      gender: badge?.declaredGender ?? user.gender,
      identityVerified: badge?.verified ?? false,
      identityGender: badge?.gender ?? null,
      isPublisher: badge?.isPublisher ?? false,
    };
  });
}

/**
 * Çevrimdışı kullanıcıların son görülme bölümleri. Sunucu 1..5 döner:
 * 1 = son 1 saat, 2 = son 3 saat, 3 = son 6 saat, 4 = son 24 saat, 5 = son 7 gün.
 * Sıra bu sabite göre çizilir; sunucudan beklenmedik bir numara gelirse yok sayılır.
 */
export const ACTIVITY_BUCKETS = [1, 2, 3, 4, 5] as const;

/** Bölüm başına kart sayısı; sunucu 1–12 arasına sıkıştırır. */
const ACTIVITY_BUCKET_LIMIT = 8;

interface ActivitySectionRow extends DiscoverRow {
  activity_bucket: number | null;
}

export interface DiscoverActivitySection {
  bucket: number;
  users: DiscoverUser[];
}

/**
 * "Yalnızca çevrimiçi" filtresi açıkken liste birkaç kartta bitiyor ve ekran
 * boş kalıyordu. Bu fonksiyon ana listenin altına gelecek aktivite bölümlerini
 * getirir: çevrimdışı ama son 7 günde görünmüş hesaplar, son görülme yakınlığına
 * göre gruplanmış halde. Çağrıyı yapan ekran bölümleri yedek içerik olarak
 * gördüğü için hata, eksik RPC veya boş sonuç liste akışını bozmaz; boş dizi
 * döner.
 */
export async function fetchDiscoverActivitySections(
  filters: DiscoverFilters,
  excludeIds: string[]
): Promise<DiscoverActivitySection[]> {
  // p_online_only / p_video_ready bilinçli olarak geçirilmez: bölümlerin
  // tanımı gereği hepsi çevrimdışı ve video hazırlığından bağımsızdır.
  const { data, error } = await supabase.rpc('discover_activity_sections', {
    p_country_codes: filters.countryCodes.length > 0 ? filters.countryCodes : null,
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_search: filters.search.trim() || null,
    p_language_codes: filters.languageCodes.length > 0 ? filters.languageCodes : null,
    p_min_age: filters.minAge,
    p_max_age: filters.maxAge,
    p_exclude_ids: excludeIds.length > 0 ? excludeIds.slice(0, 400) : null,
    p_limit_per_bucket: ACTIVITY_BUCKET_LIMIT,
  });
  if (error) return [];

  const rows = (data ?? []) as ActivitySectionRow[];
  if (rows.length === 0) return [];

  const hydrated = await hydrateDiscoverUsers(rows.map(mapUser));
  const buckets = new Map<number, DiscoverUser[]>();
  rows.forEach((row, index) => {
    const bucket = Number(row.activity_bucket);
    if (!ACTIVITY_BUCKETS.includes(bucket as (typeof ACTIVITY_BUCKETS)[number])) return;
    const list = buckets.get(bucket) ?? [];
    list.push(hydrated[index]);
    buckets.set(bucket, list);
  });

  return ACTIVITY_BUCKETS.filter((bucket) => buckets.has(bucket)).map((bucket) => ({
    bucket,
    users: buckets.get(bucket) ?? [],
  }));
}

export interface PresenceSignal {
  inCall: boolean;
  pingMs: number | null;
  /** Son 2 dakika içinde kalp atışı yapan kullanıcı (sunucu kuralı); RPC eskiyse false. */
  isOnline: boolean;
}

/** Kartların ikinci turunda gelen canlı sinyaller: görüşme durumu, ölçülen ms ve çevrimiçilik. */
export async function fetchPresenceSignals(
  userIds: string[]
): Promise<Map<string, PresenceSignal>> {
  const ids = [...new Set(userIds)].slice(0, 100);
  const signals = new Map<string, PresenceSignal>();
  if (ids.length === 0) return signals;
  const { data, error } = await supabase.rpc('get_users_presence', { p_user_ids: ids });
  if (error) return signals;
  for (const row of (data ?? []) as {
    user_id: string;
    in_call: boolean;
    latency_ms?: number | null;
    is_online?: boolean | null;
  }[]) {
    const latency = Number(row.latency_ms);
    signals.set(row.user_id, {
      inCall: Boolean(row.in_call),
      pingMs: Number.isFinite(latency) && latency > 0 ? Math.round(latency) : null,
      isOnline: row.is_online === true,
    });
  }
  return signals;
}

/** Verilen kullanıcılardan şu anda başkasıyla görüşmede olanların kimlikleri. */
export async function fetchInCallUserIds(userIds: string[]): Promise<Set<string>> {
  const signals = await fetchPresenceSignals(userIds);
  const inCall = new Set<string>();
  for (const [userId, signal] of signals) {
    if (signal.inCall) inCall.add(userId);
  }
  return inCall;
}

export async function fetchProfilePresence(userId: string): Promise<ProfilePresence | null> {
  const { data, error } = await supabase.rpc('get_profile_presence', { p_user_id: userId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = ((data ?? []) as {
    is_online: boolean;
    last_seen_at: string | null;
    speed_mbps?: number | string | null;
  }[])[0];
  if (!row) return null;
  // Sunucu yalnızca çevrimiçi ve taze ölçüm için değer döndürür; yoksa null.
  const speed = row.speed_mbps === null || row.speed_mbps === undefined ? NaN : Number(row.speed_mbps);
  return {
    isOnline: Boolean(row.is_online),
    lastSeenAt: row.last_seen_at ?? null,
    speedMbps: Number.isFinite(speed) && speed > 0 ? Math.round(speed * 10) / 10 : null,
  };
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

/** "En Sevilenler" rayındaki profil kartı verisi. */
export interface MostSearchedProfile {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  countryCode: string | null;
  isOnline: boolean;
  inCall: boolean;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  /** Profil cinsiyeti; arama düğmesi aranabilirlik kuralında kullanılır. */
  gender: string | null;
  pricePerMinute: number;
  /** Yönetici ayarının seçtiği sıralama ölçütü: arama, coin kazancı veya dakika. */
  metricKind: 'searches' | 'coins' | 'minutes';
  /** 0 ise henüz ölçüt kaydı yok; ray yedek sıradan besleniyor, rozet çizilmez. */
  metricValue: number;
}

interface MostSearchedRow {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  is_online: boolean | null;
  price_per_minute: number | null;
  search_count: number | null;
  metric_kind?: string | null;
  metric_value?: number | null;
}

const MOST_SEARCHED_FALLBACK_FILTERS: DiscoverFilters = {
  countryCodes: [],
  onlineOnly: false,
  minPrice: MIN_PRICE_PER_MINUTE,
  maxPrice: MAX_PRICE_PER_MINUTE,
  search: '',
  languageCodes: [],
  minAge: null,
  maxAge: null,
  videoReady: false,
};

function mostSearchedFromDiscover(user: DiscoverUser): MostSearchedProfile {
  return {
    id: user.id,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    countryCode: user.countryCode,
    isOnline: user.isOnline,
    inCall: user.inCall,
    identityVerified: user.identityVerified,
    identityGender: user.identityGender ?? null,
    gender: user.gender ?? null,
    pricePerMinute: user.pricePerMinute,
    metricKind: 'searches',
    metricValue: 0,
  };
}

/**
 * Sıralama kaydı henüz oluşmadıysa veya RPC hata verirse ray boş kalmasın
 * diye ilk keşfet sayfasındaki profillerle doldurulur.
 */
async function fallbackMostSearchedProfiles(limit: number): Promise<MostSearchedProfile[]> {
  const page = await fetchDiscoverPageBase(
    MOST_SEARCHED_FALLBACK_FILTERS,
    Math.min(Math.max(limit, 1), 12),
    null,
    0
  );
  const users = await hydrateDiscoverUsers(page.users.slice(0, limit));
  return users.map(mostSearchedFromDiscover);
}

function metricKindOf(value: string | null | undefined): MostSearchedProfile['metricKind'] {
  return value === 'coins' || value === 'minutes' ? value : 'searches';
}

function mapMostSearchedRows(data: unknown): MostSearchedProfile[] {
  if (!Array.isArray(data)) return [];
  return (data as MostSearchedRow[])
    .filter((row) => row && typeof row.id === 'string')
    .map((row) => ({
      id: row.id,
      username: row.username ?? '',
      firstName: row.first_name,
      lastName: row.last_name,
      avatarUrl: row.avatar_url,
      coverUrl: null,
      countryCode: null,
      isOnline: Boolean(row.is_online),
      inCall: false,
      identityVerified: false,
      identityGender: null,
      gender: null,
      pricePerMinute: Number(row.price_per_minute) || 0,
      metricKind: metricKindOf(row.metric_kind),
      metricValue: Number(row.metric_value ?? row.search_count) || 0,
    }));
}

/**
 * "En Sevilenler" rayı: yönetici ayarına göre en çok aranan, en çok coin
 * kazanan veya en çok dakika konuşan profiller; cinsiyet filtresi ve görünürlük
 * sunucudaki ayarlardan uygulanır. Yeni RPC yoksa eski arama RPC'sine, o da
 * yoksa veya kayıt yoksa keşfet listesinin ilk profillerine düşer.
 */
export async function fetchMostSearchedProfiles(limit = 12): Promise<MostSearchedProfile[]> {
  let rows: MostSearchedProfile[] = [];
  try {
    const primary = await supabase.rpc('get_most_loved_profiles', { p_limit: limit });
    if (!primary.error) {
      rows = mapMostSearchedRows(primary.data);
    } else {
      const legacy = await supabase.rpc('get_most_searched_profiles', { p_limit: limit });
      if (!legacy.error) rows = mapMostSearchedRows(legacy.data);
    }
  } catch {
    rows = [];
  }

  if (rows.length === 0) {
    try {
      return await fallbackMostSearchedProfiles(limit);
    } catch {
      return [];
    }
  }

  try {
    const ids = rows.map((row) => row.id);
    const [badges, inCallIds] = await Promise.all([
      fetchIdentityBadges(ids),
      fetchInCallUserIds(ids),
      fetchAgencyAccountIds(ids),
    ]);
    return rows.map((row) => {
      const badge = badges.get(row.id);
      return {
        ...row,
        countryCode: badge?.countryCode ?? null,
        identityVerified: badge?.verified ?? false,
        identityGender: badge?.gender ?? null,
        // Ham profil cinsiyeti rozet sorgusundan gelir (ek istek yok); arama
        // düğmesinin aranabilirlik kuralı bunu kullanır.
        gender: badge?.declaredGender ?? null,
        inCall: inCallIds.has(row.id),
      };
    });
  } catch {
    return rows;
  }
}

export interface VipShowcaseProfile {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  countryCode: string | null;
  isOnline: boolean;
  inCall: boolean;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  gender: string | null;
  pricePerMinute: number;
  isRich: boolean;
}

interface VipShowcaseRow {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  country_code: string | null;
  price_per_minute: number | null;
  is_online: boolean | null;
  is_vip: boolean | null;
  is_rich: boolean | null;
}

/**
 * VIP vitrini: köşe taşı niteliğindeki, görünürlük yetkisi açık ve son 14
 * gün içinde aktif olmuş VIP üyeler. Sunucu; yaş doğrulama, engel, gizlilik ve
 * cinsiyet görünurluğu kurallarını Keşfet ile aynı biçimde uygular.
 */
export async function fetchDiscoverVipProfiles(limit = 12): Promise<VipShowcaseProfile[]> {
  try {
    const { data, error } = await supabase.rpc('discover_vip_users', {
      p_limit: Math.min(Math.max(limit, 1), 20),
    });
    if (error || !Array.isArray(data)) return [];
    const rows = (data as VipShowcaseRow[])
      .filter((row) => row && typeof row.id === 'string' && typeof row.username === 'string')
      .map((row) => ({
        id: row.id,
        username: row.username ?? '',
        firstName: row.first_name,
        lastName: row.last_name,
        bio: row.bio,
        avatarUrl: row.avatar_url,
        coverUrl: row.cover_url,
        countryCode: row.country_code,
        isOnline: Boolean(row.is_online),
        inCall: false,
        identityVerified: false,
        identityGender: null as 'male' | 'female' | null,
        gender: null as string | null,
        pricePerMinute: Number(row.price_per_minute) || 0,
        isRich: Boolean(row.is_rich),
      }));
    if (rows.length === 0) return rows;
    try {
      const ids = rows.map((row) => row.id);
      const [badges, inCallIds] = await Promise.all([
        fetchIdentityBadges(ids),
        fetchInCallUserIds(ids),
      ]);
      return rows.map((row) => {
        const badge = badges.get(row.id);
        return {
          ...row,
          countryCode: badge?.countryCode ?? row.countryCode,
          identityVerified: badge?.verified ?? false,
          identityGender: badge?.gender ?? null,
          gender: badge?.declaredGender ?? null,
          inCall: inCallIds.has(row.id),
        };
      });
    } catch {
      return rows;
    }
  } catch {
    return [];
  }
}

/** Arama sonucundan profil açıldığında bir kez çağrılır; hata akışı bozmaz. */
export async function recordProfileSearch(profileId: string): Promise<void> {
  if (!profileId) return;
  try {
    await supabase.rpc('record_profile_search', { p_profile_id: profileId });
  } catch {
    // Sayaç kaydı ikincildir; başarısızlık kullanıcı akışını etkilemez.
  }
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
