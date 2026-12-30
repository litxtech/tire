import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { HeaderGlassButton } from '@/components/ui/HeaderGlassButton';
import { colors, radius } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { fetchProfileCardMedia } from '../cardMedia';

/**
 * Profil başlığındaki kart önizleme (göz) düğmesine bağlı tek seferlik tanıtım
 * balonu: kullanıcının önizleme kartına kendi resim/videosunu eklemesini önerir.
 *
 * - Yalnızca kartta özel medya yoksa ve daha önce hiç gösterilmediyse açılır.
 * - Göz düğmesinde nabız halkası döner; balon düğmenin hemen altında belirir,
 *   yerleşimde yer kaplamaz.
 * - Balona dokunmak kart önizlemesini açar; X kapatır. Balon gösterildiği anda
 *   kalıcı olarak "görüldü" işaretlenir, bir daha açılmaz.
 */

const SEEN_KEY_PREFIX = 'sigo.profile.card-media-hint.v1.';
/** Sayfa oturduktan sonra balonun belirmesi için kısa bekleme. */
const SHOW_DELAY_MS = 550;
/** HeaderGlassButton varsayılan çapı; halka ve ölçüm aynı ölçüyü kullanır. */
const EYE_SIZE = 38;
const BUBBLE_BG = 'rgba(18,14,28,0.92)';

// Aynı oturumda kullanıcı başına kart medyası durumu ve balonun gösterimi
// bellekte tutulur; depolama yazımı gecikse bile balon ikinci kez açılmaz.
const hasCardMediaCache = new Map<string, boolean>();
const hintShownInMemory = new Set<string>();

export interface CardMediaHintState {
  /** Balon ve göz halkası görünür mü. */
  visible: boolean;
  dismiss: () => void;
}

/**
 * Balonun görünürlüğünü yönetir: kart medyası yoksa ve kullanıcı balonu daha
 * önce görmediyse kısa bir gecikmeyle gösterir ve gösterildiği anda işaretler.
 */
export function useCardMediaHint({
  userId,
  enabled,
}: {
  userId: string | null;
  enabled: boolean;
}): CardMediaHintState {
  const mediaEditOn = useFeature('card.media_edit');
  const canShow = enabled && mediaEditOn && Boolean(userId);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markShown = useCallback((uid: string) => {
    hintShownInMemory.add(uid);
    void AsyncStorage.setItem(`${SEEN_KEY_PREFIX}${uid}`, '1').catch(() => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const clearTimer = () => {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      };
      if (!canShow || !userId) {
        setVisible(false);
        return undefined;
      }
      const uid = userId;
      void (async () => {
        try {
          const seenRaw = await AsyncStorage.getItem(`${SEEN_KEY_PREFIX}${uid}`);
          if (!active) return;
          if (seenRaw === '1') {
            hintShownInMemory.add(uid);
            setVisible(false);
            return;
          }
          if (hintShownInMemory.has(uid)) {
            setVisible(false);
            return;
          }
          let hasMedia = hasCardMediaCache.get(uid);
          if (hasMedia === undefined) {
            const state = await fetchProfileCardMedia(uid);
            if (!active) return;
            hasMedia = state.customized && state.items.length > 0;
            hasCardMediaCache.set(uid, hasMedia);
          }
          // Kullanıcı kartına kendi medyasını eklemişse balona gerek yok.
          if (hasMedia) {
            setVisible(false);
            return;
          }
          clearTimer();
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            if (!active) return;
            // Tek seferlik: balon gösterilir gösterilmez kalıcı olarak işaretlenir.
            markShown(uid);
            setVisible(true);
          }, SHOW_DELAY_MS);
        } catch {
          // Ağ yoksa balon sessizce atlanır; sonraki odakta yeniden denenir.
        }
      })();
      return () => {
        active = false;
        clearTimer();
      };
    }, [canShow, markShown, userId])
  );

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // Kullanıcı balonu görmeden göz düğmesine dokunduysa beklemedeki balon
    // sonradan açılmasın; niyet gösterilmiş sayılır.
    if (userId && !hintShownInMemory.has(userId)) markShown(userId);
    setVisible(false);
  }, [markShown, userId]);

  return { visible, dismiss };
}

/**
 * Göz düğmesi: balon görünürken düğmenin çevresinde yumuşak bir nabız halkası
 * döner. Konum ölçümü için sarmalayıcı düğüm `anchorRef` ile dışarı verilir.
 */
