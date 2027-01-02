import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing, themedStyles } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';

/**
 * Sesli sohbet salonunda ekranın sağında yüzen "bas-konuş" mikrofon baloncuğu.
 * Sağ üstündeki göz düğmesiyle gizlenebilir; gizlenince odada da görünmez ve
 * tercih cihazda saklanır. Gizlemek odadan çıkış değildir.
 *
 * Kullanıcı baloncuğa basılı tutarken söz ister ve mikrofon açılır; parmağını
 * bıraktığı anda söz bırakılır ve mikrofon kapanır. Mandal/kaydırma kilidi
 * yoktur: basılı tutulduğu sürece konuşulur, bırakınca ses kesilir.
 *
 * Baloncuk sürüklenerek ekranın herhangi bir yerine taşınabilir. Parmak
 * basılı tutma süresi dolmadan eşikten fazla oynarsa konuşma iptal edilir ve
 * baloncuk parmağı izler; konuşma başladıktan sonraki küçük titremeler konumu
 * değiştirmez. Bırakılan konum oransal olarak cihazda saklanır.
 */

/** Kısa dokunuşların söz istemesini önleyen basılı tutma eşiği (ms). */
const TALK_ACTIVATE_MS = 110;
const BUBBLE_SIZE = 66;
/** Taşınan konumun cihazda saklandığı anahtar (v2: varsayılan sağ kenar). */
const POSITION_STORAGE_KEY = 'sigo.roomvoice.mic.v2';
/** Balonun ekran kenarına değmeden durabileceği en küçük boşluk. */
const EDGE = 8;
/** Bu mesafeden büyük hareket sürükleme sayılır; altındaki oynama dokunuştur. */
const DRAG_SLOP = 8;
/** Sürüklerken beliren gizleme (çarpı) bölgesinin çapı. */
const HIDE_ZONE_SIZE = 68;
/** Çarpı bölgesinin ekranın altından (güvenli alan hariç) uzaklığı. */
const HIDE_ZONE_BOTTOM = 200;

interface BubblePosition {
  x: number;
  y: number;
}

