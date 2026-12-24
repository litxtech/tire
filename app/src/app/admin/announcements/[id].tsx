import { useLocalSearchParams } from 'expo-router';

import { useAdmin } from '@/features/admin/AdminContext';
import { AdminHeader, AdminPage, InfoBanner } from '@/features/admin/ui';
import { AnnouncementEditor } from '@/features/announcements/admin/AnnouncementEditor';

/**
 * /admin/announcements/[id] — tek ince rota: sihirbaz ve ölçümler
 * AnnouncementEditor içinde sekmelidir, çünkü ekranın kaydırma yüzeyi ve başlığı
 * editörün kendisine ait (AdminPage içinde ikinci bir kaydırma yuvası açılmaz).
 *
 * id = "new" yeni kayıttır; ölçüm sekmesi kayıt kimliği oluşana kadar kapalıdır.
 */
export default function AdminAnnouncementDetailScreen() {
  const { has } = useAdmin();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? 'new';

  if (!has('app_announcements.view')) {
    return (
      <AdminPage>
        <AdminHeader title="Duyuru düzenleyici" fallbackHref="/admin/announcements" />
        <InfoBanner tone="danger">Duyuru yönetimi için app_announcements.view yetkisi gerekir.</InfoBanner>
      </AdminPage>
    );
  }

  return <AnnouncementEditor announcementId={id} />;
}
