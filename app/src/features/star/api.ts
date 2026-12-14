import type { TranslationKey } from '@/i18n';
import { mapFeedPost } from '@/features/feed/api';
import type { FeedPost } from '@/features/feed/types';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  StarBadge,
  StarBadgeType,
  StarBestPost,
  StarContestResults,
  StarContestSummary,
  StarCurrent,
  StarFeaturedItem,
  StarFeaturedSection,
  StarLeaderboard,
  StarLeaderboardEntry,
  StarProfileSummary,
  StarResultItem,
  StarSummary,
  StarWinner,
} from './types';

const ERROR_KEYS: Record<string, TranslationKey> = {
  star_disabled: 'star.errors.disabled',
  invalid_rating: 'star.errors.rating',
  cannot_rate_self: 'star.errors.self',
  rating_invalidated: 'star.errors.invalidated',
  account_too_new: 'star.errors.tooNew',
  rate_limited: 'star.errors.rateLimited',
  post_not_found: 'star.errors.notFound',
  forbidden: 'star.errors.blocked',
  not_authenticated: 'errors.sessionRequired',
};

export function toStarError(error: unknown, fallback: TranslationKey = 'star.errors.submit'): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string } | undefined;
  const message = (raw?.message ?? '').toLowerCase();
  for (const [needle, key] of Object.entries(ERROR_KEYS)) {
    if (message.includes(needle)) return new DataError(key, raw?.code, error);
  }
  return toDataError(error, fallback);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toInt(value: unknown): number {
  const parsed = toNumber(value);
  return parsed === null ? 0 : Math.round(parsed);
}

function toBadgeType(value: unknown): StarBadgeType | null {
  return value === 'gold' || value === 'silver' || value === 'bronze' ? value : null;
}

interface RawSummary {
  post_id?: string;
  enabled?: boolean | null;
  rating_count?: number | string | null;
  average?: number | string | null;
  weighted?: number | string | null;
  my_rating?: number | string | null;
  my_rating_status?: string | null;
  can_rate?: boolean | null;
}

interface RawContest {
  id?: string;
  title?: string;
  starts_at?: string;
  ends_at?: string;
  timezone?: string;
  status?: string;
  winners_count?: number | string | null;
  finalized_at?: string | null;
  minimum_ratings?: number | string | null;
  minimum_account_age_days?: number | string | null;
  minimum_content_age_hours?: number | string | null;
  gold_coins?: number | string | null;
  silver_coins?: number | string | null;
  bronze_coins?: number | string | null;
  featured_days?: number | string | null;
}

interface RawBadge {
  id?: string;
  badge_type?: string;
  name?: string;
  description?: string | null;
  image_url?: string | null;
  accent_color?: string | null;
}

interface RawWinner {
  rank?: number | string | null;
  post_id?: string;
  user_id?: string;
  username?: string;
  avatar_url?: string | null;
  final_score?: number | string | null;
  rating_count?: number | string | null;
  badge_type?: string | null;
}

function mapSummary(raw: RawSummary): StarSummary {
  const status = raw.my_rating_status === 'invalid' ? 'invalid' : raw.my_rating_status === 'valid' ? 'valid' : null;
  return {
    postId: asString(raw.post_id),
    enabled: raw.enabled !== false,
    ratingCount: toInt(raw.rating_count),
    average: toNumber(raw.average),
    weighted: toNumber(raw.weighted),
    myRating: toNumber(raw.my_rating),
    myRatingStatus: status,
    canRate: Boolean(raw.can_rate),
  };
}

function mapBadge(raw: RawBadge | null | undefined): StarBadge | null {
  if (!raw || !raw.badge_type) return null;
  const badgeType = toBadgeType(raw.badge_type);
  if (!badgeType) return null;
  return {
    id: asString(raw.id),
    badgeType,
    name: asString(raw.name),
    description: raw.description ?? null,
    imageUrl: raw.image_url ?? null,
    accentColor: raw.accent_color ?? null,
  };
}

