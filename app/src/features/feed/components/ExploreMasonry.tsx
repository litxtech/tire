import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  memo,
  useCallback,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, themedStyles } from '@/constants/theme';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { flagEmoji } from '@/features/countries/helpers';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { useI18n } from '@/i18n';
import { useFeedAuthorSignals } from '../authorSignals';
import type { FeedPost } from '../types';
import { videoDurationLabel } from './FeedGrid';

const COLUMNS = 3;
/**
 * Yumuşak ızgara: karolar arasında ve kenarlarda nefes alan boşluk bırakılır,
 * köşeler belirgin biçimde yuvarlatılır. Böylece ekranda keskin, bitişik
 * ızgara çizgileri oluşmaz; her karo kendi oval çerçevesiyle durur.
 */
const GAP = 8;
const H_PADDING = 12;
const PIN_RADIUS = 20;
/**
 * Üç sütunlu keşfet ızgarasında pencereler eşit kalır; karolar dikdörtgen
 * ve daha büyük olsun diye dikey oran yukarı çekilir.
 */
const TILE_RATIO = 1.55;
/** Yatay kampanya bandının en/oran'ı (tam genişlikte daha alçak durur). */
const STRIP_RATIO = 0.42;
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.58)'] as const;

const RowSeparator = () => <View style={{ height: GAP }} />;

/** Üst bileşen canlı küme vermediğinde kullanılan boş küme. */
const EMPTY_LIVE_IDS: ReadonlySet<string> = new Set();

/**
 * Keşfet penceresi: kapak, izlenme sayısı, yazarın bayrağı, canlı rozeti,
 * dakikalık coin ücreti ve doğrudan arama düğmesi. Beğeni/yorum/hediye
 * işlemleri gönderi ekranındadır.
 */
