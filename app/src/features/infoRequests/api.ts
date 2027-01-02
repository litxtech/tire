import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';

/**
 * Kullanıcı tarafı bilgi talepleri — supabase/migrations/20270228561000_admin_info_requests.sql
 * sözleşmesi + 20270228780xxx üçlüsü (canlı alan kataloğu, revizyonlar, görsel alanları).
 * Çağrılar diğer kullanıcı ekranlarıyla aynı şekilde doğrudan Supabase istemcisi üzerinden yapılır.
 */

export interface InfoRequestField {
  key: string;
  group: string;
  required: boolean;
  label_tr: string;
  label_en: string;
  max_length?: number | null;
  pattern?: string | null;
  /** text | multiline | date | country | bank | select | image (eksikse text). */
  field_type?: string | null;
  uppercase?: boolean | null;
  options?: string[] | null;
  hint_tr?: string | null;
  hint_en?: string | null;
  /** Alan yöneticinin canlı kataloğundan mı geldi (yalnız bilgi amaçlı). */
  live?: boolean | null;
}

export interface InfoRequestDocument {
  id: string;
  field_key: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  revision: number | null;
  registered_at: string | null;
}

export interface MyInfoRequest {
  id: string;
  kind: string;
  status: string;
  message: string | null;
  require_documents: boolean;
  /** Yalnız crypto taleplerinde dolu: istenen varlık (usdt/usdc) ve ağ (tron/ethereum/polygon). */
  crypto_asset?: string | null;
  crypto_network?: string | null;
  due_at: string | null;
  overdue: boolean;
  revision?: number | null;
  submission_count?: number | null;
  last_reopened_at?: string | null;
  created_at: string | null;
  updated_at?: string | null;
  submitted_at: string | null;
  review_note: string | null;
  fields: InfoRequestField[];
  groups?: Record<string, { tr?: string; en?: string; sort?: number }> | null;
  documents?: InfoRequestDocument[] | null;
  defaults?: Record<string, string> | null;
  submission: {
    revision?: number | null;
    submitted_at: string | null;
    values: Record<string, string | string[] | null>;
  } | null;
  kyc: { status: string | null };
}

export const MAX_INFO_IMAGES = 6;
export const INFO_REQUEST_BUCKET = 'info-request-docs';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  request_not_found: 'infoRequests.error.statusChanged',
  invalid_request_status: 'infoRequests.error.statusChanged',
  request_expired: 'infoRequests.error.expired',
  invalid_answers: 'infoRequests.error.submit',
  no_field_values: 'infoRequests.error.emptyAnswers',
  unexpected_fields: 'infoRequests.error.unexpectedFields',
  missing_fields: 'infoRequests.error.missingFields',
  invalid_field_values: 'infoRequests.error.fieldFormat',
  document_not_uploaded: 'infoRequests.error.upload',
  document_not_found: 'infoRequests.error.upload',
  too_many_documents: 'infoRequests.error.imageLimit',
  field_not_requested: 'infoRequests.error.statusChanged',
  forbidden: 'errors.sessionRequired',
  not_authenticated: 'errors.sessionRequired',
};

function rpcError(error: { message?: string; code?: string }, fallback: TranslationKey): DataError {
  const message = (error.message ?? '').toLowerCase();
  const entry = Object.entries(RPC_ERROR_KEYS).find(([key]) => message.includes(key));
  return new DataError(entry ? entry[1] : fallback, error.code, error);
}

export async function fetchMyInfoRequests(): Promise<MyInfoRequest[]> {
  const { data, error } = await supabase.rpc('my_info_requests');
  if (error) throw rpcError(error, 'errors.loadFailed');
  return Array.isArray(data) ? (data as MyInfoRequest[]) : [];
}

export interface SubmitResult {
  id: string;
  status: string;
  submitted_at: string | null;
  revision?: number | null;
  submitted_count: number;
}

export async function submitInfoRequestResponse(
  requestId: string,
  answers: Record<string, string | string[]>,
): Promise<SubmitResult> {
  const { data, error } = await supabase.rpc('submit_info_request_response', {
    p_request_id: requestId,
    p_answers: answers,
  });
  if (error) throw rpcError(error, 'infoRequests.error.submit');
  return (data ?? {}) as SubmitResult;
}

