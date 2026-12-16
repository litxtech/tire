import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  EarnAppeal,
  EarnBoard,
  EarnCounts,
  EarnDetail,
  EarnEvidence,
  EarnEvidenceInput,
  EarnHistoryEntry,
  EarnLatestSubmission,
  EarnLimits,
  EarnSubmission,
  EarnSubmitResult,
  EarnTask,
  LocalizedText,
} from './types';

const DEVICE_HASH_KEY = 'six7.deviceHash';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  task_not_found: 'tasks.earn.error.unavailable',
  task_not_available: 'tasks.earn.error.unavailable',
  task_not_submittable: 'tasks.earn.error.unavailable',
  task_not_claimable: 'tasks.earn.error.unavailable',
  task_not_completed: 'tasks.error.notCompleted',
  task_earn_submission_pending: 'tasks.earn.error.pending',
  task_earn_daily_limit: 'tasks.earn.error.limit',
  task_earn_monthly_limit: 'tasks.earn.error.limit',
  task_earn_lifetime_limit: 'tasks.earn.error.limit',
  task_earn_too_frequent: 'tasks.earn.error.limit',
  task_earn_limit_reached: 'tasks.earn.error.limit',
  task_earn_too_many_evidence: 'tasks.earn.error.evidenceLimit',
  evidence_required: 'tasks.earn.error.evidenceRequired',
  evidence_not_uploaded: 'tasks.earn.error.evidenceMissing',
  evidence_already_used: 'tasks.earn.error.evidenceUsed',
  invalid_evidence_kind: 'tasks.earn.error.evidenceKind',
  evidence_kind_not_allowed: 'tasks.earn.error.evidenceKind',
  invalid_evidence_path: 'tasks.earn.error.evidenceInvalid',
  invalid_evidence_hash: 'tasks.earn.error.evidenceInvalid',
  invalid_file_size: 'tasks.earn.error.fileSize',
  invalid_mime_type: 'tasks.earn.error.fileType',
  task_earn_form_incomplete: 'tasks.earn.error.formIncomplete',
  task_earn_rating_required: 'tasks.earn.error.ratingRequired',
  task_earn_title_required: 'tasks.earn.error.titleRequired',
  task_earn_text_too_short: 'tasks.earn.error.textShort',
  task_earn_text_too_long: 'tasks.earn.error.textLong',
  task_earn_evidence_not_requested: 'tasks.earn.error.evidenceNotRequested',
  task_earn_appeal_not_allowed: 'tasks.earn.error.appealNotAllowed',
  task_earn_appeal_expired: 'tasks.earn.error.appealExpired',
  task_earn_appeal_reason_short: 'tasks.earn.error.appealShort',
  task_earn_appeal_exists: 'tasks.earn.error.appealExists',
  submission_not_found: 'tasks.earn.error.unavailable',
  not_authenticated: 'errors.sessionRequired',
};

function mapRpcError(error: unknown, fallback: TranslationKey): DataError {
  if (error instanceof DataError) return error;
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
  const normalized = message.toLowerCase();
  for (const [code, key] of Object.entries(RPC_ERROR_KEYS)) {
    if (normalized.includes(code)) return new DataError(key, code, error);
  }
  return toDataError(error, fallback);
}

export async function taskEarnDeviceHash(): Promise<string> {
  const stored = await AsyncStorage.getItem(DEVICE_HASH_KEY);
  if (stored && /^[a-f0-9]{64}$/.test(stored)) return stored;
  const raw = `${Crypto.randomUUID()}:${Crypto.randomUUID()}:${Date.now()}`;
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  await AsyncStorage.setItem(DEVICE_HASH_KEY, hash);
  return hash;
}

function mapLimits(raw: Record<string, unknown> | null | undefined): EarnLimits {
  return {
    dailySubmissionLimit: Number(raw?.daily_submission_limit ?? 0),
    monthlySubmissionLimit: Number(raw?.monthly_submission_limit ?? 0),
    lifetimeSubmissionLimit: Number(raw?.lifetime_submission_limit ?? 0),
    holdHours: Number(raw?.hold_hours ?? 0),
    minTextLength: Number(raw?.min_text_length ?? 0),
    maxTextLength: Number(raw?.max_text_length ?? 0),
    maxEvidenceCount: Number(raw?.max_evidence_count ?? 0),
    allowAppeal: Boolean(raw?.allow_appeal),
  };
}

