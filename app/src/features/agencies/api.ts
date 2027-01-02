import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { mapActivityStats } from '@/features/stats/types';
import type { TranslationKey } from '@/i18n';
import { AGENCY_CONDITION_KEYS } from './types';
import type {
  AgencyConditionKey,
  AgencyHighlight,
  AgencyJoinMutationResult,
  AgencyJoinPendingRow,
  AgencyJoinRequestPage,
  AgencyJoinRequestRow,
  AgencyJoinStatus,
  AgencyLeaderboardPage,
  AgencyOwner,
  AgencyPowerBreakdown,
  AgencyPublicProfile,
  AgencyRankRow,
  AgencyRosterMember,
  AgencySort,
  AgencyStaffMember,
  AgencySuggestionRow,
  PersonSuggestionRow,
  SearchSuggestionResult,
} from './types';

interface AgencyRankRaw {
  rank: number;
  agency_id: string;
  user_id: string;
  name: string;
  slug: string;
  username: string | null;
  logo_url: string | null;
  cover_url: string | null;
  public_bio: string | null;
  country_code: string | null;
  listing_enabled?: boolean | null;
  applications_open?: boolean | null;
  owner_user_id?: string | null;
  owner_username?: string | null;
  owner_name?: string | null;
  owner_avatar_url?: string | null;
  owner_is_online?: boolean | null;
  active_creators: number;
  recent_creators: number;
  online_creators?: number | null;
  team_size: number;
  minutes_all?: number | string | null;
  calls_all?: number | string | null;
  coins_all?: number | string | null;
  minutes_30d?: number | string | null;
  calls_30d?: number | string | null;
  coins_30d?: number | string | null;
  conditions?: string[] | null;
  conditions_met?: number | null;
  conditions_total?: number | null;
  power_score?: number | string | null;
  verification_status?: string | null;
}

interface AgencyBoardRaw {
  rows: AgencyRankRaw[];
  total: number;
  limit: number;
  offset: number;
  sort?: string | null;
  as_of?: string | null;
}

export interface AgencyBoardQuery {
  search?: string | null;
  /** Boş dizi filtre yok sayılır; discover_users_page ile aynı davranış. */
  countries?: string[] | null;
  minCreators?: number;
  minTeam?: number;
  recentOnly?: boolean;
  /** score: en yüksek güç puanı önde (son 30 gün); minutes / coins: tüm zamanlar. */
  sort?: AgencySort;
  limit?: number;
  offset?: number;
}

