import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { fCoins, fDate, fMin, fNum, fText, FieldInput, JsonText, ListRow, RefreshPill, rpcRange, type FinanceTabProps } from './common';
import type { FinanceDrillExtra } from './filters';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, Pager, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;

const GROUPS: { value: string; label: string }[] = [
  { value: '', label: 'Tümü' },
  { value: 'payment', label: 'Ödeme (nakit giriş)' },
  { value: 'refund', label: 'İade' },
  { value: 'coin', label: 'Coin defteri' },
  { value: 'call_charge', label: 'Görüşme ücreti' },
  { value: 'commission', label: 'Platform komisyonu' },
  { value: 'earning', label: 'Üretici kazancı' },
  { value: 'withdrawal', label: 'Para çekme' },
  { value: 'agency_commission', label: 'Ajans komisyonu' },
  { value: 'agency_payout', label: 'Ajans ödemesi' },
  { value: 'gift', label: 'Hediye' },
  { value: 'private_photo', label: 'Özel fotoğraf' },
  { value: 'subscription', label: 'VIP abonelik' },
];

const GROUP_LABEL: Record<string, string> = Object.fromEntries(GROUPS.filter((g) => g.value).map((g) => [g.value, g.label]));

export function LedgerTab({ state, drillExtra }: FinanceTabProps & { drillExtra?: FinanceDrillExtra }) {
  const [offset, setOffset] = useState(0);
  const [group, setGroup] = useState(drillExtra?.group ?? '');
  const [txnType, setTxnType] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [detail, setDetail] = useState<Rec | null>(null);
  const key = JSON.stringify([state, offset, group, txnType, minAmount, maxAmount]);

  useEffect(() => {
    logFinanceAction('view_ledger', 'finance_center', null, { section: 'ledger' });
  }, []);

  const q = useAdminQuery(
    useCallback(() => {
      const extra: Record<string, unknown> = {};
      if (group) extra.entry_group = group;
      if (txnType.trim()) extra.txn_type = txnType.trim();
      const min = minAmount.trim();
      const max = maxAmount.trim();
      if (min !== '') {
        const n = Math.round(Number(min.replace(',', '.')) * 100);
        if (Number.isFinite(n)) extra.min_amount_minor = n;
      }
      if (max !== '') {
        const n = Math.round(Number(max.replace(',', '.')) * 100);
        if (Number.isFinite(n)) extra.max_amount_minor = n;
      }
      return fcRpc<Rec>('finance_ledger', { ...rpcRange(state, extra), p_limit: LIMIT, p_offset: offset });
    }, [key]),
  );

  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;
  const byGroup = (totals.by_group ?? {}) as Record<string, Rec>;
  const range = (q.data?.range ?? {}) as Rec;
  const definitions = (q.data?.definitions ?? {}) as Rec;
  const defRows = Array.isArray(definitions.rows) ? (definitions.rows as Rec[]) : [];

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Tüm gerçek finansal hareketler (ödeme, iade, coin hareketi, görüşme ücreti, platform komisyonu, üretici kazancı, çekim, ajans komisyonu/ödeme, hediye, özel fotoğraf, abonelik) tek defter görünümünde birleşir. Kayıtlar değiştirilemez/silinmez; düzeltmeler yeni ters kayıt hareketleriyle yapılır. Bu ekranın her görüntülenmesi denetim kaydına yazılır.
      </InfoBanner>

      <ChipBar
        options={GROUPS}
        value={group}
        onChange={(value) => {
          setGroup(value);
          setOffset(0);
        }}
      />
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, minWidth: 140 }}>
          <FieldInput
            label="İşlem türü (ön ek)"
            value={txnType}
            onChangeText={(v) => {
              setTxnType(v);
              setOffset(0);
            }}
            placeholder="ör. coin_ veya payment_paid"
          />
        </View>
        <View style={{ flexGrow: 1, minWidth: 110 }}>
          <FieldInput
            label="Min tutar"
            value={minAmount}
            onChangeText={(v) => {
              setMinAmount(v);
              setOffset(0);
            }}
            placeholder="ör. 10"
            keyboardType="decimal-pad"
          />
        </View>
        <View style={{ flexGrow: 1, minWidth: 110 }}>
          <FieldInput
            label="Maks tutar"
            value={maxAmount}
            onChangeText={(v) => {
              setMaxAmount(v);
              setOffset(0);
            }}
            placeholder="ör. 500"
            keyboardType="decimal-pad"
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>

      {q.loading && !q.data ? <LoadingBlock label="Finansal defter yükleniyor…" /> : null}
      {q.error && !q.data ? <ErrorBlock message={q.error} onRetry={q.reload} /> : null}

      {q.data ? (
        <>
          <StatGrid>
            <StatTile label="Kayıt sayısı" value={fNum(totals.entry_count)} tone="accent" />
            <StatTile label="Tutar toplamı" value={fMin(totals.sum_amount_minor)} hint="Farklı gruplar işaretli (+/-) toplanır" />
            <StatTile label="Coin hareketi toplamı" value={fCoins(totals.sum_coin_amount)} hint="Tüm grupların coin kolonu" />
            <StatTile label="Aralık" value={`${fText(range.from_date)} – ${fText(range.to_date)}`} hint={fText(range.timezone)} />
          </StatGrid>

          {Object.keys(byGroup).length > 0 ? (
            <>
              <SectionTitle>Gruba göre dağılım</SectionTitle>
              <SectionCard subtitle="Bir gruba dokunarak defteri filtreleyin">
                {Object.entries(byGroup).map(([g, v]) => (
                  <ListRow
                    key={g}
                    onPress={() => {
                      setGroup(g);
                      setOffset(0);
                    }}
                    title={GROUP_LABEL[g] ?? g}
                    subtitle={`${fNum(v.count)} kayıt · Coin toplamı: ${fCoins(v.coin_amount)}`}
                    right={fMin(v.amount_minor)}
                  />
                ))}
              </SectionCard>
            </>
          ) : null}

          <SectionTitle>Finansal İşlem Defteri</SectionTitle>
          <SectionCard>
            {rows.length === 0 ? <EmptyBlock title="Defter kaydı bulunamadı" /> : null}
            {rows.map((r) => {
              const cur = fText(r.currency ?? 'USD');
              const hasAmount = r.amount_minor !== null && r.amount_minor !== undefined;
              const hasCoin = r.coin_amount !== null && r.coin_amount !== undefined;
              const extraParts: string[] = [];
              if (Number(r.commission_minor) > 0) extraParts.push(`Kom: ${fMin(r.commission_minor, cur)}`);
              if (Number(r.refund_minor) > 0) extraParts.push(`İade: ${fMin(r.refund_minor, cur)}`);
              if (Number(r.fee_minor) > 0) extraParts.push(`Kesinti: ${fMin(r.fee_minor, cur)}`);
              return (
                <ListRow
                  key={String(r.entry_id)}
                  onPress={() => setDetail(r)}
                  title={`${GROUP_LABEL[r.entry_group] ?? fText(r.entry_group)} · ${fText(r.txn_type)}`}
                  subtitle={`${fDate(r.occurred_at)} · ${fText(r.status)} · @${fText(r.user_name)} · ${fText(r.country_code)}${r.agency_name ? ` · ${fText(r.agency_name)}` : ''}\n${fText(r.description)}${extraParts.length ? `\n${extraParts.join(' · ')}` : ''}\nKaynak: ${fText(r.source)}${r.platform ? ` · ${fText(r.platform)}` : ''}${r.reference_type ? ` · ${fText(r.reference_type)}: ${String(r.reference_id ?? '').slice(0, 14)}` : ''}`}
                  right={
                    hasAmount
                      ? fMin(r.amount_minor, cur)
                      : hasCoin
                        ? `${Number(r.coin_amount) > 0 ? '+' : ''}${fCoins(r.coin_amount)}`
                        : '—'
                  }
                  rightSub={hasAmount && hasCoin ? `${Number(r.coin_amount) > 0 ? '+' : ''}${fCoins(r.coin_amount)}` : undefined}
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {defRows.length > 0 ? (
            <SectionCard title="Tanımlar">
              {defRows.map((d, i) => (
                <AppText key={`${fText(d.label)}-${i}`} variant="small" color={colors.textSecondary}>
                  {fText(d.label)}: {fText(d.description)}
                </AppText>
              ))}
            </SectionCard>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={Boolean(detail)}
        title="Defter kaydı detayı"
        subtitle={detail ? String(detail.entry_id) : undefined}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <>
            <KeyValueList
              rows={[
                { label: 'Kayıt ID', value: fText(detail.entry_id) },
                { label: 'Grup', value: GROUP_LABEL[String(detail.entry_group)] ?? fText(detail.entry_group) },
                { label: 'Zaman', value: fDate(detail.occurred_at) },
                { label: 'Kullanıcı ID', value: fText(detail.user_id) },
                { label: 'Kullanıcı', value: detail.user_name ? `@${String(detail.user_name)}` : '—' },
                { label: 'Ülke', value: fText(detail.country_code) },
                { label: 'Tür', value: fText(detail.txn_type) },
                { label: 'Kaynak', value: fText(detail.source) },
                { label: 'Tutar (minor)', value: fText(detail.amount_minor) },
                { label: 'Yüz tutar (minor)', value: fText(detail.face_amount_minor) },
                { label: 'Para birimi', value: fText(detail.currency) },
                { label: 'Coin', value: fText(detail.coin_amount) },
                { label: 'Komisyon (minor)', value: fText(detail.commission_minor) },
                { label: 'İade (minor)', value: fText(detail.refund_minor) },
                { label: 'Kesinti (minor)', value: fText(detail.fee_minor) },
                { label: 'Durum', value: fText(detail.status) },
                { label: 'Platform / sağlayıcı', value: `${fText(detail.platform)} / ${fText(detail.provider)}` },
                { label: 'İlgili görüşme ID', value: fText(detail.related_call_id) },
                { label: 'İlgili ödeme ID', value: fText(detail.related_payment_id) },
                { label: 'Referans', value: `${fText(detail.reference_type)} / ${fText(detail.reference_id)}` },
                { label: 'Ajans', value: fText(detail.agency_name ?? (detail.agency_id ? detail.agency_id : '—')) },
                { label: 'Açıklama', value: fText(detail.description) },
              ]}
            />
            <SectionCard title="Payload">
              <JsonText value={detail.payload} />
            </SectionCard>
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
