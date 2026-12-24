import { Ionicons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo';
import { BlurView, BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, usePathname, useRouter } from 'expo-router';
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentRef,
  type RefObject,
} from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import {
  TAB_BAR_EDGE_GAP,
  TAB_BAR_HEIGHT,
  TAB_BAR_SIDE_MARGIN,
} from '@/constants/tabBar';
import { colors, isDarkTheme } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { useFramesLiveState } from '@/features/frames/live';
import { requestDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import {
  getDiscoverViewMode,
  setDiscoverViewMode,
  subscribeDiscoverViewMode,
} from '@/features/discover/viewMode';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { publishMyAvatar, useMyAvatar } from '@/features/profile/avatarStore';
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
  /** Hedef değil eylem: dolu gradyan daireyle vurgulanır, sekme hiç "seçili" olmaz. */
  action?: boolean;
}

const avatarTab = 'profile';

// expo-blur native modülü olmayan eski binary'lerde BlurView "Unimplemented component"
// hatası çizmesin diye varlığı çalışma anında kontrol edilir; yoksa yarı saydam kapsüle düşer.
const BLUR_AVAILABLE =
  (Platform.OS === 'ios' || Platform.OS === 'android') &&
  requireOptionalNativeModule('ExpoBlur') != null;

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
        overflow: 'hidden',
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
          paddingHorizontal: 8,
        }}
      >
        {items.map((item) => {
          const focused = item.name === activeName;
          const badge =
            item.badge && item.badge > 0 ? (item.badge > 99 ? '99+' : String(item.badge)) : null;
          const showAvatar = item.name === avatarTab && Boolean(item.avatarUrl);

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
                  // Butonun etrafındaki düz beyaz hap kaldırıldı: seçili sekmenin
                  // işareti yalnızca gradyan madalyon. Basış geri bildirimi de
                  // beyaz çizmiyor, hapın kendi rengiyle değil hafif ölçekle veriliyor.
                  style={{
                    minWidth: 60,
                    height: 38,
                    paddingHorizontal: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: pressed ? [{ scale: 0.94 }] : [{ scale: 1 }],
                  }}
                >
                  <View style={{ width: 32, height: 26, alignItems: 'center', justifyContent: 'center' }}>
                    {showAvatar ? (
                      <LinearGradient
                        colors={focused ? visual.brandGradient : [ringColor, ringColor]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          padding: 1.5,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Image
                          source={{ uri: item.avatarUrl ?? undefined }}
                          style={styles.tabAvatarImage}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={120}
                        />
                      </LinearGradient>
                    ) : focused || item.action ? (
                      <LinearGradient
                        colors={visual.brandGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons
                          name={item.action ? 'add' : item.activeIcon}
                          size={item.action ? 17 : 13}
                          color="#FFFFFF"
                        />
                      </LinearGradient>
                    ) : (
                      <Ionicons name={item.icon} size={21} color={colors.muted} />
                    )}

                    {badge ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: -2,
                          right: showAvatar ? -3 : 1,
                          minWidth: 14,
                          height: 14,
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
  const { t, isRTL } = useI18n();
  const { mode } = useTheme();
  const { messageUnread } = useNotifications();
  const { user } = useAuth();
  const framesOn = useFeature('frames.screen');
  const { newFrameIds } = useFramesLiveState(user?.id ?? null);
  const newFrameCount = framesOn ? newFrameIds.length : 0;
  const avatarUrl = useMyAvatar(user?.id);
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
  const profileOn = profileTabOn;
  const userId = user?.id ?? null;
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

  const tabCandidates: (TabItem | null)[] = [
    showDiscover
      ? {
          name: 'index',
          title: t('tabs.discover'),
          icon: 'compass-outline',
          activeIcon: 'compass',
        }
      : null,
    showFeed
      ? {
          name: 'feed',
          title: t('feed.tabLabel'),
          icon: 'grid-outline',
          activeIcon: 'grid',
        }
      : null,
    shareOn
      ? {
          name: 'share',
          title: t('feed.create'),
          icon: 'add',
          activeIcon: 'add',
          action: true,
        }
      : null,
    showMessages
      ? {
          name: 'messages',
          title: t('tabs.messages'),
          icon: 'chatbubble-ellipses-outline',
          activeIcon: 'chatbubble-ellipses',
          badge: messageUnread,
        }
      : null,
    showProfile
      ? {
          name: 'profile',
          title: t('tabs.profile'),
          icon: 'person-circle-outline',
          activeIcon: 'person-circle',
          badge: newFrameCount,
          avatarUrl,
        }
      : null,
  ];
  const tabItems = tabCandidates.filter((item): item is TabItem => item !== null);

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

  // Sekme çubuğundaki profil avatarı: hesap açılışında bir kez yüklenir;
  // sonraki değişiklikler updateAvatar/profil tazelemesiyle yayınlanır.
  useEffect(() => {
    if (!userId) {
      publishMyAvatar(null, null);
      return;
    }
    let active = true;
    void Promise.resolve(
      supabase.from('profiles').select('avatar_url').eq('id', userId).maybeSingle()
    )
      .then(({ data }) => {
        if (!active) return;
        publishMyAvatar(userId, (data as { avatar_url?: string | null } | null)?.avatar_url ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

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
    // Keşfet ve Akış aynı ekranın iki görünümüdür; görünüm değiştirilip oraya gidilir.
    if (name === 'index' || name === 'feed') {
      setDiscoverViewMode(name === 'feed' ? 'feed' : 'list');
      requestDiscoverScrollToTop();
      if (!(pathname === '/' || pathname.startsWith('/index'))) {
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
        // Arka planda kalan sekmelerin gereksiz yeniden çizimlerini Android'de durdurur.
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
      {BLUR_AVAILABLE ? (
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
        blurAvailable={BLUR_AVAILABLE}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 11.5,
    backgroundColor: colors.surfaceStrong,
  },
});
