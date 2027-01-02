import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';

const STORAGE_KEY = 'sigo.feature-controls.v1';

/** Açılışta Realtime kanalının bağlanma ertelemesi (ms); ilk senkron beklemiyor. */
const STARTUP_CHANNEL_DELAY_MS = 900;

interface FeatureControlsContextValue {
  /** Kapalı özellik anahtarları. Listede olmayan her özellik açıktır. */
  disabled: ReadonlySet<string>;
  isEnabled: (key: string) => boolean;
  ready: boolean;
  refresh: () => Promise<void>;
}

const FeatureControlsContext = createContext<FeatureControlsContextValue>({
  disabled: new Set(),
  isEnabled: () => true,
  ready: false,
  refresh: async () => undefined,
});

/**
 * Provider dışında (olay tabanlı/async kod, örn. mağaza değerlendirme istemi)
 * okunabilen senkron ayna. Hydrate olmadan boş kümedir, yani özellikler açık
 * varsayılır — bağlamın `isEnabled` varsayılanıyla aynı davranış.
 */
let disabledSnapshot: ReadonlySet<string> = new Set();

/** Bağlam gerektirmeden "bu özellik kapalı mı?" sorgusu. */
export function isFeatureDisabledSync(key: string): boolean {
  return disabledSnapshot.has(key);
}

/** Bağlam gerektirmeden "bu özellik açık mı?" sorgusu. */
export function isFeatureEnabledSync(key: string): boolean {
  return !disabledSnapshot.has(key);
}

function parseDisabled(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // bozuk önbellek yok sayılır
  }
  return new Set();
}

export function FeatureControlsProvider({ children }: PropsWithChildren) {
  const [disabled, setDisabled] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const disabledRef = useRef<Set<string>>(disabled);
  disabledRef.current = disabled;
  const mountedRef = useRef(true);

  // Senkron aynayı state ile birlikte tut: render fazında yan etkisi yok,
  // yalnız commit sonrası kopyalanır.
  useEffect(() => {
    disabledSnapshot = new Set(disabled);
  }, [disabled]);

  const persist = useCallback((next: Set<string>) => {
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next))).catch(() => undefined);
  }, []);

  const apply = useCallback(
    (updater: (current: Set<string>) => Set<string>) => {
      setDisabled((current) => {
        const next = updater(current);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const refresh = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('feature_controls')
        .select('feature_key, enabled');
      if (error || !mountedRef.current) return;
      const next = new Set<string>();
      for (const row of (data ?? []) as Array<{ feature_key: string; enabled: boolean }>) {
        if (row.enabled === false) next.add(row.feature_key);
      }
      if (mountedRef.current) setDisabled(next);
      persist(next);
    } catch {
      // ağ yoksa önbellekteki durum kullanılmaya devam eder
    }
  }, [persist]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled) return;
        setDisabled(parseDisabled(raw));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    void refresh();

    // Realtime: benzersiz konu adı (paylaşılan kanal yeniden kullanımı hatasını önler).
    // Soğuk açılışta ilk çekim zaten ağdan yapılır; kanal kısa bir ertelemeyle
    // bağlanır ki açılış karesi WebSocket kurulumuyla şişmesin. Önbellekteki
    // durum ve ilk senkron beklemeden çalışmaya devam eder (kill-switch güvenliği).
    const topic = `feature-controls-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const startChannel = () => {
      if (cancelled) return;
      try {
        channel = supabase
          .channel(topic)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'feature_controls' },
            (payload) => {
              const next = new Set(disabledRef.current);
              const record = (payload.new ?? payload.old) as
                | { feature_key?: string; enabled?: boolean }
                | null;
              const key = record?.feature_key;
              if (!key) return;
              if (payload.eventType === 'DELETE') {
                next.delete(key);
              } else if (record?.enabled === false) {
                next.add(key);
              } else {
                next.delete(key);
              }
              disabledRef.current = next;
              setDisabled(next);
              persist(next);
            }
          )
          .subscribe();
      } catch {
        channel = null;
      }
    };
    const channelTimer = setTimeout(startChannel, STARTUP_CHANNEL_DELAY_MS);

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearTimeout(channelTimer);
      appStateSub.remove();
      if (channel) {
        void supabase.removeChannel(channel).catch(() => undefined);
      }
    };
  }, [refresh, persist]);

  const isEnabled = useCallback((key: string) => !disabled.has(key), [disabled]);

  const value = useMemo<FeatureControlsContextValue>(
    () => ({ disabled, isEnabled, ready, refresh }),
    [disabled, isEnabled, ready, refresh]
  );

  return (
    <FeatureControlsContext.Provider value={value}>{children}</FeatureControlsContext.Provider>
  );
}

export function useFeatureControls(): FeatureControlsContextValue {
  return useContext(FeatureControlsContext);
}

export function useFeature(key: string): boolean {
  const { disabled } = useContext(FeatureControlsContext);
  return !disabled.has(key);
}

/** Ekran/yol koruması: özellik kapalıysa yönlendirir. */
export function FeatureGuard({
  feature,
  children,
  fallback = '/',
}: PropsWithChildren<{ feature: string; fallback?: Href }>) {
  const enabled = useFeature(feature);
  if (!enabled) return <Redirect href={fallback} />;
  return <>{children}</>;
}
