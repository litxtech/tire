import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import { DeletedAvatar } from '../components/DeletedAccount';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Stat,
  type BadgeTone,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  relativeTime,
  shortId,
} from '../lib/format';
import {
  accountStatus,
  ageStatus,
  countryLabel,
  kycStatus,
  languageLabel,
  paymentProviderLabel,
  paymentStatus,
  roleLabel,
} from '../lib/labels';

interface SelfDeletedRow {
  id: string;
  user_id: string;
  email: string | null;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language: string | null;
  provider: string | null;
  registered_at: string | null;
  last_sign_in_at: string | null;
  last_active_at: string | null;
  deleted_at: string;
  identity_erased: boolean;
  /** 20270230300000_deleted_user_identity_lookup.sql ile sunucudan gelir. */
  avatar_archive_status?: string | null;
  has_archived_avatar?: boolean;
  sessions_count: number;
  page_views_count: number;
  actions_count: number;
  messages_sent: number;
  calls_started: number;
  gifts_sent: number;
  posts_count: number;
  payments_count: number;
  phase: string | null;
  purge_at: string | null;
  financial_erased_at: string | null;
  personal_erased_at: string | null;
}

interface ListResult {
  total: number;
  stats: {
    total: number;
    last_7d: number;
    last_30d: number;
    pending_financial: number;
  };
  rows: SelfDeletedRow[];
}

interface PageVisit {
  page: string;
  views: number;
  duration_ms: number;
  last_at: string | null;
}

interface ActionCount {
  name: string;
  count: number;
  last_at: string | null;
}

