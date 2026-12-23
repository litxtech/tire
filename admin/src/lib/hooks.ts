import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Sekme durumunu URL'deki `?tab=` parametresiyle eşler.
 * Böylece global arama sonuçlarından sayfanın ilgili sekmesine doğrudan gidilebilir.
 */
export function useTabParam<T extends string>(
  allowed: readonly T[],
  fallback: T,
  param = 'tab',
): [T, (next: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(param);
  const active =
    raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;

  const setActive = useCallback(
    (next: T) => {
      setParams(
        (prev) => {
          const nextParams = new URLSearchParams(prev);
          if (next === fallback) nextParams.delete(param);
          else nextParams.set(param, next);
          return nextParams;
        },
        { replace: true },
      );
    },
    [setParams, param, fallback],
  );

  return [active, setActive];
}

export function useAsync<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return {
    data,
    loading,
    error,
    reload: () => setNonce((n) => n + 1),
    setData,
  };
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