export const AGENCY_PAGE_SIZE = 20;
/** Sekme ilk açıldığında gereksiz istek atmasın diye kısa ömürlü modül önbelleği. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; page: AgencyLeaderboardPage }>();

function cacheKey(query: AgencyBoardQuery) {
  return [
    query.search ?? '',
    (query.countries ?? []).slice().sort().join(','),
    query.minCreators ?? 0,
    query.minTeam ?? 0,
    query.recentOnly ? 1 : 0,
    query.sort ?? 'score',
    query.limit ?? AGENCY_PAGE_SIZE,
    query.offset ?? 0,
  ].join('|');
}

const num = (value: unknown): number => {
  const n = typeof value === 'string' ? Number(value) : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const optNum = (value: unknown): number | null =>
  value === null || value === undefined ? null : num(value);

function mapSort(value: string | null | undefined, fallback: AgencySort): AgencySort {
  return value === 'minutes' || value === 'coins' || value === 'score' ? value : fallback;
}

function mapConditionKeys(rows: string[] | null | undefined): AgencyConditionKey[] {
  if (!Array.isArray(rows)) return [];
  const valid = new Set<string>(AGENCY_CONDITION_KEYS);
  return rows.filter((key): key is AgencyConditionKey => typeof key === 'string' && valid.has(key));
}

function mapRow(row: AgencyRankRaw): AgencyRankRow {
  const conditions = mapConditionKeys(row.conditions);
  const known = Array.isArray(row.conditions) || row.conditions_total !== undefined;
  return {
    rank: Number(row.rank) || 0,
    agencyId: row.agency_id,
    userId: row.user_id,
    name: row.name,
    slug: row.slug,
    username: row.username ?? null,
    logoUrl: row.logo_url ?? null,
    coverUrl: row.cover_url ?? null,
    publicBio: row.public_bio ?? null,
    countryCode: row.country_code ?? null,
    listingEnabled: row.listing_enabled !== false,
    applicationsOpen: row.applications_open !== false,
    ownerUserId: row.owner_user_id ?? null,
    ownerUsername: row.owner_username ?? null,
    ownerName: row.owner_name ?? null,
    ownerAvatarUrl: row.owner_avatar_url ?? null,
    ownerIsOnline: Boolean(row.owner_is_online),
    activeCreators: Number(row.active_creators) || 0,
    recentCreators: Number(row.recent_creators) || 0,
    onlineCreators: Number(row.online_creators) || 0,
    teamSize: Number(row.team_size) || 0,
    minutesAll: num(row.minutes_all),
    callsAll: num(row.calls_all),
    coinsAll: num(row.coins_all),
    minutes30d: num(row.minutes_30d),
    calls30d: num(row.calls_30d),
    coins30d: num(row.coins_30d),
    conditions,
    conditionsMet: row.conditions_met === null || row.conditions_met === undefined
      ? conditions.length
      : num(row.conditions_met),
    conditionsTotal: !known
      ? 0
      : row.conditions_total === null || row.conditions_total === undefined
        ? AGENCY_CONDITION_KEYS.length
        : num(row.conditions_total),
    powerScore: num(row.power_score),
    verificationStatus: row.verification_status ?? 'unverified',
  };
}

/**
 * Ajanslar sıralaması: tüm zamanlar, sıfırlama yok, sunucuda sıralı.
 * p_sort = score (en yüksek güç puanı önde), minutes veya coins.
 * İstemci gelen sırayı asla yeniden sıralamaz; yalnızca sayfaları ekler.
 */
