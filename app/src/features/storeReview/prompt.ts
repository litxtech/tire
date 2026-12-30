import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import { trackAction } from '@/features/activity/tracker';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/features/appUpdate/config';
import { isFeatureDisabledSync } from '@/features/featureControls';
import type { CallRecord } from '@/features/calls/types';
import { resolvedDuration } from '@/features/calls/utils';

/**
 * Mağaza içi değerlendirme istemi.
 *
 * Android'de Play In-App Review, iOS'ta SKStoreReviewController akışını
 * `expo-store-review` üzerinden kullanır. İki platformda da dialogu Google ve
 * Apple kendisi gösterir: yani çağrı yapmak dialogu garantilemez, istek
 * sessizce düşebilir. Bu yüzden kod "dialog açıldı" iddiası üretmez, yalnızca
 * istek gönderildiğini sayar.
 *
 * Politika sınırları (Play "in-app review" + Apple 3.2.2 / HIG):
 *   - Ödül/coin/erişim karşılığı değerlendirme istenemez; hiçbir tetikleyicide
 *     teşvik yok, sadece kullanıcının memnun ayrıldığı doğal bir anda soruluyor.
 *   - Kullanıcıyı iş akışından alıkoyamaz; dialog ekrandan çıkıştan SONRA,
 *     akışın dışında tetiklenir.
 *   - Apple, satın alma/başarı anında istemeyi önermez; bu yüzden ödeme
 *     tetikleyicisi kasıtlı olarak yalnız Android'de (`PURCHASE_PLATFORMS`).
 *   - Yılda sınırlı sayıda gösterilir; Google aralığı kendisi de sıkılaştırır,
 *     bu yüzden istemci daha muhafazakâr davranır (90 gün ara + yılda 2).
 *
 * Tetikleyiciler aynı defteri (`PROMPT_LOG_KEY`) paylaşıyor: yani görüşmede
 * sorulduysa aynı kullanıcı ödeme ekranından sonra ikinci kez rahatsız edilmez.
 *
 * SSS: `feature_controls.app.store_review_prompt` anahtarı yönetici tarafından
 * kapatılabilir (katalogda "Mağaza ve Değerlendirme" grubu). Kapanış anlık
 * uygulanır, derleme gerekmez — ancak bu dosyayı içeren yapılardan itibaren.
 */

type StoreReviewModule = typeof import('expo-store-review');

/**
 * `expo-store-review` bazı geliştirme ortamlarında (Expo Go veya modülü içermeyen
 * eski dev build) native tarafta yoktur; statik import açılışta çökerdi. Modülü
 * yalnızca istem anında isteğe bağlı yüklüyoruz; yoksa istek sessizce atlanır.
 */
function loadStoreReview(): StoreReviewModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-store-review') as StoreReviewModule;
  } catch {
    return null;
  }
}

/** Ortak kapı anahtarı: tek anahtar tüm mağaza değerlendirme istemlerini kapatır. */
export const STORE_REVIEW_FEATURE_KEY = 'app.store_review_prompt';

const PROMPT_LOG_KEY = 'sigo.review.promptLog.v1';

/** İki istek arasındaki en az süre (gün). */
const MIN_DAYS_BETWEEN = 90;
/** Kayan 365 gün içinde en fazla istek sayısı. */
const MAX_PROMPTS_PER_YEAR = 2;
/** "Anlamlı görüşme" eşiyesi (saniye). Bundan kısa aramalarda sormuyoruz. */
const MIN_CALL_SECONDS = 90;
/** Ekran geçişi oturmadan dialog isteği için bekleme (ms). */
const SETTLE_MS = 1200;
/** Başarı sheeti kapanıp bakiye oturduktan sonra bekleme (ms). */
const PURCHASE_SETTLE_MS = 3500;
/** Ödeme anında istek atabilecek platformlar (Apple satın alma anını önermez). */
const PURCHASE_PLATFORMS: readonly string[] = ['android'];
/** Logda saklanan en fazla kayıt. */
const LOG_LIMIT = 8;

const DAY_MS = 86_400_000;

export type StoreReviewReason = 'call_completed' | 'coin_purchase';

let inFlight = false;

function readPromptLog(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      .sort((a, b) => a - b)
      .slice(-LOG_LIMIT);
  } catch {
    // Bozuk önbellek: istememiş sayılır, tekrar denenir.
    return [];
  }
}

/**
 * Değerlendirmeyi hak eden kapanış mı?
 * Yalnızca kullanıcıların birbirine ulaşabildiği, tamamlanmış ve belirli bir
 * süreyi geçen görüşmeler. `connection_lost`, `blocked`, `missed`, `rejected`
 * gibi olumsuz/eksik kapanışlar elenir.
 */
export function isReviewWorthyCall(call: CallRecord | null): boolean {
  if (!call) return false;
  if (call.status !== 'ended') return false;
  if (call.endReason !== 'completed') return false;
  return resolvedDuration(call) >= MIN_CALL_SECONDS;
}

/** Zaman eşikleri geçmiş mi? Saf fonksiyon: test edilebilir olsun diye dışa açık. */
export function reviewCooldownPassed(log: number[], now = Date.now()): boolean {
  const recent = log.filter((at) => now - at <= 365 * DAY_MS);
  if (recent.length >= MAX_PROMPTS_PER_YEAR) return false;
  const last = recent[recent.length - 1];
  if (typeof last !== 'number') return true;
  return now - last >= MIN_DAYS_BETWEEN * DAY_MS;
}

