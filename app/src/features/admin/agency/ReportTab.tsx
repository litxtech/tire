import { useCallback, useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { adminRpc } from '../api';
import { fmtNumber, isoDaysAgo } from '../format';
import { useAdminQuery } from '../hooks';
import { ChipBar, ErrorBlock, KeyValueList, LoadingBlock, SectionCard, StatGrid, StatTile } from '../ui';
import { RowCard, money } from './common';
import type { AgencyReport } from './types';

const RANGES = [
  { value: '7', label: 'Son 7 gün' },
  { value: '30', label: 'Son 30 gün' },
  { value: '90', label: 'Son 90 gün' },
];

export function ReportTab() {
  const [range, setRange] = useState('30');
  const days = Number(range) || 30;

  const load = useCallback(
    () =>
      adminRpc<AgencyReport>('admin_agency_report', {
        p_from: isoDaysAgo(days).slice(0, 10),
        p_to: isoDaysAgo(0).slice(0, 10),
      }),
    [days]
  );
  const query = useAdminQuery(load);

  const totals = useMemo(() => {
    if (!query.data) return { referrals: 0, qualified: 0 };
    return query.data.daily.reduce(
      (acc, row) => ({ referrals: acc.referrals + row.referrals, qualified: acc.qualified + row.qualified }),
      { referrals: 0, qualified: 0 }
    );
  }, [query.data]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      <ChipBar options={RANGES} value={range} style={{ flexGrow: 0 }} onChange={setRange} />
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data ? (
        <>
          <StatGrid>
            <StatTile label="Atıf" value={fmtNumber(totals.referrals)} hint="Aralıkta atfedilen" />
            <StatTile
              label="Niteliğe ulaşan"
              value={fmtNumber(totals.qualified)}
              hint="Komisyon doğuran olay"
              tone="success"
            />
            <StatTile label="Ülke" value={fmtNumber(query.data.countries.length)} hint="Atıf olan ülke" />
          </StatGrid>

          <RowCard
            title="Ülke kırılımı"
            subtitle={`${query.data.from} → ${query.data.to}`}
            footer={
              query.data.countries.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kayıt yok.
                </AppText>
              ) : (
                <KeyValueList
                  rows={query.data.countries.map((row) => ({
                    label: row.country_code,
                    value: `Ajans ${fmtNumber(row.agencies)} · Atıf ${fmtNumber(row.referrals)} · Nitelik ${fmtNumber(
                      row.qualified
                    )}`,
                  }))}
                />
              )
            }
          />

          <RowCard
            title="Para birimi bakiyeleri"
            subtitle="Bekleyen / kullanılabilir / beklemede"
            footer={
              query.data.currencies.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kayıt yok.
                </AppText>
              ) : (
                <KeyValueList
                  rows={query.data.currencies.map((row) => ({
                    label: row.currency_code,
                    value: `${money(row.pending_minor, row.currency_code)} / ${money(
                      row.available_minor,
                      row.currency_code
                    )} / ${money(row.on_hold_minor, row.currency_code)}`,
                  }))}
                />
              )
            }
          />

          <RowCard
            title="En yüksek komisyonlu ajanslar"
            footer={
              query.data.top_agencies.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kayıt yok.
                </AppText>
              ) : (
                <KeyValueList
                  rows={query.data.top_agencies.map((row) => ({
                    label: row.agency_name,
                    value: money(row.commission_minor, row.currency_code),
                  }))}
                />
              )
            }
          />

          <RowCard
            title="Ödemeler"
            subtitle="Talep / toplam / ödenen"
            footer={
              query.data.payouts.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kayıt yok.
                </AppText>
              ) : (
                <KeyValueList
                  rows={query.data.payouts.map((row) => ({
                    label: row.currency_code,
                    value: `${fmtNumber(row.count)} · ${money(row.total_minor, row.currency_code)} · ${fmtNumber(
                      row.paid_count
                    )} ödendi ${money(row.paid_minor, row.currency_code)}`,
                  }))}
                />
              )
            }
          />

          <SectionCard title="Günlük" subtitle="Tarih · Atıf · Nitelik · Komisyon">
            {query.data.daily.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Kayıt yok.
              </AppText>
            ) : (
              <KeyValueList
                rows={query.data.daily.map((row) => ({
                  label: row.date,
                  value: `${fmtNumber(row.referrals)} · ${fmtNumber(row.qualified)} · ${money(
                    row.commission_minor,
                    row.currency_code
                  )}`,
                }))}
              />
            )}
          </SectionCard>
        </>
      ) : null}
      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
    </ScrollView>
  );
}
