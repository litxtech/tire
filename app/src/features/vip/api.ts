import type { TranslationKey } from '@/i18n';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  AdminVipEntitlement,
  AdminVipOverview,
  AdminVipProduct,
  AdminVipReport,
  AdminVipSettings,
  AdminVipSubscriptionPage,
  AdminVipSubscriptionRow,
  VipBillingPeriod,
  VipEvent,
  VipFlags,
  VipLevel,
  VipPlatform,
  VipPrice,
  VipProduct,
  VipStatus,
  VipStatusSnapshot,
  VipSubscription,
  VipTenure,
  VipTheme,
  VipVerifyResult,
} from './types';

export const VIP_THEMES: VipTheme[] = ['gold', 'midnight', 'neon', 'rose'];

const VIP_ERROR_KEYS: Record<string, TranslationKey> = {
  vip_required: 'vip.error.required',
  vip_not_active: 'vip.error.required',
  invalid_theme: 'vip.error.invalidTheme',
  invalid_cover: 'vip.error.coverSave',
  invalid_cover_key: 'vip.error.coverSave',
  not_authenticated: 'errors.sessionRequired',
  subscription_owned_by_other: 'vip.error.ownedByOther',
};

function mapVipError(error: unknown, fallback: TranslationKey): DataError {
  const message = (
    error instanceof Error ? error.message : ((error as { message?: string } | null)?.message ?? '')
  ).toLowerCase();
  for (const [code, key] of Object.entries(VIP_ERROR_KEYS)) {
    if (message.includes(code)) return new DataError(key, code, error);
  }
  return toDataError(error, fallback);
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function mapPrice(raw: Record<string, unknown>): VipPrice {
  return {
    countryCode: String(raw.country_code ?? '*'),
    currency: String(raw.currency ?? 'USD'),
    priceMinor: asNumber(raw.price_minor),
  };
}

function mapProduct(raw: Record<string, unknown>): VipProduct {
  return {
    code: String(raw.code ?? ''),
    displayName: String(raw.display_name ?? ''),
    billingPeriod: (raw.billing_period === 'year' ? 'year' : 'month') as VipBillingPeriod,
    appleProductId: (raw.apple_product_id as string | null) ?? null,
    googleProductId: (raw.google_product_id as string | null) ?? null,
    webProductId: (raw.web_product_id as string | null) ?? null,
    sortOrder: asNumber(raw.sort_order),
    prices: Array.isArray(raw.prices) ? raw.prices.map((p) => mapPrice(p as Record<string, unknown>)) : [],
  };
}

function mapSubscription(raw: Record<string, unknown>): VipSubscription {
  return {
    id: String(raw.id ?? ''),
    productCode: String(raw.product_code ?? ''),
    productName: String(raw.product_name ?? ''),
    billingPeriod: (raw.billing_period === 'year' ? 'year' : 'month') as VipBillingPeriod,
    platform: (raw.platform as VipPlatform) ?? 'web',
    status: (raw.status as VipStatus) ?? 'none',
    startedAt: String(raw.started_at ?? ''),
    expiresAt: String(raw.expires_at ?? ''),
    graceUntil: (raw.grace_until as string | null) ?? null,
    autoRenew: Boolean(raw.auto_renew),
    cancelledAt: (raw.cancelled_at as string | null) ?? null,
    priceMinor: raw.price_minor === null || raw.price_minor === undefined ? null : asNumber(raw.price_minor),
    currency: (raw.currency as string | null) ?? null,
    countryCode: (raw.country_code as string | null) ?? null,
  };
}

function mapEvent(raw: Record<string, unknown>): VipEvent {
  return {
    eventType: String(raw.event_type ?? ''),
    createdAt: String(raw.created_at ?? ''),
    productCode: (raw.product_code as string | null) ?? null,
    platform: (raw.platform as VipPlatform | null) ?? null,
  };
}

export async function fetchVipStatus(): Promise<VipStatusSnapshot> {
  const { data, error } = await supabase.rpc('get_my_vip_status');
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    isVip: Boolean(raw.is_vip),
    status: (raw.status as VipStatus) ?? 'none',
    serverNow: String(raw.server_now ?? new Date().toISOString()),
    profileTheme: (raw.profile_theme as VipTheme | null) ?? null,
    coverUrl: (raw.cover_url as string | null) ?? null,
    graceUntil: (raw.grace_until as string | null) ?? null,
    memberSince: (raw.member_since as string | null) ?? null,
    memberMonths: Math.max(0, asNumber(raw.member_months)),
    memberLevel: parseVipLevel(raw.member_level),
    subscription: raw.subscription ? mapSubscription(raw.subscription as Record<string, unknown>) : null,
    entitlements: Array.isArray(raw.entitlements) ? raw.entitlements.map(String) : [],
    products: Array.isArray(raw.products)
      ? raw.products.map((p) => mapProduct(p as Record<string, unknown>))
      : [],
    history: Array.isArray(raw.history) ? raw.history.map((e) => mapEvent(e as Record<string, unknown>)) : [],
  };
}

