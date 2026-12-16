import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { FxRateInfo } from '@/features/earnings/api';
import { formatDate, formatMoney, formatUsd, toLocalMinor } from '@/features/earnings/format';
import type { EarningsOverview, EarningsTransaction } from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { walletVisuals } from '../walletVisuals';
import { EarningRow } from './WalletRows';
import { WalletEmpty } from './WalletUi';

export function EarnedTab({
  overview,
  transactions,
  fxRate,
  fxQuote,
  onWithdraw,
  onPressTransaction,
}: {
  overview: EarningsOverview;
  transactions: EarningsTransaction[];
  fxRate: FxRateInfo | null;
  fxQuote: string | null;
  onWithdraw: () => void;
  onPressTransaction: (entry: EarningsTransaction) => void;
}) {
  const { t, locale, currencyDisplay } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const totalMinutes = Math.round(overview.calls.totalBilledSeconds / 60);
  const avgMinutes = Math.round(overview.calls.avgBilledSeconds / 60);
  const localMinor =
    fxRate && fxQuote
      ? toLocalMinor(overview.wallet.availableMinor, fxRate.rateMicros, fxQuote)
      : null;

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
            <Ionicons name="trending-up" size={17} color={SIGO_BRAND.white} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="heading" color={v.ink}>
              {t('wallet.earningsTitle')}
            </AppText>
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.earningsSubtitle')}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push('/earnings/dashboard')}
          >
            <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
              {t('wallet.overview.viewAll')}
            </AppText>
          </Pressable>
        </View>

        <View style={{ gap: 1 }}>
          <AppText variant="small" color={v.inkSecondary}>
            {t('earnings.withdrawable')}
          </AppText>
          <AppText variant="display" color={SIGO_BRAND.primary}>
            {formatUsd(overview.wallet.availableMinor, locale)}
          </AppText>
          {currencyDisplay !== 'usd' && fxQuote && fxQuote !== 'USD' ? (
            localMinor !== null && fxRate ? (
              <View style={{ gap: 1 }}>
                <AppText variant="caption" color={v.inkSecondary}>
                  {t('earnings.fx.approx', { amount: formatMoney(localMinor, fxQuote, locale) })}
                </AppText>
                <AppText variant="small" color={v.muted}>
                  {t('earnings.fx.source', {
                    source: fxRate.source,
                    date: formatDate(fxRate.fetchedAt, locale),
                  })}
                </AppText>
              </View>
            ) : (
              <AppText variant="small" color={v.muted}>
                {t('earnings.fx.unavailable')}
              </AppText>
            )
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <SummaryStat label={t('earnings.totalEarnings')} value={formatUsd(overview.totals.netMinor, locale)} />
          <SummaryStat
            label={t('earnings.pending')}
            value={formatUsd(overview.wallet.pendingMinor, locale)}
            color={v.warning}
          />
          <SummaryStat
            label={t('earnings.inTransaction')}
            value={formatUsd(overview.wallet.inTransactionMinor, locale)}
            color={SIGO_BRAND.primary}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <SummaryStat
            label={t('earnings.withdrawn')}
            value={formatUsd(overview.wallet.withdrawnMinor, locale)}
          />
          <SummaryStat
            label={t('earnings.commission')}
            value={formatUsd(overview.totals.commissionMinor, locale)}
          />
          <SummaryStat
            label={t('earnings.paidCalls')}
            value={formatNumberValue(overview.calls.chargedCalls, locale)}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Ionicons name="time-outline" size={14} color={v.inkSecondary} />
          <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
            {t('earnings.totalMinutes')}: {t('earnings.minutesShort', { minutes: totalMinutes })} ·{' '}
            {t('earnings.avgDuration')}: {t('earnings.minutesShort', { minutes: avgMinutes })}
          </AppText>
        </View>

        <Button
          label={t('earnings.actions.withdraw')}
          onPress={onWithdraw}
          style={{ backgroundColor: SIGO_BRAND.primary, height: 42 }}
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.earningsHistoryTitle')}
          </AppText>
          <AppText variant="small" color={v.muted}>
            {formatNumberValue(transactions.length, locale)}
          </AppText>
        </View>

        {transactions.length > 0 ? (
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
            {transactions.map((entry, index) => (
              <EarningRow
                key={entry.id}
                entry={entry}
                last={index === transactions.length - 1}
                onPress={() => onPressTransaction(entry)}
              />
            ))}
          </View>
        ) : (
          <WalletEmpty
            icon="trending-up-outline"
            title={t('wallet.earningsEmptyTitle')}
            body={t('wallet.earningsEmptyBody')}
          />
        )}
      </View>
    </View>
  );
}

function SummaryStat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View style={{ flex: 1, gap: 1 }}>
      <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
        {label}
      </AppText>
      <AppText
        variant="heading"
        color={color ?? v.ink}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ fontSize: 15 }}
      >
        {value}
      </AppText>
    </View>
  );
}
