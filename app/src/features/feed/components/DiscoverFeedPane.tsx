import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useLayoutSequence } from '@/features/appLayout';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  View,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  campaignContentOf,
  openCampaignTarget,
  trackCampaignShown,
  useCampaignGridBanners,
  CampaignGridTile,
  type CampaignGridLayout,
} from '@/features/campaigns';
import { GenderPromptBanner } from '@/features/profile/components/GenderPromptBanner';
import { useFeatureIntroFeedWindows } from '@/features/featureIntros';
import { LiveGoLiveChip, LiveSeeAllButton, useLiveFeedWindows } from '@/features/lives/LiveTray';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { runWithRetry } from '@/services/retry';
import { fetchFeedPage, fetchFeedSettings, toFeedError } from '../api';
import { useFeedAuthorSignals, useFeedLivePresence } from '../authorSignals';
import { rankFeedPosts } from '../ranking';
import { useFeedAdminAccess, useHiddenFeedWindows } from '../adminAccess';
import { FeedAdminSheet, HiddenWindowsSheet } from './FeedAdminSheet';
import { ExploreMasonry, type MasonryInsertion } from './ExploreMasonry';
import { consumeFeedDirty, markFeedDirty, subscribeFeedReset } from '../refreshFlag';
import {
  deleteFeedPaneCache,
  readFeedPaneCache,
  writeFeedPaneCache,
} from '../paneCache';
import type { FeedCursor, FeedPage, FeedPost, FeedSettings } from '../types';
import { fetchPrivatePhotosPage, toPrivatePhotoError } from '@/features/privatePhotos/api';
import {
  consumePrivatePhotosDirty,
  isPrivatePhotosDirty,
} from '@/features/privatePhotos/refreshFlag';
import { PrivatePhotoGrid } from '@/features/privatePhotos/components/PrivatePhotoGrid';
import { AdminPrivatePhotoPeek } from '@/features/admin/AdminPrivatePhotoPeek';
import { AdminPrivatePhotoVisibilitySheet } from '@/features/admin/AdminPrivatePhotoVisibilitySheet';
import type { PrivatePhoto, PrivatePhotoCursor } from '@/features/privatePhotos/types';
import { subscribeDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import { subscribeTabReset } from '@/features/tabs/tabReset';

type FeedCategory = 'all' | 'video' | 'photo' | 'popular' | 'private';

const FEED_CATEGORIES: {
  key: FeedCategory;
  label: TranslationKey;
  icon: 'grid-outline' | 'play-circle-outline' | 'image-outline' | 'flame-outline' | 'lock-closed-outline';
}[] = [
  { key: 'all', label: 'discover.all', icon: 'grid-outline' },
  { key: 'video', label: 'feed.video', icon: 'play-circle-outline' },
  { key: 'photo', label: 'messages.previewPhoto', icon: 'image-outline' },
  { key: 'popular', label: 'wallet.popular', icon: 'flame-outline' },
  { key: 'private', label: 'privatePhotos.category', icon: 'lock-closed-outline' },
];

type CategoryRailItem =
  | { key: string; kind: 'category'; entry: (typeof FEED_CATEGORIES)[number] }
  | { key: string; kind: 'live' };

/** Video/Fotoğraf sekmesinde ilk açılışta yeterli içerik görünene kadar sayfa tamamlanır. */
const MIN_CATEGORY_FILL = 8;
const MAX_CATEGORY_FILL_PAGES = 4;

function matchesCategory(post: FeedPost, category: FeedCategory): boolean {
  if (category === 'all' || category === 'popular') return true;
  if (category === 'private') return false;
  const media = post.media[0];
  return Boolean(media && media.kind === category);
}

function visibleCountFor(items: FeedPost[], category: FeedCategory): number {
  if (category === 'all' || category === 'popular' || category === 'private') return items.length;
  return items.filter((post) => matchesCategory(post, category)).length;
}

function popularityScore(post: FeedPost): number {
  return post.likeCount * 2 + post.commentCount * 3 + post.starRatingCount * 4 + post.viewCount * 0.01;
}

const FEED_REVALIDATE_MS = 30_000;
/** Ekran açıkken yeni paylaşım yoklama aralığı. */
const LIVE_POLL_MS = 45_000;
/** Elle yenileme ile üst üste binmesin: iki canlı tazeleme arasındaki en az süre. */
const LIVE_MIN_GAP_MS = 8_000;
/** Askıda kalan ağ isteği akışı sonsuz iskelette bırakmasın diye tekil istek süresi. */
const FEED_REQUEST_DEADLINE_MS = 8_000;
/** İki deneme artı bekleme payı dahil; her şeye rağmen yükleme bu süreden fazla açık kalamaz. */
const FEED_LOAD_WATCHDOG_MS = 20_000;
/** Bu kaydırma mesafesinin altı "liste başında" sayılır (yeniler burada eklenir). */
const FEED_TOP_OFFSET = 48;
/** Bu mesafeden sonra listeye ekleme ve sıralama değişikliği donar (zıplama olmasın). */
const FEED_SCROLL_FREEZE_OFFSET = 140;

function withRequestDeadline<T>(promise: Promise<T>, ms = FEED_REQUEST_DEADLINE_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new DataError('errors.network', 'timeout'));
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** İlk açılışta simge yerine akışın iskeletini gösterir. */
function FeedSkeleton() {
  // Akış ızgarasıyla aynı yumuşak geometri: 12 px kenar boşluğu, 8 px aralık
  // ve yuvarlatılmış karolar; iskeletten gerçek içeriğe geçiş zıplamaz.
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 8,
        paddingHorizontal: 12,
        paddingTop: spacing.xs,
      }}
    >
      {[0, 1, 2].map((column) => (
        <View key={column} style={{ flex: 1, gap: 8 }}>
          {[0, 1].map((slot) => (
            <View
              key={slot}
              style={{
                aspectRatio: 1 / 1.55,
                borderRadius: 20,
                backgroundColor: colors.surface,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

interface DiscoverFeedPaneProps {
  onSearch?: () => void;
  /** Gönderi pencerelerindeki arama düğmesi; verilmezse düğme çizilmez. */
  onCallUser?: (userId: string) => void;
}

export function DiscoverFeedPane({ onSearch, onCallUser }: DiscoverFeedPaneProps) {
  const searchEnabled = useFeature('discover.search');
  const categoriesOn = useFeature('discover.feed_categories');
  const categoryAllOn = useFeature('discover.category_all');
  const categoryVideoOn = useFeature('discover.category_video');
  const categoryPhotoOn = useFeature('discover.category_photo');
  const categoryPopularOn = useFeature('discover.category_popular');
  const categoryPrivateOn = useFeature('discover.category_private');
  const hiddenChipOn = useFeature('discover.admin_hidden');
  const createPostOn = useFeature('discover.create_post');
  const privateNewOn = useFeature('private_photos.new');
  const { t, locale } = useI18n();
  const router = useRouter();
  // Izgaralar ekranın altına kadar akar; yüzen sekme kapsülü içeriğin üstünde
  // bindiği için son satırın altına kapsül kadar boşluk bırakılır.
  const gridBottomPadding = useTabBarBottomInset(spacing.lg);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const cached = readFeedPaneCache(userId);
  const [items, setItems] = useState<FeedPost[]>(cached?.items ?? []);
  const [cursor, setCursor] = useState<FeedCursor | null>(cached?.cursor ?? null);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? false);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [settings, setSettings] = useState<FeedSettings | null>(cached?.settings ?? null);
  const [category, setCategory] = useState<FeedCategory>('all');
  const restrictedContent = settings?.restrictedContent === true;
  const adminAccess = useFeedAdminAccess(userId);
  const {
    entries: hiddenEntries,
    hiddenIds: hiddenPostIds,
    hideWindow: hideWindowLocal,
    hideUserWindows: hideUserWindowsLocal,
    restoreWindow: restoreWindowLocal,
    restoreAll: restoreAllLocal,
  } = useHiddenFeedWindows(userId);
  const [adminPost, setAdminPost] = useState<FeedPost | null>(null);
  const [hiddenSheetOpen, setHiddenSheetOpen] = useState(false);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loadedOnceRef = useRef(Boolean(cached));
  const loadedAtRef = useRef(cached?.loadedAt ?? 0);
  const itemsRef = useRef<FeedPost[]>(cached?.items ?? []);
  const liveBusyRef = useRef(false);
  const liveAtRef = useRef(0);
  const cursorRef = useRef<FeedCursor | null>(cached?.cursor ?? null);
  const hasMoreRef = useRef<boolean>(cached?.hasMore ?? false);
  const categoryRef = useRef<FeedCategory>('all');
  const restrictedRef = useRef(cached?.settings?.restrictedContent === true);
  useEffect(() => {
    restrictedRef.current = restrictedContent;
    if (restrictedContent && categoryRef.current === 'private') {
      categoryRef.current = 'all';
      setCategory('all');
    }
  }, [restrictedContent]);
  const categories = useMemo(
    () => FEED_CATEGORIES.filter((entry) => entry.key !== 'private' || !restrictedContent),
    [restrictedContent]
  );
  const categoryEnabled = useMemo<Record<FeedCategory, boolean>>(
    () => ({
      all: categoryAllOn,
      video: categoryVideoOn,
      photo: categoryPhotoOn,
      popular: categoryPopularOn,
      private: categoryPrivateOn,
    }),
    [categoryAllOn, categoryVideoOn, categoryPhotoOn, categoryPopularOn, categoryPrivateOn]
  );
  // Yönetici bir kategori çipini kapattığında o filtrede kalınmaz; "Tümü"
  // varsayılan akışı korur, çipi kapatmak akışın kendisini durdurmaz.
  useEffect(() => {
    const current = categoryRef.current;
    if (current !== 'all' && !categoryEnabled[current]) {
      categoryRef.current = 'all';
      setCategory('all');
    }
  }, [categoryEnabled]);
  const visibleCategories = useMemo(
    () => (categoriesOn ? categories.filter((entry) => categoryEnabled[entry.key]) : []),
    [categories, categoriesOn, categoryEnabled]
  );
  const railItems = useMemo<CategoryRailItem[]>(() => {
    const items: CategoryRailItem[] = [];
    let liveAdded = false;
    for (const entry of visibleCategories) {
      items.push({ key: `discover.category_${entry.key}`, kind: 'category', entry });
      if (entry.key === 'all') {
        items.push({ key: 'discover.live_chip', kind: 'live' });
        liveAdded = true;
      }
    }
    if (!liveAdded) items.unshift({ key: 'discover.live_chip', kind: 'live' });
    return items;
  }, [visibleCategories]);
  const categoryRail = useLayoutSequence('discover', 'categories', railItems);
  const railCategorySignature = categoryRail
    .filter((item): item is Extract<CategoryRailItem, { kind: 'category' }> => item.kind === 'category')
    .map((item) => item.entry.key)
    .join('|');
  // Yönetici seçili kategoriyi Yerleşim Stüdyosundan gizlediyse akış o filtrede
  // kilitli kalmasın; görünür bir varsayılan olan "Tümü" içeriğine döner.
  useEffect(() => {
    const current = categoryRef.current;
    if (current === 'all') return;
    if (!railCategorySignature.split('|').includes(current)) {
      categoryRef.current = 'all';
      setCategory('all');
    }
  }, [railCategorySignature]);
  const loadingMoreHandlerRef = useRef<() => void>(() => undefined);
  const fillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const masonryRef = useRef<FlatList<FeedPost> | null>(null);
  const privateGridRef = useRef<FlatList<PrivatePhoto> | null>(null);
  // Izgara kaydırma konumu: kullanıcı aşağıdayken yeni gönderi başa eklenmez
  // ve çevrimiçi sıralaması donar; böylece kaydırma sırasında liste zıplamaz.
  const scrollYRef = useRef(0);
  const [scrolledDown, setScrolledDown] = useState(false);
  const pendingFreshRef = useRef<FeedPost[]>([]);

  useEffect(
    () =>
      subscribeDiscoverScrollToTop(() => {
        masonryRef.current?.scrollToOffset({ offset: 0, animated: true });
        privateGridRef.current?.scrollToOffset({ offset: 0, animated: true });
      }),
    []
  );

  // Özel Koleksiyon sekmesi kendi sayfalı listesini kullanır; normal akış verisini etkilemez.
  const [privateItems, setPrivateItems] = useState<PrivatePhoto[]>([]);
  const [privateLoading, setPrivateLoading] = useState(false);
  const [privateRefreshing, setPrivateRefreshing] = useState(false);
  const [privateLoadingMore, setPrivateLoadingMore] = useState(false);
  const [privateError, setPrivateError] = useState<TranslationKey | null>(null);
  const [privateMoreError, setPrivateMoreError] = useState<TranslationKey | null>(null);
  // reports.view yetkisi olan hesapta karta dokunmak orijinali bu önizlemede açar.
  const [reviewPeekId, setReviewPeekId] = useState<string | null>(null);
  // Akış görünürlüğü kararı: kart üzerindeki göz düğmesinden tek pencereyle verilir.
  const [moderatePhoto, setModeratePhoto] = useState<PrivatePhoto | null>(null);
  const privateRequestRef = useRef(0);
  const privateLoadedRef = useRef(false);
  const privateItemsRef = useRef<PrivatePhoto[]>([]);
  const privateCursorRef = useRef<PrivatePhotoCursor | null>(null);
  const privateHasMoreRef = useRef(false);
  const privateLoadingMoreRef = useRef(false);

  const loadPrivatePhotos = useCallback(async (mode: 'initial' | 'refresh' | 'quiet') => {
    if (restrictedRef.current) {
      setPrivateItems([]);
      setPrivateLoading(false);
      setPrivateRefreshing(false);
      return;
    }
    const requestId = ++privateRequestRef.current;
    if (mode === 'initial') setPrivateLoading(true);
    else if (mode === 'refresh') setPrivateRefreshing(true);
    if (mode !== 'quiet') {
      setPrivateError(null);
      setPrivateMoreError(null);
    }
    try {
      const page = await withRequestDeadline(fetchPrivatePhotosPage(null));
      if (privateRequestRef.current !== requestId) return;
      privateItemsRef.current = page.items;
      privateCursorRef.current = page.nextCursor;
      privateHasMoreRef.current = Boolean(page.nextCursor);
      setPrivateItems(page.items);
      setPrivateError(null);
      privateLoadedRef.current = true;
    } catch (caught) {
      if (privateRequestRef.current !== requestId) return;
      if (mode !== 'quiet' || privateItemsRef.current.length === 0) {
        setPrivateError(
          caught instanceof DataError
            ? caught.messageKey
            : toPrivatePhotoError(caught).messageKey
        );
      }
    } finally {
      if (privateRequestRef.current === requestId) {
        setPrivateLoading(false);
        setPrivateRefreshing(false);
      }
    }
  }, []);

  const loadMorePrivatePhotos = useCallback(async () => {
    const startCursor = privateCursorRef.current;
    if (!privateHasMoreRef.current || !startCursor || privateLoadingMoreRef.current) return;
    privateLoadingMoreRef.current = true;
    setPrivateLoadingMore(true);
    setPrivateMoreError(null);
    const requestId = privateRequestRef.current;
    try {
      const page = await withRequestDeadline(fetchPrivatePhotosPage(startCursor));
      if (privateRequestRef.current !== requestId) return;
      const seen = new Set(privateItemsRef.current.map((item) => item.id));
      const appended = page.items.filter((item) => !seen.has(item.id));
      const nextItems = appended.length > 0 ? [...privateItemsRef.current, ...appended] : privateItemsRef.current;
      privateItemsRef.current = nextItems;
      privateCursorRef.current = page.nextCursor;
      privateHasMoreRef.current = Boolean(page.nextCursor);
      setPrivateItems(nextItems);
    } catch (caught) {
      if (privateRequestRef.current !== requestId) return;
      setPrivateMoreError(
        caught instanceof DataError
          ? caught.messageKey
          : toPrivatePhotoError(caught).messageKey
      );
    } finally {
      privateLoadingMoreRef.current = false;
      setPrivateLoadingMore(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const privateDirty = consumePrivatePhotosDirty();
      if (!restrictedRef.current && (!privateLoadedRef.current || privateDirty || isPrivatePhotosDirty())) {
        if (categoryRef.current === 'private' || privateLoadedRef.current) {
          void loadPrivatePhotos(privateItemsRef.current.length === 0 ? 'initial' : 'quiet');
        }
      }
    }, [loadPrivatePhotos])
  );

  const scheduleCategoryFill = useCallback(() => {
    if (fillTimerRef.current) clearTimeout(fillTimerRef.current);
    fillTimerRef.current = setTimeout(() => {
      fillTimerRef.current = null;
      const active = categoryRef.current;
      if (active === 'all' || active === 'popular' || active === 'private') return;
      if (
        hasMoreRef.current &&
        visibleCountFor(itemsRef.current, active) < MIN_CATEGORY_FILL &&
        !loadingMoreRef.current
      ) {
        loadingMoreHandlerRef.current();
      }
    }, 0);
  }, []);

  useEffect(
    () => () => {
      if (fillTimerRef.current) clearTimeout(fillTimerRef.current);
    },
    []
  );

  // Güvenlik ağı: istek beklenmedik biçimde askıda kalsa bile iskelet yüklemesi
  // sonsuza kadar açık kalmaz; eski istek kimliği geçersiz kılınır ve hata/tekrar dene gösterilir.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      requestRef.current += 1;
      setLoading(false);
      setRefreshing(false);
      setError((prev) => prev ?? 'errors.network');
    }, 15_000);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  useEffect(() => {
    if (!adminNotice) return;
    const timer = setTimeout(() => setAdminNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [adminNotice]);

  // Hesap değişirse önceki hesabın akışı gösterilmez (render sırasında senkronlanır).
  const [cacheUserId, setCacheUserId] = useState(userId);
  if (cacheUserId !== userId) {
    const next = readFeedPaneCache(userId);
    setCacheUserId(userId);
    setItems(next?.items ?? []);
    setCursor(next?.cursor ?? null);
    setHasMore(next?.hasMore ?? false);
    setSettings(next?.settings ?? null);
    setLoading(!next);
    setError(null);
    setMoreError(null);
  }

  // Ref'ler yalnızca render dışında yazılır; hesap değişiminde önbellek tazeliği sıfırlanır.
  useEffect(() => {
    const next = readFeedPaneCache(userId);
    loadedAtRef.current = next?.loadedAt ?? 0;
    loadedOnceRef.current = Boolean(next);
    pendingFreshRef.current = [];
    scrollYRef.current = 0;
  }, [userId]);

  useEffect(() => {
    if (!userId || items.length === 0) return;
    writeFeedPaneCache(userId, {
      items,
      cursor,
      hasMore,
      settings,
      loadedAt: loadedAtRef.current || Date.now(),
    });
  }, [cursor, hasMore, items, settings, userId]);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'quiet' | 'reset') => {
    const requestId = ++requestRef.current;
    const blank = itemsRef.current.length === 0;
    // 'reset' görünürlük değişiminde (ör. cinsiyet seçimi) sessizce yeniler:
    // mevcut içerik yeni sayfa gelene kadar ekranda kalır, sonra tümüyle değişir.
    const soft = mode === 'quiet' || mode === 'reset';
    if (mode === 'initial' || (soft && blank)) setLoading(true);
    else if (mode === 'refresh') setRefreshing(true);
    if (!soft || blank) {
      setError(null);
      setMoreError(null);
    }
    try {
      // Ayarlar (kısıtlı içerik, kategori görünürlüğü) içeriği bekletmez: ayrı
      // istekle paralel gelir, yalnızca yanıt verdiğinde durumu günceller.
      void withRequestDeadline(fetchFeedSettings())
        .then((config) => {
          if (requestRef.current !== requestId || !config) return;
          setSettings(config);
        })
        .catch(() => undefined);
      // Kopan bağlantı/zaman aşımında kısa bekleyip bir kez daha denenir.
      const page = await runWithRetry(() => fetchFeedPage(null), {
        attempts: 2,
        timeoutMs: FEED_REQUEST_DEADLINE_MS,
        delayMs: 500,
        fallback: 'feed.errors.load',
      });
      if (requestRef.current !== requestId) return;
      // Kullanıcı birden fazla sayfa yüklediyse sessiz tazeleme listeyi kısaltmaz.
      if (mode === 'quiet' && itemsRef.current.length > page.items.length) {
        loadedAtRef.current = Date.now();
        setLoading(false);
        setRefreshing(false);
        return;
      }
      setItems(page.items);
      itemsRef.current = page.items;
      // Taze sayfa tüm listeyi değiştirdi; bekleyen canlı gönderiler artık gereksiz.
      pendingFreshRef.current = [];
      setCursor(page.nextCursor);
      cursorRef.current = page.nextCursor;
      setHasMore(Boolean(page.nextCursor));
      hasMoreRef.current = Boolean(page.nextCursor);
      loadedAtRef.current = Date.now();
      setError(null);
      // Akış içeriği hazır olur olmaz iskelet/spinner kalkar.
      setLoading(false);
      setRefreshing(false);
      const activeCategory = categoryRef.current;
      if (
        activeCategory !== 'all' &&
        activeCategory !== 'popular' &&
        activeCategory !== 'private' &&
        page.nextCursor &&
        visibleCountFor(page.items, activeCategory) < MIN_CATEGORY_FILL
      ) {
        scheduleCategoryFill();
      }
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      const mapped = caught instanceof DataError ? caught : toFeedError(caught, 'feed.errors.load');
      const cause = (mapped.cause ?? caught) as { message?: string; code?: string } | undefined;
      console.warn('[feed] load failed', mode, mapped.messageKey, cause?.code ?? '', cause?.message ?? '');
      // Elde veri varken sessiz yenileme hatası ekranı boşaltmaz.
      if (!soft || itemsRef.current.length === 0) {
        setError(mapped.messageKey);
      }
    } finally {
      if (requestRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [scheduleCategoryFill]);

  /**
   * Canlı akış: en yeni sayfada bu elimizdekilerden yeni gönderi var mı diye
   * bakılır ve yalnızca yeniler listenin başına eklenir. Kullanıcının daha önce
   * yüklediği sayfalar silinmez, liste kısalmaz.
   */
  const mergeNewPosts = useCallback(async () => {
    if (liveBusyRef.current || Date.now() - liveAtRef.current < LIVE_MIN_GAP_MS) return;
    if (itemsRef.current.length === 0) return;
    liveBusyRef.current = true;
    liveAtRef.current = Date.now();
    const requestId = requestRef.current;
    try {
      const page = await withRequestDeadline(fetchFeedPage(null));
      if (requestRef.current !== requestId) return;
      const known = new Set(itemsRef.current.map((item) => item.id));
      const fresh = page.items.filter((item) => !known.has(item.id));
      if (fresh.length === 0) return;
      // Kullanıcı listede aşağı kaydırılmışsa başa ekleme yapılmaz: eklenen her
      // gönderi görünen pencereleri birkaç kare oynatırdı. Yeniler bekletilir ve
      // kullanıcı başa dönünce eklenir.
      if (scrollYRef.current > FEED_TOP_OFFSET) {
        const pending = pendingFreshRef.current;
        const seenPending = new Set(pending.map((item) => item.id));
        const nextPending = [...fresh.filter((item) => !seenPending.has(item.id)), ...pending];
        pendingFreshRef.current = nextPending.slice(0, 30);
        return;
      }
      const merged = [...fresh, ...itemsRef.current];
      itemsRef.current = merged;
      setItems(merged);
      loadedAtRef.current = Date.now();
    } catch {
      // Sessiz: canlı yoklama akışı asla hata ekranına dönüştürmez.
    } finally {
      liveBusyRef.current = false;
    }
  }, []);

  /** Bekletilen yeni gönderileri listenin başına ekler (kullanıcı baştayken). */
  const flushPendingFresh = useCallback(() => {
    const fresh = pendingFreshRef.current;
    if (fresh.length === 0) return;
    pendingFreshRef.current = [];
    const known = new Set(itemsRef.current.map((item) => item.id));
    const add = fresh.filter((item) => !known.has(item.id));
    if (add.length === 0) return;
    const merged = [...add, ...itemsRef.current];
    itemsRef.current = merged;
    setItems(merged);
    loadedAtRef.current = Date.now();
  }, []);

  // Izgara kaydırma olayı: yalnızca eşik aşılınca durum değişir (kare başına
  // setState yok). Başa dönüşte bekletilen yeniler eklenir.
  const handleFeedScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      scrollYRef.current = y;
      if (y > FEED_SCROLL_FREEZE_OFFSET) {
        setScrolledDown(true);
        return;
      }
      if (y <= FEED_TOP_OFFSET) {
        setScrolledDown(false);
        flushPendingFresh();
      }
    },
    [flushPendingFresh]
  );

  // Yeni paylaşımın anında düşmesi için feed_posts'un realtime yayına alınması
  // gerekiyor; tablo RLS + select yetkisi olmadan yayına alınamadığı için şimdilik
  // tek yol aşağıdaki ekran açıkken yapılan yoklama.

  // Ekran açıkken periyodik yoklama: yeni paylaşımlar başa eklenir.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const timer = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        void mergeNewPosts();
      }, LIVE_POLL_MS);
      return () => clearInterval(timer);
    }, [mergeNewPosts, userId])
  );

  // useFocusEffect bazen ilk mount'ta tetiklenmeyebilir; güvenlik için useEffect ile de initial load.
  useEffect(() => {
    if (!userId || loadedOnceRef.current) return;
    loadedOnceRef.current = true;
    const cachedNow = readFeedPaneCache(userId);
    void load(cachedNow ? 'quiet' : 'initial');
  }, [load, userId]);

  // Cinsiyet seçimi gibi görünürlük sıfırlamalarında açık akış beklemeden
  // karşı cinsin içeriğine döner; odak değişimini beklemez.
  useEffect(() => {
    if (!userId) return undefined;
    return subscribeFeedReset(() => {
      consumeFeedDirty();
      deleteFeedPaneCache(userId);
      loadedOnceRef.current = true;
      void load('reset');
    });
  }, [load, userId]);

  useFocusEffect(
    useCallback(() => {
      const dirty = consumeFeedDirty();
      const cachedNow = readFeedPaneCache(userId);
      if (dirty) {
        loadedOnceRef.current = true;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      if (!loadedOnceRef.current) {
        loadedOnceRef.current = true;
        void load(cachedNow ? 'quiet' : 'initial');
        return;
      }
      // Yeni veri varsa simge göstermeden arka planda tazelenir.
      if (!cachedNow || Date.now() - cachedNow.loadedAt > FEED_REVALIDATE_MS) {
        void load('quiet');
      }
    }, [load, userId])
  );

  // Uygulama arka plandan dönünce veri bayatsa sessizce tazelenir.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        loadedOnceRef.current &&
        Date.now() - loadedAtRef.current > FEED_REVALIDATE_MS
      ) {
        void load('quiet');
      }
    });
    return () => subscription.remove();
  }, [load, userId]);

  const loadMore = useCallback(async () => {
    const activeCategory = categoryRef.current;
    const startCursor = cursorRef.current;
    if (!hasMoreRef.current || !startCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreError(null);
    const requestId = requestRef.current;
    try {
      let localCursor: FeedCursor | null = startCursor;
      let localHasMore: boolean = hasMoreRef.current;
      const appended: FeedPost[] = [];
      const seen = new Set(itemsRef.current.map((item) => item.id));
      let pagesFetched = 0;
      do {
        if (!localCursor) break;
        const page: FeedPage = await runWithRetry(() => fetchFeedPage(localCursor), {
          attempts: 2,
          timeoutMs: FEED_REQUEST_DEADLINE_MS,
          delayMs: 500,
          fallback: 'feed.errors.load',
        });
        if (requestRef.current !== requestId) return;
        pagesFetched += 1;
        for (const item of page.items) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          appended.push(item);
        }
        localCursor = page.nextCursor;
        localHasMore = Boolean(page.nextCursor);
        const combined = [...itemsRef.current, ...appended];
        const enough =
          activeCategory === 'all' ||
          activeCategory === 'popular' ||
          activeCategory === 'private' ||
          visibleCountFor(combined, activeCategory) >= MIN_CATEGORY_FILL;
        if (enough || !localHasMore) break;
      } while (pagesFetched < MAX_CATEGORY_FILL_PAGES);

      cursorRef.current = localCursor;
      hasMoreRef.current = localHasMore;
      setCursor(localCursor);
      setHasMore(localHasMore);
      if (appended.length > 0) {
        const nextItems = [...itemsRef.current, ...appended];
        itemsRef.current = nextItems;
        setItems(nextItems);
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      setMoreError(caught instanceof DataError ? caught.messageKey : 'feed.errors.load');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadingMoreHandlerRef.current = () => void loadMore();
  }, [loadMore]);

  const handleSelectCategory = useCallback(
    (next: FeedCategory) => {
      if (next === categoryRef.current) return;
      if (next === 'private' && restrictedRef.current) return;
      if (next !== 'all' && !categoryEnabled[next]) return;
      categoryRef.current = next;
      setCategory(next);
      setReviewPeekId(null);
      if (next === 'private') {
        if (!privateLoadedRef.current) {
          void loadPrivatePhotos('initial');
        } else if (isPrivatePhotosDirty()) {
          consumePrivatePhotosDirty();
          void loadPrivatePhotos('quiet');
        }
        return;
      }
      if (next === 'all' || next === 'popular') return;
      if (
        hasMoreRef.current &&
        visibleCountFor(itemsRef.current, next) < MIN_CATEGORY_FILL
      ) {
        scheduleCategoryFill();
      }
    },
    [categoryEnabled, loadPrivatePhotos, scheduleCategoryFill]
  );

  // Akış sekmesinden başka sekmeye geçilince kategori filtresi varsayılana döner.
  useEffect(
    () => subscribeTabReset('feed', () => handleSelectCategory('all')),
    [handleSelectCategory]
  );

  const applyPostPatch = useCallback((postId: string, patch: Partial<FeedPost>) => {
    const next = itemsRef.current.map((item) =>
      item.id === postId ? { ...item, ...patch } : item
    );
    itemsRef.current = next;
    setItems(next);
  }, []);

  const removePostLocal = useCallback((postId: string) => {
    const next = itemsRef.current.filter((item) => item.id !== postId);
    itemsRef.current = next;
    setItems(next);
    setAdminPost((current) => (current?.id === postId ? null : current));
  }, []);

  const removeUserPostsLocal = useCallback((bannedUserId: string) => {
    const next = itemsRef.current.filter((item) => item.userId !== bannedUserId);
    itemsRef.current = next;
    setItems(next);
    setAdminPost((current) => (current?.userId === bannedUserId ? null : current));
  }, []);

  const handleAdminHideWindow = useCallback(
    (post: FeedPost) => {
      hideWindowLocal(post);
      setAdminNotice(t('feedAdmin.noticeWindowHidden'));
    },
    [hideWindowLocal, t]
  );

  const handleAdminHideUserWindows = useCallback(
    (post: FeedPost) => {
      hideUserWindowsLocal(itemsRef.current.filter((item) => item.userId === post.userId));
      setAdminNotice(t('feedAdmin.noticeUserWindowsHidden', { username: post.username }));
    },
    [hideUserWindowsLocal, t]
  );

  const handleAdminBanned = useCallback(
    (bannedUserId: string) => {
      removeUserPostsLocal(bannedUserId);
      setAdminNotice(t('feedAdmin.noticeUserSuspended'));
    },
    [removeUserPostsLocal, t]
  );

  const openAdminForPost = useCallback((post: FeedPost) => {
    setAdminPost(post);
  }, []);

  const closeAdmin = useCallback(() => {
    setAdminPost(null);
  }, []);

  const openHiddenFromAdmin = useCallback(() => {
    setAdminPost(null);
    setHiddenSheetOpen(true);
  }, []);

  const closeHiddenSheet = useCallback(() => {
    setHiddenSheetOpen(false);
  }, []);

  // Pencerelerin otomatik sırası yazar sinyallerini (profil ziyareti, cinsiyet,
  // ücret, ülke) kullanır; ızgara aynı önbelleği paylaştığı için ek istek atmaz.
  const authorIds = useMemo(
    () => Array.from(new Set(items.map((post) => post.userId))).slice(0, 100),
    [items]
  );
  const signals = useFeedAuthorSignals(authorIds);
  // Canlı görüşme rozeti ve çevrimiçi önceliği tek yoklamadan gelir (30 sn,
  // ekran odaktayken); izleyicinin kendi pencereleri çevrimiçi sayılmaz.
  const { liveIds, onlineIds } = useFeedLivePresence(authorIds);

  // Çevrimiçi önceliği sıralamayı değiştirir. Kullanıcı aşağı kaydırınca 30
  // saniyelik varlık yoklaması gelse bile sıralama girdisi donar; aksi hâlde
  // pencereler gözünün önünde yer değiştirir ve ızgara titrerdi. Başa dönüşte
  // en güncel küme uygulanır.
  const [rankOnlineIds, setRankOnlineIds] = useState<ReadonlySet<string>>(onlineIds);
  useEffect(() => {
    if (scrolledDown) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ranking is frozen while scrolled
    setRankOnlineIds((prev) => (prev === onlineIds ? prev : onlineIds));
  }, [onlineIds, scrolledDown]);

  const visibleItems = useMemo(() => {
    const base =
      hiddenPostIds.size > 0 ? items.filter((item) => !hiddenPostIds.has(item.id)) : items;
    if (category === 'all') return rankFeedPosts(base, signals, rankOnlineIds);
    if (category === 'popular') {
      return [...base].sort(
        (a, b) =>
          popularityScore(b) - popularityScore(a) ||
          b.createdAt.localeCompare(a.createdAt) ||
          b.id.localeCompare(a.id)
      );
    }
    return rankFeedPosts(
      base.filter((post) => matchesCategory(post, category)),
      signals,
      rankOnlineIds
    );
  }, [items, category, hiddenPostIds, signals, rankOnlineIds]);

  // Tam ekran izleyici ızgaradaki sırayı izler: herhangi bir gönderiye
  // tıklanınca yukarı/aşağı kaydırarak tüm gönderiler sırayla izlenir;
  // liste başa/sona sarmalanır, son görselden sonra ilk görsel gelir.
  const viewerQueue = useMemo(() => visibleItems.map((item) => item.id), [visibleItems]);

  // Kampanya bannerları ızgaraya yöneticinin seçtiği sıraya girer: `slot`
  // kaçırıncı pencereden sonra geleceğini, `layout` şeklini belirler. Akışı
  // boğmasın diye en çok üç banner basılır; hedef yol ise uygulama içindeki
  // web sayfası ya da yöneticinin seçtiği ekran olur.
  const campaignGridOn = useFeature('discover.campaign_banner');
  const gridBanners = useCampaignGridBanners();
  // Canlı yayın pencereleri ("Yayın aç", en çok hediye/izleyici alan yayınlar
  // ve "Tüm yayınları gör") ızgaranın en başına düşer; kampanya bannerları
  // onların ardından gelir.
  const liveWindows = useLiveFeedWindows();
  // Özellik tanıtım pencereleri ızgaranın en başında, yöneticinin sırasıyla
  // durur; canlı yayın ve kampanya pencereleri onların ardından gelir.
  const introFeed = useFeatureIntroFeedWindows();
  const turkish = useMemo(() => (locale ?? 'tr').toLowerCase().startsWith('tr'), [locale]);
  const gridInsertions = useMemo<MasonryInsertion[]>(() => {
    const campaigns: MasonryInsertion[] = campaignGridOn
      ? gridBanners.slice(0, 3).map((row) => {
          const layout: CampaignGridLayout =
            row.layout === 'window' || row.layout === 'portrait' ? row.layout : 'strip';
          return {
            key: `campaign-${row.id}`,
            slot: row.slot ?? 0,
            layout,
            render: ({ width, height }) => (
              <CampaignGridTile
                banner={campaignContentOf(row, turkish)}
                layout={layout}
                width={width}
                height={height}
                onPress={() => openCampaignTarget(row, 'discover_grid')}
              />
            ),
          };
        })
      : [];
    return [...introFeed.insertions, ...liveWindows, ...campaigns];
  }, [campaignGridOn, gridBanners, introFeed.insertions, liveWindows, turkish]);

  useEffect(() => {
    if (!campaignGridOn) return;
    for (const row of gridBanners.slice(0, 3)) trackCampaignShown(row, 'discover_grid');
  }, [campaignGridOn, gridBanners]);

  const pushPostViewer = useCallback(
    (post: FeedPost, gift: boolean, comments = false) => {
      const media = post.media[0];
      const poster = media ? (media.kind === 'photo' ? media.url : media.thumbUrl) : null;
      const itemIndex = viewerQueue.indexOf(post.id);
      router.push({
        pathname: '/post/[id]',
        params: {
          id: post.id,
          poster: poster ?? '',
          url: media?.url ?? '',
          kind: media?.kind ?? '',
          mediaId: media?.id ?? '',
          ids: JSON.stringify(viewerQueue),
          index: String(itemIndex >= 0 ? itemIndex : 0),
          ...(gift ? { gift: '1' } : {}),
          ...(comments ? { comments: '1' } : {}),
        },
      });
    },
    [router, viewerQueue]
  );

  const openPost = useCallback(
    (post: FeedPost) => pushPostViewer(post, false),
    [pushPostViewer]
  );

  if (settings && !settings.enabled) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl }}>
        <Ionicons name="lock-closed-outline" size={34} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('feed.disabled')}
        </AppText>
      </View>
    );
  }

  const showHiddenChip = hiddenChipOn && adminAccess.available && hiddenEntries.length > 0;
  const showSearch = Boolean(onSearch && searchEnabled);
  const categoryBar = (
    <View
      style={[
        styles.categoryRow,
        Platform.OS === 'android' ? { paddingTop: spacing.sm, paddingBottom: spacing.sm } : null,
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={styles.categoryRail}
      >
        {categoryRail.map((item) => {
          if (item.kind === 'live') return <LiveGoLiveChip key={item.key} />;
          const entry = item.entry;
          const active = category === entry.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => handleSelectCategory(entry.key)}
              style={({ pressed }) => [
                styles.categoryChip,
                active ? styles.categoryChipActive : null,
                pressed ? { opacity: 0.85 } : null,
              ]}
            >
              <Ionicons
                name={entry.icon}
                size={15}
                color={active ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="caption"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={{ fontWeight: active ? '700' : '600', fontSize: 12.5 }}
              >
                {t(entry.label)}
              </AppText>
            </Pressable>
          );
        })}
        {showSearch ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.search')}
            hitSlop={6}
            onPress={onSearch}
            style={({ pressed }) => [
              styles.searchButton,
              pressed ? { opacity: 0.8 } : null,
            ]}
          >
            <Ionicons name="search" size={18} color={colors.text} />
          </Pressable>
        ) : null}
      </ScrollView>
      <LiveSeeAllButton />
      {showHiddenChip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('feedAdmin.hiddenChipA11y')}
          hitSlop={6}
          onPress={() => setHiddenSheetOpen(true)}
          style={({ pressed }) => [styles.hiddenChip, pressed ? { opacity: 0.8 } : null]}
        >
          <Ionicons name="eye-off-outline" size={14} color={colors.accent} />
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {t('feedAdmin.hiddenChipText', { count: hiddenEntries.length })}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );

  // Android'de kategori/arama çubuğu ızgaranın başlığı olarak akışa katılır;
  // aşağı kaydırınca içerikle birlikte yumuşakça katlanır. iOS'ta sabit kalır.
  const collapseToolbar = Platform.OS === 'android';
  const gridHeader = collapseToolbar ? categoryBar : undefined;

  return (
    <View style={{ flex: 1 }}>
      {collapseToolbar ? null : categoryBar}
      <GenderPromptBanner
        style={{ marginHorizontal: spacing.md, marginBottom: spacing.sm, marginTop: spacing.xs }}
      />
      {category === 'private' && !restrictedContent ? (
        <View style={{ flex: 1, paddingTop: collapseToolbar ? 0 : spacing.xs }}>
          <PrivatePhotoGrid
            listRef={privateGridRef}
            header={gridHeader}
            items={privateItems}
            loading={privateLoading && privateItems.length === 0}
            error={privateError}
            refreshing={privateRefreshing}
            loadingMore={privateLoadingMore}
            moreError={privateMoreError}
            onRefresh={() => void loadPrivatePhotos('refresh')}
            onRetry={() => void loadPrivatePhotos('initial')}
            onEndReached={() => void loadMorePrivatePhotos()}
            onPressPhoto={(photo) => {
              // Yönetici: ilana dokunmadan orijinali denetim amacıyla açar.
              if (adminAccess.canViewReports) {
                setReviewPeekId(photo.id);
                return;
              }
              router.push(`/private-photos/${photo.id}`);
            }}
            onModeratePhoto={
              adminAccess.canModerate
                ? (photo) => {
                    setReviewPeekId(null);
                    setModeratePhoto(photo);
                  }
                : undefined
            }
            emptyTitle={t('privatePhotos.empty.title')}
            emptyBody={t('privatePhotos.empty.body')}
            emptyActionLabel={privateNewOn ? t('privatePhotos.sell.cta') : undefined}
            onEmptyAction={privateNewOn ? () => router.push('/private-photos/new') : undefined}
            emptyIcon="lock-closed-outline"
            bottomPadding={gridBottomPadding}
          />
          {reviewPeekId ? (
            <AdminPrivatePhotoPeek
              key={reviewPeekId}
              photoId={reviewPeekId}
              onClose={() => setReviewPeekId(null)}
            />
          ) : null}
          {moderatePhoto ? (
            <AdminPrivatePhotoVisibilitySheet
              key={moderatePhoto.id}
              photo={moderatePhoto}
              onClose={() => setModeratePhoto(null)}
              onApplied={() => {
                setModeratePhoto(null);
                // Yöneticinin ızgarası kararı hemen yansıtmalı: kart silinmez,
                // gizli ilan yöneticiye işaretli görünmeye devam eder.
                void loadPrivatePhotos('quiet');
              }}
            />
          ) : null}
        </View>
      ) : loading ? (
        <>
          {collapseToolbar ? categoryBar : null}
          <View style={{ flex: 1, marginTop: spacing.xs }}>
            <FeedSkeleton />
          </View>
        </>
      ) : error ? (
        <>
          {collapseToolbar ? categoryBar : null}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl }}>
            <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t(error)}
            </AppText>
            <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
          </View>
        </>
      ) : (
        <ExploreMasonry
          listRef={masonryRef}
          header={gridHeader}
          bottomPadding={gridBottomPadding}
          items={visibleItems}
          liveIds={liveIds}
          insertions={gridInsertions}
          onPressPost={openPost}
          adminEnabled={adminAccess.available}
          onAdminPress={openAdminForPost}
          onCallUser={onCallUser}
          refreshing={refreshing}
          onRefresh={() => void load('refresh')}
          onScroll={handleFeedScroll}
          onEndReached={() => void loadMore()}
          footer={
            loadingMore ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : moreError ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void loadMore()}
                style={{ paddingVertical: spacing.lg, alignItems: 'center', gap: 4 }}
              >
                <AppText variant="caption" color={colors.danger}>
                  {t(moreError)}
                </AppText>
                <AppText variant="small" color={colors.accent}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            ) : null
          }
          empty={
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.xl,
                paddingTop: 72,
              }}
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="images-outline" size={30} color={colors.muted} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('feed.emptyTitle')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
                {t('feed.emptyBody')}
              </AppText>
              {createPostOn ? (
                <Button
                  label={t('feed.create')}
                  onPress={() => router.push('/feed/new')}
                  style={{ marginTop: spacing.md }}
                />
              ) : null}
            </View>
          }
        />
      )}
      {introFeed.viewer}
      {adminNotice ? (
        <View pointerEvents="none" style={styles.adminNoticeWrap}>
          <View style={styles.adminNotice}>
            <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} />
            <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
              {adminNotice}
            </AppText>
          </View>
        </View>
      ) : null}
      <FeedAdminSheet
        visible={Boolean(adminPost)}
        post={adminPost}
        access={adminAccess}
        currentUserId={userId}
        hiddenCount={hiddenEntries.length}
        onClose={closeAdmin}
        onPostPatched={(postId, patch) => {
          applyPostPatch(postId, patch);
          markFeedDirty();
          setAdminNotice(
            patch.status === 'visible'
              ? t('feedAdmin.noticePostRestored')
              : t('feedAdmin.noticePostReview')
          );
        }}
        onPostRemoved={(postId) => {
          removePostLocal(postId);
          markFeedDirty();
          setAdminNotice(t('feedAdmin.noticePostHidden'));
        }}
        onPostFeedHidden={(postId) => {
          removePostLocal(postId);
          markFeedDirty();
          setAdminNotice(t('feedAdmin.noticePostFeedHidden'));
        }}
        onUserBanned={handleAdminBanned}
        onHideWindow={handleAdminHideWindow}
        onHideUserWindows={handleAdminHideUserWindows}
        onOpenHidden={openHiddenFromAdmin}
      />
      <HiddenWindowsSheet
        visible={hiddenSheetOpen}
        entries={hiddenEntries}
        onClose={closeHiddenSheet}
        onRestore={restoreWindowLocal}
        onRestoreAll={restoreAllLocal}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  categoryRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  categoryRail: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  categoryChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  searchButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  hiddenChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    height: 34,
    paddingHorizontal: 10,
    marginStart: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  adminNoticeWrap: {
    position: 'absolute' as const,
    start: 0,
    end: 0,
    bottom: 84,
    alignItems: 'center' as const,
  },
  adminNotice: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
}));