function parseVipLevel(value: unknown): VipLevel | null {
  return value === 'member' || value === 'silver' || value === 'gold' || value === 'elite'
    ? value
    : null;
}

/** Toplu VIP kidem/seviye bilgisi; yalnizca su an aktif VIP'ler doner. */
export async function fetchVipTenure(userIds: string[]): Promise<Map<string, VipTenure>> {
  const ids = [...new Set(userIds)].slice(0, 100);
  const result = new Map<string, VipTenure>();
  if (ids.length === 0) return result;
  const { data, error } = await supabase.rpc('get_vip_tenure', { p_user_ids: ids });
  if (error) return result;
  for (const row of (data ?? []) as {
    user_id: string;
    member_since: string | null;
    member_months: number | null;
    member_level: string | null;
  }[]) {
    const level = parseVipLevel(row.member_level);
    if (!level) continue;
    result.set(row.user_id, {
      memberSince: row.member_since ?? null,
      memberMonths: Math.max(0, asNumber(row.member_months)),
      memberLevel: level,
    });
  }
  return result;
}

export async function fetchVipFlags(userIds: string[]): Promise<Map<string, VipFlags>> {
  const ids = [...new Set(userIds)].slice(0, 100);
  const result = new Map<string, VipFlags>();
  if (ids.length === 0) return result;
  const { data, error } = await supabase.rpc('get_vip_flags', { p_user_ids: ids });
  if (error) return result;
  for (const row of (data ?? []) as {
    user_id: string;
    is_vip: boolean;
    show_badge: boolean;
    profile_theme: VipTheme | null;
    cover_url: string | null;
  }[]) {
    result.set(row.user_id, {
      isVip: Boolean(row.is_vip),
      showBadge: Boolean(row.show_badge),
      profileTheme: row.profile_theme ?? null,
      coverUrl: row.cover_url ?? null,
    });
  }
  return result;
}

export async function updateProfileTheme(theme: VipTheme | null): Promise<VipTheme | null> {
  const { data, error } = await supabase.rpc('set_profile_theme', { p_theme: theme });
  if (error) throw mapVipError(error, 'vip.error.themeSave');
  const raw = (data ?? {}) as { profile_theme?: VipTheme | null };
  return raw.profile_theme ?? null;
}

export interface SetVipCoverResult {
  coverUrl: string;
  coverKey: string;
  previousCoverKey: string | null;
}

export async function setMyVipCover(url: string, key: string): Promise<SetVipCoverResult> {
  const { data, error } = await supabase.rpc('set_my_vip_cover', { p_url: url, p_key: key });
  if (error) throw mapVipError(error, 'vip.error.coverSave');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    coverUrl: String(raw.cover_url ?? url),
    coverKey: String(raw.cover_key ?? key),
    previousCoverKey: (raw.previous_cover_key as string | null) ?? null,
  };
}

export async function clearMyVipCover(): Promise<string | null> {
  const { data, error } = await supabase.rpc('clear_my_vip_cover');
  if (error) throw mapVipError(error, 'vip.error.coverSave');
  const raw = (data ?? {}) as Record<string, unknown>;
  return (raw.cover_key as string | null) ?? null;
}

export interface VerifyApplePurchaseInput {
  productId: string;
  purchaseToken: string;
  transactionId?: string | null;
  originalTransactionId?: string | null;
  environment?: string | null;
  appAccountToken?: string | null;
}

