import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { fmtNumber } from '@/features/admin/format';
import { useLiveVisitorsOptional } from './context';

/**
 * Yönetim başlığındaki canlı aktif kullanıcı rozeti.
 * Sayaç yüklenemediyse veya yetki yoksa hiç görünmez.
 */
export function ActiveVisitorsPill({ compact = false }: { compact?: boolean }) {
  const live = useLiveVisitorsOptional();
  const { t } = useI18n();

  if (!live || !live.canView) return null;

  const display = live.count === null ? '—' : fmtNumber(live.count);
  const label =
    live.count === null
      ? t('admin.liveVisitors.pillLoading')
      : t('admin.liveVisitors.pillLabel', { count: live.count });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={live.openPanel}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 34,
        paddingHorizontal: compact ? 9 : 10,
        borderRadius: radius.full,
        backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      })}
    >
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: live.count && live.count > 0 ? colors.success : colors.muted,
        }}
      />
      <AppText variant="caption" color={colors.text} style={{ fontWeight: '700' }}>
        {display}
      </AppText>
      {!compact ? (
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {t('admin.liveVisitors.active')}
        </AppText>
      ) : null}
    </Pressable>
  );
}
