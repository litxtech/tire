import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import {
  CONTENT_STATUS_META,
  CONTENT_TYPE_META,
  SnapshotPanel,
  statusMeta,
  typeMeta,
  type ReportSnapshot,
} from './reportSnapshot';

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
  content_type: string | null;
  content_id: string | null;
  content_status: string | null;
  content_preview: string | null;
  has_snapshot?: boolean;
  snapshot_type?: string | null;
  priority: string | null;
  due_at: string | null;
  first_response_at: string | null;
}

interface ReportSlaOverview {
  open_total: number;
  overdue: number;
  due_soon: number;
  critical_open: number;
  due_rows: {
    report_id: string;
    status: string;
    reason: string;
    priority: string;
    due_at: string | null;
    overdue: boolean;
  }[];
}

interface ReportContent {
  type: 'feed_post' | 'feed_comment' | 'private_photo';
  id: string;
  status: string;
  text: string | null;
  username: string;
  created_at: string;
  post_id?: string;
  price_coins?: number;
  media: { kind: string; url: string; thumb_url: string | null }[];
}

interface ReportDetail extends ReportRow {
  reporter_country: string | null;
  reported_country: string | null;
  content: ReportContent | null;
  content_snapshot?: ReportSnapshot | null;
}

const SUPPORTED_DECISION_TYPES = ['feed_post', 'feed_comment', 'private_photo'];

const LIMIT = 25;

export function Reports() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('reports.manage');
  const canModerateContent = hasPermission('feed.moderate');
  const canMessage = hasPermission('official_messages.send');
  const canViewChats = hasPermission('chats.view');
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
  /**
   * Derin bağlantı: Komuta Merkezindeki şikâyet avatarı `?report=<id>` ile açar.
   * Detay istemi kimlikle doğrudan çekildiği için listenin filtresinden bağımsızdır.
   */
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<string | null>(() => params.get('report'));

  function closeDetail() {
    setSelected(null);
    if (!params.has('report')) return;
    const next = new URLSearchParams(params);
    next.delete('report');
    setParams(next, { replace: true });
  }

  const sla = useAsync<ReportSlaOverview>(() => rpc('admin_report_sla_overview', {}), []);
  return (
    <>
      <PageHeader
        title="Şikayetler"
        subtitle="Kullanıcı bildirimlerini inceleyin, sonucu ve notu kayıt altına alın. Standart yanıt hedefi 24 saat; kritik kategoriler önceliklidir."
      />

      {sla.data ? (
        <Card>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <div>
              <div className="muted small">Açık / incelemede</div>
              <strong>{sla.data.open_total}</strong>
            </div>
            <div>
              <div className="muted small">Geciken</div>
              <strong style={{ color: sla.data.overdue > 0 ? 'var(--danger, #c62828)' : undefined }}>{sla.data.overdue}</strong>
            </div>
            <div>
              <div className="muted small">4 saat içinde termini dolacak</div>
              <strong>{sla.data.due_soon}</strong>
            </div>
            <div>
              <div className="muted small">Kritik açık</div>
              <strong>{sla.data.critical_open}</strong>
            </div>
            <div className="muted small">Kaldırma talepleri için soldaki “Kaldırma Talepleri” menüsünü kullanın (24 saat / kritik 4 saat hedefi).</div>
          </div>
          {sla.data.due_rows.length > 0 ? (
            <div className="muted small" style={{ marginTop: 8 }}>
              Termini yaklaşanlar:{' '}
              {sla.data.due_rows.slice(0, 6).map((row) => (
                <button
                  key={row.report_id}
                  className="btn tiny"
                  style={{ marginInlineEnd: 6 }}
                  onClick={() => setSelected(row.report_id)}
                >
                  {shortId(row.report_id)} · {reportReason(row.reason).label}
                  {row.priority === 'critical' ? ' · kritik' : row.priority === 'high' ? ' · yüksek' : ''}
                  {row.overdue ? ' · GECİKTİ' : row.due_at ? ` · ${formatDateTime(row.due_at)}` : ''}
                </button>
              ))}
            </div>
          ) : null}
        </Card>
      ) : null}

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
                    <th>İçerik</th>
                    <th>Bildiren</th>
                    <th>Hakkında</th>
                    <th>Durum</th>
                    <th>Öncelik / SLA</th>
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
                          {row.content_type || row.snapshot_type ? (
                            <>
                              <Badge tone={typeMeta(row.snapshot_type ?? row.content_type).tone}>
                                {typeMeta(row.snapshot_type ?? row.content_type).label}
                              </Badge>
                              {(row.snapshot_type ?? row.content_type) !== 'user' && statusMeta(row.content_status) ? (
                                <Badge tone={statusMeta(row.content_status)!.tone}>
                                  {statusMeta(row.content_status)!.label}
                                </Badge>
                              ) : null}
                              <div className="muted small clamp">{row.content_preview || '—'}</div>
                            </>
                          ) : (
                            '—'
                          )}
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
                        <td>
                          {row.priority ? (
                            <Badge tone={row.priority === 'critical' ? 'red' : row.priority === 'high' ? 'amber' : 'gray'}>
                              {row.priority === 'critical' ? 'Kritik' : row.priority === 'high' ? 'Yüksek' : 'Normal'}
                            </Badge>
                          ) : (
                            '—'
                          )}
                          {row.due_at ? (
                            <div className="muted small">
                              {formatDateTime(row.due_at)}
                              {!row.first_response_at && new Date(row.due_at).getTime() < Date.now() ? ' · GECİKTİ' : ''}
                            </div>
                          ) : null}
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
          canModerateContent={canModerateContent}
          canMessage={canMessage}
          canViewChats={canViewChats}
          onClose={closeDetail}
          onChanged={() => reload()}
        />
      )}
    </>
  );
}

