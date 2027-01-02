import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { colors, radius, spacing } from '@/features/agency/palette';
import {
  Badge,
  Card,
  Notice,
  Screen,
} from '@/features/agency/shell';
import { AppText } from '@/features/agency/text';
import {
  AgencyActionGrid,
  AgencyActionTile,
  AgencyHero,
  AgencyMetricTile,
  AgencySectionTitle,
  AgencyTileGrid,
  AgencyTopBar,
} from '@/features/agency/kit';
import { FeatureGuard, useFeatureControls } from '@/features/featureControls';
import { AgencyTrendCard, type TrendSeries } from '@/features/agency/trend';
import { TeamStrip } from '@/features/agency/TeamStrip';
import { SuccessionPanel } from '@/features/agency/SuccessionPanel';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyDashboard, fetchAgencyReport } from '@/features/agency/api';
import { money, percentFromBps } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_ROLE_KEYS, CALC_METHOD_KEYS, PLAN_TYPE_KEYS } from '@/features/agency/labels';
import {
  EmptyState,
  ErrorBlock,
  InfoCard,
  LoadingBlock,
  Metric,
  MetricsGrid,
} from '@/features/agency/ui';
import { compactCount } from '@/features/agencies/format';
import type { AgencyPowerBreakdown, AgencyPowerComponentKey } from '@/features/agencies/types';

/**
 * Ajans panelinin genel bakış ekranı.
 *
 * Sıra, referans tasarımdaki okuma akışını izler: kimlik bandı, sekiz ölçü
 * karosu, altı aylık performans grafiği, hızlı işlemler ve portal sekme çubuğu.
 * Komisyon planı ve ülke dağılımı gibi gerçek veriler ekranın altında korunur;
 * hiçbir metrik uydurulmaz, hepsi `agency_dashboard` ve `agency_report`
 * RPC'lerinin alanlarıdır. Hızlı işlemler ızgarası bilinçli olarak kısadır:
 * yalnızca Canlı Yayın, Ekip, Başvurular, Üretici Önerileri ve Ayarlar.
 * Diğer ekranlara sekme çubuğundan, metrik karolarından ve başlık
 * bağlantılarından gidilir; aynı hedefi tekrarlayan kareler kaldırıldı.
 */

