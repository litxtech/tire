import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, KeyValue, Loading, Modal, Pager } from '../../components/ui';
import { formatTimeInTz, useFinanceFilters } from './filters';
import { BarChart, DataTable, StatusBadge, Tiles, dt, d, duration, exportTableCsv, exportTableXlsx, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const SORTS: { id: string; label: string }[] = [
  { id: 'net_contribution', label: 'Doğrulanmış net katkı' },
  { id: 'coins_spent', label: 'Harcanan coin' },
  { id: 'spend_cash', label: 'Brüt nakit ödeme' },
  { id: 'purchases', label: 'Ödeme sayısı' },
  { id: 'calls', label: 'Görüşme sayısı' },
  { id: 'duration', label: 'Görüşme süresi' },
  { id: 'refunds', label: 'İade tutarı' },
  { id: 'earnings', label: 'İçerik üretici net kazancı' },
  { id: 'ltv', label: 'Yaşam boyu değer (LTV)' },
  { id: 'recent', label: 'Son işlem tarihi' },
  { id: 'coins_bought', label: 'Satın alınan coin' },
];

const LIMIT = 25;

export function UsersSection({ drillExtra }: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const initialSort = typeof drillExtra?.sort === 'string' && SORTS.some((s) => s.id === drillExtra.sort) ? drillExtra.sort : 'net_contribution';
  const [sort, setSort] = useState(initialSort);
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    if (drillExtra?.sort && SORTS.some((s) => s.id === drillExtra.sort)) {
      setSort(drillExtra.sort);
      setOffset(0);
    }
  }, [drillExtra]);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);

  useEffect(() => {
    setOffset(0);
  }, [filterKey, sort]);

  const list = useAsync(
    () =>
      rpc<Rec>('finance_users', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
        p_sort: sort,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, sort, offset],
  );

  const detail = useAsync(
    () => {
      if (!detailId) return Promise.resolve(null);
      return rpc<Rec>('finance_user_detail', {
        p_user_id: detailId,
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
        p_limit: 25,
      });
    },
    [detailId, filterKey],
  );

  const rows = (list.data?.rows ?? []) as Rec[];

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Card
        title="Kullanıcı finansal takibi"
        subtitle="Kullanıcı araması, sıralama ve tarih aralığı ile tüm kullanıcıların finansal hareketleri. Satıra tıklayarak kullanıcının kronolojik hareketlerini, cüzdanlarını ve görüşmelerini inceleyin."
        actions={
          <div className="row wrap gap" style={{ alignItems: 'center' }}>
            <label className="inline-field">
              <span>Sıralama</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn small"
              disabled={!list.data}
              onClick={() =>
                exportTableCsv(
                  `sigo-kullanici-finans-${sort}.csv`,
                  [
                    { label: 'Kullanıcı ID', value: (r) => r.user_id },
                    { label: 'Kullanıcı adı', value: (r) => r.username },
                    { label: 'Public ID', value: (r) => r.public_id },
                    { label: 'Ülke', value: (r) => r.country_code },
                    { label: 'Kayıt tarihi', value: (r) => r.registered_at },
                    { label: 'Brüt ödeme (minor)', value: (r) => r.gross_payments_minor },
                    { label: 'Ödeme sayısı', value: (r) => r.payment_count },
                    { label: 'İade (minor)', value: (r) => r.refunds_minor },
                    { label: 'Net ödeme katkısı (minor)', value: (r) => r.net_payment_contribution_minor },
                    { label: 'Net durumu', value: (r) => r.net_payment_status },
                    { label: 'Doğrulanmış net katkı (minor)', value: (r) => r.verified_net_contribution_minor },
                    { label: 'Doğrulama durumu', value: (r) => r.verified_net_contribution_status },
                    { label: 'Satın alınan coin', value: (r) => r.coins_purchased },
                    { label: 'Bonus coin', value: (r) => r.coins_bonus },
                    { label: 'Harcanan coin', value: (r) => r.coins_spent },
                    { label: 'Görüşme sayısı', value: (r) => r.call_count_total },
                    { label: 'Görüşme süresi (sn)', value: (r) => r.call_duration_seconds },
                    { label: 'Üretici net kazanç (minor)', value: (r) => r.creator_net_minor },
                    { label: 'Ajans', value: (r) => r.agency_name ?? '' },
                    { label: 'LTV brüt (minor)', value: (r) => r.ltv_gross_paid_minor },
                    { label: 'Son işlem', value: (r) => r.last_transaction_at ?? '' },
                  ],
                  rows,
                  { report: 'users', sort },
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
                  `sigo-kullanici-finans-${sort}.xlsx`,
                  'Kullanıcı Finans',
                  [
                    ['Kullanıcı ID', 'Kullanıcı adı', 'Public ID', 'Ülke', 'Kayıt', 'Brüt ödeme (minor)', 'Ödeme sayısı', 'İade (minor)', 'Net ödeme katkısı (minor)', 'Net durumu', 'Doğrulanmış net katkı (minor)', 'Durum', 'Coin satın alınan', 'Bonus coin', 'Harcanan coin', 'Görüşme', 'Süre (sn)', 'Üretici net (minor)', 'Ajans', 'LTV brüt (minor)', 'Son işlem'],
                    ...rows.map((r) => [
                      r.user_id,
                      r.username,
                      r.public_id,
                      r.country_code,
                      r.registered_at ? d(r.registered_at) : '',
                      Number(r.gross_payments_minor ?? 0),
                      Number(r.payment_count ?? 0),
                      Number(r.refunds_minor ?? 0),
                      Number(r.net_payment_contribution_minor ?? 0),
                      r.net_payment_status,
                      Number(r.verified_net_contribution_minor ?? 0),
                      r.verified_net_contribution_status,
                      Number(r.coins_purchased ?? 0),
                      Number(r.coins_bonus ?? 0),
                      Number(r.coins_spent ?? 0),
                      Number(r.call_count_total ?? 0),
                      Number(r.call_duration_seconds ?? 0),
                      Number(r.creator_net_minor ?? 0),
                      r.agency_name ?? '',
                      Number(r.ltv_gross_paid_minor ?? 0),
                      r.last_transaction_at ?? '',
                    ]),
                  ],
                  { report: 'users', sort },
                )
              }
            >
              Excel indir
            </button>
          </div>
        }
      >
        <InfoBanner title="Ölçü ayrımı" tone="info">
          Coin satışı (nakit), coin bakiyesi ve harcanan coin farklı ölçülerdir; toplanmaz. Doğrulanmış net katkı yalnızca ödeme maliyetleri tamamen gerçek kayıtlarla biliniyorsa “doğrulanmış” işaretlenir; eksik maliyet varsa tahmini olarak kalır.
        </InfoBanner>

        {list.loading && !list.data && <Loading label="Kullanıcı finansları yükleniyor…" />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}

        {list.data && (
          <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
            <div className="row wrap gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="muted" style={{ fontSize: 12 }}>
                {list.data.range?.from_date} – {list.data.range?.to_date} · {list.data.range?.timezone} · Toplam {num(list.data.total_count)} kullanıcı
              </span>
              <span className="muted" style={{ fontSize: 12 }}>Sıralama: {SORTS.find((s) => s.id === sort)?.label ?? sort}</span>
            </div>
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.user_id)}
              onRowClick={(r) => setDetailId(String(r.user_id))}
              maxHeight={620}
              columns={[
                {
                  key: 'user',
                  label: 'Kullanıcı',
                  render: (r) => (
                    <div>
                      <strong>@{r.username ?? '—'}</strong>
                      <div className="muted" style={{ fontSize: 11 }}>{r.public_id ?? '—'} · {r.country_code ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'cash',
                  label: 'Nakit',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.gross_payments_minor)}</div>
                      <div className="muted" style={{ fontSize: 11 }}>{num(r.payment_count)} ödeme · iade {money(r.refunds_minor)}</div>
                    </div>
                  ),
                },
                {
                  key: 'net',
                  label: 'Net katkı',
                  align: 'right',
                  render: (r) => (
                    <div>
                      {r.verified_net_contribution_status === 'complete' || r.verified_net_contribution_status === 'verified' ? (
                        <div>{money(r.verified_net_contribution_minor)}</div>
                      ) : (
                        <div>
                          <StatusBadge status="missing_cost" label={r.verified_net_contribution_status === 'estimated' ? 'Tahmini' : 'Eksik maliyet'} />
                          <div className="muted" style={{ fontSize: 11 }}>{money(r.verified_net_contribution_minor)}</div>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'coins',
                  label: 'Coin',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>Alınan: {num(r.coins_purchased)}</div>
                      <div className="muted" style={{ fontSize: 11 }}>Harcanan: {num(r.coins_spent)} · Bonus: {num(r.coins_bonus)}</div>
                    </div>
                  ),
                },
                {
                  key: 'calls',
                  label: 'Görüşme',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{num(r.call_count_total)}</div>
                      <div className="muted" style={{ fontSize: 11 }}>{duration(r.call_duration_seconds)}</div>
                    </div>
                  ),
                },
                {
                  key: 'creator',
                  label: 'Üretici net',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.creator_net_minor)}</div>
                      <div className="muted" style={{ fontSize: 11 }}>Ajans: {r.agency_name ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'ltv',
                  label: 'LTV',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.ltv_gross_paid_minor)}</div>
                      <div className="muted" style={{ fontSize: 11 }}>{num(r.ltv_payment_count)} ödeme</div>
                    </div>
                  ),
                },
                { key: 'last', label: 'Son işlem', render: (r) => <span style={{ fontSize: 11.5 }}>{dt(r.last_transaction_at)}</span> },
              ]}
            />
            <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            {list.data.definitions && (
              <div className="muted" style={{ fontSize: 12 }}>
                {Object.entries(list.data.definitions as Record<string, string>).map(([k, v]) => (
                  <div key={k}><strong>{k}:</strong> {v}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <Modal
        open={!!detailId}
        title={`Kullanıcı finansal detayı${detail.data?.profile?.username ? ` · @${detail.data.profile.username}` : ''}`}
        subtitle={`${state.from} – ${state.to} · ${state.timezone} · Görüntüleme denetim kaydına yazılır`}
        onClose={() => setDetailId(null)}
        wide
      >
        {detail.loading && !detail.data && <Loading label="Kullanıcı detayı yükleniyor…" />}
        {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
        {detail.data && (() => {
          const p = detail.data.profile ?? {};
          const f = detail.data.financials ?? {};
          const cw = detail.data.coin_wallet ?? {};
          const ew = detail.data.earnings_wallet ?? {};
          const ag = detail.data.agency;
          const trend = (detail.data.monthly_trend ?? []) as Rec[];
          const transactions = (detail.data.recent_transactions ?? []) as Rec[];
          const calls = (detail.data.recent_calls ?? []) as Rec[];
          return (
            <div style={{ display: 'grid', gap: 16 }}>
              <KeyValue
                rows={[
                  ['Kullanıcı ID', p.id ?? detailId],
                  ['Kullanıcı adı', `@${p.username ?? '—'}`],
                  ['Public ID', p.public_id ?? '—'],
                  ['Kayıt tarihi', p.created_at ? dt(p.created_at) : '—'],
                  ['Ülke', p.country_code ?? '—'],
                  ['Kimlik doğrulama', p.identity_verified ? 'Doğrulandı' : 'Doğrulanmadı'],
                  ['Acil durum / ajans bağlantısı', ag ? `${ag.agency_name ?? ag.agency_id} · ${ag.creator_status ?? '—'}${ag.contract_status ? ` / ${ag.contract_status}` : ''}` : 'Ajans bağlantısı yok'],
                  ['Son işlem tarihi', f.last_transaction_at ? dt(f.last_transaction_at) : '—'],
                ]}
              />
              <Tiles
                items={[
                  { label: 'Brüt ödeme', value: money(f.gross_payments_minor), hint: `${num(f.payment_count)} ödeme`, tone: 'accent' },
                  { label: 'İade', value: money(f.refunds_minor), hint: `${num(f.refund_count)} iade` },
                  {
                    label: 'Net ödeme katkısı',
                    value: f.net_payment_status === 'complete' ? money(f.net_payment_contribution_minor) : 'Eksik maliyet bilgisi',
                    hint: `Durum: ${f.net_payment_status ?? '—'} · Kesinti gerçek ${money(f.fees_known_minor)} / tahmini ${money(f.fees_estimated_minor)} · eksik ${num(f.fees_missing_count)}`,
                    tone: f.net_payment_status === 'complete' ? 'positive' : 'warning',
                  },
                  {
                    label: 'Doğrulanmış net katkı',
                    value: f.verified_net_contribution_status === 'complete' || f.verified_net_contribution_status === 'verified' ? money(f.verified_net_contribution_minor) : 'Eksik maliyet bilgisi',
                    hint: `Durum: ${f.verified_net_contribution_status ?? '—'} · Görüşme kom. ${money(f.caller_call_platform_commission_minor)} · Hediye ${money(f.gift_value_minor)} · Çerçeve ${money(f.frame_value_minor)} · Fotoğraf ${money(f.photo_commission_value_minor)}`,
                  },
                  { label: 'Satın alınan coin', value: num(f.coins_purchased), hint: `Bonus: ${num(f.coins_bonus)} · Ödül: ${num(f.coins_rewards)} · Yönetici düz.: ${num(f.coins_admin_adjustment_net)}` },
                  { label: 'Harcanan coin', value: num(f.coins_spent), hint: `Görüşme ${num(f.call_spend_coins)} · Hediye ${num(f.gift_spend_coins)} · Çerçeve ${num(f.frame_spend_coins)} · Fotoğraf ${num(f.photo_spend_coins)}` },
                  { label: 'Kazanılan coin (fotoğraf satışı)', value: num(f.coins_earned_sales) },
                  { label: 'Görüşme sayısı / süre', value: `${num(f.call_count_total)} / ${duration(f.call_duration_seconds)}`, hint: `Arayan ${num(f.call_count_caller)} · Aranan ${num(f.call_count_callee)}` },
                  { label: 'İçerik üretici net kazancı', value: money(f.creator_net_minor), hint: `Brüt ${money(f.creator_gross_minor)} · Platform kom. ${money(f.creator_platform_commission_minor)} · Bekleyen ${money(f.creator_pending_minor)} · Kullanılabilir ${money(f.creator_available_minor)}` },
                  { label: 'Ajans komisyonu', value: money(f.agency_commission_minor) },
                  { label: 'LTV (yaşam boyu değeri)', value: money(f.ltv_gross_paid_minor), hint: `Net ${money(f.ltv_net_paid_minor)} · İade ${money(f.ltv_refunds_minor)} · İlk ${dt(f.ltv_first_paid_at)} · Son ${dt(f.ltv_last_paid_at)} · ${f.ltv_status ?? ''}` },
                ]}
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <Card title="Coin cüzdanı" padded>
                  {detail.data.coin_wallet ? (
                    <KeyValue
                      rows={[
                        ['Satın alınan', num(cw.purchased_coins)],
                        ['Bonus', num(cw.bonus_coins)],
                        ['Toplam', num(cw.total_coins)],
                        ['Harcanan', num(cw.spent_coins)],
                        ['Güncelleme', dt(cw.updated_at)],
                      ]}
                    />
                  ) : (
                    <span className="muted">Cüzdan kaydı yok</span>
                  )}
                </Card>
                <Card title="Kazanç cüzdanı" padded>
                  {detail.data.earnings_wallet ? (
                    <KeyValue
                      rows={[
                        ['Para birimi', ew.currency ?? 'USD'],
                        ['Bekleyen', money(ew.pending_minor, ew.currency ?? 'USD')],
                        ['Kullanılabilir', money(ew.available_minor, ew.currency ?? 'USD')],
                        ['İşlemde', money(ew.in_transaction_minor, ew.currency ?? 'USD')],
                        ['Çekilen', money(ew.withdrawn_minor, ew.currency ?? 'USD')],
                        ['Güncelleme', dt(ew.updated_at)],
                      ]}
                    />
                  ) : (
                    <span className="muted">Kazanç cüzdanı kaydı yok</span>
                  )}
                </Card>
              </div>

              <Card title="Aylık gelişim (son 12 ay)" padded>
                <BarChart
                  points={trend.map((b) => ({
                    label: b.label ?? b.bucket,
                    sublabel: b.short_label ?? b.label,
                    value: Number(b.gross_payments_minor ?? 0) + Number(b.platform_coin_revenue_minor ?? 0),
                    meta: `Brüt ödeme ${money(b.gross_payments_minor)} · Coin tüketim geliri ${money(b.platform_coin_revenue_minor)}`,
                  }))}
                  formatValue={(v) => money(v)}
                  height={200}
                />
                <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>Grafik yüksekliği: brüt ödeme + platform coin tüketim geliri (nakit ve tüketim geliri ayrı bileşenlerdir).</div>
              </Card>

              <Card title={`Son görüşmeler (${calls.length})`} padded>
                <DataTable
                  rows={calls}
                  rowKey={(r) => String(r.call_id)}
                  maxHeight={260}
                  emptyTitle="Görüşme yok"
                  columns={[
                    { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                    { key: 'pair', label: 'Taraflar', render: (r) => <span>@{r.caller_username ?? '—'} → @{r.callee_username ?? '—'}</span> },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} label={`${r.status ?? '—'}${r.end_reason ? ` / ${r.end_reason}` : ''}`} /> },
                    { key: 'dur', label: 'Süre', align: 'right', render: (r) => duration(r.duration_seconds) },
                    { key: 'coins', label: 'Coin', align: 'right', render: (r) => `${num(r.charged_coins)} / ${num(r.computed_coins)}` },
                    { key: 'comm', label: 'Platform kom.', align: 'right', render: (r) => money(r.commission_minor) },
                    { key: 'net', label: 'Üretici net', align: 'right', render: (r) => money(r.creator_net_minor) },
                  ]}
                />
              </Card>

              <Card title={`Kronolojik finansal hareketler (${transactions.length})`} subtitle="Salt okunur defter kayıtları; en yeni üstte" padded>
                <DataTable
                  rows={transactions}
                  rowKey={(r) => String(r.entry_id)}
                  maxHeight={320}
                  emptyTitle="Hareket yok"
                  columns={[
                    { key: 'time', label: 'Zaman', render: (r) => <span style={{ fontSize: 12 }}>{formatTimeInTz(r.occurred_at, state.timezone)}<div className="muted" style={{ fontSize: 10.5 }}>{d(r.occurred_at)}</div></span> },
                    { key: 'group', label: 'Grup', render: (r) => <StatusBadge status={r.entry_group} label={r.entry_group} /> },
                    { key: 'type', label: 'Tür', render: (r) => <span style={{ fontSize: 11.5 }}>{r.txn_type}</span> },
                    {
                      key: 'amount',
                      label: 'Tutar / Coin',
                      align: 'right',
                      render: (r) => (
                        <div>
                          {r.amount_minor !== null && r.amount_minor !== undefined && <div>{money(r.amount_minor, r.currency ?? 'USD')}</div>}
                          {r.coin_amount !== null && r.coin_amount !== undefined && <div className="muted" style={{ fontSize: 11 }}>{Number(r.coin_amount) > 0 ? '+' : ''}{num(r.coin_amount)} coin</div>}
                        </div>
                      ),
                    },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
                    { key: 'desc', label: 'Açıklama', render: (r) => <span style={{ fontSize: 11.5 }}>{r.description ?? '—'}</span> },
                  ]}
                />
              </Card>
              {detail.data.definitions && (
                <div className="muted" style={{ fontSize: 12 }}>
                  <div><strong>Doğrulanmış net katkı:</strong> {detail.data.definitions.verified_net_contribution}</div>
                  <div><strong>Gizlilik:</strong> {detail.data.definitions.privacy}</div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
