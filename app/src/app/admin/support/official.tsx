import { LegacyRedirect } from '@/features/admin/LegacyRedirect';

/**
 * Eski @sigo sohbet adresi; sohbet artık uygulama içi /destek/official
 * ekranında normal bir sohbet olarak açılır. ?conversation= korunur.
 */
export default function LegacyOfficialThreadRedirect() {
  return <LegacyRedirect to="/destek/official" />;
}
