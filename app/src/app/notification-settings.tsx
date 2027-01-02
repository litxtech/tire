import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Platform, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { useCallPreferences } from '@/features/calls/preferences';
import {
  fetchCallReturnCardSettings,
  setCallReturnCardHidden,
  type CallReturnCardSettings,
} from '@/features/calls/returnCard';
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
type IconName = ComponentProps<typeof Ionicons>['name'];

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
      { key: 'stories', label: 'notifications.prefs.stories' },
      { key: 'liveStarts', label: 'notifications.prefs.liveStarts' },
      { key: 'autoMatch', label: 'notifications.prefs.autoMatch' },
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
      { key: 'referral', label: 'notifications.prefs.referral' },
    ],
  },
  {
    title: 'notifications.prefs.agencySection',
    rows: [
      { key: 'publisher', label: 'notifications.prefs.publisher' },
      { key: 'agency', label: 'notifications.prefs.agency' },
    ],
  },
  {
    title: 'notifications.prefs.system',
    rows: [
      { key: 'announcements', label: 'notifications.prefs.announcements' },
      { key: 'reengagement', label: 'notifications.prefs.reengagement' },
      { key: 'accountNotices', label: 'notifications.prefs.accountNotices' },
      { key: 'adminWarnings', label: 'notifications.prefs.adminWarnings' },
      { key: 'adminAlerts', label: 'notifications.prefs.adminAlerts' },
    ],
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
  const { user, loading: authLoading, isAdmin: isListedAdmin } = useAuth();
  const { prefs, update: updateCallPrefs } = useCallPreferences();
  // Yönetim içi bildirim anahtarları yalnızca yöneticilere anlamlıdır.
  const adminCheck = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), [])
  );
  const isAdmin = isListedAdmin || adminCheck.data !== null;
  const profileViewsOn = useFeature('notifications.profile_views');
  // Hikâye anahtarı kapalıyken gereksiz bir tercih satırı gösterilmez.
  const storiesOn = useFeature('stories.enabled');
  // Canlı yayın başlangıç bildirimleri bayrağı kapalıyken (altyapı hazır,
  // gönderim kapalı) bu tercih satırı da gösterilmez.
  const liveStartsOn = useFeature('live.start_notifications');
  // Ana Ayarlar ekranından buraya taşınan anahtarlar, eski yönetici
  // kontrolleriyle aynı bayraklara bağlı kalır.
  const pushWealthOn = useFeature('settings.push_wealth');
  const pushFriendsOn = useFeature('settings.push_friends');
  const callIncomingOn = useFeature('settings.call_incoming');
  const callSystemOn = useFeature('settings.call_system_settings');
  // Aramalar bölümü de aynı bayraklarla Bildirim ayarları içine taşındı.
  const callVibOn = useFeature('settings.call_vibration');
  const callMiniOn = useFeature('settings.call_mini_window');
  const callDndOn = useFeature('settings.call_dnd');
  const callRingtoneOn = useFeature('settings.call_ringtone');
  const callRingbackOn = useFeature('settings.call_ringback');
  const userId = user?.id ?? null;
  const initialCache = userId ? notificationSettingsCache.get(userId) ?? null : null;
  const [settings, setSettings] = useState<NotificationSettings | null>(
    initialCache?.settings ?? null
  );
  const [loading, setLoading] = useState(Boolean(userId) && !initialCache);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<SettingKey | null>(null);
  const [health, setHealth] = useState<NotificationHealth | null>(null);
  const [returnCardSettings, setReturnCardSettings] = useState<CallReturnCardSettings | null>(null);
  const [returnCardPending, setReturnCardPending] = useState(false);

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
        // Gelen arama bildirimi cihazdaki kopyayla da eşitlenir.
        updateCallPrefs({ incomingCalls: value.calls });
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
  }, [authLoading, updateCallPrefs, userId]);

  // "Seni arayanlar" dönüş kartı yalnızca uygun kadın yayıncılara ve özellik
  // açıkken gösterilir; tercih sunucuda hesaba bağlı saklanır. Hesap
  // değişince önceki hesabın kart tercihi gösterilmez.
  const [returnCardUserId, setReturnCardUserId] = useState<string | null>(userId);
  if (returnCardUserId !== userId) {
    setReturnCardUserId(userId);
    setReturnCardSettings(null);
    setReturnCardPending(false);
  }

  useEffect(() => {
    if (authLoading || !userId) return;
    let active = true;
    fetchCallReturnCardSettings()
      .then((value) => {
        if (active) setReturnCardSettings(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authLoading, userId]);

  const toggleReturnCard = async (show: boolean) => {
    if (!returnCardSettings || returnCardPending) return;
    const previous = returnCardSettings;
    const hidden = !show;
    setReturnCardSettings({ ...returnCardSettings, hidden });
    setReturnCardPending(true);
    try {
      const server = await setCallReturnCardHidden(hidden);
      setReturnCardSettings(server);
    } catch {
      setReturnCardSettings(previous);
      Alert.alert(t('errors.saveFailed'));
    } finally {
      setReturnCardPending(false);
    }
  };

  const toggle = async (key: SettingKey) => {
    if (!settings || pending) return;
    const previous = settings;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next });
    if (key === 'calls') updateCallPrefs({ incomingCalls: next });
    setPending(key);
    try {
      const server = await updateNotificationSettings({
        [key]: next,
      } as NotificationSettingsPatch);
      if (userId) writeNotificationSettingsCache(userId, server);
      setSettings(server);
    } catch {
      setSettings(previous);
      if (key === 'calls') updateCallPrefs({ incomingCalls: previous.calls });
      // Taşınan anahtarlar kendi özel hata metnini korur.
      const message =
        key === 'weeklyWealth'
          ? t('wealth.push.error')
          : key === 'friendRequests'
            ? t('feed.errors.savePush')
            : t('errors.saveFailed');
      Alert.alert(message);
    } finally {
      setPending(null);
    }
  };

  const osBlocked =
    Platform.OS === 'android' &&
    health !== null &&
    (health.permission !== 'granted' || !health.channelReady);

  // Ana Ayarlar'daki "Aramalar" bölümü buraya taşındı: arama bildirimleri
  // anahtarıyla aynı yerde durur, cihaz tercihleri yine yerel olarak yazılır.
  const callRows: {
    key: string;
    icon: IconName;
    label: TranslationKey;
    hint: TranslationKey;
    value: boolean;
    onChange?: (value: boolean) => void;
    disabled?: boolean;
    busy?: boolean;
  }[] = [];
  if (returnCardSettings?.available) {
    callRows.push({
      key: 'returnCard',
      icon: 'call-outline',
      label: 'calls.returnCard.settingsTitle',
      hint: 'calls.returnCard.settingsHint',
      value: !returnCardSettings.hidden,
      onChange: (value) => void toggleReturnCard(value),
      busy: returnCardPending,
    });
  }
  if (callVibOn) {
    callRows.push({
      key: 'vibration',
      icon: 'phone-portrait-outline',
      label: 'settings.vibration',
      hint: 'settings.vibrationHint',
      value: prefs.vibration,
      onChange: (value) => updateCallPrefs({ vibration: value }),
    });
  }
  if (callMiniOn) {
    callRows.push({
      key: 'miniWindow',
      icon: 'browsers-outline',
      label: 'settings.miniWindow',
      hint: 'settings.miniWindowHint',
      value: prefs.miniWindow,
      onChange: (value) => updateCallPrefs({ miniWindow: value }),
    });
  }
  if (callDndOn) {
    callRows.push({
      key: 'dnd',
      icon: 'moon-outline',
      label: 'settings.dnd',
      hint: 'settings.dndHint',
      value: prefs.dnd,
      onChange: (value) => updateCallPrefs({ dnd: value }),
    });
  }
  if (callRingtoneOn) {
    callRows.push({
      key: 'ringtone',
      icon: 'musical-notes-outline',
      label: 'settings.ringtone',
      hint: 'settings.ringtoneHint',
      value: prefs.ringtone,
      onChange: (value) => updateCallPrefs({ ringtone: value }),
    });
  }
  if (callRingbackOn) {
    callRows.push({
      key: 'ringback',
      icon: 'volume-medium-outline',
      label: 'settings.ringback',
      hint: 'settings.ringbackHint',
      value: prefs.ringback,
      onChange: (value) => updateCallPrefs({ ringback: value }),
    });
  }
  callRows.push({
    key: 'systemPip',
    icon: 'albums-outline',
    label: 'settings.systemPip',
    hint: 'settings.nativePendingHint',
    value: prefs.systemPip,
    disabled: true,
  });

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
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('notifications.settingsSubtitle')}
      </AppText>

      {/* Küçük bilgilendirme: kullanıcı hangi anahtarların ne işe yaradığını
          tek bakışta görsün; metin uygulama diline göre çevrilir. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          borderRadius: radius.md,
          backgroundColor: colors.accentSoft,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          marginBottom: spacing.lg,
        }}
      >
        <Ionicons name="information-circle-outline" size={16} color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
          {t('notifications.prefs.tip')}
        </AppText>
      </View>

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
              (row) =>
                (row.key !== 'profileViews' || profileViewsOn) &&
                (row.key !== 'weeklyWealth' || pushWealthOn) &&
                (row.key !== 'friendRequests' || pushFriendsOn) &&
                (row.key !== 'liveStarts' || liveStartsOn) &&
                (row.key !== 'calls' || callIncomingOn) &&
                (!(row.key === 'stories') || storiesOn) &&
                (!(row.key === 'adminWarnings' || row.key === 'adminAlerts') || isAdmin)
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

          {/* Aramalar: ana Ayarlar ekranından taşınan cihaz tercihleri. */}
          <View style={{ marginBottom: spacing.lg }}>
            <AppText
              variant="caption"
              color={colors.muted}
              style={{ marginBottom: spacing.sm, fontWeight: '600' }}
            >
              {t('settings.calls')}
            </AppText>
            <View
              style={{
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
                overflow: 'hidden',
              }}
            >
              {callRows.map((row, index) => (
                <View
                  key={row.key}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.md,
                    opacity: row.disabled ? 0.5 : 1,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: radius.sm,
                      backgroundColor: row.disabled ? colors.surfaceStrong : colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name={row.icon}
                      size={17}
                      color={row.disabled ? colors.muted : colors.accent}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <AppText variant="body" style={{ fontWeight: '500' }}>
                      {t(row.label)}
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t(row.hint)}
                    </AppText>
                  </View>
                  {row.disabled ? (
                    <Badge label={t('common.soon')} tone="neutral" />
                  ) : null}
                  {row.busy ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Switch
                      value={row.value}
                      onValueChange={row.onChange}
                      disabled={row.disabled || Boolean(row.busy)}
                      trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                      thumbColor={colors.background}
                      ios_backgroundColor={colors.surfaceStrong}
                    />
                  )}
                </View>
              ))}
            </View>
          </View>

          {/* Cihaz düzeyindeki bildirim izni: ana Ayarlar ekranından buraya
              taşındı, tek yerden yönetilir. */}
          {callSystemOn ? (
            <View
              style={{
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.lg,
                marginBottom: spacing.lg,
              }}
            >
              <ListRow
                icon="phone-portrait-outline"
                iconBackground={colors.accentSoft}
                iconColor={colors.accent}
                title={t('settings.systemNotifications')}
                subtitle={t('settings.systemNotificationsHint')}
                showChevron
                onPress={() => void Linking.openSettings()}
              />
            </View>
          ) : null}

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