export function PreviewCardHintEye({
  label,
  onPress,
  active,
  anchorRef,
}: {
  label: string;
  onPress: () => void;
  active: boolean;
  anchorRef: RefObject<ViewInstance | null>;
}) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [active, pulse]);

  return (
    <View ref={anchorRef} collapsable={false} style={styles.eyeWrap}>
      {active ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [
                {
                  scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }),
                },
              ],
            },
          ]}
        />
      ) : null}
      <HeaderGlassButton icon="eye-outline" label={label} onPress={onPress} size={EYE_SIZE} />
    </View>
  );
}

interface BubblePosition {
  /** Göz düğmesinin alt kenarından balona kalan dikey mesafe. */
  top: number;
  /** Kapsayıcının uç kenarına göre balonun hizalanacağı mesafe. */
  side: number;
}

/**
 * Kapak alanının üzerine çizilen balon katmanı. Kapsayıcı şeffaf ve dokunmaya
 * kapalıdır; yalnızca balonun kendisi dokunuş alır. Konum, göz düğmesiyle
 * kapsayıcının pencere ölçüleri karşılaştırılarak bulunur; böylece başlıktaki
 * düğme sırası veya dil yönü değişse de balon gözün altında kalır.
 */
export function PreviewCardHintLayer({
  visible,
  anchorRef,
  onOpen,
  onDismiss,
}: {
  visible: boolean;
  anchorRef: RefObject<ViewInstance | null>;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { t, isRTL } = useI18n();
  const hostRef = useRef<ViewInstance | null>(null);
  const [pos, setPos] = useState<BubblePosition | null>(null);
  const [anim] = useState(() => new Animated.Value(0));

  const measure = useCallback(() => {
    const eye = anchorRef.current;
    const host = hostRef.current;
    if (!eye || !host) return;
    eye.measureInWindow((ex, ey, ew, eh) => {
      if (!(ew > 0 && eh > 0)) return;
      host.measureInWindow((hx, hy, hw) => {
        if (!(hw > 0)) return;
        setPos({
          top: ey + eh + 8 - hy,
          side: isRTL ? ex - hx : hx + hw - (ex + ew),
        });
      });
    });
  }, [anchorRef, isRTL]);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [visible, measure]);

  const shown = visible && pos !== null;

  useEffect(() => {
    anim.setValue(0);
    if (!shown) return;
    const entrance = Animated.spring(anim, {
      toValue: 1,
      friction: 7,
      tension: 95,
      useNativeDriver: true,
    });
    entrance.start();
    return () => entrance.stop();
  }, [shown, anim]);

  return (
    <View ref={hostRef} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {shown && pos ? (
        <Animated.View
          style={[
            styles.bubbleHost,
            isRTL ? { left: pos.side } : { right: pos.side },
            {
              top: pos.top,
              opacity: anim,
              transform: [
                {
                  translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
                },
                {
                  scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
                },
              ],
            },
          ]}
        >
          <View pointerEvents="none" style={styles.caret} />
          <View style={styles.bubble}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.cardMediaHintBubble')}
              onPress={onOpen}
              style={({ pressed }) => [styles.bubbleMain, pressed ? { opacity: 0.8 } : null]}
            >
              <Ionicons name="sparkles" size={14} color="#FFD166" />
              <AppText numberOfLines={1} style={styles.bubbleText}>
                {t('profile.cardMediaHintBubble')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={10}
              onPress={onDismiss}
              style={({ pressed }) => [styles.bubbleClose, pressed ? { opacity: 0.55 } : null]}
            >
              <Ionicons name="close" size={14} color="rgba(255,255,255,0.78)" />
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  eyeWrap: {
    width: EYE_SIZE,
    height: EYE_SIZE,
  },
  pulseRing: {
    position: 'absolute',
    top: 0,
    start: 0,
    width: EYE_SIZE,
    height: EYE_SIZE,
    borderRadius: EYE_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  bubbleHost: {
    position: 'absolute',
  },
  caret: {
    position: 'absolute',
    top: -5,
    end: 14,
    width: 10,
    height: 10,
    backgroundColor: BUBBLE_BG,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: colors.accent + 'AA',
    borderTopLeftRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingStart: 11,
    paddingEnd: 5,
    borderRadius: radius.full,
    backgroundColor: BUBBLE_BG,
    borderWidth: 1,
    borderColor: colors.accent + 'AA',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  bubbleMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  bubbleText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  bubbleClose: {
    marginStart: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
