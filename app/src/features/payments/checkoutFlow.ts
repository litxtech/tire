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
import { clearCampaignAttribution } from '@/features/campaigns/campaignAttribution';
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
export type CheckoutSurface = 'wallet' | 'discover_sheet' | 'call_shop' | 'seller_chat';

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
 * Android'de sekme açıldığında, iOS'ta kapandığında çözülür. Sonuç yalnızca
 * sayfanın açılabildiğini bildirir; ödeme onayı değildir.
 */
export async function presentProviderPage(url: string): Promise<boolean> {
  try {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password ||
        /(^|\.)nftheaven\.io\.?$/i.test(target.hostname)) return false;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.assign(url);
      return true;
    }
    const result = await WebBrowser.openBrowserAsync(url, {
      dismissButtonStyle: 'close',
      enableBarCollapsing: true,
    });
    return result.type !== WebBrowser.WebBrowserResultType.LOCKED;
  } catch {
    return false;
  }
}

/**
 * Siparişin sonucunu sunucudan okur. Huni sonucunun tek kaynağı sunucu
 * onayıdır: başarı, iptal, bozulma ve zaman aşımı ayrı olaylardır; ekrandaki
 * mesaj hepsinde aynı kalır.
 */
export async function pollCheckoutStatus(
  paymentId: string,
  target: {
    surface: CheckoutSurface;
    packageCode?: string | null;
    coins?: number | null;
    campaignCode?: string | null;
  },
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

  // Sohbet kartında uzun süre düğmeyi kilitleme; sonraki onay realtime gelir.
  const attempts = target.surface === 'seller_chat' ? 5 : POLL_ATTEMPTS;
  const deadline = Date.now() + (target.surface === 'seller_chat' ? 25_000 : 300_000);
  for (let attempt = 0; attempt < attempts && Date.now() < deadline; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);
    try {
      // Sağlayıcı API'sini her turda değil, yaklaşık 10 saniyede bir sorgula.
      const status = await fetchPaymentOrderStatus(paymentId, attempt % 4 === 0);
      if (status.paymentId !== paymentId) continue;
      if (status.status === 'paid') {
        handlers.onNotice({
          tone: 'success',
          message: status.test ? 'wallet.testPaymentSimulated' : 'wallet.purchaseSuccess',
        });
        funnel('checkout_succeeded', { test: Boolean(status.test) });
        if (!status.test) {
          if (target.campaignCode) clearCampaignAttribution(target.campaignCode);
          handlers.onPaid?.({ paymentId, test: false });
        }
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

  // Sürenin dolması iptal veya tahsilat kanıtı değildir.
  handlers.onNotice({ tone: 'info', message: 'wallet.paymentUnconfirmed' });
  funnel('checkout_unconfirmed', { reason: target.surface === 'seller_chat' ? 'timeout_chat' : 'timeout_5min' });
}

/**
 * Kart ödeme akışının tamamı: sipariş + sağlayıcı sayfası + durum kuyruğu.
 * Hata fırlatmaz; sonucu notice ve huni olayı olarak bildirir. Çağrıcı
 * buton yüklenmesini kendi `finally`'sinde kapatır, kuyruk arkada sürer.
 */
export async function startCardCheckout(
  pkg: CoinPackage,
  options: {
    surface: CheckoutSurface;
    provider?: string | null;
    callId?: string | null;
    campaignCode?: string | null;
  },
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
        ? await startCoinCharge(pkg.id, options.callId ?? null, options.campaignCode ?? null)
        : await startCoinPurchase(pkg.id, options.callId ?? null, options.campaignCode ?? null);
    if (!result.redirectUrl || !(await presentProviderPage(result.redirectUrl))) {
      handlers.onNotice({ tone: 'error', message: 'wallet.paymentPageUnavailable' });
      trackAction('checkout_failed', { ...base, reason: 'checkout_not_opened' });
      return;
    }
    handlers.onNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
    trackAction('checkout_started', { ...base, redirect: true });
    void pollCheckoutStatus(
      result.paymentId,
      {
        surface: options.surface,
        packageCode: pkg.code,
        coins: pkg.totalCoins,
        campaignCode: options.campaignCode ?? null,
      },
      handlers
    );
  } catch (error) {
    // Sunucu bu ülke/tutar için doğrulanmış kart sağlayıcısı bulamadı: genel
    // "ödeme başlatılamadı" yerine ülkeye özel, yönlendirici mesaj gösterilir.
    const code = error instanceof ApiError ? error.message : '';
    if (code === 'payment_ambiguous' || code === 'timeout') {
      handlers.onNotice({ tone: 'info', message: 'wallet.paymentUnconfirmed' });
      trackAction('checkout_unconfirmed', { ...base, reason: code });
      return;
    }
    const message = code === 'card_unavailable' ? 'wallet.cardRegionUnavailable'
      : code === 'card_route_lookup_failed' ? 'wallet.paymentPageUnavailable'
      : error instanceof DataError ? error.messageKey : 'wallet.paymentFailed';
    handlers.onNotice({ tone: 'error', message });
    trackAction('checkout_failed', {
      ...base,
      reason: code === 'card_unavailable' || code === 'card_route_lookup_failed' ? code
        : error instanceof DataError ? error.messageKey : 'request_failed',
    });
  }
}
