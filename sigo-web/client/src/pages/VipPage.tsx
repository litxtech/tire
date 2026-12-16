import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Crown,
  Info,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button, EmptyState, Modal, Skeleton, Spinner } from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchPaymentConfig,
  fetchVipStatus,
  friendlyError,
  openVipPortal,
  startVipCheckout,
  type PaymentConfig,
  type VipPrice,
  type VipProduct,
  type VipStatus,
} from '@/lib/api';

type CheckoutBanner = {
  tone: 'success' | 'info' | 'error';
  title: string;
  body: string;
};

function formatPrice(minor: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${code}`;
  }
}

function pickPrice(product: VipProduct, countryCode: string | null | undefined): VipPrice | null {
  if (product.prices.length === 0) return null;
  const code = (countryCode ?? '').toUpperCase();
  return (
    product.prices.find((price) => price.countryCode.toUpperCase() === code) ??
    product.prices.find((price) => price.countryCode === '*') ??
    product.prices[0]
  );
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

function periodLabel(period: 'month' | 'year'): string {
  return period === 'year' ? 'per year' : 'per month';
}

function statusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'trialing':
      return 'Trial';
    case 'grace_period':
      return 'Grace period';
    case 'billing_retry':
      return 'Payment retry';
    case 'cancelled':
      return 'Cancelled — active until period end';
    case 'expired':
      return 'Expired';
    case 'refunded':
      return 'Refunded';
    case 'revoked':
      return 'Revoked';
    default:
      return status || 'Inactive';
  }
}

function entitlementLabel(code: string): string {
  const labels: Record<string, string> = {
    vip_badge: 'VIP badge on your profile',
    discover_boost: 'Priority in Discover',
    exclusive_frames: 'Exclusive VIP avatar frames',
    profile_theme: 'Premium profile themes & cover',
    support_priority: 'Priority support',
    supporter: 'VIP supporter status',
  };
  return labels[code] ?? code.replace(/_/g, ' ');
}

export function VipPage() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [checkoutIntent] = useState(() => ({
    outcome: searchParams.get('checkout'),
  }));
  const [status, setStatus] = useState<VipStatus | null>(null);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [notice, setNotice] = useState(false);
  const [banner, setBanner] = useState<CheckoutBanner | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchVipStatus(),
      fetchPaymentConfig().catch(() => ({
        configured: false,
        provider: null,
        reason: 'unavailable',
        mode: null,
        methods: 'automatic' as const,
      })),
    ])
      .then(([vipStatus, paymentConfig]) => {
        if (!active) return;
        setStatus(vipStatus);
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
    const { outcome } = checkoutIntent;
    if (!outcome) return;
    let active = true;
    if (outcome === 'cancelled') {
      setBanner({
        tone: 'info',
        title: 'Checkout cancelled',
        body: 'No charge was made. You can choose a VIP plan whenever you are ready.',
      });
      setSearchParams({}, { replace: true });
      return;
    }
    if (outcome !== 'success') return;

    setSearchParams({}, { replace: true });
    setVerifying(true);
    setBanner({
      tone: 'info',
      title: 'Activating your VIP membership…',
      body: 'Stripe is confirming the subscription. VIP benefits unlock automatically once payment clears.',
    });

    void (async () => {
      let confirmed = false;
      let latest: VipStatus | null = null;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        if (!active) return;
        const next = await fetchVipStatus().catch(() => null);
        if (next) {
          latest = next;
          if (
            next.isVip &&
            next.subscription?.platform === 'web' &&
            ['active', 'trialing', 'grace_period'].includes(next.subscription.status)
          ) {
            confirmed = true;
            break;
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1250));
      }
      if (!active) return;
      setVerifying(false);
      if (latest) setStatus(latest);
      if (confirmed) {
        setBanner({
          tone: 'success',
          title: 'Welcome to Sigo VIP',
          body: 'Your membership is active and VIP benefits are now unlocked.',
        });
      } else {
        setBanner({
          tone: 'info',
          title: 'Payment received',
          body: 'Your VIP activation is still being confirmed. Refresh this page in a moment.',
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [checkoutIntent]);

  async function subscribe(product: VipProduct) {
    if (!config?.configured) {
      setNotice(true);
      return;
    }
    setBuying(product.code);
    try {
      const purchase = await startVipCheckout(product.code);
      if (purchase.redirectUrl) {
        window.location.assign(purchase.redirectUrl);
        return;
      }
      toast.show('Checkout opened. Finish payment to activate VIP.', 'info');
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setBuying(null);
    }
  }

  async function manageSubscription() {
    setPortalLoading(true);
    try {
      await openVipPortal();
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
      setPortalLoading(false);
    }
  }

  const subscription = status?.subscription ?? null;
  const products = [...(status?.products ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const hasWebSubscription = subscription?.platform === 'web';

  return (
    <div className="page">
      <PageHeader
        kicker="Sigo VIP"
        title="Stand out on Sigo"
        subtitle="VIP adds a showy badge, Discover priority, exclusive frames and premium profile looks."
        actions={
          <Link to="/coins" className="btn btn--secondary btn--sm">
            <Coins size={15} /> Coin packs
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

      <section className="vip-hero">
        <div className="vip-hero__glow" aria-hidden="true" />
        <div className="vip-hero__top">
          <span className="vip-crown">
            <Crown size={26} />
          </span>
          <div>
            <p className="page-kicker">Membership</p>
            <h2>{status?.isVip ? 'Your VIP is active' : 'Unlock Sigo VIP'}</h2>
            <p className="vip-hero__sub">
              {status?.isVip
                ? subscription?.productName
                  ? `${subscription.productName} · ${statusLabel(subscription.status)}`
                  : 'VIP benefits are active on your account.'
                : 'Monthly and yearly plans. Secure recurring billing through Stripe.'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="vip-hero__skeleton">
            <Skeleton className="w-60" />
            <Skeleton className="w-40" />
          </div>
        ) : status?.isVip && subscription ? (
          <div className="vip-status-grid">
            <div>
              <span>Plan</span>
              <strong>{subscription.productName ?? subscription.productCode ?? 'Sigo VIP'}</strong>
            </div>
            <div>
              <span>{subscription.autoRenew ? 'Renews' : 'Access ends'}</span>
              <strong>{formatDate(subscription.expiresAt)}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{statusLabel(subscription.status)}</strong>
            </div>
            <div>
              <span>Billing</span>
              <strong>
                {subscription.platform === 'web'
                  ? 'Web · Stripe'
                  : subscription.platform === 'apple'
                    ? 'App Store'
                    : subscription.platform === 'google'
                      ? 'Google Play'
                      : subscription.platform || '—'}
              </strong>
            </div>
          </div>
        ) : null}

        {hasWebSubscription ? (
          <div className="vip-hero__actions">
            <Button variant="secondary" onClick={() => void manageSubscription()} loading={portalLoading}>
              <Settings size={16} /> Manage or cancel subscription
            </Button>
            <span className="vip-hero__hint">
              Cancel anytime in the billing portal; VIP stays active until the end of the paid period.
            </span>
          </div>
        ) : null}
      </section>

      {status?.isVip && status.entitlements.length > 0 ? (
        <section className="vip-perks">
          <h3>Your VIP benefits</h3>
          <ul>
            {status.entitlements.map((code) => (
              <li key={code}>
                <Check size={15} /> {entitlementLabel(code)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="section-heading section-heading--tight">
        <div>
          <p className="page-kicker">Plans</p>
          <h2>Choose your VIP plan</h2>
        </div>
        {config?.configured ? (
          <span className="status-pill status-pill--ok">
            <ShieldCheck size={14} /> Secure Stripe billing
          </span>
        ) : config ? (
          <span className="status-pill status-pill--warm">
            <Info size={14} /> Web VIP checkout coming soon
          </span>
        ) : null}
      </div>

      {config?.configured ? (
        <p className="checkout-methods-line">
          <ShieldCheck size={14} /> Pay by card, Apple Pay, Google Pay, Alipay and local payment
          methods where available. Available methods depend on your region and are shown at secure
          Stripe checkout. VIP activates automatically after payment is verified and renews until
          cancelled.
        </p>
      ) : null}

      {loading ? (
        <div className="vip-grid">
          {[0, 1].map((index) => (
            <div className="vip-card vip-card--skeleton" key={index}>
              <Skeleton className="w-40" />
              <Skeleton className="w-70 h-30" />
              <Skeleton className="w-80" />
              <Skeleton className="w-100 h-36" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Crown size={26} />}
          title="VIP plans are unavailable"
          body="Pull back in a moment or manage your membership in the Sigo app."
        />
      ) : (
        <div className="vip-grid">
          {products.map((product) => {
            const price = pickPrice(product, profile?.countryCode);
            const isCurrent =
              subscription?.productCode === product.code &&
              ['active', 'trialing', 'grace_period'].includes(subscription.status);
            const isYearly = product.billingPeriod === 'year';
            return (
              <article
                key={product.code}
                className={`vip-card${isYearly ? ' vip-card--featured' : ''}${isCurrent ? ' is-current' : ''}`}
              >
                {isYearly ? (
                  <span className="popular-tag">
                    <Sparkles size={12} /> Best value
                  </span>
                ) : null}
                <p className="coin-name">{isYearly ? 'Yearly' : 'Monthly'}</p>
                <h3>{product.displayName}</h3>
                {price ? (
                  <p className="coin-price">
                    {formatPrice(price.priceMinor, price.currency)}{' '}
                    <small>{periodLabel(product.billingPeriod)}</small>
                  </p>
                ) : (
                  <p className="coin-price">
                    — <small>pricing unavailable</small>
                  </p>
                )}
                <ul className="vip-card__perks">
                  <li>
                    <Check size={14} /> VIP badge on your profile
                  </li>
                  <li>
                    <Check size={14} /> Priority placement in Discover
                  </li>
                  <li>
                    <Check size={14} /> Exclusive avatar frames & profile cover
                  </li>
                  <li>
                    <Check size={14} /> Priority support
                  </li>
                </ul>
                <Button
                  variant={isYearly ? 'primary' : 'secondary'}
                  block
                  disabled={!price || isCurrent}
                  loading={buying === product.code}
                  onClick={() => void subscribe(product)}
                >
                  <CreditCard size={16} />
                  {isCurrent ? 'Current plan' : isYearly ? 'Subscribe yearly' : 'Subscribe monthly'}
                </Button>
              </article>
            );
          })}
        </div>
      )}

      <div className="coin-footnote">
        <Info size={15} />
        <p>
          Web VIP is a recurring subscription billed through Stripe in the currency shown for your
          region. Your plan renews automatically until cancelled; cancel through the billing portal
          and access continues until the end of the paid period. Mobile subscriptions are managed by
          the App Store or Google Play. See{' '}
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

      <Modal open={notice} onClose={() => setNotice(false)} title="VIP on the web">
        <div className="notice-body">
          <div className="notice-body__icon">
            <Crown size={24} />
          </div>
          <p>
            Web VIP checkout is not active yet. You can subscribe inside the Sigo app on Android or
            iOS with the same account, and your VIP status will appear here automatically.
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
