import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyNotifications,
  markAgencyNotificationsRead,
} from '@/features/agency/api';
import { dateTimeLabel, money } from '@/features/agency/format';
import { useAgencyResource } from '@/features/agency/hooks';
import { notificationLabelKey, PAYOUT_STATUS_KEYS } from '@/features/agency/labels';
import { EmptyState, ErrorBlock, LoadingBlock } from '@/features/agency/ui';

export default function AgencyNotificationsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const agencyId = params.agencyId ?? null;
  const loader = useCallback(
    () => fetchAgencyNotifications(agencyId, 50, 0),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const markRead = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await markAgencyNotificationsRead(agencyId);
      setNotice(t('agency.notifications.markReadDone'));
      await reload();
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const unread = (data?.rows ?? []).filter((row) => !row.read_at).length;

  return (
    <Screen scroll>
      <BackHeader title={t('agency.notifications.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.notifications.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {unread > 0 ? (
          <Button
            label={t('agency.notifications.markRead')}
            variant="secondary"
            onPress={() => void markRead()}
            loading={busy}
          />
        ) : null}

        {data && data.rows.length === 0 ? (
          <EmptyState icon="notifications-outline" title={t('agency.notifications.empty')} />
        ) : null}

        {(data?.rows ?? []).map((row) => {
          const payload = row.data ?? {};
          const agencyName =
            typeof payload.agency_name === 'string' ? payload.agency_name : null;
          const serverTitle =
            typeof payload.title === 'string' && payload.title.length > 0 ? payload.title : null;
          const serverBody =
            typeof payload.body === 'string' && payload.body.length > 0 ? payload.body : null;
          const amount = Number(payload.amount_minor ?? 0);
          const currency = typeof payload.currency === 'string' ? payload.currency : 'USD';
          const status = typeof payload.status === 'string' ? payload.status : null;
          const payoutStatusKey = status ? PAYOUT_STATUS_KEYS[status] : undefined;
          const kind = typeof payload.agency_kind === 'string' ? payload.agency_kind : row.kind;
          const isAnnouncement = kind === 'agency_announcement';
          const title =
            isAnnouncement && serverTitle ? serverTitle : t(notificationLabelKey(kind));
          const detail = isAnnouncement
            ? serverBody
            : amount > 0
              ? null
              : payoutStatusKey
                ? `${t('agency.payouts.title')} · ${t(payoutStatusKey)}`
                : null;
          return (
            <Card
              key={row.id}
              onPress={
                row.agency_id
                  ? () =>
                      router.push({
                        pathname: '/agency/dashboard',
                        params: { agencyId: row.agency_id ?? '' },
                      })
                  : undefined
              }
              style={{
                gap: spacing.xs,
                borderWidth: row.read_at ? 0 : 1,
                borderColor: colors.accent,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={2}>
                  {title}
                </AppText>
                {amount > 0 ? (
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                    {money(amount, currency, locale)}
                  </AppText>
                ) : null}
                {!row.read_at ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
              </View>
              {detail ? (
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={4}>
                  {detail}
                </AppText>
              ) : null}
              {agencyName ? (
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {agencyName}
                </AppText>
              ) : null}
              <AppText variant="caption" color={colors.muted}>
                {dateTimeLabel(row.created_at, locale)}
              </AppText>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
