/**
 * "Güncel Cüzdan Coin" sayfasının veri katmanı.
 *
 * Kaynak: supabase/migrations/20270228590000_wallet_transparency_queries.sql
 * Her iki fonksiyon da tek bir jsonb nesnesi döner; anahtarlar burada birebir
 * tiplenmiştir ki tablo/PDF sütunları sunucu çıktısıyla çelişmesin.
 */
import { rpc } from './rpc';
import { formatCoins, formatDateTime, formatMoneyMinor, formatNumber } from './format';
import {
  coinKindLabel,
  countryLabel,
  earningsStatus,
  frameRarityLabel,
  giftRarityLabel,
  paymentProviderLabel,
  callStatus,
} from './labels';
import { durationText, entryLabel, personLabel } from './userReport';
import type { FinanceReportDoc, PdfTableCell, PdfTable } from '../pages/finance-center/financeCenterPdf';

/* ------------------------------------------------------------------ tipler */

export interface CoinBalanceRow {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string | null;
  created_at: string | null;
  last_seen_at: string | null;
  online: boolean;
  total_coins: number;
  purchased_coins: number;
  bonus_coins: number;
  lifetime_spent_coins: number;
  wallet_updated_at: string | null;
  earnings_available_minor: number;
  earnings_pending_minor: number;
  earnings_withdrawn_minor: number;
  earnings_currency: string | null;
  rank: number;
}

export interface CoinBalanceStats {
  total_count?: number;
  positive_count?: number;
  coins_in_circulation?: number;
  purchased_total?: number;
  bonus_total?: number;
  lifetime_spent_total?: number;
  top_balance?: number;
}

export interface BalanceFilters {
  search?: string | null;
  country?: string | null;
  status?: string | null;
  onlyPositive?: boolean;
  sort?: SortKey;
  limit?: number;
  offset?: number;
}

export type SortKey =
  | 'coins_desc'
  | 'coins_asc'
  | 'purchased_desc'
  | 'bonus_desc'
  | 'spent_desc'
  | 'earnings_desc'
  | 'recent_desc';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'coins_desc', label: 'Coin (çok → az)' },
  { value: 'coins_asc', label: 'Coin (az → çok)' },
  { value: 'purchased_desc', label: 'Satın alınan coin' },
  { value: 'bonus_desc', label: 'Bonus coin' },
  { value: 'spent_desc', label: 'Harcanan (ömür boyu)' },
  { value: 'earnings_desc', label: 'Kullanılabilir kazanç' },
  { value: 'recent_desc', label: 'Son cüzdan hareketi' },
];

export interface BalancesResult {
  rows: CoinBalanceRow[];
  stats: CoinBalanceStats;
  sort: SortKey;
  limit: number;
  offset: number;
  generated_at: string;
}

export interface ProvenanceIdentity {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language: string | null;
  account_status: string | null;
  created_at: string | null;
}

export interface ProvenanceWallet {
  purchased_coins: number;
  bonus_coins: number;
  total_coins: number;
  lifetime_spent_coins: number;
  updated_at: string | null;
}

export interface ProvenanceEarningsWallet {
  currency: string;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  updated_at: string | null;
}

export interface ProvenanceReconciliation {
  ledger_count?: number;
  total_in?: number;
  total_out?: number;
  net?: number;
  first_entry_at?: string | null;
  last_entry_at?: string | null;
  wallet_total?: number;
  drift?: number;
}

export interface BreakdownRow {
  entry_type: string;
  count: number;
  in_coins: number;
  out_coins: number;
  net_coins: number;
  first_at: string | null;
  last_at: string | null;
}

