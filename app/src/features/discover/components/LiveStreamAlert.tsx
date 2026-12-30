import { useSyncExternalStore } from 'react';
import {
  getDiscoverSurface,
  setDiscoverSurface,
  subscribeDiscoverSurface,
} from '@/features/agencies/surface';
import { useFeature } from '@/features/featureControls';
import { markLiveDirectorySeen, useLiveDirectory } from '@/features/lives/liveStore';
import { useI18n } from '@/i18n';
import { AlertPill } from './AlertPill';

/**
 * "Canlı" düğmesinin sıcak uyarısı: kullanıcı "Canlı" yüzeyine bakmadan yeni
 * bir yayın başladıysa başlığın altında kapsül belirir. Dokununca "Canlı"
 * yüzeyi açılır ve uyarı söner; yeni bir yayın başlayınca yeniden yanar.
 * Yönetici `discover.live_stream_alert` özelliğini kapatınca kapsül hiç
 * çizilmez; "Canlı" yüzeyi çalışmaya devam eder.
 */
export function LiveStreamAlert() {
  const { t } = useI18n();
  const directoryOn = useFeature('live.directory');
  const alertOn = useFeature('discover.live_stream_alert');
  const surface = useSyncExternalStore(
    subscribeDiscoverSurface,
    getDiscoverSurface,
    getDiscoverSurface
  );
  const { items, unseen } = useLiveDirectory();

  if (!directoryOn || !alertOn || surface === 'live' || unseen <= 0) return null;
  const liveCount = items.filter((room) => room.status === 'live' && !room.isHost).length;

  return (
    <AlertPill
      icon="radio"
      label={t('discover.live.alert', { delta: unseen, count: liveCount })}
      colors={['#FDA4AF', '#FDBA74']}
      tint="#3B0A12"
      iconColor="#9F1239"
      shadowColor="#F43F5E"
      onPress={() => {
        markLiveDirectorySeen();
        setDiscoverSurface('live');
      }}
    />
  );
}