const Pin = memo(function Pin({
  post,
  width,
  onPress,
  adminEnabled,
  onAdminPress,
  onHidePress,
  isLive,
  countryCode,
  price,
  onCall,
  gender,
}: {
  post: FeedPost;
  width: number;
  onPress: (post: FeedPost) => void;
  /** Yönetici yetkili hesaplarda pencereye uzun basış moderasyonu açar. */
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
  /** Yönetici değilse uzun basışta gönderiyi kullanıcı tarafında gizleme penceresini açar. */
  onHidePress?: (post: FeedPost) => void;
  /** Yazar şu anda başkasıyla görüşmede. */
  isLive?: boolean;
  /** Yazarın ülkesi; yoksa gönderinin ülkesi kullanılır. */
  countryCode?: string | null;
  /** Dakikalık coin ücreti; 0 ise rozet gösterilmez. */
  price?: number;
  onCall?: (userId: string) => void;
  /** Yazarın profil cinsiyeti; undefined ise henüz bilinmiyor (düğme gizlenmez). */
  gender?: string | null;
}) {
  const { formatNumber, t } = useI18n();
  const adminOn = useFeature('post.admin');
  const callFeatureOn = useFeature('discover.card_call');
  // Arama düğmesi aranabilirlik kuralına uyar: aynı cinsiyet yasağı (kadın
  // kadını, erkek erkeği arayamaz) ve calls.women_only_callees.
  const canCallCallee = useCallableCallee();
  const canModerate = Boolean(adminEnabled && adminOn);
  const handleCall = useCallback(
    (event: GestureResponderEvent) => {
      event.stopPropagation();
      onCall?.(post.userId);
    },
    [onCall, post.userId]
  );
  const media = post.media[0];
  if (!media) return null;
  const isVideo = media.kind === 'video';
  const cover = media.thumbUrl ?? (isVideo ? null : media.url);
  const duration = videoDurationLabel(media.durationMs);
  const formatCount = (value: number) =>
    value >= 1000
      ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
      : formatNumber(value);
  // Resmî Sigo hesabının paylaşımlarında bayrak, dakikalık ücret ve arama
  // düğmesi gösterilmez; yalnızca içerik kartı görünür.
  const isOfficialAccount = isOfficialSigoAccount(post.userId);
  const flag =
    !isOfficialAccount && countryCode && /^[A-Za-z]{2}$/.test(countryCode)
      ? flagEmoji(countryCode)
      : null;
  const showCall =
    !isOfficialAccount &&
    Boolean(callFeatureOn && onCall) &&
    !post.isOwner &&
    canCallCallee(gender);
  const showPrice = !isOfficialAccount && Boolean(price && price > 0);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={post.caption ?? `@${post.username}`}
      onPress={() => onPress(post)}
      onLongPress={
        canModerate && onAdminPress
          ? () => onAdminPress(post)
          : onHidePress
            ? () => onHidePress(post)
            : undefined
      }
      delayLongPress={350}
      style={({ pressed }) => [{ width }, pressed ? { opacity: 0.92 } : null]}
    >
      <View
        style={{
          width,
          height: Math.round(width * TILE_RATIO),
          borderRadius: PIN_RADIUS,
          overflow: 'hidden',
          backgroundColor: colors.surfaceStrong,
        }}
      >
        {cover ? (
          <Image
            source={{ uri: cover }}
            recyclingKey={post.id}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="videocam-outline" size={24} color={colors.muted} />
          </View>
        )}

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={[0.45, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        <View style={styles.topRow} pointerEvents="none">
          {flag ? (
            <View style={styles.flagPill}>
              <AppText style={styles.flagText}>{flag}</AppText>
            </View>
          ) : (
            <View />
          )}
          {isLive ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <AppText style={styles.liveText} numberOfLines={1}>
                {t('discover.live')}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.bottomLeft} pointerEvents="none">
          {isVideo && duration ? (
            <View style={styles.durationBadge}>
              <AppText variant="small" style={styles.badgeText}>
                {duration}
              </AppText>
            </View>
          ) : null}
          <View style={styles.viewRow}>
            <Ionicons name="eye-outline" size={13} color="#FFFFFF" />
            <AppText variant="small" style={styles.viewText}>
              {formatCount(post.viewCount)}
            </AppText>
          </View>
        </View>

        <View style={styles.bottomRight}>
          {showPrice ? (
            <View style={styles.pricePill} pointerEvents="none">
              <Ionicons name="logo-bitcoin" size={10} color="#FFD24A" />
              <AppText style={styles.priceText} numberOfLines={1}>
                {formatCount(price ?? 0)}
              </AppText>
            </View>
          ) : null}
          {showCall ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('discover.call')}
              hitSlop={6}
              onPress={handleCall}
              style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
            >
              <Ionicons name="videocam" size={14} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

/**
 * Izgaraya sabitlenecek yabancı blok (kampanya bannerı gibi). `slot` kaçırıncı
 * pencereden sonra geleceğini söyler; `layout` şeklini belirler:
 *   * strip    — tam genişlik yatay bant, kendi satırında.
 *   * window   — tek pencere kadar; akışın karosuyla aynı hizada.
 *   * portrait — dikdörtgen; iki pencere yüksekliğinde, yanına dört pencere alınır.
 *
 * `span` yalnız `window` şeklinde anlamlıdır: pencerenin yatayda kaç sütun
 * kaplayacağını söyler (1/2/3). Geniş pencere kendi satırına oturur; kalan
 * sütunlar sıradaki pencerelerle doldurulur, böylece akış boşluk bırakmaz.
 * Verilmezse eski davranış aynen korunur (tek sütun).
 */
export interface MasonryInsertion {
  key: string;
  slot: number;
  layout: 'strip' | 'window' | 'portrait';
  /** Yalnız `window` için: kaplanacak sütun sayısı (1-3), varsayılan 1. */
  span?: 1 | 2 | 3;
  render: (size: { width: number; height: number }) => ReactNode;
}

interface ExploreMasonryProps {
  items: FeedPost[];
  onPressPost: (post: FeedPost) => void;
  /** Yönetici yetkisi olan hesaplarda pencereden doğrudan moderasyon açar. */
  adminEnabled?: boolean;
  onAdminPress?: (post: FeedPost) => void;
  /** Yönetici olmayanlarda uzun basışla gönderiyi gizleme penceresini açar. */
  onHidePress?: (post: FeedPost) => void;
  /** Pencerenin sağ altındaki arama düğmesi; verilmezse düğme çizilmez. */
  onCallUser?: (userId: string) => void;
  /** Izgaraya sabitlenecek bannerlar; boşsa akış eskisi gibi yalnızca pencere basar. */
  insertions?: MasonryInsertion[];
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  empty?: ReactElement | null;
  footer?: ReactElement | null;
  header?: ReactElement | null;
  /** Şu anda görüşmede olan yazarlar; pencerede canlı rozeti çizer (üst bileşenden gelir). */
  liveIds?: ReadonlySet<string>;
  /**
   * Liste sonunun altındaki yüzen sekme kapsülüne değmemesi için bırakılacak
   * alt boşluk. Sekmesiz ekranlarda (ör. dünya saati) varsayılan yeterlidir.
   */
  bottomPadding?: number;
  listRef?: RefObject<FlatList<FeedPost> | null>;
  /**
   * Kaydırma olayı üst bileşene aktarılır (ör. kaydırma sırasında yeni gönderi
   * eklemeyi ertelemek için). Verilirse JS tarayıcı olayı 100 ms aralıkla gelir.
   */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

type Cell = { key: string; node: ReactNode };

type Block =
  | { kind: 'row'; key: string; cells: Cell[] }
  | { kind: 'wide'; key: string; node: ReactNode }
  | { kind: 'feature'; key: string; node: ReactNode; cells: Cell[] };

/**
 * Blokları dizer: üçerli pencere satırları, tam genişlik bantlar ve
 * dikdörtgen banner + yanındaki pencereler. Sıra asla bozulmaz; banner
 * yöneticinin seçtiği slot'a düşer.
 */
function buildBlocks(
  items: FeedPost[],
  insertions: MasonryInsertion[],
  renderPost: (post: FeedPost) => ReactNode,
  sizes: { columnWidth: number; tileHeight: number; stripWidth: number; stripHeight: number; featureHeight: number }
): Block[] {
  const blocks: Block[] = [];
  let row: Cell[] = [];
  let rowColumns = 0;
  const flush = () => {
    if (row.length === 0) return;
    blocks.push({ kind: 'row', key: `r-${row[0]!.key}`, cells: row });
    row = [];
    rowColumns = 0;
  };

  // Slot'lar pencere sayısına sıkıştırılır; liste uzayınca banner sona kayar.
  const bySlot = new Map<number, MasonryInsertion[]>();
  for (const insertion of insertions) {
    const slot = Math.min(Math.max(0, Math.round(insertion.slot) || 0), items.length);
    const bucket = bySlot.get(slot);
    if (bucket) bucket.push(insertion);
    else bySlot.set(slot, [insertion]);
  }

  const cellOf = (insertion: MasonryInsertion, width: number, height: number): Cell => ({
    key: insertion.key,
    node: insertion.render({ width, height }),
  });

  let index = 0;
  while (index <= items.length) {
    for (const insertion of bySlot.get(index) ?? []) {
      if (insertion.layout === 'strip') {
        flush();
        blocks.push({
          kind: 'wide',
          key: `w-${insertion.key}`,
          node: insertion.render({ width: sizes.stripWidth, height: sizes.stripHeight }),
        });
        continue;
      }
      if (insertion.layout === 'portrait') {
        flush();
        const companions = items.slice(index, index + 4);
        if (companions.length === 0) {
          // Yanına pencere yoksa bant gibi tam genişlik çizilir; boşluk kalmaz.
          blocks.push({
            kind: 'wide',
            key: `w-${insertion.key}`,
            node: insertion.render({ width: sizes.stripWidth, height: sizes.stripHeight }),
          });
          continue;
        }
        const cells: Cell[] = [];
        for (const post of companions) {
          cells.push({ key: post.id, node: renderPost(post) });
        }
        blocks.push({
          kind: 'feature',
          key: `f-${insertion.key}`,
          node: insertion.render({ width: sizes.columnWidth, height: sizes.featureHeight }),
          cells,
        });
        index += companions.length;
        continue;
      }
      const span = Math.min(COLUMNS, Math.max(1, Math.round(insertion.span ?? 1)));
      if (span === COLUMNS) {
        // Tam genişlik pencere kendi satırında durur; yüksekliği normal karodur.
        flush();
        blocks.push({
          kind: 'row',
          key: `r-${insertion.key}`,
          cells: [cellOf(insertion, sizes.stripWidth, sizes.tileHeight)],
        });
        continue;
      }
      if (span > 1) {
        // Yatayda iki sütun: mevcut yarım satırı kapatıp kendi satırını açar;
        // kalan sütunlar (veya sıradaki pencereler) aynı satırda tamamlanır.
        flush();
        row.push(cellOf(insertion, span * sizes.columnWidth + (span - 1) * GAP, sizes.tileHeight));
        rowColumns = span;
        continue;
      }
      row.push(cellOf(insertion, sizes.columnWidth, sizes.tileHeight));
      rowColumns += 1;
      if (rowColumns >= COLUMNS) flush();
    }
    if (index >= items.length) break;
    const post = items[index]!;
    row.push({ key: post.id, node: renderPost(post) });
    rowColumns += 1;
    if (rowColumns >= COLUMNS) flush();
    index += 1;
  }
  flush();
  return blocks;
}

export function ExploreMasonry({
  items,
  onPressPost,
  adminEnabled,
  onAdminPress,
  onHidePress,
  onCallUser,
  insertions,
  refreshing = false,
  onRefresh,
  onEndReached,
  empty,
  footer,
  header,
  liveIds = EMPTY_LIVE_IDS,
  bottomPadding = 32,
  listRef,
  onScroll,
}: ExploreMasonryProps) {
  const { width } = useWindowDimensions();
  // Başlığın (kategori çubuğu vb.) ölçülen yüksekliği; sabit satır ofsetine eklenir.
  const [headerHeight, setHeaderHeight] = useState(0);
  const columnWidth = Math.floor((width - H_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const tileHeight = Math.round(columnWidth * TILE_RATIO);
  const rowHeight = tileHeight + GAP;
  const stripHeight = Math.round(width * STRIP_RATIO);
  const featureHeight = tileHeight * 2 + GAP;

  const authorIds = useMemo(
    () => Array.from(new Set(items.map((post) => post.userId))).slice(0, 100),
    [items]
  );
  const signals = useFeedAuthorSignals(authorIds);

  const renderPost = useCallback(
    (post: FeedPost) => {
      const meta = signals.get(post.userId);
      return (
        <Pin
          key={post.id}
          post={post}
          width={columnWidth}
          onPress={onPressPost}
          adminEnabled={adminEnabled}
          onAdminPress={onAdminPress}
          onHidePress={onHidePress}
          isLive={liveIds.has(post.userId)}
          countryCode={meta?.countryCode ?? post.countryCode}
          price={meta?.pricePerMinute ?? 0}
          onCall={onCallUser}
          gender={meta?.gender}
        />
      );
    },
    [columnWidth, onPressPost, adminEnabled, onAdminPress, onHidePress, onCallUser, signals, liveIds]
  );

  const blocks = useMemo(
    () =>
      buildBlocks(items, insertions ?? [], renderPost, {
        columnWidth,
        tileHeight,
        stripWidth: width - H_PADDING * 2,
        stripHeight,
        featureHeight,
      }),
    [columnWidth, featureHeight, insertions, items, renderPost, stripHeight, tileHeight, width]
  );

  /** Satır ofsetleri: blok yükseklikleri farklı olduğu için toplam önceden hesaplanır. */
  const offsets = useMemo(() => {
    const values: number[] = [0];
    let offset = 0;
    for (const block of blocks) {
      offset += (block.kind === 'wide' ? stripHeight : block.kind === 'feature' ? featureHeight : tileHeight) + GAP;
      values.push(offset);
    }
    return values;
  }, [blocks, featureHeight, stripHeight, tileHeight]);

  const renderBlock = useCallback(
    ({ item }: ListRenderItemInfo<Block>) => {
      if (item.kind === 'wide') {
        return (
          <View style={[styles.blockRow, { height: stripHeight, paddingHorizontal: H_PADDING }]}>{item.node}</View>
        );
      }
      if (item.kind === 'feature') {
        return (
          <View style={[styles.blockRow, { height: featureHeight }]}>
            {item.node}
            <View style={styles.featureColumn}>
              {item.cells.slice(0, 2).map((cell) => (
                <View key={cell.key}>{cell.node}</View>
              ))}
            </View>
            <View style={styles.featureColumn}>
              {item.cells.slice(2, 4).map((cell) => (
                <View key={cell.key}>{cell.node}</View>
              ))}
            </View>
          </View>
        );
      }
      return (
        <View style={[styles.blockRow, { minHeight: tileHeight }]}>
          {item.cells.map((cell) => (
            <View key={cell.key}>{cell.node}</View>
          ))}
        </View>
      );
    },
    [featureHeight, stripHeight, tileHeight]
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<Block> | null | undefined, index: number) => ({
      length: index < offsets.length - 1 ? offsets[index + 1]! - offsets[index]! : rowHeight,
      offset: headerHeight + (offsets[index] ?? 0),
      index,
    }),
    [headerHeight, offsets, rowHeight]
  );

  // Başlığın gerçek yüksekliğini ölç; getItemLayout ofseti başlık yüksekliğini
  // içermek zorunda. Ölçüm gelene dek (tek kare) ofset 0 kabul edilir.
  const handleHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setHeaderHeight((prev) => (prev === next ? prev : next));
  }, []);

  const headerNode = header ? (
    <View onLayout={handleHeaderLayout}>{header}</View>
  ) : undefined;

  return (
    <Animated.FlatList
      ref={listRef as unknown as RefObject<FlatList<Block> | null>}
      data={blocks}
      keyExtractor={(block) => block.key}
      renderItem={renderBlock}
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 2, paddingBottom: bottomPadding }}
      ItemSeparatorComponent={RowSeparator}
      showsVerticalScrollIndicator={false}
      // Satır yükseklikleri sabit olduğundan ofset önceden hesaplanır; başlık
      // (kategori çubuğu) varken de ölçülen başlık yüksekliği eklenir. Böylece
      // liste kaydırma çubuğu ve ilk kare konumu doğru kalır, zıplama olmaz.
      getItemLayout={getItemLayout}
      initialNumToRender={5}
      maxToRenderPerBatch={5}
      updateCellsBatchingPeriod={50}
      windowSize={5}
      // Liste görünümündeki gibi: Android'de subview kırpma, pencereler ekran
      // dışına çıkıp geri geldiğinde yeniden bağlanma titremesi yapıyordu.
      removeClippedSubviews={false}
      onScroll={onScroll}
      scrollEventThrottle={onScroll ? 16 : undefined}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        ) : undefined
      }
      ListHeaderComponent={headerNode}
      ListEmptyComponent={empty ?? undefined}
      ListFooterComponent={footer ?? undefined}
    />
  );
}

const styles = themedStyles(() => StyleSheet.create({
  blockRow: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: GAP,
    paddingHorizontal: H_PADDING,
  },
  featureColumn: {
    flexDirection: 'column' as const,
    gap: GAP,
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    height: '45%',
  },
  topRow: {
    position: 'absolute',
    top: 6,
    start: 6,
    end: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  flagPill: {
    paddingHorizontal: 5,
    height: 20,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  flagText: {
    fontSize: 12,
    lineHeight: 15,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF3B30',
  },
  liveText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
  },
  bottomLeft: {
    position: 'absolute',
    start: 8,
    bottom: 8,
    alignItems: 'flex-start',
    gap: 4,
  },
  bottomRight: {
    position: 'absolute',
    end: 8,
    bottom: 8,
    alignItems: 'flex-end',
    gap: 5,
  },
  durationBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  pricePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  priceText: {
    color: '#FFE08A',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  callButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  viewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
}));