export interface MovementRow {
  id: string;
  entry_type: string;
  coin_kind: string;
  is_income: boolean;
  delta: number;
  balance_before: number;
  balance_after: number;
  status: string;
  created_at: string;
  idempotency_key: string | null;
  source: string;
  package_code: string | null;
  package_name: string | null;
  package_base_coins: number | null;
  package_bonus_coins: number | null;
  payment_amount_minor: number | null;
  payment_currency: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  payment_paid_at: string | null;
  payment_refunded_minor: number | null;
  call_id: string | null;
  call_status: string | null;
  call_duration_seconds: number | null;
  call_billed_seconds: number | null;
  call_charged_coins: number | null;
  call_shortfall_coins: number | null;
  call_price_per_minute: number | null;
  task_code: string | null;
  task_title: string | null;
  task_earn_role: string | null;
  task_earn_title: string | null;
  frame_code: string | null;
  frame_name: string | null;
  frame_rarity: string | null;
  gift_name: string | null;
  gift_rarity: string | null;
  gift_quantity: number | null;
  gift_unit_price: number | null;
  gift_total_coins: number | null;
  gift_post_id: string | null;
  gift_call_id: string | null;
  gift_conversation_id: string | null;
  referral_kind: string | null;
  referral_coins: number | null;
  photo_price_coins: number | null;
  voice_unlock_coins: number | null;
  star_reward_type: string | null;
  star_reward_rank: number | null;
  star_contest_title: string | null;
  adjustment_reason: string | null;
  adjustment_actor_username: string | null;
  payment_id: string | null;
  call_charge_id: string | null;
  task_reward_id: string | null;
  task_earn_reward_id: string | null;
  frame_id: string | null;
  gift_transaction_id: string | null;
  referral_reward_id: string | null;
  private_photo_id: string | null;
  call_voice_unlock_id: string | null;
  voice_unlock_call_id: string | null;
  counterparty_id: string | null;
  counterparty_username: string | null;
  counterparty_name: string | null;
  counterparty_avatar_url: string | null;
}

export interface EarningRow {
  id: string;
  created_at: string;
  entry_type: string;
  status: string;
  gross_coins: number | null;
  commission_coins: number | null;
  net_coins: number | null;
  gross_minor: number | null;
  commission_minor: number | null;
  net_minor: number | null;
  currency: string | null;
  commission_rate_bps: number | null;
  call_id: string | null;
  billed_seconds: number | null;
  peer_username: string | null;
  peer_name: string | null;
  peer_avatar_url: string | null;
}

export interface CallRow {
  id: string;
  created_at: string;
  status: string;
  direction: 'outgoing' | 'incoming' | string;
  duration_seconds: number | null;
  price_per_minute: number | null;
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
  direction: 'sent' | 'received' | string;
  gift_name: string | null;
  rarity: string | null;
  quantity: number | null;
  unit_price: number | null;
  total_coins: number | null;
  status: string;
  target: string | null;
  peer_username: string | null;
  peer_name: string | null;
}

export interface WithdrawalRow {
  id: string;
  requested_at: string;
  resolved_at: string | null;
  status: string;
  amount_minor: number;
  currency: string | null;
  provider: string | null;
  failure_reason: string | null;
}

export interface Provenance {
  identity: ProvenanceIdentity;
  wallet: ProvenanceWallet;
  earnings_wallet: ProvenanceEarningsWallet;
  reconciliation: ProvenanceReconciliation;
  breakdown: BreakdownRow[];
  movements: MovementRow[];
  earnings: EarningRow[];
  calls: CallRow[];
  gifts: GiftRow[];
  withdrawals: WithdrawalRow[];
  permissions: { calls: boolean; earnings: boolean };
  filters: { from: string | null; to: string | null };
  limit: number;
  generated_at: string;
}

/* ------------------------------------------------------------------ RPC'ler */

export function fetchBalances(filters: BalanceFilters): Promise<BalancesResult> {
  return rpc<BalancesResult>('admin_wallet_balances', {
    p_search: filters.search?.trim() ? filters.search.trim() : null,
    p_country: filters.country?.trim() ? filters.country.trim().toUpperCase() : null,
    p_status: filters.status || null,
    p_only_positive: filters.onlyPositive ?? true,
    p_sort: filters.sort ?? 'coins_desc',
    p_limit: filters.limit ?? 50,
    p_offset: filters.offset ?? 0,
  });
}