interface RecentEvent {
  type: 'page_view' | 'page_leave' | 'action';
  name: string;
  page: string | null;
  duration_ms: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface RecentSession {
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  entry_page: string | null;
  current_page: string | null;
  platform: string | null;
  os_name: string | null;
  device_model: string | null;
  app_version: string | null;
  country: string | null;
  city: string | null;
}

interface DeviceClient {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  country: string | null;
  city: string | null;
  sessions: number;
  last_seen_at: string | null;
}

interface PushDevice {
  platform: string | null;
  environment: string | null;
  disabled: boolean | null;
  created_at: string | null;
  last_seen_at: string | null;
}

interface ProfileViewItem {
  viewed_id: string;
  username: string | null;
  display_name: string | null;
  days: number;
  last_viewed_at: string | null;
}

interface FeedViewItem {
  post_id: string;
  author_username: string | null;
  caption: string | null;
  viewed_at: string | null;
}

interface RecentPayment {
  created_at: string | null;
  paid_at: string | null;
  amount_minor: number | null;
  currency: string | null;
  total_coins: number | null;
  status: string | null;
  provider: string | null;
  platform: string | null;
  payment_method: string | null;
}

interface CoinWallet {
  purchased_coins?: number | null;
  bonus_coins?: number | null;
  spent_coins?: number | null;
  total_coins?: number | null;
}

interface EarningsWallet {
  currency?: string | null;
  pending_minor?: number | null;
  available_minor?: number | null;
  withdrawn_minor?: number | null;
  in_transaction_minor?: number | null;
  receivable_minor?: number | null;
}

interface WhatTheyDid {
  messages_sent?: number;
  conversations_count?: number;
  calls?: {
    started?: number;
    received?: number;
    ended?: number;
    total_seconds?: number;
    charged_coins?: number;
    last_call_at?: string | null;
  };
  gifts?: {
    sent_count?: number;
    sent_coins?: number;
    received_count?: number;
    received_coins?: number;
    last_sent_at?: string | null;
  };
  posts?: {
    count?: number;
    comments?: number;
    likes_given?: number;
    recent?: {
      id?: string;
      caption?: string | null;
      status?: string | null;
      created_at?: string | null;
    }[];
  };
  friends_count?: number;
  private_photos?: {
    listed?: number;
    purchased?: number;
    purchase_coins?: number;
    sales?: number;
  };
  tasks?: {
    submissions?: number;
    awarded_coins?: number;
    rewards_count?: number;
    reward_coins?: number;
  };
  invites?: { sent?: number; completed?: number };
  support_tickets?: number;
  reports_made?: number;
  reports_against?: number;
  blocks?: number;
  screenshot_attempts?: number;
  coin_wallet?: CoinWallet | null;
  earnings_wallet?: EarningsWallet | null;
  payout_methods?: number;
  payments?: {
    count?: number;
    paid?: number;
    refunded?: number;
    total_amount_minor?: number;
    last_paid_at?: string | null;
    recent?: RecentPayment[];
  };
  avatar_frames?: number;
  weekly_wealth_entries?: number;
  auth_sessions?: number;
}

interface SnapshotAccount {
  identity_erased?: boolean;
  user_id?: string;
  public_id?: string | null;
  email?: string | null;
  phone?: string | null;
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  gender?: string | null;
  country_code?: string | null;
  birth_date?: string | null;
  age?: number | null;
  language?: string | null;
  role?: string | null;
  status?: string | null;
  price_per_minute?: number | null;
  discoverable?: boolean | null;
  profile_theme?: string | null;
  identity_verified?: boolean | null;
  identity_gender?: string | null;
  discover_preference?: string | null;
  registered_at?: string | null;
  profile_created_at?: string | null;
  last_sign_in_at?: string | null;
  last_active_at?: string | null;
  auth_deleted_at?: string | null;
  providers?: string[] | null;
  email_confirmed_at?: string | null;
}

interface SelfDeletedSnapshot {
  version?: number;
  captured_at?: string;
  identity_erased?: boolean;
  account?: SnapshotAccount;
  location?: {
    label?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    share_location?: boolean | null;
  };
  preferences?: {
    show_last_seen?: boolean | null;
    show_read_receipts?: boolean | null;
    onboarding_completed?: boolean | null;
    rich_badge_expires_at?: string | null;
    equipped_frame_id?: string | null;
  };
  verification?: {
    kyc?: {
      status?: string | null;
      provider?: string | null;
      submitted_at?: string | null;
      reviewed_at?: string | null;
      decision_reason?: string | null;
    } | null;
    age_verification?: {
      status?: string | null;
      reviewed_at?: string | null;
    } | null;
  };
  devices?: {
    push_devices?: PushDevice[];
    push_count?: number;
    device_count?: number;
    clients?: DeviceClient[];
  };
  activity?: {
    sessions_count?: number;
    sessions_total_seconds?: number;
    first_session_at?: string | null;
    last_session_at?: string | null;
    page_views_count?: number;
    page_time_ms?: number;
    actions_count?: number;
    active_days?: number;
    first_active_day?: string | null;
    last_active_day?: string | null;
    last_presence_at?: string | null;
    last_active_at?: string | null;
    last_country?: string | null;
    last_city?: string | null;
    last_platform?: string | null;
    last_os?: string | null;
    last_device_model?: string | null;
    last_app_version?: string | null;
  };
  pages?: PageVisit[];
  actions?: ActionCount[];
  recent_events?: RecentEvent[];
  recent_sessions?: RecentSession[];
  profile_views?: {
    distinct_viewed?: number;
    total_days?: number;
    items?: ProfileViewItem[];
  };
  feed_views?: {
    posts_viewed?: number;
    items?: FeedViewItem[];
  };
  what_they_did?: WhatTheyDid;
}

interface DeletionInfo {
  actor: string;
  phase: string;
  reason: string | null;
  requested_at: string | null;
  personal_erased_at: string | null;
  purge_at: string | null;
  financial_erased_at: string | null;
  personal_summary: Record<string, unknown>;
  financial_summary: Record<string, unknown>;
}

interface SelfDeletedDetail extends SelfDeletedRow {
  snapshot: SelfDeletedSnapshot;
  deletion: DeletionInfo;
}

const LIMIT = 25;

const ACTION_LABELS: Record<string, string> = {
  post_created: 'Gönderi paylaştı',
  message_sent: 'Mesaj gönderdi',
  call_started: 'Arama başlattı',
  gift_sent: 'Hediye gönderdi',
  purchase_completed: 'Coin satın aldı',
};

const META_LABELS: Record<string, string> = {
  kind: 'Tür',
  mediaCount: 'Medya',
  hasCaption: 'Açıklama',
  attachments: 'Ek',
  surface: 'Yer',
  quantity: 'Adet',
  coins: 'Coin',
  packageCode: 'Paket',
  referrer: 'Geldiği yer',
  query: 'Giriş linki parametresi',
};

const PAGE_LABELS: Record<string, string> = {
  '/': 'Ana Sayfa',
  '/messages': 'Mesajlar',
  '/profile': 'Profilim',
  '/chat/[id]': 'Sohbet',
  '/u/[id]': 'Kullanıcı Profili',
  '/call/[id]': 'Görüntülü Arama',
  '/calls': 'Aramalar',
  '/friends': 'Arkadaşlar',
  '/post/[id]': 'Gönderi',
  '/feed/new': 'Gönderi Oluştur',
  '/feed/upload': 'Medya Yükleme',
  '/wallet': 'Cüzdan',
  '/vip': 'VIP',
  '/vip/manage': 'VIP Yönetimi',
  '/vip/theme': 'VIP Tema',
  '/tasks': 'Görevler',
  '/task/[id]': 'Görev Detayı',
  '/wealth': 'Haftalık Zenginler',
  '/star': 'SIGO STAR',
  '/invite': 'Davet',
  '/private-photos': 'Özel Fotoğraflar',
  '/notifications': 'Bildirimler',
  '/settings': 'Ayarlar',
  '/settings/delete-account': 'Hesabımı Sil',
  '/settings/appearance': 'Görünüm Ayarları',
  '/settings/language': 'Dil Ayarları',
  '/settings/localization': 'Yerelleştirme Ayarları',
  '/settings/sessions': 'Oturumlar',
  '/settings/auto-message': 'Otomatik Mesaj',
  '/notification-settings': 'Bildirim Ayarları',
  '/profile/edit': 'Profili Düzenle',
  '/profile/verification': 'Kimlik Doğrulama',
  '/help': 'Yardım',
  '/legal/privacy': 'Gizlilik Politikası',
  '/legal/terms': 'Kullanım Koşulları',
  '/legal/child-safety': 'Çocuk Güvenliği',
  '/agency': 'Ajans Paneli',
  '/admin': 'Yönetim Paneli',
};

const PERSONAL_SUMMARY_LABELS: Record<string, string> = {
  feed_posts_deleted: 'Silinen gönderi',
  feed_comments_deleted: 'Silinen yorum',
  notifications_deleted: 'Silinen bildirim',
  friends_removed: 'Kaldırılan arkadaşlık',
  messages_kept: 'Korunan mesaj',
  private_photos_processed: 'İşlenen özel fotoğraf',
  screenshot_attempts_deleted: 'Silinen ekran görüntüsü denemesi',
};

const FINANCIAL_SUMMARY_LABELS: Record<string, string> = {
  coin_ledger_deleted: 'Silinen coin defter satırı',
  coin_ledger_retained: 'Korunan coin defter satırı',
  task_rewards_deleted: 'Silinen görev ödülü',
  call_charges_deleted: 'Silinen arama ücreti',
  payments_deleted: 'Silinen ödeme kaydı',
  coins_forfeited: 'Sıfırlanan coin bakiyesi',
  earnings_retained_for_withdrawal: 'Bekleyen çekim nedeniyle korunan kazanç',
};

const PHASE_INFO: Record<string, { label: string; tone: BadgeTone }> = {
  personal_erased: { label: 'Kişisel veriler silindi', tone: 'amber' },
  erased: { label: 'Tamamen silindi', tone: 'gray' },
  cancelled: { label: 'Mali silme iptal edildi', tone: 'slate' },
};

function phaseInfo(phase: string | null | undefined) {
  if (!phase) return { label: '—', tone: 'gray' as BadgeTone };
  return PHASE_INFO[phase] ?? { label: phase, tone: 'gray' as BadgeTone };
}

function pageLabel(name: string | null | undefined): string | null {
  if (!name) return null;
  const clean = name.split('?')[0];
  if (PAGE_LABELS[clean]) return PAGE_LABELS[clean];
  if (clean.startsWith('/legal/')) return 'Yasal Metin';
  if (clean.startsWith('/help/')) return 'Yardım Makalesi';
  if (clean.startsWith('/invite/')) return 'Davet Bağlantısı';
  if (clean.startsWith('/earnings/withdrawal')) return 'Para Çekme Talebi';
  if (clean.startsWith('/earnings')) return 'Kazançlar';
  if (clean.startsWith('/private-photos')) return 'Özel Fotoğraflar';
  if (clean.startsWith('/chat')) return 'Sohbet';
  if (clean.startsWith('/u/')) return 'Kullanıcı Profili';
  if (clean.startsWith('/post')) return 'Gönderi';
  if (clean.startsWith('/call')) return 'Görüntülü Arama';
  if (clean.startsWith('/agency')) return 'Ajans Paneli';
  if (clean.startsWith('/admin')) return 'Yönetim Paneli';
  if (clean.startsWith('/auth')) return 'Giriş / Kayıt';
  if (clean.startsWith('/notification')) return 'Bildirimler';
  return null;
}

function eventTitle(event: RecentEvent): string {
  if (event.type === 'page_view') return 'Sayfa açıldı';
  if (event.type === 'page_leave') return 'Sayfadan ayrıldı';
  return ACTION_LABELS[event.name] ?? `Aksiyon: ${event.name}`;
}

function metaLine(metadata: Record<string, unknown> | null): string {
  if (!metadata) return '';
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${META_LABELS[key] ?? key}: ${String(value)}`)
    .join(' · ');
}

function formatDurationShort(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '—';
  const seconds = Math.max(0, Math.round(Number(ms) / 1000));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (minutes < 60) return rem ? `${minutes} dk ${rem} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours} sa ${restMinutes} dk` : `${hours} sa`;
}

function displayNameOf(row: {
  display_name?: string | null;
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  user_id?: string;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return (
    row.display_name ||
    full ||
    (row.username ? `@${row.username}` : '') ||
    row.email ||
    `Kullanıcı ${shortId(row.user_id)}`
  );
}

function deviceText(client: DeviceClient): string {
  if (client.os_name || client.browser) {
    return [
      [client.os_name, client.os_version].filter(Boolean).join(' '),
      client.browser,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return (
    [
      client.device_model,
      [client.os_name, client.os_version].filter(Boolean).join(' '),
      client.app_version ? `v${client.app_version}` : null,
    ]
      .filter(Boolean)
      .join(' · ') || '—'
  );
}

function locationOf(country: string | null | undefined, city: string | null | undefined): string {
  return [country, city].filter(Boolean).join(' · ') || '—';
}

function summaryValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (typeof value === 'number') return formatNumber(value);
  return String(value);
}

function summaryRows(
  summary: Record<string, unknown> | null | undefined,
  labels: Record<string, string>,
): [string, string][] {
  if (!summary) return [];
  return Object.entries(summary)
    .filter(([key]) => key !== 'actor')
    .map(([key, value]) => [labels[key] ?? key, summaryValue(value)]);
}

export function SelfDeletedUsers() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  const [offset, setOffset] = useState(0);
  /**
   * Derin bağlantı: kullanıcı sayfasındaki "tam silme kaydı" bağlantısı
   * `?u=<kullanıcı id>` ile açar; liste kendi `?id=<kayıt id>` değerini taşır.
   */
  const [selected, setSelected] = useState<{ id: string | null; userId: string | null } | null>(
    () => {
      const id = params.get('id');
      if (id) return { id, userId: null };
      const userId = params.get('u');
      if (userId) return { id: null, userId };
      return null;
    },
  );

  function openRecord(next: { id: string | null; userId: string | null } | null) {
    setSelected(next);
    setParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.delete('id');
        nextParams.delete('u');
        if (next?.id) nextParams.set('id', next.id);
        if (next?.userId) nextParams.set('u', next.userId);
        return nextParams;
      },
      { replace: true },
    );
  }
  const debounced = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<ListResult>(
    () =>
      rpc('admin_list_self_deleted_users', {
        p_search: debounced.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, offset],
  );

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const stats = data?.stats;

  return (
    <>
      <PageHeader
        title="Hesabını Kendi Silenler"
        subtitle="Uygulama içinden hesabını kendi silen kullanıcıların silme anındaki kimlik, kayıt, gezinme, işlem ve silme bilgileri."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
        }
      />

      <InfoBanner tone="info">
        Kullanıcı hesabını kendisi sildiğinde kişisel verileri silinmeden hemen önce kimlik, kayıt
        tarihi, cihazlar, gezindiği ekranlar, baktığı profiller/gönderiler ve yaptığı işlemler buraya
        özetlenir. Kayıtlar yalnızca <strong>self_deleted.view</strong> iznine sahip yöneticilere
        görünür ve salt okunurdur.
      </InfoBanner>

      {stats && (
        <div className="stats-grid">
          <Stat label="Toplam kayıt" value={formatNumber(stats.total)} hint="Kendi hesabını silenler" />
          <Stat label="Son 7 gün" value={formatNumber(stats.last_7d)} hint="Silme zamanına göre" />
          <Stat label="Son 30 gün" value={formatNumber(stats.last_30d)} hint="Silme zamanına göre" />
          <Stat
            label="Mali temizlik bekleyen"
            value={formatNumber(stats.pending_financial)}
            hint="30 günlük itiraz süresi dolunca finansal kayıtlar silinir"
            tone={stats.pending_financial > 0 ? 'warning' : 'default'}
          />
        </div>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder="E-posta, kullanıcı adı, ad veya kullanıcı ID ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <span className="muted small">{total} kayıt</span>
        </div>

        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading label="Kayıtlar yükleniyor…" />}

        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Kayıt</th>
                    <th>Son aktiflik</th>
                    <th>Silinme</th>
                    <th>Etkinlik özeti</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const phase = phaseInfo(row.phase);
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="row gap" style={{ alignItems: 'center' }}>
                            <DeletedAvatar
                              size="small"
                              userId={row.user_id}
                              avatarUrl={row.avatar_url}
                              name={row.display_name || row.username || row.user_id}
                              deleted={false}
                            />
                            <div>
                              <strong>{displayNameOf(row)}</strong>
                              <small className="block muted">
                                {row.email ?? 'e-posta yok'}
                                {row.username ? ` · @${row.username}` : ''}
                              </small>
                              <small className="block muted mono">{shortId(row.user_id)}</small>
                            </div>
                          </div>
                          {row.identity_erased && (
                            <Badge tone="slate">Kimlik silinmiş</Badge>
                          )}
                          {row.has_archived_avatar && (
                            <Badge tone="violet">Fotoğraf arşivde</Badge>
                          )}
                          <small className="block">
                            <Link
                              className="muted"
                              to={`/users/${row.user_id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              kullanıcı sayfası
                            </Link>
                          </small>
                        </td>
                        <td>
                          {formatDateTime(row.registered_at)}
                          <small className="block muted">{relativeTime(row.registered_at)}</small>
                        </td>
                        <td>
                          {formatDateTime(row.last_active_at)}
                          <small className="block muted">{relativeTime(row.last_active_at)}</small>
                        </td>
                        <td>
                          {formatDateTime(row.deleted_at)}
                          <small className="block muted">{relativeTime(row.deleted_at)}</small>
                          <Badge tone={phase.tone}>{phase.label}</Badge>
                        </td>
                        <td>
                          <small className="block">
                            {formatNumber(row.sessions_count)} oturum ·{' '}
                            {formatNumber(row.page_views_count)} ekran ·{' '}
                            {formatNumber(row.actions_count)} aksiyon
                          </small>
                          <small className="block muted">
                            {formatNumber(row.messages_sent)} mesaj · {formatNumber(row.calls_started)}{' '}
                            arama · {formatNumber(row.gifts_sent)} hediye ·{' '}
                            {formatNumber(row.posts_count)} gönderi ·{' '}
                            {formatNumber(row.payments_count)} satın alma
                          </small>
                        </td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => openRecord({ id: row.id, userId: null })}>
                            Detay
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <Empty
                title="Kayıt bulunamadı"
                hint={
                  debounced
                    ? 'Arama ölçütüne uyan silme kaydı yok.'
                    : 'Kendi hesabını silen kullanıcı olduğunda burada listelenir.'
                }
              />
            ) : (
              <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && (
        <SelfDeletedDetailModal
          recordId={selected.id}
          userId={selected.userId}
          onClose={() => openRecord(null)}
        />
      )}
    </>
  );
}

