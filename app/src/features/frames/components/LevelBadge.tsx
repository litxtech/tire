import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { profileVisuals } from '@/features/profile/profileVisuals';
import type { AvatarFrameStore, LocalizedText, ProfileLevelRef } from '../types';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface LevelVisual {
  gradient: [string, string];
  accent: string;
  icon: IconName;
}

const LEVEL_VISUALS: Record<string, LevelVisual> = {
  bronze: { gradient: ['#33210F', '#5C3A1C'], accent: '#E8A45E', icon: 'medal' },
  silver: { gradient: ['#242931', '#454E5C'], accent: '#D6DEEA', icon: 'shield-half' },
  gold: { gradient: ['#3A2B06', '#6B4F0E'], accent: '#F5C542', icon: 'trophy' },
  platinum: { gradient: ['#1D2833', '#3B4A5B'], accent: '#E8F2FF', icon: 'diamond-outline' },
  diamond: { gradient: ['#0C2A4A', '#16587F'], accent: '#6FD9FF', icon: 'diamond' },
  diamond_elite: { gradient: ['#101E4E', '#2A3F8A'], accent: '#BFD3FF', icon: 'diamond' },
  royal_vip: { gradient: ['#2B1257', '#4A2390'], accent: '#D8B4FE', icon: 'ribbon' },
  legend: { gradient: ['#3A1602', '#5E2B07'], accent: '#FFB347', icon: 'flame' },
  sigo_black: { gradient: ['#08080C', '#22222A'], accent: '#B9B9C6', icon: 'star' },
};

const FALLBACK_VISUAL: LevelVisual = {
  gradient: ['#1C1F27', '#323744'],
  accent: colors.accent,
  icon: 'ribbon-outline',
};

export function levelVisual(code: string | null | undefined): LevelVisual {
  return (code ? LEVEL_VISUALS[code] : null) ?? FALLBACK_VISUAL;
}

/** Seviye/çerçeve adını aktif dile çevirir; sözlükte yoksa İngilizce, sonra Türkçe'ye düşer. */
export function localizedLevelName(text: LocalizedText, language: string): string {
  return text[language] ?? text.en ?? text.tr ?? '';
}

function localized(text: LocalizedText, language: string): string {
  return localizedLevelName(text, language);
}

export function LevelBadge({ level }: { level: ProfileLevelRef }) {
  const { language } = useI18n();
  const visual = levelVisual(level.code);
  const name = localized(level.name, language) || level.code;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: spacing.md,
        paddingVertical: 5,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: visual.accent,
        backgroundColor: colors.surfaceStrong,
      }}
    >
      <Ionicons name={visual.icon} size={13} color={visual.accent} />
      <AppText variant="small" color={visual.accent} style={{ fontWeight: '600' }}>
        {name}
      </AppText>
    </View>
  );
}

/** Seviye merdivenindeki toplam aktif seviye sayısı (bronz → Sigo Black). */
export const LEVEL_LADDER_SIZE = 9;

/**
 * Ziyaret edilen profillerdeki seviye rozeti: pembe gradyan, ince bir yapıda
 * seviye ikonu, adı, sonraki seviye bilgisi ve merdiven konumunu gösterir.
 * Tıklanınca bakılan kullanıcının seviye ayrıntısı açılır (kendi seviyesi değil).
 */
