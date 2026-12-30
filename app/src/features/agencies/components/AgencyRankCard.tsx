import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { compactCount } from '@/features/agencies/format';
import type { AgencyRankRow } from '@/features/agencies/types';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { useI18n } from '@/i18n';

interface AgencyRankCardProps {
  row: AgencyRankRow;
  onPress: () => void;
}

const MEDALS: Record<number, { colors: [string, string]; ink: string }> = {
  1: { colors: ['#FFE7A3', '#E0A93C'], ink: '#4A2C00' },
  2: { colors: ['#EEF1F5', '#B3BBC6'], ink: '#2A313B' },
  3: { colors: ['#F6D3B3', '#C98655'], ink: '#4A2410' },
};

/**
 * Ajans sıralaması kartı: sıra madalyası, logo, sahip, tüm zamanların
 * dakika/coin toplamı, sağlanan şart sayısı ve ağ metrikleri. Yalnızca brüt
 * metrikler gösterilir; net kazanç, komisyon veya bakiye asla dönmez.
 */
export const AgencyRankCard = memo(function AgencyRankCard({ row, onPress }: AgencyRankCardProps) {
  const { t, language } = useI18n();
  const country = getCountry(row.countryCode);
  const title = row.name?.trim() || (row.username ? `@${row.username}` : row.slug);
  const verified = row.verificationStatus === 'verified';
  const ownerLabel = row.ownerName?.trim() || (row.ownerUsername ? `@${row.ownerUsername}` : null);
  const allConditions = row.conditionsTotal > 0 && row.conditionsMet >= row.conditionsTotal;
  const medal = row.rank >= 1 && row.rank <= 3 ? MEDALS[row.rank] : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.9, transform: [{ scale: 0.995 }] } : null]}
    >
      <View style={styles.topRow}>
        {medal ? (
          <LinearGradient
            colors={medal.colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.rankBadge}
          >
            <AppText variant="caption" numberOfLines={1} style={[styles.rank, { color: medal.ink }]}>
              {row.rank}
            </AppText>
          </LinearGradient>
        ) : (
          <View style={[styles.rankBadge, styles.rankBadgePlain]}>
            <AppText variant="caption" numberOfLines={1} style={styles.rankPlain}>
              {row.rank}
            </AppText>
          </View>
        )}

        {row.logoUrl ? (
          <Image
            source={{ uri: row.logoUrl }}
            style={styles.logo}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
        ) : (
          <View style={[styles.logo, styles.logoFallback]}>
            <Ionicons name="business-outline" size={21} color={colors.muted} />
          </View>
        )}

        <View style={styles.body}>
          <View style={styles.nameRow}>
            <AppText variant="body" numberOfLines={1} style={styles.name}>
              {title}
            </AppText>
            {verified ? <VerifiedBadge size={14} /> : null}
          </View>

          {ownerLabel ? (
            <View style={styles.ownerRow}>
              <Ionicons name="person-outline" size={11} color={colors.muted} />
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={styles.ownerText}>
                {`${t('discover.agencies.owner')} · ${ownerLabel}`}
              </AppText>
              {row.ownerIsOnline ? <PulseDot size={5} color={colors.success} /> : null}
            </View>
          ) : null}

          <View style={styles.metaRow}>
            {country ? (
              <AppText variant="small" style={styles.flag}>
                {flagEmoji(country.code)}
              </AppText>
            ) : null}
            <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.metaText}>
              {country ? countryName(country, language) : ''}
              {country && row.username ? ' · ' : ''}
              {row.username ? `@${row.username}` : country ? '' : '—'}
            </AppText>
          </View>
        </View>

        <View style={styles.sideCol}>
          {row.conditionsTotal > 0 ? (
            <View style={[styles.conditionPill, allConditions ? styles.conditionPillDone : null]}>
              <Ionicons
                name="trophy-outline"
                size={11}
                color={allConditions ? colors.success : colors.textSecondary}
              />
              <AppText
                variant="small"
                style={[styles.conditionText, allConditions ? { color: colors.success } : null]}
              >
                {`${row.conditionsMet}/${row.conditionsTotal}`}
              </AppText>
            </View>
          ) : null}
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </View>
      </View>

      <View style={styles.statsRow}>
        <StatTile
          icon="flash-outline"
          value={String(row.powerScore ?? 0)}
          label={t('discover.agencies.power')}
          tone="power"
        />
        <StatTile
          icon="time-outline"
          value={compactCount(row.minutesAll)}
          label={t('agencyJoin.minutes')}
          tone="accent"
        />
        <StatTile
          icon="logo-bitcoin"
          value={compactCount(row.coinsAll)}
          label={t('agencyJoin.coins')}
          tone="coin"
        />
      </View>

      <View style={styles.metricsRow}>
        <Metric
          icon="people-outline"
          label={`${row.activeCreators} ${t('discover.agencies.creators')}`}
        />
        {row.onlineCreators > 0 ? (
          <Metric
            icon="radio-outline"
            label={`${row.onlineCreators} ${t('agencyJoin.online')}`}
            live
          />
        ) : null}
        <Metric
          icon="briefcase-outline"
          label={`${row.teamSize} ${t('discover.agencies.team')}`}
        />
      </View>
    </Pressable>
  );
});