function mapCounts(raw: Record<string, unknown> | null | undefined): EarnCounts {
  return {
    dailySubmitted: Number(raw?.daily_submitted ?? 0),
    monthlySubmitted: Number(raw?.monthly_submitted ?? 0),
    lifetimeSubmitted: Number(raw?.lifetime_submitted ?? 0),
    hourSubmitted: Number(raw?.hour_submitted ?? 0),
    dailyCoins: Number(raw?.daily_coins ?? 0),
    monthlyCoins: Number(raw?.monthly_coins ?? 0),
    lifetimeCoins: Number(raw?.lifetime_coins ?? 0),
  };
}

function mapLatest(raw: Record<string, unknown> | null | undefined): EarnLatestSubmission | null {
  if (!raw?.id) return null;
  return {
    id: String(raw.id),
    status: raw.status as EarnLatestSubmission['status'],
    submittedAt: String(raw.submitted_at ?? ''),
    reviewEligibleAt: String(raw.review_eligible_at ?? ''),
    decisionReason: (raw.decision_reason as string | null) ?? null,
    coinsAwarded: Number(raw.coins_awarded ?? 0),
    appealDeadline: (raw.appeal_deadline as string | null) ?? null,
    suspicious: Boolean(raw.suspicious),
  };
}

function mapTask(raw: Record<string, unknown>): EarnTask {
  return {
    id: String(raw.id),
    code: String(raw.code),
    category: raw.category as EarnTask['category'],
    mode: raw.mode as EarnTask['mode'],
    action: raw.action as EarnTask['action'],
    title: (raw.title as LocalizedText) ?? {},
    description: (raw.description as LocalizedText) ?? {},
    instructions: (raw.instructions as LocalizedText) ?? {},
    icon: (raw.icon as string | null) ?? null,
    imageUrl: (raw.image_url as string | null) ?? null,
    rewardCoins: Number(raw.reward_coins ?? 0),
    sortOrder: Number(raw.sort_order ?? 0),
    ctaLabel: (raw.cta_label as LocalizedText) ?? {},
    ctaRoute: (raw.cta_route as string | null) ?? null,
    shareText: (raw.share_text as LocalizedText) ?? {},
    shareUrl: (raw.share_url as string | null) ?? null,
    requiresEvidence: Boolean(raw.requires_evidence),
    evidenceKinds: (raw.evidence_kinds as EarnTask['evidenceKinds']) ?? [],
    reviewRequired: Boolean(raw.review_required),
    languageCodes: (raw.language_codes as string[] | null) ?? null,
    startsAt: (raw.starts_at as string | null) ?? null,
    endsAt: (raw.ends_at as string | null) ?? null,
    countryCodes: (raw.country_codes as string[] | null) ?? null,
    status: raw.status as EarnTask['status'],
    conditionComplete: Boolean(raw.condition_complete),
    claimed: Boolean(raw.claimed),
    claimable: Boolean(raw.claimable),
    canSubmit: Boolean(raw.can_submit),
    limitReached: Boolean(raw.limit_reached),
    progress: Number(raw.progress ?? 0),
    targetCount: Number(raw.target_count ?? 1),
    counts: mapCounts(raw.counts as Record<string, unknown>),
    limits: mapLimits(raw.limits as Record<string, unknown>),
    latestSubmission: mapLatest(raw.latest_submission as Record<string, unknown> | null),
  };
}

function mapEvidence(raw: Record<string, unknown>): EarnEvidence {
  return {
    id: String(raw.id),
    kind: raw.kind as EarnEvidence['kind'],
    storagePath: (raw.storage_path as string | null) ?? null,
    mimeType: (raw.mime_type as string | null) ?? null,
    sizeBytes: raw.size_bytes == null ? null : Number(raw.size_bytes),
    width: raw.width == null ? null : Number(raw.width),
    height: raw.height == null ? null : Number(raw.height),
    durationSeconds: raw.duration_seconds == null ? null : Number(raw.duration_seconds),
    note: (raw.note as string | null) ?? null,
    createdAt: String(raw.created_at ?? ''),
  };
}

function mapAppeal(raw: Record<string, unknown> | null | undefined): EarnAppeal | null {
  if (!raw?.id) return null;
  return {
    id: String(raw.id),
    status: raw.status as EarnAppeal['status'],
    reason: String(raw.reason ?? ''),
    resolution: (raw.resolution as string | null) ?? null,
    createdAt: String(raw.created_at ?? ''),
    resolvedAt: (raw.resolved_at as string | null) ?? null,
  };
}

