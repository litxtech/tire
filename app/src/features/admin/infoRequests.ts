import { Linking } from 'react-native';
import { supabase } from '@/services/supabase';
import { adminRpc } from './api';
import type { Tone } from './labels';

/**
 * Admin bilgi talepleri sözleşmesi — 20270228561000_admin_info_requests.sql.
 * Alan adları RPC jsonb_build_object anahtarlarıyla birebir aynıdır.
 */

export interface InfoFieldDef {
  key: string;
  group: string;
  required: boolean;
  label_tr: string;
  label_en: string;
  max_length?: number | null;
  pattern?: string | null;
  /** text | multiline | date | country | bank | select | image */
  field_type?: string | null;
  uppercase?: boolean | null;
  options?: string[] | null;
  hint_tr?: string | null;
  hint_en?: string | null;
  live?: boolean | null;
}

export interface InfoRequestCatalog {
  identity: InfoFieldDef[];
  bank: InfoFieldDef[];
  crypto: InfoFieldDef[];
  whatsapp: InfoFieldDef[];
}

/** admin_list_info_fields: birleşik (built-in + canlı) katalog satırları. */
export interface InfoFieldRow extends InfoFieldDef {
  kind: string;
  enabled: boolean;
  origin: 'builtin' | 'live';
  overrides_builtin: boolean;
  id: string | null;
  updated_at: string | null;
  field: InfoFieldDef;
}

export interface InfoFieldCatalogData {
  rows: InfoFieldRow[];
  groups: Record<string, { tr?: string; en?: string; sort?: number }>;
  builtin?: Record<string, InfoFieldDef[]>;
  can_manage: boolean;
}

/** Bir belge/görsel kaydı (info_request_documents). */
export interface InfoRequestDocumentRow {
  id: string;
  field_key: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  revision: number | null;
  registered_at: string | null;
}

/** admin_info_request_public_row: her iki admin RPC'de ortak olan temel alanlar. */
export interface InfoRequestBase {
  id: string;
  user_id: string;
  kind: string;
  status: string;
  requested_fields: string[];
  field_catalog: InfoFieldDef[];
  message: string | null;
  require_documents: boolean;
  requested_by: string | null;
  due_at: string | null;
  overdue: boolean;
  /** Son beyanın revizyonu (1 = hiç gönderilmediyse ilk sıra). */
  revision: number;
  submission_count: number;
  last_reopened_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  crypto_asset?: string | null;
  crypto_network?: string | null;
}

export interface InfoRequestRow extends InfoRequestBase {
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  requested_by_username: string | null;
  document_count?: number;
  revision_count?: number;
  /** Listede maskeylenmiş (admin_mask_info_value) değerler döner. */
  submission: {
    id: string;
    revision?: number;
    submitted_at: string | null;
    values: Record<string, string | string[] | null>;
  } | null;
}

export interface InfoRequestsListData {
  rows: InfoRequestRow[];
  total_count: number;
  limit: number;
  offset: number;
  pending_count: number;
}

export interface InfoRequestDetailData {
  request: InfoRequestBase;
  user: {
    user_id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
  } | null;
  kyc: {
    status: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    documents: { kind: string; mime_type: string | null; storage_path?: string | null; uploaded_at: string | null }[];
  };
  /** Ham (maskelenmemiş) payload yalnız burada; görüntülenmesi denetim kaydına yazılır. */
  submission: {
    id: string;
    revision?: number;
    submitted_at: string | null;
    values: Record<string, string | string[] | null>;
    catalog: InfoFieldDef[];
    document_kinds: string[];
  } | null;
  /** Kullanıcının her gönderimi: "ne değişti" sorusunun cevabı. */
  revisions?: {
    id: string;
    revision: number;
    submitted_at: string | null;
    field_count: number;
    values: Record<string, string | string[] | null>;
  }[];
  /** Talebe yüklenen belge/görseller. */
  documents?: InfoRequestDocumentRow[];
  group_labels?: Record<string, { tr?: string; en?: string; sort?: number }>;
  admin_note_history: {
    created_at: string | null;
    actor_username: string | null;
    action: string | null;
    note: string | null;
  }[];
}

