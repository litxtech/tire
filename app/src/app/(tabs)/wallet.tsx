import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCoinPackages, fetchCoinTransactions, fetchCoinWallet } from '@/features/coins/api';
import { formatUsdMinor, type CoinPackage } from '@/features/coins/packages';
import type { CoinEntryType, CoinKind, CoinTransaction, CoinWallet } from '@/features/coins/types';
import {
  fetchEarningsOverview,
  fetchEarningsTransactions,
  fetchExchangeRate,
  fetchFinanceNotifications,
  fetchWithdrawals,
  markFinanceNotificationsRead,
  type FxRateInfo,
} from '@/features/earnings/api';
import {
  formatDate,
  formatMoney,
  formatUsd,
  localCurrencyForCountry,
  toLocalMinor,
} from '@/features/earnings/format';
import type {
  EarningsOverview,
  EarningsTransaction,
  FinanceNotification,
  Withdrawal,
} from '@/features/earnings/types';
import { EarningsStatusBadge, WithdrawalStatusBadge } from '@/features/earnings/ui';
import {
  fetchPaymentConfig,
  startCoinPurchase,
  type PaymentConfig,
} from '@/features/payments/api';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';

type IconName = ComponentProps<typeof Ionicons>['name'];
type NoticeTone = 'info' | 'error';

const ENTRY_KEYS: Record<CoinEntryType, TranslationKey> = {
  purchase: 'wallet.entry.purchase',
  bonus: 'wallet.entry.bonus',
  call_spend: 'wallet.entry.callSpend',
  refund: 'wallet.entry.refund',
  admin_adjustment: 'wallet.entry.adminAdjustment',
};

const ENTRY_ICONS: Record<CoinEntryType, IconName> = {
  purchase: 'card-outline',
  bonus: 'gift-outline',
  call_spend: 'videocam-outline',
  refund: 'return-down-back-outline',
  admin_adjustment: 'construct-outline',
};

const KIND_KEYS: Record<CoinKind, TranslationKey> = {
  purchased: 'wallet.kind.purchased',
  bonus: 'wallet.kind.bonus',
};

const PACKAGE_NAME_KEYS: Record<string, TranslationKey> = {
  mini: 'wallet.package.mini',
  starter: 'wallet.package.starter',
  standard: 'wallet.package.standard',
  popular: 'wallet.package.popular',
  premium: 'wallet.package.premium',
  vip: 'wallet.package.vip',
};

const NOTIFY_KEYS: Record<string, TranslationKey> = {
  earning_created: 'earnings.notify.earningCreated',
  earnings_available: 'earnings.notify.earningsAvailable',
  withdrawal_requested: 'earnings.notify.withdrawalRequested',
  withdrawal_review: 'earnings.notify.withdrawalReview',
  withdrawal_approved: 'earnings.notify.withdrawalApproved',
  withdrawal_processing: 'earnings.notify.withdrawalProcessing',
  withdrawal_completed: 'earnings.notify.withdrawalCompleted',
  withdrawal_failed: 'earnings.notify.withdrawalFailed',
  withdrawal_rejected: 'earnings.notify.withdrawalRejected',
  withdrawal_cancelled: 'earnings.notify.withdrawalCancelled',
  kyc_pending: 'earnings.notify.kycPending',
  kyc_verified: 'earnings.notify.kycVerified',
  kyc_rejected: 'earnings.notify.kycRejected',
  kyc_resubmission: 'earnings.notify.kycResubmission',
};

function formatNumber(value: number, locale: string): string {
  return formatNumberValue(value, locale);
}

