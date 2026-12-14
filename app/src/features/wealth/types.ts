export interface WealthEntry {
  rank: number;
  userId: string | null;
  username: string;
  avatarUrl: string | null;
  coins: number;
  levelCode: string | null;
  levelName: Record<string, string | undefined> | null;
}

export interface WealthLeaderboard {
  weekStart: string;
  weekEnd: string;
  isCurrent: boolean;
  isFinalized: boolean;
  participantCount: number;
  totalCoins: number;
  entries: WealthEntry[];
  me: WealthEntry | null;
  settingsEnabled: boolean;
}

export interface WealthWeek {
  weekStart: string;
  participantCount: number;
  totalCoins: number;
  finalized: boolean;
  isCurrent: boolean;
}

/** Haftalık "en çok hediye gönderenler" satırı. `coins` gönderilen hediye tutarıdır. */
export interface GiftLeaderboardEntry {
  rank: number;
  userId: string | null;
  username: string;
  avatarUrl: string | null;
  coins: number;
  giftCount: number;
  levelCode: string | null;
  levelName: Record<string, string | undefined> | null;
}

export interface GiftLeaderboard {
  weekStart: string;
  weekEnd: string;
  isCurrent: boolean;
  isFinalized: boolean;
  participantCount: number;
  totalCoins: number;
  entries: GiftLeaderboardEntry[];
  me: GiftLeaderboardEntry | null;
  settingsEnabled: boolean;
}

export interface PushPreferences {
  weeklyWealth: boolean;
  friendRequests: boolean;
  activeDevices: number;
}

interface RawEntry {
  rank: number | string;
  user_id?: string | null;
  username: string;
  avatar_url: string | null;
  coins: number | string;
  level_code: string | null;
  level_name: Record<string, string | undefined> | null;
}

export interface RawLeaderboard {
  week_start: string;
  week_end: string;
  is_current: boolean;
  is_finalized: boolean;
  participant_count: number;
  total_coins: number | string;
  entries: RawEntry[];
  me: RawEntry | null;
  settings_enabled: boolean;
}

export interface RawWeek {
  week_start: string;
  participant_count: number;
  total_coins: number | string;
  finalized: boolean;
  is_current: boolean;
}

interface RawGiftEntry {
  rank: number | string;
  user_id?: string | null;
  username: string;
  avatar_url: string | null;
  coins: number | string;
  gift_count: number | string;
  level_code: string | null;
  level_name: Record<string, string | undefined> | null;
}

export interface RawGiftLeaderboard {
  week_start: string;
  week_end: string;
  is_current: boolean;
  is_finalized: boolean;
  participant_count: number;
  total_coins: number | string;
  entries: RawGiftEntry[];
  me: RawGiftEntry | null;
  settings_enabled: boolean;
}
