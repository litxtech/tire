import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, Loading, Modal, Pager } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, JsonPretty, StatusBadge, dt, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

const ACTION_LABEL: Record<string, string> = {
  view_report: 'Rapor görüntüleme',
  generate_report: 'Rapor oluşturma',
  download_report: 'Rapor indirme',
  print_report: 'Rapor yazdırma',
  share_report: 'Rapor paylaşma',
  export_csv: 'CSV dışa aktarma',
  export_xlsx: 'Excel dışa aktarma',
  view_call_detail: 'Görüşme detayı görüntüleme',
  view_call_pair: 'İki kullanıcı görüşmeleri görüntüleme',
  view_user_finance: 'Kullanıcı finans detayı görüntüleme',
  view_agency_finance: 'Ajans finans detayı görüntüleme',
  view_finance_center: 'Finansal Kontrol Merkezi açılışı',
  view_section: 'Bölüm görüntüleme',
  view_audit: 'Denetim kayıtları görüntüleme',
  view_report_archive: 'Rapor arşivi görüntüleme',
  view_ledger: 'Defter görüntüleme',
  view_anomalies: 'Anomali görüntüleme',
  view_reconciliation: 'Mutabakat görüntüleme',
  view_rankings: 'Sıralama görüntüleme',
  view_closure: 'Günlük kapanış görüntüleme',
};

