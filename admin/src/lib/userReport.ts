import { rpc } from './rpc';
import type { DeletedAccountInfo } from '../components/DeletedAccount';
import { resolvePdfImages } from './pdfImages';
import { formatMoneyMinor, formatNumber } from './format';
import {
  accountStatus,
  callStatus,
  coinEntry,
  countryLabel,
  earningsStatus,
  frameRarityLabel,
  giftRarityLabel,
  languageLabel,
  packageLabel,
  paymentProviderLabel,
  paymentStatus,
  roleLabel,
  starRewardTypeLabel,
} from './labels';

/* ------------------------------------------------------------------ tipler */

export interface ReportIdentity {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string;
  avatar_url: string | null;
  email: string | null;
  email_confirmed_at: string | null;
  country_code: string | null;
  language: string | null;
  birth_date: string | null;
  status: string | null;
  role: string | null;
  created_at: string | null;
  updated_at: string | null;
  last_seen_at: string | null;
  online: boolean;
  /**
   * Silinmiş hesaplarda 20270230300000_deleted_user_identity_lookup.sql
   * arşiv kimliğini yukarıdaki alanların üstüne yazar ve bu bloğu ekler.
   */
  deletion?: DeletedAccountInfo | null;
  has_archived_avatar?: boolean;
  avatar_archive_status?: string | null;
  identity_erased?: boolean | string | null;
  registered_at?: string | null;
}

export interface ReportWallet {
  purchased_coins: number;
  bonus_coins: number;
  spent_coins: number;
  total_coins: number;
  updated_at: string | null;
}

export interface ReportEarningsWallet {
  currency: string;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  updated_at: string | null;
}

export interface LedgerRow {
  id: string;
  entry_type: string;
  coin_kind: string;
  delta: number;
  balance_before: number;
  balance_after: number;
  status: string;
  created_at: string;
  payment_id: string | null;
  call_charge_id: string | null;
  task_reward_id: string | null;
  frame_id: string | null;
  gift_transaction_id: string | null;
  package_code: string | null;
  package_name: string | null;
  payment_amount_minor: number | null;
  payment_currency: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  payment_paid_at: string | null;
  payment_refunded_at: string | null;
  payment_refunded_minor: number | null;
  call_id: string | null;
  call_status: string | null;
  call_duration_seconds: number | null;
  call_billed_seconds: number | null;
  call_charged_coins: number | null;
  task_code: string | null;
  task_title: string | null;
  task_coins: number | null;
  task_period_start: string | null;
  task_period_end: string | null;
  task_flagged: boolean | null;
  frame_code: string | null;
  frame_rarity: string | null;
  frame_name_tr: string | null;
  frame_name_en: string | null;
  gift_id: string | null;
  gift_name_tr: string | null;
  gift_name_en: string | null;
  gift_rarity: string | null;
  gift_quantity: number | null;
  gift_post_id: string | null;
  gift_call_id: string | null;
  star_reward_type: string | null;
  star_reward_rank: number | null;
  star_contest_title: string | null;
  star_contest_starts_at: string | null;
  star_contest_ends_at: string | null;
  adjustment_reason: string | null;
  adjustment_actor_id: string | null;
  adjustment_actor_username: string | null;
  counterparty_id: string | null;
  counterparty_username: string | null;
  counterparty_name: string | null;
}

export interface CallRow {
  id: string;
  created_at: string;
  status: string;
  direction: 'outgoing' | 'incoming';
  duration_seconds: number | null;
  price_per_minute: number;
  billed_seconds: number | null;
  charged_coins: number | null;
  shortfall_coins: number | null;
  earnings_status: string | null;
  peer_username: string | null;
  peer_name: string | null;
  peer_avatar_url: string | null;
}

export interface GiftRow {
  id: string;
  created_at: string;
  direction: 'sent' | 'received';
  gift_id: string;
  gift_name_tr: string | null;
  gift_name_en: string | null;
  rarity: string;
  quantity: number;
  unit_price: number;
  total_coins: number;
  status: string;
  call_id: string | null;
  post_id: string | null;
  peer_username: string | null;
  peer_name: string | null;
}

export interface EarningsRow {
  id: string;
  created_at: string;
  entry_type: string;
  status: string;
  gross_coins: number;
  commission_coins: number;
  net_coins: number;
  gross_minor: number;
  commission_minor: number;
  net_minor: number;
  commission_rate_bps: number | null;
  call_id: string | null;
}

export interface ReportSummaries {
  ledger: {
    ledger_count: number;
    total_in: number;
    total_out: number;
    net: number;
    by_type: Record<string, { count: number; in: number; out: number }>;
  };
  calls: {
    total: number;
    outgoing: number;
    incoming: number;
    completed: number;
    seconds: number;
    coins_spent: number;
    coins_shortfall: number;
  } | null;
  gifts: {
    sent_count: number;
    sent_coins: number;
    received_count: number;
    received_coins: number;
  };
  earnings: {
    count: number;
    gross_coins: number;
    net_coins: number;
    gross_minor: number;
    commission_minor: number;
    net_minor: number;
  } | null;
}

export interface UserReport {
  identity: ReportIdentity;
  wallet: ReportWallet;
  earnings_wallet: ReportEarningsWallet;
  permissions: { calls: boolean; earnings: boolean };
  summary: ReportSummaries;
  calls: CallRow[];
  gifts: GiftRow[];
  earnings: EarningsRow[];
  ledger: LedgerRow[];
  filters: { from: string | null; to: string | null };
  limit: number;
  generated_at: string;
}

export type PdfLang = 'tr' | 'en';

