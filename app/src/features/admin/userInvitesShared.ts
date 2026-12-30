import { countryName, getCountry } from '@/features/countries/helpers';
import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber, shortId } from './format';
import type { Tone } from './labels';

/** Davet ödülünü USD (minor) ve eski coin değeriyle birlikte gösterir. */
export function formatRewardValue(minor: number | null | undefined, coins: number | null | undefined): string {
  const money = fmtMoney(Number(minor ?? 0));
  const legacy = Number(coins ?? 0);
  return legacy > 0 ? `${money} + ${fmtCoins(legacy)}` : money;
}

export interface InviterInfo {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  public_id: string | null;
  country_code: string | null;
  platform: string | null;
  location_label: string | null;
  account_state: string | null;
  code_created_at: string | null;
  share_count: number;
  last_shared_at: string | null;
  last_share_channel: string | null;
  last_share_platform: string | null;
  last_share_country: string | null;
  click_count: number;
  last_click_at: string | null;
  last_click_platform: string | null;
  last_click_country: string | null;
}

export interface InviteClickInfo {
  platform: string | null;
  country_code: string | null;
  created_at: string | null;
}

export interface UserInviteRow {
  invitee_id: string;
  invitee_username: string | null;
  invitee_first_name: string | null;
  invitee_last_name: string | null;
  invitee_avatar_url: string | null;
  invitee_public_id: string | null;
  invitee_country_code: string | null;
  invitee_gender: string | null;
  invitee_email: string | null;
  account_created_at: string | null;
  account_state: string;
  is_active: boolean;
  deleted: boolean;
  deleted_kind: string | null;
  deleted_at: string | null;
  profile_status: string | null;
  onboarding_completed: boolean;
  invite_status: string | null;
  attribution_source: string | null;
  invited_at: string | null;
  attributed_at: string | null;
  registered_at: string | null;
  verified_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
  code: string | null;
  flagged: boolean;
  review_status: string | null;
  reward_coins: number;
  reward_minor: number;
  last_active_at: string | null;
  active_days: number;
  app_minutes: number;
  app_sessions: number;
  messages_sent: number;
  calls_total: number;
  calls_ended: number;
  call_minutes: number;
  contacts_count: number;
  coin_balance: number;
  purchased_coins: number;
  bonus_coins: number;
  spent_coins: number;
  paid_count: number;
  paid_coins: number;
  paid_amount_minor: number;
  paid_currency: string | null;
  signup_country: string | null;
  signup_city: string | null;
  signup_region: string | null;
  signup_channel: string | null;
  signup_platform: string | null;
  click: InviteClickInfo | null;
  inviter: InviterInfo;
}

export interface UserInviteTotals {
  invites: number;
  inviters: number;
  active: number;
  suspended: number;
  deleted: number;
  with_coins: number;
  with_purchases: number;
  total_purchased_coins: number;
  total_bonus_coins: number;
  total_spent_coins: number;
  total_balance_coins: number;
  total_paid_coins: number;
  total_paid_amount_minor: number;
  total_minutes: number;
  total_sessions: number;
  total_active_days: number;
  total_messages: number;
  total_calls: number;
  total_call_minutes: number;
  total_contacts: number;
  total_reward_coins: number;
  total_reward_minor: number;
}

export interface InviterSummary {
  inviter_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  public_id: string | null;
  country_code: string | null;
  platform: string | null;
  location_label: string | null;
  account_state: string | null;
  code: string | null;
  code_created_at: string | null;
  invited: number;
  active: number;
  suspended: number;
  deleted: number;
  minutes: number;
  messages_sent: number;
  contacts: number;
  purchased_coins: number;
  bonus_coins: number;
  spent_coins: number;
  balance_coins: number;
  paid_coins: number;
  paid_amount_minor: number;
  reward_coins: number;
  reward_minor: number;
  share_count: number;
  last_shared_at: string | null;
  last_share_channel: string | null;
  last_share_platform: string | null;
  last_share_country: string | null;
  click_count: number;
  last_click_at: string | null;
  last_click_platform: string | null;
  last_click_country: string | null;
}

