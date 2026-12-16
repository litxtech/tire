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
import { TICKET_STATUS_OPTIONS, ticketCategory, ticketStatus } from '../lib/labels';
import type { Paged } from '../lib/types';

interface TicketRow {
  id: string;
  user_id: string;
  username: string;
  category: string;
  subject: string;
  status: string;
  assigned_to: string | null;
  assigned_username: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  message_count: number;
  is_vip: boolean;
  priority: boolean;
}

interface TicketDetail {
  ticket: {
    id: string;
    user_id: string;
    category: string;
    subject: string;
    status: string;
    assigned_to: string | null;
    last_message_at: string;
    created_at: string;
    updated_at: string;
    closed_at: string | null;
    username: string;
    country_code: string | null;
    assigned_username: string | null;
    email: string | null;
    is_vip: boolean;
    priority: boolean;
  };
  messages: {
    id: string;
    author_id: string | null;
    author_role: string;
    author_username: string | null;
    body: string;
    created_at: string;
  }[];
}

interface Assignee {
  user_id: string;
  username: string;
  role: string;
}

const LIMIT = 25;

export function Support() {
  const [status, setStatus] = useState('open');
  const [search, setSearch] = useState('');
  const [mine, setMine] = useState(false);
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<TicketRow>>(
    () =>
      rpc('admin_list_support_tickets', {
        p_status: status || null,
        p_search: debounced || null,
        p_assigned_to_me: mine,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, mine, offset],
  );
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Destek Talepleri"
        subtitle="Kullanıcıların uygulama içinden açtığı talepler; yanıtlar kullanıcıya iletilir."
      />

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Talep ID, konu veya kullanıcı…"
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
            {TICKET_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <label className="check-row inline">
            <input
              type="checkbox"
              checked={mine}
              onChange={(event) => {
                setMine(event.target.checked);
                setOffset(0);
              }}
            />
            <span>Yalnızca bana atananlar</span>
          </label>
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
                    <th>Konu</th>
                    <th>Kategori</th>
                    <th>Kullanıcı</th>
                    <th>Durum</th>
                    <th>Atanan</th>
                    <th>Son mesaj</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const st = ticketStatus(row.status);
                    const cat = ticketCategory(row.category);
                    return (
                      <tr key={row.id}>
                        <td className="mono">{shortId(row.id)}</td>
                        <td className="wrap-cell">{row.subject}</td>
                        <td>
                          <Badge tone={cat.tone}>{cat.label}</Badge>
                        </td>
                        <td>
                          <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                          {row.is_vip ? <Badge tone="violet">VIP</Badge> : null}
                          {row.priority ? <Badge tone="amber">Öncelikli</Badge> : null}
                        </td>
                        <td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td>{row.assigned_username ? `@${row.assigned_username}` : '—'}</td>
                        <td>{formatDateTime(row.last_message_at)}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelected(row.id)}>
                            Aç ({row.message_count})
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Destek talebi yok" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && (
        <TicketModal
          ticketId={selected}
          onClose={() => setSelected(null)}
          onChanged={() => reload()}
        />
      )}
    </>
  );
}

