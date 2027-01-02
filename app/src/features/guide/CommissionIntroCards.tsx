import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { formatUsdMinor } from '@/features/coins/packages';
import { useI18n } from '@/i18n';
import {
  cadenceKey,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  formatCoinValue,
  formatPercentBps,
  guidePackageName,
  payoutDateIso,
} from './format';
import { computeCallExample, computeGiftExample, type PlatformGuide } from './types';

const ACCENT_PINK = '#FF4D8D';
const ACCENT_VIOLET = '#A78BFA';
const ACCENT_MINT = '#3DDC97';
const ACCENT_GOLD = '#FFD166';
const ACCENT_CYAN = '#22D3EE';
const SURFACE = '#14161F';
const PANEL = 'rgba(255,255,255,0.045)';

interface CommissionIntroCardsProps {
  guide: PlatformGuide;
  /** intro: ilk kez otomatik gösterim; review: Ayarlar'dan yeniden görüntüleme. */
  mode?: 'intro' | 'review';
  onClose: () => void;
  onComplete: () => void;
}

interface IntroCard {
  id: string;
  accent: string;
  title: string;
  body: string;
  content: ReactNode;
}

/**
 * Yeni üyelere platform komisyonlarının güncel halini anlatan modern, tam
 * ekran tanıtım kartları. İçerik sunucudan gelen `PlatformGuide` ile çizilir;
 * oran veya kural değiştiğinde kartlar da bir sonraki okumada güncellenir.
 *
 * Tasarım düz koyu zemin üzerinde sade kartlardan oluşur; kart başlıklarının
 * üstünde ikon yer almaz, vurgu yalnızca renk ve tipografiyle verilir.
 *
 * Son karttaki "Anladım" onComplete'i tetikler (okundu işaretlenir). Erken
 * kapatma yalnızca kapatır; kartlar bir sonraki açılışta yeniden gösterilir.
 */
