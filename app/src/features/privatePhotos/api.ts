import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import { markPrivatePhotosDirty } from './refreshFlag';
import type {
  PrivatePhoto,
  PrivatePhotoCollectionItem,
  PrivatePhotoCursor,
  PrivatePhotoPage,
  PrivatePhotoReceipt,
  PrivatePhotoSaleItem,
  PrivatePhotoSales,
  PrivatePhotoSalesSummary,
  PrivatePhotoSeller,
} from './types';

const ERROR_KEYS: [string, TranslationKey][] = [
  ['insufficient_balance', 'privatePhotos.errors.insufficientBalance'],
  ['already_sold', 'privatePhotos.errors.alreadySold'],
  ['not_available', 'privatePhotos.errors.notAvailable'],
  ['cannot_buy_own', 'privatePhotos.errors.cannotBuyOwn'],
  ['photo_not_found', 'privatePhotos.errors.notFound'],
  ['content_not_found', 'privatePhotos.errors.notFound'],
  ['content_not_available', 'privatePhotos.errors.notAvailable'],
  ['cannot_report_self', 'privatePhotos.errors.cannotReportSelf'],
  ['invalid_price', 'privatePhotos.errors.invalidPrice'],
  ['price_out_of_range', 'privatePhotos.errors.invalidPrice'],
  ['caption_too_long', 'privatePhotos.errors.captionTooLong'],
  ['details_too_long', 'privatePhotos.errors.detailsTooLong'],
  ['invalid_preview', 'privatePhotos.errors.invalidMedia'],
  ['invalid_media', 'privatePhotos.errors.invalidMedia'],
  ['too_many_listings', 'privatePhotos.errors.tooManyListings'],
  ['idempotency_conflict', 'privatePhotos.errors.purchase'],
  ['forbidden', 'privatePhotos.errors.forbidden'],
  ['not_authenticated', 'errors.sessionRequired'],
  ['invalid_cursor', 'privatePhotos.errors.load'],
];

/** Sunucu RPC hata mesajlarını kullanıcıya gösterilebilir anahtarlara çevirir. */
export function toPrivatePhotoError(
  error: unknown,
  fallback: TranslationKey = 'privatePhotos.errors.load'
): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string } | undefined;
  const message = `${raw?.message ?? (error instanceof Error ? error.message : '')}`.toLowerCase();
  if (/network request failed|failed to fetch|networkerror/.test(message)) {
    return new DataError('errors.network', raw?.code, error);
  }
  for (const [needle, key] of ERROR_KEYS) {
    if (message.includes(needle)) return new DataError(key, raw?.code, error);
  }
  return toDataError(error, fallback);
}

async function invoke<T>(
  fn: string,
  args: Record<string, unknown>,
  fallback: TranslationKey
): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toPrivatePhotoError(error, fallback);
  return data as T;
}

interface RawSeller {
  id?: string;
  username?: string;
  avatar_url?: string | null;
  verified?: boolean | null;
  gender?: string | null;
  identity_gender?: string | null;
  country_code?: string | null;
  price_per_minute?: number | null;
}

interface RawPhoto {
  id?: string;
  seller_id?: string;
  caption?: string | null;
  price_coins?: number;
  preview_url?: string | null;
  status?: string;
  sold_at?: string | null;
  created_at?: string;
  is_owner?: boolean | null;
  purchased_by_me?: boolean | null;
  price_paid?: number | null;
  purchased_at?: string | null;
  /** Yalnızca feed.moderate yetkili hesabın listesinde true gelir. */
  feed_hidden?: boolean;
  my_report?: {
    status?: string;
    reason?: string;
    created_at?: string;
    resolution?: string | null;
    resolved_at?: string | null;
  } | null;
  seller?: RawSeller | null;
}

function normalizeGender(value?: string | null): 'male' | 'female' | null {
  return value === 'male' || value === 'female' ? value : null;
}

function normalizeStatus(value?: string): PrivatePhoto['status'] {
  if (value === 'sold' || value === 'withdrawn' || value === 'removed') return value;
  return 'active';
}

function mapSeller(raw: RawSeller | null | undefined): PrivatePhotoSeller {
  return {
    id: raw?.id ?? '',
    username: raw?.username ?? '',
    avatarUrl: raw?.avatar_url ?? null,
    verified: Boolean(raw?.verified),
    gender: normalizeGender(raw?.gender),
    identityGender: normalizeGender(raw?.identity_gender),
    countryCode: raw?.country_code ?? null,
    pricePerMinute:
      typeof raw?.price_per_minute === 'number' ? raw.price_per_minute : null,
  };
}

