import { useCallback } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { adminRpc } from '../api';
import { fmtDateTime, fmtNumber } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  SectionCard,
  StatGrid,
  StatTile,
  StatusBadge,
} from '../ui';
import { APP_STATUS, statusMeta } from './labels';
import { RowCard, money } from './common';
import type { AgencyOverview } from './types';

export function OverviewTab({ onOpenApplication }: { onOpenApplication: (id: string) => void }) {
  const load = useCallback(() => adminRpc<AgencyOverview>('admin_agency_overview'), []);
  const query = useAdminQuery(load);
  const data = query.data;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {data ? (
        <>
          <StatGrid>
            <StatTile
              label="Bekleyen başvuru"
              value={fmtNumber(data.stats.pending_applications)}
              hint="İnceleme sırası"
              tone={data.stats.pending_applications > 0 ? 'accent' : 'default'}
            />
            <StatTile
              label="Ajans"
              value={fmtNumber(data.stats.agencies)}
              hint={`${fmtNumber(data.stats.active_agencies)} aktif`}
            />
            <StatTile label="Aktif üretici" value={fmtNumber(data.stats.active_creators)} hint="Ajanslara bağlı" />
            <StatTile
              label="Açık ödeme talebi"
              value={fmtNumber(data.stats.pending_payouts)}
              tone={data.stats.pending_payouts > 0 ? 'accent' : 'default'}
            />
            <StatTile
              label="Sahtecilik incelemesi"
              value={fmtNumber(data.stats.fraud_reviews)}
              tone={data.stats.fraud_reviews > 0 ? 'danger' : 'default'}
            />
          </StatGrid>

          <SectionCard title="Komisyon defteri" subtitle="Para birimi bazında; kurlar karıştırılmaz.">
            {data.commissions.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Henüz komisyon kaydı oluşmadı.
              </AppText>
            ) : (
              <KeyValueList
                rows={data.commissions.flatMap((row) => [
                  { label: row.currency_code, value: `Toplam ${money(row.lifetime_minor, row.currency_code)}` },
                  {
                    label: 'Bekleyen',
                    value: money(row.pending_minor, row.currency_code),
                  },
                  {
                    label: 'Kullanılabilir',
                    value: money(row.available_minor, row.currency_code),
                  },
                  {
                    label: 'Beklemede',
                    value: money(row.on_hold_minor, row.currency_code),
                  },
                ])}
              />
            )}
          </SectionCard>

          <SectionCard title="Bekleyen ödemeler" subtitle="Aktif taleplerin para birimi bazında toplamı.">
            {data.pending_payout_amounts.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Açık ödeme talebi bulunmuyor.
              </AppText>
            ) : (
              <KeyValueList
                rows={data.pending_payout_amounts.map((row) => ({
                  label: row.currency_code,
                  value: `${fmtNumber(row.count)} talep · ${money(row.total_minor, row.currency_code)}`,
                }))}
              />
            )}
          </SectionCard>

          <SectionCard title="Son 30 günün en iyi ajansları">
            {data.top_agencies_30d.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Son 30 günde komisyon oluşmadı.
              </AppText>
            ) : (
              <KeyValueList
                rows={data.top_agencies_30d.map((row) => ({
                  label: row.agency_name,
                  value: money(row.commission_minor, row.currency_code),
                }))}
              />
            )}
          </SectionCard>

          <SectionCard title="Bekleyen başvurular">
            {data.recent_applications.length === 0 ? (
              <View style={{ gap: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  İncelenecek başvuru bulunmuyor.
                </AppText>
              </View>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {data.recent_applications.map((row) => {
                  const meta = statusMeta(APP_STATUS, row.status);
                  return (
                    <RowCard
                      key={row.application_id}
                      title={row.agency_name}
                      subtitle={`${row.country_code} · ${fmtDateTime(row.submitted_at)}`}
                      right={<StatusBadge label={meta.label} tone={meta.tone} />}
                      footer={
                        <View style={{ flexDirection: 'row' }}>
                          <ActionPill
                            label="Başvuruyu aç"
                            icon="open-outline"
                            onPress={() => onOpenApplication(row.application_id)}
                          />
                        </View>
                      }
                    />
                  );
                })}
              </View>
            )}
          </SectionCard>
        </>
      ) : null}
      {query.error && data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
    </ScrollView>
  );
}
