import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  SUPPORT_TRANSLATION_LANGUAGES,
  aiErrorMessage,
  translateSupportMessages,
  type SupportThreadKind,
} from '../lib/ai';
import { formatDateTime, relativeTime, shortId } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { TICKET_STATUS_OPTIONS, ticketCategory, ticketStatus } from '../lib/labels';
import {
  Badge,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
} from './ui';
import { Icon } from './icons';

/**
 * Birleşik destek gelen kutusunun ortak parçaları: sohbet balonları, otomatik
 * çeviri ve konuşan kullanıcının künyesi.
 *
 * Web paneldeki Destek ekranı hem @sigo resmî hesabına yazılan sohbetleri hem
 * destek taleplerini aynı balon düzeniyle açar; yanıtlar sırasıyla
 * admin_official_reply ve admin_reply_support_ticket üzerinden gider
 * (backend: 20270228710000_support_unified_inbox.sql).
 */

const LANGUAGE_KEY = 'sigo.support.translateLang';
const AUTO_KEY = 'sigo.support.autoTranslate';
/** Tek açılışta otomatik çevrilecek en yeni balon sayısı (isteği küçük tutar). */
const AUTO_LIMIT = 30;

export interface ThreadAttachment {
  kind: string;
  url: string;
  file_name: string | null;
  width: number | null;
  height: number | null;
}

/** admin_official_thread satırı (20270228670000). */
export interface OfficialThreadMessage {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  is_from_official: boolean;
  body: string | null;
  kind: string;
  gift: { name?: string | null; coins?: number | null } | null;
  created_at: string;
  edited_at: string | null;
  deleted_for_all: boolean;
  reply_to_body: string | null;
  attachments: ThreadAttachment[] | null;
  is_read: boolean;
  peer_user_id: string | null;
  peer_username: string | null;
  peer_first_name: string | null;
  peer_last_name: string | null;
  peer_avatar_url: string | null;
  peer_gender: string | null;
  peer_country_code: string | null;
  peer_account_status: string | null;
  peer_is_online: boolean;
  peer_last_seen_at: string | null;
}

