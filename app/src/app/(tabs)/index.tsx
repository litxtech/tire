import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Easing,
  FlatList,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VipBadge } from '@/components/ui/VipBadge';
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import { CampaignBannerBoard } from '@/features/campaigns';
import {
  LayoutFloatLayer,
  LayoutZone,
  portableNodes,
  resolveLayoutLabel,
  useResetOnLeave,
  type LayoutNodeMap,
} from '@/features/appLayout';
import { PlatformOversightBanner } from '@/features/platformOversight';
import { FeatureIntroPeopleStrip } from '@/features/featureIntros';
import { fetchCoinWallet } from '@/features/coins/api';
import { CoinBalanceChip } from '@/features/coins/components/CoinBalanceChip';
import {
  CoinCampaignHeaderButton,
  CoinCampaignWindow,
} from '@/features/coins/components/CoinCampaignWindow';
import { CoinPurchaseSheet } from '@/features/coins/components/CoinPurchaseSheet';
import { alertCallFailure } from '@/features/coins/components/useCoinPurchaseSheet';
import type { CoinWallet } from '@/features/coins/types';
import {
  getCoinWalletSnapshot,
  publishCoinWallet,
  subscribeCoinWallet,
} from '@/features/coins/walletStore';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  fetchCountryUserCounts,
  fetchDiscoverCountryOrder,
  fetchDiscoverPageBase,
  hydrateDiscoverUsers,
  recordProfileSearch,
} from '@/features/discover/api';
import { useHiddenDiscoverUsers } from '@/features/discover/adminHiddenUsers';
import {
  discoverCacheKey,
  DISCOVER_REVALIDATE_MS,
  isDiscoverCacheFresh,
  readDiscoverCache,
  subscribeDiscoverCover,
  updateDiscoverCache,
  writeDiscoverCache,
  type DiscoverCacheEntry,
} from '@/features/discover/cache';
import { computeDiscoverGrid, DISCOVER_GRID_GAP } from '@/features/discover/cardGrid';
import {
  loadDiscoverLayoutSettings,
  useDiscoverCardColumns,
} from '@/features/discover/layoutSettings';
import { ActivitySections } from '@/features/discover/components/ActivitySections';
import {
  DiscoverAdminSheet,
  HiddenDiscoverUsersSheet,
} from '@/features/discover/components/DiscoverAdminSheet';
import { DISCOVER_CARD_ASPECT, DiscoverCard } from '@/features/discover/components/DiscoverCard';
import { DiscoverHideSheet } from '@/features/discover/components/DiscoverHideSheet';
import { DiscoverFiltersModal } from '@/features/discover/components/DiscoverFiltersModal';
import { LiveStreamsPane } from '@/features/discover/components/LiveStreamsPane';
import { LivePeopleRail } from '@/features/lives/LivePeopleRail';
import { MostSearchedRail } from '@/features/discover/components/MostSearchedRail';
import { VipShowcaseRail } from '@/features/discover/components/VipShowcaseRail';
import { NewMembersPane } from '@/features/discover/components/NewMembersPane';
import { SurfaceAlerts } from '@/features/discover/components/SurfaceAlerts';
import type { NewMember } from '@/features/discover/newMembers';
import { fetchAgencyPublicProfile } from '@/features/agencies/api';
import { AgencyLeaderboardPane } from '@/features/agencies/components/AgencyLeaderboardPane';
import { AgencySuggestionPanel } from '@/features/agencies/components/AgencySuggestionPanel';
import {
  AgencySurfaceToggle,
  useDiscoverSurface,
} from '@/features/agencies/components/AgencySurfaceToggle';
import {
  getVisitedDiscoverSurfaces,
  setDiscoverSurface,
  subscribeDiscoverSurface,
} from '@/features/agencies/surface';
import { subscribeDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import { subscribeTabReset } from '@/features/tabs/tabReset';
import {
  getDiscoverViewMode,
  setDiscoverViewMode,
  subscribeDiscoverViewMode,
} from '@/features/discover/viewMode';
import { consumeDiscoverDirty, subscribeDiscoverRefresh } from '@/features/discover/refreshFlag';
import {
  DISCOVER_MORE_PAGE_SIZE,
  DISCOVER_PAGE_SIZE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import type {
  DiscoverCursor,
  DiscoverFilters,
  DiscoverPaginationMode,
  DiscoverUser,
} from '@/features/discover/types';
import { useFeedAdminAccess } from '@/features/feed/adminAccess';
import { DiscoverFeedPane } from '@/features/feed/components/DiscoverFeedPane';
import { StoryTray } from '@/features/stories/components/StoryTray';
import { GlobalVoiceBar } from '@/features/roomVoice/GlobalVoiceBar';
import { useRoomVoiceSession } from '@/features/roomVoice/RoomVoiceSession';
import { startDirectConversation } from '@/features/messages/api';
import { useFeature } from '@/features/featureControls';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { StartChatBanner } from '@/features/onboarding/components/StartChatBanner';
import { WelcomeCallBanner } from '@/features/calls/components/WelcomeCallBanner';
import {
  SupportQuickIconButton,
  SupportWhatsAppIconButton,
} from '@/features/support/components/SupportQuickEntry';
import { GenderPromptBanner } from '@/features/profile/components/GenderPromptBanner';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { StarEntryButton } from '@/features/star/StarEntryButton';
import { useTheme } from '@/features/theme/ThemeProvider';
import { prewarmWorldClockItems } from '@/features/worldClock/items';
import { useCountryNewPosts } from '@/features/worldClock/useCountryNewPosts';
import { useLeaderboardNewData } from '@/features/wealth/useLeaderboardNewData';
import { loadVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { runWithRetry } from '@/services/retry';

/**
 * Sürekli ayakta duran yüzeyler.
 *
 * Keşfet ekranı her yeniden çizildiğinde — sekme odaklanınca gelen tazeleme
 * patlamasında, arama kutusuna yazılan her tuşta, pull-to-refresh durumunda —
 * bu bileşenler de çiziliyor; oysa çoğu görünmez durumda ve ekranlarında hiçbir
 * şey yok. Prop kimlikleri kararlı tutulduğu sürece `memo` onları çizim
 * dışı bırakır. Tema değişimi `<Tabs key={mode}>` ile tüm ağacı zaten yeniden
 * kurar, bu yüzden bayram renk riski yoktur.
 */
const StaticCampaignBannerBoard = memo(CampaignBannerBoard);
const StaticPlatformOversightBanner = memo(PlatformOversightBanner);
const StaticGenderPromptBanner = memo(GenderPromptBanner);
const StaticStartChatBanner = memo(StartChatBanner);
const StaticWelcomeCallBanner = memo(WelcomeCallBanner);
const StaticAgencyLeaderboardPane = memo(AgencyLeaderboardPane);
const StaticNewMembersPane = memo(NewMembersPane);
const StaticLiveStreamsPane = memo(LiveStreamsPane);
const StaticAgencySuggestionPanel = memo(AgencySuggestionPanel);
const StaticDiscoverFeedPane = memo(DiscoverFeedPane);
const StaticDiscoverFiltersModal = memo(DiscoverFiltersModal);
const StaticDiscoverAdminSheet = memo(DiscoverAdminSheet);
const StaticHiddenDiscoverUsersSheet = memo(HiddenDiscoverUsersSheet);
const StaticDiscoverHideSheet = memo(DiscoverHideSheet);
const StaticCoinBalanceChip = memo(CoinBalanceChip);
const StaticStarEntryButton = memo(StarEntryButton);

/** Yalnızca sabit olan başlık stilleri: her çizimde yeni nesne üretilmez. */
const LIST_HEADER_STYLE = { marginTop: spacing.md } as const;
const LIST_HEADER_STYLE_XS = { marginTop: spacing.xs } as const;

const SIGO_LOGO = require('../../../assets/images/sigo-logo.png');

const DEFAULT_FILTERS: DiscoverFilters = {  countryCodes: [],
  // "Yalnızca çevrimiçi" filtresi kaldırıldı: liste her zaman tüm kullanıcıları
  // gösterir; sunucu sırası çevrimiçileri en başa, ardından diğerlerini dizer.
  onlineOnly: false,
  minPrice: MIN_PRICE_PER_MINUTE,
  maxPrice: MAX_PRICE_PER_MINUTE,
  search: '',
  languageCodes: [],
  minAge: null,
  maxAge: null,
  videoReady: false,
};

/** "Temizle" tüm filtreleri kaldırır; çevrimiçi filtresi de kapanır. */
const CLEARED_FILTERS: DiscoverFilters = {
  ...DEFAULT_FILTERS,
  onlineOnly: false,
};

// Yönetici sırası yüklenemezse kullanılacak varsayılan ülke çipi sırası.
const DEFAULT_COUNTRY_ORDER = ['VE', 'CO', 'MA', 'EG', 'PH', 'TR'];

// Liste sekmesi verisi sekmeye her dönüşte değil, bayatladığında sessizce tazelenir.
const COUNTRY_COUNTS_TTL = 5 * 60_000;
/** Kişiler listesi açıkken çevrimiçi durumun yakalanma aralığı. */
const DISCOVER_LIVE_REVALIDATE_MS = 10_000;
const DISCOVER_FILTERS_KEY = 'sigo.discover.filters.v2';
/** Eski anahtar: v2'ye geçerken diğer filtreler korunur, çevrimiçi varsayılana geçer. */
const DISCOVER_FILTERS_LEGACY_KEY = 'sigo.discover.filters.v1';
/** Ülke rayının son oturumdan kalan hali: açılışta çipler anında yerli yerinde olur. */
const COUNTRY_RAIL_KEY = 'sigo.discover.country-rail.v1';

let countryCountsCache: { at: number; rows: { code: string; count: number }[] } | null = null;
let countryOrderCache: { at: number; order: string[] } | null = null;

/**
 * Son oturumun ilk sayfası diskte tutulur: uygulama açılırken iskelet yerine
 * anında son bilinen kartlar çizilir, ağ tazelemesi arkadan sessizce gelir.
 * Yalnızca aramasız sorgular yazılır; bayat kayıt tazelenmiş sayılmaz.
 */
const DISCOVER_SNAPSHOT_KEY = 'sigo.discover.firstpage.v1';

interface DiscoverSnapshot {
  key: string;
  users: DiscoverUser[];
  cursor: DiscoverCursor | null;
  mode: DiscoverPaginationMode;
  hasMore: boolean;
}

function isSnapshotUser(value: unknown): value is DiscoverUser {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<DiscoverUser>;
  return typeof row.id === 'string' && typeof row.username === 'string';
}

function parseDiscoverSnapshot(raw: string): DiscoverSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as Partial<DiscoverSnapshot>;
    if (typeof parsed.key !== 'string' || !Array.isArray(parsed.users)) return null;
    const users = parsed.users.filter(isSnapshotUser);
    if (users.length === 0) return null;
    return {
      key: parsed.key,
      users,
      cursor: parsed.cursor ?? null,
      mode: parsed.mode === 'cursor' ? 'cursor' : 'offset',
      hasMore: parsed.hasMore === true,
    };
  } catch {
    return null;
  }
}

/** Önbellek anahtarının arama bölümü boş mu (arama terimi 5. sırada durur). */
function isSnapshotKey(key: string): boolean {
  try {
    const parts = JSON.parse(key) as unknown;
    return Array.isArray(parts) && parts[4] === '';
  } catch {
    return false;
  }
}

function saveDiscoverSnapshot(key: string, entry: DiscoverCacheEntry): void {
  if (!isSnapshotKey(key)) return;
  if (entry.users.length === 0) {
    // Görünürlük değişimi gibi boş listeler diskteki eski kartları da siler.
    void AsyncStorage.removeItem(DISCOVER_SNAPSHOT_KEY).catch(() => undefined);
    return;
  }
  const snapshot: DiscoverSnapshot = {
    key,
    users: entry.users,
    cursor: entry.cursor,
    mode: entry.mode,
    hasMore: entry.hasMore,
  };
  void AsyncStorage.setItem(DISCOVER_SNAPSHOT_KEY, JSON.stringify(snapshot)).catch(() => undefined);
}

/** Sunucudan gelen güncel çağrı/rozet bilgisini mevcut satırlara işler. */
function mergeHydratedUsers(prev: DiscoverUser[], hydrated: DiscoverUser[]): DiscoverUser[] {
  if (hydrated.length === 0) return prev;
  const byId = new Map(hydrated.map((user) => [user.id, user]));
  let changed = false;
  const next = prev.map((user) => {
    const fresh = byId.get(user.id);
    // Değişen bir alan yoksa aynı nesne referansı korunur; böylece kartın
    // memo'su bozulmaz ve tazeleme turunda tüm liste yeniden çizilmez.
    if (
      !fresh ||
      (user.inCall === fresh.inCall &&
        user.identityVerified === fresh.identityVerified &&
        user.identityGender === fresh.identityGender &&
        user.gender === fresh.gender)
    ) {
      return user;
    }
    changed = true;
    return {
      ...user,
      inCall: fresh.inCall,
      identityVerified: fresh.identityVerified,
      identityGender: fresh.identityGender,
      // Karttaki cinsiyet rozeti bu ikinci turda dolar (keşfet sorgusu
      // cinsiyet sütunu döndürmüyor); burada taşınmazsa hiç çizilmez.
      gender: fresh.gender,
    };
  });
  return changed ? next : prev;
}

function sameDiscoverUser(a: DiscoverUser, b: DiscoverUser): boolean {
  const left = a as unknown as Record<string, unknown>;
  const right = b as unknown as Record<string, unknown>;
  for (const key of Object.keys(right)) {
    if (left[key] !== right[key]) return false;
  }
  return true;
}

/**
 * Sunucudan gelen güncel sırayı uygular; çevrimiçi olanlar en üste taşınır.
 * İçerik ve sıra aynıysa önceki dizi korunur, böylece gereksiz yeniden çizim
 * olmaz; değişmeyen kartlar da aynı nesne referansıyla kalır. Hidrasyonla gelen
 * çağrı/rozet/cinsiyet bilgisi sunucunun boş döndürdüğü alanlarda korunur.
 */
function reconcileDiscoverUsers(prev: DiscoverUser[], fresh: DiscoverUser[]): DiscoverUser[] {
  if (fresh.length === 0) return prev.length === 0 ? prev : [];
  const prevById = new Map(prev.map((user) => [user.id, user]));
  let changed = prev.length !== fresh.length;
  const next = fresh.map((user) => {
    const old = prevById.get(user.id);
    if (!old) {
      changed = true;
      return user;
    }
    const merged: DiscoverUser = {
      ...user,
      inCall: old.inCall,
      pingMs: old.pingMs,
      gender: old.gender ?? user.gender,
      identityVerified: old.identityVerified,
      identityGender: old.identityGender,
      isPublisher: old.isPublisher,
    };
    if (sameDiscoverUser(old, merged)) return old;
    changed = true;
    return merged;
  });
  if (!changed) {
    for (let index = 0; index < next.length; index += 1) {
      if (next[index] !== prev[index]) return next;
    }
    return prev;
  }
  return next;
}

/**
 * Sessiz tazelemede ilk sayfayı yeni sunucu sırasıyla değiştirir. Kullanıcı
 * birkaç sayfa yüklediyse alttaki kartlar korunur; yalnızca baştaki sıra
 * (çevrimiçiler önce) güncellenir. Sonuç öncekiyle birebir aynıysa aynı dizi
 * döner.
 */
function applyFreshFirstPage(prev: DiscoverUser[], fresh: DiscoverUser[]): DiscoverUser[] {
  const head = reconcileDiscoverUsers(prev, fresh);
  if (fresh.length === 0 || prev.length <= DISCOVER_PAGE_SIZE) return head;
  const freshIds = new Set(fresh.map((user) => user.id));
  const tail = prev.filter((user) => !freshIds.has(user.id));
  // Yeni giren çevrimiçi bir profil başa eklenince liste uzamasın; son kart düşer.
  const next = [...head, ...tail].slice(0, prev.length);
  if (next.length === prev.length && next.every((user, index) => user === prev[index])) {
    return prev;
  }
  return next;
}

interface DiscoverRowsCacheEntry {
  hiddenIds: ReadonlySet<string>;
  columns: number;
  rows: DiscoverUser[][];
}

/** Kişiler ızgarasına giren coin kampanya penceresi hücresi. */
interface CoinCampaignCell {
  readonly kind: 'coin_campaign';
}
type DiscoverGridCell = DiscoverUser | CoinCampaignCell;
type DiscoverGridRow = DiscoverGridCell[];
const COIN_CAMPAIGN_CELL: CoinCampaignCell = { kind: 'coin_campaign' };

function isCoinCampaignCell(cell: DiscoverGridCell): cell is CoinCampaignCell {
  return 'kind' in cell && cell.kind === 'coin_campaign';
}

// Kampanya hücresi eklendikten sonraki satırları, temel satır önbelleği
// değişmediği sürece aynı referansla tekrar kullan: sessiz tazelemede tüm
// kartların yeniden çizilmesini önler.
const discoverDisplayRowsCache = new WeakMap<
  DiscoverUser[][],
  { columns: number; rows: DiscoverGridRow[] }
>();

/**
 * Görünen kişi satırlarının ilk profilinden hemen sonra tek bir coin kampanya
 * penceresi ekler; sütun sayısına göre ızgara yeniden akar (1 sütunda kartlar
 * arasında, 2/3 sütunda aynı satırda yan yana durur).
 */
function buildDiscoverDisplayRows(
  userRows: DiscoverUser[][],
  columns: number
): DiscoverGridRow[] {
  if (userRows.length === 0) return userRows;
  const safeColumns = Math.max(1, Math.round(columns));
  const cached = discoverDisplayRowsCache.get(userRows);
  if (cached && cached.columns === safeColumns) return cached.rows;

  const flat: DiscoverGridCell[] = [];
  let inserted = false;
  for (const row of userRows) {
    for (const user of row) {
      flat.push(user);
      if (!inserted) {
        flat.push(COIN_CAMPAIGN_CELL);
        inserted = true;
      }
    }
  }
  const rows: DiscoverGridRow[] = [];
  for (let index = 0; index < flat.length; index += safeColumns) {
    rows.push(flat.slice(index, index + safeColumns));
  }
  discoverDisplayRowsCache.set(userRows, { columns: safeColumns, rows });
  return rows;
}

// Kullanıcı dizisi başına gruplama önbelleği. Satır dizileri, içindeki
// kullanıcı nesneleri değişmediği sürece önceki referansıyla tekrar kullanılır;
// böylece tek bir kartın tazelenmesi tüm satırları yeniden çizdirmez. Kaydırma
// sırasında görülen takılma ve ısınma büyük ölçüde bu gereksiz yeniden
// çizimlerden kaynaklanıyordu.
const discoverRowsCache = new WeakMap<DiscoverUser[], DiscoverRowsCacheEntry>();
let lastDiscoverRows: DiscoverUser[][] = [];
let lastDiscoverColumns = 2;

function buildDiscoverRows(
  users: DiscoverUser[],
  hiddenIds: ReadonlySet<string>,
  columns: number
): DiscoverUser[][] {
  const safeColumns = Math.max(1, Math.round(columns));
  const cached = discoverRowsCache.get(users);
  if (cached && cached.hiddenIds === hiddenIds && cached.columns === safeColumns) {
    return cached.rows;
  }

  const visibleUsers = users.filter((entry) => !hiddenIds.has(entry.id));
  const previous = safeColumns === lastDiscoverColumns ? lastDiscoverRows : [];
  if (
    previous.length === Math.ceil(visibleUsers.length / safeColumns) &&
    visibleUsers.every(
      (entry, index) =>
        previous[Math.floor(index / safeColumns)][index % safeColumns] === entry
    )
  ) {
    return previous;
  }

  const grouped: DiscoverUser[][] = [];
  for (let index = 0; index < visibleUsers.length; index += safeColumns) {
    const slice = visibleUsers.slice(index, index + safeColumns);
    const old = previous[Math.floor(index / safeColumns)];
    grouped.push(
      old && old.length === slice.length && old.every((entry, position) => entry === slice[position])
        ? old
        : slice
    );
  }

  discoverRowsCache.set(users, { hiddenIds, columns: safeColumns, rows: grouped });
  lastDiscoverRows = grouped;
  lastDiscoverColumns = safeColumns;
  return grouped;
}

function clampPrice(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(Math.max(numeric, min), max);
}

interface DiscoverRowProps {
  item: DiscoverGridRow;
  /** Yönetici panelinden seçilen sütun sayısına göre hesaplanan pencere genişliği. */
  cardWidth: number;
  columns: number;
  adminEnabled: boolean;
  onOpen: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
  onReport: (user: DiscoverUser) => void;
  onAdmin: (user: DiscoverUser) => void;
  onHide: (user: DiscoverUser) => void;
  /** Coin kampanya penceresine dokununca satın alma sayfasını açar. */
  onOpenCoinCampaign?: () => void;
}

function discoverRowKey(item: DiscoverGridRow): string {
  return item
    .map((cell) => (isCoinCampaignCell(cell) ? 'coin-campaign' : cell.id))
    .join('_');
}

const DiscoverRow = memo(function DiscoverRow({ item, cardWidth, columns, adminEnabled, onOpen, onCall, onReport, onAdmin, onHide, onOpenCoinCampaign }: DiscoverRowProps) {
  const { t } = useI18n();
  return (
    // paddingTop satırlar arası dikey boşluğu hücre ölçümüne dahil eder; böylece
    // tüm satırlar eşit uzunlukta olur ve kaydırma ofsetleri şaşmaz.
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: DISCOVER_GRID_GAP, paddingTop: 10 }}>
      {item.map((cell) => {
        if (isCoinCampaignCell(cell)) {
          return (
            <CoinCampaignWindow
              key="coin-campaign"
              width={cardWidth}
              height={Math.round(cardWidth / DISCOVER_CARD_ASPECT)}
              onPress={() => onOpenCoinCampaign?.()}
            />
          );
        }
        return (
          <DiscoverCard
            key={cell.id}
            user={cell}
            width={cardWidth}
            onPress={() => onOpen(cell)}
            onCall={() => onCall(cell)}
            onReport={() => onReport(cell)}
            onAdmin={adminEnabled ? () => onAdmin(cell) : undefined}
            onHide={() => onHide(cell)}
          />
        );
      })}
      {item.length < columns ? (
        <View
          style={{
            width: cardWidth,
            aspectRatio: DISCOVER_CARD_ASPECT,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.borderStrong,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            padding: spacing.md,
          }}
        >
          <Ionicons name="sparkles-outline" size={20} color={colors.muted} />
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('discover.paneEnd')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
});

function DiscoverSkeleton({ cardWidth, columns }: { cardWidth: number; columns: number }) {
  return (
    <View style={{ gap: DISCOVER_GRID_GAP, paddingVertical: spacing.xs }}>
      {[0, 1, 2].map((row) => (
        <View
          key={row}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: DISCOVER_GRID_GAP }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <View
              key={column}
              style={{
                width: cardWidth,
                aspectRatio: DISCOVER_CARD_ASPECT,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Kişiler listesindeki ülke çekmecesinin açılma/kapanma kaydırma eşikleri (px). */
const DRAWER_OPEN_AT_PX = 4;
const DRAWER_CLOSE_AT_PX = 20;
/**
 * Çekmece ilk yerleşimde ölçülmeden önceki tahmini yüksekliği: hikâye şeridi
 * (104 + 8), ülke çipi satırı (~30) ve çekmece iç boşlukları (~20). İlk
 * ölçüm bunun yerini alır; böylece liste başlığındaki boşluk açılışta
 * değişmez ve kartlar sonradan aşağı zıplamaz.
 */
const DRAWER_ESTIMATED_HEIGHT = 162;
/**
 * Ülke çipi rayının sabit yüksekliği. iOS'ta yatay ScrollView'ın içerik kutusu
 * çerçevesinden yüksek ölçülürse (bayrak emojisinin satır kutusu, yazı tipi
 * yüklenmesi) görünüm düşeyde kaydırılabilir hâle gelip çipleri üstten kesik
 * bırakabiliyor; iki tarafa da aynı yükseklik verilerek düşey aralık sıfırlanır.
 */
const CHIP_ROW_HEIGHT = 34;

export default function ExploreScreen() {
  const { t, language, locale } = useI18n();
  const { mode } = useTheme();
  const tabBarBottom = useTabBarBottomInset(spacing.lg);
  const router = useRouter();
  const { openFull: openVoiceRoom } = useRoomVoiceSession();
  const { openUserPreview } = useUserPreview();
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();
  const discoverUserId = user?.id ?? null;
  // Kişi kartı pencereleri: yönetici panelinden seçilen sütun sayısı (1/2/3)
  // ekran genişliğiyle birlikte pencere boyutunu belirler. Ayar gelene kadar
  // varsayılan 2 sütun (bugünkü görünüm) çizilir.
  const { width: windowWidth } = useWindowDimensions();
  const discoverCardColumns = useDiscoverCardColumns();
  const discoverGrid = useMemo(
    () => computeDiscoverGrid(windowWidth, discoverCardColumns),
    [windowWidth, discoverCardColumns]
  );
  const feedAdminAccess = useFeedAdminAccess(discoverUserId);
  const {
    entries: hiddenDiscoverUsers,
    hiddenIds: hiddenDiscoverUserIds,
    hideUser: hideDiscoverUserLocal,
    restoreUser: restoreDiscoverUserLocal,
    restoreAll: restoreAllDiscoverUsersLocal,
  } = useHiddenDiscoverUsers(discoverUserId);
  const [adminDiscoverTarget, setAdminDiscoverTarget] = useState<DiscoverUser | null>(null);
  const [hiddenDiscoverOpen, setHiddenDiscoverOpen] = useState(false);
  const [hideDiscoverTarget, setHideDiscoverTarget] = useState<DiscoverUser | null>(null);
  const [adminDiscoverNotice, setAdminDiscoverNotice] = useState<string | null>(null);
  const { snapshot: vipSnapshot } = useVipStatusState();
  const isVip = Boolean(vipSnapshot?.isVip);
  const feedTabOn = useFeature('discover.tab_feed');
  const listTabOn = useFeature('discover.tab_list');
  // Kişiler listesindeki hikâye şeridi kendi anahtarıyla açılıp kapatılır;
  // Akıştaki şerit varsayılan discover.stories_tray anahtarını kullanır.
  const storiesTrayPeopleOn = useFeature('discover.stories_tray_people');
  const coinChipOn = useFeature('discover.coin_chip');
  const starOn = useFeature('discover.star');
  const giftsOn = useFeature('discover.gifts');
  const notificationsOn = useFeature('tab.notifications');
  const { unread: notificationsUnread } = useNotifications();
  const {
    count: countryNewCount,
    refresh: refreshCountryNewPosts,
    markSeen: markCountryNewSeen,
  } = useCountryNewPosts(user?.id ?? null);
  // Zenginler / hediye gönderenler sıralaması değiştiğinde Hediyeler
  // kısayolunda uyarı rozeti çıkar; sıralama sayfası açılınca söner.
  const wealthTabOn = useFeature('wealth.tab_wealth');
  const giftsTabOn = useFeature('wealth.tab_gifts');
  const { changes: leaderboardChanges, refresh: refreshLeaderboardNewData } =
    useLeaderboardNewData(discoverUserId);
  // Yalnızca açık sekmelerin değişimi sayılır; kapalı sekmenin verisi rozeti
  // hiç temizlenmeyecek şekilde açık tutmasın.
  const leaderboardNewTotal =
    (wealthTabOn ? leaderboardChanges.wealth : 0) + (giftsTabOn ? leaderboardChanges.gifts : 0);
  const searchOn = useFeature('discover.search');
  const countryChipsOn = useFeature('discover.country_chips');
  const priceFilterOn = useFeature('discover.price_filter');
  const vipFiltersOn = useFeature('discover.vip_filters');
  const worldClockOn = useFeature('discover.world_clock');
  const campaignBannerOn = useFeature('discover.campaign_banner');
  // Platform sahibi denetimde bannerı: yönetici panelinden bir sahip seçilip
  // mod açıldığında görünür.
  const platformOversightOn = useFeature('discover.platform_oversight');
  const adminHiddenOn = useFeature('discover.admin_hidden');
  // Ajanslar sekmesi: Keşfet listesinin üstünde kişi/ajans yüzey anahtarı.
  const agencyTabOn = useFeature('discover.agency_tab');
  const newTabOn = useFeature('discover.new_tab');
  // Birleşik arama önerisi: arama kutusunda Kişiler ile Ajanslar birlikte.
  const agencySearchOn = useFeature('discover.agency_search');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  // Arama kutusuna dokunulduğu an arama ekranı açılır; ilk harf beklenmez.
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Profil açma geri çağrısı satır belleğini bozmasın diye güncel arama
  // metni ref'te tutulur; yazar her tuş vuruşunda tüm satırlar yeniden çizilmez.
  const searchRef = useRef(search);
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [coinWallet, setCoinWallet] = useState<CoinWallet | null>(() =>
    getCoinWalletSnapshot(user?.id)
  );
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);
  const closeCoinSheet = useCallback(() => setCoinSheetOpen(false), []);
  const openCoinSheet = useCallback(() => setCoinSheetOpen(true), []);

  // Kararlı geri çağrılar. Aşağıdaki örtü/paneller `memo` ile sarılı; satır içi
  // ok fonksiyonları belleklemenin faydasını sıfıra indirirdi.
  const closeFilters = useCallback(() => setFiltersOpen(false), []);
  const openFilters = useCallback(() => setFiltersOpen(true), []);
  const closeAdminSheet = useCallback(() => setAdminDiscoverTarget(null), []);
  const openHiddenSheet = useCallback(() => setHiddenDiscoverOpen(true), []);
  const closeHiddenSheet = useCallback(() => setHiddenDiscoverOpen(false), []);
  const openDiscoverHide = useCallback((target: DiscoverUser) => setHideDiscoverTarget(target), []);
  const closeDiscoverHide = useCallback(() => setHideDiscoverTarget(null), []);
  const openStarPage = useCallback(() => router.push('/star'), [router]);
  const openProfileFromSuggestion = useCallback(
    ({ username, id }: { username: string; id: string }) => {
      // Öneri paneli yalnız arama sırasında görünür; açılan profil sayaca yazılır.
      void recordProfileSearch(id);
      router.push({ pathname: '/u/[username]', params: { username, id } });
    },
    [router]
  );
  // Ajans satırı kişisel profile değil ajansın vitrin sayfasına gider. Dokunuşta
  // ağ turu başlatılır: sayfa aynı modül önbelleğini paylaştığı için iskelet
  // görünmeden çizilir.
  const openAgencyFromSuggestion = useCallback(
    ({ username, id }: { username: string; id: string }) => {
      void fetchAgencyPublicProfile(id);
      router.push({ pathname: '/agencies/[username]', params: { username, id } });
    },
    [router]
  );

  // Uygulama açılışı doğrudan kullanıcı listesiyle karşılanır; akış ikinci görünümde.
  // Görünüm alt menüdeki "Keşfet"/"Akış" düğmeleriyle de değiştiği için depoda tutulur.
  const viewMode = useSyncExternalStore(
    subscribeDiscoverViewMode,
    getDiscoverViewMode,
    getDiscoverViewMode
  );

  useEffect(() => {
    if (viewMode === 'feed' && !feedTabOn && listTabOn) setDiscoverViewMode('list');
    else if (viewMode === 'list' && !listTabOn && feedTabOn) setDiscoverViewMode('feed');
  }, [viewMode, feedTabOn, listTabOn]);

  // Akış görünümünden çıkılınca arama odağı sıfırlanır: görünüm değişiminde
  // kutu çizimden kalktığı için eski odak geri dönüşte arama yüzeyini kendi
  // kendine açık bırakmasın. Temizlik işlevi, kutu sahneye veda ederken çalışır.
  useEffect(() => {
    if (viewMode !== 'feed') return undefined;
    return () => setSearchFocused(false);
  }, [viewMode]);

  // Kişi kartları ile ajanslar sıralaması aynı Keşfet ekranında yüzey değiştirir.
  const surface = useDiscoverSurface();
  const isFocused = useIsFocused();
  // Açılan her yüzey yerinde tutulur: geri dönünce listeler, görseller ve
  // videolar baştan yüklenmez, kaydırma konumu korunur.
  const visitedSurfaces = useSyncExternalStore(
    subscribeDiscoverSurface,
    getVisitedDiscoverSurfaces,
    getVisitedDiscoverSurfaces
  );

  useEffect(() => {
    if (!agencyTabOn && surface !== 'people') setDiscoverSurface('people');
    else if (!newTabOn && surface === 'new') setDiscoverSurface('people');
  }, [agencyTabOn, newTabOn, surface]);

  // Kullanıcı araması keşfet alanına taşındı; listede yalnızca filtre kalır.

  const [users, setUsers] = useState<DiscoverUser[]>([]);
  useEffect(
    () =>
      subscribeDiscoverCover((patch) => {
        setUsers((prev) => {
          let changed = false;
          const next = prev.map((entry) => {
            if (entry.id !== patch.userId || entry.coverUrl === patch.coverUrl) return entry;
            changed = true;
            return { ...entry, coverUrl: patch.coverUrl };
          });
          return changed ? next : prev;
        });
      }),
    []
  );
  const [loading, setLoading] = useState(true);
  const [revalidating, setRevalidating] = useState(false);
  // Arka plan tazeleme göstergesinin sahibi olan istek; istek yarışta kaybederse
  // (sessiz tazeleme requestRef'i ileri atabilir) göstergeyi yine de kaldırmalı.
  const revalidatingOwnerRef = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<DiscoverCursor | null>(null);
  const [paginationMode, setPaginationMode] = useState<DiscoverPaginationMode>('offset');
  const [filtersReady, setFiltersReady] = useState(false);
  const [countryCounts, setCountryCounts] = useState<{ code: string; count: number }[]>(
    () => countryCountsCache?.rows ?? []
  );
  const [countryOrder, setCountryOrder] = useState<string[]>(
    () => countryOrderCache?.order ?? DEFAULT_COUNTRY_ORDER
  );

  const requestRef = useRef(0);
  const usersRef = useRef<DiscoverUser[]>([]);
  const firstFocusRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  const listRef = useRef<FlatList<DiscoverGridRow>>(null);

  // Çubuğun alt kenarı kaydırma ilerledikçe belirir. JS sürücülü her kare
  // setValue yerine eşik geçişinde native sürücülü opaklık animasyonu çalışır.
  const [barEdgeOpacity] = useState(() => new Animated.Value(0));
  const barEdgeShownRef = useRef(false);
  const resetBarEdge = useCallback(() => {
    barEdgeShownRef.current = false;
    barEdgeOpacity.stopAnimation();
    barEdgeOpacity.setValue(0);
  }, [barEdgeOpacity]);

  // Liste boş/iskelet durumundan ilk kartlara geçerken içerik kısa ve yumuşak
  // bir süzülmeyle yerini alır: sert değişim yerine modern, hızlı bir giriş.
  // Önbellekten anında gelen kartlarda (boş durum hiç görünmediyse) animasyon
  // çalışmaz; ekran açılışta yenilenmiş gibi görünmez.
  const [listReveal] = useState(() => new Animated.Value(1));
  const listRevealStyle = useMemo(
    () => ({
      opacity: listReveal,
      transform: [
        { translateY: listReveal.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
      ],
    }),
    [listReveal]
  );
  const hadListRef = useRef(false);
  const sawEmptyListRef = useRef(false);
  useEffect(() => {
    if (loading && users.length === 0) sawEmptyListRef.current = true;
  }, [loading, users.length]);
  useEffect(() => {
    const hasUsers = users.length > 0;
    if (!hasUsers) {
      hadListRef.current = false;
      return undefined;
    }
    if (hadListRef.current) return undefined;
    hadListRef.current = true;
    if (!sawEmptyListRef.current) return undefined;
    sawEmptyListRef.current = false;
    listReveal.setValue(0);
    const animation = Animated.timing(listReveal, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [users.length, listReveal]);

  // Ülke çipleri, hikâye şeridi ve Genel Sesli Sohbet çubuğu kişi listesinde
  // listenin başlığının içinde, ızgarayla birlikte doğal olarak kayar; böylece
  // üst bölgeden başlayan düşey kaydırma da listeyi akıtır. Ajans/Yeni/Canlı
  // yüzeylerinde ise eşik geçişlerinde native aç/kapa animasyonuyla inen bir
  // çekmece katmanı kullanılır.
  const [drawerHeight, setDrawerHeight] = useState(DRAWER_ESTIMATED_HEIGHT);
  const [drawerTranslate] = useState(() => new Animated.Value(0));
  // Akış (feed) görünümünün üst bölümü (arama satırı, hikâye şeridi, genel
  // sesli sohbet çubuğu) ızgara kaydırıldıkça içerikle birlikte yukarı kayar.
  // Konum doğrudan ızgaranın native scroll ofsetinden türetilir; liste başına
  // dönünce kendiliğinden geri iner.
  const [feedHeaderHeight, setFeedHeaderHeight] = useState(0);
  const [feedHeaderScrollY] = useState(() => new Animated.Value(0));
  const drawerHeightRef = useRef(drawerHeight);
  const drawerScrollRef = useRef(0);
  // Programatik başa dönüşten hemen sonra eski konumdan gecikmeli gelen bir
  // kaydırma olayı çekmeceyi yanlışlıkla kapatmasın diye kısa süreli kilit.
  const drawerOpenLockRef = useRef(0);
  // Ajanslar paneli kendi FlatList'ini kaydırır; çekmece kararını bu ofset
  // besler. Kişi listesinin ofsetinden ayrı tutulur ki yüzeyler arasında
  // geçerken çekmece bir listenin konumuna değil, görünen listenin konumuna
  // göre yerleşsin.
  const agencyScrollRef = useRef(0);
  const [agencyScrollTopSignal, setAgencyScrollTopSignal] = useState(0);
  const drawerOpenRef = useRef(true);
  const drawerAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  // Programatik başa dönüş kilidi dolunca "kapat" kararını yeniden bakmak
  // için bekleyen zamanlayıcı; liste başa döndüyse iptal edilir.
  const pendingDrawerCloseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Görünen yüzeyin kaydırma olayları çekmeceyi yönetir; gizli kalan yüzeyin
  // (ör. Ajanslar'dan dönmüşken gizli ajans listesinin) ofset olayları
  // çekmeceyi kapatıp sayfa başında boş çekmece boşluğu bırakamaz.
  const surfaceRef = useRef(surface);

  // Akış üst bölümü: ölçülen yüksekliği kadar yukarı kayar, sonra görünüm
  // dışında kalır; aşağı kaydırınca aynı hızda geri gelir.
  const feedHeaderTranslate = useMemo(
    () =>
      feedHeaderScrollY.interpolate({
        inputRange: [0, Math.max(1, feedHeaderHeight)],
        outputRange: [0, -Math.max(1, feedHeaderHeight)],
        extrapolate: 'clamp',
      }),
    [feedHeaderHeight, feedHeaderScrollY]
  );

  const handleFeedHeaderLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const measured = Math.ceil(event.nativeEvent.layout.height);
      setFeedHeaderHeight((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
    },
    []
  );

  useEffect(() => {
    surfaceRef.current = surface;
  }, [surface]);

  const stopDrawerAnimation = useCallback(() => {
    drawerAnimRef.current?.stop();
    drawerAnimRef.current = null;
  }, []);

  const cancelPendingDrawerClose = useCallback(() => {
    if (pendingDrawerCloseRef.current !== null) {
      clearTimeout(pendingDrawerCloseRef.current);
      pendingDrawerCloseRef.current = null;
    }
  }, []);

  // Anında konum (başlangıç, filtre sıfırlama, yüzey değişimi): animasyon yok.
  const setDrawerOpen = useCallback(
    (open: boolean) => {
      drawerOpenRef.current = open;
      cancelPendingDrawerClose();
      stopDrawerAnimation();
      drawerTranslate.setValue(open ? 0 : -Math.max(1, drawerHeightRef.current));
    },
    [cancelPendingDrawerClose, drawerTranslate, stopDrawerAnimation]
  );

  // Kaydırma eşiği geçilince native sürücülü yumuşak aç/kapa.
  const animateDrawer = useCallback(
    (open: boolean) => {
      drawerOpenRef.current = open;
      if (open) cancelPendingDrawerClose();
      stopDrawerAnimation();
      const anim = Animated.timing(drawerTranslate, {
        toValue: open ? 0 : -Math.max(1, drawerHeightRef.current),
        duration: 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      drawerAnimRef.current = anim;
      anim.start(({ finished }) => {
        if (finished && drawerAnimRef.current === anim) drawerAnimRef.current = null;
      });
    },
    [cancelPendingDrawerClose, drawerTranslate, stopDrawerAnimation]
  );

  const handleDrawerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const measured = Math.ceil(event.nativeEvent.layout.height);
      setDrawerHeight((prev) => (Math.abs(prev - measured) > 1 ? measured : prev));
      // Liste hâlâ en üstteyken çekmece kapalı kalmışsa (geç gelen bir kaydırma
      // olayı vb.) yerleşim değişimi anında açık konuma getirir: listenin
      // başındayken çekmece boşluğu boş kalmaz.
      if (drawerScrollRef.current < DRAWER_CLOSE_AT_PX && !drawerOpenRef.current) {
        setDrawerOpen(true);
      }
    },
    [setDrawerOpen]
  );

  useEffect(() => {
    drawerHeightRef.current = drawerHeight;
    // Yükseklik değişirken çekmece kapalıysa yeni yüksekliğe göre tamamen
    // görünüm dışında kalmasını sağla (açıkken hedef zaten 0).
    if (!drawerOpenRef.current) {
      drawerTranslate.setValue(-Math.max(1, drawerHeight));
    }
  }, [drawerHeight, drawerTranslate]);

  useEffect(() => stopDrawerAnimation, [stopDrawerAnimation]);

  // Listeyi başa alan işlemler (filtre değişimi, yenileme, sekmeye dönüş)
  // çekmeceyi de anında açık konuma getirir; liste görünümün başında
  // olduğundan çekmece kartların üstüne binmez.
  const openRailDrawer = useCallback(() => {
    drawerScrollRef.current = 0;
    drawerOpenLockRef.current = Date.now() + 400;
    cancelPendingDrawerClose();
    setDrawerOpen(true);
  }, [cancelPendingDrawerClose, setDrawerOpen]);

  // Programatik başa dönüş kilidi dolunca çekmecenin durumunu görünen yüzeyin
  // son ofsetiyle uzlaştırır. Kilit sırasında liste eşiği geçmiş ve kullanıcı
  // kaydırmayı bırakmışsa çekmecenin yarı açık kalmasını önler.
  const scheduleDrawerCloseCheck = useCallback(
    (waitMs: number) => {
      cancelPendingDrawerClose();
      pendingDrawerCloseRef.current = setTimeout(() => {
        pendingDrawerCloseRef.current = null;
        const offset =
          surfaceRef.current === 'agencies' ? agencyScrollRef.current : drawerScrollRef.current;
        if (drawerOpenRef.current && offset >= DRAWER_CLOSE_AT_PX) animateDrawer(false);
      }, waitMs + 16);
    },
    [animateDrawer, cancelPendingDrawerClose]
  );

  // Kenar çizgisi eşiği: kişi listesi ve ajans sıralaması aynı mantığı paylaşır.
  const applyBarEdge = useCallback(
    (rawY: number) => {
      const y = Math.max(0, rawY);
      // Histerezis: 6–16 px arasında gidip gelmek çizgiyi sürekli açıp
      // kapatmasın.
      const shown = barEdgeShownRef.current ? y > 6 : y > 16;
      if (shown !== barEdgeShownRef.current) {
        barEdgeShownRef.current = shown;
        Animated.timing(barEdgeOpacity, {
          toValue: shown ? 1 : 0,
          duration: 160,
          useNativeDriver: true,
        }).start();
      }
    },
    [barEdgeOpacity]
  );

  // Ajans listesinde kaydırma olayı kenar çizgisini ve eşik geçişindeki
  // çekmece animasyonunu yönetir.
  const applyDrawerScroll = useCallback(
    (rawY: number) => {
      const y = Math.max(0, rawY);
      applyBarEdge(y);
      // Çekmece histerezisi: 20 px aşağıda tamamen kapanır, ancak liste 4 px
      // ve üstüne dönünce açılır. Aradaki bölgede mevcut durum korunur; böylece
      // küçük titrek kaydırmalar çekmeceyi açıp kapatmaz. Kaydırma durunca
      // `settleDrawer` bu ölü bölgeyi kapatır.
      const open = drawerOpenRef.current;
      if (!open && y <= DRAWER_OPEN_AT_PX) animateDrawer(true);
      else if (open && y >= DRAWER_CLOSE_AT_PX) {
        const remaining = drawerOpenLockRef.current - Date.now();
        if (remaining <= 0) animateDrawer(false);
        else scheduleDrawerCloseCheck(remaining);
      }
    },
    [animateDrawer, applyBarEdge, scheduleDrawerCloseCheck]
  );

  /**
   * Parmak kalkınca (ya da momentum bitince) kesin karar: histerezisin 4–20 px
   * ölü bölgesinde duran liste çekmeceyi kapalı bırakıp başta boş bir boşluk
   * göstermez. Kilit sırasındaysa programatik başa dönüş tamamlanana kadar
   * kısa bir süre beklenir.
   */
  const settleDrawer = useCallback(
    (rawY: number) => {
      const y = Math.max(0, rawY);
      if (!drawerOpenRef.current) {
        if (y < DRAWER_CLOSE_AT_PX) animateDrawer(true);
        return;
      }
      if (y >= DRAWER_CLOSE_AT_PX) {
        const remaining = drawerOpenLockRef.current - Date.now();
        if (remaining <= 0) animateDrawer(false);
        else scheduleDrawerCloseCheck(remaining);
      }
    },
    [animateDrawer, scheduleDrawerCloseCheck]
  );

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, event.nativeEvent.contentOffset.y);
      drawerScrollRef.current = y;
      // Gizli kalan yüzeyin (ör. ajans yüzeyindeyken kişi listesinin) geç
      // gelen kaydırma olayları çekmeceyi yönetmez.
      if (surfaceRef.current !== 'people') return;
      applyBarEdge(y);
      if (y >= DRAWER_CLOSE_AT_PX) drawerOpenRef.current = false;
      else if (y <= DRAWER_OPEN_AT_PX) drawerOpenRef.current = true;
    },
    [applyBarEdge]
  );

  const handleListScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, event.nativeEvent.contentOffset.y);
      drawerScrollRef.current = y;
      if (surfaceRef.current !== 'people') return;
      drawerOpenRef.current = y < DRAWER_CLOSE_AT_PX;
    },
    []
  );

  // Ajanslar paneli ofseti: aşağı kaydırınca üstteki ray + arama/sıralama
  // kartı çekmeceli kapanır, başa dönünce geri açılır.
  const handleAgencyScroll = useCallback(
    (y: number) => {
      const offset = Math.max(0, y);
      agencyScrollRef.current = offset;
      if (surfaceRef.current !== 'agencies') return;
      applyDrawerScroll(offset);
    },
    [applyDrawerScroll]
  );

  const handleAgencyScrollEnd = useCallback(
    (y: number) => {
      const offset = Math.max(0, y);
      agencyScrollRef.current = offset;
      if (surfaceRef.current !== 'agencies') return;
      settleDrawer(offset);
    },
    [settleDrawer]
  );

  useEffect(() => cancelPendingDrawerClose, [cancelPendingDrawerClose]);

  useEffect(
    () =>
      subscribeDiscoverScrollToTop(() => {
        // Sekme çubuğundan başa dönüş: liste yukarı akar, çekmece ve kenar
        // çizgisi anında açık kabul edilir. Kaydırma olayı gelmese bile
        // Android'de çekmece kapalı kalmaya devam etmez.
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
        drawerScrollRef.current = 0;
        agencyScrollRef.current = 0;
        resetBarEdge();
        // Kişi listesinde üst çekmece listenin başlığı içindedir ve kaydırma
        // animasyonuyla birlikte doğal olarak aşağı iner.
        openRailDrawer();
        // Ajanslar paneli de kendi listesini başa alsın (gizliyken bile konumu
        // sıfırlanır; yüzeye dönüldüğünde çekmece açık konumla uyumlu olur).
        setAgencyScrollTopSignal((n) => n + 1);
      }),
    [openRailDrawer, resetBarEdge]
  );

  useEffect(() => {
    if (!adminDiscoverNotice) return;
    const timer = setTimeout(() => setAdminDiscoverNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [adminDiscoverNotice]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  // Son kullanılan temel filtreler, ilk sayfa ve ülke rayı tek AsyncStorage
  // turunda okunur; filtreler hazır olmadan liste/çipler bekletilmez.
  useEffect(() => {
    let active = true;
    // AsyncStorage askıda kalırsa bile 3 saniye sonra filtreler hazır kabul edilir.
    const safetyTimer = setTimeout(() => {
      if (active) setFiltersReady(true);
    }, 3_000);
    let restoredFilters = DEFAULT_FILTERS;
    AsyncStorage.multiGet([
      DISCOVER_FILTERS_KEY,
      DISCOVER_FILTERS_LEGACY_KEY,
      DISCOVER_SNAPSHOT_KEY,
      COUNTRY_RAIL_KEY,
    ])
      .then((entries) => {
        if (!active) return;
        const readRaw = (key: string): string | null =>
          entries.find(([entryKey]) => entryKey === key)?.[1] ?? null;
        const readEntry = (key: string): Partial<DiscoverFilters> | null => {
          const raw = readRaw(key);
          if (!raw) return null;
          try {
            return JSON.parse(raw) as Partial<DiscoverFilters>;
          } catch {
            return null;
          }
        };
        const storedV2 = readEntry(DISCOVER_FILTERS_KEY);
        const storedLegacy = storedV2 ? null : readEntry(DISCOVER_FILTERS_LEGACY_KEY);
        const parsed = storedV2 ?? storedLegacy;
        if (parsed) {
          const minPrice = clampPrice(parsed.minPrice, MIN_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE, MAX_PRICE_PER_MINUTE);
          const maxPrice = clampPrice(parsed.maxPrice, MAX_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE, MAX_PRICE_PER_MINUTE);
          const validRange = minPrice <= maxPrice;
          restoredFilters = {
            ...DEFAULT_FILTERS,
            countryCodes: Array.isArray(parsed.countryCodes)
              ? parsed.countryCodes.filter((code): code is string => typeof code === 'string')
              : DEFAULT_FILTERS.countryCodes,
            // "Yalnızca çevrimiçi" filtresi kaldırıldı; liste her zaman
            // çevrimiçiler başta olacak şekilde tüm kullanıcıları gösterir.
            onlineOnly: false,
            minPrice: validRange ? minPrice : DEFAULT_FILTERS.minPrice,
            maxPrice: validRange ? maxPrice : DEFAULT_FILTERS.maxPrice,
          };
          setFilters(restoredFilters);
        }
        // Son oturumun ilk sayfası bellekteki önbelleğe alınır: kartlar iskelet
        // göstermeden ilk karede çizilir, bayat kabul edilip arkadan sessizce
        // tazelenir. Böylece açılışta ekran baştan yenilenmiş gibi olmaz.
        const snapshotRaw = readRaw(DISCOVER_SNAPSHOT_KEY);
        if (snapshotRaw) {
          const snapshot = parseDiscoverSnapshot(snapshotRaw);
          const key = discoverCacheKey(restoredFilters, '');
          if (snapshot && snapshot.key === key && !readDiscoverCache(key)) {
            writeDiscoverCache(key, {
              users: snapshot.users,
              cursor: snapshot.cursor,
              mode: snapshot.mode,
              hasMore: snapshot.hasMore,
              loadedAt: 0,
            });
          }
        }
        // Ülke rayı son oturumdan diskten anında boyanır; sunucu tazelemesi
        // odaklanınca arkadan gelir. Böylece çipler açılışta varsayılan sırayla
        // durup sonradan değişmez.
        if (!countryCountsCache || !countryOrderCache) {
          const railRaw = readRaw(COUNTRY_RAIL_KEY);
          if (railRaw) {
            try {
              const parsedRail = JSON.parse(railRaw) as { counts?: unknown; order?: unknown };
              if (!countryCountsCache && Array.isArray(parsedRail.counts)) {
                const rows = parsedRail.counts
                  .filter(
                    (row): row is { code: string; count: number } =>
                      typeof row === 'object' &&
                      row !== null &&
                      typeof (row as { code?: unknown }).code === 'string' &&
                      typeof (row as { count?: unknown }).count === 'number'
                  )
                  .map((row) => ({ code: row.code.toUpperCase(), count: row.count }));
                if (rows.length > 0) {
                  // `at: 0` bayat sayılır: odaklanmadaki tazeleme yeniden çeker.
                  countryCountsCache = { at: 0, rows };
                  setCountryCounts((prev) => (prev.length > 0 ? prev : rows));
                }
              }
              if (!countryOrderCache && Array.isArray(parsedRail.order)) {
                const order = parsedRail.order.filter(
                  (code): code is string => typeof code === 'string'
                );
                if (order.length > 0) {
                  countryOrderCache = { at: 0, order };
                  setCountryOrder((prev) => (prev === DEFAULT_COUNTRY_ORDER ? order : prev));
                }
              }
            } catch {
              // Bozuk ray kaydı açılışı etkilemez; sunucu tazelemesi doldurur.
            }
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(safetyTimer);
        if (active) setFiltersReady(true);
      });
    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    const stored = {
      countryCodes: filters.countryCodes,
      onlineOnly: filters.onlineOnly,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    };
    void AsyncStorage.setItem(DISCOVER_FILTERS_KEY, JSON.stringify(stored)).catch(() => undefined);
  }, [filtersReady, filters.countryCodes, filters.onlineOnly, filters.minPrice, filters.maxPrice]);

  const loadCountryCounts = useCallback(async () => {
    const countsFresh = countryCountsCache && Date.now() - countryCountsCache.at < COUNTRY_COUNTS_TTL;
    const orderFresh = countryOrderCache && Date.now() - countryOrderCache.at < COUNTRY_COUNTS_TTL;
    if (countsFresh && orderFresh) return;
    const [countsResult, orderResult] = await Promise.allSettled([
      countsFresh ? Promise.resolve(null) : fetchCountryUserCounts(),
      orderFresh ? Promise.resolve(null) : fetchDiscoverCountryOrder(),
    ]);
    if (countsResult.status === 'fulfilled' && countsResult.value) {
      const mapped = countsResult.value.map((row) => ({
        code: row.countryCode.toUpperCase(),
        count: row.userCount,
      }));
      countryCountsCache = { at: Date.now(), rows: mapped };
      setCountryCounts(mapped);
    }
    if (orderResult.status === 'fulfilled' && orderResult.value) {
      countryOrderCache = { at: Date.now(), order: orderResult.value };
      setCountryOrder(orderResult.value);
    }
    if (countryCountsCache && countryOrderCache) {
      void AsyncStorage.setItem(
        COUNTRY_RAIL_KEY,
        JSON.stringify({ counts: countryCountsCache.rows, order: countryOrderCache.order })
      ).catch(() => undefined);
    }
  }, []);

  const refreshCoinWallet = useCallback(async () => {
    try {
      const next = await fetchCoinWallet();
      publishCoinWallet(next);
      setCoinWallet(next);
    } catch {
      // Bakiye okunamazsa düğme son değeriyle kalır.
    }
  }, []);

  // Satın alma veya harcama sonrası bakiye paylaşılan anlık görüntüden gelir.
  useEffect(() => {
    if (!user) return;
    const current = getCoinWalletSnapshot(user.id);
    if (current) {
      void Promise.resolve().then(() =>
        setCoinWallet((prev) => (prev?.userId === current.userId ? prev : current))
      );
    }
    return subscribeCoinWallet((next) => {
      if (next.userId === user.id) setCoinWallet(next);
    });
  }, [user]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const queryKey = useMemo(
    () => discoverCacheKey(filters, debouncedSearch),
    [filters, debouncedSearch]
  );

  // Sorgu değişince aynı listede aşağıda kalınmasın.
  const previousQueryKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (previousQueryKeyRef.current === null) {
      previousQueryKeyRef.current = queryKey;
      return;
    }
    if (previousQueryKeyRef.current === queryKey) return;
    previousQueryKeyRef.current = queryKey;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    resetBarEdge();
    openRailDrawer();
  }, [queryKey, openRailDrawer, resetBarEdge]);

  // Önbellek isabetinde liste ilk karede çizilsin diye durum senkron uygulanır.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (authLoading || !user || !filtersReady) return;

    let active = true;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    const cached = readDiscoverCache(queryKey);
    setMoreError(null);

    if (cached) {
      // Önbellekteki ilk sayfa anında çizilir; bayatsa arka planda tazelenir.
      setUsers(cached.users);
      usersRef.current = cached.users;
      setCursor(cached.cursor);
      setPaginationMode(cached.mode);
      setHasMore(cached.hasMore);
      setError(null);
      setLoading(false);
      lastLoadedAtRef.current = cached.loadedAt;
      if (isDiscoverCacheFresh(cached)) {
        setRevalidating(false);
        return () => {
          active = false;
        };
      }
      revalidatingOwnerRef.current = requestId;
      setRevalidating(true);
    } else if (debouncedSearch.trim().length > 0 && usersRef.current.length > 0) {
      // Arama sırasında elde sonuç varken liste boşaltılıp iskelet bir daha
      // gösterilmez: önceki sonuçlar yeni yanıt gelene dek ekranda kalır,
      // kutu içindeki küçük gösterge arka plan yüklemesini bildirir.
      revalidatingOwnerRef.current = requestId;
      setRevalidating(true);
      setLoading(false);
      setError(null);
    } else {
      setLoading(true);
      setRevalidating(false);
      setUsers([]);
      usersRef.current = [];
      setCursor(null);
      setPaginationMode('offset');
      setHasMore(false);
      setError(null);
    }

    runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
      attempts: 2,
      timeoutMs: 8_000,
      delayMs: 500,
      fallback: 'errors.loadFailed',
    })
      .then((page) => {
        if (!active || requestId !== requestRef.current) return;
        // Oturum başlığı düştüğünde discover RPC'si hata fırlatmadan sıfır satır
        // döndürür. Önbellekten çizilmiş bir liste varken boş sayfayı onun yerine
        // çizmek ve önbelleğe yazmak, ekrandaki kişilerin kaybolup boş kalmasına
        // yol açardı; bu yüzden boş yanıt var olan listeyi ezmez.
        if (page.users.length === 0 && cached && cached.users.length > 0) {
          lastLoadedAtRef.current = Date.now();
          return;
        }
        const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
        const loadedAt = Date.now();
        const nextUsers = reconcileDiscoverUsers(usersRef.current, page.users);
        setUsers(nextUsers);
        usersRef.current = nextUsers;
        setCursor(page.nextCursor);
        setPaginationMode(page.mode);
        setHasMore(hasMoreNext);
        setError(null);
        lastLoadedAtRef.current = loadedAt;
        const firstPage: DiscoverCacheEntry = {
          users: page.users,
          cursor: page.nextCursor,
          mode: page.mode,
          hasMore: hasMoreNext,
          loadedAt,
        };
        writeDiscoverCache(queryKey, firstPage);
        saveDiscoverSnapshot(queryKey, firstPage);
        if (page.users.length > 0) {
          hydrateDiscoverUsers(page.users)
            .then((hydrated) => {
              if (!active || requestId !== requestRef.current) return;
              setUsers((prev) => mergeHydratedUsers(prev, hydrated));
              updateDiscoverCache(queryKey, (entry) => ({
                ...entry,
                users: mergeHydratedUsers(entry.users, hydrated),
              }));
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!active || requestId !== requestRef.current) return;
        if (!cached) {
          setUsers([]);
          usersRef.current = [];
          setHasMore(false);
          setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
        }
      })
      .finally(() => {
        if (active && requestId === requestRef.current) {
          setLoading(false);
          setRevalidating(false);
        } else if (revalidatingOwnerRef.current === requestId) {
          // İstek yarışta kaybetse de gösterge kalkmalı; yoksa arama kutusunda
          // dönen gösterge ve sayfalama kilitlenir.
          setRevalidating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, filtersReady, filters, debouncedSearch, queryKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Güvenlik ağı: filtreler hiç hazır olmazsa veya yükleme beklenmedik biçimde
  // askıda kalırsa 15 saniye sonra iskelet kaldırılır ve hata gösterilir.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      if (requestRef.current === 0) {
        // İlk yükleme hiç başlamadıysa filtreleri hazır kabul et.
        setFiltersReady(true);
      }
      requestRef.current += 1;
      setLoading(false);
      setRevalidating(false);
      setError((prev) => prev ?? 'errors.network');
    }, 15_000);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    setRefreshing(true);
    setMoreError(null);
    try {
      const page = await runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
        attempts: 2,
        timeoutMs: 8_000,
        delayMs: 500,
        fallback: 'errors.loadFailed',
      });
      if (requestId !== requestRef.current) return;
      // Parmakla yenilemede boş yanıt var olan listeyi silmez: ekran zaten
      // boşsa (filtreler hiç eşleşmiyorsa) boş çizilir, doluysa korunur.
      if (page.users.length === 0 && usersRef.current.length > 0) return;
      const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
      const loadedAt = Date.now();
      const nextUsers = reconcileDiscoverUsers(usersRef.current, page.users);
      setUsers(nextUsers);
      usersRef.current = nextUsers;
      setCursor(page.nextCursor);
      setPaginationMode(page.mode);
      setHasMore(hasMoreNext);
      setError(null);
      lastLoadedAtRef.current = loadedAt;
      const refreshedPage: DiscoverCacheEntry = {
        users: page.users,
        cursor: page.nextCursor,
        mode: page.mode,
        hasMore: hasMoreNext,
        loadedAt,
      };
      writeDiscoverCache(queryKey, refreshedPage);
      saveDiscoverSnapshot(queryKey, refreshedPage);
      if (page.users.length > 0) {
        hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      if (requestId === requestRef.current) setRefreshing(false);
    }
  }, [user, filters, debouncedSearch, queryKey]);

  // Sekmeye dönüşte simge göstermeden tazeler; hata olursa eldeki liste korunur.
  // `allowEmpty`: cinsiyet seçimi gibi görünürlük değişimlerinde yeni liste boş
  // olsa bile eski (yanlış cinsten) kartlar ekranda kalmaz.
  const silentRefresh = useCallback(async (force = false, allowEmpty = false) => {
    if (!user || !filtersReady) return;
    const requestId = ++requestRef.current;
    const query = { ...filters, search: debouncedSearch };
    try {
      const page = await runWithRetry(() => fetchDiscoverPageBase(query, DISCOVER_PAGE_SIZE, null, 0), {
        attempts: 1,
        timeoutMs: 8_000,
        fallback: 'errors.loadFailed',
      });
      if (requestId !== requestRef.current) return;
      // Görünürlük değişimi gibi zorunlu tazelemede eski listeyi tamamen yenisiyle
      // değiştir; aksi halde ilk sayfa yeni sunucu sırasına göre başa alınır
      // (çevrimiçiler önce), kullanıcının yüklediği alt sayfalar korunur.
      if (force) {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        resetBarEdge();
        openRailDrawer();
      }
      // Boş yanıt oturum başlığı düştüğünde de dönebilir; görünürlük değişimi
      // dışında var olan listeyi silmez.
      if (!allowEmpty && page.users.length === 0 && usersRef.current.length > 0) return;
      const prevUsers = usersRef.current;
      const nextUsers = force
        ? reconcileDiscoverUsers(prevUsers, page.users)
        : applyFreshFirstPage(prevUsers, page.users);
      const loadedAt = Date.now();
      lastLoadedAtRef.current = loadedAt;
      if (nextUsers === prevUsers && page.users.length > 0) {
        // Sunucu sırası ve içerik aynı: yeniden çizim, ağ ve disk yazımı yok.
        return;
      }
      const hasMoreNext = page.rawCount === DISCOVER_PAGE_SIZE;
      // Kullanıcı alt sayfalar yüklediyse imleç/sayfalama durumu korunur;
      // baş sayfa tazelemesi onu başa sarmamalı (yoksa "daha fazla" hep aynı
      // tekrar sayfasını ister). Zorunlu tazelemede liste başa döner.
      const keepPagingCursor = !force && prevUsers.length > page.users.length;
      setUsers(nextUsers);
      usersRef.current = nextUsers;
      if (!keepPagingCursor) {
        setCursor(page.nextCursor);
        setPaginationMode(page.mode);
        setHasMore(hasMoreNext);
      }
      setError(null);
      const silentPage: DiscoverCacheEntry = {
        users: page.users,
        cursor: page.nextCursor,
        mode: page.mode,
        hasMore: hasMoreNext,
        loadedAt,
      };
      writeDiscoverCache(queryKey, silentPage);
      saveDiscoverSnapshot(queryKey, silentPage);
      if (page.users.length > 0) {
        void hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch {
      // Sessiz tazeleme başarısızsa ekrandaki liste bozulmaz.
    }
  }, [
    user,
    filtersReady,
    filters,
    debouncedSearch,
    queryKey,
    openRailDrawer,
    resetBarEdge,
  ]);

  const handleLoadMore = useCallback(async () => {
    if (
      !user ||
      !filtersReady ||
      loading ||
      revalidating ||
      loadingMoreRef.current ||
      refreshing ||
      !hasMore
    ) {
      return;
    }
    loadingMoreRef.current = true;
    const requestId = requestRef.current;
    setLoadingMore(true);
    setMoreError(null);
    const query = { ...filters, search: debouncedSearch };
    const offset = usersRef.current.length;
    const pageCursor = paginationMode === 'cursor' ? cursor : null;
    try {
      const page = await runWithRetry(
        () => fetchDiscoverPageBase(query, DISCOVER_MORE_PAGE_SIZE, pageCursor, offset),
        { attempts: 2, timeoutMs: 8_000, delayMs: 500, fallback: 'errors.loadFailed' }
      );
      if (requestId !== requestRef.current) return;
      // Zaten yüklü kişileri ayıkla. Sayfa tamamen tekrar geldiyse (imleç
      // ilerlemiyor) uzatmayı denemek sonsuz yükleme döngüsü kurar; liste
      // sonuna ulaşılmış kabul edilir.
      const existing = new Set(usersRef.current.map((entry) => entry.id));
      const freshUsers = page.users.filter((entry) => !existing.has(entry.id));
      setCursor(page.nextCursor);
      setPaginationMode(page.mode);
      if (freshUsers.length === 0) {
        setHasMore(false);
      } else {
        const nextUsers = [...usersRef.current, ...freshUsers];
        usersRef.current = nextUsers;
        setUsers(nextUsers);
        setHasMore(page.rawCount === DISCOVER_MORE_PAGE_SIZE);
      }
      lastLoadedAtRef.current = Date.now();
      if (page.users.length > 0) {
        void hydrateDiscoverUsers(page.users)
          .then((hydrated) => {
            if (requestId !== requestRef.current) return;
            setUsers((prev) => mergeHydratedUsers(prev, hydrated));
            updateDiscoverCache(queryKey, (entry) => ({
              ...entry,
              users: mergeHydratedUsers(entry.users, hydrated),
            }));
          })
          .catch(() => undefined);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setMoreError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [
    user,
    filtersReady,
    loading,
    revalidating,
    refreshing,
    hasMore,
    filters,
    debouncedSearch,
    paginationMode,
    cursor,
    queryKey,
  ]);

  const silentRefreshRef = useRef(silentRefresh);
  useEffect(() => {
    silentRefreshRef.current = silentRefresh;
  }, [silentRefresh]);

  // Cinsiyet değişimi gibi görünürlük güncellemelerinde açık liste bekletilmeden tazelenir.
  useEffect(() => {
    if (!user || !filtersReady) return;
    return subscribeDiscoverRefresh(() => {
      consumeDiscoverDirty();
      void silentRefreshRef.current(true, true);
    });
  }, [user, filtersReady]);

  // Kişiler listesi önde ve görünürken çevrimiçi durum canlı kalsın: birkaç
  // saniyede bir ilk sayfa sessizce yeniden çekilir, sıra ancak sunucudan
  // farklı geldiyse değişir (çevrimiçi olanlar anında en üste geçer). Sekme
  // odakta değilken, akış/ajans yüzeyindeyken veya uygulama arka plandayken
  // istek atılmaz.
  useEffect(() => {
    if (!user || !filtersReady || !isFocused || viewMode !== 'list' || surface !== 'people') {
      return undefined;
    }
    let cancelled = false;
    const tick = () => {
      if (cancelled || AppState.currentState !== 'active') return;
      // Kart ızgarası düzeni (sütun sayısı) yönetici değişikliğini en geç bir
      // dakikada alır; önbellekli olduğundan çoğu turda istek atılmaz.
      void loadDiscoverLayoutSettings();
      if (loading || revalidating || refreshing || loadingMoreRef.current) return;
      // Kullanıcı listeyi aşağı kaydırdıysa üstteki sıra değişince kartlar
      // gözünün önünde zıplamasın; başa dönünce bir sonraki tur uygular.
      if (drawerScrollRef.current > 240) return;
      void silentRefreshRef.current();
    };
    const timer = setInterval(tick, DISCOVER_LIVE_REVALIDATE_MS);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      appStateSubscription.remove();
    };
  }, [user, filtersReady, isFocused, viewMode, surface, loading, revalidating, refreshing]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      // Kişi kartı pencere düzeni (yönetici ayarı) sekme odaklanınca tazelenir.
      void loadDiscoverLayoutSettings();
      // Ülke sayıları ilk ekranı bekletmesin; keşif akışı önce yüklenir.
      const countryTimer = setTimeout(() => {
        void loadCountryCounts();
      }, 700);
      void refreshCountryNewPosts();
      if (giftsOn && (wealthTabOn || giftsTabOn)) void refreshLeaderboardNewData();
      void loadVipStatus();
      void refreshCoinWallet();
      const dirty = consumeDiscoverDirty();
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return () => clearTimeout(countryTimer);
      }
      // Yeni veri varsa çekme göstergesi olmadan arka planda yenilenir.
      if (dirty) {
        void silentRefreshRef.current(true);
      } else if (Date.now() - lastLoadedAtRef.current > DISCOVER_REVALIDATE_MS) {
        void silentRefreshRef.current();
      }
      return () => clearTimeout(countryTimer);
    }, [user, loadCountryCounts, refreshCoinWallet, refreshCountryNewPosts, giftsOn, wealthTabOn, giftsTabOn, refreshLeaderboardNewData])
  );

  const handleOpenProfile = useCallback(
    (target: DiscoverUser) => {
      // Arama sırasında bir sonuçtan açılan profil "en çok arananlar" sayacına
      // yazılır; sunucu aynı arayan için günde yalnız bir kez sayar.
      if (searchRef.current.trim().length > 0) void recordProfileSearch(target.id);
      openUserPreview({
        id: target.id,
        username: target.username,
        firstName: target.firstName,
        lastName: target.lastName,
        avatarUrl: target.avatarUrl,
        bio: target.bio,
        countryCode: target.countryCode,
        identityVerified: target.identityVerified,
        identityGender: target.identityGender ?? null,
        gender: target.gender,
        pricePerMinute: target.pricePerMinute,
        isVip: target.isVip,
        isRich: target.isRich,
        isPublisher: target.isPublisher === true,
        isOnline: target.isOnline,
        lastSeenAt: target.lastSeenAt,
        inCall: target.inCall,
      });
    },
    [openUserPreview]
  );

  const handleCall = useCallback(
    (target: DiscoverUser) => {
      startCall(target.id).catch((error) => {
        alertCallFailure(t, error, openCoinSheet);
      });
    },
    [openCoinSheet, startCall, t]
  );

  /** Gönderi pencerelerindeki arama düğmesi; aynı coin sayfasını kullanır. */
  const handleCallUser = useCallback(
    (userId: string) => {
      startCall(userId).catch((error) => {
        alertCallFailure(t, error, openCoinSheet);
      });
    },
    [openCoinSheet, startCall, t]
  );

  const handleOpenGlobalVoice = useCallback(
    (conversationId: string) => {
      openVoiceRoom(conversationId, t('roomVoice.globalTitle'));
    },
    [openVoiceRoom, t]
  );

  const handleNewMemberOpen = useCallback(
    (member: NewMember) => {
      router.push({
        pathname: '/u/[username]',
        params: { username: member.username, id: member.id },
      });
    },
    [router]
  );

  const handleNewMemberMessage = useCallback(
    (member: NewMember) => {
      void startDirectConversation(member.id)
        .then((conversationId) => {
          router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
        })
        .catch(() => {
          Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
        });
    },
    [router, t]
  );

  const handleNewMemberCall = useCallback(
    (member: NewMember) => {
      startCall(member.id).catch((error) => {
        alertCallFailure(t, error, openCoinSheet);
      });
    },
    [openCoinSheet, startCall, t]
  );

  const handleReport = useCallback(
    (target: DiscoverUser) => {
      router.push({ pathname: '/report/[userId]', params: { userId: target.id } });
    },
    [router]
  );

  const handleAdminDiscoverOpen = useCallback((target: DiscoverUser) => {
    setAdminDiscoverTarget(target);
  }, []);

  const handleDiscoverHideConfirm = useCallback(
    (target: DiscoverUser) => {
      hideDiscoverUserLocal(target);
      setHideDiscoverTarget(null);
      setAdminDiscoverNotice(t('discoverHide.notice'));
    },
    [hideDiscoverUserLocal, t]
  );

  // Liste hücreleri kararlı geri çağrı alır; kaydırma sırasında başlık/durum
  // güncellemeleri tüm satırları yeniden çizmez.
  const renderDiscoverRow = useCallback(
    ({ item }: { item: DiscoverGridRow }) => (
      <DiscoverRow
        item={item}
        cardWidth={discoverGrid.cardWidth}
        columns={discoverGrid.columns}
        adminEnabled={feedAdminAccess.available}
        onOpen={handleOpenProfile}
        onCall={handleCall}
        onReport={handleReport}
        onAdmin={handleAdminDiscoverOpen}
        onHide={openDiscoverHide}
        onOpenCoinCampaign={openCoinSheet}
      />
    ),
    [
      discoverGrid.cardWidth,
      discoverGrid.columns,
      feedAdminAccess.available,
      handleOpenProfile,
      handleCall,
      handleReport,
      handleAdminDiscoverOpen,
      openDiscoverHide,
      openCoinSheet,
    ]
  );
  const discoverListContentStyle = useMemo(
    () => ({
      // Kartlar ekran kenarına biraz daha yaklaşır; liste pencereleri genişler.
      // Dikey boşluk contentContainer gap yerine satır hücresinin içinde tutulur;
      // gap, hücre ölçümlerine girmediği için VirtualizedList ofset tahminlerini
      // satır başına 10px kaydırır ve kaydırmada titreme yapar.
      paddingHorizontal: spacing.md,
      paddingTop: 0,
      paddingBottom: tabBarBottom,
      flexGrow: 1,
    }),
    [tabBarBottom]
  );

  const handleAdminDiscoverLocalHide = useCallback(
    (target: DiscoverUser) => {
      hideDiscoverUserLocal(target);
      setAdminDiscoverNotice('Profil sadece senden gizlendi.');
    },
    [hideDiscoverUserLocal]
  );

  const handleAdminDiscoverGlobalHidden = useCallback(
    (targetId: string) => {
      setUsers((prev) => {
        const next = prev.filter((entry) => entry.id !== targetId);
        usersRef.current = next;
        return next;
      });
      updateDiscoverCache(queryKey, (entry) => ({
        ...entry,
        users: entry.users.filter((candidate) => candidate.id !== targetId),
      }));
      setAdminDiscoverTarget(null);
      setAdminDiscoverNotice('Profil herkesten gizlendi.');
    },
    [queryKey]
  );

  const countryRail = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of countryCounts) counts.set(row.code, row.count);
    const orderRank = new Map<string, number>();
    countryOrder.forEach((code, index) => orderRank.set(code, index));
    for (const code of countryOrder) {
      if (!counts.has(code)) counts.set(code, 0);
    }
    const entries: { country: NonNullable<ReturnType<typeof getCountry>>; count: number }[] = [];
    counts.forEach((count, code) => {
      const country = getCountry(code);
      if (country) entries.push({ country, count });
    });
    entries.sort((a, b) => {
      const rankA = orderRank.get(a.country.code) ?? countryOrder.length;
      const rankB = orderRank.get(b.country.code) ?? countryOrder.length;
      return (
        rankA - rankB ||
        b.count - a.count ||
        a.country.code.localeCompare(b.country.code)
      );
    });
    return entries;
  }, [countryCounts, countryOrder]);

  const rows = useMemo(() => {
    const userRows = buildDiscoverRows(users, hiddenDiscoverUserIds, discoverGrid.columns);
    // Coin kampanyası yalnızca normal Kişiler ızgarasında, arama yokken araya
    // girer; arama sonuçları ve diğer yüzeyler sade kalır.
    const showCampaign =
      campaignBannerOn &&
      viewMode === 'list' &&
      surface === 'people' &&
      search.trim().length === 0;
    return showCampaign
      ? buildDiscoverDisplayRows(userRows, discoverGrid.columns)
      : (userRows as DiscoverGridRow[]);
  }, [
    users,
    hiddenDiscoverUserIds,
    discoverGrid.columns,
    campaignBannerOn,
    viewMode,
    surface,
    search,
  ]);

  const activeFilterCount =
    filters.countryCodes.length +
    (filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE ? 1 : 0) +
    (isVip
      ? filters.languageCodes.length +
        (filters.minAge !== null || filters.maxAge !== null ? 1 : 0) +
        (filters.videoReady ? 1 : 0)
      : 0);

  const modalFilters = useMemo(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch]
  );

  const handleApplyFilters = useCallback((next: DiscoverFilters) => {
    // Aramayı modal açıkken yazılan değerle koru.
    setFilters({ ...next, search: '' });
    setFiltersOpen(false);
  }, []);

  const handleClearFilters = () => {
    setFilters(CLEARED_FILTERS);
  };

  // Sekme unmount olmadığı için arama ve filtreler ekrandan ayrılırken de
  // taşınıyordu; kullanıcı dönünce yarım filtrelerle boşalmış liste görüyordu.
  const resetDiscoverQuery = useCallback(() => {
    setSearch('');
    setDebouncedSearch('');
    setFilters(DEFAULT_FILTERS);
    setFiltersOpen(false);
  }, []);
  useResetOnLeave(resetDiscoverQuery);
  // Keşfet ↔ Akış aynı rotayı paylaştığı için bu geçişte blur oluşmaz;
  // sekme çubuğundan hangi yöne geçilirse geçilsin arama ve filtreler sıfırlanır.
  useEffect(() => {
    const offDiscover = subscribeTabReset('discover', resetDiscoverQuery);
    const offFeed = subscribeTabReset('feed', resetDiscoverQuery);
    return () => {
      offDiscover();
      offFeed();
    };
  }, [resetDiscoverQuery]);

  const handleClearCountry = () => {
    setFilters((prev) => ({ ...prev, countryCodes: [] }));
  };

  const handleToggleCountry = (code: string) => {
    setFilters((prev) => {
      const selected = prev.countryCodes.includes(code);
      return {
        ...prev,
        countryCodes: selected
          ? prev.countryCodes.filter((entry) => entry !== code)
          : [...prev.countryCodes, code],
        // Liste her zaman çevrimiçiler başta olacak şekilde tüm kullanıcıları
        // gösterir; ülke seçimi yalnızca ülkeyi daraltır.
        onlineOnly: false,
      };
    });
  };

  // Feed'dan geri dönüldüğünde liste baştan görünür; kenar çizgisi açık
  // kalmasın, kişi listesinde çekmece de açık konuma gelsin. Ajanslar
  // yüzeyinde çekmecenin durumu panelin kendi kaydırma ofsetinden gelir;
  // "Yeni" ve "Canlı" yüzeylerinde ise daima açıktır.
  //
  // Liste görünümüne yeni girildiğinde liste baştan monte edilir (ofset 0);
  // kişi çekmecesi de başa hizalanır. Kişiler ↔ Ajanslar/Yeni/Canlı geçişinde
  // liste monte kalır, kaydırma konumunu korur; orada ofset sıfırlanmaz, çekmece
  // konumu aşağıdaki yüzey eşitlemesinden gelir.
  const prevViewModeRef = useRef(viewMode);
  useEffect(() => {
    const enteredList = prevViewModeRef.current !== viewMode && viewMode === 'list';
    prevViewModeRef.current = viewMode;
    if (viewMode !== 'list') return;
    resetBarEdge();
    if (surface === 'people' && enteredList) openRailDrawer();
  }, [openRailDrawer, resetBarEdge, surface, viewMode]);

  useEffect(() => {
    if (surface === 'people') {
      // Kişi listesinde üst çekmece listenin başlığının içindedir; kendi
      // kaydırma konumuyla doğal olarak hareket eder. Yalnızca diğer
      // yüzeylerde kullanılan animasyonlu çekmece durumu senkron tutulur.
      setDrawerOpen(drawerScrollRef.current < DRAWER_CLOSE_AT_PX);
      return;
    }
    if (surface === 'agencies') {
      // Ajanslar paneline dönüldüğünde de aynı kural: panel baştaysa ray ve
      // kontrol kartı görünür, aşağıdaysa çekmece kapalı kalır.
      setDrawerOpen(agencyScrollRef.current < DRAWER_CLOSE_AT_PX);
      return;
    }
    // Yeni ve Canlı panelleri sabit başlıklıdır; çekmece onlarda açık kalır.
    setDrawerOpen(true);
  }, [setDrawerOpen, surface, viewMode]);

  // Veri yeni geldiğinde (liste boştan doluya geçerken içerik boyu değişip
  // ofset sıfıra yaslanabilir ya da toparlanma sırasında geç bir kaydırma
  // olayı çekmeceyi kapatmış olabilir) liste gerçekten baştaysa çekmeceyi
  // açığa al. Boş boşluk ve kapalı çekmece bu durumda kalıcı olamaz.
  useEffect(() => {
    if (viewMode !== 'list' || surface !== 'agencies') return;
    if (drawerOpenRef.current) return;
    if (agencyScrollRef.current < DRAWER_CLOSE_AT_PX) animateDrawer(true);
  }, [animateDrawer, users, loading, error, refreshing, loadingMore, surface, viewMode]);

  // Keşfet alanında arama yapılıyorken içerik ızgarası yerine eşleşen
  // profiller görünür; ızgara durumu kaybolmasın diye gizli tutulur.
  const exploreSearching = search.trim().length > 0;
  // Akış görünümünde arama yüzeyi kutuya dokunulunca başlar; ilk harf
  // beklenmez. Liste görünümü bu yüzeyi kullanmaz.
  const searchSurface = viewMode === 'feed' && (exploreSearching || searchFocused);

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </Screen>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  const renderCoinChip = () =>
    coinChipOn ? (
      <StaticCoinBalanceChip
        coins={coinWallet?.totalCoins ?? null}
        onPress={openCoinSheet}
      />
    ) : null;

  // SIGO STAR kartları akıştan kaldırıldı; giriş noktası başlıktaki altın düğme.
  const renderStarAction = () =>
    starOn ? <StaticStarEntryButton onPress={openStarPage} /> : null;

  // Hızlı destek girişi listenin ilk kartı yerine SIGO STAR'ın yanında duran
  // yuvarlak simge olarak başlıkta yaşar; aynı hızlı bildirim ekranını açar.
  const renderSupportAction = () => (
    <SupportQuickIconButton
      accessibilityLabel={resolveLayoutLabel('discover.support', t('support.quick.button'), language)}
    />
  );

  // WhatsApp destek hattı, Destek simgesinin hemen yanında yeşil yuvarlak düğme.
  const renderWhatsAppAction = () => (
    <SupportWhatsAppIconButton
      accessibilityLabel={resolveLayoutLabel('discover.whatsapp', t('support.whatsappButton'), language)}
    />
  );

  // Marka satırı her iki görünümde de aynı yerde durur: solda logo, sağda kısayollar.
  const renderBrand = () => (
    <View style={styles.brandRow}>
      {/* Koyu temada beyaz, açık/pembe temada tatlı pembe logo; her temada canlı durur. */}
      <Image
        source={SIGO_LOGO}
        style={styles.brandLogo}
        contentFit="contain"
        tintColor={mode === 'dark' ? '#FFFFFF' : '#EC4899'}
      />
    </View>
  );

  // Başlık kısayolları tek boyutta (36×36) durur; coin çipiyle aynı çizgide kalır.
  // Her kısayol ayrı çizim işlevi döndürür: Yerleşim Stüdyosu böylece tek bir
  // düğmeyi başka bölgeye taşıyabiliyor, tüm grubu değil.
  // Ray kısayolları (Dünya saati, Hediyeler) 32×32 tatlı gradyan haplar
  // olarak kişi/ajans/yeni rayının sağında durur; En Zenginler ayrı bir düğme
  // değildir, Hediyeler sayfasının içindeki sekmedir.
  const RAIL_SHORTCUT_GRADIENTS = {
    clock: ['#9FE6FF', '#38BDF8'],
    gifts: ['#FFC2DF', '#FF6FAE'],
  } as const;

  const renderWorldClockAction = () =>
    worldClockOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          countryNewCount > 0
            ? `${resolveLayoutLabel('discover.world_clock', t('worldClock.title'), language)} · ${t('worldClock.newBadge', { count: countryNewCount })}`
            : resolveLayoutLabel('discover.world_clock', t('worldClock.title'), language)
        }
        hitSlop={8}
        onPressIn={() => prewarmWorldClockItems(language, locale)}
        onPress={() => {
          markCountryNewSeen();
          router.push('/world-clock');
        }}
        style={[styles.railShortcut, { backgroundColor: RAIL_SHORTCUT_GRADIENTS.clock[0] }]}
      >
        <LinearGradient
          colors={[...RAIL_SHORTCUT_GRADIENTS.clock]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.railShortcutFill}
          pointerEvents="none"
        />
        <Ionicons name="earth-outline" size={16} color="#08324A" />
        {countryNewCount > 0 ? (
          <View style={styles.countryNewBadge}>
            <AppText color="#FFFFFF" style={styles.countryNewBadgeText} numberOfLines={1}>
              {countryNewCount > 99 ? '99+' : countryNewCount}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    ) : null;

  const renderGiftsAction = () =>
    giftsOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          leaderboardNewTotal > 0
            ? `${resolveLayoutLabel('discover.gifts', t('wealth.tab.gifts'), language)} · ${t('wealth.newDataAlert')}`
            : resolveLayoutLabel('discover.gifts', t('wealth.tab.gifts'), language)
        }
        hitSlop={8}
        onPress={() => router.push({ pathname: '/wealth', params: { tab: 'gifts' } })}
        style={[styles.railShortcut, { backgroundColor: RAIL_SHORTCUT_GRADIENTS.gifts[0] }]}
      >
        <LinearGradient
          colors={[...RAIL_SHORTCUT_GRADIENTS.gifts]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.railShortcutFill}
          pointerEvents="none"
        />
        <Ionicons name="gift-outline" size={16} color="#4A0F2E" />
        {leaderboardNewTotal > 0 ? (
          <View style={styles.leaderboardNewBadge}>
            <AppText color="#FFFFFF" style={styles.countryNewBadgeText} numberOfLines={1}>
              {leaderboardNewTotal > 99 ? '99+' : leaderboardNewTotal}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    ) : null;

  const renderNotificationsAction = () =>
    notificationsOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resolveLayoutLabel('tab.notifications', t('tabs.notifications'), language)}
        hitSlop={8}
        onPress={() => router.push('/notifications')}
        style={[styles.notificationsButton, { backgroundColor: '#A78BFA' }]}
      >
        <LinearGradient
          colors={['#A78BFA', '#6D4DF2']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.notificationsFill}
          pointerEvents="none"
        />
        <Ionicons
          name={notificationsUnread > 0 ? 'notifications' : 'notifications-outline'}
          size={21}
          color="#FFFFFF"
        />
        {notificationsUnread > 0 ? (
          <View style={styles.notificationsBadge}>
            <AppText
              color="#FFFFFF"
              style={{ fontSize: 10, fontWeight: '800', lineHeight: 12 }}
              numberOfLines={1}
            >
              {notificationsUnread > 99 ? '99+' : notificationsUnread}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    ) : null;

  const renderCampaignHero = () =>
    campaignBannerOn ? (
      <StaticCampaignBannerBoard onOpenCoinCampaign={openCoinSheet} />
    ) : null;

  const renderOversightBanner = () =>
    platformOversightOn ? <StaticPlatformOversightBanner /> : null;

  const renderAgencySurface = () =>
    viewMode === 'list' ? (
      <View style={styles.surfaceRow}>
        <AgencySurfaceToggle
          showToggle={agencyTabOn}
          trailing={
            <LayoutZone
              screen="discover"
              zone="rail"
              nodes={discoverNodes}
              style={styles.railShortcuts}
              fallback={null}
            />
          }
        />
      </View>
    ) : null;

  // "Akış"/"Liste" görünüm anahtarı alt menüye taşındı; başlıkta artık durmaz.

  // Kullanıcı araması keşfet alanında; listenin filtre düğmesi kaldırıldı,
  // filtreler ülke çiplerinden ve VIP filtre çipinden yönetilir.
  const renderSearchRow = () => {
    if (!searchOn) return null;
    // Arama yüzeyinde iskelet çizilmediği için yüklemenin tek işareti kutu
    // içinde dönen bu küçük göstergedir.
    const busy = revalidating || (loading && searchSurface);
    return (
      <View style={styles.exploreSearchWrap}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={17} color={colors.muted} />
            <TextInput
              ref={searchInputRef}
              placeholder={t('discover.searchPlaceholder')}
              placeholderTextColor={colors.muted}
              value={search}
              onChangeText={setSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={{ flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 }}
            />
            {search.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('discover.clear')}
                hitSlop={8}
                onPress={() => setSearch('')}
              >
                <Ionicons name="close-circle" size={17} color={colors.muted} />
              </Pressable>
            ) : null}
            {busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
          </View>
          {campaignBannerOn && !searchSurface ? (
            <CoinCampaignHeaderButton onPress={openCoinSheet} />
          ) : null}
        </View>
      </View>
    );
  };

  // Ülke çipleri ile etkin filtreler tek sırada: ayrı bir satır yer kaplamasın.
  // Ajanslar yüzeyinde yalnızca ülke çipleri kalır; kişi filtreleri orada geçersiz.
  const renderChips = (agencyMode = false, hidden = false) => {
    if (hidden) return null;
    return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      alwaysBounceVertical={false}
      contentInsetAdjustmentBehavior="never"
      style={styles.chipRail}
      contentContainerStyle={styles.chipRailContent}
    >
      {/* "Yalnızca çevrimiçi" çipi kaldırıldı: Tümü listesi çevrimiçileri en
          başta, ardından diğerlerini gösterir. */}
      {countryChipsOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: filters.countryCodes.length === 0 }}
          onPress={handleClearCountry}
          style={[styles.countryChip, filters.countryCodes.length === 0 ? styles.countryChipActive : null]}
        >
          <Ionicons
            name="globe-outline"
            size={14}
            color={filters.countryCodes.length === 0 ? colors.text : colors.textSecondary}
          />
          <AppText
            variant="small"
            color={filters.countryCodes.length === 0 ? colors.text : colors.textSecondary}
            style={{ fontWeight: filters.countryCodes.length === 0 ? '600' : '500' }}
          >
            {t('discover.all')}
          </AppText>
        </Pressable>
      ) : null}
      {(countryChipsOn ? countryRail : []).map(({ country }) => {
        const selected = filters.countryCodes.includes(country.code);
        return (
          <Pressable
            key={country.code}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => handleToggleCountry(country.code)}
            style={[styles.countryChip, selected ? styles.countryChipActive : null]}
          >
            <AppText variant="small">{flagEmoji(country.code)}</AppText>
            <AppText
              variant="small"
              color={selected ? colors.text : colors.textSecondary}
              style={{ fontWeight: selected ? '600' : '500' }}
            >
              {countryName(country, language)}
            </AppText>
          </Pressable>
        );
      })}
      {agencyMode ? null : (
      <>
      {priceFilterOn && (filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() =>
            setFilters((prev) => ({
              ...prev,
              minPrice: MIN_PRICE_PER_MINUTE,
              maxPrice: MAX_PRICE_PER_MINUTE,
            }))
          }
          style={styles.filterChip}
        >
          <Ionicons name="logo-bitcoin" size={12} color={colors.coin} />
          <AppText variant="small">
            {t('discover.priceRange', { min: filters.minPrice, max: filters.maxPrice })}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && filters.languageCodes.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, languageCodes: [] }))}
          style={styles.filterChip}
        >
          <Ionicons name="language-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">
            {t('vip.filters.language')} · {filters.languageCodes.length}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && (filters.minAge !== null || filters.maxAge !== null) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, minAge: null, maxAge: null }))}
          style={styles.filterChip}
        >
          <Ionicons name="calendar-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">
            {filters.minAge ?? 18}–{filters.maxAge ?? 80}
          </AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && isVip && filters.videoReady ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('discover.clear')}
          onPress={() => setFilters((prev) => ({ ...prev, videoReady: false }))}
          style={styles.filterChip}
        >
          <Ionicons name="videocam-outline" size={12} color={VIP_COLORS.gold} />
          <AppText variant="small">{t('vip.filters.videoReady')}</AppText>
          <Ionicons name="close" size={11} color={colors.muted} />
        </Pressable>
      ) : null}
      {vipFiltersOn && !isVip ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('vip.filters.badge')}
          onPress={openFilters}
          style={[styles.filterChip, { borderColor: VIP_COLORS.goldDeep }]}
        >
          <VipBadge size="xs" iconOnly />
          <AppText variant="small" color={VIP_COLORS.gold}>
            {t('vip.filters.badge')}
          </AppText>
        </Pressable>
      ) : null}
      {adminHiddenOn && viewMode === 'list' && feedAdminAccess.available && hiddenDiscoverUsers.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('adminActions.hiddenProfilesA11y')}
          hitSlop={6}
          onPress={() => setHiddenDiscoverOpen(true)}
          style={[styles.filterChip, styles.adminHiddenChip]}
        >
          <Ionicons name="eye-off-outline" size={13} color={colors.accent} />
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            {t('discoverAdmin.hiddenProfilesChip', { count: hiddenDiscoverUsers.length })}
          </AppText>
        </Pressable>
      ) : null}
      {activeFilterCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={handleClearFilters}
          style={{ paddingHorizontal: 4, justifyContent: 'center' }}
        >
          <AppText variant="small" color={colors.accent}>
            {t('discover.clear')}
          </AppText>
        </Pressable>
      ) : null}
      </>
      )}
    </ScrollView>
    );
  };

  const renderListEmpty = () => {
    if (loading) {
      // Arama yüzeyinde yükleme iskeleti bir daha gösterilmez; kutudaki küçük
      // gösterge tek yükleme işaretidir.
      if (searchSurface) return null;
      return <DiscoverSkeleton cardWidth={discoverGrid.cardWidth} columns={discoverGrid.columns} />;
    }
    if (error) {
      return (
        <View style={{ gap: spacing.md, paddingVertical: spacing.md }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={handleRefresh} />
        </View>
      );
    }
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          paddingVertical: spacing.xxl,
          flex: 1,
        }}
      >
        <View style={styles.emptyIcon}>
          <Ionicons name="people-outline" size={28} color={colors.muted} />
        </View>
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {t('discover.emptyTitle')}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
          {t('discover.emptyBody')}
        </AppText>
        {activeFilterCount > 0 || search.length > 0 ? (
          <Button
            label={t('discover.clear')}
            variant="secondary"
            onPress={() => {
              handleClearFilters();
              setSearch('');
            }}
            style={{ marginTop: spacing.sm }}
          />
        ) : null}
      </View>
    );
  };

  /**
   * Çevrimdışı aktivite bölümleri yalnızca "Yalnızca çevrimiçi" filtresi açıkken
   * ve liste gerçekten bittiğinde devreye girer. Arama sonuçlarında ve tam
   * listede zaten çevrimdışı hesaplar akıyor; orada ikinci bir liste tekrar olur.
   */
  const activitySectionsActive =
    !hasMore && users.length > 0 && filters.onlineOnly && !debouncedSearch.trim();

  const renderListFooter = () => {
    if (loadingMore) {
      return (
        <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      );
    }
    if (moreError) {
      return (
        <Pressable
          accessibilityRole="button"
          onPress={handleLoadMore}
          style={{ paddingVertical: spacing.lg, alignItems: 'center' }}
        >
          <AppText variant="caption" color={colors.accent}>
            {t('common.retry')}
          </AppText>
        </Pressable>
      );
    }
    // Çevrimdışı kartlar akışa karışırken ayrıca "liste bitti" etiketi
    // çizilmez: aynı satır iki kez söylenmiş olur ve blok zıplar. Etiket
    // yalnızca çevrimdışı doldurma yokken durur.
    const endLabel =
      !hasMore && users.length > 0 && !activitySectionsActive ? (
        <AppText
          variant="small"
          color={colors.muted}
          style={{
            textAlign: 'center',
            paddingVertical: spacing.lg,
          }}
        >
          {t('discover.endList')}
        </AppText>
      ) : null;
    if (!endLabel && !activitySectionsActive) return undefined;
    return (
      <View>
        {endLabel}
        <ActivitySections
          users={users}
          filters={filters}
          hiddenIds={hiddenDiscoverUserIds}
          active={activitySectionsActive}
          onOpen={handleOpenProfile}
          onCall={handleCall}
          onReport={handleReport}
          onAdmin={handleAdminDiscoverOpen}
          onHide={openDiscoverHide}
          adminEnabled={feedAdminAccess.available}
        />
      </View>
    );
  };

  // Ajanslar / Yeni / Canlı yüzeyleri yalnızca kişi listesinde var olur; akış
  // ızgarası etkilenmez.
  const peopleSurfaceOn = agencyTabOn && viewMode === 'list';
  const showAgencies = peopleSurfaceOn && surface === 'agencies';
  const showNew = peopleSurfaceOn && newTabOn && surface === 'new';
  const showLive = peopleSurfaceOn && surface === 'live';
  const peopleHidden = showAgencies || showNew || showLive;
  // Daha önce açılmış yüzeyler gizliyken de bağlı kalır; yalnızca hiç
  // görülmemiş yüzeyler ilk açılışta yüklenir.
  const mountAgencies = peopleSurfaceOn && (showAgencies || visitedSurfaces.has('agencies'));
  const mountNew = peopleSurfaceOn && newTabOn && (showNew || visitedSurfaces.has('new'));
  const mountLive = peopleSurfaceOn && (showLive || visitedSurfaces.has('live'));
  // "Yeni" ve "Canlı" yüzeyleri kendi başlıklarıyla gelir; üstteki marka /
  // kampanya / zil başlığı bu sayfalarda gizlenir, yüzey rayı (filtre
  // düğmeleri: Kişiler / Ajanslar / Yeni / Canlı ve kısayollar) kalır.
  const hideDiscoverHeader = showNew || showLive;

  /**
   * Yerleşim Stüdyosu haritası: öğe anahtarı → varsayılan bölge + çizim.
   *
   * Buradaki YAZILIŞ SIRASI ve BÖLGE varsayılandır. Yönetici hiçbir şey
   * yayınlamadığı sürece Keşfet başlığı bugünkü görünümünü birebir korur.
   * Yeni bir kısayol bu haritaya eklendiği anda hem uygulamada hem editörde
   * görünür olur; veritabanı göçü veya ayrı yayın gerekmez.
   */
  const discoverNodes: LayoutNodeMap = {
    'discover.brand': { zone: 'brand', render: renderBrand, grow: true },
    'discover.support': { zone: 'top_actions', render: renderSupportAction },
    'discover.whatsapp': { zone: 'top_actions', render: renderWhatsAppAction },
    'discover.star': { zone: 'top_actions', render: renderStarAction },
    'discover.coin_chip': { zone: 'top_actions', render: renderCoinChip },

    'discover.campaign_banner': { zone: 'hero', render: renderCampaignHero, grow: true },
    // İki kısayol kişi/ajans/yeni rayının sağına taşındı; başlıkta yalnızca
    // bildirim düğmesi kalır ve banner bu boşlukta yana doğru uzar.
    // En Zenginler ayrı düğme değildir: Hediyeler sayfasının içindeki sekmedir.
    'discover.world_clock': { zone: 'rail', render: renderWorldClockAction },
    'discover.gifts': { zone: 'rail', render: renderGiftsAction },
    'tab.notifications': { zone: 'quick', render: renderNotificationsAction },
    'discover.platform_oversight': { zone: 'strip', render: renderOversightBanner, grow: true },
    'discover.agency_tab': { zone: 'strip', render: renderAgencySurface, grow: true },
    'discover.country_chips': {
      zone: 'filters',
      render: () => renderChips(showAgencies, showNew || showLive),
      grow: true,
    },

    // Profillen taşınabilen kısayollar/kartlar. `home` bekçisi sayesinde bu
    // girdiler yönetici öğeyi Keşfete taşımayana dek hiçbir şey çizmez.
    ...portableNodes('discover', resolveLayoutLabel, language),
  };

  // Akış görünümünün kendi dikey bölgesi: arama satırı ve hikâye şeridi
  // yalnızca akışta yaşar. Liste görünümündeki bölgeler bu haritayı görmez,
  // böylece serbest kata taşınan bir öğe diğer görünümde tekrar etmez.
  const feedNodes: LayoutNodeMap = {
    'discover.search': { zone: 'feed', render: renderSearchRow },
    'discover.stories_tray': {
      zone: 'feed',
      render: () => (searchSurface ? null : <StoryTray currentUserId={user?.id ?? null} />),
    },
  };
  // Kişi listesinin üst çekmecesi listenin başlığı içinde durur: hikâye
  // şeridi, Genel Sesli Sohbet çubuğu ve ülke çipleri ızgarayla birlikte doğal
  // olarak kayar. Önceden liste üzerine binen ayrı bir katman olduğu için bu
  // bölgeden başlayan düşey kaydırmalar listeyi hareket ettirmiyordu.
  const renderDiscoverDrawer = () => (
    <>
      <LayoutZone
        screen="discover"
        zone="strip"
        nodes={discoverNodes}
        style={styles.stackZone}
      />
      {/* Hikâye avatarları: akıştaki şeridin aynısı kişi listesinde ülke
          bayraklarının hemen üstünde durur; Ajans/Yeni/Canlı yüzeylerinde ve
          aramada gizlenir. Özellik Kontrolündeki "Hikâye şeridi (Kişiler
          listesi)" anahtarıyla kapatılır. */}
      {storiesTrayPeopleOn && (!agencyTabOn || surface === 'people') && !exploreSearching ? (
        <View style={styles.drawerStories}>
          <StoryTray
            currentUserId={user?.id ?? null}
            featureKey="discover.stories_tray_people"
          />
        </View>
      ) : null}
      {!exploreSearching && (!agencyTabOn || surface === 'people') ? (
        <GlobalVoiceBar onOpen={handleOpenGlobalVoice} />
      ) : null}
      <View style={styles.filterRow}>
        <LayoutZone
          screen="discover"
          zone="filters"
          nodes={discoverNodes}
          style={styles.filterZone}
        />
      </View>
      <View pointerEvents="none" style={styles.drawerGripWrap}>
        <LinearGradient
          colors={['#FF8FC2', '#B9A4FF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.drawerGripFill}
        />
      </View>
    </>
  );

  // Kişi listesinin başlığı: üst çekmece + tanıtım şeritleri. Çekmece artık
  // kaydırılabilir içeriğin parçası olduğundan üstüne binme/boşluk şeridi yok.
  const peopleListHeader = (
    <View>
      {surface === 'people' || !agencyTabOn ? (
        <View style={styles.railDrawerInline} onLayout={handleDrawerLayout}>
          {renderDiscoverDrawer()}
        </View>
      ) : null}
      {/* Canlı yayın rayı listenin en üstünde durur: hikâye şeridi ve ülke
          çiplerinin hemen altındaki ilk yatay şerit odur; hemen altında
          "En Sevilenler" rayı, onun altında kişi kartlarının pencereleri
          başlar. */}
      {exploreSearching ? null : <LivePeopleRail style={LIST_HEADER_STYLE} />}
      {exploreSearching ? null : <MostSearchedRail style={LIST_HEADER_STYLE} onCall={handleCallUser} />}
      {exploreSearching ? null : <VipShowcaseRail style={LIST_HEADER_STYLE} onCall={handleCallUser} />}
      <StaticGenderPromptBanner style={LIST_HEADER_STYLE_XS} />
      {exploreSearching ? null : <FeatureIntroPeopleStrip />}
      <StaticStartChatBanner style={LIST_HEADER_STYLE_XS} />
      <StaticWelcomeCallBanner style={LIST_HEADER_STYLE_XS} />
    </View>
  );

  return (
    <Screen padded={false} edges={Platform.OS === 'android' ? [] : ['top']}>
      {viewMode === 'feed' ? (
        // Referanstaki keşfet alanı: başlık yok, arama satırı ve içerik ızgarası
        // doğrudan üstten başlar. Kullanıcı araması listeden buraya taşındı;
        // arama yapınca eşleşen profiller ızgaranın yerinde görünür.
        <View
          style={[
            { flex: 1 },
            Platform.OS === 'android' ? { paddingTop: spacing.xl + spacing.xs } : null,
          ]}
        >
          <View style={{ flex: 1 }}>
            {/* Üst bölüm: normalde ızgaranın üzerinde yüzer katman olarak
                durur ve kaydırmayla aynı hızda yukarı süzülür. Arama yüzeyi
                açıkken normal akışa döner; arama kutusu aynı ağaç konumunda
                kaldığı için odak ve klavye kesilmez. */}
            <Animated.View
              onLayout={handleFeedHeaderLayout}
              style={[
                styles.feedHeader,
                searchSurface ? null : styles.feedHeaderFloat,
                searchSurface ? null : { transform: [{ translateY: feedHeaderTranslate }] },
              ]}
            >
              <LayoutZone
                screen="discover"
                zone="feed"
                nodes={feedNodes}
                style={styles.feedZone}
              />
              {searchSurface ? null : (
                <View style={styles.globalVoiceFeed}>
                  <GlobalVoiceBar onOpen={handleOpenGlobalVoice} />
                </View>
              )}
            </Animated.View>
            {agencySearchOn && searchSurface ? (
              // Birleşik öneri: tek kutuda kişi ve ajans eşleşmeleri. Altındaki
              // filtreli liste akmaya devam eder; öneri yalnızca hızlı sıçramadır.
              <StaticAgencySuggestionPanel
                query={search}
                countries={filters.countryCodes}
                onOpenProfile={openProfileFromSuggestion}
                onOpenAgency={openAgencyFromSuggestion}
              />
            ) : null}
            <View style={searchSurface ? styles.surfaceHidden : styles.surfaceFill}>
              <StaticDiscoverFeedPane
                onCallUser={handleCallUser}
                onOpenCoinCampaign={searchSurface ? undefined : openCoinSheet}
                topInset={searchSurface ? 0 : feedHeaderHeight}
                headerScrollY={feedHeaderScrollY}
              />
            </View>
            {searchSurface ? (
              <FlatList
                data={rows}
                keyExtractor={discoverRowKey}
                renderItem={renderDiscoverRow}
                contentContainerStyle={discoverListContentStyle}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onEndReached={handleLoadMore}
                onEndReachedThreshold={1.2}
                initialNumToRender={6}
                maxToRenderPerBatch={6}
                windowSize={7}
                removeClippedSubviews={false}
                updateCellsBatchingPeriod={50}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    tintColor={colors.accent}
                    colors={[colors.accent]}
                  />
                }
                ListEmptyComponent={renderListEmpty() ?? undefined}
                ListFooterComponent={renderListFooter()}
              />
            ) : null}
          </View>
          <LayoutFloatLayer screen="discover" nodes={feedNodes} />
        </View>
      ) : (
        <View style={styles.discoverListRoot}>
          {/* Marka, üst aksiyonlar ve uyarı kapsülleri sabit kalır; ülke +
              kişi rayı aşağıda ayrı bir çekmece katmanında durur. "Yeni"
              yüzeyinde bu üst başlık tamamen gizlenir. */}
          {hideDiscoverHeader ? null : (
            <View style={styles.discoverHeaderBase}>
              <View
                style={[
                  styles.stickyBarInner,
                  Platform.OS === 'android' ? styles.discoverHeaderAndroid : null,
                ]}
              >
                {/*
                  Altı bölge, tek yayınlanabilir belgeyle yönetilir:
                  brand / top_actions / hero / quick / strip / filters.
                  Yönetici bir öğeyi bölgeden bölgeye sürüklediğinde burada
                  hiçbir şey değişmez — yalnızca belgenin zone alanı değişir.
                */}
                <View style={styles.headerActionRow}>
                  <LayoutZone
                    screen="discover"
                    zone="brand"
                    nodes={discoverNodes}
                    style={styles.brandZone}
                    fallback={<View style={{ flex: 1 }} />}
                  />
                  <LayoutZone
                    screen="discover"
                    zone="top_actions"
                    nodes={discoverNodes}
                    style={styles.actionGroup}
                  />
                </View>
                <View style={styles.headerActionRow}>
                  {/* Kampanya panosu: yayında banner yoksa boşluk düğmeleri sağda tutar. */}
                  <LayoutZone
                    screen="discover"
                    zone="hero"
                    nodes={discoverNodes}
                    style={styles.heroZone}
                    fallback={<View style={{ flex: 1 }} />}
                  />
                  <LayoutZone
                    screen="discover"
                    zone="quick"
                    nodes={discoverNodes}
                    style={styles.actionGroup}
                  />
                </View>
                {/* Canlı yayın uyarı kapsülü başlığın akışında durur: ilk kartın
                    üstüne binmez. "Yeni" kısayolu ise rayda normal çipiyle
                    her zaman görünür; yeni üye sayacı rozet olarak durur. */}
                <SurfaceAlerts />
              </View>
              {/* Tam genişlik keskin çizgi yerine ortada kısa, iki ucu
                  yuvarlatılmış yumuşak bir ayırıcı durur; liste kaydıkça
                  belirginleşir, ekranı boydan boya kesen çizgi oluşmaz. */}
              <Animated.View
                pointerEvents="none"
                style={[styles.stickyBarEdge, { opacity: barEdgeOpacity }]}
              >
                <LinearGradient
                  colors={['#FF8FC2', '#B9A4FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.stickyBarEdgeFill}
                />
              </Animated.View>
            </View>
          )}

          <View style={styles.discoverBody}>
            {/* Ajans/Yeni/Canlı yüzeylerinde üst ray + ülke çipleri, liste
                kaydıkça native transform ile yukarı süzülüp kapanan bir çekmece
                katmanı olarak kalır. Kişi listesinde aynı içerik listenin
                başlığına taşındı; orada ayrı bir katman yoktur. */}
            {surface !== 'people' || !agencyTabOn ? (
              <Animated.View
                style={[
                  styles.railDrawer,
                  // Başlık gizlenince Android'de durum çubuğu payı rayın
                  // kendisine verilir; iOS güvenli alanı Screen zaten uygular.
                  hideDiscoverHeader && Platform.OS === 'android'
                    ? styles.discoverHeaderAndroid
                    : null,
                  { transform: [{ translateY: drawerTranslate }] },
                ]}
                onLayout={handleDrawerLayout}
              >
                {renderDiscoverDrawer()}
              </Animated.View>
            ) : null}

          <View style={styles.surfaceStack}>
            {/* Yüzeyler üst üste bağlı tutulur; gizlenen yüzey display:none ile
                yerleşimden çıkarılmaz, böylece görsel/video yüzeyleri sökülüp
                yeniden yüklenmez (geri dönüşte titreme olmaz). */}
            {mountAgencies ? (
              <View
                pointerEvents={showAgencies ? 'auto' : 'none'}
                accessibilityElementsHidden={!showAgencies}
                importantForAccessibility={showAgencies ? 'auto' : 'no-hide-descendants'}
                style={[
                  styles.surfaceLayer,
                  { opacity: showAgencies ? 1 : 0, zIndex: showAgencies ? 2 : 0 },
                ]}
              >
                <StaticAgencyLeaderboardPane
                  country={filters.countryCodes[0] ?? null}
                  topInset={drawerHeight}
                  bottomInset={tabBarBottom}
                  active={showAgencies}
                  onListScroll={handleAgencyScroll}
                  onListScrollEnd={handleAgencyScrollEnd}
                  scrollTopSignal={agencyScrollTopSignal}
                />
              </View>
            ) : null}
            {mountNew ? (
              <View
                pointerEvents={showNew ? 'auto' : 'none'}
                accessibilityElementsHidden={!showNew}
                importantForAccessibility={showNew ? 'auto' : 'no-hide-descendants'}
                style={[
                  styles.surfaceLayer,
                  { opacity: showNew ? 1 : 0, zIndex: showNew ? 2 : 0 },
                ]}
              >
                <StaticNewMembersPane
                  currentUserId={user.id}
                  topInset={drawerHeight}
                  bottomInset={tabBarBottom}
                  active={showNew}
                  onOpen={handleNewMemberOpen}
                  onMessage={handleNewMemberMessage}
                  onCall={handleNewMemberCall}
                />
              </View>
            ) : null}
            {mountLive ? (
              <View
                pointerEvents={showLive ? 'auto' : 'none'}
                accessibilityElementsHidden={!showLive}
                importantForAccessibility={showLive ? 'auto' : 'no-hide-descendants'}
                style={[
                  styles.surfaceLayer,
                  { opacity: showLive ? 1 : 0, zIndex: showLive ? 2 : 0 },
                ]}
              >
                <StaticLiveStreamsPane
                  topInset={drawerHeight}
                  bottomInset={tabBarBottom}
                  visible={showLive}
                />
              </View>
            ) : null}
            <View
              pointerEvents={peopleHidden ? 'none' : 'auto'}
              accessibilityElementsHidden={peopleHidden}
              importantForAccessibility={peopleHidden ? 'no-hide-descendants' : 'auto'}
              style={[
                styles.surfaceLayer,
                { opacity: peopleHidden ? 0 : 1, zIndex: peopleHidden ? 0 : 1 },
              ]}
            >
            <Animated.View style={[styles.listReveal, listRevealStyle]}>
              <Animated.FlatList
                ref={listRef}
                data={rows}
                keyExtractor={discoverRowKey}
                renderItem={renderDiscoverRow}
                onScroll={handleListScroll}
                onScrollEndDrag={handleListScrollEnd}
                onMomentumScrollEnd={handleListScrollEnd}
                scrollEventThrottle={32}
                ListHeaderComponent={peopleListHeader}
                contentContainerStyle={discoverListContentStyle}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onEndReached={handleLoadMore}
                // Eşiği görünür alanın üzerine çıkar: liste bitmeden bir önceki
                // sayfa çekilmeye başlar, kaydırırken bekleme görülmez.
                onEndReachedThreshold={1.2}
                // Çizim penceresi genişletildi: hızlı kaydırmda boş hücre ve
                // ani pencere geçişi (titreme) yerine kartlar önceden hazırlanır.
                initialNumToRender={6}
                maxToRenderPerBatch={6}
                windowSize={7}
                // Android'de subview kırpma, hücreler ekran dışına çıkıp geri
                // geldiğinde yeniden bağlanma titremesine yol açar.
                removeClippedSubviews={false}
                updateCellsBatchingPeriod={50}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                    tintColor={colors.accent}
                    colors={[colors.accent]}
                  />
                }
                ListEmptyComponent={renderListEmpty() ?? undefined}
                ListFooterComponent={renderListFooter()}
              />
            </Animated.View>
            </View>
            {adminDiscoverNotice ? (
              <View pointerEvents="none" style={styles.adminNoticeWrap}>
                <View style={styles.adminNotice}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} />
                  <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
                    {adminDiscoverNotice}
                  </AppText>
                </View>
              </View>
            ) : null}
          </View>
            {/* Serbest katman: bir öğe "yüzen pencere"ye dönüştürülünce
                listenin/başlığın üstüne bindirilir, akışın yerini almaz. */}
            <LayoutFloatLayer screen="discover" nodes={discoverNodes} />
          </View>
        </View>
      )}

      <StaticDiscoverFiltersModal
        visible={filtersOpen}
        initialFilters={modalFilters}
        onApply={handleApplyFilters}
        onClose={closeFilters}
        isVip={isVip}
      />

      <CoinPurchaseSheet
        visible={coinSheetOpen}
        onClose={closeCoinSheet}
        wallet={coinWallet}
        onWalletChange={setCoinWallet}
      />

      <StaticDiscoverAdminSheet
        visible={Boolean(adminDiscoverTarget)}
        target={adminDiscoverTarget}
        access={feedAdminAccess}
        currentUserId={discoverUserId}
        hiddenCount={hiddenDiscoverUsers.length}
        onClose={closeAdminSheet}
        onLocalHide={handleAdminDiscoverLocalHide}
        onGlobalHidden={handleAdminDiscoverGlobalHidden}
        onOpenHidden={openHiddenSheet}
      />
      <StaticHiddenDiscoverUsersSheet
        visible={hiddenDiscoverOpen}
        entries={hiddenDiscoverUsers}
        onClose={closeHiddenSheet}
        onRestore={restoreDiscoverUserLocal}
        onRestoreAll={restoreAllDiscoverUsersLocal}
      />
      <StaticDiscoverHideSheet
        visible={Boolean(hideDiscoverTarget)}
        target={hideDiscoverTarget}
        onClose={closeDiscoverHide}
        onHide={handleDiscoverHideConfirm}
      />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  headerActionRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: spacing.md,
    minHeight: 40,
  },
  brandRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  brandLogo: {
    width: 36,
    height: 29,
  },
  actionGroup: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  // Yerleşim bölgeleri: kod düzeninin sabit_iskeleti. Öğeler bu kabın içinde
  // yöneticinin sırasına göre dizilir; kap kendi boyutunu içeriğinden alır.
  brandZone: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    flexShrink: 1,
  },
  heroZone: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    flex: 1,
  },
  stackZone: {
    flexDirection: 'column' as const,
    gap: spacing.xs,
  },
  filterZone: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    flex: 1,
  },
  filterRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  // Kişi/ajans yüzey anahtarı: ülke çiplerinin üstünde tek satır.
  surfaceRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginBottom: spacing.xs,
  },
  // Ülke çipi rayı: çerçeve ve içerik kutusu aynı sabit yükseklikte durur;
  // böylece iOS'ta içerik düşeyde kaydırılıp üstten kesilemez.
  chipRail: {
    flexGrow: 0 as const,
    height: CHIP_ROW_HEIGHT,
  },
  chipRailContent: {
    height: CHIP_ROW_HEIGHT,
    gap: spacing.sm,
    alignItems: 'center' as const,
    paddingRight: spacing.xl,
  },
  // Rayın sağındaki 32'lik gradyan kısayollar; satır büyümez.
  railShortcuts: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
  },
  railShortcut: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    shadowColor: '#EC4899',
    shadowOpacity: 0.22,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  railShortcutFill: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  surfaceFill: {
    flex: 1 as const,
  },
  surfaceHidden: {
    flex: 1 as const,
    display: 'none' as const,
  },
  surfaceStack: {
    flex: 1 as const,
    position: 'relative' as const,
  },
  surfaceLayer: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  // Kart listesinin yumuşak giriş sarmalayıcısı; katmanın tamamını kaplar.
  listReveal: {
    flex: 1 as const,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  iconButtonQuiet: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  // Bildirim zili: başlığın tek kısayolu olduğu için diğer ikonlardan bir tık
  // büyük (40×40, ikon 21) ve marka moru gradyanla renkli durur. Okunmamış
  // sayısı kırmızı rozette beyaz yazıyla gösterilir.
  notificationsButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    shadowColor: '#6D4DF2',
    shadowOpacity: 0.35,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  notificationsFill: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  notificationsBadge: {
    position: 'absolute' as const,
    top: -3,
    end: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#FF3B5C',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  actionBadge: {
    position: 'absolute' as const,
    top: -4,
    end: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.accent,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  countryNewBadge: {
    position: 'absolute' as const,
    top: -7,
    end: -7,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#16A34A',
    borderWidth: 1.5,
    borderColor: colors.background,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    zIndex: 2,
    elevation: 4,
  },
  leaderboardNewBadge: {
    position: 'absolute' as const,
    top: -7,
    end: -7,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.background,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    zIndex: 2,
    elevation: 4,
  },
  countryNewBadgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800' as const,
    letterSpacing: -0.1,
  },
  // Keşfet alanındaki arama satırı: içerik ızgarasının üstünde sabit durur.
  exploreSearchWrap: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  feedZone: {
    flexDirection: 'column' as const,
    alignItems: 'stretch' as const,
    gap: 0,
  },
  // Akış üst bölümü: kayarken ızgaranın üzerinde kalan zemin; içerik altından
  // geçerken kartlar bu zeminin arkasında kaybolur.
  feedHeader: {
    backgroundColor: colors.background,
  },
  feedHeaderFloat: {
    position: 'absolute' as const,
    top: 0,
    start: 0,
    end: 0,
    zIndex: 6,
    elevation: 6,
  },
  globalVoiceFeed: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  searchRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  filterChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  filterChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginBottom: spacing.xs,
  },
  discoverListRoot: {
    flex: 1 as const,
    overflow: 'hidden' as const,
  },
  discoverHeaderBase: {
    backgroundColor: colors.background,
    zIndex: 8,
  },
  discoverHeaderAndroid: {
    paddingTop: spacing.xl + spacing.xs,
  },
  discoverBody: {
    flex: 1 as const,
    overflow: 'hidden' as const,
  },
  // Ülke + kişi rayı çekmecesi: yalnızca translateY ile oynar; alt köşeleri
  // yuvarlatılmış, ince gölgeli modern bir çekmece görünümü verir.
  railDrawer: {
    position: 'absolute' as const,
    top: 0,
    start: 0,
    end: 0,
    zIndex: 6,
    elevation: 6,
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  // Kişi listesinin başlığındaki çekmece: liste içeriğinin yatay boşluğunu
  // aşarak ekran kenarına oturur; görünümü diğer yüzeylerdeki çekmecenin
  // aynısıdır ancak konumlanmış bir katman değil, akışın parçasıdır.
  railDrawerInline: {
    gap: spacing.xs,
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  // Çekmece içindeki hikâye şeridi: kendi yatay boşluğu zaten var; şeridin
  // kenarlıklarını çekmece dolgusundan bağımsız tam genişliğe taşır.
  drawerStories: {
    marginHorizontal: -spacing.md,
  },
  drawerGripWrap: {
    position: 'absolute' as const,
    start: 0,
    end: 0,
    bottom: 3,
    alignItems: 'center' as const,
  },
  drawerGripFill: {
    width: 34,
    height: 3,
    borderRadius: radius.full,
    opacity: 0.9,
  },
  stickyBarInner: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  // Başlık sınırı: tam genişlik 1 px çizgi yok; ortada kısa, yuvarlatılmış
  // ve yumuşak degrade bir ayırıcı durur.
  stickyBarEdge: {
    height: 3,
    marginBottom: 2,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  stickyBarEdgeFill: {
    width: 56,
    height: 3,
    borderRadius: radius.full,
    opacity: 0.8,
  },
  countryChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  countryChipActive: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.borderStrong,
  },
  adminHiddenChip: {
    backgroundColor: colors.accentSoft,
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


