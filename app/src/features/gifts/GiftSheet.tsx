import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  type ComponentProps,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import type { CoinWallet } from '@/features/coins/types';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { giftErrorMessage } from './api';
import {
  GIFT_BY_ID,
  GIFT_COLLECTION_KEYS,
  GIFT_COLLECTIONS,
  GIFT_IMAGES,
  GIFT_NAME_KEYS,
  GIFT_RARITY_COLORS,
  GIFT_RARITY_KEYS,
  GIFTS,
} from './catalog';
import type { GiftCollection, GiftDefinition, GiftId } from './types';

interface GiftSheetProps {
  visible: boolean;
  wallet: CoinWallet | null;
  onClose: () => void;
  /**
   * `targetUserId` yalnÄ±zca Ã§ok yÃ¼zlÃ¼ yayÄ±nlarda dolar: null ise sunucu
   * Ã¶dÃ¼lÃ¼ ekrandaki yÃ¼zler arasÄ±nda yarÄ± yarÄ±ya bÃ¶ler.
   */
  onSend: (giftId: string, quantity: number, targetUserId?: string | null) => Promise<void>;
  onOpenCoinShop: () => void;
  /** Ã‡aÄŸrÄ± ve gÃ¶nderi akÄ±ÅŸlarÄ± farklÄ± alt baÅŸlÄ±k gÃ¶sterir; null satÄ±rÄ± gizler. */
  subtitleKey?: TranslationKey | null;
  /** Ekranda iki yÃ¼z varsa kullanÄ±cÄ± Ã¶dÃ¼lÃ¼ tek yÃ¼ze yÃ¶nlendirebilir. */
  targets?: GiftTarget[] | null;
}

/** Hediye kartÄ±ndaki hedef seÃ§ici: etiketler Ã§aÄŸÄ±ran ekranÄ±n dilindedir. */
export interface GiftTarget {
  userId: string;
  name: string;
  /** "YayÄ±ncÄ±"/"Konuk" gibi kÄ±sa nitelik; yoksa yalnÄ±zca isim gÃ¶sterilir. */
  tag?: string | null;
  avatarUrl?: string | null;
}

const MAX_QUANTITY = 10;
/** Tek dokunuÅŸla seÃ§ilebilen Ã§arpanlar; ince ayar iÃ§in +/- yine durur. */
const QUICK_QUANTITIES = [1, 3, 5, 10] as const;
const CARD_GAP = 8;
const SHEET_PADDING = spacing.lg;
const OPEN_OFFSET = 26;

const BRAND_PINK = '#FF3DC8';
const BRAND_VIOLET = '#A855F7';
const COIN_TEXT = '#F6E3B4';