export function AuditSection({}: SectionProps) {
  const { state } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('');
  const [actorId, setActorId] = useState('');
  const [detail, setDetail] = useState<Rec | null>(null);

  const [testData, setTestData] = useState<Rec | null>(null);
  const [testError, setTestError] = useState<Error | null>(null);
  const [testLoading, setTestLoading] = useState(false);

  const key = JSON.stringify([state.from, state.to, state.timezone, action, search, entity, actorId]);
  useEffect(() => {
    setOffset(0);
  }, [key]);

  const q = useAsync(
    () =>
      rpc<Rec>('finance_audit_list', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_search: search.trim() || null,
        p_action: action || null,
        p_actor_id: actorId.trim() || null,
        p_entity: entity.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [key, offset],
  );

  const runSelfTest = async () => {
    setTestLoading(true);
    setTestError(null);
    try {
      const res = await rpc<Rec>('finance_self_test', {});
      setTestData(res);
    } catch (err) {
      setTestError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setTestLoading(false);
    }
  };

  const rows = (q.data?.rows ?? []) as Rec[];
  const actions = (q.data?.actions ?? []) as string[];
  const tests = (testData?.tests ?? []) as Rec[];

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <InfoBanner title="Denetim kayıtları" tone="info">
        Finansal rapor görüntüleme, dışa aktarma, PDF oluşturma/indirme/yazdırma/paylaşma ve hassas detay erişimleri burada kayıtlıdır. {q.data?.note ?? ''}
      </InfoBanner>

      <Card
        title="Denetim kaydı arama"
        subtitle="Hangi admin hangi finansal işlemi ne zaman yaptı? Kimlik, işlem, hedef kullanıcı ve ayrıntılar."
      >
        <div className="table-wrap" style={{ marginBottom: 14 }}>
          <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
            <label className="inline-field">
              <span>İşlem</span>
              <select value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="">Tümü</option>
                {actions.map((a) => (
                  <option key={a} value={a}>{ACTION_LABEL[a] ? `${ACTION_LABEL[a]} (${a})` : a}</option>
                ))}
              </select>
            </label>
            <label className="inline-field">
              <span>Arama</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="admin, kullanıcı, açıklama" />
            </label>
            <label className="inline-field">
              <span>Varlık türü</span>
              <input value={entity} onChange={(e) => setEntity(e.target.value)} placeholder="finance_center, report…" />
            </label>
            <label className="inline-field">
              <span>Aktör (admin) ID</span>
              <input value={actorId} onChange={(e) => setActorId(e.target.value)} placeholder="uuid" style={{ minWidth: 240 }} />
            </label>
            <button className="btn small" onClick={() => { setAction(''); setSearch(''); setEntity(''); setActorId(''); }}>Temizle</button>
          </div>
        </div>

        {q.loading && !q.data && <Loading label="Denetim kayıtları yükleniyor…" />}
        {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
        {q.data && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="muted" style={{ fontSize: 12 }}>
              {q.data.range?.from_date} – {q.data.range?.to_date} · {q.data.range?.timezone} · Toplam {num(q.data.total_count)} kayıt
            </div>
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.id)}
              onRowClick={(r) => setDetail(r)}
              maxHeight={600}
              emptyTitle="Denetim kaydı bulunamadı"
              columns={[
                { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
                { key: 'action', label: 'İşlem', render: (r) => <StatusBadge status={r.action} label={ACTION_LABEL[r.action] ?? r.action} /> },
                {
                  key: 'actor',
                  label: 'Admin',
                  render: (r) => (
                    <div>
                      <strong>{r.actor_name ?? r.actor_username ?? '—'}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>@{r.actor_username ?? '—'} · {r.actor_role ?? '—'}</div>
                    </div>
                  ),
                },
                { key: 'target', label: 'Hedef kullanıcı', render: (r) => r.target_username ? `@${r.target_username}` : '—' },
                { key: 'entity', label: 'Varlık', render: (r) => <span style={{ fontSize: 11.5 }}>{r.entity ?? '—'}{r.entity_id ? `: ${String(r.entity_id).slice(0, 8)}…` : ''}</span> },
                { key: 'details', label: 'Ayrıntı', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.details ? JSON.stringify(r.details).slice(0, 90) : '—'}</span> },
              ]}
            />
            <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          </div>
        )}
      </Card>

      <Card
        title="Raporlama doğrulama testleri (self-test)"
        subtitle="Finansal hesaplama ve defter tutarlılığını canlı veritabanında doğrular."
        actions={<button className="btn small primary" disabled={testLoading} onClick={() => void runSelfTest()}>{testLoading ? 'Çalıştırılıyor…' : 'Testleri çalıştır'}</button>}
      >
        {testError && <ErrorBox error={testError} onRetry={() => void runSelfTest()} />}
        {!testData && !testError && !testLoading && (
          <div className="muted" style={{ fontSize: 12 }}>Testleri çalıştırmak için yukarıdaki butona tıklayın. Sonuçlar gerçek veritabanı üzerinde hesaplanır.</div>
        )}
        {testData && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="row wrap gap" style={{ alignItems: 'center' }}>
              <StatusBadge status={testData.passed ? 'passed' : 'failed'} label={testData.passed ? 'Tümü geçti' : 'Başarısız test var'} />
              <span className="muted" style={{ fontSize: 12 }}>{num(testData.test_count)} test · kontrol zamanı {dt(testData.checked_at)}</span>
            </div>
            <DataTable
              rows={tests}
              rowKey={(r, i) => `${r.name}-${i}`}
              emptyTitle="Test yok"
              columns={[
                { key: 'name', label: 'Test', render: (r) => <strong>{r.name}</strong> },
                { key: 'ok', label: 'Sonuç', render: (r) => <StatusBadge status={r.ok ? 'passed' : 'failed'} label={r.ok ? 'Geçti' : 'Başarısız'} /> },
                { key: 'expected', label: 'Beklenen', render: (r) => <span className="muted">{JSON.stringify(r.expected)}</span> },
                { key: 'actual', label: 'Gerçekleşen', render: (r) => <span className="muted">{JSON.stringify(r.actual)}</span> },
              ]}
            />
          </div>
        )}
      </Card>

      <Modal open={!!detail} title="Denetim kaydı detayı" onClose={() => setDetail(null)}>
        {detail && <JsonPretty value={detail} />}
      </Modal>
    </div>
  );
}
