import { env } from '@/config/env';
import { supabase } from './supabase';
import { ApiError } from './errors';

interface ApiRequestInit {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: BodyInit;
  headers?: Record<string, string>;
  /** Yalnızca herkese açık uç noktalar (/health) için true. */
  unauthenticated?: boolean;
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

  const res = await fetch(`${env.mediaApiUrl}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body,
  });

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
