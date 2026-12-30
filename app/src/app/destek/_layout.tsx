import { AdminAreaLayout } from '@/features/admin/AdminAreaLayout';

/**
 * Uygulama içi Destek kutusu (Mesajlar sekmesindeki "Destek" düğmesiyle açılır).
 * Yönetim panelindeki eski /admin/support ekranı buraya taşındı; aynı yönetici
 * kapısından (oturum + admin_me + doğrulama kodu) geçer.
 */
export default function DestekLayout() {
  return <AdminAreaLayout />;
}
