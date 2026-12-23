import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, InfoBanner, Loading, Modal, PageHeader, Pager } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, shortId } from '../lib/format';

interface TakedownRow {
  id: string;
  status: string;
  priority: string;
  requester_name: string | null;
  requester_email: string | null;
  relationship: string | null;
  content_type: string;
  content_url: string | null;
  reported_username: string | null;
  reason_category: string;
  details: string;
  evidence_url: string | null;
  created_at: string;
  due_at: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  admin_note: string | null;
  handled_by_username: string | null;
}

interface TakedownList {
  items: TakedownRow[];
  total: number;
  limit: number;
  offset: number;
}

const STATUS_META: Record<string, { label: string; tone: 'amber' | 'blue' | 'green' | 'gray' }> = {
  open: { label: 'Açık', tone: 'amber' },
  reviewing: { label: 'İncelemede', tone: 'blue' },
  resolved: { label: 'Kaldırıldı / Çözüldü', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'gray' },
};

const PRIORITY_META: Record<string, { label: string; tone: 'red' | 'amber' | 'gray' }> = {
  critical: { label: 'Kritik', tone: 'red' },
  high: { label: 'Yüksek', tone: 'amber' },
  normal: { label: 'Normal', tone: 'gray' },
};

const REASON_LABELS: Record<string, string> = {
  non_consensual: 'Rıza dışı özel içerik',
  minor_safety: 'Çocuk güvenliği / reşit olmama',
  trafficking: 'İnsan ticareti / sömürü',
  impersonation: 'Kimliğe bürünme',
  harassment: 'Taciz / tehdit',
  copyright: 'Telif / görüntü hakkı',
  other: 'Diğer',
};

const RELATIONSHIP_LABELS: Record<string, string> = {
  content_subject: 'İçerikteki kişi',
  authorized_representative: 'Yetkili temsilci',
  witness: 'Tanık / üçüncü taraf',
  other: 'Diğer',
};

const CONTENT_LABELS: Record<string, string> = {
  feed_post: 'Akış gönderisi',
  private_photo: 'Özel fotoğraf',
  profile: 'Profil',
  call: 'Arama',
  message: 'Mesaj',
  other: 'Diğer',
};

const LIMIT = 25;

export function Takedowns() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('reports.manage');
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync<TakedownList>(
    () =>
      rpc<TakedownList>('admin_list_takedown_requests', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset],
  );
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Kaldırma Talepleri"
        subtitle="Hesap olmadan yapılan içerik kaldırma talepleri (görüntüdeki kişi, temsilci veya tanık). 24 saat hedefi; kritik kategorilerde 4 saat."
      />
      <InfoBanner tone="info" title="SLA hedefleri">
        Standart taleplerde 24 saat, kritik kategorilerde (çocuk güvenliği, rıza dışı içerik, insan ticareti) 4 saat içinde
        incelemeye başlama hedefi uygulanır. Geciken talepler kuyrukta öncelikli görünür.
      </InfoBanner>
      <Card padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            <option value="open">Açık</option>
            <option value="reviewing">İncelemede</option>
            <option value="resolved">Çözüldü</option>
            <option value="rejected">Reddedildi</option>
          </select>
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Talep</th>
                    <th>Öncelik</th>
                    <th>Durum</th>
                    <th>Talep eden</th>
                    <th>Neden</th>
                    <th>İçerik</th>
                    <th>Termin</th>
                    <th>İnceleyen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const st = STATUS_META[row.status] ?? { label: row.status, tone: 'gray' as const };
                    const pr = PRIORITY_META[row.priority] ?? { label: row.priority, tone: 'gray' as const };
                    const overdue =
                      row.due_at && !row.first_response_at && new Date(row.due_at).getTime() < Date.now();
                    return (
                      <tr key={row.id}>
                        <td className="mono">{shortId(row.id)}</td>
                        <td>
                          <Badge tone={pr.tone}>{pr.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td>
                          <div>{row.requester_name || '—'}</div>
                          <div className="muted small">{row.requester_email || '—'}</div>
                          <div className="muted small">
                            {RELATIONSHIP_LABELS[row.relationship ?? ''] ?? row.relationship ?? '—'}
                          </div>
                        </td>
                        <td>
                          <Badge tone={row.priority === 'critical' ? 'red' : 'gray'}>
                            {REASON_LABELS[row.reason_category] ?? row.reason_category}
                          </Badge>
                        </td>
                        <td>
                          <div>{CONTENT_LABELS[row.content_type] ?? row.content_type}</div>
                          <div className="muted small">
                            {row.reported_username ? `@${row.reported_username} ` : ''}
                            {row.content_url || ''}
                          </div>
                        </td>
                        <td>
                          {row.due_at ? formatDateTime(row.due_at) : '—'}
                          {overdue ? (
                            <div>
                              <Badge tone="red">GECİKTİ</Badge>
                            </div>
                          ) : null}
                        </td>
                        <td>{row.handled_by_username ? `@${row.handled_by_username}` : '—'}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelected(row.id)}>
                            İncele
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.items.length === 0 ? (
              <Empty title="Kaldırma talebi bulunamadı" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && data ? (
        <TakedownModal
          key={selected}
          row={data.items.find((item) => item.id === selected) ?? null}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onChanged={() => {
            reload();
          }}
        />
      ) : null}
    </>
  );
}

