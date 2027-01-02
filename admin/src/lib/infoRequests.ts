/**
 * Yöneticiden kullanıcıya kimlik / banka bilgisi talebi.
 *
 * Kaynak: supabase/migrations/20270228561000_admin_info_requests.sql
 * Liste RPC'si değerleri maskeler (users.info_requests.view), tekil RPC ham
 * değerleri döner ve denetim kaydına yazar (users.info_requests.manage).
 */
import { rpc } from './rpc';
import { supabase } from './supabase';
import { formatDateTime, shortId } from './format';
import { countryLabel } from './labels';
import type { BadgeTone } from '../components/ui';
import type { FinanceReportDoc, PdfGalleryItem, PdfTableCell, PdfTable } from '../pages/finance-center/financeCenterPdf';

/* ------------------------------------------------------------------ tipler */

export type InfoKind = 'identity' | 'bank' | 'crypto' | 'whatsapp';
export type InfoStatus = 'pending' | 'submitted' | 'accepted' | 'rejected' | 'cancelled';

/**
 * Beyan değeri: metin alanları düz string, görsel alanları depo yolu dizisidir.
 * (20270228781000_info_requests_revisions_documents.sql ile görsel tipi geldi.)
 */
export type InfoValue = string | string[] | null;

export interface InfoField {
  key: string;
  group: string;
  required: boolean;
  label_tr: string;
  label_en: string;
  max_length: number;
  pattern?: string;
  uppercase?: boolean;
  field_type?: string;
  options?: string[] | null;
  hint_tr?: string | null;
  hint_en?: string | null;
  /** Alan yöneticinin canlı kataloğundan mı geldi (yalnız bilgi amaçlı). */
  live?: boolean | null;
}

export type InfoCatalog = Record<InfoKind, InfoField[]>;

/** Talebe yüklenmiş bir belge/görsel kaydı (info_request_documents). */
export interface InfoDocumentRow {
  id: string;
  field_key: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  revision: number | null;
  registered_at: string | null;
}

/** Kullanıcının her gönderimi — "ne değişti" sorusunun cevabı. */
export interface InfoRevisionRow {
  id: string;
  revision: number;
  submitted_at: string | null;
  field_count: number;
  values: Record<string, InfoValue>;
}

export interface InfoRequestRow {
  id: string;
  user_id: string;
  kind: InfoKind;
  status: InfoStatus;
  requested_fields: string[];
  field_catalog: InfoField[];
  message: string | null;
  require_documents: boolean;
  /** Yalnız crypto taleplerinde dolu: istenen varlık ve ağ. */
  crypto_asset?: string | null;
  crypto_network?: string | null;
  requested_by: string | null;
  due_at: string | null;
  overdue: boolean;
  revision?: number | null;
  submission_count?: number | null;
  last_reopened_at?: string | null;
  document_count?: number | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  // Liste RPC'si bunları satıra ekler:
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  country_code?: string | null;
  requested_by_username?: string | null;
  submission?: {
    id: string;
    revision?: number | null;
    submitted_at: string;
    values: Record<string, InfoValue>;
  } | null;
}

export interface InfoListResult {
  rows: InfoRequestRow[];
  total_count: number;
  limit: number;
  offset: number;
  pending_count: number;
}

export interface InfoDetail {
  request: InfoRequestRow;
  user: {
    user_id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
  } | null;
  kyc: {
    status: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    documents: {
      kind: string;
      mime_type: string;
      storage_path?: string | null;
      uploaded_at: string;
    }[];
  };
  submission: {
    id: string;
    revision?: number | null;
    submitted_at: string;
    values: Record<string, InfoValue>;
    catalog?: InfoField[];
    document_kinds: string[];
  } | null;
  documents?: InfoDocumentRow[] | null;
  revisions?: InfoRevisionRow[] | null;
  group_labels?: Record<string, { tr?: string; en?: string; sort?: number }> | null;
  admin_note_history: {
    created_at: string;
    actor_username: string | null;
    action: string;
    note: string | null;
  }[];
}

