import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFeature } from '@/features/featureControls';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinWallet } from '@/features/coins/types';
import type {
  EarningsOverview,
  EarningsTransaction,
  FinanceNotification,
  Withdrawal,
} from '@/features/earnings/types';
import type { PublicProfile } from '@/features/profile/types';
import { displayName } from '@/features/profile/utils';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import type { EarningContextMap } from '../earningsContext';
import type { IconName, WalletTab } from '../ui';
import { shareEarningsStatementPdf } from '../walletPdf';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';
import { ActivityEarningRow } from './WalletActivityRow';
import { EarningsSummaryCard } from './EarningsSummaryCard';
import { WalletFinanceNotifications } from './WalletFinanceNotifications';
import { WithdrawalRow } from './WalletRows';
import { WalletEmpty, WalletExportButton, WalletSectionHeader } from './WalletUi';

type ActivityFilter = 'all' | 'calls' | 'gifts' | 'withdrawals';

type ActivityItem =
  | { kind: 'earning'; id: string; createdAt: string; earning: EarningsTransaction }
  | { kind: 'withdrawal'; id: string; createdAt: string; withdrawal: Withdrawal };

const ACTIVITY_PAGE = 8;
const ACTIVITY_FILTERS: ActivityFilter[] = ['all', 'calls', 'gifts', 'withdrawals'];
const ACTIVITY_FILTER_KEYS = {
  all: 'wallet.home.filter.all',
  calls: 'wallet.home.filter.calls',
  gifts: 'wallet.home.filter.gifts',
  withdrawals: 'wallet.home.filter.withdrawals',
} as const;

