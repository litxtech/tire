import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fDate, fMin, fNum, fText, ListRow, RefreshPill, rpcRange, type FinanceTabProps } from './common';
import { EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, Pager, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;

export function AgenciesTab({ state }: FinanceTabProps) {
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const key = JSON.stringify([state, offset]);
  const rangeKey = JSON.stringify([state.from, state.to, state.timezone, state]);

  const list = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_agencies', {
          p_from: state.from,
          p_to: state.to,
          p_timezone: state.timezone,
          p_filters: rpcRange(state).p_filters,
          p_limit: LIMIT,
          p_offset: offset,
        }),
      [key],
    ),
  );

  const detail = useAdminQuery(
    useCallback(() => {
      if (!detailId) return Promise.resolve(null as Rec | null);
      return fcRpc<Rec>('finance_agency_detail', {
        p_agency_id: detailId,
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
      });
    }, [detailId, rangeKey]),
    Boolean(detailId),
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;
  const detailData = detail.data;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Ajanslar yalnızca kendi yetkileri kapsamındaki gelirlerini görür. Bu ekranda yalnızca ulaşılan gerçekleşmiş/tahakkuk etmiş ajans komisyonları, ödenen ve bekleyen ödemeler ve cüzdan bakiyeleri raporlanır.
      </InfoBanner>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={list.reload} loading={list.loading} />
      </View>

      {list.loading && !list.data ? <LoadingBlock label="Ajans gelirleri yükleniyor…" /> : null}
      {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}

      {list.data ? (
        <>
          <StatGrid>
            <StatTile label="Ajans sayısı" value={fNum(totals.agency_count)} hint={`${fNum(totals.active_members)} aktif üye / ${fNum(totals.total_members)} toplam`} tone="accent" />
            <StatTile label="Tahakkuk eden komisyon" value={fMin(totals.accrued_commission_minor)} tone="success" />
            <StatTile label="Bekleyen komisyon" value={fMin(totals.pending_commission_minor)} tone={Number(totals.pending_commission_minor) > 0 ? 'danger' : 'default'} />
            <StatTile label="Ödenen komisyon" value={fMin(totals.paid_commission_minor)} />
            <StatTile label="İptal edilen" value={fMin(totals.reversed_commission_minor)} />
            <StatTile label="Ödenen / bekleyen payout" value={`${fMin(totals.paid_payouts_minor)} / ${fMin(totals.pending_payouts_minor)}`} />
            <StatTile label="Cüzdan kullanılabilir" value={fMin(totals.wallet_available_minor)} />
          </StatGrid>

          <SectionTitle>Ajans geliri ve performansı</SectionTitle>
          <SectionCard>
            {rows.length === 0 ? <EmptyBlock title="Ajans bulunamadı" /> : null}
            {rows.map((r) => {
              const top = (r.top_creators ?? []) as Rec[];
              return (
                <ListRow
                  key={String(r.agency_id)}
                  onPress={() => setDetailId(String(r.agency_id))}
                  title={`${fText(r.name)} · ${fText(r.country_code)} · ${fText(r.status)}`}
                  subtitle={`Üye: ${fNum(r.active_members)} aktif / ${fNum(r.total_members)} toplam · Uygun taban: ${fMin(r.eligible_base_minor)}\nBekleyen: ${fMin(r.pending_commission_minor)} · Ödenen: ${fMin(r.paid_commission_minor)} · İptal: ${fMin(r.reversed_commission_minor)}\nPayout ödenen: ${fMin(r.paid_payouts_minor)} · bekleyen: ${fMin(r.pending_payouts_minor)} · ${fNum(r.payout_count)} işlem${top.length ? `\nÖne çıkan üretici: @${fText(top[0].username)} · ${fMin(top[0].commission_minor)}` : ''}`}
                  right={fMin(r.accrued_commission_minor)}
                  rightSub={`Tahakkuk · Cüzdan: ${fMin(r.wallet_available_minor)}`}
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      ) : null}

      <Sheet
        visible={Boolean(detailId)}
        title={`Ajans finansal detayı${detailData?.agency?.name ? ` · ${String(detailData.agency.name)}` : ''}`}
        subtitle={`${state.from} – ${state.to} · ${state.timezone}`}
        onClose={() => setDetailId(null)}
      >
        {detail.loading && !detail.data ? <LoadingBlock label="Ajans detayı yükleniyor…" /> : null}
        {detail.error && !detail.data ? <ErrorBlock message={detail.error} onRetry={detail.reload} /> : null}
        {detailData ? (() => {
          const a = (detailData.agency ?? {}) as Rec;
          const wallets = (detailData.wallets ?? []) as Rec[];
          const trend = (detailData.monthly_trend ?? []) as Rec[];
          const ledger = (detailData.recent_ledger ?? []) as Rec[];
          const payouts = (detailData.recent_payouts ?? []) as Rec[];
          const members = (detailData.members ?? []) as Rec[];
          const defs = (detailData.definitions ?? {}) as Record<string, string>;
          return (
            <>
              <KeyValueList
                rows={[
                  { label: 'Ajans ID', value: fText(a.agency_id ?? detailId) },
                  { label: 'Ad / slug', value: `${fText(a.name)} / ${fText(a.slug)}` },
                  { label: 'Ticari ad', value: fText(a.legal_name) },
                  { label: 'Durum', value: `${fText(a.status)} · doğrulama: ${fText(a.verification_status)}` },
                  { label: 'Ülke / faaliyet ülkeleri', value: `${fText(a.country_code)} / ${Array.isArray(a.operating_countries) ? a.operating_countries.join(', ') : fText(a.operating_countries)}` },
                  { label: 'Seviye', value: fText(a.agency_level) },
                  { label: 'Üye', value: `${fNum(a.active_members)} aktif / ${fNum(a.total_members)} toplam` },
                  { label: 'Tahakkuk / bekleyen / ödenen / iptal', value: `${fMin(a.accrued_commission_minor)} / ${fMin(a.pending_commission_minor)} / ${fMin(a.paid_commission_minor)} / ${fMin(a.reversed_commission_minor)}` },
                  { label: 'Payout ödenen / bekleyen', value: `${fMin(a.paid_payouts_minor)} / ${fMin(a.pending_payouts_minor)}` },
                ]}
              />

              <SectionCard title="Cüzdanlar">
                {wallets.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Cüzdan kaydı yok</AppText> : null}
                {wallets.map((r, i) => {
                  const cur = fText(r.currency_code ?? r.currency ?? 'USD');
                  return (
                    <ListRow
                      key={`${cur}-${i}`}
                      title={cur}
                      subtitle={`Kullanılabilir: ${fMin(r.available_balance_minor, cur)} · Bekleyen: ${fMin(r.pending_balance_minor, cur)}\nBloke: ${fMin(r.on_hold_balance_minor, cur)} · Yaşam boyu ödenen: ${fMin(r.lifetime_paid_minor, cur)}`}
                    />
                  );
                })}
              </SectionCard>

              <SectionCard title="Aylık trend">
                {trend.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Veri yok</AppText> : null}
                {trend.map((t, i) => (
                  <ListRow
                    key={`${fText(t.month)}-${i}`}
                    title={fText(t.month)}
                    subtitle={`Ödenen: ${fMin(t.paid_minor)} · ${fNum(t.entry_count)} kayıt`}
                    right={fMin(t.accrued_minor)}
                    rightSub="Tahakkuk"
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Son defter kayıtları (${ledger.length})`}>
                {ledger.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Defter kaydı yok</AppText> : null}
                {ledger.map((r) => (
                  <ListRow
                    key={String(r.id)}
                    title={`@${fText(r.creator_username)} · ${fText(r.commission_type)} / ${fText(r.source_type)}`}
                    subtitle={`${fDate(r.created_at)} · ${fText(r.ledger_status)} · brüt ${fMin(r.gross_amount_minor, fText(r.currency_code ?? 'USD'))} · oran ${fNum(r.commission_rate_bps)} bps`}
                    right={fMin(r.commission_amount_minor, fText(r.currency_code ?? 'USD'))}
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Son payout işlemleri (${payouts.length})`}>
                {payouts.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Payout yok</AppText> : null}
                {payouts.map((r) => (
                  <ListRow
                    key={String(r.id)}
                    title={`${fText(r.payout_status)} · ${fText(r.payout_method)} / ${fText(r.payout_provider)}`}
                    subtitle={`Talep: ${fDate(r.requested_at)} · İşlem: ${fDate(r.processed_at)} · Referans: ${fText(r.payout_reference)}`}
                    right={fMin(r.amount_minor, fText(r.currency_code ?? 'USD'))}
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Üyeler (${members.length})`}>
                {members.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Üye yok</AppText> : null}
                {members.map((r) => (
                  <ListRow
                    key={String(r.membership_id)}
                    title={`@${fText(r.username)}`}
                    subtitle={`${fText(r.creator_status)} / ${fText(r.contract_status)} · özel: ${r.exclusive ? 'Evet' : 'Hayır'} · başlangıç ${fDate(r.start_date)} · bitiş ${r.end_date ? fDate(r.end_date) : '—'}`}
                  />
                ))}
              </SectionCard>

              {Object.keys(defs).length > 0 ? (
                <SectionCard title="Tanımlar">
                  {Object.entries(defs).map(([k, v]) => (
                    <AppText key={k} variant="small" color={colors.textSecondary}>
                      {k}: {typeof v === 'string' ? v : JSON.stringify(v)}
                    </AppText>
                  ))}
                </SectionCard>
              ) : null}
            </>
          );
        })() : null}
      </Sheet>
    </View>
  );
}
