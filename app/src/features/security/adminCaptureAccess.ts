import { useEffect, useState } from 'react';
import { isAdminUserId } from '@/config/admin';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import type { CaptureSurface } from './captureContext';

/**
 * Yönetici hesaplarda sohbet ve canlı görüşme ekranlarında ekran görüntüsü
 * serbesttir.
 *
 * Karar yalnızca istemci tarafı ekran koruması içindir: sabit listede yer alan
 * yönetici kimliği (`ADMIN_USER_IDS`) ya da sunucudaki etkin yönetici üyeliği
 * (`admin_me`). Sonuç kısa süreli önbelleğe alınır; her sohbet/görüşme
 * açılışında yeni istek atılmaz. Özel fotoğraf ekranları bu serbestlikten
 * etkilenmez.
 */

export const ADMIN_FREE_SCREENSHOT_SURFACES: readonly CaptureSurface[] = ['chat', 'call'];

const ADMIN_CACHE_TTL_MS = 5 * 60_000;
const adminCache = new Map<string, { at: number; isAdmin: boolean }>();
const adminInflight = new Map<string, Promise<boolean>>();

export function isAdminScreenshotSurfaceFree(surface: CaptureSurface | null | undefined): boolean {
  return Boolean(surface && ADMIN_FREE_SCREENSHOT_SURFACES.includes(surface));
}

/** Önbellekteki (veya sabit listedeki) yönetici bilgisi; istek atmaz. */
export function isAdminAccountCached(userId: string | null | undefined): boolean {
  if (!userId) return false;
  if (isAdminUserId(userId)) return true;
  return adminCache.get(userId)?.isAdmin === true;
}

/** Yönetici üyeliğini sunucudan doğrular; sonuç en fazla 5 dakika önbellekte kalır. */
export function loadAdminAccountStatus(userId: string): Promise<boolean> {
  if (isAdminUserId(userId)) {
    adminCache.set(userId, { at: Date.now(), isAdmin: true });
    return Promise.resolve(true);
  }
  const cached = adminCache.get(userId);
  if (cached && Date.now() - cached.at < ADMIN_CACHE_TTL_MS) {
    return Promise.resolve(cached.isAdmin);
  }
  const existing = adminInflight.get(userId);
  if (existing) return existing;
  const request = adminRpc<AdminMe>('admin_me')
    .then((me) => {
      const isAdmin = Boolean(me && me.user_id === userId && me.active !== false);
      adminCache.set(userId, { at: Date.now(), isAdmin });
      return isAdmin;
    })
    .catch(() => {
      adminCache.set(userId, { at: Date.now(), isAdmin: false });
      return false;
    })
    .finally(() => {
      adminInflight.delete(userId);
    });
  adminInflight.set(userId, request);
  return request;
}

/**
 * Oturumdaki hesabın yönetici olup olmadığı. İlk karede sabit liste/önbellek
 * kullanılır; sunucu yanıtı gelince değer güncellenir ve ekran kilidi buna göre
 * açılır.
 */
export function useAdminAccount(userId: string | null | undefined): boolean {
  const [state, setState] = useState<{ userId: string | null; isAdmin: boolean }>(() => ({
    userId: userId ?? null,
    isAdmin: isAdminAccountCached(userId),
  }));
  const current =
    state.userId === (userId ?? null) ? state.isAdmin : isAdminAccountCached(userId);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadAdminAccountStatus(userId).then((isAdmin) => {
      if (active) setState({ userId, isAdmin });
    });
    return () => {
      active = false;
    };
  }, [userId]);

  return current;
}

/** Testlerde/oturum değişiminde önbelleği temizler. */
export function resetAdminAccountCache(): void {
  adminCache.clear();
  adminInflight.clear();
}
