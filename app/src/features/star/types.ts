import type { FeedPost } from '@/features/feed/types';

export type StarBadgeType = 'gold' | 'silver' | 'bronze';
export type StarFeaturedSection = 'weekly_winners' | 'gold' | 'silver' | 'bronze' | 'top_rated';

export interface StarSummary {
  postId: string;
  enabled: boolean;
  ratingCount: number;
  average: number | null;
  weighted: number | null;
  myRating: number | null;
  myRatingStatus: 'valid' | 'invalid' | null;
  canRate: boolean;
}

export interface StarBadge {
  id: string;
  badgeType: StarBadgeType;
  name: string;
  description: string | null;
  imageUrl: string | null;
  accentColor: string | null;
}

export interface StarContestSummary {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: 'draft' | 'active' | 'paused' | 'finalized' | 'cancelled';
  winnersCount: number;
  finalizedAt: string | null;
  minimumRatings: number | null;
  minimumAccountAgeDays: number | null;
  minimumContentAgeHours: number | null;
  goldCoins: number | null;
  silverCoins: number | null;
  bronzeCoins: number | null;
  featuredDays: number | null;
}

export interface StarWinner {
  rank: number;
  postId: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  finalScore: number;
  ratingCount: number;
  badgeType: StarBadgeType | null;
}

export interface StarCurrent {
  enabled: boolean;
  bayesianM: number;
  defaultMinRatings: number;
  topRatedMinRatings: number;
  activeContest: StarContestSummary | null;
  latestContest: StarContestSummary | null;
  winners: StarWinner[];
}

export interface StarFeaturedItem {
  placementType: 'gold' | 'silver' | 'bronze' | 'top_rated' | 'editorial';
  startsAt: string;
  endsAt: string | null;
  contestId: string | null;
  post: FeedPost;
}

export interface StarResultItem {
  rank: number;
  finalScore: number;
  ratingCount: number;
  badgeType: StarBadgeType | null;
  post: FeedPost;
}

export interface StarContestResults {
  contest: StarContestSummary | null;
  items: StarResultItem[];
}

/** Canlı haftalık listede yer alan içerik sahibi. */
export interface StarLeaderboardEntry {
  rank: number;
  postId: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  finalScore: number;
  ratingCount: number;
  badgeType: StarBadgeType | null;
}

export interface StarLeaderboard {
  enabled: boolean;
  contest: StarContestSummary | null;
  entries: StarLeaderboardEntry[];
  me: StarLeaderboardEntry | null;
  latestContest: StarContestSummary | null;
  winners: StarWinner[];
}

export interface StarBestPost {
  average: number | null;
  ratingCount: number;
  weighted: number | null;
  post: FeedPost;
}

export interface StarProfileSummary {
  hidden: boolean;
  gold: number;
  silver: number;
  bronze: number;
  finalistCount: number;
  bestRank: number | null;
  lastAwardAt: string | null;
  badge: StarBadge | null;
  bestPosts: StarBestPost[];
}
