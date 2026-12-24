import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { initials } from '../../lib/format';
import { useAuth } from '../../auth/AuthProvider';
import { ActionMenu, Card, Chip, ErrorBox, IconButton, KeyValue, Loading, Modal, Note, Pager, Segmented } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, JsonPretty, StatusBadge, Tiles, downloadBlob, dt, exportTableCsv, exportTableXlsx, logFinanceAction, money, num, toneFor } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';
import { buildFinancePdfBlob, pdfPersonCell, reportFilename, type FinanceReportDoc } from './financeCenterPdf';
import { CoinRefundPanel } from './CoinRefundPanel';

const LIMIT = 50;

function ReceiverCell({ row }: { row: Rec }) {
  const username = String(row.username ?? '');
  const label = username || String(row.user_id ?? '?');
  return (
    <div className="row" style={{ gap: 8, alignItems: 'center' }}>
      {row.avatar_url ? (
        <img src={String(row.avatar_url)} alt="" className="avatar small" />
      ) : (
        <span className="avatar small placeholder">{initials(label)}</span>
      )}
      <div style={{ minWidth: 0 }}>
        <strong>@{row.username ?? '—'}</strong>
        <span className="cell-sub">{row.country_code ?? '—'} · {row.public_id ?? '—'}</span>
      </div>
    </div>
  );
}

