import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinCallCharge } from '@/features/coins/api';
import type { CoinTransaction, CoinWallet } from '@/features/coins/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatDateTimeValue, formatNumberValue } from '@/i18n/formatting';
import {
  giftDisplayName,
  recipientDisplayName,
  sentGiftContextLabelKey,
  type SentGift,
} from '../api';
import { shareSentGiftsStatementPdf } from '../walletPdf';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';
import {
  COIN_ENTRY_ICONS,
  COIN_ENTRY_LABEL_KEYS,
  COIN_STATUS_KEYS,
  shortRef,
} from '../ui';
import { PrivatePhotoBreakdownLine } from './WalletRows';
import { WalletEmpty, WalletExportButton } from './WalletUi';

function SpentRow({
  entry,
  charge,
  last,
  onPress,
}: {
  entry: CoinTransaction;
  charge: CoinCallCharge | null;
  last: boolean;
  onPress: () => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  const reversed = entry.status === 'reversed';
  const minutes = charge ? Math.max(1, Math.round(charge.billedSeconds / 60)) : null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'flex-start',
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
            backgroundColor: v.soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={COIN_ENTRY_ICONS[entry.entryType]}
            size={17}
            color={SIGO_BRAND.primary}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" color={v.ink} style={{ fontWeight: '600' }} numberOfLines={1}>
            {t(COIN_ENTRY_LABEL_KEYS[entry.entryType])}
          </AppText>
          <AppText variant="small" color={v.muted} numberOfLines={1}>
            {formatDateTimeValue(entry.createdAt, locale)}
            {entry.callChargeId
              ? ` · ${t('wallet.relatedCall', { id: shortRef(entry.callChargeId) })}`
              : entry.paymentId
                ? ` · ${t('wallet.relatedPayment', { id: shortRef(entry.paymentId) })}`
                : ''}
          </AppText>
          {minutes !== null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="time-outline" size={11} color={v.inkSecondary} />
              <AppText variant="small" color={v.inkSecondary}>
                {t('wallet.spent.duration', { minutes })}
              </AppText>
            </View>
          ) : null}
          <PrivatePhotoBreakdownLine entry={entry} />
          {reversed ? (
            <Badge label={t(COIN_STATUS_KEYS[entry.status])} tone="warning" />
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <AppText
            variant="heading"
            color={reversed ? v.muted : v.ink}
            style={{ textDecorationLine: reversed ? 'line-through' : 'none' }}
          >
            {formatNumberValue(entry.delta, locale)}
          </AppText>
          <AppText variant="small" color={v.muted}>
            {t('wallet.coinUnit')}
          </AppText>
        </View>
        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={14}
          color={v.muted}
          style={{ marginTop: 12 }}
        />
      </Pressable>
      <View
        style={{
          height: 1,
          backgroundColor: v.border,
          marginStart: 50,
          display: last ? 'none' : 'flex',
        }}
      />
    </>
  );
}

function SentGiftRow({ gift, last }: { gift: SentGift; last: boolean }) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  const reversed = gift.status === 'reversed';
  const quantitySuffix =
    gift.quantity > 1 ? ` × ${formatNumberValue(gift.quantity, locale)}` : '';

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing.md,
          paddingVertical: spacing.md,
        }}
      >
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
          <Ionicons name="gift-outline" size={17} color={SIGO_BRAND.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" color={v.ink} style={{ fontWeight: '600' }} numberOfLines={1}>
            {giftDisplayName(gift, locale)}
            {quantitySuffix}
          </AppText>
          <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
            {recipientDisplayName(gift.recipient)} · {t(sentGiftContextLabelKey(gift.context))}
          </AppText>
          <AppText variant="small" color={v.muted} numberOfLines={1}>
            {formatDateTimeValue(gift.createdAt, locale)}
          </AppText>
          {reversed ? (
            <Badge label={t('wallet.sentGifts.reversed')} tone="warning" />
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <AppText
            variant="heading"
            color={reversed ? v.muted : v.ink}
            style={{ textDecorationLine: reversed ? 'line-through' : 'none' }}
          >
            {formatNumberValue(gift.totalCoins, locale)}
          </AppText>
          <AppText variant="small" color={v.muted}>
            {t('wallet.coinUnit')}
          </AppText>
        </View>
      </View>
      <View
        style={{
          height: 1,
          backgroundColor: v.border,
          marginStart: 50,
          display: last ? 'none' : 'flex',
        }}
      />
    </>
  );
}

const SENT_GIFTS_PAGE = 20;

export function SpentTab({
  wallet,
  transactions,
  callCharges,
  sentGifts,
  sentGiftsReady,
  sentGiftsError,
  onRetrySentGifts,
  onPressEntry,
}: {
  wallet: CoinWallet;
  transactions: CoinTransaction[];
  callCharges: Record<string, CoinCallCharge>;
  sentGifts: SentGift[];
  sentGiftsReady: boolean;
  sentGiftsError: TranslationKey | null;
  onRetrySentGifts: () => void;
  onPressEntry: (entry: CoinTransaction) => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const [visibleGifts, setVisibleGifts] = useState(SENT_GIFTS_PAGE);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const shownGifts = sentGifts.slice(0, visibleGifts);
  const hasMoreGifts = sentGifts.length > shownGifts.length;

  async function handleExportPdf() {
    if (exporting || sentGifts.length === 0) return;
    setExporting(true);
    setExportError(false);
    try {
      await shareSentGiftsStatementPdf({
        t,
        locale,
        isRTL,
        transactions: sentGifts,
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
      <View
        style={{
          backgroundColor: v.soft,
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
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: v.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="trending-down" size={17} color={SIGO_BRAND.primary} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="heading" color={v.ink}>
              {t('wallet.spent.title')}
            </AppText>
            <AppText variant="small" color={v.inkSecondary}>
              {t('wallet.spent.subtitle')}
            </AppText>
          </View>
        </View>

        <View style={{ gap: 1 }}>
          <AppText variant="small" color={v.inkSecondary}>
            {t('wallet.spent.totalSpent')}
          </AppText>
          <AppText variant="display" color={v.ink}>
            {formatNumberValue(wallet.spentCoins, locale)}
          </AppText>
        </View>

        <AppText variant="small" color={v.muted}>
          {t('wallet.bonusNote')}
        </AppText>
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.sentGifts.title')}
          </AppText>
          <AppText variant="small" color={v.muted}>
            {formatNumberValue(sentGifts.length, locale)}
          </AppText>
          {sentGifts.length > 0 ? (
            <WalletExportButton
              label={t('wallet.pdf.button')}
              busy={exporting}
              onPress={() => void handleExportPdf()}
            />
          ) : null}
        </View>
        {exportError ? <Notice tone="error" message={t('wallet.pdf.failed')} /> : null}

        {!sentGiftsReady && sentGifts.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
            <ActivityIndicator color={SIGO_BRAND.primary} />
          </View>
        ) : sentGiftsError ? (
          <View style={{ gap: spacing.sm }}>
            <Notice tone="error" message={t(sentGiftsError)} />
            <Pressable accessibilityRole="button" onPress={onRetrySentGifts} hitSlop={8}>
              <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                {t('common.retry')}
              </AppText>
            </Pressable>
            {shownGifts.length > 0 ? (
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
                {shownGifts.map((gift, index) => (
                  <SentGiftRow
                    key={gift.id}
                    gift={gift}
                    last={index === shownGifts.length - 1}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : sentGifts.length === 0 ? (
          <WalletEmpty
            icon="gift-outline"
            title={t('wallet.sentGifts.emptyTitle')}
            body={t('wallet.sentGifts.emptyBody')}
          />
        ) : (
          <>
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
              {shownGifts.map((gift, index) => (
                <SentGiftRow
                  key={gift.id}
                  gift={gift}
                  last={index === shownGifts.length - 1}
                />
              ))}
            </View>
            {hasMoreGifts ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setVisibleGifts((count) => count + SENT_GIFTS_PAGE)}
                hitSlop={8}
                style={({ pressed }) => ({
                  alignSelf: 'center',
                  paddingVertical: spacing.xs,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                  {t('wallet.history.loadMore')}
                </AppText>
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.historyTitle')}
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
              <SpentRow
                key={entry.id}
                entry={entry}
                charge={entry.callChargeId ? callCharges[entry.callChargeId] ?? null : null}
                last={index === transactions.length - 1}
                onPress={() => onPressEntry(entry)}
              />
            ))}
          </View>
        ) : (
          <WalletEmpty
            icon="trending-down-outline"
            title={t('wallet.spent.emptyTitle')}
            body={t('wallet.spent.emptyBody')}
          />
        )}
      </View>
    </View>
  );
}