function mapSubmission(raw: Record<string, unknown>): EarnSubmission {
  return {
    id: String(raw.id),
    status: raw.status as EarnSubmission['status'],
    attemptNo: Number(raw.attempt_no ?? 1),
    title: (raw.title as string | null) ?? null,
    body: (raw.body as string | null) ?? null,
    form: (raw.form as Record<string, unknown>) ?? {},
    submittedAt: String(raw.submitted_at ?? ''),
    reviewEligibleAt: String(raw.review_eligible_at ?? ''),
    decidedAt: (raw.decided_at as string | null) ?? null,
    decisionReason: (raw.decision_reason as string | null) ?? null,
    coinsAwarded: Number(raw.coins_awarded ?? 0),
    appealDeadline: (raw.appeal_deadline as string | null) ?? null,
    suspicious: Boolean(raw.suspicious),
    evidence: ((raw.evidence as Record<string, unknown>[]) ?? []).map(mapEvidence),
    appeal: mapAppeal(raw.appeal as Record<string, unknown> | null),
  };
}

function mapHistoryEntry(raw: Record<string, unknown>): EarnHistoryEntry {
  return {
    id: String(raw.id),
    taskId: String(raw.task_id),
    taskCode: String(raw.task_code ?? ''),
    title: (raw.title as LocalizedText) ?? {},
    role: raw.role as EarnHistoryEntry['role'],
    coins: Number(raw.coins ?? 0),
    status: raw.status as EarnHistoryEntry['status'],
    submissionId: (raw.submission_id as string | null) ?? null,
    creditedAt: (raw.credited_at as string | null) ?? null,
    createdAt: String(raw.created_at ?? ''),
  };
}

export async function fetchTaskEarnBoard(): Promise<EarnBoard> {
  const { data, error } = await supabase.rpc('get_my_task_earn_board');
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  const payload = (data ?? {}) as Record<string, unknown>;
  const wallet = (payload.wallet as Record<string, unknown>) ?? {};
  const summary = (payload.summary as Record<string, unknown>) ?? {};
  return {
    serverNow: String(payload.server_now ?? new Date().toISOString()),
    wallet: {
      purchasedCoins: Number(wallet.purchased_coins ?? 0),
      bonusCoins: Number(wallet.bonus_coins ?? 0),
      totalCoins: Number(wallet.total_coins ?? 0),
    },
    summary: {
      totalEarned: Number(summary.total_earned ?? 0),
      completedTasks: Number(summary.completed_tasks ?? 0),
      pendingSubmissions: Number(summary.pending_submissions ?? 0),
      todayEarned: Number(summary.today_earned ?? 0),
    },
    unreadNotifications: Number(payload.unread_notifications ?? 0),
    tasks: ((payload.tasks as Record<string, unknown>[]) ?? []).map(mapTask),
    history: ((payload.history as Record<string, unknown>[]) ?? []).map(mapHistoryEntry),
    campaigns: ((payload.campaigns as Record<string, unknown>[]) ?? []).map((raw) => ({
      id: String(raw.id),
      code: String(raw.code ?? ''),
      name: (raw.name as LocalizedText) ?? {},
      description: (raw.description as LocalizedText) ?? {},
      endsAt: (raw.ends_at as string | null) ?? null,
    })),
  };
}

export async function fetchTaskEarnTask(taskId: string): Promise<EarnDetail> {
  const { data, error } = await supabase.rpc('get_my_task_earn_task', { p_task_id: taskId });
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  const payload = (data ?? {}) as Record<string, unknown>;
  const taskRaw = (payload.task as Record<string, unknown>) ?? {};
  const limitsRaw = (taskRaw.limits as Record<string, unknown>) ?? {};
  return {
    task: {
      id: String(taskRaw.id),
      code: String(taskRaw.code),
      category: taskRaw.category as EarnTask['category'],
      mode: taskRaw.mode as EarnTask['mode'],
      action: taskRaw.action as EarnTask['action'],
      title: (taskRaw.title as LocalizedText) ?? {},
      description: (taskRaw.description as LocalizedText) ?? {},
      instructions: (taskRaw.instructions as LocalizedText) ?? {},
      icon: (taskRaw.icon as string | null) ?? null,
      imageUrl: (taskRaw.image_url as string | null) ?? null,
      rewardCoins: Number(taskRaw.reward_coins ?? 0),
      sortOrder: 0,
      ctaLabel: (taskRaw.cta_label as LocalizedText) ?? {},
      ctaRoute: (taskRaw.cta_route as string | null) ?? null,
      shareText: (taskRaw.share_text as LocalizedText) ?? {},
      shareUrl: (taskRaw.share_url as string | null) ?? null,
      requiresEvidence: Boolean(taskRaw.requires_evidence),
      evidenceKinds: (taskRaw.evidence_kinds as EarnTask['evidenceKinds']) ?? [],
      reviewRequired: Boolean(taskRaw.review_required),
      languageCodes: (taskRaw.language_codes as string[] | null) ?? null,
      startsAt: (taskRaw.starts_at as string | null) ?? null,
      endsAt: (taskRaw.ends_at as string | null) ?? null,
      countryCodes: (taskRaw.country_codes as string[] | null) ?? null,
      limits: {
        ...mapLimits(limitsRaw),
        appealWindowDays: Number(limitsRaw.appeal_window_days ?? 0),
      } as EarnDetail['task']['limits'],
    },
    counts: mapCounts(payload.counts as Record<string, unknown>),
    conditionComplete: Boolean(payload.condition_complete),
    submissions: ((payload.submissions as Record<string, unknown>[]) ?? []).map(mapSubmission),
  };
}