export interface UserInvitesReport {
  generated_at: string;
  timezone: string;
  filters: {
    search: string | null;
    state: string | null;
    source: string | null;
    from: string | null;
    to: string | null;
  };
  limit: number;
  offset: number;
  total: number;
  totals: UserInviteTotals;
  by_source: Record<string, number>;
  by_state: Record<string, number>;
  by_invite_status: Record<string, number>;
  by_deleted_kind: Record<string, number>;
  rows: UserInviteRow[];
  inviters: InviterSummary[];
}

/** Davet eden (kod sahibi) özeti + o kullanıcının davetinden gelen davetliler. */
export interface InviterGroup extends InviterSummary {
  invitees: UserInviteRow[];
}

/**
 * Davet edene göre gruplu rapor (`admin_user_invites_by_inviter`):
 * sayfalama davet eden bazındadır; her grup kendi davetli listesini taşır.
 * `p_inviter_id` verilirse yalnız o davet edenin grubu döner ve toplamlar
 * o davet edenin davetlilerine göre hesaplanır.
 */
export interface GroupedUserInvitesReport {
  generated_at: string;
  timezone: string;
  filters: UserInvitesReport['filters'];
  limit: number;
  offset: number;
  /** Tek davet edene odaklanıldıysa onun ID'si; değilse null. */
  focus_inviter_id: string | null;
  /** Odakta 1 (ya da 0), normalde filtrelere uyan davet eden sayısı. */
  total: number;
  /** Filtreye (odakta seçili davet edene) uyan toplam davetli sayısı. */
  total_invitees: number;
  totals: UserInviteTotals;
  /** Filtrelere uyan tüm davet edenlerin özeti (odaktan bağımsız; avatar şeridi için). */
  inviters: InviterSummary[];
  groups: InviterGroup[];
}

/** Yönetim Merkezi avatar şeridi için davet eden özeti (`admin_inviter_avatars`). */
export interface InviterAvatarItem {
  inviter_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  public_id: string | null;
  country_code: string | null;
  platform: string | null;
  location_label: string | null;
  account_state: string | null;
  code: string | null;
  code_created_at: string | null;
  invited: number;
  active: number;
  suspended: number;
  deleted: number;
  share_count: number;
  last_shared_at: string | null;
}

export interface InviterAvatarsReport {
  generated_at: string;
  total_inviters: number;
  total_invitees: number;
  inviters: InviterAvatarItem[];
}

export const SOURCE_LABELS: Record<string, string> = {
  link: 'Web bağlantısı',
  deeplink: 'Uygulama bağlantısı',
  code: 'Kod ile',
  manual: 'Kod elle girildi',
  store: 'Mağaza yönlendirmesi',
  legacy: 'Eski kayıt',
};

export const SOURCE_OPTIONS = ['link', 'deeplink', 'code', 'manual', 'store', 'legacy'] as const;

export const ACCOUNT_STATE_LABELS: Record<string, string> = {
  active: 'Aktif',
  restricted: 'Kısıtlı',
  suspended: 'Askıda',
  closed: 'Kapatıldı',
  deleted: 'Silindi',
};

export const ACCOUNT_STATE_TONES: Record<string, Tone> = {
  active: 'success',
  restricted: 'warning',
  suspended: 'warning',
  closed: 'danger',
  deleted: 'danger',
};

