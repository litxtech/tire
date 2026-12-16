import { fetchCoinWallet } from '@/features/coins/api';
import { publishCoinWallet } from '@/features/coins/walletStore';
import { supabase } from '@/services/supabase';
import { toDataError } from '@/services/dataErrors';

export const AVATAR_REWARD_FEATURE = 'rewards.first_avatar';
export const FIRST_AVATAR_REWARD_COINS = 25;

export interface FirstAvatarRewardResult {
  claimed: boolean;
  amount: number;
  reason?: string;
  balance?: number;
}

/** İlk profil fotoğrafı ödülünü sunucuda tek seferlik olarak talep eder. */
export async function claimFirstAvatarBonus(): Promise<FirstAvatarRewardResult> {
  const { data, error } = await supabase.rpc('claim_first_avatar_bonus');
  if (error) throw toDataError(error, 'errors.unknown');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    claimed: raw.claimed === true,
    amount: Number(raw.amount ?? 0) || 0,
    reason: typeof raw.reason === 'string' ? raw.reason : undefined,
    balance: typeof raw.balance === 'number' ? raw.balance : undefined,
  };
}

/** Ödül sonrası paylaşılan cüzdan anlık görüntüsünü tazeler (hata ödülü etkilemez). */
export async function refreshWalletAfterReward(): Promise<void> {
  try {
    const wallet = await fetchCoinWallet();
    publishCoinWallet(wallet);
  } catch {
    // cüzdan bir sonraki açılışta zaten tazelenir
  }
}