export function fetchProvenance(
  userId: string,
  range: { from?: string | null; to?: string | null; limit?: number } = {},
): Promise<Provenance> {
  return rpc<Provenance>('admin_wallet_provenance', {
    p_user_id: userId,
    p_from: range.from || null,
    p_to: range.to || null,
    p_limit: range.limit ?? 300,
  });
}

/* ------------------------------------------------------------- etiketler */

const SOURCE_LABELS: Record<string, string> = {
  coin_purchase: 'Coin paketi satın alma',
  refund: 'İade',
  bonus: 'Bonus',
  welcome_bonus: 'Hoş geldin bonusu',
  identity_reward: 'Kimlik doğrulama ödülü',
  avatar_bonus: 'Avatar ödülü',
  referral: 'Davet ödülü',
  task: 'Görev ödülü',
  task_earn: 'Görev & Kazan ödülü',
  star: 'SIGO STAR ödülü',
  call: 'Görüşme harcaması',
  voice_unlock: 'Ses açma harcaması',
  message_unlock_spend: 'Sohbet açma harcaması',
  message_unlock: 'Sohbet açma harcaması',
  gift: 'Hediye',
  frame: 'Çerçeve',
  private_photo: 'Özel fotoğraf',
  admin_adjustment: 'Yönetici düzeltmesi',
};

export function sourceLabel(source: string | null | undefined): string {
  if (!source) return '—';
  return SOURCE_LABELS[source] ?? entryLabel(source);
}

const TARGET_LABELS: Record<string, string> = {
  call: 'Görüşme',
  post: 'Gönderi',
  chat: 'Sohbet',
  profile: 'Profil',
};

export function giftTargetLabel(target: string | null | undefined): string {
  if (!target) return '—';
  return TARGET_LABELS[target] ?? target;
}

export function directionLabel(direction: string | null | undefined): string {
  if (direction === 'outgoing') return 'Arayan';
  if (direction === 'incoming') return 'Aranan';
  if (direction === 'sent') return 'Gönderilen';
  if (direction === 'received') return 'Alınan';
  return direction ?? '—';
}