export async function fetchAgencyLeaderboard(
  query: AgencyBoardQuery = {},
  opts: { force?: boolean } = {}
): Promise<AgencyLeaderboardPage> {
  const key = cacheKey(query);
  const hit = cache.get(key);
  if (!opts.force && hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.page;

  const sort = query.sort ?? 'score';
  const { data, error } = await supabase.rpc('agency_leaderboard', {
    p_country_codes: query.countries?.length ? query.countries : null,
    p_search: query.search?.trim() || null,
    p_limit: query.limit ?? AGENCY_PAGE_SIZE,
    p_offset: query.offset ?? 0,
    p_min_creators: query.minCreators ?? 0,
    p_min_team: query.minTeam ?? 0,
    p_recent_only: query.recentOnly ?? false,
    p_sort: sort,
  });

  if (error) throw toDataError(error, 'errors.loadFailed');

  const raw = (data ?? { rows: [], total: 0 }) as AgencyBoardRaw;
  const page: AgencyLeaderboardPage = {
    rows: Array.isArray(raw.rows) ? raw.rows.map(mapRow) : [],
    total: Number(raw.total) || 0,
    limit: Number(raw.limit) || (query.limit ?? AGENCY_PAGE_SIZE),
    offset: Number(raw.offset) || 0,
    sort: mapSort(raw.sort, sort),
    asOf: raw.as_of ?? null,
  };
  cache.set(key, { at: Date.now(), page });
  return page;
}

export function clearAgencyLeaderboardCache(): void {
  cache.clear();
}

/* -------------------------------------------------------------------------- */
/* Profil sayfasındaki ajans paneli                                           */
/* -------------------------------------------------------------------------- */

interface AgencyProfileRaw {
  agency_id: string;
  agency_user_id: string | null;
  owner_user_id?: string | null;
  is_owner_profile?: boolean | null;
  is_member_profile?: boolean | null;
  member_role?: string | null;
  name: string;
  slug: string;
  username: string | null;
  logo_url: string | null;
  cover_url: string | null;
  public_bio: string | null;
  website_url?: string | null;
  country_code: string | null;
  agency_level?: string | null;
  verification_status: string | null;
  listing_enabled?: boolean | null;
  applications_open?: boolean | null;
  rank?: number | null;
  rank_total?: number | null;
  conditions?: string[] | null;
  conditions_met?: number | null;
  conditions_total?: number | null;
  power_score?: number | string | null;
  power?: {
    score?: number | string | null;
    max?: number | string | null;
    components?: {
      live?: { points?: number | string | null; max?: number | string | null; live_minutes_30d?: number | string | null } | null;
      package_sales?: {
        points?: number | string | null;
        max?: number | string | null;
        sales_30d?: number | string | null;
        coins_30d?: number | string | null;
      } | null;
      team?: { points?: number | string | null; max?: number | string | null; team_size?: number | string | null } | null;
      creators?: { points?: number | string | null; max?: number | string | null; active_creators?: number | string | null } | null;
      minutes?: { points?: number | string | null; max?: number | string | null; minutes_30d?: number | string | null } | null;
      coins?: { points?: number | string | null; max?: number | string | null; coins_30d?: number | string | null } | null;
      tasks?: {
        points?: number | string | null;
        max?: number | string | null;
        active_tasks?: number | string | null;
        avg_compliance_percent?: number | string | null;
      } | null;
    } | null;
  } | null;
  visibility?: { show_team?: boolean | null; show_rates?: boolean | null; show_volume?: boolean | null } | null;
  highlights?: { label?: string | null; value?: string | null }[] | null;
  owner?: {
    user_id: string;
    username?: string | null;
    display_name?: string | null;
    avatar_url?: string | null;
    is_online?: boolean | null;
    price_per_minute?: number | null;
    minutes_all?: number | string | null;
    coins_all?: number | string | null;
  } | null;
  metrics?: {
    active_creators?: number | null;
    recent_creators?: number | null;
    online_creators?: number | null;
    team_size?: number | null;
  } | null;
  volume?: { minutes_30d?: number | string | null; calls_30d?: number | null; coins_30d?: number | string | null } | null;
  lifetime?: { minutes_all?: number | string | null; calls_all?: number | null; coins_all?: number | string | null } | null;
  viewer?: {
    is_member?: boolean | null;
    is_self?: boolean | null;
    can_manage?: boolean | null;
    has_pending_request?: boolean | null;
    pending_request_id?: string | null;
    in_agency?: boolean | null;
    will_transfer?: boolean | null;
    can_apply?: boolean | null;
  } | null;
  staff?:
    | {
        user_id: string;
        role: string;
        username: string;
        display_name: string | null;
        avatar_url: string | null;
        is_online: boolean | null;
        price_per_minute: number | null;
        minutes_30d?: number | string | null;
        calls_30d?: number | null;
        coins_30d?: number | string | null;
        minutes_all?: number | string | null;
        calls_all?: number | null;
        coins_all?: number | string | null;
        joined_at?: string | null;
      }[]
    | null;
  creators?:
    | {
        user_id: string;
        username: string;
        display_name: string | null;
        avatar_url: string | null;
        is_online: boolean | null;
        price_per_minute: number | null;
        minutes_30d?: number | string | null;
        calls_30d?: number | null;
        coins_30d?: number | string | null;
        minutes_all?: number | string | null;
        calls_all?: number | null;
        coins_all?: number | string | null;
      }[]
    | null;
}

const PROFILE_TTL_MS = 60 * 1000;
const profileCache = new Map<string, { at: number; value: AgencyPublicProfile | null }>();
const profileInFlight = new Map<string, Promise<AgencyPublicProfile | null>>();

function mapHighlights(rows: AgencyProfileRaw['highlights']): AgencyHighlight[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => ({ label: String(row?.label ?? '').trim(), value: String(row?.value ?? '').trim() }))
    .filter((row) => row.label || row.value)
    .slice(0, 8);
}