export function CommissionIntroCards({
  guide,
  mode = 'intro',
  onClose,
  onComplete,
}: CommissionIntroCardsProps) {
  const { t, locale, formatNumber, formatLongDate, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [direction, setDirection] = useState(1);
  const [enter] = useState(() => new Animated.Value(1));
  const [step] = useState(() => new Animated.Value(1));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReducedMotion)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [enter, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      step.setValue(1);
      return;
    }
    step.setValue(0);
    Animated.timing(step, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, reducedMotion, step]);

  const sharePercent = formatPercentBps(guide.creatorShareBps, locale);
  const commissionPercent = formatPercentBps(guide.callCommissionBps, locale);
  const giftRecipientPercent = formatPercentBps(guide.giftRecipientBps, locale);
  const giftPlatformPercent = formatPercentBps(guide.giftCommissionBps, locale);
  const coinValue = formatCoinValue(guide.usdPerCoinMicros, locale);

  const examplePrice = Math.min(
    guide.maxCallPrice,
    Math.max(guide.minCallPrice, Math.round((guide.minCallPrice + guide.maxCallPrice) / 2))
  );
  const callExample = computeCallExample(guide, examplePrice);
  const giftExample = computeGiftExample(guide, 100);

  const tiers = guide.packageCommissionTiers;
  const referral =
    guide.referral &&
    (guide.referral.purchaseRewardMinor > 0 || guide.referral.saleRewardMinor > 0)
      ? guide.referral
      : null;

  const payoutIso = payoutDateIso(guide);
  const payoutDateText = payoutIso ? formatLongDate(payoutIso) : '—';
  const minWithdrawalText = formatUsdMinor(guide.minWithdrawalMinor ?? 0, locale);
  const cryptoAssets = guide.cryptoAssets.map(cryptoAssetLabel).join(', ');
  const cryptoNetworks = guide.cryptoNetworks.map(cryptoNetworkLabel).join(', ');
  const hasCrypto =
    guide.cryptoPayoutsEnabled && cryptoAssets.length > 0 && cryptoNetworks.length > 0;

  const cards: IntroCard[] = [];

  cards.push({
    id: 'summary',
    accent: ACCENT_GOLD,
    title: t('guide.cards.s1Title'),
    body: t('guide.cards.s1Body'),
    content: (
      <View style={styles.stack}>
        <SplitBar
          title={t('guide.rate.callCommission')}
          leftLabel={t('guide.cards.youShare', { percent: sharePercent })}
          leftBps={guide.creatorShareBps}
          leftColor={ACCENT_MINT}
          rightLabel={t('guide.cards.sigoShare', { percent: commissionPercent })}
          rightBps={guide.callCommissionBps}
          rightColor={ACCENT_PINK}
        />
        <SplitBar
          title={t('guide.rate.giftSplit')}
          leftLabel={t('guide.cards.youShare', { percent: giftRecipientPercent })}
          leftBps={guide.giftRecipientBps}
          leftColor={ACCENT_GOLD}
          rightLabel={t('guide.cards.sigoShare', { percent: giftPlatformPercent })}
          rightBps={guide.giftCommissionBps}
          rightColor={ACCENT_VIOLET}
        />
        <View style={styles.valuePill}>
          <AppText variant="caption" color={colors.lobbyTextSecondary} style={{ flex: 1 }}>
            {t('guide.rate.coinValueHint', { amount: coinValue })}
          </AppText>
        </View>
      </View>
    ),
  });

  cards.push({
    id: 'calls',
    accent: ACCENT_PINK,
    title: t('guide.cards.s2Title'),
    body: t('guide.cards.s2Body', {
      minPrice: formatNumber(guide.minCallPrice),
      maxPrice: formatNumber(guide.maxCallPrice),
      commission: commissionPercent,
      share: sharePercent,
    }),
    content: (
      <View style={styles.stack}>
        <View style={styles.statRow}>
          <StatTile
            label={t('guide.cards.s2Gross')}
            value={t('guide.cards.coinPerMin', {
              count: formatNumber(callExample.priceCoins),
            })}
            sub={formatUsdMinor(callExample.grossMinor, locale)}
            tone="#FFFFFF"
          />
          <StatTile
            label={t('guide.cards.s2Fee')}
            value={t('guide.cards.coinAmount', {
              count: formatNumber(callExample.commissionCoins),
            })}
            sub={formatUsdMinor(callExample.commissionMinor, locale)}
            tone={ACCENT_PINK}
          />
          <StatTile
            label={t('guide.cards.s2Net')}
            value={t('guide.cards.coinAmount', { count: formatNumber(callExample.netCoins) })}
            sub={t('guide.cards.perMinUsd', {
              amount: formatUsdMinor(callExample.netMinor, locale),
            })}
            tone={ACCENT_MINT}
          />
        </View>
        <AppText variant="small" color={colors.lobbyTextMuted} style={styles.note}>
          {t('guide.cards.s2ExampleNote', {
            gross: formatUsdMinor(callExample.grossMinor, locale),
            percent: commissionPercent,
            net: formatUsdMinor(callExample.netMinor, locale),
          })}
        </AppText>
      </View>
    ),
  });

  cards.push({
    id: 'gifts',
    accent: ACCENT_GOLD,
    title: t('guide.cards.s3Title'),
    body: t('guide.cards.s3Body', {
      recipient: giftRecipientPercent,
      platform: giftPlatformPercent,
    }),
    content: (
      <View style={styles.stack}>
        <SplitBar
          title={t('guide.rate.giftSplit')}
          leftLabel={t('guide.cards.youShare', { percent: giftRecipientPercent })}
          leftBps={guide.giftRecipientBps}
          leftColor={ACCENT_GOLD}
          rightLabel={t('guide.cards.sigoShare', { percent: giftPlatformPercent })}
          rightBps={guide.giftCommissionBps}
          rightColor={ACCENT_VIOLET}
        />
        <View style={styles.exampleRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="caption" color={colors.lobbyText} style={{ fontWeight: '700' }}>
              {t('guide.cards.s3ExampleLabel', { coins: formatNumber(giftExample.coins) })}
            </AppText>
            <AppText variant="small" color={colors.lobbyTextMuted}>
              {t('guide.cards.s3ExampleGross', {
                gross: formatUsdMinor(giftExample.grossMinor, locale),
              })}
            </AppText>
          </View>
          <AppText variant="heading" color={ACCENT_GOLD} style={styles.exampleValue}>
            {formatUsdMinor(giftExample.netMinor, locale)}
          </AppText>
        </View>
      </View>
    ),
  });

  if (tiers.length > 0) {
    cards.push({
      id: 'packages',
      accent: ACCENT_CYAN,
      title: t('guide.cards.s4Title'),
      body: t('guide.cards.s4Body'),
      content: (
        <View style={styles.stack}>
          <View style={styles.listCard}>
            {tiers.map((tier, tierIndex) => (
              <View
                key={tier.code}
                style={[
                  styles.tierRow,
                  tierIndex > 0
                    ? { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' }
                    : null,
                ]}
              >
                <AppText variant="caption" color={colors.lobbyText} style={{ flex: 1 }}>
                  {t('guide.cards.s4Row', { name: guidePackageName(t, tier) })}
                </AppText>
                <AppText variant="caption" color={ACCENT_CYAN} style={styles.amountText}>
                  +{formatUsdMinor(tier.commissionMinor, locale)}
                </AppText>
              </View>
            ))}
          </View>
          <AppText variant="small" color={colors.lobbyTextMuted} style={styles.note}>
            {t('guide.cards.s4Note')}
          </AppText>
        </View>
      ),
    });
  }

  if (referral) {
    cards.push({
      id: 'referral',
      accent: ACCENT_MINT,
      title: t('guide.cards.s5Title'),
      body: t('guide.cards.s5Body'),
      content: (
        <View style={styles.stack}>
          {referral.purchaseRewardMinor > 0 ? (
            <RewardTile
              amount={`+${formatUsdMinor(referral.purchaseRewardMinor, locale)}`}
              label={t('guide.cards.s5PurchaseLabel', {
                min: formatUsdMinor(referral.minPurchaseMinor, locale),
              })}
            />
          ) : null}
          {referral.saleRewardMinor > 0 ? (
            <RewardTile
              amount={`+${formatUsdMinor(referral.saleRewardMinor, locale)}`}
              label={t('guide.cards.s5SaleLabel', {
                min: formatUsdMinor(referral.minSaleMinor, locale),
              })}
            />
          ) : null}
          <AppText variant="small" color={colors.lobbyTextMuted} style={styles.note}>
            {t('guide.cards.s5Note', {
              hours: formatNumber(referral.rewardHoldHours),
            })}
          </AppText>
        </View>
      ),
    });
  }

  cards.push({
    id: 'withdraw',
    accent: ACCENT_VIOLET,
    title: t('guide.cards.s6Title'),
    body: t('guide.cards.s6Body', {
      days: formatNumber(guide.membershipDaysRequired),
      min: minWithdrawalText,
    }),
    content: (
      <View style={styles.stack}>
        <View style={styles.listCard}>
          <InfoRow text={t('guide.cards.s6Min', { amount: minWithdrawalText })} />
          <InfoRow
            text={t('guide.cards.s6Schedule', {
              cadence: t(cadenceKey(guide.payoutCadence)),
              date: payoutDateText,
            })}
          />
          <InfoRow
            text={t('guide.cards.s6Speed', {
              hours: formatNumber(guide.earningsHoldHours),
            })}
          />
          <InfoRow
            text={t('guide.cards.s6Membership', {
              days: formatNumber(guide.membershipDaysRequired),
            })}
          />
          {hasCrypto ? (
            <InfoRow
              text={t('guide.cards.s6Crypto', {
                assets: cryptoAssets,
                networks: cryptoNetworks,
              })}
            />
          ) : null}
        </View>
        {mode === 'review' ? (
          <AppText variant="small" color={colors.lobbyTextMuted} style={styles.note}>
            {t('guide.footerNote')}
          </AppText>
        ) : null}
      </View>
    ),
  });

  const total = cards.length;
  const safeIndex = Math.min(index, total - 1);
  const card = cards[safeIndex];
  const isLast = safeIndex === total - 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === safeIndex) return;
    setDirection(next > safeIndex ? 1 : -1);
    setIndex(next);
  };

  const handlePrimary = () => {
    if (isLast) {
      onComplete();
      return;
    }
    goTo(safeIndex + 1);
  };

  const cardTranslateX = step.interpolate({
    inputRange: [0, 1],
    outputRange: [direction * (isRTL ? -24 : 24), 0],
  });
  const cardScale = step.interpolate({
    inputRange: [0, 1],
    outputRange: [0.98, 1],
  });

  return (
    <Animated.View style={[styles.root, { opacity: enter }]} accessibilityViewIsModal>
      <View
        style={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14) + 8,
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        <View
          style={[
            styles.topBar,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          <AppText style={styles.eyebrowText}>{t('guide.cards.eyebrow')}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('guide.cards.close')}
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.65 } : null]}
          >
            <Ionicons name="close" size={20} color={colors.lobbyText} />
          </Pressable>
        </View>

        <View style={styles.progressWrap}>
          <View
            style={[
              styles.progressRow,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            {cards.map((item, itemIndex) => (
              <View key={item.id} style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: itemIndex <= safeIndex ? '100%' : '0%',
                      backgroundColor: itemIndex <= safeIndex ? card.accent : 'transparent',
                    },
                  ]}
                />
              </View>
            ))}
          </View>
          <AppText variant="small" color={colors.lobbyTextMuted} style={styles.stepLabel}>
            {t('guide.cards.step', {
              current: formatNumber(safeIndex + 1),
              total: formatNumber(total),
            })}
          </AppText>
        </View>

        <Animated.View
          style={[
            styles.cardArea,
            { opacity: step, transform: [{ translateX: cardTranslateX }, { scale: cardScale }] },
          ]}
        >
          <View style={styles.cardInner}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.cardScroll}
              bounces={false}
            >
              <View style={[styles.accentBar, { backgroundColor: card.accent }]} />
              <AppText style={styles.cardTitle}>{card.title}</AppText>
              <AppText style={styles.cardBody}>{card.body}</AppText>
              {card.content}
            </ScrollView>
          </View>
        </Animated.View>

        <View style={styles.footer}>
          {isLast ? (
            <AppText variant="small" color={colors.lobbyTextMuted} style={styles.reviewHint}>
              {t('guide.cards.reviewHint')}
            </AppText>
          ) : null}
          <View
            style={[
              styles.footerRow,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            {safeIndex > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => goTo(safeIndex - 1)}
                style={({ pressed }) => [styles.backButton, pressed ? { opacity: 0.7 } : null]}
              >
                <AppText variant="heading" color={colors.lobbyText} style={styles.buttonLabel}>
                  {t('guide.cards.back')}
                </AppText>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handlePrimary}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: isLast ? ACCENT_GOLD : '#FFFFFF' },
                pressed ? { opacity: 0.85 } : null,
              ]}
            >
              <AppText variant="heading" color="#0B0C12" style={styles.buttonLabel}>
                {isLast ? t('guide.cards.done') : t('guide.cards.next')}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

