import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchEarningsOverview, fetchEarningsReceivable, fetchEarningsTransactions } from '@/features/earnings/api';
import { formatDate, formatUsd } from '@/features/earnings/format';
import type { EarningsOverview, EarningsReceivable, EarningsTransaction } from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { EarningRow } from '@/features/wallet/components/WalletRows';
import { WalletMetric, WalletSectionHeader } from '@/features/wallet/components/WalletUi';
import { walletVisuals } from '@/features/wallet/walletVisuals';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

interface DashboardSnapshot {
  overview: EarningsOverview;
  entries: EarningsTransaction[];
  receivable: EarningsReceivable;
  loadedAt: number;
}

// Kreatör paneli cüzdandan açılır; önbellek varsa anında çizilir,
// veri bayatsa arkada sessizce tazelenir.
const dashboardCache = new Map<string, DashboardSnapshot>();
const STALE_MS = 15_000;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" hedef tarihe kalan gün; takvim günü farkı olarak hesaplanır. */
function daysUntil(dateISO: string): number {
  const [year, month, day] = dateISO.split('-').map(Number);
  if (!year || !month || !day) return 0;
  const target = Date.UTC(year, month - 1, day);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((target - today) / DAY_MS));
}

function Card({ children }: { children: React.ReactNode }) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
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
      {children}
    </View>
  );
}

