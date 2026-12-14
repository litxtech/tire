import type { AppLanguage } from '@/i18n/languages';

export type EarnCategory = 'instagram' | 'referral' | 'feedback' | 'bug' | 'onboarding';
export type EarnMode = 'auto' | 'evidence';
export type EarnAction = 'open' | 'claim' | 'submit' | 'info' | 'invite';
export type EarnStatus =
  | 'not_started'
  | 'in_progress'
  | 'evidence_needed'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'rewarded';
export type EarnSubmissionStatus =
  | 'pending'
  | 'in_review'
  | 'evidence_needed'
  | 'approved'
  | 'rejected'
  | 'appealed'
  | 'rewarded'
  | 'expired'
  | 'cancelled';
export type EarnEvidenceKind = 'image' | 'video' | 'document' | 'link';
export type EarnRewardStatus = 'pending' | 'credited' | 'held' | 'failed' | 'reversed';

export interface LocalizedText {
  en?: string;
  tr?: string;
  [language: string]: string | undefined;
}

export interface EarnLimits {
  dailySubmissionLimit: number;
  monthlySubmissionLimit: number;
  lifetimeSubmissionLimit: number;
  holdHours: number;
  minTextLength: number;
  maxTextLength: number;
  maxEvidenceCount: number;
  allowAppeal: boolean;
}

export interface EarnCounts {
  dailySubmitted: number;
  monthlySubmitted: number;
  lifetimeSubmitted: number;
  hourSubmitted: number;
  dailyCoins: number;
  monthlyCoins: number;
  lifetimeCoins: number;
}

export interface EarnLatestSubmission {
  id: string;
  status: EarnSubmissionStatus;
  submittedAt: string;
  reviewEligibleAt: string;
  decisionReason: string | null;
  coinsAwarded: number;
  appealDeadline: string | null;
  suspicious: boolean;
}

export interface EarnTask {
  id: string;
  code: string;
  category: EarnCategory;
  mode: EarnMode;
  action: EarnAction;
  title: LocalizedText;
  description: LocalizedText;
  instructions: LocalizedText;
  icon: string | null;
  imageUrl: string | null;
  rewardCoins: number;
  sortOrder: number;
  ctaLabel: LocalizedText;
  ctaRoute: string | null;
  shareText: LocalizedText;
  shareUrl: string | null;
  requiresEvidence: boolean;
  evidenceKinds: EarnEvidenceKind[];
  reviewRequired: boolean;
  languageCodes: string[] | null;
  startsAt: string | null;
  endsAt: string | null;
  countryCodes: string[] | null;
  status: EarnStatus;
  conditionComplete: boolean;
  claimed: boolean;
  claimable: boolean;
  canSubmit: boolean;
  limitReached: boolean;
  progress: number;
  targetCount: number;
  counts: EarnCounts;
  limits: EarnLimits;
  latestSubmission: EarnLatestSubmission | null;
}

export interface EarnEvidence {
  id: string;
  kind: EarnEvidenceKind;
  storagePath: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  note: string | null;
  createdAt: string;
}

export interface EarnAppeal {
  id: string;
  status: 'pending' | 'upheld' | 'rejected';
  reason: string;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface EarnSubmission {
  id: string;
  status: EarnSubmissionStatus;
  attemptNo: number;
  title: string | null;
  body: string | null;
  form: Record<string, unknown>;
  submittedAt: string;
  reviewEligibleAt: string;
  decidedAt: string | null;
  decisionReason: string | null;
  coinsAwarded: number;
  appealDeadline: string | null;
  suspicious: boolean;
  evidence: EarnEvidence[];
  appeal: EarnAppeal | null;
}

export interface EarnDetail {
  task: Omit<EarnTask, 'status' | 'claimed' | 'claimable' | 'canSubmit' | 'limitReached' | 'progress' | 'targetCount' | 'counts' | 'latestSubmission' | 'conditionComplete'> & {
    limits: EarnLimits & { appealWindowDays: number };
  };
  counts: EarnCounts;
  conditionComplete: boolean;
  submissions: EarnSubmission[];
}

export interface EarnHistoryEntry {
  id: string;
  taskId: string;
  taskCode: string;
  title: LocalizedText;
  role: 'user' | 'inviter' | 'invitee';
  coins: number;
  status: EarnRewardStatus;
  submissionId: string | null;
  creditedAt: string | null;
  createdAt: string;
}

export interface EarnSummary {
  totalEarned: number;
  completedTasks: number;
  pendingSubmissions: number;
  todayEarned: number;
}

export interface EarnBoard {
  serverNow: string;
  wallet: { purchasedCoins: number; bonusCoins: number; totalCoins: number };
  summary: EarnSummary;
  unreadNotifications: number;
  tasks: EarnTask[];
  history: EarnHistoryEntry[];
  campaigns: { id: string; code: string; name: LocalizedText; description: LocalizedText; endsAt: string | null }[];
}

export interface EarnSubmitInput {
  taskId: string;
  submissionId: string;
  title?: string | null;
  body?: string | null;
  form?: Record<string, unknown>;
  sharePlatform?: string | null;
  deviceHash?: string | null;
  evidence: EarnEvidenceInput[];
}

export interface EarnEvidenceInput {
  kind: 'image' | 'video' | 'document';
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  contentHash: string;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  note?: string | null;
}

export interface EarnSubmitResult {
  submitted: boolean;
  submissionId: string;
  status: EarnSubmissionStatus;
  reviewEligibleAt: string;
  riskScore: number;
  reward: { credited?: boolean; held?: boolean; coins?: number } | null;
}

export type EarnNotificationKind =
  | 'task_available'
  | 'submission_received'
  | 'evidence_required'
  | 'submission_approved'
  | 'submission_rejected'
  | 'reward_held'
  | 'appeal_resolved'
  | 'invite_completed';

export const EARN_CATEGORY_ORDER: EarnCategory[] = [
  'onboarding',
  'instagram',
  'referral',
  'feedback',
  'bug',
];

export function earnLocalized(text: LocalizedText | undefined, language: AppLanguage, fallback = ''): string {
  if (!text) return fallback;
  const value = text[language] ?? text.en;
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** Talimatlar düz metin veya adım listesi olarak gelebilir. */
export function earnLocalizedSteps(text: LocalizedText | undefined, language: AppLanguage): string[] {
  if (!text) return [];
  const value = text[language] ?? text.en;
  if (Array.isArray(value)) return value.filter((step): step is string => typeof step === 'string' && step.trim().length > 0);
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/\n+/)
      .map((line) => line.replace(/^\s*[-*\u2022]\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

export function earnStatusTone(status: EarnStatus): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'rewarded':
    case 'approved':
      return 'success';
    case 'under_review':
      return 'warning';
    case 'evidence_needed':
      return 'accent';
    case 'rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}
