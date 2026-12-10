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
      'id, entry_type, coin_kind, delta, balance_before, balance_after, status, payment_id, call_charge_id, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as CoinLedgerRow[]).map(mapCoinTransaction);
}
