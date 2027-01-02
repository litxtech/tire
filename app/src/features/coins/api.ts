import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import {
  fetchMyCollection,
  fetchMySales,
} from '@/features/privatePhotos/api';
import { mapCoinPackage, type CoinPackage, type CoinPackageRow } from './packages';
import { registerCoinPackageProducts } from '@/features/payments/coinProducts';
import {
  mapCoinTransaction,
  mapCoinWallet,
  type CoinLedgerRow,
  type CoinTransaction,
  type CoinWallet,
  type CoinWalletRow,
  type PrivatePhotoBreakdown,
} from './types';

export async function fetchCoinPackages(): Promise<CoinPackage[]> {
  const { data, error } = await supabase
    .from('coin_packages')
    // Yeni eklenen opsiyonel kolonlar (ör. android_price_minor) eski
    // şemada hata vermeden okunsun diye katalogun tamamı seçilir.
    .select('*')
    .eq('active', true)
    .order('sort_order', { ascending: true });

  if (error) throw toDataError(error, 'errors.loadFailed');
  const packages = ((data ?? []) as CoinPackageRow[]).map(mapCoinPackage);
  // Mağaza SKU eşlemesi sunucudan gelir; yeni paketlerin derlenebilmesi için
  // kataloğun bir kez okunması yeterlidir.
  registerCoinPackageProducts(packages);
  return packages;
}

export async function fetchCoinWallet(): Promise<CoinWallet> {
  // Yerel oturum okuması: getUser her çağrıda ağ doğrulaması yapar ve cüzdan
  // açılışında paralel istekler auth kilidinde bekleyebilir. Yetki yine sunucuda
  // RLS ile denetlenir.
  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();
  if (authError || !session?.user) throw new DataError('errors.sessionRequired');

  const { data, error } = await supabase
    .from('coin_wallets')
    .select('user_id, purchased_coins, bonus_coins, spent_coins, total_coins, updated_at')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error) throw toDataError(error, 'errors.loadFailed');
  if (!data) throw new DataError('errors.loadFailed');
  return mapCoinWallet(data as CoinWalletRow);
}

export async function fetchCoinTransactions(limit = 30): Promise<CoinTransaction[]> {
  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();
  if (authError || !session?.user) throw new DataError('errors.sessionRequired');

  const { data, error } = await supabase
    .from('coin_ledger')
    .select(
      'id, entry_type, coin_kind, delta, balance_before, balance_after, status, payment_id, call_charge_id, task_earn_reward_id, private_photo_id, created_at'
    )
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw toDataError(error, 'errors.loadFailed');
  const rows = (data ?? []) as CoinLedgerRow[];
  const [taskTitles, privateBreakdowns] = await Promise.all([
    fetchTaskRewardTitles(rows.map((row) => row.task_earn_reward_id)),
    fetchPrivatePhotoBreakdowns(rows),
  ]);
  return rows.map((row) => ({
    ...mapCoinTransaction(row),
    privatePhoto: row.private_photo_id
      ? privateBreakdowns[row.private_photo_id] ?? null
      : null,
    taskTitle: row.task_earn_reward_id ? taskTitles[row.task_earn_reward_id] ?? null : null,
  }));
}

/**
 * Özel fotoğraf defter satırları için %60/%40 pay dökümünü okur.
 * Satıcı tarafı private_photo_my_sales, alıcı tarafı private_photo_my_collection
 * RPC'lerinden gelir; ek bilgi alınamazsa cüzdan satırı yine de gösterilir.
 */
async function fetchPrivatePhotoBreakdowns(
  rows: CoinLedgerRow[]
): Promise<Record<string, PrivatePhotoBreakdown>> {
  const photoIds = rows
    .filter((row) => Boolean(row.private_photo_id))
    .map((row) => row.private_photo_id as string);
  if (photoIds.length === 0) return {};

  const needsSales = rows.some(
    (row) => row.entry_type === 'private_photo_sale' && Boolean(row.private_photo_id)
  );
  const needsCollection = rows.some(
    (row) => row.entry_type === 'private_photo_purchase' && Boolean(row.private_photo_id)
  );

  const [salesItems, collectionItems] = await Promise.all([
    needsSales ? fetchMySales().then((sales) => sales.items).catch(() => []) : Promise.resolve([]),
    needsCollection ? fetchMyCollection().catch(() => []) : Promise.resolve([]),
  ]);

  const result: Record<string, PrivatePhotoBreakdown> = {};
  for (const sale of salesItems) {
    if (!sale.id || !photoIds.includes(sale.id)) continue;
    if (typeof sale.sellerCoins !== 'number' || typeof sale.commissionCoins !== 'number') continue;
    const sellerCoins = sale.sellerCoins;
    const commissionCoins = sale.commissionCoins;
    result[sale.id] = {
      priceCoins: sale.priceCoins > 0 ? sale.priceCoins : sellerCoins + commissionCoins,
      sellerCoins,
      commissionCoins,
      role: 'seller',
    };
  }
  for (const item of collectionItems) {
    if (!item.photoId || result[item.photoId] || !photoIds.includes(item.photoId)) continue;
    const priceCoins = item.pricePaid;
    if (!Number.isFinite(priceCoins) || priceCoins <= 0) continue;
    const sellerCoins = Math.floor((priceCoins * 60) / 100);
    result[item.photoId] = {
      priceCoins,
      sellerCoins,
      commissionCoins: priceCoins - sellerCoins,
      role: 'buyer',
    };
  }
  return result;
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
