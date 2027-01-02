import { supabase } from '@/services/supabase';
import { normalizePopupAnnouncements, type PopupAnnouncement } from './types';

/** Kullanıcının henüz kapatmadığı yayındaki duyuruları okur. */
export async function fetchMyPopupAnnouncements(): Promise<PopupAnnouncement[]> {
  const { data, error } = await supabase.rpc('get_my_popup_announcements');
  if (error) throw new Error(error.message);
  return normalizePopupAnnouncements(data);
}

/** Duyuruyu kullanıcı için kalıcı olarak kapatır (bu sürüm bir daha gösterilmez). */
export async function dismissPopupAnnouncement(announcementId: string): Promise<void> {
  const { error } = await supabase.rpc('dismiss_popup_announcement', {
    p_announcement_id: announcementId,
  });
  if (error) throw new Error(error.message);
}
