import { Ionicons } from '@expo/vector-icons';
import { VideoTrack } from '@livekit/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { LiveCoPanel } from './LiveCoBroadcast';

interface LivePkSplitProps {
  /** Tam olarak iki panel: üstte yerel yayıncı, altta rakip. */
  panels: LiveCoPanel[];
  /** Arka plan dönüşünde yüzeyi yeniden kurmak için kullanılan sayılar. */
  resumeNonce: number;
  videoEpoch: number;
  /** Pencereli bloğun ekranın üstünden ve altından boşluğu (px). */
  top: number;
  bottom: number;
}

/**
 * PK yayın görüntüsü: iki yatay pencere üst üste, tek birleşik blok içinde.
 * Blok ekrana sığar; üst, sol ve sağ kenarları ince şeffaf çerçeveyle çizilir,
 * alt kenarı mesaj penceresine birleşir (alt kenarda çerçeve yoktur). Ortada
 * eğik neon ayırıcı yoktur; iki pencere yalnızca ince şeffaf dikişle ayrılır.
 * Panel etiketleri yerine skor kartı yukarıda durur.
 */
export function LivePkSplit({ panels, resumeNonce, videoEpoch, top, bottom }: LivePkSplitProps) {
  const { t } = useI18n();
  const pair = panels.slice(0, 2);

  return (
    <View style={[styles.block, { top, bottom }]} pointerEvents="none">
      {pair.map((panel, index) => (
        <View key={panel.userId} style={[styles.panel, index === 0 ? styles.panelTop : null]}>
          {panel.trackRef && !panel.cameraOff ? (
            <VideoTrack
              trackRef={panel.trackRef}
              key={`${panel.userId}:${panel.trackRef.publication?.trackSid ?? 'face'}:${resumeNonce}:${videoEpoch}`}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror={panel.mirror}
              zOrder={index}
            />
          ) : (
            <View style={styles.panelFallback}>
              <View style={styles.fallbackAvatarRing}>
                <Avatar
                  uri={panel.avatarUrl}
                  name={panel.name}
                  userId={panel.userId}
                  size={68}
                />
              </View>
              <View style={styles.panelOffRow}>
                <Ionicons name="videocam-off-outline" size={13} color="rgba(255,255,255,0.84)" />
                <AppText variant="small" color="rgba(255,255,255,0.88)">
                  {t(panel.cameraOff ? 'live.hostCameraOff' : 'live.prep.videoWait')}
                </AppText>
              </View>
            </View>
          )}

          {/* Üst karartma yalnız üst pencerede: başlık ve şeritler okunur kalsın.
              Alt pencerenin eteği mesaj penceresine birleşir, karartma istemez. */}
          {index === 0 ? (
            <LinearGradient
              colors={['rgba(8,6,18,0.5)', 'rgba(8,6,18,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.topScrim}
            />
          ) : null}
        </View>
      ))}

      {/* Şeffaf çerçeve: üst, sol ve sağ kenar. Alt kenar mesaj penceresinin
          üst çizgisine birleştiği için burada çizilmez. */}
      <View style={styles.frame} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    flexDirection: 'column',
    overflow: 'hidden',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: '#08060F',
  },
  panel: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#0B0A16',
  },
  /** İki pencere birleşik: arada boşluk yok, yalnız ince şeffaf dikiş var. */
  panelTop: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
  },
  panelFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(18,15,36,0.94)',
  },
  fallbackAvatarRing: {
    padding: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(244,114,182,0.6)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  panelOffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(10,10,20,0.62)',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 170,
  },
  frame: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.3)',
  },
});