function mapRoster(raw: AgencyProfileRaw): AgencyRosterMember[] | null {
  if (!Array.isArray(raw.creators)) return null;
  return raw.creators.map((row) => ({
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url ?? null,
    isOnline: Boolean(row.is_online),
    pricePerMinute: optNum(row.price_per_minute),
    minutes30d: optNum(row.minutes_30d),
    calls30d: optNum(row.calls_30d),
    coins30d: optNum(row.coins_30d),
    minutesAll: optNum(row.minutes_all),
    callsAll: optNum(row.calls_all),
    coinsAll: optNum(row.coins_all),
  }));
}

function mapOwner(raw: AgencyProfileRaw['owner']): AgencyOwner | null {
  if (!raw || typeof raw !== 'object') return null;
  return {
    userId: raw.user_id,
    username: raw.username ?? null,
    displayName: raw.display_name ?? null,
    avatarUrl: raw.avatar_url ?? null,
    isOnline: Boolean(raw.is_online),
    pricePerMinute: optNum(raw.price_per_minute),
    minutesAll: optNum(raw.minutes_all),
    coinsAll: optNum(raw.coins_all),
  };
}

function mapStaff(raw: AgencyProfileRaw): AgencyStaffMember[] | null {
  if (!Array.isArray(raw.staff)) return null;
  return raw.staff.map((row) => ({
    userId: row.user_id,
    role: row.role,
    username: row.username,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url ?? null,
    isOnline: Boolean(row.is_online),
    pricePerMinute: optNum(row.price_per_minute),
    minutes30d: optNum(row.minutes_30d),
    calls30d: optNum(row.calls_30d),
    coins30d: optNum(row.coins_30d),
    minutesAll: optNum(row.minutes_all),
    callsAll: optNum(row.calls_all),
    coinsAll: optNum(row.coins_all),
    joinedAt: row.joined_at ?? null,
  }));
}

function mapPower(raw: AgencyProfileRaw['power']): AgencyPowerBreakdown | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw.components ?? {};
  return {
    score: num(raw.score),
    max: num(raw.max) || 100,
    components: {
      live: {
        points: num(c.live?.points),
        max: num(c.live?.max) || 20,
        live_minutes_30d: num(c.live?.live_minutes_30d),
      },
      package_sales: {
        points: num(c.package_sales?.points),
        max: num(c.package_sales?.max) || 15,
        sales_30d: num(c.package_sales?.sales_30d),
        coins_30d: num(c.package_sales?.coins_30d),
      },
      team: {
        points: num(c.team?.points),
        max: num(c.team?.max) || 10,
        team_size: num(c.team?.team_size),
      },
      creators: {
        points: num(c.creators?.points),
        max: num(c.creators?.max) || 15,
        active_creators: num(c.creators?.active_creators),
      },
      minutes: {
        points: num(c.minutes?.points),
        max: num(c.minutes?.max) || 15,
        minutes_30d: num(c.minutes?.minutes_30d),
      },
      coins: {
        points: num(c.coins?.points),
        max: num(c.coins?.max) || 15,
        coins_30d: num(c.coins?.coins_30d),
      },
      tasks: {
        points: num(c.tasks?.points),
        max: num(c.tasks?.max) || 10,
        active_tasks: num(c.tasks?.active_tasks),
        avg_compliance_percent: num(c.tasks?.avg_compliance_percent),
      },
    },
  };
}

