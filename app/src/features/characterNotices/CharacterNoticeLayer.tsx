import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import {
  CHARACTER_LIVE_SUBJECT_HEIGHT,
  CHARACTER_LIVE_SUBJECT_TOP,
} from '@/features/avatarBuilder/catalog';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  dismissCharacterNotice,
  fetchMyCharacterNotices,
  type CharacterNotice,
  type CharacterNoticeKind,
} from './api';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface KindMeta {
  labelKey: TranslationKey;
  icon: IconName;
  accent: string;
  soft: string;
  /** İşaret eden el rozetinin gradyanı. */
  button: readonly [string, string];
}

const KIND_META: Record<CharacterNoticeKind, KindMeta> = {
  news: {
    labelKey: 'character.notice.news',
    icon: 'newspaper-variant-outline',
    accent: '#2E7DD1',
    soft: '#E4EFFC',
    button: ['#5AA6F0', '#1F62AE'],
  },
  announcement: {
    labelKey: 'character.notice.announcement',
    icon: 'bullhorn-outline',
    accent: '#8B4FD8',
    soft: '#F0E7FD',
    button: ['#B084F5', '#6A34B8'],
  },
  request: {
    labelKey: 'character.notice.request',
    icon: 'clipboard-text-outline',
    accent: '#D9822B',
    soft: '#FDF0E0',
    button: ['#F2AC5C', '#C26E1F'],
  },
};

/** Bu oturumda açılan bildirimler; sunucu yanıtı gecikse bile bir daha görünmez. */
const dismissedThisSession = new Set<string>();

/** İlk açılışta pankart açıldıktan sonra not çıkar (pankart ~0.5sn bekleyip yayla açılır). */
const FIRST_APPEAR_DELAY_MS = 1250;
/** Sonraki bildirim (bir önceki açılınca) daha çabuk çıkar. */
const NEXT_APPEAR_DELAY_MS = 600;
/** İşaret eden el rozetinin çapı. */
const HAND_SIZE = 30;

interface CharacterNoticeLayerProps {
  /** Canlı sahnenin ekrandaki yüksekliği (dp). */
  liveHeight: number;
  /** Canlı sahnenin üst kenarının sahne kutusu içindeki y değeri (dp). */
  liveTop: number;
  /** Karakterin sahne kutusu içindeki yatay merkezi (dp). */
  centerX: number;
  /** Sahne kutusunun genişliği (dp). */
  stageWidth: number;
}

interface NoticeBubbleProps {
  notice: CharacterNotice;
  cardLeft: number;
  cardTop: number;
  cardWidth: number;
  delay: number;
  onOpen: () => void;
}

/**
 * Tek bir karakter notu: kâğıt kart karakterin cebinden (gövdesinin sağ
 * yanından) yayla çıkar, yanında dönen bir el rozeti karta doğru işaret eder
 * ve "Burada bir şey var!" yazar. Karta dokunulunca onOpen çağrılır (ilgili
 * sayfaya gidilir ve bildirim kapanır).
 */