function TicketModal({
  ticketId,
  onClose,
  onChanged,
}: {
  ticketId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('support.manage');
  const { data, loading, error, reload } = useAsync<TicketDetail>(
    () => rpc('admin_get_support_ticket', { p_ticket_id: ticketId }),
    [ticketId],
  );
  const assignees = useAsync<Assignee[]>(() => rpc('admin_list_support_assignees'), []);
  const [body, setBody] = useState('');
  const [newStatus, setNewStatus] = useState('in_progress');
  const [assignToMe, setAssignToMe] = useState(true);
  const [reason, setReason] = useState('');
  const [assignee, setAssignee] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reply() {
    if (body.trim().length < 1) {
      setActionError('Mesaj boş olamaz.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_reply_support_ticket', {
        p_ticket_id: ticketId,
        p_body: body.trim(),
        p_new_status: newStatus,
        p_assign_to_me: assignToMe,
        p_reason: reason.trim() || null,
      });
      setBody('');
      setReason('');
      setNotice('Yanıt gönderildi ve durum güncellendi.');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function assign() {
    if (!assignee) {
      setActionError('Atanacak yönetici seçin.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_assign_support_ticket', {
        p_ticket_id: ticketId,
        p_assigned_to: assignee,
        p_reason: reason.trim() || null,
      });
      setNotice('Talep atandı.');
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
      title={data ? data.ticket.subject : 'Destek talebi'}
      subtitle={
        data
          ? `@${data.ticket.username}${data.ticket.is_vip ? ' · VIP' : ''} · ${ticketCategory(data.ticket.category).label}`
          : undefined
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
      {data && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Talep ID', <span className="mono">{data.ticket.id}</span>],
              ['Durum', <Badge tone={ticketStatus(data.ticket.status).tone}>{ticketStatus(data.ticket.status).label}</Badge>],
              ['Kullanıcı', <Link to={`/users/${data.ticket.user_id}`} onClick={onClose}>@{data.ticket.username}</Link>],
              [
                'VIP',
                data.ticket.is_vip ? (
                  <span className="row gap">
                    <Badge tone="violet">VIP</Badge>
                    {data.ticket.priority ? <Badge tone="amber">Öncelikli destek</Badge> : null}
                  </span>
                ) : (
                  '—'
                ),
              ],
              ['Ülke', data.ticket.country_code ?? '—'],
              ['E-posta', data.ticket.email ?? <span className="muted">görüntüleme yetkisi yok</span>],
              ['Atanan', data.ticket.assigned_username ? `@${data.ticket.assigned_username}` : '—'],
              ['Oluşturma', formatDateTime(data.ticket.created_at)],
              ['Son mesaj', formatDateTime(data.ticket.last_message_at)],
            ]}
          />

          <div>
            <h3>Konuşma</h3>
            <ul className="messages">
              {data.messages.map((message) => (
                <li key={message.id} className={message.author_role === 'admin' ? 'admin' : 'user'}>
                  <div className="message-head">
                    <strong>
                      {message.author_username ? `@${message.author_username}` : 'Kullanıcı'}
                    </strong>
                    <span className="muted small">
                      {message.author_role === 'admin' ? 'Destek' : 'Kullanıcı'} ·{' '}
                      {formatDateTime(message.created_at)}
                    </span>
                  </div>
                  <p className="pre-wrap">{message.body}</p>
                </li>
              ))}
            </ul>
          </div>

          {canManage ? (
            <>
              {data.ticket.status === 'closed' ? (
                <div className="info-banner warning">
                  Kapalı destek talebine yeni yanıt yazılamaz. Gerekirse kullanıcıdan yeni bir
                  talep açmasını isteyin.
                </div>
              ) : (
              <div className="sub-block bordered">
                <h3>Yanıtla</h3>
                <div className="form-grid two">
                  <Field label="Yanıttan sonra durum">
                    <select value={newStatus} onChange={(event) => setNewStatus(event.target.value)}>
                      {TICKET_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <label className="check-row inline">
                    <input
                      type="checkbox"
                      checked={assignToMe}
                      onChange={(event) => setAssignToMe(event.target.checked)}
                    />
                    <span>Yanıtlayan olarak bana ata</span>
                  </label>
                </div>
                <Field label="Mesaj" required>
                  <textarea rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
                </Field>
                <Field label="Denetim gerekçesi" hint="İsteğe bağlı; işlem kaydına yazılır.">
                  <input value={reason} onChange={(event) => setReason(event.target.value)} />
                </Field>
                <button className="btn primary" onClick={reply} disabled={busy}>
                  {busy ? 'Gönderiliyor…' : 'Yanıtı gönder'}
                </button>
              </div>
              )}

              <div className="sub-block bordered">
                <h3>Atama</h3>
                <div className="row gap wrap">
                  <select
                    className="input"
                    value={assignee}
                    onChange={(event) => setAssignee(event.target.value)}
                  >
                    <option value="">Yönetici seçin…</option>
                    {(assignees.data ?? []).map((person) => (
                      <option key={person.user_id} value={person.user_id}>
                        @{person.username} ({person.role})
                      </option>
                    ))}
                  </select>
                  <button className="btn" onClick={assign} disabled={busy}>
                    Ata
                  </button>
                </div>
                {assignees.error && <div className="alert error">{friendlyError(assignees.error)}</div>}
              </div>
            </>
          ) : (
            <p className="muted">Bu talebe yanıt yazma veya atama yetkiniz yok.</p>
          )}
          {actionError && <div className="alert error">{actionError}</div>}
        </div>
      )}
    </Modal>
  );
}
