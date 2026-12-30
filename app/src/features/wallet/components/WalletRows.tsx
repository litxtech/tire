import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import type { CoinTransaction } from '@/features/coins/types';
import { formatUsd } from '@/features/earnings/format';
import { snapshotDestination } from '@/features/earnings/payoutDisplay';
import type { EarningsTransaction, Withdrawal } from '@/features/earnings/types';
import {
  EarningsStatusBadge,
  WithdrawalStatusBadge,
} from '@/features/earnings/ui';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { useTheme } from '@/features/theme/ThemeProvider';
import { walletVisuals } from '../walletVisuals';
import {
  COIN_ENTRY_ICONS,
  COIN_ENTRY_LABEL_KEYS,
  COIN_STATUS_KEYS,
  EARNINGS_ENTRY_ICONS,
  EARNINGS_ENTRY_LABEL_KEYS,
  shortRef,
} from '../ui';

function Divider({ last }: { last: boolean }) {
  return (
    <View
      style={{
        height: 1,
        backgroundColor: colors.border,
        marginStart: 48,
        display: last ? 'none' : 'flex',
      }}
    />
  );
}

/** Özel fotoğraf işlemlerinde erişim bedeli ile %60 içerik sahibi / %40 platform payını gösterir. */
export function PrivatePhotoBreakdownLine({ entry }: { entry: CoinTransaction }) {
  const { t, locale } = useI18n();
  const breakdown = entry.privatePhoto;
  if (!breakdown) return null;
  const shareLabel =
    breakdown.role === 'seller'
      ? t('wallet.privatePhoto.yourShare')
      : t('wallet.privatePhoto.creatorShare');
  return (
    <View style={{ gap: 1, marginTop: 2 }}>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {t('privatePhotos.sell.buyerPays')}: {formatNumberValue(breakdown.priceCoins, locale)}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 1 }}>
        <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
          {shareLabel}: {formatNumberValue(breakdown.sellerCoins, locale)}
        </AppText>
        <AppText variant="small" color={colors.muted}>·</AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
          {t('wallet.privatePhoto.platformShare')}:{' '}
          {formatNumberValue(breakdown.commissionCoins, locale)}
        </AppText>
      </View>
    </View>
  );
}

export function CoinEntryRow({
  entry,
  last = false,
  showBalance = false,
  onPress,
}: {
  entry: CoinTransaction;
  last?: boolean;
  showBalance?: boolean;
  onPress?: () => void;
}) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const positive = entry.delta > 0;
  const reversed = entry.status === 'reversed';
  const relation = entry.taskTitle
    ? t('wallet.relatedTask', { title: entry.taskTitle })
    : entry.callChargeId
      ? t('wallet.relatedCall', { id: shortRef(entry.callChargeId) })
      : entry.paymentId
        ? t('wallet.relatedPayment', { id: shortRef(entry.paymentId) })
        : null;

  return (
    <>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.md,
            backgroundColor: positive ? v.soft : colors.surfaceStrong,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={COIN_ENTRY_ICONS[entry.entryType]}
            size={17}
            color={positive ? SIGO_BRAND.primary : colors.textSecondary}
          />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
            {t(COIN_ENTRY_LABEL_KEYS[entry.entryType])}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {formatDateTimeValue(entry.createdAt, locale)}
            {relation ? ` · ${relation}` : ''}
          </AppText>
          <PrivatePhotoBreakdownLine entry={entry} />
          {showBalance ? (
            <AppText variant="small" color={colors.muted}>
              {t('wallet.balanceAfter', {
                balance: formatNumberValue(entry.balanceAfter, locale),
              })}
            </AppText>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <AppText
            variant="heading"
            color={reversed ? colors.muted : positive ? SIGO_BRAND.primary : colors.text}
          >
            {positive ? '+' : ''}
            {formatNumberValue(entry.delta, locale)}
          </AppText>
          <Badge
            label={t(COIN_STATUS_KEYS[entry.status])}
            tone={reversed ? 'warning' : 'neutral'}
          />
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={14} color={colors.muted} /> : null}
      </Pressable>
      <Divider last={last} />
    </>
  );
}

