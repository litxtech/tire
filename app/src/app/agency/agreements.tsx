import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { acceptAgencyAgreement, fetchAgencyAgreements } from '@/features/agency/api';
import { dateLabel } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { MarkdownView } from '@/features/legal/MarkdownView';
import type { AgencyAgreementDoc } from '@/features/agency/types';
import { EmptyState, ErrorBlock, LoadingBlock } from '@/features/agency/ui';

export default function AgencyAgreementsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, role, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyAgreements(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);
  const [busy, setBusy] = useState<'agency' | 'creator' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const accept = async (kind: 'agency' | 'creator') => {
    if (!agencyId) return;
    setBusy(kind);
    setNotice(null);
    try {
      await acceptAgencyAgreement(agencyId, kind);
      setNotice(t('agency.agreements.acceptedDone'));
      await reload();
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(null);
    }
  };

  const confirmAccept = (kind: 'agency' | 'creator', title: string) => {
    Alert.alert(t('agency.agreements.accept'), title, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.agreements.accept'), onPress: () => void accept(kind) },
    ]);
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.agreements.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.agreements.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewAgreements) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.agreements.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  const docs: { kind: 'agency' | 'creator'; title: string; doc: AgencyAgreementDoc | null }[] = [
    { kind: 'agency', title: t('agency.agreements.agency'), doc: data?.agency_agreement ?? null },
    { kind: 'creator', title: t('agency.agreements.creator'), doc: data?.creator_agreement ?? null },
  ];
  const canAccept = role !== 'representative';

  return (
    <Screen scroll>
      <BackHeader title={t('agency.agreements.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.agreements.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {!loading && !data ? <EmptyState icon="document-text-outline" title={t('agency.agreements.empty')} /> : null}

        {docs.map(({ kind, title, doc }) =>
          doc ? (
            <Card key={kind} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="heading" style={{ flex: 1 }}>
                  {doc.title || title}
                </AppText>
                {doc.accepted ? <Badge label={t('agency.agreements.accepted')} tone="success" /> : null}
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.agreements.version', { version: doc.version })}
                {doc.effective_from
                  ? ` · ${t('agency.agreements.effective', { date: dateLabel(doc.effective_from, locale) })}`
                  : ''}
              </AppText>
              <View style={{ gap: spacing.xs }}>
                <MarkdownView markdown={doc.body_md} />
              </View>
              {!doc.accepted && canAccept ? (
                <Button
                  label={t('agency.agreements.accept')}
                  onPress={() => confirmAccept(kind, doc.title || title)}
                  loading={busy === kind}
                />
              ) : null}
            </Card>
          ) : null
        )}

        <Notice tone="info" message={t('agency.agreements.bodyNote')} />
      </View>
    </Screen>
  );
}
