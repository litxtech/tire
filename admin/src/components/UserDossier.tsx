import { Link } from 'react-router-dom';
import { formatDateTime, formatNumber, relativeTime } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { reportReason, reportStatus } from '../lib/labels';
import { rpc } from '../lib/rpc';
import { Badge, ErrorBox, KeyValue, Loading, type BadgeTone } from './ui';

/**
 * Destek sohbeti "Kullanıcı dosyası" (20270230740000_user_dossier.sql).
 *
 * Mesaj atan kullanıcının künyesi, cihazı, son tıklanan sekmeleri, yaptığı
 * işlemler, tahmini çökme belirtileri, ettiği/hakkındaki şikayetler ve
 * ekran görüntüsü denemeleri tek panelde Türkçe gösterilir.
 */

export interface DossierClient {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
}

export interface DossierSession {
  id: string;
  source: string;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  entry_page: string | null;
  current_page: string | null;
  country: string | null;
  city: string | null;
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  is_active: boolean;
  abrupt: boolean;
}

export interface DossierPage {
  name: string;
  page: string | null;
  source: string;
  created_at: string;
  duration_ms: number | null;
}

export interface DossierAction {
  name: string;
  page: string | null;
  source?: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface DossierEvent {
  id: number;
  type: string;
  name: string;
  page: string | null;
  duration_ms: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface DossierCrash {
  suspected: boolean;
  abrupt_sessions_24h: number;
  abrupt_sessions_total: number;
  failure_actions_24h: number;
  open_sessions: number;
  last_abrupt_at: string | null;
  last_failure_action: DossierAction | null;
}

export interface DossierActivity {
  sessions: DossierSession[];
  pages: DossierPage[];
  actions: DossierAction[];
  failures: DossierAction[];
  latest_session_id: string | null;
  latest_events: DossierEvent[];
  crash: DossierCrash;
}

export interface DossierReport {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  priority: string | null;
  created_at: string;
  counterpart_user_id: string;
  counterpart_username: string;
  content_type: string | null;
  content_id: string | null;
  content_preview: string | null;
  resolution: string | null;
  resolved_at: string | null;
}

export interface DossierScreenshot {
  surface: string;
  platform: string;
  protection_state: string;
  live_call: boolean;
  target_username: string | null;
  app_version: string | null;
  created_at: string;
}

export interface UserDossier {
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
  permissions: { activity: boolean; reports: boolean; email: boolean };
  client: DossierClient | null;
  activity: DossierActivity | null;
  reports: { filed: DossierReport[]; against: DossierReport[] } | null;
  screenshots: DossierScreenshot[] | null;
}

const PAGE_LABELS: Record<string, string> = {
  '/': 'Ana sayfa (keşfet)',
  '/feed': 'Akış',
  '/feed/new': 'Yeni gönderi',
  '/feed/upload': 'Gönderi yükleme',
  '/discover': 'Keşfet',
  '/world-clock': 'Dünya saati',
  '/world-clock/[code]': 'Dünya saati detayı',
  '/chat/[id]': 'Sohbet',
  '/messages': 'Mesajlar',
  '/messages/compose': 'Yeni mesaj',
  '/rooms': 'Odalar',
  '/rooms/[id]': 'Oda sohbeti',
  '/notifications': 'Bildirimler',
  '/notification/[id]': 'Bildirim detayı',
  '/notification-settings': 'Bildirim ayarları',
  '/profile': 'Profil',
  '/profile/edit': 'Profil düzenleme',
  '/profile/verification': 'Kimlik doğrulama',
  '/u/[username]': 'Kullanıcı profili',
  '/post/[id]': 'Gönderi detayı',
  '/story/[id]': 'Story görüntüleme',
  '/story/composer': 'Story oluşturma',
  '/story/upload': 'Story yükleme',
  '/story/viewers/[id]': 'Story izleyenleri',
  '/call/[id]': 'Sesli/görüntülü arama',
  '/calls': 'Aramalar',
  '/live': 'Canlı yayınlar',
  '/live/[id]': 'Canlı yayın',
  '/live/go': 'Canlı yayına git',
  '/wallet': 'Cüzdan',
  '/frames': 'Avatar çerçeveleri',
  '/vip': 'VIP',
  '/vip/manage': 'VIP yönetimi',
  '/vip/theme': 'VIP tema',
  '/coins': 'Coin satın al',
  '/wealth': 'Zenginlik sıralaması',
  '/star': 'SIGO STAR',
  '/tasks': 'Görevler',
  '/task/[id]': 'Görev detayı',
  '/friends': 'Arkadaşlar',
  '/invite': 'Davet',
  '/invite/[code]': 'Davet kodu',
  '/settings': 'Ayarlar',
  '/settings/appearance': 'Görünüm ayarları',
  '/settings/auto-message': 'Otomatik mesaj ayarları',
  '/settings/delete-account': 'Hesap silme',
  '/settings/info-details': 'Bilgi detayları',
  '/settings/language': 'Dil ayarları',
  '/settings/localization': 'Yerelleştirme',
  '/settings/sessions': 'Oturumlar',
  '/settings/share-app': 'Uygulamayı paylaş',
  '/sessions': 'Aktif oturumlar',
  '/safety/blocked': 'Engellenen kullanıcılar',
  '/safety/reports': 'Şikayetlerim',
  '/report/[userId]': 'Kullanıcı şikayet etme',
  '/private-photos/new': 'Özel fotoğraf yükleme',
  '/private-photos/sales': 'Özel fotoğraf satışları',
  '/private-photos/collection': 'Özel fotoğraf koleksiyonu',
  '/private-photos/collection/[id]': 'Özel fotoğraf koleksiyon detayı',
  '/private-photos/[id]': 'Özel fotoğraf görüntüleme',
  '/earnings/dashboard': 'Kazanç panosu',
  '/earnings/history': 'Kazanç geçmişi',
  '/earnings/withdraw': 'Para çekme',
  '/earnings/withdrawals': 'Çekim talepleri',
  '/earnings/withdrawal/[id]': 'Çekim detayı',
  '/earnings/methods': 'Çekim yöntemleri',
  '/earnings/kyc': 'Kazanç kimlik doğrulama',
  '/earnings/earning/[id]': 'Kazanç detayı',
  '/agency': 'Ajans paneli',
  '/agency/dashboard': 'Ajans panosu',
  '/agency/creators': 'Ajans üyeleri',
  '/agency/creator': 'Ajans üyesi',
  '/agency/earnings': 'Ajans kazançları',
  '/agency/wallet': 'Ajans cüzdanı',
  '/agency/payouts': 'Ajans ödemeleri',
  '/agency/codes': 'Ajans kodları',
  '/agency/join-requests': 'Ajans katılım istekleri',
  '/agency/campaigns': 'Ajans kampanyaları',
  '/agency/live': 'Ajans canlı yayınları',
  '/agency/performance': 'Ajans performansı',
  '/agency/call-sales': 'Ajans görüşme içi satışları',
  '/agency/suggestions': 'Ajans üretici önerileri',
  '/agency/ledger': 'Ajans defteri',
  '/agency/settings': 'Ajans ayarları',
  '/agency/notifications': 'Ajans bildirimleri',
  '/agency/status': 'Ajans durumu',
  '/agency/team': 'Ajans ekibi',
  '/agency/apply': 'Ajans başvurusu',
  '/agency/login': 'Ajans girişi',
  '/agency/agreements': 'Ajans sözleşmeleri',
  '/agency/contact': 'Ajans iletişim',
  '/agencies/[username]': 'Ajans profili',
  '/publisher': 'Yayıncı paneli',
  '/publisher/payouts': 'Yayıncı ödemeleri',
  '/help': 'Yardım',
  '/help/new': 'Destek talebi oluşturma',
  '/help/[id]': 'Destek talebi',
  '/info-requests': 'Bilgi talepleri',
  '/announcements': 'Duyurular',
  '/announcements/[id]': 'Duyuru detayı',
  '/legal': 'Yasal metinler',
  '/legal/[slug]': 'Yasal metin',
  '/sigo/[...path]': '@sigo sohbeti',
  '/update-required': 'Güncelleme gerekli ekranı',
  '/admin': 'Yönetim paneli',
  '/admin/dashboard': 'Yönetim panosu',
  '/admin/users': 'Kullanıcı listesi',
  '/admin/users/[id]': 'Kullanıcı kaydı',
  '/admin/support': 'Destek gelen kutusu',
  '/admin/support/official': 'Resmî destek sohbeti',
  '/admin/support/ticket': 'Destek talebi',
  '/destek': 'Destek kutusu',
  '/destek/official': 'Sohbet (@sigo)',
  '/destek/ticket': 'Destek',
  '/admin/reports': 'Şikayet yönetimi',
  '/admin/finance': 'Finans',
  '/admin/earnings': 'Kazanç yönetimi',
  '/admin/settings': 'Ayarlar',
  '/admin/features': 'Özellik kontrolleri',
  '/admin/announcements': 'Duyuru yönetimi',
  '/admin/notifications': 'Bildirim yönetimi',
  '/admin/calls': 'Arama kayıtları',
  '/admin/call-package-sales': 'Görüşme içi paket satışları',
  '/admin/live-calls': 'Canlı yayınlar',
  '/admin/stories': 'Story yönetimi',
  '/admin/private-photos': 'Özel fotoğraf yönetimi',
  '/admin/moderation': 'Moderasyon',
  '/admin/screenshot-attempts': 'Ekran görüntüsü denemeleri',
  '/admin/audit': 'Denetim kaydı',
  '/admin/permissions': 'Yetkiler',
  '/admin/vip': 'VIP yönetimi',
  '/admin/star': 'SIGO STAR yönetimi',
  '/admin/coins': 'Coin yönetimi',
  '/admin/wallet-coins': 'Cüzdan coin yönetimi',
  '/admin/wallet-coins/[user_id]': 'Kullanıcı coin raporu',
  '/admin/tasks': 'Görev yönetimi',
  '/admin/task-earn': 'Görev kazançları',
  '/admin/publishers': 'Yayıncılar',
  '/admin/agencies': 'Ajanslar',
  '/admin/kyc': 'Kimlik doğrulama yönetimi',
  '/admin/settings/language': 'Dil ayarları',
};

const ACTION_LABELS: Record<string, string> = {
  post_created: 'Gönderi paylaştı',
  message_sent: 'Mesaj gönderdi',
  call_started: 'Arama başlattı',
  gift_sent: 'Hediye gönderdi',
  purchase_completed: 'Coin satın aldı',
  purchase_tapped: 'Satın alma penceresini açtı',
  checkout_failed: 'Ödeme başarısız oldu',
  checkout_started: 'Ödemeyi başlattı',
  checkout_unavailable: 'Ödeme kullanılamıyor uyarısı',
  checkout_need_shown: 'Ödeme gereksinimi gösterildi',
  web_store_opened: 'Web mağazasını açtı',
  web_store_failed: 'Web mağazası açılamadı',
  vip_purchase_tapped: 'VIP satın almayı açtı',
  vip_purchase_completed: 'VIP satın aldı',
  vip_purchase_failed: 'VIP satın alma başarısız',
  vip_purchase_cancelled: 'VIP satın almayı iptal etti',
  vip_checkout_unavailable: 'VIP ödeme kullanılamıyor',
  topup_cta_tapped: 'Coin yükleme butonuna bastı',
  'coins.support_cta': 'Coin destek butonuna bastı',
  live_started: 'Canlı yayın başlattı',
  live_token_failed: 'Canlı yayın bağlantı anahtarı alınamadı',
  live_pk_invite: 'Canlı PK daveti gönderdi',
  live_cobroadcast_invite: 'Ortak yayın daveti gönderdi',
  live_cobroadcast_accept: 'Ortak yayın davetini kabul etti',
  live_connected: 'Canlı yayına bağlandı',
  live_connect_stalled: 'Canlı yayın bağlantısı takıldı',
  start_chat_shown: 'Sohbet başlat önerisi gösterildi',
  start_chat_tapped: 'Sohbet başlat önerisine bastı',
  start_chat_dismissed: 'Sohbet başlat önerisini kapattı',
  campaign_shown: 'Kampanya gösterildi',
  campaign_tapped: 'Kampanyaya tıkladı',
  web_linkout_shown: 'Dış bağlantı ekranı gösterildi',
  web_linkout_tap: 'Dış bağlantıya tıkladı',
  web_linkout_ecl: 'Harici bağlantı bilgisi açıldı',
  store_review_requested: 'Mağaza değerlendirmesi istedi',
  store_review_listing_opened: 'Mağaza sayfasını açtı',
  'integrity.attested': 'Cihaz bütünlüğü doğrulandı',
  'integrity.attest_failed': 'Cihaz bütünlüğü doğrulanamadı',
  'integrity.token_missing': 'Cihaz bütünlüğü anahtarı eksik',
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
  notice: 'Not',
  platform: 'Platform',
  code: 'Kod',
  plan: 'Plan',
  step: 'Adım',
  status: 'Durum',
  reason: 'Neden',
  screen: 'Ekran',
  target: 'Hedef',
  error: 'Hata',
  verdict: 'Sonuç',
};

const CONTENT_TYPE_LABELS: Record<string, string> = {
  feed_post: 'Gönderi',
  feed_comment: 'Yorum',
  private_photo: 'Özel fotoğraf',
  story: 'Story',
  room_message: 'Oda mesajı',
  room_member: 'Oda üyesi',
  message: 'Mesaj',
  live_stream: 'Canlı yayın',
  user: 'Kullanıcı',
};

const SCREENSHOT_SURFACE_LABELS: Record<string, string> = {
  call: 'Arama',
  chat: 'Sohbet',
  messages_inbox: 'Mesajlar girişi',
  messages_compose: 'Mesaj yazma',
  notifications: 'Bildirimler',
  private_photo_collection: 'Özel fotoğraf koleksiyonu',
  private_photo_detail: 'Özel fotoğraf detayı',
  private_photo_viewer: 'Özel fotoğraf görüntüleyici',
  app: 'Uygulama',
};

function pageLabel(path: string | null | undefined): string {
  if (!path) return '—';
  const clean = path.split('?')[0] ?? path;
  if (PAGE_LABELS[clean]) return PAGE_LABELS[clean];
  const first = `/${clean.split('/').filter(Boolean)[0] ?? ''}`;
  const dynamic: Record<string, string> = {
    '/live': 'Canlı yayın',
    '/chat': 'Sohbet',
    '/u': 'Kullanıcı profili',
    '/post': 'Gönderi detayı',
    '/story': 'Story',
    '/rooms': 'Oda sohbeti',
    '/call': 'Arama',
    '/task': 'Görev detayı',
    '/private-photos': 'Özel fotoğraf',
    '/agency': 'Ajans paneli',
    '/agencies': 'Ajans profili',
    '/help': 'Destek talebi',
    '/announcements': 'Duyuru detayı',
    '/legal': 'Yasal metin',
    '/notification': 'Bildirim detayı',
    '/world-clock': 'Dünya saati',
    '/admin': 'Yönetim paneli',
    '/earnings': 'Kazanç',
    '/profile': 'Profil',
    '/settings': 'Ayarlar',
  };
  return dynamic[first] ?? clean;
}

function actionLabel(name: string): string {
  return ACTION_LABELS[name] ?? `İşlem: ${name}`;
}

function sourceLabel(source: string | null | undefined): string {
  if (source === 'web') return 'Site';
  if (source === 'app') return 'Uygulama';
  return source ?? '—';
}

function metaText(metadata: Record<string, unknown> | null | undefined): string {
  if (!metadata) return '';
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${META_LABELS[key] ?? key}: ${String(value)}`)
    .join(' · ');
}

function durationText(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '';
  const seconds = Math.max(0, Math.round(Number(ms) / 1000));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (minutes < 60) return rem ? `${minutes} dk ${rem} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} sa ${rest} dk` : `${hours} sa`;
}

function deviceText(row: {
  platform?: string | null;
  os_name?: string | null;
  os_version?: string | null;
  device_model?: string | null;
  app_version?: string | null;
  browser?: string | null;
}): string {
  const parts = [
    row.device_model,
    [row.os_name, row.os_version].filter(Boolean).join(' '),
    row.app_version ? `v${row.app_version}` : null,
    row.browser,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' · ');
  return row.platform ?? '—';
}

function reportTone(status: string): BadgeTone {
  if (status === 'open') return 'amber';
  if (status === 'reviewing') return 'blue';
  if (status === 'resolved') return 'green';
  return 'gray';
}

export function UserDossierPanel({ userId }: { userId: string }) {
  const dossier = useAsync<UserDossier>(
    () => rpc<UserDossier>('admin_user_dossier', { p_user_id: userId }),
    [userId],
  );

  if (dossier.loading && !dossier.data) return <Loading label="Kullanıcı bilgileri yükleniyor…" />;
  if (dossier.error) return <ErrorBox error={dossier.error} onRetry={dossier.reload} />;
  const row = dossier.data;
  if (!row) return null;

  const levelName = row.level ? (row.level.name?.tr ?? row.level.name?.en ?? row.level.code) : '—';
  const activity = row.activity;
  const crash = activity?.crash;
  const client = row.client;
  const latestSession = activity?.sessions?.[0] ?? null;
  const reports = row.reports;

  return (
    <div className="sub-block bordered">
      <div className="row between" style={{ alignItems: 'center' }}>
        <h3>Kullanıcı bilgileri</h3>
        <span className="row gap" style={{ alignItems: 'center' }}>
          <button className="btn tiny subtle" type="button" onClick={dossier.reload}>
            Yenile
          </button>
          <Link to={`/users/${row.user_id}`}>Tam kayıt</Link>
        </span>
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
              {formatNumber(row.total_purchased_coins ?? 0)}
              {row.wallet ? (
                <span className="muted">
                  {'  ·  cüzdan '}
                  {formatNumber(row.wallet.total_coins)}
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

      <div className="sub-block">
        <h3>Cihaz ve bağlantı</h3>
        <KeyValue
          rows={[
            [
              'Kayıtlı cihaz',
              client ? (
                <span>
                  {deviceText(client)}{' '}
                  <Badge tone={client.platform === 'web' ? 'blue' : 'violet'}>
                    {sourceLabel(client.platform === 'web' ? 'web' : 'app')}
                  </Badge>
                  <span className="muted">
                    {' · '}son görülme {relativeTime(client.last_seen_at)}
                  </span>
                </span>
              ) : (
                <span className="muted">Cihaz bilgisi henüz kaydedilmemiş.</span>
              ),
            ],
            [
              'Son oturum',
              latestSession ? (
                <span>
                  {deviceText(latestSession)} · {sourceLabel(latestSession.source)}
                  {latestSession.city || latestSession.country
                    ? ` · ${[latestSession.country, latestSession.city].filter(Boolean).join(' / ')}`
                    : ''}{' '}
                  · {formatDateTime(latestSession.started_at)}
                  {latestSession.is_active ? (
                    <Badge tone="green"> şu an aktif</Badge>
                  ) : latestSession.abrupt ? (
                    <Badge tone="amber"> kapanış kaydı yok</Badge>
                  ) : null}
                </span>
              ) : (
                <span className="muted">Oturum kaydı yok.</span>
              ),
            ],
            [
              'Açtığı sayfa',
              latestSession
                ? `${pageLabel(latestSession.entry_page)} → ${pageLabel(latestSession.current_page)}`
                : '—',
            ],
          ]}
        />
      </div>

      {row.permissions.activity && activity ? (
        <>
          <div className="sub-block">
            <h3>Çökme belirtisi (tahmini)</h3>
            {crash ? (
              <>
                <div style={{ marginBottom: 8 }}>
                  {crash.suspected ? (
                    <Badge tone="red">belirti var</Badge>
                  ) : (
                    <Badge tone="green">belirti yok</Badge>
                  )}{' '}
                  {crash.abrupt_sessions_24h > 0 ? (
                    <Badge tone="amber">kesinti var</Badge>
                  ) : null}{' '}
                  <span className="muted small">
                    Son 24 saat: {formatNumber(crash.abrupt_sessions_24h)} kapanış kaydı olmadan kesilen
                    oturum · {formatNumber(crash.failure_actions_24h)} başarısız işlem
                  </span>
                </div>
                <KeyValue
                  rows={[
                    [
                      'Kesilen oturum',
                      `${formatNumber(crash.abrupt_sessions_24h)} (son 24 saat) · ${formatNumber(
                        crash.abrupt_sessions_total,
                      )} (toplam) · ${formatNumber(crash.open_sessions)} açık oturum`,
                    ],
                    [
                      'Son kesilme',
                      crash.last_abrupt_at
                        ? `${formatDateTime(crash.last_abrupt_at)} (${relativeTime(crash.last_abrupt_at)})`
                        : '—',
                    ],
                    [
                      'Son başarısız işlem',
                      crash.last_failure_action ? (
                        <span>
                          <strong>{actionLabel(crash.last_failure_action.name)}</strong>
                          {crash.last_failure_action.page
                            ? ` · ${pageLabel(crash.last_failure_action.page)}`
                            : ''}
                          {' · '}
                          {formatDateTime(crash.last_failure_action.created_at)}
                          {metaText(crash.last_failure_action.metadata) ? (
                            <span className="muted"> · {metaText(crash.last_failure_action.metadata)}</span>
                          ) : null}
                        </span>
                      ) : (
                        '—'
                      ),
                    ],
                  ]}
                />
                {activity.failures.length > 0 ? (
                  <ul className="plain-list" style={{ marginTop: 8 }}>
                    {activity.failures.slice(0, 8).map((item, index) => (
                      <li key={`${item.name}-${item.created_at}-${index}`}>
                        <strong>{actionLabel(item.name)}</strong>
                        <span className="muted">
                          {' · '}
                          {formatDateTime(item.created_at)}
                          {item.page ? ` · ${pageLabel(item.page)}` : ''}
                          {metaText(item.metadata) ? ` · ${metaText(item.metadata)}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="muted small" style={{ marginTop: 8 }}>
                  Not: Uygulamada çökme günlüğü (crash telemetry) tutulmuyor. Belirti; kapanış kaydı
                  olmadan kesilen oturumlar ve başarısız işlem kayıtlarından tahmin edilir.
                </p>
              </>
            ) : (
              <span className="muted">Veri yok.</span>
            )}
          </div>

          <div className="sub-block">
            <h3>En son tıkladığı sekmeler / sayfalar</h3>
            {activity.pages.length === 0 ? (
              <span className="muted">Sayfa kaydı yok.</span>
            ) : (
              <ul className="plain-list">
                {activity.pages.slice(0, 12).map((page, index) => (
                  <li key={`${page.name}-${page.created_at}-${index}`}>
                    <strong>{pageLabel(page.page ?? page.name)}</strong>{' '}
                    <span className="muted">
                      {page.duration_ms !== null && page.duration_ms !== undefined
                        ? `· ${durationText(page.duration_ms)} · `
                        : '· '}
                      {sourceLabel(page.source)} · {relativeTime(page.created_at)}
                    </span>
                    <span className="muted small"> ({formatDateTime(page.created_at)})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="sub-block">
            <h3>Yaptığı işlemler</h3>
            {activity.actions.length === 0 ? (
              <span className="muted">İşlem kaydı yok.</span>
            ) : (
              <ul className="plain-list">
                {activity.actions.slice(0, 14).map((action, index) => (
                  <li key={`${action.name}-${action.created_at}-${index}`}>
                    <strong>{actionLabel(action.name)}</strong>{' '}
                    <span className="muted">
                      {action.page ? `· ${pageLabel(action.page)} · ` : '· '}
                      {formatDateTime(action.created_at)}
                      {metaText(action.metadata) ? ` · ${metaText(action.metadata)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {activity.latest_events.length > 0 ? (
            <div className="sub-block">
              <h3>Son oturumun akışı</h3>
              <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                <ul className="plain-list">
                  {activity.latest_events.slice(-30).map((event) => (
                    <li key={event.id}>
                      <span className="muted small">{formatDateTime(event.created_at)}</span>{' '}
                      {event.type === 'page_view' ? (
                        <span>
                          Sayfa açtı: <strong>{pageLabel(event.page ?? event.name)}</strong>
                        </span>
                      ) : event.type === 'page_leave' ? (
                        <span>
                          Sayfadan ayrıldı: <strong>{pageLabel(event.page ?? event.name)}</strong>
                          {event.duration_ms !== null ? ` (${durationText(event.duration_ms)})` : ''}
                        </span>
                      ) : (
                        <span>
                          <strong>{actionLabel(event.name)}</strong>
                          {event.page ? ` · ${pageLabel(event.page)}` : ''}
                          {metaText(event.metadata) ? ` · ${metaText(event.metadata)}` : ''}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="sub-block">
          <h3>Aktivite ve çökme belirtisi</h3>
          <span className="muted">
            Bu bölümü görmek için <code>activity.view</code> yetkisi gerekir.
          </span>
        </div>
      )}

      <div className="sub-block">
        <h3>Şikayetler</h3>
        {!row.permissions.reports || !reports ? (
          <span className="muted">
            Bu bölümü görmek için <code>reports.view</code> yetkisi gerekir.
          </span>
        ) : (
          <>
            <h4 style={{ marginTop: 4 }}>Şikayet ettiği içerik / kişiler ({reports.filed.length})</h4>
            {reports.filed.length === 0 ? (
              <span className="muted">Hiç şikayet etmemiş.</span>
            ) : (
              <ul className="plain-list">
                {reports.filed.slice(0, 8).map((report) => (
                  <li key={report.id}>
                    <Badge tone={reportTone(report.status)}>{reportStatus(report.status).label}</Badge>{' '}
                    <Badge tone="gray">{reportReason(report.reason).label}</Badge>{' '}
                    <Link to={`/users/${report.counterpart_user_id}`}>
                      @{report.counterpart_username}
                    </Link>{' '}
                    <span className="muted small">{formatDateTime(report.created_at)}</span>
                    {report.content_type ? (
                      <div className="small">
                        <strong>{CONTENT_TYPE_LABELS[report.content_type] ?? report.content_type}:</strong>{' '}
                        {report.content_preview ? (
                          <span className="pre-wrap">{report.content_preview}</span>
                        ) : (
                          <span className="muted">içerik özeti yok</span>
                        )}
                      </div>
                    ) : null}
                    {report.details ? (
                      <div className="small pre-wrap">Açıklama: {report.details}</div>
                    ) : null}
                    {report.resolution ? (
                      <div className="small muted pre-wrap">Sonuç: {report.resolution}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            <h4 style={{ marginTop: 12 }}>Hakkında yapılan şikayetler ({reports.against.length})</h4>
            {reports.against.length === 0 ? (
              <span className="muted">Hakkında şikayet yok.</span>
            ) : (
              <ul className="plain-list">
                {reports.against.slice(0, 8).map((report) => (
                  <li key={report.id}>
                    <Badge tone={reportTone(report.status)}>{reportStatus(report.status).label}</Badge>{' '}
                    <Badge tone="gray">{reportReason(report.reason).label}</Badge>{' '}
                    <Link to={`/users/${report.counterpart_user_id}`}>
                      @{report.counterpart_username}
                    </Link>{' '}
                    <span className="muted small">{formatDateTime(report.created_at)}</span>
                    {report.content_type ? (
                      <div className="small">
                        <strong>{CONTENT_TYPE_LABELS[report.content_type] ?? report.content_type}:</strong>{' '}
                        {report.content_preview ? (
                          <span className="pre-wrap">{report.content_preview}</span>
                        ) : (
                          <span className="muted">içerik özeti yok</span>
                        )}
                      </div>
                    ) : null}
                    {report.details ? (
                      <div className="small pre-wrap">Açıklama: {report.details}</div>
                    ) : null}
                    {report.resolution ? (
                      <div className="small muted pre-wrap">Sonuç: {report.resolution}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {row.permissions.activity && row.screenshots && row.screenshots.length > 0 ? (
        <div className="sub-block">
          <h3>Ekran görüntüsü denemeleri ({row.screenshots.length})</h3>
          <ul className="plain-list">
            {row.screenshots.slice(0, 8).map((shot, index) => (
              <li key={`${shot.surface}-${shot.created_at}-${index}`}>
                <strong>{SCREENSHOT_SURFACE_LABELS[shot.surface] ?? shot.surface}</strong>{' '}
                <span className="muted">
                  · {sourceLabel(shot.platform === 'web' ? 'web' : 'app')}
                  {shot.target_username ? ` · hedef @${shot.target_username}` : ''}
                  {shot.live_call ? ' · canlı aramada' : ''}
                  {shot.app_version ? ` · v${shot.app_version}` : ''} ·{' '}
                  {formatDateTime(shot.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
