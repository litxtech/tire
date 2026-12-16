import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fCoins, fDate, fDur, fMin, fNum, fText, ListRow, RefreshPill, rpcRange, type FinanceTabProps } from './common';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, SectionCard, SectionTitle, StatGrid, StatTile } from '@/features/admin/ui';

const GRANULARITIES = [
  { value: 'hour', label: 'Saatlik' },
  { value: 'day', label: 'Günlük' },
  { value: 'week', label: 'Haftalık' },
  { value: 'month', label: 'Aylık' },
  { value: 'year', label: 'Yıllık' },
];

function unitFormat(value: unknown, unit: string, currency = 'USD'): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '—';
  if (unit === 'minor') return fMin(n, currency);
  if (unit === 'coins') return fCoins(n);
  if (unit === 'seconds') return fDur(n);
  return fNum(n);
}

export function IncomeTab({ state }: FinanceTabProps) {
  const [granularity, setGranularity] = useState('day');
  const key = JSON.stringify([state, granularity]);
  const series = useAdminQuery(
    useCallback(
      () => fcRpc<Rec>('finance_income_series', { ...rpcRange(state), p_granularity: granularity }),
      [key],
    ),
  );
  const rankings = useAdminQuery(
    useCallback(() => fcRpc<Rec>('finance_rankings', { ...rpcRange(state), p_limit: 5 }), [key]),
  );
  const closures = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_daily_closures_list', {
          p_from: state.from,
          p_to: state.to,
          p_limit: 31,
          p_offset: 0,
        }),
      [state.from, state.to],
    ),
  );

  const buckets = useMemo(() => ((series.data?.buckets ?? []) as Rec[]).slice().reverse(), [series.data]);
  const totals = (series.data?.totals ?? {}) as Rec;
  const totalsCostStatus = String(totals.cost_status ?? totals.platform_net_status ?? '');
  const totalsMissingCost = Number(totals.fees_missing_count ?? 0) > 0 || totalsCostStatus === 'missing_cost' || totalsCostStatus === 'incomplete';
  const totalsEstimatedCost = !totalsMissingCost && (
    totalsCostStatus === 'estimated_cost'
    || totalsCostStatus === 'estimated'
    || Number(totals.fees_estimated_minor ?? 0) > 0
  );
  const netPaymentTotal = totalsMissingCost
    ? 'Eksik maliyet bilgisi'
    : totalsEstimatedCost
      ? `Tahmini: ${fMin(totals.estimated_net_payment_revenue_minor)}`
      : fMin(totals.net_payment_revenue_minor ?? 0);
  const platformNetTotal = totalsMissingCost
    ? 'Eksik maliyet bilgisi'
    : totalsEstimatedCost
      ? `Tahmini: ${fMin(totals.estimated_platform_net_earnings_minor)}`
      : fMin(totals.platform_net_earnings_minor ?? 0);

  return (
    <View style={{ gap: spacing.md }}>
      <ChipBar options={GRANULARITIES} value={granularity} onChange={setGranularity} />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill
          onPress={() => {
            series.reload();
            rankings.reload();
            closures.reload();
          }}
          loading={series.loading}
        />
      </View>

      {series.loading && !series.data ? <LoadingBlock label="Gelir serisi yükleniyor…" /> : null}
      {series.error && !series.data ? <ErrorBlock message={series.error} onRetry={series.reload} /> : null}

      {series.data ? (
        <>
          <InfoBanner>
            Tüm zamanlar seçilen saat dilimine ({state.timezone}) göre gruplanır. Coin satışı nakit tahsilat, platform coin geliri ise tüketim geliridir; ayrı ölçülerdir.
          </InfoBanner>
          <StatGrid>
            <StatTile label="Brüt ödeme" value={fMin(totals.gross_payments_minor ?? 0)} tone="accent" />
            <StatTile label="İade" value={fMin(totals.refunds_minor ?? 0)} tone="danger" />
            <StatTile label="Net ödeme geliri" value={netPaymentTotal} tone={totalsMissingCost ? 'danger' : totalsEstimatedCost ? 'accent' : 'success'} />
            <StatTile label="Görüşme komisyonu" value={fMin(totals.call_commission_minor ?? 0)} />
            <StatTile label="Platform coin geliri" value={fMin(totals.platform_coin_revenue_minor ?? 0)} />
            <StatTile label="Platform net kazancı" value={platformNetTotal} tone={totalsMissingCost ? 'danger' : totalsEstimatedCost ? 'accent' : 'default'} />
            <StatTile label="Coin satın alınan" value={fCoins(totals.coins_purchased ?? 0)} />
            <StatTile label="Coin harcanan" value={fCoins(totals.coins_spent ?? 0)} />
          </StatGrid>

          {totalsMissingCost || totalsEstimatedCost ? (
            <InfoBanner tone="warning">
              {totalsMissingCost
                ? 'Bazı ödemelerde sağlayıcı kesintisi kayıtlı değil; net ödeme geliri ve platform net kazancı kesinleşmedi. Gerçek kesinti veya ücret şeması için 9 Ödeme/İade → Ücret Kayıtları bölümünü kullanın.'
                : 'Ödeme maliyetleri ücret şemasından tahmin ediliyor; net tutarlar gerçekleşmiş sayılmaz.'}
            </InfoBanner>
          ) : null}
          <SectionTitle>Dönem dökümü</SectionTitle>
          <SectionCard>
            {buckets.length === 0 ? <EmptyBlock title="Veri yok" hint="Seçilen aralıkta gerçek işlem bulunmuyor." /> : null}
            {buckets.map((b, i) => {
              const missing = Number(b.fees_missing_count ?? 0) > 0;
              const bucketStatus = String(b.cost_status ?? '');
              const bucketEstimated = !missing && (bucketStatus === 'estimated_cost' || bucketStatus === 'estimated' || Number(b.fees_estimated_minor ?? 0) > 0);
              return (
                <ListRow
                  key={`${fText(b.bucket ?? b.date)}-${i}`}
                  title={fText(b.label ?? b.date ?? b.bucket)}
                  subtitle={`Coin satışı: ${fMin(b.coin_sales_minor)} · Görüşme kom.: ${fMin(b.call_commission_minor)} · İade: ${fMin(b.refunds_minor)}\nGörüşme: ${fNum(b.call_count)} · Coin harcanan: ${fCoins(b.coins_spent)}`}
                  right={missing ? 'Eksik maliyet' : bucketEstimated ? `Tahmini: ${fMin(b.estimated_net_payment_revenue_minor)}` : fMin(b.net_payment_revenue_minor)}
                  rightSub={`Platform net: ${missing ? 'eksik maliyet' : bucketEstimated ? `tahmini ${fMin(b.estimated_platform_net_earnings_minor)}` : fMin(b.platform_net_earnings_minor)}`}
                />
              );
            })}
          </SectionCard>
        </>
      ) : null}

      <SectionTitle>Sıralamalar (net katkı ve tüketim ayrı ölçülerdir)</SectionTitle>
      {rankings.error && !rankings.data ? <ErrorBlock message={rankings.error} onRetry={rankings.reload} /> : null}
      {rankings.data ? (
        <View style={{ gap: spacing.md }}>
          {Object.entries((rankings.data.lists ?? {}) as Record<string, Rec>).map(([listKey, list]) => {
            const rows = (list.rows ?? []) as Rec[];
            const unit = String(list.unit ?? 'count');
            return (
              <SectionCard key={listKey} title={fText(list.title)} subtitle={fText(list.definition)}>
                {rows.length === 0 ? (
                  <AppText variant="small" color={colors.textSecondary}>Bu dönemde veri yok.</AppText>
                ) : null}
                {rows.map((row, index) => {
                  const name =
                    row.username ? `@${row.username}` :
                    row.name ? String(row.name) :
                    row.agency_name ? String(row.agency_name) :
                    row.call_id ? `${row.caller_username ? `@${row.caller_username}` : '—'} → ${row.callee_username ? `@${row.callee_username}` : '—'}` :
                    row.country_code ? String(row.country_code) :
                    `#${index + 1}`;
                  const subtitle =
                    row.country_code && (row.username || row.name)
                      ? `${row.country_code}${row.status && row.status !== 'realized' ? ' · durum: ' + row.status : ''}`
                      : row.call_id
                        ? `Görüşme: ${String(row.call_id).slice(0, 8)}…`
                        : row.agency_name || row.name
                          ? undefined
                          : undefined;
                  return (
                    <ListRow
                      key={`${listKey}-${index}`}
                      title={`${row.rank ?? index + 1}. ${name}`}
                      subtitle={subtitle}
                      right={unit === 'minor' && row.status && row.status !== 'realized' ? 'Eksik maliyet' : unitFormat(row.value, unit, String(row.currency ?? 'USD'))}
                    />
                  );
                })}
              </SectionCard>
            );
          })}
          {(rankings.data.notes ?? []).length > 0 ? (
            <InfoBanner tone="warning">{((rankings.data.notes ?? []) as string[]).join(' ')}</InfoBanner>
          ) : null}
        </View>
      ) : null}

      <SectionTitle>Günlük otomatik kapanışlar</SectionTitle>
      {closures.data ? (
        <SectionCard>
          <AppText variant="small" color={colors.textSecondary}>
            {closures.data.cron_job ? `Zamanlanmış görev: ${fText((closures.data.cron_job as Rec[])[0]?.schedule)}` : 'Kapanışlar finansal gün sonunda değiştirilemez kayıt olarak saklanır.'}
          </AppText>
          {((closures.data.rows ?? []) as Rec[]).length === 0 ? (
            <EmptyBlock title="Kapanış kaydı yok" hint="Yetkili yönetici kapanışları web panelinden veya otomatik görevle oluşturulur." />
          ) : null}
          {((closures.data.rows ?? []) as Rec[]).slice(0, 31).map((row) => (
            <ListRow
              key={String(row.summary_date)}
              title={fDate(row.summary_date)}
              subtitle={`Brüt: ${fMin(row.gross_payments_minor)} · İade: ${fMin(row.refunds_minor)} · Komisyon: ${fMin(row.call_commission_minor)} · İşlem: ${fNum(row.tx_count)}`}
              right={Number(row.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fMin(row.platform_net_earnings_minor)}
              rightSub={`Kapanış: ${fDate(row.created_at)}`}
            />
          ))}
        </SectionCard>
      ) : closures.error ? (
        <ErrorBlock message={closures.error} onRetry={closures.reload} />
      ) : null}
    </View>
  );
}
