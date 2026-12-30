/**
 * Ajans programı politika sayfası sigochat.com üzerinde yayınlanır. Metin,
 * sürüm ve denetim tek kaynaktan yönetildiği için uygulamada kopya
 * tutulmaz; bağlantı uygulama içi tarayıcı penceresinde açılır.
 */
export const AGENCY_POLICY_URL = 'https://sigochat.com/legal/agency';

/**
 * Ajans paylaşım bağlantısının kökü. Sigo'nun marka alan adı `sigochat.com`
 * hem iOS universal link (`associatedDomains`) hem Android `autoVerify` intent
 * filtresi olarak uygulamada ilanlıdır (app/app.json) ve `sigo-web` worker'ı
 * `/.well-known/assetlinks.json` + `apple-app-site-association` ile `/sigo/*`
 * yollarını uygulamaya delege eder. Uygulama kuruluysa doğrudan `/agency`
 * ekranını açar; değilse `sigochat.com/sigo/agency` açılış sayfası "uygulamayı
 * aç" yönlendirmesini ve mağaza rozetlerini sunar. `?ag=` parametresi
 * `features/attribution/capture.ts` içindeki `agency_code` alias'larıyla eşleşir.
 * Eski `litxtech.com/sigo/*` bağlantıları da aynı yoldan çözülmeye devam eder.
 */
export const AGENCY_SHARE_BASE = 'https://sigochat.com/sigo/agency';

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