function SplitBar({
  title,
  leftLabel,
  leftBps,
  leftColor,
  rightLabel,
  rightBps,
  rightColor,
}: {
  title: string;
  leftLabel: string;
  leftBps: number;
  leftColor: string;
  rightLabel: string;
  rightBps: number;
  rightColor: string;
}) {
  const leftFlex = Math.max(1, leftBps);
  const rightFlex = Math.max(1, rightBps);
  return (
    <View style={styles.splitBlock}>
      <AppText variant="small" color={colors.lobbyTextSecondary} style={styles.splitTitle}>
        {title}
      </AppText>
      <View style={styles.splitTrack}>
        <View style={{ flex: leftFlex, backgroundColor: leftColor }} />
        <View style={{ flex: rightFlex, backgroundColor: rightColor }} />
      </View>
      <View style={styles.splitLabels}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: leftColor }]} />
          <AppText variant="small" color={colors.lobbyText}>
            {leftLabel}
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: rightColor }]} />
          <AppText variant="small" color={colors.lobbyTextSecondary}>
            {rightLabel}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function StatTile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: string;
}) {
  return (
    <View style={styles.statTile}>
      <AppText variant="small" color={colors.lobbyTextMuted} style={styles.statLabel}>
        {label}
      </AppText>
      <AppText variant="heading" color={tone} style={styles.statValue}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.lobbyTextMuted}>
        {sub}
      </AppText>
    </View>
  );
}