function SideTile({
  icon,
  label,
  active = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 76,
        alignItems: 'center',
        gap: 6,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: radius.lg,
          backgroundColor: active ? SIGO_BRAND.primary : v.card,
          borderWidth: 1,
          borderColor: active ? SIGO_BRAND.primary : v.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={22} color={active ? SIGO_BRAND.white : SIGO_BRAND.primary} />
      </View>
      <AppText
        variant="small"
        color={active ? SIGO_BRAND.primary : v.inkSecondary}
        style={{ fontWeight: active ? '700' : '500', textAlign: 'center' }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        height: 32,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: active ? SIGO_BRAND.primary : v.card,
        borderWidth: 1,
        borderColor: active ? SIGO_BRAND.primary : v.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <AppText
        variant="small"
        color={active ? SIGO_BRAND.white : v.inkSecondary}
        style={{ fontWeight: '700' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function LegalLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={6}>
      <AppText variant="small" color={v.inkSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Cüzdan ana sayfası: kimlik (avatar + e-posta), çekilebilir kazanç ve platform
 * kesintisi, coin bakiyesi, yan kısayollar (arama / hediye / coin al / çekim /
 * belge / geçmiş) ve karşı tarafı gösteren birleşik hareket akışı.
 */
export function WalletHomeTab({
  userId,
  email,
  myProfile,
  wallet,
  overview,
  earningsTransactions,
  withdrawals,
  earningContexts,
  notifications,
  markingRead,
  onMarkRead,
  onOpenTab,
  onKyc,
  onManageBank,
  hasPayoutMethod,
  onEarningPress,
  onWithdrawalPress,
  onOpenDocumentNotification,
}: {
  userId: string;
  email: string | null;
  myProfile: PublicProfile | null;
  wallet: CoinWallet;
  overview: EarningsOverview;
  earningsTransactions: EarningsTransaction[];
  withdrawals: Withdrawal[];
  earningContexts: EarningContextMap;
  notifications: FinanceNotification[];
  markingRead: boolean;
  onMarkRead: () => void;
  onOpenTab: (tab: WalletTab) => void;
  onKyc: () => void;
  onManageBank: () => void;
  hasPayoutMethod: boolean;
  onEarningPress: (entry: EarningsTransaction) => void;
  onWithdrawalPress: (withdrawal: Withdrawal) => void;
  onOpenDocumentNotification: (notification: FinanceNotification) => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  const packagesTabOn = useFeature('wallet.tab_packages');
  const withdrawTabOn = useFeature('wallet.tab_withdraw');
  const earnedTabOn = useFeature('wallet.tab_earned');
  const documentsTabOn = useFeature('wallet.tab_documents');
  const historyTabOn = useFeature('wallet.tab_history');

  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [visible, setVisible] = useState(ACTIVITY_PAGE);
  const [exportingEarnings, setExportingEarnings] = useState(false);
  const [earningsExportError, setEarningsExportError] = useState(false);

  function selectFilter(next: ActivityFilter) {
    setFilter(next);
    setVisible(ACTIVITY_PAGE);
  }

  const name = myProfile
    ? displayName(myProfile)
    : email
      ? email.split('@')[0]
      : t('wallet.title');
  const username = myProfile?.username ?? null;

  const activity = useMemo(() => {
    const items: ActivityItem[] = [];
    for (const earning of earningsTransactions) {
      items.push({
        kind: 'earning',
        id: earning.id,
        createdAt: earning.createdAt,
        earning,
      });
    }
    for (const withdrawal of withdrawals) {
      items.push({
        kind: 'withdrawal',
        id: withdrawal.id,
        createdAt: withdrawal.requestedAt,
        withdrawal,
      });
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return items;
  }, [earningsTransactions, withdrawals]);

  const filtered = useMemo(
    () =>
      activity.filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'withdrawals') return item.kind === 'withdrawal';
        if (item.kind !== 'earning') return false;
        return filter === 'calls'
          ? item.earning.entryType === 'call_earning'
          : item.earning.entryType === 'gift_earning';
      }),
    [activity, filter]
  );
  const shown = filtered.slice(0, visible);
  const hasMore = filtered.length > shown.length;

  async function handleExportEarnings() {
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

  const sideActions: { key: string; icon: IconName; label: string; active?: boolean; onPress: () => void }[] = [
    {
      key: 'calls',
      icon: 'call-outline',
      label: t('wallet.home.action.calls'),
      active: filter === 'calls',
      onPress: () => selectFilter(filter === 'calls' ? 'all' : 'calls'),
    },
    {
      key: 'gifts',
      icon: 'gift-outline',
      label: t('wallet.home.action.gifts'),
      active: filter === 'gifts',
      onPress: () => selectFilter(filter === 'gifts' ? 'all' : 'gifts'),
    },
  ];
  if (packagesTabOn) {
    sideActions.push({
      key: 'buy',
      icon: 'add-circle-outline',
      label: t('wallet.home.action.buy'),
      onPress: () => onOpenTab('packages'),
    });
  }
  if (withdrawTabOn) {
    sideActions.push({
      key: 'withdraw',
      icon: 'cash-outline',
      label: t('wallet.home.action.withdraw'),
      onPress: () => onOpenTab('withdraw'),
    });
  }
  if (documentsTabOn) {
    sideActions.push({
      key: 'documents',
      icon: 'document-text-outline',
      label: t('wallet.tab.documents'),
      onPress: () => onOpenTab('documents'),
    });
  }
  if (historyTabOn) {
    sideActions.push({
      key: 'history',
      icon: 'time-outline',
      label: t('wallet.home.action.history'),
      onPress: () => onOpenTab('history'),
    });
  }

  return (
    <View style={{ gap: spacing.lg }}>
      {/* Kimlik: avatar, ad, kullanıcı adı ve hesap e-postası */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar
          uri={myProfile?.avatarUrl ?? null}
          name={name}
          size={54}
          userId={userId}
        />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="heading" color={v.ink} numberOfLines={1}>
            {name}
          </AppText>
          {username ? (
            <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
              @{username}
            </AppText>
          ) : null}
          {email ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="mail-outline" size={12} color={v.muted} />
              <AppText variant="small" color={v.muted} numberOfLines={1} style={{ flex: 1 }}>
                {email}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>

      {/* Tek tip kazanç kartı: tek tutar + çekim uygunluğu cevabı */}
      <EarningsSummaryCard overview={overview} showKycBadge>
        {withdrawTabOn || earnedTabOn ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {withdrawTabOn ? (
              <Pressable
                accessibilityRole="button"
                onPress={primaryAction}
                style={({ pressed }) => ({
                  flex: 1,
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
            {earnedTabOn ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenTab('earned')}
                style={({ pressed }) => ({
                  height: 44,
                  paddingHorizontal: spacing.lg,
                  borderRadius: radius.md,
                  backgroundColor: v.card,
                  borderWidth: 1,
                  borderColor: v.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                  {t('wallet.home.earningsLink')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </EarningsSummaryCard>

      {/* Coin bakiyesi */}
      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.full,
              backgroundColor: v.soft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="disc" size={19} color={SIGO_BRAND.primary} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.coinTitle')}
            </AppText>
            <AppText variant="heading" color={v.ink} numberOfLines={1}>
              {formatNumberValue(wallet.totalCoins, locale)} {t('wallet.coinUnit')}
            </AppText>
          </View>
          {packagesTabOn ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenTab('packages')}
              hitSlop={6}
              style={({ pressed }) => ({
                height: 36,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                backgroundColor: SIGO_BRAND.primary,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons name="add" size={16} color={SIGO_BRAND.white} />
              <AppText variant="small" color={SIGO_BRAND.white} style={{ fontWeight: '700' }}>
                {t('wallet.home.action.buy')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        <AppText variant="small" color={v.muted}>
          {t('wallet.home.coinBreakdown', {
            purchased: formatNumberValue(wallet.purchasedCoins, locale),
            bonus: formatNumberValue(wallet.bonusCoins, locale),
            spent: formatNumberValue(wallet.spentCoins, locale),
          })}
        </AppText>
      </View>

      {/* Yan kısayollar: aramalar, hediyeler, coin al, çekim, belgeler, geçmiş */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -spacing.xl }}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          gap: spacing.sm,
          flexGrow: 1,
          justifyContent: 'space-between',
        }}
      >
        {sideActions.map((action) => (
          <SideTile
            key={action.key}
            icon={action.icon}
            label={action.label}
            active={action.active}
            onPress={action.onPress}
          />
        ))}
      </ScrollView>

      {/* Tüm hareketler: kazançlar (kimle / nereden) ve çekim talepleri */}
      <View>
        <WalletSectionHeader
          title={t('wallet.home.activityTitle')}
          trailing={
            earningsTransactions.length > 0 ? (
              <WalletExportButton
                label={t('wallet.pdf.button')}
                busy={exportingEarnings}
                onPress={() => void handleExportEarnings()}
              />
            ) : undefined
          }
          actionLabel={historyTabOn ? t('wallet.overview.viewAll') : undefined}
          onAction={historyTabOn ? () => onOpenTab('history') : undefined}
        />
        {earningsExportError ? (
          <View style={{ marginBottom: spacing.sm }}>
            <Notice tone="error" message={t('wallet.pdf.failed')} />
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -spacing.xl, marginBottom: spacing.sm }}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.xs + 2 }}
        >
          {ACTIVITY_FILTERS.map((key) => (
            <FilterChip
              key={key}
              label={t(ACTIVITY_FILTER_KEYS[key])}
              active={filter === key}
              onPress={() => selectFilter(key)}
            />
          ))}
        </ScrollView>

        {shown.length > 0 ? (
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
            {shown.map((item, index) =>
              item.kind === 'earning' ? (
                <ActivityEarningRow
                  key={`e-${item.id}`}
                  entry={item.earning}
                  context={earningContexts[item.id] ?? null}
                  last={index === shown.length - 1}
                  onPress={() => onEarningPress(item.earning)}
                />
              ) : (
                <WithdrawalRow
                  key={`w-${item.id}`}
                  withdrawal={item.withdrawal}
                  last={index === shown.length - 1}
                  onPress={() => onWithdrawalPress(item.withdrawal)}
                />
              )
            )}
          </View>
        ) : (
          <WalletEmpty
            icon="receipt-outline"
            title={t('wallet.home.emptyTitle')}
            body={t('wallet.home.emptyBody')}
          />
        )}

        {hasMore ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setVisible((count) => count + ACTIVITY_PAGE)}
            hitSlop={8}
            style={({ pressed }) => ({
              alignSelf: 'center',
              paddingVertical: spacing.xs,
              marginTop: spacing.xs,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
              {t('wallet.history.loadMore')}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <WalletFinanceNotifications
        notifications={notifications}
        unread={overview.unreadNotifications}
        markingRead={markingRead}
        onMarkRead={onMarkRead}
        onOpenDocumentNotification={onOpenDocumentNotification}
      />

      {/* Yasal bağlantılar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: spacing.sm,
        }}
      >
        <LegalLink label={t('wallet.policy.terms')} onPress={() => router.push('/legal/terms')} />
        <AppText variant="small" color={v.muted}>·</AppText>
        <LegalLink
          label={t('wallet.policy.privacy')}
          onPress={() => router.push('/legal/privacy')}
        />
        <AppText variant="small" color={v.muted}>·</AppText>
        <LegalLink
          label={t('legal.virtualCoinsTitle')}
          onPress={() => router.push('/legal/virtual-coins')}
        />
        <AppText variant="small" color={v.muted}>·</AppText>
        <LegalLink
          label={t('legal.earningsPayoutTitle')}
          onPress={() => router.push('/legal/earnings-payout')}
        />
      </View>
    </View>
  );
}
