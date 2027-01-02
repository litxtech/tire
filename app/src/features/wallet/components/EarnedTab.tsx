import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFeature } from '@/features/featureControls';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { FxRateInfo } from '@/features/earnings/api';
import { formatDate, formatMoney, toLocalMinor } from '@/features/earnings/format';
import type { EarningsOverview, EarningsTransaction } from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { shareEarningsStatementPdf } from '../walletPdf';
import { walletVisuals } from '../walletVisuals';
import { EarningsSummaryCard } from './EarningsSummaryCard';
import { EarningRow } from './WalletRows';
import { WalletEmpty, WalletExportButton } from './WalletUi';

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
  const { t, locale, isRTL, currencyDisplay } = useI18n();
  const router = useRouter();
  const earningsDashboardOn = useFeature('earnings.dashboard');
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const totalMinutes = Math.round(overview.calls.totalBilledSeconds / 60);
  const avgMinutes = Math.round(overview.calls.avgBilledSeconds / 60);
  const localMinor =
    fxRate && fxQuote
      ? toLocalMinor(overview.eligibility.balanceMinor, fxRate.rateMicros, fxQuote)
      : null;

  async function handleExportPdf() {
    if (exporting || transactions.length === 0) return;
    setExporting(true);
    setExportError(false);
    try {
      await shareEarningsStatementPdf({
        t,
        locale,
        isRTL,
        title: t('wallet.earningsTitle'),
        filenamePrefix: 'sigo-earnings',
        transactions,
        overview,
        dialogTitle: t('wallet.pdf.shareTitle'),
      });
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <EarningsSummaryCard
        overview={overview}
        headerAction={
          earningsDashboardOn ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.push('/earnings/dashboard')}
            >
              <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
                {t('wallet.overview.viewAll')}
              </AppText>
            </Pressable>
          ) : undefined
        }
        subline={
          currencyDisplay !== 'usd' && fxQuote && fxQuote !== 'USD' ? (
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
          ) : undefined
        }
      >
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
      </EarningsSummaryCard>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.earningsHistoryTitle')}
          </AppText>
          <AppText variant="small" color={v.muted}>
            {formatNumberValue(transactions.length, locale)}
          </AppText>
          {transactions.length > 0 ? (
            <WalletExportButton
              label={t('wallet.pdf.button')}
              busy={exporting}
              onPress={() => void handleExportPdf()}
            />
          ) : null}
        </View>
        {exportError ? <Notice tone="error" message={t('wallet.pdf.failed')} /> : null}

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