function mapProfile(raw: AgencyProfileRaw): AgencyPublicProfile {
  const conditions = mapConditionKeys(raw.conditions);
  const conditionsKnown = Array.isArray(raw.conditions) || raw.conditions_total !== undefined;
  return {
    agencyId: raw.agency_id,
    agencyUserId: raw.agency_user_id ?? null,
    ownerUserId: raw.owner_user_id ?? null,
    isOwnerProfile: Boolean(raw.is_owner_profile),
    isMemberProfile: Boolean(raw.is_member_profile),
    memberRole: raw.member_role ?? null,
    name: raw.name,
    slug: raw.slug,
    username: raw.username ?? null,
    logoUrl: raw.logo_url ?? null,
    coverUrl: raw.cover_url ?? null,
    publicBio: raw.public_bio ?? null,
    websiteUrl: raw.website_url ?? null,
    countryCode: raw.country_code ?? null,
    agencyLevel: raw.agency_level ?? null,
    verificationStatus: raw.verification_status ?? 'unverified',
    listingEnabled: raw.listing_enabled !== false,
    applicationsOpen: raw.applications_open !== false,
    rank: optNum(raw.rank),
    rankTotal: optNum(raw.rank_total),
    powerScore:
      raw.power_score === null || raw.power_score === undefined ? null : num(raw.power_score),
    power: mapPower(raw.power),
    conditions,
    conditionsMet: raw.conditions_met === null || raw.conditions_met === undefined
      ? conditions.length
      : num(raw.conditions_met),
    conditionsTotal: !conditionsKnown
      ? 0
      : raw.conditions_total === null || raw.conditions_total === undefined
        ? AGENCY_CONDITION_KEYS.length
        : num(raw.conditions_total),
    owner: mapOwner(raw.owner),
    lifetime: raw.lifetime
      ? {
          minutesAll: num(raw.lifetime.minutes_all),
          callsAll: num(raw.lifetime.calls_all),
          coinsAll: num(raw.lifetime.coins_all),
        }
      : null,
    visibility: {
      showTeam: raw.visibility?.show_team !== false,
      showRates: raw.visibility?.show_rates !== false,
      showVolume: raw.visibility?.show_volume !== false,
    },
    highlights: mapHighlights(raw.highlights),
    metrics: {
      activeCreators: Number(raw.metrics?.active_creators) || 0,
      recentCreators: Number(raw.metrics?.recent_creators) || 0,
      onlineCreators: Number(raw.metrics?.online_creators) || 0,
      teamSize: Number(raw.metrics?.team_size) || 0,
    },
    volume: raw.volume
      ? {
          minutes30d: num(raw.volume.minutes_30d),
          calls30d: num(raw.volume.calls_30d),
          coins30d: num(raw.volume.coins_30d),
        }
      : null,
    viewer: {
      isMember: Boolean(raw.viewer?.is_member),
      isSelf: Boolean(raw.viewer?.is_self),
      canManage: Boolean(raw.viewer?.can_manage),
      hasPendingRequest: Boolean(raw.viewer?.has_pending_request),
      pendingRequestId: raw.viewer?.pending_request_id ?? null,
      inAgency: Boolean(raw.viewer?.in_agency),
      willTransfer: Boolean(raw.viewer?.will_transfer),
      canApply: Boolean(raw.viewer?.can_apply),
    },
    creators: mapRoster(raw),
    staff: mapStaff(raw),
  };
}

/**
 * Kamuya açık ajans profil sayfası. Ziyaret kapısı sunucuda: ajans yayımlanmış,
 * kimliği etkin ve izleyiciyle engel yoksa döner; aksi halde null ve panel
 * çizilmez. Ekip listesi, dakika fiyatları ve 30 günlük hacim ajansın kendi
 * anahtarlarıyla (show_team/show_rates/show_volume) kapalıysa alan dışı gelir.
 * Hata durumunda da null döner; panel kişisel profilin üstünde zorunlu blok değildir.
 */
export async function fetchAgencyPublicProfile(
  userId: string,
  opts: { force?: boolean } = {}
): Promise<AgencyPublicProfile | null> {
  if (!userId) return null;

  const hit = profileCache.get(userId);
  if (!opts.force && hit && Date.now() - hit.at < PROFILE_TTL_MS) return hit.value;
  const pending = profileInFlight.get(userId);
  if (!opts.force && pending) return pending;

  const task = (async () => {
    try {
      const { data, error } = await supabase.rpc('agency_public_profile', {
        p_user_id: userId,
      });
      if (error || !data) return null;
      return mapProfile(data as AgencyProfileRaw);
    } catch {
      return null;
    } finally {
      profileInFlight.delete(userId);
    }
  })();

  profileInFlight.set(userId, task);
  const value = await task;
  profileCache.set(userId, { at: Date.now(), value });
  return value;
}

export function clearAgencyProfileCache(userId?: string): void {
  if (userId) profileCache.delete(userId);
  else profileCache.clear();
}

