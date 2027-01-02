import { Ionicons } from '@expo/vector-icons';
import { RTCView, mediaDevices } from '@livekit/react-native-webrtc';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { registerCallVideoEffects } from '../../../modules/sigo-video-effects';
import { resolveCallEffectLabel, type CallEffectPreset } from './effectCatalog';
import { applyCallEffect } from './videoEffects';

type PreviewStatus = 'idle' | 'requesting' | 'ready' | 'denied' | 'unavailable' | 'error';
type Facing = 'user' | 'environment';

interface CallEffectCameraPreviewProps {
  effect: CallEffectPreset;
  /** Katalog surumu degistiginde efekt yeni native spec ile yeniden uygulanir. */
  catalogVersion: number;
}

function releaseStream(stream: {
  getTracks: () => { stop: () => void }[];
  release: (releaseTracks?: boolean) => void;
}) {
  try {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Parca zaten kapanmis olabilir.
      }
    }
    stream.release(false);
  } catch {
    // Temizlik sirasinda olusan hatalar ekrani etkilemez.
  }
}

function classifyError(error: unknown): PreviewStatus {
  const candidate = error as { name?: string; message?: string } | null | undefined;
  const name = candidate?.name ?? '';
  const message = candidate?.message ?? '';
  if (
    name === 'SecurityError' ||
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    /permission/i.test(message)
  ) {
    return 'denied';
  }
  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'NotSupportedError' ||
    /no camera|not found|not supported/i.test(message)
  ) {
    return 'unavailable';
  }
  return 'error';
}

/**
 * Ayarlar sayfasindaki gercek kamera onizlemesi.
 *
 * `mediaDevices.getUserMedia` ile on kamera akisini alir, secili efekti
 * `applyCallEffect` ile ayni native kadraj zincirine baglar ve `RTCView` ile
 * gosterir. Boylece kullanici efektin gorusmedeki gercek gorunumunu secerken
 * canli test eder. Ekran odakta degilken veya uygulama arka plana gectiginde
 * kamera birakilir; geri donuste yeniden acilir.
 */
