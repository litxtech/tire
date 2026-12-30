import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { CoinRefundPanel } from './CoinRefundPanel';
import { fCoins, fDate, fMin, fNum, fText, JsonText, ListRow, rpcRange, type FinanceTabProps } from './common';
import { filterSummaryText } from './filters';
import { generateReportPdf, sharePdfFile } from './media';
import { pdfPersonCell, reportFilename, type MobileReportDoc } from './pdf';
import {
  ActionPill,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SectionCard,
  SectionTitle,
  SegmentedControl,
  Sheet,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

const LIMIT = 50;

export function PurchasesTab({ state, update, adminName }: FinanceTabProps) {
  const { has, isSuper } = useAdmin();
  const canExport = isSuper || has('finance.center.export');
  const [view, setView] = useState<'sales' | 'payers'>('sales');
  const [detail, setDetail] = useState<Rec | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfOk, setPdfOk] = useState<string | null>(null);

  const stateKey = JSON.stringify(state);
  // Filtre değişince sayfalama sıfırlanır; effect + setState yerine anahtarlı offset.
  const [offsetState, setOffsetState] = useState<{ key: string; value: number }>({ key: stateKey, value: 0 });
  const offset = offsetState.key === stateKey ? offsetState.value : 0;
  const setOffset = (value: number) => setOffsetState({ key: stateKey, value });
  const [payerOffsetState, setPayerOffsetState] = useState<{ key: string; value: number }>({ key: stateKey, value: 0 });
  const payerOffset = payerOffsetState.key === stateKey ? payerOffsetState.value : 0;
  const setPayerOffset = (value: number) => setPayerOffsetState({ key: stateKey, value });

  const key = JSON.stringify([state, offset]);
  const payersKey = JSON.stringify([state, payerOffset]);

  const list = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_coin_purchases', {
          ...rpcRange(state),
          p_limit: LIMIT,
          p_offset: offset,
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [key],
    ),
  );

  const payers = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_coin_payers', {
          ...rpcRange(state),
          p_limit: LIMIT,
          p_offset: payerOffset,
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [payersKey],
    ),
    view === 'payers',
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;
  const payerRows = (payers.data?.rows ?? []) as Rec[];
  const payerTotals = (payers.data?.totals ?? {}) as Rec;

  const fetchAll = async (fn: string, maxPages = 5): Promise<Rec[]> => {
    const all: Rec[] = [];
    let off = 0;
    for (let i = 0; i < maxPages; i += 1) {
      const res = await fcRpc<Rec>(fn, { ...rpcRange(state), p_limit: 200, p_offset: off });
      const batch = (res.rows ?? []) as Rec[];
      all.push(...batch);
      const total = Number(res.total_count ?? 0);
      off += batch.length;
      if (batch.length < 200 || all.length >= total) break;
    }
    return all;
  };

  const exportPdf = async () => {
    if (!canExport) {
      setPdfError('PDF oluşturmak için finance.center.export yetkisi gerekir.');
      return;
    }
    setPdfBusy(true);
    setPdfError(null);
    setPdfOk(null);
    try {
      const all = await fetchAll(view === 'payers' ? 'finance_coin_payers' : 'finance_coin_purchases');
      const generatedAt = new Date().toLocaleString('tr-TR');
      let doc: MobileReportDoc;
      if (view === 'payers') {
        const paidCount = all.reduce((acc, r) => acc + Number(r.paid_count ?? 0), 0);
        const amount = all.reduce((acc, r) => acc + Number(r.paid_amount_minor ?? 0), 0);
        const coins = all.reduce((acc, r) => acc + Number(r.coins_total ?? 0), 0);
        doc = {
          kind: 'coin_payers_clean',
          title: 'Ödeme Yapan Kullanıcılar',
          subtitle: 'Kullanıcı bazlı coin satın alma özeti',
          fromDate: state.from,
          toDate: state.to,
          timezone: state.timezone,
          generatedAt,
          adminName,
          filtersSummary: filterSummaryText(state),
          summary: [
            { label: 'Ödeme yapan kullanıcı', value: fNum(all.length) },
            { label: 'Başarılı ödeme', value: fNum(paidCount) },
            { label: 'Toplam tahsilat', value: fMin(amount) },
            { label: 'Satılan coin', value: fCoins(coins) },
          ],
          charts: [],
          tables: [
            {
              title: 'Ödeme yapan kullanıcılar (temiz liste)',
              columns: [
                { label: 'Alıcı', width: 26 },
                { label: 'Ülke', width: 8 },
                { label: 'Ödeme', width: 10, align: 'right' },
                { label: 'Tutar', width: 16, align: 'right' },
                { label: 'Coin', width: 14, align: 'right' },
                { label: 'Son ödeme', width: 26 },
              ],
              rows: all.map((r) => [
                pdfPersonCell(`@${fText(r.username)}`, r.avatar_url),
                fText(r.country_code),
                fNum(r.paid_count),
                fMin(r.paid_amount_minor),
                fCoins(r.coins_total),
                fDate(r.last_paid_at),
              ]),
              totals: ['TOPLAM', '', fNum(paidCount), fMin(amount), fCoins(coins), ''],
              note: 'Yalnızca başarılı (paid) coin satın alımları sayılır; son ödeme sırasına göre listelenir.',
            },
          ],
          notes: [
            'Bir kullanıcının tüm satın alma işlemleri için listedeki satırına dokunup Satış işlemleri görünümüne geçin.',
          ],
        };
      } else {
        const paid = all.filter((r) => r.payment_status === 'paid');
        const paidMinor = paid.reduce((acc, r) => acc + Number(r.amount_minor ?? 0), 0);
        const refundMinor = all.reduce((acc, r) => acc + Number(r.refunds_minor ?? 0), 0);
        const coins = paid.reduce((acc, r) => acc + Number(r.total_coins ?? 0), 0);
        const payerCount = new Set(paid.map((r) => String(r.user_id))).size;
        doc = {
          kind: 'coin_sales_clean',
          title: 'Coin Satın Alma Listesi',
          subtitle: 'Ödeme yapan kullanıcılar ve coin satış işlemleri',
          fromDate: state.from,
          toDate: state.to,
          timezone: state.timezone,
          generatedAt,
          adminName,
          filtersSummary: filterSummaryText(state),
          summary: [
            { label: 'Ödeme yapan kullanıcı', value: fNum(payerCount) },
            { label: 'Başarılı ödeme', value: fNum(paid.length), hint: `Toplam ${fNum(all.length)} işlem` },
            { label: 'Tahsilat', value: fMin(paidMinor) },
            { label: 'Satılan coin', value: fCoins(coins) },
            { label: 'İade', value: fMin(refundMinor) },
          ],
          charts: [],
          tables: [
            {
              title: 'Satın almalar (temiz liste)',
              columns: [
                { label: 'Tarih', width: 21 },
                { label: 'Alıcı', width: 17 },
                { label: 'Paket', width: 21 },
                { label: 'Coin', width: 9, align: 'right' },
                { label: 'Tutar', width: 12, align: 'right' },
                { label: 'Sağlayıcı', width: 11 },
                { label: 'Durum', width: 9 },
              ],
              rows: all.map((r) => [
                fDate(r.created_at),
                pdfPersonCell(`@${fText(r.username)}`, r.avatar_url),
                fText(r.package_name ?? r.package_code),
                fCoins(r.total_coins),
                fMin(r.amount_minor, fText(r.currency ?? 'USD')),
                `${fText(r.provider)}/${fText(r.platform)}`,
                fText(r.payment_status),
              ]),
              totals: ['TOPLAM', '', `${all.length} işlem`, fCoins(coins), fMin(paidMinor), '', ''],
              note: 'Tutar sütunu tüm işlemleri listeler; toplam tahsilat ve coin yalnızca başarılı ödemeleri içerir.',
            },
          ],
          notes: [
            'Bu liste seçili filtre ve tarih aralığındaki tüm coin satın alma işlemlerini içerir.',
            `Başarılı ödeme yapan benzersiz kullanıcı sayısı: ${payerCount}.`,
            'Kart/ödeme aracı gibi hassas veriler saklanmaz; yalnızca işlem referansı, tutar ve paket bilgisi gösterilir.',
          ],
        };
      }
      const pdf = await generateReportPdf(doc);
      const filename = reportFilename(doc);
      await sharePdfFile(pdf.uri, `${doc.title} paylaş`);
      logFinanceAction('export_pdf', 'finance_center', null, {
        filename,
        report_kind: doc.kind,
        rows: all.length,
        source: 'mobile_purchases',
      });
      setPdfOk(`Temiz PDF hazır: ${filename} (${all.length} satır). Paylaşım menüsünden kaydedebilir veya yazdırabilirsiniz.`);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF oluşturulamadı.');
    } finally {
      setPdfBusy(false);
    }
  };

  const activeList = view === 'payers' ? payers : list;
  const todayPaidActive = state.preset === 'today' && state.status === 'paid';

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl
        options={[
          { value: 'sales', label: 'Satış işlemleri' },
          { value: 'payers', label: 'Ödeme yapanlar' },
        ]}
        value={view}
        onChange={(value) => {
          setView(value === 'payers' ? 'payers' : 'sales');
          if (value === 'payers') setPayerOffset(0);
          else setOffset(0);
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' }}>
        <ActionPill
          label="Bugün"
          icon="today-outline"
          tone={todayPaidActive ? 'accent' : 'neutral'}
          onPress={() => {
            update({ preset: 'today', status: 'paid', userId: '', txnId: '' });
            setView('sales');
            setOffset(0);
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 'auto' }}>
          <ActionPill
            label={activeList.loading ? 'Yükleniyor…' : 'Yenile'}
            icon="refresh-outline"
            tone="neutral"
            onPress={activeList.reload}
          />
          <ActionPill
            label={pdfBusy ? 'PDF hazırlanıyor…' : 'Temiz PDF'}
            icon="document-text-outline"
            tone="accent"
            onPress={() => void exportPdf()}
            disabled={pdfBusy || !canExport}
          />
        </View>
      </View>

      <InfoBanner>
        Bu bölüm yalnızca gerçek para karşılığı coin satın alma işlemlerini gösterir. Aynı coinlerin sonradan harcanması ayrı bir tüketim geliri ölçüsüdür ve burada gelir olarak ikinci kez sayılmaz.
      </InfoBanner>

      {!canExport ? (
        <InfoBanner>Temiz PDF dışa aktarmak için finance.center.export yetkisi gerekir.</InfoBanner>
      ) : null}
      {pdfError ? <InfoBanner tone="danger">{pdfError}</InfoBanner> : null}
      {pdfOk ? <InfoBanner>{pdfOk}</InfoBanner> : null}

      {view === 'payers' ? (
        <>
          {payers.loading && !payers.data ? <LoadingBlock label="Ödeme yapanlar yükleniyor…" /> : null}
          {payers.error && !payers.data ? <ErrorBlock message={payers.error} onRetry={payers.reload} /> : null}
          {payers.data ? (
            <>
              <StatGrid>
                <StatTile label="Ödeme yapan kullanıcı" value={fNum(payerTotals.payer_count)} tone="accent" />
                <StatTile label="Başarılı ödeme" value={fNum(payerTotals.paid_count)} />
                <StatTile label="Toplam tahsilat" value={fMin(payerTotals.paid_amount_minor)} tone="accent" />
                <StatTile label="Satılan coin" value={fCoins(payerTotals.paid_coins_total)} />
              </StatGrid>

              <SectionTitle>Ödeme yapan kullanıcılar</SectionTitle>
              <SectionCard>
                {payerRows.length === 0 ? (
                  <EmptyBlock title="Ödeme yapan kullanıcı bulunamadı" hint="Seçilen filtrelerle eşleşen başarılı ödeme yok." />
                ) : null}
                {payerRows.map((r, index) => (
                  <ListRow
                    key={`${String(r.user_id)}-${index}`}
                    leading={<Avatar uri={r.avatar_url ? String(r.avatar_url) : null} name={String(r.username ?? '')} userId={String(r.user_id)} size={38} />}
                    onPress={() => {
                      update({ userId: String(r.user_id) });
                      setView('sales');
                      setOffset(0);
                    }}
                    title={`@${fText(r.username)}`}
                    subtitle={`${fText(r.country_code)} · ${fText(r.public_id)}\n${fNum(r.paid_count)} ödeme · ${fCoins(r.coins_total)} coin · ${fText(r.providers)} / ${fText(r.platforms)}`}
                    right={fMin(r.paid_amount_minor)}
                    rightSub={`Son ödeme: ${fDate(r.last_paid_at)}`}
                  />
                ))}
              </SectionCard>
              <Pager total={Number(payers.data.total_count ?? 0)} limit={LIMIT} offset={payerOffset} onChange={setPayerOffset} />
              <InfoBanner>Bir kullanıcıya dokununca yalnız onun satış işlemleri listelenir.</InfoBanner>
            </>
          ) : null}
        </>
      ) : (
        <>
          {list.loading && !list.data ? <LoadingBlock label="Coin satışları yükleniyor…" /> : null}
          {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}

          {list.data ? (
            <>
              <StatGrid>
                <StatTile label="Başarılı ödeme tutarı" value={fMin(totals.paid_amount_minor)} hint={`${fNum(totals.paid_count)} başarılı · toplam ${fNum(totals.payment_count)} işlem`} tone="accent" />
                <StatTile label="İade tutarı" value={fMin(totals.refunds_minor)} hint={`${fNum(totals.refunded_count)} iade · başarısız ${fNum(totals.failed_count)} · bekleyen ${fNum(totals.pending_count)}`} tone={Number(totals.refunds_minor) > 0 ? 'danger' : 'default'} />
                <StatTile label="Satılan coin" value={fCoins(totals.paid_coins_total)} hint={`Temel ${fCoins(totals.paid_coins_base)} + bonus ${fCoins(totals.paid_coins_bonus)}`} />
                <StatTile label="Yüklenen coin" value={fCoins(totals.credited_coins)} hint={`${fNum(totals.payments_missing_coin_credit)} ödemede coin yüklemesi eksik`} tone={Number(totals.payments_missing_coin_credit) > 0 ? 'danger' : 'default'} />
                <StatTile label="Gerçek / tahmini kesinti" value={`${fMin(totals.fees_known_minor)} / ${fMin(totals.fees_estimated_minor)}`} hint={`Eksik kesinti kaydı: ${fNum(totals.fees_missing_count)}`} tone={Number(totals.fees_missing_count) > 0 ? 'danger' : 'default'} />
              </StatGrid>

              <SectionTitle>Coin satışları ve ödeme işlemleri</SectionTitle>
              <SectionCard>
                {rows.length === 0 ? (
                  <EmptyBlock title="Coin satışı bulunamadı" hint="Seçilen filtrelerle eşleşen ödeme kaydı yok." />
                ) : null}
                {rows.map((r) => {
                  const currency = fText(r.currency ?? 'USD');
                  const feeMissing = r.fee_minor === null || r.fee_minor === undefined;
                  return (
                    <ListRow
                      key={String(r.payment_id)}
                      leading={<Avatar uri={r.avatar_url ? String(r.avatar_url) : null} name={String(r.username ?? '')} userId={String(r.user_id ?? '')} size={38} />}
                      onPress={() => setDetail(r)}
                      title={`@${fText(r.username)} · ${fText(r.package_name ?? r.package_code)}`}
                      subtitle={`${fDate(r.created_at)} · ${fText(r.payment_status)} · ${fText(r.provider)} / ${fText(r.platform)}\nCoin: ${fNum(r.total_coins)} (${fNum(r.base_coins)} + ${fNum(r.bonus_coins)} bonus) · Yüklenen: ${fNum(r.coin_credited_coins)}${Number(r.refunds_minor) > 0 ? ` · İade: ${fMin(r.refunds_minor, currency)}` : ''}`}
                      right={fMin(r.amount_minor, currency)}
                      rightSub={feeMissing ? 'Kesinti: Eksik maliyet' : `Kesinti (${r.fee_source === 'actual' ? 'gerçek' : fText(r.fee_source)}): ${fMin(r.fee_minor, currency)}`}
                    />
                  );
                })}
              </SectionCard>
              <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            </>
          ) : null}
        </>
      )}

      <Sheet
        visible={Boolean(detail)}
        title="Ödeme / coin satışı detayı"
        subtitle={detail?.provider_payment_id ? `Sağlayıcı işlem kimliği: ${String(detail.provider_payment_id)}` : undefined}
        onClose={() => setDetail(null)}
      >
        {detail ? (() => {
          const currency = fText(detail.currency ?? 'USD');
          const feeMissing = detail.fee_minor === null || detail.fee_minor === undefined;
          return (
            <>
              <KeyValueList
                rows={[
                  { label: 'Ödeme ID', value: fText(detail.payment_id) },
                  { label: 'Kullanıcı', value: `@${fText(detail.username)} · ${fText(detail.public_id)} · ${fText(detail.country_code)}` },
                  { label: 'Kullanıcı ID', value: fText(detail.user_id) },
                  { label: 'Paket', value: `${fText(detail.package_name)} (${fText(detail.package_code)})` },
                  { label: 'Sağlayıcı / platform', value: `${fText(detail.provider)} / ${fText(detail.platform)}` },
                  { label: 'Durum', value: fText(detail.payment_status) },
                  { label: 'Tutar', value: fMin(detail.amount_minor, currency) },
                  { label: 'Coin', value: `${fNum(detail.base_coins)} temel + ${fNum(detail.bonus_coins)} bonus = ${fNum(detail.total_coins)}` },
                  { label: 'Yüklenen coin', value: fNum(detail.coin_credited_coins) },
                  { label: 'İade', value: `${fMin(detail.refunds_minor, currency)} · ${fText(detail.refund_status)}` },
                  { label: 'İade sağlayıcı referansları', value: fText(detail.provider_refund_ids) },
                  { label: 'Kesinti', value: feeMissing ? 'Eksik maliyet bilgisi' : `${fMin(detail.fee_minor, currency)} · kaynak: ${fText(detail.fee_source)}` },
                  { label: 'Idempotency anahtarı', value: fText(detail.idempotency_key) },
                  { label: 'Hata kodu', value: fText(detail.failure_code) },
                  { label: 'Oluşturma / ödeme / iade', value: `${fDate(detail.created_at)} / ${fDate(detail.paid_at)} / ${fDate(detail.refunded_at)}` },
                ]}
              />
              <InfoBanner>
                Gerçek ödeme kesintisi kaydı ve ücret şeması yönetimi yetkili yönetici tarafından 9 Ödeme/İade → Ücret Kayıtları bölümünden yapılır; kayıtlar değiştirilemez/silinemez.
              </InfoBanner>
              <CoinRefundPanel
                key={String(detail.payment_id ?? '')}
                payment={detail}
                onDone={() => { list.reload(); }}
              />
              <SectionCard title="Ham kayıt">
                <JsonText value={detail} />
              </SectionCard>
            </>
          );
        })() : null}
      </Sheet>
    </View>
  );
}
