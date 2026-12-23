import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from './dataErrors';

const RETRY_DELAY_MS = 600;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withinDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  if (!Number.isFinite(ms) || ms <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new DataError('errors.network', 'timeout'));
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export interface RetryOptions {
  /** Toplam deneme sayısı (ilk deneme dahil). Varsayılan 2. */
  attempts?: number;
  /** Her bir deneme için süre sınırı; 0 ise ek sınır uygulanmaz. */
  timeoutMs?: number;
  delayMs?: number;
  /** Ağ dışı hata çevrilemediğinde kullanılacak hata anahtarı. */
  fallback?: TranslationKey;
}

/**
 * Ağ kaynaklı hatalarda (kopan bağlantı, yanıt vermeyen istek) kısa bir
 * bekleyişten sonra isteği tekrar dener. Sunucu/yetki hataları tekrar
 * denenmez; kullanıcı gereksiz beklemez. İlk sayfa yüklemeleri gibi tek
 * denemede boş ekran bırakmaması gereken isteklerde kullanılır.
 */
export async function runWithRetry<T>(run: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 2);
  const timeoutMs = options.timeoutMs ?? 12_000;
  const delayMs = options.delayMs ?? RETRY_DELAY_MS;
  const fallback = options.fallback ?? 'errors.loadFailed';
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await withinDeadline(run(), timeoutMs);
    } catch (error) {
      lastError = error;
      const mapped = error instanceof DataError ? error : toDataError(error, fallback);
      if (mapped.messageKey !== 'errors.network' || attempt >= attempts - 1) throw error;
      await delay(delayMs);
    }
  }
  throw lastError;
}