/* -------------------------------------------------------------------------- */
/* Birleşik arama önerisi (Kişiler + Ajanslar)                                */
/* -------------------------------------------------------------------------- */

export interface AgencySuggestionFilters {
  countries?: string[] | null;
  minCreators?: number;
  minTeam?: number;
  recentOnly?: boolean;
}

interface SuggestionRaw {
  query: string | null;
  people?: {
    user_id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
    is_online: boolean | null;
  }[];
  agencies?: {
    rank: number;
    agency_id: string;
    user_id: string;
    name: string;
    slug?: string | null;
    username: string | null;
    owner_user_id?: string | null;
    owner_username?: string | null;
    logo_url: string | null;
    country_code: string | null;
    active_creators: number | null;
    recent_creators: number | null;
    team_size: number | null;
    cover_url?: string | null;
    verification_status?: string | null;
  }[];
  agency_total?: number | null;
}

const EMPTY_SUGGESTIONS: SearchSuggestionResult = {
  query: null,
  people: [],
  agencies: [],
  agencyTotal: 0,
};

function mapSuggestions(raw: SuggestionRaw, query: string): SearchSuggestionResult {
  const people: PersonSuggestionRow[] = Array.isArray(raw.people)
    ? raw.people.map((row) => ({
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name ?? null,
        avatarUrl: row.avatar_url ?? null,
        countryCode: row.country_code ?? null,
        isOnline: Boolean(row.is_online),
      }))
    : [];
  const agencies: AgencySuggestionRow[] = Array.isArray(raw.agencies)
    ? raw.agencies.map((row) => ({
        rank: Number(row.rank) || 0,
        agencyId: row.agency_id,
        userId: row.user_id,
        name: row.name,
        slug: row.slug ?? '',
        username: row.username ?? null,
        ownerUsername: row.owner_username ?? null,
        logoUrl: row.logo_url ?? null,
        countryCode: row.country_code ?? null,
        activeCreators: Number(row.active_creators) || 0,
        recentCreators: Number(row.recent_creators) || 0,
        teamSize: Number(row.team_size) || 0,
        coverUrl: row.cover_url ?? null,
        verificationStatus: row.verification_status ?? 'unverified',
      }))
    : [];
  return {
    query: raw.query ?? query,
    people,
    agencies,
    agencyTotal: Number(raw.agency_total) || agencies.length,
  };
}

/**
 * Keşfet arama kutusundaki birleşik öneri. Sunucu tarafı görünürlük kapuları
 * Keşfet akışı ile birebir aynıdır; RPC yoksa boş sonuç döner ve akış eski
 * (filtreli liste) davranışına düşer.
 */
export async function fetchSearchSuggestions(
  query: string,
  filters: AgencySuggestionFilters = {},
  limits: { people?: number; agencies?: number } = {}
): Promise<SearchSuggestionResult> {
  const trimmed = query.trim();
  if (!trimmed) return EMPTY_SUGGESTIONS;

  const { data, error } = await supabase.rpc('search_suggestions', {
    p_query: trimmed,
    p_people_limit: limits.people ?? 6,
    p_agency_limit: limits.agencies ?? 5,
    p_country_codes: filters.countries?.length ? filters.countries : null,
    p_min_creators: filters.minCreators ?? 0,
    p_min_team: filters.minTeam ?? 0,
    p_recent_only: filters.recentOnly ?? false,
  });
  if (error || !data) return EMPTY_SUGGESTIONS;
  return mapSuggestions(data as SuggestionRaw, trimmed);
}

/* -------------------------------------------------------------------------- */
/* Ajansa katılma başvuruları                                                  */
/* -------------------------------------------------------------------------- */