function SelfDeletedDetailModal({
  recordId,
  userId,
  onClose,
}: {
  recordId: string | null;
  userId: string | null;
  onClose: () => void;
}) {
  const { data, loading, error, reload } = useAsync<SelfDeletedDetail>(
    () =>
      rpc('admin_get_self_deleted_user', recordId ? { p_id: recordId } : { p_user_id: userId }),
    [recordId, userId],
  );

  return (
    <Modal
      open
      wide
      title={data ? displayNameOf(data) : 'Silme kaydı'}
      subtitle={
        data
          ? `${data.email ?? 'e-posta yok'}${data.username ? ` · @${data.username}` : ''} · Silinme: ${formatDateTime(data.deleted_at)}`
          : 'Hesabını kendi silen kullanıcı'
      }
      onClose={onClose}
      footer={
        <div className="row gap end">
          {data && (
            <Link className="btn subtle" to={`/users/${data.user_id}`} target="_blank" rel="noopener noreferrer">
              Kullanıcı sayfası
            </Link>
          )}
          <button className="btn subtle" onClick={reload}>
            Yenile
          </button>
          <button className="btn primary" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading label="Silme kaydı yükleniyor…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && <SelfDeletedDetailBody detail={data} />}
    </Modal>
  );
}

function SelfDeletedDetailBody({ detail }: { detail: SelfDeletedDetail }) {
  const snap = detail.snapshot ?? {};
  const acc = snap.account ?? {};
  const verification = snap.verification ?? {};
  const act = snap.activity ?? {};
  const devices = snap.devices ?? {};
  const w = snap.what_they_did ?? {};
  const del = detail.deletion;
  const phase = phaseInfo(del?.phase);
  const pages = snap.pages ?? [];
  const actions = snap.actions ?? [];
  const events = [...(snap.recent_events ?? [])].reverse();
  const profileViews = snap.profile_views ?? {};
  const profileItems = profileViews.items ?? [];
  const feedViews = snap.feed_views ?? {};
  const feedItems = feedViews.items ?? [];
  const clients = devices.clients ?? [];
  const sessions = snap.recent_sessions ?? [];
  const payments = w.payments ?? {};
  const recentPayments = payments.recent ?? [];
  const coinWallet = w.coin_wallet ?? null;
  const earnWallet = w.earnings_wallet ?? null;
  const earnCurrency = earnWallet?.currency || 'USD';
  const paymentCurrency = recentPayments[0]?.currency || 'USD';
  const kycMeta = kycStatus(verification.kyc?.status);
  const ageMeta = ageStatus(verification.age_verification?.status);

  const accountRows: [ReactNode, ReactNode][] = [
    ['Kullanıcı ID', <CopyText value={detail.user_id} />],
    ['E-posta', detail.email || '—'],
    ['Kullanıcı adı', detail.username ? `@${detail.username}` : '—'],
    ['Ad soyad', [detail.first_name, detail.last_name].filter(Boolean).join(' ') || '—'],
    ['Görünen ad', detail.display_name || '—'],
    [
      'Kayıt',
      detail.registered_at
        ? `${formatDateTime(detail.registered_at)} (${relativeTime(detail.registered_at)})`
        : '—',
    ],
    [
      'Son giriş',
      detail.last_sign_in_at ? formatDateTime(detail.last_sign_in_at) : '—',
    ],
    [
      'Son aktiflik',
      detail.last_active_at
        ? `${formatDateTime(detail.last_active_at)} (${relativeTime(detail.last_active_at)})`
        : '—',
    ],
    [
      'Doğum tarihi',
      acc.birth_date
        ? `${acc.birth_date}${acc.age !== null && acc.age !== undefined ? ` · ${acc.age} yaş` : ''}`
        : '—',
    ],
    ['Cinsiyet', acc.gender || '—'],
    ['Ülke', acc.country_code ? `${countryLabel(acc.country_code)} (${acc.country_code})` : '—'],
    ['Dil', acc.language ? languageLabel(acc.language) : '—'],
    [
      'Rol / durum',
      `${roleLabel(acc.role)} · ${accountStatus(acc.status).label}`,
    ],
    [
      'Giriş yöntemi',
      (acc.providers ?? []).length
        ? (acc.providers ?? []).join(', ')
        : detail.provider || '—',
    ],
    [
      'E-posta doğrulaması',
      acc.email_confirmed_at ? formatDateTime(acc.email_confirmed_at) : '—',
    ],
    ['Telefon', acc.phone || '—'],
    [
      'KYC',
      verification.kyc?.status ? (
        <Badge tone={kycMeta.tone}>{kycMeta.label}</Badge>
      ) : (
        '—'
      ),
    ],
    [
      'Yaş doğrulama',
      verification.age_verification?.status ? (
        <Badge tone={ageMeta.tone}>{ageMeta.label}</Badge>
      ) : (
        '—'
      ),
    ],
    [
      'Kimlik doğrulaması',
      acc.identity_verified === true
        ? 'Doğrulandı'
        : acc.identity_verified === false
          ? 'Doğrulanmadı'
          : '—',
    ],
    ['Konum etiketi', snap.location?.label || '—'],
    [
      'Public ID',
      acc.public_id ? <span className="mono">{acc.public_id}</span> : '—',
    ],
    [
      'Dakika fiyatı',
      acc.price_per_minute !== null && acc.price_per_minute !== undefined
        ? formatNumber(acc.price_per_minute)
        : '—',
    ],
    [
      'Keşfedilebilir',
      acc.discoverable === true ? 'Evet' : acc.discoverable === false ? 'Hayır' : '—',
    ],
  ];
  if (acc.bio) accountRows.push(['Bio', acc.bio]);

  const personalSummary = summaryRows(del?.personal_summary, PERSONAL_SUMMARY_LABELS);
  const financialSummary = summaryRows(del?.financial_summary, FINANCIAL_SUMMARY_LABELS);

  return (
    <div className="stack">
      {snap.identity_erased && (
        <InfoBanner tone="warning" title="Kimlik bilgileri silinmiş">
          Bu hesap, bu ekran eklenmeden önce silinmişti. E-posta ve ad yalnızca silme e-postası
          kuyruğunda kaldıysa görünür; diğer kimlik alanları silme anında anonimleştirilmiştir.
          Kayıt tarihi ve kalan etkinlik verileri gösteriliyor.
        </InfoBanner>
      )}

      <Card title="Hesap bilgileri" padded>
        <div className="profile-head">
          <DeletedAvatar
            userId={detail.user_id}
            avatarUrl={detail.avatar_url ?? acc.avatar_url}
            name={detail.display_name || detail.username || detail.user_id}
            deleted
          />
          <div>
            <strong>{displayNameOf(detail)}</strong>
            <p className="muted" style={{ margin: 0 }}>
              {detail.email ?? 'e-posta yok'}
              {detail.username ? ` · @${detail.username}` : ''}
              {` · Kayıt: ${detail.registered_at ? formatDateTime(detail.registered_at) : '—'}`}
            </p>
            {!detail.has_archived_avatar && (
              <p className="muted small" style={{ margin: 0 }}>
                Profil fotoğrafı veritabanı yedeğinde yok; yukarıdaki adres silme
                anındaki bağlantıdır ve R2 temizliği geçtiyse görüntülenemez.
              </p>
            )}
          </div>
        </div>
        <KeyValue rows={accountRows} />
      </Card>

      <Card title="Silme bilgisi" padded>
        <KeyValue
          rows={[
            ['Silme türü', del?.actor === 'admin' ? 'Yönetici sildi' : 'Kullanıcı kendi sildi'],
            ['Durum', <Badge tone={phase.tone}>{phase.label}</Badge>],
            [
              'Talep / silme zamanı',
              `${formatDateTime(del?.requested_at ?? detail.deleted_at)} (${relativeTime(del?.requested_at ?? detail.deleted_at)})`,
            ],
            [
              'Kişisel verilerin silinmesi',
              formatDateTime(del?.personal_erased_at ?? detail.deleted_at),
            ],
            [
              'Mali kayıt temizliği',
              del?.financial_erased_at
                ? formatDateTime(del.financial_erased_at)
                : del?.purge_at
                  ? `Planlandı: ${formatDateTime(del.purge_at)} (${relativeTime(del.purge_at)})`
                  : '—',
            ],
            ['Gerekçe', del?.reason || '—'],
          ]}
        />
        {personalSummary.length > 0 && (
          <div className="stack">
            <h3>Kişisel silme özeti</h3>
            <KeyValue rows={personalSummary} />
          </div>
        )}
        {financialSummary.length > 0 && (
          <div className="stack">
            <h3>Mali silme özeti</h3>
            <KeyValue rows={financialSummary} />
          </div>
        )}
      </Card>

      <div className="stats-grid tight">
        <Stat
          label="Oturum"
          value={formatNumber(act.sessions_count)}
          hint={`Toplam ${formatDurationShort((act.sessions_total_seconds ?? 0) * 1000)}`}
        />
        <Stat
          label="Ekran görüntüleme"
          value={formatNumber(act.page_views_count)}
          hint={`Sayfada ${formatDurationShort(act.page_time_ms)}`}
        />
        <Stat
          label="Aksiyon"
          value={formatNumber(act.actions_count)}
          hint={`${formatNumber(act.active_days)} aktif gün`}
        />
        <Stat
          label="Mesaj"
          value={formatNumber(w.messages_sent)}
          hint={`${formatNumber(w.conversations_count)} sohbet`}
        />
        <Stat
          label="Arama"
          value={formatNumber(w.calls?.started)}
          hint={`${formatNumber(w.calls?.received)} gelen · ${formatNumber(w.calls?.ended)} tamamlanan`}
        />
        <Stat
          label="Hediye"
          value={formatNumber(w.gifts?.sent_count)}
          hint={`${formatCoins(w.gifts?.sent_coins ?? 0)} gönderim`}
        />
        <Stat
          label="Gönderi"
          value={formatNumber(w.posts?.count)}
          hint={`${formatNumber(w.posts?.comments)} yorum · ${formatNumber(w.posts?.likes_given)} beğeni`}
        />
        <Stat
          label="Satın alma"
          value={formatNumber(payments.count)}
          hint={`${formatNumber(payments.paid)} ödenen · ${formatNumber(payments.refunded)} iade`}
        />
      </div>

      <Card
        title="Nerelere baktı · Ekranlar"
        subtitle={`${pages.length} farklı ekran · ${formatNumber(act.page_views_count)} görüntüleme · ${formatDurationShort(act.page_time_ms)}`}
        padded={false}
      >
        {pages.length === 0 ? (
          <Empty
            title="Ekran kaydı yok"
            hint="Bu hesap için uygulama içi gezinme kaydı bulunmuyor."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ekran</th>
                  <th>Görüntüleme</th>
                  <th>Süre</th>
                  <th>Son görüntüleme</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => (
                  <tr key={page.page}>
                    <td>
                      <strong>{pageLabel(page.page) ?? page.page}</strong>
                      <small className="block muted mono">{page.page}</small>
                    </td>
                    <td>{formatNumber(page.views)}</td>
                    <td>{formatDurationShort(page.duration_ms)}</td>
                    <td>{formatDateTime(page.last_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Baktığı profiller"
        subtitle={`${formatNumber(profileViews.distinct_viewed)} farklı profil · ${formatNumber(profileViews.total_days)} gün kaydı`}
        padded={false}
      >
        {profileItems.length === 0 ? (
          <Empty
            title="Profil görüntülemesi yok"
            hint="Bu hesabın görüntülediği bir profil kaydı bulunmuyor."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Profil</th>
                  <th>Gün</th>
                  <th>Son görüntüleme</th>
                </tr>
              </thead>
              <tbody>
                {profileItems.map((item) => (
                  <tr key={item.viewed_id}>
                    <td>
                      <Link to={`/users/${item.viewed_id}`}>
                        {item.username ? `@${item.username}` : item.display_name || shortId(item.viewed_id)}
                      </Link>
                      {item.display_name && item.username && (
                        <small className="block muted">{item.display_name}</small>
                      )}
                      <small className="block muted mono">{shortId(item.viewed_id)}</small>
                    </td>
                    <td>{formatNumber(item.days)}</td>
                    <td>
                      {formatDateTime(item.last_viewed_at)}
                      <small className="block muted">{relativeTime(item.last_viewed_at)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Baktığı gönderiler"
        subtitle={`${formatNumber(feedViews.posts_viewed)} gönderi görüntüleme`}
        padded={false}
      >
        {feedItems.length === 0 ? (
          <Empty
            title="Gönderi görüntülemesi yok"
            hint="Bu hesabın görüntülediği bir akış gönderisi kaydı bulunmuyor."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Gönderi</th>
                  <th>Yazan</th>
                  <th>Görüntüleme</th>
                </tr>
              </thead>
              <tbody>
                {feedItems.map((item) => (
                  <tr key={item.post_id}>
                    <td>
                      {item.caption ? (
                        <span className="clip" title={item.caption}>
                          {item.caption}
                        </span>
                      ) : (
                        <span className="muted">Açıklamasız gönderi</span>
                      )}
                      <small className="block muted mono">{shortId(item.post_id)}</small>
                    </td>
                    <td>
                      {item.author_username ? (
                        `@${item.author_username}`
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{formatDateTime(item.viewed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Ne yaptı" subtitle="Ömür boyu işlem sayımları" padded>
        <KeyValue
          rows={[
            [
              'Mesajlar',
              `${formatNumber(w.messages_sent)} mesaj · ${formatNumber(w.conversations_count)} farklı sohbet`,
            ],
            [
              'Aramalar',
              `${formatNumber(w.calls?.started)} başlatan · ${formatNumber(w.calls?.received)} alan · ${formatNumber(w.calls?.ended)} tamamlanan · ${formatDurationShort((w.calls?.total_seconds ?? 0) * 1000)} · ${formatCoins(w.calls?.charged_coins ?? 0)} harcama${
                w.calls?.last_call_at ? ` · Son: ${formatDateTime(w.calls.last_call_at)}` : ''
              }`,
            ],
            [
              'Hediyeler',
              `${formatNumber(w.gifts?.sent_count)} gönderim (${formatCoins(w.gifts?.sent_coins ?? 0)}) · ${formatNumber(w.gifts?.received_count)} alınan (${formatCoins(w.gifts?.received_coins ?? 0)})`,
            ],
            [
              'Gönderiler',
              `${formatNumber(w.posts?.count)} gönderi · ${formatNumber(w.posts?.comments)} yorum · ${formatNumber(w.posts?.likes_given)} beğeni`,
            ],
            ['Arkadaşlık', `${formatNumber(w.friends_count)} kabul edilmiş arkadaşlık`],
            [
              'Özel fotoğraflar',
              `${formatNumber(w.private_photos?.listed)} listelenen · ${formatNumber(w.private_photos?.purchased)} satın alma (${formatCoins(w.private_photos?.purchase_coins ?? 0)}) · ${formatNumber(w.private_photos?.sales)} satış`,
            ],
            [
              'Görevler',
              `${formatNumber(w.tasks?.submissions)} başvuru (${formatCoins(w.tasks?.awarded_coins ?? 0)}) · ${formatNumber(w.tasks?.rewards_count)} ödül kaydı (${formatCoins(w.tasks?.reward_coins ?? 0)})`,
            ],
            [
              'Davetler',
              `${formatNumber(w.invites?.sent)} davet · ${formatNumber(w.invites?.completed)} tamamlanan`,
            ],
            [
              'Destek / şikayet / engel',
              `${formatNumber(w.support_tickets)} destek talebi · ${formatNumber(w.reports_made)} şikayet · ${formatNumber(w.reports_against)} hakkında şikayet · ${formatNumber(w.blocks)} engel`,
            ],
            ['Ekran görüntüsü denemesi', formatNumber(w.screenshot_attempts)],
            [
              'Hesap geçmişi',
              `${formatNumber(act.active_days)} aktif gün · ${formatNumber(w.auth_sessions)} açık oturum · ${formatNumber(w.avatar_frames)} avatar çerçevesi · ${formatNumber(w.weekly_wealth_entries)} zenginler kaydı`,
            ],
          ]}
        />

        {(w.posts?.recent ?? []).length > 0 && (
          <div className="stack">
            <h3>Son gönderileri</h3>
            <ul className="timeline">
              {(w.posts?.recent ?? []).map((post, index) => (
                <li key={post.id ?? index}>
                  <span className="dot" />
                  <div>
                    <div>
                      <strong>{post.caption || 'Açıklamasız gönderi'}</strong>
                      {post.status && <Badge tone="gray">{post.status}</Badge>}
                    </div>
                    <small className="block muted">{formatDateTime(post.created_at)}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <div className="stats-grid tight">
        <Stat
          label="Coin cüzdanı"
          value={formatNumber(
            (coinWallet?.purchased_coins ?? 0) + (coinWallet?.bonus_coins ?? 0),
          )}
          hint={`Satın alınan ${formatNumber(coinWallet?.purchased_coins ?? 0)} · Bonus ${formatNumber(coinWallet?.bonus_coins ?? 0)} · Harcanan ${formatNumber(coinWallet?.spent_coins ?? 0)}`}
        />
        <Stat
          label="Kazanç cüzdanı"
          value={formatMoneyMinor(earnWallet?.available_minor ?? 0, earnCurrency)}
          hint={`Bekleyen ${formatMoneyMinor(earnWallet?.pending_minor ?? 0, earnCurrency)} · Çekilen ${formatMoneyMinor(earnWallet?.withdrawn_minor ?? 0, earnCurrency)}`}
        />
        <Stat
          label="Ödeme yöntemi"
          value={formatNumber(w.payout_methods)}
          hint="Kayıtlı çekim yöntemi"
        />
        <Stat
          label="Ödeme toplamı"
          value={formatMoneyMinor(payments.total_amount_minor ?? 0, paymentCurrency)}
          hint={`${formatNumber(payments.paid)} ödenen · ${formatNumber(payments.refunded)} iade${payments.last_paid_at ? ` · Son: ${formatDateTime(payments.last_paid_at)}` : ''}`}
        />
      </div>

      {recentPayments.length > 0 && (
        <Card title="Satın alma geçmişi" subtitle="Son 20 ödeme" padded={false}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Durum</th>
                  <th>Tutar</th>
                  <th>Coin</th>
                  <th>Sağlayıcı</th>
                  <th>Platform</th>
                  <th>Yöntem</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((payment, index) => {
                  const meta = paymentStatus(payment.status);
                  return (
                    <tr key={`${payment.created_at ?? index}-${index}`}>
                      <td>{formatDateTime(payment.paid_at ?? payment.created_at)}</td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td>{formatMoneyMinor(payment.amount_minor, payment.currency ?? 'USD')}</td>
                      <td>{formatNumber(payment.total_coins)}</td>
                      <td>{paymentProviderLabel(payment.provider)}</td>
                      <td>{payment.platform || '—'}</td>
                      <td>{payment.payment_method || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card
        title="Ne yaptı · Aksiyonlar"
        subtitle={`${actions.length} farklı aksiyon · ${formatNumber(act.actions_count)} kayıt`}
        padded={false}
      >
        {actions.length === 0 ? (
          <Empty
            title="Aksiyon kaydı yok"
            hint="Bu hesap için kayıtlı uygulama içi işlem bulunmuyor."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Aksiyon</th>
                  <th>Adet</th>
                  <th>Son</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((action) => (
                  <tr key={action.name}>
                    <td>
                      <strong>{ACTION_LABELS[action.name] ?? `Aksiyon: ${action.name}`}</strong>
                      <small className="block muted mono">{action.name}</small>
                    </td>
                    <td>{formatNumber(action.count)}</td>
                    <td>{formatDateTime(action.last_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Son hareketler"
        subtitle="Son 150 olay · en yeni en üstte"
        padded
      >
        {events.length === 0 ? (
          <Empty
            title="Hareket kaydı yok"
            hint="Bu hesap için kayıtlı sayfa veya aksiyon olayı bulunmuyor."
          />
        ) : (
          <ul className="timeline">
            {events.map((event, index) => {
              const extra = metaLine(event.metadata);
              const target = event.page ?? event.name;
              const label = pageLabel(target);
              return (
                <li key={`${event.created_at}-${index}`}>
                  <span className="dot" />
                  <div>
                    <div>
                      <strong>{eventTitle(event)}</strong>
                      {(event.type === 'page_view' || event.type === 'page_leave') && (
                        <span>{label ? `${label} · ` : ''}</span>
                      )}
                      <span className="mono">{target}</span>
                      {event.type === 'page_leave' && event.duration_ms !== null && (
                        <Badge tone="amber">{formatDurationShort(event.duration_ms)}</Badge>
                      )}
                    </div>
                    {extra && <small className="block muted">{extra}</small>}
                    <small className="block muted">{formatDateTime(event.created_at)}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title="Cihazlar ve oturumlar"
        subtitle={`${formatNumber(devices.push_count)} bildirim cihazı · ${formatNumber(devices.device_count)} cihaz kaydı · ${formatNumber(act.sessions_count)} uygulama oturumu`}
        padded={false}
      >
        {clients.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cihaz</th>
                  <th>Platform</th>
                  <th>Konum</th>
                  <th>Oturum</th>
                  <th>Son görülme</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client, index) => (
                  <tr key={`${client.platform ?? ''}-${client.device_model ?? ''}-${index}`}>
                    <td>
                      {client.device_model || '—'}
                      <small className="block muted">{deviceText(client)}</small>
                    </td>
                    <td>{client.platform || '—'}</td>
                    <td>{locationOf(client.country, client.city)}</td>
                    <td>{formatNumber(client.sessions)}</td>
                    <td>{formatDateTime(client.last_seen_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(devices.push_devices ?? []).length > 0 && (
          <div className="pad">
            <h3>Bildirim cihazları</h3>
            <KeyValue
              rows={(devices.push_devices ?? []).map((device, index) => [
                `Cihaz ${index + 1}`,
                `${device.platform ?? '—'} · ${device.environment ?? '—'}${device.disabled ? ' · devre dışı' : ''} · Son: ${formatDateTime(device.last_seen_at)}`,
              ])}
            />
          </div>
        )}
        {sessions.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Başlangıç</th>
                  <th>Son görülme</th>
                  <th>Giriş sayfası</th>
                  <th>Son sayfa</th>
                  <th>Cihaz</th>
                  <th>Konum</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session, index) => (
                  <tr key={`${session.started_at}-${index}`}>
                    <td>{formatDateTime(session.started_at)}</td>
                    <td>{formatDateTime(session.last_seen_at)}</td>
                    <td className="mono">{session.entry_page ?? '—'}</td>
                    <td className="mono">{session.current_page ?? '—'}</td>
                    <td>
                      {[session.device_model, session.os_name, session.app_version ? `v${session.app_version}` : null]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td>{locationOf(session.country, session.city)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {clients.length === 0 && sessions.length === 0 && (devices.push_devices ?? []).length === 0 && (
          <Empty
            title="Cihaz kaydı yok"
            hint="Bu hesap için kayıtlı cihaz veya bildirim oturumu bulunmuyor."
          />
        )}
      </Card>
    </div>
  );
}
