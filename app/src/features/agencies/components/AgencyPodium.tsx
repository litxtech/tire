import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useDirection } from '@/features/agency/dir';
import { compactCount } from '@/features/agencies/format';
import type { AgencyRankRow, AgencySort } from '@/features/agencies/types';
import { useI18n } from '@/i18n';

const MEDALS: Record<1 | 2 | 3, { colors: [string, string]; ink: string; glow: string }> = {
  1: { colors: ['#FFE7A3', '#E0A93C'], ink: '#4A2C00', glow: 'rgba(255,199,73,0.22)' },
  2: { colors: ['#E8EBEF', '#A9B1BC'], ink: '#2A313B', glow: 'rgba(160,170,184,0.18)' },
  3: { colors: ['#F3CBA8', '#C07A45'], ink: '#4A2410', glow: 'rgba(205,140,80,0.18)' },
};

const SORT_ICON: Record<AgencySort, 'flash-outline' | 'time-outline' | 'logo-bitcoin'> = {
  score: 'flash-outline',
  minutes: 'time-outline',
  coins: 'logo-bitcoin',
};

/**
 * Liderlik tablosunun ilk üç ajansı: 2. sol, 1. orta ve yüksek, 3. sağ.
 * Kartın altındaki ölçü seçili sıralamaya göre değişir (şart sayısı, dakika,
 * coin). Dokunuş ajansın vitrin sayfasını açar.
 */
export const AgencyPodium = memo(function AgencyPodium({
  rows,
  sort,
  onOpen,
}: {
  rows: AgencyRankRow[];
  sort: AgencySort;
  onOpen: (row: AgencyRankRow) => void;
}) {
  const top = rows
    .filter((row) => row.rank >= 1 && row.rank <= 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3);
  if (top.length === 0) return null;
  const order = [top[1], top[0], top[2]].filter((row): row is AgencyRankRow => Boolean(row));
  return (
    <View style={styles.row}>
      {order.map((row) => (
        <PodiumCard key={row.agencyId} row={row} sort={sort} onPress={() => onOpen(row)} />
      ))}
    </View>
  );
});

function PodiumCard({
  row,
  sort,
  onPress,
}: {
  row: AgencyRankRow;
  sort: AgencySort;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const dir = useDirection();
  const place = row.rank === 1 || row.rank === 2 || row.rank === 3 ? row.rank : 3;
  const medal = MEDALS[place];
  const first = place === 1;
  const title = row.name?.trim() || (row.username ? `@${row.username}` : row.slug);
  const verified = row.verificationStatus === 'verified';
  const stat =
    sort === 'minutes'
      ? `${compactCount(row.minutesAll)} ${t('agencyJoin.minutes')}`
      : sort === 'coins'
        ? `${compactCount(row.coinsAll)} ${t('agencyJoin.coins')}`
        : `${row.powerScore ?? 0} ${t('discover.agencies.powerShort')}`;
  const statColor = sort === 'coins' ? colors.coin : sort === 'score' ? colors.warning : colors.accent;
  const statBg = sort === 'coins' ? colors.coinSoft : sort === 'score' ? colors.warningSoft : colors.accentSoft;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.rank}. ${title}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        first ? styles.cardFirst : null,
        pressed ? { transform: [{ scale: 0.97 }] } : null,
      ]}
    >
      <LinearGradient
        colors={[medal.glow, 'rgba(0,0,0,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.85 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.ringWrap}>
        <LinearGradient
          colors={medal.colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.ring, first ? styles.ringFirst : null]}
        >
          {row.logoUrl ? (
            <Image
              source={{ uri: row.logoUrl }}
              style={[styles.logo, first ? styles.logoFirst : null]}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <View style={[styles.logo, styles.logoFallback, first ? styles.logoFirst : null]}>
              <Ionicons name="business-outline" size={18} color={colors.muted} />
            </View>
          )}
        </LinearGradient>
        <LinearGradient
          colors={medal.colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.medal, dir.end(-6)]}
        >
          <AppText variant="small" style={[styles.medalText, { color: medal.ink }]}>
            {row.rank}
          </AppText>
        </LinearGradient>
      </View>

      <View style={styles.nameRow}>
        <AppText variant="caption" numberOfLines={1} style={[styles.name, first ? styles.nameFirst : null]}>
          {title}
        </AppText>
        {verified ? <VerifiedBadge size={12} /> : null}
      </View>

      <View style={[styles.statPill, { backgroundColor: statBg }]}>
        <Ionicons name={SORT_ICON[sort]} size={10} color={statColor} />
        <AppText variant="small" color={statColor} numberOfLines={1} style={styles.stat}>
          {stat}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    card: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    cardFirst: {
      paddingTop: spacing.xl,
      paddingBottom: spacing.lg,
      borderColor: colors.coin,
      backgroundColor: colors.coinSoft,
    },
    ringWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    ring: {
      padding: 2.5,
      borderRadius: radius.md + 4,
    },
    ringFirst: {
      padding: 3,
      borderRadius: radius.lg + 3,
    },
    logo: {
      width: 44,
      height: 44,
      borderRadius: radius.md + 1,
      backgroundColor: colors.surfaceStrong,
    },
    logoFirst: {
      width: 56,
      height: 56,
      borderRadius: radius.md + 3,
    },
    logoFallback: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    medal: {
      position: 'absolute',
      bottom: -8,
      minWidth: 24,
      height: 19,
      paddingHorizontal: 5,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.background,
    },
    medalText: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '800',
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      marginTop: 4,
      maxWidth: '100%',
      paddingHorizontal: 2,
    },
    name: {
      flexShrink: 1,
      fontWeight: '800',
      fontSize: 12,
      lineHeight: 16,
    },
    nameFirst: {
      fontSize: 13,
      lineHeight: 17,
    },
    statPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: radius.full,
      maxWidth: '100%',
    },
    stat: {
      fontWeight: '800',
      fontSize: 10.5,
      lineHeight: 14,
      flexShrink: 1,
    },
  })
);
