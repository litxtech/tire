import { supabase } from '@/services/supabase';

/** Uygulama açıkken periyodik olarak çağrılır; çevrimiçi durumu sunucuda günceller. */
export async function touchPresence(): Promise<void> {
  const { error } = await supabase.rpc('touch_presence');
  if (error) throw error;
}

/** Uygulama arka plana geçince çağrılır; kullanıcıyı anında çevrimdışı gösterir. */
export async function markPresenceOffline(): Promise<void> {
  const { error } = await supabase.rpc('mark_presence_offline');
  if (error) throw error;
}
