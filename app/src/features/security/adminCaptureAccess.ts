import { useEffect, useState } from 'react';
import { isAdminUserId } from '@/config/admin';
import { AdminApiError, adminRpc, type AdminMe } from '@/features/admin/api';
import type { CaptureSurface } from './captureContext';

/**
 * Yönetici hesaplarda bire bir ve grup sohbetleri, canlı görüşme, gelen kutusu
 * ve bildirim ekranlarında ekran görüntüsü serbesttir.
 *
 * Karar yalnızca istemci tarafı ekran koruması içindir: sabit listede yer alan
 * yönetici kimliği (`ADMIN_USER_IDS`) ya da sunucudaki etkin yönetici üyeliği
 * (`admin_me`). Başarılı sonuç 5 dakika önbellekte kalır; ağ/oturum hatası
 * yöneticiyi kilitlemesin diye kısa aralıkla yeniden doğrulanır. Özel fotoğraf
 * ekranları bu serbestlikten etkilenmez.
 */

export const ADMIN_FREE_SCREENSHOT_SURFACES: readonly CaptureSurface[] = [
  'chat',
  'call',
  'messages_inbox',
  'messages_compose',
  'notifications',
];

const ADMIN_CACHE_TTL_MS = 5 * 60_000;
/** Ağ/oturum hatası sonrası yeniden doğrulama aralığı ve deneme sayısı. */
const ADMIN_RETRY_TTL_MS = 10_000;
const ADMIN_MAX_RETRY_ATTEMPTS = 3;

interface AdminCacheEntry {
  at: number;
  ttl: number;
  isAdmin: boolean;
  /** Sunucu açıkça yönetici değil dedi mi, yoksa istek başarısız mı oldu? */
  verified: boolean;
}

export interface AdminAccountStatus {
  isAdmin: boolean;
  verified: boolean;
}

const adminCache = new Map<string, AdminCacheEntry>();
const adminInflight = new Map<string, Promise<AdminAccountStatus>>();

export function isAdminScreenshotSurfaceFree(surface: CaptureSurface | null | undefined): boolean {
  return Boolean(surface && ADMIN_FREE_SCREENSHOT_SURFACES.includes(surface));
}

/** Önbellekteki (veya sabit listedeki) yönetici bilgisi; istek atmaz. */
export function isAdminAccountCached(userId: string | null | undefined): boolean {
  if (!userId) return false;
  if (isAdminUserId(userId)) return true;
  return adminCache.get(userId)?.isAdmin === true;
}

function isAuthoritativeForbidden(error: unknown): boolean {
  if (!(error instanceof AdminApiError)) return false;
  const code = error.code ?? '';
  if (code === '42501' || code === 'forbidden') return true;
  return /\bforbidden\b/i.test(error.message ?? '');
}

/**
 * Yönetici üyeliğini sunucudan doğrular; sonucun güvenilir olup olmadığını da
 * bildirir. Ağ/oturum hatası yönetici sanılmasın diye `isAdmin: false` döner ama
 * kısa ömürlü tutulur ve çağıran taraf yeniden deneyebilir.
 */
export function resolveAdminAccountStatus(userId: string): Promise<AdminAccountStatus> {
  if (isAdminUserId(userId)) {
    adminCache.set(userId, {
      at: Date.now(),
      ttl: ADMIN_CACHE_TTL_MS,
      isAdmin: true,
      verified: true,
    });
    return Promise.resolve({ isAdmin: true, verified: true });
  }
  const cached = adminCache.get(userId);
  if (cached && Date.now() - cached.at < cached.ttl) {
    return Promise.resolve({ isAdmin: cached.isAdmin, verified: cached.verified });
  }
  const existing = adminInflight.get(userId);
  if (existing) return existing;
  const request = adminRpc<AdminMe>('admin_me')
    .then((me): AdminAccountStatus => {
      const isAdmin = Boolean(me && me.user_id === userId && me.active !== false);
      adminCache.set(userId, {
        at: Date.now(),
        ttl: ADMIN_CACHE_TTL_MS,
        isAdmin,
        verified: true,
      });
      return { isAdmin, verified: true };
    })
    .catch((error: unknown): AdminAccountStatus => {
      const forbidden = isAuthoritativeForbidden(error);
      adminCache.set(userId, {
        at: Date.now(),
        ttl: forbidden ? ADMIN_CACHE_TTL_MS : ADMIN_RETRY_TTL_MS,
        isAdmin: false,
        verified: forbidden,
      });
      return { isAdmin: false, verified: forbidden };
    })
    .finally(() => {
      adminInflight.delete(userId);
    });
  adminInflight.set(userId, request);
  return request;
}

/** Yönetici üyeliğini sunucudan doğrular; sonuç en fazla 5 dakika önbellekte kalır. */
export function loadAdminAccountStatus(userId: string): Promise<boolean> {
  return resolveAdminAccountStatus(userId).then((status) => status.isAdmin);
}

/**
 * Oturumdaki hesabın yönetici olup olmadığı. İlk karede sabit liste/önbellek
 * kullanılır; sunucu yanıtı gelince değer güncellenir ve ekran kilidi buna göre
 * açılır. Ağ/oturum hatasında kısa aralıkla sınırlı sayıda yeniden denenir;
 * böylece yönetici hesap ekran görüntüsü kilidinde takılı kalmaz.
 */
export function useAdminAccount(userId: string | null | undefined): boolean {
  const [state, setState] = useState<{ userId: string | null; isAdmin: boolean }>(() => ({
    userId: userId ?? null,
    isAdmin: isAdminAccountCached(userId),
  }));
  const current =
    state.userId === (userId ?? null) ? state.isAdmin : isAdminAccountCached(userId);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    const check = () => {
      void resolveAdminAccountStatus(userId).then((status) => {
        if (!active) return;
        setState({ userId, isAdmin: status.isAdmin });
        if (!status.isAdmin && !status.verified && attempts < ADMIN_MAX_RETRY_ATTEMPTS) {
          attempts += 1;
          retry = setTimeout(check, ADMIN_RETRY_TTL_MS);
        }
      });
    };
    check();
    return () => {
      active = false;
      if (retry) clearTimeout(retry);
    };
  }, [userId]);

  return current;
}

/** Testlerde/oturum değişiminde önbelleği temizler. */
export function resetAdminAccountCache(): void {
  adminCache.clear();
  adminInflight.clear();
}