export interface InfoListFilters {
  userId?: string | null;
  kind?: InfoKind | null;
  status?: InfoStatus | string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

/* ------------------------------------------------------------------ RPC'ler */

export function fetchCatalog(): Promise<InfoCatalog> {
  return rpc<InfoCatalog>('info_request_field_catalog');
}

export function listInfoRequests(filters: InfoListFilters = {}): Promise<InfoListResult> {
  return rpc<InfoListResult>('admin_list_info_requests', {
    p_user_id: filters.userId ?? null,
    p_kind: filters.kind ?? null,
    p_status: filters.status ?? null,
    p_search: filters.search?.trim() ? filters.search.trim() : null,
    p_limit: filters.limit ?? 50,
    p_offset: filters.offset ?? 0,
  });
}

export function getInfoRequest(requestId: string): Promise<InfoDetail> {
  return rpc<InfoDetail>('admin_get_info_request', { p_request_id: requestId });
}

export function createInfoRequest(input: {
  userId: string;
  kind: InfoKind;
  fields: string[];
  message?: string | null;
  dueDays?: number | null;
  requireDocuments?: boolean;
  cryptoAsset?: CryptoAssetKey | null;
  cryptoNetwork?: CryptoNetworkKey | null;
}): Promise<InfoRequestRow> {
  const isCrypto = input.kind === 'crypto';
  const isWhatsapp = input.kind === 'whatsapp';
  return rpc<InfoRequestRow>('admin_create_info_request', {
    p_user_id: input.userId,
    p_kind: input.kind,
    p_fields: isCrypto ? ['crypto_address'] : isWhatsapp ? ['whatsapp_number'] : input.fields,
    p_message: input.message?.trim() ? input.message.trim() : null,
    p_due_days: input.dueDays ?? null,
    p_require_documents:
      input.kind === 'bank' || isCrypto || isWhatsapp ? false : (input.requireDocuments ?? false),
    p_crypto_asset: isCrypto ? input.cryptoAsset ?? null : null,
    p_crypto_network: isCrypto ? input.cryptoNetwork ?? null : null,
  });
}

/* ------------------------------------------- kripto ödeme adresi + toplu */

export type CryptoAssetKey = 'usdt' | 'usdc';
export type CryptoNetworkKey = 'tron' | 'ethereum' | 'polygon';

export const CRYPTO_ASSET_OPTIONS: { key: CryptoAssetKey; label: string }[] = [
  { key: 'usdt', label: 'USDT' },
  { key: 'usdc', label: 'USDC' },
];

export const CRYPTO_NETWORK_OPTIONS: {
  key: CryptoNetworkKey;
  label: string;
  standard: string;
}[] = [
  { key: 'tron', label: 'TRON', standard: 'TRC-20' },
  { key: 'ethereum', label: 'Ethereum', standard: 'ERC-20' },
  { key: 'polygon', label: 'Polygon', standard: 'PoS' },
];

export function cryptoAssetLabel(value?: string | null): string {
  if (!value) return '—';
  return CRYPTO_ASSET_OPTIONS.find((option) => option.key === value)?.label ?? value.toUpperCase();
}

export function cryptoNetworkLabel(value?: string | null): string {
  if (!value) return '—';
  const option = CRYPTO_NETWORK_OPTIONS.find((entry) => entry.key === value);
  return option ? `${option.label} (${option.standard})` : value;
}

export function cryptoPairLabel(asset?: string | null, network?: string | null): string {
  const assetText = cryptoAssetLabel(asset);
  const networkText = cryptoNetworkLabel(network);
  if (assetText === '—' && networkText === '—') return '—';
  return `${assetText} · ${networkText}`;
}

export type InfoAudience = 'all' | 'female' | 'male' | 'selected';
export type InfoGenderGroup = 'all' | 'female' | 'male';

export interface InfoAudienceCounts {
  total: number;
  female: number;
  male: number;
}

export interface InfoTargetRow {
  user_id: string;
  username: string;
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

/** Kadın / erkek / tüm uygun hesap sayaçları. */
export function fetchInfoRequestAudience(): Promise<InfoAudienceCounts> {
  return rpc<InfoAudienceCounts>('admin_info_request_audience_counts', {});
}

/** Tek tek hedef arama (en az 2 karakter). `kind` verilirse `pending` yalnız o tür için hesaplanır. */
export function searchInfoRequestTargets(
  search: string,
  limit = 10,
  kind?: InfoKind | null,
): Promise<InfoTargetRow[]> {
  return rpc<InfoTargetRow[]>('admin_info_request_target_search', {
    p_search: search.trim(),
    p_limit: limit,
    p_kind: kind ?? null,
  });
}

export interface CreateInfoRequestBulkInput {
  kind: InfoKind;
  fields?: string[];
  message?: string | null;
  dueDays?: number | null;
  requireDocuments?: boolean;
  cryptoAsset?: CryptoAssetKey | null;
  cryptoNetwork?: CryptoNetworkKey | null;
  audience: InfoAudience;
  /** Yalnız audience='all' iken uygulanır; female/male kısayolu da kabul edilir. */
  gender?: InfoGenderGroup;
  userIds?: string[];
}

export function createInfoRequestBulk(
  input: CreateInfoRequestBulkInput,
): Promise<InfoBulkCreateResult> {
  const isCrypto = input.kind === 'crypto';
  const isWhatsapp = input.kind === 'whatsapp';
  const gender =
    input.audience === 'female' || input.audience === 'male'
      ? input.audience
      : input.audience === 'all'
        ? input.gender ?? 'all'
        : 'all';
  return rpc<InfoBulkCreateResult>('admin_create_info_request_bulk', {
    p_kind: input.kind,
    p_fields: isCrypto ? ['crypto_address'] : isWhatsapp ? ['whatsapp_number'] : input.fields ?? [],
    p_message: input.message?.trim() ? input.message.trim() : null,
    p_due_days: input.dueDays ?? null,
    p_require_documents:
      input.kind === 'identity' ? Boolean(input.requireDocuments) : false,
    p_crypto_asset: isCrypto ? input.cryptoAsset ?? null : null,
    p_crypto_network: isCrypto ? input.cryptoNetwork ?? null : null,
    p_audience: input.audience === 'selected' ? 'selected' : 'all',
    p_gender: gender,
    p_user_ids: input.audience === 'selected' ? input.userIds ?? [] : null,
  });
}

/* --------------------------------------------- yönetici iletişim rehberi */

/**
 * Rehber satırı: kullanıcının en güncel kabul edilmiş/gönderilmiş kripto adresi
 * veya WhatsApp numarası. Ham değer yalnız `users.info_requests.manage`
 * yetkisiyle döner ve sunucu her çağrıyı denetim kaydına yazar.
 */
export interface InfoContactRow {
  request_id: string;
  user_id: string;
  username: string;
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
  revision: number;
  submitted_at: string;
  status: 'submitted' | 'accepted';
}

export interface InfoContactDirectoryResult {
  rows: InfoContactRow[];
  total_count: number;
  limit: number;
  offset: number;
  counts: { all: number; whatsapp: number; crypto: number };
}

export interface InfoContactDirectoryFilters {
  kind?: InfoContactKind | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

export function fetchInfoContactDirectory(
  filters: InfoContactDirectoryFilters = {},
): Promise<InfoContactDirectoryResult> {
  return rpc<InfoContactDirectoryResult>('admin_info_contact_directory', {
    p_kind: filters.kind ?? null,
    p_search: filters.search?.trim() ? filters.search.trim() : null,
    p_limit: filters.limit ?? 60,
    p_offset: filters.offset ?? 0,
  });
}

/** WhatsApp wa.me bağlantısı: yalnız rakamlar kalır. */
export function whatsappWaLink(digits?: string | null): string | null {
  const clean = (digits ?? '').replace(/\D/g, '');
  return clean ? `https://wa.me/${clean}` : null;
}

export function contactFullName(row: Pick<InfoContactRow, 'first_name' | 'last_name' | 'display_name' | 'username'>): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return full || row.display_name || row.username;
}

export function reviewInfoRequest(
  requestId: string,
  decision: 'accepted' | 'rejected',
  note?: string | null,
): Promise<InfoRequestRow> {
  return rpc<InfoRequestRow>('admin_review_info_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_note: note?.trim() ? note.trim() : null,
  });
}

export function cancelInfoRequest(requestId: string, reason?: string | null): Promise<InfoRequestRow> {
  return rpc<InfoRequestRow>('admin_cancel_info_request', {
    p_request_id: requestId,
    p_reason: reason?.trim() ? reason.trim() : null,
  });
}

/**
 * Eksik bilgi için aynı talebi yeniden açar.
 *
 * Talep kapanmaz: gönderilen değerler defterde durur ve kullanıcı formu dolu
 * açar. p_add_fields ile yeni alan istenir, p_remove_fields ile alan düşürülür,
 * p_note kullanıcıya gider ve yeni bir revizyon sırası açılır.
 */
export function reopenInfoRequest(input: {
  requestId: string;
  note: string;
  addFields?: string[];
  removeFields?: string[];
  dueDays?: number | null;
}): Promise<InfoRequestRow> {
  return rpc<InfoRequestRow>('admin_reopen_info_request', {
    p_request_id: input.requestId,
    p_note: input.note.trim(),
    p_add_fields: input.addFields ?? [],
    p_remove_fields: input.removeFields ?? [],
    p_due_days: input.dueDays ?? null,
  });
}

/* ------------------------------------------------- canlı alan kataloğu */

/** admin_list_info_fields satırı: built-in + canlı birleşimi. */
export interface InfoFieldRow extends InfoField {
  kind: InfoKind;
  enabled: boolean;
  origin: 'builtin' | 'live';
  overrides_builtin: boolean;
  id: string | null;
  updated_at: string | null;
}

export interface InfoFieldCatalogData {
  rows: InfoFieldRow[];
  groups?: Record<string, { tr?: string; en?: string; sort?: number }> | null;
  can_manage?: boolean;
}

export function fetchFieldCatalog(kind?: InfoKind | null): Promise<InfoFieldCatalogData> {
  return rpc<InfoFieldCatalogData>('admin_list_info_fields', { p_kind: kind ?? null });
}

export function upsertInfoField(input: {
  kind: InfoKind;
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
  return rpc<Record<string, unknown>>('admin_upsert_info_field', {
    p_kind: input.kind,
    p_key: input.key,
    p_label_tr: input.labelTr,
    p_label_en: input.labelEn,
    p_group_key: input.groupKey || null,
    p_field_type: input.fieldType || 'text',
    p_required: Boolean(input.required),
    p_max_length: input.maxLength ?? null,
    p_pattern: input.pattern || null,
    p_uppercase: Boolean(input.uppercase),
    p_options: input.options ?? [],
    p_hint_tr: input.hintTr || null,
    p_hint_en: input.hintEn || null,
    p_sort_order: input.sortOrder ?? null,
    p_enabled: input.enabled !== false,
  });
}

export function setInfoFieldEnabled(kind: InfoKind, key: string, enabled: boolean): Promise<unknown> {
  return rpc<unknown>('admin_set_info_field_enabled', {
    p_kind: kind,
    p_key: key,
    p_enabled: enabled,
  });
}

export function deleteInfoField(kind: InfoKind, key: string): Promise<unknown> {
  return rpc<unknown>('admin_delete_info_field', { p_kind: kind, p_key: key });
}

export function upsertInfoGroup(input: {
  groupKey: string;
  labelTr: string;
  labelEn: string;
  sortOrder?: number | null;
  enabled?: boolean;
}): Promise<unknown> {
  return rpc<unknown>('admin_upsert_info_group', {
    p_group_key: input.groupKey,
    p_label_tr: input.labelTr,
    p_label_en: input.labelEn,
    p_sort_order: input.sortOrder ?? null,
    p_enabled: input.enabled !== false,
  });
}

/* ------------------------------------------------------------- görseller */

export const INFO_DOC_BUCKET = 'info-request-docs';
export const KYC_DOC_BUCKET = 'kyc-documents';

/** İmzalı bağlantı önbelleği: URL 600 sn geçerli, biz 240 sn tutuyoruz. */
const docUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** Özel kova yolunu kısa ömürlü imzalı görsele çevirir; olmazsa null. */
export async function infoDocUrl(
  path: string | null | undefined,
  bucket: string = INFO_DOC_BUCKET,
): Promise<string | null> {
  if (!path) return null;
  const cacheKey = `${bucket}|${path}`;
  const hit = docUrlCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) return null;
  const url = data.signedUrl;
  docUrlCache.set(cacheKey, { url, expiresAt: Date.now() + 240_000 });
  return url;
}

/** Birden çok yol için `yol → imzalı URL` eşlemesi (başarısızlar atlanır). */
export async function infoDocUrls(
  paths: Iterable<string | null | undefined>,
  bucket: string = INFO_DOC_BUCKET,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const entries = Array.from(new Set(Array.from(paths).filter((path): path is string => Boolean(path))));
  const urls = await Promise.all(entries.map((path) => infoDocUrl(path, bucket)));
  entries.forEach((path, index) => {
    const url = urls[index];
    if (url) out[path] = url;
  });
  return out;
}

/* ------------------------------------------------------------- etiketler */

export const KIND_LABELS: Record<InfoKind, string> = {
  identity: 'Kimlik bilgisi',
  bank: 'Banka bilgisi',
  crypto: 'Kripto ödeme adresi',
  whatsapp: 'WhatsApp numarası',
};

/** Talep türü sırası: formlarda ve filtrelerde ortak. */
export const INFO_KIND_ORDER: InfoKind[] = ['identity', 'bank', 'crypto', 'whatsapp'];

/** Yönetici rehberindeki iletişim türleri. */
export type InfoContactKind = 'whatsapp' | 'crypto';

export const STATUS_LABELS: Record<InfoStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  submitted: { label: 'Gönderildi', tone: 'blue' },
  accepted: { label: 'Kabul edildi', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  cancelled: { label: 'İptal', tone: 'gray' },
};

export const GROUP_LABELS: Record<string, string> = {
  identity: 'Kimlik',
  contact: 'İletişim / Adres',
  account: 'Banka hesabı',
  tax: 'Vergi',
  documents: 'Belgeler / Görseller',
  custom: 'Diğer',
  crypto: 'Ödeme adresi',
  whatsapp: 'WhatsApp numarası',
};

/** Bölüm adı: yöneticinin canlı etiketi varsa o, yoksa yerleşik Türkçe ad. */
export function groupLabel(
  group: string,
  labels?: Record<string, { tr?: string; en?: string }> | null,
): string {
  const live = labels?.[group]?.tr;
  if (live) return live;
  return GROUP_LABELS[group] ?? group;
}

export const FIELD_TYPE_LABELS: Record<string, string> = {
  text: 'Metin',
  multiline: 'Çok satır',
  date: 'Tarih',
  country: 'Ülke',
  bank: 'Banka',
  select: 'Seçim',
  image: 'Görsel',
};

export function fieldTypeName(type?: string | null): string {
  if (!type) return 'Metin';
  return FIELD_TYPE_LABELS[type] ?? type;
}

/** Değeri tek satıra çevirir; görsel dizileri "n görsel" olarak görünür. */
export function valueText(value: InfoValue | undefined, empty = '—'): string {
  if (value === null || value === undefined || value === '') return empty;
  if (Array.isArray(value)) return `${value.length} görsel`;
  return value;
}

/** Görsel alanındaki depo yolları (metin alanlarda boş dizi). */
export function imagePaths(value: InfoValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string' && entry) : [];
}

/** Depo yolundan dosya adı; rapor ve listede tam uuid yolu göstermeyiz. */
export function docFileName(path: string): string {
  return path.split('/').pop() ?? path;
}

/** Beyan + revizyon + KYC kayıtlarından görsel yollarını toplar. */
export function collectDocumentPaths(detail: InfoDetail): string[] {
  const paths: string[] = [];
  for (const doc of detail.documents ?? []) paths.push(doc.storage_path);
  const payloads: (Record<string, InfoValue> | undefined)[] = [
    detail.submission?.values,
    ...(detail.revisions ?? []).map((revision) => revision.values),
  ];
  for (const values of payloads) {
    if (!values) continue;
    for (const value of Object.values(values)) paths.push(...imagePaths(value));
  }
  return Array.from(new Set(paths.filter(Boolean)));
}

export function fieldLabel(field: InfoField): string {
  return field.label_tr || field.key;
}

export function labelForField(fields: InfoField[], key: string): string {
  const found = fields.find((field) => field.key === key);
  return found ? fieldLabel(found) : key;
}

/** Talep formundaki duyarlı alanlar: ekranda bile maskeleme seçeneği sunar. */
export const SENSITIVE_KEYS = new Set([
  'iban',
  'national_id',
  'id_number',
  'id_series',
  'account_number',
  'tax_id',
  'swift_bic',
  'credit_card_number',
  'crypto_address',
  'whatsapp_number',
]);

/* --------------------------------------------------------------------- PDF */

function table(
  title: string,
  columns: PdfTable['columns'],
  rows: PdfTableCell[][],
  note?: string,
): PdfTable {
  return { title, columns, rows, note };
}

/** Kullanıcı hücresi: avatar RPC yükünde varsa küçük görselle birlikte basılır. */
function personCell(label: string, avatar?: string | null): PdfTableCell {
  return avatar ? { text: label, avatar } : label;
}

/**
 * Filtrelenmiş talep listesinin PDF'i. Yalnız maskeli değerleri içerir; ham
 * bilgi bu belgeye hiç girmez, tekil talepte kullanıcı adı alanına yazılır.
 */
export function infoRequestListPdfDoc(
  result: InfoListResult,
  adminName: string,
  filters: { kind?: string | null; status?: string | null; search?: string | null },
): FinanceReportDoc {
  const rows = result.rows;
  const created = rows.map((row) => row.created_at).sort();
  const summary = [
    { label: 'Toplam talep', value: String(result.total_count) },
    { label: 'Sayfadaki kayıt', value: String(rows.length) },
    { label: 'Bekleyen', value: String(result.pending_count) },
    {
      label: 'Yanıtlanan',
      value: String(rows.filter((row) => row.status !== 'pending').length),
    },
    {
      label: 'Süresi dolan',
      value: String(rows.filter((row) => row.overdue).length),
    },
  ];

  return {
    kind: 'bilgi-talepleri-listesi',
    title: 'Kimlik / Banka / Kripto / WhatsApp Talepleri',
    subtitle: 'Maskeli liste; ham beyan değerleri belgeye yazılmaz.',
    fromDate: created[0] ?? new Date().toISOString(),
    toDate: created[created.length - 1] ?? new Date().toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    generatedAt: formatDateTime(new Date().toISOString()),
    adminName,
    filtersSummary: [
      filters.kind ? `tür ${KIND_LABELS[filters.kind as InfoKind] ?? filters.kind}` : null,
      filters.status ? `durum ${STATUS_LABELS[filters.status as InfoStatus]?.label ?? filters.status}` : null,
      filters.search ? `arama "${filters.search}"` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    summary,
    charts: [],
    tables: [
      table(
        'Talepler',
        [
          { label: 'Kullanıcı', width: '18%' },
          { label: 'Tür', width: '12%' },
          { label: 'Durum', width: '12%' },
          { label: 'İstenen alanlar', width: '26%' },
          { label: 'Son tarih', width: '15%' },
          { label: 'Açan', width: '17%' },
        ],
        rows.map((row) => [
          personCell(row.username ? `@${row.username}` : shortId(row.user_id), row.avatar_url),
          row.kind === 'crypto'
            ? `${KIND_LABELS[row.kind]} · ${cryptoPairLabel(row.crypto_asset, row.crypto_network)}`
            : KIND_LABELS[row.kind] ?? row.kind,
          STATUS_LABELS[row.status]?.label ?? row.status,
          row.requested_fields
            .map((key) => labelForField(row.field_catalog, key))
            .join(', '),
          row.due_at ? formatDateTime(row.due_at) : 'süre yok',
          row.requested_by_username ? `@${row.requested_by_username}` : '—',
        ]),
        `Oluşturma ${formatDateTime(new Date().toISOString())} · ${rows.length} kayıt listelendi.`,
      ),
    ],
    notes: [
      'Liste RPC beyan değerlerini maskeler; ham bilgi yalnız tekil talep penceresinde ve denetim kaydına yazılarak açılır.',
      'Bu belge kişisel veri referansı içerir: yalnızca yetkili yöneticiyle paylaşın.',
    ],
  };
}

/**
 * Tek talebin PDF'i: talep bilgileri, beyan edilen ham değerler, yüklenen
 * görseller (belgeye gömülür), gönderim/revizyon geçmişi, KYC ve yönetici
 * notları. Başlıktaki avatar `subject.avatarUrl` üzerinden gömülür.
 *
 * Ham değer yalnız manage yetkisi olan admin'de görüntülendiği için belge de o
 * yetkinin ardından üretilir. `urls`, çağırının infoDocUrls() ile aldığı
 * `depo yolu → imzalı URL` eşlemesidir; imzalar kısa ömürlü olduğu için
 * belge üretimi hemen ardından çağrılır.
 */
export function infoRequestPdfDoc(
  detail: InfoDetail,
  adminName: string,
  urls: Record<string, string> = {},
): FinanceReportDoc {
  const req = detail.request;
  const fields = req.field_catalog ?? [];
  const values = detail.submission?.values ?? {};
  const user = detail.user;
  const documents = detail.documents ?? [];
  const revisions = detail.revisions ?? [];
  const labels = detail.group_labels;

  const summary = [
    { label: 'Tür', value: KIND_LABELS[req.kind] ?? req.kind },
    ...(req.kind === 'crypto'
      ? [
          { label: 'Varlık', value: cryptoAssetLabel(req.crypto_asset) },
          { label: 'Ağ', value: cryptoNetworkLabel(req.crypto_network) },
        ]
      : []),
    { label: 'Durum', value: STATUS_LABELS[req.status]?.label ?? req.status },
    { label: 'İstenen alan', value: String(fields.length) },
    { label: 'Beyan edilen', value: String(Object.keys(values).length) },
    {
      label: 'Gönderim',
      value: `${req.submission_count ?? (detail.submission ? 1 : 0)} gönderim · rev. ${req.revision ?? 1}`,
    },
    { label: 'Yüklenen görsel', value: String(documents.length) },
    { label: 'Belge isteniyor', value: req.require_documents ? 'Evet' : 'Hayır' },
    { label: 'KYC durumu', value: detail.kyc.status ?? 'yok' },
    { label: 'KYC belgesi', value: String(detail.kyc.documents.length) },
    { label: 'Son tarih', value: req.due_at ? formatDateTime(req.due_at) : '—' },
  ];

  const tables: PdfTable[] = [
    table(
      'Beyan edilen bilgiler',
      [
        { label: 'Alan', width: '34%' },
        { label: 'Değer', width: '40%' },
        { label: 'Bölüm / tip', width: '26%' },
      ],
      fields.map((field) => {
        const paths = imagePaths(values[field.key]);
        const shown = paths.length
          ? `${valueText(values[field.key])} · ${paths.map((path) => docFileName(path)).join(', ')}`
          : valueText(values[field.key]);
        return [
          fieldLabel(field),
          shown,
          `${groupLabel(field.group, labels)} · ${fieldTypeName(field.field_type)}${
            field.required ? ' · zorunlu' : ''
          }`,
        ];
      }),
      detail.submission
        ? `Kullanıcı gönderimi: ${formatDateTime(detail.submission.submitted_at)}${
            req.last_reopened_at ? ` · yeniden açılma ${formatDateTime(req.last_reopened_at)}` : ''
          }`
        : 'Kullanıcı henüz yanıt göndermedi.',
    ),
  ];

  if (revisions.length > 1) {
    tables.push(
      table(
        'Gönderim (revizyon) geçmişi',
        [
          { label: 'Rev.', width: '9%' },
          { label: 'Tarih', width: '21%' },
          { label: 'Alan', width: '9%' },
          { label: 'Gönderilen değerler', width: '*' },
        ],
        revisions.map((revision) => [
          String(revision.revision),
          formatDateTime(revision.submitted_at),
          String(revision.field_count),
          Object.entries(revision.values ?? {})
            .map(([key, value]) => {
              const field = fields.find((entry) => entry.key === key);
              return `${field ? fieldLabel(field) : key}: ${valueText(value, '—')}`;
            })
            .join(' · '),
        ]),
        'Her gönderim eklenemez kayıt olarak durur; eksik bilgi istendiğinde aynı talep yeniden açılır.',
      ),
    );
  }

  if (detail.kyc.documents.length) {
    tables.push(
      table(
        'KYC belgeleri',
        [
          { label: 'Tür', width: '34%' },
          { label: 'Format', width: '33%' },
          { label: 'Yükleme', width: '*' },
        ],
        detail.kyc.documents.map((doc) => [
          doc.kind,
          doc.mime_type,
          formatDateTime(doc.uploaded_at),
        ]),
      ),
    );
  }

  tables.push(
    table(
      'Yönetici işlemleri',
      [
        { label: 'Tarih', width: '22%' },
        { label: 'Yetkili', width: '20%' },
        { label: 'İşlem', width: '24%' },
        { label: 'Not', width: '*' },
      ],
      detail.admin_note_history.map((row) => [
        formatDateTime(row.created_at),
        row.actor_username ? `@${row.actor_username}` : '—',
        row.action,
        row.note ?? '—',
      ]),
    ),
  );

  const galleryItems: PdfGalleryItem[] = documents
    .filter((doc) => urls[doc.storage_path])
    .map((doc) => {
      const field = fields.find((entry) => entry.key === doc.field_key);
      return {
        url: urls[doc.storage_path],
        caption: `${field ? fieldLabel(field) : doc.field_key} · rev. ${doc.revision ?? '—'} · ${formatDateTime(
          doc.registered_at,
        )} · ${docFileName(doc.storage_path)}`,
      };
    });

  return {
    kind: `bilgi-talebi-${req.kind}-${req.id.slice(0, 8)}`,
    title: `${KIND_LABELS[req.kind] ?? 'Bilgi'} Talebi · @${user?.username ?? '—'}`,
    subject: {
      name: user?.username ? `@${user.username}` : null,
      meta: user?.display_name && user.display_name !== user.username ? user.display_name : null,
      avatarUrl: user?.avatar_url,
    },
    subtitle: req.message ?? undefined,
    fromDate: req.created_at,
    toDate: req.reviewed_at ?? req.cancelled_at ?? req.submitted_at ?? req.created_at,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    generatedAt: formatDateTime(new Date().toISOString()),
    adminName,
    filtersSummary: `Kullanıcı @${user?.username ?? '—'}${
      user?.display_name && user.display_name !== user.username ? ` (${user.display_name})` : ''
    } · ${countryLabel(user?.country_code)} · talep ${formatDateTime(req.created_at)} · açan ${
      req.requested_by ? 'yetkili' : '—'
    }`,
    summary,
    charts: [],
    tables,
    gallery: galleryItems.length
      ? {
          title: `Beyanda yüklenen görseller (${galleryItems.length})`,
          note: 'Görseller rapora gömülür; imzalı bağlantılar süresi geçtiğinde panelde yeniden açılır.',
          items: galleryItems,
        }
      : undefined,
    notes: [
      req.review_note ? `İnceleme notu: ${req.review_note}` : 'İnceleme notu yok.',
      req.cancel_reason ? `İptal gerekçesi: ${req.cancel_reason}` : null,
      detail.submission?.document_kinds.length
        ? `Beyanla birlikte gelen belge türleri: ${detail.submission.document_kinds.join(', ')}`
        : null,
      documents.length && !galleryItems.length
        ? 'Beyan görselleri için imzalı bağlantı alınamadı (dosya silinmiş veya erişilemiyor olabilir); görseller panelde denenebilir.'
        : null,
      'Beyan kaydı eklenemez-değiştirilemez-kirilamazdır; kullanıcı hangi değeri ne zaman gönderdiyse odur.',
      'Bu belge kişisel veri içerir: yalnızca yetkili yöneticiyle paylaşın.',
    ].filter((note): note is string => Boolean(note)),
  };
}

