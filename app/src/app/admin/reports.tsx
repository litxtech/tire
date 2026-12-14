import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type AdminLevelStats,
  type CommissionRow,
  type DashboardData,
  type FinanceOverview,
  type Paged,
  type TaskStats,
} from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber, fmtPercentBps, isoDaysAgo } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
  AdminHeader,
  AdminPage,
} from '@/features/admin/ui';

const RANGES = [
  { value: '7', label: '7 gün' },
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
];

export default function AdminReportsScreen() {
  const { has } = useAdmin();
  const [range, setRange] = useState('30');
  const [commissionOffset, setCommissionOffset] = useState(0);
  const from = isoDaysAgo(Number(range));
  const to = new Date().toISOString();

  const dashboard = useAdminQuery(
    useCallback(() => adminRpc<DashboardData>('admin_dashboard', { p_from: from, p_to: to }), [from, to])
  );
  const finance = useAdminQuery(
    useCallback(() => adminRpc<FinanceOverview>('admin_finance_overview', { p_from: from, p_to: to }), [from, to])
  );
  const tasks = useAdminQuery(
    useCallback(() => adminRpc<TaskStats>('admin_task_stats', { p_from: from, p_to: to }), [from, to])
  );
  const commissions = useAdminQuery(
    useCallback(
      () => adminRpc<Paged<CommissionRow>>('admin_list_commissions', { p_from: from, p_to: to, p_limit: 20, p_offset: commissionOffset }),
      [from, to, commissionOffset]
    )
  );
  const levels = useAdminQuery(
    useCallback(
      () => (has('users.view') ? adminRpc<AdminLevelStats>('admin_level_stats') : Promise.resolve(null)),
      [has]
    )
  );

  if (!has('dashboard.view')) return <InfoBanner>Raporlar için gösterge paneli yetkisi gerekir.</InfoBanner>;

  const loading = dashboard.loading && !dashboard.data;

  return (
    <AdminPage>
      <AdminHeader title="Raporlar" subtitle="Dönemsel operasyon özeti" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
        <ChipBar options={RANGES} value={range} onChange={(value) => { setRange(value); setCommissionOffset(0); }} />
        {loading ? <LoadingBlock /> : null}
        {dashboard.error && !dashboard.data ? <ErrorBlock message={dashboard.error} onRetry={dashboard.reload} /> : null}

        {dashboard.data ? (
          <>
            <SectionTitle>Kullanıcı ve görüşme</SectionTitle>
            <StatGrid>
              <StatTile label="Yeni kayıt" value={fmtNumber(dashboard.data.users.new_in_range)} />
              <StatTile label="Aktif (24 saat)" value={fmtNumber(dashboard.data.users.active_24h)} />
              <StatTile label="Tamamlanan görüşme" value={fmtNumber(dashboard.data.calls.completed_in_range)} />
              <StatTile label="Toplam dakika" value={fmtNumber(dashboard.data.calls.total_minutes_in_range)} />
            </StatGrid>
          </>
        ) : null}

        {finance.data ? (
          <>
            <SectionTitle>Finans</SectionTitle>
            <StatGrid>
              <StatTile label="Brüt satış" value={fmtMoney(finance.data.payments.gross_sales_minor)} tone="accent" />
              <StatTile label="Net kazanç" value={fmtMoney(finance.data.earnings.net_minor)} tone="success" />
              <StatTile label="İade" value={fmtMoney(finance.data.refunds.refunded_minor)} tone="danger" />
              <StatTile
                label="Sigo komisyonu"
                value={fmtMoney(dashboard.data?.commission.accrued_minor_in_range ?? 0)}
                hint={`oran ${fmtPercentBps(finance.data.settings.commission_rate_bps)}`}
              />
            </StatGrid>
            <SectionCard title="Çekim kuyruğu">
              <KeyValueList
                rows={Object.entries(finance.data.withdrawals).map(([status, value]) => ({
                  label: status,
                  value: `${fmtNumber(value.count)} · ${fmtMoney(value.amount_minor)}`,
                }))}
              />
            </SectionCard>
          </>
        ) : null}

        {tasks.data ? (
          <>
            <SectionTitle>Görev ödülleri</SectionTitle>
            <StatGrid>
              <StatTile label="Tamamlama" value={fmtNumber(tasks.data.totals.completions)} />
              <StatTile label="Dağıtılan coin" value={fmtCoins(tasks.data.totals.coins_distributed)} />
              <StatTile label="Tekil kullanıcı" value={fmtNumber(tasks.data.totals.unique_users)} />
              <StatTile label="Şüpheli ödül" value={fmtNumber(tasks.data.totals.suspicious_rewards)} tone={tasks.data.totals.suspicious_rewards > 0 ? 'danger' : 'default'} />
            </StatGrid>
          </>
        ) : null}

        {levels.data ? (
          <>
            <SectionTitle>Seviye dağılımı</SectionTitle>
            <StatGrid>
              <StatTile label="Toplam kullanıcı" value={fmtNumber(levels.data.total_users)} />
              <StatTile label="Satın alma yapan" value={fmtNumber(levels.data.purchaser_count)} tone="accent" />
              <StatTile label="Seviyesiz" value={fmtNumber(levels.data.unranked_count)} hint="Bronz altı" />
              <StatTile label="Toplam satın alınan" value={fmtCoins(levels.data.total_purchased_coins)} tone="success" />
            </StatGrid>
            <SectionCard title="Seviyelere göre kullanıcılar">
              <View style={{ gap: spacing.sm }}>
                {levels.data.levels.map((level) => {
                  const allLevels = levels.data?.levels ?? [];
                  const maxReached = Math.max(1, ...allLevels.map((item) => item.reached_count ?? 0));
                  return (
                    <View key={level.code} style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                        <AppText variant="caption">{level.name?.tr ?? level.code}</AppText>
                        <AppText variant="small" color={colors.textSecondary}>
                          {fmtNumber(level.current_count ?? 0)} bu seviyede · {fmtNumber(level.reached_count ?? 0)} ulaştı
                        </AppText>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
                        <View
                          style={{
                            height: 6,
                            width: `${Math.round(((level.reached_count ?? 0) / maxReached) * 100)}%`,
                            backgroundColor: colors.accent,
                          }}
                        />
                      </View>
                    </View>
                  );
                })}
                {levels.data.levels.length === 0 ? <EmptyBlock title="Aktif seviye yok" /> : null}
              </View>
            </SectionCard>
          </>
        ) : null}

        <SectionTitle>Komisyon kayıtları</SectionTitle>
        {!has('finance.view') ? (
          <InfoBanner>Komisyon kayıtları için finans yetkisi gerekir.</InfoBanner>
        ) : commissions.loading && !commissions.data ? (
          <LoadingBlock />
        ) : commissions.error && !commissions.data ? (
          <ErrorBlock message={commissions.error} onRetry={commissions.reload} />
        ) : commissions.data && commissions.data.rows.length === 0 ? (
          <EmptyBlock title="Komisyon kaydı yok" />
        ) : (
          <>
            {commissions.data?.rows.map((row) => (
              <SectionCard
                key={row.id}
                title={`@${row.callee_username ?? row.callee_id.slice(0, 8)}`}
                subtitle={fmtDateTime(row.created_at)}
                right={<AppText variant="title" color={colors.accent}>{fmtMoney(row.commission_minor)}</AppText>}
              >
                <AppText variant="small" color={colors.textSecondary}>
                  Brüt {fmtCoins(row.gross_coins)} coin · komisyon {fmtCoins(row.commission_coins)} coin · oran {fmtPercentBps(row.commission_rate_bps)}
                </AppText>
              </SectionCard>
            ))}
            {commissions.data ? (
              <Pager total={commissions.data.total} limit={commissions.data.limit} offset={commissions.data.offset} onChange={setCommissionOffset} />
            ) : null}
          </>
        )}
      </ScrollView>
    </AdminPage>
  );
}
