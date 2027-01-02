import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinTransaction, CoinWallet } from '@/features/coins/types';
import { formatDate, formatUsd } from '@/features/earnings/format';
import { KycStatusBadge } from '@/features/earnings/ui';
import type {
  EarningsOverview,
  EarningsTransaction,
  FinanceNotification,
  Withdrawal,
} from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import { FINANCE_NOTIFY_KEYS, type WalletTab } from '../ui';
import { shareEarningsStatementPdf } from '../walletPdf';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';
import { CoinEntryRow, EarningRow, WithdrawalRow } from './WalletRows';
import { WalletExportButton, WalletMetric, WalletPill, WalletSectionHeader } from './WalletUi';

function BuyCoinsButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        height: 46,
        borderRadius: radius.full,
        backgroundColor: SIGO_BRAND.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons name="disc" size={18} color={SIGO_BRAND.white} />
      <AppText variant="heading" color={SIGO_BRAND.white} style={{ fontSize: 15 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function SectionCard({ children }: { children: ReactNode }) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View
      style={{
        backgroundColor: v.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: v.border,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xs,
      }}
    >
      {children}
    </View>
  );
}

function EmptyLine({ text }: { text: string }) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <AppText
      variant="caption"
      color={v.muted}
      style={{ textAlign: 'center', paddingVertical: spacing.lg }}
    >
      {text}
    </AppText>
  );
}

