import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Platform, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchNotificationSettings,
  updateNotificationSettings,
} from '@/features/notifications/api';
import {
  getNotificationHealth,
  type NotificationHealth,
} from '@/features/notifications/push';
import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from '@/features/notifications/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type SettingKey = keyof NotificationSettings;

interface NotificationSettingsSnapshot {
  settings: NotificationSettings;
}

// Tercih ekranı tekrar açıldığında mevcut değerler anında görünür.
const notificationSettingsCache = new Map<string, NotificationSettingsSnapshot>();

function writeNotificationSettingsCache(userId: string, settings: NotificationSettings): void {
  notificationSettingsCache.delete(userId);
  notificationSettingsCache.set(userId, { settings });
  while (notificationSettingsCache.size > 4) {
    const oldest = notificationSettingsCache.keys().next().value;
    if (!oldest) break;
    notificationSettingsCache.delete(oldest);
  }
}

const SECTIONS: {
  title: TranslationKey;
  rows: { key: SettingKey; label: TranslationKey }[];
}[] = [
  {
    title: 'notifications.prefs.interaction',
    rows: [
      { key: 'likes', label: 'notifications.prefs.likes' },
      { key: 'comments', label: 'notifications.prefs.comments' },
      { key: 'friendRequests', label: 'notifications.prefs.friendRequests' },
      { key: 'profileViews', label: 'notifications.prefs.profileViews' },
    ],
  },
  {
    title: 'notifications.prefs.communication',
    rows: [
      { key: 'messages', label: 'notifications.prefs.messages' },
      { key: 'calls', label: 'notifications.prefs.calls' },
    ],
  },
  {
    title: 'notifications.prefs.rewards',
    rows: [
      { key: 'tasks', label: 'notifications.prefs.tasks' },
      { key: 'finance', label: 'notifications.prefs.finance' },
      { key: 'privatePhotoSales', label: 'notifications.prefs.privatePhotoSales' },
      { key: 'gifts', label: 'notifications.prefs.gifts' },
      { key: 'weeklyWealth', label: 'notifications.prefs.weeklyWealth' },
    ],
  },
  {
    title: 'notifications.prefs.system',
    rows: [{ key: 'announcements', label: 'notifications.prefs.announcements' }],
  },
];

export default function NotificationSettingsScreen() {
  return (
    <FeatureGuard feature="notifications.settings_screen">
      <NotificationSettingsScreenInner />
    </FeatureGuard>
  );
}

function NotificationSettingsScreenInner() {
  const { t } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const profileViewsOn = useFeature('notifications.profile_views');
  const userId = user?.id ?? null;
  const initialCache = userId ? notificationSettingsCache.get(userId) ?? null : null;
  const [settings, setSettings] = useState<NotificationSettings | null>(
    initialCache?.settings ?? null
  );
  const [loading, setLoading] = useState(Boolean(userId) && !initialCache);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<SettingKey | null>(null);
  const [health, setHealth] = useState<NotificationHealth | null>(null);

  // Hesap değişince önceki hesabın tercihleri gösterilmez.
  const [cacheUserId, setCacheUserId] = useState<string | null>(userId);
  if (cacheUserId !== userId) {
    const next = userId ? notificationSettingsCache.get(userId) ?? null : null;
    setCacheUserId(userId);
    setSettings(next?.settings ?? null);
    setLoading(Boolean(userId) && !next);
    setFailed(false);
  }

  // Cihaz düzeyinde bildirim izni/kanalı kapalıysa uygulama kapalıyken push
  // gösterilemez; kullanıcıyı sistem ayarlarına yönlendirmek için kontrol et.
  useEffect(() => {
    if (!user || Platform.OS !== 'android') return;
    let active = true;
    const check = () => {
      void getNotificationHealth()
        .then((value) => {
          if (active) setHealth(value);
        })
        .catch(() => undefined);
    };
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [user]);

  useEffect(() => {
    if (authLoading || !userId) return;
    let active = true;
    fetchNotificationSettings()
      .then((value) => {
        if (!active) return;
        writeNotificationSettingsCache(userId, value);
        setSettings(value);
        setFailed(false);
      })
      .catch(() => {
        if (active && !notificationSettingsCache.get(userId)) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, userId]);

  const toggle = async (key: SettingKey) => {
    if (!settings || pending) return;
    const previous = settings;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next });
    setPending(key);
    try {
      const server = await updateNotificationSettings({
        [key]: next,
      } as NotificationSettingsPatch);
      if (userId) writeNotificationSettingsCache(userId, server);
      setSettings(server);
    } catch {
      setSettings(previous);
      Alert.alert(t('errors.saveFailed'));
    } finally {
      setPending(null);
    }
  };

  const osBlocked =
    Platform.OS === 'android' &&
    health !== null &&
    (health.permission !== 'granted' || !health.channelReady);

  if (!authLoading && !user) {
    return (
      <Screen>
        <BackHeader title={t('notifications.settingsTitle')} fallbackHref="/notifications" />
        <Notice tone="error" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('notifications.settingsTitle')} fallbackHref="/notifications" />
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('notifications.settingsSubtitle')}
      </AppText>

      {osBlocked ? (
        <View
          style={{
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            padding: spacing.lg,
            marginBottom: spacing.lg,
            gap: spacing.sm,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="alert-circle" size={18} color={colors.danger} />
            <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
              {t('notifications.os.disabledTitle')}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('notifications.os.disabledBody')}
          </AppText>
          <Button
            label={t('notifications.os.openSettings')}
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}

      {failed ? (
        <Notice tone="error" message={t('errors.loadFailed')} />
      ) : loading || !settings ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <>
          {SECTIONS.map((section) => {
            const rows = section.rows.filter(
              (row) => row.key !== 'profileViews' || profileViewsOn
            );
            if (rows.length === 0) return null;
            return (
              <View key={section.title} style={{ marginBottom: spacing.lg }}>
                <AppText
                  variant="caption"
                  color={colors.muted}
                  style={{ marginBottom: spacing.sm, fontWeight: '600' }}
                >
                  {t(section.title)}
                </AppText>
                <View
                  style={{
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                    overflow: 'hidden',
                  }}
                >
                  {rows.map((row, index) => (
                    <View
                      key={row.key}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.md,
                        borderTopWidth: index === 0 ? 0 : 1,
                        borderTopColor: colors.border,
                      }}
                    >
                      <AppText variant="body" style={{ flex: 1 }}>
                        {t(row.label)}
                      </AppText>
                      {pending === row.key ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : (
                        <Switch
                          value={settings[row.key]}
                          onValueChange={() => void toggle(row.key)}
                          trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                          thumbColor={colors.background}
                          ios_backgroundColor={colors.surfaceStrong}
                        />
                      )}
                    </View>
                  ))}
                </View>
              </View>
            );
          })}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.xs,
            }}
          >
            <Ionicons name="notifications-outline" size={16} color={colors.muted} />
            <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
              {t('notifications.prefs.saved')}
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}
