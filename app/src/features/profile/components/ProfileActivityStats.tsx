import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchMyActivityStats } from '@/features/stats/activityStats';
import type { ActivityStats } from '@/features/stats/types';
import { useTheme } from '@/features/theme/ThemeProvider';

/** Kartın üç metriği için ayrı vurgu rengi: arama, hikâye, canlı. */
const METRIC_COLORS = {
  calls: { light: '#6D5CFF', dark: '#8B7CFF' },
  stories: { light: '#E8478B', dark: '#FF6BA1' },
  live: { light: '#0FA97A', dark: '#34D1A3' },
} as const;

/**
 * Dakikayı konuşma diline çevirir: 90 -> "1 sa 30 dk". Yerel sayılar
 * kullanılır, böylece Arapça/Rusça aygıtlarda rakamlar şaşmaz.
 */
function durationLabel(
  minutes: number,
  locale: string,
  t: (key: TranslationKey, options?: Record<string, string | number>) => string
): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const h = formatNumberValue(hours, locale, { useGrouping: false });
  const m = formatNumberValue(rest, locale, { useGrouping: false });
  if (hours > 0 && rest > 0) return t('profile.activity.hoursMinutes', { hours: h, minutes: m });
  if (hours > 0) return t('profile.activity.hoursOnly', { hours: h });
  return t('profile.activity.minutesOnly', { minutes: m });
}

function StatTile({
  icon,
  accent,
  value,
  unit,
  caption,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  value: string;
  unit: string;
  caption: string;
}) {
  return (
    <View
      style={[
        styles.statTile,
        { backgroundColor: `${accent}14`, borderColor: `${accent}2E` },
      ]}
    >
      <View style={[styles.statIcon, { backgroundColor: `${accent}24` }]}>
        <Ionicons name={icon} size={15} color={accent} />
      </View>
      <AppText numberOfLines={1} style={styles.statValue}>
        {value}
      </AppText>
      <AppText numberOfLines={1} color={colors.textSecondary} style={styles.statUnit}>
        {unit}
      </AppText>
      <AppText numberOfLines={1} color={colors.muted} style={styles.statCaption}>
        {caption}
      </AppText>
    </View>
  );
}

function AllTimeChip({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: dark ? 'rgba(255,255,255,0.07)' : colors.surface },
      ]}
    >
      <Ionicons name={icon} size={12} color={colors.textSecondary} />
      <AppText numberOfLines={1} color={colors.textSecondary} style={styles.chipText}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Profilin "Hareketlerim" alanı: kişinin kendi görüşme dakikası, paylaştığı
 * hikâyeler ve canlı yayın süreleri. Rakamlar sunucuda tek fonksiyonda
 * hesaplanır; ajansın başvuru/analiz ekranında gördüğü sayıyla aynıdır.
 *
 * Bölüm profilin zorunlu parçası değildir: yüklenemezse hiçbir şey çizmez ve
 * akışı engellemez.
 */
export function ProfileActivityStats() {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const enabled = useFeature('profile.activity_stats');
  const [stats, setStats] = useState<ActivityStats | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      let active = true;
      fetchMyActivityStats()
        .then((next) => {
          if (active) setStats(next);
        })
        .catch(() => {
          // İstatistik profilin geri kalanını durdurmaz.
        });
      return () => {
        active = false;
      };
    }, [enabled])
  );

  if (!enabled || !stats) return null;

  const number = (value: number) => formatNumberValue(value, locale);
  const accentOf = (key: keyof typeof METRIC_COLORS) =>
    dark ? METRIC_COLORS[key].dark : METRIC_COLORS[key].light;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: dark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
          borderColor: dark ? 'rgba(255,255,255,0.12)' : colors.border,
          shadowColor: dark ? '#000000' : '#1B1F3B',
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.medallion}>
          <LinearGradient
            colors={['#8B7CFF', '#5B5BD6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="pulse" size={16} color="#FFFFFF" />
        </View>
        <AppText style={styles.title} numberOfLines={1}>
          {t('profile.activity.title')}
        </AppText>
        <View style={styles.spacer} />
        <View
          style={[
            styles.windowPill,
            { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : colors.surface },
          ]}
        >
          <Ionicons name="time-outline" size={12} color={colors.muted} />
          <AppText variant="caption" color={colors.muted} style={styles.windowText}>
            {t('profile.activity.window')}
          </AppText>
        </View>
      </View>

      <View style={styles.statsRow}>
        <StatTile
          icon="call"
          accent={accentOf('calls')}
          value={number(stats.minutes30d)}
          unit={t('profile.activity.minutesUnit')}
          caption={t('profile.activity.callsCount', { count: number(stats.calls30d) })}
        />
        <StatTile
          icon="film"
          accent={accentOf('stories')}
          value={number(stats.stories30d)}
          unit={t('profile.activity.storiesUnit')}
          caption={t('profile.activity.storiesTotal', { count: number(stats.storiesAll) })}
        />
        <StatTile
          icon="videocam"
          accent={accentOf('live')}
          value={number(stats.liveMinutes30d)}
          unit={t('profile.activity.minutesUnit')}
          caption={t('profile.activity.liveCount', { count: number(stats.lives30d) })}
        />
      </View>

      <View
        style={[
          styles.allTime,
          { borderTopColor: dark ? 'rgba(255,255,255,0.10)' : colors.border },
        ]}
      >
        <AppText variant="caption" color={colors.muted} style={styles.allTimeLabel}>
          {t('profile.activity.allTime')}
        </AppText>
        <View style={styles.chips}>
          <AllTimeChip
            icon="call-outline"
            label={`${durationLabel(stats.minutesAll, locale, t)} ${t('profile.activity.callsWord')}`}
          />
          <AllTimeChip
            icon="film-outline"
            label={`${number(stats.storiesAll)} ${t('profile.activity.storiesUnit')}`}
          />
          <AllTimeChip
            icon="videocam-outline"
            label={`${durationLabel(stats.liveMinutesAll, locale, t)} ${t('profile.activity.liveWord')}`}
          />
          {stats.livePeakViewers > 0 ? (
            <AllTimeChip
              icon="eye-outline"
              label={t('profile.activity.peak', { count: number(stats.livePeakViewers) })}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 22,
    borderWidth: 1,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  medallion: {
    width: 32,
    height: 32,
    borderRadius: 11,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5B5BD6',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  title: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  spacer: {
    flex: 1,
  },
  windowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  windowText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statTile: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: 15,
    borderWidth: 1,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  statValue: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  statUnit: {
    fontSize: 10.5,
    lineHeight: 13.5,
    fontWeight: '700',
  },
  statCaption: {
    fontSize: 10,
    lineHeight: 13,
    marginTop: 1,
  },
  allTime: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: 7,
  },
  allTimeLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  chipText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
});