export const INFO_REQUEST_KIND_LABELS: Record<string, string> = {
  identity: 'Kimlik Bilgileri',
  bank: 'Banka Hesabı',
  crypto: 'Kripto Ödeme Adresi',
  whatsapp: 'WhatsApp Numarası',
};

export const INFO_REQUEST_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  submitted: { label: 'Gönderildi', tone: 'accent' },
  accepted: { label: 'Kabul edildi', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  cancelled: { label: 'İptal edildi', tone: 'neutral' },
};

export const INFO_REQUEST_GROUP_LABELS: Record<string, string> = {
  identity: 'Kimlik',
  contact: 'İletişim ve Adres',
  account: 'Hesap',
  tax: 'Vergi',
  documents: 'Belgeler / Görseller',
  custom: 'Diğer',
  crypto: 'Ödeme adresi',
  whatsapp: 'WhatsApp numarası',
};

/* ------------------------------------------- kripto ödeme adresi + toplu */

export type InfoCryptoAsset = 'usdt' | 'usdc';
export type InfoCryptoNetwork = 'tron' | 'ethereum' | 'polygon';

export const INFO_CRYPTO_ASSET_OPTIONS: { key: InfoCryptoAsset; label: string }[] = [
  { key: 'usdt', label: 'USDT' },
  { key: 'usdc', label: 'USDC' },
];

export const INFO_CRYPTO_NETWORK_OPTIONS: {
  key: InfoCryptoNetwork;
  label: string;
  standard: string;
}[] = [
  { key: 'tron', label: 'TRON', standard: 'TRC-20' },
  { key: 'ethereum', label: 'Ethereum', standard: 'ERC-20' },
  { key: 'polygon', label: 'Polygon', standard: 'PoS' },
];

export function infoCryptoAssetLabel(value?: string | null): string {
  if (!value) return '—';
  return (
    INFO_CRYPTO_ASSET_OPTIONS.find((option) => option.key === value)?.label ??
    value.toUpperCase()
  );
}

export function infoCryptoNetworkLabel(value?: string | null): string {
  if (!value) return '—';
  const option = INFO_CRYPTO_NETWORK_OPTIONS.find((entry) => entry.key === value);
  return option ? `${option.label} (${option.standard})` : value;
}

export function infoCryptoPairLabel(asset?: string | null, network?: string | null): string {
  const assetText = infoCryptoAssetLabel(asset);
  const networkText = infoCryptoNetworkLabel(network);
  if (assetText === '—' && networkText === '—') return '—';
  return `${assetText} · ${networkText}`;
}

/** admin_info_request_audience_counts: uygun hesap sayaçları. */
export interface InfoAudienceCounts {
  total: number;
  female: number;
  male: number;
}

export type InfoAudienceChoice = 'all' | 'female' | 'male' | 'selected';

export interface InfoTargetUser {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: string | null;
  gender_group: 'female' | 'male' | null;
  pending: boolean;
}

export interface InfoBulkCreateResult {
  ok: boolean;
  created: number;
  skipped_pending: number;
  skipped_missing: number;
  eligible: number;
  total: number;
}

export async function fetchInfoRequestAudience(): Promise<InfoAudienceCounts> {
  return adminRpc<InfoAudienceCounts>('admin_info_request_audience_counts', {});
}

export async function searchInfoRequestTargets(
  search: string,
  limit = 10,
  kind?: string | null
): Promise<InfoTargetUser[]> {
  return adminRpc<InfoTargetUser[]>('admin_info_request_target_search', {
    p_search: search.trim(),
    p_limit: limit,
    p_kind: kind || null,
  });
}

