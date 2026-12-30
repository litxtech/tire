import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { env } from '@/config/env';

// Askıda kalan istekler (mobil ağ geçişi, yarım kalan bağlantı) profil gibi
// ekranları sonsuz yükleme durumunda bırakmasın diye her Supabase isteğine süre sınırı.
const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;
// Oturum yenileme isteği mobil ağda 12 sn'yi aşabilir; erken iptal, süresi
// dolmuş oturumun "yenilenemedi" hatasına düşmesine yol açıyordu.
const AUTH_TOKEN_TIMEOUT_MS = 30_000;
const FUNCTION_REQUEST_TIMEOUT_MS = 60_000;
const UPLOAD_REQUEST_TIMEOUT_MS = 120_000;

function requestTimeoutMs(input: RequestInfo | URL): number {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes('/auth/v1/token')) return AUTH_TOKEN_TIMEOUT_MS;
  if (url.includes('/storage/v1/object')) return UPLOAD_REQUEST_TIMEOUT_MS;
  if (url.includes('/functions/v1')) return FUNCTION_REQUEST_TIMEOUT_MS;
  return DEFAULT_REQUEST_TIMEOUT_MS;
}

const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const external = init?.signal ?? null;
  const abortFromExternal = () => controller.abort();
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    timer = null;
    controller.abort();
  }, requestTimeoutMs(input));
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener?.('abort', abortFromExternal, { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (external) external.removeEventListener?.('abort', abortFromExternal);
  });
};

export const supabase = createClient(env.supabaseUrl, env.supabaseKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: {
    fetch: fetchWithTimeout,
  },
});