export function CallEffectCameraPreview({ effect, catalogVersion }: CallEffectCameraPreviewProps) {
  const { t, language } = useI18n();
  const [focused, setFocused] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [facing, setFacing] = useState<Facing>('user');
  const [retryNonce, setRetryNonce] = useState(0);
  // Akis ve hata durumlari, ait olduklari deneme anahtariyla saklanir; odak,
  // kamera yonu veya tekrar deneme degistiginde eski kayit kendiliginden gecersiz olur.
  const [streamState, setStreamState] = useState<{ key: string; url: string } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; status: PreviewStatus } | null>(
    null
  );
  const nativeReady = useMemo(() => registerCallVideoEffects(), []);

  const streamRef = useRef<{
    getTracks: () => { stop: () => void; _setVideoEffects?: unknown }[];
    getVideoTracks: () => { _setVideoEffects?: unknown }[];
    release: (releaseTracks?: boolean) => void;
    toURL: () => string;
  } | null>(null);
  const effectRef = useRef(effect);

  useEffect(() => {
    effectRef.current = effect;
  }, [effect]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      setAppActive(next === 'active');
    });
    return () => subscription.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  const active = focused && appActive;
  const runKey = `${facing}:${retryNonce}:${focused ? '1' : '0'}:${appActive ? '1' : '0'}`;

  // Kamera akisini yasam dongusu: odak + on plan + kamera yonu degisince
  // yeniden acilir; odaktan cikinca/arka planda birakilir.
  useEffect(() => {
    if (!active) return undefined;
    const key = runKey;
    let cancelled = false;
    (async () => {
      try {
        const media = await mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 720 },
            height: { ideal: 1280 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
        if (cancelled) {
          releaseStream(media);
          return;
        }
        streamRef.current = media;
        const videoTrack = media.getVideoTracks()[0] ?? null;
        if (videoTrack) {
          applyCallEffect(videoTrack as unknown as object, effectRef.current.id);
        }
        setStreamState({ key, url: media.toURL() });
      } catch (error) {
        if (cancelled) return;
        setErrorState({ key, status: classifyError(error) });
      }
    })();
    return () => {
      cancelled = true;
      const current = streamRef.current;
      streamRef.current = null;
      if (current) releaseStream(current);
      setStreamState((previous) => (previous && previous.key === key ? null : previous));
    };
  }, [active, facing, retryNonce, runKey]);

  const currentStream = active && streamState?.key === runKey ? streamState.url : null;
  const currentError = errorState?.key === runKey ? errorState.status : null;
  const status: PreviewStatus = !active
    ? 'idle'
    : currentStream
      ? 'ready'
      : currentError ?? 'requesting';

  // Secili efekt veya katalog surumu degistiginde kamerayi kapatmadan efekti
  // ayni akisa uygula; yeniden baglanma ihtimaline karsi kisa gecikmeli tekrar.
  useEffect(() => {
    const media = streamRef.current;
    if (!media || status !== 'ready') return undefined;
    const apply = () => {
      const track = media.getVideoTracks()[0];
      if (track) applyCallEffect(track as unknown as object, effectRef.current.id);
    };
    apply();
    const timer = setTimeout(apply, 350);
    return () => clearTimeout(timer);
  }, [catalogVersion, effect.id, status]);

  const flipCamera = useCallback(() => {
    setFacing((previous) => (previous === 'user' ? 'environment' : 'user'));
  }, []);

  const retry = useCallback(() => {
    setRetryNonce((value) => value + 1);
  }, []);

  const isReady = status === 'ready' && currentStream !== null;

  const label = resolveCallEffectLabel(effect, language, t);

  return (
    <View style={styles.wrapper}>
      <View style={styles.hero}>
        <LinearGradient
          colors={[effect.preview[0], effect.preview[1]]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {isReady ? (
          <RTCView
            streamURL={currentStream ?? undefined}
            style={StyleSheet.absoluteFill}
            objectFit="cover"
            mirror={facing === 'user'}
            zOrder={0}
            pointerEvents="none"
          />
        ) : null}
        <LinearGradient
          colors={['rgba(0,0,0,0.28)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.74)']}
          locations={[0, 0.42, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        {/* Ust satir: canli onizleme rozeti + kamera cevirme */}
        <View style={styles.topRow} pointerEvents="box-none">
          <View style={styles.liveChip}>
            <View
              style={[
                styles.liveDot,
                { backgroundColor: isReady ? colors.lobbyLive : colors.lobbyTextMuted },
              ]}
            />
            <AppText variant="caption" color={colors.lobbyText} style={styles.liveText}>
              {t('callEffects.previewLive')}
            </AppText>
          </View>
          {status === 'ready' || status === 'requesting' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('callEffects.flipCamera')}
              onPress={flipCamera}
              disabled={status === 'requesting'}
              style={({ pressed }) => [
                styles.iconButton,
                pressed ? styles.pressed : null,
                status === 'requesting' ? styles.disabled : null,
              ]}
            >
              <Ionicons name="camera-reverse-outline" size={20} color={colors.lobbyText} />
            </Pressable>
          ) : null}
        </View>

        {/* Durum katmani */}
        {status !== 'ready' ? (
          <View style={styles.stateLayer} pointerEvents="box-none">
            {status === 'requesting' || status === 'idle' ? (
              <>
                <ActivityIndicator color={colors.lobbyText} />
                <AppText variant="small" color={colors.lobbyText} style={styles.stateText}>
                  {t('callEffects.previewStarting')}
                </AppText>
              </>
            ) : null}
            {status === 'denied' ? (
              <>
                <View style={styles.stateIcon}>
                  <Ionicons name="videocam-off-outline" size={24} color={colors.lobbyText} />
                </View>
                <AppText variant="small" color={colors.lobbyText} style={styles.stateText}>
                  {t('callEffects.previewDenied')}
                </AppText>
                <View style={styles.stateActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void Linking.openSettings().catch(() => undefined)}
                    style={({ pressed }) => [
                      styles.glassButton,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <AppText variant="caption" color={colors.lobbyText}>
                      {t('callEffects.openSettings')}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={retry}
                    style={({ pressed }) => [
                      styles.glassButton,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <AppText variant="caption" color={colors.lobbyText}>
                      {t('callEffects.retry')}
                    </AppText>
                  </Pressable>
                </View>
              </>
            ) : null}
            {status === 'unavailable' || status === 'error' ? (
              <>
                <View style={styles.stateIcon}>
                  <Ionicons name="warning-outline" size={24} color={colors.lobbyText} />
                </View>
                <AppText variant="small" color={colors.lobbyText} style={styles.stateText}>
                  {status === 'unavailable'
                    ? t('callEffects.previewUnavailable')
                    : t('callEffects.previewError')}
                </AppText>
                <View style={styles.stateActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={retry}
                    style={({ pressed }) => [
                      styles.glassButton,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <AppText variant="caption" color={colors.lobbyText}>
                      {t('callEffects.retry')}
                    </AppText>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        {/* Alt satir: secili efekt */}
        <View style={styles.bottomRow} pointerEvents="none">
          <View style={styles.selectedPill}>
            <View style={[styles.swatch, { backgroundColor: effect.swatch }]} />
            <AppText variant="small" color={colors.lobbyText} numberOfLines={1} style={styles.selectedLabel}>
              {label}
            </AppText>
          </View>
        </View>
      </View>

      {nativeReady === false ? (
        <View style={styles.nativeNotice}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
          <AppText variant="caption" color={colors.textSecondary} style={styles.nativeNoticeText}>
            {t('callEffects.nativeRequired')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.lg,
  },
  hero: {
    width: '100%',
    aspectRatio: 4 / 5,
    maxHeight: 440,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.lobbyBackground,
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  topRow: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
    elevation: 2,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  liveText: {
    fontWeight: '700',
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.45,
  },
  stateLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    zIndex: 2,
    elevation: 2,
  },
  stateIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  stateText: {
    textAlign: 'center',
    lineHeight: 18,
  },
  stateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  glassButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  bottomRow: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
    elevation: 2,
  },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.46)',
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.lobbyBorder,
  },
  selectedLabel: {
    fontWeight: '700',
    flexShrink: 1,
  },
  nativeNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: 4,
  },
  nativeNoticeText: {
    flex: 1,
    lineHeight: 17,
  },
});