export function fetchUserReport(
  userId: string,
  fromIso?: string,
  toIso?: string,
  limit = 300,
): Promise<UserReport> {
  return rpc<UserReport>('admin_user_report', {
    p_user_id: userId,
    p_from: fromIso ?? null,
    p_to: toIso ?? null,
    p_limit: limit,
  });
}

/* ---------------------------------------------------------- okunur etiket */

type Lang = PdfLang;

const ENTRY_EN: Record<string, string> = {
  purchase: 'Purchase',
  bonus: 'Bonus',
  call_spend: 'Call charge',
  call_voice_spend: 'Microphone unlock',
  message_unlock_spend: 'Chat unlock',
  refund: 'Refund',
  admin_adjustment: 'Admin adjustment',
  task_reward: 'Task reward',
  frame_purchase: 'Frame purchase',
  star_reward: 'SIGO STAR reward',
  gift_spend: 'Gift sent',
};

const ACCOUNT_EN: Record<string, string> = {
  active: 'Active',
  restricted: 'Restricted',
  suspended: 'Suspended',
  closed: 'Closed',
};

const CALL_STATUS_EN: Record<string, string> = {
  ringing: 'Ringing',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  timeout: 'Timed out',
  ended: 'Completed',
  failed: 'Failed',
};

const EARNINGS_STATUS_EN: Record<string, string> = {
  not_applicable: 'Not applicable',
  pending_configuration: 'Pending configuration',
  pending: 'Pending',
  available: 'Available',
  paid: 'Paid',
  reversed: 'Reversed',
};

const ROLE_EN: Record<string, string> = {
  user: 'User',
  admin: 'Admin',
  superadmin: 'Super admin',
  super_admin: 'Super admin',
  finance: 'Finance admin',
  moderator: 'Moderator',
  support: 'Support',
};

const PACKAGE_EN: Record<string, string> = {
  mini: 'Mini',
  starter: 'Starter',
  standard: 'Standard',
  popular: 'Popular',
  premium: 'Premium',
  vip: 'VIP',
};

const RARITY_EN: Record<string, string> = {
  mini: 'Mini',
  premium: 'Premium',
  legendary: 'Legendary',
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  mythic: 'Mythic',
};

function humanize(value: string): string {
  const cleaned = value.replace(/[_-]+/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '—';
}

const enLanguageNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames('en', { type: 'language' })
    : null;

const enRegionNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames('en', { type: 'region' })
    : null;

function languageLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return languageLabel(value);
  try {
    return enLanguageNames?.of(value) ?? value.toUpperCase();
  } catch {
    return humanize(value);
  }
}

function countryLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return countryLabel(value);
  try {
    return enRegionNames?.of(value.toUpperCase()) ?? value.toUpperCase();
  } catch {
    return humanize(value);
  }
}

const EARNINGS_ENTRY_TR: Record<string, string> = {
  call_earning: 'Görüşme kazancı',
  gift_earning: 'Hediye kazancı',
  post_earning: 'Gönderi kazancı',
  adjustment: 'Yönetici düzeltmesi',
  reversal: 'Ters kayıt',
};

const EARNINGS_ENTRY_EN: Record<string, string> = {
  call_earning: 'Call earning',
  gift_earning: 'Gift earning',
  post_earning: 'Post earning',
  adjustment: 'Admin adjustment',
  reversal: 'Reversal',
};

export function entryLabel(value: string | null | undefined, lang: Lang = 'tr'): string {
  if (!value) return '—';
  if (lang === 'tr') return coinEntry(value).label === value ? humanize(value) : coinEntry(value).label;
  return ENTRY_EN[value] ?? humanize(value);
}

export function earningsEntryLabel(
  value: string | null | undefined,
  lang: Lang = 'tr',
): string {
  if (!value) return '—';
  if (lang === 'tr') return EARNINGS_ENTRY_TR[value] ?? humanize(value);
  return EARNINGS_ENTRY_EN[value] ?? humanize(value);
}

function callStatusLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return callStatus(value).label;
  return CALL_STATUS_EN[value] ?? humanize(value);
}

function earningsStatusLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return earningsStatus(value).label;
  return EARNINGS_STATUS_EN[value] ?? humanize(value);
}

function accountStatusLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return accountStatus(value).label;
  return ACCOUNT_EN[value] ?? humanize(value);
}

function roleLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return roleLabel(value);
  return ROLE_EN[value] ?? humanize(value);
}

function rarityLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return giftRarityLabel(value);
  return RARITY_EN[value] ?? humanize(value);
}

function frameRarityLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return frameRarityLabel(value);
  return RARITY_EN[value] ?? humanize(value);
}

function packageLabelLang(
  code: string | null | undefined,
  name: string | null | undefined,
  lang: Lang,
): string {
  if (lang === 'tr') return packageLabel(code, name);
  if (name && name.trim()) return name;
  if (!code) return '—';
  return PACKAGE_EN[code] ?? humanize(code);
}

function providerLabelLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return paymentProviderLabel(value);
  const key = value.trim().toLowerCase();
  if (key === 'apple' || key === 'app_store' || key === 'apple_app_store') return 'App Store';
  if (key === 'google_play') return 'Google Play';
  if (key === 'manual') return 'Manual';
  if (key === 'bank_transfer') return 'Bank transfer';
  if (key === 'simulator') return 'Test environment';
  return humanize(value);
}

function paymentStatusLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return paymentStatus(value).label;
  const map: Record<string, string> = {
    pending: 'Pending',
    requires_action: 'Action required',
    paid: 'Paid',
    failed: 'Failed',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  };
  return map[value] ?? humanize(value);
}

function starRewardTypeLang(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  if (lang === 'tr') return starRewardTypeLabel(value);
  const map: Record<string, string> = {
    coins: 'Coin reward',
    badge: 'Badge',
    featured: 'Feature placement',
  };
  return map[value] ?? humanize(value);
}

