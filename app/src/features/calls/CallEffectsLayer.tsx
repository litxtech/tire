import { Ionicons } from '@expo/vector-icons';
import type { TrackReference } from '@livekit/react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveCallEffectLabel } from './effectCatalog';
import { useCallEffectCatalog } from './callEffectCatalogStore';
import {
  applyCallEffect,
  cameraMediaStreamTrack,
  cycleCallEffect,
  hasSeenCallEffectHint,
  loadStoredCallEffect,
  markCallEffectHintSeen,
  storeCallEffect,
  type CallEffectId,
} from './videoEffects';

/**
 * Gorusme ici renk efekti katmani (Instagram-story tarzi).
 *
 * Ekranin bos alaninda SAGA/SOLA kaydirarak efekt degistirilir. Hareket
 * katmani dokunusu bastan sahiplenir (pointerEvents auto); parmak
 * kaldirildiginda hareket etmediyse onTap cagrilir (sohbet ac/kapa), yatay
 * kaydirma yeterliyse efekt dongusu ilerler. Boylece kaydirma sirasinda
 * alttaki tapLayer'a dusup sohbet girisini acmaz. Kontroller (zIndex ve
 * elevation 5+) katmanin ustunde kalir.
 *
 * Efekt yalnizca YEREL kamera akisina uygulanir; karsi taraf sizdeki efekti
 * gorur. Liste canli katalogdan gelir: yeni efekt yayinlandiginda gorusme
 * icindeki kaydirma dongusune de kendiliginden katilir.
 */

const SWIPE_THRESHOLD = 52;
/** Bu mesafeden az hareket dokunus sayilir; fazlasi kaydirma niyetidir. */
const TAP_SLOP = 8;
const HUD_VISIBLE_MS = 1500;
const HINT_VISIBLE_MS = 5200;
/** Yakalama/restart asenkron oldugu icin secim sonrasi gecikmeli yeniden uygulama. */
const REAPPLY_DELAY_MS = 1200;
/** Gorusme acikken canli katalogu tazeleme araligi. */
const CATALOG_POLL_MS = 120_000;

interface CallEffectsLayerProps {
  userId: string | null;
  /** Yerel katilimcinin kamera TrackReference'i (publication uzerinden parca okunur). */
  trackRef: TrackReference | undefined;
  cameraEnabled: boolean;
  /** Sohbet/coin/hediye ekranlari acikken kaydirma devre disi. */
  active: boolean;
  /** Temiz dokunusta cagrilir (bos alana dokunma = sohbeti ac/kapat). */
  onTap?: () => void;
  /** Kamera hatti her yenilendiginde (resume/flip/epoch) artan sayac. */
  revision: number;
}

