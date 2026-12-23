import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { ActionMenu, Card, ErrorBox, Loading, Modal, Note, Pager, Tabs } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, JsonPretty, StatusBadge, Tiles, dt, exportTableCsv, exportTableXlsx, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

type SpendTab = 'spending' | 'other';

export function SpendingSection({}: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [tab, setTab] = useState<SpendTab>('spending');
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Rec | null>(null);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);
  useEffect(() => {
    setOffset(0);
  }, [filterKey, tab]);

  const spending = useAsync(
    () =>
      tab !== 'spending'
        ? Promise.resolve(null)
        : rpc<Rec>('finance_coin_spending', {
            p_from: state.from,
            p_to: state.to,
            p_timezone: state.timezone,
            p_hour_from: hFrom,
            p_hour_to: hTo,
            p_filters: filtersFor(),
            p_limit: LIMIT,
            p_offset: offset,
          }),
    [tab, filterKey, offset],
  );

  const other = useAsync(
    () =>
      tab !== 'other'
        ? Promise.resolve(null)
        : rpc<Rec>('finance_coin_other_movements', {
            p_from: state.from,
            p_to: state.to,
            p_timezone: state.timezone,
            p_hour_from: hFrom,
            p_hour_to: hTo,
            p_filters: filtersFor(),
            p_limit: LIMIT,
            p_offset: offset,
          }),
    [tab, filterKey, offset],
  );

  const active = tab === 'spending' ? spending : other;
  const data = active.data;
  const rows = (data?.rows ?? []) as Rec[];

  const spendTotals = (spending.data?.totals ?? {}) as Rec;
  const spendRows = (spending.data?.rows ?? []) as Rec[];
  const byType = (spending.data?.by_type ?? []) as Rec[];

  const otherTotals = (other.data?.totals ?? {}) as Rec;
  const otherRows = (other.data?.rows ?? []) as Rec[];
  const byCategory = (other.data?.by_category ?? []) as Rec[];

  const exportCurrent = (format: 'csv' | 'xlsx') => {
    if (tab === 'spending') {
      const cols = [
        { key: 'time', label: 'Zaman', get: (r: Rec) => r.occurred_at },
        { key: 'type', label: 'Tür', get: (r: Rec) => r.spend_type },
        { key: 'spender', label: 'Harcayan', get: (r: Rec) => r.spender_username },
        { key: 'spenderId', label: 'Harcayan ID', get: (r: Rec) => r.spender_id },
        { key: 'earner', label: 'Kazanan', get: (r: Rec) => r.earner_username ?? '' },
        { key: 'earnerId', label: 'Kazanan ID', get: (r: Rec) => r.earner_id ?? '' },
        { key: 'coins', label: 'Coin', get: (r: Rec) => r.coin_amount },
        { key: 'value', label: 'Değer (minor)', get: (r: Rec) => r.coins_value_minor },
        { key: 'platform', label: 'Platform kom. (minor)', get: (r: Rec) => r.platform_commission_minor },
        { key: 'earnerNet', label: 'Kazanan net (minor)', get: (r: Rec) => r.earner_net_minor },
        { key: 'agency', label: 'Ajans kom. (minor)', get: (r: Rec) => r.agency_commission_minor },
        { key: 'agencyName', label: 'Ajans', get: (r: Rec) => r.agency_name ?? '' },
        { key: 'call', label: 'Görüşme ID', get: (r: Rec) => r.related_call_id ?? '' },
        { key: 'ref', label: 'Referans ID', get: (r: Rec) => r.reference_id ?? '' },
        { key: 'status', label: 'Durum', get: (r: Rec) => r.spend_status },
      ];
      if (format === 'csv') {
        exportTableCsv('sigo-coin-harcamalari.csv', cols.map((c) => ({ label: c.label, value: c.get })), spendRows, { report: 'coin_spending' });
      } else {
        exportTableXlsx('sigo-coin-harcamalari.xlsx', 'Coin Harcamaları', [cols.map((c) => c.label), ...spendRows.map((r) => cols.map((c) => c.get(r)))], { report: 'coin_spending' });
      }
      return;
    }
    const cols = [
      { key: 'time', label: 'Zaman', get: (r: Rec) => r.created_at },
      { key: 'user', label: 'Kullanıcı', get: (r: Rec) => r.username },
      { key: 'userId', label: 'Kullanıcı ID', get: (r: Rec) => r.user_id },
      { key: 'type', label: 'Hareket türü', get: (r: Rec) => r.entry_type },
      { key: 'kind', label: 'Coin türü', get: (r: Rec) => r.coin_kind },
      { key: 'delta', label: 'Değişim', get: (r: Rec) => r.delta },
      { key: 'balance', label: 'Bakiye', get: (r: Rec) => r.balance_after },
      { key: 'status', label: 'Durum', get: (r: Rec) => r.status },
      { key: 'payment', label: 'Ödeme ID', get: (r: Rec) => r.payment_id ?? '' },
      { key: 'task', label: 'Görev ödülü ID', get: (r: Rec) => r.task_reward_id ?? '' },
      { key: 'referral', label: 'Referans ödülü ID', get: (r: Rec) => r.referral_reward_id ?? '' },
      { key: 'photo', label: 'Özel fotoğraf ID', get: (r: Rec) => r.private_photo_id ?? '' },
    ];
    if (format === 'csv') {
      exportTableCsv('sigo-diger-coin-hareketleri.csv', cols.map((c) => ({ label: c.label, value: c.get })), otherRows, { report: 'coin_other' });
    } else {
      exportTableXlsx('sigo-diger-coin-hareketleri.xlsx', 'Diğer Coin Hareketleri', [cols.map((c) => c.label), ...otherRows.map((r) => cols.map((c) => c.get(r)))], { report: 'coin_other' });
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="row wrap gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Tabs<SpendTab>
          className="compact"
          tabs={[
            { id: 'spending', label: 'Coin harcamaları', count: spending.data ? Number(spending.data.total_count ?? 0) : undefined },
            { id: 'other', label: 'Diğer coin hareketleri (bakiye/ödül)', count: other.data ? Number(other.data.total_count ?? 0) : undefined },
          ]}
          active={tab}
          onChange={setTab}
        />
        <ActionMenu
          disabled={!data}
          items={[
            { id: 'csv', label: 'CSV', icon: 'download', onSelect: () => exportCurrent('csv') },
            { id: 'xlsx', label: 'Excel', icon: 'download', onSelect: () => exportCurrent('xlsx') },
          ]}
        />
      </div>

      {tab === 'spending' ? (
        <Note tone="info" icon="info" title="Coin harcamaları = tüketim geliri ölçüsü">
          Görüşme, hediye, çerçeve ve özel fotoğraf harcamaları; harcayan, kazanan, platform komisyonu, kullanıcı kazancı ve ajans komisyonu ile listelenir. Coin satın alma nakit geliriyle aynı gelir olarak toplanmaz; buradaki tutarlar coin tüketim değeridir.
        </Note>
      ) : (
        <Note tone="info" icon="info" title="Ayrı coin kategorileri">
          Promosyon/bonus, görev ödülü, davet ödülü, kimlik doğrulama ödülü, yıldız ödülü, özel fotoğraf satışı, yönetici düzeltmesi ve iade gibi hareketler ayrı kategorilerde tutulur; nakit gelir veya harcama geliri olarak sayılmaz.
        </Note>
      )}

      {active.loading && !data && <Loading label="Coin hareketleri yükleniyor…" />}
      {active.error && <ErrorBox error={active.error} onRetry={active.reload} />}

      {tab === 'spending' && spending.data && (
        <div style={{ display: 'grid', gap: 14 }}>
          <Tiles
            items={[
              { label: 'Harcama işlemi', value: num(spendTotals.spend_count), tone: 'accent' },
              { label: 'Harcanan coin', value: num(spendTotals.total_coins_spent), hint: `Görüşme ${num(spendTotals.call_spend_coins)} · Hediye ${num(spendTotals.gift_spend_coins)} · Çerçeve ${num(spendTotals.frame_spend_coins)} · Fotoğraf ${num(spendTotals.private_photo_spend_coins)} · Diğer ${num(spendTotals.other_spend_coins)}` },
              { label: 'Tüketim değeri', value: money(spendTotals.total_value_minor) },
              { label: 'Platform komisyonu', value: money(spendTotals.platform_commission_minor), tone: 'positive' },
              { label: 'Kullanıcı net kazancı', value: money(spendTotals.creator_net_minor), hint: `Brüt: ${money(spendTotals.creator_gross_minor)}` },
              { label: 'Ajans komisyonu', value: money(spendTotals.agency_commission_minor) },
            ]}
          />
          <Card title="Türe göre dağılım" padded>
            <DataTable
              rows={byType}
              rowKey={(r, i) => `${r.spend_type}-${i}`}
              emptyTitle="Dağılım yok"
              columns={[
                { key: 'type', label: 'Harcama türü', render: (r) => <StatusBadge status={r.spend_type === 'call_spend' ? 'actual' : 'info'} label={r.spend_type} /> },
                { key: 'count', label: 'İşlem', align: 'right', render: (r) => num(r.count) },
                { key: 'coins', label: 'Coin', align: 'right', render: (r) => num(r.coins) },
                { key: 'value', label: 'Değer', align: 'right', render: (r) => money(r.value_minor) },
                { key: 'comm', label: 'Platform komisyonu', align: 'right', render: (r) => money(r.platform_commission_minor) },
                { key: 'creator', label: 'Kullanıcı net', align: 'right', render: (r) => money(r.creator_net_minor) },
              ]}
            />
          </Card>
          <Card title={`Coin harcama hareketleri (${num(spending.data.total_count)})`}>
            <DataTable
              rows={spendRows}
              rowKey={(r, i) => `${r.spend_id}-${i}`}
              onRowClick={(r) => setDetail(r)}
              maxHeight={600}
              emptyTitle="Coin harcaması bulunamadı"
              columns={[
                { key: 'time', label: 'Zaman', render: (r) => dt(r.occurred_at) },
                { key: 'type', label: 'Tür', render: (r) => <StatusBadge status={r.spend_type === 'call_spend' ? 'actual' : 'info'} label={r.spend_type} /> },
                {
                  key: 'spender',
                  label: 'Harcayan → Kazanan',
                  render: (r) => (
                    <div>
                      <div>@{r.spender_username ?? '—'} → {r.earner_username ? `@${r.earner_username}` : '—'}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.spender_country ?? '—'}{r.agency_name ? ` · Ajans: ${r.agency_name}` : ''}</div>
                    </div>
                  ),
                },
                { key: 'coins', label: 'Coin', align: 'right', render: (r) => num(r.coin_amount) },
                { key: 'value', label: 'Değer', align: 'right', render: (r) => money(r.coins_value_minor) },
                { key: 'comm', label: 'Platform kom.', align: 'right', render: (r) => money(r.platform_commission_minor) },
                { key: 'earner', label: 'Kazanan net', align: 'right', render: (r) => money(r.earner_net_minor) },
                { key: 'agency', label: 'Ajans kom.', align: 'right', render: (r) => money(r.agency_commission_minor) },
                { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.spend_status} /> },
              ]}
            />
            <Pager total={Number(spending.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>{spending.data.note}</div>
          </Card>
        </div>
      )}

      {tab === 'other' && other.data && (
        <div style={{ display: 'grid', gap: 14 }}>
          <Tiles
            items={[
              { label: 'Hareket sayısı', value: num(otherTotals.movement_count), tone: 'accent' },
              { label: 'Net coin', value: num(otherTotals.net_coins), hint: `Artı ${num(otherTotals.positive_coins)} · eksi ${num(otherTotals.negative_coins)}` },
              { label: 'Promosyon / bonus', value: num(otherTotals.promo_bonus_coins) },
              { label: 'Görev + davet ödülü', value: `${num(otherTotals.task_reward_coins)} + ${num(otherTotals.referral_reward_coins)}`, hint: `Kimlik ${num(otherTotals.identity_reward_coins)} · Yıldız ${num(otherTotals.star_reward_coins)}` },
              { label: 'Özel fotoğraf satışı', value: num(otherTotals.private_photo_sale_coins) },
              { label: 'Yönetici düzeltmesi', value: num(otherTotals.admin_adjustment_coins), hint: `İade: ${num(otherTotals.refund_coins)} coin` },
            ]}
          />
          <Card title="Kategoriye göre dağılım" padded>
            <DataTable
              rows={byCategory}
              rowKey={(r, i) => `${r.entry_type}-${i}`}
              emptyTitle="Kategori yok"
              columns={[
                { key: 'type', label: 'Hareket türü', render: (r) => r.entry_type },
                { key: 'count', label: 'Hareket', align: 'right', render: (r) => num(r.count) },
                { key: 'coins', label: 'Net coin', align: 'right', render: (r) => num(r.coins) },
                { key: 'pos', label: 'Artı coin', align: 'right', render: (r) => num(r.positive_coins) },
                { key: 'neg', label: 'Eksi coin', align: 'right', render: (r) => num(r.negative_coins) },
              ]}
            />
          </Card>
          <Card title={`Diğer coin hareketleri (${num(other.data.total_count)})`}>
            <DataTable
              rows={otherRows}
              rowKey={(r) => String(r.id)}
              onRowClick={(r) => setDetail(r)}
              maxHeight={600}
              emptyTitle="Coin hareketi bulunamadı"
              columns={[
                { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                { key: 'user', label: 'Kullanıcı', render: (r) => <div><strong>@{r.username ?? '—'}</strong><div className="muted" style={{ fontSize: 10.5 }}>{r.country_code ?? '—'} · {r.public_id ?? '—'}</div></div> },
                { key: 'type', label: 'Hareket türü', render: (r) => <StatusBadge status={r.entry_type} label={r.entry_type} /> },
                { key: 'kind', label: 'Coin türü', render: (r) => r.coin_kind ?? '—' },
                { key: 'delta', label: 'Değişim', align: 'right', render: (r) => <span style={{ color: Number(r.delta) >= 0 ? 'var(--green, #0f8f6c)' : 'var(--red, #c23b3b)', fontWeight: 650 }}>{Number(r.delta) > 0 ? '+' : ''}{num(r.delta)}</span> },
                { key: 'balance', label: 'Bakiye', align: 'right', render: (r) => num(r.balance_after) },
                { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
              ]}
            />
            <Pager total={Number(other.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>{other.data.note}</div>
          </Card>
        </div>
      )}

      <Modal open={!!detail} title="Coin hareketi detayı" onClose={() => setDetail(null)}>
        {detail && <JsonPretty value={detail} />}
      </Modal>
    </div>
  );
}
