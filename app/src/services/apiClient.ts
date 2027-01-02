import { env } from '@/config/env';
import { supabase } from './supabase';
import { ApiError } from './errors';

interface ApiRequestInit {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: BodyInit;
  headers?: Record<string, string>;
  /** Yalnızca herkese açık uç noktalar (/health) için true. */
  unauthenticated?: boolean;
  /**
   * Bu sürede dönmeyen istek iptal edilir. React Native'de `fetch`in kendi
   * zaman aşımı yok: tek bir askıda iş, çağıranın `await`inde sonsuza kadar
   * bekler ve ekranda "bağlanıyor" dönüp durur.
   */
  timeoutMs?: number;
}

/**
 * `AbortSignal.timeout` Hermes'te olmayabilir; yoksa aynı işi gören bir
 * denetleyiciyle süre dolunca isteği iptal ederiz.
 */
function requestSignal(timeoutMs: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  if (typeof AbortController === 'undefined') return undefined;
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
}

/** Zaman aşımı/iptal imzası: Hermes "AbortError", tarayıcı "TimeoutError" verir. */
function isAbortError(error: unknown): boolean {
  const name = (error as { name?: string } | null | undefined)?.name ?? '';
  return name === 'AbortError' || name === 'TimeoutError';
}

/**
 * Cloudflare Worker medya API'si için merkezi fetch sarmalayıcı.
 * Tüm istekler `tire.litxtech.com` üzerinden gider; hatalar `ApiError`'a normalize edilir.
 * Yetkilendirme: Supabase oturum JWT'si (Worker token'ı `/auth/v1/user` ile doğrular).
 */
export async function mediaApiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };

  if (!init.unauthenticated) {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new ApiError('errors.sessionRequired', 401);
    headers.authorization = `Bearer ${accessToken}`;
  }

  const signal = init.timeoutMs ? requestSignal(init.timeoutMs) : undefined;
  let res: Response;
  try {
    res = await fetch(`${env.mediaApiUrl}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body,
      ...(signal ? { signal: signal as RequestInit['signal'] } : null),
    });
  } catch (caught) {
    // Süresi dolan ya da iptal edilen istek "ağ hatası"na düşer; çağıran
    // bunu tekrar denenebilir bir hata olarak görür, askıda kalmaz.
    if (isAbortError(caught)) throw new ApiError('timeout', 408);
    throw caught;
  }

  if (!res.ok) {
    let message = `İstek başarısız (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // gövde JSON değilse varsayılan mesaj kullanılır
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as T;
}