export function EarningRow({
  entry,
  last = false,
  onPress,
}: {
  entry: EarningsTransaction;
  last?: boolean;
  onPress?: () => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const rate = entry.commissionRateBps;

  return (
    <>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({
          paddingVertical: spacing.md,
          gap: 5,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: radius.md,
              backgroundColor: v.soft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={EARNINGS_ENTRY_ICONS[entry.entryType]}
              size={17}
              color={SIGO_BRAND.primary}
            />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
              {t(EARNINGS_ENTRY_LABEL_KEYS[entry.entryType])}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {formatDateTimeValue(entry.createdAt, locale)}
              {entry.callChargeId
                ? ` · ${t('wallet.relatedCall', { id: shortRef(entry.callChargeId) })}`
                : ''}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <AppText
              variant="heading"
              color={entry.netMinor === null ? colors.muted : v.ink}
            >
              {entry.netMinor === null ? '—' : formatUsd(entry.netMinor, locale)}
            </AppText>
            <EarningsStatusBadge status={entry.status} />
          </View>
          {onPress ? (
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.muted} />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingStart: 50 }}>
          <AppText variant="small" color={colors.textSecondary}>
            {t('wallet.grossCoins', { coins: formatNumberValue(entry.grossCoins, locale) })}
          </AppText>
          <AppText variant="small" color={colors.muted}>·</AppText>
          <AppText variant="small" color={colors.textSecondary}>
            {t('wallet.commissionCoins', {
              coins: formatNumberValue(entry.commissionCoins, locale),
            })}
          </AppText>
          <AppText variant="small" color={colors.muted}>·</AppText>
          <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
            {t('wallet.netCoins', { coins: formatNumberValue(entry.netCoins, locale) })}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingStart: 50 }}>
          <AppText variant="small" color={colors.muted}>
            {rate !== null
              ? `${t('earnings.commission')}: ${(rate / 100).toFixed(2)}%`
              : t('wallet.commissionPending')}
          </AppText>
          {entry.usdPerCoinMicros === null ? (
            <AppText variant="small" color={colors.muted}>· {t('wallet.fxPending')}</AppText>
          ) : null}
        </View>
      </Pressable>
      <Divider last={last} />
    </>
  );
}

export function WithdrawalRow({
  withdrawal,
  last = false,
  onPress,
}: {
  withdrawal: Withdrawal;
  last?: boolean;
  onPress?: () => void;
}) {
  const { locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  // Ödemesi yapılan (completed) çekimler cüzdanda yeşil görünür: para
  // hesaba ulaştı/ gönderildi anlamı kullanıcı için net bir onay işareti.
  const completed = withdrawal.status === 'completed';
  const descriptor = snapshotDestination(withdrawal.payoutSnapshot);

  return (
    <>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.md,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.md,
            backgroundColor: completed ? v.successSoft : v.soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={completed ? 'checkmark-circle-outline' : 'cash-outline'}
            size={17}
            color={completed ? v.success : SIGO_BRAND.primary}
          />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText
            variant="body"
            style={{ fontWeight: '700', color: completed ? v.success : undefined }}
          >
            {completed ? '+' : ''}
            {formatUsd(withdrawal.amountMinor, locale)}
          </AppText>
          <AppText
            variant="small"
            color={completed ? v.success : colors.muted}
            numberOfLines={1}
          >
            {descriptor}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            #{shortRef(withdrawal.id)} · {formatDateTimeValue(withdrawal.requestedAt, locale)}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <WithdrawalStatusBadge status={withdrawal.status} />
          {onPress ? (
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.muted} />
          ) : null}
        </View>
      </Pressable>
      <Divider last={last} />
    </>
  );
}
