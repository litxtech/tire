import { useLocalSearchParams } from 'expo-router';

import { UpdateGateView } from '@/features/appUpdate/UpdateGate';

/**
 * "Uygulamanı güncelle" karşılama ekranı.
 *
 * Bildirim `data.min_version` taşıyorsa veya kullanıcı yapımda olmayan bir
 * bağlantıyı açmaya çalışırsa buraya yönlendirilir. Ekran sunucudan gelen canlı
 * yönetici notunu ve işletim sistemine göre Google Play / App Store bağlantısını
 * gösterir; geri düğmesi her zaman önceki ekrana döner.
 */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function UpdateRequiredScreen() {
  const params = useLocalSearchParams<{ from?: string | string[]; reason?: string | string[] }>();
  const reason = first(params.reason) === 'route' ? 'route' : 'version';
  return <UpdateGateView from={first(params.from) ?? null} reason={reason} />;
}
