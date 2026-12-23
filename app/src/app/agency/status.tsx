import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { withdrawAgencyApplication } from '@/features/agency/api';
import { dateLabel, dateTimeLabel } from '@/features/agency/format';
import { useAgencyMe } from '@/features/agency/hooks';
import {
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_TONES,
  BUSINESS_TYPE_KEYS,
} from '@/features/agency/labels';
import { Divider, EmptyState, ErrorBlock, InfoRow, LoadingBlock, StatusBadge } from '@/features/agency/ui';

function statusBodyKey(status: string): TranslationKey {
  switch (status) {
    case 'draft':
      return 'agency.status.draftBody';
    case 'submitted':
      return 'agency.status.submittedBody';
    case 'under_review':
      return 'agency.status.reviewBody';
    case 'approved':
      return 'agency.status.approvedBody';
    case 'rejected':
      return 'agency.status.rejectedBody';
    default:
      return 'agency.status.withdrawnBody';
  }
}

export default function AgencyStatusScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { me, loading, error, reload } = useAgencyMe();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const application = me?.application ?? null;
  const canWithdraw =
    application && ['submitted', 'under_review'].includes(application.application_status);

  const withdraw = async () => {
    if (!application) return;
    setBusy(true);
    setActionError(null);
    try {
      await withdrawAgencyApplication(application.id);
      await reload();
    } catch (err) {
      setActionError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const confirmWithdraw = () => {
    Alert.alert(t('agency.status.withdraw'), t('agency.status.withdrawConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.status.withdraw'), style: 'destructive', onPress: () => void withdraw() },
    ]);
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.status.title')} fallbackHref="/agency" />
      {loading && !me ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorBlock message={t(error)} onRetry={() => void reload()} />
      ) : !application ? (
        <EmptyState
          icon="document-text-outline"
          title={t('agency.hub.becomeAgency')}
          body={t('agency.subtitle')}
          actionLabel={t('agency.hub.becomeAgency')}
          onAction={() => router.push('/agency/apply')}
        />
      ) : (
        <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.status.subtitle')}
          </AppText>
          {actionError ? <Notice tone="error" message={actionError} /> : null}

          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }} numberOfLines={2}>
                {application.requested_agency_name}
              </AppText>
              <StatusBadge
                status={application.application_status}
                keys={APPLICATION_STATUS_KEYS}
                tones={APPLICATION_STATUS_TONES}
              />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t(statusBodyKey(application.application_status))}
            </AppText>
            <Divider />
            <InfoRow label={t('agency.status.current')} value={t(APPLICATION_STATUS_KEYS[application.application_status] ?? 'agency.status.current')} />
            <InfoRow label={t('agency.apply.country')} value={application.country_code} />
            <InfoRow
              label={t('agency.apply.businessType')}
              value={t(BUSINESS_TYPE_KEYS[application.business_type] ?? 'agency.apply.businessType')}
            />
            <InfoRow label={t('agency.status.submittedAt')} value={dateTimeLabel(application.submitted_at, locale)} />
            <InfoRow label={t('agency.status.reviewedAt')} value={dateTimeLabel(application.reviewed_at, locale)} />
            {application.terms_version ? (
              <InfoRow label={t('agency.agreements.version', { version: application.terms_version })} value={dateLabel(application.terms_accepted_at, locale)} />
            ) : null}
            {application.review_note ? (
              <InfoRow label={t('agency.status.reviewNote')} value={application.review_note} />
            ) : null}
          </Card>

          {application.application_status === 'draft' ? (
            <Button label={t('agency.hub.continueApplication')} onPress={() => router.push('/agency/apply')} />
          ) : null}
          {application.application_status === 'approved' ? (
            <View style={{ gap: spacing.sm }}>
              <Button label={t('agency.hub.openAgency')} onPress={() => router.replace('/agency')} />
              <Button
                label={t('agency.verification.title')}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/agency/verification',
                    params: application.agency_id ? { agencyId: application.agency_id } : {},
                  })
                }
              />
            </View>
          ) : null}
          {['rejected', 'withdrawn'].includes(application.application_status) ? (
            <Button label={t('agency.hub.becomeAgency')} variant="secondary" onPress={() => router.push('/agency/apply')} />
          ) : null}
          {canWithdraw ? (
            <Button
              label={t('agency.status.withdraw')}
              variant="danger"
              loading={busy}
              onPress={confirmWithdraw}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
