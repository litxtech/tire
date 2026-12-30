import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Tabs,
  type BadgeTone,
} from '../components/ui';
import { Icon } from '../components/icons';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, shortId, toIsoEnd, toIsoStart } from '../lib/format';
import { callStatus } from '../lib/labels';

/**
 * Sakıncalı Platform Yönlendirmesi — kullanıcıları Telegram / WhatsApp /
 * Instagram vb. platformlara taşımaya çalışan davetlerin tek listesi.
 *
 * İki kaynak birleştirilir:
 *   * Sohbet mesajı: kayıtlı mesajlar diğer riskli kelimelerle aynı yolla
 *     taranır; "Sohbet odasını aç" mevcut Sohbet Denetimi odasına gider.
 *   * Arama içi sohbet: görüşme sırasındaki metinler yeni sürüm istemcinin
 *     arka plan bildirimiyle kaydedilir; "Arama yazılarını gör" o aramanın
 *     TÜM sohbet yazılarını işaretli olanlar vurgulu gösterir.
 *
 * Salt okunurdur; yalnızca `chats.view` yetkisi olan yöneticiler erişir.
 * Sunucu sözleşmesi: supabase/migrations/20270509000000_offplatform_invite_detection.sql
 */

interface InviteTerm {
  term: string;
  severity: number;
}

interface InviteRow {
  source: 'message' | 'call';
  ref_id: string;
  conversation_id: string | null;
  call_id: string | null;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  body: string;
  message_at: string;
  flagged_at: string;
  max_severity: number;
  terms: InviteTerm[];
}

interface InviteListResponse {
  total: number;
  counts: { message: number; call: number; total: number };
  limit: number;
  offset: number;
  rows: InviteRow[];
}

interface CallChatMessageRow {
  id: string;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  body: string;
  created_at: string;
  flags: InviteTerm[];
}

interface CallChatLogResponse {
  call: {
    id: string;
    room_name: string;
    status: string | null;
    caller_id: string;
    callee_id: string;
    created_at: string;
    answered_at: string | null;
    ended_at: string | null;
    duration_seconds: number | null;
    end_reason: string | null;
  };
  messages: CallChatMessageRow[];
}

const LIMIT = 25;

const SEVERITY_META: Record<number, { label: string; tone: BadgeTone }> = {
  4: { label: 'Kritik', tone: 'red' },
  3: { label: 'Yüksek', tone: 'amber' },
  2: { label: 'Orta', tone: 'blue' },
  1: { label: 'Düşük', tone: 'gray' },
};

function severityMeta(value: number | null | undefined) {
  const key = Number(value ?? 0);
  return SEVERITY_META[key] ?? SEVERITY_META[2];
}

function personName(
  first?: string | null,
  last?: string | null,
  username?: string | null
): string {
  const full = [first, last].filter(Boolean).join(' ').trim();
  return full || username || 'Kullanıcı';
}

type SourceTab = 'all' | 'message' | 'call';

