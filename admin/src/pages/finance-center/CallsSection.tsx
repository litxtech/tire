import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, KeyValue, Loading, Modal, Pager } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, JsonPretty, StatusBadge, Tiles, dt, duration, exportTableCsv, exportTableXlsx, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

export function CallsSection({}: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const [userA, setUserA] = useState('');
  const [userB, setUserB] = useState('');
  const [pairError, setPairError] = useState<string | null>(null);
  const [detailCallId, setDetailCallId] = useState<string | null>(null);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);
  useEffect(() => {
    setOffset(0);
  }, [filterKey]);

  const buildFilters = () => {
    const extra: Record<string, unknown> = {};
    const a = userA.trim();
    const b = userB.trim();
    if (a && b) {
      extra.user_a = a;
      extra.user_b = b;
    }
    return filtersFor(extra);
  };

  const list = useAsync(
    () =>
      rpc<Rec>('finance_calls', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: buildFilters(),
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, offset, userA, userB],
  );

  const detail = useAsync(
    () => (detailCallId ? rpc<Rec>('finance_call_detail', { p_call_id: detailCallId }) : Promise.resolve(null)),
    [detailCallId],
  );

  const rows = (list.data?.rows ?? []) as Rec[];
  const totals = (list.data?.totals ?? {}) as Rec;

  const applyPair = () => {
    const a = userA.trim();
    const b = userB.trim();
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

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <InfoBanner title="Gizlilik kuralı" tone="info">
        Görüşmelerin sesi, görüntüsü veya özel mesaj içerikleri bu finansal raporlama sisteminde tutulmaz ve gösterilmez. Yalnızca görüşme metadata’sı (taraflar, zaman, süre, durum) ve finansal hareketler (coin, komisyon, kazanç, ajans) listelenir. Görüşme çifti (iki kullanıcı arasındaki tüm görüşmeler) sorgusu denetim kaydına yazılır.
      </InfoBanner>

      <Card
        title="Kim kiminle görüşmüş? Görüşme işlem merkezi"
        subtitle="Başlatan, diğer katılımcı, süre, harcanan/yüklenen coin, platform komisyonu, üretici net kazancı ve varsa ajans komisyonu."
        actions={
          <div className="row wrap gap" style={{ alignItems: 'center' }}>
            <button
              className="btn small"
              disabled={!list.data}
              onClick={() =>
                exportTableCsv(
                  'sigo-gorusme-islemleri.csv',
                  [
                    { label: 'Görüşme ID', value: (r) => r.call_id },
                    { label: 'Oda', value: (r) => r.room_name },
                    { label: 'Durum', value: (r) => r.call_status },
                    { label: 'Bitirme nedeni', value: (r) => r.end_reason },
                    { label: 'Oluşturma', value: (r) => r.created_at },
                    { label: 'Cevaplama', value: (r) => r.answered_at ?? '' },
                    { label: 'Bitiş', value: (r) => r.ended_at ?? '' },
                    { label: 'Süre (sn)', value: (r) => r.duration_seconds },
                    { label: 'Faturalanan süre (sn)', value: (r) => r.billed_seconds },
                    { label: 'Dakika ücreti (coin)', value: (r) => r.price_per_minute },
                    { label: 'Arayan ID', value: (r) => r.caller_id },
                    { label: 'Arayan', value: (r) => r.caller_username },
                    { label: 'Aranan ID', value: (r) => r.callee_id },
                    { label: 'Aranan', value: (r) => r.callee_username },
                    { label: 'Hesaplanan coin', value: (r) => r.computed_coins },
                    { label: 'Tahsil edilen coin', value: (r) => r.charged_coins },
                    { label: 'Eksik coin', value: (r) => r.shortfall_coins },
                    { label: 'Brüt tutar (minor)', value: (r) => r.gross_minor },
                    { label: 'Platform komisyonu (minor)', value: (r) => r.commission_minor },
                    { label: 'Üretici net (minor)', value: (r) => r.creator_net_minor },
                    { label: 'Ajans komisyonu (minor)', value: (r) => r.agency_commission_minor },
                    { label: 'Para birimi', value: (r) => r.currency },
                    { label: 'Faturalama durumu', value: (r) => r.billing_status },
                    { label: 'Kazanç durumu', value: (r) => r.earnings_status },
                  ],
                  rows,
                  { report: 'calls' },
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
                  'sigo-gorusme-islemleri.xlsx',
                  'Görüşme İşlemleri',
                  [
                    ['Görüşme ID', 'Oda', 'Durum', 'Bitirme nedeni', 'Oluşturma', 'Süre (sn)', 'Faturalanan (sn)', 'Arayan ID', 'Arayan', 'Aranan ID', 'Aranan', 'Hesaplanan coin', 'Tahsil edilen coin', 'Eksik coin', 'Brüt (minor)', 'Platform kom. (minor)', 'Üretici net (minor)', 'Ajans kom. (minor)', 'Para birimi', 'Faturalama', 'Kazanç durumu'],
                    ...rows.map((r) => [
                      r.call_id,
                      r.room_name,
                      r.call_status,
                      r.end_reason,
                      r.created_at,
                      Number(r.duration_seconds ?? 0),
                      Number(r.billed_seconds ?? 0),
                      r.caller_id,
                      r.caller_username,
                      r.callee_id,
                      r.callee_username,
                      Number(r.computed_coins ?? 0),
                      Number(r.charged_coins ?? 0),
                      Number(r.shortfall_coins ?? 0),
                      Number(r.gross_minor ?? 0),
                      Number(r.commission_minor ?? 0),
                      Number(r.creator_net_minor ?? 0),
                      Number(r.agency_commission_minor ?? 0),
                      r.currency,
                      r.billing_status,
                      r.earnings_status,
                    ]),
                  ],
                  { report: 'calls' },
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
              <span>Kullanıcı A (profil ID)</span>
              <input value={userA} onChange={(e) => setUserA(e.target.value)} placeholder="uuid" style={{ minWidth: 250 }} />
            </label>
            <label className="inline-field">
              <span>Kullanıcı B (profil ID)</span>
              <input value={userB} onChange={(e) => setUserB(e.target.value)} placeholder="uuid" style={{ minWidth: 250 }} />
            </label>
            <button className="btn small primary" onClick={applyPair}>İki kullanıcı arasındaki tüm görüşmeler</button>
            <button
              className="btn small"
              onClick={() => {
                setUserA('');
                setUserB('');
                setPairError(null);
                setOffset(0);
              }}
            >
              Çift filtresini temizle
            </button>
          </div>
          {pairError && <div className="alert danger" style={{ marginTop: 8 }}>{pairError}</div>}
          <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
            Kullanıcı ID’lerini “Kullanıcı Finansları” bölümünden veya bir kullanıcı detayından kopyalayabilirsiniz. Çift filtresi yalnızca iki geçerli UUID girildiğinde uygulanır.
          </div>
        </div>

        {list.loading && !list.data && <Loading label="Görüşme işlemleri yükleniyor…" />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}

        {list.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Görüşme sayısı', value: num(totals.call_count), hint: `${num(totals.answered_count)} cevaplanan`, tone: 'accent' },
                { label: 'Tahsil edilen / hesaplanan coin', value: `${num(totals.total_charged_coins)} / ${num(totals.total_computed_coins)}`, hint: `Eksik: ${num(totals.total_shortfall_coins)} coin` },
                { label: 'Toplam süre', value: duration(totals.total_duration_seconds), hint: `Faturalanan: ${duration(totals.total_billed_seconds)}` },
                { label: 'Brüt görüşme tutarı', value: money(totals.total_gross_minor), hint: `${num(totals.charged_call_count)} ücretlendirilen · ${num(totals.uncharged_answered_count)} ücretsiz cevaplanan` },
                { label: 'Platform komisyonu', value: money(totals.total_commission_minor), hint: `${num(totals.total_commission_coins)} coin`, tone: 'positive' },
                { label: 'Üretici net kazancı', value: money(totals.total_creator_net_minor) },
                { label: 'Ajans komisyonu', value: money(totals.total_agency_commission_minor) },
              ]}
            />
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.call_id)}
              onRowClick={(r) => setDetailCallId(String(r.call_id))}
              maxHeight={600}
              emptyTitle="Görüşme bulunamadı"
              emptyHint="Seçilen filtrelerle eşleşen görüşme işlemi yok."
              columns={[
                {
                  key: 'time',
                  label: 'Tarih / saat',
                  render: (r) => (
                    <div>
                      <strong style={{ fontSize: 12 }}>{dt(r.created_at)}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>#{String(r.call_id).slice(0, 8)} · {r.room_name ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'pair',
                  label: 'Arayan → Aranan',
                  render: (r) => (
                    <div>
                      <div>@{r.caller_username ?? '—'} → @{r.callee_username ?? '—'}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.caller_public_id ?? '—'} → {r.callee_public_id ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'Durum',
                  render: (r) => (
                    <div>
                      <StatusBadge status={r.call_status} label={`${r.call_status ?? '—'}${r.end_reason ? ` · ${r.end_reason}` : ''}`} />
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.earnings_status ?? '—'} / {r.billing_status ?? '—'}</div>
                    </div>
                  ),
                },
                { key: 'dur', label: 'Süre', align: 'right', render: (r) => duration(r.duration_seconds) },
                {
                  key: 'coins',
                  label: 'Coin',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>Tahsil: {num(r.charged_coins)}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>Hesap: {num(r.computed_coins)}{Number(r.shortfall_coins) > 0 ? ` · eksik ${num(r.shortfall_coins)}` : ''}</div>
                    </div>
                  ),
                },
                {
                  key: 'money',
                  label: 'Brüt / Platform kom.',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.gross_minor, r.currency ?? 'USD')}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>Kom: {money(r.commission_minor, r.currency ?? 'USD')}</div>
                    </div>
                  ),
                },
                {
                  key: 'creator',
                  label: 'Üretici net',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.creator_net_minor, r.currency ?? 'USD')}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{num(r.creator_net_coins)} coin</div>
                    </div>
                  ),
                },
                {
                  key: 'agency',
                  label: 'Ajans',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div>{money(r.agency_commission_minor, r.currency ?? 'USD')}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.agency_name ?? '—'}</div>
                    </div>
                  ),
                },
              ]}
            />
            <Pager total={Number(list.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            <div className="muted" style={{ fontSize: 11.5 }}>
              {list.data.privacy_note ?? 'Yalnızca metadata ve finansal hareketler.'}
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={!!detailCallId}
        title="Görüşme işlem detayı"
        subtitle="Metadata + finansal hareketler · Görüntüleme denetim kaydına yazılır"
        onClose={() => setDetailCallId(null)}
        wide
      >
        {detail.loading && !detail.data && <Loading label="Görüşme detayı yükleniyor…" />}
        {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
        {detail.data && (() => {
          const c = detail.data.call ?? {};
          const caller = c.caller ?? {};
          const callee = c.callee ?? {};
          const charge = detail.data.charge;
          const earnings = detail.data.earnings;
          const commission = detail.data.commission;
          const agencyCommissions = (detail.data.agency_commissions ?? []) as Rec[];
          const coinLedger = (detail.data.coin_ledger ?? []) as Rec[];
          const events = (detail.data.events ?? []) as Rec[];
          return (
            <div style={{ display: 'grid', gap: 16 }}>
              <InfoBanner title="Gizlilik" tone="info">{detail.data.privacy_note ?? 'Ses, görüntü ve mesaj içeriği raporlanmaz.'}</InfoBanner>
              <KeyValue
                rows={[
                  ['Görüşme ID', c.call_id ?? detailCallId],
                  ['Oda', c.room_name ?? '—'],
                  ['Durum / bitirme nedeni', `${c.status ?? '—'}${c.end_reason ? ` / ${c.end_reason}` : ''}`],
                  ['Başlangıç', dt(c.created_at)],
                  ['Cevaplama', dt(c.answered_at)],
                  ['Bitiş', dt(c.ended_at)],
                  ['Süre', `${duration(c.duration_seconds)} · faturalanan ${duration(c.billed_seconds)}`],
                  ['Dakika ücreti', `${num(c.price_per_minute)} coin`],
                  ['Hesap / tahsil / eksik coin', `${num(c.computed_coins)} / ${num(c.charged_coins)} / ${num(c.shortfall_coins)}`],
                  ['Faturalama durumu', c.billing_status ?? '—'],
                  ['Arayan (başlatan)', `@${caller.username ?? '—'} · ${caller.public_id ?? '—'} · ${caller.id ?? '—'} · ${caller.country_code ?? '—'}`],
                  ['Karşı taraf (aranan)', `@${callee.username ?? '—'} · ${callee.public_id ?? '—'} · ${callee.id ?? '—'} · ${callee.country_code ?? '—'}`],
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <Card title="Ücret kaydı (call_charges)" padded>
                  {charge ? <JsonPretty value={charge} /> : <span className="muted">Ücret kaydı yok</span>}
                </Card>
                <Card title="Kazanç kaydı (earnings_ledger)" padded>
                  {earnings ? <JsonPretty value={earnings} /> : <span className="muted">Kazanç kaydı yok</span>}
                </Card>
                <Card title="Komisyon kaydı (commission_ledger)" padded>
                  {commission ? <JsonPretty value={commission} /> : <span className="muted">Komisyon kaydı yok</span>}
                </Card>
              </div>

              <Card title={`Ajans komisyonları (${agencyCommissions.length})`} padded>
                <DataTable
                  rows={agencyCommissions}
                  rowKey={(r, i) => `${r.id ?? i}`}
                  emptyTitle="Ajans komisyonu yok"
                  columns={[
                    { key: 'agency', label: 'Ajans', render: (r) => r.agency_name ?? r.agency_id },
                    { key: 'type', label: 'Tür', render: (r) => r.commission_type ?? '—' },
                    { key: 'rate', label: 'Oran (bps)', align: 'right', render: (r) => num(r.commission_rate_bps) },
                    { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.commission_amount_minor, r.currency_code ?? 'USD') },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.ledger_status} /> },
                    { key: 'period', label: 'Dönem', render: (r) => r.reference_period ?? '—' },
                    { key: 'time', label: 'Oluşturma', render: (r) => dt(r.created_at) },
                  ]}
                />
              </Card>

              <Card title={`Coin defteri hareketleri (${coinLedger.length})`} padded>
                <DataTable
                  rows={coinLedger}
                  rowKey={(r) => String(r.id)}
                  emptyTitle="Coin hareketi yok"
                  columns={[
                    { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                    { key: 'user', label: 'Kullanıcı', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{String(r.user_id).slice(0, 8)}…</span> },
                    { key: 'type', label: 'Tür', render: (r) => r.entry_type },
                    { key: 'kind', label: 'Coin türü', render: (r) => r.coin_kind ?? '—' },
                    { key: 'delta', label: 'Değişim', align: 'right', render: (r) => <span style={{ color: Number(r.delta) >= 0 ? 'var(--green, #0f8f6c)' : 'var(--red, #c23b3b)', fontWeight: 650 }}>{Number(r.delta) > 0 ? '+' : ''}{num(r.delta)}</span> },
                    { key: 'bal', label: 'Bakiye', align: 'right', render: (r) => num(r.balance_after) },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
                  ]}
                />
              </Card>

              <Card title={`Finansal olaylar (${events.length})`} padded>
                <DataTable
                  rows={events}
                  rowKey={(r) => String(r.id)}
                  emptyTitle="Olay yok"
                  columns={[
                    { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                    { key: 'type', label: 'Olay', render: (r) => r.event_type },
                    { key: 'sev', label: 'Önem', render: (r) => <StatusBadge status={r.severity} /> },
                    { key: 'amount', label: 'Tutar', align: 'right', render: (r) => r.amount_minor !== null && r.amount_minor !== undefined ? money(r.amount_minor, r.currency ?? 'USD') : '—' },
                    { key: 'coin', label: 'Coin', align: 'right', render: (r) => num(r.coin_delta) },
                    { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
                  ]}
                />
              </Card>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
