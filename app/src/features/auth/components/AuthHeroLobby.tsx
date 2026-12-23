import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type PropsWithChildren } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { AccountNoticeBanner } from '@/features/account/components/AccountNoticeBanner';
import { useI18n } from '@/i18n';
import { fetchPublicMemberCount } from '../api';
import { LegalLinks } from './LegalLinks';

type LobbyFeature = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
};

interface AuthHeroLobbyProps extends PropsWithChildren {
  showBack?: boolean;
  onBack?: () => void;
  showLegalNote?: boolean;
  /** Farklı giriş akışları için arka plan görseli. */
  image?: ImageSourcePropType;
  /** Hero başlığı (varsayılan: lobi başlığı). */
  headline?: string;
  /** Öne çıkan 3 özellik satırı. */
  features?: LobbyFeature[];
  /** Üye sayacı yerine sabit rozet metni gösterir. */
  badgeLabel?: string;
  badgeIcon?: keyof typeof Ionicons.glyphMap;
  /** Toplam üye rozetini göster (varsayılan true). */
  showMembers?: boolean;
  /** Avatar kümesini göster (varsayılan true). */
  showFaces?: boolean;
}

const HERO_IMAGE = require('../../../../assets/images/auth-hero.jpg');
const SIGO_LOGO = require('../../../../assets/images/sigo-logo.png');
const FACES = [
  require('../../../../assets/images/auth-face-zeynep.jpg'),
  require('../../../../assets/images/auth-face-emre.jpg'),
  require('../../../../assets/images/auth-face-mina.jpg'),
];
const glassButton = {
  width: 40,
  height: 40,
  borderRadius: radius.full,
  backgroundColor: 'rgba(255,255,255,0.08)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.16)',
  alignItems: 'center',
  justifyContent: 'center',
} as const;

function BackdropGlow() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={['rgba(91,91,214,0.5)', 'rgba(91,91,214,0)']}
        start={{ x: 0.2, y: 0.1 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', width: 460, height: 460, borderRadius: 230, top: -180, left: -160 }}
      />
      <LinearGradient
        colors={['rgba(217,70,239,0.32)', 'rgba(217,70,239,0)']}
        start={{ x: 0.8, y: 0.1 }}
        end={{ x: 0, y: 1 }}
        style={{ position: 'absolute', width: 360, height: 360, borderRadius: 180, top: 200, right: -160 }}
      />
      <LinearGradient
        colors={['rgba(34,211,238,0.22)', 'rgba(34,211,238,0)']}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', width: 320, height: 320, borderRadius: 160, bottom: -120, left: -100 }}
      />
    </View>
  );
}

