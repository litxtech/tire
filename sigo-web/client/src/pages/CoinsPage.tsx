import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Gift,
  Info,
  Smartphone,
  Sparkles,
  Star,
} from 'lucide-react';
import { Button, EmptyState, Modal, Skeleton, Spinner } from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWallet } from '@/contexts/WalletContext';
import {
  ApiError,
  fetchCoinPackages,
  fetchCoinPaymentState,
  fetchCoinTransactions,
  fetchPaymentConfig,
  friendlyError,
  startCoinCharge,
  startCoinPurchase,
  type CoinPaymentState,
  type PaymentConfig,
} from '@/lib/api';
import { formatCoins, formatTime, formatUsd } from '@/lib/format';
import type { CoinPackage, CoinTransaction } from '@/lib/types';

const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sigo.litxtech?referrer=utm_source%3Dweb%26utm_medium%3Dcoins';
const PENDING_PAYMENT_KEY = 'sigo:pendingCoinPayment';
/** Uygulamadan gelen kullanıcı: ödeme sonrası uygulamaya dönüş köprüsü gösterilir. */
const RETURN_APP_KEY = 'sigo:coinsCameFromApp';
const UTOPAY_CHECKOUT_ORIGIN = 'https://api.utopay.app';
/** Kart uygunluk sorgusu uzun sürerse akışı bekletmemek için üst sınır (ms). */
const CARD_PROBE_TIMEOUT_MS = 6000;
/**
 * UTOPAY kart kanalını proje seviyesinde kapattığında bu işaret tarayıcıya yazılır
 * (localStorage: sonraki ziyaretlerde de kripto birincil görünsün) ve paket kartlarında
 * kripto birincil seçenek olur. Süre dolunca (veya sorgu kartı açık döndürünce) işaret
 * silinir; yani sağlayıcı kanalı açtığında arayüz kendiliğinden karta döner.
 */
const CARDS_OFF_KEY = 'sigo:cardsUnavailableAt';
const CARDS_OFF_TTL_MS = 30 * 60 * 1000;

type CardAvailability = {
  state: 'available' | 'provider_disabled' | 'region_unavailable' | 'unknown';
  crypto: boolean;
};

type CardFallback = {
  state: 'provider_disabled' | 'region_unavailable';
  crypto: boolean;
  paymentId: string;
  redirectUrl: string;
};

function utopayOrderIdFromRedirect(url: string): string | null {
  try {
    const match = new URL(url).pathname.match(/\/pay\/(ord_[A-Za-z0-9_]+)/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function withCryptoTab(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('tab', 'crypto');
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * UTOPAY barındırılan ödeme sayfası kart yöntemini göstermeden önce, alıcının
 * tarayıcısından o sipariş için gerçekten kart yöntemi olup olmadığını sorar.
 * UTOPAY kart kanalı geçici olarak kapalıysa (proje seviyesinde `methods.cards=false`)
 * veya alıcının ülkesinde çalışan kart sağlayıcısı yoksa, kullanıcıyı kırmızı
 * hataya düşürmek yerine burada net bir mesaj ve kripto alternatifi gösterilir.
 * Sağlayıcı listesindeki Stix (`applepay`/`creditcard`), `coinbase` ve
 * `rampnetwork` birçok ülkede (ör. Türkiye) "active" görünse de ödeme sayfası
 * açmıyor; yalnızca `stripe` ve `transak` doğrulanmış kart kanalı sayılır.
 * Ağ hatası/zaman aşımında 'unknown' döner; akış engellenmez.
 */
const VERIFIED_CARD_PROVIDERS = new Set(['stripe', 'transak']);

async function probeUtopayCardAvailability(orderId: string): Promise<CardAvailability> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CARD_PROBE_TIMEOUT_MS);
  const encoded = encodeURIComponent(orderId);
  try {
    const [orderRes, providersRes] = await Promise.all([
      fetch(`${UTOPAY_CHECKOUT_ORIGIN}/api/checkout/${encoded}`, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      }),
      fetch(`${UTOPAY_CHECKOUT_ORIGIN}/api/checkout/${encoded}/providers`, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      }),
    ]);
    if (!orderRes.ok || !providersRes.ok) return { state: 'unknown', crypto: true };
    const order = (await orderRes.json()) as {
      status?: string;
      methods?: { cards?: boolean; crypto?: boolean };
    };
    const crypto = order?.methods?.crypto !== false;
    if (order?.methods?.cards === false) return { state: 'provider_disabled', crypto };
    const providers = (await providersRes.json()) as {
      providers?: { id?: unknown; status?: unknown }[];
    };
    const rows = Array.isArray(providers?.providers) ? providers.providers : [];
    const cardReady = rows.some((row) => {
      const id = typeof row?.id === 'string' ? row.id.toLowerCase() : '';
      const status = typeof row?.status === 'string' ? row.status.toLowerCase() : '';
      return VERIFIED_CARD_PROVIDERS.has(id) && (!status || status === 'active');
    });
    if (!cardReady) return { state: 'region_unavailable', crypto };
    return { state: 'available', crypto };
  } catch {
    return { state: 'unknown', crypto: true };
  } finally {
    window.clearTimeout(timer);
  }
}