async function loadGate(): Promise<{ allowed: boolean; log: number[] }> {
  let log: number[] = [];
  try {
    log = readPromptLog(await AsyncStorage.getItem(PROMPT_LOG_KEY));
  } catch {
    // Okunamazsa yine de cooldown bilmiyoruz; agresif davranıp sormuyoruz.
    return { allowed: false, log: [] };
  }
  return { allowed: reviewCooldownPassed(log), log };
}

/**
 * Tüm tetikleyicilerin ortak kapısı: platform, yönetici anahtarı, zaman defteri
 * ve mağazanın kendi kullanılabilirlik sorgusu. Hata fırlatmaz, UI'yi beklemez,
 * ekranı kapatmaz; her koşulda resolve olur.
 */
async function requestReview(
  reason: StoreReviewReason,
  meta: Record<string, unknown>
): Promise<boolean> {
  if (inFlight) return false;
  if (Platform.OS === 'web') return false;
  // Hydrate olmadan önce senkron okuma "açık" der; bağlamın varsayılanıyla aynı.
  if (isFeatureDisabledSync(STORE_REVIEW_FEATURE_KEY)) return false;
  inFlight = true;
  try {
    const { allowed, log } = await loadGate();
    if (!allowed) return false;
    const storeReview = loadStoreReview();
    if (!storeReview) return false;
    if (!(await storeReview.isAvailableAsync())) return false;
    const at = Date.now();
    // Zaman damgasını isteğin ÖNÜNDE yazıyoruz: dialog Google/Apple tarafında
    // geç gelirse veya istek tekrarlanırsa kullanıcıya iki kez gösterilmez.
    try {
      await AsyncStorage.setItem(PROMPT_LOG_KEY, JSON.stringify([...log, at].slice(-LOG_LIMIT)));
    } catch {
      // Yazılamazsa bugün sormaktan vazgeçiyoruz (tekrar tekrar dialog riski).
      return false;
    }
    await storeReview.requestReview();
    trackAction('store_review.requested', {
      reason,
      platform: Platform.OS,
      ...meta,
    });
    return true;
  } catch {
    return false;
  } finally {
    inFlight = false;
  }
}

/** Görüşme kapanışından gelen istek; olumsuz/eksik kapanışta kapıyı dener bile değiliz. */
export async function maybePromptStoreReview(call: CallRecord | null): Promise<boolean> {
  if (!isReviewWorthyCall(call)) return false;
  return requestReview('call_completed', {
    call_id: call?.id ?? null,
    seconds: call ? resolvedDuration(call) : 0,
  });
}

/**
 * Ekrandan çıkıştan sonraya ertelenmiş tek atımlık istek.
 * Çağıran taraf (görüşme ekranı) unmount olur; burada bekletme sebebi, ekran
 * geçişinin ortasında gelen native dialogun bazı cihazlarda yutulması.
 * Uygun olmayan kapanışta hiç zamanlayıcı kurmaz.
 */
export function scheduleStoreReviewPrompt(call: CallRecord | null, delayMs = SETTLE_MS): void {
  if (Platform.OS === 'web') return;
  if (!isReviewWorthyCall(call)) return;
  setTimeout(() => {
    void maybePromptStoreReview(call);
  }, delayMs);
}

/**
 * Coin satın alma kesinleştikten sonra değerlendirme isteği.
 * Yalnız web hariç ve `PURCHASE_PLATFORMS` listesindeki platformlarda zamanlayıcı
 * kurar; iOS'ta Apple'ın "satın alma anında sorma" uyarısı nedeniyle kapalıdır.
 * Çağıran taraf krediyi doğruladıktan (sunucu onayı + bakiye yazımı) sonra çağırmalı.
 */
export function scheduleCoinPurchaseReviewPrompt(meta: {
  packageCode?: string | null;
  coins?: number;
}): void {
  if (!PURCHASE_PLATFORMS.includes(Platform.OS)) return;
  if (!meta.coins || meta.coins <= 0) return;
  setTimeout(() => {
    void requestReview('coin_purchase', {
      package_code: meta.packageCode ?? null,
      coins: meta.coins ?? 0,
    });
  }, PURCHASE_SETTLE_MS);
}

/**
 * Ayarlar'daki "Sigo'yu puanla" girişi: native dialog bütçesini harcamadan,
 * kullanıcı kendisi istediğinde mağaza sayfasını açar. Yıldız değeri
 * yönlendirilemez ve hiçbir şekilde ödülle ilişkilendirilemez.
 */
export async function openStoreListing(source = 'settings'): Promise<boolean> {
  const url = Platform.OS === 'android' ? PLAY_STORE_URL : APP_STORE_URL;
  try {
    await Linking.openURL(url);
    trackAction('store_review.listing_opened', { source, platform: Platform.OS });
    return true;
  } catch {
    return false;
  }
}

/** Yönetici/destek için: son istek zamanları (epoch ms). */
export async function readReviewPromptLog(): Promise<number[]> {
  try {
    return readPromptLog(await AsyncStorage.getItem(PROMPT_LOG_KEY));
  } catch {
    return [];
  }
}