export function AuthHeroLobby({
  showBack = false,
  onBack,
  showLegalNote = true,
  image,
  headline,
  features,
  badgeLabel,
  badgeIcon = 'people',
  showMembers = true,
  showFaces = true,
  children,
}: AuthHeroLobbyProps) {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const heroImage = image ?? HERO_IMAGE;
  const heroHeadline = headline ?? t('auth.lobby.headline');
  // Uygulama yalnızca görüntülü görüşme gibi konumlanmasın: keşif, mesajlaşma
  // ve paylaşım öne çıkar; görüntülü görüşme bunlardan yalnızca biri.
  const heroFeatures: LobbyFeature[] = features ?? [
    { icon: 'compass', label: t('auth.lobby.featureMeet') },
    { icon: 'chatbubbles', label: t('auth.lobby.featureChat') },
    { icon: 'videocam', label: t('auth.lobby.featureCall') },
  ];

  // Toplam üye sayısı giriş öncesi anonim olarak okunur; hata sayacı gizler.
  useEffect(() => {
    if (!showMembers) return;
    let active = true;
    fetchPublicMemberCount()
      .then((count) => active && setMemberCount(count))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showMembers]);

  const handleBack =
    onBack ??
    (() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    });

  return (
    <View style={{ flex: 1, backgroundColor: '#05060C' }}>
      <StatusBar style="light" />
      <LinearGradient
        colors={['#0B0E1D', '#080A14', '#04050B']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <BackdropGlow />

      <View pointerEvents="none" style={styles.heroMedia}>
        <Image source={heroImage} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
        <LinearGradient
          colors={['rgba(8,10,20,0.72)', 'rgba(8,10,20,0.08)', 'rgba(8,10,20,0)']}
          locations={[0, 0.28, 0.5]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(8,10,20,0.92)', 'rgba(8,10,20,0.35)', 'rgba(8,10,20,0)']}
          locations={[0, 0.45, 0.82]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(8,10,20,0)', 'rgba(8,10,20,0.4)', 'rgba(8,10,20,0.8)']}
          locations={[0, 0.55, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.content}>
              <View style={styles.topBar}>
                <View style={{ width: 42, alignItems: 'flex-start' }}>
                  {showBack ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.back')}
                      hitSlop={10}
                      onPress={handleBack}
                      style={({ pressed }) => [glassButton, pressed ? { opacity: 0.7 } : null]}
                    >
                      <Ionicons
                        name={isRTL ? 'chevron-forward' : 'chevron-back'}
                        size={21}
                        color={colors.lobbyText}
                      />
                    </Pressable>
                  ) : null}
                </View>

                <Image
                  source={SIGO_LOGO}
                  style={{ width: 56, height: 44 }}
                  contentFit="contain"
                />

                <View style={{ width: 42, alignItems: 'flex-end' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('localization.languageTitle')}
                    hitSlop={10}
                    onPress={() => router.push('/settings/language')}
                    style={({ pressed }) => [glassButton, pressed ? { opacity: 0.7 } : null]}
                  >
                    <Ionicons name="language" size={20} color={colors.lobbyText} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.heroCopy}>
                {showMembers ? (
                  <MemberBadge label={t('auth.lobby.members')} count={memberCount} />
                ) : badgeLabel ? (
                  <MemberBadge label={badgeLabel} icon={badgeIcon} />
                ) : null}

                <AppText style={styles.headline}>{heroHeadline}</AppText>
                <LinearGradient
                  colors={['#38BDF8', '#22D3EE', '#A855F7']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.brush}
                />

                <View style={{ gap: 10, marginTop: 8 }}>
                  {heroFeatures.map((feature) => (
                    <Feature key={feature.label} icon={feature.icon} label={feature.label} />
                  ))}
                </View>

                {showFaces ? (
                  <View style={styles.faces}>
                    {FACES.map((source, index) => (
                      <Image
                        key={index}
                        source={source}
                        style={[styles.face, index > 0 ? { marginLeft: -11 } : null]}
                        contentFit="cover"
                      />
                    ))}
                    <View style={[styles.face, styles.faceMore]}>
                      <Ionicons name="add" size={17} color="#FFFFFF" />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.cardWrap}>
              <LinearGradient
                colors={['rgba(35,32,76,0.68)', 'rgba(13,14,32,0.88)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.6, y: 1 }}
                style={styles.card}
              >
                <View style={{ gap: 12 }}>
                  {/* Ban / askı / kapatma / silme bildirimi: cihazda saklanır, lobiye dönünce görünür. */}
                  <AccountNoticeBanner />
                  {children}
                </View>
              </LinearGradient>
            </View>

            {showLegalNote ? (
              <View style={styles.legalBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={14}
                    color={colors.lobbyTextMuted}
                  />
                  <AppText variant="small" color={colors.lobbyTextMuted}>
                    {t('auth.lobby.adultsOnly')}
                  </AppText>
                </View>
                <LegalLinks tone="dark" align="center" />
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function Feature({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Ionicons name={icon} size={18} color="#FFFFFF" />
      <AppText color={colors.lobbyText} style={{ fontSize: 15, fontWeight: '600' }}>
        {label}
      </AppText>
    </View>
  );
}

/** Lobi rozeti: gradyan ikon yuvası + etiket (+ canlı üye sayacı). */
function MemberBadge({
  icon = 'people',
  label,
  count,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  count?: number | null;
}) {
  const { formatNumber } = useI18n();
  const [pulse] = useState(() => new Animated.Value(0));
  const [reveal] = useState(() => new Animated.Value(0));
  const showCount = count !== undefined;

  // Yükleme iskeleti ve canlı nokta için tek döngü; hangisi görünürse onu besler.
  useEffect(() => {
    if (!showCount) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, showCount]);

  // Sayaç yüklenince hafif kayma + belirme ile gelir.
  useEffect(() => {
    if (count === null || count === undefined) return;
    reveal.setValue(0);
    Animated.timing(reveal, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [count, reveal]);

  return (
    <View style={styles.memberBadge}>
      <LinearGradient
        colors={['rgba(56,189,248,0.95)', 'rgba(34,211,238,0.9)', 'rgba(168,85,247,0.95)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.memberIcon}
      >
        <Ionicons name={icon} size={13} color="#FFFFFF" />
      </LinearGradient>
      <AppText
        color="rgba(255,255,255,0.78)"
        style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' }}
      >
        {label}
      </AppText>
      {showCount ? (
        count === null ? (
          <Animated.View
            style={[styles.memberSkeleton, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.75] }) }]}
          />
        ) : (
          <Animated.View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              opacity: reveal,
              transform: [
                { translateX: reveal.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
              ],
            }}
          >
            <Animated.View
              style={[styles.memberLiveDot, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]}
            />
            <AppText color={colors.lobbyText} style={{ fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
              {formatNumber(count)}
            </AppText>
          </Animated.View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heroMedia: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: spacing.lg,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginTop: 4,
  },
  heroCopy: {
    marginTop: spacing.md,
    maxWidth: 310,
    gap: 6,
  },
  memberBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  memberIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ADE80',
  },
  memberSkeleton: {
    width: 52,
    height: 13,
    borderRadius: 7,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  headline: {
    marginTop: spacing.sm,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.9,
    color: colors.lobbyText,
    textShadowColor: 'rgba(2,6,23,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
  },
  brush: {
    width: 118,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
    marginLeft: 3,
    transform: [{ rotate: '-2.5deg' }],
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  face: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#080A14',
    backgroundColor: '#141829',
  },
  faceMore: {
    marginLeft: -11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  cardWrap: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: 6,
  },
  card: {
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    padding: 16,
  },
  legalBox: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    marginTop: spacing.sm + 2,
    alignItems: 'center',
    gap: 6,
  },
});