export function GiftSheet({
  visible,
  wallet,
  onClose,
  onSend,
  onOpenCoinShop,
  subtitleKey = 'gifts.sheet.subtitle',
  targets = null,
}: GiftSheetProps) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [selectedId, setSelectedId] = useState<GiftId>('ruby_rose');
  const [collection, setCollection] = useState<'all' | GiftCollection>('all');
  const [quantity, setQuantity] = useState(1);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [slide] = useState(() => new Animated.Value(OPEN_OFFSET));
  const [backdropOpacity] = useState(() => new Animated.Value(0));

  // Ä°ki yÃ¼zden azsa seÃ§im satÄ±rÄ± anlamsÄ±z: tek alÄ±cÄ± zaten bellidir. SeÃ§ilen
  // yÃ¼z listeden dÃ¼ÅŸtÃ¼yse hedef kendiliÄŸinden bÃ¶lÃ¼ÅŸÃ¼me dÃ¶ner; sunucunun
  // `invalid_recipient` demesine gerek kalmaz.
  const pickable = targets && targets.length >= 2 ? targets : [];
  const target = pickable.find((item) => item.userId === targetId) ?? null;

  const selected = GIFT_BY_ID[selectedId];
  const total = selected.coinPrice * quantity;
  const balance = wallet?.totalCoins ?? null;
  const insufficient = balance !== null && balance < total;

  const contentWidth = Math.min(width, 560);
  const cardWidth = Math.floor(
    (contentWidth - SHEET_PADDING * 2 - CARD_GAP * 3) / 4
  );

  const gifts = useMemo(
    () =>
      collection === 'all'
        ? GIFTS
        : GIFTS.filter((gift) => gift.collection === collection),
    [collection]
  );

  // AÃ§Ä±lÄ±ÅŸ animasyonu Ã§izimden Ã¶nce baÅŸlar: ilk karede kart zÄ±plamaz ve
  // yay yerine kÄ±sa, yumuÅŸak bir timing ile panel anÄ±nda hissedilir.
  useLayoutEffect(() => {
    if (!visible) return;
    slide.setValue(OPEN_OFFSET);
    backdropOpacity.setValue(0);
    const animation = Animated.parallel([
      Animated.timing(slide, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [backdropOpacity, slide, visible]);

  const chooseTarget = useCallback((userId: string | null) => {
    setTargetId(userId);
    setNotice(null);
  }, []);

  const pickGift = useCallback((id: GiftId) => {
    setSelectedId(id);
    setQuantity(1);
    setNotice(null);
  }, []);

  const changeQuantity = useCallback((delta: number) => {
    setQuantity((current) => Math.min(MAX_QUANTITY, Math.max(1, current + delta)));
    setNotice(null);
  }, []);

  const pickQuantity = useCallback((value: number) => {
    setQuantity(Math.min(MAX_QUANTITY, Math.max(1, value)));
    setNotice(null);
  }, []);

  const submit = useCallback(async () => {
    if (sending || insufficient) return;
    setSending(true);
    setNotice(null);
    try {
      await onSend(selectedId, quantity, target?.userId ?? null);
      setSending(false);
      onClose();
    } catch (error) {
      setSending(false);
      setNotice(giftErrorMessage(error));
    }
  }, [insufficient, onClose, onSend, quantity, selectedId, sending, target]);

  if (!visible) return null;

  const selectedRarity = GIFT_RARITY_COLORS[selected.rarity];
  const coinUnit = t('wallet.coinUnit');
  const insufficientLabel = t('gifts.insufficient');

  return (
    <View style={styles.backdrop}>
      <Animated.View pointerEvents="none" style={[styles.backdropShade, { opacity: backdropOpacity }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('gifts.sheet.close')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          styles.sheet,
          {
            height: Math.min(height * 0.87, 690),
            paddingBottom: insets.bottom + spacing.sm,
            transform: [{ translateY: slide }],
          },
        ]}
      >
        <LinearGradient
          colors={['#17112E', '#0C0A18', '#080611']}
          locations={[0, 0.48, 1]}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,61,200,0.20)', 'rgba(168,85,247,0.10)', 'rgba(8,6,17,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.topGlow}
        />
        <View style={styles.handle} />

        <View style={[styles.content, { width: contentWidth }]}>
          <View style={styles.header}>
            <View style={styles.titleBadge}>
              <LinearGradient
                colors={[BRAND_PINK, BRAND_VIOLET]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name="gift" size={17} color="#FFFFFF" />
            </View>
            <View style={styles.titleBlock}>
              <AppText variant="title" color="#FFFFFF" numberOfLines={1} style={styles.titleText}>
                {t('gifts.sheet.title')}
              </AppText>
              {subtitleKey ? (
                <AppText variant="small" color="rgba(255,255,255,0.58)" numberOfLines={1}>
                  {t(subtitleKey)}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.buyCoins')}
              onPress={onOpenCoinShop}
              hitSlop={6}
              style={({ pressed }) => [styles.balancePill, pressed ? { opacity: 0.82 } : null]}
            >
              <View style={styles.balanceCoin}>
                <Ionicons name="logo-bitcoin" size={11} color="#1B1304" />
              </View>
              <AppText variant="small" color={COIN_TEXT} style={styles.balanceText}>
                {balance === null ? 'â€”' : formatNumberValue(balance, locale)}
              </AppText>
              <View style={styles.balancePlus}>
                <Ionicons name="add" size={11} color="#0B0916" />
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.sheet.close')}
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.78 } : null]}
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {pickable.length >= 2 ? (
            <View style={styles.targetBlock}>
              <AppText variant="caption" color="rgba(255,255,255,0.52)">
                {t('gifts.sheet.targetLabel')}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.chipsScroll}
                contentContainerStyle={styles.chips}
              >
                <TargetChip
                  label={t('gifts.sheet.targetSplit')}
                  icon="people"
                  active={target === null}
                  onPress={() => chooseTarget(null)}
                />
                {pickable.map((item) => (
                  <TargetChip
                    key={item.userId}
                    label={item.tag ? `${item.name} Â· ${item.tag}` : item.name}
                    avatarUri={item.avatarUrl ?? null}
                    name={item.name}
                    userId={item.userId}
                    active={target?.userId === item.userId}
                    onPress={() => chooseTarget(item.userId)}
                  />
                ))}
              </ScrollView>
              <AppText variant="caption" color="rgba(255,255,255,0.64)">
                {target
                  ? t('gifts.sheet.targetOne', { name: target.name })
                  : t('gifts.sheet.targetSplitHint')}
              </AppText>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chips}
          >
            <FilterChip
              label={t('gifts.sheet.all')}
              active={collection === 'all'}
              onPress={() => setCollection('all')}
            />
            {GIFT_COLLECTIONS.map((item) => (
              <FilterChip
                key={item}
                label={t(GIFT_COLLECTION_KEYS[item])}
                active={collection === item}
                onPress={() => setCollection(item)}
              />
            ))}
          </ScrollView>

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.gridScroll}
            contentContainerStyle={styles.grid}
          >
            {gifts.map((gift) => (
              <GiftCard
                key={gift.id}
                gift={gift}
                width={cardWidth}
                active={gift.id === selectedId}
                affordable={balance === null || balance >= gift.coinPrice}
                name={t(GIFT_NAME_KEYS[gift.id])}
                priceLabel={formatNumberValue(gift.coinPrice, locale)}
                coinUnit={coinUnit}
                insufficientLabel={insufficientLabel}
                onSelect={pickGift}
              />
            ))}
          </ScrollView>

          <View style={styles.checkout}>
            <View style={styles.selectionRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" color="#FFFFFF" numberOfLines={1} style={styles.selectionName}>
                  {t(GIFT_NAME_KEYS[selectedId])}
                  {quantity > 1 ? ` Ã—${quantity}` : ''}
                </AppText>
                <AppText
                  variant="small"
                  color={selectedRarity.main}
                  numberOfLines={1}
                  style={{ fontWeight: '700' }}
                >
                  {t(GIFT_RARITY_KEYS[selected.rarity])} Â·{' '}
                  {t(GIFT_COLLECTION_KEYS[selected.collection])}
                </AppText>
              </View>

              <View style={styles.quantityBox}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('gifts.quantityDecrease')}
                  onPress={() => changeQuantity(-1)}
                  disabled={quantity <= 1}
                  style={({ pressed }) => [
                    styles.quantityButton,
                    quantity <= 1 ? { opacity: 0.35 } : null,
                    pressed ? { backgroundColor: 'rgba(255,255,255,0.18)' } : null,
                  ]}
                >
                  <Ionicons name="remove" size={16} color="#FFFFFF" />
                </Pressable>
                <AppText variant="heading" color="#FFFFFF" style={styles.quantityValue}>
                  {quantity}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('gifts.quantityIncrease')}
                  onPress={() => changeQuantity(1)}
                  disabled={quantity >= MAX_QUANTITY}
                  style={({ pressed }) => [
                    styles.quantityButton,
                    quantity >= MAX_QUANTITY ? { opacity: 0.35 } : null,
                    pressed ? { backgroundColor: 'rgba(255,255,255,0.18)' } : null,
                  ]}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.quickRow}>
                {QUICK_QUANTITIES.map((value) => {
                  const active = quantity === value;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityLabel={`Ã—${value}`}
                      accessibilityState={{ selected: active }}
                      onPress={() => pickQuantity(value)}
                      style={({ pressed }) => [
                        styles.quickChip,
                        active ? styles.quickChipActive : null,
                        pressed ? { opacity: 0.8 } : null,
                      ]}
                    >
                      <AppText
                        variant="small"
                        color={active ? '#FFFFFF' : 'rgba(255,255,255,0.64)'}
                        style={active ? { fontWeight: '800' } : { fontWeight: '700' }}
                      >
                        Ã—{value}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.totalWrap}>
                <AppText variant="caption" color="rgba(255,255,255,0.52)" style={styles.totalLabel}>
                  {t('gifts.total')}
                </AppText>
                <View style={styles.totalValue}>
                  <View style={styles.coinDotLarge} />
                  <AppText
                    variant="title"
                    color={COIN_TEXT}
                    numberOfLines={1}
                    style={styles.totalAmount}
                  >
                    {formatNumberValue(total, locale)}
                  </AppText>
                </View>
              </View>
            </View>

            {notice ? (
              <View style={styles.notice}>
                <Ionicons name="alert-circle" size={14} color="#FCA5A5" />
                <AppText variant="small" color="#FECACA" style={{ flex: 1 }}>
                  {t(notice)}
                </AppText>
              </View>
            ) : null}

            {insufficient ? (
              <View style={styles.insufficientRow}>
                <Ionicons name="information-circle" size={14} color="#F4D58A" />
                <AppText variant="small" color="#F4D58A" style={{ flex: 1 }}>
                  {t('gifts.insufficient')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('gifts.buyCoins')}
                  onPress={onOpenCoinShop}
                  hitSlop={6}
                  style={styles.buyChip}
                >
                  <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
                    {t('gifts.buyCoins')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.send')}
              accessibilityState={{ disabled: sending || insufficient }}
              onPress={() => void submit()}
              disabled={sending || insufficient}
              style={({ pressed }) => [
                styles.sendButton,
                pressed ? { opacity: 0.88, transform: [{ scale: 0.99 }] } : null,
                sending || insufficient ? { opacity: 0.5 } : null,
              ]}
            >
              <LinearGradient
                colors={['#FF3DC8', '#C84BFF', '#7C5CFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <View style={styles.sendIcon}>
                    <Ionicons
                      name={insufficient ? 'lock-closed' : 'gift'}
                      size={15}
                      color="#FFFFFF"
                    />
                  </View>
                  <AppText variant="body" color="#FFFFFF" style={styles.sendLabel}>
                    {insufficient ? t('gifts.insufficient') : t('gifts.send')}
                  </AppText>
                  {!insufficient && quantity > 1 ? (
                    <View style={styles.sendQtyBadge}>
                      <AppText variant="small" color="#0B0916" style={{ fontWeight: '800' }}>
                        Ã—{quantity}
                      </AppText>
                    </View>
                  ) : null}
                </>
              )}
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const GiftCard = memo(function GiftCard({
  gift,
  width,
  active,
  affordable,
  name,
  priceLabel,
  coinUnit,
  insufficientLabel,
  onSelect,
}: {
  gift: GiftDefinition;
  width: number;
  active: boolean;
  affordable: boolean;
  name: string;
  priceLabel: string;
  coinUnit: string;
  insufficientLabel: string;
  onSelect: (id: GiftId) => void;
}) {
  const rarity = GIFT_RARITY_COLORS[gift.rarity];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled: !affordable }}
      accessibilityLabel={`${name} Â· ${priceLabel} ${coinUnit}${affordable ? '' : ` Â· ${insufficientLabel}`}`}
      onPress={() => onSelect(gift.id)}
      style={({ pressed }) => [
        styles.card,
        { width },
        active ? { borderColor: rarity.main, backgroundColor: rarity.soft } : null,
        active ? styles.cardActive : null,
        affordable ? null : styles.cardLocked,
        pressed ? { opacity: 0.86, transform: [{ scale: 0.97 }] } : null,
      ]}
    >
      <View style={[styles.rarityLine, { backgroundColor: rarity.main }]} />
      <Image
        source={GIFT_IMAGES[gift.id]}
        style={styles.cardImage}
        contentFit="contain"
        transition={0}
        cachePolicy="memory-disk"
      />
      <AppText
        variant="small"
        color={affordable ? '#FFFFFF' : 'rgba(255,255,255,0.72)'}
        numberOfLines={1}
        style={styles.cardName}
      >
        {name}
      </AppText>
      <View style={[styles.cardPrice, active ? { backgroundColor: 'rgba(255,255,255,0.14)' } : null]}>
        <View style={[styles.coinDot, affordable ? null : styles.coinDotLocked]} />
        <AppText
          variant="small"
          color={affordable ? COIN_TEXT : 'rgba(246,227,180,0.55)'}
          style={{ fontWeight: '800', fontSize: 10.5 }}
        >
          {priceLabel}
        </AppText>
      </View>
      {active ? (
        <View
          style={[
            styles.checkBadge,
            { backgroundColor: affordable ? rarity.main : '#94A3B8' },
            active ? { shadowColor: rarity.main } : null,
          ]}
        >
          <Ionicons name={affordable ? 'checkmark' : 'lock-closed'} size={10} color="#0B0916" />
        </View>
      ) : !affordable ? (
        <View style={styles.lockBadge}>
          <Ionicons name="lock-closed" size={9} color="#FFFFFF" />
        </View>
      ) : null}
    </Pressable>
  );
});

function TargetChip({
  label,
  active,
  onPress,
  avatarUri,
  name,
  userId,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  avatarUri?: string | null;
  name?: string;
  userId?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.targetChip,
        active ? styles.targetChipActive : null,
        pressed ? { opacity: 0.82 } : null,
      ]}
    >
      {name ? (
        <Avatar uri={avatarUri ?? null} name={name} userId={userId ?? ''} size={20} />
      ) : icon ? (
        <Ionicons name={icon} size={14} color={active ? '#FFFFFF' : 'rgba(255,255,255,0.72)'} />
      ) : null}
      <AppText
        variant="small"
        color={active ? '#FFFFFF' : 'rgba(255,255,255,0.72)'}
        style={active ? { fontWeight: '700' } : undefined}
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.chipActive : null,
        pressed ? { opacity: 0.82 } : null,
      ]}
    >
      {active ? <View style={styles.chipDot} /> : null}
      <AppText
        variant="small"
        color={active ? '#FFFFFF' : 'rgba(255,255,255,0.66)'}
        style={active ? { fontWeight: '800' } : { fontWeight: '600' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    zIndex: 40,
    elevation: 40,
  },
  backdropShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(4,3,10,0.66)',
  },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderTopWidth: 1,
    borderColor: 'rgba(199,125,255,0.30)',
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 185,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.24)',
    marginBottom: spacing.sm,
  },
  content: {
    paddingHorizontal: SHEET_PADDING,
    gap: spacing.sm,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleBadge: {
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: BRAND_PINK,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  titleBlock: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  titleText: {
    fontSize: 20,
    lineHeight: 24,
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingLeft: 6,
    paddingRight: 8,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  balanceCoin: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFC94A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceText: {
    fontWeight: '800',
  },
  balancePlus: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFC94A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetBlock: {
    gap: 4,
    paddingTop: 2,
  },
  chipsScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 42,
  },
  chips: {
    gap: 6,
    paddingVertical: 2,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  chipActive: {
    backgroundColor: 'rgba(255,61,200,0.20)',
    borderColor: 'rgba(255,61,200,0.66)',
  },
  chipDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: BRAND_PINK,
  },
  targetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingLeft: 5,
    paddingRight: 11,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  targetChipActive: {
    backgroundColor: 'rgba(255,61,200,0.22)',
    borderColor: 'rgba(255,61,200,0.68)',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARD_GAP,
    paddingTop: 2,
    paddingBottom: spacing.xs,
  },
  gridScroll: {
    flex: 1,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.045)',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
    gap: 4,
    overflow: 'hidden',
  },
  cardActive: {
    shadowOpacity: 0.42,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  cardLocked: {
    opacity: 0.42,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  rarityLine: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 2.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    opacity: 0.95,
  },
  cardImage: {
    width: 54,
    height: 54,
  },
  cardName: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  cardPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
    paddingHorizontal: 7,
    borderRadius: radius.full,
  },
  coinDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FFC94A',
    borderWidth: 1,
    borderColor: 'rgba(255,240,184,0.9)',
  },
  coinDotLocked: {
    backgroundColor: 'rgba(148,163,184,0.7)',
    borderColor: 'rgba(203,213,225,0.6)',
  },
  checkBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.5,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
  lockBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: 'rgba(11,9,22,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkout: {
    gap: 8,
    padding: 10,
    paddingTop: 11,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  selectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selectionName: {
    fontWeight: '800',
  },
  quantityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 3,
  },
  quantityButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  quantityValue: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 16,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  quickChip: {
    height: 28,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipActive: {
    backgroundColor: 'rgba(168,85,247,0.32)',
    borderColor: 'rgba(216,180,254,0.72)',
  },
  totalWrap: {
    alignItems: 'flex-end',
    gap: 1,
    flexShrink: 1,
  },
  totalLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  totalValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  coinDotLarge: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFC94A',
    borderWidth: 1,
    borderColor: 'rgba(255,240,184,0.9)',
  },
  totalAmount: {
    fontSize: 19,
    lineHeight: 23,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(239,68,68,0.16)',
  },
  insufficientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buyChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  sendButton: {
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    overflow: 'hidden',
    shadowColor: BRAND_PINK,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  sendIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  sendLabel: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  sendQtyBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: '#FFFFFF',
  },
});
