import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { formatUsd } from '@/features/earnings/format';
import type { EarningsTransaction } from '@/features/earnings/types';
import { EarningsStatusBadge } from '@/features/earnings/ui';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import { giftDisplayName, sentGiftContextLabelKey } from '../api';
import type { EarningContext } from '../earningsContext';
import { EARNINGS_ENTRY_ICONS, EARNINGS_ENTRY_LABEL_KEYS } from '../ui';
import { walletVisuals } from '../walletVisuals';

/**
 * Cüzdan akışındaki kazanç satırı: karşı taraf (kimle görüştü / kim hediye etti),
 * arama süresi ya da hediye adı, brüt → platform kesintisi → net dökümü.
 */
export function ActivityEarningRow({
  entry,
  context,
  last = false,
  onPress,
}: {
  entry: EarningsTransaction;
  context: EarningContext | null;
  last?: boolean;
  onPress?: () => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const counterpart = context?.counterpart ?? null;
  const call = context?.call ?? null;
  const gift = context?.gift ?? null;

  const hasIdentity = Boolean(
    counterpart && (counterpart.name || counterpart.username || counterpart.avatarUrl)
  );
  const personName =
    counterpart?.name?.trim() ||
    (counterpart?.username ? `@${counterpart.username}` : '') ||
    t('wallet.home.unknownPerson');
  const title = counterpart ? personName : t(EARNINGS_ENTRY_LABEL_KEYS[entry.entryType]);

  const rawGiftName = gift
    ? giftDisplayName({ giftNameTr: gift.nameTr, giftNameEn: gift.nameEn }, locale)
    : '';
  const giftName = rawGiftName && rawGiftName !== '—' ? rawGiftName : t('wallet.home.giftFallback');

  let detail: string | null = null;
  if (gift) {
    const quantity = gift.quantity > 1 ? ` × ${formatNumberValue(gift.quantity, locale)}` : '';
    detail = `${giftName}${quantity} · ${t(sentGiftContextLabelKey(gift.context))}`;
  } else if (call) {
    const minutes = Math.max(1, Math.round(call.billedSeconds / 60));
    detail = t('wallet.spent.duration', { minutes });
  }

  const hasMinorBreakdown = entry.grossMinor !== null && entry.commissionMinor !== null;
  const breakdown = hasMinorBreakdown
    ? t('wallet.home.breakdown', {
        gross: formatUsd(entry.grossMinor ?? 0, locale),
        fee: formatUsd(entry.commissionMinor ?? 0, locale),
      })
    : `${t('wallet.grossCoins', { coins: formatNumberValue(entry.grossCoins, locale) })} · ${t(
        'wallet.commissionCoins',
        { coins: formatNumberValue(entry.commissionCoins, locale) }
      )}`;

  return (
    <>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => ({
          paddingVertical: spacing.md,
          gap: 6,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {hasIdentity && counterpart ? (
            <Avatar
              uri={counterpart.avatarUrl}
              name={counterpart.name || counterpart.username}
              size={44}
              userId={counterpart.id}
            />
          ) : (
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.full,
                backgroundColor: v.soft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name={EARNINGS_ENTRY_ICONS[entry.entryType]}
                size={19}
                color={SIGO_BRAND.primary}
              />
            </View>
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" color={v.ink} style={{ fontWeight: '600' }} numberOfLines={1}>
              {title}
            </AppText>
            {detail ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons
                  name={EARNINGS_ENTRY_ICONS[entry.entryType]}
                  size={12}
                  color={v.inkSecondary}
                />
                <AppText
                  variant="small"
                  color={v.inkSecondary}
                  numberOfLines={1}
                  style={{ flex: 1 }}
                >
                  {detail}
                </AppText>
              </View>
            ) : null}
            <AppText variant="small" color={v.muted} numberOfLines={1}>
              {formatDateTimeValue(entry.createdAt, locale)}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            <AppText
              variant="heading"
              color={entry.netMinor === null ? v.muted : v.ink}
              numberOfLines={1}
            >
              {entry.netMinor === null ? '—' : formatUsd(entry.netMinor, locale)}
            </AppText>
            <EarningsStatusBadge status={entry.status} />
          </View>
          {onPress ? (
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={14}
              color={v.muted}
            />
          ) : null}
        </View>
        <AppText variant="small" color={v.muted} numberOfLines={1} style={{ paddingStart: 56 }}>
          {breakdown}
        </AppText>
      </Pressable>
      <View
        style={{
          height: 1,
          backgroundColor: v.border,
          marginStart: 56,
          display: last ? 'none' : 'flex',
        }}
      />
    </>
  );
}