function ReportModal({
  reportId,
  canManage,
  canModerateContent,
  canMessage,
  canViewChats,
  onClose,
  onChanged,
}: {
  reportId: string;
  canManage: boolean;
  canModerateContent: boolean;
  canMessage: boolean;
  canViewChats: boolean;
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
  const [decisionReason, setDecisionReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Taraflara @sigo resmî hesabından mesaj: şikâyetin durumunu anlamak için
  // şikâyetçi ya da şikâyet edilenle doğrudan yazışma.
  const [messageTarget, setMessageTarget] = useState<{
    userId: string;
    username: string;
    role: string;
  } | null>(null);
  const [messageBody, setMessageBody] = useState('');
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messageNotice, setMessageNotice] = useState<{ name: string; conversationId: string } | null>(null);
  const pendingContentReport =
    Boolean(data && SUPPORTED_DECISION_TYPES.includes(data.content_type ?? '')) &&
    (data?.status === 'open' || data?.status === 'reviewing');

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

  function openMessage(userId: string | null | undefined, username: string | null | undefined, role: string) {
    if (!userId) return;
    setMessageError(null);
    setMessageBody('');
    setMessageTarget({ userId, username: username || 'kullanıcı', role });
  }

  function cancelMessage() {
    if (messageBusy) return;
    setMessageTarget(null);
    setMessageBody('');
    setMessageError(null);
  }

  async function sendMessage() {
    if (!messageTarget || messageBusy) return;
    const body = messageBody.trim();
    if (!body) {
      setMessageError('Mesaj metni girin.');
      return;
    }
    if (body.length > 4000) {
      setMessageError('Mesaj en fazla 4000 karakter olabilir.');
      return;
    }
    setMessageBusy(true);
    setMessageError(null);
    try {
      const result = await rpc<{
        message_id: string | null;
        conversation_id: string | null;
        target_username: string | null;
      }>('admin_send_official_message', {
        p_target_user_id: messageTarget.userId,
        p_body: body,
      });
      setMessageNotice({
        name: `@${result.target_username ?? messageTarget.username}`,
        conversationId: result.conversation_id ?? '',
      });
      setMessageTarget(null);
      setMessageBody('');
    } catch (caught) {
      setMessageError(friendlyError(caught));
    } finally {
      setMessageBusy(false);
    }
  }

  async function decide(decision: 'remove' | 'dismiss') {
    const trimmed = decisionReason.trim();
    if (trimmed.length < 3) {
      setActionError('Karar gerekçesi en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_decide_feed_report', {
        p_report_id: reportId,
        p_decision: decision,
        p_reason: trimmed,
      });
      setNotice(
        decision === 'remove'
          ? 'İçerik kaldırıldı; ilgili açık şikâyetler sonuçlandırıldı.'
          : 'Şikâyet reddedildi; içerik yayında kaldı.'
      );
      setDecisionReason('');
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
          {canMessage ? (
            <div className="sub-block bordered">
              <h3>Taraflarla yazışma</h3>
              <p className="muted small">
                Mesaj @sigo resmî hesabından iletilir; kullanıcı bildirim alır. Yanıtı uygulamadaki
                Mesajlar &gt; Destek kutusunda görünür.
              </p>
              {messageNotice && (
                <div className="alert success">
                  {messageNotice.name} kullanıcısına mesaj gönderildi. Yanıtı uygulamadaki Destek
                  kutusunda açılır.
                </div>
              )}
              {messageTarget ? (
                <div className="stack">
                  <div className="muted small">
                    <strong>
                      Mesaj · @{messageTarget.username}
                    </strong>{' '}
                    ({messageTarget.role})
                  </div>
                  <Field label="Mesajınız" hint="En fazla 4000 karakter.">
                    <textarea
                      rows={4}
                      maxLength={4000}
                      autoFocus
                      placeholder="Kullanıcıya sormak istediğiniz durumu yazın…"
                      value={messageBody}
                      onChange={(event) => setMessageBody(event.target.value)}
                    />
                  </Field>
                  {messageError && <div className="alert error">{messageError}</div>}
                  <div className="row gap end">
                    <button className="btn subtle" onClick={cancelMessage} disabled={messageBusy}>
                      Vazgeç
                    </button>
                    <button
                      className="btn primary"
                      onClick={() => void sendMessage()}
                      disabled={messageBusy || messageBody.trim().length === 0}
                    >
                      {messageBusy ? 'Gönderiliyor…' : 'Mesajı gönder'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="row gap wrap">
                  <button
                    className="btn small"
                    onClick={() => openMessage(data.reporter_id, data.reporter_username, 'Şikayet eden')}
                  >
                    Mesaj · @{data.reporter_username}
                  </button>
                  <button
                    className="btn small"
                    onClick={() => openMessage(data.reported_user_id, data.reported_username, 'Şikayet edilen')}
                  >
                    Mesaj · @{data.reported_username}
                  </button>
                </div>
              )}
            </div>
          ) : null}
          {canViewChats ? (
            <div className="sub-block bordered">
              <h3>Tarafların tüm sohbetleri</h3>
              <p className="muted small">
                Şikâyet eden veya şikâyet edilenin katıldığı bütün sohbetleri Sohbet Denetimi&apos;nde salt
                okunur görün; sohbet açılışı denetim kaydına yazılır.
              </p>
              <div className="row gap wrap">
                <Link
                  className="btn small"
                  to={`/chats?user=${data.reporter_id}`}
                  onClick={onClose}
                >
                  Sohbetleri gör · @{data.reporter_username}
                </Link>
                <Link
                  className="btn small"
                  to={`/chats?user=${data.reported_user_id}`}
                  onClick={onClose}
                >
                  Sohbetleri gör · @{data.reported_username}
                </Link>
              </div>
            </div>
          ) : null}
          {data.content_snapshot ? (
            <SnapshotPanel
              snapshot={data.content_snapshot}
              reportedUserId={data.reported_user_id}
              reportedUsername={data.reported_username}
              onClose={onClose}
            />
          ) : null}
          {data.content ? (
            <div className="sub-block bordered">
              <h3>{data.content_snapshot ? 'Canlı içerik (şu anki durum)' : 'Şikâyet edilen içerik'}</h3>
              <KeyValue
                rows={[
                  [
                    'Tür',
                    <Badge tone={CONTENT_TYPE_META[data.content.type]?.tone ?? 'gray'}>
                      {CONTENT_TYPE_META[data.content.type]?.label ?? data.content.type}
                    </Badge>,
                  ],
                  [
                    'Durum',
                    <Badge tone={CONTENT_STATUS_META[data.content.status]?.tone ?? 'gray'}>
                      {CONTENT_STATUS_META[data.content.status]?.label ?? data.content.status}
                    </Badge>,
                  ],
                  [
                    'Kullanıcı',
                    <Link to={`/users/${data.reported_user_id}`} onClick={onClose}>
                      @{data.content.username}
                    </Link>,
                  ],
                  ['Tarih', formatDateTime(data.content.created_at)],
                ]}
              />
              <p className="pre-wrap">{data.content.text || 'Açıklama yok.'}</p>
              {data.content.media.length > 0 ? (
                <div className="media-grid">
                  {data.content.media.map((media, index) =>
                    media.kind === 'video' ? (
                      <video key={index} controls src={media.url} poster={media.thumb_url ?? undefined} />
                    ) : (
                      <a key={index} href={media.url} target="_blank" rel="noreferrer">
                        <img src={media.thumb_url ?? media.url} alt="" />
                      </a>
                    )
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
          {canManage && pendingContentReport ? (
            <div className="sub-block bordered">
              <h3>İçerik kararı</h3>
              <p className="muted small">
                Kaldırma yalnızca bu onaydan sonra uygulanır. Kaldırma kararı aynı içerikteki tüm açık
                şikâyetleri sonuçlandırır; reddetme yalnızca bu şikâyeti kapatır ve içerik yayında kalır.
              </p>
              <Field
                label="Karar gerekçesi"
                required
                hint="Denetim kaydına ve kullanıcıya gösterilen sonuç notuna yazılır."
              >
                <textarea
                  rows={2}
                  value={decisionReason}
                  onChange={(event) => setDecisionReason(event.target.value)}
                />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <div className="row gap end">
                <button className="btn subtle" onClick={() => void decide('dismiss')} disabled={busy}>
                  İhlal yok, şikâyeti reddet
                </button>
                {canModerateContent && (
                  <button className="btn danger" onClick={() => void decide('remove')} disabled={busy}>
                    İhlal var, içeriği kaldır
                  </button>
                )}
              </div>
            </div>
          ) : null}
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

          {canManage && !pendingContentReport ? (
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
          ) : !canManage ? (
            <p className="muted">Şikayet kararı verme yetkiniz yok.</p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
