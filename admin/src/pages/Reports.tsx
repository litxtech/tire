import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, shortId } from '../lib/format';
import {
  REPORT_REASON_OPTIONS,
  REPORT_STATUS_OPTIONS,
  reportReason,
  reportStatus,
} from '../lib/labels';
import type { Paged } from '../lib/types';

interface ReportRow {
  id: string;
  status: string;
  reason: string;
  details: string | null;
  created_at: string;
  updated_at: string;
  reporter_id: string;
  reporter_username: string;
  reported_user_id: string;
  reported_username: string;
  admin_note: string | null;
  resolution: string | null;
  handled_by: string | null;
  resolved_at: string | null;
  handled_by_username: string | null;
}

interface ReportDetail extends ReportRow {
  reporter_country: string | null;
  reported_country: string | null;
}

const LIMIT = 25;

export function Reports() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('reports.manage');
  const [status, setStatus] = useState('open');
  const [reason, setReason] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<ReportRow>>(
    () =>
      rpc('admin_list_reports', {
        p_status: status || null,
        p_reason: reason || null,
        p_search: debounced || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, reason, debounced, offset],
  );
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Şikayetler"
        subtitle="Kullanıcı bildirimlerini inceleyin, sonucu ve notu kayıt altına alın."
      />

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Şikayet ID veya kullanıcı adı…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            {REPORT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm nedenler</option>
            {REPORT_REASON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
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
                    <th>Şikayet</th>
                    <th>Neden</th>
                    <th>Bildiren</th>
                    <th>Hakkında</th>
                    <th>Durum</th>
                    <th>Tarih</th>
                    <th>İnceleyen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const st = reportStatus(row.status);
                    const rs = reportReason(row.reason);
                    return (
                      <tr key={row.id}>
                        <td className="mono">{shortId(row.id)}</td>
                        <td>
                          <Badge tone={rs.tone}>{rs.label}</Badge>
                        </td>
                        <td>
                          <Link to={`/users/${row.reporter_id}`}>@{row.reporter_username}</Link>
                        </td>
                        <td>
                          <Link to={`/users/${row.reported_user_id}`}>@{row.reported_username}</Link>
                        </td>
                        <td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td>{formatDateTime(row.created_at)}</td>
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
            {data.rows.length === 0 ? (
              <Empty title="Şikayet bulunamadı" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && (
        <ReportModal
          reportId={selected}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onChanged={() => reload()}
        />
      )}
    </>
  );
}

function ReportModal({
  reportId,
  canManage,
  onClose,
  onChanged,
}: {
  reportId: string;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data, loading, error, reload } = useAsync<ReportDetail>(
    () => rpc('admin_get_report', { p_report_id: reportId }),
    [reportId],
  );
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [resolution, setResolution] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    if (!status) {
      setActionError('Yeni durum seçin.');
      return;
    }
    if ((status === 'resolved' || status === 'dismissed') && resolution.trim().length < 3) {
      setActionError('Sonuçlandırma veya reddetme için sonuç notu zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_report', {
        p_report_id: reportId,
        p_status: status,
        p_admin_note: note.trim() || null,
        p_resolution: resolution.trim() || null,
        p_reason: reason.trim() || null,
      });
      setNotice('Şikayet güncellendi ve denetim kaydına yazıldı.');
      setStatus('');
      setNote('');
      setResolution('');
      setReason('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      title={data ? `Şikayet · ${reportReason(data.reason).label}` : 'Şikayet'}
      subtitle="Tüm kararlar kullanıcı geçmişine ve denetim kaydına işlenir."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Şikayet ID', <span className="mono">{data.id}</span>],
              ['Durum', <Badge tone={reportStatus(data.status).tone}>{reportStatus(data.status).label}</Badge>],
              ['Neden', <Badge tone={reportReason(data.reason).tone}>{reportReason(data.reason).label}</Badge>],
              [
                'Bildiren',
                <Link to={`/users/${data.reporter_id}`} onClick={onClose}>
                  @{data.reporter_username}
                </Link>,
              ],
              ['Bildiren ülke', data.reporter_country ?? '—'],
              [
                'Hakkında',
                <Link to={`/users/${data.reported_user_id}`} onClick={onClose}>
                  @{data.reported_username}
                </Link>,
              ],
              ['Hakkında ülke', data.reported_country ?? '—'],
              ['Oluşturma', formatDateTime(data.created_at)],
              ['Güncelleme', formatDateTime(data.updated_at)],
              ['İnceleyen', data.handled_by_username ? `@${data.handled_by_username}` : '—'],
              ['Sonuçlanma', formatDateTime(data.resolved_at)],
            ]}
          />
          <div className="sub-block">
            <h3>Açıklama</h3>
            <p className="pre-wrap">{data.details || 'Açıklama girilmemiş.'}</p>
          </div>
          {(data.admin_note || data.resolution) && (
            <div className="two-col">
              <div>
                <h3>Yönetici notu</h3>
                <p className="pre-wrap">{data.admin_note ?? '—'}</p>
              </div>
              <div>
                <h3>Sonuç</h3>
                <p className="pre-wrap">{data.resolution ?? '—'}</p>
              </div>
            </div>
          )}

          {canManage ? (
            <div className="sub-block bordered">
              <h3>İnceleme kararı</h3>
              <div className="form-grid two">
                <Field label="Yeni durum" required>
                  <select value={status} onChange={(event) => setStatus(event.target.value)}>
                    <option value="">Seçin…</option>
                    {REPORT_STATUS_OPTIONS.filter((option) => ['reviewing', 'resolved', 'dismissed', 'closed'].includes(option.value)).map(
                      (option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
                <Field label="Denetim gerekçesi" hint="İşlem kaydına yazılır.">
                  <input value={reason} onChange={(event) => setReason(event.target.value)} />
                </Field>
              </div>
              <Field label="Yönetici notu" hint="Kullanıcıya gösterilmez; iç not.">
                <textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
              <Field
                label="Sonuç notu"
                hint="Sonuçlandırma/reddetme için zorunlu; inceleme sonucunu açıklar."
              >
                <textarea rows={2} value={resolution} onChange={(event) => setResolution(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <button className="btn primary" onClick={save} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Kararı kaydet'}
              </button>
            </div>
          ) : (
            <p className="muted">Şikayet kararı verme yetkiniz yok.</p>
          )}
        </div>
      )}
    </Modal>
  );
}
