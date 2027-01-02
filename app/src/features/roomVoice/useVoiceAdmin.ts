import { useEffect, useState } from 'react';
import { adminRpc } from '@/features/admin/api';

/**
 * Bu oturumdaki hesabın sesli sohbet içi hızlı moderasyon yetkisi var mı?
 *
 * Admin paneline girmeden çalışır: `admin_has_permission` her oturumlu
 * kullanıcıya açıktır ve yönetici olmayanlara hata fırlatmadan `false` döner.
 * Sonuç kısa süreli önbelleğe alınır; oturum boyunca her avatarda RPC
 * tekrarlanmaz.
 */

const TTL_MS = 120_000;

let cached: boolean | null = null;
let cachedAt = 0;
let inflight: Promise<boolean> | null = null;

function checkModerator(): Promise<boolean> {
  if (cached !== null && Date.now() - cachedAt < TTL_MS) return Promise.resolve(cached);
  if (!inflight) {
    inflight = adminRpc<boolean>('admin_has_permission', { p_permission: 'users.manage' })
      .then((value) => {
        cached = value === true;
        cachedAt = Date.now();
        return cached;
      })
      .catch(() => {
        cached = false;
        cachedAt = Date.now();
        return false;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useVoiceAdmin(): { canModerate: boolean } {
  const [canModerate, setCanModerate] = useState<boolean>(cached === true);

  useEffect(() => {
    let alive = true;
    void checkModerator().then((allowed) => {
      if (alive) setCanModerate(allowed);
    });
    return () => {
      alive = false;
    };
  }, []);

  return { canModerate };
}