function readCardsOffFlag(): boolean {
  try {
    const raw = window.localStorage.getItem(CARDS_OFF_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!at || Date.now() - at > CARDS_OFF_TTL_MS) {
      window.localStorage.removeItem(CARDS_OFF_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function writeCardsOffFlag(): void {
  try {
    window.localStorage.setItem(CARDS_OFF_KEY, String(Date.now()));
  } catch {
    // Depolama kapalıysa yalnızca rozet kaçırılır, akış etkilenmez.
  }
}

function clearCardsOffFlag(): void {
  try {
    window.localStorage.removeItem(CARDS_OFF_KEY);
  } catch {
    // yoksay
  }
}

type CheckoutBanner = {
  tone: 'success' | 'info' | 'error';
  title: string;
  body: string;
};

/**
 * Uygulamaya dönüş köprüsü: `/sigo/<yol>` açılış sayfası `sigo://` ve Android
 * intent üzerinden uygulamayı döndürür, açılmazsa mağaza rozetlerine iner.
 * Host yazılmaz; kendi origin'i kullanılır (yerel önizleme de çalışsın).
 */
function appReturnUrl(outcome: string | null): string {
  const query = outcome === 'success' || outcome === 'cancelled' ? `?checkout=${outcome}` : '';
  return `${window.location.origin}/sigo/wallet${query}`;
}

export function CoinsPage() {
  const { user } = useAuth();
  const { wallet, loading: walletLoading, refresh: refreshWallet } = useWallet();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [checkoutIntent] = useState(() => {
    let storedPaymentId: string | null = null;
    try {
      storedPaymentId = window.sessionStorage.getItem(PENDING_PAYMENT_KEY);
    } catch {
      // ignore storage restrictions
    }
    return {
      outcome: searchParams.get('checkout'),
      paymentId: searchParams.get('payment_id') ?? storedPaymentId,
    };
  });
  // `?from=app` tek isteklik bir işaret: ödeme sağlayıcısına gidilip dönünce
  // query kaybolur, bu yüzden oturum boyunca sessionStorage'da tutulur.
  const [cameFromApp] = useState(() => {
    const flagged = searchParams.get('from') === 'app';
    try {
      if (flagged) window.sessionStorage.setItem(RETURN_APP_KEY, '1');
      return flagged || window.sessionStorage.getItem(RETURN_APP_KEY) === '1';
    } catch {
      return flagged;
    }
  });
  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<CheckoutBanner | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [cardFallback, setCardFallback] = useState<CardFallback | null>(null);
  const [cardsOff, setCardsOff] = useState(() => readCardsOffFlag());

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCoinPackages(),
      user ? fetchCoinTransactions(user.id, 12) : Promise.resolve([]),
      fetchPaymentConfig().catch(() => null),
    ])
      .then(([rows, ledger, paymentConfig]) => {
        if (!active) return;
        setPackages(rows);
        setTransactions(ledger);
        setConfig(paymentConfig);
      })
      .catch((caught) => {
        if (active) toast.show(friendlyError(caught), 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const { outcome, paymentId } = checkoutIntent;
    if (!outcome) return;
    let active = true;
    try {
      window.sessionStorage.removeItem(PENDING_PAYMENT_KEY);
    } catch {
      // ignore storage restrictions
    }
    if (outcome === 'cancelled') {
      setBanner({
        tone: 'info',
        title: 'Checkout cancelled',
        body: 'No charge was made. You can choose a coin pack whenever you are ready.',
      });
      setSearchParams({}, { replace: true });
      return;
    }
    if (outcome !== 'success') return;

    setSearchParams({}, { replace: true });
    if (!paymentId) {
      setBanner({
        tone: 'info',
        title: 'Payment received',
        body: 'Refresh this page in a moment to see your updated coin balance.',
      });
      return;
    }

    setVerifying(true);
    setBanner({
      tone: 'info',
      title: 'Confirming your coin purchase…',
      body: 'The payment provider is confirming the payment. Coins are added only after the server verifies it.',
    });

    void (async () => {
      let confirmed = false;
      let latestStatus: CoinPaymentState['status'] | null = null;
      let testPayment = false;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        if (!active) return;
        const next = await fetchCoinPaymentState(
          paymentId,
          attempt === 0 || attempt % 4 === 0,
        ).catch(() => null);
        if (next) {
          latestStatus = next.status;
          if (next.status === 'paid') {
            confirmed = true;
            testPayment = next.test;
            break;
          }
          if (next.status === 'failed' || next.status === 'cancelled' || next.status === 'refunded') {
            break;
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1250));
      }
      if (!active) return;
      setVerifying(false);
      if (confirmed && testPayment) {
        setBanner({
          tone: 'info',
          title: 'Test payment approved',
          body: 'UTOPAY test mode confirmed this checkout. No real charge was made and no coins were added to your balance.',
        });
      } else if (confirmed) {
        await refreshWallet();
        if (user?.id) {
          const rows = await fetchCoinTransactions(user.id, 12).catch(() => null);
          if (!active) return;
          if (rows) setTransactions(rows);
        }
        setBanner({
          tone: 'success',
          title: 'Coins added to your balance',
          body: 'Your coin balance is updated and the coins are ready to use in the Sigo app too.',
        });
      } else if (
        latestStatus === 'failed' ||
        latestStatus === 'cancelled' ||
        latestStatus === 'refunded'
      ) {
        setBanner({
          tone: 'error',
          title: 'Payment not completed',
          body: 'No coins were added. If you were charged, contact support from the Sigo app.',
        });
      } else {
        setBanner({
          tone: 'info',
          title: 'Payment received',
          body: 'Your coins are still being confirmed. Refresh this page in a moment.',
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [checkoutIntent, refreshWallet, setSearchParams, user?.id]);

  /**
   * `prefer`: 'card' → kartla ödeme (kart kapalıysa modal + kripto önerisi),
   * 'crypto' → aynı UTOPAY sayfasının kripto sekmesi. Her iki yolda da sipariş
   * oluşturulduktan sonra tek bir uygunluk sorgusu yapılır; sorgu kartı açık
   * döndürürse oturum işareti silinir ve arayüz sonraki render'da karta döner.
   */
  async function beginCheckout(pkg: CoinPackage, prefer: 'card' | 'crypto') {
    if (!config?.configured) {
      setNotice(true);
      return;
    }
    setPayingId(pkg.id);
    try {
      const purchase =
        config?.provider === 'utopay'
          ? await startCoinCharge(pkg.id, prefer)
          : await startCoinPurchase(pkg.id);
      if (!purchase.redirectUrl) {
        toast.show('Checkout opened. Finish payment to receive your coins.', 'info');
        return;
      }
      let redirectUrl = purchase.redirectUrl;
      if (config?.provider === 'utopay' && config.mode === 'live') {
        const orderId = utopayOrderIdFromRedirect(purchase.redirectUrl);
        const availability = orderId
          ? await probeUtopayCardAvailability(orderId)
          : { state: 'unknown' as const, crypto: true };
        // Kart rozeti yalnızca kart niyetiyle açılan siparişten gelen sinyalle
        // yanar. Kripto niyetinde UTOPAY kart sekmesini siparişin kendi
        // kaydında kapatıyor; oradan dönen "kart yok" yanlış bir yorum olur ve
        // sağlayıcı kartları açıkken sayfayı 30 dakikalığına "kart kapalı"
        // moduna sokardı.
        if (prefer === 'card') {
          if (availability.state === 'provider_disabled') {
            writeCardsOffFlag();
            setCardsOff(true);
          } else if (availability.state === 'available') {
            clearCardsOffFlag();
            setCardsOff(false);
          }
        }
        const cardsBlocked =
          availability.state === 'provider_disabled' || availability.state === 'region_unavailable';
        if (prefer === 'crypto' ? !availability.crypto : cardsBlocked) {
          // Kullanıcıyı UTOPAY sayfasındaki kırmızı hataya göndermek yerine
          // burada "para çekilmedi" mesajı ve çalışan seçenek sun.
          setCardFallback({
            state: availability.state === 'region_unavailable' ? 'region_unavailable' : 'provider_disabled',
            crypto: availability.crypto,
            paymentId: purchase.paymentId,
            redirectUrl: purchase.redirectUrl,
          });
          return;
        }
        if (prefer === 'crypto') redirectUrl = withCryptoTab(purchase.redirectUrl);
      }
      try {
        window.sessionStorage.setItem(PENDING_PAYMENT_KEY, purchase.paymentId);
      } catch {
        // ignore storage restrictions
      }
      window.location.assign(redirectUrl);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'payment_not_configured') {
        setConfig({
          configured: false,
          provider: null,
          reason: 'payment_not_configured',
          mode: null,
          methods: 'automatic',
        });
        setNotice(true);
        return;
      }
      if (caught instanceof ApiError && caught.code === 'card_unavailable' && prefer === 'card') {
        // Sunucu bu ülke/tutar için doğrulanmış kart sağlayıcısı bulamadı.
        // Kullanıcıyı sağlayıcının hata sayfasına göndermek yerine aynı paketin
        // kripto siparişini açıp "kart yok, kriptoyla öde" modalını göster.
        try {
          const cryptoPurchase = await startCoinCharge(pkg.id, 'crypto');
          if (cryptoPurchase.redirectUrl) {
            setCardFallback({
              state: 'region_unavailable',
              crypto: true,
              paymentId: cryptoPurchase.paymentId,
              redirectUrl: cryptoPurchase.redirectUrl,
            });
            return;
          }
        } catch {
          // Kripto siparişi de açılamazsa aşağıdaki genel hata gösterilir.
        }
      }
      toast.show(friendlyError(caught), 'error');
    } finally {
      setPayingId(null);
    }
  }

  function continueWithCrypto() {
    if (!cardFallback) return;
    try {
      window.sessionStorage.setItem(PENDING_PAYMENT_KEY, cardFallback.paymentId);
    } catch {
      // ignore storage restrictions
    }
    window.location.assign(withCryptoTab(cardFallback.redirectUrl));
  }

  // Canlı UTOPAY'de 6 USD altındaki paketlerde yalnızca Coinbase Pay listeleniyor;
  // Coinbase Türkiye'den kullanılamadığı için bu paketler web'de tamamlanamıyor.
  // 6 USD ve üzeri paketlerde kripto kanalı her zaman açık; kart ise ülkeye göre
  // sunucuda doğrulanıyor. 1.99 USD'lik mini paket uygulama içi satışta kalır.
  const MIN_LIVE_WEB_PRICE_MINOR = 600;
  const visiblePackages = [
    ...(config?.provider === 'utopay' && config.mode === 'live'
      ? packages.filter((pkg) => pkg.priceMinor >= MIN_LIVE_WEB_PRICE_MINOR)
      : packages),
  ].sort((a, b) => a.priceMinor - b.priceMinor);

  /**
   * Kart kanalı sağlayıcı tarafından kapatılmışsa (bu oturumda en az bir kez
   * doğrulanmış) kripto birincil seçenek olur; kart butonu rozetle ikincil kalır.
   */
  const cryptoFirst =
    cardsOff && config?.provider === 'utopay' && config.mode === 'live' && Boolean(config.configured);

  return (
    <div className="page">
      <PageHeader
        kicker="Coins"
        title="Coins & gifts"
        subtitle="Coins are optional. Use them for gifts and in-app extras — there is no coin subscription."
        actions={
          <Link to="/discover" className="btn btn--secondary btn--sm">
            <Sparkles size={15} /> Discover people
          </Link>
        }
      />

      {banner ? (
        <div className={`checkout-banner checkout-banner--${banner.tone}`} role="status" aria-live="polite">
          <span className="checkout-banner__icon">
            {banner.tone === 'success' ? (
              <CheckCircle2 size={19} />
            ) : verifying ? (
              <Spinner size={18} />
            ) : (
              <Clock size={19} />
            )}
          </span>
          <div>
            <strong>{banner.title}</strong>
            <p>{banner.body}</p>
          </div>
        </div>
      ) : null}

      {cameFromApp ? (
        <div className="checkout-banner checkout-banner--info">
          <span className="checkout-banner__icon">
            <Smartphone size={19} />
          </span>
          <div>
            <strong>Coins land in the same wallet.</strong>
            <p>
              Your balance is already updated here. Open the Sigo app again to spend them &mdash;
              same account, same coins.
            </p>
            <a className="btn btn--secondary btn--sm" href={appReturnUrl(checkoutIntent.outcome)}>
              <Smartphone size={15} /> Back to the Sigo app
            </a>
          </div>
        </div>
      ) : null}

      <section className="wallet-hero">
        <div className="wallet-hero__glow" aria-hidden="true" />
        <div className="wallet-hero__main">
          <span className="wallet-hero__label">Your balance</span>
          <div className="wallet-hero__balance">
            <span className="coin-big">
              <Coins size={28} />
            </span>
            {walletLoading ? <Spinner size={28} /> : formatCoins(wallet?.totalCoins ?? 0)}
            <small>coins</small>
          </div>
          <p className="wallet-hero__split">
            <span>{formatCoins(wallet?.purchasedCoins ?? 0)} purchased</span>
            <span>{formatCoins(wallet?.bonusCoins ?? 0)} bonus</span>
            <span>{formatCoins(wallet?.spentCoins ?? 0)} spent</span>
          </p>
        </div>
        <div className="wallet-hero__note">
          <Gift size={20} />
          <div>
            <strong>Send a little something</strong>
            <p>Virtual gifts are available from profiles and conversations in the Sigo app.</p>
          </div>
        </div>
      </section>

      <div className="section-heading section-heading--tight">
        <div>
          <p className="page-kicker">Coin packs</p>
          <h2>Choose your coin pack</h2>
          <p className="coin-section-sub">
            Every pack includes bonus coins — your balance works across the web and the Sigo app.
          </p>
        </div>
        {config?.configured ? (
          <span className="status-pill status-pill--warm">
            <CreditCard size={14} />
            {config.mode === 'test' ? ' Test checkout (UTOPAY)' : ' Secure checkout on the web'}
          </span>
        ) : (
          <span className="status-pill status-pill--warm">
            <Smartphone size={14} /> Sold in the Sigo mobile app
          </span>
        )}
      </div>

      {loading ? (
        <div className="coin-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <div className="coin-card coin-card--skeleton" key={index}>
              <Skeleton className="w-40" />
              <Skeleton className="w-70 h-30" />
              <Skeleton className="w-80" />
              <Skeleton className="w-100 h-36" />
            </div>
          ))}
        </div>
      ) : visiblePackages.length === 0 ? (
        <EmptyState
          icon={<Coins size={26} />}
          title="Coin packs are unavailable"
          body="Pull back in a moment or buy coins from the Sigo app."
        />
      ) : (
        <div className="coin-grid">
          {visiblePackages.map((pkg) => {
            const copy = packageCopy(pkg);
            const extraPercent =
              pkg.baseCoins > 0 ? Math.round((pkg.bonusCoins / pkg.baseCoins) * 100) : 0;
            const coinsPerDollar =
              pkg.priceMinor > 0 ? Math.round(pkg.totalCoins / (pkg.priceMinor / 100)) : 0;
            const busy = payingId === pkg.id;
            const buttonLabel = busy
              ? 'Redirecting to checkout…'
              : cryptoFirst
                ? 'Buy coins with crypto'
                : !config?.configured
                  ? 'Buy coins'
                  : config.mode === 'test'
                    ? 'Test checkout'
                    : 'Buy coins securely';
            return (
              <article
                key={pkg.id}
                className={`coin-card${pkg.highlighted ? ' coin-card--popular' : ''}`}
              >
                <div className="coin-card__head">
                  <span className="coin-name">{copy.label}</span>
                  {pkg.highlighted ? (
                    <span className="popular-tag">
                      <Star size={11} /> Most popular
                    </span>
                  ) : null}
                </div>
                <p className="coin-card__tagline">{copy.tagline}</p>
                <p className="coin-price">
                  {formatUsd(pkg.priceMinor)} <small>USD</small>
                </p>
                <div className="coin-card__value">
                  <span className="coin-card__icon">
                    <Coins size={19} />
                  </span>
                  <div>
                    <p className="coin-amount">
                      {formatCoins(pkg.totalCoins)} <span>coins</span>
                    </p>
                    <p className="coin-card__rate">{coinsPerDollar} coins per $1</p>
                  </div>
                </div>
                <div className="coin-card__perks">
                  {pkg.bonusCoins > 0 ? (
                    <span className="bonus-pill">
                      <Sparkles size={12} /> +{formatCoins(pkg.bonusCoins)} bonus
                      {extraPercent > 0 ? ` · ${extraPercent}% extra` : ''}
                    </span>
                  ) : (
                    <span className="bonus-pill bonus-pill--muted">One-time purchase</span>
                  )}
                  {cryptoFirst ? (
                    <span className="bonus-pill bonus-pill--warn">
                      <CreditCard size={11} /> Card paused
                    </span>
                  ) : null}
                </div>
                <p className="coin-methods">
                  {cryptoFirst
                    ? 'Crypto: USDT, USDC, BTC and more on the same secure page'
                    : paymentMethodsFor(pkg.priceMinor)}
                </p>
                <Button
                  variant={pkg.highlighted ? 'primary' : 'secondary'}
                  block
                  disabled={busy}
                  onClick={() => void beginCheckout(pkg, cryptoFirst ? 'crypto' : 'card')}
                >
                  {cryptoFirst ? (
                    <Coins size={16} />
                  ) : config?.configured ? (
                    <CreditCard size={16} />
                  ) : (
                    <Smartphone size={16} />
                  )}
                  {buttonLabel}
                </Button>
                {cryptoFirst ? (
                  <button
                    type="button"
                    className="coin-card__alt"
                    disabled={busy}
                    onClick={() => void beginCheckout(pkg, 'card')}
                  >
                    <CreditCard size={13} />
                    <span>Try card payment — paused by the provider, tap to check</span>
                  </button>
                ) : null}
                {!cryptoFirst && config?.provider === 'utopay' ? (
                  // Kripto niyeti sunucuya taşınır (rail=crypto): UTOPAY sayfası
                  // yalnızca doğrudan ağ transferiyle açılır, böylece ülkeye göre
                  // değişen kart/cüzdan on-ramp'leri (Cash App, PayPal …) hiç
                  // gösterilmez ve alıcı üçüncü tarafın "yöntem yok" ekranında
                  // sıkışıp kalmaz.
                  <button
                    type="button"
                    className="coin-card__alt"
                    disabled={busy}
                    onClick={() => void beginCheckout(pkg, 'crypto')}
                  >
                    <Coins size={13} />
                    <span>Pay with crypto instead — USDT, USDC or BTC from any wallet</span>
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {!loading && visiblePackages.length > 0 ? (
        <div className={`coin-methods-note${cryptoFirst ? ' coin-methods-note--warn' : ''}`}>
          <Info size={15} />
          {cryptoFirst ? (
            <p>
              Our payment provider has paused card acquiring on this account for the moment, so
              crypto is the main option here: USDT, USDC, BTC and more on the same secure page, and
              your coins land as soon as the transfer is seen. The card button stays on every pack —
              tapping it checks whether cards are back and takes you straight to checkout if they
              are. Prefer to pay by card? Coin packs inside the Sigo app are billed by the App Store
              or Google Play and work as usual.
            </p>
          ) : (
            <p>
              Card availability depends on your country and is confirmed before checkout opens;
              supported regions get Visa/Mastercard (and Apple Pay or Google Pay where the card
              provider offers them). Web checkout starts at $6.00 because lower amounts only offer
              providers that may not be reachable in every country; the $1.99 mini pack remains
              available in the Sigo app. If card payment is not available for your country, you can
              pay with cryptocurrency (USDT, USDC, BTC and more) on the same secure page.
            </p>
          )}
        </div>
      ) : null}

      <div className="coin-footnote">
        <Info size={15} />
        <p>
          {config?.configured ? (
            config.mode === 'test' ? (
              <>
                Test mode: checkout runs through the UTOPAY sandbox. No real charge is made and no
                real coins are added to your balance. Live web payments stay disabled until they are
                approved. Read the{' '}
              </>
            ) : (
              <>
                Prices are shown in USD. Pay securely on the web with your Sigo account; local taxes
                or currency conversion may apply. Coin packs are also sold in the Sigo mobile app on
                the App Store or Google Play. Your coin balance stays in sync between the web and the
                app. Coins never expire and there is no coin subscription. Read the{' '}
              </>
            )
          ) : (
            <>
              Prices are shown in USD. Coin packs are sold only through the Sigo mobile app on the App
              Store or Google Play, where local prices and taxes may apply. Your coin balance stays in
              sync with this account. Coins never expire and there is no coin subscription. Read the{' '}
            </>
          )}
          <a href="/legal" target="_blank" rel="noreferrer">
            Terms &amp; Privacy Policy
          </a>{' '}
          and{' '}
          <a href="/refunds" target="_blank" rel="noreferrer">
            Refund Policy
          </a>
          .
        </p>
      </div>

      <section className="ledger">
        <div className="section-heading section-heading--tight">
          <div>
            <p className="page-kicker">Activity</p>
            <h2>Recent coin history</h2>
          </div>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              void refreshWallet();
              if (user) void fetchCoinTransactions(user.id, 12).then(setTransactions).catch(() => undefined);
            }}
          >
            Refresh
          </button>
        </div>
        {transactions.length === 0 ? (
          <p className="ledger__empty">No coin activity yet.</p>
        ) : (
          <ul className="ledger__list">
            {transactions.map((entry) => (
              <li key={entry.id} className="ledger__row">
                <span className={`ledger__icon ${entry.delta >= 0 ? 'is-plus' : 'is-minus'}`}>
                  {entry.delta >= 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                </span>
                <span className="ledger__copy">
                  <strong>{labelForEntry(entry.entryType)}</strong>
                  <small>
                    {formatTime(entry.createdAt)} · {entry.coinKind} coins
                  </small>
                </span>
                <span className={`ledger__delta ${entry.delta >= 0 ? 'is-plus' : 'is-minus'}`}>
                  {entry.delta >= 0 ? '+' : ''}
                  {formatCoins(entry.delta)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={cardFallback !== null}
        onClose={() => setCardFallback(null)}
        title={
          cardFallback?.state === 'region_unavailable'
            ? 'Card payment is not available in your region'
            : 'Card payments are temporarily unavailable'
        }
        footer={
          <div className="modal__actions">
            <Button variant="ghost" onClick={() => setCardFallback(null)}>
              Close
            </Button>
            {cardFallback?.crypto ? (
              <Button variant="primary" onClick={continueWithCrypto}>
                Pay with crypto instead
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="app-download-card">
          <div className="app-download-card__icon">
            <CreditCard size={26} />
          </div>
          <div className="app-download-card__copy">
            <h3>You have not been charged</h3>
            {cardFallback?.state === 'region_unavailable' ? (
              <p>
                Card payment methods are not available from your country right now. You can pay
                with cryptocurrency (USDT, BTC and more) on the same secure checkout, or try again
                in a few minutes.
              </p>
            ) : (
              <p>
                Our payment provider&apos;s card channel is temporarily unavailable. You can pay
                with cryptocurrency (USDT, BTC and more) on the same secure checkout, or try again
                in a few minutes.
              </p>
            )}
            {cardFallback && !cardFallback.crypto ? (
              <p>
                Crypto checkout is not available at the moment either. Please try again in a few
                minutes or buy coins in the Sigo app.
              </p>
            ) : null}
          </div>
        </div>
      </Modal>

      <Modal open={notice} onClose={() => setNotice(false)} title="Buy coins in the Sigo app">
        <div className="app-download-card">
          <div className="app-download-card__icon">
            <Smartphone size={26} />
          </div>
          <div className="app-download-card__copy">
            <h3>Coin sales are only available through the Sigo mobile app</h3>
            <p>
              To keep purchases protected by App Store and Google Play billing, coin packs cannot
              be bought on this website. Download Sigo on your phone, buy coins in the app, and your
              balance will sync automatically with this account.
            </p>
          </div>
          <div className="app-store-buttons">
            <a
              className="app-store-btn app-store-btn--apple"
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z" />
              </svg>
              <span>
                <small>Download on the</small>
                <strong>App Store</strong>
              </span>
            </a>
            <a
              className="app-store-btn"
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
                <path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4" />
                <path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5" />
                <path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a" />
                <path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400" />
              </svg>
              <span>
                <small>Get it on</small>
                <strong>Google Play</strong>
              </span>
            </a>
          </div>
          <p className="app-store-status">
            <Info size={14} /> App Store and Google Play: available to download now.
          </p>
          <p className="app-download-card__fine">
            There is no coin subscription. Refunds follow the{' '}
            <a href="/refunds" target="_blank" rel="noreferrer">
              Refund Policy
            </a>
            .
          </p>
          <div className="app-download-card__actions">
            <Button variant="ghost" onClick={() => setNotice(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

const PACKAGE_COPY: Record<string, { label: string; tagline: string }> = {
  starter: { label: 'Starter', tagline: 'A quick top-up' },
  standard: { label: 'Standard', tagline: 'Everyday calls & gifts' },
  web_value: { label: 'Value', tagline: 'More coins, better rate' },
  popular: { label: 'Popular', tagline: 'Great all-round value' },
  premium: { label: 'Premium', tagline: 'For regular callers' },
  vip: { label: 'VIP', tagline: 'Best value per coin' },
  mini: { label: 'Mini', tagline: 'Small top-up' },
};

function packageCopy(pkg: CoinPackage): { label: string; tagline: string } {
  return PACKAGE_COPY[pkg.code] ?? { label: pkg.name, tagline: 'Coin pack' };
}

function paymentMethodsFor(priceMinor: number): string {
  if (priceMinor < 600) return 'Crypto';
  if (priceMinor < 1000) return 'Card where available · Crypto';
  return 'Card & mobile wallets where available · Crypto';
}

function labelForEntry(type: string): string {
  switch (type) {
    case 'purchase':
      return 'Coin purchase';
    case 'bonus':
    case 'welcome_bonus':
      return 'Bonus coins';
    case 'call_spend':
      return 'Video call';
    case 'gift_spend':
      return 'Gift sent';
    case 'frame_purchase':
      return 'Profile frame';
    case 'task_reward':
      return 'Task reward';
    case 'refund':
      return 'Refund';
    case 'admin_adjustment':
      return 'Adjustment';
    default:
      return 'Coin activity';
  }
}
