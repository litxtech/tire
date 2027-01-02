import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, StyleSheet, View } from 'react-native';
import { replyTick } from '@/features/messages/haptics';
import { colors, themedStyles } from '@/constants/theme';

/**
 * Sesli sohbetin "basılı tut konuş" mikrofon düğmesi.
 *
 * Jest kuralları (hassasiyet ayarları):
 *   * Basılı tutma: parmak 110 ms basılı kalınca (ya da kişi zaten söz
 *     sahibiyse/sıradaysa hemen) söz istenir; mikrofon söz verilince açılır.
 *     Bu kısa gecikme, kazara dokunuşların söz istemesini/sıra işgal etmesini
 *     engeller; parmak kalkınca mandal takılmadıysa söz bırakılır.
 *   * Mandal (latch): parmak basılıyken sağa VEYA sola 50 dp kaydırmak
 *     mikrofonu kilitler; parmak kalkınca mikrofon açık kalır (eller serbest).
 *     Yatay hareketin dikey harekete baskın olması şartı ve dikeyde 96 dp'lik
 *     iptal sınırı, çapraz/dikey kaydırmalarda kazara kilitlenmeyi önler.
 *   * Mandal bir kez takıldıktan sonra parmak geri çekilse bile sökülmez;
 *     titrek parmakta mandalın açılıp kapanması (histerezis) yaşanmaz.
 *   * Mandal takılınca ve konuşma başlayınca hafif dokunsal tik verilir.
 */

/** Dokunma titremesi sayılan hareket; kaydırma bu mesafeden sonra sayılır. */
const DRAG_SLOP = 6;
/** Başlangıçtan itibaren mandalın takıldığı yatay kaydırma mesafesi (dp). */
const LATCH_DISTANCE = 50;
/** Yatay hareketin dikey harekete üstünlük oranı. */
const HORIZONTAL_BIAS = 0.85;
/** Dikeyde bu mesafeden fazla sapan parmak mandalı açmaz. */
const VERTICAL_CANCEL = 96;
/** Kısa dokunuşu konuşma saymamak için basılı tutma eşiği (ms). */
const TALK_ACTIVATE_MS = 110;
/** Toplam kaydırma aralığı; mandal tam bu noktada takılır. */
const LATCH_RANGE = LATCH_DISTANCE - DRAG_SLOP;
/** Butonun kaydırma yönünde manyetik gibi esneyebildiği en fazla mesafe. */
const MAGNETIC_SHIFT = 11;
const BUTTON_SIZE = 56;
const WRAP_WIDTH = 96;
/** Diğer dock düğmeleriyle aynı hizada dursun diye buton yüksekliği kadar. */
const WRAP_HEIGHT = BUTTON_SIZE;

