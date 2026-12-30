import type { Tone } from './labels';

/**
 * SIGO INVITE (yeni kampanya modeli) aşama/durum sözlükleri ve
 * `admin_get_referral` / `admin_referral_summary` yanıt tipleri.
 * Kullanıcı Davetleri ekranında davetli başına aşama görünümü için kullanılır.
 */

export const REFERRAL_REVIEW_LABELS: Record<string, string> = {
  none: 'İnceleme yok',
  pending: 'İnceleme bekliyor',
  hold: 'Beklemede',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

export const REFERRAL_REWARD_STATUS_LABELS: Record<string, string> = {
  pending: 'Bekliyor',
  credited: 'Hesaba geçti',
  held: 'Beklemede',
  failed: 'Başarısız',
  reversed: 'Geri alındı',
  rejected: 'Reddedildi',
};

export const REFERRAL_REWARD_KIND_LABELS: Record<string, string> = {
  registration: 'Kayıt',
  first_call: 'İlk görüşme',
  spending: 'Harcama',
  final: 'Final bonusu',
  purchase: 'İlk paket alımı',
  sale: 'Görüşmede paket satışı',
};

export const REFERRAL_MILESTONE_STATUS_LABELS: Record<string, string> = {
  pending: 'Bekliyor',
  completed: 'Tamamlandı',
  held: 'Onay bekliyor',
  review: 'İncelemede',
  awarded: 'Ödendi',
  cancelled: 'İptal edildi',
  expired: 'Süresi doldu',
  invalidated: 'Geçersiz',
};

/** Davet durumu (invites.status) için rozet tonu. */
export function referralStatusTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  if (status === 'COMPLETED' || status === 'REWARD_DISTRIBUTED') return 'success';
  if (status === 'REJECTED' || status === 'SUSPICIOUS') return 'danger';
  if (status === 'EXPIRED' || status === 'FINAL_REVIEW') return 'warning';
  if (status === 'LINK_OPENED' || status === 'REGISTRATION_PENDING') return 'neutral';
  return 'accent';
}

export function referralReviewTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'hold') return 'warning';
  return 'neutral';
}

export function referralRewardTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  if (status === 'credited') return 'success';
  if (status === 'failed' || status === 'reversed' || status === 'rejected') return 'danger';
  if (status === 'pending' || status === 'held') return 'warning';
  return 'neutral';
}

export function referralMilestoneTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  if (status === 'completed' || status === 'awarded') return 'success';
  if (status === 'held' || status === 'review') return 'warning';
  if (status === 'cancelled' || status === 'expired' || status === 'invalidated') return 'danger';
  return 'neutral';
}

export interface ReferralCampaignInfo {
  id: string;
  code: string;
  name: string;
  status: 'draft' | 'active' | 'paused' | 'ended';
  expiration_days: number;
  purchase_reward_minor?: number;
  sale_reward_minor?: number;
  min_purchase_minor?: number;
  min_sale_minor?: number;
  reward_hold_hours?: number;
  risk_review_threshold?: number;
  risk_hold_threshold?: number;
}

export interface ReferralSummaryInfo {
  campaign: ReferralCampaignInfo | null;
}

export interface ReferralRewardInfo {
  id: string;
  kind: string;
  coins: number;
  amount_minor: number;
  status: string;
  attempts: number;
  last_error: string | null;
  ledger_id: string | null;
  created_at: string | null;
  credited_at: string | null;
}

export interface ReferralMilestoneEvidence {
  payment_id?: string | null;
  sale_id?: string | null;
  amount_minor?: number | null;
  qualifying_at?: string | null;
  release_after?: string | null;
  held_reason?: string | null;
  rejected_reason?: string | null;
  [key: string]: unknown;
}

export interface ReferralMilestoneInfo {
  id: string;
  kind: string;
  status: string;
  completed_at: string | null;
  awarded_at: string | null;
  evidence: ReferralMilestoneEvidence | null;
}

export interface ReferralRiskEventInfo {
  id: string;
  event_type: string;
  severity: number | string;
  details: Record<string, unknown> | null;
  resolved_at: string | null;
  created_at: string | null;
}

export interface ReferralDetailInfo {
  invite: {
    status: string;
    attribution_source: string | null;
    created_at: string | null;
    expires_at: string | null;
    completed_at: string | null;
    risk_score: number;
    review_status: string;
    review_reason: string | null;
    reward_hold: boolean;
    flagged: boolean;
    flag_reason: string | null;
    unlinked_at: string | null;
    campaign_id: string | null;
    total_reward_coins: number;
    total_reward_minor: number;
  };
  invitee: {
    id: string;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
  } | null;
  inviter: { id: string; username: string | null; avatar_url: string | null } | null;
  milestones: ReferralMilestoneInfo[];
  rewards: ReferralRewardInfo[];
  risk_events: ReferralRiskEventInfo[];
  audit: {
    id: string;
    admin_id: string | null;
    action: string;
    reason: string | null;
    created_at: string | null;
  }[];
}