function mapContest(raw: RawContest | null | undefined): StarContestSummary | null {
  if (!raw || !raw.id) return null;
  const status =
    raw.status === 'draft' ||
    raw.status === 'active' ||
    raw.status === 'paused' ||
    raw.status === 'cancelled'
      ? raw.status
      : 'finalized';
  return {
    id: asString(raw.id),
    title: asString(raw.title),
    startsAt: asString(raw.starts_at),
    endsAt: asString(raw.ends_at),
    timezone: asString(raw.timezone) || 'UTC',
    status,
    winnersCount: toInt(raw.winners_count),
    finalizedAt: raw.finalized_at ?? null,
    minimumRatings: toNumber(raw.minimum_ratings),
    minimumAccountAgeDays: toNumber(raw.minimum_account_age_days),
    minimumContentAgeHours: toNumber(raw.minimum_content_age_hours),
    goldCoins: toNumber(raw.gold_coins),
    silverCoins: toNumber(raw.silver_coins),
    bronzeCoins: toNumber(raw.bronze_coins),
    featuredDays: toNumber(raw.featured_days),
  };
}

function mapWinner(raw: RawWinner): StarWinner {
  return {
    rank: toInt(raw.rank),
    postId: asString(raw.post_id),
    userId: asString(raw.user_id),
    username: asString(raw.username),
    avatarUrl: raw.avatar_url ?? null,
    finalScore: toNumber(raw.final_score) ?? 0,
    ratingCount: toInt(raw.rating_count),
    badgeType: toBadgeType(raw.badge_type),
  };
}

function mapPost(raw: unknown): FeedPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const post = mapFeedPost(raw as Parameters<typeof mapFeedPost>[0]);
  return post.id ? post : null;
}

export async function fetchStarSummary(postId: string): Promise<StarSummary> {
  const { data, error } = await supabase.rpc('star_post_summary', { p_post_id: postId });
  if (error) throw toStarError(error, 'star.errors.load');
  return mapSummary((data ?? {}) as RawSummary);
}

export async function submitStarRating(postId: string, rating: number): Promise<StarSummary> {
  const { data, error } = await supabase.rpc('star_submit_rating', {
    p_post_id: postId,
    p_rating: rating,
  });
  if (error) throw toStarError(error, 'star.errors.submit');
  return mapSummary((data ?? {}) as RawSummary);
}

export async function fetchStarCurrent(): Promise<StarCurrent> {
  const { data, error } = await supabase.rpc('star_current');
  if (error) throw toStarError(error, 'star.errors.load');
  const raw = (data ?? {}) as {
    enabled?: boolean;
    bayesian_m?: number | string | null;
    default_min_ratings?: number | string | null;
    top_rated_min_ratings?: number | string | null;
    active_contest?: RawContest | null;
    latest_contest?: RawContest | null;
    winners?: RawWinner[] | null;
  };
  return {
    enabled: raw.enabled !== false,
    bayesianM: toInt(raw.bayesian_m),
    defaultMinRatings: toInt(raw.default_min_ratings),
    topRatedMinRatings: toInt(raw.top_rated_min_ratings),
    activeContest: mapContest(raw.active_contest),
    latestContest: mapContest(raw.latest_contest),
    winners: Array.isArray(raw.winners) ? raw.winners.map(mapWinner) : [],
  };
}

function mapLeaderboardEntry(raw: unknown): StarLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as {
    rank?: number | string | null;
    post_id?: string;
    user_id?: string;
    username?: string;
    avatar_url?: string | null;
    final_score?: number | string | null;
    rating_count?: number | string | null;
    badge_type?: string | null;
  };
  const postId = asString(row.post_id);
  if (!postId) return null;
  return {
    rank: toInt(row.rank),
    postId,
    userId: asString(row.user_id),
    username: asString(row.username),
    avatarUrl: row.avatar_url ?? null,
    finalScore: toNumber(row.final_score) ?? 0,
    ratingCount: toInt(row.rating_count),
    badgeType: toBadgeType(row.badge_type),
  };
}