export interface MicTalkButtonProps {
  /** Söz bende (mikrofon açık). */
  onFloor: boolean;
  /** Sırada bekliyorum. */
  queued: boolean;
  /** Söz başka birinde. */
  floorTaken: boolean;
  /** Sunucu eylemi dışarıdan sürüyor (çubuk/boş koltuk). */
  busy: boolean;
  /** Bağlantı yoksa düğme basılamaz. */
  disabled: boolean;
  /** Ekran okuyucu / tek dokunuş eylemi (aç/kapat). */
  onToggle: () => void;
  /** Basılı tutma etkinleşti: söz iste (zaten sözdeysem etkisiz). */
  onHoldStart: () => void;
  /** Parmak kalktı; latched true ise mandal takıldı, mikrofon açık kalmalı. */
  onHoldEnd: (latched: boolean) => void;
  /** Mandal bu tutmada takıldıysa haber ver (ipucu metni için). */
  onLatchChange?: (latched: boolean) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

export function MicTalkButton({
  onFloor,
  queued,
  floorTaken,
  busy,
  disabled,
  onToggle,
  onHoldStart,
  onHoldEnd,
  onLatchChange,
  accessibilityLabel,
  accessibilityHint,
}: MicTalkButtonProps) {
  const [holding, setHolding] = useState(false);
  const [latched, setLatched] = useState(false);

  const [dragX] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  const [pressScale] = useState(() => new Animated.Value(1));

  const holdingRef = useRef(false);
  const latchedRef = useRef(false);
  const activatedRef = useRef(false);
  const activateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRef = useRef({
    disabled,
    onFloor,
    queued,
    onHoldStart,
    onHoldEnd,
    onToggle,
    onLatchChange,
  });

  useEffect(() => {
    latestRef.current = {
      disabled,
      onFloor,
      queued,
      onHoldStart,
      onHoldEnd,
      onToggle,
      onLatchChange,
    };
  });

  const clearActivateTimer = useCallback(() => {
    if (!activateTimerRef.current) return;
    clearTimeout(activateTimerRef.current);
    activateTimerRef.current = null;
  }, []);

  const activate = useCallback(() => {
    if (activatedRef.current) return;
    activatedRef.current = true;
    replyTick();
    latestRef.current.onHoldStart();
  }, []);

  const resetVisuals = useCallback(() => {
    Animated.parallel([
      Animated.spring(dragX, {
        toValue: 0,
        speed: 18,
        bounciness: 6,
        useNativeDriver: false,
      }),
      Animated.timing(progress, {
        toValue: 0,
        duration: 150,
        useNativeDriver: false,
      }),
      Animated.spring(pressScale, {
        toValue: 1,
        speed: 20,
        bounciness: 4,
        useNativeDriver: true,
      }),
    ]).start();
  }, [dragX, pressScale, progress]);

  const finish = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    clearActivateTimer();
    const wasActive = activatedRef.current;
    const wasLatched = latchedRef.current;
    activatedRef.current = false;
    latchedRef.current = false;
    setHolding(false);
    setLatched(false);
    resetVisuals();
    latestRef.current.onLatchChange?.(false);
    if (wasActive) latestRef.current.onHoldEnd(wasLatched);
  }, [clearActivateTimer, resetVisuals]);

  useEffect(
    () => () => {
      clearActivateTimer();
    },
    [clearActivateTimer]
  );

  // Bağlantı koparsa basılı tutmayı iptal et; söz sunucuda bırakılır.
  useEffect(() => {
    if (disabled && holdingRef.current) finish();
  }, [disabled, finish]);

  const handleAccessibilityAction = useCallback(() => {
    if (latestRef.current.disabled) return;
    latestRef.current.onToggle();
  }, []);

  const panResponder = useMemo(
    () =>
      // Ref'ler yalnızca dokunma işleyicileri çalışırken okunur; çizim sırasında değil.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => !latestRef.current.disabled,
        onStartShouldSetPanResponderCapture: () => !latestRef.current.disabled,
        onMoveShouldSetPanResponder: () => false,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const current = latestRef.current;
          if (current.disabled) return;
          holdingRef.current = true;
          latchedRef.current = false;
          activatedRef.current = false;
          setHolding(true);
          setLatched(false);
          dragX.setValue(0);
          progress.setValue(0);
          Animated.spring(pressScale, {
            toValue: 0.93,
            speed: 22,
            bounciness: 3,
            useNativeDriver: true,
          }).start();
          if (current.onFloor || current.queued) {
            // Söz/sıra zaten bende: beklemeden etkinleş; kısa dokunuş da
            // "bitir / sıradan çık" anlamını korur.
            activate();
          } else {
            activateTimerRef.current = setTimeout(() => {
              activateTimerRef.current = null;
              if (holdingRef.current) activate();
            }, TALK_ACTIVATE_MS);
          }
        },
        onPanResponderMove: (_event, gesture) => {
          if (!holdingRef.current) return;
          const adx = Math.abs(gesture.dx);
          const ady = Math.abs(gesture.dy);
          const horizontal = adx >= ady * HORIZONTAL_BIAS && ady < VERTICAL_CANCEL;
          const raw = horizontal ? Math.min(Math.max(adx - DRAG_SLOP, 0), LATCH_RANGE) : 0;
          const direction = gesture.dx < 0 ? -1 : 1;
          dragX.setValue(horizontal && raw > 0 ? direction * raw : 0);
          progress.setValue(raw / LATCH_RANGE);
          if (!latchedRef.current && raw >= LATCH_RANGE) {
            latchedRef.current = true;
            setLatched(true);
            replyTick();
            if (!activatedRef.current) {
              clearActivateTimer();
              activatedRef.current = true;
              latestRef.current.onHoldStart();
            }
            latestRef.current.onLatchChange?.(true);
          }
        },
        onPanResponderRelease: () => finish(),
        onPanResponderTerminate: () => finish(),
      }),
    [activate, clearActivateTimer, dragX, finish, pressScale, progress]
  );

  const locked = onFloor && !holding;

  const magneticX = dragX.interpolate({
    inputRange: [-LATCH_RANGE, LATCH_RANGE],
    outputRange: [-MAGNETIC_SHIFT, MAGNETIC_SHIFT],
    extrapolate: 'clamp',
  });
  const ringOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.95],
    extrapolate: 'clamp',
  });
  const ringColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.accent, colors.lobbyLive],
    extrapolate: 'clamp',
  });
  const ringScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.86, 1.04],
    extrapolate: 'clamp',
  });
  const chevronOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.38, 1],
    extrapolate: 'clamp',
  });

  let face: ReactNode;
  if (disabled) {
    face = (
      <View style={[styles.circle, styles.circleNeutral]}>
        <Ionicons name="mic-off-outline" size={24} color={colors.muted} />
      </View>
    );
  } else if (busy && !holding && !onFloor && !queued) {
    face = (
      <View style={[styles.circle, styles.circleNeutral]}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  } else if (onFloor) {
    face = (
      <LinearGradient
        colors={[colors.lobbyLive, colors.lobbyGlowAlt]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <Ionicons name="mic" size={25} color={colors.lobbyBackground} />
        {locked ? (
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed" size={10} color={colors.lobbyBackground} />
          </View>
        ) : null}
      </LinearGradient>
    );
  } else if (latched) {
    face = (
      <LinearGradient
        colors={[colors.lobbyLive, colors.lobbyGlowAlt]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <Ionicons name="lock-closed" size={23} color={colors.lobbyBackground} />
      </LinearGradient>
    );
  } else if (queued) {
    face = (
      <View style={[styles.circle, styles.circleNeutral, styles.circleQueued]}>
        <Ionicons name="hourglass-outline" size={24} color={colors.warning} />
      </View>
    );
  } else if (floorTaken) {
    face = (
      <View style={[styles.circle, styles.circleNeutral]}>
        <Ionicons name="hand-left-outline" size={24} color={colors.text} />
      </View>
    );
  } else {
    face = (
      <LinearGradient
        colors={[colors.accent, colors.lobbyGlowWarm]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <Ionicons name="mic" size={25} color={colors.onPrimary} />
      </LinearGradient>
    );
  }

  return (
    <View
      {...panResponder.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected: onFloor, busy }}
      onAccessibilityTap={handleAccessibilityAction}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={handleAccessibilityAction}
      style={styles.wrap}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.chevron, styles.chevronLeft, { opacity: chevronOpacity }]}
      >
        <Ionicons name="chevron-back" size={13} color={colors.lobbyLive} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.chevron, styles.chevronRight, { opacity: chevronOpacity }]}
      >
        <Ionicons name="chevron-forward" size={13} color={colors.lobbyLive} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { opacity: ringOpacity, borderColor: ringColor, transform: [{ scale: ringScale }] },
        ]}
      />
      {/* Basış ölçeği (native sürücü) ile manyetik kaydırma (JS sürücü) ayrı
          düğümlerde sürülür: aynı transform stilinde karışınca native animasyon
          JS ile beslenen kaydırma değerini gölgeleyebiliyor. */}
      <Animated.View
        style={[styles.circleWrap, { transform: [{ translateX: magneticX }] }]}
      >
        <Animated.View style={[styles.circleWrap, { transform: [{ scale: pressScale }] }]}>
          {face}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      width: WRAP_WIDTH,
      height: WRAP_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chevron: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      justifyContent: 'center',
    },
    chevronLeft: {
      left: 0,
    },
    chevronRight: {
      right: 0,
    },
    ring: {
      position: 'absolute',
      width: BUTTON_SIZE + 8,
      height: BUTTON_SIZE + 8,
      borderRadius: (BUTTON_SIZE + 8) / 2,
      borderWidth: 2,
    },
    circleWrap: {
      width: BUTTON_SIZE,
      height: BUTTON_SIZE,
    },
    circle: {
      width: BUTTON_SIZE,
      height: BUTTON_SIZE,
      borderRadius: BUTTON_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    circleNeutral: {
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    circleQueued: {
      borderColor: colors.warning,
    },
    gradient: {
      width: BUTTON_SIZE,
      height: BUTTON_SIZE,
      borderRadius: BUTTON_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lockBadge: {
      position: 'absolute',
      right: 4,
      bottom: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.lobbyLive,
      borderWidth: 2,
      borderColor: colors.surface,
    },
  })
);