function TakedownModal({
  row,
  canManage,
  onClose,
  onChanged,
}: {
  row: TakedownRow | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = useState(row?.status === 'open' ? 'reviewing' : row?.status ?? 'reviewing');
  const [resolution, setResolution] = useState(row?.resolution_note ?? '');
  const [adminNote, setAdminNote] = useState(row?.admin_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!row) return null;

  async function save() {
    if (!row) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await rpc('admin_decide_takedown_request', {
        p_id: row.id,
        p_status: status,
        p_resolution_note: resolution.trim() || null,
        p_admin_note: adminNote.trim() || null,
      });
      setNotice('Talep güncellendi ve denetim kaydına yazıldı.');
      onChanged();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      title={`Kaldırma talebi · ${shortId(row.id)}`}
      subtitle="Tüm kararlar moderasyon denetim kaydına işlenir."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gap: 6 }}>
            <div>
              <strong>Talep eden:</strong> {row.requester_name || '—'} · {row.requester_email || '—'} ·{' '}
              {RELATIONSHIP_LABELS[row.relationship ?? ''] ?? row.relationship ?? '—'}
            </div>
            <div>
              <strong>Neden:</strong> {REASON_LABELS[row.reason_category] ?? row.reason_category} ·{' '}
              <Badge tone={row.priority === 'critical' ? 'red' : row.priority === 'high' ? 'amber' : 'gray'}>
                {PRIORITY_META[row.priority]?.label ?? row.priority}
              </Badge>
            </div>
            <div>
              <strong>İçerik:</strong> {CONTENT_LABELS[row.content_type] ?? row.content_type}{' '}
              {row.reported_username ? `@${row.reported_username}` : ''} {row.content_url || ''}
            </div>
            <div>
              <strong>Oluşturma:</strong> {formatDateTime(row.created_at)} · <strong>Termin:</strong>{' '}
              {row.due_at ? formatDateTime(row.due_at) : '—'}
            </div>
            <div style={{ whiteSpace: 'pre-wrap', background: 'var(--surface-2, #f6f6f8)', padding: 10, borderRadius: 8 }}>
              {row.details}
            </div>
            {row.evidence_url ? (
              <div>
                <strong>Delil bağlantısı:</strong>{' '}
                <a href={row.evidence_url} target="_blank" rel="noopener noreferrer">
                  {row.evidence_url}
                </a>
              </div>
            ) : null}
          </div>

          {canManage ? (
            <>
              <label className="inline-field">
                <span>Durum</span>
                <select className="input" value={status} onChange={(event) => setStatus(event.target.value)} disabled={busy}>
                  <option value="reviewing">İncelemede</option>
                  <option value="resolved">Çözüldü (içerik kaldırıldı / işlem yapıldı)</option>
                  <option value="rejected">Reddedildi</option>
                </select>
              </label>
              <label className="inline-field">
                <span>Çözüm notu (kapatırken zorunlu)</span>
                <textarea
                  className="input"
                  rows={3}
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="inline-field">
                <span>Yönetici iç notu</span>
                <textarea
                  className="input"
                  rows={2}
                  value={adminNote}
                  onChange={(event) => setAdminNote(event.target.value)}
                  disabled={busy}
                />
              </label>
              {error ? <div className="alert error">{error}</div> : null}
              {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
              <div>
                <button className="btn primary" disabled={busy} onClick={() => void save()}>
                  {busy ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
              </div>
            </>
          ) : (
            <InfoBanner tone="warning">Karar vermek için reports.manage yetkisi gerekir.</InfoBanner>
          )}
          {row.resolution_note || row.admin_note ? (
            <div className="muted small">
              {row.resolution_note ? <div>Çözüm: {row.resolution_note}</div> : null}
              {row.admin_note ? <div>Not: {row.admin_note}</div> : null}
            </div>
          ) : null}
      </div>
    </Modal>
  );
}
