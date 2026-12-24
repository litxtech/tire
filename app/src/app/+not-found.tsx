import { usePathname, useSegments } from 'expo-router';

import { UpdateGateView } from '@/features/appUpdate/UpdateGate';

/**
 * Yapımda olmayan rota.
 *
 * Eski sürümdeki kullanıcının bildirimindeki derin bağlantı (yeni özellik
 * ekranı) bu yapımda bulunmadığında expo-router buraya düşer. Varsayılan
 * "Unmatched Route" kartı yerine güncelleme karşılama ekranı çizilir: kullanıcı
 * hangi bağlantının açılmadığını görür ve işletim sistemine göre mağazaya gider.
 */
export default function NotFoundScreen() {
  const pathname = usePathname();
  const segments = useSegments();
  const attempted = pathname && pathname !== '/' ? pathname : `/${segments.join('/')}`;
  return <UpdateGateView from={attempted === '/' ? null : attempted} reason="route" />;
}