/** Bir defter satırının "neden" metni: kullanıcıya tek cümleyle kaynağı anlatır. */
export function movementReason(row: MovementRow): string {
  const bits: string[] = [];
  switch (row.source) {
    case 'coin_purchase':
    case 'bonus':
    case 'refund': {
      const pkg = row.package_name ?? row.package_code;
      if (pkg) bits.push(pkg);
      if (row.package_bonus_coins) bits.push(`+${formatNumber(row.package_bonus_coins)} bonus`);
      if (row.payment_amount_minor !== null) {
        bits.push(
          `${formatMoneyMinor(row.payment_amount_minor, row.payment_currency ?? 'USD')}${
            row.payment_provider ? ` · ${paymentProviderLabel(row.payment_provider)}` : ''
          }`,
        );
      }
      if (row.payment_refunded_minor) bits.push(`iade ${formatMoneyMinor(row.payment_refunded_minor, row.payment_currency ?? 'USD')}`);
      break;
    }
    case 'call':
      if (row.counterparty_username) bits.push(`@${row.counterparty_username}`);
      if (row.call_duration_seconds !== null) bits.push(durationText(row.call_duration_seconds));
      if (row.call_billed_seconds !== null) bits.push(`${formatNumber(row.call_billed_seconds)} sn faturalı`);
      if (row.call_price_per_minute !== null) bits.push(`dk/dk ${formatNumber(row.call_price_per_minute)} coin`);
      if (row.call_shortfall_coins) bits.push(`eksik ${formatNumber(row.call_shortfall_coins)}`);
      break;
    case 'voice_unlock':
      if (row.counterparty_username) bits.push(`@${row.counterparty_username}`);
      if (row.voice_unlock_coins !== null) bits.push(`${formatNumber(row.voice_unlock_coins)} coin`);
      break;
    case 'gift':
      if (row.gift_name) bits.push(row.gift_name);
      if (row.gift_quantity && row.gift_quantity !== 1) bits.push(`x${formatNumber(row.gift_quantity)}`);
      if (row.gift_rarity) bits.push(giftRarityLabel(row.gift_rarity));
      if (row.counterparty_username) bits.push(`→ @${row.counterparty_username}`);
      break;
    case 'frame':
      if (row.frame_name ?? row.frame_code) bits.push(row.frame_name ?? row.frame_code ?? '—');
      if (row.frame_rarity) bits.push(frameRarityLabel(row.frame_rarity));
      break;
    case 'private_photo':
      if (row.counterparty_username) bits.push(`@${row.counterparty_username}`);
      if (row.photo_price_coins !== null) bits.push(`${formatNumber(row.photo_price_coins)} coin`);
      break;
    case 'task':
      if (row.task_title ?? row.task_code) bits.push(row.task_title ?? row.task_code ?? '—');
      break;
    case 'task_earn':
      if (row.task_earn_title ?? row.task_earn_role) {
        bits.push(`${row.task_earn_title ?? 'Görev'}${row.task_earn_role ? ` · ${row.task_earn_role}` : ''}`);
      }
      if (row.counterparty_username) bits.push(`@${row.counterparty_username}`);
      break;
    case 'referral':
      if (row.referral_kind) bits.push(row.referral_kind);
      if (row.referral_coins !== null) bits.push(`${formatNumber(row.referral_coins)} coin`);
      if (row.counterparty_username) bits.push(`@${row.counterparty_username}`);
      break;
    case 'star':
      if (row.star_contest_title) bits.push(row.star_contest_title);
      if (row.star_reward_rank) bits.push(`#${row.star_reward_rank}`);
      if (row.star_reward_type) bits.push(row.star_reward_type);
      break;
    case 'admin_adjustment':
      if (row.adjustment_reason) bits.push(row.adjustment_reason);
      if (row.adjustment_actor_username) bits.push(`yetkili @${row.adjustment_actor_username}`);
      break;
    default:
      break;
  }
  if (row.coin_kind && row.coin_kind !== 'purchased') bits.push(coinKindLabel(row.coin_kind));
  return bits.filter(Boolean).join(' · ') || sourceLabel(row.source);
}

/** Kiminle: görüşme/hediye/fotoğraf karşı tarafı. */
export function movementPeer(row: MovementRow): string | null {
  return personLabel({
    counterparty_username: row.counterparty_username,
    counterparty_name: row.counterparty_name,
  });
}

export function coinsWithKind(delta: number): string {
  const sign = delta > 0 ? '+' : '';
  return `${sign}${formatNumber(delta)}`;
}

/* --------------------------------------------------------------------- PDF */

function table(
  title: string,
  columns: PdfTable['columns'],
  rows: PdfTableCell[][],
  note?: string,
): PdfTable {
  return { title, columns, rows, note };
}

/** Kullanıcı hücresi: varsa avatar, yoksa yalnız etiket. */
function personCell(label: string, avatar?: string | null): PdfTableCell {
  return avatar ? { text: label, avatar } : label;
}

