import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

/**
 * litxtech.com/sigo/* evrensel bağlantılarını uygulama rotalarına çevirir:
 * /sigo/u/<kullanıcı> → /u/<kullanıcı>, /sigo/post/<id> → /post/<id>,
 * /sigo/invite/<KOD>?cid=… → /invite/<KOD>?cid=…
 *
 * Sorgu parametreleri (ör. davet tıklama token'ı `cid`) korunur; aksi halde
 * website üzerinden gelen davet atfı kaybolur.
 */
/**
 * litxtech.com/sigo/* legal sayfaları uygulamada farklı rotalarda yaşıyor.
 * Eşleme olmadan /sigo/privacy gibi bağlantılar /privacy'ye düşüp
 * "Unmatched Route" ekranı gösteriyordu.
 */
const LEGAL_REDIRECTS: Record<string, string> = {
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

export default function SigoUniversalLinkRedirect() {
  const params = useLocalSearchParams<{ path?: string | string[] }>();
  const { path, ...query } = params;
  const segments = Array.isArray(path) ? path : typeof path === 'string' ? [path] : [];
  const safe = segments
    .join('/')
    .split('/')
    .filter(Boolean)
    .filter((segment) => !segment.includes('\\') && segment !== '..' && segment !== '.');

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      value.forEach((item) => search.append(key, item));
    } else if (typeof value === 'string') {
      search.set(key, value);
    }
  }
  const suffix = search.toString();
  const legalTarget = safe.length === 1 ? LEGAL_REDIRECTS[safe[0]] : undefined;
  const href = legalTarget || (safe.length > 0 ? `/${safe.join('/')}${suffix ? `?${suffix}` : ''}` : '/');
  return <Redirect href={href as Href} />;
}