export const INVITE_STATUS_LABELS: Record<string, string> = {
  LINK_OPENED: 'Bağlantı açıldı',
  REGISTRATION_PENDING: 'Kayıt bekliyor',
  REGISTERED: 'Kayıt oldu',
  CONTACT_VERIFIED: 'İletişim doğrulandı',
  PROFILE_COMPLETED: 'Profil tamamlandı',
  FIRST_CALL_PENDING: 'İlk arama bekliyor',
  FIRST_CALL_COMPLETED: 'İlk arama yapıldı',
  SPENDING_PENDING: 'Harcama bekliyor',
  SPENDING_COMPLETED: 'Harcama tamamlandı',
  PURCHASE_COMPLETED: 'Paket alımı tamamlandı',
  SALE_COMPLETED: 'Satış tamamlandı',
  FINAL_REVIEW: 'Son inceleme',
  COMPLETED: 'Tamamlandı',
  REWARD_DISTRIBUTED: 'Ödül verildi',
  EXPIRED: 'Süresi doldu',
  REJECTED: 'Reddedildi',
  SUSPICIOUS: 'Şüpheli',
};

export const CHANNEL_LABELS: Record<string, string> = {
  share: 'Paylaşım',
  copy_link: 'Bağlantı kopyalandı',
  copy_code: 'Kod kopyalandı',
};

export const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
  unknown: 'Bilinmiyor',
};

export const DELETED_KIND_LABELS: Record<string, string> = {
  self: 'Kullanıcı kendisi sildi',
  admin: 'Yönetici sildi',
  system: 'Sistem sildi',
  unknown: 'Profil kaydı yok',
};

export function countryLabel(code: string | null | undefined): string {
  if (!code) return '—';
  const country = getCountry(code);
  return country ? countryName(country, 'tr') : code.toUpperCase();
}

export function platformLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return PLATFORM_LABELS[value] ?? value;
}

export function channelLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return CHANNEL_LABELS[value] ?? value;
}

export function sourceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return SOURCE_LABELS[value] ?? value;
}

export function inviteStatusLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return INVITE_STATUS_LABELS[value] ?? value;
}

export function accountStateLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return ACCOUNT_STATE_LABELS[value] ?? value;
}

export function accountStateTone(value: string | null | undefined): Tone {
  if (!value) return 'neutral';
  return ACCOUNT_STATE_TONES[value] ?? 'neutral';
}

export function deletedKindLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return DELETED_KIND_LABELS[value] ?? value;
}

function fullName(first: string | null | undefined, last: string | null | undefined): string {
  return [first, last]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .trim();
}

export function personDisplayName(
  first: string | null | undefined,
  last: string | null | undefined,
  username: string | null | undefined,
  fallbackId?: string | null,
): string {
  return fullName(first, last) || (username ? `@${username}` : fallbackId ? shortId(fallbackId) : 'İsimsiz');
}

export function inviteeName(row: UserInviteRow): string {
  return personDisplayName(row.invitee_first_name, row.invitee_last_name, row.invitee_username, row.invitee_id);
}

export function inviterName(inviter: {
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  id?: string | null;
  inviter_id?: string | null;
}): string {
  const id = inviter.id ?? inviter.inviter_id ?? null;
  return personDisplayName(inviter.first_name, inviter.last_name, inviter.username, id);
}

