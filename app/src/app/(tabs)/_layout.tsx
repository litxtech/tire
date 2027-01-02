import { Ionicons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo';
import { BlurView, BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, usePathname, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentRef,
  type RefObject,
} from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import {
  resolveLayoutLabel,
  useLayoutSequence,
} from '@/features/appLayout';
import {
  TAB_BAR_EDGE_GAP,
  TAB_BAR_HEIGHT,
  TAB_BAR_SIDE_MARGIN,
} from '@/constants/tabBar';
import { colors, isDarkTheme } from '@/constants/theme';
import { CharacterPortrait } from '@/features/avatarBuilder/components/CharacterPortrait';
import { parseAvatarCharacter } from '@/features/avatarBuilder/catalog';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAgencyMe } from '@/features/agency/api';
import { agencyEntryFor } from '@/features/agency/entry';
import type { AgencyMe } from '@/features/agency/types';
import { useFeature } from '@/features/featureControls';
import { useFramesLiveState } from '@/features/frames/live';
import { requestDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import {
  getDiscoverViewMode,
  setDiscoverViewMode,
  subscribeDiscoverViewMode,
} from '@/features/discover/viewMode';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import {
  publishMyAvatar,
  publishMyCharacter,
  useMyAvatar,
  useMyCharacter,
} from '@/features/profile/avatarStore';
import { ensureMyCharacterProfile } from '@/features/avatarBuilder/autoCharacter';
import { hydrateMyProfileCache, patchMyProfileCache } from '@/features/profile/myProfileCache';
import {
  hydrateConversationsCache,
  prefetchConversations,
} from '@/features/messages/useConversations';
import { hydrateCoinWalletCache } from '@/features/coins/walletStore';
import { hydrateEarningsSummary } from '@/features/earnings/summaryStore';
import { requestTabReset, type TabResetTarget } from '@/features/tabs/tabReset';
import { profileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

interface TabItem {
  name: string;
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  activeIcon: ComponentProps<typeof Ionicons>['name'];
  badge?: number;
  avatarUrl?: string | null;
  character?: AvatarCharacterConfig | null;
  /** Hedef değil eylem: dolu gradyan daireyle vurgulanır, sekme hiç "seçili" olmaz. */
  action?: boolean;
  /** Pasifken de renkli madalyon: sekmenin kendi renk kimliği (Keşfet, Ajans). */
  accent?: keyof typeof TAB_ACCENTS.light;
}

/**
 * Renkli sekme kimlikleri: pasif halde gri simge yerine yumuşak renkli
 * madalyon + renkli simge. Keşfet mavi, Mesajlar mor, Ajans yeşil; koyu
 * temada daha parlak tonlar kullanılır. Seçili sekme yine marka gradyanıyla
 * çizilir.
 */
const TAB_ACCENTS = {
  light: {
    discover: { color: '#0C8CE9', soft: 'rgba(12,140,233,0.14)', ring: 'rgba(12,140,233,0.38)' },
    messages: { color: '#7C5CFF', soft: 'rgba(124,92,255,0.14)', ring: 'rgba(124,92,255,0.4)' },
    agency: { color: '#0E9F6E', soft: 'rgba(14,159,110,0.15)', ring: 'rgba(14,159,110,0.38)' },
  },
  dark: {
    discover: { color: '#38BDF8', soft: 'rgba(56,189,248,0.22)', ring: 'rgba(56,189,248,0.42)' },
    messages: { color: '#A78BFA', soft: 'rgba(167,139,250,0.22)', ring: 'rgba(167,139,250,0.45)' },
    agency: { color: '#34D399', soft: 'rgba(52,211,153,0.22)', ring: 'rgba(52,211,153,0.42)' },
  },
} as const;

const avatarTab = 'profile';

// expo-blur native modülü olmayan eski binary'lerde BlurView "Unimplemented component"
// hatası çizmesin diye varlığı çalışma anında kontrol edilir; yoksa yarı saydam kapsüle düşer.
const BLUR_AVAILABLE =
  (Platform.OS === 'ios' || Platform.OS === 'android') &&
  requireOptionalNativeModule('ExpoBlur') != null;

/**
 * Android'de bulanıklaştırma, tüm sekme içeriğini sarmalayan `BlurTargetView`'ın
 * HER KARESİNDE ekranın küçültülmüş bir kopyası alınıp yeniden bulanıklaştırılır
 * (expo-blur'un kendi dokümanı bunu "performance limitations on Android" diye
 * uyarır). Kaydırma titremesinin ve duraksamanın ana maliyeti budur; mağaza
 * derlemesinde de açık kalınca liste ve keşfet akışı akıcılığını kaybediyordu.
 * Bu yüzden Android'de her derlemede (dev ve mağaza) bulanıklık katmanı hiç
 * kurulmaz: kapsül yarı saydam, opak görünüme çok yakın zeminle çalışır.
 * iOS'taki UIVisualEffectView pahalı olmadığından orada gerçek bulanıklık kalır.
 */
const CAPSULE_BLUR = BLUR_AVAILABLE && Platform.OS !== 'android';

function AppTabBar({
  items,
  rtl,
  activeName,
  onPressTab,
  blurTargetRef,
  blurAvailable,
}: {
  items: TabItem[];
  rtl: boolean;
  activeName: string;
  onPressTab: (name: string) => void;
  blurTargetRef: BlurTargetRef;
  blurAvailable: boolean;
}) {
  const { mode } = useTheme();
  const insets = useSafeAreaInsets();
  const visual = profileVisuals(mode);
  const dark = isDarkTheme(mode);
  const ringColor = mode === 'pink' ? '#F6D2E3' : dark ? '#242427' : '#EFE1E9';
  const tintOverlay = dark
    ? 'rgba(14,14,18,0.36)'
    : mode === 'pink'
      ? 'rgba(255,246,251,0.44)'
      : 'rgba(255,255,255,0.44)';
  const capsuleBorder = dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.6)';
  const fallbackFill = dark
    ? 'rgba(20,20,24,0.94)'
    : mode === 'pink'
      ? 'rgba(255,247,251,0.96)'
      : 'rgba(255,255,255,0.95)';
  const badgeBorder = dark ? '#0E0E12' : mode === 'pink' ? '#FFF6FB' : '#FFFFFF';
  const capsuleRadius = TAB_BAR_HEIGHT / 2;
  // Pasif sekme madalyonları: hepsi aynı yumuşak daire zemini paylaşır.
  const idleMedallion = dark ? 'rgba(255,255,255,0.08)' : 'rgba(20,20,40,0.055)';
  const idleIcon = dark ? '#A8A8B8' : '#6E6E80';

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: TAB_BAR_SIDE_MARGIN,
        right: TAB_BAR_SIDE_MARGIN,
        bottom: insets.bottom + TAB_BAR_EDGE_GAP,
        height: TAB_BAR_HEIGHT,
        borderRadius: capsuleRadius,
        // Kırpma YOK: ortadaki yükseltilmiş Paylaş düğmesi kapsülün üst
        // kenarına hafifçe taşar. Zemin katmanları kendi yarıçaplarıyla
        // yuvarlatılmış çizildiği için kapsül biçimi bozulmaz.
        overflow: 'visible',
        borderWidth: 1,
        borderColor: capsuleBorder,
        direction: rtl ? 'rtl' : 'ltr',
        elevation: 0,
        shadowOpacity: 0,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 0 },
      }}
    >
      {blurAvailable ? (
        <BlurView
          blurTarget={blurTargetRef}
          blurMethod="dimezisBlurViewSdk31Plus"
          blurReductionFactor={4}
          tint={dark ? 'dark' : 'light'}
          intensity={65}
          style={[StyleSheet.absoluteFill, { borderRadius: capsuleRadius }]}
        >
          <View
            style={{
              flex: 1,
              borderRadius: capsuleRadius,
              backgroundColor: tintOverlay,
            }}
          />
        </BlurView>
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: capsuleRadius, backgroundColor: fallbackFill },
          ]}
        />
      )}

      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 10,
        }}
      >
        {items.map((item) => {
          const focused = item.name === activeName;
          const badge =
            item.badge && item.badge > 0 ? (item.badge > 99 ? '99+' : String(item.badge)) : null;
          const showAvatar = item.name === avatarTab && Boolean(item.avatarUrl || item.character);
          const accent = item.accent ? TAB_ACCENTS[dark ? 'dark' : 'light'][item.accent] : null;
          const isMessages = item.name === 'messages';
          // 6 sekmeli çubukta ritimli ark: orta iki eylem (Paylaş, Mesajlar)
          // en üst hatta, komşuları (Akış, Ajans) hafif yukarıda, kenarlar
          // (Keşfet, Profil) alt hatta durur — yükseliş alttan yukarı akar.
          const lift =
            item.name === 'share' || isMessages
              ? -12
              : item.name === 'feed' || item.name === 'agency'
                ? -6
                : 0;

          return (
            <Pressable
              key={item.name}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={item.title}
              onPress={() => onPressTab(item.name)}
              // Dış düğüm dokunma anında stil değiştirmiyor. Android'de bu düğüme
              // opacity < 1 verildiğinde, kapsülün buzlu zeminiyle birlikte tüm
              // sekme hücresini kaplayan beyaz bir dikdörtgen çiziliyor.
              style={{
                flex: 1,
                height: TAB_BAR_HEIGHT - 10,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {({ pressed }) => (
                <View
                  // Sabit minWidth yok: 6 sekme dar ekranlarda eşit paylaşılır.
                  // Basış geri bildirimi hafif ölçekle verilir; orta iki eylem
                  // (Paylaş, Mesajlar) hafif yukarı kaldırılarak çubuk canlandırılır.
                  style={{
                    height: 40,
                    paddingHorizontal: 4,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: pressed
                      ? [{ translateY: lift }, { scale: 0.92 }]
                      : [{ translateY: lift }],
                  }}
                >
                  {/* Tek ritim: her sekme 36×32 kutuda ortalanmış bir madalyon.
                      Seçili sekme marka gradyanı, pasifler yumuşak daire zemin;
                      Ajans/Keşfet kimliği pasifken de kendi renkli madalyonuyla korunur,
                      Paylaş (+) her zaman marka gradyanı dairedir. */}
                  <View
                    style={{
                      width: 36,
                      height: 32,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {showAvatar ? (
                      <LinearGradient
                        colors={focused ? visual.brandGradient : [ringColor, ringColor]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          padding: 1.5,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {item.avatarUrl ? (
                          <Image
                            source={{ uri: item.avatarUrl }}
                            style={styles.tabAvatarImage}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                            transition={120}
                          />
                        ) : item.character ? (
                          <CharacterPortrait config={item.character} size={25} />
                        ) : null}
                      </LinearGradient>
                    ) : item.action ? (
                      // Paylaş: ortada yükselen, halkalı büyük gradyan düğme;
                      // kapsülün üst kenarına birkaç piksel taşarak yüzen
                      // eylem düğmesi gibi durur.
                      <LinearGradient
                        colors={visual.brandGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 21,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: 2.5,
                          borderColor: badgeBorder,
                          shadowColor: '#FF1685',
                          shadowOpacity: 0.4,
                          shadowRadius: 8,
                          shadowOffset: { width: 0, height: 5 },
                          elevation: 9,
                        }}
                      >
                        <Ionicons name="add" size={24} color="#FFFFFF" />
                      </LinearGradient>
                    ) : isMessages ? (
                      // Mesajlar: Paylaş ile aynı boyda (42) yüzen madalyon;
                      // pasifken mor çerçeveli kare, seçilince marka gradyanı daire.
                      focused ? (
                        <LinearGradient
                          colors={visual.brandGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 21,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 2.5,
                            borderColor: badgeBorder,
                            shadowColor: '#FF1685',
                            shadowOpacity: 0.4,
                            shadowRadius: 8,
                            shadowOffset: { width: 0, height: 5 },
                            elevation: 9,
                          }}
                        >
                          <Ionicons name={item.activeIcon} size={20} color="#FFFFFF" />
                        </LinearGradient>
                      ) : (
                        // Pasifken de tok duruş: dolgu mor, tam daire, kalın
                        // çerçeve — Paylaş ile aynı ağırlıkta yüzen düğme.
                        <View
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 21,
                            backgroundColor: accent ? accent.color : idleMedallion,
                            borderWidth: 2.5,
                            borderColor: badgeBorder,
                            alignItems: 'center',
                            justifyContent: 'center',
                            shadowColor: accent ? accent.color : idleIcon,
                            shadowOpacity: 0.35,
                            shadowRadius: 8,
                            shadowOffset: { width: 0, height: 4 },
                            elevation: 7,
                          }}
                        >
                          <Ionicons name={item.icon} size={20} color="#FFFFFF" />
                        </View>
                      )
                    ) : focused ? (
                      <LinearGradient
                        colors={visual.brandGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name={item.activeIcon} size={15} color="#FFFFFF" />
                      </LinearGradient>
                    ) : (
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: accent ? accent.soft : idleMedallion,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons
                          name={item.icon}
                          size={accent ? 16 : 17}
                          color={accent ? accent.color : idleIcon}
                        />
                      </View>
                    )}

                    {badge ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 1,
                          minWidth: 15,
                          height: 15,
                          paddingHorizontal: 3,
                          borderRadius: 8,
                          backgroundColor: '#FF2D55',
                          borderWidth: 1.5,
                          borderColor: badgeBorder,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AppText
                          color="#FFFFFF"
                          style={{ fontSize: 8.5, lineHeight: 10, fontWeight: '800' }}
                        >
                          {badge}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// Alttaki Tabs kendi çubuğunu çizmez; kapsül AppTabBar overlay'i olarak dışarıda durur.
const renderNoTabBar = () => null;

const TAB_ROUTES: Record<string, string> = {
  index: '/',
  messages: '/messages',
  profile: '/profile',
};

export default function TabsLayout() {
  const { t, isRTL, language } = useI18n();
  const { mode } = useTheme();
  const { messageUnread } = useNotifications();
  const { user } = useAuth();
  const framesOn = useFeature('frames.screen');
  const { newFrameIds } = useFramesLiveState(user?.id ?? null);
  const newFrameCount = framesOn ? newFrameIds.length : 0;
  const avatarUrl = useMyAvatar(user?.id);
  const avatarCharacter = useMyCharacter(user?.id);
  const profileTabOn = useFeature('tab.profile');
  const pathname = usePathname();
  const router = useRouter();
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const discoverOn = useFeature('tab.discover');
  const messagesOn = useFeature('tab.messages');
  // "Akış"/"Liste" görünüm anahtarı başlıktan alt menüye taşındı.
  const feedViewOn = useFeature('discover.tab_feed');
  const listViewOn = useFeature('discover.tab_list');
  // "Paylaş" akış başlığından alt menüye taşındı; aynı yönetici anahtarıyla yönetilir.
  const shareOn = useFeature('discover.create_post');
  // Ajans girişi profilden alt menüye taşındı; eski `profile.agency` anahtarı
  // ajans yüzeylerinin genel kapısı olarak kalmaya devam eder.
  const agencyKeyOn = useFeature('tab.agency');
  const agencyGateOn = useFeature('profile.agency');
  const agencyTabOn = agencyKeyOn && agencyGateOn;
  // Ajans bağlamı kullanıcı kimliğiyle etiketlenir: kullanıcı değişince eski
  // kayıt kendiliğinden geçersiz sayılır, ayrı bir sıfırlama gerekmez.
  const [agencyData, setAgencyData] = useState<{ userId: string; me: AgencyMe } | null>(null);
  const profileOn = profileTabOn;
  const userId = user?.id ?? null;
  const agencyMe =
    agencyTabOn && userId && agencyData?.userId === userId ? agencyData.me : null;

  // Ajans sekmesi rozeti ve hedefi (Ajansım / Ajans Programı) için ajans
  // bağlamı: girişte, uygulama öne gelince ve ajans ekranından dönüşte tazelenir.
  const reloadAgencyMe = useCallback(() => {
    if (!agencyTabOn || !userId) return;
    void fetchAgencyMe()
      .then((me) => setAgencyData({ userId, me }))
      .catch(() => undefined);
  }, [agencyTabOn, userId]);

  useEffect(() => {
    if (!agencyTabOn || !userId) return;
    reloadAgencyMe();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reloadAgencyMe();
    });
    return () => sub.remove();
  }, [agencyTabOn, userId, reloadAgencyMe]);

  // Ajans (veya başka bir tam ekran yığın sayfası) kapanıp sekmelere dönüldüğünde
  // rozet/rota bir kez tazelenir; sekme geçişleri ek istek üretmez.
  const inTabsRef = useRef(true);
  useEffect(() => {
    const inTabs =
      pathname === '/' ||
      pathname.startsWith('/index') ||
      pathname.startsWith('/messages') ||
      pathname.startsWith('/profile');
    if (inTabs && !inTabsRef.current) reloadAgencyMe();
    inTabsRef.current = inTabs;
  }, [pathname, reloadAgencyMe]);
  const discoverView = useSyncExternalStore(
    subscribeDiscoverViewMode,
    getDiscoverViewMode,
    getDiscoverViewMode
  );

  // Tüm sekmeler kapatılamaz: en az bir sekme görünür kalır.
  const anyOn = discoverOn || messagesOn || profileOn;
  const discoverAreaOn = discoverOn || !anyOn;
  // Görünüm anahtarları kapalı olsa da keşfet alanı erişilebilir kalmalı.
  const showDiscover = discoverAreaOn && (listViewOn || !feedViewOn);
  const showFeed = discoverAreaOn && feedViewOn;
  const showMessages = messagesOn;
  const showProfile = profileOn;

  const fallback = showDiscover || showFeed
    ? '/'
    : showMessages
      ? '/messages'
      : '/profile';

  // Yerleşim Stüdyosu: sekme çubuğunun sırası, görünürlüğü ve sekme adları
  // yöneticinin YAYINLADIĞI belgeden gelir. Belge yoksa (ki yeni kurulumların
  // hepsinde böyledir) aşağıdaki kod sırası ve kod adları birebir geçerlidir.
  const tabEntries: { key: string; item: TabItem }[] = [];
  if (showDiscover) {
    tabEntries.push({
      key: 'tab.discover',
      item: {
        name: 'index',
        title: t('tabs.discover'),
        icon: 'compass-outline',
        activeIcon: 'compass',
        accent: 'discover',
      },
    });
  }
  if (showFeed) {
    tabEntries.push({
      key: 'discover.tab_feed',
      item: { name: 'feed', title: t('feed.tabLabel'), icon: 'grid-outline', activeIcon: 'grid' },
    });
  }
  if (shareOn) {
    tabEntries.push({
      key: 'discover.create_post',
      item: { name: 'share', title: t('feed.create'), icon: 'add', activeIcon: 'add', action: true },
    });
  }
  if (showMessages) {
    tabEntries.push({
      key: 'tab.messages',
      item: {
        name: 'messages',
        title: t('tabs.messages'),
        icon: 'chatbubble-ellipses-outline',
        activeIcon: 'chatbubble-ellipses',
        badge: messageUnread,
        accent: 'messages',
      },
    });
  }
  if (agencyTabOn) {
    const agencyEntry = agencyEntryFor(agencyMe);
    tabEntries.push({
      key: 'tab.agency',
      item: {
        name: 'agency',
        title: t('tabs.agency'),
        icon: agencyEntry.mine ? 'briefcase' : 'briefcase-outline',
        activeIcon: 'briefcase',
        badge: agencyMe?.unread_notifications ?? 0,
        accent: 'agency',
      },
    });
  }
  if (showProfile) {
    tabEntries.push({
      key: 'tab.profile',
      item: {
        name: 'profile',
        title: t('tabs.profile'),
        icon: 'person-circle-outline',
        activeIcon: 'person-circle',
        badge: newFrameCount,
        avatarUrl,
        character: avatarCharacter,
      },
    });
  }

  const orderedTabs = useLayoutSequence('tabs', 'bar', tabEntries);
  // Sekme çubuğu boş kalamaz: yönetici hepsini gizlerse kod sırasındaki ilk
  // erişilebilir sekme geri gelir (Keşfet → Mesajlar → Profil).
  const visibleTabs = orderedTabs.length > 0 ? orderedTabs : tabEntries.slice(0, 1);
  const tabItems = visibleTabs.map((entry) => ({
    ...entry.item,
    title: resolveLayoutLabel(entry.key, entry.item.title, language),
  }));

  // Keşfet ve Akış aynı ekranın iki görünümüdür; seçili sekme görünümden gelir.
  const activeName =
    pathname === '/' || pathname.startsWith('/index')
      ? discoverView === 'feed' && showFeed
        ? 'feed'
        : 'index'
      : pathname.startsWith('/messages')
        ? 'messages'
        : pathname.startsWith('/profile')
          ? 'profile'
          : fallback === '/messages'
            ? 'messages'
            : fallback === '/profile'
              ? 'profile'
              : 'index';

  // Sekme çubuğuyla başka sekmeye geçilirken terk edilen sekmenin filtreleri
  // sıfırlanır. Keşfet listesi ile Akış aynı rotayı paylaştığı için hedef,
  // rotadan çok görünümden belirlenir.
  const activeResetTarget: TabResetTarget | null =
    pathname === '/' || pathname.startsWith('/index')
      ? discoverView === 'feed' && showFeed
        ? 'feed'
        : 'discover'
      : pathname.startsWith('/messages')
        ? 'messages'
        : pathname.startsWith('/profile')
          ? 'profile'
          : null;

  // Sekme çubuğundaki profil avatarı: hesap açılışında bir kez yüklenir;
  // sonraki değişiklikler updateAvatar/profil tazelemesiyle yayınlanır.
  useEffect(() => {
    if (!userId) {
      publishMyAvatar(null, null);
      return;
    }
    let active = true;
    void Promise.resolve(
      supabase
        .from('profiles')
        .select('avatar_url, avatar_key, avatar_character, gender, identity_gender, created_at')
        .eq('id', userId)
        .maybeSingle()
    )
      .then(({ data }) => {
        if (!active) return;
        const row = data as {
          avatar_url?: string | null;
          avatar_key?: string | null;
          avatar_character?: unknown;
          gender?: string | null;
          identity_gender?: string | null;
          created_at?: string | null;
        } | null;
        publishMyAvatar(userId, row?.avatar_url ?? null);
        const existing = parseAvatarCharacter(row?.avatar_character);
        publishMyCharacter(userId, existing);
        // Karakteri veya profil resmi olmayan hesaplarda otomatik karakter
        // (boşsa portresi dahil) oluşturulur; kullanıcı fotoğrafı korunur.
        if (row && (!existing || !row.avatar_url?.trim())) {
          void ensureMyCharacterProfile(userId)
            .then((result) => {
              if (!active || !result) return;
              publishMyCharacter(userId, result.character);
              if (result.avatarUrl) publishMyAvatar(userId, result.avatarUrl);
              patchMyProfileCache(userId, {
                avatarCharacter: result.character,
                ...(result.avatarUrl
                  ? { avatarUrl: result.avatarUrl, avatarKey: result.avatarKey ?? null }
                  : null),
              });
            })
            .catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

  // Profil, cüzdan ve kazanç özeti oturum açılır açılmaz diskten belleğe
  // alınır; sekmeler ilk açıldıklarında iskelet/bekleme olmadan çizilsin.
  useEffect(() => {
    if (!userId) return;
    void hydrateMyProfileCache(userId);
    void hydrateCoinWalletCache(userId);
    void hydrateEarningsSummary(userId);
    if (showMessages) void hydrateConversationsCache(userId);
  }, [showMessages, userId]);

  // Mesajlar sekmesi açılmadan önce sohbet listesi arka planda ısıtılır.
  // Kullanıcı zaten Mesajlar'daysa normal odak yüklemesi çalışır; ön ısıtma
  // tek uçuşludur, uygulama arka plandaysa çalışmaz ve başarısız olsa bile
  // sekme açılışını engellemez.
  useEffect(() => {
    if (!userId || !showMessages) return;
    if (pathname === '/messages' || pathname.startsWith('/messages/')) return;
    let active = true;
    const timer = setTimeout(() => {
      if (!active || AppState.currentState !== 'active') return;
      void prefetchConversations(userId);
    }, 1_100);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pathname, showMessages, userId]);

  useEffect(() => {
    const routeFlag =
      pathname === '/' || pathname.startsWith('/index')
        ? showDiscover || showFeed
        : pathname.startsWith('/messages')
          ? showMessages
          : pathname.startsWith('/profile')
            ? showProfile
            : true;
    if (!routeFlag) router.replace(fallback as never);
  }, [pathname, showDiscover, showFeed, showMessages, showProfile, fallback, router]);

  const handlePressTab = (name: string) => {
    // "Paylaş" bir sekme değil eylemdir; gönderi oluşturma ekranını açar.
    if (name === 'share') {
      router.push('/feed/new' as never);
      return;
    }
    // Ajans bir sekme sayfası değil, tam ekran yığın rotasıdır; ajansı olan
    // doğrudan paneline, olmayan program tanıtımına gider.
    if (name === 'agency') {
      const entry = agencyEntryFor(agencyMe);
      if (entry.agencyId) {
        router.push({ pathname: entry.route, params: { agencyId: entry.agencyId } });
      } else {
        router.push(entry.route);
      }
      return;
    }
    const nextResetTarget: TabResetTarget | null =
      name === 'feed'
        ? showFeed
          ? 'feed'
          : 'discover'
        : name === 'index'
          ? 'discover'
          : name === 'messages'
            ? 'messages'
            : name === 'profile'
              ? 'profile'
              : null;
    if (nextResetTarget && activeResetTarget && nextResetTarget !== activeResetTarget) {
      requestTabReset(activeResetTarget);
    }
    // Keşfet ve Akış aynı ekranın iki görünümüdür; görünüm değiştirilip oraya gidilir.
    // Başka sekmeden dönüşte liste başa sarılmaz: kaydırma konumu, görseller
    // ve videolar olduğu yerde kalır. Başlığa tekrar basınca başa döner.
    if (name === 'index' || name === 'feed') {
      setDiscoverViewMode(name === 'feed' ? 'feed' : 'list');
      const onDiscoverRoute = pathname === '/' || pathname.startsWith('/index');
      if (onDiscoverRoute) requestDiscoverScrollToTop();
      if (!onDiscoverRoute) {
        router.navigate('/' as never);
      }
      return;
    }
    if (name === activeName) return;
    const target = TAB_ROUTES[name];
    if (target) router.navigate(target as never);
  };

  const tabs = (
    <Tabs
      key={mode}
      tabBar={renderNoTabBar}
      screenOptions={{
        headerShown: false,
        // NOT: bu sürümde sekme geçişlerinde işe yaramaz — expo-router'ın
        // bottom-tabs ekranı `freezeOnBlur`'u kendi içinde sabit `false` geçer,
        // yani arka plandaki sekme ağacı donmaz/Unmount olmaz. Geçiş yavaşlığı
        // araştırılırken buna güvenme; asıl maliyet yukarıdaki Android bulanıklığı
        // ve ekrandaki yeniden çizim sayısıdır.
        freezeOnBlur: Platform.OS === 'android',
        sceneStyle: { backgroundColor: colors.background, direction: isRTL ? 'rtl' : 'ltr' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: showDiscover || showFeed ? undefined : null,
          title: t('tabs.discover'),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          href: showMessages ? undefined : null,
          title: t('tabs.messages'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: showProfile ? undefined : null,
          title: t('tabs.profile'),
        }}
      />
    </Tabs>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {CAPSULE_BLUR ? (
        <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
          {tabs}
        </BlurTargetView>
      ) : (
        <View style={{ flex: 1 }}>{tabs}</View>
      )}

      <AppTabBar
        items={tabItems}
        rtl={isRTL}
        activeName={activeName}
        onPressTab={handlePressTab}
        blurTargetRef={blurTargetRef}
        blurAvailable={CAPSULE_BLUR}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12.5,
    backgroundColor: colors.surfaceStrong,
  },
});
