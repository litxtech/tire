import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime, formatNumber, shortId } from '../lib/format';
import { accountStatus, callStatus } from '../lib/labels';
import type { Paged } from '../lib/types';
import {
  aiErrorMessage,
  transcribeRecording,
  type RecordingTranscript,
} from '../lib/ai';

const MEDIA_API_URL = (
  import.meta.env.VITE_MEDIA_API_URL?.trim() || 'https://tire.litxtech.com'
).replace(/\/+$/, '');
const LIMIT = 25;
const CALLS_LIMIT = 20;

interface RecordingUserRow {
  user_id: string;
  username: string | null;
  public_id: string | null;
  full_name: string | null;
  country_code: string | null;
  avatar_url: string | null;
  status: string | null;
  created_at: string;
  recording_enabled: boolean;
  recording_updated_at: string | null;
  recording_updated_by: string | null;
  /** Hazır kayıt (video) sayısı. */
  video_count?: number;
  /** Yöneticinin bu kullanıcının görüşmelerini son açışından sonra hazır olan kayıtlar. */
  new_video_count?: number;
  /** En son hazır kaydın zamanı. */
  last_video_at?: string | null;
}

interface TrackingSummary {
  tracked_count: number;
  video_count: number;
  new_video_count: number;
}

interface UserCallsUser {
  user_id: string;
  username: string | null;
  public_id: string | null;
  full_name: string | null;
  country_code: string | null;
  avatar_url: string | null;
  status: string | null;
  recording_enabled: boolean;
  recording_updated_at: string | null;
}

interface UserCallRow {
  call_id: string;
  room_name: string;
  status: string;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: string | null;
  user_role: string;
  caller_id: string;
  caller_username: string | null;
  callee_id: string;
  callee_username: string | null;
  recording_id: string | null;
  recording_status: string | null;
  recording_file_size_bytes: number | null;
  recording_duration_seconds: number | null;
  recording_started_at: string | null;
  recording_ended_at: string | null;
  recording_ready_at: string | null;
  recording_error: string | null;
}

interface UserCallsResponse {
  total: number;
  limit: number;
  offset: number;
  user: UserCallsUser;
  rows: UserCallRow[];
}

interface ToggleTarget {
  user_id: string;
  username: string | null;
  enabled: boolean;
}

class MediaRequestError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = 'MediaRequestError';
  }
}

const RECORDING_ERRORS: Record<string, string> = {
  forbidden: 'Bu işlem için yetkiniz yok.',
  not_authenticated: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
  network_error: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.',
  invalid_recording_id: 'Geçersiz kayıt kimliği.',
  recording_not_found: 'Görüşme kaydı bulunamadı.',
  recording_not_ready: 'Kayıt henüz hazır değil; dosya işlendikten sonra tekrar deneyin.',
  recording_file_missing: 'Kayıt dosyası depoda bulunamadı.',
  invalid_signature: 'Kayıt bağlantısı geçersiz.',
  link_expired: 'Kayıt bağlantısının süresi doldu; tekrar deneyin.',
  recordings_not_configured: 'Görüşme kaydı sistemi yapılandırılmamış.',
  audit_log_failed: 'Denetim kaydı yazılamadığı için erişim bağlantısı verilmedi.',
};

function recordingErrorText(error: unknown): string {
  if (error instanceof MediaRequestError) {
    return RECORDING_ERRORS[error.code] ?? `Kayıt bağlantısı alınamadı (${error.code}).`;
  }
  return friendlyError(error);
}

async function requestRecordingLink(
  recordingId: string,
  download: boolean,
): Promise<{ url: string; fileName: string; expiresAt: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new MediaRequestError('not_authenticated', 401);

  let res: Response;
  try {
    res = await fetch(`${MEDIA_API_URL}/admin/call-recordings/link`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ recordingId, download }),
    });
  } catch {
    throw new MediaRequestError('network_error', 0);
  }

  const payload = (await res.json().catch(() => null)) as
    | { url?: string; fileName?: string; expiresAt?: string; error?: string }
    | null;
  if (!res.ok || !payload?.url) {
    const code = typeof payload?.error === 'string' ? payload.error : 'request_failed';
    throw new MediaRequestError(code, res.status);
  }
  return {
    url: payload.url,
    fileName: payload.fileName ?? 'sigo-gorusme.mp4',
    expiresAt: payload.expiresAt ?? '',
  };
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return minutes > 0 ? `${minutes} dk ${String(rest).padStart(2, '0')} sn` : `${rest} sn`;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return '—';
  const value = Number(bytes);
  if (value < 1024 * 1024) return `${formatNumber(Math.max(0, Math.round(value / 1024)))} KB`;
  return `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(value / (1024 * 1024))} MB`;
}