export function CallEffectsLayer({
  userId,
  trackRef,
  cameraEnabled,
  active,
  onTap,
  revision,
}: CallEffectsLayerProps) {
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const catalog = useCallEffectCatalog({ pollMs: CATALOG_POLL_MS });
  const { presets, version, remoteChecked } = catalog;

  const [effect, setEffect] = useState<CallEffectId>('none');
  const [hudLabel, setHudLabel] = useState<string | null>(null);
  const [hintVisible, setHintVisible] = useState(false);

  const [hudFade] = useState(() => new Animated.Value(0));
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Canli katalog ilk kez kontrol edildikten sonra saklanan efekt artik yayinda
  // yoksa (ornegin canli katalogdan gizlendiyse) gecerli secim 'none' olur.
  const effectAvailable =
    effect === 'none' || presets.some((preset) => preset.id === effect);
  const effectiveEffect: CallEffectId =
    remoteChecked && !effectAvailable ? 'none' : effect;
  const effectRef = useRef<CallEffectId>(effectiveEffect);
  const presetsRef = useRef(presets);
  const onTapRef = useRef(onTap);
  const draggedRef = useRef(false);

  // Kalici son secimi ve ilk-kullanim ipucu durumunu yukle.
  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadStoredCallEffect(userId), hasSeenCallEffectHint()])
      .then(([stored, hintSeen]) => {
        if (cancelled) return;
        if (stored && stored !== 'none') setEffect(stored);
        if (!hintSeen) {
          setHintVisible(true);
          markCallEffectHintSeen();
          hintTimer.current = setTimeout(() => setHintVisible(false), HINT_VISIBLE_MS);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (hintTimer.current) clearTimeout(hintTimer.current);
    };
  }, [userId]);

  // Katalogdan kaldirilan secimin kalici kaydini temizle (gorunum yukarida
  // turetilen effectiveEffect ile aninda 'none'a duser).
  useEffect(() => {
    if (!remoteChecked) return;
    if (effect === 'none') return;
    if (presets.some((preset) => preset.id === effect)) return;
    storeCallEffect(userId, 'none');
  }, [effect, presets, remoteChecked, userId]);

  // effectRef / presetsRef her commit sonrasi guncellenir (render sirasinda ref yazilmaz).
  useEffect(() => {
    effectRef.current = effectiveEffect;
  }, [effectiveEffect]);

  useEffect(() => {
    presetsRef.current = presets;
  }, [presets]);

  useEffect(() => {
    onTapRef.current = onTap;
  }, [onTap]);

  // Secim/kamera hatti/katalog degistiginde efekt baglanir; yeniden baglanmalar
  // (restart, flip, resume) icin kisa bir gecikmeyle tekrar denenir.
  useEffect(() => {
    const mediaTrack = cameraMediaStreamTrack(trackRef);
    const apply = () => applyCallEffect(mediaTrack, effectiveEffect);
    apply();
    const timer = setTimeout(apply, REAPPLY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [effectiveEffect, trackRef, cameraEnabled, revision, version, presets]);

  const flash = useCallback(
    (id: CallEffectId) => {
      const preset = presetsRef.current.find((item) => item.id === id);
      setHudLabel(preset ? resolveCallEffectLabel(preset, language, t) : null);
      if (hudTimer.current) clearTimeout(hudTimer.current);
      hudFade.setValue(0);
      Animated.sequence([
        Animated.timing(hudFade, { toValue: 1, duration: 140, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.delay(HUD_VISIBLE_MS),
        Animated.timing(hudFade, { toValue: 0, duration: 320, easing: Easing.in(Easing.ease), useNativeDriver: true }),
      ]).start();
    },
    [hudFade, language, t]
  );

  // HUD icindeki efekt numunesi icin (swatch veri rengidir, UI temasi degil).
  const swatch =
    presets.find((item) => item.id === effectiveEffect)?.swatch ?? 'transparent';

  const cycle = useCallback(
    (dir: 1 | -1) => {
      const next = cycleCallEffect(effectRef.current, dir, presetsRef.current);
      setEffect(next);
      storeCallEffect(userId, next);
      flash(next);
    },
    [userId, flash]
  );
  // PanResponder bir kez kurulur; en guncel cycle'u ref uzerinden okur.
  const cycleRef = useRef(cycle);
  useEffect(() => {
    cycleRef.current = cycle;
  }, [cycle]);

  // Dokunusu bastan sahiplenir: hareket etmeden birakilirsa onTap (sohbet),
  // yatay baskin kaydirmada efekt dongusu calisir. Kaydirma tapLayer'a
  // dusmedigi icin giris kutusu kendiliginden acilmaz.
  const responder = useMemo(
    () =>
      // Handlers read gesture refs only inside touch callbacks, never during render.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: () => false,
        onPanResponderGrant: () => {
          draggedRef.current = false;
        },
        onPanResponderMove: (_event, gestureState) => {
          if (
            Math.abs(gestureState.dx) > TAP_SLOP ||
            Math.abs(gestureState.dy) > TAP_SLOP
          ) {
            draggedRef.current = true;
          }
        },
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_event, gestureState) => {
          if (!draggedRef.current) {
            onTapRef.current?.();
            return;
          }
          const horiz = Math.abs(gestureState.dx);
          const vert = Math.abs(gestureState.dy);
          if (horiz >= SWIPE_THRESHOLD && horiz >= vert * 1.5) {
            cycleRef.current(gestureState.dx < 0 ? 1 : -1);
          }
        },
        onPanResponderReject: () => undefined,
        onPanResponderTerminate: () => {
          draggedRef.current = false;
        },
      }),
    []
  );

  return (
    <>
      {/* Katman 3b: dokunus/kaydirma yakalayici. TapLayer'in (zIndex 2)
          ustunde, kontrollerin (zIndex ve elevation 5+) altinda; dokunusu
          sahiplendigi icin kaydirma sirasinda alttaki sohbet katmani tetiklenmez. */}
      {active ? (
        <View {...responder.panHandlers} style={styles.gestureLayer} pointerEvents="auto" />
      ) : null}

      {/* Gecici efekt adi balonu — dokunmaz (zIndex 15 kuralli ciftiyle). */}
      <Animated.View
        pointerEvents="none"
        style={[styles.hud, { opacity: hudFade, transform: [{ scale: hudFade.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]}
      >
        <Ionicons name="chevron-back" size={16} color="rgba(255,255,255,0.75)" />
        <View style={[styles.hudSwatch, { backgroundColor: swatch }]} />
        <AppText variant="body" color="#FFFFFF" style={styles.hudText}>
          {hudLabel ?? ''}
        </AppText>
        <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.75)" />
      </Animated.View>

      {/* Ilk gorusmede tek seferlik yonlendirme. */}
      {hintVisible && cameraEnabled ? (
        <View pointerEvents="none" style={[styles.hintPill, { bottom: insets.bottom + 148 }]}>
          <Ionicons name="swap-horizontal" size={14} color="rgba(255,255,255,0.92)" />
          <AppText variant="small" color="#FFFFFF">
            {t('calls.fx.hint')}
          </AppText>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  gestureLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Android'de elevation == zIndex kurali: dokunma sirasi katman sirasini izlesin.
    zIndex: 3,
    elevation: 3,
  },
  hud: {
    position: 'absolute',
    alignSelf: 'center',
    top: '34%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.55)',
    // Sohbet overlay (20) altinda, self-preview (7) ustunde gecici balon bandi.
    zIndex: 15,
    elevation: 15,
  },
  hudSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  hudText: {
    fontWeight: '700',
    minWidth: 64,
    textAlign: 'center',
  },
  hintPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 4,
    elevation: 4,
  },
});
