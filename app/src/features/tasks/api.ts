import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import {
  mapTaskBoard,
  type ApplyInviteResult,
  type InviteCodeInfo,
  type TaskBoard,
  type TaskClaimResult,
  type TaskNotificationList,
} from './types';

const DEVICE_HASH_KEY = 'six7.deviceHash';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  task_not_completed: 'tasks.error.notCompleted',
  task_not_available: 'tasks.error.notAvailable',
  task_not_found: 'tasks.error.notAvailable',
  task_budget_exhausted: 'tasks.error.notAvailable',
  task_limit_reached: 'tasks.error.notAvailable',
  invalid_invite_code: 'tasks.error.inviteInvalid',
  invite_not_eligible: 'tasks.error.inviteNotEligible',
  onboarding_required: 'tasks.error.inviteNotEligible',
  invite_code_unavailable: 'tasks.error.inviteApply',
};

function mapRpcError(error: unknown, fallback: TranslationKey): DataError {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
  const normalized = message.toLowerCase();
  for (const [code, key] of Object.entries(RPC_ERROR_KEYS)) {
    if (normalized.includes(code)) return new DataError(key, code, error);
  }
  return toDataError(error, fallback);
}

export async function recordDailyActivity(): Promise<{ streak: number } | null> {
  const { data, error } = await supabase.rpc('record_daily_activity');
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  const payload = data as { streak?: number } | null;
  return payload ? { streak: payload.streak ?? 0 } : null;
}

let deviceRegistration: Promise<void> | null = null;

async function deviceHash(): Promise<string> {
  const stored = await AsyncStorage.getItem(DEVICE_HASH_KEY);
  if (stored && /^[a-f0-9]{64}$/.test(stored)) return stored;
  const raw = `${Crypto.randomUUID()}:${Crypto.randomUUID()}:${Date.now()}`;
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  await AsyncStorage.setItem(DEVICE_HASH_KEY, hash);
  return hash;
}

/** Aynı cihaz üzerinden açılan hesapları işaretleyebilmek için kurulum kimliğini kaydeder. */
export function registerDevice(): Promise<void> {
  if (!deviceRegistration) {
    deviceRegistration = (async () => {
      const hash = await deviceHash();
      const { error } = await supabase.rpc('register_device', { p_device_hash: hash });
      if (error) throw mapRpcError(error, 'errors.loadFailed');
    })().catch((error) => {
      deviceRegistration = null;
      throw error;
    });
  }
  return deviceRegistration;
}

export async function recordProfileView(userId: string): Promise<void> {
  const { error } = await supabase.rpc('record_profile_view', { p_user_id: userId });
  if (error) throw mapRpcError(error, 'errors.loadFailed');
}

export async function fetchMyTasks(): Promise<TaskBoard> {
  const { data, error } = await supabase.rpc('get_my_tasks');
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  return mapTaskBoard(data as Parameters<typeof mapTaskBoard>[0]);
}

export async function claimTaskReward(taskId: string): Promise<TaskClaimResult> {
  const { data, error } = await supabase.rpc('claim_task_reward', { p_task_id: taskId });
  if (error) throw mapRpcError(error, 'tasks.error.claimFailed');
  const payload = data as {
    credited: boolean;
    already_claimed: boolean;
    coins: number;
    ledger_id: string | null;
    bonus_balance?: number;
    period_start: string;
  };
  return {
    credited: payload.credited,
    alreadyClaimed: payload.already_claimed,
    coins: payload.coins,
    ledgerId: payload.ledger_id,
    bonusBalance: payload.bonus_balance,
    periodStart: payload.period_start,
  };
}

export async function fetchTaskNotifications(limit = 30): Promise<TaskNotificationList> {
  const { data, error } = await supabase.rpc('get_my_task_notifications', { p_limit: limit });
  if (error) throw mapRpcError(error, 'errors.loadFailed');
  const payload = data as {
    unread: number;
    rows: {
      id: string;
      kind: TaskNotificationList['rows'][number]['kind'];
      payload: Record<string, unknown>;
      read_at: string | null;
      created_at: string;
    }[];
  };
  return {
    unread: payload.unread,
    rows: payload.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      payload: row.payload,
      readAt: row.read_at,
      createdAt: row.created_at,
    })),
  };
}

export async function markTaskNotificationsRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_task_notifications_read');
  if (error) throw mapRpcError(error, 'errors.loadFailed');
}

export async function getMyInviteCode(): Promise<InviteCodeInfo> {
  const { data, error } = await supabase.rpc('get_my_invite_code');
  if (error) throw mapRpcError(error, 'tasks.error.inviteApply');
  return { code: (data as { code: string }).code };
}

export async function applyInviteCode(code: string): Promise<ApplyInviteResult> {
  const { data, error } = await supabase.rpc('apply_invite_code', { p_code: code });
  if (error) throw mapRpcError(error, 'tasks.error.inviteApply');
  const payload = data as {
    inviter_username: string | null;
    flagged: boolean;
    verified: boolean;
    already_applied: boolean;
  };
  return {
    inviterUsername: payload.inviter_username,
    flagged: payload.flagged,
    verified: payload.verified,
    alreadyApplied: payload.already_applied,
  };
}