function formatLedgerDate(iso: string, locale: string): string {
  return formatDateTimeValue(iso, locale);
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

function Metric({
  label,
  value,
  color = colors.text,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      <AppText variant="heading" color={color}>
        {value}
      </AppText>
    </View>
  );
}

function CoinBalanceCard({ wallet }: { wallet: CoinWallet }) {
  const { t, locale } = useI18n();
  return (
    <View
      style={{
        backgroundColor: colors.primary,
        borderRadius: radius.xl,
        padding: spacing.xl,
        overflow: 'hidden',
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          end: -46,
          top: -46,
          width: 152,
          height: 152,
          borderRadius: radius.full,
          backgroundColor: 'rgba(184, 134, 11, 0.28)',
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="wallet" size={18} color={colors.coin} />
        <AppText variant="caption" color="rgba(255,255,255,0.72)">
          {t('wallet.coinTitle')}
        </AppText>
      </View>
      <AppText variant="display" color={colors.onPrimary} style={{ fontSize: 38, marginTop: spacing.md }}>
        {formatNumber(wallet.totalCoins, locale)}
      </AppText>
      <AppText variant="caption" color="rgba(255,255,255,0.72)" style={{ marginBottom: spacing.lg }}>
        {t('wallet.totalBalance')}
      </AppText>
      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)', marginBottom: spacing.md }} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Metric label={t('wallet.purchased')} value={formatNumber(wallet.purchasedCoins, locale)} color={colors.onPrimary} />
        <Metric label={t('wallet.bonus')} value={formatNumber(wallet.bonusCoins, locale)} color={colors.coin} />
        <Metric label={t('wallet.spent')} value={formatNumber(wallet.spentCoins, locale)} color={colors.onPrimary} />
      </View>
    </View>
  );
}

function PackageCard({
  pkg,
  configured,
  buying,
  fxRate,
  fxQuote,
  onBuy,
}: {
  pkg: CoinPackage;
  configured: boolean;
  buying: boolean;
  fxRate: FxRateInfo | null;
  fxQuote: string | null;
  onBuy: () => void;
}) {
  const { t, locale, currencyDisplay } = useI18n();
  const highlighted = pkg.highlighted;
  const titleColor = highlighted ? colors.onPrimary : colors.text;
  const secondaryColor = highlighted ? 'rgba(255,255,255,0.68)' : colors.textSecondary;
  const localPriceMinor =
    currencyDisplay !== 'usd' && fxRate && fxQuote && fxQuote !== 'USD'
      ? toLocalMinor(pkg.priceMinor, fxRate.rateMicros, fxQuote)
      : null;

  return (
    <View
      style={{
        flexBasis: highlighted ? '100%' : '47%',
        flexGrow: 1,
        backgroundColor: highlighted ? colors.primary : colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.sm,
        borderWidth: highlighted ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <AppText variant="heading" color={titleColor}>
          {PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name}
        </AppText>
        {highlighted ? (
          <View
            style={{
              backgroundColor: colors.coin,
              borderRadius: radius.full,
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
            }}
          >
            <AppText variant="small" color={colors.onPrimary}>
              {t('wallet.popular')}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <Ionicons name="ellipse" size={14} color={colors.coin} />
        <AppText variant="title" color={titleColor}>
          {formatNumber(pkg.totalCoins, locale)}
        </AppText>
        <AppText variant="caption" color={secondaryColor}>
          {t('wallet.coinUnit')}
        </AppText>
      </View>

      <AppText variant="small" color={secondaryColor}>
        {t('wallet.baseCoins', { count: formatNumber(pkg.baseCoins, locale) })}
        {pkg.bonusCoins > 0
          ? ` · ${t('wallet.plusBonus', { count: formatNumber(pkg.bonusCoins, locale) })}`
          : ` · ${t('wallet.noBonus')}`}
      </AppText>

      <View style={{ gap: 2 }}>
        <AppText variant="heading" color={titleColor}>
          {formatUsdMinor(pkg.priceMinor, locale)}
        </AppText>
        {localPriceMinor !== null && fxQuote ? (
          <AppText variant="small" color={secondaryColor}>
            {t('wallet.localApprox', {
              amount: formatMoney(localPriceMinor, fxQuote, locale),
            })}
          </AppText>
        ) : null}
      </View>

      <Button
        label={buying ? t('wallet.paymentStarting') : t('wallet.buy')}
        onPress={onBuy}
        disabled={!configured}
        loading={buying}
        style={highlighted ? { backgroundColor: colors.coin } : undefined}
      />
      {!configured ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="lock-closed" size={11} color={secondaryColor} />
          <AppText variant="small" color={secondaryColor}>
            {t('wallet.paymentPending')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function CoinTransactionRow({ entry, last }: { entry: CoinTransaction; last: boolean }) {
  const { t, locale } = useI18n();
  const positive = entry.delta > 0;
  const reversed = entry.status === 'reversed';
  const relation = entry.callChargeId
    ? t('wallet.relatedCall', { id: shortId(entry.callChargeId) })
    : entry.paymentId
      ? t('wallet.relatedPayment', { id: shortId(entry.paymentId) })
      : null;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        paddingVertical: spacing.md,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.sm,
          backgroundColor: colors.coinSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={ENTRY_ICONS[entry.entryType]} size={17} color={colors.coin} />
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" style={{ fontWeight: '600' }}>
          {t(ENTRY_KEYS[entry.entryType])}
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {formatLedgerDate(entry.createdAt, locale)} · {t(KIND_KEYS[entry.coinKind])}
        </AppText>
        {relation ? (
          <AppText variant="small" color={colors.muted}>
            {relation}
          </AppText>
        ) : null}
        <AppText variant="small" color={colors.muted}>
          {t('wallet.balanceAfter', { balance: formatNumber(entry.balanceAfter, locale) })}
        </AppText>
      </View>

      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <AppText variant="heading" color={reversed ? colors.muted : positive ? colors.success : colors.text}>
          {positive ? '+' : ''}
          {formatNumber(entry.delta, locale)}
        </AppText>
        <Badge
          label={t(reversed ? 'wallet.ledgerStatus.reversed' : 'wallet.ledgerStatus.completed')}
          tone={reversed ? 'warning' : 'neutral'}
        />
      </View>
    </View>
  );
}

function EarningsStatRow({
  label,
  value,
  color = colors.text,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      <AppText variant="caption" color={color} style={{ fontWeight: '600' }}>
        {value}
      </AppText>
    </View>
  );
}

function EarningsSection({
  overview,
  fxRate,
  fxQuote,
  recentWithdrawals,
  onOpenWithdraw,
  onOpenMethods,
  onOpenKyc,
  onOpenHistory,
  onOpenWithdrawals,
}: {
  overview: EarningsOverview;
  fxRate: FxRateInfo | null;
  fxQuote: string | null;
  recentWithdrawals: Withdrawal[];
  onOpenWithdraw: () => void;
  onOpenMethods: () => void;
  onOpenKyc: () => void;
  onOpenHistory: () => void;
  onOpenWithdrawals: () => void;
}) {
  const { t, locale, currencyDisplay } = useI18n();
  const kycVerified = overview.kycStatus === 'verified';
  const providerConfigured = overview.withdrawal.payoutProviderConfigured;
  const totalMinutes = Math.round(overview.calls.totalBilledSeconds / 60);
  const avgMinutes = Math.round(overview.calls.avgBilledSeconds / 60);
  const localMinor =
    fxRate && fxQuote ? toLocalMinor(overview.wallet.availableMinor, fxRate.rateMicros, fxQuote ?? 'USD') : null;

  return (
    <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="title">{t('earnings.title')}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('earnings.subtitle')}
          </AppText>
        </View>
        <Badge label="USD" tone="success" />
      </View>

      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: 2 }}>
          <AppText variant="small" color={colors.muted}>
            {t('earnings.withdrawable')}
          </AppText>
          <AppText variant="display" color={colors.success}>
            {formatUsd(overview.wallet.availableMinor, locale)}
          </AppText>
          {currencyDisplay !== 'usd' && fxQuote && fxQuote !== 'USD' ? (
            localMinor !== null && fxRate ? (
              <View style={{ gap: 2 }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('earnings.fx.approx', {
                    amount: formatMoney(localMinor, fxQuote, locale),
                  })}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t('earnings.fx.source', {
                    source: fxRate.source,
                    date: formatDate(fxRate.fetchedAt, locale),
                  })}
                </AppText>
              </View>
            ) : (
              <AppText variant="small" color={colors.muted}>
                {t('earnings.fx.unavailable')}
              </AppText>
            )
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Metric
            label={t('earnings.totalEarnings')}
            value={formatUsd(overview.totals.netMinor, locale)}
          />
          <Metric
            label={t('earnings.pending')}
            value={formatUsd(overview.wallet.pendingMinor, locale)}
            color={colors.warning}
          />
          <Metric
            label={t('earnings.inTransaction')}
            value={formatUsd(overview.wallet.inTransactionMinor, locale)}
            color={colors.accent}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Metric
            label={t('earnings.withdrawn')}
            value={formatUsd(overview.wallet.withdrawnMinor, locale)}
            color={colors.textSecondary}
          />
          <Metric
            label={t('earnings.commission')}
            value={formatUsd(overview.totals.commissionMinor, locale)}
            color={colors.textSecondary}
          />
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <View style={{ flexDirection: 'row' }}>
          <EarningsStatRow
            label={t('earnings.paidCalls')}
            value={formatNumber(overview.calls.chargedCalls, locale)}
          />
          <EarningsStatRow
            label={t('earnings.totalMinutes')}
            value={t('earnings.minutesShort', { minutes: totalMinutes })}
          />
          <EarningsStatRow
            label={t('earnings.avgDuration')}
            value={t('earnings.minutesShort', { minutes: avgMinutes })}
          />
        </View>

        <View
          style={{
            flexDirection: 'row',
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            paddingVertical: spacing.md,
          }}
        >
          <EarningsStatRow
            label={t('earnings.stat.today')}
            value={formatUsd(overview.stats.todayMinor, locale)}
          />
          <EarningsStatRow
            label={t('earnings.stat.week')}
            value={formatUsd(overview.stats.weekMinor, locale)}
          />
          <EarningsStatRow
            label={t('earnings.stat.month')}
            value={formatUsd(overview.stats.monthMinor, locale)}
          />
        </View>

        {!kycVerified ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              backgroundColor: colors.warningSoft,
              borderRadius: radius.md,
              padding: spacing.md,
            }}
          >
            <Ionicons name="shield-outline" size={16} color={colors.warning} />
            <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
              {t('earnings.withdrawScreen.kycBody')}
            </AppText>
            <Pressable accessibilityRole="button" onPress={onOpenKyc} hitSlop={8}>
              <AppText variant="small" color={colors.warning} style={{ fontWeight: '600' }}>
                {t('earnings.actions.kyc')}
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {!providerConfigured ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: spacing.md,
            }}
          >
            <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} style={{ marginTop: 1 }} />
            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('earnings.withdrawScreen.providerBody')}
            </AppText>
          </View>
        ) : null}

        <Button
          label={t('earnings.actions.withdraw')}
          onPress={onOpenWithdraw}
          disabled={!kycVerified || !providerConfigured || overview.wallet.availableMinor <= 0}
        />

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={t('earnings.actions.methods')}
            variant="secondary"
            onPress={onOpenMethods}
            style={{ flex: 1, height: 42, paddingHorizontal: spacing.sm }}
          />
          <Button
            label={t('earnings.actions.history')}
            variant="secondary"
            onPress={onOpenHistory}
            style={{ flex: 1, height: 42, paddingHorizontal: spacing.sm }}
          />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="heading">{t('earnings.withdrawals.title')}</AppText>
        <Pressable accessibilityRole="button" onPress={onOpenWithdrawals} hitSlop={8}>
          <AppText variant="caption" color={colors.accent}>
            {t('common.continue')}
          </AppText>
        </Pressable>
      </View>

      <Card style={{ paddingVertical: spacing.xs }}>
        {recentWithdrawals.length > 0 ? (
          recentWithdrawals.map((withdrawal, index) => (
            <Pressable
              key={withdrawal.id}
              accessibilityRole="button"
              onPress={onOpenWithdrawals}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.md,
                borderBottomWidth: index === recentWithdrawals.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '600' }}>
                  {formatUsd(withdrawal.amountMinor, locale)}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  #{shortId(withdrawal.id)} · {formatDate(withdrawal.requestedAt, locale)}
                </AppText>
              </View>
              <WithdrawalStatusBadge status={withdrawal.status} />
            </Pressable>
          ))
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md }}>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {t('earnings.withdrawals.emptyBody')}
            </AppText>
          </View>
        )}
      </Card>
    </View>
  );
}