function NoticeBubble({ notice, cardLeft, cardTop, cardWidth, delay, onOpen }: NoticeBubbleProps) {
  const { t } = useI18n();
  const reduceMotion = useReduceMotion();
  // El rozeti nabzı ve kart süzülmesi ekran odakta değilken durur.
  const decorative = useDecorativeMotion();
  const meta = KIND_META[notice.kind];
  const [appear] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [float] = useState(() => new Animated.Value(0));

  // Çıkış: arkasından (gövdeye doğru) ve hafif aşağıdan kâğıt gibi açılır.
  useEffect(() => {
    if (reduceMotion) {
      appear.stopAnimation();
      appear.setValue(1);
      return undefined;
    }
    appear.setValue(0);
    const show = Animated.sequence([
      Animated.delay(delay),
      Animated.spring(appear, {
        toValue: 1,
        friction: 5.5,
        tension: 68,
        useNativeDriver: true,
      }),
    ]);
    show.start();
    return () => show.stop();
  }, [appear, delay, reduceMotion]);

  // El rozeti nabız atar, kart çok hafif süzülür: "burada bir şey var" hissi.
  useEffect(() => {
    if (reduceMotion || !decorative) {
      pulse.stopAnimation();
      pulse.setValue(0);
      float.stopAnimation();
      float.setValue(0);
      return undefined;
    }
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(Math.round(delay + 750)),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 640,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 640,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(520),
      ])
    );
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(Math.round(delay + 500)),
        Animated.timing(float, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    floatLoop.start();
    return () => {
      pulseLoop.stop();
      floatLoop.stop();
    };
  }, [decorative, delay, float, pulse, reduceMotion]);

  const cardStyle = {
    opacity: appear.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0, 1, 1] }),
    transform: [
      {
        translateX: appear.interpolate({
          inputRange: [0, 1],
          outputRange: [-Math.round(cardWidth * 0.6), 0],
        }),
      },
      { translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) },
      {
        rotate: appear.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '2.5deg'] }),
      },
      { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) },
    ],
  };
  const handStyle = {
    opacity: appear.interpolate({
      inputRange: [0, 0.5, 0.78, 1],
      outputRange: [0, 0, 1, 1],
    }),
    transform: [
      {
        scale: appear.interpolate({
          inputRange: [0.55, 1],
          outputRange: [0.2, 1],
        }),
      },
      { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) },
      { translateX: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) },
    ],
  };
  const floatStyle = {
    transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
  };
  const kindLabel = t(meta.labelKey).toUpperCase();
  const here = t('character.notice.here');

  return (
    <>
      {/* Kâğıt not: karakterin gövde hizasından çıkar, hafif eğik durur. */}
      <Animated.View
        style={[
          { position: 'absolute', left: cardLeft, top: cardTop, width: cardWidth },
          cardStyle,
        ]}
      >
        <Animated.View style={floatStyle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${kindLabel}: ${notice.title}. ${here}`}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            onPress={onOpen}
            style={({ pressed }) => ({
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#EADDBE',
              backgroundColor: '#FFFDF6',
              paddingHorizontal: 9,
              paddingTop: 8,
              paddingBottom: 8,
              overflow: 'hidden',
              opacity: pressed ? 0.88 : 1,
              shadowColor: '#5A3A10',
              shadowOpacity: 0.22,
              shadowRadius: 9,
              shadowOffset: { width: 0, height: 5 },
              elevation: 8,
            })}
          >
            {/* Kıvrılmış köşe */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: 0,
                height: 0,
                borderTopWidth: 14,
                borderTopColor: '#F2E3C4',
                borderLeftWidth: 14,
                borderLeftColor: 'transparent',
              }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: meta.soft,
                }}
              >
                <MaterialCommunityIcons name={meta.icon} size={11} color={meta.accent} />
              </View>
              <AppText
                numberOfLines={1}
                style={{
                  fontSize: 9.5,
                  lineHeight: 12,
                  fontWeight: '800',
                  letterSpacing: 0.7,
                  color: meta.accent,
                }}
              >
                {kindLabel}
              </AppText>
            </View>
            <AppText
              numberOfLines={2}
              style={{
                marginTop: 4,
                fontSize: 12,
                lineHeight: 15,
                fontWeight: '800',
                color: '#3B2A17',
              }}
            >
              {notice.title}
            </AppText>
            <View style={{ marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <MaterialCommunityIcons name="gesture-tap" size={11} color={meta.accent} />
              <AppText
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontSize: 10,
                  lineHeight: 13,
                  fontWeight: '700',
                  color: meta.accent,
                }}
              >
                {here}
              </AppText>
              <Ionicons name="chevron-forward" size={11} color={meta.accent} />
            </View>
          </Pressable>
        </Animated.View>
      </Animated.View>

      {/* Karakterin tarafından karta doğru işaret eden el rozeti */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: cardLeft - HAND_SIZE - 2,
            top: cardTop + 14,
            width: HAND_SIZE,
            height: HAND_SIZE,
          },
          handStyle,
        ]}
      >
        <LinearGradient
          colors={meta.button}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flex: 1,
            borderRadius: HAND_SIZE / 2,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: '#FFFFFF',
            shadowColor: meta.accent,
            shadowOpacity: 0.35,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 3 },
            elevation: 7,
          }}
        >
          <MaterialCommunityIcons name="hand-pointing-right" size={18} color="#FFFFFF" />
        </LinearGradient>
      </Animated.View>
    </>
  );
}

/**
 * Karakter bildirimleri katmanı: sahnenin tamamına yayılan, dokunuşu geçiren
 * katman. Ekran odağa geldikçe açık bildirimleri tazeler ve ilk açık notu
 * karakterin yanında gösterir. Karta dokununca not oturum boyunca gizlenir,
 * sunucuda kapatılır (bir daha gösterilmez) ve hedef sayfaya gidilir; sırada
 * başka not varsa o çıkar.
 */
export function CharacterNoticeLayer({
  liveHeight,
  liveTop,
  centerX,
  stageWidth,
}: CharacterNoticeLayerProps) {
  const router = useRouter();
  const [items, setItems] = useState<CharacterNotice[]>([]);
  // İlk not uzun gecikmeyle (pankart açıldıktan sonra), sonrakiler daha çabuk çıkar.
  const [hasShown, setHasShown] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      fetchMyCharacterNotices()
        .then((list) => {
          if (!alive) return;
          setItems(list.filter((notice) => !dismissedThisSession.has(notice.id)));
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [])
  );

  const active = items[0] ?? null;
  if (!active || liveHeight <= 0 || stageWidth <= 0) return null;

  // Karakterin gövde genişliği (şeffaf PNG oranıyla aynı); not gövdenin sağ
  // omuz/kol hizasına, elin uzanabileceği kadar taşarak yerleşir.
  const charHeight = liveHeight * CHARACTER_LIVE_SUBJECT_HEIGHT;
  const bodyHalf = Math.max(36, (charHeight * 0.354) / 2);
  const bodyRight = centerX + bodyHalf;
  // Sağ kenarda kalan boşluğa göre kart genişliği (dar ekranda 92, genişte 124 dp).
  const spaceRight = Math.max(64, stageWidth - bodyRight);
  const cardWidth = Math.round(Math.max(92, Math.min(124, spaceRight + 20)));
  const cardLeft = Math.round(
    Math.max(8, Math.min(stageWidth - cardWidth - 8, bodyRight - 18))
  );
  // Not, karakterin göğüs/omuz hizasında durur (pankartın üstünde kalır).
  const noteCenterY =
    liveTop + liveHeight * CHARACTER_LIVE_SUBJECT_TOP + charHeight * 0.3;
  const cardTop = Math.round(Math.max(8, noteCenterY - 44));

  function handleOpen() {
    const notice = active;
    if (!notice) return;
    dismissedThisSession.add(notice.id);
    setHasShown(true);
    setItems((prev) => prev.filter((item) => item.id !== notice.id));
    // Kapatma sunucuda da işlensin; başarısız olsa bile bu oturumda gizli kalır.
    void dismissCharacterNotice(notice.id).catch(() => undefined);
    try {
      router.push(notice.targetRoute as Href);
    } catch {
      // rota çözülemezse bildirim yine de kapanmış olur
    }
  }

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 5 }]}>
      <NoticeBubble
        key={active.id}
        notice={active}
        cardLeft={cardLeft}
        cardTop={cardTop}
        cardWidth={cardWidth}
        delay={hasShown ? NEXT_APPEAR_DELAY_MS : FIRST_APPEAR_DELAY_MS}
        onOpen={handleOpen}
      />
    </View>
  );
}
