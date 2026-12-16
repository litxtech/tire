import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { useFramesLiveState } from '@/features/frames/live';
import { requestDiscoverScrollToTop } from '@/features/discover/scrollToTop';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { publishMyAvatar, useMyAvatar } from '@/features/profile/avatarStore';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

// @react-navigation color tipi null içerebildiği için Ionicons'a güvenli string geçirilir.
const iconColor = (color: unknown) => (typeof color === 'string' ? color : colors.text);

export default function TabsLayout() {
  const { t, isRTL } = useI18n();
  const { mode } = useTheme();
  const { messageUnread } = useNotifications();
  const { user } = useAuth();
  const { newFrameIds } = useFramesLiveState(user?.id ?? null);
  const newFrameCount = newFrameIds.length;
  const avatarUrl = useMyAvatar(user?.id);
  const profileTabOn = useFeature('tab.profile');
  const pathname = usePathname();
  const router = useRouter();
  const discoverOn = useFeature('tab.discover');
  const messagesOn = useFeature('tab.messages');
  const profileOn = profileTabOn;
  const userId = user?.id ?? null;

  // Tüm sekmeler kapatılamaz: en az bir sekme görünür kalır.
  const anyOn = discoverOn || messagesOn || profileOn;
  const showDiscover = discoverOn || !anyOn;
  const showMessages = messagesOn;
  const showProfile = profileOn;

  const fallback = showDiscover
    ? '/'
    : showMessages
      ? '/messages'
      : '/profile';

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
        ? showDiscover
        : pathname.startsWith('/messages')
          ? showMessages
          : pathname.startsWith('/profile')
            ? showProfile
            : true;
    if (!routeFlag) router.replace(fallback as never);
  }, [pathname, showDiscover, showMessages, showProfile, fallback, router]);

  return (
    <Tabs
      key={mode}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          direction: isRTL ? 'rtl' : 'ltr',
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '500' },
      }}
    >
      <Tabs.Screen
        name="index"
        listeners={{
          tabPress: () => {
            requestDiscoverScrollToTop();
          },
        }}
        options={{
          href: showDiscover ? undefined : null,
          title: t('tabs.discover'),
          tabBarIcon: ({ color, size }) => <Ionicons name="compass-outline" size={size} color={iconColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          href: showMessages ? undefined : null,
          title: t('tabs.messages'),
          tabBarBadge:
            messageUnread > 0 ? (messageUnread > 99 ? '99+' : messageUnread) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: colors.onPrimary,
            fontSize: 10,
            fontWeight: '600',
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={messageUnread > 0 ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
              size={size}
              color={iconColor(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: showProfile ? undefined : null,
          title: t('tabs.profile'),
          tabBarBadge:
            newFrameCount > 0 ? (newFrameCount > 99 ? '99+' : newFrameCount) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: colors.onPrimary,
            fontSize: 10,
            fontWeight: '600',
          },
          tabBarIcon: ({ color, size, focused }) =>
            avatarUrl ? (
              <View
                style={[
                  styles.tabAvatarRing,
                  {
                    borderColor: focused ? colors.accent : colors.border,
                    padding: focused ? 1.5 : 1,
                  },
                ]}
              >
                <Image
                  source={{ uri: avatarUrl }}
                  style={styles.tabAvatarImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                />
              </View>
            ) : (
              <Ionicons
                name={newFrameCount > 0 ? 'person-circle' : 'person-circle-outline'}
                size={size}
                color={iconColor(color)}
              />
            ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabAvatarRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tabAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    backgroundColor: colors.surfaceStrong,
  },
});
