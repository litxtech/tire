import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Loading,
  PageHeader,
  Pager,
  Stat,
  Tabs,
} from '../components/ui';
import { OfficialThreadModal, TicketThreadModal } from '../components/SupportThread';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, relativeTime } from '../lib/format';
import { TICKET_STATUS_OPTIONS, ticketCategory, ticketStatus } from '../lib/labels';

/**
 * Destek = tek gelen kutusu.
 *
 * @sigo resmî hesabına yazılan sohbetler ile uygulama içi destek talepleri aynı
 * listede toplanır; satır açıldığında balon sohbeti, çeviri ve kullanıcı künyesi
 * SupportThread bileşenlerinde yaşar (backend: 20270228710000).
 */

type KindFilter = 'all' | 'official' | 'ticket';
type ScopeFilter = 'attention' | 'unread' | 'answered' | 'all';

interface InboxRow {
  kind: KindFilter;
  id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  subject: string | null;
  category: string | null;
  ticket_status: string | null;
  assigned_to: string | null;
  assigned_username: string | null;
  is_vip: boolean;
  priority: boolean;
  inbound_count: number;
  unread_count: number;
  message_count: number;
  last_inbound_at: string | null;
  last_reply_at: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  waiting: boolean;
  total: number;
}

interface InboxStats {
  threads: number;
  inbound: number;
  unread: number;
  waiting_threads: number;
  tickets: number | null;
  tickets_open: number | null;
  tickets_active: number | null;
  tickets_waiting: number | null;
  last_inbound_at: string | null;
}

const LIMIT = 25;

function displayName(row: InboxRow): string {
  const name = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return name || row.username || '—';
}

