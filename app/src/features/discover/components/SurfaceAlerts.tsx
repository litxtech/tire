import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  getDiscoverSurface,
  subscribeDiscoverSurface,
} from '@/features/agencies/surface';
import { useFeature } from '@/features/featureControls';
import { useLiveDirectory } from '@/features/lives/liveStore';
import { themedStyles } from '@/constants/theme';
import { LiveStreamAlert } from './LiveStreamAlert';

/**
 * Keşfet başlığının altındaki canlı yayın uyarısı. "Yeni üye" bilgilendirmesi
 * başlık altında ve rayda ayrı bir kart olarak gösterilmez; "Yeni" kısayolu
 * normal çipi ve rozetiyle her zaman rayın içindedir (bkz. AgencySurfaceToggle).
 * Başlığın akışına dahildir; yüzen katman gibi kartların üstüne binmez, kapsül
 * belirince başlık büyür ve ilk kart aşağı kayar.
 */
export function SurfaceAlerts() {
  const surface = useSyncExternalStore(
    subscribeDiscoverSurface,
    getDiscoverSurface,
    getDiscoverSurface
  );
  const liveAlertOn = useFeature('discover.live_stream_alert');
  const directoryOn = useFeature('live.directory');
  const { unseen: liveUnseen } = useLiveDirectory();

  const showLive = directoryOn && liveAlertOn && surface !== 'live' && liveUnseen > 0;
  if (!showLive) return null;

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <LiveStreamAlert />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
  })
);