export function verifyAppleVipPurchase(input: VerifyApplePurchaseInput): Promise<VipVerifyResult> {
  return mediaApiFetch<VipVerifyResult>('/payments/apple/subscription/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export interface VerifyGooglePurchaseInput {
  productId: string;
  purchaseToken: string;
}

export function verifyGoogleVipPurchase(input: VerifyGooglePurchaseInput): Promise<VipVerifyResult> {
  return mediaApiFetch<VipVerifyResult>('/payments/google/subscription/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
}

/* ------------------------------------------------------------------------- */
/* Yönetim (admin) RPC'leri                                                  */
/* ------------------------------------------------------------------------- */

export async function fetchAdminVipOverview(): Promise<AdminVipOverview> {
  const { data, error } = await supabase.rpc('admin_vip_overview');
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    total: asNumber(raw.total),
    active: asNumber(raw.active),
    trialing: asNumber(raw.trialing),
    grace: asNumber(raw.grace),
    billingRetry: asNumber(raw.billing_retry),
    cancelled: asNumber(raw.cancelled),
    expired: asNumber(raw.expired),
    refundedRevoked: asNumber(raw.refunded_revoked),
    monthlyActive: asNumber(raw.monthly_active),
    yearlyActive: asNumber(raw.yearly_active),
    new7d: asNumber(raw.new_7d),
    new30d: asNumber(raw.new_30d),
    churn30d: asNumber(raw.churn_30d),
    byPlatform: Array.isArray(raw.by_platform)
      ? (raw.by_platform as Record<string, unknown>[]).map((row) => ({
          platform: String(row.platform ?? ''),
          count: asNumber(row.count),
        }))
      : [],
    byCountry: Array.isArray(raw.by_country)
      ? (raw.by_country as Record<string, unknown>[]).map((row) => ({
          countryCode: String(row.country_code ?? '??'),
          count: asNumber(row.count),
        }))
      : [],
    revenueByCurrency: Array.isArray(raw.revenue_by_currency)
      ? (raw.revenue_by_currency as Record<string, unknown>[]).map((row) => ({
          currency: String(row.currency ?? 'USD'),
          activeCount: asNumber(row.active_count),
          mrrMinor: asNumber(row.mrr_minor),
        }))
      : [],
  };
}

function mapAdminSubRow(raw: Record<string, unknown>): AdminVipSubscriptionRow {
  return {
    id: String(raw.id ?? ''),
    userId: String(raw.user_id ?? ''),
    username: (raw.username as string | null) ?? null,
    publicId: (raw.public_id as string | null) ?? null,
    avatarUrl: (raw.avatar_url as string | null) ?? null,
    profileCountry: (raw.profile_country as string | null) ?? null,
    status: (raw.status as VipStatus) ?? 'none',
    platform: (raw.platform as VipPlatform) ?? 'web',
    environment: (raw.environment as string | null) ?? null,
    productCode: String(raw.product_code ?? ''),
    productName: String(raw.product_name ?? ''),
    billingPeriod: (raw.billing_period === 'year' ? 'year' : 'month') as VipBillingPeriod,
    startedAt: String(raw.started_at ?? ''),
    expiresAt: String(raw.expires_at ?? ''),
    graceUntil: (raw.grace_until as string | null) ?? null,
    autoRenew: Boolean(raw.auto_renew),
    cancelledAt: (raw.cancelled_at as string | null) ?? null,
    priceMinor: raw.price_minor === null || raw.price_minor === undefined ? null : asNumber(raw.price_minor),
    currency: (raw.currency as string | null) ?? null,
    countryCode: (raw.country_code as string | null) ?? null,
    lastVerifiedAt: (raw.last_verified_at as string | null) ?? null,
    createdAt: String(raw.created_at ?? ''),
    storeTransactionId: (raw.store_transaction_id as string | null) ?? null,
    originalTransactionId: (raw.original_transaction_id as string | null) ?? null,
  };
}

export async function fetchAdminVipSubscriptions(params: {
  search?: string | null;
  status?: string | null;
  platform?: string | null;
  limit?: number;
  offset?: number;
}): Promise<AdminVipSubscriptionPage> {
  const { data, error } = await supabase.rpc('admin_list_vip_subscriptions', {
    p_search: params.search ?? null,
    p_status: params.status ?? null,
    p_platform: params.platform ?? null,
    p_limit: params.limit ?? 25,
    p_offset: params.offset ?? 0,
  });
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    total: asNumber(raw.total),
    limit: asNumber(raw.limit, 25),
    offset: asNumber(raw.offset),
    rows: Array.isArray(raw.rows)
      ? raw.rows.map((row) => mapAdminSubRow(row as Record<string, unknown>))
      : [],
  };
}

export async function fetchAdminVipProducts(): Promise<AdminVipProduct[]> {
  const { data, error } = await supabase.rpc('admin_list_vip_products');
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as { products?: Record<string, unknown>[] };
  return (raw.products ?? []).map((product) => ({
    id: String(product.id ?? ''),
    code: String(product.code ?? ''),
    displayName: String(product.display_name ?? ''),
    billingPeriod: (product.billing_period === 'year' ? 'year' : 'month') as VipBillingPeriod,
    appleProductId: (product.apple_product_id as string | null) ?? null,
    googleProductId: (product.google_product_id as string | null) ?? null,
    webProductId: (product.web_product_id as string | null) ?? null,
    isActive: Boolean(product.is_active),
    sortOrder: asNumber(product.sort_order),
    prices: Array.isArray(product.prices)
      ? (product.prices as Record<string, unknown>[]).map((price) => ({
          id: String(price.id ?? ''),
          countryCode: String(price.country_code ?? '*'),
          currency: String(price.currency ?? 'USD'),
          priceMinor: asNumber(price.price_minor),
          isActive: Boolean(price.is_active),
          updatedAt: String(price.updated_at ?? ''),
        }))
      : [],
  }));
}

