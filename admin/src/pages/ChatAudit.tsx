import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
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
import {
  formatDateTime,
  formatNumber,
  relativeTime,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import { accountStatus, callStatus } from '../lib/labels';
import {
  exportConversationMedia,
  formatBytes,
  MEDIA_EXPORT_LIMIT,
  mediaExportErrorMessage,
  type MediaExportProgress,
} from '../lib/mediaExport';

/**
 * Sohbet Denetimi — tüm kullanıcı sohbetlerini normal sohbet odası gibi
 * salt okunur gösterir.
 *
 * Akış:
 *   * Bir kullanıcıya tıklanınca o kullanıcının tüm sohbetleri listelenir.
 *   * Sohbetler / Resimler / Videolar sekmeleri listeyi medya türüne göre
 *     süzer; satırdaki medya sayılarına tıklanınca sohbet doğrudan ilgili
 *     medya sekmesinde açılır.
 *   * Riskli kelimeler dereceye göre aranabilir; kelimeye tıklanınca o
 *     kelimeyi içeren sohbetler ve eşleşen mesaj özeti gösterilir.
 *   * Hiçbir mesaj gönderilemez, değiştirilemez veya silinemez. Sohbet
 *     açılışı yalnızca `chat_audit.view` denetim kaydına yazılır.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270230860000_admin_chat_audit_v2.sql
 */

interface MediaCounts {
  image: number;
  video: number;
  audio: number;
  file: number;
}

const EMPTY_MEDIA: MediaCounts = { image: 0, video: 0, audio: 0, file: 0 };

interface RiskTermRow {
  term: string;
  category: string;
  severity: number;
  match_prefix: boolean;
  message_count: number;
  conversation_count: number;
  last_matched_at: string | null;
}

interface Participant {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  status: string | null;
  role?: string | null;
  banned_at?: string | null;
  left_at?: string | null;
  joined_at?: string | null;
}

interface RiskBadge {
  term: string;
  severity: number;
  category: string;
}

interface MatchInfo {
  message_id: string;
  body: string | null;
  created_at: string;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
}

interface ChatRow {
  id: string;
  kind: string;
  title: string | null;
  avatar_url: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: string | null;
  created_at: string;
  risk_max: number;
  risk_hits: number;
  member_count: number;
  message_count: number;
  media_count: number;
  media_counts: MediaCounts;
  search_hits: number;
  search_match: MatchInfo | null;
  risk_match: MatchInfo | null;
  participants: Participant[];
  risk_terms: RiskBadge[];
}

interface ChatListResponse {
  total: number;
  limit: number;
  offset: number;
  rows: ChatRow[];
  user: Participant | null;
}

interface Attachment {
  id: string;
  kind: string;
  url: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
}

interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
  sender_status: string | null;
  kind: string;
  body: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_for_all: boolean;
  deleted_by_moderator: boolean;
  reply_to_id: string | null;
  reply_to_body: string | null;
  reply_to_sender_username: string | null;
  forwarded_from: string | null;
  sent_as_agency: string | null;
  gift: Record<string, unknown> | null;
  call: Record<string, unknown> | null;
  attachments: Attachment[];
  risk_terms: RiskBadge[];
}

interface ChatConversationDetail {
  id: string;
  kind: string;
  title: string | null;
  avatar_url: string | null;
  created_at: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: string | null;
  owner_user_id: string | null;
  agency_id: string | null;
  is_platform: boolean;
  archived_at: string | null;
  message_count: number;
  media_count: number;
  media_counts: MediaCounts;
  risk_max: number;
  risk_hits: number;
  risk_terms: RiskBadge[];
}

interface ChatDetailResponse {
  conversation: ChatConversationDetail;
  participants: Participant[];
  messages: ChatMessage[];
  has_more: boolean;
  next_before: string | null;
  next_before_id: string | null;
  total_messages: number;
}

interface ChatMediaItem {
  id: string;
  kind: string;
  url: string;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  message_id: string;
  message_created_at: string;
  message_body: string | null;
  deleted: boolean;
  sender_id: string;
  sender_username: string | null;
  sender_first_name: string | null;
  sender_last_name: string | null;
  sender_avatar_url: string | null;
}

interface ChatMediaResponse {
  total: number;
  limit: number;
  offset: number;
  counts: MediaCounts;
  rows: ChatMediaItem[];
}

type ListTab = 'all' | 'image' | 'video';
type ThreadTab = 'chat' | 'images' | 'videos' | 'other';

const LIMIT = 25;
const THREAD_PAGE = 60;
const MEDIA_PAGE = 60;

const LIST_TABS: { id: ListTab; label: string }[] = [
  { id: 'all', label: 'Sohbetler' },
  { id: 'image', label: 'Resimler' },
  { id: 'video', label: 'Videolar' },
];

const THREAD_TAB_KIND: Record<Exclude<ThreadTab, 'chat'>, string> = {
  images: 'image',
  videos: 'video',
  other: 'other',
};

function parseThreadTab(value: string | null): ThreadTab {
  if (value === 'images' || value === 'videos' || value === 'other') return value;
  return 'chat';
}

/** Toplu indirme ilerlemesinin tek satırlık Türkçe karşılığı. */
function exportProgressText(progress: MediaExportProgress): string {
  if (progress.stage === 'packing') return 'Arşiv hazırlanıyor…';
  const unit = progress.stage === 'listing' ? 'Medya listesi' : 'İndirilen dosya';
  return `${unit}: ${formatNumber(progress.done)} / ${formatNumber(progress.total)}`;
}

const SEVERITY_META: Record<number, { label: string; tone: BadgeTone }> = {
  4: { label: 'Kritik', tone: 'red' },
  3: { label: 'Yüksek', tone: 'amber' },
  2: { label: 'Orta', tone: 'blue' },
  1: { label: 'Düşük', tone: 'gray' },
};

const CATEGORY_LABELS: Record<string, string> = {
  threat: 'Tehdit',
  blackmail: 'Şantaj / İfşa',
  profanity: 'Küfür',
  insult: 'Hakaret',
  sexual: 'Cinsel / Taciz',
  hate: 'Nefret',
  scam: 'Dolandırıcılık',
  off_platform: 'Platform Dışı Davet',
  other: 'Diğer',
};

const ROOM_KIND_LABELS: Record<string, string> = {
  direct: 'Birebir',
  group: 'Grup',
  agency: 'Ajans',
};