export async function createInfoRequestBulk(params: {
  kind: string;
  fields?: string[];
  message?: string | null;
  dueDays?: number | null;
  requireDocuments?: boolean;
  cryptoAsset?: InfoCryptoAsset | null;
  cryptoNetwork?: InfoCryptoNetwork | null;
  audience: 'all' | 'selected';
  gender?: 'all' | 'female' | 'male';
  userIds?: string[];
}): Promise<InfoBulkCreateResult> {
  const isCrypto = params.kind === 'crypto';
  const isWhatsapp = params.kind === 'whatsapp';
  return adminRpc<InfoBulkCreateResult>('admin_create_info_request_bulk', {
    p_kind: params.kind,
    p_fields: isCrypto ? ['crypto_address'] : isWhatsapp ? ['whatsapp_number'] : params.fields ?? [],
    p_message: params.message?.trim() || null,
    p_due_days: params.dueDays ?? null,
    p_require_documents:
      params.kind === 'identity' ? Boolean(params.requireDocuments) : false,
    p_crypto_asset: isCrypto ? params.cryptoAsset ?? null : null,
    p_crypto_network: isCrypto ? params.cryptoNetwork ?? null : null,
    p_audience: params.audience,
    p_gender: params.audience === 'selected' ? 'all' : params.gender ?? 'all',
    p_user_ids: params.audience === 'selected' ? params.userIds ?? [] : null,
  });
}

export function infoKindLabel(kind: string | null | undefined): string {
  if (!kind) return '—';
  return INFO_REQUEST_KIND_LABELS[kind] ?? kind;
}

export function infoStatusMeta(status: string | null | undefined): { label: string; tone: Tone } {
  if (!status) return { label: '—', tone: 'neutral' };
  return INFO_REQUEST_STATUS_META[status] ?? { label: status, tone: 'neutral' };
}

export function infoGroupLabel(group: string | null | undefined): string {
  if (!group) return '—';
  return INFO_REQUEST_GROUP_LABELS[group] ?? group;
}

/** Katalog alanı için TR etiket (yoksa EN, o da yoksa key). */
export function infoFieldLabel(field: Pick<InfoFieldDef, 'key' | 'label_tr' | 'label_en'>): string {
  return field.label_tr || field.label_en || field.key;
}

export async function fetchInfoRequestCatalog(): Promise<InfoRequestCatalog> {
  return adminRpc<InfoRequestCatalog>('info_request_field_catalog');
}

export async function fetchInfoRequests(params: {
  userId?: string | null;
  kind?: string | null;
  status?: string | null;
  search?: string | null;
  limit: number;
  offset: number;
}): Promise<InfoRequestsListData> {
  return adminRpc<InfoRequestsListData>('admin_list_info_requests', {
    p_user_id: params.userId ?? null,
    p_kind: params.kind || null,
    p_status: params.status || null,
    p_search: params.search?.trim() || null,
    p_limit: params.limit,
    p_offset: params.offset,
  });
}

export async function fetchInfoRequestDetail(requestId: string): Promise<InfoRequestDetailData> {
  return adminRpc<InfoRequestDetailData>('admin_get_info_request', { p_request_id: requestId });
}

export async function createInfoRequest(params: {
  userId: string;
  kind: string;
  fields: string[];
  message?: string | null;
  dueDays?: number | null;
  requireDocuments: boolean;
  cryptoAsset?: InfoCryptoAsset | null;
  cryptoNetwork?: InfoCryptoNetwork | null;
}): Promise<Record<string, unknown>> {
  const isCrypto = params.kind === 'crypto';
  const isWhatsapp = params.kind === 'whatsapp';
  return adminRpc<Record<string, unknown>>('admin_create_info_request', {
    p_user_id: params.userId,
    p_kind: params.kind,
    p_fields: isCrypto ? ['crypto_address'] : isWhatsapp ? ['whatsapp_number'] : params.fields,
    p_message: params.message?.trim() || null,
    p_due_days: params.dueDays ?? null,
    p_require_documents: params.kind === 'identity' ? params.requireDocuments : false,
    p_crypto_asset: isCrypto ? params.cryptoAsset ?? null : null,
    p_crypto_network: isCrypto ? params.cryptoNetwork ?? null : null,
  });
}

export async function reviewInfoRequest(
  requestId: string,
  decision: 'accepted' | 'rejected',
  note: string | null,
): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_review_info_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_note: note,
  });
}

