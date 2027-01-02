import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyError } from './rpc';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  setData: (updater: T | null | ((prev: T | null) => T | null)) => void;
}

/**
 * Sayfa açıldığında ve bağımlılıklar değiştiğinde çalışan veri yükleyici.
 * Eski isteklerin geç dönen yanıtları yoksayılır; yeniden yüklemede mevcut
 * veri ekranda kalır (titreme olmaması için).
 */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[], options?: { enabled?: boolean }): AsyncState<T> {
  const enabled = options?.enabled ?? true;
  const [data, setDataState] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const run = useCallback(async () => {
    const id = ++seq.current;
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await loaderRef.current();
      if (id === seq.current) setDataState(next);
    } catch (err) {
      if (id === seq.current) setError(friendlyError(err));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void run();
    return () => {
      // Bileşen kalkarken/bağımlılık değişirken eski yanıtları geçersiz kıl.
      seq.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps]);

  // Sekmeye/pencereye geri dönüldüğünde veri tazelenir: kullanıcı adı gibi
  // alanlar başka cihazda/ekranda değiştiyse açık panel eski adı göstermesin.
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, run]);

  const reload = useCallback(() => {
    void run();
  }, [run]);

  const setData = useCallback((updater: T | null | ((prev: T | null) => T | null)) => {
    setDataState((prev) => (typeof updater === 'function' ? (updater as (p: T | null) => T | null)(prev) : updater));
  }, []);

  return { data, loading, error, reload, setData };
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Sayaç: saniyede bir artan değer (canlı yayın süresi için). */
export function useTicker(intervalMs = 1000, active = true): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, active]);
  return tick;
}

export function errorMessage(error: unknown): string {
  return friendlyError(error);
}