function NotificationsCard({
  notifications,
  unread,
  markingRead,
  onMarkRead,
}: {
  notifications: FinanceNotification[];
  unread: number;
  markingRead: boolean;
  onMarkRead: () => void;
}) {
  const { t, locale } = useI18n();
  return (
    <Card style={{ marginTop: spacing.xl, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="notifications-outline" size={17} color={colors.textSecondary} />
          <AppText variant="heading">{t('earnings.notifications.title')}</AppText>
          {unread > 0 ? (
            <Badge label={t('earnings.notifications.unread', { count: unread })} tone="accent" />
          ) : null}
        </View>
        {unread > 0 ? (
          <Pressable accessibilityRole="button" onPress={onMarkRead} disabled={markingRead} hitSlop={8}>
            <AppText variant="small" color={colors.accent}>
              {t('earnings.notifications.markRead')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {notifications.map((notification, index) => (
        <View
          key={notification.id}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
            paddingVertical: spacing.sm,
            borderTopWidth: index === 0 ? 1 : 0,
            borderBottomWidth: 1,
            borderColor: colors.border,
          }}
        >
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              marginTop: 6,
              backgroundColor: notification.readAt ? colors.borderStrong : colors.accent,
            }}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="caption">
              {NOTIFY_KEYS[notification.kind]
                ? t(NOTIFY_KEYS[notification.kind])
                : notification.kind}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {formatLedgerDate(notification.createdAt, locale)}
            </AppText>
          </View>
        </View>
      ))}
    </Card>
  );
}

function EarningsRow({
  entry,
  last,
  onPress,
}: {
  entry: EarningsTransaction;
  last: boolean;
  onPress: () => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const rate = entry.commissionRateBps;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        paddingVertical: spacing.md,
        gap: 4,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '600' }}>
            {t('wallet.entry.callEarning')}
          </AppText>
          <AppText variant="small" color={colors.textSecondary}>
            {formatLedgerDate(entry.createdAt, locale)}
            {entry.callChargeId ? ` · ${t('wallet.relatedCall', { id: shortId(entry.callChargeId) })}` : ''}
          </AppText>
        </View>
        <EarningsStatusBadge status={entry.status} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <View style={{ gap: 2, flex: 1 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('wallet.netCoins', { coins: formatNumber(entry.netCoins, locale) })}
            {` · ${t('wallet.grossCoins', { coins: formatNumber(entry.grossCoins, locale) })}`}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {rate !== null
              ? `${t('wallet.commissionCoins', { coins: formatNumber(entry.commissionCoins, locale) })} · ${(rate / 100).toFixed(2)}%`
              : t('wallet.commissionPending')}
            {entry.usdPerCoinMicros === null ? ` · ${t('wallet.fxPending')}` : ''}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <AppText
            variant="body"
            style={{ fontWeight: '600' }}
            color={entry.netMinor !== null ? colors.text : colors.muted}
          >
            {entry.netMinor !== null ? formatUsd(entry.netMinor, locale) : '—'}
          </AppText>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.muted} />
        </View>
      </View>
    </Pressable>
  );
}

