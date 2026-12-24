import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';
import {
  DEFAULT_APP_LAUNCH_CONFIG,
  isAppLaunchKey,
  normalizeAppLaunchConfig,
  type AppLaunchConfig,
  type AppLaunchKey,
} from './catalog';

/**
 * Uygulamanın açılış ekranı ayarı sunucudaki platform_settings satırında durur ve
 * yönetici panelinden değiştirilir. İstemci ayarı önce önbellekten okur (açılış
 * ağ beklesin diye gecikmesin), ardından sunucudan tazeler; böylece yönetim
 * panelindeki değişiklik en geç bir sonraki açılışta, önbellek isabet edemezse
 * o açılışın ilk saniyeleri içinde uygulanır.
 */
const STORAGE_KEY = 'sigo.app-launch.v1';

interface AppLaunchCache {
  config: AppLaunchConfig;
  lastKey: AppLaunchKey | null;
  firstOpenDone: boolean;
}

interface AppLaunchContextValue extends AppLaunchCache {
  /** Önbellek okuması bitti; açılış kararı verilebilir. */
  ready: boolean;
  refresh: () => Promise<void>;
  rememberRoute: (key: AppLaunchKey) => void;
  markFirstOpen: () => void;
}

const EMPTY: AppLaunchCache = {
  config: DEFAULT_APP_LAUNCH_CONFIG,
  lastKey: null,
  firstOpenDone: false,
};

const AppLaunchContext = createContext<AppLaunchContextValue>({
  ...EMPTY,
  ready: false,
  refresh: async () => undefined,
  rememberRoute: () => undefined,
  markFirstOpen: () => undefined,
});

function parseCache(raw: string | null): AppLaunchCache {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY;
    const row = parsed as Record<string, unknown>;
    const config = normalizeAppLaunchConfig(row.config);
    return {
      config,
      lastKey: isAppLaunchKey(row.lastKey) ? row.lastKey : null,
      firstOpenDone: row.firstOpenDone === true,
    };
  } catch {
    return EMPTY;
  }
}

export function AppLaunchProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AppLaunchCache>(EMPTY);
  const [ready, setReady] = useState(false);

  /**
   * Yazma tek yerde yapılır: kararsız açılış kararlarını geciktirmemek için
   * AsyncStorage'a state değişiminden sonra, render fazının dışında gidilir.
   * Önbellek okunmadan yazılırsa bayat değer, sunucuyu beklemeyen açılış
   * kararını boşa çıkaracağı için `ready` beklenir.
   */
  useEffect(() => {
    if (!ready) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state, ready]);

  const apply = useCallback((updater: (current: AppLaunchCache) => AppLaunchCache) => {
    setState((current) => {
      const next = updater(current);
      if (
        next.config === current.config &&
        next.lastKey === current.lastKey &&
        next.firstOpenDone === current.firstOpenDone
      ) {
        return current;
      }
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_app_launch_config');
      if (error || !data) return;
      const config = normalizeAppLaunchConfig(data);
      apply((current) =>
        current.config.screen === config.screen &&
        current.config.fallback === config.fallback &&
        current.config.mode === config.mode
          ? current
          : { ...current, config }
      );
    } catch {
      // ağ yoksa önbellekteki ayar kullanılmaya devam eder
    }
  }, [apply]);

  const rememberRoute = useCallback(
    (key: AppLaunchKey) => {
      apply((current) => (current.lastKey === key ? current : { ...current, lastKey: key }));
    },
    [apply]
  );

  const markFirstOpen = useCallback(() => {
    apply((current) => (current.firstOpenDone ? current : { ...current, firstOpenDone: true }));
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled) return;
        const cached = parseCache(raw);
        setState(cached);
      })
      .finally(() => {
        if (cancelled) return;
        setReady(true);
        // Önbellek uygulandıktan sonra sunucudan tazelenir; böylece açılış kararı
        // bayat önbellekle verilse bile taze değer hemen ardından yeniden denenir.
        void refresh();
      });

    const appStateSub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refresh();
    });

    return () => {
      cancelled = true;
      appStateSub.remove();
    };
  }, [refresh]);

  const value = useMemo<AppLaunchContextValue>(
    () => ({ ...state, ready, refresh, rememberRoute, markFirstOpen }),
    [state, ready, refresh, rememberRoute, markFirstOpen]
  );

  return <AppLaunchContext.Provider value={value}>{children}</AppLaunchContext.Provider>;
}

export function useAppLaunch(): AppLaunchContextValue {
  return useContext(AppLaunchContext);
}
