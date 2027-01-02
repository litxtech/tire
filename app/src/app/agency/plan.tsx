import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Badge, Button, Card, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { dateLabel, money, percentFromBps } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  CALC_METHOD_KEYS,
  PLAN_STATUS_KEYS,
  PLAN_STATUS_TONES,
  PLAN_TYPE_KEYS,
  QUALIFY_EVENT_KEYS,
  REVENUE_BASIS_KEYS,
} from '@/features/agency/labels';
import { EmptyState, ErrorBlock, InfoRow, LoadingBlock, SectionHeader } from '@/features/agency/ui';
import { fetchAgencyDashboard } from '@/features/agency/api';
import { useI18n, type TranslationKey } from '@/i18n';

/** Gelir esasına göre hesaplama açıklaması. */
const BASIS_NOTE_KEYS: Record<string, TranslationKey> = {
  gross: 'agency.planScreen.basisNoteGross',
  net_after_refunds: 'agency.planScreen.basisNoteNetAfterRefunds',
  net_after_processing: 'agency.planScreen.basisNoteNetAfterProcessing',
  net_after_platform: 'agency.planScreen.basisNoteNetAfterPlatform',
};

/** Plan türüne göre "bu plan nasıl işler?" açıklaması. */
const PLAN_NOTE_KEYS: Record<string, TranslationKey> = {
  acquisition: 'agency.planScreen.howAcquisition',
  creator_revenue: 'agency.planScreen.howCreatorRevenue',
};

/**
 * Ajansın komisyon planı detay ekranı.
 *
 * Paneldeki "Komisyon planı" kartı buraya açılır. Tüm alanlar
 * `agency_dashboard` yanıtındaki `agency.commission_plan` kaydından okunur;
 * ekranda hiçbir oran veya tutar uydurulmaz. Plan atanmamışsa boş durum
 * metni ve kullanım talimatı bağlantısı gösterilir.
 */
export default function AgencyPlanScreen() {
  return (
    <FeatureGuard feature="agency.plan" fallback="/agency">
      <AgencyPlanScreenInner />
    </FeatureGuard>
  );
}

function AgencyPlanScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const context = useAgencyContext(params.agencyId ?? null);
  const agencyId = context.agencyId;

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyDashboard(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const plan = data?.agency.commission_plan ?? null;
  const currency = plan?.currency_code ?? 'USD';
  const qualify = (plan?.qualification_events ?? [])
    .map((event) => {
      const key = QUALIFY_EVENT_KEYS[event];
      return key ? t(key) : event;
    })
    .join(', ');

  const goGuide = () =>
    router.push(
      agencyId ? { pathname: '/agency/guide', params: { agencyId } } : '/agency/guide'
    );

  return (
    <Screen scroll>
      <BackHeader title={t('agency.planScreen.title')} fallbackHref="/agency/dashboard" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.planScreen.subtitle')}
        </AppText>

        {context.loading && !context.me ? <LoadingBlock /> : null}
        {context.error ? (
          <ErrorBlock message={t(context.error)} onRetry={() => void context.reload()} />
        ) : null}
        {!context.loading && !context.membership && agencyId ? (
          <EmptyState
            icon="lock-closed-outline"
            title={t('agency.hub.noAccessTitle')}
            body={t('agency.hub.noAccessBody')}
          />
        ) : null}

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data && !plan ? (
          <EmptyState
            icon="ribbon-outline"
            title={t('agency.dashboard.noPlan')}
            body={t('agency.planScreen.noPlanBody')}
            actionLabel={t('agency.guide.link')}
            onAction={goGuide}
          />
        ) : null}

        {plan ? (
          <>
            <Card style={{ gap: spacing.sm }}>
              <AppText variant="heading" numberOfLines={2}>
                {plan.name}
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {plan.commission_rate_bps != null ? (
                  <Badge tone="accent" label={percentFromBps(plan.commission_rate_bps, locale)} />
                ) : null}
                <Badge
                  tone={PLAN_STATUS_TONES[plan.status] ?? 'neutral'}
                  label={t(PLAN_STATUS_KEYS[plan.status] ?? 'agency.planStatus.active')}
                />
                <Badge tone="neutral" label={t(PLAN_TYPE_KEYS[plan.plan_type] ?? 'agency.dashboard.plan')} />
                <Badge
                  tone="neutral"
                  label={t(CALC_METHOD_KEYS[plan.calculation_method] ?? 'agency.dashboard.plan')}
                />
                {plan.is_default ? <Badge tone="neutral" label={t('agency.planScreen.default')} /> : null}
              </View>
            </Card>

            <View>
              <SectionHeader icon="document-text-outline" title={t('agency.planScreen.terms')} />
              <Card style={{ gap: spacing.sm }}>
                <InfoRow
                  label={t('agency.planScreen.rate')}
                  value={plan.commission_rate_bps != null ? percentFromBps(plan.commission_rate_bps, locale) : '—'}
                  tone="accent"
                />
                <InfoRow
                  label={t('agency.planScreen.fixed')}
                  value={
                    plan.fixed_amount_minor != null
                      ? money(plan.fixed_amount_minor, currency, locale)
                      : '—'
                  }
                />
                <InfoRow
                  label={t('agency.planScreen.minThreshold')}
                  value={
                    plan.minimum_threshold_minor != null && plan.minimum_threshold_minor > 0
                      ? money(plan.minimum_threshold_minor, currency, locale)
                      : '—'
                  }
                />
                <InfoRow
                  label={t('agency.planScreen.maxAmount')}
                  value={
                    plan.maximum_amount_minor != null
                      ? money(plan.maximum_amount_minor, currency, locale)
                      : t('agency.planScreen.noCap')
                  }
                />
                <InfoRow label={t('agency.planScreen.currency')} value={currency} />
                <InfoRow
                  label={t('agency.planScreen.country')}
                  value={plan.country_code ?? t('agency.planScreen.allCountries')}
                />
                <InfoRow
                  label={t('agency.planScreen.revenueBasis')}
                  value={
                    plan.revenue_basis
                      ? t(REVENUE_BASIS_KEYS[plan.revenue_basis] ?? 'agency.planScreen.revenueBasis')
                      : '—'
                  }
                />
                <InfoRow label={t('agency.planScreen.qualify')} value={qualify || '—'} />
                <InfoRow
                  label={t('agency.planScreen.effectiveFrom')}
                  value={plan.effective_from ? dateLabel(plan.effective_from, locale) : '—'}
                />
                <InfoRow
                  label={t('agency.planScreen.effectiveUntil')}
                  value={
                    plan.effective_until
                      ? dateLabel(plan.effective_until, locale)
                      : t('agency.planScreen.openEnded')
                  }
                />
                <InfoRow label={t('agency.planScreen.version')} value={`v${plan.version}`} />
              </Card>
            </View>

            <View>
              <SectionHeader icon="help-circle-outline" title={t('agency.planScreen.howTitle')} />
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
                  {t(PLAN_NOTE_KEYS[plan.plan_type] ?? 'agency.planScreen.howGeneric')}
                </AppText>
                {plan.revenue_basis && BASIS_NOTE_KEYS[plan.revenue_basis] ? (
                  <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
                    {t(BASIS_NOTE_KEYS[plan.revenue_basis])}
                  </AppText>
                ) : null}
                <AppText variant="small" color={colors.muted}>
                  {t('agency.planScreen.howNote')}
                </AppText>
              </Card>
            </View>

            <Button
              label={t('agency.guide.link')}
              variant="secondary"
              onPress={goGuide}
            />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
