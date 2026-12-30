import type { AppLanguage } from '@/i18n/languages';

export type TaskType = 'daily' | 'weekly' | 'special';

export type TaskCondition =
  | 'login_day'
  | 'login_days'
  | 'login_streak'
  | 'profile_complete'
  | 'email_verified'
  | 'first_call'
  | 'profile_views'
  | 'invite_verified'
  | 'first_message'
  | 'story_share'
  | 'feed_comment'
  | 'feed_like';

export type TaskNotificationKind =
  | 'daily_tasks'
  | 'task_completed'
  | 'reward_credited'
  | 'weekly_expiring'
  | 'campaign_started';

interface LocalizedText {
  en?: string;
  tr?: string;
  [language: string]: string | undefined;
}

export interface TaskItem {
  id: string;
  code: string;
  taskType: TaskType;
  conditionType: TaskCondition;
  title: LocalizedText;
  description: LocalizedText;
  rewardCoins: number;
  targetCount: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
  autoClaim: boolean;
  claimedAt: string | null;
  periodStart: string;
  endsAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  taskCode: string;
  taskType: TaskType;
  title: LocalizedText;
  coins: number;
  periodStart: string;
  ledgerId: string | null;
  flagged: boolean;
  createdAt: string;
}

export interface TaskWallet {
  purchasedCoins: number;
  bonusCoins: number;
  totalCoins: number;
}

export interface TaskBoard {
  serverNow: string;
  dailyStartsAt: string;
  dailyEndsAt: string;
  weeklyStartsAt: string;
  weeklyEndsAt: string;
  wallet: TaskWallet;
  totalEarned: number;
  unreadNotifications: number;
  tasks: TaskItem[];
  history: TaskHistoryEntry[];
}

export interface TaskClaimResult {
  credited: boolean;
  alreadyClaimed: boolean;
  coins: number;
  ledgerId: string | null;
  bonusBalance?: number;
  periodStart: string;
}

export interface TaskNotification {
  id: string;
  kind: TaskNotificationKind;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface TaskNotificationList {
  unread: number;
  rows: TaskNotification[];
}

export interface InviteCodeInfo {
  code: string;
}

export interface ApplyInviteResult {
  inviterUsername: string | null;
  flagged: boolean;
  verified: boolean;
  alreadyApplied: boolean;
}

interface TaskRow {
  id: string;
  code: string;
  task_type: TaskType;
  condition_type: TaskCondition;
  title: LocalizedText;
  description: LocalizedText;
  reward_coins: number;
  target_count: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
  auto_claim: boolean;
  claimed_at: string | null;
  period_start: string;
  ends_at: string;
}

interface TaskHistoryRow {
  id: string;
  task_id: string;
  task_code: string;
  task_type: TaskType;
  title: LocalizedText;
  coins: number;
  period_start: string;
  ledger_id: string | null;
  flagged: boolean;
  created_at: string;
}

interface TaskBoardPayload {
  server_now: string;
  daily_starts_at: string;
  daily_ends_at: string;
  weekly_starts_at: string;
  weekly_ends_at: string;
  wallet: { purchased_coins: number; bonus_coins: number; total_coins: number };
  total_earned: number;
  unread_notifications: number;
  tasks: TaskRow[];
  history: TaskHistoryRow[];
}

export function mapTaskBoard(payload: TaskBoardPayload): TaskBoard {
  return {
    serverNow: payload.server_now,
    dailyStartsAt: payload.daily_starts_at,
    dailyEndsAt: payload.daily_ends_at,
    weeklyStartsAt: payload.weekly_starts_at,
    weeklyEndsAt: payload.weekly_ends_at,
    wallet: {
      purchasedCoins: payload.wallet.purchased_coins,
      bonusCoins: payload.wallet.bonus_coins,
      totalCoins: payload.wallet.total_coins,
    },
    totalEarned: payload.total_earned,
    unreadNotifications: payload.unread_notifications,
    tasks: payload.tasks.map((row) => ({
      id: row.id,
      code: row.code,
      taskType: row.task_type,
      conditionType: row.condition_type,
      title: row.title ?? {},
      description: row.description ?? {},
      rewardCoins: row.reward_coins,
      targetCount: row.target_count,
      progress: row.progress,
      completed: row.completed,
      claimed: row.claimed,
      claimable: row.claimable,
      autoClaim: row.auto_claim,
      claimedAt: row.claimed_at,
      periodStart: row.period_start,
      endsAt: row.ends_at,
    })),
    history: payload.history.map((row) => ({
      id: row.id,
      taskId: row.task_id,
      taskCode: row.task_code,
      taskType: row.task_type,
      title: row.title ?? {},
      coins: row.coins,
      periodStart: row.period_start,
      ledgerId: row.ledger_id,
      flagged: row.flagged,
      createdAt: row.created_at,
    })),
  };
}

export function localizedText(
  text: LocalizedText | undefined,
  language: AppLanguage,
  fallback = ''
): string {
  if (!text) return fallback;
  return text[language]?.trim() || text.en?.trim() || fallback;
}

export function taskProgressRatio(task: Pick<TaskItem, 'progress' | 'targetCount'>): number {
  if (task.targetCount <= 0) return 0;
  return Math.min(1, task.progress / task.targetCount);
}

const CONDITION_LABEL_CODES: Record<TaskCondition, string> = {
  login_day: 'loginDay',
  login_days: 'loginDays',
  login_streak: 'loginStreak',
  profile_complete: 'profileComplete',
  email_verified: 'emailVerified',
  first_call: 'firstCall',
  profile_views: 'profileViews',
  invite_verified: 'inviteVerified',
  first_message: 'firstMessage',
  story_share: 'storyShare',
  feed_comment: 'feedComment',
  feed_like: 'feedLike',
};

export function conditionLabelCode(condition: TaskCondition): string {
  return CONDITION_LABEL_CODES[condition] ?? 'loginDay';
}
