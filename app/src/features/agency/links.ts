/**
 * Ajans programı politika sayfası sigochat.com üzerinde yayınlanır. Metin,
 * sürüm ve denetim tek kaynaktan yönetildiği için uygulamada kopya
 * tutulmaz; bağlantı uygulama içi tarayıcı penceresinde açılır.
 */
export const AGENCY_POLICY_URL = 'https://sigochat.com/legal/agency';

/**
 * Ajans paylaşım bağlantısının kökü. `litxtech.com/sigo/*` iOS universal link
 * (`associatedDomains`) ve Android autoVerify intent filtresi olarak kayıtlıdır;
 * uygulama kuruluysa doğrudan `/agency` ekranını açar, değilse web kabuğu
 * "uygulamayı aç" yönlendirmesini sunar. `?ag=` parametresi
 * `features/attribution/capture.ts` içindeki `agency_code` alias'larıyla eşleşir.
 */
export const AGENCY_SHARE_BASE = 'https://litxtech.com/sigo/agency';

export function agencyReferralLink(
  code: string,
  options: { campaign?: string | null; medium?: string | null } = {}
): string {
  const normalized = code.trim().toUpperCase();
  const query = new URLSearchParams({ ag: normalized, utm_source: 'agency' });
  if (options.medium) query.set('utm_medium', options.medium);
  if (options.campaign) query.set('utm_campaign', options.campaign);
  return `${AGENCY_SHARE_BASE}?${query.toString()}`;
}

