import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchNotificationSettings,
  updateNotificationSettings,
} from '@/features/notifications/api';
import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from '@/features/notifications/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type SettingKey = keyof NotificationSettings;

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
      { key: 'weeklyWealth', label: 'notifications.prefs.weeklyWealth' },
    ],
  },
  {
    title: 'notifications.prefs.system',
    rows: [{ key: 'announcements', label: 'notifications.prefs.announcements' }],
  },
];

export default function NotificationSettingsScreen() {
  const { t } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<SettingKey | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    fetchNotificationSettings()
      .then((value) => {
        if (active) {
          setSettings(value);
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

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
      setSettings(server);
    } catch {
      setSettings(previous);
      Alert.alert(t('errors.saveFailed'));
    } finally {
      setPending(null);
    }
  };

  if (!authLoading && !user) {
    return (
      <Screen>
        <BackHeader title={t('notifications.settingsTitle')} fallbackHref="/(tabs)/notifications" />
        <Notice tone="error" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('notifications.settingsTitle')} fallbackHref="/(tabs)/notifications" />
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.lg }}>
        {t('notifications.settingsSubtitle')}
      </AppText>

      {failed ? (
        <Notice tone="error" message={t('errors.loadFailed')} />
      ) : loading || !settings ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <>
          {SECTIONS.map((section) => (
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
                {section.rows.map((row, index) => (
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
          ))}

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