/** Cüzdan + tüm coin kaynağı + kazanç/görüşme/hediye/çekim dökümü → PDF belgesi. */
export function provenancePdfDoc(prov: Provenance, adminName: string): FinanceReportDoc {
  const id = prov.identity;
  const range = prov.filters.from || prov.filters.to
    ? `${prov.filters.from ? formatDateTime(prov.filters.from) : 'başlangıç'} – ${
        prov.filters.to ? formatDateTime(prov.filters.to) : 'şimdi'
      }`
    : 'tüm zamanlar';

  const summary = [
    { label: 'Güncel coin', value: formatCoins(prov.wallet.total_coins) },
    { label: 'Satın alınan', value: formatCoins(prov.wallet.purchased_coins) },
    { label: 'Bonus', value: formatCoins(prov.wallet.bonus_coins) },
    { label: 'Ömür boyu harcanan', value: formatCoins(prov.wallet.lifetime_spent_coins) },
    {
      label: 'Kazanç (kullanılabilir)',
      value: formatMoneyMinor(prov.earnings_wallet.available_minor, prov.earnings_wallet.currency ?? 'USD'),
    },
    {
      label: 'Kazanç (bekleyen)',
      value: formatMoneyMinor(prov.earnings_wallet.pending_minor, prov.earnings_wallet.currency ?? 'USD'),
    },
    {
      label: 'Çekilen',
      value: formatMoneyMinor(prov.earnings_wallet.withdrawn_minor, prov.earnings_wallet.currency ?? 'USD'),
    },
    { label: 'Defter kaydı', value: formatNumber(prov.reconciliation.ledger_count ?? 0) },
  ];

  const reconciliationNote =
    (prov.reconciliation.drift ?? 0) === 0
      ? 'Defter neti ile cüzdan bakiyesi birebir örtüşüyor.'
      : `Uyuşmazlık: cüzdan ${formatNumber(prov.reconciliation.wallet_total ?? 0)} − defter neti ${formatNumber(
          prov.reconciliation.net ?? 0,
        )} = ${formatNumber(prov.reconciliation.drift ?? 0)} coin.`;

  const tables: PdfTable[] = [
    table(
      'Coin kaynak kırılımı',
      [
        { label: 'Tür', width: '26%' },
        { label: 'Kayıt', align: 'right', width: 52 },
        { label: 'Gelen', align: 'right', width: 62 },
        { label: 'Giden', align: 'right', width: 62 },
        { label: 'Net', align: 'right', width: 62 },
        { label: 'İlk', align: 'right', width: 78 },
        { label: 'Son', align: 'right', width: 78 },
      ],
      prov.breakdown.map((row) => [
        entryLabel(row.entry_type),
        formatNumber(row.count),
        `+${formatNumber(row.in_coins)}`,
        `-${formatNumber(row.out_coins)}`,
        coinsWithKind(row.net_coins),
        row.first_at ? formatDateTime(row.first_at) : '—',
        row.last_at ? formatDateTime(row.last_at) : '—',
      ]),
      'Bu tablo “coinler nasıl bulundu” sorusunun tür bazlı cevabıdır.',
    ),
    table(
      'Coin defteri (hareketler)',
      [
        { label: 'Tarih', width: 92 },
        { label: 'Kaynak', width: '18%' },
        { label: 'Açıklama', width: '*' },
        { label: 'Karşı taraf', width: '13%' },
        { label: 'Değişim', align: 'right', width: 58 },
        { label: 'Bakiye', align: 'right', width: 62 },
      ],
      prov.movements.map((row) => [
        formatDateTime(row.created_at),
        sourceLabel(row.source),
        movementReason(row),
        row.counterparty_username
          ? personCell(`@${row.counterparty_username}`, row.counterparty_avatar_url)
          : '—',
        coinsWithKind(row.delta),
        formatNumber(row.balance_after),
      ]),
      `En yeni ${formatNumber(prov.movements.length)} hareket listelendi (aralık: ${range}).`,
    ),
  ];

  if (prov.permissions.earnings) {
    tables.push(
      table(
        'Kazanç kayıtları',
        [
          { label: 'Tarih', width: 92 },
          { label: 'Tür', width: '20%' },
          { label: 'Kimden', width: '18%' },
          { label: 'Brüt coin', align: 'right', width: 66 },
          { label: 'Komisyon', align: 'right', width: 62 },
          { label: 'Net coin', align: 'right', width: 62 },
          { label: 'Net para', align: 'right', width: 74 },
          { label: 'Durum', align: 'right', width: 72 },
        ],
        prov.earnings.map((row) => [
          formatDateTime(row.created_at),
          entryLabel(row.entry_type),
          row.peer_username ? personCell(`@${row.peer_username}`, row.peer_avatar_url) : '—',
          formatNumber(row.gross_coins ?? 0),
          formatNumber(row.commission_coins ?? 0),
          formatNumber(row.net_coins ?? 0),
          formatMoneyMinor(row.net_minor ?? 0, row.currency ?? 'USD'),
          earningsStatus(row.status).label,
        ]),
      ),
    );
  }

  if (prov.permissions.calls) {
    tables.push(
      table(
        'Görüşmeler',
        [
          { label: 'Tarih', width: 92 },
          { label: 'Yön', width: 62 },
          { label: 'Karşı taraf', width: '20%' },
          { label: 'Süre', align: 'right', width: 62 },
          { label: 'Faturalanan sn', align: 'right', width: 74 },
          { label: 'Harcanan coin', align: 'right', width: 74 },
          { label: 'Dakika ücreti', align: 'right', width: 72 },
          { label: 'Durum', align: 'right', width: 70 },
        ],
        prov.calls.map((row) => [
          formatDateTime(row.created_at),
          directionLabel(row.direction),
          row.peer_username ? personCell(`@${row.peer_username}`, row.peer_avatar_url) : '—',
          durationText(row.duration_seconds),
          formatNumber(row.billed_seconds ?? 0),
          formatNumber(row.charged_coins ?? 0),
          formatNumber(row.price_per_minute ?? 0),
          callStatus(row.status).label,
        ]),
      ),
    );
  }

  tables.push(
    table(
      'Hediye hareketleri',
      [
        { label: 'Tarih', width: 92 },
        { label: 'Yön', width: 66 },
        { label: 'Hediye', width: '22%' },
        { label: 'Karşı taraf', width: '18%' },
        { label: 'Alan', width: 62 },
        { label: 'Adet', align: 'right', width: 46 },
        { label: 'Birim', align: 'right', width: 56 },
        { label: 'Toplam coin', align: 'right', width: 74 },
        { label: 'Durum', align: 'right', width: 66 },
      ],
      prov.gifts.map((row) => [
        formatDateTime(row.created_at),
        directionLabel(row.direction),
        row.gift_name ?? '—',
        row.peer_username ? `@${row.peer_username}` : '—',
        giftTargetLabel(row.target),
        formatNumber(row.quantity ?? 0),
        formatNumber(row.unit_price ?? 0),
        formatNumber(row.total_coins ?? 0),
        row.status,
      ]),
    ),
  );

  if (prov.permissions.earnings) {
    tables.push(
      table(
        'Çekim talepleri',
        [
          { label: 'Talep', width: 92 },
          { label: 'Sonuç', width: 92 },
          { label: 'Tutar', align: 'right', width: 84 },
          { label: 'Sağlayıcı', width: '26%' },
          { label: 'Durum', width: 84 },
          { label: 'Red/sebep', width: '*' },
        ],
        prov.withdrawals.map((row) => [
          formatDateTime(row.requested_at),
          row.resolved_at ? formatDateTime(row.resolved_at) : '—',
          formatMoneyMinor(row.amount_minor, row.currency ?? 'USD'),
          row.provider ?? '—',
          row.status,
          row.failure_reason ?? '—',
        ]),
      ),
    );
  }

  return {
    kind: `cuzdan-coin-${id.username}`,
    title: `Güncel Cüzdan Coin · @${id.username}`,
    subject: {
      name: id.username ? `@${id.username}` : null,
      meta: [id.user_id.slice(0, 8), id.account_status].filter(Boolean).join(' · '),
      avatarUrl: id.avatar_url,
    },
    subtitle: id.display_name && id.display_name !== id.username ? id.display_name : undefined,
    fromDate: prov.filters.from ?? 'en-ilk-kayit',
    toDate: prov.filters.to ?? new Date().toISOString().slice(0, 10),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    generatedAt: formatDateTime(prov.generated_at),
    adminName,
    filtersSummary: `Kullanıcı @${id.username} · ${countryLabel(id.country_code)} · durum ${
      id.account_status ?? '—'
    } · kayıt ${id.created_at ? formatDateTime(id.created_at) : '—'} · aralık ${range}`,
    summary,
    charts: [],
    tables,
    notes: [
      reconciliationNote,
      'Coin defteri eklenemez-değiştirilemez-kirilamaz kayıtlardır; bu döküm sunucudaki orijinal satırlardan üretildi.',
      prov.permissions.calls
        ? 'Görüşme satırları calls.view yetkisiyle dahil edildi.'
        : 'calls.view yetkiniz olmadığı için görüşme satırları dahil edilmedi.',
      prov.permissions.earnings
        ? 'Kazanç ve çekim satırları earnings.view yetkisiyle dahil edildi.'
        : 'earnings.view yetkiniz olmadığı için kazanç/çekim satırları dahil edilmedi.',
    ],
  };
}

