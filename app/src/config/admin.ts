/**
 * SIX7 yönetici kimlikleri.
 *
 * Buradaki kontrol YALNIZCA istemci tarafı UX içindir (ekran göster/gizle).
 * Gerçek yetkilendirme sunucuda uygulanmalıdır: Supabase RLS politikaları +
 * `profiles.role` alanı (FAZ 2). Bu listeyi genişletmek için yeni admin
 * UUID'sini ekle.
 */
export const ADMIN_USER_IDS: readonly string[] = [
  '75e65104-52d6-45b5-800e-fbf30162a190',
];

export function isAdminUserId(userId: string | null | undefined): boolean {
  return !!userId && ADMIN_USER_IDS.includes(userId);
}