function mapPhoto(raw: RawPhoto): PrivatePhoto {
  return {
    id: raw.id ?? '',
    sellerId: raw.seller_id ?? '',
    caption: raw.caption ?? null,
    priceCoins: Number(raw.price_coins ?? 0),
    previewUrl: raw.preview_url ?? null,
    status: normalizeStatus(raw.status),
    soldAt: raw.sold_at ?? null,
    createdAt: raw.created_at ?? '',
    isOwner: Boolean(raw.is_owner),
    purchasedByMe: Boolean(raw.purchased_by_me),
    pricePaid: typeof raw.price_paid === 'number' ? raw.price_paid : null,
    purchasedAt: raw.purchased_at ?? null,
    myReport: raw.my_report?.status
      ? {
          status: raw.my_report.status,
          reason: raw.my_report.reason ?? '',
          createdAt: raw.my_report.created_at ?? '',
          resolution: raw.my_report.resolution ?? null,
          resolvedAt: raw.my_report.resolved_at ?? null,
        }
      : null,
    feedHidden: raw.feed_hidden === true,
    seller: mapSeller(raw.seller),
  };
}

export async function createPrivatePhoto(input: {
  caption: string | null;
  priceCoins: number;
  previewUrl: string;
  originalKey: string;
}): Promise<PrivatePhoto> {
  const raw = await invoke<RawPhoto>(
    'private_photo_create',
    {
      p_caption: input.caption,
      p_price_coins: input.priceCoins,
      p_preview_url: input.previewUrl,
      p_original_key: input.originalKey,
    },
    'privatePhotos.errors.publish'
  );
  markPrivatePhotosDirty();
  return mapPhoto(raw);
}

export async function withdrawPrivatePhoto(photoId: string): Promise<void> {
  await invoke<{ id?: string; status?: string }>(
    'private_photo_withdraw',
    { p_photo_id: photoId },
    'privatePhotos.errors.withdraw'
  );
  markPrivatePhotosDirty();
  markFeedDirty();
}

export async function fetchPrivatePhotosPage(
  cursor: PrivatePhotoCursor | null,
  limit = 24
): Promise<PrivatePhotoPage> {
  const raw = await invoke<{ items?: RawPhoto[]; next_cursor?: { created_at?: string; id?: string } | null }>(
    'private_photo_list_active',
    {
      p_cursor: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
      p_limit: limit,
    },
    'privatePhotos.errors.load'
  );
  const items = (raw?.items ?? []).map(mapPhoto);
  const next = raw?.next_cursor;
  return {
    items,
    nextCursor: next?.created_at && next?.id ? { createdAt: next.created_at, id: next.id } : null,
  };
}

export async function fetchPrivatePhoto(photoId: string): Promise<PrivatePhoto> {
  const raw = await invoke<RawPhoto>(
    'private_photo_get',
    { p_photo_id: photoId },
    'privatePhotos.errors.load'
  );
  return mapPhoto(raw);
}

export async function purchasePrivatePhoto(
  photoId: string,
  idempotencyKey: string
): Promise<PrivatePhotoReceipt> {
  const raw = await invoke<{
    purchase_id?: string;
    photo_id?: string;
    buyer_id?: string;
    seller_id?: string;
    price_coins?: number;
    seller_coins?: number;
    commission_coins?: number;
    bonus_coins_spent?: number;
    purchased_coins_spent?: number;
    purchased_at?: string;
    photo?: RawPhoto | null;
  }>('private_photo_purchase', { p_photo_id: photoId, p_idempotency_key: idempotencyKey }, 'privatePhotos.errors.purchase');
  markPrivatePhotosDirty();
  markFeedDirty();
  return {
    purchaseId: raw?.purchase_id ?? '',
    photoId: raw?.photo_id ?? photoId,
    buyerId: raw?.buyer_id ?? '',
    sellerId: raw?.seller_id ?? '',
    priceCoins: Number(raw?.price_coins ?? 0),
    sellerCoins: Number(raw?.seller_coins ?? 0),
    commissionCoins: Number(raw?.commission_coins ?? 0),
    bonusCoinsSpent: Number(raw?.bonus_coins_spent ?? 0),
    purchasedCoinsSpent: Number(raw?.purchased_coins_spent ?? 0),
    purchasedAt: raw?.purchased_at ?? '',
    photo: raw?.photo ? mapPhoto(raw.photo) : null,
  };
}