type TileTone = 'accent' | 'coin' | 'power';

function tileInk(tone: TileTone): { fg: string; bg: string } {
  if (tone === 'power') return { fg: colors.warning, bg: colors.warningSoft };
  return tone === 'accent'
    ? { fg: colors.accent, bg: colors.accentSoft }
    : { fg: colors.coin, bg: colors.coinSoft };
}

function StatTile({
  icon,
  value,
  label,
  tone,
}: {
  icon: 'flash-outline' | 'time-outline' | 'logo-bitcoin';
  value: string;
  label: string;
  tone: TileTone;
}) {
  const ink = tileInk(tone);
  return (
    <View style={[styles.statTile, { backgroundColor: ink.bg }]}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={14} color={ink.fg} />
      </View>
      <View style={styles.statTexts}>
        <AppText numberOfLines={1} style={[styles.statValue, { color: ink.fg }]}>
          {value}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={styles.statLabel}>
          {label}
        </AppText>
      </View>
    </View>
  );
}

function Metric({
  icon,
  label,
  live = false,
}: {
  icon: 'people-outline' | 'radio-outline' | 'briefcase-outline';
  label: string;
  live?: boolean;
}) {
  return (
    <View style={[styles.metric, live ? styles.metricLive : null]}>
      <Ionicons name={icon} size={11} color={live ? colors.success : colors.muted} />
      <AppText
        variant="small"
        color={live ? colors.success : colors.textSecondary}
        numberOfLines={1}
        style={styles.metricText}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    rankBadge: {
      width: 30,
      height: 30,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankBadgePlain: {
      backgroundColor: colors.surfaceStrong,
    },
    rank: {
      fontSize: 13.5,
      lineHeight: 17,
      fontWeight: '800',
    },
    rankPlain: {
      fontSize: 13,
      lineHeight: 17,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    logo: {
      width: 52,
      height: 52,
      borderRadius: 16,
      backgroundColor: colors.surfaceStrong,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    logoFallback: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      flexShrink: 1,
      gap: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    name: {
      flexShrink: 1,
      fontWeight: '800',
      fontSize: 15,
    },
    ownerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    ownerText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 15,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    flag: {
      fontSize: 11,
      lineHeight: 14,
    },
    metaText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 15,
    },
    sideCol: {
      alignItems: 'center',
      gap: 6,
    },
    conditionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 3.5,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
    },
    conditionPillDone: {
      backgroundColor: colors.successSoft,
    },
    conditionText: {
      fontSize: 10.5,
      lineHeight: 14,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statTile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: radius.md,
    },
    statIcon: {
      width: 26,
      height: 26,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.35)',
    },
    statTexts: {
      flex: 1,
      minWidth: 0,
    },
    statValue: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    statLabel: {
      fontSize: 10.5,
      lineHeight: 13.5,
      fontWeight: '600',
    },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    metric: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
    },
    metricLive: {
      backgroundColor: colors.successSoft,
    },
    metricText: {
      fontSize: 10.5,
      lineHeight: 14,
      fontWeight: '600',
    },
  })
);