export async function saveAdminVipProduct(params: {
  id?: string | null;
  code: string;
  displayName: string;
  billingPeriod: VipBillingPeriod;
  appleProductId?: string | null;
  googleProductId?: string | null;
  webProductId?: string | null;
  isActive: boolean;
  sortOrder: number;
  reason?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('admin_upsert_vip_product', {
    p_id: params.id ?? null,
    p_code: params.code,
    p_display_name: params.displayName,
    p_billing_period: params.billingPeriod,
    p_apple_product_id: params.appleProductId ?? null,
    p_google_product_id: params.googleProductId ?? null,
    p_web_product_id: params.webProductId ?? null,
    p_is_active: params.isActive,
    p_sort_order: params.sortOrder,
    p_reason: params.reason ?? null,
  });
  if (error) throw mapVipError(error, 'vip.error.save');
}

export async function saveAdminVipPrice(params: {
  productId: string;
  countryCode: string;
  currency: string;
  priceMinor: number;
  isActive: boolean;
  reason?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('admin_upsert_vip_price', {
    p_product_id: params.productId,
    p_country_code: params.countryCode,
    p_currency: params.currency,
    p_price_minor: params.priceMinor,
    p_is_active: params.isActive,
    p_reason: params.reason ?? null,
  });
  if (error) throw mapVipError(error, 'vip.error.save');
}

export async function fetchAdminVipEntitlements(): Promise<AdminVipEntitlement[]> {
  const { data, error } = await supabase.rpc('admin_list_vip_entitlements');
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as { entitlements?: Record<string, unknown>[] };
  return (raw.entitlements ?? []).map((row) => ({
    code: String(row.code ?? ''),
    displayName: String(row.display_name ?? ''),
    description: (row.description as string | null) ?? null,
    isEnabled: Boolean(row.is_enabled),
    configuration: (row.configuration as Record<string, unknown> | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  }));
}

export async function setAdminVipEntitlement(
  code: string,
  enabled: boolean,
  reason?: string | null
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_vip_entitlement', {
    p_code: code,
    p_enabled: enabled,
    p_configuration: null,
    p_reason: reason ?? null,
  });
  if (error) throw mapVipError(error, 'vip.error.save');
}

export async function fetchAdminVipSettings(): Promise<AdminVipSettings> {
  const { data, error } = await supabase.rpc('admin_get_vip_settings');
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    id: asNumber(raw.id, 1),
    visibilityEnabled: raw.visibility_enabled === undefined ? true : Boolean(raw.visibility_enabled),
    visibilityBoostPercent: asNumber(raw.visibility_boost_percent, 30),
    expiryReminderDays: asNumber(raw.expiry_reminder_days, 3),
    updatedAt: (raw.updated_at as string | null) ?? null,
  };
}

export async function saveAdminVipSettings(params: {
  visibilityEnabled: boolean;
  visibilityBoostPercent: number;
  expiryReminderDays: number;
  reason?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc('admin_set_vip_settings', {
    p_visibility_enabled: params.visibilityEnabled,
    p_visibility_boost_percent: params.visibilityBoostPercent,
    p_expiry_reminder_days: params.expiryReminderDays,
    p_reason: params.reason ?? null,
  });
  if (error) throw mapVipError(error, 'vip.error.save');
}

export async function fetchAdminVipReport(days: number): Promise<AdminVipReport> {
  const { data, error } = await supabase.rpc('admin_vip_report', { p_days: days });
  if (error) throw mapVipError(error, 'vip.error.load');
  const raw = (data ?? {}) as Record<string, unknown>;
  const events = (raw.events_by_type ?? {}) as Record<string, unknown>;
  return {
    days: asNumber(raw.days, days),
    eventsByType: Object.fromEntries(Object.entries(events).map(([key, value]) => [key, asNumber(value)])),
    revenueByCurrency: Array.isArray(raw.revenue_by_currency)
      ? (raw.revenue_by_currency as Record<string, unknown>[]).map((row) => ({
          currency: String(row.currency ?? 'USD'),
          grossMinor: asNumber(row.gross_minor),
          transactions: asNumber(row.transactions),
        }))
      : [],
    byCountry: Array.isArray(raw.by_country)
      ? (raw.by_country as Record<string, unknown>[]).map((row) => ({
          countryCode: String(row.country_code ?? '??'),
          count: asNumber(row.count),
        }))
      : [],
    daily: Array.isArray(raw.daily)
      ? (raw.daily as Record<string, unknown>[]).map((row) => ({
          day: String(row.day ?? ''),
          started: asNumber(row.started),
          renewed: asNumber(row.renewed),
          expired: asNumber(row.expired),
          refunded: asNumber(row.refunded),
        }))
      : [],
  };
}
