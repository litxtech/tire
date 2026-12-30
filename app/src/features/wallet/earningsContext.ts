import type { EarningsTransaction } from '@/features/earnings/types';
import { fetchPublicProfilesByIds } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import { displayName } from '@/features/profile/utils';
import { supabase } from '@/services/supabase';
import type { SentGiftContext } from './api';

/** Kazancın karşı tarafı: aranan kişi (arama kazancı) ya da hediye gönderen (hediye kazancı). */
export interface EarningCounterpart {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface EarningCallInfo {
  billedSeconds: number;
  pricePerMinute: number;
  chargedCoins: number;
}

export interface EarningGiftInfo {
  nameTr: string;
  nameEn: string;
  quantity: number;
  totalCoins: number;
  context: SentGiftContext;
}

/** Cüzdan hareketinde "kimle / nereden" sorusunu yanıtlayan istemci tarafı bağlam. */
export interface EarningContext {
  counterpart: EarningCounterpart | null;
  call: EarningCallInfo | null;
  gift: EarningGiftInfo | null;
}

export type EarningContextMap = Record<string, EarningContext>;

interface ChargeRow {
  id: string;
  caller_id: string | null;
  callee_id: string | null;
  billed_seconds: number | null;
  price_per_minute: number | null;
  charged_coins: number | null;
}

interface GiftRow {
  id: string;
  sender_id: string | null;
  recipient_id: string | null;
  gift_id: string;
  quantity: number | null;
  total_coins: number | null;
  call_id: string | null;
  post_id: string | null;
  conversation_id: string | null;
  live_room_id: string | null;
}

interface GiftCatalogRow {
  id: string;
  name_tr: string | null;
  name_en: string | null;
}

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function giftContextOf(row: GiftRow): SentGiftContext {
  if (row.live_room_id) return 'live';
  if (row.call_id) return 'call';
  if (row.post_id) return 'post';
  if (row.conversation_id) return 'chat';
  return 'other';
}

/**
 * Kazanç hareketlerini karşı taraf, arama süresi ve hediye bilgisiyle zenginleştirir.
 * RLS katılımcıya kendi `call_charges` / `gift_transactions` satırlarını okutur;
 * profiller herkese açıktır. Ek istek başarısız olursa ilgili hareket bağlamsız kalır.
 */
export async function fetchEarningContexts(
  entries: EarningsTransaction[],
  myUserId: string
): Promise<EarningContextMap> {
  const out: EarningContextMap = {};
  const chargeIds = Array.from(
    new Set(
      entries
        .map((entry) => entry.callChargeId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  );
  const giftIds = Array.from(
    new Set(
      entries
        .map((entry) => entry.liveGiftTransactionId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  );
  if (chargeIds.length === 0 && giftIds.length === 0) return out;

  const [chargesRes, giftsRes] = await Promise.all([
    chargeIds.length > 0
      ? supabase
          .from('call_charges')
          .select('id, caller_id, callee_id, billed_seconds, price_per_minute, charged_coins')
          .in('id', chargeIds)
      : Promise.resolve({ data: [], error: null }),
    giftIds.length > 0
      ? supabase
          .from('gift_transactions')
          .select(
            'id, sender_id, recipient_id, gift_id, quantity, total_coins, call_id, post_id, conversation_id, live_room_id'
          )
          .in('id', giftIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const charges = new Map<string, ChargeRow>();
  for (const row of (Array.isArray(chargesRes.data) ? chargesRes.data : []) as ChargeRow[]) {
    if (row?.id) charges.set(row.id, row);
  }
  const gifts = new Map<string, GiftRow>();
  const giftCatalogIds = new Set<string>();
  for (const row of (Array.isArray(giftsRes.data) ? giftsRes.data : []) as GiftRow[]) {
    if (!row?.id) continue;
    gifts.set(row.id, row);
    if (row.gift_id) giftCatalogIds.add(row.gift_id);
  }

  let giftCatalog = new Map<string, GiftCatalogRow>();
  if (giftCatalogIds.size > 0) {
    try {
      const { data } = await supabase
        .from('gift_catalog')
        .select('id, name_tr, name_en')
        .in('id', Array.from(giftCatalogIds));
      giftCatalog = new Map(
        ((Array.isArray(data) ? data : []) as GiftCatalogRow[])
          .filter((row) => Boolean(row?.id))
          .map((row) => [row.id, row])
      );
    } catch {
      giftCatalog = new Map();
    }
  }

  // Karşı taraf kimlikleri: aramada ben çağıran değilsem arayan, hediyede gönderen.
  const counterpartByEntry = new Map<string, string>();
  for (const entry of entries) {
    const charge = entry.callChargeId ? charges.get(entry.callChargeId) : undefined;
    if (charge) {
      const other =
        charge.caller_id && charge.caller_id !== myUserId ? charge.caller_id : charge.callee_id;
      if (other && other !== myUserId) counterpartByEntry.set(entry.id, other);
      continue;
    }
    const gift = entry.liveGiftTransactionId ? gifts.get(entry.liveGiftTransactionId) : undefined;
    if (gift) {
      const other =
        gift.sender_id && gift.sender_id !== myUserId ? gift.sender_id : gift.recipient_id;
      if (other && other !== myUserId) counterpartByEntry.set(entry.id, other);
    }
  }

  let profiles = new Map<string, PublicProfile>();
  const profileIds = Array.from(new Set(counterpartByEntry.values()));
  if (profileIds.length > 0) {
    try {
      profiles = await fetchPublicProfilesByIds(profileIds);
    } catch {
      profiles = new Map();
    }
  }

  const counterpartOf = (entryId: string): EarningCounterpart | null => {
    const id = counterpartByEntry.get(entryId);
    if (!id) return null;
    const profile = profiles.get(id);
    if (!profile) {
      return { id, name: '', username: '', avatarUrl: null };
    }
    return {
      id,
      name: displayName(profile),
      username: profile.username,
      avatarUrl: profile.avatarUrl,
    };
  };

  for (const entry of entries) {
    const charge = entry.callChargeId ? charges.get(entry.callChargeId) : undefined;
    const gift = entry.liveGiftTransactionId ? gifts.get(entry.liveGiftTransactionId) : undefined;
    if (!charge && !gift) continue;
    const catalog = gift ? giftCatalog.get(gift.gift_id) : undefined;
    out[entry.id] = {
      counterpart: counterpartOf(entry.id),
      call: charge
        ? {
            billedSeconds: toNumber(charge.billed_seconds),
            pricePerMinute: toNumber(charge.price_per_minute),
            chargedCoins: toNumber(charge.charged_coins),
          }
        : null,
      gift: gift
        ? {
            nameTr: catalog?.name_tr ?? '',
            nameEn: catalog?.name_en ?? '',
            quantity: Math.max(1, toNumber(gift.quantity)),
            totalCoins: toNumber(gift.total_coins),
            context: giftContextOf(gift),
          }
        : null,
    };
  }

  return out;
}