/** Sunucudaki normalizasyonun aynısı: uppercase→boşluksuz büyük harf, date→trim, text→birden fazla boşluk tekilleşir. */
export function normalizeAnswer(field: InfoRequestField, raw: string): string {
  const type = field.field_type ?? 'text';
  if (field.uppercase && type !== 'multiline' && type !== 'country') {
    return raw.toUpperCase().replace(/\s+/g, '');
  }
  if (type === 'date') return raw.trim().slice(0, 10);
  if (type === 'country') return raw.trim().toUpperCase().replace(/\s+/g, '').slice(0, 2);
  if (type === 'multiline') {
    return raw
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => line.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  return raw.replace(/ {2,}/g, ' ').trim();
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type FieldIssue =
  | 'missing'
  | 'invalidDate'
  | 'invalidFormat'
  | 'invalidOption'
  | 'invalidCrypto'
  | 'invalidWhatsapp'
  | null;

/** Tek alan denetimi; normalizlenmiş değer üzerinde çalışır. */
export function validateAnswer(field: InfoRequestField, raw: string): FieldIssue {
  const type = field.field_type ?? 'text';
  if (type === 'image') return null;
  const value = normalizeAnswer(field, raw);
  if (!value) return field.required ? 'missing' : null;
  if (type === 'date' && !isValidDateOnly(value)) return 'invalidDate';
  if (type === 'country' && !/^[A-Z]{2}$/.test(value)) return 'invalidFormat';
  if (value.length > (field.max_length ?? (type === 'multiline' ? 400 : 300))) return 'invalidFormat';
  if (type === 'select' && Array.isArray(field.options) && field.options.length > 0) {
    if (!field.options.some((option) => option.toLowerCase() === value.toLowerCase())) {
      return 'invalidOption';
    }
  }
  if (field.pattern) {
    let re: RegExp;
    try {
      re = new RegExp(field.pattern);
    } catch {
      re = /.^/;
    }
    if (!re.test(value)) return 'invalidFormat';
  }
  return null;
}

/** Görsel alanı: en az bir kayıt, en fazla max_length görsel. */
export function validateImages(field: InfoRequestField, paths: string[]): FieldIssue {
  if (!paths.length) return field.required ? 'missing' : null;
  if (paths.length > (field.max_length ?? 3)) return 'invalidFormat';
  return null;
}

/** Katalog alanı için kullanıcının diliyle uyumlu etiket. */
export function fieldLabel(field: InfoRequestField, language: string): string {
  if (language.startsWith('tr') && field.label_tr) return field.label_tr;
  return field.label_en || field.label_tr || field.key;
}

export function fieldHint(field: InfoRequestField, language: string): string {
  if (language.startsWith('tr')) return field.hint_tr || field.hint_en || '';
  return field.hint_en || field.hint_tr || '';
}

/** Bölüm (sekme) adı: sunucudaki canlı etiketler, yoksa yerleşim çevirisi. */
export function groupLabel(
  request: MyInfoRequest,
  group: string,
  language: string,
  fallback: (key: TranslationKey) => string
): string {
  const live = request.groups?.[group];
  if (live) {
    const text = language.startsWith('tr') ? live.tr : live.en;
    if (text) return text;
  }
  const key = GROUP_TRANSLATION_KEYS[group];
  return key ? fallback(key) : group;
}

export const GROUP_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  identity: 'infoRequests.group.identity',
  contact: 'infoRequests.group.contact',
  account: 'infoRequests.group.account',
  tax: 'infoRequests.group.tax',
  documents: 'infoRequests.group.documents',
  custom: 'infoRequests.group.custom',
  crypto: 'infoRequests.group.crypto',
  whatsapp: 'infoRequests.group.whatsapp',
};

/** Beyan değerini tek satırlık metne çevirir; görseller sayaç olarak görünür. */
export function fieldValueText(value: string | string[] | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return `${value.length}`;
  return value;
}

export function imagePaths(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/**
 * Form açılırken değerler: önce son beyan (düzenlenmiş hâli), sonra kullanıcının
 * kendi bilgi defteri. Böylece eksik bilgi için yeniden açılan talepte yazılanlar
 * kaybolmaz, adres gibi alanlar bir kez yazılır.
 */
export function buildPrefill(request: MyInfoRequest): {
  answers: Record<string, string>;
  images: Record<string, string[]>;
} {
  const answers: Record<string, string> = {};
  const images: Record<string, string[]> = {};
  const values = request.submission?.values ?? {};
  const defaults = request.defaults ?? {};
  const known = new Set((request.documents ?? []).map((doc) => doc.storage_path));

  for (const field of request.fields) {
    const type = field.field_type ?? 'text';
    const declared = values[field.key];
    if (type === 'image') {
      const paths = imagePaths(declared).filter((path) => known.has(path));
      const rest = (request.documents ?? [])
        .filter((doc) => doc.field_key === field.key && !paths.includes(doc.storage_path))
        .map((doc) => doc.storage_path);
      images[field.key] = [...paths, ...rest];
      continue;
    }
    const fromSubmission = typeof declared === 'string' ? declared : '';
    // Ödeme adresi ve WhatsApp numarası gibi hassas alanlar bilgi defterinde
    // tutulmaz; yalnız son beyandan gelir (değer değişmiş olabilir).
    const fromDefaults =
      field.key !== 'crypto_address' &&
      field.key !== 'whatsapp_number' &&
      typeof defaults[field.key] === 'string'
        ? defaults[field.key]
        : '';
    const value = fromSubmission || fromDefaults;
    if (value) answers[field.key] = value;
  }
  return { answers, images };
}

export async function fetchMyInfoDefaults(): Promise<Record<string, string>> {
  const { data, error } = await supabase.rpc('my_info_defaults');
  if (error) throw new DataError('errors.loadFailed', error.code, error);
  return (data && typeof data === 'object' ? data : {}) as Record<string, string>;
}

export async function saveMyInfoDefaults(
  values: Record<string, string>
): Promise<Record<string, string>> {
  const { data, error } = await supabase.rpc('save_info_defaults', { p_values: values });
  if (error) throw new DataError('infoRequests.error.submit', error.code, error);
  const next = (data as { values?: Record<string, string> } | null)?.values;
  return next && typeof next === 'object' ? next : {};
}