function CallChatModal({ callId, onClose }: { callId: string; onClose: () => void }) {
  const log = useAsync<CallChatLogResponse>(
    () => rpc<CallChatLogResponse>('admin_call_chat_log', { p_call_id: callId }),
    [callId]
  );
  const call = log.data?.call ?? null;
  const messages = log.data?.messages ?? [];
  const statusMeta = call ? callStatus(call.status) : null;

  return (
    <Modal
      open
      wide
      title="Arama içi sohbet yazıları"
      subtitle={
        call ? (
          <span>
            {formatDateTime(call.created_at)}
            {call.duration_seconds != null
              ? ` · ${formatNumber(call.duration_seconds)} sn`
              : ''}{' '}
            · <span className="muted">{shortId(call.room_name)}</span>
          </span>
        ) : undefined
      }
      onClose={onClose}
    >
      {log.loading && !log.data && <Loading label="Arama yazıları yükleniyor…" />}
      {log.error && <ErrorBox error={log.error} onRetry={log.reload} />}
      {call && statusMeta && (
        <div className="pi-call-meta">
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          {call.end_reason && <Badge tone="gray">{call.end_reason}</Badge>}
          <span className="muted">{formatNumber(messages.length)} yazı</span>
        </div>
      )}
      {log.data && messages.length === 0 && (
        <Empty
          title="Bu aramada kayıtlı sohbet yazısı yok"
          hint="Arama içi sohbet yalnızca bu özelliği içeren uygulama sürümünden itibaren kaydedilir."
        />
      )}
      {messages.length > 0 && (
        <div className="pi-call-log">
          {messages.map((message) => {
            const flagged = message.flags.length > 0;
            const maxSeverity = flagged
              ? Math.max(...message.flags.map((flag) => flag.severity))
              : 0;
            const name = personName(
              message.sender_first_name,
              message.sender_last_name,
              message.sender_username
            );
            return (
              <div key={message.id} className={`pi-call-msg ${flagged ? 'flagged' : ''}`}>
                <div className="pi-call-msg-head">
                  <strong>{name}</strong>
                  {message.sender_username && (
                    <span className="muted">@{message.sender_username}</span>
                  )}
                  <span className="pi-time">{formatDateTime(message.created_at)}</span>
                </div>
                <div
                  className={`sup-bubble peer ${flagged ? `chat-risk-bubble sev-${maxSeverity}` : ''}`}
                >
                  {message.body}
                </div>
                {flagged && (
                  <div className="pi-terms">
                    {message.flags.map((flag) => (
                      <span
                        key={`${message.id}:${flag.term}`}
                        className={`chat-term-pill sev-${flag.severity}`}
                      >
                        {flag.term}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <InfoBanner tone="info">
        Kayıtlar 30 gün saklanır; görüşme bitince uygulamadaki sohbet balonları silinir.
      </InfoBanner>
    </Modal>
  );
}

export function PlatformInvites() {
  const [tab, setTab] = useState<SourceTab>('all');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 350);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const [callId, setCallId] = useState<string | null>(null);

  useEffect(() => {
    setOffset(0);
  }, [tab, debounced, from, to]);

  const list = useAsync<InviteListResponse>(
    () =>
      rpc<InviteListResponse>('admin_platform_invites', {
        p_source: tab === 'all' ? null : tab,
        p_search: debounced.length >= 2 ? debounced : null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [tab, debounced, from, to, offset]
  );

  const counts = list.data?.counts ?? { message: 0, call: 0, total: 0 };
  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;

  return (
    <>
      <PageHeader
        title="Sakıncalı Platform Yönlendirmesi"
        subtitle="Telegram, WhatsApp, Instagram, telefon numarası, kullanıcı adı ve bağlantı paylaşımı tespit edilen sohbet mesajları ile arama içi sohbetler."
        actions={
          <button className="btn small" type="button" onClick={() => list.reload()}>
            <Icon name="refresh" size={15} /> Yenile
          </button>
        }
      />

      <InfoBanner tone="warning" title="Salt okunur denetim">
        Mesajlarda tespit sunucuda mesaj yazılırken otomatik yapılır; arama içi sohbet yeni
        sürüm uygulamada arka planda bildirilir. Buradan hiçbir mesaj değiştirilemez veya
        silinemez; yalnızca <code>chats.view</code> yetkisi olan yöneticiler erişir.
      </InfoBanner>

      <Card
        title="Yönlendirme Tespitleri"
        subtitle="En yeni tespit üstte. Mesaj satırında sohbet odası, arama satırında o aramanın tüm yazıları açılır."
        actions={
          <span className="muted" style={{ fontSize: 11.5 }}>
            {formatNumber(total)} tespit
          </span>
        }
      >
        <Tabs
          tabs={[
            { id: 'all' as SourceTab, label: 'Tümü', count: counts.message + counts.call },
            { id: 'message' as SourceTab, label: 'Sohbet mesajları', count: counts.message },
            { id: 'call' as SourceTab, label: 'Arama içi sohbet', count: counts.call },
          ]}
          active={tab}
          onChange={(id) => setTab(id)}
        />

        <div className="pi-filters">
          <label className="search-box pi-search">
            <Icon name="search" size={15} />
            <input
              placeholder="Kelime, mesaj metni, kullanıcı adı veya kimlik ara…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        </div>

        {list.loading && !list.data && <Loading label="Tespitler yükleniyor…" />}
        {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
        {list.data && rows.length === 0 && (
          <Empty
            title="Yönlendirme tespiti yok"
            hint="Bu filtrelerle eşleşen platform dışı davet bulunamadı."
          />
        )}

        {rows.length > 0 && (
          <div className="pi-list">
            {rows.map((row) => {
              const meta = severityMeta(row.max_severity);
              const name = personName(
                row.sender_first_name,
                row.sender_last_name,
                row.sender_username
              );
              return (
                <div className="pi-row" key={`${row.source}:${row.ref_id}`}>
                  <div className="pi-head">
                    {row.sender_avatar_url ? (
                      <img
                        className="pi-avatar"
                        src={row.sender_avatar_url}
                        alt=""
                        loading="lazy"
                      />
                    ) : (
                      <span className="pi-avatar pi-avatar-fallback">
                        {name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <strong>{name}</strong>
                    {row.sender_username && (
                      <span className="muted">@{row.sender_username}</span>
                    )}
                    <Badge tone={row.source === 'call' ? 'violet' : 'blue'}>
                      {row.source === 'call' ? 'Arama içi sohbet' : 'Sohbet mesajı'}
                    </Badge>
                    <Badge tone={meta.tone}>{meta.label} risk</Badge>
                    <span className="pi-time">{formatDateTime(row.message_at)}</span>
                  </div>

                  <div className="pi-body">{row.body}</div>

                  <div className="pi-terms">
                    {row.terms.map((term) => (
                      <span
                        key={`${row.ref_id}:${term.term}`}
                        className={`chat-term-pill sev-${term.severity}`}
                        title={`${meta.label} risk`}
                      >
                        {term.term}
                      </span>
                    ))}
                  </div>

                  <div className="pi-actions">
                    {row.source === 'message' && row.conversation_id ? (
                      <Link
                        className="btn small"
                        to={`/chats?conversation=${encodeURIComponent(row.conversation_id)}`}
                      >
                        Sohbet odasını aç
                      </Link>
                    ) : (
                      <button
                        className="btn small"
                        type="button"
                        disabled={!row.call_id}
                        onClick={() => row.call_id && setCallId(row.call_id)}
                      >
                        Arama yazılarını gör
                      </button>
                    )}
                    <span className="muted pi-id">
                      {row.source === 'message'
                        ? `Sohbet ${shortId(row.conversation_id)}`
                        : `Arama ${shortId(row.call_id)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {total > LIMIT && (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        )}
      </Card>

      {callId && <CallChatModal callId={callId} onClose={() => setCallId(null)} />}
      {list.error && (
        <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
          {friendlyError(list.error)}
        </div>
      )}
    </>
  );
}
