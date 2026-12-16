import { useCallback, useEffect, useRef, useState } from 'react';
import { adminErrorMessage } from './api';

export interface AdminQuery<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/** Sunucu verisini isteğe bağlı bir anahtarla yükler; yarış koşullarını atar. */
export function useAdminQuery<T>(loader: () => Promise<T>, enabled = true): AdminQuery<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const run = useCallback(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    loader().then(
      (value) => {
        if (requestId.current !== id) return;
        setData(value);
        setError(null);
        setLoading(false);
      },
      (caught) => {
        if (requestId.current !== id) return;
        setError(adminErrorMessage(caught));
        setLoading(false);
      }
    );
  }, [loader]);

  useEffect(() => {
    if (!enabled) {
      requestId.current += 1;
      return;
    }
    void run();
    return () => {
      requestId.current += 1;
    };
  }, [enabled, run]);

  const reload = useCallback(() => {
    if (!enabled) return;
    setLoading(true);
    run();
  }, [enabled, run]);

  return { data, loading, error, reload };
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