export function personLabel(row: {
  counterparty_id?: string | null;
  counterparty_username?: string | null;
  counterparty_name?: string | null;
}): string | null {
  if (!row.counterparty_id && !row.counterparty_username) return null;
  const name = row.counterparty_name ?? row.counterparty_username;
  return name ? `${name} (@${row.counterparty_username ?? '—'})` : null;
}

function peerLabel(
  name: string | null | undefined,
  username: string | null | undefined,
): string {
  if (!username) return '—';
  return name && name !== username ? `${name} (@${username})` : `@${username}`;
}

export function durationText(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/* -------------------------------------------------- defter satırı açıklama */

export interface EntryDetail {
  title: string;
  meta: string[];
  amount: number;
}

function describeLedger(row: LedgerRow, lang: Lang): EntryDetail {
  const meta: string[] = [];
  const tr = lang === 'tr';
  let title = entryLabel(row.entry_type, lang);

  switch (row.entry_type) {
    case 'purchase':
    case 'bonus':
    case 'refund': {
      const pkg = packageLabelLang(row.package_code, row.package_name, lang);
      if (pkg && pkg !== '—') title = `${title} · ${pkg}`;
      if (row.payment_amount_minor !== null) {
        meta.push(
          `${tr ? 'Ödeme' : 'Payment'}: ${formatMoneyMinor(
            row.payment_amount_minor,
            row.payment_currency ?? 'USD',
          )}${row.payment_provider ? ` · ${providerLabelLang(row.payment_provider, lang)}` : ''}`,
        );
      }
      if (row.payment_status) {
        meta.push(
          `${tr ? 'Ödeme durumu' : 'Payment status'}: ${paymentStatusLang(
            row.payment_status,
            lang,
          )}`,
        );
      }
      if (row.payment_refunded_minor) {
        meta.push(
          `${tr ? 'İade edilen' : 'Refunded'}: ${formatMoneyMinor(
            row.payment_refunded_minor,
            row.payment_currency ?? 'USD',
          )}`,
        );
      }
      break;
    }
    case 'call_spend': {
      const peer = personLabel(row);
      if (peer) title = `${title} · ${peer}`;
      if (row.call_duration_seconds !== null) {
        meta.push(
          tr
            ? `Süre ${durationText(row.call_duration_seconds)} · faturalanan ${formatNumber(
                row.call_billed_seconds ?? 0,
              )} sn`
            : `Duration ${durationText(row.call_duration_seconds)} · billed ${formatNumber(
                row.call_billed_seconds ?? 0,
              )} s`,
        );
      }
      if (row.call_charged_coins !== null) {
        meta.push(
          `${tr ? 'Görüşme ücreti' : 'Call charge'}: ${formatNumber(row.call_charged_coins)} coin`,
        );
      }
      break;
    }
    case 'task_reward': {
      title = `${title} · ${row.task_title ?? (tr ? 'Görev' : 'Task')}`;
      if (row.task_coins !== null) {
        meta.push(`${tr ? 'Tanımlı ödül' : 'Defined reward'}: ${formatNumber(row.task_coins)} coin`);
      }
      if (row.task_flagged) meta.push(tr ? 'Görev işaretlendi' : 'Task flagged');
      break;
    }
    case 'frame_purchase': {
      const name = (tr ? row.frame_name_tr : row.frame_name_en) ?? row.frame_name_tr ?? '—';
      title = `${title} · ${name}`;
      if (row.frame_rarity) {
        meta.push(`${tr ? 'Nadirlik' : 'Rarity'}: ${frameRarityLang(row.frame_rarity, lang)}`);
      }
      break;
    }
    case 'star_reward': {
      title = `${title} · ${row.star_contest_title ?? (tr ? 'Yarışma' : 'Contest')}`;
      if (row.star_reward_rank !== null) {
        meta.push(`${tr ? 'Sıra' : 'Rank'}: ${row.star_reward_rank}`);
      }
      if (row.star_reward_type) {
        meta.push(
          `${tr ? 'Ödül türü' : 'Reward type'}: ${starRewardTypeLang(row.star_reward_type, lang)}`,
        );
      }
      break;
    }
    case 'gift_spend': {
      const name = (tr ? row.gift_name_tr : row.gift_name_en) ?? row.gift_name_tr ?? '—';
      title = `${title} · ${name}`;
      if (row.gift_rarity) {
        meta.push(`${tr ? 'Nadirlik' : 'Rarity'}: ${rarityLabelLang(row.gift_rarity, lang)}`);
      }
      const peer = personLabel(row);
      if (peer) meta.push(`${tr ? 'Alıcı' : 'Recipient'}: ${peer}`);
      if (row.gift_quantity && row.gift_quantity > 1) {
        meta.push(`${tr ? 'Adet' : 'Quantity'}: ${row.gift_quantity}`);
      }
      if (row.gift_call_id) {
        meta.push(tr ? 'Görüşme sırasında gönderildi' : 'Sent during a call');
      } else if (row.gift_post_id) {
        meta.push(tr ? 'Gönderiye gönderildi' : 'Sent with a post');
      }
      break;
    }
    case 'admin_adjustment': {
      if (row.adjustment_reason) {
        meta.push(`${tr ? 'Gerekçe' : 'Reason'}: ${row.adjustment_reason}`);
      }
      if (row.adjustment_actor_username) {
        meta.push(`${tr ? 'İşlemi yapan' : 'Performed by'}: @${row.adjustment_actor_username}`);
      }
      break;
    }
    default:
      break;
  }

  return { title, meta, amount: row.delta };
}

export function describeLedgerEntry(row: LedgerRow): EntryDetail {
  return describeLedger(row, 'tr');
}

export function giftName(row: GiftRow, lang: Lang): string {
  const name = lang === 'tr' ? row.gift_name_tr : row.gift_name_en;
  return name ?? row.gift_name_tr ?? row.gift_name_en ?? row.gift_id;
}

export function directionLabel(
  direction: 'outgoing' | 'incoming' | 'sent' | 'received',
  lang: Lang,
): string {
  const map = {
    tr: {
      outgoing: 'Giden',
      incoming: 'Gelen',
      sent: 'Gönderdiği',
      received: 'Aldığı',
    },
    en: {
      outgoing: 'Outgoing',
      incoming: 'Incoming',
      sent: 'Sent',
      received: 'Received',
    },
  } as const;
  return map[lang][direction];
}

export function callStatusText(value: string | null | undefined): string {
  return callStatus(value).label;
}

export function earningsStatusText(value: string | null | undefined): string {
  return earningsStatus(value).label;
}

/* ------------------------------------------------------------------ PDF */

const PDF_BRAND = '#5b45e0';
const PDF_INK = '#191821';
const PDF_MUTED = '#736f7e';
const PDF_LINE = '#e8e4dc';
const PDF_SOFT = '#fbfaf7';

interface PdfStrings {
  title: string;
  confidential: string;
  created: string;
  identity: string;
  coinWallet: string;
  earningsWallet: string;
  callsTitle: string;
  giftsTitle: string;
  earningsTitle: string;
  ledgerTitle: string;
  summaryTitle: string;
  period: string;
  allTime: string;
  footer: string;
  readOnlyNote: string;
  truncatedNote: string;
  name: string;
  username: string;
  email: string;
  emailHidden: string;
  accountStatus: string;
  userId: string;
  role: string;
  countryLanguage: string;
  birthDate: string;
  registered: string;
  lastSeen: string;
  online: string;
  emailVerified: string;
  notVerified: string;
  purchased: string;
  bonus: string;
  availableTotal: string;
  spent: string;
  pending: string;
  available: string;
  inTransaction: string;
  withdrawn: string;
  currency: string;
  updated: string;
  callsTotal: string;
  outgoing: string;
  incoming: string;
  completed: string;
  totalDuration: string;
  coinsSpent: string;
  shortfall: string;
  giftsSent: string;
  giftsReceived: string;
  giftCount: string;
  giftCoins: string;
  ledgerIn: string;
  ledgerOut: string;
  ledgerNet: string;
  ledgerCount: string;
  earningsCount: string;
  gross: string;
  commission: string;
  net: string;
  date: string;
  direction: string;
  peer: string;
  status: string;
  duration: string;
  billed: string;
  charged: string;
  share: string;
  gift: string;
  quantity: string;
  totalCoins: string;
  context: string;
  type: string;
  change: string;
  balance: string;
  description: string;
  callContext: string;
  postContext: string;
  noCalls: string;
  noGifts: string;
  noEarnings: string;
  noLedger: string;
  noPermission: string;
  rangeLabel: string;
  from: string;
  to: string;
  today: string;
  start: string;
}

const PDF_STRINGS: Record<Lang, PdfStrings> = {
  tr: {
    title: 'Kullanıcı Raporu',
    confidential: 'GİZLİ',
    created: 'Oluşturma',
    identity: 'Kimlik bilgileri',
    coinWallet: 'Coin cüzdanı',
    earningsWallet: 'Kazanç cüzdanı',
    callsTitle: 'Görüşmeler',
    giftsTitle: 'Hediyeler',
    earningsTitle: 'Kazanç hareketleri',
    ledgerTitle: 'Coin hareketleri',
    summaryTitle: 'Dönem özeti',
    period: 'Dönem',
    allTime: 'Tüm zamanlar',
    footer: 'SIGO yönetim paneli · Salt okunur kullanıcı raporu',
    readOnlyNote:
      'Bu rapor salt okunur kayıtlardan üretilmiştir; bakiye, defter veya işlem kaydı değiştirmez.',
    truncatedNote:
      'Listelerde yalnızca en yeni kayıtlar yer alır; toplamlar tüm dönemi kapsar. Daha fazlası için tarih aralığını daraltın.',
    name: 'Ad soyad',
    username: 'Kullanıcı adı',
    email: 'E-posta',
    emailHidden: 'Görüntüleme yetkisi yok',
    accountStatus: 'Hesap durumu',
    userId: 'Kullanıcı ID',
    role: 'Rol',
    countryLanguage: 'Ülke / dil',
    birthDate: 'Doğum tarihi',
    registered: 'Kayıt',
    lastSeen: 'Son görülme',
    online: 'Çevrimiçi',
    emailVerified: 'E-posta doğrulama',
    notVerified: 'Doğrulanmadı',
    purchased: 'Satın alınan',
    bonus: 'Bonus',
    availableTotal: 'Kullanılabilir toplam',
    spent: 'Harcanan',
    pending: 'Bekleyen kazanç',
    available: 'Çekilebilir',
    inTransaction: 'İşlemde',
    withdrawn: 'Çekilen',
    currency: 'Para birimi',
    updated: 'Son güncelleme',
    callsTotal: 'Görüşme',
    outgoing: 'Giden',
    incoming: 'Gelen',
    completed: 'Tamamlanan',
    totalDuration: 'Toplam süre',
    coinsSpent: 'Harcanan coin',
    shortfall: 'Eksik kalan coin',
    giftsSent: 'Gönderilen hediye',
    giftsReceived: 'Alınan hediye',
    giftCount: 'Adet',
    giftCoins: 'Hediye coini',
    ledgerIn: 'Toplam giriş',
    ledgerOut: 'Toplam çıkış',
    ledgerNet: 'Net akış',
    ledgerCount: 'Hareket',
    earningsCount: 'Kazanç kaydı',
    gross: 'Brüt',
    commission: 'Komisyon',
    net: 'Net',
    date: 'Tarih',
    direction: 'Yön',
    peer: 'Karşı taraf',
    status: 'Durum',
    duration: 'Süre',
    billed: 'Faturalanan',
    charged: 'Harcanan coin',
    share: 'Kazanç payı',
    gift: 'Hediye',
    quantity: 'Adet',
    totalCoins: 'Toplam coin',
    context: 'Bağlam',
    type: 'Tür',
    change: 'Değişim',
    balance: 'Bakiye',
    description: 'Açıklama',
    callContext: 'Görüşme içinde',
    postContext: 'Gönderiye',
    noCalls: 'Bu dönemde görüşme yok.',
    noGifts: 'Bu dönemde hediye yok.',
    noEarnings: 'Bu dönemde kazanç kaydı yok.',
    noLedger: 'Bu dönemde coin hareketi yok.',
    noPermission: 'Bu bölümü görüntüleme yetkiniz yok.',
    rangeLabel: 'Aralık',
    from: 'Başlangıç',
    to: 'Bitiş',
    today: 'Bugün',
    start: 'Başlangıç',
  },
  en: {
    title: 'User Report',
    confidential: 'CONFIDENTIAL',
    created: 'Generated',
    identity: 'Identity',
    coinWallet: 'Coin wallet',
    earningsWallet: 'Earnings wallet',
    callsTitle: 'Calls',
    giftsTitle: 'Gifts',
    earningsTitle: 'Earnings history',
    ledgerTitle: 'Coin movements',
    summaryTitle: 'Period summary',
    period: 'Period',
    allTime: 'All time',
    footer: 'SIGO admin panel · Read-only user report',
    readOnlyNote:
      'This report is generated from read-only records; it does not change balances, ledgers or transactions.',
    truncatedNote:
      'Lists contain only the newest records; totals cover the full period. Narrow the date range to see more.',
    name: 'Full name',
    username: 'Username',
    email: 'Email',
    emailHidden: 'No permission to view',
    accountStatus: 'Account status',
    userId: 'User ID',
    role: 'Role',
    countryLanguage: 'Country / language',
    birthDate: 'Date of birth',
    registered: 'Registered',
    lastSeen: 'Last seen',
    online: 'Online',
    emailVerified: 'Email verification',
    notVerified: 'Not verified',
    purchased: 'Purchased',
    bonus: 'Bonus',
    availableTotal: 'Available total',
    spent: 'Spent',
    pending: 'Pending earnings',
    available: 'Available',
    inTransaction: 'In transaction',
    withdrawn: 'Withdrawn',
    currency: 'Currency',
    updated: 'Last updated',
    callsTotal: 'Calls',
    outgoing: 'Outgoing',
    incoming: 'Incoming',
    completed: 'Completed',
    totalDuration: 'Total duration',
    coinsSpent: 'Coins spent',
    shortfall: 'Coin shortfall',
    giftsSent: 'Gifts sent',
    giftsReceived: 'Gifts received',
    giftCount: 'Count',
    giftCoins: 'Gift coins',
    ledgerIn: 'Total in',
    ledgerOut: 'Total out',
    ledgerNet: 'Net flow',
    ledgerCount: 'Movements',
    earningsCount: 'Earnings entries',
    gross: 'Gross',
    commission: 'Commission',
    net: 'Net',
    date: 'Date',
    direction: 'Direction',
    peer: 'Counterparty',
    status: 'Status',
    duration: 'Duration',
    billed: 'Billed',
    charged: 'Coins spent',
    share: 'Earnings share',
    gift: 'Gift',
    quantity: 'Qty',
    totalCoins: 'Total coins',
    context: 'Context',
    type: 'Type',
    change: 'Change',
    balance: 'Balance',
    description: 'Description',
    callContext: 'During call',
    postContext: 'With post',
    noCalls: 'No calls in this period.',
    noGifts: 'No gifts in this period.',
    noEarnings: 'No earnings in this period.',
    noLedger: 'No coin movements in this period.',
    noPermission: 'You do not have permission to view this section.',
    rangeLabel: 'Range',
    from: 'From',
    to: 'To',
    today: 'Today',
    start: 'Start',
  },
};

function pdfDate(iso: string | null | undefined, withTime = true): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  if (!withTime) return `${day}.${month}.${year}`;
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hour}:${minute}`;
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${formatNumber(value)}`;
}