function recordingStatusMeta(status: string | null | undefined): {
  label: string;
  tone: 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate';
} {
  switch (status) {
    case 'starting':
      return { label: 'Başlıyor', tone: 'blue' };
    case 'recording':
      return { label: 'Kaydediliyor', tone: 'red' };
    case 'processing':
      return { label: 'İşleniyor', tone: 'amber' };
    case 'ready':
      return { label: 'Hazır', tone: 'green' };
    case 'failed':
      return { label: 'Başarısız', tone: 'red' };
    default:
      return { label: 'Kayıt yok', tone: 'gray' };
  }
}

export function CallRecordings() {
  const [params, setParams] = useSearchParams();
  const userId = params.get('user') ?? '';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const [notice, setNotice] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<ToggleTarget | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [userRefreshToken, setUserRefreshToken] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [player, setPlayer] = useState<{ url: string; title: string } | null>(null);

  const { data, loading, error, reload } = useAsync<Paged<RecordingUserRow>>(
    () =>
      rpc('admin_list_call_recording_users', {
        p_search: debounced || null,
        p_filter: filter || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, filter, offset],
  );

  // "Takipte olanlar" rozeti ve yeni kayıt uyarısı için özet.
  const summary = useAsync<TrackingSummary>(
    () => rpc('admin_call_recording_tracking_summary'),
    [],
  );
  const newVideoCount = summary.data?.new_video_count ?? 0;
  const refreshAll = () => {
    reload();
    summary.reload();
  };

  function openUser(id: string) {
    const next = new URLSearchParams(params);
    next.set('user', id);
    setParams(next);
    setActionError(null);
  }

  function closeUser() {
    const next = new URLSearchParams(params);
    next.delete('user');
    setParams(next);
    setActionError(null);
    setPlayer(null);
  }

  async function confirmToggle(reason: string) {
    if (!toggleTarget) return;
    setToggleBusy(true);
    setToggleError(null);
    try {
      const result = await rpc<{ enabled: boolean }>('admin_toggle_call_recording_user', {
        p_user_id: toggleTarget.user_id,
        p_enabled: toggleTarget.enabled,
        p_reason: reason,
      });
      setNotice(
        result.enabled
          ? `@${toggleTarget.username ?? shortId(toggleTarget.user_id)} için görüşme kaydı açıldı.`
          : `@${toggleTarget.username ?? shortId(toggleTarget.user_id)} için görüşme kaydı kapatıldı.`,
      );
      setToggleTarget(null);
      refreshAll();
      setUserRefreshToken((value) => value + 1);
    } catch (err) {
      setToggleError(friendlyError(err));
    } finally {
      setToggleBusy(false);
    }
  }

  async function openRecording(row: UserCallRow, download: boolean) {
    if (!row.recording_id) return;
    const key = `${row.recording_id}:${download ? 'download' : 'view'}`;
    setBusyKey(key);
    setActionError(null);
    try {
      const link = await requestRecordingLink(row.recording_id, download);
      if (download) {
        // Sunucu Content-Disposition: attachment döndürür; tam sayfa geçişi indirmeyi başlatır.
        window.location.assign(link.url);
      } else {
        setPlayer({
          url: link.url,
          title: `Görüşme Kaydı · ${shortId(row.call_id)}`,
        });
      }
    } catch (err) {
      setActionError(recordingErrorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Görüşme Kayıtları"
        subtitle="Kaydedilecek kullanıcıları seçin; kullanıcıya tıklayarak tüm görüşmelerini görün, kayıtları izleyin ve indirin."
        actions={
          <button className="btn subtle" onClick={() => refreshAll()} disabled={loading}>
            Yenile
          </button>
        }
      />

      {newVideoCount > 0 && (
        <InfoBanner tone="danger" title="Yeni görüşme kayıtları">
          Takipte olan kullanıcıların {newVideoCount} yeni görüşme kaydı var. Uyarının kalkması için
          ilgili kullanıcının görüşmelerini açıp inceleyin.
        </InfoBanner>
      )}

      <InfoBanner tone="info" title="Seçili kullanıcı kayıtları">
        Yalnızca burada kaydı açık işaretlediğiniz kullanıcıların görüşmeleri LiveKit Egress ile
        kaydedilir. Kayıt dosyaları özel depoda tutulur; izleme/indirme bağlantıları kısa ömürlüdür
        ve her erişim denetim kaydına yazılır. Kayıt açma/kapama gerekçesi zorunludur.
      </InfoBanner>

      {notice && (
        <InfoBanner tone="info" title="İşlem tamamlandı">
          {notice}
        </InfoBanner>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı, ad soyad, hesap no veya ID…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm kullanıcılar</option>
            <option value="enabled">Takipte olanlar</option>
            <option value="disabled">Kaydı kapalı olanlar</option>
          </select>
          <button
            type="button"
            className={`chip ${filter === 'enabled' ? 'active' : ''}`}
            aria-pressed={filter === 'enabled'}
            onClick={() => {
              setFilter(filter === 'enabled' ? '' : 'enabled');
              setOffset(0);
            }}
          >
            Takipte olanlar
            {newVideoCount > 0 && (
              <span className="call-rec-new">{newVideoCount} yeni</span>
            )}
          </button>
          {userId && <Badge tone="blue">Kullanıcı seçili: {shortId(userId)}</Badge>}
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
                    <th>Kullanıcı</th>
                    <th>Hesap durumu</th>
                    <th>Görüşme kaydı</th>
                    <th>Son değişiklik</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.user_id}>
                      <td>
                        <div className="user-cell">
                          <span className="call-rec-avatar">
                            {row.avatar_url ? (
                              <img src={row.avatar_url} alt="" className="avatar small" loading="lazy" />
                            ) : (
                              <span className="avatar small placeholder">
                                {(row.username ?? '?').slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            {(row.video_count ?? 0) > 0 && (
                              <span
                                className={`call-rec-count ${(row.new_video_count ?? 0) > 0 ? 'new' : ''}`}
                                title={`${row.video_count} hazır görüşme kaydı${
                                  (row.new_video_count ?? 0) > 0 ? ` · ${row.new_video_count} yeni` : ''
                                }`}
                              >
                                {(row.video_count ?? 0) > 99 ? '99+' : row.video_count}
                              </span>
                            )}
                          </span>
                          <div>
                            <button className="link-btn" onClick={() => openUser(row.user_id)}>
                              @{row.username ?? shortId(row.user_id)}
                            </button>
                            <small className="block muted">
                              {[row.full_name, row.public_id ? `#${row.public_id}` : null]
                                .filter(Boolean)
                                .join(' · ') || shortId(row.user_id)}
                            </small>
                            {(row.new_video_count ?? 0) > 0 && (
                              <span className="call-rec-new">{row.new_video_count} yeni kayıt</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={accountStatus(row.status).tone}>
                          {accountStatus(row.status).label}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={row.recording_enabled ? 'green' : 'gray'}>
                          {row.recording_enabled ? 'Kayıt açık' : 'Kayıt kapalı'}
                        </Badge>
                      </td>
                      <td>{formatDateTime(row.recording_updated_at)}</td>
                      <td className="right">
                        <div className="row gap end">
                          <button className="btn tiny" onClick={() => openUser(row.user_id)}>
                            Görüşmeleri
                          </button>
                          <button
                            className={`btn tiny ${row.recording_enabled ? 'danger' : 'primary'}`}
                            onClick={() =>
                              setToggleTarget({
                                user_id: row.user_id,
                                username: row.username,
                                enabled: !row.recording_enabled,
                              })
                            }
                          >
                            {row.recording_enabled ? 'Kaydı Kapat' : 'Kaydı Aç'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Kullanıcı bulunamadı" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {userId && !player && !toggleTarget && (
        <UserCallsModal
          key={userId}
          userId={userId}
          refreshToken={userRefreshToken}
          actionError={actionError}
          busyKey={busyKey}
          onClose={closeUser}
          onSeen={refreshAll}
          onToggle={(user) =>
            setToggleTarget({
              user_id: user.user_id,
              username: user.username,
              enabled: !user.recording_enabled,
            })
          }
          onView={(row) => void openRecording(row, false)}
          onDownload={(row) => void openRecording(row, true)}
        />
      )}

      {toggleTarget && (
        <ReasonModal
          open
          title={toggleTarget.enabled ? 'Görüşme kaydını aç' : 'Görüşme kaydını kapat'}
          description={
            toggleTarget.enabled
              ? `@${toggleTarget.username ?? shortId(toggleTarget.user_id)} kullanıcısının bundan sonraki görüşmeleri kaydedilecek.`
              : `@${toggleTarget.username ?? shortId(toggleTarget.user_id)} kullanıcısının yeni görüşmeleri kaydedilmeyecek; mevcut kayıtlar korunur.`
          }
          confirmLabel={toggleTarget.enabled ? 'Kaydı Aç' : 'Kaydı Kapat'}
          danger={!toggleTarget.enabled}
          busy={toggleBusy}
          error={toggleError}
          onCancel={() => {
            if (!toggleBusy) {
              setToggleTarget(null);
              setToggleError(null);
            }
          }}
          onConfirm={(reason) => void confirmToggle(reason)}
        />
      )}

      {player && (
        <Modal
          open
          wide
          title={player.title}
          subtitle="Kayıt bağlantısı 10 dakika geçerlidir ve her açılış denetim kaydına yazılır."
          onClose={() => setPlayer(null)}
          footer={
            <div className="row gap end">
              <a className="btn subtle" href={player.url} target="_blank" rel="noopener noreferrer">
                Yeni sekmede aç
              </a>
              <button className="btn primary" onClick={() => setPlayer(null)}>
                Kapat
              </button>
            </div>
          }
        >
          <video
            controls
            autoPlay
            playsInline
            src={player.url}
            style={{ width: '100%', maxHeight: '70vh', background: '#000', borderRadius: 8 }}
          />
        </Modal>
      )}
    </>
  );
}

function UserCallsModal({
  userId,
  refreshToken,
  actionError,
  busyKey,
  onClose,
  onSeen,
  onToggle,
  onView,
  onDownload,
}: {
  userId: string;
  refreshToken: number;
  actionError: string | null;
  busyKey: string | null;
  onClose: () => void;
  onSeen: () => void;
  onToggle: (user: UserCallsUser) => void;
  onView: (row: UserCallRow) => void;
  onDownload: (row: UserCallRow) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [analysisRow, setAnalysisRow] = useState<UserCallRow | null>(null);
  const [transcript, setTranscript] = useState<RecordingTranscript | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const { data, loading, error, reload } = useAsync<UserCallsResponse>(
    () =>
      rpc('admin_list_user_call_recordings', {
        p_user_id: userId,
        p_limit: CALLS_LIMIT,
        p_offset: offset,
      }),
    [userId, offset, refreshToken],
  );
  const user = data?.user;

  async function analyze(row: UserCallRow, refresh = false) {
    if (!row.recording_id) return;
    setAnalysisRow(row);
    setTranscript(null);
    setAnalysisError(null);
    setAnalysisLoading(true);
    try {
      const result = await transcribeRecording(row.recording_id, refresh);
      setTranscript(result);
    } catch (caught) {
      setAnalysisError(aiErrorMessage(caught));
    } finally {
      setAnalysisLoading(false);
    }
  }

  // Kullanıcının görüşmeleri açıldığında "görüldü" işaretlenir; listedeki
  // yeni kayıt uyarısı ve rozeti böylece temizlenir.
  const markedSeenRef = useRef(false);
  useEffect(() => {
    if (!data || markedSeenRef.current) return;
    markedSeenRef.current = true;
    void rpc('admin_mark_call_recordings_seen', { p_user_id: userId })
      .catch(() => undefined)
      .finally(() => onSeen());
  }, [data, userId, onSeen]);

  return (
    <Modal
      open
      wide
      title={user ? `@${user.username ?? shortId(user.user_id)} · Görüşmeler` : 'Kullanıcının Görüşmeleri'}
      subtitle={
        user
          ? [user.full_name, user.public_id ? `#${user.public_id}` : null].filter(Boolean).join(' · ') ||
            shortId(user.user_id)
          : 'Tüm görüşmeler ve kayıt durumları'
      }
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
      {data && user && (
        <div className="stack">
          <KeyValue
            rows={[
              [
                'Kullanıcı',
                <span className="user-cell">
                  {user.avatar_url ? (
                    <img src={user.avatar_url} alt="" className="avatar small" loading="lazy" />
                  ) : (
                    <span className="avatar small placeholder">
                      {(user.username ?? '?').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <Link to={`/users/${user.user_id}`}>@{user.username ?? shortId(user.user_id)}</Link>
                </span>,
              ],
              ['Hesap durumu', <Badge tone={accountStatus(user.status).tone}>{accountStatus(user.status).label}</Badge>],
              ['Görüşme kaydı', <Badge tone={user.recording_enabled ? 'green' : 'gray'}>{user.recording_enabled ? 'Kayıt açık' : 'Kayıt kapalı'}</Badge>],
              ['Kayıt son değişiklik', formatDateTime(user.recording_updated_at)],
              ['Toplam görüşme', formatNumber(data.total)],
            ]}
          />
          <div className="row gap">
            <button
              className={`btn ${user.recording_enabled ? 'danger' : 'primary'}`}
              onClick={() => onToggle(user)}
            >
              {user.recording_enabled ? 'Kaydı Kapat' : 'Kaydı Aç'}
            </button>
            <button className="btn subtle" onClick={() => reload()} disabled={loading}>
              Yenile
            </button>
          </div>
          {actionError && <InfoBanner tone="danger">{actionError}</InfoBanner>}
          {loading && data && <Loading />}
          {data.rows.length === 0 ? (
            <Empty title="Bu kullanıcının görüşmesi yok" />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Görüşme</th>
                    <th>Taraf</th>
                    <th>Diğer kişi</th>
                    <th>Süre</th>
                    <th>Kayıt</th>
                    <th>Dosya</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = recordingStatusMeta(row.recording_status);
                    const canOpen =
                      Boolean(row.recording_id) && row.recording_status !== 'failed';
                    const otherId = row.user_role === 'caller' ? row.callee_id : row.caller_id;
                    const otherUsername =
                      row.user_role === 'caller' ? row.callee_username : row.caller_username;
                    const callMeta = callStatus(row.status);
                    const viewKey = `${row.recording_id}:view`;
                    const downloadKey = `${row.recording_id}:download`;
                    return (
                      <tr key={row.call_id}>
                        <td>
                          <span className="mono">{shortId(row.call_id)}</span>
                          <small className="block muted">{formatDateTime(row.created_at)}</small>
                          <Badge tone={callMeta.tone}>{callMeta.label}</Badge>
                        </td>
                        <td>{row.user_role === 'caller' ? 'Arayan' : 'Cevaplayan'}</td>
                        <td>
                          <Link to={`/users/${otherId}`}>@{otherUsername ?? shortId(otherId)}</Link>
                        </td>
                        <td>{formatDuration(row.duration_seconds)}</td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {row.recording_error && (
                            <small className="block muted" title={row.recording_error}>
                              {row.recording_error.slice(0, 60)}
                            </small>
                          )}
                        </td>
                        <td>
                          {row.recording_status === 'ready'
                            ? `${formatBytes(row.recording_file_size_bytes)} · ${formatDuration(
                                row.recording_duration_seconds,
                              )}`
                            : '—'}
                        </td>
                        <td className="right">
                          {canOpen ? (
                            <div className="row gap end">
                              <button
                                className="btn tiny"
                                disabled={busyKey !== null}
                                onClick={() => onView(row)}
                              >
                                {busyKey === viewKey ? 'Açılıyor…' : 'İzle'}
                              </button>
                              <button
                                className="btn tiny subtle"
                                disabled={busyKey !== null}
                                onClick={() => onDownload(row)}
                              >
                                {busyKey === downloadKey ? 'Hazırlanıyor…' : 'İndir'}
                              </button>
                              {row.recording_status === 'ready' && (
                                <button
                                  className="btn tiny subtle"
                                  onClick={() => void analyze(row)}
                                >
                                  AI Analiz
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="muted small">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data.total > data.limit && (
            <Pager
              total={data.total}
              limit={data.limit}
              offset={data.offset}
              onChange={setOffset}
            />
          )}
          {user.recording_enabled && (
            <p className="muted small">
              Kayıt açıkken bu kullanıcının yeni görüşmeleri otomatik kaydedilir. Görüşme bittikten
              sonra dosyanın hazır olması birkaç dakika sürebilir; İzle/İndir düğmesi dosyayı
              hazırlamayı dener.
            </p>
          )}
        </div>
      )}

      <Modal
        open={Boolean(analysisRow)}
        wide
        title="AI görüşme kaydı analizi"
        subtitle={
          analysisRow
            ? `${shortId(analysisRow.call_id)} · ${formatDateTime(analysisRow.created_at)} · ${formatDuration(
                analysisRow.recording_duration_seconds ?? analysisRow.duration_seconds,
              )}`
            : undefined
        }
        onClose={() => {
          if (analysisLoading) return;
          setAnalysisRow(null);
          setTranscript(null);
          setAnalysisError(null);
        }}
        footer={
          <div className="row gap end">
            <button
              className="btn subtle"
              onClick={() => {
                if (analysisRow) void analyze(analysisRow, true);
              }}
              disabled={analysisLoading || !analysisRow}
            >
              {analysisLoading ? 'Analiz ediliyor…' : 'Yeniden analiz et'}
            </button>
            <button
              className="btn"
              onClick={() => {
                setAnalysisRow(null);
                setTranscript(null);
                setAnalysisError(null);
              }}
              disabled={analysisLoading}
            >
              Kapat
            </button>
          </div>
        }
      >
        {analysisLoading && (
          <div className="stack">
            <Loading label="Kayıt deşifre ediliyor ve çift dilli analiz hazırlanıyor…" />
            <p className="muted small">
              Bu işlem kaydın uzunluğuna göre birkaç dakika sürebilir. Sonuç önbelleğe alınır.
            </p>
          </div>
        )}
        {analysisError && (
          <InfoBanner tone="danger" title="Analiz tamamlanamadı">
            {analysisError}
          </InfoBanner>
        )}
        {transcript && !analysisLoading && (
          <div className="stack">
            <KeyValue
              rows={[
                ['Algılanan dil', transcript.detected_language || '—'],
                [
                  'Model',
                  [transcript.transcription_model, formatDateTime(transcript.generated_at)]
                    .filter(Boolean)
                    .join(' · ') || '—',
                ],
              ]}
            />
            {transcript.risk_flags.length > 0 && (
              <InfoBanner tone="warning" title="Risk işaretleri">
                {transcript.risk_flags.join(' · ')}
              </InfoBanner>
            )}
            <Card title="Türkçe özet">
              <p className="pre-wrap">{transcript.summary_tr || '—'}</p>
            </Card>
            <Card title="English summary">
              <p className="pre-wrap">{transcript.summary_en || '—'}</p>
            </Card>
            {transcript.advice_tr && (
              <InfoBanner tone="info" title="Yönetici notu / öneri">
                {transcript.advice_tr}
              </InfoBanner>
            )}
            {transcript.turns.length > 0 && (
              <Card title="Konuşma (orijinal · English · Türkçe)">
                <div className="ai-chat">
                  {transcript.turns.map((turn, index) => (
                    <div key={index} className="ai-bubble">
                      <div className="stack">
                        <p>
                          <strong>Orijinal:</strong> {turn.original}
                        </p>
                        <p>
                          <strong>English:</strong> {turn.english}
                        </p>
                        <p>
                          <strong>Türkçe:</strong> {turn.turkish}
                        </p>
                        {turn.note_tr && (
                          <p className="muted small">Not: {turn.note_tr}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            {transcript.transcript && (
              <details className="ai-advanced">
                <summary>Ham deşifre metni</summary>
                <p className="pre-wrap">{transcript.transcript}</p>
              </details>
            )}
            <p className="muted small">
              Konuşmacı ayrımı otomatik yapılmaz; model konuşmacı uydurmaz. Analiz, kayıt erişimi
              denetlenerek önbelleğe alınmıştır.
            </p>
          </div>
        )}
      </Modal>
    </Modal>
  );
}