function PolicyLine({
  icon,
  text,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  text: string;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <Ionicons name={icon} size={13} color={v.muted} style={{ marginTop: 1 }} />
      <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}

export function WalletOverviewTab({
  wallet,
  overview,
  coinTransactions,
  earningsTransactions,
  withdrawals,
  notifications,
  markingRead,
  onMarkRead,
  onOpenTab,
  onKyc,
  onManageBank,
  hasPayoutMethod,
  onCoinPress,
  onEarningPress,
  onWithdrawalPress,
  onOpenDocumentNotification,
}: {
  wallet: CoinWallet;
  overview: EarningsOverview;
  coinTransactions: CoinTransaction[];
  earningsTransactions: EarningsTransaction[];
  withdrawals: Withdrawal[];
  notifications: FinanceNotification[];
  markingRead: boolean;
  onMarkRead: () => void;
  onOpenTab: (tab: WalletTab) => void;
  onKyc: () => void;
  onManageBank: () => void;
  hasPayoutMethod: boolean;
  onCoinPress: (entry: CoinTransaction) => void;
  onEarningPress: (entry: EarningsTransaction) => void;
  onWithdrawalPress: (withdrawal: Withdrawal) => void;
  /** Cüzdana belge eklendi bildirimi: ilgili belgeyi açmak üzere cüzdan ekranına iletilir. */
  onOpenDocumentNotification: (notification: FinanceNotification) => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const earningsDashboardOn = useFeature('earnings.dashboard');
  const router = useRouter();
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  const packagesTabOn = useFeature('wallet.tab_packages');
  const withdrawTabOn = useFeature('wallet.tab_withdraw');
  const earnedTabOn = useFeature('wallet.tab_earned');
  const historyTabOn = useFeature('wallet.tab_history');
  const guideOn = useFeature('guide.screen');
  const recentCoin = coinTransactions.slice(0, 3);
  const recentEarnings = earningsTransactions.slice(0, 3);
  const recentWithdrawals = withdrawals.slice(0, 2);
  const [exportingEarnings, setExportingEarnings] = useState(false);
  const [earningsExportError, setEarningsExportError] = useState(false);

  async function handleExportRecentEarnings() {
    if (exportingEarnings || earningsTransactions.length === 0) return;
    setExportingEarnings(true);
    setEarningsExportError(false);
    try {
      await shareEarningsStatementPdf({
        t,
        locale,
        isRTL,
        title: t('wallet.overview.recentEarnings'),
        filenamePrefix: 'sigo-recent-earnings',
        transactions: earningsTransactions,
        dialogTitle: t('wallet.pdf.shareTitle'),
      });
    } catch {
      setEarningsExportError(true);
    } finally {
      setExportingEarnings(false);
    }
  }

  const holdHours = overview.withdrawal.holdHours;
  const withdrawSteps = [
    t('wallet.howto.step1'),
    holdHours === null
      ? t('wallet.howto.step2Unset')
      : holdHours > 0
        ? t('wallet.howto.step2Hold', { hours: holdHours })
        : t('wallet.howto.step2Immediate'),
    t('wallet.howto.step3'),
    t('wallet.howto.step4'),
    t('earnings.withdrawScreen.payoutCycle', {
      date: formatDate(`${overview.withdrawal.nextPayoutDate}T12:00:00Z`, locale),
    }),
  ];
  const kycVerified = overview.kycStatus === 'verified';
  const primaryAction = !kycVerified
    ? onKyc
    : !hasPayoutMethod
      ? onManageBank
      : () => onOpenTab('withdraw');
  const primaryLabel = !kycVerified
    ? t('wallet.howto.kycAction')
    : !hasPayoutMethod
      ? t('wallet.howto.bankAction')
      : t('wallet.howto.withdrawAction');

  return (
    <View style={{ gap: spacing.lg }}>
      <View
        style={{
          backgroundColor: v.soft,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: SIGO_BRAND.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet" size={17} color={SIGO_BRAND.white} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={v.inkSecondary}>
              {t('wallet.coinTitle')}
            </AppText>
            <AppText variant="heading" color={v.ink}>
              {t('wallet.totalBalance')}
            </AppText>
          </View>
          <WalletPill label={t('wallet.coinUnit')} />
        </View>

        <AppText variant="display" color={v.ink} style={{ fontSize: 36 }}>
          {formatNumberValue(wallet.totalCoins, locale)}
        </AppText>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <WalletMetric
            label={t('wallet.purchased')}
            value={formatNumberValue(wallet.purchasedCoins, locale)}
          />
          <WalletMetric
            label={t('wallet.bonus')}
            value={formatNumberValue(wallet.bonusCoins, locale)}
            color={SIGO_BRAND.primary}
          />
          <WalletMetric
            label={t('wallet.spent')}
            value={formatNumberValue(wallet.spentCoins, locale)}
            color={v.inkSecondary}
          />
        </View>

        {packagesTabOn ? (
          <BuyCoinsButton label={t('wallet.buyCoins')} onPress={() => onOpenTab('packages')} />
        ) : null}

        <View style={{ height: 1, backgroundColor: v.border }} />

        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="document-text-outline" size={13} color={v.inkSecondary} />
            <AppText variant="caption" color={v.ink} style={{ fontWeight: '600' }}>
              {t('wallet.policy.title')}
            </AppText>
          </View>
          <PolicyLine icon="shield-checkmark-outline" text={t('wallet.policy.kycLine')} />
          <PolicyLine icon="swap-horizontal-outline" text={t('wallet.policy.earningsLine')} />
          <PolicyLine icon="card-outline" text={t('wallet.coinPolicyShort')} />
          <PolicyLine icon="information-circle-outline" text={t('wallet.bonusNote')} />
        </View>
      </View>

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <Pressable
          accessibilityRole="button"
          disabled={!earningsDashboardOn}
          onPress={() => {
            if (earningsDashboardOn) router.push('/earnings/dashboard');
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="heading" color={v.ink}>
              {t('wallet.earningsTitle')}
            </AppText>
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.earningsSubtitle')}
            </AppText>
          </View>
          <WalletPill label="USD" tone="success" />
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={16}
            color={v.muted}
          />
        </Pressable>

        <View style={{ gap: 1 }}>
          <AppText variant="small" color={v.inkSecondary}>
            {t('earnings.withdrawable')}
          </AppText>
          <AppText variant="display" color={SIGO_BRAND.primary}>
            {formatUsd(overview.wallet.availableMinor, locale)}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <WalletMetric
            label={t('earnings.totalEarnings')}
            value={formatUsd(overview.totals.netMinor, locale)}
          />
          <WalletMetric
            label={t('earnings.pending')}
            value={formatUsd(overview.wallet.pendingMinor, locale)}
            color={v.warning}
          />
          <WalletMetric
            label={t('earnings.inTransaction')}
            value={formatUsd(overview.wallet.inTransactionMinor, locale)}
            color={SIGO_BRAND.primary}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <WalletMetric
            label={t('earnings.withdrawn')}
            value={formatUsd(overview.wallet.withdrawnMinor, locale)}
            color={v.inkSecondary}
          />
          <WalletMetric
            label={t('earnings.commission')}
            value={formatUsd(overview.totals.commissionMinor, locale)}
            color={v.inkSecondary}
          />
          <View style={{ flex: 1 }} />
        </View>

        {withdrawTabOn || earnedTabOn ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {withdrawTabOn ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenTab('withdraw')}
            style={({ pressed }) => ({
              flex: 1,
              height: 42,
              borderRadius: radius.md,
              backgroundColor: SIGO_BRAND.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <AppText variant="caption" color={SIGO_BRAND.white} style={{ fontWeight: '700' }}>
              {t('earnings.actions.withdraw')}
            </AppText>
          </Pressable>
          ) : null}
          {earnedTabOn ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenTab('earned')}
            style={({ pressed }) => ({
              flex: 1,
              height: 42,
              borderRadius: radius.md,
              backgroundColor: v.soft,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
              {t('wallet.tab.earned')}
            </AppText>
          </Pressable>
          ) : null}
        </View>
        ) : null}
      </View>

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: v.goldSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="reader-outline" size={17} color={SIGO_BRAND.primary} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="heading" color={v.ink}>
              {t('wallet.howto.title')}
            </AppText>
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.howto.subtitle')}
            </AppText>
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          {withdrawSteps.map((step, index) => (
            <View
              key={step}
              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: v.soft,
                  borderWidth: 1,
                  borderColor: v.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText
                  variant="small"
                  color={SIGO_BRAND.primary}
                  style={{ fontWeight: '700', fontSize: 11 }}
                >
                  {index + 1}
                </AppText>
              </View>
              <AppText variant="small" color={v.ink} style={{ flex: 1 }}>
                {step}
              </AppText>
            </View>
          ))}
        </View>

        <View
          style={{
            backgroundColor: v.soft,
            borderRadius: radius.md,
            padding: spacing.md,
            gap: spacing.sm,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="shield-checkmark" size={15} color={SIGO_BRAND.primary} />
            <AppText variant="caption" color={v.ink} style={{ flex: 1, fontWeight: '600' }}>
              {t('wallet.policy.kycTitle')}
            </AppText>
            <KycStatusBadge status={overview.kycStatus} />
          </View>
          <AppText variant="small" color={v.inkSecondary}>
            {t('wallet.policy.kycBody')}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="wallet-outline" size={14} color={v.inkSecondary} />
          <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
            {t('wallet.howto.minNote', {
              amount: formatUsd(overview.withdrawal.minMinor, locale),
            })}
          </AppText>
        </View>

        {withdrawTabOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={primaryAction}
          style={({ pressed }) => ({
            height: 44,
            borderRadius: radius.md,
            backgroundColor: SIGO_BRAND.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <AppText variant="caption" color={SIGO_BRAND.white} style={{ fontWeight: '700' }}>
            {primaryLabel}
          </AppText>
        </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <Ionicons name="document-text-outline" size={13} color={v.muted} />
          <Pressable accessibilityRole="link" onPress={() => router.push('/legal/terms')}>
            <AppText variant="small" color={SIGO_BRAND.primary}>
              {t('wallet.policy.terms')}
            </AppText>
          </Pressable>
          <AppText variant="small" color={v.muted}>
            ·
          </AppText>
          <Pressable accessibilityRole="link" onPress={() => router.push('/legal/privacy')}>
            <AppText variant="small" color={SIGO_BRAND.primary}>
              {t('wallet.policy.privacy')}
            </AppText>
          </Pressable>
          <AppText variant="small" color={v.muted}>
            ·
          </AppText>
          <Pressable accessibilityRole="link" onPress={() => router.push('/legal/virtual-coins')}>
            <AppText variant="small" color={SIGO_BRAND.primary}>
              {t('legal.virtualCoinsTitle')}
            </AppText>
          </Pressable>
          <AppText variant="small" color={v.muted}>
            ·
          </AppText>
          <Pressable accessibilityRole="link" onPress={() => router.push('/legal/earnings-payout')}>
            <AppText variant="small" color={SIGO_BRAND.primary}>
              {t('legal.earningsPayoutTitle')}
            </AppText>
          </Pressable>
          {guideOn ? (
            <>
              <AppText variant="small" color={v.muted}>
                ·
              </AppText>
              <Pressable accessibilityRole="link" onPress={() => router.push('/guide')}>
                <AppText variant="small" color={SIGO_BRAND.primary}>
                  {t('guide.title')}
                </AppText>
              </Pressable>
            </>
          ) : null}
        </View>
      </View>

      <View>
        <WalletSectionHeader
          title={t('wallet.overview.recentCoin')}
          actionLabel={historyTabOn ? t('wallet.overview.viewAll') : undefined}
          onAction={historyTabOn ? () => onOpenTab('history') : undefined}
        />
        <SectionCard>
          {recentCoin.length > 0 ? (
            recentCoin.map((entry, index) => (
              <CoinEntryRow
                key={entry.id}
                entry={entry}
                last={index === recentCoin.length - 1}
                onPress={() => onCoinPress(entry)}
              />
            ))
          ) : (
            <EmptyLine text={t('wallet.overview.noCoin')} />
          )}
        </SectionCard>
      </View>

      <View>
        <WalletSectionHeader
          title={t('wallet.overview.recentEarnings')}
          trailing={
            earningsTransactions.length > 0 ? (
              <WalletExportButton
                label={t('wallet.pdf.button')}
                busy={exportingEarnings}
                onPress={() => void handleExportRecentEarnings()}
              />
            ) : undefined
          }
          actionLabel={earnedTabOn ? t('wallet.overview.viewAll') : undefined}
          onAction={earnedTabOn ? () => onOpenTab('earned') : undefined}
        />
        {earningsExportError ? (
          <View style={{ marginBottom: spacing.sm }}>
            <Notice tone="error" message={t('wallet.pdf.failed')} />
          </View>
        ) : null}
        <SectionCard>
          {recentEarnings.length > 0 ? (
            recentEarnings.map((entry, index) => (
              <EarningRow
                key={entry.id}
                entry={entry}
                last={index === recentEarnings.length - 1}
                onPress={() => onEarningPress(entry)}
              />
            ))
          ) : (
            <EmptyLine text={t('wallet.overview.noEarnings')} />
          )}
        </SectionCard>
      </View>

      <View>
        <WalletSectionHeader
          title={t('wallet.overview.recentWithdrawals')}
          actionLabel={withdrawTabOn ? t('wallet.overview.viewAll') : undefined}
          onAction={withdrawTabOn ? () => onOpenTab('withdraw') : undefined}
        />
        <SectionCard>
          {recentWithdrawals.length > 0 ? (
            recentWithdrawals.map((withdrawal, index) => (
              <WithdrawalRow
                key={withdrawal.id}
                withdrawal={withdrawal}
                last={index === recentWithdrawals.length - 1}
                onPress={() => onWithdrawalPress(withdrawal)}
              />
            ))
          ) : (
            <EmptyLine text={t('wallet.overview.noWithdrawals')} />
          )}
        </SectionCard>
      </View>

      {notifications.length > 0 ? (
        <View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              marginBottom: spacing.sm,
            }}
          >
            <Ionicons name="notifications-outline" size={16} color={v.inkSecondary} />
            <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
              {t('earnings.notifications.title')}
            </AppText>
            {overview.unreadNotifications > 0 ? (
              <WalletPill
                label={t('earnings.notifications.unread', { count: overview.unreadNotifications })}
              />
            ) : null}
            {overview.unreadNotifications > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={onMarkRead}
                disabled={markingRead}
                hitSlop={8}
              >
                <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
                  {t('earnings.notifications.markRead')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
          <SectionCard>
            {notifications.slice(0, 3).map((notification, index) => {
              const openable = notification.kind === 'wallet_document';
              const documentTitle =
                openable &&
                notification.payload &&
                typeof notification.payload.title === 'string' &&
                notification.payload.title.trim()
                  ? notification.payload.title.trim()
                  : null;
              const rowStyle = {
                flexDirection: 'row' as const,
                alignItems: 'flex-start' as const,
                gap: spacing.sm,
                paddingVertical: spacing.sm,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: v.border,
              };
              const rowBody = (
                <>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      marginTop: 6,
                      backgroundColor: notification.readAt ? v.border : SIGO_BRAND.primary,
                    }}
                  />
                  <View style={{ flex: 1, gap: 1 }}>
                    <AppText variant="caption" color={v.ink}>
                      {FINANCE_NOTIFY_KEYS[notification.kind]
                        ? t(FINANCE_NOTIFY_KEYS[notification.kind])
                        : notification.kind}
                    </AppText>
                    {documentTitle ? (
                      <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
                        {documentTitle}
                      </AppText>
                    ) : null}
                    <AppText variant="small" color={v.muted}>
                      {formatDateTimeValue(notification.createdAt, locale)}
                    </AppText>
                  </View>
                  {openable ? (
                    <Ionicons
                      name={isRTL ? 'chevron-back' : 'chevron-forward'}
                      size={14}
                      color={v.muted}
                      style={{ marginTop: 2 }}
                    />
                  ) : null}
                </>
              );
              return openable ? (
                <Pressable
                  key={notification.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('wallet.documents.openNotification')}
                  onPress={() => onOpenDocumentNotification(notification)}
                  style={({ pressed }) => [rowStyle, pressed ? { opacity: 0.7 } : null]}
                >
                  {rowBody}
                </Pressable>
              ) : (
                <View key={notification.id} style={rowStyle}>
                  {rowBody}
                </View>
              );
            })}
          </SectionCard>
        </View>
      ) : null}
    </View>
  );
}
