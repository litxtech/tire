import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { AppLanguage } from '@/i18n';

/**
 * Sigo'nun çalıştığı bankalar — yöneticinin canlı yönettiği öneri listesi
 * (supabase/migrations/20270228784000_partner_banks.sql +
 * 20270228785000_partner_bank_referrals.sql, sigo_partner_banks).
 *
 * Kart tek istekte gelir: banka adı, logosu, kapak görseli, web sitesi, doğrudan
 * kayıt bağlantısı, kampanya kodu, yöneticinin davet mesajı ve kullanıcının kendi
 * davet kodu. Yönetici mesajı anında gizleyip açabilir; sürüm gerekmez.
 */

export interface PartnerBank {
  id: string;
  name: string;
  country_code: string | null;
  logo_url: string | null;
  /** Kartın üstündeki kampanya kapağı; yoksa düz logo kullanılır. */
  cover_url: string | null;
  website_url: string;
  signup_url: string;
  campaign_code: string | null;
  note_tr: string | null;
  note_en: string | null;
  /** "Bu davet bağlantısıyla üye ol" metni — yönetici yazar, kullanıcı kopyalar. */
  referral_tr: string | null;
  referral_en: string | null;
  /** Yönetici mesajı kapattığında sunucu metni null döner; burada da saklanır. */
  referral_visible: boolean;
}

export interface PartnerBankFeed {
  banks: PartnerBank[];
  /** Kullanıcının kendi davet kodu (invite_codes); hesabı yoksa null. */
  myCode: string | null;
}

const EMPTY: PartnerBankFeed = { banks: [], myCode: null };

/** Ülke bazlı önbellek: bilgi talebi ülkesi değiştikçe yeniden ağa gidilmesin. */
const cache = new Map<string, PartnerBankFeed>();

function cacheKey(country?: string | null): string {
  return (country ?? '').toUpperCase().trim();
}

export function readPartnerBankCache(country?: string | null): PartnerBankFeed | null {
  return cache.get(cacheKey(country)) ?? null;
}

export function invalidatePartnerBanks(): void {
  cache.clear();
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function flag(value: unknown): boolean {
  return value !== false;
}

function normalize(row: Record<string, unknown>): PartnerBank | null {
  const name = text(row.name);
  const website = text(row.website_url);
  if (!name || !website) return null;
  const visible = flag(row.referral_visible);
  return {
    id: text(row.id) ?? '',
    name,
    country_code: text(row.country_code),
    logo_url: text(row.logo_url),
    cover_url: text(row.cover_url),
    website_url: website,
    // Sunucu signup_url boşsa web sitesine düşürüyor; yine de emniyet payı.
    signup_url: text(row.signup_url) ?? website,
    campaign_code: text(row.campaign_code),
    note_tr: text(row.note_tr),
    note_en: text(row.note_en),
    // Yönetici mesajı gizlediğinde sunucu null veriyor; istemci de aynı davranır.
    referral_tr: visible ? text(row.referral_tr) : null,
    referral_en: visible ? text(row.referral_en) : null,
    referral_visible: visible,
  };
}

function normalizeFeed(data: unknown): PartnerBankFeed {
  const root = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const rows = Array.isArray(root.banks) ? root.banks : [];
  const banks = rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map(normalize)
    .filter((bank): bank is PartnerBank => Boolean(bank));
  return { banks, myCode: text(root.my_code) };
}

export async function fetchPartnerBanks(country?: string | null): Promise<PartnerBankFeed> {
  const key = cacheKey(country);
  const { data, error } = await supabase.rpc('sigo_partner_banks', {
    p_country: key || null,
  });
  if (error) throw new DataError('errors.loadFailed', error.code, error);
  const feed = data ? normalizeFeed(data) : EMPTY;
  cache.set(key, feed);
  return feed;
}

/** Banka adından logo yedeği: "QNB Finansbank" → "QF", "TEB" → "TE". */
export function bankInitials(name: string): string {
  const words = name
    .split(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]+/)
    .filter((word) => word.length > 1)
    .map((word) => word[0]!.toUpperCase());
  if (words.length >= 2) return words.slice(0, 2).join('');
  const single = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return single.slice(0, 2) || 'SG';
}

/** Yöneticinin iki dilli notu; kullanıcının diliyle başlayana öncelik verilir. */
export function bankNote(bank: PartnerBank, language: AppLanguage | string): string | null {
  const turkish = language.startsWith('tr');
  return (turkish ? bank.note_tr : bank.note_en) ?? bank.note_en ?? bank.note_tr;
}

/** Öneri kartından kopyalanacak kod: önce kampanya kodu, yoksa davet kodu. */
export function codeForBank(bank: PartnerBank, myCode: string | null): string | null {
  return bank.campaign_code ?? myCode;
}

/**
 * Yöneticinin davet mesajı; boşsa null. Gizlenen mesaj sunucuda null geldiği
 * için burada da görünmez — kullanıcı kartında tek dokunuşla kopyalar.
 */
export function bankReferral(bank: PartnerBank, language: AppLanguage | string): string | null {
  if (!bank.referral_visible) return null;
  const turkish = language.startsWith('tr');
  return (turkish ? bank.referral_tr : bank.referral_en) ?? bank.referral_en ?? bank.referral_tr;
}