/** Liderlik tablosu PDF'i: süzülen sayfadaki hesapların anlık bakiyeleri. */
export function leaderboardPdfDoc(
  result: BalancesResult,
  adminName: string,
  filters: BalanceFilters,
): FinanceReportDoc {
  return {
    kind: 'cuzdan-coin-siralamasi',
    title: 'Güncel Cüzdan Coin Sıralaması',
    fromDate: 'anlık',
    toDate: new Date().toISOString().slice(0, 10),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    generatedAt: formatDateTime(result.generated_at),
    adminName,
    filtersSummary: [
      filters.search ? `arama: ${filters.search}` : null,
      filters.country ? `ülke: ${filters.country.toUpperCase()}` : null,
      filters.status ? `durum: ${filters.status}` : null,
      filters.onlyPositive === false ? 'sıfır bakiyeler dahil' : 'yalnız pozitif bakiyeler',
      `sıralama: ${SORT_OPTIONS.find((option) => option.value === result.sort)?.label ?? result.sort}`,
    ]
      .filter(Boolean)
      .join(' · '),
    summary: [
      { label: 'Hesap', value: formatNumber(result.stats.total_count ?? 0) },
      { label: 'Dolaşımdaki coin', value: formatCoins(result.stats.coins_in_circulation ?? 0) },
      { label: 'Satın alınan toplam', value: formatCoins(result.stats.purchased_total ?? 0) },
      { label: 'Bonus toplam', value: formatCoins(result.stats.bonus_total ?? 0) },
      { label: 'Ömür boyu harcanan', value: formatCoins(result.stats.lifetime_spent_total ?? 0) },
      { label: 'En yüksek bakiye', value: formatCoins(result.stats.top_balance ?? 0) },
    ],
    charts: [],
    tables: [
      table(
        `Sıralama (${formatNumber(result.rows.length)} hesap)`,
        [
          { label: '#', width: 34, align: 'right' },
          { label: 'Kullanıcı', width: '22%' },
          { label: 'Ülke', width: 44 },
          { label: 'Durum', width: 66 },
          { label: 'Coin', align: 'right', width: 68 },
          { label: 'Satın alınan', align: 'right', width: 78 },
          { label: 'Bonus', align: 'right', width: 60 },
          { label: 'Harcanan', align: 'right', width: 70 },
          { label: 'Kazanç', align: 'right', width: 82 },
          { label: 'Son hareket', align: 'right', width: 96 },
        ],
        result.rows.map((row) => [
          row.rank,
          personCell(`@${row.username}`, row.avatar_url),
          row.country_code ?? '—',
          row.account_status ?? '—',
          formatNumber(row.total_coins),
          formatNumber(row.purchased_coins),
          formatNumber(row.bonus_coins),
          formatNumber(row.lifetime_spent_coins),
          formatMoneyMinor(row.earnings_available_minor, row.earnings_currency ?? 'USD'),
          row.wallet_updated_at ? formatDateTime(row.wallet_updated_at) : '—',
        ]),
      ),
    ],
    notes: ['Bakiyeler istek anındaki coin_wallets değerleridir; sayfa otomatik yenilenir.'],
  };
}
