/**
 * Sigo'nun kendi alan adlarındaki (sigochat.com, litxtech.com) bağlantıların
 * uygulama içinde hangi ekrana karşılık geldiği.
 *
 * Aynı eşleme tablosu iki yerde kullanılır:
 * - `src/app/sigo/[...path].tsx` — evrensel bağlantıyla dışarıdan gelen açılış
 * - `src/features/messages/openMessageLink.ts` — sohbet balonundaki tıklama
 * Böylece sohbetten "Gizlilik Politikası" bağlantısına dokunmak web sayfasını
 * değil, uygulamanın kendi yasal ekranını açar.
 */

/** Web adresindeki yol → uygulama içi mutlak rota. */
export const SIGO_LEGAL_ROUTES: Record<string, string> = {
  privacy: '/legal/privacy',
  terms: '/legal/terms',
  'child-safety': '/legal/child-safety',
  'refund-policy': '/legal/refund-policy',
  refunds: '/legal/refund-policy',
  'delete-account': '/settings/delete-account',
  'adult-content': '/legal/adult-content',
  'age-verification': '/legal/age-verification',
  'image-consent': '/legal/image-consent',
  'anti-trafficking': '/legal/anti-trafficking',
  'moderation-enforcement': '/legal/moderation-enforcement',
  'complaints-appeals': '/legal/complaints-appeals',
  'virtual-coins': '/legal/virtual-coins',
  'earnings-payout': '/legal/earnings-payout',
  marketing: '/legal/marketing',
  legal: '/legal',
};

/**
 * `/sigo/privacy`, `/legal/privacy`, `/privacy` gibi yazımları tek parçaya
 * indirir. Yalnızca tek bir yol parçası (veya `sigo`/`legal` öneki + tek parça)
 * bilinmeyen bir rotaya düşmez; çok parçalı (`/en/agency/...`) pazarlama
 * sayfaları `null` döner ve uygulama içindeki web sayfasında açılır.
 */
export function sigoLegalAppRoute(pathname: string | null | undefined): string | null {
  const segments = (pathname ?? '')
    .split('/')
    .filter(Boolean)
    .filter((segment) => !segment.includes('\\') && segment !== '..' && segment !== '.');
  if (!segments.length || segments.length > 2) return null;
  const first = segments[0].toLowerCase();
  if (segments.length > 1 && first !== 'sigo' && first !== 'legal') return null;
  return SIGO_LEGAL_ROUTES[segments[segments.length - 1].toLowerCase()] ?? null;
}