export function ProfileLevelBar({
  level,
  nextLevel,
  isMaxLevel,
  totalCoins,
  onPress,
}: {
  /** Henüz seviyesi olmayan kullanıcılarda null; bar yine de ilerlemeyi gösterir. */
  level: ProfileLevelRef | null;
  nextLevel: ProfileLevelRef | null;
  isMaxLevel: boolean;
  totalCoins?: number;
  onPress?: () => void;
}) {
  const { t, language, locale } = useI18n();
  const visual = levelVisual(level?.code);
  const name = level ? localized(level.name, language) || level.code : t('frames.noLevelYet');
  const nextName = nextLevel ? localized(nextLevel.name, language) || nextLevel.code : null;
  // sort_order 10..90 aralığında; merdivendeki basamak sayısına çevir.
  const reached = level
    ? Math.min(LEVEL_LADDER_SIZE, Math.max(1, Math.round(level.sortOrder / 10)))
    : 0;
  const isTopTier = reached >= LEVEL_LADDER_SIZE;

  const [width, setWidth] = useState(0);
  const [shine] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  // Üç döngü (parlama, pırıltı, hale) yalnızca ekran odaktayken ve uygulama ön
  // plandayken döner; odak dışındayken durur ve süs sıfır konumda bekler.
  const motion = useDecorativeMotion();

  useEffect(() => {
    if (!motion) {
      shine.stopAnimation();
      twinkle.stopAnimation();
      glow.stopAnimation();
      shine.setValue(0);
      twinkle.setValue(0);
      glow.setValue(0);
      return undefined;
    }
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shine, {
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
          toValue: 0.2,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 2300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 2300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    shineLoop.start();
    twinkleLoop.start();
    glowLoop.start();
    return () => {
      shineLoop.stop();
      twinkleLoop.stop();
      glowLoop.stop();
    };
  }, [glow, motion, shine, twinkle]);

  const shineTranslate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-48, width + 26],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 0.8],
  });

  const nextLabel = !level
    ? nextLevel
      ? t('frames.levelProgress', {
          current: formatNumberValue(totalCoins ?? 0, locale),
          next: formatNumberValue(nextLevel.minTotalCoins, locale),
        })
      : t('frames.highestLevel')
    : isMaxLevel || !nextName
      ? t('frames.highestLevel')
      : t('frames.nextLevel', { level: nextName });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${nextLabel}`}
      accessibilityValue={{ min: 0, max: LEVEL_LADDER_SIZE, now: reached }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: 'center',
        maxWidth: '100%',
        opacity: pressed ? 0.88 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -2,
            bottom: -2,
            left: -2,
            right: -2,
            borderRadius: radius.full,
            backgroundColor: '#FF4FA0',
            opacity: glowOpacity,
            shadowColor: '#FF1685',
            shadowOpacity: 0.85,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 0 },
            elevation: 6,
          }}
        />
        <LinearGradient
          colors={['#FF6FB3', '#E6076F']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={{
            minWidth: 188,
            maxWidth: '100%',
            paddingHorizontal: 10,
            paddingVertical: 6,
            gap: 5,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.55)',
            overflow: 'hidden',
          }}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.45, y: 1 }}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
            pointerEvents="none"
          />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
              <LinearGradient
                colors={['rgba(255,255,255,0.96)', '#FFD3E3']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: visual.accent,
                }}
              >
                <Ionicons name={visual.icon} size={14} color="#D6006F" />
              </LinearGradient>
              <Animated.View
                pointerEvents="none"
                style={{ position: 'absolute', top: -2, end: -2, opacity: twinkle }}
              >
                <Ionicons name="sparkles" size={10} color="#FFFFFF" />
              </Animated.View>
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText
                color="#FFFFFF"
                numberOfLines={1}
                style={{ fontSize: 13.5, fontWeight: '800', letterSpacing: 0.2 }}
              >
                {name}
              </AppText>
              <AppText
                color="rgba(255,255,255,0.82)"
                numberOfLines={1}
                style={{ fontSize: 9.5, fontWeight: '600' }}
              >
                {nextLabel}
              </AppText>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 3,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.18)',
              }}
            >
              <MaterialCommunityIcons
                name={isTopTier ? 'crown' : 'star-four-points'}
                size={11}
                color="#FFE08A"
              />
              <AppText
                color="#FFFFFF"
                style={{ fontSize: 10.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}
              >
                {reached}/{LEVEL_LADDER_SIZE}
              </AppText>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            {Array.from({ length: LEVEL_LADDER_SIZE }, (_, index) => {
              const active = index < reached;
              const isCurrent = index === reached - 1;
              return (
                <View
                  key={index}
                  style={{
                    flex: 1,
                    height: isCurrent ? 4 : 3,
                    borderRadius: 2,
                    backgroundColor: active
                      ? isCurrent
                        ? '#FFFFFF'
                        : 'rgba(255,232,242,0.78)'
                      : 'rgba(255,255,255,0.22)',
                    ...(isCurrent
                      ? {
                          shadowColor: '#FFFFFF',
                          shadowOpacity: 0.9,
                          shadowRadius: 4,
                          shadowOffset: { width: 0, height: 0 },
                          elevation: 2,
                        }
                      : null),
                  }}
                />
              );
            })}
          </View>

          {width > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -12,
                bottom: -12,
                width: 22,
                backgroundColor: 'rgba(255,255,255,0.3)',
                transform: [{ rotate: '18deg' }, { translateX: shineTranslate }],
              }}
            />
          ) : null}
        </LinearGradient>
      </View>
    </Pressable>
  );
}

/**
 * Önizleme kartındaki seviye özeti: tam genişlikte sade kart. Seviye ikonu,
 * adı, yüklenen coin / sonraki eşik, ilerleme çubuğu ve merdiven konumunu
 * kırpılmadan gösterir; alttaki satır sonraki seviyeye kalan coin miktarını
 * yazar. Tıklanınca çerçeve/seviye vitrinini açar.
 */
export function ProfileLevelStrip({
  level,
  nextLevel,
  isMaxLevel,
  totalCoins,
  onPress,
}: {
  level: ProfileLevelRef | null;
  nextLevel: ProfileLevelRef | null;
  isMaxLevel: boolean;
  totalCoins?: number;
  onPress?: () => void;
}) {
  const { t, language, locale, isRTL } = useI18n();
  const visual = levelVisual(level?.code ?? nextLevel?.code);
  const name = level ? localized(level.name, language) || level.code : t('frames.noLevelYet');
  const nextName = nextLevel ? localized(nextLevel.name, language) || nextLevel.code : null;
  const reached = level
    ? Math.min(LEVEL_LADDER_SIZE, Math.max(1, Math.round(level.sortOrder / 10)))
    : 0;
  const isTopTier = reached >= LEVEL_LADDER_SIZE;

  const total = Math.max(0, totalCoins ?? 0);
  const base = level?.minTotalCoins ?? 0;
  const target = !isMaxLevel && nextLevel ? nextLevel.minTotalCoins : null;
  const ratio =
    target !== null && target > base ? (total - base) / Math.max(1, target - base) : 1;
  const clamped = Math.min(1, Math.max(0, ratio));
  const remaining = target !== null ? Math.max(0, target - total) : 0;

  const progressLabel = t('frames.levelProgress', {
    current: formatNumberValue(total, locale),
    next: formatNumberValue(target ?? total, locale),
  });
  const hint =
    target !== null && nextName
      ? t('frames.coinsToLevel', {
          coins: formatNumberValue(remaining, locale),
          level: nextName,
        })
      : t('frames.highestLevel');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${hint}`}
      accessibilityValue={{ min: 0, max: LEVEL_LADDER_SIZE, now: reached }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: 'stretch',
        opacity: pressed ? 0.86 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <View
        style={{
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          paddingHorizontal: 11,
          paddingVertical: 9,
          gap: 7,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <LinearGradient
            colors={visual.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.16)',
            }}
          >
            <Ionicons name={visual.icon} size={17} color={visual.accent} />
          </LinearGradient>

          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppText
                style={{
                  fontSize: 8.5,
                  fontWeight: '800',
                  letterSpacing: 0.9,
                  textTransform: 'uppercase',
                  color: colors.muted,
                }}
              >
                {t('frames.level')}
              </AppText>
              <AppText
                numberOfLines={1}
                style={{
                  flexShrink: 1,
                  fontSize: 14,
                  fontWeight: '800',
                  color: colors.text,
                }}
              >
                {name}
              </AppText>
            </View>
            <AppText
              numberOfLines={1}
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                color: colors.textSecondary,
                fontVariant: ['tabular-nums'],
              }}
            >
              {progressLabel}
            </AppText>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              paddingHorizontal: 7,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
            }}
          >
            <MaterialCommunityIcons
              name={isTopTier ? 'crown' : 'star-four-points'}
              size={11}
              color={colors.coin}
            />
            <AppText
              style={{
                fontSize: 10.5,
                fontWeight: '800',
                color: colors.coin,
                fontVariant: ['tabular-nums'],
              }}
            >
              {reached}/{LEVEL_LADDER_SIZE}
            </AppText>
          </View>
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={15}
            color={colors.muted}
          />
        </View>

        <View
          style={{
            height: 6,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceStrong,
            overflow: 'hidden',
          }}
        >
          {clamped > 0 ? (
            <LinearGradient
              colors={[visual.accent, '#F5C542']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{
                height: '100%',
                width: `${Math.max(4, Math.round(clamped * 100))}%`,
                borderRadius: radius.full,
              }}
            />
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="logo-bitcoin" size={10} color={colors.coin} />
          <AppText
            numberOfLines={1}
            style={{ flex: 1, fontSize: 10.5, fontWeight: '600', color: colors.muted }}
          >
            {hint}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

function Progress({ ratio }: { ratio: number }) {  return (
    <View
      style={{
        height: 6,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255,255,255,0.16)',
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          height: 6,
          width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`,
          borderRadius: radius.full,
          backgroundColor: '#F5C542',
        }}
      />
    </View>
  );
}

/** Profildeki seviye kartı: toplam coin yüklemesi ve sıradaki seviye. */
export function ProfileLevelCard({
  store,
  onPress,
  newFrameCount = 0,
}: {
  store: AvatarFrameStore | null;
  onPress: () => void;
  newFrameCount?: number;
}) {
  const { t, language, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  if (!store || store.levels.length === 0) return null;

  const total = store.totalPurchasedCoins;
  const sorted = [...store.levels].sort((a, b) => a.minTotalCoins - b.minTotalCoins);
  const current = [...sorted].reverse().find((level) => total >= level.minTotalCoins) ?? null;
  const next = sorted.find((level) => level.minTotalCoins > total) ?? null;
  const levelAccent = levelVisual(current?.code ?? next?.code).accent;
  const base = current?.minTotalCoins ?? 0;
  const ratio = next ? (total - base) / Math.max(1, next.minTotalCoins - base) : 1;
  const remaining = next ? Math.max(0, next.minTotalCoins - total) : 0;
  const ownedLevelFrames = store.frames.filter(
    (frame) => frame.levelCode !== null && frame.owned
  );

  const formatCoins = (value: number) => formatNumberValue(value, locale);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        marginTop: spacing.md,
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <LinearGradient
        colors={visual.levelGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius.lg - 2,
          borderWidth: 1,
          borderColor: visual.levelBorder,
          paddingHorizontal: 13,
          paddingVertical: 12,
          gap: 9,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: 'absolute', end: 4, top: 4, opacity: 0.4 }}
        >
          <MaterialCommunityIcons name="crown" size={48} color="rgba(255,206,110,0.12)" />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LinearGradient
            colors={['#FFE08A', '#D19A2A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={levelVisual(current?.code ?? next?.code).icon} size={18} color="#5C3A00" />
          </LinearGradient>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText
                color="#F3C46B"
                style={{
                  fontSize: 8.5,
                  fontWeight: '700',
                  letterSpacing: 0.9,
                  textTransform: 'uppercase',
                }}
              >
                {t('frames.level')}
              </AppText>
              <AppText
                color="#FFFFFF"
                numberOfLines={1}
                style={{ flexShrink: 1, fontSize: 15, fontWeight: '800' }}
              >
                {current ? localized(current.name, language) || current.code : t('frames.noLevelYet')}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}
              >
                <Ionicons name="logo-bitcoin" size={11} color={levelAccent} />
                <AppText color="#FFFFFF" style={{ fontSize: 11, fontWeight: '700' }}>
                  {formatCoins(total)}
                </AppText>
                <AppText
                  color="rgba(255,255,255,0.6)"
                  numberOfLines={1}
                  style={{ fontSize: 10.5, flexShrink: 1 }}
                >
                  {t('frames.purchasedShort')}
                </AppText>
              </View>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1 }}
              >
                <Ionicons name="aperture-outline" size={11} color="rgba(255,255,255,0.75)" />
                <AppText color="#FFFFFF" style={{ fontSize: 11, fontWeight: '700' }}>
                  {ownedLevelFrames.length}
                </AppText>
                <AppText
                  color="rgba(255,255,255,0.6)"
                  numberOfLines={1}
                  style={{ fontSize: 10.5, flexShrink: 1 }}
                >
                  {t('frames.earnedShort')}
                </AppText>
              </View>
            </View>
          </View>
          {newFrameCount > 0 ? (
            <View
              accessibilityLabel={t('frames.newReward', { count: newFrameCount })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 3,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: 'rgba(243,196,107,0.75)',
                backgroundColor: 'rgba(255,224,138,0.18)',
              }}
            >
              <Ionicons name="gift" size={11} color="#FFE08A" />
              <AppText color="#FFE08A" style={{ fontSize: 10, fontWeight: '700' }}>
                {newFrameCount}
              </AppText>
            </View>
          ) : null}
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={15}
            color="rgba(255,255,255,0.55)"
          />
        </View>

        <View style={{ gap: 4 }}>
          <Progress ratio={ratio} />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.sm,
            }}
          >
            <AppText color="rgba(255,255,255,0.72)" numberOfLines={1} style={{ fontSize: 10.5 }}>
              {next
                ? t('frames.levelProgress', {
                    current: formatCoins(total),
                    next: formatCoins(next.minTotalCoins),
                  })
                : t('frames.highestLevel')}
            </AppText>
            {next ? (
              <AppText
                color="#F3C46B"
                numberOfLines={1}
                style={{ flexShrink: 1, textAlign: isRTL ? 'left' : 'right', fontSize: 10.5 }}
              >
                {t('frames.coinsToLevel', {
                  coins: formatCoins(remaining),
                  level: localized(next.name, language) || next.code,
                })}
              </AppText>
            ) : null}
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}
