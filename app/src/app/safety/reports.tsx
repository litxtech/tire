import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { listMyReports, reasonLabelKey } from '@/features/safety/api';
import type { UserReport, ReportStatus } from '@/features/profile/types';
import { displayName, formatDate } from '@/features/profile/utils';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const STATUS_TONE: Record<ReportStatus, 'warning' | 'accent' | 'success' | 'neutral'> = {
  open: 'warning',
  reviewing: 'accent',
  resolved: 'success',
  dismissed: 'neutral',
};

export default function MyReportsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<UserReport[] | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        router.replace('/login');
        return;
      }
      setError(null);
      listMyReports()
        .then(setItems)
        .catch(() => {
          setItems([]);
          setError('errors.loadFailed');
        });
    }, [user, router])
  );

  return (
    <Screen scroll>
      <BackHeader title={t('safety.reportsTitle')} />

      {error ? <Notice tone="error" message={t(error)} /> : null}

      {!items ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : items.length === 0 ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <AppText variant="body" color={colors.muted}>
            {t('safety.reportsEmpty')}
          </AppText>
        </View>
      ) : (
        items.map((report) => (
          <View
            key={report.id}
            style={{
              gap: spacing.xs,
              paddingVertical: spacing.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
              <Avatar
                uri={report.profile?.avatarUrl}
                name={report.profile ? displayName(report.profile) : report.reportedUserId}
                size={42}
                userId={report.profile?.id ?? report.reportedUserId}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  <AppText variant="body" style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                    {report.profile ? displayName(report.profile) : t('public.notFound')}
                  </AppText>
                  <Badge
                    label={t(`safety.status.${report.status}`)}
                    tone={STATUS_TONE[report.status]}
                  />
                </View>
                {report.profile ? (
                  <AppText variant="small" color={colors.muted}>
                    @{report.profile.username}
                  </AppText>
                ) : null}
                <AppText variant="body" color={colors.textSecondary} style={{ marginTop: 2 }}>
                  {t(reasonLabelKey(report.reason))}
                </AppText>
              </View>
            </View>
            {report.details ? (
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={3}>
                {report.details}
              </AppText>
            ) : null}
            <AppText variant="small" color={colors.muted}>
              {formatDate(report.createdAt, locale)}
            </AppText>
          </View>
        ))
      )}
    </Screen>
  );
}
