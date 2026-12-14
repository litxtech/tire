import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useSegments } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

const SEEN_KEY_PREFIX = 'six7.welcomeBonusSeen.';
const DEFAULT_AMOUNT = 60;
const PARTICLE_COLORS = ['#FFD166', '#FF9FBB', '#7CE7FF', '#C4B5FD', '#FFFFFF'];

/**
 * Aynı uygulama oturumunda kök yeniden bağlansa (tema/dil değişimi, Fast
 * Refresh) bile kutlama ikinci kez açılmasın. Kalıcı bayrak yazımı gecikse ya
 * da başarısız olsa da bu küme tekrarı engeller.
 */
const shownInSession = new Set<string>();

const PARTICLES = Array.from({ length: 16 }, (_, index) => {
  const angle = (Math.PI * 2 * index) / 16 - Math.PI / 2;
  const distance = 104 + (index % 4) * 22;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    color: PARTICLE_COLORS[index % PARTICLE_COLORS.length],
    size: 4 + (index % 3) * 3,
  };
});

/**
 * Yeni kayıt olan kullanıcıya sunucuda tanımlanan hoş geldin coin hediyesini
 * tek seferlik, modern bir kutlama katmanıyla gösterir. Hediye sunucu
 * tetikleyicisiyle cüzdana yazılır; bu katman yalnızca görsel bildirimdir.
 */
