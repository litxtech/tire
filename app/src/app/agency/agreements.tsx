import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Card, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n } from '@/i18n';
import { fetchAgencyAgreements } from '@/features/agency/api';
import { dateLabel } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { MarkdownView } from '@/features/legal/MarkdownView';
import type { AgencyAgreementDoc } from '@/features/agency/types';
import { EmptyState, ErrorBlock, LoadingBlock } from '@/features/agency/ui';

/**
 * Ajans ve üretici sözleşmeleri yalnızca görüntülenir; burada onay istenmez.
 * `kind` parametresiyle gelindiğinde yalnızca seçilen sözleşme açılır.
 */
export default function AgencyAgreementsScreen() {
  return (
    <FeatureGuard feature="agency.agreements" fallback="/agency">
      <AgencyAgreementsScreenInner />
    </FeatureGuard>
  );
}

function AgencyAgreementsScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string; kind?: string }>();
  const rawKind = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const selectedKind: 'agency' | 'creator' | null =
    rawKind === 'agency' || rawKind === 'creator' ? rawKind : null;
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyAgreements(agencyId, locale) : null),
    [agencyId, locale]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const allDocs: { kind: 'agency' | 'creator'; title: string; doc: AgencyAgreementDoc | null }[] = [
    { kind: 'agency', title: t('agency.agreements.agency'), doc: data?.agency_agreement ?? null },
    { kind: 'creator', title: t('agency.agreements.creator'), doc: data?.creator_agreement ?? null },
  ];
  const docs = selectedKind ? allDocs.filter((item) => item.kind === selectedKind) : allDocs;

  const headerTitle =
    selectedKind && docs[0]?.doc?.title ? docs[0].doc.title : t('agency.agreements.title');

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={headerTitle} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={headerTitle} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewAgreements) {
    return (
      <Screen scroll>
        <BackHeader title={headerTitle} fallbackHref="/agency" />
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

  return (
    <Screen scroll>
      <BackHeader title={headerTitle} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        {!selectedKind ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.agreements.subtitle')}
          </AppText>
        ) : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {!loading && !data ? <EmptyState icon="document-text-outline" title={t('agency.agreements.empty')} /> : null}
        {data && docs.every((item) => !item.doc) ? (
          <EmptyState icon="document-text-outline" title={t('agency.agreements.empty')} />
        ) : null}

        {docs.map(({ kind, title, doc }) =>
          doc ? (
            <Card key={kind} style={{ gap: spacing.sm }}>
              <AppText variant="heading">{doc.title || title}</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.agreements.version', { version: doc.version })}
                {doc.effective_from
                  ? ` · ${t('agency.agreements.effective', { date: dateLabel(doc.effective_from, locale) })}`
                  : ''}
              </AppText>
              <View style={{ gap: spacing.xs }}>
                <MarkdownView markdown={doc.body_md} />
              </View>
            </Card>
          ) : null
        )}
      </View>
    </Screen>
  );
}
