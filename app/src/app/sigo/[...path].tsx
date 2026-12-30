import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

import { SIGO_LEGAL_ROUTES } from '@/features/legal/appLinkRoutes';

/**
 * sigochat.com/sigo/* ve litxtech.com/sigo/* evrensel bağlantılarını uygulama
 * rotalarına çevirir: /sigo/u/<kullanıcı> → /u/<kullanıcı>,
 * /sigo/post/<id> → /post/<id>, /sigo/invite/<KOD>?cid=… → /invite/<KOD>?cid=…,
 * /sigo/agency?ag=KOD → /agency?ag=KOD
 *
 * Sorgu parametreleri (ör. davet tıklama token'ı `cid`, ajans kodu `ag`)
 * korunur; aksi halde website üzerinden gelen davet atfı kaybolur.
 */
/**
 * sigochat.com/sigo/* legal sayfaları uygulamada farklı rotalarda yaşıyor.
 * Eşleme olmadan /sigo/privacy gibi bağlantılar /privacy'ye düşüp
 * "Unmatched Route" ekranı gösteriyordu. Tablo, sohbet balonundaki tıklamalarla
 * aynı kaynaktan gelir: `@/features/legal/appLinkRoutes`.
 */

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
  // Paylaşılan tanıtım bağlantısı (sigochat.com/sigo/app) uygulama içinde
  // aynı içerikli uygulamayı paylaş sayfasını açar; `?lang` gibi sorgu
  // parametreleri bu ekranda kullanılmaz, düşürülür.
  if (safe.length === 1 && safe[0] === 'app') {
    return <Redirect href="/settings/share-app" />;
  }
  const legalTarget = safe.length === 1 ? SIGO_LEGAL_ROUTES[safe[0]] : undefined;
  const href = legalTarget || (safe.length > 0 ? `/${safe.join('/')}${suffix ? `?${suffix}` : ''}` : '/');
  return <Redirect href={href as Href} />;
}
