import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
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
  startCoinPurchase,
  type CoinPaymentState,
  type PaymentConfig,
} from '@/lib/api';
import { formatCoins, formatTime, formatUsd } from '@/lib/format';
import type { CoinPackage, CoinTransaction } from '@/lib/types';

const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sigo.litxtech';

type CheckoutBanner = {
  tone: 'success' | 'info' | 'error';
  title: string;
  body: string;
};

export function CoinsPage() {
  const { user } = useAuth();
  const { wallet, loading: walletLoading, refresh: refreshWallet } = useWallet();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [checkoutIntent] = useState(() => ({
    outcome: searchParams.get('checkout'),
    paymentId: searchParams.get('payment_id'),
  }));
  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<CheckoutBanner | null>(null);
  const [verifying, setVerifying] = useState(false);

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
      body: 'Stripe is confirming the payment. Coins are added only after the server verifies it.',
    });

    void (async () => {
      let confirmed = false;
      let latestStatus: CoinPaymentState['status'] | null = null;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        if (!active) return;
        const next = await fetchCoinPaymentState(paymentId).catch(() => null);
        if (next) {
          latestStatus = next.status;
          if (next.status === 'paid') {
            confirmed = true;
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
      if (confirmed) {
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

  async function buyCoins(pkg: CoinPackage) {
    if (!config?.configured) {
      setNotice(true);
      return;
    }
    setPayingId(pkg.id);
    try {
      const purchase = await startCoinPurchase(pkg.id);
      if (purchase.redirectUrl) {
        window.location.assign(purchase.redirectUrl);
        return;
      }
      toast.show('Checkout opened. Finish payment to receive your coins.', 'info');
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
      toast.show(friendlyError(caught), 'error');
    } finally {
      setPayingId(null);
    }
  }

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
          <h2>Top up when you need to</h2>
        </div>
        {config?.configured ? (
          <span className="status-pill status-pill--warm">
            <CreditCard size={14} /> Secure checkout on the web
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
      ) : packages.length === 0 ? (
        <EmptyState
          icon={<Coins size={26} />}
          title="Coin packs are unavailable"
          body="Pull back in a moment or buy coins from the Sigo app."
        />
      ) : (
        <div className="coin-grid">
          {packages.map((pkg) => (
            <article key={pkg.id} className={`coin-card${pkg.highlighted ? ' coin-card--popular' : ''}`}>
              {pkg.highlighted ? (
                <span className="popular-tag">
                  <Star size={12} /> Most popular
                </span>
              ) : null}
              <p className="coin-name">{pkg.name}</p>
              <p className="coin-price">
                {formatUsd(pkg.priceMinor)} <small>USD</small>
              </p>
              <p className="coin-amount">
                <Coins size={17} /> {formatCoins(pkg.totalCoins)} coins
              </p>
              <p className="coin-bonus">
                {pkg.bonusCoins > 0 ? (
                  <>
                    <Check size={13} /> Includes {formatCoins(pkg.bonusCoins)} bonus coins
                  </>
                ) : (
                  'One-time purchase'
                )}
              </p>
              <Button
                variant={pkg.highlighted ? 'primary' : 'secondary'}
                block
                disabled={payingId === pkg.id}
                onClick={() => void buyCoins(pkg)}
              >
                {config?.configured ? <CreditCard size={16} /> : <Smartphone size={16} />}
                {payingId === pkg.id
                  ? 'Redirecting to checkout…'
                  : config?.configured
                    ? 'Buy coins securely'
                    : 'Buy coins'}
              </Button>
            </article>
          ))}
        </div>
      )}

      <div className="coin-footnote">
        <Info size={15} />
        <p>
          {config?.configured ? (
            <>
              Prices are shown in USD. Pay securely on the web with your Sigo account; local taxes
              or currency conversion may apply. Coin packs are also sold in the Sigo mobile app on
              the App Store or Google Play. Your coin balance stays in sync between the web and the
              app. Coins never expire and there is no coin subscription. Read the{' '}
            </>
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
                <small>Launching in a few days</small>
                <strong>Google Play</strong>
              </span>
            </a>
          </div>
          <p className="app-store-status">
            <Info size={14} /> App Store: available to download now. Google Play: launching in a few
            days — the link will go live here.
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
