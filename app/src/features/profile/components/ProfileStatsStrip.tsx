import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import type { ProfileStats } from '../types';

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(value);
}

function Cell({ value, label, divider }: { value: string; label: string; divider: boolean }) {
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 2,
        borderStartWidth: divider ? 1 : 0,
        borderColor: dark ? 'rgba(255,255,255,0.12)' : colors.border,
      }}
    >
      <AppText numberOfLines={1} style={{ fontSize: 19, lineHeight: 23, fontWeight: '800' }}>
        {value}
      </AppText>
      <AppText
        numberOfLines={1}
        color={colors.textSecondary}
        style={{ fontSize: 11, fontWeight: '600' }}
      >
        {label}
      </AppText>
    </View>
  );
}

/** Cüzdan odaklı profil düzeninde istatistikler seviye kartının altında durur. */
export function ProfileStatsStrip({
  stats,
  postCount,
}: {
  stats: ProfileStats | null;
  postCount: number | null;
}) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const enabled = useFeature('profile.stats_strip');

  if (!enabled) return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        paddingVertical: 13,
        borderRadius: radius.lg,
        backgroundColor: dark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
        borderWidth: 1,
        borderColor: dark ? 'rgba(255,255,255,0.12)' : colors.border,
      }}
    >
      <Cell
        value={postCount === null || postCount === undefined ? '—' : compact(postCount)}
        label={t('feed.posts')}
        divider={false}
      />
      <Cell value={stats ? compact(stats.views) : '—'} label={t('profile.statsViews')} divider />
      <Cell value={stats ? compact(stats.calls) : '—'} label={t('profile.statsCalls')} divider />
    </View>
  );
}
