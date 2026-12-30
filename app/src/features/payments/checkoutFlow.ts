/**
 * Kart (mağaza dışı) coin ödemesinin ortak akışı.
 *
 * Sıra: sipariş aç → sağlayıcının ödeme sayfasını göster → sunucu onayını
 * kuyrukla. Cüzdan ekranı bu sıranın hepsini yapıyordu; keşfet satın alma
 * sheet'i ve görüşme içi coin mağazası `redirectUrl`'i çöpe attığı için
 * kullanıcı "ödeme başladı" görüp sayfada kalıyordu, sipariş 24 saat sonra
 * `expired` oluyordu (bkz. docs/odeme-sizintisi-2026-12-25.md §3).
 */
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { trackAction } from '@/features/activity/tracker';
import type { CoinPackage } from '@/features/coins/packages';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { ApiError } from '@/services/errors';
import {
  fetchPaymentOrderStatus,
  startCoinCharge,
  startCoinPurchase,
} from './api';

/** Huni olaylarının yüzey etiketi: her ekran kendi adını taşır. */
export type CheckoutSurface = 'wallet' | 'discover_sheet' | 'call_shop';

export interface CheckoutNotice {
  tone: 'info' | 'success' | 'error';
  /** Çeviri anahtarı; yüzey kendi notice biçimine çevirir. */
  message: TranslationKey;
}

export interface CheckoutHandlers {
  /** Bilgi/başarı/hata mesajı; polling sonuna kadar birden kez çağrılabilir. */
  onNotice: (notice: CheckoutNotice) => void;
  /** Sunucu ödemeyi onayladığında çağrılır (bakiye tazelenmesi). */
  onPaid?: (info: { paymentId: string; test: boolean }) => void;
}

const POLL_ATTEMPTS = 120;
const POLL_INTERVAL_MS = 2_500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Sağlayıcı sayfasını açar ve pencere kapanınca çözülür (uygulamada sistem
 * tarayıcısı). Web'de tam geçiş yapılır. Hata fırlatmaz.
 */
export async function presentProviderPage(url: string): Promise<void> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.assign(url);
      return;
    }
    await WebBrowser.openBrowserAsync(url, {
      dismissButtonStyle: 'close',
      enableBarCollapsing: true,
    });
  } catch {
    // Tarayıcı açılamasa bile sunucu onayı kuyruğu sonucu doğru yazar.
  }
}

/** Sağlayıcı sayfasını açar. Web'de tam geçiş, uygulamada sistem tarayıcısı. */
function openProviderPage(url: string): void {
  void presentProviderPage(url);
}

/**
 * Siparişin sonucunu sunucudan okur. Huni sonucunun tek kaynağı sunucu
 * onayıdır: başarı, iptal, bozulma ve zaman aşımı ayrı olaylardır; ekrandaki
 * mesaj hepsinde aynı kalır.
 */
export async function pollCheckoutStatus(
  paymentId: string,
  target: { surface: CheckoutSurface; packageCode?: string | null; coins?: number | null },
  handlers: CheckoutHandlers
): Promise<void> {
  const funnel = (name: string, extra: Record<string, string | number | boolean | null> = {}) =>
    trackAction(name, {
      paymentId,
      packageCode: target.packageCode ?? null,
      coins: target.coins ?? null,
      channel: 'web',
      surface: target.surface,
      ...extra,
    });

  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);
    try {
      // Sağlayıcı API'sini her turda değil, yaklaşık 10 saniyede bir sorgula.
      const status = await fetchPaymentOrderStatus(paymentId, attempt % 4 === 0);
      if (status.status === 'paid') {
        handlers.onNotice({
          tone: 'success',
          message: status.test ? 'wallet.testPaymentSimulated' : 'wallet.purchaseSuccess',
        });
        funnel('checkout_succeeded', { test: Boolean(status.test) });
        if (!status.test) handlers.onPaid?.({ paymentId, test: false });
        return;
      }
      if (status.status === 'cancelled') {
        handlers.onNotice({ tone: 'error', message: 'wallet.paymentFailed' });
        funnel('checkout_cancelled', { reason: 'provider_cancelled' });
        return;
      }
      if (status.status === 'failed' || status.status === 'refunded') {
        handlers.onNotice({ tone: 'error', message: 'wallet.paymentFailed' });
        funnel('checkout_failed', { reason: status.status });
        return;
      }
    } catch {
      // Ağ hatasında polling devam eder; başarı yalnızca sunucu onayıyla gösterilir.
    }
  }

  // Beş dakika boyunca onay gelmedi: ödeme yarıda kaldı, kullanıcı döndü mü
  // bilinmiyor — bu yüzden "iptal" değil "onaysız" olarak kaydedilir.
  funnel('checkout_unconfirmed', { reason: 'timeout_5min' });
}

/**
 * Kart ödeme akışının tamamı: sipariş + sağlayıcı sayfası + durum kuyruğu.
 * Hata fırlatmaz; sonucu notice ve huni olayı olarak bildirir. Çağrıcı
 * buton yüklenmesini kendi `finally`'sinde kapatır, kuyruk arkada sürer.
 */
export async function startCardCheckout(
  pkg: CoinPackage,
  options: { surface: CheckoutSurface; provider?: string | null; callId?: string | null },
  handlers: CheckoutHandlers
): Promise<void> {
  const base = {
    packageCode: pkg.code,
    coins: pkg.totalCoins,
    channel: 'web',
    surface: options.surface,
    provider: options.provider ?? null,
  };
  trackAction('purchase_tapped', base);
  try {
    // UTOPAY test modunda merkezi sağlayıcı akışı; Stripe'ta mevcut akış korunur.
    // Görüşme sırasıysa aktif görüşme kimliği satış atfı için sunucuya iletilir.
    const result =
      options.provider === 'utopay'
        ? await startCoinCharge(pkg.id, options.callId ?? null)
        : await startCoinPurchase(pkg.id, options.callId ?? null);
    handlers.onNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
    trackAction('checkout_started', { ...base, redirect: Boolean(result.redirectUrl) });
    if (result.redirectUrl) openProviderPage(result.redirectUrl);
    void pollCheckoutStatus(
      result.paymentId,
      { surface: options.surface, packageCode: pkg.code, coins: pkg.totalCoins },
      handlers
    );
  } catch (error) {
    // Sunucu bu ülke/tutar için doğrulanmış kart sağlayıcısı bulamadı: genel
    // "ödeme başlatılamadı" yerine ülkeye özel, yönlendirici mesaj gösterilir.
    const cardRegionUnavailable =
      error instanceof ApiError && error.message === 'card_unavailable';
    handlers.onNotice({
      tone: 'error',
      message: cardRegionUnavailable
        ? 'wallet.cardRegionUnavailable'
        : error instanceof DataError
          ? error.messageKey
          : 'wallet.paymentFailed',
    });
    trackAction('checkout_failed', {
      ...base,
      reason: cardRegionUnavailable
        ? 'card_unavailable'
        : error instanceof DataError
          ? error.messageKey
          : 'request_failed',
    });
  }
}
