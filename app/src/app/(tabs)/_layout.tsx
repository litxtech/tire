import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { colors } from '@/constants/theme';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';

// @react-navigation color tipi null içerebildiği için Ionicons'a güvenli string geçirilir.
const iconColor = (color: unknown) => (typeof color === 'string' ? color : colors.text);

export default function TabsLayout() {
  const { t, isRTL } = useI18n();
  const { mode } = useTheme();
  const { unread, messageUnread } = useNotifications();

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
        options={{
          title: t('tabs.discover'),
          tabBarIcon: ({ color, size }) => <Ionicons name="compass-outline" size={size} color={iconColor(color)} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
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
        name="notifications"
        options={{
          title: t('tabs.notifications'),
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: colors.onPrimary,
            fontSize: 10,
            fontWeight: '600',
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name={unread > 0 ? 'notifications' : 'notifications-outline'}
              size={size}
              color={iconColor(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={iconColor(color)} />,
        }}
      />
      <Tabs.Screen name="calls" options={{ href: null }} />
    </Tabs>
  );
}
