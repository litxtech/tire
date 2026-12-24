import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';

export interface GiftBroadcast {
  id: string;
  transactionId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  recipientId: string;
  recipientUsername: string;
  recipientDisplayName: string;
  giftId: string;
  giftNameTr: string;
  giftNameEn: string;
  animationAssetKey: string;
  quantity: number;
  totalCoins: number;
  createdAt: string;
}

interface RawGiftBroadcast {
  id?: string;
  transaction_id?: string;
  sender_id?: string;
  sender_username?: string;
  sender_display_name?: string;
  recipient_id?: string;
  recipient_username?: string;
  recipient_display_name?: string;
  gift_id?: string;
  gift_name_tr?: string;
  gift_name_en?: string;
  animation_asset_key?: string;
  quantity?: number | string | null;
  total_coins?: number | string | null;
  created_at?: string;
}

function asNumber(value: number | string | null | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function mapGiftBroadcast(raw: unknown): GiftBroadcast | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as RawGiftBroadcast;
  if (!row.id || !row.sender_id || !row.gift_id) return null;
  return {
    id: String(row.id),
    transactionId: String(row.transaction_id ?? ''),
    senderId: String(row.sender_id),
    senderUsername: String(row.sender_username ?? ''),
    senderDisplayName: String(row.sender_display_name ?? row.sender_username ?? ''),
    recipientId: String(row.recipient_id ?? ''),
    recipientUsername: String(row.recipient_username ?? ''),
    recipientDisplayName: String(row.recipient_display_name ?? row.recipient_username ?? ''),
    giftId: String(row.gift_id),
    giftNameTr: String(row.gift_name_tr ?? ''),
    giftNameEn: String(row.gift_name_en ?? ''),
    animationAssetKey: String(row.animation_asset_key ?? ''),
    quantity: Math.max(1, Math.round(asNumber(row.quantity))),
    totalCoins: asNumber(row.total_coins),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/**
 * Yeni büyük hediye duyurularını Realtime üzerinden dinler.
 * RLS yalnızca oturum açmış kullanıcılara okuma verir; çağıran taraf
 * kimlik doğrulanmış olmalıdır.
 */
export function subscribeGiftBroadcasts(
  onBroadcast: (broadcast: GiftBroadcast) => void
): () => void {
  let active = true;
  const channel = supabase
    .channel(realtimeTopic('gift-broadcasts'))
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'gift_broadcasts' },
      (payload) => {
        if (!active) return;
        const broadcast = mapGiftBroadcast(payload.new);
        if (broadcast) onBroadcast(broadcast);
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}
