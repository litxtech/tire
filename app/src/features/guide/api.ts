import { supabase } from '@/services/supabase';
import { normalizePlatformGuide, type PlatformGuide } from './types';

/** Kullanım talimatı ve komisyon kartları için canlı veriyi okur. */
export async function fetchPlatformGuide(): Promise<PlatformGuide> {
  const { data, error } = await supabase.rpc('get_platform_guide');
  if (error) throw new Error(error.message);
  const guide = normalizePlatformGuide(data);
  if (!guide) throw new Error('invalid_platform_guide');
  return guide;
}

/** Tanıtım kartlarını okundu işaretler; kartlar bir daha otomatik açılmaz. */
export async function markPlatformGuideIntroSeen(cardsVersion: number): Promise<void> {
  const { error } = await supabase.rpc('mark_platform_guide_intro_seen', {
    p_cards_version: Math.max(1, Math.trunc(cardsVersion)),
  });
  if (error) throw new Error(error.message);
}
