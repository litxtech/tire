import { supabase } from '@/services/supabase';
import { DataError, toDataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';

export const WALLET_DOCUMENTS_BUCKET = 'wallet-documents';

export type WalletDocumentKind = 'receipt' | 'transfer' | 'official' | 'other';

export interface WalletDocument {
  id: string;
  kind: WalletDocumentKind;
  title: string;
  note: string | null;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string | null;
  createdAt: string;
}

export type SentGiftContext = 'live' | 'call' | 'post' | 'chat' | 'other';

export interface SentGiftRecipient {
  id: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
}

export interface SentGift {
  id: string;
  giftId: string;
  giftNameTr: string;
  giftNameEn: string;
  rarity: string | null;
  quantity: number;
  unitPrice: number;
  totalCoins: number;
  status: string;
  context: SentGiftContext;
  recipient: SentGiftRecipient | null;
  createdAt: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asNullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

async function requireUser(): Promise<void> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error || !session?.user) throw new DataError('errors.sessionRequired');
}

const DOCUMENT_KINDS: readonly WalletDocumentKind[] = ['receipt', 'transfer', 'official', 'other'];
const GIFT_CONTEXTS: readonly SentGiftContext[] = ['live', 'call', 'post', 'chat', 'other'];

function mapWalletDocument(raw: unknown): WalletDocument | null {
  const row = asRecord(raw);
  const id = asText(row.id);
  const storagePath = asText(row.storage_path);
  if (!id || !storagePath) return null;
  const kind = asText(row.kind) as WalletDocumentKind;
  return {
    id,
    kind: DOCUMENT_KINDS.includes(kind) ? kind : 'other',
    title: asText(row.title),
    note: asNullableText(row.note),
    storagePath,
    mimeType: asText(row.mime_type).toLowerCase(),
    sizeBytes: asNumber(row.size_bytes),
    originalName: asNullableText(row.original_name),
    createdAt: asText(row.created_at),
  };
}

function mapSentGift(raw: unknown): SentGift | null {
  const row = asRecord(raw);
  const id = asText(row.id);
  if (!id) return null;
  const context = asText(row.context) as SentGiftContext;
  const recipientRow = asRecord(row.recipient);
  const recipientId = asText(recipientRow.id);
  return {
    id,
    giftId: asText(row.gift_id),
    giftNameTr: asText(row.gift_name_tr),
    giftNameEn: asText(row.gift_name_en),
    rarity: asNullableText(row.rarity),
    quantity: asNumber(row.quantity),
    unitPrice: asNumber(row.unit_price),
    totalCoins: asNumber(row.total_coins),
    status: asText(row.status) || 'sent',
    context: GIFT_CONTEXTS.includes(context) ? context : 'other',
    recipient: recipientId
      ? {
          id: recipientId,
          username: asNullableText(recipientRow.username),
          firstName: asNullableText(recipientRow.first_name),
          lastName: asNullableText(recipientRow.last_name),
        }
      : null,
    createdAt: asText(row.created_at),
  };
}

function itemsOf(data: unknown): unknown[] {
  const items = asRecord(data).items;
  return Array.isArray(items) ? items : [];
}

export async function fetchMyWalletDocuments(): Promise<WalletDocument[]> {
  await requireUser();
  const { data, error } = await supabase.rpc('my_wallet_documents');
  if (error) throw toDataError(error, 'wallet.documents.loadError');
  return itemsOf(data)
    .map(mapWalletDocument)
    .filter((item): item is WalletDocument => item !== null);
}

export async function fetchMySentGifts(limit = 200): Promise<SentGift[]> {
  await requireUser();
  const { data, error } = await supabase.rpc('my_sent_gifts', { p_limit: limit });
  if (error) throw toDataError(error, 'wallet.sentGifts.loadError');
  return itemsOf(data)
    .map(mapSentGift)
    .filter((item): item is SentGift => item !== null);
}

/**
 * Cüzdan belgesi özel kovada durur; görüntüleme için kısa ömürlü imzalı URL
 * üretilir. URL yalnızca isteği yapan kullanıcının (veya yetkili yöneticinin)
 * okuyabildiği nesne için döner.
 */
export async function signedWalletDocumentUrl(
  storagePath: string,
  expiresIn = 900
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(WALLET_DOCUMENTS_BUCKET)
    .createSignedUrl(storagePath, expiresIn);
  if (error || !data?.signedUrl) {
    throw toDataError(error, 'wallet.documents.openError');
  }
  return data.signedUrl;
}

export function isImageDocument(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith('image/');
}

export function documentKindLabelKey(kind: WalletDocumentKind): TranslationKey {
  switch (kind) {
    case 'receipt':
      return 'wallet.documents.kind.receipt';
    case 'transfer':
      return 'wallet.documents.kind.transfer';
    case 'official':
      return 'wallet.documents.kind.official';
    case 'other':
    default:
      return 'wallet.documents.kind.other';
  }
}

export function sentGiftContextLabelKey(context: SentGiftContext): TranslationKey {
  switch (context) {
    case 'live':
      return 'wallet.sentGifts.context.live';
    case 'call':
      return 'wallet.sentGifts.context.call';
    case 'post':
      return 'wallet.sentGifts.context.post';
    case 'chat':
      return 'wallet.sentGifts.context.chat';
    case 'other':
    default:
      return 'wallet.sentGifts.context.other';
  }
}

export function giftDisplayName(
  gift: Pick<SentGift, 'giftNameTr' | 'giftNameEn'>,
  locale: string
): string {
  const tr = gift.giftNameTr.trim();
  const en = gift.giftNameEn.trim();
  return locale.toLowerCase().startsWith('tr') ? tr || en || '—' : en || tr || '—';
}

export function recipientDisplayName(recipient: SentGiftRecipient | null): string {
  if (!recipient) return '—';
  if (recipient.username) return `@${recipient.username}`;
  const full = [recipient.firstName, recipient.lastName].filter(Boolean).join(' ').trim();
  return full || '—';
}

export function formatDocumentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