export async function cancelInfoRequest(requestId: string, reason: string | null): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_cancel_info_request', {
    p_request_id: requestId,
    p_reason: reason,
  });
}

/**
 * Eksik bilgi akışı: talebi reddetmeden yeniden pending'e çevirir. Gönderilen
 * değerler korunur, kullanıcı formu dolu açılır; p_add_fields ile yeni alan
 * istenebilir, p_remove_fields ile alan düşürülebilir.
 */
export async function reopenInfoRequest(params: {
  requestId: string;
  note?: string | null;
  addFields?: string[];
  removeFields?: string[];
  dueDays?: number | null;
}): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_reopen_info_request', {
    p_request_id: params.requestId,
    p_note: params.note?.trim() || null,
    p_add_fields: params.addFields ?? [],
    p_remove_fields: params.removeFields ?? [],
    p_due_days: params.dueDays ?? null,
  });
}

/** Canlı alan kataloğu (built-in + yöneticinin eklediği satırlar). */
export async function fetchInfoFieldCatalog(kind?: string | null): Promise<InfoFieldCatalogData> {
  return adminRpc<InfoFieldCatalogData>('admin_list_info_fields', { p_kind: kind || null });
}

export async function saveInfoField(params: {
  kind: string;
  key: string;
  labelTr: string;
  labelEn: string;
  groupKey?: string | null;
  fieldType?: string;
  required?: boolean;
  maxLength?: number | null;
  pattern?: string | null;
  uppercase?: boolean;
  options?: string[];
  hintTr?: string | null;
  hintEn?: string | null;
  sortOrder?: number | null;
  enabled?: boolean;
}): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_upsert_info_field', {
    p_kind: params.kind,
    p_key: params.key,
    p_label_tr: params.labelTr,
    p_label_en: params.labelEn,
    p_group_key: params.groupKey || null,
    p_field_type: params.fieldType || 'text',
    p_required: Boolean(params.required),
    p_max_length: params.maxLength ?? null,
    p_pattern: params.pattern || null,
    p_uppercase: Boolean(params.uppercase),
    p_options: params.options ?? [],
    p_hint_tr: params.hintTr || null,
    p_hint_en: params.hintEn || null,
    p_sort_order: params.sortOrder ?? null,
    p_enabled: params.enabled !== false,
  });
}

export async function setInfoFieldEnabled(
  kind: string,
  key: string,
  enabled: boolean
): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_set_info_field_enabled', {
    p_kind: kind,
    p_key: key,
    p_enabled: enabled,
  });
}

export async function deleteInfoField(kind: string, key: string): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_delete_info_field', {
    p_kind: kind,
    p_key: key,
  });
}

export async function saveInfoGroup(params: {
  groupKey: string;
  labelTr: string;
  labelEn: string;
  sortOrder?: number | null;
  enabled?: boolean;
}): Promise<Record<string, unknown>> {
  return adminRpc<Record<string, unknown>>('admin_upsert_info_group', {
    p_group_key: params.groupKey,
    p_label_tr: params.labelTr,
    p_label_en: params.labelEn,
    p_sort_order: params.sortOrder ?? null,
    p_enabled: params.enabled !== false,
  });
}

/** Alan değerini tek satıra çevirir; görsel dizileri "n görsel" olarak görünür. */
export function infoFieldValueText(
  value: string | string[] | null | undefined,
  empty = '—'
): string {
  if (value === null || value === undefined || value === '') return empty;
  if (Array.isArray(value)) return `${value.length} görsel`;
  return value;
}

/** Beyan değerinin görsel yolu varsa listeler (image alanlarında dizi döner). */
export function infoFieldImagePaths(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === 'string' && entry);
  return [];
}

/**
 * Kullanıcı beyanındaki görselleri yönetici için imzalı URL'e çevirir.
 * Kovas politikası users.info_requests.manage yetkilisine okuma verir; herkese
 * açık URL yoktur (KYC belgeleriyle aynı yaklaşım). Sonuç kısa süreli olduğu
 * için önbellek 4 dakikayla sınırlıdır.
 */