/** Sunucunun RAISE ettiği ad → çeviri anahtarı. */
const JOIN_ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  forbidden: 'agencyJoin.errors.forbidden',
  agency_not_found: 'agencyJoin.errors.notFound',
  join_request_not_found: 'agencyJoin.errors.notFound',
  join_request_decided: 'agencyJoin.errors.decided',
  join_request_pending: 'agencyJoin.errors.pending',
  join_request_note_too_long: 'agencyJoin.errors.noteTooLong',
  join_request_message_too_long: 'agencyJoin.errors.messageTooLong',
  join_request_rate_limited: 'agencyJoin.errors.rateLimited',
  cannot_apply_to_own_agency: 'agencyJoin.errors.ownAgency',
  agency_identity_cannot_apply: 'agencyJoin.errors.agencyIdentity',
  agency_member_cannot_apply: 'agencyJoin.errors.alreadyMember',
  user_in_agency_cannot_apply: 'agencyJoin.errors.inAgency',
  agency_applications_closed: 'agencyJoin.errors.closed',
  creator_membership_exists: 'agencyJoin.errors.alreadyMember',
  creator_has_exclusive_agency: 'agencyJoin.errors.exclusive',
  agency_not_active: 'agencyJoin.errors.notActive',
  blocked: 'agencyJoin.errors.blocked',
};

function joinError(error: unknown): DataError {
  const raw = ((error as { message?: string } | null)?.message ?? '').trim().toLowerCase();
  const key = JOIN_ERROR_KEYS[raw];
  if (key) return new DataError(key, (error as { code?: string } | null)?.code, error);
  return toDataError(error, 'agencyJoin.errors.generic');
}

interface JoinApplyRaw {
  request_id: string;
  agency_id?: string;
  status: string;
}

interface JoinListRaw {
  agency_id: string;
  status: string;
  rows?: {
    request_id: string;
    user_id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
    price_per_minute: number | null;
    is_online: boolean | null;
    minutes_30d: number | string | null;
    minutes_all?: number | string | null;
    calls_30d?: number | null;
    stories_30d?: number | null;
    stories_all?: number | null;
    lives_30d?: number | null;
    live_minutes_30d?: number | string | null;
    live_minutes_all?: number | string | null;
    live_peak_viewers?: number | null;
    tenure_days?: number | string | null;
    earnings_coins_30d?: number | string | null;
    earnings_coins_all?: number | string | null;
    coins_spent_30d?: number | string | null;
    coins_spent_all?: number | string | null;
    messages_30d?: number | string | null;
    active_days_30d?: number | string | null;
    potential_score?: number | string | null;
    potential_grade?: string | null;
    contribution_coins_30d?: number | string | null;
    status: string;
    message: string | null;
    created_at: string | null;
    decided_at: string | null;
    membership_id: string | null;
  }[];
  total?: number | null;
  pending_count?: number | null;
  can_review?: boolean | null;
}

interface JoinStatusRaw {
  pending?: {
    request_id: string;
    agency_id: string;
    agency_name: string;
    agency_user_id: string | null;
    status: string;
    created_at: string | null;
  }[];
  pending_count?: number | null;
  review_pending_count?: number | null;
}

/** Ajans profilinden katılma başvurusu gönderir. */
export async function applyToAgency(
  agencyId: string,
  message?: string | null
): Promise<AgencyJoinMutationResult> {
  const { data, error } = await supabase.rpc('agency_join_apply', {
    p_agency_id: agencyId,
    p_message: message?.trim() ? message.trim().slice(0, 500) : null,
  });
  if (error) throw joinError(error);
  const raw = (data ?? {}) as JoinApplyRaw;
  return { requestId: raw.request_id, agencyId: raw.agency_id ?? agencyId, status: raw.status ?? 'pending' };
}

/**
 * Ajans tarafının başvuru listesi (owner/admin/manager).
 *
 * `agency_join_requests_v2`, eski RPC'nin satırlarını `agency_person_stats`
 * çıktısıyla zenginleştirir: kıdem, kazanılan ödül, harcanan coin, mesaj,
 * aktif gün, canlı dakika, potansiyel puanı/göstergesi ve tahmini katkı.
 * Eski RPC hâlâ canlıdır ve v2 onu içeriden çağırır.
 */