/** admin_get_support_ticket (20270213100000). */
export interface TicketDetail {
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

/** admin_support_peer: sohbeti okurken sekmeyi bırakmadan kullanıcı bilgisi. */
export interface PeerCard {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  gender: string | null;
  country_code: string | null;
  language: string | null;
  account_status: string | null;
  role: string | null;
  is_admin: boolean;
  created_at: string | null;
  last_seen_at: string | null;
  is_online: boolean;
  identity_verified: boolean;
  discoverable: boolean;
  email: string | null;
  total_purchased_coins: number;
  level: { code: string; name: Record<string, string>; sort_order: number } | null;
  next_level: { code: string; min_total_coins: number; coins_to_next: number } | null;
  wallet: { purchased_coins: number; bonus_coins: number; total_coins: number } | null;
  vip: { active: boolean; expires_at: string | null } | null;
  counts: {
    posts: number;
    friends: number;
    tickets: number;
    tickets_open: number;
    official_threads: number;
  } | null;
}

interface BubbleData {
  id: string;
  mine: boolean;
  body: string | null;
  kind: string;
  createdAt: string;
  deletedForAll: boolean;
  replyToBody: string | null;
  attachments: ThreadAttachment[] | null;
  gift: { name?: string | null; coins?: number | null } | null;
  isRead: boolean;
  authorLabel: string | null;
}

const KIND_LABEL: Record<string, string> = {
  image: 'görsel',
  video: 'video',
  audio: 'sesli mesaj',
  voice: 'sesli mesaj',
  file: 'dosya',
  location: 'konum',
  gift: 'hediye',
  system: 'sistem',
};

function storedLanguage(): string {
  const saved = typeof window === 'undefined' ? null : window.localStorage.getItem(LANGUAGE_KEY);
  const code = (saved ?? 'tr').toLowerCase();
  return SUPPORT_TRANSLATION_LANGUAGES.some((item) => item.code === code) ? code : 'tr';
}

/**
 * Akıştaki karşı taraf balonlarını yöneticinin diline çevirir. Çeviri
 * sunucuda (message id + kaynak özet + dil) ile saklandığı için aynı balon
 * ikinci açılışta yeniden çevrilmez; yönetici otomatik çeviriyi kapatabilir
 * veya tek bir balonu yeniden çevirebilir.
 */
function useSupportTranslations(kind: SupportThreadKind, items: { id: string; text: string }[]) {
  const [language, setLanguage] = useState<string>(storedLanguage);
  const [auto, setAuto] = useState<boolean>(
    () => typeof window === 'undefined' ? true : window.localStorage.getItem(AUTO_KEY) !== 'off',
  );
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef<Set<string>>(new Set());
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const signature = useMemo(
    () => items.map((item) => `${item.id}:${item.text.length}`).join('|'),
    [items],
  );

  const run = useCallback(
    (targets: { id: string; text: string }[], refresh: boolean) => {
      const useful = targets.filter((item) => item.text.trim().length > 0);
      if (useful.length === 0) return Promise.resolve();
      setPending(true);
      setError(null);
      return translateSupportMessages({ kind, language, items: useful, refresh })
        .then((result) => {
          setTranslations((prev) => ({ ...prev, ...result.translations }));
          if (refresh) {
            const ids = new Set(useful.map((item) => item.id));
            setHidden((prev) => {
              const next = { ...prev };
              for (const id of ids) delete next[id];
              return next;
            });
          }
        })
        .catch((caught) => setError(aiErrorMessage(caught)))
        .finally(() => setPending(false));
    },
    [kind, language],
  );

  // Dil veya akış türü değişirse istenenler unutulur; yeni dil baştan çevrilir.
  useEffect(() => {
    requested.current = new Set();
    setTranslations({});
    setError(null);
  }, [language, kind]);

  useEffect(() => {
    if (!auto) return;
    const missing = itemsRef.current.filter((item) => !requested.current.has(item.id));
    if (missing.length === 0) return;
    for (const item of missing) requested.current.add(item.id);
    void run(missing.slice(-AUTO_LIMIT), false);
  }, [auto, signature, run]);

  const changeLanguage = useCallback((code: string) => {
    window.localStorage.setItem(LANGUAGE_KEY, code);
    setLanguage(code);
  }, []);

  const translateAll = useCallback(() => {
    const targets = itemsRef.current;
    for (const item of targets) requested.current.add(item.id);
    return run(targets.slice(-AUTO_LIMIT), false);
  }, [run]);

  const toggleAuto = useCallback(
    (value: boolean) => {
      window.localStorage.setItem(AUTO_KEY, value ? 'on' : 'off');
      setAuto(value);
      if (value) void translateAll();
    },
    [translateAll],
  );

  const toggleHidden = useCallback((id: string) => {
    setHidden((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const retranslate = useCallback(
    (id: string) => run(itemsRef.current.filter((item) => item.id === id), true),
    [run],
  );

  return {
    language,
    changeLanguage,
    auto,
    toggleAuto,
    translations,
    hidden,
    toggleHidden,
    pending,
    error,
    retranslate,
    translateAll,
  };
}

type Translations = ReturnType<typeof useSupportTranslations>;

function Bubble({ data, tr }: { data: BubbleData; tr: Translations }) {
  const translation = tr.translations[data.id];
  const translatable = !data.mine && Boolean(data.body) && !data.deletedForAll;
  const visible = translatable && Boolean(translation) && !tr.hidden[data.id];
  const media = (data.attachments ?? []).slice(0, 4);

  return (
    <div className={`sup-bubble-row ${data.mine ? 'mine' : 'peer'}`}>
      <div className="sup-bubble-wrap">
        {data.replyToBody && (
          <div className="sup-reply-ref">{data.replyToBody}</div>
        )}
        <div className={`sup-bubble ${data.mine ? 'mine' : 'peer'}`}>
          {data.authorLabel && !data.mine ? (
            <div className="muted" style={{ fontSize: 11, marginBottom: 2 }}>
              {data.authorLabel}
            </div>
          ) : null}
          {data.deletedForAll ? (
            <span className="muted">silinmiş mesaj</span>
          ) : data.body ? (
            data.body
          ) : media.length > 0 ? (
            <span className="muted">
              {data.kind === 'gift' && data.gift?.name ? `Hediye: ${data.gift.name}` : 'ek'}
            </span>
          ) : (
            <span className="muted">[{KIND_LABEL[data.kind] ?? data.kind}]</span>
          )}
          {media.length > 0 && (
            <div className="row gap" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              {media.map((item, index) =>
                item.kind === 'image' ? (
                  <a key={index} href={item.url} target="_blank" rel="noreferrer">
                    <img
                      src={item.url}
                      alt=""
                      loading="lazy"
                      style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 10 }}
                    />
                  </a>
                ) : (
                  <a
                    key={index}
                    className="btn tiny"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    <Icon name={item.kind === 'video' ? 'video' : 'external'} size={13} />
                    {KIND_LABEL[item.kind] ?? item.kind}
                  </a>
                ),
              )}
            </div>
          )}
          {visible ? <div className="sup-translation">{translation}</div> : null}
        </div>
        <div className="sup-bubble-meta">
          <span>{formatDateTime(data.createdAt)}</span>
          {data.mine && data.isRead ? <span>· okundu</span> : null}
          {translatable ? (
            translation ? (
              <>
                <button type="button" className="link-btn" onClick={() => tr.toggleHidden(data.id)}>
                  {tr.hidden[data.id] ? 'çeviriyi göster' : 'çeviriyi gizle'}
                </button>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => void tr.retranslate(data.id)}
                >
                  yeniden çevir
                </button>
              </>
            ) : (
              <button
                type="button"
                className="link-btn"
                disabled={tr.pending}
                onClick={() => void tr.retranslate(data.id)}
              >
                bu mesajı çevir
              </button>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TranslationBar({ tr }: { tr: Translations }) {
  return (
    <div className="sup-translate-bar">
      <label className="check-row inline">
        <input type="checkbox" checked={tr.auto} onChange={(event) => tr.toggleAuto(event.target.checked)} />
        <span>Otomatik çeviri</span>
      </label>
      <select
        className="input"
        value={tr.language}
        onChange={(event) => tr.changeLanguage(event.target.value)}
        aria-label="Çeviri dili"
      >
        {SUPPORT_TRANSLATION_LANGUAGES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </select>
      {!tr.auto ? (
        <button className="btn tiny" type="button" disabled={tr.pending} onClick={() => void tr.translateAll()}>
          {tr.pending ? 'Çevriliyor…' : 'Şimdi çevir'}
        </button>
      ) : null}
      {tr.pending ? <span className="muted">çevriliyor…</span> : null}
      {tr.error ? <span className="sup-translate-error">{tr.error}</span> : null}
    </div>
  );
}

export function PeerCardBlock({ userId }: { userId: string }) {
  const peer = useAsync<PeerCard>(
    () => rpc<PeerCard>('admin_support_peer', { p_user_id: userId }),
    [userId],
  );

  if (peer.loading && !peer.data) return <Loading label="Künye yükleniyor…" />;
  if (peer.error) return <ErrorBox error={peer.error} onRetry={peer.reload} />;
  const row = peer.data;
  if (!row) return null;

  const levelName = row.level ? (row.level.name?.tr ?? row.level.name?.en ?? row.level.code) : '—';

  return (
    <div className="sub-block bordered">
      <div className="row between" style={{ alignItems: 'center' }}>
        <h3>Kullanıcı bilgisi</h3>
        <Link to={`/users/${row.user_id}`}>Tam kayıt</Link>
      </div>
      <KeyValue
        rows={[
          [
            'Profil',
            <span className="row gap" key="profile" style={{ alignItems: 'center' }}>
              {row.avatar_url ? (
                <img
                  src={row.avatar_url}
                  alt=""
                  style={{ width: 26, height: 26, borderRadius: 13, objectFit: 'cover' }}
                />
              ) : (
                <span className="avatar" style={{ width: 26, height: 26, fontSize: 11 }}>
                  {(row.username ?? '?').slice(0, 1).toUpperCase()}
                </span>
              )}
              <strong>
                {[row.first_name, row.last_name].filter(Boolean).join(' ').trim() ||
                  row.username ||
                  '—'}
              </strong>
              <span className="muted">@{row.username ?? '—'}</span>
              {row.is_online ? <Badge tone="green">çevrimiçi</Badge> : null}
            </span>,
          ],
          [
            'Durum',
            <span key="status">
              <Badge tone={row.account_status === 'active' ? 'green' : 'amber'}>
                {row.account_status ?? '—'}
              </Badge>
              {row.is_admin ? <Badge tone="violet">yönetici</Badge> : null}
              {row.identity_verified ? <Badge tone="blue">doğrulanmış</Badge> : null}
              {row.discoverable ? null : <Badge tone="gray">keşfet kapalı</Badge>}
            </span>,
          ],
          [
            'VIP',
            row.vip?.active ? (
              <span key="vip">
                <Badge tone="violet">VIP</Badge>
                {row.vip.expires_at ? (
                  <span className="muted"> bitiş {formatDateTime(row.vip.expires_at)}</span>
                ) : null}
              </span>
            ) : (
              '—'
            ),
          ],
          ['Seviye', `${levelName}${row.next_level ? ` · sonraki: ${row.next_level.code}` : ''}`],
          [
            'Yüklenen coin',
            <span className="mono" key="coins">
              {(row.total_purchased_coins ?? 0).toLocaleString('tr-TR')}
              {row.wallet ? (
                <span className="muted">
                  {'  ·  cüzdan '}
                  {row.wallet.total_coins.toLocaleString('tr-TR')}
                </span>
              ) : null}
            </span>,
          ],
          [
            'Kayıt / son giriş',
            `${row.created_at ? formatDateTime(row.created_at) : '—'} · ${
              row.last_seen_at ? relativeTime(row.last_seen_at) : '—'
            }`,
          ],
          ['Ülke / dil', `${row.country_code ?? '—'} / ${(row.language ?? '—').toUpperCase()}`],
          [
            'Hareket',
            row.counts
              ? `${row.counts.posts} gönderi · ${row.counts.friends} arkadaş · ${row.counts.tickets} talep (${row.counts.tickets_open} açık) · ${row.counts.official_threads} @sigo sohbeti`
              : '—',
          ],
          ['E-posta', row.email ?? <span className="muted">görüntüleme yetkisi yok</span>],
          ['Tanıtım', row.bio ? <span className="pre-wrap">{row.bio}</span> : '—'],
        ]}
      />
    </div>
  );
}

function ThreadShell({
  title,
  subtitle,
  onClose,
  footer,
  tr,
  peerUserId,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  tr: Translations;
  peerUserId: string | null;
  children: React.ReactNode;
}) {
  const [showPeer, setShowPeer] = useState(true);

  return (
    <Modal open wide onClose={onClose} title={title} subtitle={subtitle} footer={footer}>
      {peerUserId ? (
        <div className="sup-peer">
          <button className="btn tiny" type="button" onClick={() => setShowPeer((value) => !value)}>
            {showPeer ? 'Kullanıcı bilgisini gizle' : 'Kullanıcı bilgisi'}
          </button>
          {showPeer ? <PeerCardBlock userId={peerUserId} /> : null}
        </div>
      ) : null}
      <TranslationBar tr={tr} />
      {children}
    </Modal>
  );
}

/** @sigo sohbeti: balonlar gerçek sohbet kayıtlarıdır, yanıt @sigo adına gider. */
export function OfficialThreadModal({
  conversationId,
  onClose,
  onChanged,
}: {
  conversationId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const canSend = hasPermission('official_messages.send');
  const thread = useAsync<OfficialThreadMessage[]>(
    () =>
      rpc<OfficialThreadMessage[]>('admin_official_thread', {
        p_conversation_id: conversationId,
        p_limit: 200,
      }),
    [conversationId],
  );
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const rows = thread.data ?? [];
  const peer = rows[rows.length - 1];

  const items = useMemo(
    () =>
      rows
        .filter((row) => !row.is_from_official && row.body && !row.deleted_for_all)
        .map((row) => ({ id: row.message_id, text: row.body as string })),
    [rows],
  );
  const tr = useSupportTranslations('official', items);

  useEffect(() => {
    if (!thread.data?.length) return;
    bottomRef.current?.scrollIntoView({ block: 'end' });
    void rpc('admin_official_mark_read', { p_conversation_id: conversationId })
      .then(onChanged)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data, conversationId]);

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      await rpc('admin_official_reply', { p_conversation_id: conversationId, p_body: text });
      setBody('');
      setNotice('Yanıt @sigo hesabından gönderildi.');
      thread.reload();
      onChanged();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSending(false);
    }
  };

  const name = peer
    ? [peer.peer_first_name, peer.peer_last_name].filter(Boolean).join(' ').trim() ||
      peer.peer_username ||
      '—'
    : 'Sohbet';

  return (
    <ThreadShell
      onClose={onClose}
      tr={tr}
      peerUserId={peer?.peer_user_id ?? null}
      title={
        <span className="row gap" style={{ alignItems: 'center' }}>
          {peer?.peer_avatar_url ? (
            <img
              src={peer.peer_avatar_url}
              alt=""
              style={{ width: 30, height: 30, borderRadius: 15, objectFit: 'cover' }}
            />
          ) : (
            <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>
              {name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span>{name}</span>
          {peer?.peer_is_online ? <Badge tone="green">çevrimiçi</Badge> : null}
          <Badge tone="violet">@sigo</Badge>
        </span>
      }
      subtitle={
        peer?.peer_user_id ? (
          <span className="row gap" style={{ alignItems: 'center' }}>
            @{peer.peer_username ?? '—'}
            <Link to={`/users/${peer.peer_user_id}`} className="muted">
              profil
            </Link>
          </span>
        ) : null
      }
      footer={
        canSend ? (
          <div style={{ width: '100%' }}>
            {error && <div className="alert error">{error}</div>}
            {notice && <div className="alert success">{notice}</div>}
            <div className="row gap" style={{ alignItems: 'flex-end' }}>
              <textarea
                rows={2}
                maxLength={4000}
                value={body}
                placeholder="@sigo hesabı adına yanıt yaz…"
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send();
                }}
                style={{ flex: 1 }}
              />
              <button
                className="btn primary"
                type="button"
                disabled={!body.trim() || sending}
                onClick={() => void send()}
              >
                {sending ? 'Gönderiliyor…' : 'Yanıtla'}
              </button>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              Yanıt, resmî Sigo hesabından normal bir mesaj olarak gider; diğer yetkililer
              bilgilendirilir.
            </div>
          </div>
        ) : (
          <span className="muted">
            Yanıt göndermek için <code>official_messages.send</code> yetkisi gerekir.
          </span>
        )
      }
    >
      {thread.loading && !thread.data && <Loading label="Sohbet yükleniyor…" />}
      {thread.error && <ErrorBox error={thread.error} onRetry={thread.reload} />}
      {thread.data && thread.data.length === 0 && (
        <Empty title="Bu sohbette mesaj yok" hint="Karşı taraf henüz yazmamış olabilir." />
      )}
      {rows.length > 0 && (
        <div className="sup-thread">
          {rows.map((row) => (
            <Bubble
              key={row.message_id}
              tr={tr}
              data={{
                id: row.message_id,
                mine: row.is_from_official,
                body: row.body,
                kind: row.kind,
                createdAt: row.created_at,
                deletedForAll: row.deleted_for_all,
                replyToBody: row.reply_to_body,
                attachments: row.attachments,
                gift: row.gift,
                isRead: row.is_read,
                authorLabel: null,
              }}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      )}
    </ThreadShell>
  );
}

/** Destek talebi: aynı balon düzeni, yanıt destek hattından gider. */
export function TicketThreadModal({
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
  const detail = useAsync<TicketDetail>(
    () => rpc<TicketDetail>('admin_get_support_ticket', { p_ticket_id: ticketId }),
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
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messages = detail.data?.messages ?? [];

  const items = useMemo(
    () =>
      messages
        .filter((message) => message.author_role !== 'admin')
        .map((message) => ({ id: message.id, text: message.body })),
    [messages],
  );
  const tr = useSupportTranslations('ticket', items);

  useEffect(() => {
    if (!messages.length) return;
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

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
      detail.reload();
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
      detail.reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const ticket = detail.data?.ticket;

  return (
    <ThreadShell
      onClose={onClose}
      tr={tr}
      peerUserId={ticket?.user_id ?? null}
      title={
        <span className="row gap" style={{ alignItems: 'center' }}>
          <span>{ticket?.subject ?? 'Destek talebi'}</span>
          {ticket ? (
            <Badge tone={ticketStatus(ticket.status).tone}>{ticketStatus(ticket.status).label}</Badge>
          ) : null}
          {ticket?.is_vip ? <Badge tone="violet">VIP</Badge> : null}
          {ticket?.priority ? <Badge tone="amber">Öncelikli</Badge> : null}
        </span>
      }
      subtitle={
        ticket ? (
          <span className="row gap" style={{ alignItems: 'center' }}>
            @{ticket.username} · {ticketCategory(ticket.category).label}
            <Link to={`/users/${ticket.user_id}`} className="muted">
              profil
            </Link>
          </span>
        ) : null
      }
      footer={
        canManage ? (
          <div style={{ width: '100%' }}>
            {ticket && ticket.status === 'closed' ? (
              <InfoBanner tone="warning">
                Kapalı destek talebine yeni yanıt yazılamaz. Gerekirse kullanıcıdan yeni bir talep
                açmasını isteyin.
              </InfoBanner>
            ) : (
              <>
                {actionError && <div className="alert error">{actionError}</div>}
                {notice && <div className="alert success">{notice}</div>}
                <div className="row gap" style={{ alignItems: 'flex-end' }}>
                  <textarea
                    rows={2}
                    maxLength={4000}
                    value={body}
                    placeholder="Kullanıcıya destek yanıtı yaz…"
                    onChange={(event) => setBody(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void reply();
                    }}
                    style={{ flex: 1 }}
                  />
                  <button
                    className="btn primary"
                    type="button"
                    disabled={!body.trim() || busy}
                    onClick={() => void reply()}
                  >
                    {busy ? 'Gönderiliyor…' : 'Yanıtla'}
                  </button>
                </div>
                <div className="row gap wrap" style={{ marginTop: 8, alignItems: 'center' }}>
                  <select
                    className="input"
                    value={newStatus}
                    onChange={(event) => setNewStatus(event.target.value)}
                    aria-label="Yanıttan sonra durum"
                  >
                    {TICKET_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <label className="check-row inline">
                    <input
                      type="checkbox"
                      checked={assignToMe}
                      onChange={(event) => setAssignToMe(event.target.checked)}
                    />
                    <span>Bana ata</span>
                  </label>
                  <input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Denetim gerekçesi (opsiyonel)"
                    style={{ flex: 1, minWidth: 180 }}
                  />
                </div>
              </>
            )}
            {(assignees.data ?? []).length > 0 ? (
              <div className="row gap wrap" style={{ marginTop: 8, alignItems: 'center' }}>
                <span className="muted">Ata:</span>
                <select
                  className="input"
                  value={assignee}
                  onChange={(event) => setAssignee(event.target.value)}
                >
                  <option value="">Yönetici seçin…</option>
                  {assignees.data?.map((person) => (
                    <option key={person.user_id} value={person.user_id}>
                      @{person.username} ({person.role})
                    </option>
                  ))}
                </select>
                <button className="btn tiny" type="button" disabled={busy} onClick={() => void assign()}>
                  Ata
                </button>
                {assignees.error ? (
                  <span className="muted">{friendlyError(assignees.error)}</span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <span className="muted">
            Yanıt yazmak veya atamak için <code>support.manage</code> yetkisi gerekir.
          </span>
        )
      }
    >
      {detail.loading && !detail.data && <Loading label="Talep yükleniyor…" />}
      {detail.error && <ErrorBox error={detail.error} onRetry={detail.reload} />}
      {ticket && (
        <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
          {shortId(ticket.id)} · Kategori: {ticketCategory(ticket.category).label} · Atanan:{' '}
          {ticket.assigned_username ? `@${ticket.assigned_username}` : '—'} · Son mesaj:{' '}
          {formatDateTime(ticket.last_message_at)}
        </div>
      )}
      {messages.length > 0 ? (
        <div className="sup-thread">
          {messages.map((message) => (
            <Bubble
              key={message.id}
              tr={tr}
              data={{
                id: message.id,
                mine: message.author_role === 'admin',
                body: message.body,
                kind: 'text',
                createdAt: message.created_at,
                deletedForAll: false,
                replyToBody: null,
                attachments: null,
                gift: null,
                isRead: true,
                authorLabel:
                  message.author_role === 'admin'
                    ? message.author_username
                      ? `Destek · @${message.author_username}`
                      : 'Destek'
                    : 'Kullanıcı',
              }}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      ) : (
        <Empty title="Bu talepte mesaj yok" />
      )}
    </ThreadShell>
  );
}

interface Assignee {
  user_id: string;
  username: string;
  role: string;
}