function sectionTitle(text: string): Record<string, unknown> {
  return { text, fontSize: 11, bold: true, color: PDF_INK, margin: [0, 16, 0, 6] };
}

function statCell(label: string, value: string): Record<string, unknown> {
  return {
    stack: [
      { text: label, fontSize: 8, color: PDF_MUTED },
      { text: value, fontSize: 13, bold: true, color: PDF_INK, margin: [0, 2, 0, 0] },
    ],
    margin: [9, 8, 9, 8],
    fillColor: PDF_SOFT,
  };
}

function statRow(cells: Record<string, unknown>[]): Record<string, unknown> {
  return {
    table: { widths: cells.map(() => '*'), body: [cells] },
    layout: {
      hLineColor: () => PDF_LINE,
      vLineColor: () => PDF_LINE,
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 0,
    },
  };
}

function tableLayout(headerFill = PDF_BRAND): Record<string, unknown> {
  return {
    fillColor: (rowIndex: number) =>
      rowIndex === 0 ? headerFill : rowIndex % 2 === 0 ? '#faf9f6' : null,
    hLineColor: () => PDF_LINE,
    vLineColor: () => PDF_LINE,
    hLineWidth: () => 0.3,
    vLineWidth: () => 0,
    paddingLeft: () => 4,
    paddingRight: () => 4,
    paddingTop: () => 3.5,
    paddingBottom: () => 3.5,
  };
}