export function Support() {
  const { hasPermission } = useAuth();
  const seeOfficial = hasPermission('official_messages.view');
  const seeTickets = hasPermission('support.view');

  const [params, setParams] = useSearchParams();
  const conversation = params.get('conversation');
  const ticket = params.get('ticket');

  // Yalnızca tek kaynağa yetkisi olan yönetici, gördüğü sekmeden başlar.
  const [kind, setKind] = useState<KindFilter>(
    seeTickets && seeOfficial ? 'all' : seeTickets ? 'ticket' : 'official'
  );
  const [scope, setScope] = useState<ScopeFilter>('attention');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search.trim());

  const stats = useAsync<InboxStats>(() => rpc<InboxStats>('admin_support_inbox_stats'), []);
  const list = useAsync<InboxRow[]>(
    () =>
      rpc<InboxRow[]>('admin_support_inbox', {
        p_kind: kind,
        p_scope: scope,
        p_ticket_status: seeTickets ? status || null : null,
        p_assigned_to_me: seeTickets ? mine : false,
        p_search: debounced.length >= 2 ? debounced : null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [kind, scope, status, mine, debounced, offset, seeTickets],
  );

  useEffect(() => {
    setOffset(0);
  }, [kind, scope, status, mine, debounced]);

  const rows = list.data ?? [];
  const total = rows[0]?.total ?? 0;
  const refresh = () => {
    list.reload();
    stats.reload();
  };

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const closeThread = () => {
    setParam('conversation', null);
    setParam('ticket', null);
  };

  const kindTabs = useMemo(
    () =>
      [
        { id: 'all' as KindFilter, label: 'Hepsi' },
        seeOfficial ? { id: 'official' as KindFilter, label: 'Sigo mesajları' } : null,
        seeTickets ? { id: 'ticket' as KindFilter, label: 'Talepler' } : null,
      ].filter(Boolean) as { id: KindFilter; label: string }[],
    [seeOfficial, seeTickets],
  );

  return (
    <>
      <PageHeader
        title="Destek"
        subtitle={
          <>
            @sigo hesabına yazan kullanıcılar ve destek talepleri aynı gelen kutusunda. Sohbet
            balon olarak açılır, yanıt normal mesaj gibi karşı tarafa gider.
            {seeOfficial ? (
              <>
                {' '}
                <Link to="/official">Resmî hesaptan toplu mesaj →</Link>
              </>
            ) : null}
          </>
        }
      />

      <Card padded={false}>
        <div style={{ padding: '0 16px' }}>
          {stats.error && <ErrorBox error={stats.error} onRetry={stats.reload} />}
          {stats.data && (
            <div className="stats-grid" style={{ marginTop: 4 }}>
              {seeOfficial ? (
                <>
                  <Stat
                    label="Sigo sohbeti"
                    value={formatNumber(stats.data.threads)}
                    hint={`${formatNumber(stats.data.inbound)} kullanıcı mesajı`}
                  />
                  <Stat
                    label="Okunmamış"
                    value={formatNumber(stats.data.unread)}
                    hint="balon"
                    tone="accent"
                  />
                  <Stat
                    label="Yanıt bekleyen"
                    value={formatNumber(stats.data.waiting_threads)}
                    hint="sohbet"
                    tone="warning"
                  />
                </>
              ) : null}
              {seeTickets ? (
                <Stat
                  label="Talep"
                  value={formatNumber(stats.data.tickets ?? 0)}
                  hint={`${formatNumber(stats.data.tickets_waiting ?? 0)} yanıt bekliyor · ${formatNumber(
                    stats.data.tickets_open ?? 0,
                  )} yeni`}
                  tone="default"
                />
              ) : null}
              <Stat
                label="Son mesaj"
                value={stats.data.last_inbound_at ? relativeTime(stats.data.last_inbound_at) : '—'}
                hint={
                  stats.data.last_inbound_at ? formatDateTime(stats.data.last_inbound_at) : 'henüz yok'
                }
              />
            </div>
          )}

          <Tabs<KindFilter>
            tabs={kindTabs}
            active={kind}
            onChange={(next) => {
              setKind(next);
              if (next === 'official') {
                setStatus('');
                setMine(false);
              }
            }}
          />

          <div className="sup-scope-row">
            <Tabs<ScopeFilter>
              className="compact"
              tabs={[
                {
                  id: 'attention',
                  label: 'Yanıt bekleyen',
                  count:
                    stats.data
                      ? (seeOfficial ? stats.data.waiting_threads : 0) +
                        (seeTickets ? stats.data.tickets_waiting ?? 0 : 0)
                      : undefined,
                },
                {
                  id: 'unread',
                  label: 'Okunmamış',
                  count: seeOfficial ? stats.data?.unread : undefined,
                },
                { id: 'answered', label: 'Yanıtlanan' },
                { id: 'all', label: 'Tümü' },
              ]}
              active={scope}
              onChange={setScope}
            />
          </div>

          <div className="toolbar">
            <label className="search-box">
              <input
                placeholder="Kullanıcı, ad, konu veya kimlik…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            {seeTickets ? (
              <>
                <select
                  className="input"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  aria-label="Talep durumu"
                >
                  <option value="">Tüm talep durumları</option>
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
                    onChange={(event) => setMine(event.target.checked)}
                  />
                  <span>Bana atananlar</span>
                </label>
              </>
            ) : null}
          </div>

          {list.loading && rows.length === 0 && <Loading label="Gelen kutusu yükleniyor…" />}
          {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
          {!list.loading && !list.error && rows.length === 0 && (
            <Empty
              title="Bu görünümde kayıt yok"
              hint={
                scope === 'attention'
                  ? 'Yanıt bekleyen sohbet ya da talep yok. "Tümü" sekmesinden geçmiş yazışmalara bakabilirsiniz.'
                  : 'Filtreleri değiştirip tekrar deneyin.'
              }
            />
          )}
          {rows.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kaynak</th>
                    <th>Kullanıcı</th>
                    <th>Konu / son mesaj</th>
                    <th>Bekleyen</th>
                    <th>Durum</th>
                    <th>Atanan</th>
                    <th>Son gelen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const isTicket = row.kind === 'ticket';
                    const st = isTicket ? ticketStatus(row.ticket_status) : null;
                    const cat = isTicket ? ticketCategory(row.category) : null;
                    return (
                      <tr key={`${row.kind}:${row.id}`}>
                        <td>
                          <Badge tone={isTicket ? 'blue' : 'violet'}>
                            {isTicket ? 'Talep' : '@sigo'}
                          </Badge>
                        </td>
                        <td>
                          <div className="row gap">
                            {row.avatar_url ? (
                              <img
                                src={row.avatar_url}
                                alt=""
                                style={{ width: 30, height: 30, borderRadius: 15, objectFit: 'cover' }}
                              />
                            ) : (
                              <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>
                                {displayName(row).slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            <div>
                              <strong>{displayName(row)}</strong>
                              <div className="muted">
                                @{row.username ?? '—'}
                                {row.is_online ? ' · çevrimiçi' : ''}
                              </div>
                            </div>
                          </div>
                          {row.is_vip ? <Badge tone="violet">VIP</Badge> : null}
                          {row.priority ? <Badge tone="amber">Öncelikli</Badge> : null}
                        </td>
                        <td className="wrap-cell" style={{ maxWidth: 320 }}>
                          {isTicket ? (
                            <>
                              <strong>{row.subject}</strong>
                              <div className="muted">{row.last_preview || '—'}</div>
                            </>
                          ) : (
                            row.last_preview || <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          {isTicket ? (
                            <span className="muted">{formatNumber(row.inbound_count)} mesaj</span>
                          ) : row.unread_count > 0 ? (
                            <Badge tone="red">{formatNumber(row.unread_count)}</Badge>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          {st ? <Badge tone={st.tone}>{st.label}</Badge> : null}
                          {cat ? <Badge tone={cat.tone}>{cat.label}</Badge> : null}
                          {!isTicket ? (
                            row.waiting ? (
                              <Badge tone="amber">yanıt bekliyor</Badge>
                            ) : row.inbound_count > 0 ? (
                              <Badge tone="green">yanıtlandı</Badge>
                            ) : (
                              <Badge tone="gray">kullanıcı yazmadı</Badge>
                            )
                          ) : row.waiting ? (
                            <Badge tone="amber">cevap bekliyor</Badge>
                          ) : null}
                        </td>
                        <td>{row.assigned_username ? `@${row.assigned_username}` : '—'}</td>
                        <td className="muted">
                          {row.last_inbound_at ? relativeTime(row.last_inbound_at) : '—'}
                          {row.last_message_at ? (
                            <div style={{ fontSize: 11 }}>{formatDateTime(row.last_message_at)}</div>
                          ) : null}
                        </td>
                        <td className="right">
                          <button
                            className="btn tiny"
                            type="button"
                            onClick={() =>
                              setParam(isTicket ? 'ticket' : 'conversation', row.id)
                            }
                          >
                            Aç ({row.message_count})
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
              <div className="muted" style={{ padding: '0 16px 12px', fontSize: 11.5 }}>
                Açtığınız sohbet otomatik olarak okundu işaretlenir; taleplerde okunmamış sayısı
                yoktur, “cevap bekliyor” son mesajın kimden geldiğini gösterir.
              </div>
            </div>
          )}
        </div>
      </Card>

      {conversation && seeOfficial ? (
        <OfficialThreadModal
          conversationId={conversation}
          onClose={closeThread}
          onChanged={refresh}
        />
      ) : null}
      {ticket && seeTickets ? (
        <TicketThreadModal ticketId={ticket} onClose={closeThread} onChanged={refresh} />
      ) : null}
    </>
  );
}
