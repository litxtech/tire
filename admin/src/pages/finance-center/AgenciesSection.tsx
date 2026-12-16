import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, KeyValue, Loading, Modal, Pager } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { BarChart, DataTable, StatusBadge, Tiles, dt, exportTableCsv, exportTableXlsx, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

export function AgenciesSection({}: SectionProps) {
  const { state, filtersFor } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, filtersFor()]);
  useEffect(() => {
    setOffset(0);
  }, [filterKey]);

  const list = useAsync(
    () =>
      rpc<Rec>('finance_agencies', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_filters: filtersFor(),
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, offset],
  );

  const detail = useAsync(
    () =>
      detailId
        ? rpc<Rec>('finance_agency_detail', {
            p_agency_id: detailId,
            p_from: state.from,
            p_to: state.to,
            p_timezone: state.timezone,
          })
        : Promise.resolve(null),
    [detailId, state.from, state.to, state.timezone],
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <InfoBanner title="Ajans gelirleri" tone="info">
        Ajanslar yalnızca kendi yetkileri kapsamındaki gelirlerini görür. Bu ekranda yalnızca ulaşılan gerçekleşmiş/tahakkuk etmiş ajans komisyonları, ödenen ve bekleyen ödemeler ve cüzdan bakiyeleri raporlanır. Ajans satırına tıklayarak detay, üye listesi ve son defter/ödeme kayıtlarını inceleyin.
      </InfoBanner>

      <Card
        title="Ajans geliri ve performansı"
        subtitle="Ajans bazında tahakkuk eden, bekleyen, ödenen ve iptal edilen komisyonlar ile cüzdan bakiyeleri."
        actions={
          <div className="row wrap gap">
            <button
              className="btn small"
              disabled={!list.data}
              onClick={() =>
                exportTableCsv(
                  'sigo-ajans-gelirleri.csv',
                  [
                    { label: 'Ajans ID', value: (r) => r.agency_id },
                    { label: 'Ajans', value: (r) => r.name },
                    { label: 'Durum', value: (r) => r.status },
                    { label: 'Ülke', value: (r) => r.country_code },
                    { label: 'Seviye', value: (r) => r.agency_level },
                    { label: 'Üye (aktif / toplam)', value: (r) => `${r.active_members ?? 0} / ${r.total_members ?? 0}` },
                    { label: 'Defter brüt (minor)', value: (r) => r.ledger_gross_minor },
                    { label: 'Uygun taban (minor)', value: (r) => r.eligible_base_minor },
                    { label: 'Tahakkuk (minor)', value: (r) => r.accrued_commission_minor },
                    { label: 'Bekleyen (minor)', value: (r) => r.pending_commission_minor },
                    { label: 'Ödenen (minor)', value: (r) => r.paid_commission_minor },
                    { label: 'İptal (minor)', value: (r) => r.reversed_commission_minor },
                    { label: 'Ödenen payout (minor)', value: (r) => r.paid_payouts_minor },
                    { label: 'Bekleyen payout (minor)', value: (r) => r.pending_payouts_minor },
                    { label: 'Cüzdan kullanılabilir (minor)', value: (r) => r.wallet_available_minor },
                  ],
                  rows,
                  { report: 'agency_commissions' },
                )
              }
            >
              CSV indir
            </button>
            <button
              className="btn small"
              disabled={!list.data}
              onClick={() =>
                exportTableXlsx(
                  'sigo-ajans-gelirleri.xlsx',
                  'Ajans Gelirleri',
                  [
                    ['Ajans ID', 'Ajans', 'Durum', 'Ülke', 'Seviye', 'Aktif üye', 'Toplam üye', 'Defter brüt (minor)', 'Uygun taban (minor)', 'Tahakkuk (minor)', 'Bekleyen (minor)', 'Ödenen (minor)', 'İptal (minor)', 'Ödenen payout (minor)', 'Bekleyen payout (minor)', 'Cüzdan kullanılabilir (minor)'],
                    ...rows.map((r) => [
                      r.agency_id,
                      r.name,
                      r.status,
                      r.country_code,
                      r.agency_level,
                      Number(r.active_members ?? 0),
                      Number(r.total_members ?? 0),
                      Number(r.ledger_gross_minor ?? 0),
                      Number(r.eligible_base_minor ?? 0),
                      Number(r.accrued_commission_minor ?? 0),
                      Number(r.pending_commission_minor ?? 0),
                      Number(r.paid_commission_minor ?? 0),
                      Number(r.reversed_commission_minor ?? 0),
                      Number(r.paid_payouts_minor ?? 0),
                      Number(r.pending_payouts_minor ?? 0),
                      Number(r.wallet_available_minor ?? 0),
                    ]),
                  ],
                  { report: 'agency_commissions' },
                )
              }
            >
              Excel indir
            </button>
          </div>
        }
      >
        {list.loading && !list.data && <Loading label="Ajans gelirleri yükleniyor…" />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
        {list.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Ajans sayısı', value: num(totals.agency_count), hint: `${num(totals.active_members)} aktif üye / ${num(totals.total_members)} toplam`, tone: 'accent' },
                { label: 'Tahakkuk eden komisyon', value: money(totals.accrued_commission_minor), tone: 'positive' },
                { label: 'Bekleyen komisyon', value: money(totals.pending_commission_minor), tone: Number(totals.pending_commission_minor) > 0 ? 'warning' : 'default' },
                { label: 'Ödenen komisyon', value: money(totals.paid_commission_minor) },
                { label: 'İptal edilen', value: money(totals.reversed_commission_minor) },
                { label: 'Ödenen / bekleyen payout', value: `${money(totals.paid_payouts_minor)} / ${money(totals.pending_payouts_minor)}` },
                { label: 'Cüzdan kullanılabilir', value: money(totals.wallet_available_minor) },
              ]}
            />
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.agency_id)}
              onRowClick={(r) => setDetailId(String(r.agency_id))}
              maxHeight={600}
              emptyTitle="Ajans bulunamadı"
              columns={[
                {
                  key: 'agency',
                  label: 'Ajans',
                  render: (r) => (
                    <div>
                      <strong>{r.name ?? '—'}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.slug ?? '—'} · {r.country_code ?? '—'} · {r.status ?? '—'}{r.agency_level ? ` · ${r.agency_level}` : ''}</div>
                    </div>
                  ),
                },
                { key: 'members', label: 'Üye', align: 'right', render: (r) => <div><div>{num(r.active_members)} aktif</div><div className="muted" style={{ fontSize: 10.5 }}>{num(r.total_members)} toplam</div></div> },
                { key: 'base', label: 'Uygun taban', align: 'right', render: (r) => money(r.eligible_base_minor) },
                {
                  key: 'commission',
                  label: 'Tahakkuk / bekleyen',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.accrued_commission_minor)}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>Bekleyen: {money(r.pending_commission_minor)} · Ödenen: {money(r.paid_commission_minor)}</div>
                    </div>
                  ),
                },
                {
                  key: 'payouts',
                  label: 'Payout',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.paid_payouts_minor)}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>Bekleyen: {money(r.pending_payouts_minor)} · {num(r.payout_count)} işlem</div>
                    </div>
                  ),
                },
                { key: 'wallet', label: 'Cüzdan (kullanılabilir)', align: 'right', render: (r) => money(r.wallet_available_minor) },
                { key: 'top', label: 'Öne çıkan üretici', render: (r) => {
                  const top = (r.top_creators ?? []) as Rec[];
                  return top.length ? <span style={{ fontSize: 11.5 }}>@{top[0].username ?? '—'} · {money(top[0].commission_minor)}</span> : <span className="muted">—</span>;
                } },
              ]}
            />
            <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          </div>
        )}
      </Card>

      <Modal
        open={!!detailId}
        title={`Ajans finansal detayı${detail.data?.agency?.name ? ` · ${detail.data.agency.name}` : ''}`}
        subtitle={`${state.from} – ${state.to} · ${state.timezone}`}
        onClose={() => setDetailId(null)}
        wide
      >
        {detail.loading && !detail.data && <Loading label="Ajans detayı yükleniyor…" />}
        {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
        {detail.data && (() => {
          const a = detail.data.agency ?? {};
          const wallets = (detail.data.wallets ?? []) as Rec[];
          const trend = (detail.data.monthly_trend ?? []) as Rec[];
          const ledger = (detail.data.recent_ledger ?? []) as Rec[];
          const payouts = (detail.data.recent_payouts ?? []) as Rec[];
          const members = (detail.data.members ?? []) as Rec[];
          return (
            <div style={{ display: 'grid', gap: 16 }}>
              <KeyValue
                rows={[
                  ['Ajans ID', a.agency_id ?? detailId],
                  ['Ad / slug', `${a.name ?? '—'} / ${a.slug ?? '—'}`],
                  ['Ticari ad', a.legal_name ?? '—'],
                  ['Durum', `${a.status ?? '—'} · doğrulama: ${a.verification_status ?? '—'}`],
                  ['Ülke / faaliyet ülkeleri', `${a.country_code ?? '—'} / ${Array.isArray(a.operating_countries) ? a.operating_countries.join(', ') : a.operating_countries ?? '—'}`],
                  ['Seviye', a.agency_level ?? '—'],
                  ['Üye', `${num(a.active_members)} aktif / ${num(a.total_members)} toplam`],
                  ['Tahakkuk / bekleyen / ödenen / iptal', `${money(a.accrued_commission_minor)} / ${money(a.pending_commission_minor)} / ${money(a.paid_commission_minor)} / ${money(a.reversed_commission_minor)}`],
                  ['Payout ödenen / bekleyen', `${money(a.paid_payouts_minor)} / ${money(a.pending_payouts_minor)}`],
                ]}
              />
              <Card title="Cüzdanlar" padded>
                <DataTable
                  rows={wallets}
                  rowKey={(r, i) => `${r.currency_code}-${i}`}
                  emptyTitle="Cüzdan kaydı yok"
                  columns={[
                    { key: 'cur', label: 'Para birimi', render: (r) => r.currency_code ?? r.currency ?? '—' },
                    { key: 'avail', label: 'Kullanılabilir', align: 'right', render: (r) => money(r.available_balance_minor, r.currency_code ?? 'USD') },
                    { key: 'pending', label: 'Bekleyen', align: 'right', render: (r) => money(r.pending_balance_minor, r.currency_code ?? 'USD') },
                    { key: 'hold', label: 'Bloke', align: 'right', render: (r) => money(r.on_hold_balance_minor, r.currency_code ?? 'USD') },
                    { key: 'paid', label: 'Yaşam boyu ödenen', align: 'right', render: (r) => money(r.lifetime_paid_minor, r.currency_code ?? 'USD') },
                  ]}
                />
              </Card>
              <Card title="Aylık trend" padded>
                <BarChart
                  points={trend.map((t) => ({ label: t.month, sublabel: t.month, value: Number(t.accrued_minor ?? 0), meta: `Ödenen: ${money(t.paid_minor)} · ${num(t.entry_count)} kayıt` }))}
                  formatValue={(v) => money(v)}
                  height={200}
                />
              </Card>
              <Card title={`Son defter kayıtları (${ledger.length})`} padded>
                <DataTable
                  rows={ledger}
                  rowKey={(r) => String(r.id)}
                  maxHeight={280}
                  emptyTitle="Defter kaydı yok"
                  columns={[
                    { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                    { key: 'creator', label: 'Üretici', render: (r) => `@${r.creator_username ?? '—'}` },
                    { key: 'type', label: 'Tür', render: (r) => `${r.commission_type ?? '—'} / ${r.source_type ?? '—'}` },
                    { key: 'gross', label: 'Brüt', align: 'right', render: (r) => money(r.gross_amount_minor, r.currency_code ?? 'USD') },
                    { key: 'rate', label: 'Oran (bps)', align: 'right', render: (r) => num(r.commission_rate_bps) },
                    { key: 'comm', label: 'Komisyon', align: 'right', render: (r) => money(r.commission_amount_minor, r.currency_code ?? 'USD') },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.ledger_status} /> },
                  ]}
                />
              </Card>
              <Card title={`Son payout işlemleri (${payouts.length})`} padded>
                <DataTable
                  rows={payouts}
                  rowKey={(r) => String(r.id)}
                  emptyTitle="Payout yok"
                  columns={[
                    { key: 'time', label: 'Talep', render: (r) => dt(r.requested_at) },
                    { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency_code ?? 'USD') },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.payout_status} /> },
                    { key: 'method', label: 'Yöntem', render: (r) => `${r.payout_method ?? '—'} / ${r.payout_provider ?? '—'}` },
                    { key: 'ref', label: 'Referans', render: (r) => r.payout_reference ?? '—' },
                    { key: 'processed', label: 'İşlem zamanı', render: (r) => dt(r.processed_at) },
                  ]}
                />
              </Card>
              <Card title={`Üyeler (${members.length})`} padded>
                <DataTable
                  rows={members}
                  rowKey={(r) => String(r.membership_id)}
                  maxHeight={260}
                  emptyTitle="Üye yok"
                  columns={[
                    { key: 'creator', label: 'Üretici', render: (r) => `@${r.username ?? '—'}` },
                    { key: 'status', label: 'Durum', render: (r) => `${r.creator_status ?? '—'} / ${r.contract_status ?? '—'}` },
                    { key: 'exclusive', label: 'Özel', render: (r) => (r.exclusive ? 'Evet' : 'Hayır') },
                    { key: 'start', label: 'Başlangıç', render: (r) => dt(r.start_date) },
                    { key: 'end', label: 'Bitiş', render: (r) => r.end_date ?? '—' },
                  ]}
                />
              </Card>
              {detail.data.definitions && (
                <div className="muted" style={{ fontSize: 12 }}>
                  {Object.entries(detail.data.definitions as Record<string, string>).map(([k, v]) => (
                    <div key={k}><strong>{k}:</strong> {v}</div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
