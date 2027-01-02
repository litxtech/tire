import { useEffect, useRef, useState } from 'react';
import { PENDING_PAYMENT_KEY, paymentReturnId } from '@/lib/checkoutReturn';
import { checkCardAvailability } from '@/lib/api';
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
  type PaymentConfig,
} from '@/lib/api';
import { formatCoins, formatTime, formatUsd } from '@/lib/format';
import type { CoinPackage, CoinTransaction } from '@/lib/types';

const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sigo.litxtech?referrer=utm_source%3Dweb%26utm_medium%3Dcoins';

/** Uygulamadan gelen kullanıcı: ödeme sonrası uygulamaya dönüş köprüsü gösterilir. */
const RETURN_APP_KEY = 'sigo:coinsCameFromApp';
const UTOPAY_CHECKOUT_ORIGIN = 'https://api.utopay.app';
/** Kart uygunluk sorgusu uzun sürerse akışı bekletmemek için üst sınır (ms). */
const CARD_PROBE_TIMEOUT_MS = 6000;
const MIN_LIVE_WEB_PRICE_MINOR = 600;

type CardFallback = {
  state: 'provider_disabled' | 'region_unavailable' | 'unknown';
  pkg: CoinPackage;
};

/** UTOPAY'ın teklif ettiği rota, sipariş ve alıcı ülkesi birlikte geçerli olmalı. */
async function resolveCardRoute(url: string, email?: string): Promise<CardFallback['state'] | URL> {
  const target = new URL(url);
  const id = target.pathname.match(/^\/pay\/(ord_[A-Za-z0-9_-]+)\/go$/)?.[1];
  const route = target.searchParams.get('provider');
  if (target.origin !== UTOPAY_CHECKOUT_ORIGIN || !id || !route || !['stripe', 'transak'].includes(route)) {
    return 'unknown';
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CARD_PROBE_TIMEOUT_MS);
  try {
    const root = UTOPAY_CHECKOUT_ORIGIN + '/api/checkout/' + id;
    const options = { signal: controller.signal, headers: { accept: 'application/json' } };
    const [orderRes, providersRes] = await Promise.all([fetch(root, options), fetch(root + '/providers', options)]);
    if (!orderRes.ok || !providersRes.ok) return 'unknown';
    const order = await orderRes.json();
    if (order?.id !== id || order.status !== 'pending') return 'unknown';
    if (order.methods?.cards === false) return 'provider_disabled';
    const { providers } = await providersRes.json();
    if (!Array.isArray(providers)) return 'unknown';
    if (!providers.some((p) => p?.id === route && (!p.status || p.status === 'active'))) {
      return 'region_unavailable';
    }
    // UTOPAY providerUrl: GET /go doğrudan açılırsa sağlayıcı değiştiğinde
    // denetimsiz yöntem seçimine düşülebilir. Önce hedefi al, sonra aç.
    window.clearTimeout(timer);
    const redirectTimer = window.setTimeout(() => controller.abort(), 65_000);
    try {
      const res = await fetch(root + '/go', {
        method: 'POST', credentials: 'omit', signal: controller.signal, redirect: 'error',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider: route, ...(order.email_required && email ? { email } : {}) }),
      });
      const payload = await res.json();
      if (!res.ok) return payload?.code === 'provider_unavailable' ? 'region_unavailable' : 'unknown';
      const destination = new URL(payload.url);
      const hosts = route === 'stripe' ? ['stripe.com', 'link.com'] : ['transak.com', 'thirdweb.com'];
      if (destination.protocol !== 'https:' || destination.port || destination.username || destination.password ||
          !hosts.some((h) => destination.hostname === h || destination.hostname.endsWith('.' + h))) {
        return 'provider_disabled';
      }
      return destination;
    } finally {
      window.clearTimeout(redirectTimer);
    }
  } catch {
    return 'unknown';
  } finally {
    window.clearTimeout(timer);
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
function appReturnUrl() {
  return window.location.origin + '/sigo/wallet';
}

export function CoinsPage() {
  const { user } = useAuth();
  const { wallet, loading: walletLoading, refresh: refreshWallet } = useWallet();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [checkoutIntent, setCheckoutIntent] = useState(() => {
    let stored: string | null = null;
    try { stored = window.sessionStorage.getItem(PENDING_PAYMENT_KEY); } catch { /* private browsing */ }
    return { outcome: searchParams.get('checkout'), paymentId: paymentReturnId(searchParams) ?? stored };
  });
  const [unconfirmed, setUnconfirmed] = useState(false);
  const starting = useRef(false);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string | null>(null);
  // `?from=app` tek isteklik bir işaret: ödeme sağlayıcısına gidilip dönünce
  // query kaybolur, bu yüzden oturum boyunca sessionStorage'da tutulur.
  const [cameFromApp] = useState(() => {
    const flagged = searchParams.get('from') === 'app' || searchParams.has('seller_order');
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

  // En düşük paketi önceden kontrol et. Desteklenmiyorsa sonraki paketi
  // ayrıca doğrula; alıcı adına paket değiştirme veya sipariş açma.
  useEffect(() => {
    if (config?.provider !== 'utopay' || config.mode !== 'live') return;
    const [first, next] = packages.filter((p) => p.priceMinor >= MIN_LIVE_WEB_PRICE_MINOR)
      .sort((a, b) => a.priceMinor - b.priceMinor);
    if (!first) return;
    let active = true;
    void (async () => {
      if (await checkCardAvailability(first.priceMinor) !== false || !active) return;
      setUnavailable((ids) => [...ids, first.id]);
      if (!next) return;
      const ok = await checkCardAvailability(next.priceMinor);
      if (!active) return;
      if (ok) setSuggested(next.id);
      if (ok === false) setUnavailable((ids) => [...ids, next.id]);
    })().catch(() => { /* The server checks again at checkout. */ });
    return () => { active = false; };
  }, [config, packages]);

  // Tarayıcı geri tuşuyla bellekten dönerse bile sipariş durumunu yeniden oku.
  useEffect(() => {
    function resume(event: PageTransitionEvent) {
      if (!event.persisted) return;
      starting.current = false;
      setPayingId(null);
      try {
        const paymentId = window.sessionStorage.getItem(PENDING_PAYMENT_KEY);
        if (paymentId) setCheckoutIntent({ paymentId, outcome: null });
      } catch { /* private browsing */ }
    }
    window.addEventListener('pageshow', resume);
    return () => window.removeEventListener('pageshow', resume);
  }, []);

  useEffect(() => {
    if (searchParams.has('checkout') || searchParams.has('payment_id')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const { outcome, paymentId } = checkoutIntent;
    if (!paymentId && !outcome) return;
    let active = true;
    const unresolved = () => {
      setVerifying(false);
      setUnconfirmed(true);
      setBanner({
        tone: 'info',
        title: outcome === 'cancelled' ? 'Checkout closed — payment not confirmed' : 'Payment not confirmed',
        body: 'Check your bank or wallet before paying again. If you were charged, contact Sigo Support. Never share your card details.',
      });
    };
    if (!paymentId) { unresolved(); return; }
    try { window.sessionStorage.setItem(PENDING_PAYMENT_KEY, paymentId); } catch { /* private browsing */ }
    setVerifying(true);
    setUnconfirmed(false);
    setBanner({ tone: 'info', title: 'Checking payment status…', body: 'Please do not pay again while we check.' });
    void (async () => {
      const attempts = outcome === 'success' ? 8 : 1;
      for (let i = 0; i < attempts; i++) {
        if (i) await new Promise((resolve) => window.setTimeout(resolve, 2000));
        if (!active) return;
        const result: Awaited<ReturnType<typeof fetchCoinPaymentState>> = await fetchCoinPaymentState(
          paymentId, i % 4 === 0,
        ).catch(() => null);
        if (!active) return;
        if (!result || result.id !== paymentId || !['paid', 'failed', 'cancelled', 'refunded'].includes(result.status)) continue;
        try {
          if (window.sessionStorage.getItem(PENDING_PAYMENT_KEY) === paymentId) window.sessionStorage.removeItem(PENDING_PAYMENT_KEY);
        } catch { /* private browsing */ }
        setVerifying(false);
        if (result.status !== 'paid') {
          setBanner({ tone: 'error', title: 'Payment not completed', body: 'If you were charged, contact Sigo Support before paying again.' });
        } else if (result.test) {
          setBanner({ tone: 'info', title: 'Test payment approved', body: 'No real charge was made and no coins were added.' });
        } else {
          setBanner({ tone: 'success', title: 'Payment confirmed', body: 'Your coins are available in the same Sigo wallet on the web and in the app.' });
          await refreshWallet();
          if (active && user?.id) {
            const rows = await fetchCoinTransactions(user.id, 12).catch(() => null);
            if (active && rows) setTransactions(rows);
          }
        }
        return;
      }
      if (active) unresolved();
    })();
    return () => { active = false; };
  }, [checkoutIntent, refreshWallet, user?.id]);

  async function beginCheckout(pkg: CoinPackage, prefer: 'card' | 'crypto') {
    if (starting.current || verifying || unconfirmed) return;
    if (!config?.configured) { setNotice(true); return; }
    starting.current = true;
    setPayingId(pkg.id);
    let leaving = false;
    try {
      const purchase = config.provider === 'utopay'
        ? await startCoinCharge(pkg.id, prefer) : await startCoinPurchase(pkg.id);
      if (!purchase.redirectUrl || !purchase.paymentId) {
        toast.show('Could not open checkout. Check your payment status before trying again.', 'error');
        return;
      }
      let target = new URL(purchase.redirectUrl);
      if (config.provider === 'utopay' && config.mode === 'live') {
        if (prefer === 'card') {
          const destination = await resolveCardRoute(target.href, user?.email);
          if (typeof destination === 'string') {
            setCardFallback({ state: destination, pkg });
            return;
          }
          target = destination;
        } else {
          if (target.origin !== UTOPAY_CHECKOUT_ORIGIN || !/^\/pay\/ord_[A-Za-z0-9_-]+$/.test(target.pathname)) {
            toast.show('Crypto checkout is unavailable. Please try later.', 'error');
            return;
          }
          target.searchParams.set('tab', 'crypto');
        }
      }
      try { window.sessionStorage.setItem(PENDING_PAYMENT_KEY, purchase.paymentId); } catch { /* private browsing */ }
      window.location.assign(target.href);
      leaving = true;
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'payment_not_configured') {
        setNotice(true);
      } else if (caught instanceof ApiError && prefer === 'card' && ['card_unavailable', 'card_route_lookup_failed'].includes(caught.code ?? '')) {
        setCardFallback({ state: caught.code === 'card_unavailable' ? 'region_unavailable' : 'unknown', pkg });
      } else if ((caught instanceof ApiError && caught.code === 'payment_ambiguous') ||
        (caught instanceof Error && ['TimeoutError', 'AbortError'].includes(caught.name))) {
        setCheckoutIntent({ paymentId: null, outcome: 'unknown' });
      } else {
        toast.show(friendlyError(caught), 'error');
      }
    } finally {
      if (!leaving) { starting.current = false; setPayingId(null); }
    }
  }

  const locked = Boolean(payingId) || verifying || unconfirmed;
  const visiblePackages = [
    ...(config?.provider === 'utopay' && config.mode === 'live'
      ? packages.filter((pkg) => pkg.priceMinor >= MIN_LIVE_WEB_PRICE_MINOR)
      : packages),
  ].sort((a, b) => a.priceMinor - b.priceMinor);

  const suggestedPack = visiblePackages.find((pkg) => pkg.id === suggested && !unavailable.includes(pkg.id));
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
            {unconfirmed && (
              <div className="modal__actions">
                {checkoutIntent.paymentId && <Button variant="primary" onClick={() => setCheckoutIntent({ ...checkoutIntent, outcome: null })}>Check status</Button>}
                <Button variant="secondary" onClick={() => {
                  try { window.sessionStorage.removeItem(PENDING_PAYMENT_KEY); } catch { /* private browsing */ }
                  setCheckoutIntent({ outcome: null, paymentId: null });
                  setUnconfirmed(false);
                  setBanner(null);
                }}>I checked — choose a pack</Button>
              </div>
            )}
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
              Open the app to check your balance. Coins are added only after payment is confirmed.
            </p>
            <a className="btn btn--secondary btn--sm" href={appReturnUrl()}>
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
            const noCard = unavailable.includes(pkg.id);
            const buttonLabel = busy ? 'Opening checkout…' : noCard ? 'Buy in the Sigo app'
              : config?.mode === 'test' ? 'Test checkout' : config?.configured ? 'Pay by card' : 'Buy in the Sigo app';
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
                </div>
                <p className="coin-methods">
                  {noCard ? (suggestedPack ? 'For card payment, see the ' + formatUsd(suggestedPack.priceMinor) + ' pack.' : 'Card unavailable for this pack here.') : paymentMethodsFor(pkg.priceMinor)}
                </p>
                <Button variant={pkg.highlighted ? 'primary' : 'secondary'} block disabled={locked}
                  onClick={() => noCard ? setNotice(true) : void beginCheckout(pkg, 'card')}>
                  {noCard || !config?.configured ? <Smartphone size={16} /> : <CreditCard size={16} />}
                  {buttonLabel}
                </Button>
                {config?.provider === 'utopay' && config.mode === 'live' && (
                  <button type="button" className="coin-card__alt" disabled={locked}
                    onClick={() => void beginCheckout(pkg, 'crypto')}>
                    <Coins size={13} /> Pay with crypto from your wallet
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {!loading && visiblePackages.length > 0 ? (
        <div className="coin-methods-note">
          <Info size={15} />
          <p>Card options depend on your country and pack. UTOPAY uses third-party payment partners who may ask for identity verification. Check the final amount and fees before confirming. For store billing, use the Sigo app.</p>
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
        title={cardFallback?.state === 'unknown' ? 'Could not verify card availability' : 'Card unavailable for this pack'}
        footer={
          <div className="modal__actions">
            <Button variant="ghost" onClick={() => setCardFallback(null)}>Close</Button>
            <Button variant="primary" onClick={() => { setCardFallback(null); setNotice(true); }}>Buy in the Sigo app</Button>
          </div>
        }
      >
        <p>Card checkout did not open. Choose another pack or use the App Store or Google Play in Sigo.</p>
        {cardFallback && <Button variant="secondary" disabled={locked} onClick={() => {
          setCardFallback(null);
          void beginCheckout(cardFallback.pkg, 'crypto');
        }}>Pay {formatUsd(cardFallback.pkg.priceMinor)} with crypto instead</Button>}
      </Modal>
      <Modal open={notice} onClose={() => setNotice(false)} title="Buy coins in the Sigo app">
        <div className="app-download-card">
          <div className="app-download-card__icon">
            <Smartphone size={26} />
          </div>
          <div className="app-download-card__copy">
            <h3>Use App Store or Google Play billing</h3>
            <p>
              Open Sigo on your phone and sign in to the same account. Choose a coin pack in your
              wallet and check the store price before paying. Confirmed purchases sync with this account.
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