/** Davet edenin son paylaşım / tıklama bilgisini tek blokta özetler. */
export function shareWhereText(inviter: InviterInfo | InviterSummary): string {
  const lines: string[] = [];
  if (inviter.last_shared_at) {
    const where = [
      channelLabel(inviter.last_share_channel),
      platformLabel(inviter.last_share_platform),
      inviter.last_share_country ? inviter.last_share_country : null,
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(`${fmtDateTime(inviter.last_shared_at)} · ${where}`);
  }
  if (inviter.last_click_at) {
    const where = [
      platformLabel(inviter.last_click_platform),
      inviter.last_click_country ? inviter.last_click_country : null,
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(`Bağlantı tıklaması: ${fmtDateTime(inviter.last_click_at)} · ${where}`);
  }
  if (!lines.length) {
    const ownerParts = [
      inviter.platform ? platformLabel(inviter.platform) : null,
      inviter.country_code ? `${countryLabel(inviter.country_code)} (${inviter.country_code})` : null,
      inviter.location_label ? inviter.location_label : null,
    ].filter(Boolean);
    lines.push(ownerParts.length ? `Paylaşım kaydı yok · Kod sahibi: ${ownerParts.join(' · ')}` : 'Paylaşım kaydı yok');
  }
  return lines.join('\n');
}

export function clickText(row: UserInviteRow): string {
  if (!row.click) return '—';
  const where = [platformLabel(row.click.platform), row.click.country_code ?? null].filter(Boolean).join(' · ');
  return `${fmtDateTime(row.click.created_at)} · ${where}`;
}

export function deletedText(row: UserInviteRow): string {
  if (!row.deleted && !row.deleted_kind) return '—';
  const kind = deletedKindLabel(row.deleted_kind);
  return row.deleted_at ? `${kind} · ${fmtDateTime(row.deleted_at)}` : kind;
}

export function signupText(row: UserInviteRow): string {
  const parts = [
    row.signup_country
      ? `${countryLabel(row.signup_country)} (${row.signup_country})`
      : row.invitee_country_code
        ? `${countryLabel(row.invitee_country_code)} (${row.invitee_country_code})`
        : null,
    row.signup_city,
    row.signup_channel,
    row.signup_platform ? platformLabel(row.signup_platform) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

export function minutesText(minutes: number | null | undefined): string {
  const value = Number(minutes) || 0;
  return `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(value)} dk`;
}

export function paidBrief(row: UserInviteRow): string {
  if (!row.paid_count && !row.paid_coins && !row.paid_amount_minor) return 'Satın alma yok';
  const amount = fmtMoney(row.paid_amount_minor, row.paid_currency || 'USD');
  return `${fmtNumber(row.paid_coins)} coin · ${amount} (${fmtNumber(row.paid_count)} ödeme)`;
}

export function identityText(row: UserInviteRow): string {
  const parts: string[] = [];
  if (row.invitee_email) parts.push(row.invitee_email);
  if (row.invitee_public_id) parts.push(`Sigo No: ${row.invitee_public_id}`);
  parts.push(`ID: ${shortId(row.invitee_id)}`);
  return parts.join('\n');
}

export function callsText(row: UserInviteRow): string {
  if (!row.calls_total) return 'Arama yok';
  return `${fmtNumber(row.calls_ended)} tamamlanan / ${fmtNumber(row.calls_total)} toplam · ${minutesText(row.call_minutes)}`;
}

export function coinsText(row: UserInviteRow): string {
  const parts = [`Bakiye: ${fmtNumber(row.coin_balance)}`];
  if (row.bonus_coins) parts.push(`Bonus: ${fmtNumber(row.bonus_coins)}`);
  if (row.purchased_coins) parts.push(`Satın alınan: ${fmtNumber(row.purchased_coins)}`);
  return parts.join('\n');
}

export function registeredText(row: UserInviteRow): string {
  return fmtDateTime(row.registered_at ?? row.account_created_at);
}

export function lastActiveText(row: UserInviteRow): string {
  return row.last_active_at ? fmtDateTime(row.last_active_at) : 'Hareket yok';
}

export type InviteColumnKey =
  | 'invitee'
  | 'identity'
  | 'accountState'
  | 'inviter'
  | 'code'
  | 'invitedAt'
  | 'registeredAt'
  | 'source'
  | 'share'
  | 'inviteStatus'
  | 'lastActive'
  | 'activeDays'
  | 'appMinutes'
  | 'contacts'
  | 'messages'
  | 'calls'
  | 'coins'
  | 'purchased'
  | 'spent'
  | 'reward'
  | 'deleted'
  | 'signup';

export interface InvitePdfColumnDef {
  key: InviteColumnKey;
  label: string;
  /** Göreli genişlik ağırlığı (seçilen sütunlara göre sayfaya sığacak şekilde ölçeklenir). */
  weight: number;
  description: string;
  defaultOn: boolean;
}

export const INVITE_PDF_COLUMNS: InvitePdfColumnDef[] = [
  { key: 'invitee', label: 'Davet edilen', weight: 96, description: 'Avatar, ad soyad, @kullanıcı adı', defaultOn: true },
  { key: 'identity', label: 'Kimlik', weight: 96, description: 'E-posta, Sigo No, kullanıcı ID', defaultOn: false },
  { key: 'accountState', label: 'Hesap durumu', weight: 46, description: 'Aktif / kısıtlı / askıda / silindi', defaultOn: true },
  { key: 'inviter', label: 'Davet eden', weight: 96, description: 'Kodu paylaşan: avatar, ad soyad, @kullanıcı adı', defaultOn: true },
  { key: 'code', label: 'Davet kodu', weight: 46, description: 'Kullanılan kişisel davet kodu', defaultOn: true },
  { key: 'invitedAt', label: 'Davet tarihi', weight: 64, description: 'Davetin oluştuğu tarih ve saat', defaultOn: true },
  { key: 'registeredAt', label: 'Kayıt tarihi', weight: 64, description: 'Hesabın kayıt tarihi ve saati', defaultOn: false },
  { key: 'source', label: 'Geliş kaynağı', weight: 58, description: 'Web bağlantısı / uygulama bağlantısı / elle kod', defaultOn: true },
  { key: 'share', label: 'Paylaşım zamanı ve yeri', weight: 104, description: 'Kodun paylaşıldığı zaman, kanal, platform, ülke; tıklama bilgisi', defaultOn: true },
  { key: 'inviteStatus', label: 'Davet durumu', weight: 64, description: 'Kampanya adımı (iletişim doğrulandı, tamamlandı vb.)', defaultOn: false },
  { key: 'lastActive', label: 'Son aktiflik', weight: 64, description: 'Son görülme / son hareket zamanı', defaultOn: true },
  { key: 'activeDays', label: 'Aktif gün', weight: 30, description: 'Uygulamada görüldüğü farklı gün sayısı', defaultOn: true },
  { key: 'appMinutes', label: 'Uygulamada dakika', weight: 48, description: 'Uygulama oturum süreleri toplamı', defaultOn: true },
  { key: 'contacts', label: 'İletişim hesabı', weight: 36, description: 'Mesajlaştığı veya aradığı farklı hesap sayısı', defaultOn: true },
  { key: 'messages', label: 'Mesaj', weight: 30, description: 'Gönderdiği (silinmemiş) mesaj sayısı', defaultOn: false },
  { key: 'calls', label: 'Arama', weight: 58, description: 'Tamamlanan / toplam arama ve görüşme dakikası', defaultOn: false },
  { key: 'coins', label: 'Coin bakiyesi', weight: 54, description: 'Güncel bakiye, bonus ve satın alınan coin', defaultOn: true },
  { key: 'purchased', label: 'Satın aldığı coin', weight: 62, description: 'Ödenmiş ödemeler (test hariç): coin, tutar, adet', defaultOn: true },
  { key: 'spent', label: 'Harcadığı coin', weight: 38, description: 'Toplam harcanan coin', defaultOn: false },
  { key: 'reward', label: 'Davet ödülü', weight: 38, description: 'Bu davetten kazanılan davet ödülü (USD; eski coin ödülleri + coin olarak eklenir)', defaultOn: false },
  { key: 'deleted', label: 'Hesap silme', weight: 68, description: 'Silinme türü ve tarihi (varsa)', defaultOn: true },
  { key: 'signup', label: 'Kayıt yeri / kanal', weight: 72, description: 'Kayıt ülkesi, şehir, kanal, platform', defaultOn: false },
];

export const DEFAULT_PDF_COLUMNS: InviteColumnKey[] = INVITE_PDF_COLUMNS.filter((c) => c.defaultOn).map((c) => c.key);

export interface InvitePdfCell {
  text: string;
  avatar?: string | null;
}

/** Seçili sütun için hücre içeriğini üretir. */
export function inviteCellValue(row: UserInviteRow, key: InviteColumnKey): InvitePdfCell {
  switch (key) {
    case 'invitee':
      return {
        text: `${inviteeName(row)}${row.invitee_username ? `\n@${row.invitee_username}` : ''}`,
        avatar: row.invitee_avatar_url,
      };
    case 'identity':
      return { text: identityText(row) };
    case 'accountState':
      return {
        text: `${accountStateLabel(row.account_state)}${row.is_active ? ' · Hâlâ aktif' : ''}`,
      };
    case 'inviter':
      return {
        text: `${inviterName(row.inviter)}${row.inviter.username ? `\n@${row.inviter.username}` : ''}\nKod: ${row.code ?? '—'}`,
        avatar: row.inviter.avatar_url,
      };
    case 'code':
      return { text: row.code ?? '—' };
    case 'invitedAt':
      return { text: fmtDateTime(row.invited_at) };
    case 'registeredAt':
      return { text: registeredText(row) };
    case 'source':
      return { text: sourceLabel(row.attribution_source) };
    case 'share':
      return { text: shareWhereText(row.inviter) };
    case 'inviteStatus':
      return { text: inviteStatusLabel(row.invite_status) };
    case 'lastActive':
      return { text: lastActiveText(row) };
    case 'activeDays':
      return { text: fmtNumber(row.active_days) };
    case 'appMinutes':
      return { text: `${minutesText(row.app_minutes)}\n${fmtNumber(row.app_sessions)} oturum` };
    case 'contacts':
      return { text: fmtNumber(row.contacts_count) };
    case 'messages':
      return { text: fmtNumber(row.messages_sent) };
    case 'calls':
      return { text: callsText(row) };
    case 'coins':
      return { text: coinsText(row) };
    case 'purchased':
      return { text: paidBrief(row) };
    case 'spent':
      return { text: fmtNumber(row.spent_coins) };
    case 'reward':
      return { text: formatRewardValue(row.reward_minor, row.reward_coins) };
    case 'deleted':
      return { text: deletedText(row) };
    case 'signup':
      return { text: signupText(row) };
    default:
      return { text: '—' };
  }
}

export function totalsSummaryRows(totals: UserInviteTotals, currency = 'USD'): { label: string; value: string }[] {
  const money = fmtMoney(totals.total_paid_amount_minor, currency);
  return [
    { label: 'Toplam davetli', value: fmtNumber(totals.invites) },
    { label: 'Davet eden', value: fmtNumber(totals.inviters) },
    { label: 'Hâlâ aktif', value: fmtNumber(totals.active) },
    { label: 'Askıda / kısıtlı', value: fmtNumber(totals.suspended) },
    { label: 'Hesabını silen', value: fmtNumber(totals.deleted) },
    { label: 'Uygulamada toplam süre', value: minutesText(totals.total_minutes) },
    { label: 'Toplam aktif gün', value: fmtNumber(totals.total_active_days) },
    { label: 'Gönderilen mesaj', value: fmtNumber(totals.total_messages) },
    { label: 'Tamamlanan arama', value: fmtNumber(totals.total_calls) },
    { label: 'İletişim kurulan hesap', value: fmtNumber(totals.total_contacts) },
    { label: 'Coin bakiye toplamı', value: fmtCoins(totals.total_balance_coins) },
    { label: 'Satın alınan coin', value: `${fmtNumber(totals.total_purchased_coins)} coin` },
    { label: 'Bonus coin toplamı', value: `${fmtNumber(totals.total_bonus_coins)} coin` },
    { label: 'Harcanan coin', value: `${fmtNumber(totals.total_spent_coins)} coin` },
    { label: 'Ödenen tutar (test hariç)', value: money },
    { label: 'Dağıtılan davet ödülü', value: formatRewardValue(totals.total_reward_minor, totals.total_reward_coins) },
  ];
}
