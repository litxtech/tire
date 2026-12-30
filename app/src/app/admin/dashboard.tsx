import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { adminRpc, type DashboardData } from '@/features/admin/api';
import { fmtCoins, fmtMoney, fmtNumber, isoDaysAgo } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

const RANGES = [
  { value: '7', label: '7 gün' },
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
];

function MiniBars({
  values,
  color,
  label,
}: {
  values: number[];
  color: string;
  label: string;
}) {
  const max = Math.max(...values, 1);
  const points = values.slice(-14);
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="small" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 64 }}>
        {points.map((value, index) => (
          <View
            key={index}
            style={{
              flex: 1,
              height: Math.max(3, Math.round((value / max) * 64)),
              borderRadius: 3,
              backgroundColor: color,
              opacity: 0.85,
            }}
          />
        ))}
      </View>
    </View>
  );
}

export default function AdminDashboardScreen() {
  const router = useRouter();
  const [range, setRange] = useState('7');
  const load = useCallback(
    () =>
      adminRpc<DashboardData>('admin_dashboard', {
        p_from: isoDaysAgo(Number(range) - 1),
        p_to: isoDaysAgo(0, true),
      }),
    [range]
  );
  const { data, loading, error, reload } = useAdminQuery(load);

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AdminHeader title="Genel Bakış" subtitle="Platformun gerçek kullanım ve finans verileri." />

        <ChipBar options={RANGES} value={range} onChange={setRange} scroll={false} />

        <View style={{ height: spacing.lg }} />

        {loading && !data ? <LoadingBlock label="Dashboard yükleniyor…" /> : null}
        {error ? <ErrorBlock message={error} onRetry={reload} /> : null}

        {data ? (
          <View style={{ gap: spacing.md }}>
            {data.queues.pending_withdrawals > 0 ? (
              <InfoBanner tone="warning">
                {`${fmtNumber(data.queues.pending_withdrawals)} çekim talebi (${fmtMoney(
                  data.queues.pending_withdrawal_minor
                )}) karar bekliyor.`}
              </InfoBanner>
            ) : null}

            <StatGrid>
              <StatTile
                label="Toplam kullanıcı"
                value={fmtNumber(data.users.total)}
                hint={`${fmtNumber(data.users.new_in_range)} yeni kayıt`}
              />
              <StatTile
                label="Son 24 saat aktif"
                value={fmtNumber(data.users.active_24h)}
                hint={`${fmtNumber(data.users.online_now)} çevrimiçi`}
                tone="accent"
              />
              <StatTile
                label="Tamamlanan görüşme"
                value={fmtNumber(data.calls.completed_in_range)}
                hint={`${fmtNumber(data.calls.total_minutes_in_range)} dk · ${fmtNumber(data.calls.started_in_range)} başlatılan`}
              />
              <StatTile
                label="Ödenen satış"
                value={fmtMoney(data.coins.paid_sales_minor)}
                hint={`${fmtCoins(data.coins.purchased_coins_sold_in_range)} satıldı`}
                tone="success"
              />
              <StatTile
                label="Görüşme harcaması"
                value={fmtCoins(data.coins.spent_in_range)}
                hint={`${fmtCoins(data.coins.refunded_in_range)} iade`}
              />
              <StatTile
                label="Komisyon"
                value={fmtMoney(data.commission.accrued_minor_in_range)}
                hint={`${fmtCoins(data.commission.accrued_coins_in_range)} karşılığı`}
              />
              <StatTile
                label="Bekleyen kazanç"
                value={fmtMoney(data.earnings.pending_minor_current)}
                hint="Platform toplamı"
              />
              <StatTile
                label="Çekilebilir kazanç"
                value={fmtMoney(data.earnings.available_minor_current)}
                hint="Platform toplamı"
                tone="success"
              />
            </StatGrid>

            <SectionTitle>Eğilimler</SectionTitle>
            <SectionCard>
              <MiniBars
                values={data.series.map((point) => Number(point.signups ?? 0))}
                color={colors.accent}
                label="Günlük yeni kayıt"
              />
              <MiniBars
                values={data.series.map((point) => Number(point.calls ?? 0))}
                color={colors.success}
                label="Günlük görüşme"
              />
              <MiniBars
                values={data.series.map((point) => Number(point.sales_minor ?? 0))}
                color={colors.coin}
                label="Günlük satış (USD)"
              />
            </SectionCard>

            <SectionTitle>Kuyruklar</SectionTitle>
            <SectionCard title="Aksiyon bekleyen işler">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ActionPill
                  label={`Çekimler (${fmtNumber(data.queues.pending_withdrawals)})`}
                  icon="cash-outline"
                  onPress={() => router.push('/admin/finance?tab=withdrawals')}
                />
                <ActionPill
                  label={`Şikayetler (${fmtNumber(data.queues.open_reports)})`}
                  icon="flag-outline"
                  tone={data.queues.open_reports > 0 ? 'danger' : 'neutral'}
                  onPress={() => router.push('/admin/moderation')}
                />
                <ActionPill
                  label={`Bekleyen KYC (${fmtNumber(data.queues.pending_kyc)})`}
                  icon="id-card-outline"
                  tone="neutral"
                  onPress={() => router.push('/admin/users')}
                />
                <ActionPill
                  label="Denetim kaydı"
                  icon="receipt-outline"
                  tone="neutral"
                  onPress={() => router.push('/admin/audit')}
                />
              </View>
              <AppText variant="small" color={colors.muted}>
                Veriler anlık hesaplanır; bakiye alanları seçilen dönemden bağımsızdır.
              </AppText>
            </SectionCard>
          </View>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