interface BubbleMetrics {
  screenW: number;
  screenH: number;
  topInset: number;
  bottomInset: number;
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function boundsOf(metrics: BubbleMetrics) {
  const minX = EDGE;
  const maxX = Math.max(EDGE, metrics.screenW - metrics.width - EDGE);
  const minY = metrics.topInset + 4;
  const maxY = Math.max(minY, metrics.screenH - metrics.height - metrics.bottomInset - 4);
  return { minX, maxX, minY, maxY };
}

export interface FloatingMicBubbleProps {
  /** Söz bende (mikrofon açık). */
  onFloor: boolean;
  /** Sırada bekliyorum. */
  queued: boolean;
  /** Söz başka birinde. */
  floorTaken: boolean;
  /** Sunucu eylemi sürüyor. */
  busy: boolean;
  /** Bağlantı yok ya da yönetici susturdu. */
  disabled: boolean;
  /** Baloncuğun altındaki kısa durum etiketi. */
  label: string;
  onHoldStart: () => void;
  onHoldEnd: () => void;
  /** Baloncuğu gizle (odadan çıkarmaz). */
  onHide?: () => void;
  /** Gizle düğmesinin erişilebilirlik etiketi. */
  hideLabel?: string;
  /** Sürükleyip çarpıya bırakırken görünen etiket. */
  hideDropLabel?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
}

export function FloatingMicBubble({
  onFloor,
  queued,
  floorTaken,
  busy,
  disabled,
  label,
  onHoldStart,
  onHoldEnd,
  onHide,
  hideLabel,
  hideDropLabel,
  accessibilityLabel,
  accessibilityHint,
}: FloatingMicBubbleProps) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const motion = useDecorativeMotion();
  const [holding, setHolding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [overHide, setOverHide] = useState(false);

  const [pulse] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  const [pan] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));

  const [size, setSize] = useState({ width: 0, height: 0 });
  // Depodan kayıt okununca / ölçü gelince yerleşim yenilensin diye sayaç.
  const [storageTick, setStorageTick] = useState(0);
  const [positioned, setPositioned] = useState(false);

  const holdingRef = useRef(false);
  const activatedRef = useRef(false);
  const activateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const posRef = useRef<BubblePosition>({ x: 0, y: 0 });
  const dragStartRef = useRef<BubblePosition>({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const draggedRef = useRef(false);
  const overHideRef = useRef(false);
  const storedRef = useRef<{ fx: number; fy: number } | null>(null);
  const storageLoadedRef = useRef(false);
  const metricsRef = useRef<BubbleMetrics>({
    screenW,
    screenH,
    topInset: insets.top,
    bottomInset: insets.bottom,
    width: 0,
    height: 0,
  });
  const latestRef = useRef({
    disabled,
    onFloor,
    queued,
    onHoldStart,
    onHoldEnd,
    onHide,
  });

  useEffect(() => {
    latestRef.current = { disabled, onFloor, queued, onHoldStart, onHoldEnd, onHide };
  });

  // Kayıtlı konum bir kez okunur; bozuk kayıt yok sayılıp varsayılan kullanılır.
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(POSITION_STORAGE_KEY)
      .then((raw) => {
        if (!alive) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as { fx?: unknown; fy?: unknown };
            const fx = Number(parsed?.fx);
            const fy = Number(parsed?.fy);
            if (Number.isFinite(fx) && Number.isFinite(fy)) {
              storedRef.current = { fx: clamp(fx, 0, 1), fy: clamp(fy, 0, 1) };
            }
          } catch {
            // bozuk kayıt: varsayılan yerleşim kullanılır
          }
        }
        storageLoadedRef.current = true;
        setStorageTick((n) => n + 1);
      })
      .catch(() => {
        if (!alive) return;
        storageLoadedRef.current = true;
        setStorageTick((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Ölçü, ekran ya da depo değişince baloncuk oransal konumundan oturur.
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0 || !storageLoadedRef.current) return;
    const metrics: BubbleMetrics = {
      screenW,
      screenH,
      topInset: insets.top,
      bottomInset: insets.bottom,
      width: size.width,
      height: size.height,
    };
    metricsRef.current = metrics;
    const { minX, maxX, minY, maxY } = boundsOf(metrics);
    let next: BubblePosition;
    const stored = storedRef.current;
    if (stored) {
      next = {
        x: minX + stored.fx * (maxX - minX),
        y: minY + stored.fy * (maxY - minY),
      };
    } else {
      // Varsayılan konum: ekranın sağ kenarı, orta-üst yükseklik.
      const fallback: BubblePosition = {
        x: maxX,
        y: screenH * 0.38,
      };
      next = {
        x: clamp(fallback.x, minX, maxX),
        y: clamp(fallback.y, minY, maxY),
      };
      storedRef.current = {
        fx: maxX > minX ? (next.x - minX) / (maxX - minX) : 0.5,
        fy: maxY > minY ? (next.y - minY) / (maxY - minY) : 0.5,
      };
    }
    posRef.current = next;
    pan.setValue(next);
    setPositioned(true);
  }, [insets.bottom, insets.top, pan, screenH, screenW, size.height, size.width, storageTick]);

  const commitDrag = useCallback(() => {
    if (!draggedRef.current) return;
    draggedRef.current = false;
    const metrics = metricsRef.current;
    const { minX, maxX, minY, maxY } = boundsOf(metrics);
    const pos = posRef.current;
    const fx = maxX > minX ? clamp((pos.x - minX) / (maxX - minX), 0, 1) : 0.5;
    const fy = maxY > minY ? clamp((pos.y - minY) / (maxY - minY), 0, 1) : 0.5;
    storedRef.current = { fx, fy };
    void AsyncStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify({ fx, fy })).catch(
      () => undefined
    );
  }, []);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);

  const clearActivateTimer = useCallback(() => {
    if (!activateTimerRef.current) return;
    clearTimeout(activateTimerRef.current);
    activateTimerRef.current = null;
  }, []);

  const releaseFloor = useCallback(() => {
    if (!holdingRef.current && !activatedRef.current) return;
    holdingRef.current = false;
    clearActivateTimer();
    const wasActive = activatedRef.current;
    activatedRef.current = false;
    setHolding(false);
    if (wasActive) latestRef.current.onHoldEnd();
  }, [clearActivateTimer]);

  // Bileşen kapanırken parmak hâlâ basılıysa sözü bırak; sunucuda takılı kalmasın.
  useEffect(
    () => () => {
      clearActivateTimer();
      if (activatedRef.current) {
        activatedRef.current = false;
        latestRef.current.onHoldEnd();
      }
    },
    [clearActivateTimer]
  );

  useEffect(() => {
    if (!disabled || !holdingRef.current) return;
    releaseFloor();
  }, [disabled, releaseFloor]);

  const active = onFloor;

  // Konuşurken / basılıyken dışa yayılan nabız halkası.
  useEffect(() => {
    if (!active || !motion) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return undefined;
    }
    pulse.setValue(0);
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1100,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [active, motion, pulse]);

  // Boştayken baloncuk hafifçe yüzer.
  useEffect(() => {
    if (active || !motion) {
      bob.stopAnimation();
      bob.setValue(0);
      return undefined;
    }
    bob.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, bob, motion]);

  const panResponder = useMemo(
    () =>
      // Ref'ler yalnızca dokunma işleyicileri çalışırken okunur; çizim sırasında değil.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => false,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          dragStartRef.current = posRef.current;
          draggingRef.current = false;
          draggedRef.current = false;
          overHideRef.current = false;
          if (latestRef.current.disabled) return;
          holdingRef.current = true;
          activatedRef.current = false;
          activateTimerRef.current = setTimeout(() => {
            activateTimerRef.current = null;
            if (!holdingRef.current) return;
            activatedRef.current = true;
            setHolding(true);
            latestRef.current.onHoldStart();
          }, TALK_ACTIVATE_MS);
        },
        onPanResponderMove: (_event, gesture) => {
          if (!draggingRef.current) {
            if (Math.hypot(gesture.dx, gesture.dy) <= DRAG_SLOP) return;
            // Konuşma başladıysa hareket konumu değiştirmez; söz korunur.
            if (activatedRef.current) return;
            draggingRef.current = true;
            draggedRef.current = true;
            setDragging(true);
            if (holdingRef.current) {
              holdingRef.current = false;
              clearActivateTimer();
              setHolding(false);
            }
          }
          const metrics = metricsRef.current;
          const { minX, maxX, minY, maxY } = boundsOf(metrics);
          const x = clamp(dragStartRef.current.x + gesture.dx, minX, maxX);
          const y = clamp(dragStartRef.current.y + gesture.dy, minY, maxY);
          posRef.current = { x, y };
          pan.setValue({ x, y });
          // Çarpı bölgesinin merkezi: ekranın alt-orta kısmı.
          const hideX = metrics.screenW / 2;
          const hideY = metrics.screenH - metrics.bottomInset - HIDE_ZONE_BOTTOM;
          const bubbleX = x + metrics.width / 2;
          const bubbleY = y + metrics.height / 2;
          const dx = bubbleX - hideX;
          const dy = bubbleY - hideY;
          const threshold = metrics.width / 2 + HIDE_ZONE_SIZE / 2 - 8;
          const hit = dx * dx + dy * dy <= threshold * threshold;
          if (hit !== overHideRef.current) {
            overHideRef.current = hit;
            setOverHide(hit);
          }
        },
        onPanResponderRelease: () => {
          const shouldHide = overHideRef.current;
          overHideRef.current = false;
          setOverHide(false);
          setDragging(false);
          if (draggingRef.current) {
            draggingRef.current = false;
            if (!shouldHide) commitDrag();
          }
          releaseFloor();
          if (shouldHide) latestRef.current.onHide?.();
        },
        onPanResponderTerminate: () => {
          overHideRef.current = false;
          setOverHide(false);
          setDragging(false);
          if (draggingRef.current) {
            draggingRef.current = false;
            commitDrag();
          }
          releaseFloor();
        },
      }),
    [clearActivateTimer, commitDrag, pan, releaseFloor]
  );

  const rippleScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.55] });
  const rippleOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });
  const bobY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const hideZoneX = screenW / 2;
  const hideZoneY = screenH - insets.bottom - HIDE_ZONE_BOTTOM;
  const hideZoneLeft = hideZoneX - HIDE_ZONE_SIZE / 2;
  const hideZoneTop = hideZoneY - HIDE_ZONE_SIZE / 2;

  let face;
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
  } else if (onFloor || holding) {
    face = (
      <LinearGradient
        colors={[colors.lobbyLive, colors.lobbyGlowAlt]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <Ionicons
          name={onFloor ? 'mic' : 'mic-outline'}
          size={27}
          color={colors.lobbyBackground}
        />
      </LinearGradient>
    );
  } else if (queued) {
    face = (
      <View style={[styles.circle, styles.circleNeutral, styles.circleQueued]}>
        <Ionicons name="hourglass-outline" size={25} color={colors.warning} />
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
        <Ionicons name="mic" size={27} color={colors.onPrimary} />
      </LinearGradient>
    );
  }

  return (
    <View pointerEvents="box-none" style={styles.root}>
      {dragging ? (
        <>
          <View
            pointerEvents="none"
            style={[styles.hideLabelWrap, { top: hideZoneTop - 34 }]}
          >
            <View style={styles.hideLabelPill}>
              <AppText variant="small" color={colors.text} style={styles.hideLabelText}>
                {hideDropLabel ?? hideLabel ?? ''}
              </AppText>
            </View>
          </View>
          <View
            pointerEvents="none"
            style={[
              styles.hideZone,
              {
                left: hideZoneLeft,
                top: hideZoneTop,
                width: HIDE_ZONE_SIZE,
                height: HIDE_ZONE_SIZE,
                borderRadius: HIDE_ZONE_SIZE / 2,
              },
              overHide ? styles.hideZoneActive : null,
            ]}
          >
            <Ionicons name="close" size={32} color={colors.onPrimary} />
          </View>
        </>
      ) : null}
      <Animated.View
        pointerEvents="box-none"
        onLayout={handleLayout}
        style={[
          styles.layer,
          {
            opacity: positioned ? 1 : 0,
            transform: [{ translateX: pan.x }, { translateY: pan.y }],
          },
        ]}
      >
        <Animated.View style={{ transform: [{ translateY: bobY }] }}>
          <View style={styles.bubbleRoot}>
          {active ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ripple,
                { opacity: rippleOpacity, transform: [{ scale: rippleScale }] },
              ]}
            />
          ) : null}
          <View style={styles.bubbleFaceWrap}>
            <Animated.View
              {...panResponder.panHandlers}
              accessible
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}
              accessibilityHint={accessibilityHint}
              accessibilityState={{ disabled, selected: onFloor, busy }}
              style={styles.touchArea}
            >
              <View style={styles.shell}>{face}</View>
            </Animated.View>
            {onHide ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hideLabel}
                hitSlop={8}
                onPress={onHide}
                style={({ pressed }) => [
                  styles.hideButton,
                  pressed ? styles.hideButtonPressed : null,
                ]}
              >
                <Ionicons name="eye-off-outline" size={13} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
          <View pointerEvents="none" style={styles.labelPill}>
            <AppText
              variant="small"
              color={onFloor || holding ? colors.lobbyLive : colors.textSecondary}
              numberOfLines={2}
              style={styles.labelText}
            >
              {label}
            </AppText>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
    },
    layer: {
      position: 'absolute',
      left: 0,
      top: 0,
      zIndex: 30,
      elevation: 30,
    },
    bubbleRoot: {
      alignItems: 'center',
    },
    ripple: {
      position: 'absolute',
      top: 0,
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
      backgroundColor: colors.lobbyLive,
    },
    bubbleFaceWrap: {
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
    },
    touchArea: {
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
    },
    hideButton: {
      position: 'absolute',
      top: -5,
      right: -7,
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
      zIndex: 5,
      elevation: 5,
    },
    hideButtonPressed: {
      opacity: 0.78,
    },
    hideZone: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.danger,
      shadowColor: '#000000',
      shadowOpacity: 0.22,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 40,
      zIndex: 40,
    },
    hideZoneActive: {
      transform: [{ scale: 1.14 }],
    },
    hideLabelWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 40,
    },
    hideLabelPill: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hideLabelText: {
      fontWeight: '700',
    },
    shell: {
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000000',
      shadowOpacity: 0.22,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 10,
    },
    circle: {
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.65)',
    },
    circleNeutral: {
      backgroundColor: colors.surfaceStrong,
    },
    circleQueued: {
      borderColor: colors.warning,
    },
    gradient: {
      width: BUBBLE_SIZE,
      height: BUBBLE_SIZE,
      borderRadius: BUBBLE_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.72)',
    },
    labelPill: {
      marginTop: spacing.xs,
      maxWidth: 120,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    labelText: {
      textAlign: 'center',
      fontWeight: '700',
      fontSize: 10,
      lineHeight: 13,
    },
  })
);
