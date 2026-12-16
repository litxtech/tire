import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { useTheme } from '@/features/theme/ThemeProvider';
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

function localized(text: LocalizedText, language: string): string {
  return text[language] ?? text.en ?? text.tr ?? '';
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
const LEVEL_LADDER_SIZE = 9;

/**
 * Ziyaret edilen profillerdeki seviye rozeti: pembe gradyan, ince bir yapıda
 * seviye ikonu, adı, sonraki seviye bilgisi ve merdiven konumunu gösterir.
 * Tıklanınca çerçeve/seviye vitrinine gider.
 */
export function ProfileLevelBar({
  level,
  nextLevel,
  isMaxLevel,
  onPress,
}: {
  level: ProfileLevelRef;
  nextLevel: ProfileLevelRef | null;
  isMaxLevel: boolean;
  onPress?: () => void;
}) {
  const { t, language } = useI18n();
  const visual = levelVisual(level.code);
  const name = localized(level.name, language) || level.code;
  const nextName = nextLevel ? localized(nextLevel.name, language) || nextLevel.code : null;
  // sort_order 10..90 aralığında; merdivendeki basamak sayısına çevir.
  const reached = Math.min(LEVEL_LADDER_SIZE, Math.max(1, Math.round(level.sortOrder / 10)));
  const isTopTier = reached >= LEVEL_LADDER_SIZE;

  const [width, setWidth] = useState(0);
  const [shine] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));

  useEffect(() => {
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
  }, [glow, shine, twinkle]);

  const shineTranslate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-48, width + 26],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 0.8],
  });

  const nextLabel = isMaxLevel || !nextName
    ? t('frames.highestLevel')
    : t('frames.nextLevel', { level: nextName });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isMaxLevel || !nextName
          ? `${name}, ${t('frames.highestLevel')}`
          : `${name}, ${t('frames.nextLevel', { level: nextName })}`
      }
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

function Progress({ ratio }: { ratio: number }) {
  return (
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
      style={({ pressed }) => ({ marginTop: spacing.lg, opacity: pressed ? 0.88 : 1 })}
    >
      <LinearGradient
        colors={visual.levelGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: visual.levelBorder,
          padding: spacing.md,
          gap: spacing.sm,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: 'absolute', end: 2, top: 10, opacity: 0.5 }}
        >
          <MaterialCommunityIcons name="crown" size={72} color="rgba(255,206,110,0.16)" />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <LinearGradient
            colors={['#FFE08A', '#D19A2A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={levelVisual(current?.code ?? next?.code).icon} size={20} color="#5C3A00" />
          </LinearGradient>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText
              color="#F3C46B"
              style={{
                fontSize: 10,
                fontWeight: '700',
                letterSpacing: 1.4,
                textTransform: 'uppercase',
              }}
            >
              {t('frames.level')}
            </AppText>
            <AppText color="#FFFFFF" numberOfLines={1} style={{ fontSize: 19, fontWeight: '800' }}>
              {current ? localized(current.name, language) || current.code : t('frames.noLevelYet')}
            </AppText>
          </View>
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={18}
            color="rgba(255,255,255,0.55)"
          />
        </View>

        {newFrameCount > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              alignSelf: 'flex-start',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: 'rgba(243,196,107,0.75)',
              backgroundColor: 'rgba(255,224,138,0.18)',
            }}
          >
            <Ionicons name="gift" size={13} color="#FFE08A" />
            <AppText color="#FFE08A" style={{ fontSize: 11.5, fontWeight: '700' }}>
              {t('frames.newReward', { count: newFrameCount })}
            </AppText>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="logo-bitcoin" size={14} color={levelAccent} />
            <AppText color="#FFFFFF" style={{ fontSize: 13, fontWeight: '700' }}>
              {formatCoins(total)}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.62)">
              {t('frames.purchasedShort')}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="aperture-outline" size={14} color="rgba(255,255,255,0.75)" />
            <AppText color="#FFFFFF" style={{ fontSize: 13, fontWeight: '700' }}>
              {ownedLevelFrames.length}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.62)">
              {t('frames.earnedShort')}
            </AppText>
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Progress ratio={ratio} />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.sm,
            }}
          >
            <AppText variant="small" color="rgba(255,255,255,0.74)">
              {next
                ? t('frames.levelProgress', {
                    current: formatCoins(total),
                    next: formatCoins(next.minTotalCoins),
                  })
                : t('frames.highestLevel')}
            </AppText>
            {next ? (
              <AppText
                variant="small"
                color="#F3C46B"
                numberOfLines={1}
                style={{ flexShrink: 1, textAlign: isRTL ? 'left' : 'right' }}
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
