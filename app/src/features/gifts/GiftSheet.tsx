import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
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
import type { GiftCollection, GiftId } from './types';

interface GiftSheetProps {
  visible: boolean;
  wallet: CoinWallet | null;
  onClose: () => void;
  /**
   * `targetUserId` yalnızca çok yüzlü yayınlarda dolar: null ise sunucu
   * ödülü ekrandaki yüzler arasında yarı yarıya böler.
   */
  onSend: (giftId: string, quantity: number, targetUserId?: string | null) => Promise<void>;
  onOpenCoinShop: () => void;
  /** Çağrı ve gönderi akışları farklı alt başlık gösterir; null satırı gizler. */
  subtitleKey?: TranslationKey | null;
  /** Ekranda iki yüz varsa kullanıcı ödülü tek yüze yönlendirebilir. */
  targets?: GiftTarget[] | null;
}

/** Hediye kartındaki hedef seçici: etiketler çağıran ekranın dilindedir. */
export interface GiftTarget {
  userId: string;
  name: string;
  /** "Yayıncı"/"Konuk" gibi kısa nitelik; yoksa yalnızca isim gösterilir. */
  tag?: string | null;
  avatarUrl?: string | null;
}

const MAX_QUANTITY = 10;
/** Tek dokunuşla seçilebilen çarpanlar; ince ayar için +/- yine durur. */
const QUICK_QUANTITIES = [1, 3, 5, 10] as const;
const CARD_GAP = 8;
const SHEET_PADDING = spacing.lg;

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
  const [slide] = useState(() => new Animated.Value(60));

  // İki yüzden azsa seçim satırı anlamsız: tek alıcı zaten bellidir. Seçilen
  // yüz listeden düştüyse hedef kendiliğinden bölüşüme döner; sunucunun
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

  useEffect(() => {
    if (!visible) return;
    slide.setValue(60);
    Animated.spring(slide, {
      toValue: 0,
      damping: 22,
      stiffness: 240,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  }, [slide, visible]);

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

  return (
    <View style={styles.backdrop}>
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
            height: Math.min(height * 0.86, 660),
            paddingBottom: insets.bottom + spacing.sm,
            transform: [{ translateY: slide }],
          },
        ]}
      >
        <LinearGradient
          colors={['rgba(28,20,52,0.98)', 'rgba(11,9,22,0.99)']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.handle} />

        <View style={[styles.content, { width: contentWidth }]}>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title" color="#FFFFFF">
                {t('gifts.sheet.title')}
              </AppText>
              {subtitleKey ? (
                <AppText variant="small" color="rgba(255,255,255,0.62)">
                  {t(subtitleKey)}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.buyCoins')}
              onPress={onOpenCoinShop}
              hitSlop={6}
              style={styles.balancePill}
            >
              <Ionicons name="wallet-outline" size={13} color={colors.coin} />
              <AppText variant="small" color="#F6E3B4" style={{ fontWeight: '700' }}>
                {balance === null ? '—' : formatNumberValue(balance, locale)}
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
              style={styles.closeButton}
            >
              <Ionicons name="close" size={17} color="#FFFFFF" />
            </Pressable>
          </View>

          {pickable.length >= 2 ? (
            <View style={styles.targetBlock}>
              <AppText variant="caption" color="rgba(255,255,255,0.54)">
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
                    label={item.tag ? `${item.name} · ${item.tag}` : item.name}
                    avatarUri={item.avatarUrl ?? null}
                    name={item.name}
                    userId={item.userId}
                    active={target?.userId === item.userId}
                    onPress={() => chooseTarget(item.userId)}
                  />
                ))}
              </ScrollView>
              <AppText variant="caption" color="rgba(255,255,255,0.66)">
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
            {gifts.map((gift) => {
              const active = gift.id === selectedId;
              const rarity = GIFT_RARITY_COLORS[gift.rarity];
              // Bakiye yetersizse kart soluklaşır ve kilit rozeti taşır; bakiye
              // arttığı anda (coin satın alma) aynı render'da canlanır.
              const affordable = balance === null || balance >= gift.coinPrice;
              return (
                <Pressable
                  key={gift.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: !affordable }}
                  accessibilityLabel={`${t(GIFT_NAME_KEYS[gift.id])} · ${formatNumberValue(gift.coinPrice, locale)} ${t('wallet.coinUnit')}${affordable ? '' : ` · ${t('gifts.insufficient')}`}`}
                  onPress={() => pickGift(gift.id)}
                  style={({ pressed }) => [
                    styles.card,
                    { width: cardWidth },
                    active ? styles.cardActive : null,
                    affordable ? null : styles.cardLocked,
                    pressed ? { opacity: 0.82 } : null,
                  ]}
                >
                  <View style={[styles.rarityLine, { backgroundColor: rarity.main }]} />
                  <Image
                    source={GIFT_IMAGES[gift.id]}
                    style={styles.cardImage}
                    contentFit="contain"
                    transition={120}
                  />
                  <AppText
                    variant="small"
                    color="#FFFFFF"
                    numberOfLines={1}
                    style={styles.cardName}
                  >
                    {t(GIFT_NAME_KEYS[gift.id])}
                  </AppText>
                  <View style={styles.cardPrice}>
                    <View style={[styles.coinDot, affordable ? null : styles.coinDotLocked]} />
                    <AppText
                      variant="small"
                      color={affordable ? '#F6E3B4' : 'rgba(246,227,180,0.55)'}
                      style={{ fontWeight: '700' }}
                    >
                      {formatNumberValue(gift.coinPrice, locale)}
                    </AppText>
                  </View>
                  {active ? (
                    <View style={[styles.checkBadge, affordable ? null : styles.checkBadgeLocked]}>
                      <Ionicons
                        name={affordable ? 'checkmark' : 'lock-closed'}
                        size={10}
                        color="#0B0916"
                      />
                    </View>
                  ) : !affordable ? (
                    <View style={styles.lockBadge}>
                      <Ionicons name="lock-closed" size={9} color="#FFFFFF" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.selectionRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
                {t(GIFT_NAME_KEYS[selectedId])}
                {quantity > 1 ? `  ×${quantity}` : ''}
              </AppText>
              <AppText variant="small" color={GIFT_RARITY_COLORS[selected.rarity].main}>
                {t(GIFT_RARITY_KEYS[selected.rarity])} ·{' '}
                {t(GIFT_COLLECTION_KEYS[selected.collection])}
              </AppText>
            </View>

            <View style={styles.quantityBox}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('gifts.quantityDecrease')}
                onPress={() => changeQuantity(-1)}
                disabled={quantity <= 1}
                style={[styles.quantityButton, quantity <= 1 ? { opacity: 0.4 } : null]}
              >
                <Ionicons name="remove" size={16} color="#FFFFFF" />
              </Pressable>
              <AppText variant="heading" color="#FFFFFF" style={{ minWidth: 22, textAlign: 'center' }}>
                {quantity}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('gifts.quantityIncrease')}
                onPress={() => changeQuantity(1)}
                disabled={quantity >= MAX_QUANTITY}
                style={[
                  styles.quantityButton,
                  quantity >= MAX_QUANTITY ? { opacity: 0.4 } : null,
                ]}
              >
                <Ionicons name="add" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <View style={styles.quickRow}>
            {QUICK_QUANTITIES.map((value) => {
              const active = quantity === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={`×${value}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => pickQuantity(value)}
                  style={[styles.quickChip, active ? styles.quickChipActive : null]}
                >
                  <AppText
                    variant="small"
                    color={active ? '#FFFFFF' : 'rgba(255,255,255,0.66)'}
                    style={active ? { fontWeight: '800' } : { fontWeight: '700' }}
                  >
                    ×{value}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.totalRow}>
            <View style={styles.totalLabel}>
              <AppText variant="small" color="rgba(255,255,255,0.62)">
                {t('gifts.total')}
              </AppText>
              {quantity > 1 ? (
                <View style={styles.multiplierPill}>
                  <AppText variant="small" color="#FFE4F7" style={{ fontWeight: '800' }}>
                    ×{quantity}
                  </AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.totalValue}>
              <View style={[styles.coinDot, { width: 16, height: 16 }]} />
              <AppText variant="title" color="#F6E3B4">
                {formatNumberValue(total, locale)}
              </AppText>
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
              >
                <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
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
              pressed ? { opacity: 0.86 } : null,
              sending || insufficient ? { opacity: 0.5 } : null,
            ]}
          >
            <LinearGradient
              colors={['#FF3DC8', '#A855F7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {sending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name={insufficient ? 'lock-closed' : 'gift'}
                  size={17}
                  color="#FFFFFF"
                />
                <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '800' }}>
                  {insufficient ? t('gifts.insufficient') : t('gifts.send')}
                </AppText>
                {!insufficient && quantity > 1 ? (
                  <View style={styles.sendQtyBadge}>
                    <AppText variant="small" color="#0B0916" style={{ fontWeight: '800' }}>
                      ×{quantity}
                    </AppText>
                  </View>
                ) : null}
              </>
            )}
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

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
      style={[styles.targetChip, active ? styles.targetChipActive : null]}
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
      style={[styles.chip, active ? styles.chipActive : null]}
    >
      <AppText
        variant="small"
        color={active ? '#FFFFFF' : 'rgba(255,255,255,0.66)'}
        style={active ? { fontWeight: '700' } : undefined}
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
    backgroundColor: 'rgba(4,3,10,0.62)',
    justifyContent: 'flex-end',
    zIndex: 40,
    elevation: 40,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(199,125,255,0.28)',
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginBottom: spacing.sm,
  },
  content: {
    paddingHorizontal: SHEET_PADDING,
    gap: spacing.sm,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  balancePlus: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFC94A',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 1,
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetBlock: {
    gap: 4,
    paddingTop: spacing.xs,
  },
  chipsScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 44,
  },
  chips: {
    gap: 6,
    paddingVertical: 2,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  chipActive: {
    backgroundColor: 'rgba(255,61,200,0.22)',
    borderColor: 'rgba(255,61,200,0.6)',
  },
  targetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 5,
    paddingRight: 11,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  targetChipActive: {
    backgroundColor: 'rgba(255,61,200,0.22)',
    borderColor: 'rgba(255,61,200,0.65)',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARD_GAP,
    paddingVertical: 2,
    paddingBottom: spacing.sm,
  },
  gridScroll: {
    flex: 1,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 7,
    gap: 2,
    overflow: 'hidden',
  },
  cardActive: {
    borderColor: 'rgba(255,61,200,0.9)',
    backgroundColor: 'rgba(255,61,200,0.13)',
    shadowColor: '#FF3DC8',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  cardLocked: {
    opacity: 0.42,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  rarityLine: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    opacity: 0.9,
  },
  cardImage: {
    width: 56,
    height: 56,
  },
  cardName: {
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  cardPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  coinDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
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
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FF3DC8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadgeLocked: {
    backgroundColor: '#94A3B8',
  },
  lockBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(11,9,22,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  quantityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 3,
  },
  quantityButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  quickChipActive: {
    backgroundColor: 'rgba(168,85,247,0.3)',
    borderColor: 'rgba(216,180,254,0.7)',
  },
  totalLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  multiplierPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 7,
    backgroundColor: 'rgba(255,61,200,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,61,200,0.5)',
  },
  sendQtyBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: '#FFFFFF',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  sendButton: {
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    overflow: 'hidden',
    marginTop: 2,
  },
});
