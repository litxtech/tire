import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinTransaction } from '@/features/coins/types';
import type { EarningsTransaction, Withdrawal } from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { walletVisuals } from '../walletVisuals';
import {
  coinEntryFilter,
  HISTORY_FILTERS,
  HISTORY_FILTER_KEYS,
  type HistoryFilter,
} from '../ui';
import { CoinEntryRow, EarningRow, WithdrawalRow } from './WalletRows';
import { WalletEmpty } from './WalletUi';

export type HistoryItem =
  | { key: string; date: string; filter: HistoryFilter; coin: CoinTransaction }
  | { key: string; date: string; filter: HistoryFilter; earning: EarningsTransaction }
  | { key: string; date: string; filter: HistoryFilter; withdrawal: Withdrawal };

export function buildHistoryItems({
  coinTransactions,
  earningsTransactions,
  withdrawals,
}: {
  coinTransactions: CoinTransaction[];
  earningsTransactions: EarningsTransaction[];
  withdrawals: Withdrawal[];
}): HistoryItem[] {
  const items: HistoryItem[] = [
    ...coinTransactions.map<HistoryItem>((entry) => ({
      key: `coin-${entry.id}`,
      date: entry.createdAt,
      filter: coinEntryFilter(entry.entryType, entry.delta),
      coin: entry,
    })),
    ...earningsTransactions.map<HistoryItem>((entry) => ({
      key: `earning-${entry.id}`,
      date: entry.createdAt,
      filter: 'earning',
      earning: entry,
    })),
    ...withdrawals.map<HistoryItem>((withdrawal) => ({
      key: `withdrawal-${withdrawal.id}`,
      date: withdrawal.requestedAt,
      filter: 'withdrawal',
      withdrawal,
    })),
  ];
  return items.sort((left, right) => (left.date < right.date ? 1 : left.date > right.date ? -1 : 0));
}

const PAGE_SIZE = 20;

export function HistoryTab({
  items,
  onCoinPress,
  onEarningPress,
  onWithdrawalPress,
}: {
  items: HistoryItem[];
  onCoinPress: (entry: CoinTransaction) => void;
  onEarningPress: (entry: EarningsTransaction) => void;
  onWithdrawalPress: (withdrawal: Withdrawal) => void;
}) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visible, setVisible] = useState(PAGE_SIZE);

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((item) => item.filter === filter)),
    [items, filter]
  );
  const page = filtered.slice(0, visible);
  const hasMore = filtered.length > page.length;

  function changeFilter(next: HistoryFilter) {
    setFilter(next);
    setVisible(PAGE_SIZE);
  }

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <AppText variant="heading" color={v.ink}>
          {t('wallet.history.title')}
        </AppText>
        <AppText variant="small" color={v.inkSecondary}>
          {t('wallet.history.subtitle')}
        </AppText>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0 }}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2, paddingEnd: spacing.sm }}
      >
        {HISTORY_FILTERS.map((option) => {
          const selected = option === filter;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => changeFilter(option)}
              style={{
                height: 32,
                paddingHorizontal: spacing.md,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? SIGO_BRAND.primary : v.card,
                borderWidth: 1,
                borderColor: selected ? SIGO_BRAND.primary : v.border,
              }}
            >
              <AppText
                variant="small"
                color={selected ? SIGO_BRAND.white : v.inkSecondary}
                style={{ fontWeight: selected ? '700' : '600' }}
              >
                {t(HISTORY_FILTER_KEYS[option])}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {page.length > 0 ? (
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
          {page.map((item, index) => {
            const last = index === page.length - 1;
            if ('coin' in item) {
              return (
                <CoinEntryRow
                  key={item.key}
                  entry={item.coin}
                  last={last}
                  showBalance
                  onPress={() => onCoinPress(item.coin)}
                />
              );
            }
            if ('earning' in item) {
              return (
                <EarningRow
                  key={item.key}
                  entry={item.earning}
                  last={last}
                  onPress={() => onEarningPress(item.earning)}
                />
              );
            }
            return (
              <WithdrawalRow
                key={item.key}
                withdrawal={item.withdrawal}
                last={last}
                onPress={() => onWithdrawalPress(item.withdrawal)}
              />
            );
          })}
        </View>
      ) : (
        <WalletEmpty
          icon="time-outline"
          title={t('wallet.history.emptyFilteredTitle')}
          body={t('wallet.history.emptyFilteredBody')}
        />
      )}

      {hasMore ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setVisible((value) => value + PAGE_SIZE)}
          style={{
            height: 42,
            borderRadius: radius.md,
            backgroundColor: v.soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
            {t('wallet.history.loadMore')}
          </AppText>
        </Pressable>
      ) : filtered.length > 0 ? (
        <AppText variant="small" color={v.muted} style={{ textAlign: 'center' }}>
          {t('wallet.history.noMore')}
        </AppText>
      ) : null}
    </View>
  );
}
