import { LegacyRedirect } from '@/features/admin/LegacyRedirect';

/**
 * Destek gelen kutusu yönetim panelinden kaldırıldı; artık uygulamada
 * Mesajlar sekmesindeki "Destek" düğmesiyle açılan /destek ekranındadır.
 * Eski bağlantılar (?channel=fastcoin dâhil) burada yönlenir.
 */
export default function LegacySupportInboxRedirect() {
  return <LegacyRedirect to="/destek" />;
}
