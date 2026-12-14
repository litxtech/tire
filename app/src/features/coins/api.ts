import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { mapCoinPackage, type CoinPackage, type CoinPackageRow } from './packages';
import {
  mapCoinTransaction,
  mapCoinWallet,
  type CoinLedgerRow,
  type CoinTransaction,
  type CoinWallet,
  type CoinWalletRow,
} from './types';

export async function fetchCoinPackages(): Promise<CoinPackage[]> {
  const { data, error } = await supabase
    .from('coin_packages')
    .select(
      'id, code, name, price_minor, currency, base_coins, bonus_coins, total_coins, active, sort_order, highlighted, store_product_id'
    )
    .eq('active', true)
    .order('sort_order', { ascending: true });

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as CoinPackageRow[]).map(mapCoinPackage);
}

export async function fetchCoinWallet(): Promise<CoinWallet> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new DataError('errors.sessionRequired');

  const { data, error } = await supabase
    .from('coin_wallets')
    .select('user_id, purchased_coins, bonus_coins, spent_coins, total_coins, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  if (!data) throw new DataError('errors.loadFailed');
  return mapCoinWallet(data as CoinWalletRow);
}

export async function fetchCoinTransactions(limit = 30): Promise<CoinTransaction[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new DataError('errors.sessionRequired');

  const { data, error } = await supabase
    .from('coin_ledger')
    .select(
      'id, entry_type, coin_kind, delta, balance_before, balance_after, status, payment_id, call_charge_id, task_earn_reward_id, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  const rows = (data ?? []) as CoinLedgerRow[];
  const taskTitles = await fetchTaskRewardTitles(rows.map((row) => row.task_earn_reward_id));
  return rows.map((row) => ({
    ...mapCoinTransaction(row),
    taskTitle: row.task_earn_reward_id ? taskTitles[row.task_earn_reward_id] ?? null : null,
  }));
}

/** Cüzdan geçmişinde task_reward satırının hangi görevden geldiğini gösterir. */
async function fetchTaskRewardTitles(rewardIds: (string | null)[]): Promise<Record<string, string>> {
  const ids = [...new Set(rewardIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return {};
  const { data: rewards, error } = await supabase
    .from('task_reward_ledger')
    .select('id, task_id')
    .in('id', ids);
  if (error || !rewards) return {};
  const taskIds = [...new Set((rewards as { task_id: string }[]).map((row) => row.task_id))];
  if (taskIds.length === 0) return {};
  const { data: tasks } = await supabase.from('tasks').select('id, title').in('id', taskIds);
  const titleByTask = new Map(
    ((tasks ?? []) as { id: string; title: Record<string, string> | null }[]).map((task) => [
      task.id,
      task.title,
    ])
  );
  const result: Record<string, string> = {};
  for (const reward of rewards as { id: string; task_id: string }[]) {
    const title = titleByTask.get(reward.task_id);
    const localized = title?.tr ?? title?.en;
    if (typeof localized === 'string' && localized.trim()) result[reward.id] = localized.trim();
  }
  return result;
}

export interface CoinCallCharge {
  callChargeId: string;
  callId: string;
  billedSeconds: number;
  chargedCoins: number;
  pricePerMinute: number;
  createdAt: string;
}

interface CoinCallChargeRow {
  id: string;
  call_id: string;
  billed_seconds: number;
  charged_coins: number;
  price_per_minute: number;
  created_at: string;
}

/**
 * Görüşme harcamalarının süre bilgisi `call_charges` tablosundan okunur.
 * RLS yalnızca görüşmenin katılımcılarına okuma izni verir; istemci bu
 * değerleri değiştiremez.
 */
export async function fetchCoinCallCharges(
  callChargeIds: string[]
): Promise<Record<string, CoinCallCharge>> {
  const ids = [...new Set(callChargeIds.filter(Boolean))];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from('call_charges')
    .select('id, call_id, billed_seconds, charged_coins, price_per_minute, created_at')
    .in('id', ids);

  if (error) throw toDataError(error, 'errors.loadFailed');

  const result: Record<string, CoinCallCharge> = {};
  for (const row of (data ?? []) as CoinCallChargeRow[]) {
    result[row.id] = {
      callChargeId: row.id,
      callId: row.call_id,
      billedSeconds: row.billed_seconds,
      chargedCoins: row.charged_coins,
      pricePerMinute: row.price_per_minute,
      createdAt: row.created_at,
    };
  }
  return result;
}
