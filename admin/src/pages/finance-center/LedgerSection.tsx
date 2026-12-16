import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, KeyValue, Loading, Modal, Pager } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, JsonPretty, StatusBadge, Tiles, dt, exportTableCsv, exportTableXlsx, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

const GROUPS: { id: string; label: string }[] = [
  { id: 'payment', label: 'Ödeme (nakit giriş)' },
  { id: 'refund', label: 'İade' },
  { id: 'coin', label: 'Coin defteri' },
  { id: 'call_charge', label: 'Görüşme ücreti' },
  { id: 'commission', label: 'Platform komisyonu' },
  { id: 'earning', label: 'Üretici kazancı' },
  { id: 'withdrawal', label: 'Para çekme' },
  { id: 'agency_commission', label: 'Ajans komisyonu' },
  { id: 'agency_payout', label: 'Ajans ödemesi' },
  { id: 'gift', label: 'Hediye' },
  { id: 'private_photo', label: 'Özel fotoğraf' },
  { id: 'subscription', label: 'VIP abonelik' },
];

const GROUP_LABEL: Record<string, string> = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]));

export function LedgerSection({ drillExtra }: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const [group, setGroup] = useState(typeof drillExtra?.group === 'string' ? drillExtra.group : '');
  const [txnType, setTxnType] = useState(typeof drillExtra?.txnType === 'string' ? drillExtra.txnType : '');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [detail, setDetail] = useState<Rec | null>(null);

  useEffect(() => {
    if (!drillExtra) return;
    if (typeof drillExtra.group === 'string') {
      setGroup(drillExtra.group);
      setOffset(0);
    }
    if (typeof drillExtra.txnType === 'string') {
      setTxnType(drillExtra.txnType);
      setOffset(0);
    }
  }, [drillExtra]);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);
  useEffect(() => {
    setOffset(0);
  }, [filterKey, group, txnType, minAmount, maxAmount]);

  const buildExtra = () => {
    const extra: Record<string, unknown> = {};
    if (group) extra.entry_group = group;
    if (txnType.trim()) extra.txn_type = txnType.trim();
    const min = minAmount.trim();
    const max = maxAmount.trim();
    if (min !== '') extra.min_amount_minor = Math.round(Number(min.replace(',', '.')) * 100);
    if (max !== '') extra.max_amount_minor = Math.round(Number(max.replace(',', '.')) * 100);
    return extra;
  };

  const q = useAsync(
    () =>
      rpc<Rec>('finance_ledger', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(buildExtra()),
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, offset, group, txnType, minAmount, maxAmount],
  );

  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;
  const byGroup = (totals.by_group ?? {}) as Record<string, Record<string, number>>;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <InfoBanner title="Merkezi finansal işlem defteri" tone="info">
        Tüm gerçek finansal hareketler (ödeme, iade, coin hareketi, görüşme ücreti, platform komisyonu, üretici kazancı, çekim, ajans komisyonu/ödeme, hediye, özel fotoğraf, abonelik) tek defter görünümünde birleşir. Kayıtlar değiştirilemez/silinemez; düzeltmeler yeni ters kayıt hareketleriyle yapılır. Bu ekranın her görüntülenmesi denetim kaydına yazılır.
      </InfoBanner>

      <Card
        title="Finansal İşlem Defteri"
        subtitle="Benzersiz kayıt kimliği, kullanıcı, tür, kaynak, tarih/saat, tutar, para birimi, coin, durum, ilgili görüşme/ödeme, komisyon ve iade bilgisi."
        actions={
          <div className="row wrap gap">
            <button
              className="btn small"
              disabled={!q.data}
              onClick={() =>
                exportTableCsv(
                  'sigo-finansal-islem-defteri.csv',
                  [
                    { label: 'Kayıt ID', value: (r) => r.entry_id },
                    { label: 'Grup', value: (r) => r.entry_group },
                    { label: 'Zaman', value: (r) => r.occurred_at },
                    { label: 'Kullanıcı ID', value: (r) => r.user_id ?? '' },
                    { label: 'Kullanıcı', value: (r) => r.user_name ?? '' },
                    { label: 'Ülke', value: (r) => r.country_code ?? '' },
                    { label: 'Tür', value: (r) => r.txn_type },
                    { label: 'Kaynak', value: (r) => r.source },
                    { label: 'Tutar (minor)', value: (r) => r.amount_minor ?? '' },
                    { label: 'Yüz tutar (minor)', value: (r) => r.face_amount_minor ?? '' },
                    { label: 'Para birimi', value: (r) => r.currency ?? '' },
                    { label: 'Coin', value: (r) => r.coin_amount ?? '' },
                    { label: 'Komisyon (minor)', value: (r) => r.commission_minor ?? '' },
                    { label: 'İade (minor)', value: (r) => r.refund_minor ?? '' },
                    { label: 'Kesinti (minor)', value: (r) => r.fee_minor ?? '' },
                    { label: 'Durum', value: (r) => r.status },
                    { label: 'Platform', value: (r) => r.platform ?? '' },
                    { label: 'Sağlayıcı', value: (r) => r.provider ?? '' },
                    { label: 'İlgili görüşme', value: (r) => r.related_call_id ?? '' },
                    { label: 'İlgili ödeme', value: (r) => r.related_payment_id ?? '' },
                    { label: 'Açıklama', value: (r) => r.description ?? '' },
                    { label: 'Referans türü', value: (r) => r.reference_type ?? '' },
                    { label: 'Referans ID', value: (r) => r.reference_id ?? '' },
                    { label: 'Ajans', value: (r) => r.agency_name ?? '' },
                  ],
                  rows,
                  { report: 'ledger', group, txn_type: txnType },
                )
              }
            >
              CSV indir
            </button>
            <button
              className="btn small"
              disabled={!q.data}
              onClick={() =>
                exportTableXlsx(
                  'sigo-finansal-islem-defteri.xlsx',
                  'Finansal Defter',
                  [
                    ['Kayıt ID', 'Grup', 'Zaman', 'Kullanıcı ID', 'Kullanıcı', 'Ülke', 'Tür', 'Kaynak', 'Tutar (minor)', 'Yüz tutar (minor)', 'Para birimi', 'Coin', 'Komisyon (minor)', 'İade (minor)', 'Kesinti (minor)', 'Durum', 'Platform', 'Sağlayıcı', 'İlgili görüşme', 'İlgili ödeme', 'Açıklama', 'Referans türü', 'Referans ID', 'Ajans'],
                    ...rows.map((r) => [
                      r.entry_id,
                      r.entry_group,
                      r.occurred_at,
                      r.user_id ?? '',
                      r.user_name ?? '',
                      r.country_code ?? '',
                      r.txn_type,
                      r.source,
                      r.amount_minor === null || r.amount_minor === undefined ? '' : Number(r.amount_minor),
                      r.face_amount_minor === null || r.face_amount_minor === undefined ? '' : Number(r.face_amount_minor),
                      r.currency ?? '',
                      r.coin_amount === null || r.coin_amount === undefined ? '' : Number(r.coin_amount),
                      r.commission_minor === null || r.commission_minor === undefined ? '' : Number(r.commission_minor),
                      r.refund_minor === null || r.refund_minor === undefined ? '' : Number(r.refund_minor),
                      r.fee_minor === null || r.fee_minor === undefined ? '' : Number(r.fee_minor),
                      r.status,
                      r.platform ?? '',
                      r.provider ?? '',
                      r.related_call_id ?? '',
                      r.related_payment_id ?? '',
                      r.description ?? '',
                      r.reference_type ?? '',
                      r.reference_id ?? '',
                      r.agency_name ?? '',
                    ]),
                  ],
                  { report: 'ledger', group, txn_type: txnType },
                )
              }
            >
              Excel indir
            </button>
          </div>
        }
      >
        <div className="table-wrap" style={{ marginBottom: 14 }}>
          <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
            <label className="inline-field">
              <span>Defter grubu</span>
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">Tümü</option>
                {GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
            </label>
            <label className="inline-field">
              <span>İşlem türü (ön ek)</span>
              <input value={txnType} onChange={(e) => setTxnType(e.target.value)} placeholder="ör. coin_ veya payment_paid" />
            </label>
            <label className="inline-field">
              <span>Min tutar (para birimi)</span>
              <input value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="ör. 10" style={{ width: 130 }} />
            </label>
            <label className="inline-field">
              <span>Maks tutar (para birimi)</span>
              <input value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="ör. 500" style={{ width: 130 }} />
            </label>
            <button className="btn small" onClick={() => { setGroup(''); setTxnType(''); setMinAmount(''); setMaxAmount(''); }}>Defter filtrelerini temizle</button>
          </div>
        </div>

        {q.loading && !q.data && <Loading label="Finansal defter yükleniyor…" />}
        {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}

        {q.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Kayıt sayısı', value: num(totals.entry_count), tone: 'accent' },
                { label: 'Tutar toplamı (minor)', value: money(totals.sum_amount_minor), hint: 'Farklı gruplar işaretli (+/-) toplanır' },
                { label: 'Coin hareketi toplamı', value: num(totals.sum_coin_amount), hint: 'Tüm grupların coin kolonu' },
                { label: 'Aralık', value: `${q.data.range?.from_date ?? '—'} – ${q.data.range?.to_date ?? '—'}`, hint: q.data.range?.timezone },
              ]}
            />
            {Object.keys(byGroup).length > 0 && (
              <Card title="Gruba göre dağılım (filtre uygulanmadan önceki tüm gruplar veya filtreli sonuç)" subtitle="Bir gruba tıklayarak defteri filtreleyin" padded>
                <DataTable
                  rows={Object.entries(byGroup).map(([g, v]) => ({ group: g, ...v })) as Rec[]}
                  rowKey={(r) => String(r.group)}
                  onRowClick={(r) => setGroup(String(r.group))}
                  columns={[
                    { key: 'group', label: 'Grup', render: (r) => <StatusBadge status={String(r.group)} label={GROUP_LABEL[String(r.group)] ?? String(r.group)} /> },
                    { key: 'count', label: 'Kayıt', align: 'right', render: (r) => num(r.count) },
                    { key: 'amount', label: 'Tutar toplamı', align: 'right', render: (r) => money(r.amount_minor) },
                    { key: 'coin', label: 'Coin toplamı', align: 'right', render: (r) => num(r.coin_amount) },
                  ]}
                />
              </Card>
            )}
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.entry_id)}
              onRowClick={(r) => setDetail(r)}
              maxHeight={600}
              emptyTitle="Defter kaydı bulunamadı"
              columns={[
                {
                  key: 'time',
                  label: 'Zaman',
                  render: (r) => (
                    <div>
                      <strong style={{ fontSize: 12 }}>{dt(r.occurred_at)}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{String(r.entry_id).slice(0, 28)}</div>
                    </div>
                  ),
                },
                { key: 'group', label: 'Grup', render: (r) => <StatusBadge status={r.entry_group} label={GROUP_LABEL[r.entry_group] ?? r.entry_group} /> },
                {
                  key: 'user',
                  label: 'Kullanıcı',
                  render: (r) => r.user_name || r.user_id ? (
                    <div>
                      <div>@{r.user_name ?? '—'}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.country_code ?? '—'}{r.agency_name ? ` · ${r.agency_name}` : ''}</div>
                    </div>
                  ) : <span className="muted">—</span>,
                },
                {
                  key: 'type',
                  label: 'Tür / açıklama',
                  render: (r) => (
                    <div>
                      <div style={{ fontSize: 11.5 }}>{r.txn_type}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.description ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'amount',
                  label: 'Tutar / Coin',
                  align: 'right',
                  render: (r) => (
                    <div>
                      {r.amount_minor !== null && r.amount_minor !== undefined && (
                        <div style={{ color: Number(r.amount_minor) < 0 ? 'var(--red, #c23b3b)' : undefined }}>{money(r.amount_minor, r.currency ?? 'USD')}</div>
                      )}
                      {r.coin_amount !== null && r.coin_amount !== undefined && (
                        <div className="muted" style={{ fontSize: 10.5 }}>{Number(r.coin_amount) > 0 ? '+' : ''}{num(r.coin_amount)} coin</div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'extra',
                  label: 'Komisyon / İade / Kesinti',
                  align: 'right',
                  render: (r) => (
                    <div style={{ fontSize: 10.5 }}>
                      {Number(r.commission_minor) > 0 && <div>Kom: {money(r.commission_minor, r.currency ?? 'USD')}</div>}
                      {Number(r.refund_minor) > 0 && <div>İade: {money(r.refund_minor, r.currency ?? 'USD')}</div>}
                      {Number(r.fee_minor) > 0 && <div>Kesinti: {money(r.fee_minor, r.currency ?? 'USD')}</div>}
                      {!Number(r.commission_minor) && !Number(r.refund_minor) && !Number(r.fee_minor) && <span className="muted">—</span>}
                    </div>
                  ),
                },
                { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
                {
                  key: 'ref',
                  label: 'Kaynak / referans',
                  render: (r) => (
                    <div style={{ fontSize: 10.5 }}>
                      <div>{r.source ?? '—'}{r.platform ? ` · ${r.platform}` : ''}</div>
                      <div className="muted">{r.reference_type ? `${r.reference_type}: ` : ''}{String(r.reference_id ?? '').slice(0, 14)}</div>
                    </div>
                  ),
                },
              ]}
            />
            <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            {q.data.definitions && (
              <div className="muted" style={{ fontSize: 11.5 }}>
                {(q.data.definitions as unknown as { rows?: { label: string; description: string }[] }).rows?.map((d) => (
                  <div key={d.label}><strong>{d.label}:</strong> {d.description}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <Modal open={!!detail} title="Defter kaydı detayı" subtitle={detail ? String(detail.entry_id) : undefined} onClose={() => setDetail(null)} wide>
        {detail && (
          <div style={{ display: 'grid', gap: 12 }}>
            <KeyValue
              rows={[
                ['Kayıt ID', detail.entry_id],
                ['Grup', GROUP_LABEL[detail.entry_group] ?? detail.entry_group],
                ['Zaman', dt(detail.occurred_at)],
                ['Kullanıcı ID', detail.user_id ?? '—'],
                ['Kullanıcı', detail.user_name ? `@${detail.user_name}` : '—'],
                ['Ülke', detail.country_code ?? '—'],
                ['Tür', detail.txn_type],
                ['Kaynak', detail.source],
                ['Tutar (minor)', detail.amount_minor ?? '—'],
                ['Yüz tutar (minor)', detail.face_amount_minor ?? '—'],
                ['Para birimi', detail.currency ?? '—'],
                ['Coin', detail.coin_amount ?? '—'],
                ['Komisyon (minor)', detail.commission_minor ?? '—'],
                ['İade (minor)', detail.refund_minor ?? '—'],
                ['Kesinti (minor)', detail.fee_minor ?? '—'],
                ['Durum', <StatusBadge key="st" status={detail.status} />],
                ['Platform / sağlayıcı', `${detail.platform ?? '—'} / ${detail.provider ?? '—'}`],
                ['İlgili görüşme ID', detail.related_call_id ?? '—'],
                ['İlgili ödeme ID', detail.related_payment_id ?? '—'],
                ['Referans', `${detail.reference_type ?? '—'} / ${detail.reference_id ?? '—'}`],
                ['Ajans', detail.agency_name ?? (detail.agency_id ? detail.agency_id : '—')],
                ['Açıklama', detail.description ?? '—'],
              ]}
            />
            <Card title="Payload" padded>
              <JsonPretty value={detail.payload} />
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