/** Son altı takvim ayı: "2026-07" … "2026-12" biçiminde, eskiden yeniye. */
function lastSixMonths(): string[] {
  const now = new Date();
  const out: string[] = [];
  for (let back = 5; back >= 0; back -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export default function AgencyDashboardScreen() {
  return (
    <FeatureGuard feature="agency.dashboard" fallback="/agency">
      <AgencyDashboardScreenInner />
    </FeatureGuard>
  );
}

function AgencyDashboardScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const context = useAgencyContext(params.agencyId ?? null);
  const { agencyId, membership, role, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    context;

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyDashboard(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  // Ajans paneli özellik anahtarları (feature_controls). Kapalı bir kart ya da
  // ekran burada çizilmez; ekranların kendisi ayrıca FeatureGuard ile korunur.
  // Listede olmayan anahtar açık sayılır, varsayılan davranış değişmez.
  const { isEnabled } = useFeatureControls();
  const showStats = isEnabled('agency.dashboard_stats');
  const showTrend = isEnabled('agency.dashboard_trend');
  const showPlan = isEnabled('agency.dashboard_plan');
  const showCountries = isEnabled('agency.dashboard_countries');
  const showWallets = isEnabled('agency.dashboard_wallets');
  const screenOn = {
    performance: isEnabled('agency.performance'),
    live: isEnabled('agency.live'),
    earnings: isEnabled('agency.earnings'),
    callSales: isEnabled('agency.call_sales'),
    suggestions: isEnabled('agency.suggestions'),
    creators: isEnabled('agency.creators'),
    wallet: isEnabled('agency.wallet'),
    settings: isEnabled('agency.settings'),
    team: isEnabled('agency.team'),
    codes: isEnabled('agency.codes'),
    campaigns: isEnabled('agency.campaigns'),
    payouts: isEnabled('agency.payouts'),
    applications: isEnabled('agency.applications'),
    plan: isEnabled('agency.plan'),
    guide: isEnabled('agency.guide'),
  };

  // Gelir serisi agency_report'un günlük komisyon satırlarından toplanır.
  const reportLoader = useCallback(async () => {
    if (!agencyId || !isEnabled('agency.dashboard_trend')) return null;
    const months = lastSixMonths();
    const from = `${months[0]}-01`;
    return fetchAgencyReport(agencyId, from);
  }, [agencyId, isEnabled]);
  const report = useAgencyResource(reportLoader);

  const [seriesKey, setSeriesKey] = useState('revenue');

  const open = (
    path:
      | '/agency/team'
      | '/agency/applications'
      | '/agency/creators'
      | '/agency/codes'
      | '/agency/suggestions'
      | '/agency/live'
      | '/agency/wallet'
      | '/agency/settings'
      | '/agency/plan'
      | '/agency/guide'
  ) => (agencyId ? router.push({ pathname: path, params: { agencyId } }) : undefined);

  const stats = data?.stats;
  const plan = data?.agency.commission_plan ?? null;
  const wallets = data?.wallets ?? [];
  const monthly = useMemo(() => data?.monthly ?? [], [data]);
  const countries = data?.countries ?? [];
  const currency = report.data?.daily?.[0]?.currency_code ?? 'USD';

  // Cüzdan: önce USD, yoksa ilk para birimi. Sunucudan gelen alanlar yeniden
  // hesaplanmaz, yalnızca gösterilir.
  const wallet = wallets.find((item) => item.currency_code === 'USD') ?? wallets[0] ?? null;

  const series = useMemo<TrendSeries[]>(() => {
    const months = monthly.length ? Array.from(new Set([...lastSixMonths(), ...monthly.map((row) => row.month)])) : lastSixMonths();
    const trimmed = months.slice(-6);
    const byMonth = new Map(monthly.map((row) => [row.month, row]));
    const revenueByMonth = new Map<string, number>();
    for (const day of report.data?.daily ?? []) {
      const key = day.date.slice(0, 7);
      revenueByMonth.set(key, (revenueByMonth.get(key) ?? 0) + Number(day.commission_minor ?? 0));
    }
    const out: TrendSeries[] = [];
    if (revenueByMonth.size > 0) {
      out.push({
        key: 'revenue',
        label: t('agency.dashboard.trendRevenue', { currency }),
        points: trimmed.map((month) => {
          const minor = revenueByMonth.get(month) ?? 0;
          return { label: month, value: minor / 100, display: money(minor, currency, locale) };
        }),
      });
    }
    out.push({
      key: 'referrals',
      label: t('agency.dashboard.statReferrals'),
      points: trimmed.map((month) => ({ label: month, value: byMonth.get(month)?.referrals ?? 0 })),
    });
    out.push({
      key: 'qualified',
      label: t('agency.dashboard.statQualified'),
      points: trimmed.map((month) => ({ label: month, value: byMonth.get(month)?.qualified ?? 0 })),
    });
    return out;
  }, [monthly, report.data, currency, locale, t]);

  if (meLoading && !context.me) {
    return (
      <Screen scroll tab="overview">
        <AgencyTopBar title={t('agency.dashboard.title')} subtitle={t('agency.dashboard.subtitle')} />
        <LoadingBlock />
      </Screen>
    );
  }

  if (meError) {
    return (
      <Screen scroll tab="overview">
        <AgencyTopBar title={t('agency.dashboard.title')} subtitle={t('agency.dashboard.subtitle')} />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }

  if (!membership) {
    return (
      <Screen scroll tab="overview">
        <AgencyTopBar title={t('agency.dashboard.title')} subtitle={t('agency.dashboard.subtitle')} />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('agency.hub.becomeAgency')}
          onAction={() => router.push('/agency/apply')}
        />
      </Screen>
    );
  }

  const agencyName = data?.agency.name ?? membership.agency_name;
  const verified = data?.agency.verification_status === 'verified';
  const zero = (value: number | undefined) => value ?? 0;

  return (
    <Screen scroll tab="overview">
      <View style={{ gap: spacing.lg, paddingBottom: spacing.md }}>
        <AgencyTopBar
          title={agencyName}
          subtitle={t('agency.dashboard.title')}
          verified={verified}
          unread={context.me?.unread_notifications}
        />

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <AgencyHero
            logoUrl={data.agency.logo_url}
            name={agencyName}
            tagline={t('agency.subtitle')}
            roleLabel={role ? t(AGENCY_ROLE_KEYS[role]) : t('agency.roles.viewer')}
            level={data.agency.agency_level}
          />
        ) : null}

        {/* Ekip şeridi: avatarlar, isim-soyad ve son 30 günün dakikaları; karta
            dokununca üye sayfası canlı bilgiyle açılır. */}
        <SuccessionPanel />
        {agencyId ? <TeamStrip agencyId={agencyId} /> : null}

        {/* Ajansı doğrula bandı kaldırıldı: doğrulama artık yalnızca hızlı
            işlemler ızgarasındaki kareden ve ajans ayarlarından yürür. */}

        {stats && showStats ? (
          <AgencyTileGrid>
            <AgencyMetricTile
              icon="people-outline"
              label={t('agency.dashboard.statTeam')}
              value={String(zero(stats.active_creators))}
              onPress={
                capabilities.manageCreators && screenOn.creators ? () => open('/agency/creators') : undefined
              }
            />
            <AgencyMetricTile
              icon="pulse-outline"
              label={t('agency.dashboard.statActiveMembers')}
              value={String(zero(stats.active_users))}
              tone="success"
            />
            <AgencyMetricTile
              icon="person-add-outline"
              label={t('agency.dashboard.statReps')}
              value={String(zero(stats.active_representatives))}
              onPress={capabilities.viewTeam && screenOn.team ? () => open('/agency/team') : undefined}
            />
            <AgencyMetricTile
              icon="pricetags-outline"
              label={t('agency.dashboard.statInvitesShort')}
              value={String(zero(stats.referrals))}
              onPress={capabilities.viewCodes && screenOn.codes ? () => open('/agency/codes') : undefined}
            />
            <AgencyMetricTile
              icon="cash-outline"
              label={t('agency.dashboard.totalEarnings')}
              value={money(stats.creator_commission_base_usd_minor, 'USD', locale)}
            />
            <AgencyMetricTile
              icon="wallet-outline"
              label={t('agency.dashboard.available')}
              value={money(wallet?.available_balance_minor ?? 0, wallet?.currency_code ?? 'USD', locale)}
              tone="success"
              onPress={screenOn.wallet ? () => open('/agency/wallet') : undefined}
            />
            <AgencyMetricTile
              icon="hourglass-outline"
              label={t('agency.dashboard.pending')}
              value={money(wallet?.pending_balance_minor ?? 0, wallet?.currency_code ?? 'USD', locale)}
              tone="warning"
            />
            <AgencyMetricTile
              icon="sync-outline"
              label={t('agency.dashboard.statConversion')}
              value={percentFromBps(stats.conversion_rate_bps, locale)}
            />
          </AgencyTileGrid>
        ) : null}

        {showTrend ? (
          <AgencyTrendCard
            title={t('agency.dashboard.trendTitle')}
            series={series}
            activeKey={seriesKey}
            onSelect={setSeriesKey}
            emptyLabel={t('agency.dashboard.noData')}
          />
        ) : null}

        {data?.power ? (
          <View style={{ gap: spacing.md }}>
            <AgencySectionTitle icon="flash-outline" title={t('agencyPage.powerTitle')} />
            <AgencyPowerCard power={data.power} />
          </View>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <AgencySectionTitle icon="flash" title={t('agency.dashboard.quickActions')} />
          <AgencyActionGrid>
            {capabilities.viewDashboard && screenOn.live ? (
              <AgencyActionTile
                icon="radio-outline"
                label={t('agency.live.title')}
                onPress={() => open('/agency/live')}
              />
            ) : null}
            {capabilities.viewTeam && screenOn.team ? (
              <AgencyActionTile
                icon="people-outline"
                label={t('agency.dashboard.teamManage')}
                onPress={() => open('/agency/team')}
              />
            ) : null}
            {capabilities.manageCreators && screenOn.applications ? (
              <AgencyActionTile
                icon="person-add-outline"
                label={t('agency.command.applicationsTitle')}
                onPress={() => open('/agency/applications')}
              />
            ) : null}
            {capabilities.manageCreators && screenOn.suggestions ? (
              <AgencyActionTile
                icon="sparkles-outline"
                label={t('agency.dashboard.suggestions')}
                onPress={() => open('/agency/suggestions')}
              />
            ) : null}
            {capabilities.viewSettings && screenOn.settings ? (
              <AgencyActionTile
                icon="settings-outline"
                label={t('agency.dashboard.settings')}
                onPress={() => open('/agency/settings')}
              />
            ) : null}
          </AgencyActionGrid>
        </View>

        {data && showWallets && wallets.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            <AgencySectionTitle icon="wallet-outline" title={t('agency.dashboard.wallets')} />
            <Card style={{ gap: spacing.md }}>
              {wallets.map((item) => (
                <View key={`${item.agency_id}-${item.currency_code}`} style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }}>
                      {item.currency_code}
                    </AppText>
                    <Badge tone="neutral" label={t('agency.dashboard.available')} />
                    <AppText variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
                      {money(item.available_balance_minor, item.currency_code, locale)}
                    </AppText>
                  </View>
                  <MetricsGrid>
                    <Metric
                      label={t('agency.dashboard.pending')}
                      value={money(item.pending_balance_minor, item.currency_code, locale)}
                      tone="warning"
                    />
                    <Metric
                      label={t('agency.dashboard.onHold')}
                      value={money(item.on_hold_balance_minor, item.currency_code, locale)}
                      tone="danger"
                    />
                    <Metric
                      label={t('agency.dashboard.lifetimePaid')}
                      value={money(item.lifetime_paid_minor, item.currency_code, locale)}
                      tone="success"
                    />
                  </MetricsGrid>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {data && showPlan && screenOn.plan ? (
          <View style={{ gap: spacing.md }}>
            <AgencySectionTitle
              icon="ribbon-outline"
              title={t('agency.dashboard.plan')}
              actionLabel={t('agency.dashboard.viewAll')}
              onAction={() => open('/agency/plan')}
            />
            <Card style={{ gap: spacing.sm }} onPress={() => open('/agency/plan')}>
              {plan ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="heading" style={{ flex: 1 }} numberOfLines={2}>
                      {plan.name}
                    </AppText>
                    {plan.commission_rate_bps != null ? (
                      <Badge tone="accent" label={percentFromBps(plan.commission_rate_bps, locale)} />
                    ) : plan.fixed_amount_minor != null ? (
                      <Badge tone="accent" label={money(plan.fixed_amount_minor, plan.currency_code, locale)} />
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <Badge tone="neutral" label={t(PLAN_TYPE_KEYS[plan.plan_type] ?? 'agency.dashboard.plan')} />
                    <Badge
                      tone="neutral"
                      label={t(CALC_METHOD_KEYS[plan.calculation_method] ?? 'agency.dashboard.plan')}
                    />
                  </View>
                </>
              ) : (
                <>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.dashboard.noPlan')}
                  </AppText>
                  <AppText variant="caption" color={colors.accent}>
                    {t('agency.dashboard.planOpen')}
                  </AppText>
                </>
              )}
            </Card>
          </View>
        ) : null}

        {showCountries && countries.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            <AgencySectionTitle icon="globe-outline" title={t('agency.dashboard.countries')} />
            <Card style={{ gap: spacing.sm }}>
              {countries.map((row) => (
                <View key={row.country_code} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: radius.sm,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                      {row.country_code.slice(0, 3)}
                    </AppText>
                  </View>
                  <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }}>
                    {row.country_code}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ['tabular-nums'] }}>
                    {row.referrals} / {row.qualified}
                  </AppText>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {data && !loading && monthly.length === 0 && (report.data?.daily?.length ?? 0) === 0 ? (
          <InfoCard
            icon="bulb-outline"
            tone="accent"
            title={t('agency.dashboard.quickActions')}
            body={t('agency.hub.infoBody')}
            actionLabel={t('agency.dashboard.codes')}
            onAction={() => open('/agency/codes')}
          />
        ) : null}

        {report.error ? <Notice tone="info" message={t(report.error)} /> : null}

        {/* Kullanım talimatı sayfada doğrudan yazılmaz; bu küçük bağlantı
            ayrı talimat ekranını açar. */}
        {screenOn.guide ? (
          <>
            <AgencySectionTitle icon="book-outline" title={t('agency.guide.shortTitle')} />
            <Card style={{ gap: spacing.xs }} onPress={() => open('/agency/guide')}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.guide.shortBody')}
              </AppText>
              <AppText variant="caption" color={colors.accent}>
                {t('agency.guide.link')}
              </AppText>
            </Card>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

/* -------------------------------------------------------------------------- */
/* Güç puanı kartı (agency_power_breakdown)                                   */
/* -------------------------------------------------------------------------- */

const POWER_ROWS: {
  key: AgencyPowerComponentKey;
  icon: keyof typeof Ionicons.glyphMap;
  label: TranslationKey;
}[] = [
  { key: 'live', icon: 'radio-outline', label: 'agencyPage.power.live' },
  { key: 'package_sales', icon: 'pricetag-outline', label: 'agencyPage.power.package_sales' },
  { key: 'team', icon: 'briefcase-outline', label: 'agencyPage.power.team' },
  { key: 'creators', icon: 'people-outline', label: 'agencyPage.power.creators' },
  { key: 'minutes', icon: 'time-outline', label: 'agencyPage.power.minutes' },
  { key: 'coins', icon: 'logo-bitcoin', label: 'agencyPage.power.coins' },
  { key: 'tasks', icon: 'checkmark-done-outline', label: 'agencyPage.power.tasks' },
];

function powerDetailText(
  power: AgencyPowerBreakdown,
  key: AgencyPowerComponentKey,
  t: ReturnType<typeof useI18n>['t']
): string {
  const c = power.components;
  switch (key) {
    case 'live':
      return t('agencyPage.powerDetail.minutes', { value: compactCount(c.live.live_minutes_30d) });
    case 'package_sales':
      return t('agencyPage.powerDetail.sales', {
        count: c.package_sales.sales_30d,
        coins: compactCount(c.package_sales.coins_30d),
      });
    case 'team':
      return t('agencyPage.powerDetail.members', { count: c.team.team_size });
    case 'creators':
      return t('agencyPage.powerDetail.creators', { count: c.creators.active_creators });
    case 'minutes':
      return t('agencyPage.powerDetail.minutes', { value: compactCount(c.minutes.minutes_30d) });
    case 'coins':
      return t('agencyPage.powerDetail.coins', { value: compactCount(c.coins.coins_30d) });
    case 'tasks':
      return t('agencyPage.powerDetail.tasks', {
        count: c.tasks.active_tasks,
        percent: c.tasks.avg_compliance_percent,
      });
  }
}

/**
 * Güç puanı (0-100, son 30 gün): yayın süresi, paket satışı, ekip, aktif
 * yaratıcı, görüşme dakikası, coin ciro ve görev uyumu. Sıralamanın varsayılan
 * ölçütü budur; puan ve kırılım sunucudan gelir, istemci hesaplamaz.
 */
function AgencyPowerCard({ power }: { power: AgencyPowerBreakdown }) {
  const { t } = useI18n();
  const max = power.max > 0 ? power.max : 100;
  const ratio = Math.max(0, Math.min(1, power.score / max));
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: radius.full,
            backgroundColor: colors.warningSoft,
          }}
        >
          <Ionicons name="flash" size={12} color={colors.warning} />
          <AppText variant="caption" style={{ fontWeight: '800', color: colors.warning }}>
            {t('agencyPage.powerScore', { score: power.score, max })}
          </AppText>
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          height: 7,
          borderRadius: radius.full,
          overflow: 'hidden',
          backgroundColor: colors.surfaceStrong,
        }}
      >
        {ratio > 0 ? (
          <View style={{ flex: ratio, backgroundColor: colors.warning, borderRadius: radius.full }} />
        ) : null}
        {ratio < 1 ? <View style={{ flex: 1 - ratio }} /> : null}
      </View>
      <View style={{ gap: spacing.sm }}>
        {POWER_ROWS.map((row) => {
          const part = power.components[row.key];
          const share = part.max > 0 ? Math.max(0, Math.min(1, part.points / part.max)) : 0;
          return (
            <View key={row.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <Ionicons
                name={row.icon}
                size={15}
                color={part.points > 0 ? colors.warning : colors.muted}
                style={{ marginTop: 1 }}
              />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                    {t(row.label)}
                  </AppText>
                  <AppText
                    variant="small"
                    color={colors.textSecondary}
                    style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}
                  >
                    {`${part.points}/${part.max}`}
                  </AppText>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    height: 4,
                    borderRadius: radius.full,
                    overflow: 'hidden',
                    backgroundColor: colors.surfaceStrong,
                  }}
                >
                  {share > 0 ? (
                    <View style={{ flex: share, backgroundColor: colors.warning, borderRadius: radius.full }} />
                  ) : null}
                  {share < 1 ? <View style={{ flex: 1 - share }} /> : null}
                </View>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {powerDetailText(power, row.key, t)}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
      <AppText variant="small" color={colors.muted} style={{ lineHeight: 17 }}>
        {t('agencyPage.powerHint')}
      </AppText>
    </Card>
  );
}