export function PurchasesSection({
  openPaymentId,
  onOpened,
}: SectionProps & { openPaymentId?: string | null; onOpened?: () => void }) {
  const { state, setField, applyPreset, filtersFor, hFrom, hTo } = useFinanceFilters();
  const { hasPermission, me } = useAuth();
  const canManage = hasPermission('finance.center.manage');
  const canExport = hasPermission('finance.center.export');
  const adminName = me?.display_name || me?.username || 'Admin';
  const [view, setView] = useState<'sales' | 'payers'>('sales');
  const [offset, setOffset] = useState(0);
  const [payerOffset, setPayerOffset] = useState(0);
  const [detail, setDetail] = useState<Rec | null>(null);
  const [feeInput, setFeeInput] = useState('');
  const [feeNote, setFeeNote] = useState('');
  const [feeBusy, setFeeBusy] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [feeOk, setFeeOk] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfOk, setPdfOk] = useState<string | null>(null);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);
  useEffect(() => {
    setOffset(0);
    setPayerOffset(0);
  }, [filterKey]);

  const baseArgs = {
    p_from: state.from,
    p_to: state.to,
    p_timezone: state.timezone,
    p_hour_from: hFrom,
    p_hour_to: hTo,
    p_filters: filtersFor(),
  };

  const list = useAsync(
    () =>
      rpc<Rec>('finance_coin_purchases', {
        ...baseArgs,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, offset],
  );

  const payers = useAsync(
    () =>
      view === 'payers'
        ? rpc<Rec>('finance_coin_payers', {
            ...baseArgs,
            p_limit: LIMIT,
            p_offset: payerOffset,
          })
        : Promise.resolve(null),
    [filterKey, payerOffset, view],
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;
  const payerRows = (payers.data?.rows ?? []) as Rec[];
  const payerTotals = (payers.data?.totals ?? {}) as Rec;

  const openDetail = (row: Rec) => {
    setDetail(row);
    setFeeInput('');
    setFeeNote('');
    setFeeError(null);
    setFeeOk(null);
  };

  useEffect(() => {
    if (!openPaymentId || rows.length === 0) return;
    const match = rows.find((r) => String(r.payment_id) === openPaymentId);
    if (match) {
      openDetail(match);
      onOpened?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPaymentId, list.data]);

  const fetchAll = async <T,>(fn: string, limit = 200, maxPages = 20): Promise<T[]> => {
    const all: T[] = [];
    let off = 0;
    for (let i = 0; i < maxPages; i += 1) {
      const res = await rpc<Rec>(fn, { ...baseArgs, p_limit: limit, p_offset: off });
      const batch = (res.rows ?? []) as T[];
      all.push(...batch);
      const total = Number(res.total_count ?? 0);
      off += batch.length;
      if (batch.length < limit || all.length >= total) break;
    }
    return all;
  };

  const buildSalesPdfDoc = async (): Promise<FinanceReportDoc> => {
    const all = await fetchAll<Rec>('finance_coin_purchases');
    const paid = all.filter((r) => r.payment_status === 'paid');
    const paidMinor = paid.reduce((acc, r) => acc + Number(r.amount_minor ?? 0), 0);
    const refundMinor = all.reduce((acc, r) => acc + Number(r.refunds_minor ?? 0), 0);
    const coins = paid.reduce((acc, r) => acc + Number(r.total_coins ?? 0), 0);
    const payerCount = new Set(paid.map((r) => String(r.user_id))).size;
    return {
      kind: 'coin_sales_clean',
      title: 'Coin Satın Alma Listesi',
      subtitle: 'Ödeme yapan kullanıcılar ve coin satış işlemleri',
      fromDate: state.from,
      toDate: state.to,
      timezone: state.timezone,
      generatedAt: new Date().toISOString(),
      adminName,
      filtersSummary: `Aralık: ${state.from} – ${state.to} (${state.timezone})${state.txnId ? ` · İşlem ID: ${state.txnId}` : ''}${state.userId ? ` · Kullanıcı ID: ${state.userId}` : ''}${state.status ? ` · Durum: ${state.status}` : ''}`,
      summary: [
        { label: 'Ödeme yapan kullanıcı', value: num(payerCount) },
        { label: 'Başarılı ödeme', value: num(paid.length), hint: `Toplam ${num(all.length)} işlem` },
        { label: 'Tahsilat', value: money(paidMinor) },
        { label: 'Satılan coin', value: num(coins) },
        { label: 'İade', value: money(refundMinor) },
      ],
      charts: [],
      tables: [
        {
          title: 'Satın almalar (temiz liste)',
          columns: [
            { label: 'Tarih', width: 74 },
            { label: 'Alıcı', width: 78 },
            { label: 'Ülke', width: 28 },
            { label: 'Paket', width: '*' },
            { label: 'Coin', width: 44, align: 'right' },
            { label: 'Tutar', width: 58, align: 'right' },
            { label: 'Sağlayıcı', width: 74 },
            { label: 'Durum', width: 46 },
          ],
          rows: all.map((r) => [
            dt(r.created_at),
            pdfPersonCell(`@${r.username ?? '—'}`, r.avatar_url),
            r.country_code ?? '—',
            r.package_name ?? r.package_code ?? '—',
            num(r.total_coins),
            money(r.amount_minor, r.currency ?? 'USD'),
            `${r.provider ?? '—'} / ${r.platform ?? '—'}`,
            r.payment_status ?? '—',
          ]),
          totals: ['TOPLAM', '', '', `${all.length} işlem`, num(coins), money(paidMinor), '', ''],
          note: 'Tutar sütunu tüm işlemleri (başarılı, iade, bekleyen) listeler; toplam tahsilat ve coin yalnızca başarılı ödemeleri içerir.',
        },
      ],
      notes: [
        'Bu liste seçili filtre ve tarih aralığındaki tüm coin satın alma işlemlerini içerir.',
        `Başarılı ödeme yapan benzersiz kullanıcı sayısı: ${payerCount}.`,
        'Kart/ödeme aracı gibi hassas veriler saklanmaz; yalnızca işlem referansı, tutar ve paket bilgisi gösterilir.',
      ],
    };
  };

  const buildPayersPdfDoc = async (): Promise<FinanceReportDoc> => {
    const all = await fetchAll<Rec>('finance_coin_payers');
    const paidCount = all.reduce((acc, r) => acc + Number(r.paid_count ?? 0), 0);
    const amount = all.reduce((acc, r) => acc + Number(r.paid_amount_minor ?? 0), 0);
    const coins = all.reduce((acc, r) => acc + Number(r.coins_total ?? 0), 0);
    return {
      kind: 'coin_payers_clean',
      title: 'Ödeme Yapan Kullanıcılar',
      subtitle: 'Kullanıcı bazlı coin satın alma özeti',
      fromDate: state.from,
      toDate: state.to,
      timezone: state.timezone,
      generatedAt: new Date().toISOString(),
      adminName,
      filtersSummary: `Aralık: ${state.from} – ${state.to} (${state.timezone})${state.platform ? ` · Platform: ${state.platform}` : ''}${state.country ? ` · Ülke: ${state.country}` : ''}${state.currency ? ` · Para birimi: ${state.currency}` : ''}`,
      summary: [
        { label: 'Ödeme yapan kullanıcı', value: num(all.length) },
        { label: 'Başarılı ödeme', value: num(paidCount) },
        { label: 'Toplam tahsilat', value: money(amount) },
        { label: 'Satılan coin', value: num(coins) },
      ],
      charts: [],
      tables: [
        {
          title: 'Ödeme yapan kullanıcılar (temiz liste)',
          columns: [
            { label: 'Alıcı', width: '*' },
            { label: 'Ülke', width: 30 },
            { label: 'Ödeme', width: 46, align: 'right' },
            { label: 'Toplam tutar', width: 68, align: 'right' },
            { label: 'Coin', width: 58, align: 'right' },
            { label: 'İlk ödeme', width: 76 },
            { label: 'Son ödeme', width: 76 },
          ],
          rows: all.map((r) => [
            pdfPersonCell(`@${r.username ?? '—'}`, r.avatar_url),
            r.country_code ?? '—',
            num(r.paid_count),
            `${money(r.paid_amount_minor)}${r.currency ? ` ${r.currency}` : ''}`,
            num(r.coins_total),
            dt(r.first_paid_at),
            dt(r.last_paid_at),
          ]),
          totals: ['TOPLAM', '', num(paidCount), money(amount), num(coins), '', ''],
          note: 'Yalnızca başarılı (paid) coin satın alımları sayılır. Son ödeme sırasına göre listelenir.',
        },
      ],
      notes: [
        'Bir kullanıcının tüm satın alma işlemlerini görmek için listede ilgili satırı açın veya İşlemler görünümünde kullanıcı filtresi uygulayın.',
      ],
    };
  };

  const exportPdf = async () => {
    if (!canExport) {
      setPdfError('PDF indirmek için finance.center.export yetkisi gerekir.');
      return;
    }
    setPdfBusy(true);
    setPdfError(null);
    setPdfOk(null);
    try {
      const doc = view === 'payers' ? await buildPayersPdfDoc() : await buildSalesPdfDoc();
      const blob = await buildFinancePdfBlob(doc);
      const filename = reportFilename(doc, 'pdf');
      downloadBlob(blob, filename);
      logFinanceAction('export_pdf', 'finance_center', null, {
        filename,
        report_kind: doc.kind,
        rows: doc.tables[0]?.rows.length ?? 0,
        source: 'web_purchases',
      });
      setPdfOk(`Temiz PDF indirildi: ${filename} (${doc.tables[0]?.rows.length ?? 0} satır)`);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF oluşturulamadı.');
    } finally {
      setPdfBusy(false);
    }
  };

  const recordFee = async () => {
    if (!detail) return;
    const minor = Math.round(Number(feeInput.replace(',', '.')) * 100);
    if (!Number.isFinite(minor) || minor < 0) {
      setFeeError('Geçerli bir kesinti tutarı girin (ör. 1.25).');
      return;
    }
    setFeeBusy(true);
    setFeeError(null);
    setFeeOk(null);
    try {
      await rpc('finance_record_payment_fee', {
        p_payment_id: detail.payment_id,
        p_fee_minor: minor,
        p_note: feeNote.trim() || null,
      });
      setFeeOk('Gerçek ödeme kesintisi kaydedildi.');
      setFeeInput('');
      setFeeNote('');
      list.reload();
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : String(err));
    } finally {
      setFeeBusy(false);
    }
  };

  const exportSalesCsv = () =>
    exportTableCsv(
      'sigo-coin-satislari.csv',
      [
        { label: 'Ödeme ID', value: (r) => r.payment_id },
        { label: 'Kullanıcı ID', value: (r) => r.user_id },
        { label: 'Kullanıcı adı', value: (r) => r.username },
        { label: 'Ülke', value: (r) => r.country_code },
        { label: 'Paket', value: (r) => r.package_name },
        { label: 'Paket kodu', value: (r) => r.package_code },
        { label: 'Sağlayıcı', value: (r) => r.provider },
        { label: 'Platform', value: (r) => r.platform },
        { label: 'Durum', value: (r) => r.payment_status },
        { label: 'Tutar (minor)', value: (r) => r.amount_minor },
        { label: 'Para birimi', value: (r) => r.currency },
        { label: 'Temel coin', value: (r) => r.base_coins },
        { label: 'Bonus coin', value: (r) => r.bonus_coins },
        { label: 'Toplam coin', value: (r) => r.total_coins },
        { label: 'Sağlayıcı ödeme ID', value: (r) => r.provider_payment_id },
        { label: 'İade (minor)', value: (r) => r.refunds_minor },
        { label: 'İade durumu', value: (r) => r.refund_status },
        { label: 'Kesinti (minor)', value: (r) => r.fee_minor },
        { label: 'Kesinti kaynağı', value: (r) => r.fee_source },
        { label: 'Yüklenen coin', value: (r) => r.coin_credited_coins },
        { label: 'Oluşturma', value: (r) => r.created_at },
        { label: 'Ödeme', value: (r) => r.paid_at ?? '' },
      ],
      rows,
      { report: 'coin_purchases' },
    );

  const exportSalesXlsx = () =>
    exportTableXlsx(
      'sigo-coin-satislari.xlsx',
      'Coin Satışları',
      [
        ['Ödeme ID', 'Kullanıcı ID', 'Kullanıcı', 'Ülke', 'Paket', 'Kod', 'Sağlayıcı', 'Platform', 'Durum', 'Tutar (minor)', 'Para birimi', 'Temel coin', 'Bonus coin', 'Toplam coin', 'Sağlayıcı ödeme ID', 'İade (minor)', 'İade durumu', 'Kesinti (minor)', 'Kesinti kaynağı', 'Yüklenen coin', 'Oluşturma', 'Ödeme zamanı'],
        ...rows.map((r) => [
          r.payment_id,
          r.user_id,
          r.username,
          r.country_code,
          r.package_name,
          r.package_code,
          r.provider,
          r.platform,
          r.payment_status,
          Number(r.amount_minor ?? 0),
          r.currency,
          Number(r.base_coins ?? 0),
          Number(r.bonus_coins ?? 0),
          Number(r.total_coins ?? 0),
          r.provider_payment_id,
          Number(r.refunds_minor ?? 0),
          r.refund_status,
          r.fee_minor === null || r.fee_minor === undefined ? '' : Number(r.fee_minor),
          r.fee_source ?? '',
          Number(r.coin_credited_coins ?? 0),
          r.created_at,
          r.paid_at ?? '',
        ]),
      ],
      { report: 'coin_purchases' },
    );

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Note tone="info" icon="info" title="Coin satışı ile coin harcaması ayrıdır">
        Bu bölüm yalnızca gerçek para karşılığı coin satın alma işlemlerini gösterir. Aynı coinlerin
        sonradan harcanması ayrı bir tüketim geliri ölçüsüdür ve burada ikinci kez sayılmaz.
      </Note>

      <Card
        title="Coin satışları ve ödeme işlemleri"
        subtitle="Alıcı, paket, coin miktarı, ödenen tutar, sağlayıcı, durum ve iade. Satıra tıklayarak detayı açın."
        actions={
          <div className="row wrap gap" style={{ alignItems: 'center' }}>
            <Segmented<'sales' | 'payers'>
              ariaLabel="Görünüm"
              value={view}
              onChange={(next) => {
                setView(next);
                setOffset(0);
                setPayerOffset(0);
              }}
              options={[
                { id: 'sales', label: 'Satış işlemleri' },
                { id: 'payers', label: 'Ödeme yapanlar' },
              ]}
            />
            <Chip
              active={state.preset === 'today' && state.status === 'paid'}
              icon="today"
              title="Bugünkü başarılı ödemeler"
              onClick={() => {
                applyPreset('today');
                setField('status', 'paid');
                setField('userId', '');
                setField('txnId', '');
                setView('sales');
                setOffset(0);
              }}
            >
              Bugün
            </Chip>
            <ActionMenu
              label={pdfBusy ? 'PDF hazırlanıyor…' : 'Dışa aktar'}
              items={[
                {
                  id: 'pdf',
                  label: 'Temiz PDF',
                  hint: view === 'payers' ? 'Ödeme yapanlar' : 'Satış listesi',
                  icon: 'reports',
                  disabled: pdfBusy || !canExport,
                  onSelect: () => void exportPdf(),
                },
                {
                  id: 'csv',
                  label: 'CSV',
                  icon: 'download',
                  disabled: !list.data,
                  onSelect: exportSalesCsv,
                },
                {
                  id: 'xlsx',
                  label: 'Excel',
                  icon: 'download',
                  disabled: !list.data,
                  onSelect: exportSalesXlsx,
                },
              ]}
            />
          </div>
        }
      >
        {pdfError && <div className="alert danger" style={{ marginBottom: 10 }}>{pdfError}</div>}
        {pdfOk && <div className="alert" style={{ marginBottom: 10 }}>{pdfOk}</div>}

        {view === 'payers' ? (
          <>
            {payers.loading && !payers.data && <Loading label="Ödeme yapanlar yükleniyor…" />}
            {payers.error && <ErrorBox error={payers.error} onRetry={payers.reload} />}
            {payers.data && (
              <div style={{ display: 'grid', gap: 14 }}>
                <Tiles
                  items={[
                    { label: 'Ödeme yapan kullanıcı', value: num(payerTotals.payer_count), tone: 'accent' },
                    { label: 'Başarılı ödeme', value: num(payerTotals.paid_count) },
                    { label: 'Toplam tahsilat', value: money(payerTotals.paid_amount_minor), tone: 'accent' },
                    { label: 'Satılan coin', value: num(payerTotals.paid_coins_total) },
                  ]}
                />
                <DataTable
                  rows={payerRows}
                  rowKey={(r) => String(r.user_id)}
                  maxHeight={600}
                  onRowClick={(r) => {
                    setField('userId', String(r.user_id));
                    setView('sales');
                    setOffset(0);
                  }}
                  emptyTitle="Ödeme yapan kullanıcı bulunamadı"
                  emptyHint="Seçilen filtrelerle eşleşen başarılı ödeme yok."
                  columns={[
                    {
                      key: 'user',
                      label: 'Alıcı',
                      render: (r) => <ReceiverCell row={r} />,
                    },
                    {
                      key: 'paidCount',
                      label: 'Ödeme',
                      align: 'right',
                      render: (r) => `${num(r.paid_count)} ödeme`,
                    },
                    {
                      key: 'amount',
                      label: 'Toplam tutar',
                      align: 'right',
                      render: (r) => money(r.paid_amount_minor, String(r.currency ?? 'USD').split(',')[0].trim() || 'USD'),
                    },
                    {
                      key: 'coins',
                      label: 'Coin',
                      align: 'right',
                      render: (r) => num(r.coins_total),
                    },
                    {
                      key: 'first',
                      label: 'İlk ödeme',
                      render: (r) => <span style={{ fontSize: 11.5 }}>{dt(r.first_paid_at)}</span>,
                    },
                    {
                      key: 'last',
                      label: 'Son ödeme',
                      render: (r) => <span style={{ fontSize: 11.5 }}>{dt(r.last_paid_at)}</span>,
                    },
                    {
                      key: 'channel',
                      label: 'Sağlayıcı / platform',
                      render: (r) => (
                        <div>
                          <div>{r.providers ?? '—'}</div>
                          <div className="muted" style={{ fontSize: 10.5 }}>{r.platforms ?? '—'}</div>
                        </div>
                      ),
                    },
                    {
                      key: 'action',
                      label: '',
                      align: 'right',
                      render: (r) => (
                        <div className="row-actions">
                          <IconButton
                            icon="filter"
                            label="Bu kullanıcının satış işlemlerini listele"
                            size="sm"
                            tone="outline"
                            onClick={() => {
                              setField('userId', String(r.user_id));
                              setView('sales');
                              setOffset(0);
                            }}
                          />
                        </div>
                      ),
                    },
                  ]}
                />
                <Pager total={Number(payers.data.total_count ?? 0)} limit={LIMIT} offset={payerOffset} onChange={setPayerOffset} />
                <div className="muted" style={{ fontSize: 11 }}>
                  Bir kullanıcıya tıklayınca yalnız onun satış işlemleri listelenir.
                </div>
              </div>
            )}
          </>
        ) : (
          <>
        {list.loading && !list.data && <Loading label="Coin satışları yükleniyor…" />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}

        {list.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Başarılı ödeme tutarı', value: money(totals.paid_amount_minor), hint: `${num(totals.paid_count)} başarılı ödeme · toplam ${num(totals.payment_count)} işlem`, tone: 'accent' },
                { label: 'İade tutarı', value: money(totals.refunds_minor), hint: `${num(totals.refunded_count)} iade · başarısız ${num(totals.failed_count)} · bekleyen ${num(totals.pending_count)}`, tone: Number(totals.refunds_minor) > 0 ? 'warning' : 'default' },
                { label: 'Satılan coin', value: num(totals.paid_coins_total), hint: `Temel ${num(totals.paid_coins_base)} + bonus ${num(totals.paid_coins_bonus)}` },
                { label: 'Yüklenen coin', value: num(totals.credited_coins), hint: `${num(totals.payments_missing_coin_credit)} ödemede coin yüklemesi eksik`, tone: Number(totals.payments_missing_coin_credit) > 0 ? 'warning' : 'default' },
                {
                  label: 'Gerçek kesinti / tahmini',
                  value: `${money(totals.fees_known_minor)} / ${money(totals.fees_estimated_minor)}`,
                  hint: `Eksik kesinti kaydı: ${num(totals.fees_missing_count)}`,
                  tone: Number(totals.fees_missing_count) > 0 ? 'warning' : 'default',
                },
              ]}
            />
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.payment_id)}
              onRowClick={openDetail}
              maxHeight={600}
              emptyTitle="Coin satışı bulunamadı"
              emptyHint="Seçilen filtrelerle eşleşen ödeme kaydı yok."
              columns={[
                {
                  key: 'time',
                  label: 'Tarih / saat',
                  render: (r) => (
                    <div>
                      <strong style={{ fontSize: 12 }}>{dt(r.created_at)}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.paid_at ? `Ödendi: ${dt(r.paid_at)}` : 'Ödeme zamanı yok'}</div>
                    </div>
                  ),
                },
                {
                  key: 'user',
                  label: 'Alıcı',
                  render: (r) => <ReceiverCell row={r} />,
                },
                {
                  key: 'package',
                  label: 'Paket',
                  render: (r) => (
                    <div>
                      <div>{r.package_name ?? '—'}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.package_code ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'coins',
                  label: 'Coin',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{num(r.total_coins)}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{num(r.base_coins)} + {num(r.bonus_coins)} bonus</div>
                    </div>
                  ),
                },
                {
                  key: 'amount',
                  label: 'Ödenen',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.amount_minor, r.currency ?? 'USD')}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.provider ?? '—'} · {r.platform ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'Durum',
                  render: (r) => (
                    <div>
                      <StatusBadge status={r.payment_status} />
                      {Number(r.refunds_minor) > 0 && (
                        <div style={{ fontSize: 10.5, marginTop: 2 }}>İade: {money(r.refunds_minor, r.currency ?? 'USD')}</div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'fee',
                  label: 'Kesinti',
                  align: 'right',
                  render: (r) => (
                    <div>
                      {r.fee_minor === null || r.fee_minor === undefined ? (
                        <StatusBadge status="missing_cost" label="Eksik" />
                      ) : (
                        <div>
                          <StatusBadge status={toneFor(r.fee_source) === 'green' ? 'actual' : 'estimated'} label={r.fee_source === 'actual' ? 'Gerçek' : String(r.fee_source ?? '—')} />
                          <div style={{ fontSize: 10.5, marginTop: 2 }}>{money(r.fee_minor, r.currency ?? 'USD')}</div>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'providerId',
                  label: 'İşlem kimliği',
                  render: (r) => <span className="muted" style={{ fontSize: 10.5 }}>{String(r.provider_payment_id ?? '—').slice(0, 24)}</span>,
                },
                {
                  key: 'action',
                  label: '',
                  align: 'right',
                  render: (r) => (
                    <div className="row-actions">
                      <IconButton
                        icon="eye"
                        label="Ödeme detayını aç"
                        size="sm"
                        tone="outline"
                        onClick={() => openDetail(r)}
                      />
                    </div>
                  ),
                },
              ]}
            />
            <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          </div>
        )}
          </>
        )}
      </Card>

      <Modal
        open={!!detail}
        title="Ödeme / coin satışı detayı"
        subtitle={detail?.provider_payment_id ? `Sağlayıcı işlem kimliği: ${detail.provider_payment_id}` : undefined}
        onClose={() => setDetail(null)}
        wide
      >
        {detail && (
          <div style={{ display: 'grid', gap: 14 }}>
            <KeyValue
              rows={[
                ['Ödeme ID', detail.payment_id],
                ['Kullanıcı', `@${detail.username ?? '—'} · ${detail.public_id ?? '—'} · ${detail.country_code ?? '—'}`],
                ['Kullanıcı ID', detail.user_id],
                ['Paket', `${detail.package_name ?? '—'} (${detail.package_code ?? '—'})`],
                ['Sağlayıcı / platform', `${detail.provider ?? '—'} / ${detail.platform ?? '—'}`],
                ['Durum', <StatusBadge key="st" status={detail.payment_status} />],
                ['Tutar', money(detail.amount_minor, detail.currency ?? 'USD')],
                ['Coin', `${num(detail.base_coins)} temel + ${num(detail.bonus_coins)} bonus = ${num(detail.total_coins)}`],
                ['Yüklenen coin', num(detail.coin_credited_coins)],
                ['İade', `${money(detail.refunds_minor, detail.currency ?? 'USD')} · ${detail.refund_status ?? '—'}`],
                ['İade sağlayıcı referansları', detail.provider_refund_ids ?? '—'],
                ['Kesinti', detail.fee_minor === null || detail.fee_minor === undefined ? 'Eksik maliyet bilgisi' : `${money(detail.fee_minor, detail.currency ?? 'USD')} · kaynak: ${detail.fee_source ?? '—'}`],
                ['Idempotency anahtarı', detail.idempotency_key ?? '—'],
                ['Hata kodu', detail.failure_code ?? '—'],
                ['Oluşturma / ödeme / iade', `${dt(detail.created_at)} / ${dt(detail.paid_at)} / ${dt(detail.refunded_at)}`],
              ]}
            />
            {canManage && (
              <Card title="Gerçek ödeme kesintisi kaydet" subtitle="Sağlayıcı ekstresindeki gerçek kesintiyi girin. Kayıtlar değiştirilemez/silinemez; yalnızca ilk kez kaydedilir." padded>
                <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
                  <label className="inline-field">
                    <span>Kesinti tutarı ({detail.currency ?? 'USD'})</span>
                    <input value={feeInput} onChange={(e) => setFeeInput(e.target.value)} placeholder="ör. 1.25" />
                  </label>
                  <label className="inline-field" style={{ flex: 1, minWidth: 220 }}>
                    <span>Not</span>
                    <input value={feeNote} onChange={(e) => setFeeNote(e.target.value)} placeholder="Sağlayıcı ekstre referansı" />
                  </label>
                  <button className="btn small primary" disabled={feeBusy || !feeInput.trim()} onClick={() => void recordFee()}>
                    {feeBusy ? 'Kaydediliyor…' : 'Kesintiyi kaydet'}
                  </button>
                </div>
                {feeError && <div className="alert danger" style={{ marginTop: 8 }}>{feeError}</div>}
                {feeOk && <div className="alert" style={{ marginTop: 8 }}>{feeOk}</div>}
              </Card>
            )}
            {!canManage && (
              <Note tone="warning" icon="lock" title="Yönetim yetkisi gerekli">
                Ödeme kesintisi kaydetmek için finance.center.manage yetkisi gerekir.
              </Note>
            )}
            <CoinRefundPanel
              key={String(detail.payment_id ?? '')}
              payment={detail}
              onDone={() => list.reload()}
            />
            <details>
              <summary className="muted" style={{ cursor: 'pointer' }}>Ham kayıt</summary>
              <JsonPretty value={detail} />
            </details>
          </div>
        )}
      </Modal>
    </div>
  );
}
