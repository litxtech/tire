import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fCoins, fDate, fDur, fMin, fNum, fText, ListRow, RefreshPill, rpcRange, type FinanceTabProps } from './common';
import type { FinanceDrillExtra } from './filters';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, Pager, SectionCard, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const SORTS = [
  { value: 'net_contribution', label: 'Doğrulanmış net katkı' },
  { value: 'coins_spent', label: 'Harcanan coin' },
  { value: 'spend_cash', label: 'Brüt nakit ödeme' },
  { value: 'purchases', label: 'Ödeme sayısı' },
  { value: 'calls', label: 'Görüşme sayısı' },
  { value: 'duration', label: 'Görüşme süresi' },
  { value: 'refunds', label: 'İade tutarı' },
  { value: 'earnings', label: 'Üretici net kazancı' },
  { value: 'ltv', label: 'Yaşam boyu değeri (LTV)' },
  { value: 'recent', label: 'Son işlem tarihi' },
  { value: 'coins_bought', label: 'Satın alınan coin' },
];

const LIMIT = 25;

export function UsersTab({ state, drillExtra }: FinanceTabProps & { drillExtra?: FinanceDrillExtra }) {
  const [sort, setSort] = useState(
    drillExtra?.sort && SORTS.some((s) => s.value === drillExtra.sort) ? drillExtra.sort : 'net_contribution',
  );
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const key = JSON.stringify([state, sort, offset]);

  const list = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_users', {
          ...rpcRange(state),
          p_sort: sort,
          p_limit: LIMIT,
          p_offset: offset,
        }),
      [key],
    ),
  );

  const detail = useAdminQuery(
    useCallback(() => {
      if (!detailId) return Promise.resolve(null as Rec | null);
      return fcRpc<Rec>('finance_user_detail', {
        p_user_id: detailId,
        ...rpcRange(state),
        p_limit: 25,
      });
    }, [detailId, key]),
    Boolean(detailId),
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const detailData = detail.data;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Coin satışı (nakit), coin bakiyesi ve harcanan coin farklı ölçülerdir; toplanmaz. Doğrulanmış net katkı yalnızca ödeme maliyetleri tamamen gerçek kayıtlarla biliniyorsa doğrulanır; eksik maliyet varsa tahmini olarak kalır.
      </InfoBanner>

      <ChipBar
        options={SORTS}
        value={sort}
        onChange={(value) => {
          setSort(value);
          setOffset(0);
        }}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={list.reload} loading={list.loading} />
      </View>

      {list.loading && !list.data ? <LoadingBlock label="Kullanıcı finansları yükleniyor…" /> : null}
      {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}

      {list.data ? (
        <>
          <AppText variant="small" color={colors.textSecondary}>
            {fText(list.data.range?.from_date)} – {fText(list.data.range?.to_date)} · {fText(list.data.range?.timezone)} · Toplam {fNum(list.data.total_count)} kullanıcı
          </AppText>
          <SectionCard>
            {rows.length === 0 ? (
              <EmptyBlock title="Kullanıcı bulunamadı" hint="Seçilen filtrelerle eşleşen finansal hareket yok." />
            ) : null}
            {rows.map((r, index) => {
              const netVerified =
                r.verified_net_contribution_status === 'complete' || r.verified_net_contribution_status === 'verified';
              return (
                <ListRow
                  key={`${String(r.user_id)}-${index}`}
                  onPress={() => setDetailId(String(r.user_id))}
                  title={`@${fText(r.username)} · ${fText(r.country_code)}`}
                  subtitle={`Brüt ödeme: ${fMin(r.gross_payments_minor)} (${fNum(r.payment_count)} ödeme) · İade: ${fMin(r.refunds_minor)}\nCoin: alınan ${fNum(r.coins_purchased)} · harcanan ${fNum(r.coins_spent)} · bonus ${fNum(r.coins_bonus)}\nGörüşme: ${fNum(r.call_count_total)} · ${fDur(r.call_duration_seconds)} · Üretici net: ${fMin(r.creator_net_minor)}${r.agency_name ? ` · Ajans: ${fText(r.agency_name)}` : ''}`}
                  right={netVerified ? fMin(r.verified_net_contribution_minor) : 'Eksik maliyet'}
                  rightSub={`Net katkı · LTV: ${fMin(r.ltv_gross_paid_minor)} · Son: ${r.last_transaction_at ? fDate(r.last_transaction_at) : '—'}`}
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {list.data.definitions ? (
            <SectionCard title="Tanımlar">
              {Object.entries(list.data.definitions as Record<string, string>).map(([k, v]) => (
                <AppText key={k} variant="small" color={colors.textSecondary}>
                  {k}: {v}
                </AppText>
              ))}
            </SectionCard>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={Boolean(detailId)}
        title={`Kullanıcı finansal detayı${detailData?.profile?.username ? ` · @${detailData.profile.username}` : ''}`}
        subtitle={`${state.from} – ${state.to} · ${state.timezone} · Görüntüleme denetim kaydına yazılır`}
        onClose={() => setDetailId(null)}
      >
        {detail.loading && !detail.data ? <LoadingBlock label="Kullanıcı detayı yükleniyor…" /> : null}
        {detail.error && !detail.data ? <ErrorBlock message={detail.error} onRetry={detail.reload} /> : null}
        {detailData ? (() => {
          const p = (detailData.profile ?? {}) as Rec;
          const f = (detailData.financials ?? {}) as Rec;
          const cw = detailData.coin_wallet as Rec | null;
          const ew = detailData.earnings_wallet as Rec | null;
          const ag = detailData.agency as Rec | null;
          const trend = (detailData.monthly_trend ?? []) as Rec[];
          const transactions = (detailData.recent_transactions ?? []) as Rec[];
          const calls = (detailData.recent_calls ?? []) as Rec[];
          const defs = (detailData.definitions ?? {}) as Record<string, string>;
          return (
            <>
              <KeyValueList
                rows={[
                  { label: 'Kullanıcı ID', value: fText(p.id ?? detailId) },
                  { label: 'Kullanıcı adı', value: `@${fText(p.username)}` },
                  { label: 'Public ID', value: fText(p.public_id) },
                  { label: 'Kayıt tarihi', value: p.created_at ? fDate(p.created_at) : '—' },
                  { label: 'Ülke', value: fText(p.country_code) },
                  { label: 'Kimlik doğrulama', value: p.identity_verified ? 'Doğrulandı' : 'Doğrulanmadı' },
                  {
                    label: 'Ajans bağlantısı',
                    value: ag ? `${fText(ag.agency_name ?? ag.agency_id)} · ${fText(ag.creator_status)}${ag.contract_status ? ` / ${ag.contract_status}` : ''}` : 'Ajans bağlantısı yok',
                  },
                  { label: 'Son işlem tarihi', value: f.last_transaction_at ? fDate(f.last_transaction_at) : '—' },
                ]}
              />

              <StatGrid>
                <StatTile label="Brüt ödeme" value={fMin(f.gross_payments_minor)} hint={`${fNum(f.payment_count)} ödeme`} tone="accent" />
                <StatTile label="İade" value={fMin(f.refunds_minor)} hint={`${fNum(f.refund_count)} iade`} />
                <StatTile
                  label="Net ödeme katkısı"
                  value={f.net_payment_status === 'complete' ? fMin(f.net_payment_contribution_minor) : 'Eksik maliyet'}
                  hint={`Kesinti gerçek ${fMin(f.fees_known_minor)} / tahmini ${fMin(f.fees_estimated_minor)} · eksik ${fNum(f.fees_missing_count)}`}
                  tone={f.net_payment_status === 'complete' ? 'success' : 'danger'}
                />
                <StatTile
                  label="Doğrulanmış net katkı"
                  value={
                    f.verified_net_contribution_status === 'complete' || f.verified_net_contribution_status === 'verified'
                      ? fMin(f.verified_net_contribution_minor)
                      : 'Eksik maliyet'
                  }
                  hint={`Görüşme kom. ${fMin(f.caller_call_platform_commission_minor)} · Hediye ${fMin(f.gift_value_minor)} · Çerçeve ${fMin(f.frame_value_minor)} · Fotoğraf ${fMin(f.photo_commission_value_minor)}`}
                />
                <StatTile label="Satın alınan coin" value={fCoins(f.coins_purchased)} hint={`Bonus: ${fCoins(f.coins_bonus)} · Ödül: ${fCoins(f.coins_rewards)} · Yönetici düz.: ${fCoins(f.coins_admin_adjustment_net)}`} />
                <StatTile label="Harcanan coin" value={fCoins(f.coins_spent)} hint={`Görüşme ${fCoins(f.call_spend_coins)} · Hediye ${fCoins(f.gift_spend_coins)} · Çerçeve ${fCoins(f.frame_spend_coins)} · Fotoğraf ${fCoins(f.photo_spend_coins)}`} />
                <StatTile label="Kazanılan coin (fotoğraf)" value={fCoins(f.coins_earned_sales)} />
                <StatTile label="Görüşme / süre" value={`${fNum(f.call_count_total)} / ${fDur(f.call_duration_seconds)}`} hint={`Arayan ${fNum(f.call_count_caller)} · Aranan ${fNum(f.call_count_callee)}`} />
                <StatTile label="İçerik üretici net kazancı" value={fMin(f.creator_net_minor)} hint={`Brüt ${fMin(f.creator_gross_minor)} · Platform kom. ${fMin(f.creator_platform_commission_minor)} · Bekleyen ${fMin(f.creator_pending_minor)} · Kullanılabilir ${fMin(f.creator_available_minor)}`} />
                <StatTile label="Ajans komisyonu" value={fMin(f.agency_commission_minor)} />
                <StatTile label="LTV (yaşam boyu değeri)" value={fMin(f.ltv_gross_paid_minor)} hint={`Net ${fMin(f.ltv_net_paid_minor)} · İade ${fMin(f.ltv_refunds_minor)} · İlk ${fDate(f.ltv_first_paid_at)} · Son ${fDate(f.ltv_last_paid_at)} · ${fText(f.ltv_status)}`} />
              </StatGrid>

              <SectionCard title="Coin cüzdanı">
                {cw ? (
                  <KeyValueList
                    rows={[
                      { label: 'Satın alınan', value: fNum(cw.purchased_coins) },
                      { label: 'Bonus', value: fNum(cw.bonus_coins) },
                      { label: 'Toplam', value: fNum(cw.total_coins) },
                      { label: 'Harcanan', value: fNum(cw.spent_coins) },
                      { label: 'Güncelleme', value: cw.updated_at ? fDate(cw.updated_at) : '—' },
                    ]}
                  />
                ) : (
                  <AppText variant="small" color={colors.textSecondary}>Cüzdan kaydı yok</AppText>
                )}
              </SectionCard>

              <SectionCard title="Kazanç cüzdanı">
                {ew ? (
                  <KeyValueList
                    rows={[
                      { label: 'Para birimi', value: fText(ew.currency ?? 'USD') },
                      { label: 'Bekleyen', value: fMin(ew.pending_minor, fText(ew.currency ?? 'USD')) },
                      { label: 'Kullanılabilir', value: fMin(ew.available_minor, fText(ew.currency ?? 'USD')) },
                      { label: 'İşlemde', value: fMin(ew.in_transaction_minor, fText(ew.currency ?? 'USD')) },
                      { label: 'Çekilen', value: fMin(ew.withdrawn_minor, fText(ew.currency ?? 'USD')) },
                      { label: 'Güncelleme', value: ew.updated_at ? fDate(ew.updated_at) : '—' },
                    ]}
                  />
                ) : (
                  <AppText variant="small" color={colors.textSecondary}>Kazanç cüzdanı kaydı yok</AppText>
                )}
              </SectionCard>

              <SectionCard title="Aylık gelişim (son 12 ay)" subtitle="Brüt ödeme + platform coin tüketim geliri (ayrı bileşenlerdir)">
                {trend.length === 0 ? (
                  <AppText variant="small" color={colors.textSecondary}>Veri yok</AppText>
                ) : (
                  trend.map((b, i) => (
                    <ListRow
                      key={`${fText(b.bucket ?? b.label)}-${i}`}
                      title={fText(b.label ?? b.bucket)}
                      subtitle={`Coin tüketim geliri: ${fMin(b.platform_coin_revenue_minor)}`}
                      right={fMin(b.gross_payments_minor)}
                    />
                  ))
                )}
              </SectionCard>

              <SectionCard title={`Son görüşmeler (${calls.length})`}>
                {calls.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Görüşme yok</AppText> : null}
                {calls.map((r) => (
                  <ListRow
                    key={String(r.call_id)}
                    title={`@${fText(r.caller_username)} → @${fText(r.callee_username)}`}
                    subtitle={`${fDate(r.created_at)} · ${fText(r.status)}${r.end_reason ? ` / ${fText(r.end_reason)}` : ''} · ${fDur(r.duration_seconds)}\nCoin (tahsil/hesap): ${fNum(r.charged_coins)} / ${fNum(r.computed_coins)}`}
                    right={fMin(r.commission_minor, fText(r.currency ?? 'USD'))}
                    rightSub={`Platform kom. · Üretici net: ${fMin(r.creator_net_minor, fText(r.currency ?? 'USD'))}`}
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Kronolojik finansal hareketler (${transactions.length})`} subtitle="Salt okunur defter kayıtları; en yeni üstte">
                {transactions.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Hareket yok</AppText> : null}
                {transactions.map((r, i) => (
                  <ListRow
                    key={`${fText(r.entry_id)}-${i}`}
                    title={`${fText(r.entry_group)} · ${fText(r.txn_type)}`}
                    subtitle={`${fDate(r.occurred_at)} · ${fText(r.status)} · ${fText(r.description)}`}
                    right={
                      r.amount_minor !== null && r.amount_minor !== undefined
                        ? fMin(r.amount_minor, fText(r.currency ?? 'USD'))
                        : r.coin_amount !== null && r.coin_amount !== undefined
                          ? `${Number(r.coin_amount) > 0 ? '+' : ''}${fCoins(r.coin_amount)}`
                          : '—'
                    }
                    rightSub={r.amount_minor !== null && r.amount_minor !== undefined && r.coin_amount !== null && r.coin_amount !== undefined ? `${Number(r.coin_amount) > 0 ? '+' : ''}${fCoins(r.coin_amount)}` : undefined}
                  />
                ))}
              </SectionCard>

              {defs.verified_net_contribution || defs.privacy ? (
                <SectionCard title="Tanımlar">
                  {defs.verified_net_contribution ? (
                    <AppText variant="small" color={colors.textSecondary}>Doğrulanmış net katkı: {defs.verified_net_contribution}</AppText>
                  ) : null}
                  {defs.privacy ? (
                    <AppText variant="small" color={colors.textSecondary}>Gizlilik: {defs.privacy}</AppText>
                  ) : null}
                </SectionCard>
              ) : null}
            </>
          );
        })() : null}
      </Sheet>
    </View>
  );
}