function minutesText(seconds: number): string {
  return durationText(seconds);
}

export function buildUserReportPdfDefinition(
  report: UserReport,
  lang: Lang = 'tr',
  /** Önden çözülmüş `avatar URL'i → data URL` eşlemesi (pdfmake gömülü görüntü ister). */
  images: Map<string, string> = new Map(),
): Record<string, unknown> {
  const s = PDF_STRINGS[lang];
  const identity = report.identity;
  const avatar = (url: string | null | undefined): string | null =>
    url ? (images.get(url.trim()) ?? null) : null;
  const personNode = (label: string, url: string | null | undefined, bold = false) => {
    const image = avatar(url);
    if (!image) return { text: label, fontSize: 7.5, bold: bold || undefined };
    return {
      columns: [
        { width: 13, image, fit: [13, 13] },
        { width: '*', text: label, fontSize: 7.5, bold: bold || undefined, margin: [3, 0, 0, 0] },
      ],
    };
  };
  const name =
    [identity.first_name, identity.last_name].filter(Boolean).join(' ') ||
    identity.display_name ||
    identity.username;
  const wallet = report.wallet;
  const ew = report.earnings_wallet;
  const currency = ew.currency || 'USD';
  const summary = report.summary;

  const identityRows: unknown[][] = [
    [
      { text: s.name, fontSize: 8, color: PDF_MUTED },
      { text: name, fontSize: 10, bold: true },
      { text: s.username, fontSize: 8, color: PDF_MUTED },
      { text: `@${identity.username}`, fontSize: 10, bold: true },
    ],
    [
      { text: s.email, fontSize: 8, color: PDF_MUTED },
      { text: identity.email ?? s.emailHidden, fontSize: 9 },
      { text: s.accountStatus, fontSize: 8, color: PDF_MUTED },
      { text: accountStatusLabelLang(identity.status, lang), fontSize: 9 },
    ],
    [
      { text: s.userId, fontSize: 8, color: PDF_MUTED },
      { text: identity.user_id, fontSize: 8 },
      { text: s.role, fontSize: 8, color: PDF_MUTED },
      { text: roleLabelLang(identity.role, lang), fontSize: 9 },
    ],
    [
      { text: s.countryLanguage, fontSize: 8, color: PDF_MUTED },
      {
        text: `${countryLabelLang(identity.country_code, lang)} / ${languageLabelLang(
          identity.language,
          lang,
        )}`,
        fontSize: 9,
      },
      { text: s.birthDate, fontSize: 8, color: PDF_MUTED },
      { text: pdfDate(identity.birth_date, false), fontSize: 9 },
    ],
    [
      { text: s.registered, fontSize: 8, color: PDF_MUTED },
      { text: pdfDate(identity.created_at), fontSize: 9 },
      { text: s.lastSeen, fontSize: 8, color: PDF_MUTED },
      {
        text: identity.online ? s.online : pdfDate(identity.last_seen_at),
        fontSize: 9,
      },
    ],
    [
      { text: s.emailVerified, fontSize: 8, color: PDF_MUTED },
      {
        text: identity.email_confirmed_at ? pdfDate(identity.email_confirmed_at) : s.notVerified,
        fontSize: 9,
      },
      { text: s.updated, fontSize: 8, color: PDF_MUTED },
      { text: pdfDate(wallet.updated_at), fontSize: 9 },
    ],
  ];

  const rangeText =
    report.filters.from || report.filters.to
      ? `${report.filters.from ? pdfDate(report.filters.from, false) : s.start} – ${
          report.filters.to ? pdfDate(report.filters.to, false) : s.today
        }`
      : s.allTime;

  const header = (labels: string[]) => [
    ...labels.map((label) => ({
      text: label,
      bold: true,
      fontSize: 7.5,
      color: '#ffffff',
    })),
  ];

  const callsRows: unknown[][] =
    report.calls.length === 0
      ? [[{ text: s.noCalls, fontSize: 8, color: PDF_MUTED, colSpan: 8 }, {}, {}, {}, {}, {}, {}, {}]]
      : [
          header([
            s.date,
            s.direction,
            s.peer,
            s.status,
            s.duration,
            s.billed,
            s.charged,
            s.share,
          ]),
          ...report.calls.map((row) => [
            { text: pdfDate(row.created_at), fontSize: 7.5, color: PDF_MUTED },
            { text: directionLabel(row.direction, lang), fontSize: 7.5 },
            personNode(peerLabel(row.peer_name, row.peer_username), row.peer_avatar_url, true),
            { text: callStatusLabelLang(row.status, lang), fontSize: 7.5 },
            { text: durationText(row.duration_seconds), fontSize: 7.5, alignment: 'right' },
            { text: formatNumber(row.billed_seconds ?? 0), fontSize: 7.5, alignment: 'right' },
            {
              text: row.charged_coins === null ? '—' : formatNumber(row.charged_coins),
              fontSize: 7.5,
              alignment: 'right',
            },
            {
              text:
                row.direction === 'incoming' && row.earnings_status
                  ? earningsStatusLabelLang(row.earnings_status, lang)
                  : '—',
              fontSize: 7.5,
            },
          ]),
        ];

  const giftRows: unknown[][] =
    report.gifts.length === 0
      ? [[{ text: s.noGifts, fontSize: 8, color: PDF_MUTED, colSpan: 7 }, {}, {}, {}, {}, {}, {}]]
      : [
          header([
            s.date,
            s.direction,
            s.gift,
            s.quantity,
            s.totalCoins,
            s.peer,
            s.context,
          ]),
          ...report.gifts.map((row) => [
            { text: pdfDate(row.created_at), fontSize: 7.5, color: PDF_MUTED },
            { text: directionLabel(row.direction, lang), fontSize: 7.5 },
            { text: giftName(row, lang), fontSize: 7.5, bold: true },
            { text: formatNumber(row.quantity), fontSize: 7.5, alignment: 'right' },
            { text: formatNumber(row.total_coins), fontSize: 7.5, alignment: 'right' },
            { text: peerLabel(row.peer_name, row.peer_username), fontSize: 7.5 },
            {
              text: row.call_id ? s.callContext : row.post_id ? s.postContext : '—',
              fontSize: 7.5,
            },
          ]),
        ];

  const earningsRows: unknown[][] =
    report.earnings.length === 0
      ? [[{ text: s.noEarnings, fontSize: 8, color: PDF_MUTED, colSpan: 6 }, {}, {}, {}, {}, {}]]
      : [
          header([s.date, s.type, s.gross, s.commission, s.net, s.status]),
          ...report.earnings.map((row) => [
            { text: pdfDate(row.created_at), fontSize: 7.5, color: PDF_MUTED },
            { text: earningsEntryLabel(row.entry_type, lang), fontSize: 7.5 },
            { text: formatMoneyMinor(row.gross_minor), fontSize: 7.5, alignment: 'right' },
            { text: formatMoneyMinor(row.commission_minor), fontSize: 7.5, alignment: 'right' },
            { text: formatMoneyMinor(row.net_minor), fontSize: 7.5, alignment: 'right' },
            { text: earningsStatusLabelLang(row.status, lang), fontSize: 7.5 },
          ]),
        ];

  const ledgerRows: unknown[][] =
    report.ledger.length === 0
      ? [[{ text: s.noLedger, fontSize: 8, color: PDF_MUTED, colSpan: 5 }, {}, {}, {}, {}]]
      : [
          header([s.date, s.type, s.change, s.balance, s.description]),
          ...report.ledger.map((row) => {
            const detail = describeLedger(row, lang);
            return [
              { text: pdfDate(row.created_at), fontSize: 7.5, color: PDF_MUTED },
              { text: entryLabel(row.entry_type, lang), fontSize: 7.5 },
              {
                text: signed(row.delta),
                fontSize: 8,
                bold: true,
                alignment: 'right',
                color: row.delta >= 0 ? '#0f8f6c' : '#c23b3b',
              },
              { text: formatNumber(row.balance_after), fontSize: 7.5, alignment: 'right' },
              {
                text: [detail.title, ...detail.meta].join(' · '),
                fontSize: 7.5,
              },
            ];
          }),
        ];

  const content: Record<string, unknown>[] = [
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'SIGO', fontSize: 18, bold: true, color: PDF_BRAND },
            { text: s.title, fontSize: 13, bold: true, margin: [0, 2, 0, 0] },
          ],
        },
        {
          width: 'auto',
          alignment: 'right',
          stack: [
            {
              text: s.confidential,
              fontSize: 8,
              bold: true,
              color: '#c23b3b',
              characterSpacing: 1,
            },
            {
              text: `${s.created}: ${pdfDate(new Date().toISOString())}`,
              fontSize: 8,
              color: PDF_MUTED,
              margin: [0, 2, 0, 0],
            },
            {
              text: `${s.rangeLabel}: ${rangeText}`,
              fontSize: 8,
              color: PDF_MUTED,
              margin: [0, 2, 0, 0],
            },
          ],
        },
      ],
      margin: [0, 0, 0, 18],
    },
    {
      canvas: [{ type: 'line', x1: 0, y1: 0, x2: 523, y2: 0, lineWidth: 0.8, lineColor: PDF_LINE }],
      margin: [0, 0, 0, 14],
    },
    ...(avatar(identity.avatar_url)
      ? [
          {
            columns: [
              { width: 60, image: avatar(identity.avatar_url), fit: [60, 60] },
              {
                width: '*',
                margin: [10, 0, 0, 0],
                stack: [
                  { text: name, fontSize: 19, bold: true },
                  {
                    text: `@${identity.username} · ${identity.email ?? s.emailHidden}`,
                    fontSize: 9.5,
                    color: PDF_MUTED,
                    margin: [0, 2, 0, 0],
                  },
                ],
              },
            ],
            margin: [0, 0, 0, 10],
          },
        ]
      : [
          { text: name, fontSize: 19, bold: true },
          {
            text: `@${identity.username} · ${identity.email ?? s.emailHidden}`,
            fontSize: 9.5,
            color: PDF_MUTED,
            margin: [0, 2, 0, 10],
          },
        ]),
    {
      table: { widths: [82, '*', 92, '*'], body: identityRows },
      layout: {
        hLineWidth: () => 0,
        vLineWidth: () => 0,
        paddingLeft: () => 0,
        paddingRight: () => 8,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    },
    sectionTitle(s.summaryTitle),
    statRow([
      statCell(s.ledgerIn, formatNumber(summary.ledger.total_in)),
      statCell(s.ledgerOut, formatNumber(summary.ledger.total_out)),
      statCell(s.ledgerNet, signed(summary.ledger.net)),
      statCell(s.ledgerCount, formatNumber(summary.ledger.ledger_count)),
    ]),
    statRow([
      statCell(
        s.callsTotal,
        summary.calls ? formatNumber(summary.calls.total) : '—',
      ),
      statCell(
        s.totalDuration,
        summary.calls ? minutesText(summary.calls.seconds) : '—',
      ),
      statCell(s.coinsSpent, summary.calls ? formatNumber(summary.calls.coins_spent) : '—'),
      statCell(s.giftsSent, formatNumber(summary.gifts.sent_count)),
      statCell(s.giftsReceived, formatNumber(summary.gifts.received_count)),
    ]),
    sectionTitle(s.coinWallet),
    statRow([
      statCell(s.purchased, formatNumber(wallet.purchased_coins)),
      statCell(s.bonus, formatNumber(wallet.bonus_coins)),
      statCell(s.availableTotal, formatNumber(wallet.total_coins)),
      statCell(s.spent, formatNumber(wallet.spent_coins)),
    ]),
    sectionTitle(s.earningsWallet),
    statRow([
      statCell(s.pending, formatMoneyMinor(ew.pending_minor, currency)),
      statCell(s.available, formatMoneyMinor(ew.available_minor, currency)),
      statCell(s.inTransaction, formatMoneyMinor(ew.in_transaction_minor, currency)),
      statCell(s.withdrawn, formatMoneyMinor(ew.withdrawn_minor, currency)),
    ]),
    statRow([
      statCell(
        s.earningsCount,
        summary.earnings ? formatNumber(summary.earnings.count) : '—',
      ),
      statCell(
        s.gross,
        summary.earnings ? formatMoneyMinor(summary.earnings.gross_minor) : '—',
      ),
      statCell(
        s.commission,
        summary.earnings ? formatMoneyMinor(summary.earnings.commission_minor) : '—',
      ),
      statCell(
        s.net,
        summary.earnings ? formatMoneyMinor(summary.earnings.net_minor) : '—',
      ),
      statCell(
        s.giftCoins,
        `${formatNumber(summary.gifts.sent_coins)} / ${formatNumber(summary.gifts.received_coins)}`,
      ),
    ]),
  ];

  if (report.permissions.calls) {
    content.push(
      { ...sectionTitle(`${s.callsTitle} (${formatNumber(report.calls.length)})`), pageBreak: 'before' },
      {
        table: {
          headerRows: 1,
          widths: [66, 46, '*', 58, 42, 44, 48, 58],
          body: callsRows,
        },
        layout: tableLayout(),
      },
    );
  }

  content.push(
    sectionTitle(`${s.giftsTitle} (${formatNumber(report.gifts.length)})`),
    {
      table: {
        headerRows: 1,
        widths: [66, 46, '*', 34, 56, '*', 58],
        body: giftRows,
      },
      layout: tableLayout(),
    },
  );

  if (report.permissions.earnings) {
    content.push(
      sectionTitle(`${s.earningsTitle} (${formatNumber(report.earnings.length)})`),
      {
        table: {
          headerRows: 1,
          widths: [66, '*', 62, 62, 62, 74],
          body: earningsRows,
        },
        layout: tableLayout(),
      },
    );
  }

  content.push(
    { ...sectionTitle(`${s.ledgerTitle} (${formatNumber(report.ledger.length)})`), pageBreak: 'before' },
    {
      table: {
        headerRows: 1,
        widths: [70, 78, 46, 48, '*'],
        body: ledgerRows,
      },
      layout: tableLayout(),
    },
    { text: s.readOnlyNote, fontSize: 7.5, color: PDF_MUTED, margin: [0, 10, 0, 0] },
    ...(report.calls.length >= report.limit ||
    report.gifts.length >= report.limit ||
    report.earnings.length >= report.limit ||
    report.ledger.length >= report.limit
      ? [{ text: s.truncatedNote, fontSize: 7.5, color: PDF_MUTED, margin: [0, 3, 0, 0] }]
      : []),
  );

  return {
    pageSize: 'A4',
    pageMargins: [36, 34, 36, 42],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: PDF_INK, lineHeight: 1.25 },
    footer: (currentPage: number, pageCount: number) => ({
      margin: [36, 12, 36, 0],
      columns: [
        { text: s.footer, fontSize: 7.5, color: PDF_MUTED },
        {
          text: `${currentPage} / ${pageCount}`,
          fontSize: 7.5,
          color: PDF_MUTED,
          alignment: 'right',
        },
      ],
    }),
    content,
  };
}

