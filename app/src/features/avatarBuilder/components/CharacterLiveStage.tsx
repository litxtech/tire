import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/features/theme/ThemeProvider';
import {
  COUPLE_HUG_ASSET,
  liveSubjectGeometry,
  raisedImageHeight,
  resolveCharacterAsset,
  resolveCharacterClip,
  usesPhotoArt,
} from '../catalog';
import type {
  AvatarCharacterConfig,
  CharacterClip,
  CharacterPose,
  RaisedBannerAsset,
} from '../types';
import { useReduceMotion } from '../useReduceMotion';
import { CharacterStage } from './CharacterStage';

interface CharacterLiveStageProps {
  /** Tam boy karakter yapılandırması; `pose="couple"` iken yok sayılır. */
  config?: AvatarCharacterConfig | null;
  pose?: CharacterPose;
  /**
   * Pankartı havaya kaldırmış hazır poz: verilirse canlı klip yerine bu poz
   * görseli çizilir (çubuk, yumruklar ve kumaş aynı hizada dursun diye).
   */
  bannerPose?: RaisedBannerAsset | null;
  /** Sahnenin ekrandaki yüksekliği (dp). Klip bu yüksekliğe sığar (9:16). */
  height: number;
  /** false ise canlı oynatım ve PNG nefes animasyonu kapalıdır. */
  animate?: boolean;
  /**
   * Sahne görünür mü (ör. kaydırınca ekrandan çıktı, örtü açıldı). false iken
   * video durdurulur, oynatıcı serbest bırakılır; sabit PNG kalır.
   */
  active?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Ekran odakta mı? Sekme değişince veya başka ekrana geçince false olur. */
function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  return focused;
}

/** Uygulama ön planda mı? Arka plana atılınca oynatım durdurulur. */
function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);
  return active;
}

/**
 * Canlı katman: sessiz, döngülü, yerel klip. İlk kare ekrana gelene kadar
 * aynı geometrideki PNG görünür; böylece geçiş sıçramasız olur. Oynatıcı
 * yalnızca bu bileşen monte edildiğinde vardır; görünürlük/odak koşulları
 * bozulunca bileşen kaldırılır ve yerel çözücü serbest bırakılır.
 */
function LiveCharacter({
  clip,
  config,
  pose,
  height,
  accessibilityLabel,
}: {
  clip: CharacterClip;
  config?: AvatarCharacterConfig | null;
  pose: CharacterPose;
  height: number;
  accessibilityLabel?: string;
}) {
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(clip.source, (instance) => {
    instance.muted = true;
    instance.loop = true;
    instance.bufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: 1 };
  });

  useEffect(() => {
    try {
      player.play();
    } catch {
      // oynatıcı hazır değilse PNG yedeği görünür kalır
    }
    return () => {
      try {
        player.pause();
      } catch {
        // yok say: bileşen zaten sökülüyor
      }
    };
  }, [player]);

  const { charHeight, paddingBottom } = liveSubjectGeometry(height);

  // Dokunma karakterde animasyon veya titreşim oynatmaz; sahne yalnız görseldir.
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={styles.fill}
    >
      {/* textureView: yuvarlatılmış kart köşeleri ve üstteki daire avatar gibi
          katmanlar Android'de de doğru kırpılsın/üstte kalsın diye. */}
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={false}
        contentFit="contain"
        pointerEvents="none"
        surfaceType="textureView"
        useExoShutter={false}
        onFirstFrameRender={() => setReady(true)}
      />
      {!ready ? (
        <View pointerEvents="none" style={[styles.fill, styles.subjectLayer, { paddingBottom }]}>
          <CharacterStage config={config} pose={pose} height={charHeight} animate={false} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Karakter sahnesi: uygun koşullarda önceden üretilmiş canlı klibi (doğal
 * nefes, göz kırpma, hafif ağırlık kayması) sessiz döngü olarak oynatır.
 *
 * Akıllı ve hafif oynatım: video yalnızca açık/pembe temada, "hareketi azalt"
 * kapalıyken, ekran odaktayken, uygulama ön plandayken ve sahne görünürken
 * çalışır. Aksi hâlde (koyu tema, hareketi azalt, klip yok, yükleme hatası)
 * şeffaf PNG'ye düşer; PNG yedeği videodaki karakterle aynı boyut ve hizadadır
 * ki geçiş sıçrama yaratmasın. Tek seferde en fazla bir canlı oynatıcı olur.
 */
export function CharacterLiveStage({
  config,
  pose = 'single',
  bannerPose = null,
  height,
  animate = true,
  active = true,
  accessibilityLabel,
  style,
}: CharacterLiveStageProps) {
  const reduceMotion = useReduceMotion();
  const { mode } = useTheme();
  const focused = useScreenFocused();
  const appActive = useAppActive();
  // Havaya kaldırılmış pankart pozu: canlı klip (kollar aşağıda) yerine poz
  // görseli çizilir; kumaş bu görseldeki çubuğa göre karakterin ardına konur.
  const raised = pose === 'single' ? bannerPose : null;
  const asset = useMemo(
    () => raised ?? (pose === 'couple' ? COUPLE_HUG_ASSET : resolveCharacterAsset(config)),
    [config, pose, raised]
  );
  const clip = useMemo(() => resolveCharacterClip(config, pose), [config, pose]);
  // Katmanlı çizilen karakterlerde (özel kombin veya yüz/ten seçilmiş hazır
  // kombin) tek parça görsel ve canlı klip yoktur; doğrudan katmanlı PNG
  // sahnesine düşülür.
  const layered = pose === 'single' && !raised && Boolean(config) && !usesPhotoArt(config);

  if (!asset && !layered) return null;

  const motion = animate && !reduceMotion;
  const visible = active && focused && appActive;
  // Klip zemini pastel: koyu temada kartın üstünde açık bir şerit gibi kalmasın.
  // Poz görseli şeffaftır; her temada çizilebilir.
  const live = !raised && Boolean(clip) && motion && visible && mode !== 'dark';
  const rootStyle: StyleProp<ViewStyle> = [styles.stage, { height }, style];

  if (live && clip) {
    return (
      <View style={rootStyle}>
        <LiveCharacter
          key={`${config?.gender ?? 'x'}-${config?.preset ?? 'x'}-${config?.outfit ?? 'x'}`}
          clip={clip}
          config={config}
          pose={pose}
          height={height}
          accessibilityLabel={accessibilityLabel}
        />
      </View>
    );
  }

  const { charHeight, paddingBottom } = liveSubjectGeometry(height);
  // Pozda çubuk ve boşluk da aynı kutuya sığdığı için görsel, gövde boyu normal
  // karaktere yakın kalsın diye sahneden taşmadan büyütülür (bkz. raisedImageHeight).
  const renderHeight = raised
    ? raisedImageHeight(charHeight, raised, height - paddingBottom)
    : charHeight;
  return (
    <View pointerEvents="none" style={rootStyle}>
      <View style={[styles.fill, styles.subjectLayer, { paddingBottom }]}>
        <CharacterStage
          config={config}
          pose={pose}
          bannerPose={raised}
          height={renderHeight}
          animate={motion && visible}
          accessibilityLabel={accessibilityLabel}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  subjectLayer: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
