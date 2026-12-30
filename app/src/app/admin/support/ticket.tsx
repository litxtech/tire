import { LegacyRedirect } from '@/features/admin/LegacyRedirect';

/**
 * Eski destek talebi adresi; talep artık uygulama içi /destek/ticket
 * ekranında "Destek" unvanıyla açılır. ?ticket= korunur.
 */
export default function LegacySupportTicketRedirect() {
  return <LegacyRedirect to="/destek/ticket" />;
}
