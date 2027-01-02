import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyNotifications,
  markAgencyNotificationsRead,
} from '@/features/agency/api';
import { dateTimeLabel, money } from '@/features/agency/format';
import { useAgencyResource } from '@/features/agency/hooks';
import { notificationLabelKey } from '@/features/agency/labels';
import { EmptyState, ErrorBlock, LoadingBlock } from '@/features/agency/ui';
import { agencyOwnerCopy, agencyOwnerLink } from '@/features/notifications/agencyOwner';

export default function AgencyNotificationsScreen() {
  return (
    <FeatureGuard feature="agency.notifications" fallback="/agency">
      <AgencyNotificationsScreenInner />
    </FeatureGuard>
  );
}

function AgencyNotificationsScreenInner() {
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
          const agencyKind =
            typeof payload.agency_kind === 'string' && payload.agency_kind.length > 0
              ? payload.agency_kind
              : null;
          const agencyName =
            typeof payload.agency_name === 'string' ? payload.agency_name : null;
          const amount = Number(payload.amount_minor ?? 0);
          const currency = typeof payload.currency === 'string' ? payload.currency : 'USD';
          // Sunucu metni yerine cihaz diline çevrilmiş başlık ve açıklama; çevirisi
          // olmayan olaylarda sunucunun kendi başlık/gövdesi korunur.
          const merged = {
            ...payload,
            agency: true,
            agency_id: typeof payload.agency_id === 'string' ? payload.agency_id : row.agency_id,
            agency_kind: agencyKind ?? undefined,
          };
          const copy = agencyKind ? agencyOwnerCopy(merged, t) : null;
          const title = copy?.title ?? t(notificationLabelKey(agencyKind ?? row.kind));
          const detail = copy?.detail ?? null;
          // Duyuru içeriği kartın kendisinde okunur; diğer türler ilgili ajans
          // ekranını açar (başvuru -> başvurular, ödeme -> ödemeler …).
          const target: Href | null =
            agencyKind === 'agency_announcement'
              ? null
              : agencyKind
                ? agencyOwnerLink(merged)
                : row.agency_id
                  ? ({ pathname: '/agency/dashboard', params: { agencyId: row.agency_id } } as Href)
                  : null;
          return (
            <Card
              key={row.id}
              onPress={target ? () => router.push(target) : undefined}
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
                {target ? (
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                ) : null}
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