export default function CreatorDashboardScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { mode } = useTheme();
  const v = walletVisuals(mode);

  const cached = user ? dashboardCache.get(user.id) ?? null : null;
  const [overview, setOverview] = useState<EarningsOverview | null>(cached?.overview ?? null);
  const [entries, setEntries] = useState<EarningsTransaction[]>(cached?.entries ?? []);
  const [receivable, setReceivable] = useState<EarningsReceivable>(
    cached?.receivable ?? { receivableMinor: 0, currency: 'USD', events: [] }
  );
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);

  const load = useCallback(
    async (silent: boolean) => {
      if (!user) return;
      if (!silent) setLoadError(null);
      try {
        const [nextOverview, nextEntries, nextReceivable] = await Promise.all([
          fetchEarningsOverview(),
          fetchEarningsTransactions(20),
          fetchEarningsReceivable(),
        ]);
        loadedAtRef.current = Date.now();
        dashboardCache.set(user.id, {
          overview: nextOverview,
          entries: nextEntries,
          receivable: nextReceivable,
          loadedAt: loadedAtRef.current,
        });
        setOverview(nextOverview);
        setEntries(nextEntries);
        setReceivable(nextReceivable);
      } catch (err) {
        if (!silent) setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
      }
    },
    [user]
  );

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        setOverview(null);
        setEntries([]);
        return;
      }
      void load(loadedAtRef.current > 0 && Date.now() - loadedAtRef.current < STALE_MS);
    }, [authLoading, user, load])
  );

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
        <BackHeader title={t('wallet.earningsTitle')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  if (!overview) {
    return (
      <Screen centered>
        {loadError ? (
          <View style={{ gap: spacing.md, alignItems: 'center' }}>
            <Notice tone="error" message={t(loadError)} />
            <Button label={t('common.retry')} variant="secondary" onPress={() => load(false)} />
          </View>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const availableMinor = overview.wallet.availableMinor;
  const minMinor = overview.withdrawal.minMinor;
  const remainingMinor = Math.max(0, minMinor - availableMinor);
  const progress = minMinor > 0 ? Math.min(1, availableMinor / minMinor) : 1;
  const nextPayoutISO = `${overview.withdrawal.nextPayoutDate}T12:00:00Z`;
  const daysLeft = daysUntil(overview.withdrawal.nextPayoutDate);
  const recentEntries = entries.slice(0, 5);

  return (
    <Screen scroll>
      <BackHeader
        title={t('wallet.earningsTitle')}
        subtitle={t('earnings.walletSubtitle')}
        fallbackHref="/wallet"
      />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => load(false)}
            style={{ marginTop: spacing.md }}
          />
        </>
      ) : null}

      <View
        style={{
          backgroundColor: SIGO_BRAND.primary,
          borderRadius: radius.xl,
          padding: spacing.lg,
          gap: spacing.xs,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 170,
            height: 170,
            borderRadius: 85,
            backgroundColor: 'rgba(255,255,255,0.14)',
            top: -70,
            right: -50,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: 'rgba(255,255,255,0.08)',
            bottom: -60,
            left: -30,
          }}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            variant="small"
            color="rgba(255,255,255,0.85)"
            style={{ flex: 1, fontWeight: '600' }}
          >
            {t('earnings.dashboard.netTotal')}
          </AppText>
          <View
            style={{
              backgroundColor: 'rgba(255,255,255,0.18)',
              borderRadius: radius.full,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
            }}
          >
            <AppText variant="small" color={SIGO_BRAND.white} style={{ fontWeight: '700' }}>
              USD
            </AppText>
          </View>
        </View>

        <AppText variant="display" color={SIGO_BRAND.white} style={{ fontSize: 40 }}>
          {formatUsd(overview.totals.netMinor, locale)}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            alignSelf: 'flex-start',
            alignItems: 'center',
            gap: 6,
            backgroundColor: 'rgba(255,255,255,0.16)',
            borderRadius: radius.full,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            marginTop: 2,
          }}
        >
          <View
            style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#7CFFB2' }}
          />
          <AppText variant="small" color={SIGO_BRAND.white} style={{ fontWeight: '600' }}>
            {`${t('earnings.stat.today')} +${formatUsd(overview.stats.todayMinor, locale)}`}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm }}>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color="rgba(255,255,255,0.75)">
              {t('earnings.stat.week')}
            </AppText>
            <AppText variant="heading" color={SIGO_BRAND.white}>
              {formatUsd(overview.stats.weekMinor, locale)}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color="rgba(255,255,255,0.75)">
              {t('earnings.stat.month')}
            </AppText>
            <AppText variant="heading" color={SIGO_BRAND.white}>
              {formatUsd(overview.stats.monthMinor, locale)}
            </AppText>
          </View>
        </View>
      </View>

      <View style={{ height: spacing.lg }} />

      {receivable.receivableMinor > 0 ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: colors.dangerSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
              </View>
              <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
                {t('earnings.receivable.title')}
              </AppText>
              <AppText variant="heading" color={colors.danger}>
                {formatUsd(receivable.receivableMinor, locale)}
              </AppText>
            </View>
            <AppText variant="caption" color={v.inkSecondary}>
              {t('earnings.receivable.body', {
                amount: formatUsd(receivable.receivableMinor, locale),
              })}
            </AppText>
            {receivable.events.slice(0, 3).map((event, index) => (
              <View
                key={`${event.createdAt}-${index}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
              >
                <AppText variant="small" color={v.muted} style={{ flex: 1 }}>
                  {formatDate(event.createdAt, locale)}
                </AppText>
                <AppText variant="small" color={v.ink} style={{ fontWeight: '700' }}>
                  {`-${formatUsd(event.amountMinor, locale)} · ${t('earnings.receivable.coins', { count: event.coins })}`}
                </AppText>
              </View>
            ))}
          </Card>
          <View style={{ height: spacing.lg }} />
        </>
      ) : null}

      <Card>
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
            <Ionicons name="calendar-outline" size={17} color={SIGO_BRAND.gold} />
          </View>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('earnings.dashboard.nextPayout')}
          </AppText>
          <View
            style={{
              backgroundColor: v.softStrong,
              borderRadius: radius.full,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
            }}
          >
            <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
              {t('earnings.dashboard.daysLeft', { count: daysLeft })}
            </AppText>
          </View>
        </View>

        <AppText variant="display" color={v.ink} style={{ fontSize: 26 }}>
          {formatDate(nextPayoutISO, locale)}
        </AppText>

        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
              {t('earnings.withdrawable')}
            </AppText>
            <AppText variant="small" color={v.ink} style={{ fontWeight: '700' }}>
              {`${formatUsd(availableMinor, locale)} / ${formatUsd(minMinor, locale)}`}
            </AppText>
          </View>
          <View
            style={{
              height: 8,
              borderRadius: radius.full,
              backgroundColor: v.soft,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${Math.round(progress * 100)}%`,
                height: '100%',
                borderRadius: radius.full,
                backgroundColor: SIGO_BRAND.primary,
              }}
            />
          </View>
          {remainingMinor > 0 ? (
            <AppText variant="small" color={v.muted}>
              {t('earnings.dashboard.toMinimum', {
                amount: formatUsd(remainingMinor, locale),
              })}
            </AppText>
          ) : null}
        </View>

        <Button
          label={t('earnings.actions.withdraw')}
          onPress={() => router.push('/earnings/withdraw')}
        />

        <AppText variant="small" color={v.inkSecondary}>
          {t('earnings.withdrawScreen.payoutCycle', {
            day: String(overview.withdrawal.payoutBatchDay),
            date: formatDate(nextPayoutISO, locale),
          })}
        </AppText>
        <AppText variant="small" color={v.muted}>
          {t('earnings.withdrawScreen.bankTiming')}
        </AppText>
      </Card>

      <View style={{ height: spacing.lg }} />

      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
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
          <WalletMetric
            label={t('earnings.withdrawn')}
            value={formatUsd(overview.wallet.withdrawnMinor, locale)}
            color={v.inkSecondary}
          />
        </View>
        <View style={{ height: 1, backgroundColor: v.border }} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <WalletMetric
            label={t('earnings.totalMinutes')}
            value={t('earnings.minutesShort', {
              minutes: Math.round(overview.calls.totalBilledSeconds / 60),
            })}
          />
          <WalletMetric
            label={t('earnings.paidCalls')}
            value={String(overview.calls.chargedCalls)}
          />
          <View style={{ flex: 1 }} />
        </View>
      </Card>

      <View style={{ height: spacing.lg }} />

      <View>
        <WalletSectionHeader
          title={t('wallet.overview.recentEarnings')}
          actionLabel={t('wallet.overview.viewAll')}
          onAction={() => router.push('/earnings/history')}
        />
        <Card>
          {recentEntries.length > 0 ? (
            recentEntries.map((entry, index) => (
              <EarningRow
                key={entry.id}
                entry={entry}
                last={index === recentEntries.length - 1}
                onPress={() => router.push(`/earnings/earning/${entry.id}`)}
              />
            ))
          ) : (
            <AppText
              variant="caption"
              color={v.muted}
              style={{ textAlign: 'center', paddingVertical: spacing.lg }}
            >
              {t('wallet.overview.noEarnings')}
            </AppText>
          )}
        </Card>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/earnings/withdrawals')}
        style={({ pressed }) => ({
          marginTop: spacing.lg,
          height: 44,
          borderRadius: radius.md,
          backgroundColor: v.soft,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
          {t('earnings.withdrawals.title')}
        </AppText>
      </Pressable>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