function evidencePayload(evidence: EarnEvidenceInput[]): Record<string, unknown>[] {
  return evidence.map((item) => ({
    kind: item.kind,
    storage_path: item.storagePath,
    mime_type: item.mimeType,
    size_bytes: item.sizeBytes,
    content_hash: item.contentHash,
    width: item.width ?? null,
    height: item.height ?? null,
    duration_seconds: item.durationSeconds ?? null,
    note: item.note ?? null,
  }));
}

export async function submitTaskEarn(input: {
  taskId: string;
  submissionId: string;
  title?: string | null;
  body?: string | null;
  form?: Record<string, unknown>;
  sharePlatform?: string | null;
  deviceHash?: string | null;
  evidence: EarnEvidenceInput[];
}): Promise<EarnSubmitResult> {
  const { data, error } = await supabase.rpc('submit_task_earn', {
    p_task_id: input.taskId,
    p_submission_id: input.submissionId,
    p_title: input.title ?? null,
    p_body: input.body ?? null,
    p_form: input.form ?? {},
    p_share_platform: input.sharePlatform ?? null,
    p_device_hash: input.deviceHash ?? null,
    p_evidence: evidencePayload(input.evidence),
  });
  if (error) throw mapRpcError(error, 'tasks.earn.error.submitFailed');
  const payload = (data ?? {}) as Record<string, unknown>;
  const reward = payload.reward as Record<string, unknown> | null;
  return {
    submitted: Boolean(payload.submitted),
    submissionId: String(payload.submission_id ?? input.submissionId),
    status: payload.status as EarnSubmitResult['status'],
    reviewEligibleAt: String(payload.review_eligible_at ?? ''),
    riskScore: Number(payload.risk_score ?? 0),
    reward: reward
      ? {
          credited: Boolean(reward.credited),
          held: Boolean(reward.held),
          coins: reward.coins == null ? undefined : Number(reward.coins),
        }
      : null,
  };
}

export async function addTaskEarnEvidence(submissionId: string, evidence: EarnEvidenceInput[]): Promise<void> {
  const { error } = await supabase.rpc('add_task_earn_evidence', {
    p_submission_id: submissionId,
    p_evidence: evidencePayload(evidence),
  });
  if (error) throw mapRpcError(error, 'tasks.earn.error.submitFailed');
}

export async function claimTaskEarn(taskId: string): Promise<{ credited: boolean; alreadyClaimed: boolean; held: boolean; coins: number }> {
  const { data, error } = await supabase.rpc('claim_task_earn', { p_task_id: taskId });
  if (error) throw mapRpcError(error, 'tasks.error.claimFailed');
  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    credited: Boolean(payload.credited),
    alreadyClaimed: Boolean(payload.already_claimed),
    held: Boolean(payload.held),
    coins: Number(payload.coins ?? 0),
  };
}

export async function requestTaskEarnAppeal(submissionId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('request_task_earn_appeal', {
    p_submission_id: submissionId,
    p_reason: reason,
  });
  if (error) throw mapRpcError(error, 'tasks.earn.error.appealFailed');
}

export async function fetchTaskEarnHistory(limit = 50): Promise<EarnHistoryEntry[]> {
  const { data, error } = await supabase.rpc('get_my_task_earn_history', { p_limit: limit });
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  return ((data as Record<string, unknown>[]) ?? []).map(mapHistoryEntry);
}