export async function downloadUserReportPdf(
  report: UserReport,
  lang: Lang = 'tr',
): Promise<void> {
  // Avatarlar iki boyutta: başlıkta 64 px, görüşme satırlarında 26 px.
  const images = await resolvePdfImages([report.identity.avatar_url], 64);
  const peerImages = await resolvePdfImages(
    report.calls.map((row) => row.peer_avatar_url),
    26,
  );
  for (const [url, dataUrl] of peerImages) images.set(url, dataUrl);
  const definition = buildUserReportPdfDefinition(report, lang, images);
  const pdfMakeModule = await import('pdfmake/build/pdfmake');
  const fontsModule = await import('pdfmake/build/vfs_fonts');
  const pdfMake = (pdfMakeModule as unknown as { default?: unknown }).default ?? pdfMakeModule;
  const fonts = (fontsModule as unknown as { default?: unknown }).default ?? fontsModule;
  const api = pdfMake as {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    createPdf(definition: Record<string, unknown>): { download(filename?: string): void };
  };
  api.addVirtualFileSystem(fonts as Record<string, string>);

  const safeUsername = report.identity.username.replace(/[^a-z0-9_-]+/gi, '-');
  const stamp = new Date();
  const datePart = `${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(
    2,
    '0',
  )}${String(stamp.getDate()).padStart(2, '0')}`;
  const filename =
    lang === 'en'
      ? `sigo-user-report-${safeUsername}-${datePart}.pdf`
      : `sigo-kullanici-raporu-${safeUsername}-${datePart}.pdf`;
  api.createPdf(definition).download(filename);
}