export function WelcomeBonusCelebration() {
  const { user, onboardingCompleted } = useAuth();
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const segments = useSegments() as string[];
  const inAuthFlow = segments[0] === '(auth)';

  const [visible, setVisible] = useState(false);
  const [amount, setAmount] = useState(DEFAULT_AMOUNT);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [backdrop] = useState(() => new Animated.Value(0));
  const [cardOpacity] = useState(() => new Animated.Value(0));
  const [cardScale] = useState(() => new Animated.Value(0.78));
  const [coinSpin] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));

  const userId = user?.id ?? null;
  // Sunucudaki kullanıcı meta verisi cihazdan bağımsızdır: uygulama silinip
  // yeniden kurulsa da kutlama aynı hesapta ikinci kez gösterilmez.
  const metadataSeen = user?.user_metadata?.welcome_bonus_seen === true;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReducedMotion)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    /*
     * Kart yalnızca profil tamamlama akışı bittikten sonra gösterilir.
     * Önceden onboarding sırasında (bilgiler doldurulurken) açılıyordu;
     * "Cüzdana git" bu ekrandan cüzdana geçemediği için OnboardingGate
     * kullanıcıyı forma geri atıyor, sayfa yenilenmiş gibi görünüyordu.
     * Onboarding tamamlanana kadar hiçbir bayrak yazılmaz; akış ekranına
     * geçildiğinde kutlama bir kez açılır.
     */
    if (!userId || onboardingCompleted !== true || inAuthFlow) return;
    let active = true;

    (async () => {
      try {
        if (shownInSession.has(userId)) return;
        if (metadataSeen) {
          shownInSession.add(userId);
          return;
        }
        const seen = await AsyncStorage.getItem(SEEN_KEY_PREFIX + userId);
        if (!active || seen === '1') {
          if (seen === '1') shownInSession.add(userId);
          return;
        }

        const { data, error } = await supabase
          .from('coin_ledger')
          .select('delta')
          .eq('user_id', userId)
          .eq('entry_type', 'welcome_bonus')
          .limit(1)
          .maybeSingle();

        if (!active || error || !data) return;
        const value = Number(data.delta);
        // Gösterir göstermez işaretlenir: kullanıcı kartı kapatmadan uygulamayı
        // kapatsa ya da ekran yeniden oluşturulsa bile bir daha açılmaz.
        shownInSession.add(userId);
        setAmount(Number.isFinite(value) && value > 0 ? value : DEFAULT_AMOUNT);
        setVisible(true);
        void AsyncStorage.setItem(SEEN_KEY_PREFIX + userId, '1').catch(() => undefined);
        // Hesap düzeyinde de işaretle; yerel bayrak kaybolsa bile bir daha açılmaz.
        void supabase.auth
          .updateUser({ data: { welcome_bonus_seen: true } })
          .catch(() => undefined);
      } catch {
        // Kutlama yardımcı bir katmandır; hesap akışını engellemez.
      }
    })();

    return () => {
      active = false;
    };
  }, [inAuthFlow, metadataSeen, onboardingCompleted, userId]);

  useEffect(() => {
    if (!visible) return;

    if (reducedMotion) {
      backdrop.setValue(1);
      cardOpacity.setValue(1);
      cardScale.setValue(1);
      coinSpin.setValue(1);
      burst.setValue(1);
      return;
    }

    backdrop.setValue(0);
    cardOpacity.setValue(0);
    cardScale.setValue(0.78);
    coinSpin.setValue(0);
    burst.setValue(0);

    Animated.parallel([
      Animated.timing(backdrop, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        damping: 14,
        stiffness: 180,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(coinSpin, {
        toValue: 1,
        duration: 780,
        delay: 120,
        easing: Easing.out(Easing.back(1.6)),
        useNativeDriver: true,
      }),
      Animated.timing(burst, {
        toValue: 1,
        duration: 1100,
        delay: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const ringLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, {
          toValue: 1,
          duration: 1500,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(ring, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0.25,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    ringLoop.start();
    twinkleLoop.start();

    return () => {
      ringLoop.stop();
      twinkleLoop.stop();
    };
  }, [
    backdrop,
    burst,
    cardOpacity,
    cardScale,
    coinSpin,
    reducedMotion,
    ring,
    twinkle,
    visible,
  ]);

  const dismiss = useCallback(() => {
    setVisible(false);
    if (userId) {
      shownInSession.add(userId);
      void AsyncStorage.setItem(SEEN_KEY_PREFIX + userId, '1').catch(() => undefined);
    }
  }, [userId]);

  const openWallet = useCallback(() => {
    dismiss();
    router.push('/wallet');
  }, [dismiss, router]);

  const coinRotate = coinSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['-140deg', '0deg'],
  });
  const ringScale = ring.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1.9],
  });
  const ringOpacity = ring.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0],
  });

  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismiss}
    >
      <Animated.View style={[styles.backdrop, { opacity: backdrop }]}>
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={dismiss}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,209,102,0.16)', 'rgba(4,5,12,0)', 'rgba(124,231,255,0.12)']}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.center} accessibilityViewIsModal>
          <Animated.View
            style={[
              styles.cardWrap,
              { opacity: cardOpacity, transform: [{ scale: cardScale }] },
            ]}
          >
            <LinearGradient
              colors={['#FFE9A8', '#F6C34C', 'rgba(184,122,18,0.55)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardBorder}
            >
              <View style={styles.card}>
                <View style={styles.eyebrowRow}>
                  <Animated.View style={{ opacity: twinkle }}>
                    <Ionicons name="sparkles" size={13} color="#FFD166" />
                  </Animated.View>
                  <AppText variant="caption" color="#E8C777" style={styles.eyebrow}>
                    {t('welcome.bonus.eyebrow')}
                  </AppText>
                </View>

                <View style={styles.coinStage}>
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.ring,
                      { opacity: ringOpacity, transform: [{ scale: ringScale }] },
                    ]}
                  />
                  <Animated.View style={{ transform: [{ rotate: coinRotate }] }}>
                    <LinearGradient
                      colors={['#FFF6D0', '#FFD166', '#D99A1D']}
                      start={{ x: 0.2, y: 0 }}
                      end={{ x: 0.8, y: 1 }}
                      style={styles.coin}
                    >
                      <Ionicons name="disc" size={52} color="#5F3A00" />
                    </LinearGradient>
                  </Animated.View>

                  {!reducedMotion
                    ? PARTICLES.map((particle, index) => (
                        <Animated.View
                          key={index}
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            width: particle.size,
                            height: particle.size,
                            borderRadius: particle.size / 2,
                            backgroundColor: particle.color,
                            opacity: burst.interpolate({
                              inputRange: [0, 0.12, 0.75, 1],
                              outputRange: [0, 1, 0.7, 0],
                            }),
                            transform: [
                              {
                                translateX: burst.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, particle.x],
                                }),
                              },
                              {
                                translateY: burst.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, particle.y],
                                }),
                              },
                              {
                                scale: burst.interpolate({
                                  inputRange: [0, 0.2, 1],
                                  outputRange: [0.4, 1.15, 0.2],
                                }),
                              },
                            ],
                          }}
                        />
                      ))
                    : null}
                </View>

                <View style={styles.amountBlock}>
                  <AppText style={styles.amount}>+{formatNumber(amount)}</AppText>
                  <AppText variant="caption" color="#E8C777" style={styles.amountTag}>
                    {t('welcome.bonus.tag')}
                  </AppText>
                </View>

                <AppText style={styles.title}>{t('welcome.bonus.title')}</AppText>
                <AppText variant="body" color="rgba(255,255,255,0.72)" style={styles.body}>
                  {t('welcome.bonus.body', { count: formatNumber(amount) })}
                </AppText>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.bonus.cta')}
                  onPress={openWallet}
                  style={({ pressed }) => [styles.cta, pressed ? styles.ctaPressed : null]}
                >
                  <LinearGradient
                    colors={['#FFE9A8', '#FFD166', '#F2B53B']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.ctaFill}
                  >
                    <Ionicons name="wallet" size={17} color="#3D2600" />
                    <AppText variant="heading" color="#3D2600" style={styles.ctaLabel}>
                      {t('welcome.bonus.cta')}
                    </AppText>
                  </LinearGradient>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.bonus.later')}
                  hitSlop={8}
                  onPress={dismiss}
                  style={styles.later}
                >
                  <AppText variant="caption" color="rgba(255,255,255,0.55)">
                    {t('welcome.bonus.later')}
                  </AppText>
                </Pressable>
              </View>
            </LinearGradient>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,5,12,0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  center: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
  },
  cardWrap: {
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 18 },
    elevation: 18,
  },
  cardBorder: {
    borderRadius: 30,
    padding: 1.5,
  },
  card: {
    borderRadius: 28.5,
    backgroundColor: '#12101A',
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 20,
    alignItems: 'center',
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    fontWeight: '700',
    letterSpacing: 1.4,
    fontSize: 10,
  },
  coinStage: {
    width: 132,
    height: 132,
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
    borderColor: '#FFD166',
  },
  coin: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBlock: {
    alignItems: 'center',
    gap: 0,
  },
  amount: {
    fontSize: 52,
    lineHeight: 58,
    fontWeight: '800',
    color: '#FFE8A3',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  amountTag: {
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    fontSize: 10,
  },
  title: {
    marginTop: 8,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  body: {
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 4,
    lineHeight: 21,
  },
  cta: {
    marginTop: 20,
    width: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  ctaPressed: {
    opacity: 0.85,
  },
  ctaFill: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
  },
  ctaLabel: {
    fontSize: 15,
  },
  later: {
    marginTop: 12,
    paddingVertical: 4,
  },
});
