import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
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
 * Ziyaret edilen profillerdeki kompakt seviye barı: seviye ikonu + adı ve
 * seviye merdivenindeki konumu gösteren ince bir ilerleme çubuğu.
 */
export function ProfileLevelBar({
  level,
  nextLevel,
  isMaxLevel,
}: {
  level: ProfileLevelRef;
  nextLevel: ProfileLevelRef | null;
  isMaxLevel: boolean;
}) {
  const { t, language } = useI18n();
  const visual = levelVisual(level.code);
  const name = localized(level.name, language) || level.code;
  const nextName = nextLevel ? localized(nextLevel.name, language) || nextLevel.code : null;
  // sort_order 10..90 aralığında; merdivendeki basamak sayısına çevir.
  const reached = Math.min(LEVEL_LADDER_SIZE, Math.max(1, Math.round(level.sortOrder / 10)));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={
        isMaxLevel || !nextName
          ? `${name}, ${t('frames.highestLevel')}`
          : `${name}, ${t('frames.nextLevel', { level: nextName })}`
      }
      accessibilityValue={{ min: 0, max: LEVEL_LADDER_SIZE, now: reached }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <Ionicons name={visual.icon} size={12} color={visual.accent} />
      <AppText variant="small" style={{ fontSize: 11.5, fontWeight: '700' }}>
        {name}
      </AppText>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {Array.from({ length: LEVEL_LADDER_SIZE }, (_, index) => (
          <View
            key={index}
            style={{
              width: 5,
              height: 4,
              borderRadius: 2,
              backgroundColor: index < reached ? visual.accent : 'rgba(148,163,184,0.32)',
            }}
          />
        ))}
      </View>
    </View>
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
}: {
  store: AvatarFrameStore | null;
  onPress: () => void;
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
      style={({ pressed }) => ({ marginTop: spacing.md, opacity: pressed ? 0.88 : 1 })}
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
          style={{ position: 'absolute', right: 2, top: 10, opacity: 0.5 }}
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