const MESSAGE_KIND_OPTIONS: { value: string; label: string }[] = [
  { value: 'text', label: 'Metin' },
  { value: 'image', label: 'Görsel' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Sesli mesaj' },
  { value: 'file', label: 'Dosya' },
  { value: 'gift', label: 'Hediye' },
  { value: 'call', label: 'Arama' },
  { value: 'location', label: 'Konum' },
  { value: 'system', label: 'Sistem' },
];

const MESSAGE_KIND_LABELS: Record<string, string> = Object.fromEntries(
  MESSAGE_KIND_OPTIONS.map((item) => [item.value, item.label]),
);

function foldTr(input: string): string {
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[âáàäãå]/g, 'a')
    .replace(/[éèëê]/g, 'e')
    .replace(/[íìïî]/g, 'i')
    .replace(/[óòôõ]/g, 'o')
    .replace(/[úùû]/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function severityMeta(value: number | null | undefined) {
  const key = Math.max(1, Math.min(4, Number(value) || 1));
  return SEVERITY_META[key];
}

function personName(p: {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
}): string {
  const full = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  return full || p.username || 'Silinmiş kullanıcı';
}

function roomTitle(row: {
  kind: string;
  title?: string | null;
  participants: Participant[];
  id: string;
}): string {
  if (row.title && row.title.trim()) return row.title.trim();
  const names = row.participants.map(personName).filter(Boolean);
  if (names.length > 0) {
    if (names.length <= 2) return names.join(' ↔ ');
    return `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3}` : ''}`;
  }
  return `Sohbet ${shortId(row.id)}`;
}

function participantInitials(p: Participant): string {
  const name = personName(p);
  return name.slice(0, 2).toLocaleUpperCase('tr-TR');
}

function senderName(m: {
  sender_first_name?: string | null;
  sender_last_name?: string | null;
  sender_username?: string | null;
}): string {
  const full = [m.sender_first_name, m.sender_last_name].filter(Boolean).join(' ').trim();
  return full || m.sender_username || 'Silinmiş kullanıcı';
}

function matchSender(m: MatchInfo): string {
  return senderName(m);
}

function messageSenderParticipant(m: ChatMessage): Participant {
  return {
    id: m.sender_id,
    username: m.sender_username,
    first_name: m.sender_first_name,
    last_name: m.sender_last_name,
    avatar_url: m.sender_avatar_url,
    status: m.sender_status,
  };
}

function callSummary(call: Record<string, unknown> | null): string {
  if (!call) return 'Arama kaydı';
  const status = String(call.status ?? '');
  const meta = callStatus(status);
  const duration = Number(call.duration_seconds ?? call.duration ?? 0);
  const seconds = Number.isFinite(duration) && duration > 0 ? ` · ${Math.round(duration)} sn` : '';
  return `Arama kaydı · ${meta.label}${seconds}`;
}

function giftSummary(gift: Record<string, unknown> | null): string {
  if (!gift) return 'Hediye';
  const name = typeof gift.name === 'string' ? gift.name : null;
  const coins = Number(gift.coins ?? gift.price_coins ?? 0);
  return `Hediye: ${name ?? 'hediye'}${Number.isFinite(coins) && coins > 0 ? ` · ${coins} coin` : ''}`;
}

function AttachmentList({ items }: { items: Attachment[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="chat-media-grid">
      {items.map((item) => {
        if (item.kind === 'image') {
          return (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer" title="Görseli yeni sekmede aç">
              <img
                className="chat-media-image"
                src={item.url}
                alt={item.file_name ?? 'görsel'}
                loading="lazy"
              />
            </a>
          );
        }
        if (item.kind === 'video') {
          return (
            <video
              key={item.id}
              className="chat-media-video"
              src={item.url}
              controls
              preload="metadata"
            />
          );
        }
        if (item.kind === 'audio') {
          return (
            <audio
              key={item.id}
              className="chat-media-audio"
              src={item.url}
              controls
              preload="metadata"
            />
          );
        }
        return (
          <a
            key={item.id}
            className="btn tiny chat-media-file"
            href={item.url}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="external" size={13} />
            {item.file_name || MESSAGE_KIND_LABELS[item.kind] || item.kind}
          </a>
        );
      })}
    </div>
  );
}

export function ChatAudit() {
  const { hasPermission } = useAuth();
  const [params, setParams] = useSearchParams();
  const conversationId = params.get('conversation');
  const selectedUserId = params.get('user');
  const riskTerm = params.get('term') ?? '';
  const initialThreadTab = parseThreadTab(params.get('view'));

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 350);
  const [kind, setKind] = useState('');
  const [messageKind, setMessageKind] = useState('');
  const [minSeverity, setMinSeverity] = useState('');
  const [hasMedia, setHasMedia] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('recent');
  const [offset, setOffset] = useState(0);
  const [listTab, setListTab] = useState<ListTab>('all');
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [riskSearch, setRiskSearch] = useState('');
  const [riskCategory, setRiskCategory] = useState('');

  useEffect(() => {
    setOffset(0);
  }, [
    debounced,
    kind,
    messageKind,
    riskTerm,
    minSeverity,
    hasMedia,
    from,
    to,
    sort,
    listTab,
    selectedUserId,
  ]);

  const risk = useAsync<RiskTermRow[]>(() => rpc<RiskTermRow[]>('admin_chat_risk_terms'), []);
  const list = useAsync<ChatListResponse>(
    () =>
      rpc<ChatListResponse>('admin_chat_conversations', {
        p_search: debounced.length >= 2 ? debounced : null,
        p_user_id: selectedUserId || null,
        p_kind: kind || null,
        p_risk_term: riskTerm || null,
        p_min_severity: minSeverity ? Number(minSeverity) : null,
        p_message_kind: messageKind || null,
        p_has_media: hasMedia ? true : null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_sort: sort,
        p_limit: LIMIT,
        p_offset: offset,
        p_media_kind: listTab === 'all' ? null : listTab,
      }),
    [
      debounced,
      selectedUserId,
      kind,
      riskTerm,
      minSeverity,
      messageKind,
      hasMedia,
      from,
      to,
      sort,
      offset,
      listTab,
    ],
  );

  const riskRows = risk.data ?? [];
  const matchedRiskRows = useMemo(
    () => riskRows.filter((item) => item.message_count > 0),
    [riskRows],
  );
  const riskSearchNorm = foldTr(riskSearch);
  const visibleRiskRows = useMemo(() => {
    return riskRows.filter((item) => {
      if (!showUnmatched && item.message_count === 0) return false;
      if (riskCategory && item.category !== riskCategory) return false;
      if (!riskSearchNorm) return true;
      const haystack = `${foldTr(item.term)} ${foldTr(CATEGORY_LABELS[item.category] ?? '')}`;
      return riskSearchNorm.split(' ').every((token) => haystack.includes(token));
    });
  }, [riskRows, showUnmatched, riskCategory, riskSearchNorm]);

  const activeRiskRow = riskTerm ? riskRows.find((item) => item.term === riskTerm) ?? null : null;
  const riskMeta = activeRiskRow ? severityMeta(activeRiskRow.severity) : null;

  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const responseUser = list.data?.user ?? null;
  const userInfo =
    responseUser && responseUser.id === selectedUserId
      ? responseUser
      : rows
          .flatMap((row) => row.participants)
          .find((item) => item.id === selectedUserId) ?? null;

  const hasFilters = Boolean(
    search.trim() ||
      kind ||
      messageKind ||
      riskTerm ||
      minSeverity ||
      hasMedia ||
      from ||
      to ||
      sort !== 'recent' ||
      listTab !== 'all',
  );

  const updateParam = (
    updater: (next: URLSearchParams) => void,
    options?: { replace?: boolean }
  ) => {
    const next = new URLSearchParams(params);
    updater(next);
    setParams(next, options);
  };

  const openConversation = (id: string, tab: ThreadTab = 'chat') => {
    updateParam((next) => {
      next.set('conversation', id);
      if (tab === 'chat') next.delete('view');
      else next.set('view', tab);
    });
  };

  const closeConversation = () => {
    updateParam((next) => {
      next.delete('conversation');
      next.delete('view');
    });
  };

  const pickRiskTerm = (term: string) => {
    const nextTerm = riskTerm === term ? '' : term;
    updateParam((next) => {
      if (nextTerm) next.set('term', nextTerm);
      else next.delete('term');
      next.delete('conversation');
      next.delete('view');
    });
    setOffset(0);
  };

  const applyUserFilter = (person: { id: string }) => {
    setSearch('');
    setKind('');
    setMessageKind('');
    setMinSeverity('');
    setHasMedia(false);
    setFrom('');
    setTo('');
    setSort('recent');
    setListTab('all');
    setOffset(0);
    const next = new URLSearchParams();
    next.set('user', person.id);
    setParams(next);
  };

  const clearUserFilter = () => {
    updateParam((next) => next.delete('user'));
    setOffset(0);
  };

  const clearFilters = () => {
    setSearch('');
    setKind('');
    setMessageKind('');
    setMinSeverity('');
    setHasMedia(false);
    setFrom('');
    setTo('');
    setSort('recent');
    setListTab('all');
    setOffset(0);
    updateParam(
      (next) => {
        next.delete('term');
      },
      { replace: true }
    );
  };

  const refresh = () => {
    list.reload();
    risk.reload();
  };

  return (
    <>
      <PageHeader
        title="Sohbet Denetimi"
        subtitle="Kullanıcıya tıklayarak tüm sohbetlerini görün; resim, video ve riskli kelimeleri salt okunur inceleyin."
        actions={
          <button className="btn small" type="button" onClick={refresh}>
            <Icon name="refresh" size={15} /> Yenile
          </button>
        }
      />

      <InfoBanner tone="warning" title="Salt okunur ve güvenli denetim">
        Bu ekrandan mesaj gönderilemez, değiştirilemez veya silinemez. Yalnızca{' '}
        <code>chats.view</code> yetkisi olan yöneticiler erişir; açılan her sohbet denetim kaydına
        yazılır.
      </InfoBanner>

      <Card
        title="Riskli Kelimeler"
        subtitle="Dereceye göre sıralıdır. Kelimeye tıklayınca o kelimeyi içeren sohbetler ve eşleşen mesaj özeti listelenir."
        actions={
          <span className="muted" style={{ fontSize: 11.5 }}>
            {formatNumber(visibleRiskRows.length)} / {formatNumber(riskRows.length)} kelime ·{' '}
            {formatNumber(matchedRiskRows.length)} eşleşen
          </span>
        }
      >
        {risk.loading && !risk.data && <Loading label="Risk kelimeleri yükleniyor…" />}
        {risk.error && <ErrorBox error={risk.error} onRetry={risk.reload} />}
        {risk.data && (
          <>
            <div className="chat-risk-tools">
              <label className="search-box chat-risk-search">
                <Icon name="search" size={15} />
                <input
                  placeholder="Risk kelimesi ara: öldür, şantaj, küfür…"
                  value={riskSearch}
                  onChange={(event) => setRiskSearch(event.target.value)}
                />
              </label>
              <select
                className="input"
                value={riskCategory}
                onChange={(event) => setRiskCategory(event.target.value)}
                aria-label="Risk kategorisi"
              >
                <option value="">Tüm kategoriler</option>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {riskSearch && (
                <button className="btn tiny" type="button" onClick={() => setRiskSearch('')}>
                  Aramayı temizle
                </button>
              )}
              <label className="check-row inline">
                <input
                  type="checkbox"
                  checked={showUnmatched}
                  onChange={(event) => setShowUnmatched(event.target.checked)}
                />
                <span>Eşleşmeyenleri de göster</span>
              </label>
            </div>

            {activeRiskRow && (
              <div className="chat-risk-active">
                <Badge tone={riskMeta?.tone}>{riskMeta?.label}</Badge>
                <strong>{activeRiskRow.term}</strong>
                <span className="muted">
                  {CATEGORY_LABELS[activeRiskRow.category] ?? activeRiskRow.category} ·{' '}
                  {formatNumber(activeRiskRow.message_count)} mesaj ·{' '}
                  {formatNumber(activeRiskRow.conversation_count)} sohbet
                </span>
                <button className="btn tiny" type="button" onClick={() => pickRiskTerm(activeRiskRow.term)}>
                  Filtreyi kaldır
                </button>
              </div>
            )}

            {visibleRiskRows.length === 0 ? (
              <div className="muted" style={{ padding: '6px 0' }}>
                Aramanıza uygun risk kelimesi yok.
              </div>
            ) : (
              <div className="chat-risk-groups">
                {[4, 3, 2, 1].map((severity) => {
                  const terms = visibleRiskRows.filter((item) => item.severity === severity);
                  if (terms.length === 0) return null;
                  const meta = severityMeta(severity);
                  return (
                    <div className="chat-risk-group" key={severity}>
                      <div className="chat-risk-group-head">
                        <Badge tone={meta.tone}>{severity} · {meta.label}</Badge>
                        <span className="muted">{formatNumber(terms.length)} kelime</span>
                      </div>
                      <div className="chat-risk-chips">
                        {terms.map((item) => (
                          <button
                            key={item.term}
                            type="button"
                            className={`chat-risk-chip sev-${severity} ${
                              riskTerm === item.term ? 'active' : ''
                            }`}
                            title={`${CATEGORY_LABELS[item.category] ?? item.category} · ${item.conversation_count} sohbet · ${item.message_count} mesaj`}
                            onClick={() => pickRiskTerm(item.term)}
                          >
                            <span>{item.term}</span>
                            <span className="chat-risk-chip-count">
                              {formatNumber(item.conversation_count)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Card>

      <Card padded={false}>
        <div className="chat-list-tabs">
          <Tabs tabs={LIST_TABS} active={listTab} onChange={setListTab} />
        </div>

        {selectedUserId && (
          <div className="chat-user-filter">
            <div className="chat-user-filter-avatar">
              {userInfo?.avatar_url ? (
                <img src={userInfo.avatar_url} alt="" loading="lazy" />
              ) : (
                <span>
                  {userInfo
                    ? participantInitials(userInfo)
                    : participantInitials({
                        id: selectedUserId,
                        username: null,
                        first_name: null,
                        last_name: null,
                        avatar_url: null,
                        status: null,
                      })}
                </span>
              )}
            </div>
            <div className="chat-user-filter-info">
              <strong>{userInfo ? personName(userInfo) : 'Kullanıcı yükleniyor…'}</strong>
              <small>
                @{userInfo?.username ?? shortId(selectedUserId)}
                {userInfo?.status && userInfo.status !== 'active'
                  ? ` · ${accountStatus(userInfo.status).label}`
                  : ''}
              </small>
            </div>
            <span className="chat-user-filter-count">
              Bu kullanıcının <strong>{formatNumber(total)}</strong> sohbeti
            </span>
            <button className="btn tiny" type="button" onClick={clearUserFilter}>
              <Icon name="close" size={12} /> Kullanıcıyı kaldır
            </button>
          </div>
        )}

        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={16} />
            <input
              placeholder="Kullanıcı adı, isim, mesaj, risk kelimesi veya sohbet ID ara…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select
            className="input"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            aria-label="Sohbet türü"
          >
            <option value="">Tüm sohbet türleri</option>
            <option value="direct">Birebir</option>
            <option value="group">Grup</option>
            <option value="agency">Ajans</option>
          </select>
          <select
            className="input"
            value={messageKind}
            onChange={(event) => setMessageKind(event.target.value)}
            aria-label="Mesaj türü"
          >
            <option value="">Tüm mesaj türleri</option>
            {MESSAGE_KIND_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={minSeverity}
            onChange={(event) => setMinSeverity(event.target.value)}
            aria-label="Risk derecesi"
          >
            <option value="">Tüm risk dereceleri</option>
            <option value="4">4 · Kritik</option>
            <option value="3">3+ · Yüksek ve üstü</option>
            <option value="2">2+ · Orta ve üstü</option>
            <option value="1">1+ · Tüm riskliler</option>
          </select>
          <select
            className="input"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Sıralama"
          >
            <option value="recent">Son mesaj (yeni önce)</option>
            <option value="oldest">Son mesaj (eski önce)</option>
            <option value="risk">Risk derecesi (yüksek önce)</option>
          </select>
          <label className="check-row inline">
            <input
              type="checkbox"
              checked={hasMedia}
              onChange={(event) => setHasMedia(event.target.checked)}
            />
            <span>Sadece medyalı</span>
          </label>
          {hasFilters && (
            <button className="btn tiny" type="button" onClick={clearFilters}>
              Filtreleri temizle
            </button>
          )}
        </div>
        <div className="chat-date-row">
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          {debounced.length === 1 && (
            <span className="muted" style={{ fontSize: 11.5 }}>
              Arama için en az 2 karakter yazın.
            </span>
          )}
        </div>

        {listTab !== 'all' && (
          <div className="chat-media-note">
            {listTab === 'image'
              ? 'Resim içeren sohbetler listeleniyor. Bir sohbete tıklayınca doğrudan Resimler sekmesi açılır.'
              : 'Video içeren sohbetler listeleniyor. Bir sohbete tıklayınca doğrudan Videolar sekmesi açılır.'}
          </div>
        )}

        {(riskTerm || debounced.length >= 2) && (
          <div className="chat-filter-chip-row">
            {riskTerm && (
              <>
                <span className="muted">Risk kelimesi:</span>
                <Badge tone={riskMeta?.tone ?? 'gray'}>{riskTerm}</Badge>
                <button className="btn tiny" type="button" onClick={() => pickRiskTerm(riskTerm)}>
                  Kaldır
                </button>
              </>
            )}
            {debounced.length >= 2 && (
              <>
                <span className="muted">Arama:</span>
                <Badge tone="blue">{debounced}</Badge>
              </>
            )}
            <span className="toolbar-spacer" />
            <span className="muted">{formatNumber(total)} sohbet bulundu</span>
          </div>
        )}

        {list.error && (
          <div className="pad">
            <ErrorBox error={list.error} onRetry={list.reload} />
          </div>
        )}
        {list.loading && !list.data && <Loading label="Sohbetler yükleniyor…" />}
        {list.data && rows.length === 0 && (
          <Empty
            title="Sohbet bulunamadı"
            hint="Arama veya filtreleri değiştirin; risk kelimesi filtresini kaldırmayı deneyin."
          />
        )}
        {rows.length > 0 && (
          <>
            <div className="chat-room-list">
              {rows.map((row) => (
                <ChatRoomRow
                  key={row.id}
                  row={row}
                  canOpenUser={hasPermission('users.view')}
                  searchTerm={debounced}
                  riskTerm={riskTerm}
                  onOpen={() =>
                    openConversation(
                      row.id,
                      listTab === 'image' ? 'images' : listTab === 'video' ? 'videos' : 'chat'
                    )
                  }
                  onOpenMedia={(tab) => openConversation(row.id, tab)}
                  onPickUser={applyUserFilter}
                  onPickTerm={pickRiskTerm}
                />
              ))}
            </div>
            <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>

      {conversationId && (
        <ChatThreadModal
          conversationId={conversationId}
          initialTab={initialThreadTab}
          onClose={closeConversation}
          canOpenUser={hasPermission('users.view')}
          onPickUser={applyUserFilter}
          onPickTerm={pickRiskTerm}
        />
      )}
    </>
  );
}

function ChatRoomRow({
  row,
  canOpenUser,
  searchTerm,
  riskTerm,
  onOpen,
  onOpenMedia,
  onPickUser,
  onPickTerm,
}: {
  row: ChatRow;
  canOpenUser: boolean;
  searchTerm: string;
  riskTerm: string;
  onOpen: () => void;
  onOpenMedia: (tab: Exclude<ThreadTab, 'chat'>) => void;
  onPickUser: (person: { id: string }) => void;
  onPickTerm: (term: string) => void;
}) {
  const title = roomTitle(row);
  const activeParticipants = row.participants.filter((p) => !p.left_at);
  const shownParticipants = activeParticipants.slice(0, 3);
  const avatar = row.avatar_url || activeParticipants.find((p) => p.avatar_url)?.avatar_url || null;
  const riskMeta = row.risk_max > 0 ? severityMeta(row.risk_max) : null;
  const counts = row.media_counts ?? EMPTY_MEDIA;
  const otherCount = (counts.audio ?? 0) + (counts.file ?? 0);
  const match =
    riskTerm && row.risk_match
      ? { label: `"${riskTerm}"`, info: row.risk_match, tone: riskMeta?.tone ?? ('gray' as BadgeTone) }
      : searchTerm.length >= 2 && row.search_match
        ? { label: 'Arama', info: row.search_match, tone: 'blue' as BadgeTone }
        : null;
  void canOpenUser;

  return (
    <div
      className={`chat-room-row ${row.risk_max > 0 ? 'has-risk' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="chat-room-avatar">
        {avatar ? (
          <img src={avatar} alt="" loading="lazy" />
        ) : (
          <span>
            {row.kind === 'direct'
              ? participantInitials(
                  row.participants[0] ?? {
                    id: '',
                    username: null,
                    first_name: null,
                    last_name: null,
                    avatar_url: null,
                    status: null,
                  }
                )
              : '#'}
          </span>
        )}
      </div>
      <div className="chat-room-main">
        <div className="chat-room-top">
          <strong>{title}</strong>
          <Badge tone={row.kind === 'direct' ? 'gray' : row.kind === 'agency' ? 'violet' : 'blue'}>
            {ROOM_KIND_LABELS[row.kind] ?? row.kind}
          </Badge>
          {riskMeta && (
            <Badge tone={riskMeta.tone}>
              {riskMeta.label} · {row.risk_hits} risk
            </Badge>
          )}
          <span className="chat-room-time" title={formatDateTime(row.last_message_at)}>
            {relativeTime(row.last_message_at)}
          </span>
        </div>

        <div className="chat-room-people">
          {shownParticipants.map((p) => (
            <button
              key={p.id}
              type="button"
              className="chat-person-tag chat-person-btn"
              title={`${personName(p)} kullanıcısının tüm sohbetlerini göster`}
              onClick={(event) => {
                event.stopPropagation();
                onPickUser(p);
              }}
            >
              <span className="chat-person-link">@{p.username ?? shortId(p.id)}</span>
              <span className="chat-person-name">{personName(p)}</span>
              {p.status && p.status !== 'active' ? (
                <Badge tone={accountStatus(p.status).tone}>{accountStatus(p.status).label}</Badge>
              ) : null}
            </button>
          ))}
          {row.member_count > shownParticipants.length && (
            <span className="muted">+{row.member_count - shownParticipants.length} kişi</span>
          )}
        </div>

        <div className="chat-room-preview">
          {row.last_message_kind && (
            <span className="chat-preview-kind">
              {MESSAGE_KIND_LABELS[row.last_message_kind] ?? row.last_message_kind}
            </span>
          )}
          <span>{row.last_message_preview?.trim() || 'Mesaj önizlemesi yok'}</span>
        </div>

        {match && (
          <div className="chat-room-match" onClick={(event) => event.stopPropagation()}>
            <Badge tone={match.tone}>{match.label}</Badge>
            <span className="chat-room-match-text">
              “{match.info.body?.trim() || '(medya veya sistem mesajı)'}”
            </span>
            <span className="muted">
              {matchSender(match.info)} · {formatDateTime(match.info.created_at)}
              {match.label === 'Arama' && row.search_hits > 1 ? ` · ${row.search_hits} eşleşme` : ''}
            </span>
          </div>
        )}

        <div className="chat-room-meta">
          <span>{formatNumber(row.message_count)} mesaj</span>
          <span>· {formatNumber(row.member_count)} katılımcı</span>
          <span>· Oluşturma {formatDateTime(row.created_at)}</span>
          <span className="chat-media-pills">
            <button
              type="button"
              className={`chat-media-pill ${counts.image > 0 ? 'has' : ''}`}
              title="Resimleri gör"
              onClick={(event) => {
                event.stopPropagation();
                onOpenMedia('images');
              }}
            >
              <Icon name="image" size={12} /> {formatNumber(counts.image)} resim
            </button>
            <button
              type="button"
              className={`chat-media-pill ${counts.video > 0 ? 'has' : ''}`}
              title="Videoları gör"
              onClick={(event) => {
                event.stopPropagation();
                onOpenMedia('videos');
              }}
            >
              <Icon name="video" size={12} /> {formatNumber(counts.video)} video
            </button>
            {otherCount > 0 && (
              <button
                type="button"
                className="chat-media-pill has"
                title="Ses kayıtları ve dosyalar"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenMedia('other');
                }}
              >
                {formatNumber(otherCount)} diğer medya
              </button>
            )}
          </span>
        </div>

        {row.risk_terms.length > 0 && (
          <div className="chat-room-risk-terms">
            {row.risk_terms.map((term) => (
              <button
                key={term.term}
                type="button"
                className={`chat-term-pill sev-${term.severity}`}
                title={`"${term.term}" kelimesini içeren sohbetlere git`}
                onClick={(event) => {
                  event.stopPropagation();
                  onPickTerm(term.term);
                }}
              >
                {term.term}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        className="btn small chat-room-open"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen();
        }}
      >
        Sohbeti aç
      </button>
    </div>
  );
}

function ChatThreadModal({
  conversationId,
  initialTab,
  onClose,
  canOpenUser,
  onPickUser,
  onPickTerm,
}: {
  conversationId: string;
  initialTab: ThreadTab;
  onClose: () => void;
  canOpenUser: boolean;
  onPickUser: (person: { id: string }) => void;
  onPickTerm: (term: string) => void;
}) {
  const [detail, setDetail] = useState<ChatDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ThreadTab>(initialTab);
  const [mediaData, setMediaData] = useState<ChatMediaResponse | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaOffset, setMediaOffset] = useState(0);
  const exportSignal = useRef({ aborted: false });
  const [mediaExport, setMediaExport] = useState<{
    running: boolean;
    label: string;
    note: string | null;
    tone: 'ok' | 'warn';
  }>({ running: false, label: '', note: null, tone: 'ok' });

  /**
   * Aktif sekmenin filtresindeki tüm medyayı tek ZIP olarak indirir. Özellik
   * yalnızca yönetici hesabında çalışır: panel kapı çerezi olmadan bu ekran
   * açılmaz, RPC de sunucuda `chats.view` yetkisi arar.
   */
  const runMediaExport = async () => {
    const signal = { aborted: false };
    exportSignal.current = signal;
    setMediaExport({ running: true, label: 'Medya listesi alınıyor…', note: null, tone: 'ok' });
    try {
      const result = await exportConversationMedia({
        conversationId,
        kind: activeTab === 'chat' ? null : THREAD_TAB_KIND[activeTab],
        signal,
        onProgress: (progress) =>
          setMediaExport({ running: true, label: exportProgressText(progress), note: null, tone: 'ok' }),
      });
      const notes = [
        `${formatNumber(result.files)} dosya indirildi (${formatBytes(result.bytes)})`,
        result.failed ? `${formatNumber(result.failed)} dosya alınamadı` : null,
        result.truncated ? `Güvenlik için ${formatNumber(MEDIA_EXPORT_LIMIT)} dosyayla sınırlı tutuldu` : null,
      ].filter(Boolean);
      setMediaExport({
        running: false,
        label: '',
        note: notes.join(' · '),
        tone: result.failed || result.truncated ? 'warn' : 'ok',
      });
    } catch (caught) {
      setMediaExport({
        running: false,
        label: '',
        note: mediaExportErrorMessage(caught),
        tone: 'warn',
      });
    }
  };

  const cancelMediaExport = () => {
    exportSignal.current.aborted = true;
    setMediaExport({ running: false, label: '', note: 'İndirme iptal edildi.', tone: 'warn' });
  };

  const loadDetail = (withSpinner = true) => {
    if (withSpinner) setLoading(true);
    setError(null);
    rpc<ChatDetailResponse>('admin_get_chat_conversation', {
      p_conversation_id: conversationId,
      p_before: null,
      p_before_id: null,
      p_limit: THREAD_PAGE,
    })
      .then((result) => setDetail(result))
      .catch((caught) => setError(friendlyError(caught)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setLoading(true);
    setError(null);
    setOlderError(null);
    setActiveTab(initialTab);
    setMediaData(null);
    setMediaError(null);
    setMediaLoading(false);
    setMediaOffset(0);
    exportSignal.current.aborted = true;
    setMediaExport({ running: false, label: '', note: null, tone: 'ok' });
    rpc<ChatDetailResponse>('admin_get_chat_conversation', {
      p_conversation_id: conversationId,
      p_before: null,
      p_before_id: null,
      p_limit: THREAD_PAGE,
    })
      .then((result) => {
        if (alive) setDetail(result);
      })
      .catch((caught) => {
        if (alive) setError(friendlyError(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [conversationId, initialTab]);

  const loadMedia = (tab: Exclude<ThreadTab, 'chat'>, offset: number, append: boolean) => {
    let alive = true;
    setMediaLoading(true);
    setMediaError(null);
    rpc<ChatMediaResponse>('admin_get_chat_conversation_media', {
      p_conversation_id: conversationId,
      p_kind: THREAD_TAB_KIND[tab],
      p_limit: MEDIA_PAGE,
      p_offset: offset,
    })
      .then((result) => {
        if (!alive) return;
        setMediaOffset(offset + result.rows.length);
        setMediaData((prev) => {
          if (!append || !prev) return result;
          return {
            ...result,
            rows: [...prev.rows, ...result.rows],
          };
        });
      })
      .catch((caught) => {
        if (alive) setMediaError(friendlyError(caught));
      })
      .finally(() => {
        if (alive) setMediaLoading(false);
      });
    return () => {
      alive = false;
    };
  };

  useEffect(() => {
    if (activeTab === 'chat') return;
    setMediaData(null);
    setMediaOffset(0);
    return loadMedia(activeTab, 0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, conversationId]);

  const loadOlder = async () => {
    if (!detail || !detail.has_more || !detail.next_before || olderLoading) return;
    setOlderLoading(true);
    setOlderError(null);
    try {
      const older = await rpc<ChatDetailResponse>('admin_get_chat_conversation', {
        p_conversation_id: conversationId,
        p_before: detail.next_before,
        p_before_id: detail.next_before_id,
        p_limit: THREAD_PAGE,
      });
      setDetail((prev) => {
        if (!prev) return older;
        return {
          ...prev,
          messages: [...older.messages, ...prev.messages],
          has_more: older.has_more,
          next_before: older.next_before,
          next_before_id: older.next_before_id,
        };
      });
    } catch (caught) {
      setOlderError(friendlyError(caught));
    } finally {
      setOlderLoading(false);
    }
  };

  const conv = detail?.conversation ?? null;
  const participants = detail?.participants ?? [];
  const messages = detail?.messages ?? [];
  const directRightId = participants.length <= 2 ? participants[0]?.id ?? null : null;
  const counts = conv?.media_counts ?? mediaData?.counts ?? EMPTY_MEDIA;
  const threadTabs: { id: ThreadTab; label: string; count?: number }[] = [
    { id: 'chat', label: 'Sohbet' },
    { id: 'images', label: 'Resimler', count: counts.image ?? 0 },
    { id: 'videos', label: 'Videolar', count: counts.video ?? 0 },
    { id: 'other', label: 'Diğer medya', count: (counts.audio ?? 0) + (counts.file ?? 0) },
  ];

  const title = conv
    ? conv.title?.trim() ||
      roomTitle({
        id: conv.id,
        kind: conv.kind,
        title: conv.title,
        participants,
      })
    : 'Sohbet Denetimi';

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="row gap" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{title}</span>
          {conv && (
            <Badge tone={conv.kind === 'direct' ? 'gray' : conv.kind === 'agency' ? 'violet' : 'blue'}>
              {ROOM_KIND_LABELS[conv.kind] ?? conv.kind}
            </Badge>
          )}
          {conv && conv.risk_max > 0 && (
            <Badge tone={severityMeta(conv.risk_max).tone}>
              {severityMeta(conv.risk_max).label} risk · {conv.risk_hits}
            </Badge>
          )}
        </span>
      }
      subtitle={
        conv
          ? `${formatNumber(detail?.total_messages ?? conv.message_count)} mesaj · ${formatNumber(conv.media_count)} medya · ${formatNumber(participants.length)} katılımcı · Son mesaj ${formatDateTime(conv.last_message_at)}`
          : 'Salt okunur sohbet görüntüleme'
      }
      footer={
        <div className="row gap end" style={{ width: '100%', alignItems: 'center' }}>
          <span className="muted" style={{ marginRight: 'auto', fontSize: 11.5 }}>
            Salt okunur denetim — mesaj gönderilemez veya değiştirilemez.
          </span>
          <button className="btn subtle" type="button" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !detail && <Loading label="Sohbet yükleniyor…" />}
      {error && <ErrorBox error={error} onRetry={() => loadDetail(true)} />}
      {detail && conv && (
        <div className="chat-audit-modal">
          <div className="chat-audit-participants">
            {participants.map((p) => {
              const st = accountStatus(p.status);
              return (
                <div key={p.id} className="chat-audit-person">
                  {p.avatar_url ? (
                    <img src={p.avatar_url} alt="" loading="lazy" />
                  ) : (
                    <span className="chat-audit-person-fallback">{participantInitials(p)}</span>
                  )}
                  <div className="chat-audit-person-info">
                    <strong>{personName(p)}</strong>
                    <small>
                      @{p.username ?? shortId(p.id)}
                      {p.status ? ` · ${st.label}` : ''}
                      {p.role && p.role !== 'member' ? ` · ${p.role}` : ''}
                      {p.banned_at ? ' · yasaklı' : ''}
                    </small>
                  </div>
                  <div className="chat-audit-person-actions">
                    <button
                      className="btn tiny"
                      type="button"
                      title={`${personName(p)} kullanıcısının tüm sohbetlerini göster`}
                      onClick={() => onPickUser(p)}
                    >
                      Sohbetleri
                    </button>
                    {canOpenUser && (
                      <Link
                        to={`/users/${p.id}`}
                        className="icon-btn"
                        title="Kullanıcı profili"
                        aria-label="Kullanıcı profili"
                      >
                        <Icon name="external" size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {conv.risk_terms.length > 0 && (
            <div className="chat-audit-risk-summary">
              <span className="muted">Riskli kelimeler:</span>
              {conv.risk_terms.map((term) => (
                <button
                  key={`${term.term}-${term.severity}`}
                  type="button"
                  className={`chat-term-pill sev-${term.severity}`}
                  title={`"${term.term}" kelimesini içeren sohbetlere git`}
                  onClick={() => onPickTerm(term.term)}
                >
                  {term.term}
                </button>
              ))}
            </div>
          )}

          <Tabs
            className="compact chat-thread-tabs"
            tabs={threadTabs}
            active={activeTab}
            onChange={setActiveTab}
          />

          {activeTab === 'chat' && (
            <>
              {detail.has_more && (
                <div className="chat-audit-older">
                  {olderError && <div className="alert error">{olderError}</div>}
                  <button
                    className="btn small"
                    type="button"
                    disabled={olderLoading}
                    onClick={() => void loadOlder()}
                  >
                    {olderLoading ? 'Eski mesajlar yükleniyor…' : 'Daha eski mesajları yükle'}
                  </button>
                </div>
              )}

              {messages.length === 0 ? (
                <Empty title="Bu sohbette mesaj yok" hint="Sohbet henüz mesaj içermiyor." />
              ) : (
                <div className="sup-thread chat-audit-thread">
                  {messages.map((message) => (
                    <AuditBubble
                      key={message.id}
                      message={message}
                      right={directRightId !== null && message.sender_id === directRightId}
                      onPickUser={onPickUser}
                      onPickTerm={onPickTerm}
                    />
                  ))}
                </div>
              )}

              {!detail.has_more && messages.length > 0 && (
                <div className="muted" style={{ textAlign: 'center', padding: '6px 0 2px', fontSize: 11.5 }}>
                  Sohbetin başına ulaşıldı.
                </div>
              )}
            </>
          )}

          {activeTab !== 'chat' && (
            <ChatMediaGallery
              tab={activeTab}
              data={mediaData}
              loading={mediaLoading}
              error={mediaError}
              onRetry={() => {
                setMediaData(null);
                setMediaOffset(0);
                loadMedia(activeTab, 0, false);
              }}
              onLoadMore={() => {
                if (!mediaLoading) loadMedia(activeTab, mediaOffset, true);
              }}
              onExport={() => void runMediaExport()}
              onCancelExport={cancelMediaExport}
              exportState={mediaExport}
              onPickUser={onPickUser}
            />
          )}
        </div>
      )}
    </Modal>
  );
}

function ChatMediaGallery({
  tab,
  data,
  loading,
  error,
  onRetry,
  onLoadMore,
  onExport,
  onCancelExport,
  exportState,
  onPickUser,
}: {
  tab: Exclude<ThreadTab, 'chat'>;
  data: ChatMediaResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onLoadMore: () => void;
  onExport: () => void;
  onCancelExport: () => void;
  exportState: { running: boolean; label: string; note: string | null; tone: 'ok' | 'warn' };
  onPickUser: (person: { id: string }) => void;
}) {
  const emptyTitle =
    tab === 'images'
      ? 'Bu sohbette resim yok'
      : tab === 'videos'
        ? 'Bu sohbette video yok'
        : 'Bu sohbette ses kaydı veya dosya yok';

  if (!data && loading) return <Loading label="Medya yükleniyor…" />;
  if (!data && error) return <ErrorBox error={error} onRetry={onRetry} />;

  return (
    <div className="chat-gallery">
      {error && data && <div className="alert error">{error}</div>}
      {!data || data.rows.length === 0 ? (
        <Empty title={emptyTitle} hint="Sohbetin diğer sekmelerinde mesajları görebilirsiniz." />
      ) : (
        <>
          <div className="chat-gallery-bar">
            <div className="chat-gallery-count muted">
              Toplam {formatNumber(data.total)} medya gösteriliyor ({formatNumber(data.rows.length)} /{' '}
              {formatNumber(data.total)}).
            </div>
            {exportState.running ? (
              <button className="btn small ghost" type="button" onClick={onCancelExport}>
                <Icon name="close" size={13} /> İndirmeyi durdur
              </button>
            ) : (
              <button
                className="btn small"
                type="button"
                title="Gösterilen filtredeki tüm görsel, video ve dosyaları tek ZIP arşivi olarak indirir"
                onClick={onExport}
              >
                <Icon name="download" size={14} /> Tüm medyayı indir
              </button>
            )}
          </div>
          {exportState.label && (
            <div className="chat-gallery-export-progress">{exportState.label}</div>
          )}
          {exportState.note && (
            <div className={`alert ${exportState.tone === 'ok' ? 'success' : 'error'}`}>
              {exportState.note}
            </div>
          )}
          <div className="chat-gallery-grid">
            {data.rows.map((item) => (
              <ChatMediaCard key={item.id} item={item} onPickUser={onPickUser} />
            ))}
          </div>
          {data.rows.length < data.total && (
            <div className="chat-gallery-more">
              <button className="btn small" type="button" disabled={loading} onClick={onLoadMore}>
                {loading ? 'Yükleniyor…' : 'Daha fazla medya yükle'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ChatMediaCard({
  item,
  onPickUser,
}: {
  item: ChatMediaItem;
  onPickUser: (person: { id: string }) => void;
}) {
  const label = senderName(item);
  const caption = !item.deleted && item.message_body ? item.message_body.trim() : '';

  return (
    <div className="chat-gallery-card">
      <div className="chat-gallery-media">
        {item.kind === 'image' && (
          <a href={item.url} target="_blank" rel="noreferrer" title="Görseli büyük aç">
            <img src={item.url} alt={item.file_name ?? 'görsel'} loading="lazy" />
          </a>
        )}
        {item.kind === 'video' && (
          <video className="chat-gallery-video" src={item.url} controls preload="metadata" />
        )}
        {item.kind === 'audio' && (
          <audio className="chat-gallery-audio" src={item.url} controls preload="metadata" />
        )}
        {item.kind !== 'image' && item.kind !== 'video' && item.kind !== 'audio' && (
          <a
            className="btn small chat-gallery-file"
            href={item.url}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="external" size={14} /> {item.file_name || 'Dosyayı aç'}
          </a>
        )}
      </div>
      <div className="chat-gallery-meta">
        <button
          type="button"
          className="chat-gallery-sender"
          title={`${label} kullanıcısının tüm sohbetlerini göster`}
          onClick={() =>
            onPickUser({
              id: item.sender_id,
            })
          }
        >
          {label}
        </button>
        <span>{formatDateTime(item.message_created_at)}</span>
      </div>
      {caption && <div className="chat-gallery-caption">{caption}</div>}
      {item.deleted && <span className="muted chat-gallery-deleted">Mesaj sonradan silinmiş</span>}
    </div>
  );
}

function AuditBubble({
  message,
  right,
  onPickUser,
  onPickTerm,
}: {
  message: ChatMessage;
  right: boolean;
  onPickUser: (person: { id: string }) => void;
  onPickTerm: (term: string) => void;
}) {
  const riskTerms = message.risk_terms ?? [];
  const maxSeverity = riskTerms.reduce((max, item) => Math.max(max, item.severity), 0);
  const riskMeta = maxSeverity > 0 ? severityMeta(maxSeverity) : null;
  const media = message.attachments ?? [];
  const senderLabel = senderName(message);
  const senderUsername = message.sender_username;

  let content: ReactNode;
  if (message.deleted_for_all || message.deleted_at) {
    content = <span className="muted">silinmiş mesaj</span>;
  } else if (message.kind === 'call' && message.call) {
    content = <span>{callSummary(message.call)}</span>;
  } else if (message.kind === 'gift' && message.gift) {
    content = <span>{giftSummary(message.gift)}</span>;
  } else if (message.body) {
    content = <span className="chat-audit-body-text">{message.body}</span>;
  } else if (message.kind === 'system') {
    content = <span className="muted">{message.body || 'Sistem mesajı'}</span>;
  } else {
    content = (
      <span className="muted">
        [{MESSAGE_KIND_LABELS[message.kind] ?? message.kind}]
      </span>
    );
  }

  return (
    <div
      className={`sup-bubble-row chat-audit-row ${right ? 'mine' : 'peer'} ${
        maxSeverity > 0 ? `risk-${maxSeverity}` : ''
      }`}
    >
      <div className="sup-bubble-wrap chat-audit-bubble-wrap">
        {message.reply_to_body && (
          <div className="sup-reply-ref">
            {message.reply_to_sender_username ? `@${message.reply_to_sender_username}: ` : ''}
            {message.reply_to_body}
          </div>
        )}
        <div className="chat-audit-sender">
          {message.sender_avatar_url ? (
            <img src={message.sender_avatar_url} alt="" loading="lazy" />
          ) : (
            <span className="chat-audit-sender-fallback">{senderLabel.slice(0, 1).toUpperCase()}</span>
          )}
          <button
            type="button"
            className="chat-link-btn"
            title={`${senderLabel} kullanıcısının tüm sohbetlerini göster`}
            onClick={() => onPickUser(messageSenderParticipant(message))}
          >
            <strong>{senderLabel}</strong>
          </button>
          {senderUsername && <span className="muted">@{senderUsername}</span>}
          {message.sender_status && message.sender_status !== 'active' && (
            <Badge tone={accountStatus(message.sender_status).tone}>
              {accountStatus(message.sender_status).label}
            </Badge>
          )}
          {message.forwarded_from && <Badge tone="gray">iletildi</Badge>}
        </div>
        <div
          className={`sup-bubble ${right ? 'mine' : 'peer'} ${
            riskMeta ? `chat-risk-bubble sev-${maxSeverity}` : ''
          }`}
        >
          {content}
          {message.body && message.kind !== 'text' && !message.deleted_for_all && !message.deleted_at && (
            <div className="chat-audit-caption">{message.body}</div>
          )}
          <AttachmentList items={media} />
        </div>
        {riskTerms.length > 0 && (
          <div className="chat-audit-msg-risk">
            {riskTerms.map((term) => (
              <button
                key={term.term}
                type="button"
                className={`chat-term-pill sev-${term.severity}`}
                title={`"${term.term}" kelimesini içeren sohbetlere git`}
                onClick={() => onPickTerm(term.term)}
              >
                {term.term} · {severityMeta(term.severity).label}
              </button>
            ))}
          </div>
        )}
        <div className="sup-bubble-meta">
          <span>{formatDateTime(message.created_at)}</span>
          {message.edited_at && <span>· düzenlendi {formatDateTime(message.edited_at)}</span>}
          {message.deleted_by_moderator && <Badge tone="amber">moderatör kaldırdı</Badge>}
          {message.sent_as_agency && <Badge tone="violet">ajans adına</Badge>}
        </div>
      </div>
    </div>
  );
}
