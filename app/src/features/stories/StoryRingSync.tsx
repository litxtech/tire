import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { hydrateTrayCache, loadTray } from './store';

/** Şerit verisi uygulama açıkken bu aralıkla sessizce tazelenir (ör. yeni hikâye). */
const REFRESH_INTERVAL_MS = 60_000;

/**
 * Hikâye halkaları yalnızca ana sayfa şeridinde değil, uygulamadaki tüm
 * avatarlarda görünür. "Kimin aktif hikâyesi var, hangisi okunmamış" bilgisi
 * şerit belleğinden geldiği için bu veri oturum açılır açılmaz diskten/ sunucudan
 * yüklenir; uygulama ön plana dönünce ve açık kaldığı sürece dakikada bir
 * TTL'e uyarak tazelenir.
 */
export function StoryRingSync() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const enabled = useFeature('stories.enabled');

  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let cancelled = false;
    // Önce disk önbelleği okunur; taze önbellek varsa loadTray ağa çıkmaz.
    // Böylece açılışta gereksiz hikâye şeridi isteği oluşmaz.
    void hydrateTrayCache(userId)
      .then(() => {
        if (!cancelled) return loadTray();
        return undefined;
      })
      .catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadTray();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void loadTray();
    }, REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      subscription.remove();
      clearInterval(timer);
    };
  }, [enabled, userId]);

  return null;
}