function RewardTile({ amount, label }: { amount: string; label: string }) {
  return (
    <View style={styles.rewardTile}>
      <AppText variant="small" color={colors.lobbyTextMuted} style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText variant="heading" color={ACCENT_MINT} style={styles.rewardTitle}>
        {amount}
      </AppText>
    </View>
  );
}

function InfoRow({ text }: { text: string }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoDot} />
      <AppText variant="caption" color={colors.lobbyText} style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0C12',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: colors.lobbyTextMuted,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  progressWrap: {
    marginTop: 18,
    gap: 8,
  },
  progressRow: {
    gap: 6,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  stepLabel: {
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  cardArea: {
    flex: 1,
    marginTop: 16,
  },
  cardInner: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  cardScroll: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 22,
    gap: 12,
  },
  accentBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  cardTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: colors.lobbyText,
    letterSpacing: -0.5,
  },
  cardBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.lobbyTextSecondary,
  },
  stack: {
    gap: 12,
    marginTop: 4,
  },
  note: {
    lineHeight: 18,
  },
  splitBlock: {
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: PANEL,
  },
  splitTitle: {
    fontWeight: '700',
  },
  splitTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  splitLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  valuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: PANEL,
  },
  statRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statTile: {
    flex: 1,
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 11,
    borderRadius: 14,
    backgroundColor: PANEL,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 15,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: PANEL,
  },
  exampleValue: {
    fontSize: 19,
    fontWeight: '800',
  },
  listCard: {
    borderRadius: 16,
    backgroundColor: PANEL,
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
  },
  amountText: {
    fontWeight: '800',
  },
  rewardTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: PANEL,
  },
  rewardTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
  },
  infoDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: ACCENT_VIOLET,
    marginTop: 7,
  },
  footer: {
    paddingTop: 16,
    gap: 10,
  },
  reviewHint: {
    textAlign: 'center',
    lineHeight: 17,
  },
  footerRow: {
    gap: 10,
  },
  backButton: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  primaryButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
});
