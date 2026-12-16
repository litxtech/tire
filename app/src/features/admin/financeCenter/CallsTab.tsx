import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fCoins, fDate, fDur, fMin, fNum, fText, FieldInput, JsonText, ListRow, RefreshPill, rpcRange, TonePill, type FinanceTabProps } from './common';
import { EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, Pager, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;

export function CallsTab({ state }: FinanceTabProps) {
  const [offset, setOffset] = useState(0);
  const [userA, setUserA] = useState('');
  const [userB, setUserB] = useState('');
  const [pairError, setPairError] = useState<string | null>(null);
  const [detailCallId, setDetailCallId] = useState<string | null>(null);

  const a = userA.trim();
  const b = userB.trim();
  const pairValid = Boolean(a && b && a !== b);
  const key = JSON.stringify([state, offset, a, b]);

  const list = useAdminQuery(
    useCallback(() => {
      const extra: Record<string, unknown> = {};
      if (a && b && a !== b) {
        extra.user_a = a;
        extra.user_b = b;
      }
      return fcRpc<Rec>('finance_calls', {
        ...rpcRange(state, extra),
        p_limit: LIMIT,
        p_offset: offset,
      });
    }, [key]),
  );

  const detail = useAdminQuery(
    useCallback(() => {
      if (!detailCallId) return Promise.resolve(null as Rec | null);
      return fcRpc<Rec>('finance_call_detail', { p_call_id: detailCallId });
    }, [detailCallId]),
    Boolean(detailCallId),
  );

  const applyPair = () => {
    if ((a && !b) || (!a && b)) {
      setPairError('İki kullanıcı ID’si birlikte girilmelidir (arayan + karşı tarafın profil ID’si).');
      return;
    }
    if (a && b && a === b) {
      setPairError('Aynı kullanıcı iki taraf olarak girilemez.');
      return;
    }
    setPairError(null);
    setOffset(0);
    list.reload();
  };

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;
  const detailData = detail.data;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Gizlilik kuralı: Görüşmelerin sesi, görüntüsü veya özel mesaj içerikleri bu finansal raporlama sisteminde tutulmaz ve gösterilmez. Yalnızca görüşme metadata’sı (taraflar, zaman, süre, durum) ve finansal hareketler listelenir. Görüşme çifti sorgusu denetim kaydına yazılır.
      </InfoBanner>

      <SectionCard title="İki kullanıcı arasındaki görüşmeler" subtitle="Yalnızca iki geçerli profil UUID’si girildiğinde uygulanır.">
        <FieldInput label="Kullanıcı A (profil ID)" value={userA} onChangeText={setUserA} placeholder="uuid" />
        <FieldInput label="Kullanıcı B (profil ID)" value={userB} onChangeText={setUserB} placeholder="uuid" />
        {pairError ? (
          <AppText variant="small" color={colors.danger}>{pairError}</AppText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Button label="Görüşmeleri getir" variant="primary" onPress={applyPair} />
          <Button
            label="Çift filtresini temizle"
            variant="secondary"
            onPress={() => {
              setUserA('');
              setUserB('');
              setPairError(null);
              setOffset(0);
            }}
          />
        </View>
        {pairValid ? (
          <TonePill label="Çift filtresi etkin" tone="accent" />
        ) : null}
      </SectionCard>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={list.reload} loading={list.loading} />
      </View>

      {list.loading && !list.data ? <LoadingBlock label="Görüşme işlemleri yükleniyor…" /> : null}
      {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}

      {list.data ? (
        <>
          <StatGrid>
            <StatTile label="Görüşme sayısı" value={fNum(totals.call_count)} hint={`${fNum(totals.answered_count)} cevaplanan`} tone="accent" />
            <StatTile label="Tahsil / hesaplanan coin" value={`${fNum(totals.total_charged_coins)} / ${fNum(totals.total_computed_coins)}`} hint={`Eksik: ${fNum(totals.total_shortfall_coins)} coin`} />
            <StatTile label="Toplam süre" value={fDur(totals.total_duration_seconds)} hint={`Faturalanan: ${fDur(totals.total_billed_seconds)}`} />
            <StatTile label="Brüt görüşme tutarı" value={fMin(totals.total_gross_minor)} hint={`${fNum(totals.charged_call_count)} ücretlendirilen · ${fNum(totals.uncharged_answered_count)} ücretsiz cevaplanan`} />
            <StatTile label="Platform komisyonu" value={fMin(totals.total_commission_minor)} hint={`${fCoins(totals.total_commission_coins)}`} tone="success" />
            <StatTile label="Üretici net kazancı" value={fMin(totals.total_creator_net_minor)} />
            <StatTile label="Ajans komisyonu" value={fMin(totals.total_agency_commission_minor)} />
          </StatGrid>

          <SectionTitle>Görüşme işlemleri</SectionTitle>
          <SectionCard>
            {rows.length === 0 ? (
              <EmptyBlock title="Görüşme bulunamadı" hint="Seçilen filtrelerle eşleşen görüşme işlemi yok." />
            ) : null}
            {rows.map((r) => (
              <ListRow
                key={String(r.call_id)}
                onPress={() => setDetailCallId(String(r.call_id))}
                title={`@${fText(r.caller_username)} → @${fText(r.callee_username)}`}
                subtitle={`${fDate(r.created_at)} · ${fText(r.call_status)}${r.end_reason ? ` · ${fText(r.end_reason)}` : ''} · ${fDur(r.duration_seconds)}\nCoin tahsil/hesap: ${fNum(r.charged_coins)} / ${fNum(r.computed_coins)}${Number(r.shortfall_coins) > 0 ? ` · eksik ${fNum(r.shortfall_coins)}` : ''}`}
                right={fMin(r.gross_minor, fText(r.currency ?? 'USD'))}
                rightSub={`Kom: ${fMin(r.commission_minor, fText(r.currency ?? 'USD'))} · Üretici: ${fMin(r.creator_net_minor, fText(r.currency ?? 'USD'))}${Number(r.agency_commission_minor) > 0 ? ` · Ajans: ${fMin(r.agency_commission_minor, fText(r.currency ?? 'USD'))}` : ''}`}
              />
            ))}
          </SectionCard>
          <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          <AppText variant="small" color={colors.textSecondary}>
            {fText(list.data.privacy_note ?? 'Yalnızca metadata ve finansal hareketler.')}
          </AppText>
        </>
      ) : null}

      <Sheet
        visible={Boolean(detailCallId)}
        title="Görüşme işlem detayı"
        subtitle="Metadata + finansal hareketler · Görüntüleme denetim kaydına yazılır"
        onClose={() => setDetailCallId(null)}
      >
        {detail.loading && !detail.data ? <LoadingBlock label="Görüşme detayı yükleniyor…" /> : null}
        {detail.error && !detail.data ? <ErrorBlock message={detail.error} onRetry={detail.reload} /> : null}
        {detailData ? (() => {
          const c = (detailData.call ?? {}) as Rec;
          const caller = (c.caller ?? {}) as Rec;
          const callee = (c.callee ?? {}) as Rec;
          const charge = detailData.charge as Rec | null;
          const earnings = detailData.earnings as Rec | null;
          const commission = detailData.commission as Rec | null;
          const agencyCommissions = (detailData.agency_commissions ?? []) as Rec[];
          const coinLedger = (detailData.coin_ledger ?? []) as Rec[];
          const events = (detailData.events ?? []) as Rec[];
          return (
            <>
              <InfoBanner>{fText(detailData.privacy_note ?? 'Ses, görüntü ve mesaj içeriği raporlanmaz.')}</InfoBanner>
              <KeyValueList
                rows={[
                  { label: 'Görüşme ID', value: fText(c.call_id ?? detailCallId) },
                  { label: 'Oda', value: fText(c.room_name) },
                  { label: 'Durum / bitirme', value: `${fText(c.status)}${c.end_reason ? ` / ${fText(c.end_reason)}` : ''}` },
                  { label: 'Başlangıç', value: fDate(c.created_at) },
                  { label: 'Cevaplama', value: fDate(c.answered_at) },
                  { label: 'Bitiş', value: fDate(c.ended_at) },
                  { label: 'Süre', value: `${fDur(c.duration_seconds)} · faturalanan ${fDur(c.billed_seconds)}` },
                  { label: 'Dakika ücreti', value: `${fNum(c.price_per_minute)} coin` },
                  { label: 'Hesap / tahsil / eksik', value: `${fNum(c.computed_coins)} / ${fNum(c.charged_coins)} / ${fNum(c.shortfall_coins)}` },
                  { label: 'Faturalama durumu', value: fText(c.billing_status) },
                  { label: 'Arayan (başlatan)', value: `@${fText(caller.username)} · ${fText(caller.public_id)} · ${fText(caller.country_code)}` },
                  { label: 'Karşı taraf (aranan)', value: `@${fText(callee.username)} · ${fText(callee.public_id)} · ${fText(callee.country_code)}` },
                ]}
              />

              <SectionCard title="Ücret kaydı (call_charges)">
                {charge ? <JsonText value={charge} /> : <AppText variant="small" color={colors.textSecondary}>Ücret kaydı yok</AppText>}
              </SectionCard>
              <SectionCard title="Kazanç kaydı (earnings_ledger)">
                {earnings ? <JsonText value={earnings} /> : <AppText variant="small" color={colors.textSecondary}>Kazanç kaydı yok</AppText>}
              </SectionCard>
              <SectionCard title="Komisyon kaydı (commission_ledger)">
                {commission ? <JsonText value={commission} /> : <AppText variant="small" color={colors.textSecondary}>Komisyon kaydı yok</AppText>}
              </SectionCard>

              <SectionCard title={`Ajans komisyonları (${agencyCommissions.length})`}>
                {agencyCommissions.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Ajans komisyonu yok</AppText> : null}
                {agencyCommissions.map((r, i) => (
                  <ListRow
                    key={`${fText(r.id)}-${i}`}
                    title={fText(r.agency_name ?? r.agency_id)}
                    subtitle={`${fText(r.commission_type)} · oran ${fNum(r.commission_rate_bps)} bps · ${fText(r.ledger_status)} · ${fText(r.reference_period)} · ${fDate(r.created_at)}`}
                    right={fMin(r.commission_amount_minor, fText(r.currency_code ?? 'USD'))}
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Coin defteri hareketleri (${coinLedger.length})`}>
                {coinLedger.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Coin hareketi yok</AppText> : null}
                {coinLedger.map((r) => (
                  <ListRow
                    key={String(r.id)}
                    title={`${fText(r.entry_type)} · ${fText(r.coin_kind)}`}
                    subtitle={`${fDate(r.created_at)} · ${fText(r.status)} · kullanıcı ${String(r.user_id ?? '').slice(0, 8)}…`}
                    right={`${Number(r.delta) > 0 ? '+' : ''}${fNum(r.delta)}`}
                    rightSub={`Bakiye: ${fNum(r.balance_after)}`}
                  />
                ))}
              </SectionCard>

              <SectionCard title={`Finansal olaylar (${events.length})`}>
                {events.length === 0 ? <AppText variant="small" color={colors.textSecondary}>Olay yok</AppText> : null}
                {events.map((r) => (
                  <ListRow
                    key={String(r.id)}
                    title={fText(r.event_type)}
                    subtitle={`${fDate(r.created_at)} · önem: ${fText(r.severity)} · durum: ${fText(r.status)}`}
                    right={r.amount_minor !== null && r.amount_minor !== undefined ? fMin(r.amount_minor, fText(r.currency ?? 'USD')) : '—'}
                    rightSub={r.coin_delta !== null && r.coin_delta !== undefined ? `${fNum(r.coin_delta)} coin` : undefined}
                  />
                ))}
              </SectionCard>
            </>
          );
        })() : null}
      </Sheet>
    </View>
  );
}
