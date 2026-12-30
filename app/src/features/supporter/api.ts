import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { parseSupporterTier, type CallAffordance, type SupporterTier } from './types';

/**
 * Hedef kullanıcının destekçi kademesi. Sunucu yalnızca görüntüleyen kadın ve
 * hedef erkekse kademe döndürür; aksi hâlde `{ tier: null }` gelir.
 */
export async function fetchSupporterTier(userId: string): Promise<SupporterTier | null> {
  const { data, error } = await supabase.rpc('get_supporter_tier', { p_user_id: userId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = (data ?? null) as { tier?: string | null } | null;
  return parseSupporterTier(raw?.tier);
}

/**
 * Karşı tarafın mevcut bakiyesi görüntüleyenin dakikalık arama ücretine yetiyor
 * mu. Sunucu yalnızca kadın → erkek yönünde ve görüntüleyenin fiyatı tanımlıysa
 * `applicable: true` döner; bakiyenin kendisi asla istemciye gelmez.
 * `welcome_call: true` ise karşı tarafın hoş geldin dakikaları var; ücret,
 * bakiyesi yetmese bile platform tarafından karşılanır.
 */
export async function fetchCallAffordance(peerId: string): Promise<CallAffordance | null> {
  const { data, error } = await supabase.rpc('get_call_affordance', { p_peer_id: peerId });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const raw = (data ?? null) as {
    applicable?: boolean;
    can_afford?: boolean;
    welcome_call?: boolean;
  } | null;
  if (!raw?.applicable) return null;
  return { canAfford: raw.can_afford === true, welcomeCall: raw.welcome_call === true };
}
