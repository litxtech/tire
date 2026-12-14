import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  CreditCard,
  Gift,
  Info,
  Sparkles,
  Star,
} from 'lucide-react';
import { Button, EmptyState, Modal, Skeleton, Spinner } from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useWallet } from '@/contexts/WalletContext';
import {
  fetchCoinPackages,
  fetchCoinTransactions,
  fetchPaymentConfig,
  friendlyError,
  startCoinPurchase,
  type PaymentConfig,
} from '@/lib/api';
import { formatCoins, formatTime, formatUsd } from '@/lib/format';
import type { CoinPackage, CoinTransaction } from '@/lib/types';

export function CoinsPage() {
  const { user } = useAuth();
  const { wallet, loading: walletLoading, refresh: refreshWallet } = useWallet();
  const toast = useToast();
  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCoinPackages(),
      user ? fetchCoinTransactions(user.id, 12) : Promise.resolve([]),
      fetchPaymentConfig().catch(() => ({ configured: false, provider: null, reason: 'unavailable' })),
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

  async function buy(pkg: CoinPackage) {
    if (!config?.configured) {
      setNotice(true);
      return;
    }
    setBuying(pkg.id);
    try {
      const purchase = await startCoinPurchase(pkg.id);
      if (purchase.redirectUrl) {
        window.location.assign(purchase.redirectUrl);
        return;
      }
      toast.show('Checkout opened. Finish payment to receive your coins.', 'info');
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setBuying(null);
    }
  }

  return (
    <div className="page">
      <PageHeader
        kicker="Coins"
        title="Coins & gifts"
        subtitle="Coins are optional. Use them for gifts and in-app extras — there is no subscription."
        actions={
          <Link to="/discover" className="btn btn--secondary btn--sm">
            <Sparkles size={15} /> Discover people
          </Link>
        }
      />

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
        {config && !config.configured ? (
          <span className="status-pill status-pill--warm">
            <Info size={14} /> Web checkout coming soon
          </span>
        ) : null}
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
                loading={buying === pkg.id}
                onClick={() => void buy(pkg)}
              >
                <CreditCard size={16} /> Buy coins
              </Button>
            </article>
          ))}
        </div>
      )}

      <div className="coin-footnote">
        <Info size={15} />
        <p>
          Prices are shown in USD. Local taxes may apply. Coin purchases made in the mobile app are
          processed by Google Play or the App Store; web purchases will use a secure card checkout
          once enabled. Coins never expire and there is no subscription. Read the{' '}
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

      <Modal open={notice} onClose={() => setNotice(false)} title="Buying coins on the web">
        <div className="notice-body">
          <div className="notice-body__icon">
            <CreditCard size={24} />
          </div>
          <p>
            Web checkout is not live yet. You can buy coin packs inside the Sigo app on Android or
            iOS, and your balance will be the same here. There is no subscription. Refunds follow
            the <a href="/refunds" target="_blank" rel="noreferrer">Refund Policy</a>.
          </p>
          <div className="notice-body__actions">
            <a className="btn btn--primary btn--md" href="/#download">
              Get the app
            </a>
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
