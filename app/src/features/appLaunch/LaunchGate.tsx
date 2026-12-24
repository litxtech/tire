import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFeatureControls } from '@/features/featureControls';
import {
  getDiscoverViewMode,
  setDiscoverViewMode,
  subscribeDiscoverViewMode,
} from '@/features/discover/viewMode';
import { useAppLaunch } from './index';
import {
  appLaunchKeyForRoute,
  appLaunchOption,
  resolveAppLaunchKey,
  type AppLaunchKey,
} from './catalog';

/**
 * Açılış ekranı kararının verildiği yer. Yönetim panelindeki ayar sunucudan
 * önbellek üzerinden (bkz. AppLaunchProvider) gelir; burada yalnızca oturum,
 * Özellik Kontrolü ve sekme düzeni hazır olduğunda tek bir yönlendirme yapılır.
 *
 * Korunan davranışlar:
 *  - Derin bağlantılar kazanır: uygulama `/` dışında bir yolda açıldıysa dokunulmaz.
 *  - Süreç içinde giriş yapan kullanıcı yönlendirilmez; ayar yalnızca soğuk
 *    açılışta (oturum ilk oturum okumasında varsa) uygulanır.
 *  - Seçilen hedef kapalıysa yedek hedef, o da kapalıysa hiçbir şey denenmez.
 *  - Yönlendirme sekme hedefleri için replace, itilen ekranlar için push yapılır;
 *    replace sekme grubunu söküp alt menüyü kaybeder.
 */

/**
 * Ayar önbellekten bayat gelmiş olabilir: sunucudan daha taze değer ulaşıp
 * kullanıcı hâlâ yönlendirildiği yoldaysa bir kez daha denenir.
 */
const REAPPLY_WINDOW_MS = 2500;

/** JS süreç yaşamı boyunca tek karar: tema değişimi yığını yeniden kurar. */
let settled = false;
let applied: { key: AppLaunchKey; at: number } | null = null;
let coldStartSession: boolean | null = null;

export function AppLaunchGate() {
  const { ready, config, lastKey, firstOpenDone, rememberRoute, markFirstOpen } = useAppLaunch();
  const { isEnabled, ready: featuresReady } = useFeatureControls();
  const { session, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const discoverView = useSyncExternalStore(
    subscribeDiscoverViewMode,
    getDiscoverViewMode,
    getDiscoverViewMode
  );
  const startPathRef = useRef<string | null>(null);

  // Oturum yalnızca ilk oturum okumasında kaydedilir: süreç içinde giriş yapan
  // kullanıcı açılış yönlendirmesiyle karşılaşmaz. Karar efektinden önce koşmalı.
  useEffect(() => {
    if (coldStartSession === null && !loading) coldStartSession = Boolean(session);
  }, [loading, session]);

  useEffect(() => {
    const now = Date.now();
    const inReapplyWindow = applied !== null && now - applied.at < REAPPLY_WINDOW_MS;
    if (settled && !inReapplyWindow) return;
    if (!ready || !featuresReady || loading || coldStartSession !== true) return;
    if (!session) return;

    if (!settled) {
      if (startPathRef.current === null) startPathRef.current = pathname;
      // Uygulama başka bir yolda açıldıysa (bildirim bağı, derin bağlantı) oradadır.
      if (startPathRef.current !== '/') {
        settled = true;
        return;
      }
      if (pathname !== '/') return;
    }

    const configured = resolveAppLaunchKey(config.screen, isEnabled);
    const fallback = resolveAppLaunchKey(config.fallback, isEnabled);
    const resumed = resolveAppLaunchKey(lastKey, isEnabled);

    let wanted: AppLaunchKey | null;
    if (config.mode === 'resume_last' && firstOpenDone) {
      wanted = resumed ?? configured ?? fallback;
    } else if (config.mode === 'first_open' && firstOpenDone) {
      wanted = null;
    } else {
      wanted = configured ?? fallback;
    }

    if (settled) {
      // Yalnızca taze karar farklıysa ve kullanıcı hâlâ oradaysa yeniden dene.
      if (!wanted || !applied || wanted === applied.key) return;
      const previous = appLaunchOption(applied.key);
      if (!previous || pathname !== previous.route) return;
    }

    settled = true;
    if (!wanted) return;

    const option = appLaunchOption(wanted);
    if (!option) return;
    applied = { key: option.key, at: Date.now() };

    if (option.viewMode) setDiscoverViewMode(option.viewMode);
    if (pathname !== option.route) {
      if (option.tab) router.replace(option.route as never);
      else router.push(option.route as never);
    }
    if (!firstOpenDone) markFirstOpen();
    rememberRoute(option.key);
  }, [
    ready,
    featuresReady,
    loading,
    session,
    config,
    lastKey,
    firstOpenDone,
    isEnabled,
    pathname,
    router,
    markFirstOpen,
    rememberRoute,
  ]);

  // "Son kullanılan sekme" modu için gezinilen hedefler kaydedilir.
  useEffect(() => {
    if (loading || !session) return;
    const key = appLaunchKeyForRoute(pathname, discoverView === 'feed' ? 'feed' : 'list');
    if (key) rememberRoute(key);
  }, [loading, session, pathname, discoverView, rememberRoute]);

  return null;
}
