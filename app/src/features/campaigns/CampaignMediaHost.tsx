import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import {
  closeCampaignMedia,
  useCampaignMedia,
  type CampaignMediaState,
} from './mediaViewer';

/**
 * Bağlantısız kampanya penceresinin tam ekran medya ev sahibi.
 *
 * Görselde yakınlaştırılabilir FullscreenImageModal kullanılır (iki parmak
 * yakınlaştırma). Videoda uygulamanın diğer yerlerindeki kalıp izlenir:
 * uygulama içi tam ekran Modal, sessiz döngü, yerel oynatma kontrolleri.
 * Kökte <CampaignWebHost /> yanında durur ve her ekrandan çalışır.
 */
export function CampaignMediaHost() {
  const state = useCampaignMedia();
  if (!state) return null;

  if (state.kind === 'image') {
    if (!state.imageUrl) return null;
    return <FullscreenImageModal visible uri={state.imageUrl} onClose={closeCampaignMedia} />;
  }

  return (
    <Modal
      key={state.token}
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={closeCampaignMedia}
    >
      <CampaignVideoStage state={state} onClose={closeCampaignMedia} />
    </Modal>
  );
}

function CampaignVideoStage({
  state,
  onClose,
}: {
  state: CampaignMediaState;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const player = useVideoPlayer(state.videoUrl ?? '', (instance) => {
    instance.loop = true;
    // Küçük tampon ve beklemeden başlatma: ızgarada 3 saniyelik önizlemesi
    // başlamış video tam ekranda da gecikmeden hemen oynamaya geçer.
    instance.bufferOptions = { preferredForwardBufferDuration: 2, minBufferForPlayback: 1, waitsToMinimizeStalling: false };
    try {
      instance.play();
    } catch {
      // oynatıcı hazır değilse aşağıdaki olay bekler
    }
  });

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status !== 'readyToPlay') return;
      try {
        player.play();
      } catch {
        // oynatıcı hazır değilse sessizce geç
      }
    });
    try {
      player.play();
    } catch {
      // oynatıcı hazır değilse sessizce geç
    }
    return () => {
      try {
        sub.remove();
      } catch {
        // abonelik zaten kapanmışsa yoksay
      }
    };
  }, [player]);

  return (
    <View style={styles.root}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls
        contentFit="contain"
      />
      {/* Üst karartma: yazı ve kapat düğmesi videonun kontrollerinin üstünde kalır. */}
      <LinearGradient
        colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0)']}
        style={styles.topShade}
        pointerEvents="none"
      />
      <SafeAreaView edges={['top']} style={styles.topOverlay} pointerEvents="box-none">
        <View style={styles.topRow}>
          <View style={styles.headText}>
            <View style={styles.officialChip}>
              <Ionicons name="shield-checkmark" size={11} color="#FFFFFF" />
              <AppText style={styles.officialText}>SIGO</AppText>
            </View>
            <AppText color="#FFFFFF" numberOfLines={1} style={styles.title}>
              {state.title}
            </AppText>
            {state.subtitle ? (
              <AppText color="rgba(255,255,255,0.82)" numberOfLines={1} style={styles.subtitle}>
                {state.subtitle}
              </AppText>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.75 } : null]}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  headText: {
    flex: 1,
    gap: 3,
    paddingTop: 2,
  },
  officialChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
  officialText: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
});