export default function WalletScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [packages, setPackages] = useState<CoinPackage[]>([]);
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [coinTransactions, setCoinTransactions] = useState<CoinTransaction[]>([]);
  const [overview, setOverview] = useState<EarningsOverview | null>(null);
  const [earningsTransactions, setEarningsTransactions] = useState<EarningsTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [notifications, setNotifications] = useState<FinanceNotification[]>([]);
  const [fx, setFx] = useState<{ quote: string; info: FxRateInfo } | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<{
    tone: NoticeTone;
    message: TranslationKey;
  } | null>(null);

  const requestRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (!user) return;
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      try {
        const [
          nextPackages,
          nextWallet,
          nextCoinTx,
          nextOverview,
          nextEarningsTx,
          nextWithdrawals,
          nextNotifications,
          nextConfig,
        ] = await Promise.all([
          fetchCoinPackages(),
          fetchCoinWallet(),
          fetchCoinTransactions(),
          fetchEarningsOverview(),
          fetchEarningsTransactions(5),
          fetchWithdrawals(3),
          fetchFinanceNotifications(10),
          fetchPaymentConfig().catch(() => null),
        ]);
        if (requestId !== requestRef.current) return;
        setPackages(nextPackages);
        setWallet(nextWallet);
        setCoinTransactions(nextCoinTx);
        setOverview(nextOverview);
        setEarningsTransactions(nextEarningsTx);
        setWithdrawals(nextWithdrawals);
        setNotifications(nextNotifications);
        setPaymentConfig(nextConfig);
        hasLoadedRef.current = true;
      } catch (err) {
        if (requestId !== requestRef.current) return;
        setError(err instanceof DataError ? err.messageKey : 'wallet.loadError');
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [user]
  );

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        requestRef.current += 1;
        setPackages([]);
        setWallet(null);
        setCoinTransactions([]);
        setOverview(null);
        setEarningsTransactions([]);
        setWithdrawals([]);
        setNotifications([]);
        setFx(null);
        setPaymentConfig(null);
        setPurchaseNotice(null);
        hasLoadedRef.current = false;
        setLoading(false);
        setRefreshing(false);
        setError(null);
        return;
      }
      void loadRef.current(hasLoadedRef.current ? 'refresh' : 'initial');
    }, [authLoading, user])
  );

  const fxQuote = overview ? localCurrencyForCountry(overview.countryCode) : null;

  useEffect(() => {
    if (!fxQuote || fxQuote === 'USD') return;
    let active = true;
    fetchExchangeRate(fxQuote)
      .then((info) => {
        if (active && info) setFx({ quote: fxQuote, info });
      })
      .catch(() => {
        // kur yoksa gösterilmez; tahmini değer üretilmez
      });
    return () => {
      active = false;
    };
  }, [fxQuote]);

  const fxRate = fx && fxQuote === fx.quote ? fx.info : null;

  const handleBuy = useCallback(
    async (pkg: CoinPackage) => {
      if (!paymentConfig?.configured) {
        setPurchaseNotice({ tone: 'info', message: 'wallet.paymentUnavailableTitle' });
        return;
      }
      setPurchaseNotice(null);
      setBuyingId(pkg.id);
      try {
        await startCoinPurchase(pkg.id);
        setPurchaseNotice({ tone: 'info', message: 'wallet.paymentStartedBody' });
      } catch {
        setPurchaseNotice({ tone: 'error', message: 'wallet.paymentFailed' });
      } finally {
        setBuyingId(null);
      }
    },
    [paymentConfig]
  );

  async function handleMarkRead() {
    if (markingRead) return;
    setMarkingRead(true);
    try {
      await markFinanceNotificationsRead();
      const [nextNotifications, nextOverview] = await Promise.all([
        fetchFinanceNotifications(10),
        fetchEarningsOverview(),
      ]);
      setNotifications(nextNotifications);
      setOverview(nextOverview);
    } catch {
      // okuma işareti başarısız olursa liste olduğu gibi kalır
    } finally {
      setMarkingRead(false);
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <PageHeader title={t('wallet.title')} subtitle={t('wallet.subtitle')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet-outline" size={30} color={colors.coin} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('wallet.signInTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
            {t('wallet.signInBody')}
          </AppText>
          <Button label={t('wallet.signIn')} onPress={() => router.push('/login')} style={{ marginTop: spacing.sm }} />
        </View>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </Screen>
    );
  }

  const configured = paymentConfig?.configured === true;

  return (
    <Screen scroll>
      <PageHeader
        title={t('wallet.title')}
        subtitle={t('wallet.subtitle')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            disabled={refreshing}
            onPress={() => void loadRef.current('refresh')}
            style={({ pressed }) => [
              {
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed || refreshing ? { opacity: 0.6 } : null,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={19} color={colors.textSecondary} />
            )}
          </Pressable>
        }
      />

      {error ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void loadRef.current('initial')} />
        </View>
      ) : null}

      {wallet ? <CoinBalanceCard wallet={wallet} /> : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing.sm,
          backgroundColor: colors.coinSoft,
          borderRadius: radius.md,
          padding: spacing.md,
          marginTop: spacing.md,
        }}
      >
        <Ionicons name="information-circle" size={17} color={colors.coin} style={{ marginTop: 1 }} />
        <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
          {t('wallet.bonusNote')}
        </AppText>
      </View>

      {overview ? (
        <EarningsSection
          overview={overview}
          fxRate={fxRate}
          fxQuote={fxQuote}
          recentWithdrawals={withdrawals}
          onOpenWithdraw={() => router.push('/earnings/withdraw')}
          onOpenMethods={() => router.push('/earnings/methods')}
          onOpenKyc={() => router.push('/earnings/kyc')}
          onOpenHistory={() => router.push('/earnings/history')}
          onOpenWithdrawals={() => router.push('/earnings/withdrawals')}
        />
      ) : null}

      {notifications.length > 0 ? (
        <NotificationsCard
          notifications={notifications}
          unread={overview?.unreadNotifications ?? 0}
          markingRead={markingRead}
          onMarkRead={() => void handleMarkRead()}
        />
      ) : null}

      {overview ? (
        <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="title">{t('wallet.earningsHistoryTitle')}</AppText>
            <Pressable accessibilityRole="button" onPress={() => router.push('/earnings/history')} hitSlop={8}>
              <AppText variant="caption" color={colors.accent}>
                {t('common.continue')}
              </AppText>
            </Pressable>
          </View>

          {overview.totals.pendingConfigurationEntries > 0 ? (
            <Notice tone="info" message={`${t('wallet.earningsHoldTitle')} ${t('wallet.earningsHoldBody')}`} />
          ) : null}

          <Card style={{ paddingVertical: spacing.sm }}>
            {earningsTransactions.length > 0 ? (
              earningsTransactions.map((entry, index) => (
                <EarningsRow
                  key={entry.id}
                  entry={entry}
                  last={index === earningsTransactions.length - 1}
                  onPress={() => router.push(`/earnings/earning/${entry.id}`)}
                />
              ))
            ) : (
              <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
                <AppText variant="heading">{t('wallet.earningsEmptyTitle')}</AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {t('wallet.earningsEmptyBody')}
                </AppText>
              </View>
            )}
          </Card>
        </View>
      ) : null}

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <AppText variant="title">{t('wallet.packagesTitle')}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('wallet.packagesSubtitle')}
        </AppText>
        {fxRate && fxQuote && fxQuote !== 'USD' ? (
          <AppText variant="small" color={colors.muted}>
            {t('wallet.displayedPriceNote', { currency: 'USD' })}
          </AppText>
        ) : null}
      </View>

      {!configured ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="info" message={`${t('wallet.paymentUnavailableTitle')} ${t('wallet.paymentUnavailableBody')}`} />
        </View>
      ) : null}

      {purchaseNotice ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone={purchaseNotice.tone} message={t(purchaseNotice.message)} />
        </View>
      ) : null}

      {packages.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md }}>
          {packages.map((pkg) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              configured={configured}
              buying={buyingId === pkg.id}
              fxRate={fxRate}
              fxQuote={fxQuote}
              onBuy={() => void handleBuy(pkg)}
            />
          ))}
        </View>
      ) : (
        <Card style={{ marginTop: spacing.md }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('wallet.noPackages')}
          </AppText>
        </Card>
      )}

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <AppText variant="title">{t('wallet.historyTitle')}</AppText>
      </View>
      <Card style={{ marginTop: spacing.md, paddingVertical: spacing.sm }}>
        {coinTransactions.length > 0 ? (
          coinTransactions.map((entry, index) => (
            <CoinTransactionRow
              key={entry.id}
              entry={entry}
              last={index === coinTransactions.length - 1}
            />
          ))
        ) : (
          <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
            <AppText variant="heading">{t('wallet.historyEmptyTitle')}</AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {t('wallet.historyEmptyBody')}
            </AppText>
          </View>
        )}
      </Card>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
