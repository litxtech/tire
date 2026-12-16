import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinCallCharge } from '@/features/coins/api';
import type { CoinTransaction } from '@/features/coins/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import { walletVisuals } from '../walletVisuals';
import {
  COIN_ENTRY_LABEL_KEYS,
  COIN_KIND_KEYS,
  COIN_STATUS_KEYS,
  shortRef,
} from '../ui';

function DetailRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: spacing.md,
        paddingVertical: spacing.sm,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: v.border,
      }}
    >
      <AppText variant="small" color={v.inkSecondary} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
      <AppText
        variant="caption"
        color={v.ink}
        style={{ flex: 1, textAlign: 'right', fontWeight: '600' }}
      >
        {value}
      </AppText>
    </View>
  );
}

export function TransactionDetailSheet({
  entry,
  charge,
  onClose,
}: {
  entry: CoinTransaction | null;
  charge: CoinCallCharge | null;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  if (!entry) return null;

  const positive = entry.delta > 0;
  const reversed = entry.status === 'reversed';
  const minutes = charge ? Math.max(1, Math.round(charge.billedSeconds / 60)) : null;
  const reference = entry.callChargeId
    ? t('wallet.relatedCall', { id: shortRef(entry.callChargeId) })
    : entry.paymentId
      ? t('wallet.relatedPayment', { id: shortRef(entry.paymentId) })
      : '—';

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={{ flex: 1, backgroundColor: 'rgba(42,10,24,0.42)', justifyContent: 'flex-end' }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            backgroundColor: v.card,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xxl,
            gap: spacing.sm,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 42,
              height: 4,
              borderRadius: 2,
              backgroundColor: v.border,
              marginBottom: spacing.sm,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
              {t('wallet.detail.title')}
            </AppText>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={20} color={v.muted} />
            </Pressable>
          </View>

          <View style={{ alignItems: 'center', gap: 2, paddingVertical: spacing.md }}>
            <AppText
              variant="display"
              color={reversed ? v.muted : positive ? SIGO_BRAND.primary : v.ink}
            >
              {positive ? '+' : ''}
              {formatNumberValue(entry.delta, locale)}
            </AppText>
            <AppText variant="caption" color={v.inkSecondary}>
              {t(COIN_ENTRY_LABEL_KEYS[entry.entryType])} · {t('wallet.coinUnit')}
            </AppText>
          </View>

          <DetailRow label={t('wallet.detail.date')} value={formatDateTimeValue(entry.createdAt, locale)} />
          <DetailRow
            label={t('wallet.detail.kind')}
            value={t(COIN_KIND_KEYS[entry.coinKind])}
          />
          <DetailRow label={t('wallet.detail.reference')} value={reference} />
          {entry.privatePhoto ? (
            <>
              <DetailRow
                label={t('privatePhotos.sell.buyerPays')}
                value={`${formatNumberValue(entry.privatePhoto.priceCoins, locale)} ${t('wallet.coinUnit')}`}
              />
              <DetailRow
                label={
                  entry.privatePhoto.role === 'seller'
                    ? t('wallet.privatePhoto.yourShare')
                    : t('wallet.privatePhoto.creatorShare')
                }
                value={`${formatNumberValue(entry.privatePhoto.sellerCoins, locale)} ${t('wallet.coinUnit')}`}
              />
              <DetailRow
                label={t('wallet.privatePhoto.platformShare')}
                value={`${formatNumberValue(entry.privatePhoto.commissionCoins, locale)} ${t('wallet.coinUnit')}`}
              />
            </>
          ) : null}
          {minutes !== null ? (
            <DetailRow
              label={t('earnings.detail.duration')}
              value={t('wallet.spent.duration', { minutes })}
            />
          ) : null}
          <DetailRow
            label={t('wallet.detail.balanceAfter')}
            value={formatNumberValue(entry.balanceAfter, locale)}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.md,
              paddingVertical: spacing.sm,
            }}
          >
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.detail.status')}
            </AppText>
            <Badge
              label={t(COIN_STATUS_KEYS[entry.status])}
              tone={reversed ? 'warning' : 'success'}
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              backgroundColor: v.soft,
              borderRadius: radius.md,
              padding: spacing.md,
              marginTop: spacing.xs,
            }}
          >
            <Ionicons name="shield-checkmark-outline" size={15} color={SIGO_BRAND.primary} />
            <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
              {t('wallet.detail.note')}
            </AppText>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