interface RawCollectionItem {
  photo_id?: string;
  caption?: string | null;
  status?: string;
  available?: boolean | null;
  preview_url?: string | null;
  price_paid?: number;
  purchased_at?: string;
  seller_id?: string;
  seller?: RawSeller | null;
}

export async function fetchMyCollection(): Promise<PrivatePhotoCollectionItem[]> {
  const raw = await invoke<{ items?: RawCollectionItem[] }>(
    'private_photo_my_collection',
    {},
    'privatePhotos.errors.load'
  );
  return (raw?.items ?? []).map((item) => ({
    photoId: item.photo_id ?? '',
    caption: item.caption ?? null,
    status: normalizeStatus(item.status),
    available: Boolean(item.available),
    previewUrl: item.preview_url ?? null,
    pricePaid: Number(item.price_paid ?? 0),
    purchasedAt: item.purchased_at ?? '',
    sellerId: item.seller_id ?? '',
    seller: {
      id: item.seller?.id ?? '',
      username: item.seller?.username ?? '',
      avatarUrl: item.seller?.avatar_url ?? null,
      verified: Boolean(item.seller?.verified),
      gender: normalizeGender(item.seller?.gender),
      identityGender: normalizeGender(item.seller?.identity_gender),
    },
  }));
}

interface RawSaleItem {
  id?: string;
  caption?: string | null;
  status?: string;
  price_coins?: number;
  preview_url?: string | null;
  created_at?: string;
  sold_at?: string | null;
  removed_at?: string | null;
  seller_coins?: number | null;
  commission_coins?: number | null;
  buyer?: { id?: string; username?: string; avatar_url?: string | null } | null;
}

interface RawSalesSummary {
  active_count?: number;
  sold_count?: number;
  withdrawn_count?: number;
  removed_count?: number;
  total_gross_coins?: number;
  total_seller_coins?: number;
  total_commission_coins?: number;
  pending_coins?: number;
  available_coins?: number;
}

export async function fetchMySales(): Promise<PrivatePhotoSales> {
  const raw = await invoke<{ items?: RawSaleItem[]; summary?: RawSalesSummary | null }>(
    'private_photo_my_sales',
    {},
    'privatePhotos.errors.load'
  );
  const items: PrivatePhotoSaleItem[] = (raw?.items ?? []).map((item) => ({
    id: item.id ?? '',
    caption: item.caption ?? null,
    status: normalizeStatus(item.status),
    priceCoins: Number(item.price_coins ?? 0),
    previewUrl: item.preview_url ?? null,
    createdAt: item.created_at ?? '',
    soldAt: item.sold_at ?? null,
    removedAt: item.removed_at ?? null,
    sellerCoins: typeof item.seller_coins === 'number' ? item.seller_coins : null,
    commissionCoins: typeof item.commission_coins === 'number' ? item.commission_coins : null,
    buyer: item.buyer?.id
      ? {
          id: item.buyer.id,
          username: item.buyer.username ?? '',
          avatarUrl: item.buyer.avatar_url ?? null,
        }
      : null,
  }));
  const summaryRaw = raw?.summary ?? {};
  const summary: PrivatePhotoSalesSummary = {
    activeCount: Number(summaryRaw.active_count ?? 0),
    soldCount: Number(summaryRaw.sold_count ?? 0),
    withdrawnCount: Number(summaryRaw.withdrawn_count ?? 0),
    removedCount: Number(summaryRaw.removed_count ?? 0),
    totalGrossCoins: Number(summaryRaw.total_gross_coins ?? 0),
    totalSellerCoins: Number(summaryRaw.total_seller_coins ?? 0),
    totalCommissionCoins: Number(summaryRaw.total_commission_coins ?? 0),
    pendingCoins: Number(summaryRaw.pending_coins ?? 0),
    availableCoins: Number(summaryRaw.available_coins ?? 0),
  };
  return { items, summary };
}

export async function reportPrivatePhoto(
  photoId: string,
  reason: string,
  details: string | null
): Promise<'received' | 'duplicate'> {
  const raw = await invoke<{ status?: string }>(
    'private_photo_report',
    {
      p_photo_id: photoId,
      p_reason: reason,
      p_details: details && details.trim() ? details.trim() : null,
    },
    'privatePhotos.errors.report'
  );
  return raw?.status === 'duplicate' ? 'duplicate' : 'received';
}
