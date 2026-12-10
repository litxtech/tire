import { supabase } from '@/services/supabase';

/** Uygulama açıkken periyodik olarak çağrılır; çevrimiçi durumu sunucuda günceller. */
export async function touchPresence(): Promise<void> {
  const { error } = await supabase.rpc('touch_presence');
  if (error) throw error;
}
