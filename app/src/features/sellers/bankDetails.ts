import type { TranslationKey } from '@/i18n';
import { isPaymentLinkKey } from './paymentLink';

/**
 * Satıcının ödeme yönteminde (`seller_payment_methods.details`) tutulan
 * banka bilgilerinin kanonik alanları. Yönetim paneli bu anahtarları yazar,
 * uygulama aynı anahtarları kullanıcının dilindeki etiketle çizer; tanınmayan
 * anahtarlar ham hâliyle gösterilir ki eski kayıtlar ekranda kaybolmasın.
 */
export const BANK_DETAIL_KEYS = [
  'account_holder_name',
  'iban',
  'account_number',
  'ach_routing_number',
  'wire_route_number',
  'swift_bic',
  'sort_code',
  'currency',
  'bank_name',
  'bank_address',
  'bank_region',
  'account_nickname',
] as const;

export type BankDetailKey = (typeof BANK_DETAIL_KEYS)[number];

/** Kanonik alan → çeviri anahtarı (dinamik anahtar birleşimi tip denetimini kırar). */
const BANK_LABEL_KEYS: Record<BankDetailKey, TranslationKey> = {
  account_holder_name: 'fastcoin.bank.account_holder_name',
  iban: 'fastcoin.bank.iban',
  account_number: 'fastcoin.bank.account_number',
  ach_routing_number: 'fastcoin.bank.ach_routing_number',
  wire_route_number: 'fastcoin.bank.wire_route_number',
  swift_bic: 'fastcoin.bank.swift_bic',
  sort_code: 'fastcoin.bank.sort_code',
  currency: 'fastcoin.bank.currency',
  bank_name: 'fastcoin.bank.bank_name',
  bank_address: 'fastcoin.bank.bank_address',
  bank_region: 'fastcoin.bank.bank_region',
  account_nickname: 'fastcoin.bank.account_nickname',
};

/** Panelde serbest yazılan başlıkların (ör. "ACH Routing Number") eşlemesi. */
const BANK_KEY_ALIASES: Record<string, BankDetailKey> = {
  account_holder_name: 'account_holder_name',
  account_holder: 'account_holder_name',
  holder_name: 'account_holder_name',
  acc_holder_name: 'account_holder_name',
  account_name: 'account_holder_name',
  beneficiary_name: 'account_holder_name',
  beneficiary: 'account_holder_name',
  name: 'account_holder_name',
  ak_sahibi: 'account_holder_name',
  hesap_sahibi: 'account_holder_name',
  hesap_sahibinin_adi: 'account_holder_name',
  iban: 'iban',
  iban_number: 'iban',
  tr_ibn: 'iban',
  account_number: 'account_number',
  account_no: 'account_number',
  acct_no: 'account_number',
  acct_number: 'account_number',
  account: 'account_number',
  hesap_no: 'account_number',
  hesap_numarasi: 'account_number',
  ach_routing_number: 'ach_routing_number',
  ach_routing: 'ach_routing_number',
  ach_number: 'ach_routing_number',
  ach: 'ach_routing_number',
  routing_number: 'ach_routing_number',
  routing: 'ach_routing_number',
  aba: 'ach_routing_number',
  aba_routing_number: 'ach_routing_number',
  wire_route_number: 'wire_route_number',
  wire_route: 'wire_route_number',
  wire_remittance_route_number: 'wire_route_number',
  wire_remittance_route: 'wire_route_number',
  wire_remittance: 'wire_route_number',
  wire_routing_number: 'wire_route_number',
  wire: 'wire_route_number',
  fedwire: 'wire_route_number',
  swift_bic: 'swift_bic',
  swift: 'swift_bic',
  bic: 'swift_bic',
  swift_code: 'swift_bic',
  bic_code: 'swift_bic',
  swiftbic: 'swift_bic',
  sort_code: 'sort_code',
  sort: 'sort_code',
  currency: 'currency',
  currency_code: 'currency',
  para_birimi: 'currency',
  bank_name: 'bank_name',
  bank: 'bank_name',
  banka: 'bank_name',
  banka_adi: 'bank_name',
  bank_address: 'bank_address',
  bank_addr: 'bank_address',
  banka_adresi: 'bank_address',
  address: 'bank_address',
  bank_region: 'bank_region',
  bank_country: 'bank_region',
  country: 'bank_region',
  region: 'bank_region',
  banka_ulkesi: 'bank_region',
  account_nickname: 'account_nickname',
  nickname: 'account_nickname',
};

/** "ACH Routing Number" / "ach-routing-number" / "ach_routing_number" aynı yere çıkar. */
function normalizeDetailKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function canonicalDetailKey(raw: string): BankDetailKey | null {
  const normalized = normalizeDetailKey(raw);
  if (!normalized) return null;
  if (BANK_KEY_ALIASES[normalized]) return BANK_KEY_ALIASES[normalized];
  return (BANK_DETAIL_KEYS as readonly string[]).includes(normalized)
    ? (normalized as BankDetailKey)
    : null;
}

export interface SellerDetailRow {
  /** Sunucudan gelen ham anahtar; React key ve kopya metninde kullanılır. */
  key: string;
  canonical: BankDetailKey | null;
  value: string;
}

/**
 * Bilgileri okuma sırasına dizer: kanonik alanlar paneldeki gibi üstte,
 * tanınmayan alanlar (ör. satıcının kendi eklediği referans) geldiği sırada altta.
 */
export function orderDetailRows(details: Record<string, string>): SellerDetailRow[] {
  const rows: SellerDetailRow[] = Object.entries(details)
    // Ödeme bağlantısı bilgi satırı değildir; kendi düğmesiyle açılır.
    .filter(([key]) => !isPaymentLinkKey(key))
    .map(([key, value]) => ({
      key,
      canonical: canonicalDetailKey(key),
      value,
    }));
  const known = rows
    .filter((row) => row.canonical !== null)
    .sort(
      (a, b) =>
        BANK_DETAIL_KEYS.indexOf(a.canonical as BankDetailKey) -
        BANK_DETAIL_KEYS.indexOf(b.canonical as BankDetailKey)
    );
  const unknown = rows.filter((row) => row.canonical === null);
  return [...known, ...unknown];
}

export function detailLabelKey(row: SellerDetailRow): TranslationKey | null {
  return row.canonical ? BANK_LABEL_KEYS[row.canonical] : null;
}
