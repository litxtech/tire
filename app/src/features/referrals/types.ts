/** SIGO INVITE kampanyası ve davet paneli tipleri (RPC çıktıları). */

export type ReferralStatus =
  | 'LINK_OPENED'
  | 'REGISTRATION_PENDING'
  | 'REGISTERED'
  | 'CONTACT_VERIFIED'
  | 'PROFILE_COMPLETED'
  | 'FIRST_CALL_PENDING'
  | 'FIRST_CALL_COMPLETED'
  | 'SPENDING_PENDING'
  | 'SPENDING_COMPLETED'
  | 'FINAL_REVIEW'
  | 'COMPLETED'
  | 'REWARD_DISTRIBUTED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'SUSPICIOUS';

export type ReferralStepKind = 'registration' | 'first_call' | 'spending' | 'final';

export type ReferralStepStatus = 'pending' | 'completed' | 'held' | 'review';

export type ReferralRewardStatus = 'pending' | 'credited' | 'held' | 'failed' | 'reversed' | 'rejected';

export type ReferralFilter =
  | 'all'
  | 'invited'
  | 'registered'
  | 'in_progress'
  | 'completed'
  | 'expired'
  | 'rewarded'
  | 'suspicious';

export type ReferralPeriod = 'week' | 'month' | 'all';

export interface ReferralStep {
  kind: ReferralStepKind;
  position: number;
  /** Sunucu jsonb yerelleştirme nesnesi döndürür; düz metin eski kayıtlar için. */
  title: string | Record<string, string>;
  description: string | Record<string, string>;
  reward_coins: number;
  status?: ReferralStepStatus;
  completed_at?: string | null;
}

export interface ReferralCampaign {
  id: string;
  code: string;
  name: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  expiration_days: number;
  registration_reward_coins: number;
  first_call_reward_coins: number;
  spending_reward_coins: number;
  final_bonus_coins: number;
  total_reward_coins: number;
  min_call_seconds: number;
  min_spend_coins: number;
  max_referral_age_days: number;
  eligible_countries: string[] | null;
  leaderboard_enabled: boolean;
  leaderboard_prize_coins: number;
  share_base_url: string;
  steps: ReferralStep[];
}

export interface ReferralStats {
  total_invited: number;
  registered: number;
  completed: number;
  pending: number;
  expired?: number;
  suspicious?: number;
  earned_coins: number;
  potential_coins: number;
}

export interface ReferralFriend {
  invitee_id: string;
  username: string | null;
  name: string;
  avatar_url: string | null;
  invited_at: string;
  registered_at: string | null;
  completed_at: string | null;
  status: ReferralStatus;
  expires_at: string;
  remaining_days: number;
  earned_coins: number;
  potential_coins: number;
  progress_percent: number;
  reward_status: 'pending' | 'credited' | 'held' | 'rejected' | 'expired';
  review_status: string;
  risk_level: 'ok' | 'watch' | 'review' | 'high';
  attribution_source: string | null;
  steps: ReferralStep[];
}

export interface ReferralRewardEntry {
  id: string;
  kind: ReferralStepKind;
  coins: number;
  status: ReferralRewardStatus;
  created_at: string;
  credited_at: string | null;
  username: string | null;
}

export interface ReferralDashboard {
  code: string | null;
  link: string | null;
  deep_link: string | null;
  campaign: ReferralCampaign | null;
  stats: ReferralStats;
  friends: {
    rows: ReferralFriend[];
    total: number;
    limit: number;
    offset: number;
  };
  reward_history: ReferralRewardEntry[];
}

export interface ReferralLeaderboardRow {
  rank: number;
  username: string | null;
  avatar_url: string | null;
  completed: number;
  coins: number;
  is_me: boolean;
}

export interface ReferralSummary {
  code: string | null;
  link: string | null;
  deep_link: string | null;
  campaign: ReferralCampaign | null;
  stats: ReferralStats;
}

export interface ReferralLeaderboard {
  enabled: boolean;
  period: ReferralPeriod;
  prize_coins?: number;
  rows: ReferralLeaderboardRow[];
  me: { rank: number; completed: number; coins: number } | null;
  total_participants: number;
}

export interface ReferralApplyResult {
  inviter_username: string | null;
  flagged: boolean;
  verified: boolean;
  already_applied: boolean;
  status: string;
  expires_at: string | null;
  campaign?: ReferralCampaign | null;
}

export interface ReferralLinkInfo {
  code: string;
  /** Website tıklama token'ı (opsiyonel). */
  token: string | null;
}

export interface ReferralPublicConfig {
  campaign: ReferralCampaign | null;
  valid: boolean;
  inviter_username?: string | null;
  inviter_avatar_url?: string | null;
}