const ADMIN_DOC_URL_CACHE = new Map<string, { url: string; expiresAt: number }>();

/**
 * Yönetici için özel kovadaki dosyaya kısa süreli imzalı bağlantı üretir.
 * info-request-docs politikası users.info_requests.manage yetkilisine okuma
 * verir; kyc-documents politikası kyc.view/kyc.review yetkililerine.
 */
export async function adminInfoDocUrl(
  path: string | null | undefined,
  bucket = 'info-request-docs'
): Promise<string | null> {
  if (!path) return null;
  const cacheKey = `${bucket}|${path}`;
  const hit = ADMIN_DOC_URL_CACHE.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) return null;
  ADMIN_DOC_URL_CACHE.set(cacheKey, { url: data.signedUrl, expiresAt: Date.now() + 240_000 });
  return data.signedUrl;
}

export async function adminInfoDocUrls(
  paths: Iterable<string | null | undefined>,
  bucket = 'info-request-docs'
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(Array.from(paths).filter((p): p is string => Boolean(p))));
  const entries = await Promise.all(
    unique.map(async (path) => [path, await adminInfoDocUrl(path, bucket)] as const)
  );
  const out: Record<string, string> = {};
  for (const [path, url] of entries) if (url) out[path] = url;
  return out;
}

/* ------------------------------------------- iletişim rehberi (WhatsApp/kripto) */

export type InfoContactKind = 'whatsapp' | 'crypto';

export interface InfoContactRow {
  request_id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender_group: 'female' | 'male' | null;
  kind: InfoContactKind;
  crypto_asset: string | null;
  crypto_network: string | null;
  value: string;
  whatsapp_digits: string | null;
  revision: number | null;
  submitted_at: string | null;
  status: string;
}

export interface InfoContactDirectoryData {
  rows: InfoContactRow[];
  total_count: number;
  limit: number;
  offset: number;
  counts: { all: number; whatsapp: number; crypto: number };
}

export async function fetchInfoContactDirectory(params: {
  kind?: string | null;
  search?: string | null;
  limit: number;
  offset: number;
}): Promise<InfoContactDirectoryData> {
  return adminRpc<InfoContactDirectoryData>('admin_info_contact_directory', {
    p_kind: params.kind || null,
    p_search: params.search?.trim() || null,
    p_limit: params.limit,
    p_offset: params.offset,
  });
}

export function infoContactFullName(row: {
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return row.display_name?.trim() || full || row.username || 'Kullanıcı';
}

/** Ülke koduyla WhatsApp numarasını wa.me için yalnız rakamlara indirger. */
export function infoWhatsappDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, '');
  return digits.length >= 8 ? digits : null;
}

export function infoWhatsappUrl(raw: string | null | undefined): string | null {
  const digits = infoWhatsappDigits(raw);
  return digits ? `https://wa.me/${digits}` : null;
}

/** WhatsApp uygulamasında sohbet açar; uygulama yoksa web bağlantısına düşülür. */
export async function openInfoWhatsapp(raw: string | null | undefined): Promise<boolean> {
  const digits = infoWhatsappDigits(raw);
  if (!digits) return false;
  try {
    const appUrl = `whatsapp://send?phone=${digits}`;
    const supported = await Linking.canOpenURL(appUrl).catch(() => false);
    if (supported) {
      await Linking.openURL(appUrl);
      return true;
    }
    await Linking.openURL(`https://wa.me/${digits}`);
    return true;
  } catch {
    try {
      await Linking.openURL(`https://wa.me/${digits}`);
      return true;
    } catch {
      return false;
    }
  }
}

export function infoFieldTypeName(type: string | null | undefined): string {
  switch (type) {
    case 'multiline':
      return 'Çok satır';
    case 'date':
      return 'Tarih';
    case 'country':
      return 'Ülke';
    case 'bank':
      return 'Banka';
    case 'select':
      return 'Seçim';
    case 'image':
      return 'Görsel';
    default:
      return 'Metin';
  }
}
