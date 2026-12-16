import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { formatDate, formatUsd, maskIban } from '@/features/earnings/format';
import type { EarningsOverview, PayoutMethod, Withdrawal } from '@/features/earnings/types';
import { KycStatusBadge } from '@/features/earnings/ui';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';
import { WalletSectionHeader } from './WalletUi';
import { WithdrawalRow } from './WalletRows';

function BlockNotice({
  icon,
  text,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: v.soft,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={icon} size={15} color={v.warning} style={{ marginTop: 1 }} />
      <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
        {text}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function WithdrawTab({
  overview,
  withdrawals,
  payoutMethods,
  onNewRequest,
  onManageBank,
  onKyc,
  onAllWithdrawals,
  onWithdrawalPress,
}: {
  overview: EarningsOverview;
  withdrawals: Withdrawal[];
  payoutMethods: PayoutMethod[];
  onNewRequest: () => void;
  onManageBank: () => void;
  onKyc: () => void;
  onAllWithdrawals: () => void;
  onWithdrawalPress: (withdrawal: Withdrawal) => void;
}) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const newRequestOn = useFeature('wallet.new_withdrawal');
  const manageBankOn = useFeature('wallet.manage_methods');
  const kycOn = useFeature('wallet.kyc');
  const allWithdrawalsOn = useFeature('wallet.withdrawals_all');
  const kycVerified = overview.kycStatus === 'verified';
  const providerConfigured = overview.withdrawal.payoutProviderConfigured;
  const minMinor = overview.withdrawal.minMinor;
  const belowMinimum = overview.wallet.availableMinor < minMinor;
  const hasBank = payoutMethods.length > 0;
  const blocked = !kycVerified || !providerConfigured || belowMinimum || !hasBank;
  const primaryMethod = payoutMethods[0] ?? null;
  const methodDescriptor = primaryMethod
    ? primaryMethod.iban
      ? maskIban(primaryMethod.iban)
      : `•••• ${primaryMethod.accountNumber?.slice(-4) ?? ''}`
    : null;
  const rules = [
    t('wallet.withdrawTab.ruleKyc'),
    t('wallet.withdrawTab.ruleBalance'),
    t('wallet.withdrawTab.ruleBank'),
    t('wallet.withdrawTab.ruleProcess'),
  ];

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
            <Ionicons name="cash" size={17} color={SIGO_BRAND.white} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color={v.inkSecondary}>
              {t('earnings.withdrawable')}
            </AppText>
            <AppText variant="display" color={SIGO_BRAND.primary} style={{ fontSize: 30 }}>
              {formatUsd(overview.wallet.availableMinor, locale)}
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color={v.inkSecondary}>
              {t('earnings.pending')}
            </AppText>
            <AppText variant="heading" color={v.ink} style={{ fontSize: 15 }}>
              {formatUsd(overview.wallet.pendingMinor, locale)}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color={v.inkSecondary}>
              {t('earnings.inTransaction')}
            </AppText>
            <AppText variant="heading" color={v.ink} style={{ fontSize: 15 }}>
              {formatUsd(overview.wallet.inTransactionMinor, locale)}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color={v.inkSecondary}>
              {t('earnings.withdrawn')}
            </AppText>
            <AppText variant="heading" color={v.ink} style={{ fontSize: 15 }}>
              {formatUsd(overview.wallet.withdrawnMinor, locale)}
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="information-circle-outline" size={13} color={v.inkSecondary} />
          <AppText variant="small" color={v.inkSecondary}>
            {t('earnings.withdrawScreen.min', { amount: formatUsd(minMinor, locale) })}
            {overview.withdrawal.maxMinor !== null
              ? ` · ${t('earnings.withdrawScreen.max', {
                  amount: formatUsd(overview.withdrawal.maxMinor, locale),
                })}`
              : ''}
          </AppText>
        </View>

        {overview.withdrawal.holdHours !== null ? (
          <AppText variant="small" color={v.muted}>
            {t('earnings.withdrawScreen.holdNote', { hours: overview.withdrawal.holdHours })}
          </AppText>
        ) : (
          <AppText variant="small" color={v.muted}>
            {t('earnings.withdrawScreen.holdUnset')}
          </AppText>
        )}

        <AppText variant="small" color={v.inkSecondary}>
          {t('earnings.withdrawScreen.payoutCycle', {
            day: String(overview.withdrawal.payoutBatchDay),
            date: formatDate(`${overview.withdrawal.nextPayoutDate}T12:00:00Z`, locale),
          })}
        </AppText>
        <AppText variant="small" color={v.muted}>
          {t('earnings.withdrawScreen.bankTiming')}
        </AppText>

        {newRequestOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: blocked }}
          onPress={blocked ? undefined : onNewRequest}
          style={({ pressed }) => ({
            height: 44,
            borderRadius: radius.md,
            backgroundColor: blocked ? v.softStrong : SIGO_BRAND.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed && !blocked ? 0.85 : 1,
          })}
        >
          <AppText
            variant="caption"
            color={blocked ? v.muted : SIGO_BRAND.white}
            style={{ fontWeight: '700' }}
          >
            {t('wallet.withdrawTab.newRequest')}
          </AppText>
        </Pressable>
        ) : null}
      </View>

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('earnings.kyc.title')}
          </AppText>
          <KycStatusBadge status={overview.kycStatus} />
          {kycOn ? (
            <Pressable accessibilityRole="button" onPress={onKyc} hitSlop={8}>
              <Ionicons name="chevron-forward" size={16} color={v.muted} />
            </Pressable>
          ) : null}
        </View>

        {!kycVerified ? (
          <BlockNotice
            icon="shield-outline"
            text={t('wallet.withdrawTab.kycRequired')}
            actionLabel={kycOn ? t('earnings.actions.kyc') : undefined}
            onAction={kycOn ? onKyc : undefined}
          />
        ) : null}

        {!providerConfigured ? (
          <BlockNotice icon="information-circle-outline" text={t('wallet.withdrawTab.providerMissing')} />
        ) : null}

        {belowMinimum ? (
          <BlockNotice
            icon="wallet-outline"
            text={`${t('wallet.withdrawTab.belowMinimum')} ${t('earnings.withdrawScreen.min', {
              amount: formatUsd(minMinor, locale),
            })}`}
          />
        ) : null}

        {!hasBank ? (
          <BlockNotice
            icon="card-outline"
            text={t('wallet.withdrawTab.noBank')}
            actionLabel={manageBankOn ? t('wallet.withdrawTab.addBank') : undefined}
            onAction={manageBankOn ? onManageBank : undefined}
          />
        ) : null}
      </View>

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="shield-checkmark-outline" size={16} color={SIGO_BRAND.primary} />
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.withdrawTab.rulesTitle')}
          </AppText>
        </View>
        <View style={{ gap: spacing.sm }}>
          {rules.map((rule) => (
            <View key={rule} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <Ionicons name="checkmark-circle" size={14} color={v.success} style={{ marginTop: 1 }} />
              <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
                {rule}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.withdrawTab.bankTitle')}
          </AppText>
          {manageBankOn ? (
            <Pressable accessibilityRole="button" onPress={onManageBank} hitSlop={8}>
              <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                {t('wallet.withdrawTab.manageBank')}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {primaryMethod ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: radius.md,
                backgroundColor: v.soft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="business-outline" size={17} color={SIGO_BRAND.primary} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" color={v.ink} style={{ fontWeight: '600' }}>
                {primaryMethod.bankName} · {methodDescriptor}
              </AppText>
              <AppText variant="small" color={v.muted}>
                {primaryMethod.accountHolder} · {primaryMethod.bankCountry}
                {primaryMethod.isDefault ? ` · ${t('earnings.methods.default')}` : ''}
              </AppText>
            </View>
          </View>
        ) : (
          <AppText variant="caption" color={v.inkSecondary}>
            {t('wallet.withdrawTab.noBank')}
          </AppText>
        )}
      </View>

      <View>
        <WalletSectionHeader
          title={t('wallet.withdrawTab.historyTitle')}
          actionLabel={allWithdrawalsOn ? t('wallet.overview.viewAll') : undefined}
          onAction={allWithdrawalsOn ? onAllWithdrawals : undefined}
        />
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
          {withdrawals.length > 0 ? (
            withdrawals
              .slice(0, 5)
              .map((withdrawal, index) => (
                <WithdrawalRow
                  key={withdrawal.id}
                  withdrawal={withdrawal}
                  last={index === Math.min(withdrawals.length, 5) - 1}
                  onPress={() => onWithdrawalPress(withdrawal)}
                />
              ))
          ) : (
            <AppText
              variant="caption"
              color={v.muted}
              style={{ textAlign: 'center', paddingVertical: spacing.lg }}
            >
              {t('earnings.withdrawals.emptyBody')}
            </AppText>
          )}
        </View>
      </View>
    </View>
  );
}