export async function fetchStarLeaderboard(limit = 50): Promise<StarLeaderboard> {
  const { data, error } = await supabase.rpc('star_public_leaderboard', { p_limit: limit });
  if (error) throw toStarError(error, 'star.errors.load');
  const raw = (data ?? {}) as {
    enabled?: boolean;
    contest?: RawContest | null;
    entries?: unknown[] | null;
    me?: unknown;
    latest_contest?: RawContest | null;
    winners?: RawWinner[] | null;
  };
  const entries: StarLeaderboardEntry[] = [];
  for (const entry of Array.isArray(raw.entries) ? raw.entries : []) {
    const mapped = mapLeaderboardEntry(entry);
    if (mapped) entries.push(mapped);
  }
  return {
    enabled: raw.enabled !== false,
    contest: mapContest(raw.contest),
    entries,
    me: mapLeaderboardEntry(raw.me),
    latestContest: mapContest(raw.latest_contest),
    winners: Array.isArray(raw.winners) ? raw.winners.map(mapWinner) : [],
  };
}

export async function fetchStarFeatured(
  section: StarFeaturedSection,
  limit = 12
): Promise<StarFeaturedItem[]> {
  const { data, error } = await supabase.rpc('feed_star_featured', {
    p_section: section,
    p_limit: limit,
  });
  if (error) throw toStarError(error, 'star.errors.load');
  const rows = Array.isArray(data) ? data : [];
  const items: StarFeaturedItem[] = [];
  for (const raw of rows as {
    placement_type?: string;
    starts_at?: string;
    ends_at?: string | null;
    contest_id?: string | null;
    post?: unknown;
  }[]) {
    const post = mapPost(raw.post);
    if (!post) continue;
    items.push({
      placementType:
        raw.placement_type === 'gold' ||
        raw.placement_type === 'silver' ||
        raw.placement_type === 'bronze' ||
        raw.placement_type === 'editorial'
          ? raw.placement_type
          : 'top_rated',
      startsAt: asString(raw.starts_at),
      endsAt: raw.ends_at ?? null,
      contestId: raw.contest_id ?? null,
      post,
    });
  }
  return items;
}

export async function fetchStarContestResults(
  contestId: string | null = null,
  limit = 20
): Promise<StarContestResults> {
  const { data, error } = await supabase.rpc('star_contest_results', {
    p_contest_id: contestId,
    p_limit: limit,
  });
  if (error) throw toStarError(error, 'star.errors.load');
  const raw = (data ?? {}) as { contest?: RawContest | null; items?: unknown[] | null };
  const items: StarResultItem[] = [];
  for (const entry of Array.isArray(raw.items) ? raw.items : []) {
    const row = entry as {
      rank?: number | string | null;
      final_score?: number | string | null;
      rating_count?: number | string | null;
      badge_type?: string | null;
      post?: unknown;
    };
    const post = mapPost(row.post);
    if (!post) continue;
    items.push({
      rank: toInt(row.rank),
      finalScore: toNumber(row.final_score) ?? 0,
      ratingCount: toInt(row.rating_count),
      badgeType: toBadgeType(row.badge_type),
      post,
    });
  }
  return { contest: mapContest(raw.contest), items };
}

export async function fetchStarProfileSummary(userId: string): Promise<StarProfileSummary> {
  const { data, error } = await supabase.rpc('star_profile_summary', { p_user_id: userId });
  if (error) throw toStarError(error, 'star.errors.load');
  const raw = (data ?? {}) as {
    hidden?: boolean;
    gold?: number | string | null;
    silver?: number | string | null;
    bronze?: number | string | null;
    finalist_count?: number | string | null;
    best_rank?: number | string | null;
    last_award_at?: string | null;
    badge?: RawBadge | null;
    best_posts?: {
      average?: number | string | null;
      rating_count?: number | string | null;
      weighted?: number | string | null;
      post?: unknown;
    }[];
  };
  const bestPosts: StarBestPost[] = [];
  for (const entry of Array.isArray(raw.best_posts) ? raw.best_posts : []) {
    const post = mapPost(entry.post);
    if (!post) continue;
    bestPosts.push({
      average: toNumber(entry.average),
      ratingCount: toInt(entry.rating_count),
      weighted: toNumber(entry.weighted),
      post,
    });
  }
  return {
    hidden: Boolean(raw.hidden),
    gold: toInt(raw.gold),
    silver: toInt(raw.silver),
    bronze: toInt(raw.bronze),
    finalistCount: toInt(raw.finalist_count),
    bestRank: toNumber(raw.best_rank),
    lastAwardAt: raw.last_award_at ?? null,
    badge: mapBadge(raw.badge),
    bestPosts,
  };
}

export const STAR_GOLD = '#F5B301';