export async function fetchAgencyJoinRequests(
  agencyId: string,
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' = 'pending',
  limit = 50,
  offset = 0
): Promise<AgencyJoinRequestPage> {
  const { data, error } = await supabase.rpc('agency_join_requests_v2', {
    p_agency_id: agencyId,
    p_status: status,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw joinError(error);
  const raw = (data ?? {}) as JoinListRaw;
  const rows: AgencyJoinRequestRow[] = Array.isArray(raw.rows)
    ? raw.rows.map((row) => ({
        requestId: row.request_id,
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name ?? null,
        avatarUrl: row.avatar_url ?? null,
        countryCode: row.country_code ?? null,
        pricePerMinute: row.price_per_minute === null || row.price_per_minute === undefined
          ? null
          : num(row.price_per_minute),
        isOnline: Boolean(row.is_online),
        minutes30d: num(row.minutes_30d),
        activity: mapActivityStats(row as unknown as Record<string, unknown>),
        tenureDays: num(row.tenure_days),
        earningsCoins30d: num(row.earnings_coins_30d),
        earningsCoinsAll: num(row.earnings_coins_all),
        coinsSpent30d: num(row.coins_spent_30d),
        coinsSpentAll: num(row.coins_spent_all),
        messages30d: num(row.messages_30d),
        activeDays30d: num(row.active_days_30d),
        liveMinutes30d: num(row.live_minutes_30d),
        potentialScore: num(row.potential_score),
        potentialGrade: row.potential_grade ?? 'bad',
        contributionCoins30d: num(row.contribution_coins_30d),
        status: row.status,
        message: row.message ?? null,
        createdAt: row.created_at ?? null,
        decidedAt: row.decided_at ?? null,
        membershipId: row.membership_id ?? null,
      }))
    : [];
  return {
    agencyId: raw.agency_id ?? agencyId,
    status: raw.status ?? status,
    rows,
    total: Number(raw.total) || rows.length,
    pendingCount: Number(raw.pending_count) || 0,
    canReview: Boolean(raw.can_review),
  };
}

/** Baştan/ yöneticiden karar: onay ortaklığı `pending_acceptance` olarak açar. */
export async function decideAgencyJoinRequest(
  requestId: string,
  approve: boolean,
  note?: string | null
): Promise<AgencyJoinMutationResult> {
  const { data, error } = await supabase.rpc('agency_join_decide', {
    p_request_id: requestId,
    p_approve: approve,
    p_note: note?.trim() ? note.trim().slice(0, 300) : null,
  });
  if (error) throw joinError(error);
  const raw = (data ?? {}) as { request_id: string; status: string; membership_id?: string | null };
  return {
    requestId: raw.request_id ?? requestId,
    status: raw.status ?? (approve ? 'approved' : 'rejected'),
    membershipId: raw.membership_id ?? null,
  };
}

/** Başvuru sahibinin kendi isteğini geri çekmesi. */
export async function cancelAgencyJoinRequest(requestId: string): Promise<AgencyJoinMutationResult> {
  const { data, error } = await supabase.rpc('agency_join_cancel', { p_request_id: requestId });
  if (error) throw joinError(error);
  const raw = (data ?? {}) as { request_id: string; status: string };
  return { requestId: raw.request_id ?? requestId, status: raw.status ?? 'cancelled' };
}

/** Kişinin bekleyen başvuruları ve ajansın inceleme kuyruğu. */
export async function fetchAgencyJoinStatus(agencyId?: string | null): Promise<AgencyJoinStatus> {
  const { data, error } = await supabase.rpc('agency_join_status', { p_agency_id: agencyId ?? null });
  if (error) throw joinError(error);
  const raw = (data ?? {}) as JoinStatusRaw;
  const pending: AgencyJoinPendingRow[] = Array.isArray(raw.pending)
    ? raw.pending.map((row) => ({
        requestId: row.request_id,
        agencyId: row.agency_id,
        agencyName: row.agency_name,
        agencyUserId: row.agency_user_id ?? null,
        status: row.status,
        createdAt: row.created_at ?? null,
      }))
    : [];
  return {
    pending,
    pendingCount: Number(raw.pending_count) || pending.length,
    reviewPendingCount: Number(raw.review_pending_count) || 0,
  };
}

