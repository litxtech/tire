import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Linking, Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { env } from '@/config/env';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAnnouncementUnread } from '@/features/announcements';
import { useAdminQuery } from '@/features/admin/hooks';
import { signOutLocal } from '@/features/auth/api';
import { useCallPreferences } from '@/features/calls/preferences';
import { checkLivekitStatus } from '@/features/livekit/api';
import {
  fetchNotificationSettings,
  updateNotificationSettings,
} from '@/features/notifications/api';
import { unregisterCurrentPushDevice } from '@/features/notifications/push';
import { fetchRichBadgeState, setRichBadgeHidden, type RichBadgeState } from '@/features/profile/api';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { setFriendRequestPush } from '@/features/friends/api';
import { fetchPushPreferences, setWeeklyWealthPush } from '@/features/wealth/api';
import { LANGUAGES, useI18n } from '@/i18n';
import { openWhatsAppSupport, SUPPORT_WHATSAPP_DISPLAY } from '@/features/support/whatsapp';
import { openSupportLink, supportLinkDisplay } from '@/features/support/telegram';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import { mediaApiFetch } from '@/services/apiClient';

type IconName = ComponentProps<typeof Ionicons>['name'];

type CheckState = 'idle' | 'running' | 'ok' | 'error' | 'needLogin';

interface CheckResult {
  state: CheckState;
  detail?: string;
}

const INITIAL_CHECKS = {
  supabase: { state: 'idle' } as CheckResult,
  mediaApi: { state: 'idle' } as CheckResult,
  livekit: { state: 'idle' } as CheckResult,
};

function dotColor(state: CheckState): string {
  switch (state) {
    case 'running':
    case 'needLogin':
      return colors.warning;
    case 'ok':
      return colors.success;
    case 'error':
      return colors.danger;
    default:
      return colors.muted;
  }
}

const settingsStyles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
}));

export default function SettingsScreen() {
  return (
    <FeatureGuard feature="settings.screen">
      <SettingsScreenInner />
    </FeatureGuard>
  );
}

function SettingsScreenInner() {
  const { t, language } = useI18n();
  const editOn = useFeature('profile.edit');
  const langOn = useFeature('settings.language');
  const locOn = useFeature('settings.localization');
  const callVibOn = useFeature('settings.call_vibration');
  const callMiniOn = useFeature('settings.call_mini_window');
  const callDndOn = useFeature('settings.call_dnd');
  const callIncomingOn = useFeature('settings.call_incoming');
  const callRingtoneOn = useFeature('settings.call_ringtone');
  const callRingbackOn = useFeature('settings.call_ringback');
  const callSystemOn = useFeature('settings.call_system_settings');
  const pushWealthOn = useFeature('settings.push_wealth');
  const pushFriendsOn = useFeature('settings.push_friends');
  const notifPrefsOn = useFeature('settings.notification_preferences');
  const autoMsgOn = useFeature('settings.auto_message');
  const appearanceOn = useFeature('settings.appearance');
  const sessionsOn = useFeature('settings.sessions');
  const infoRequestsOn = useFeature('settings.info_requests');
  const helpOn = useFeature('settings.help');
  // Duyuru Merkezi: zil/ayarlar üzerinden ulaşılan tek kalıcı giriş noktası.
  const announcementsOn = useFeature('discover.announcement_center');
  const announcementUnread = useAnnouncementUnread(language);
  const logoutOn = useFeature('settings.logout');
  const whatsappOn = useFeature('support.whatsapp');
  const telegramOn = useFeature('support.telegram');
  const blockedOn = useFeature('settings.blocked');
  const reportsOn = useFeature('settings.reports');
  const friendsOn = useFeature('settings.friends');
  const richBadgeOn = useFeature('settings.rich_badge');
  const legalOn = useFeature('settings.legal');
  const complaintsOn = useFeature('settings.complaints');
  const deleteAccountOn = useFeature('settings.delete_account');
  const signInOn = useFeature('settings.sign_in');
  const adminChecksOn = useFeature('settings.admin_checks');
  const { telegramUrl } = useSupportChannels();
  const router = useRouter();
  const { user, session, isAdmin: isListedAdmin } = useAuth();
  const { prefs, update: updatePrefs } = useCallPreferences();
  // Bağlantı durumu yalnızca yöneticilere gösterilir; listede olmayan ama
  // sunucuda yetkili hesaplar da görebilsin diye admin_me ile doğrulanır.
  const adminCheck = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), [])
  );
  const isAdmin = isListedAdmin || adminCheck.data !== null;
  const [checks, setChecks] = useState(INITIAL_CHECKS);
  const [weeklyWealthPush, setWeeklyWealthPushState] = useState(true);
  const [friendPush, setFriendPushState] = useState(true);
  const [callNotifications, setCallNotificationsState] = useState<boolean | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [richBadge, setRichBadgeState] = useState<RichBadgeState | null>(null);
  const [richError, setRichError] = useState<string | null>(null);
  const [richSaving, setRichSaving] = useState(false);
  // Sunucu değeri okunana kadar cihazdaki tercih gösterilir.
  const callNotificationsValue =
    user && callNotifications !== null ? callNotifications : prefs.incomingCalls;
  const running = Object.values(checks).some((check) => check.state === 'running');

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchPushPreferences()
      .then((prefs) => {
        if (active) {
          setWeeklyWealthPushState(prefs.weeklyWealth);
          setFriendPushState(prefs.friendRequests);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  // Gelen arama bildirimi sunucudaki push tercihine bağlıdır; ekran açılınca
  // cihazdaki kopya sunucu değeriyle eşitlenir.
  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchNotificationSettings()
      .then((settings) => {
        if (!active) return;
        setCallNotificationsState(settings.calls);
        updatePrefs({ incomingCalls: settings.calls });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [updatePrefs, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchRichBadgeState()
      .then((state) => {
        if (active) setRichBadgeState(state);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);

  async function toggleRichBadge(value: boolean) {
    if (!richBadge || richSaving) return;
    const previous = richBadge;
    setRichBadgeState({ ...richBadge, hidden: !value });
    setRichError(null);
    setRichSaving(true);
    try {
      const state = await setRichBadgeHidden(!value);
      setRichBadgeState(state);
      markProfileDirty();
    } catch {
      setRichBadgeState(previous);
      setRichError(t('errors.saveFailed'));
    } finally {
      setRichSaving(false);
    }
  }

  async function toggleCallNotifications(value: boolean) {
    const previous = callNotificationsValue;
    setCallNotificationsState(value);
    updatePrefs({ incomingCalls: value });
    setPushError(null);
    if (!user) return;
    try {
      await updateNotificationSettings({ calls: value });
    } catch {
      setCallNotificationsState(previous);
      updatePrefs({ incomingCalls: previous });
      setPushError(t('errors.saveFailed'));
    }
  }

  async function toggleFriendPush(value: boolean) {
    const previous = friendPush;
    setFriendPushState(value);
    setPushError(null);
    try {
      await setFriendRequestPush(value);
    } catch {
      setFriendPushState(previous);
      setPushError(t('feed.errors.savePush'));
    }
  }

  async function toggleWeeklyWealth(value: boolean) {
    const previous = weeklyWealthPush;
    setWeeklyWealthPushState(value);
    setPushError(null);
    try {
      await setWeeklyWealthPush(value);
    } catch {
      setWeeklyWealthPushState(previous);
      setPushError(t('wealth.push.error'));
    }
  }

  const update = (key: keyof typeof INITIAL_CHECKS, result: CheckResult) =>
    setChecks((prev) => ({ ...prev, [key]: result }));

  async function runChecks() {
    setChecks({
      supabase: { state: 'running' },
      mediaApi: { state: 'running' },
      livekit: { state: 'running' },
    });

    try {
      const res = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
        headers: { apikey: env.supabaseKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      update('supabase', { state: 'ok' });
    } catch {
      update('supabase', { state: 'error' });
    }

    try {
      await mediaApiFetch<{ ok: boolean }>('/health', { unauthenticated: true });
      update('mediaApi', { state: 'ok' });
    } catch {
      update('mediaApi', { state: 'error' });
    }

    if (!session) {
      update('livekit', { state: 'needLogin' });
    } else {
      try {
        await checkLivekitStatus();
        update('livekit', { state: 'ok', detail: 'ready' });
      } catch {
        update('livekit', { state: 'error' });
      }
    }
  }

  async function handleLogout() {
    await unregisterCurrentPushDevice();
    await signOutLocal();
    router.replace('/(tabs)/profile');
  }

  const currentLanguage = LANGUAGES.find((item) => item.code === language);

  return (
    <Screen scroll>
      <BackHeader title={t('settings.title')} />

      {user ? (
        <LinearGradient
          colors={[colors.accentSoft, colors.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.lg,
          }}
        >
          <Avatar name={user.email?.split('@')[0]} size={54} userId={user.id} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="heading" numberOfLines={1}>
              {user.email ?? t('profile.notSignedIn')}
            </AppText>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                alignSelf: 'flex-start',
                backgroundColor: user.email_confirmed_at ? colors.successSoft : colors.warningSoft,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 2,
              }}
            >
              <Ionicons
                name={user.email_confirmed_at ? 'checkmark-circle' : 'alert-circle'}
                size={12}
                color={user.email_confirmed_at ? colors.success : colors.warning}
              />
              <AppText
                variant="small"
                color={user.email_confirmed_at ? colors.success : colors.warning}
              >
                {user.email_confirmed_at ? t('profile.emailConfirmed') : t('profile.emailUnconfirmed')}
              </AppText>
            </View>
          </View>
          {editOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.edit')}
            hitSlop={8}
            onPress={() => router.push('/profile/edit')}
            style={({ pressed }) => [
              {
                width: 38,
                height: 38,
                borderRadius: radius.full,
                backgroundColor: colors.background,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <Ionicons name="create-outline" size={18} color={colors.text} />
          </Pressable>
          ) : null}
        </LinearGradient>
      ) : (
        <Card style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="person-add" size={24} color={colors.accent} />
          </View>
          <AppText variant="heading">{t('profile.loggedOutTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('profile.loggedOutBody')}
          </AppText>
          <Button
            label={t('profile.signIn')}
            onPress={() => router.push('/login')}
            style={{ alignSelf: 'stretch' }}
          />
        </Card>
      )}

      <SectionLabel icon="language-outline" title={t('localization.title')} />
      <View style={[settingsStyles.card, { paddingVertical: spacing.md }]}>
        {langOn ? (
          <ListRow
            icon="language"
            iconColor={colors.accent}
            iconBackground={colors.accentSoft}
            title={currentLanguage?.nativeName ?? t('settings.language')}
            subtitle={t('settings.language')}
            right={<Badge label={t('localization.current')} tone="accent" />}
            showChevron
            onPress={() => router.push('/settings/language')}
          />
        ) : null}
        {langOn && locOn ? (
          <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.sm }} />
        ) : null}
        {locOn ? (
          <ListRow
            icon="map-outline"
            title={t('localization.title')}
            subtitle={t('localization.subtitle')}
            showChevron
            onPress={() => router.push('/settings/localization')}
          />
        ) : null}
      </View>

      <SectionLabel icon="call-outline" title={t('settings.calls')} />
      <View style={settingsStyles.card}>
        {callVibOn ? (
        <ToggleRow
          icon="phone-portrait-outline"
          title={t('settings.vibration')}
          hint={t('settings.vibrationHint')}
          value={prefs.vibration}
          onChange={(value) => updatePrefs({ vibration: value })}
          divider
        />
        ) : null}
        {callMiniOn ? (
        <ToggleRow
          icon="browsers-outline"
          title={t('settings.miniWindow')}
          hint={t('settings.miniWindowHint')}
          value={prefs.miniWindow}
          onChange={(value) => updatePrefs({ miniWindow: value })}
          divider
        />
        ) : null}
        {callDndOn ? (
        <ToggleRow
          icon="moon-outline"
          title={t('settings.dnd')}
          hint={t('settings.dndHint')}
          value={prefs.dnd}
          onChange={(value) => updatePrefs({ dnd: value })}
          divider
        />
        ) : null}
        {callIncomingOn ? (
        <ToggleRow
          icon="notifications-outline"
          title={t('settings.incomingCalls')}
          hint={t('settings.incomingCallsHint')}
          value={callNotificationsValue}
          onChange={(value) => void toggleCallNotifications(value)}
          divider
        />
        ) : null}
        {callRingtoneOn ? (
        <ToggleRow
          icon="musical-notes-outline"
          title={t('settings.ringtone')}
          hint={t('settings.ringtoneHint')}
          value={prefs.ringtone}
          onChange={(value) => updatePrefs({ ringtone: value })}
          divider
        />
        ) : null}
        {callRingbackOn ? (
        <ToggleRow
          icon="volume-medium-outline"
          title={t('settings.ringback')}
          hint={t('settings.ringbackHint')}
          value={prefs.ringback}
          onChange={(value) => updatePrefs({ ringback: value })}
          divider
        />
        ) : null}
        <ToggleRow
          icon="albums-outline"
          title={t('settings.systemPip')}
          hint={t('settings.nativePendingHint')}
          value={prefs.systemPip}
          disabled
          divider
        />
        {callSystemOn ? (
        <ListRow
          icon="phone-portrait-outline"
          iconBackground={colors.accentSoft}
          iconColor={colors.accent}
          title={t('settings.systemNotifications')}
          subtitle={t('settings.systemNotificationsHint')}
          showChevron
          onPress={() => void Linking.openSettings()}
        />
        ) : null}
      </View>

      <SectionLabel icon="notifications-outline" title={t('wealth.push.section')} />
      {pushWealthOn || pushFriendsOn || (user && notifPrefsOn) ? (
        <View style={settingsStyles.card}>
          {user && notifPrefsOn ? (
            <ListRow
              icon="notifications-outline"
              iconBackground={colors.accentSoft}
              iconColor={colors.accent}
              title={t('notifications.settingsTitle')}
              subtitle={t('notifications.settingsSubtitle')}
              showChevron
              onPress={() => router.push('/notification-settings')}
            />
          ) : null}
          {pushWealthOn ? (
            <ToggleRow
              icon="trophy-outline"
              title={t('wealth.push.toggle')}
              hint={t('wealth.push.hint')}
              value={weeklyWealthPush}
              onChange={(value) => void toggleWeeklyWealth(value)}
            />
          ) : null}
          {pushFriendsOn ? (
            <ToggleRow
              icon="people-outline"
              title={t('feed.friendsPushToggle')}
              hint={t('feed.friendsPushHint')}
              value={friendPush}
              onChange={(value) => void toggleFriendPush(value)}
            />
          ) : null}
        </View>
      ) : null}
      {pushError ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={pushError} />
        </View>
      ) : null}

      {user && autoMsgOn ? (
        <>
          <SectionLabel icon="chatbubbles-outline" title={t('settings.messaging')} />
          <View style={settingsStyles.card}>
            <ListRow
              icon="chatbubble-ellipses-outline"
              iconBackground={colors.accentSoft}
              iconColor={colors.accent}
              title={t('settings.autoMessage')}
              subtitle={t('settings.autoMessageHint')}
              showChevron
              onPress={() => router.push('/settings/auto-message')}
            />
          </View>
        </>
      ) : null}

      {blockedOn || reportsOn || friendsOn || (richBadgeOn && richBadge?.active) ? (
        <>
          <SectionLabel icon="shield-checkmark-outline" title={t('settings.privacy')} />
          <View style={settingsStyles.card}>
            {blockedOn ? (
              <ListRow
                icon="ban-outline"
                title={t('settings.blocked')}
                showChevron
                onPress={() => router.push('/safety/blocked')}
              />
            ) : null}
            {reportsOn ? (
              <ListRow
                icon="flag-outline"
                title={t('settings.myReports')}
                showChevron
                onPress={() => router.push('/safety/reports')}
              />
            ) : null}
            {friendsOn ? (
              <ListRow
                icon="people-outline"
                title={t('friends.title')}
                showChevron
                onPress={() => router.push('/friends')}
              />
            ) : null}
            {richBadgeOn && richBadge?.active ? (
              <ToggleRow
                icon="cash-outline"
                title={t('rich.toggleLabel')}
                hint={t('rich.toggleHint')}
                value={!richBadge.hidden}
                onChange={(value) => void toggleRichBadge(value)}
              />
            ) : null}
          </View>
        </>
      ) : null}
      {richError ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={richError} />
        </View>
      ) : null}

      {isAdmin ? (
        <>
          <SectionLabel icon="pulse-outline" title={t('settings.connections')} />
          <View style={[settingsStyles.card, { paddingVertical: spacing.md }]}>
            <StatusRow label="Supabase" result={checks.supabase} />
            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.sm }} />
            <StatusRow label="Cloudflare Media API" result={checks.mediaApi} />
            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.sm }} />
            <StatusRow label="LiveKit" result={checks.livekit} />
          </View>
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
            {t('settings.hint')}
          </AppText>
          {adminChecksOn ? (
            <Button
              label={running ? t('settings.testing') : t('settings.testConnections')}
              onPress={runChecks}
              loading={running}
              variant="secondary"
              style={{ marginTop: spacing.md }}
            />
          ) : null}
        </>
      ) : null}

      <SectionLabel icon="person-circle-outline" title={t('settings.account')} />
      <View style={settingsStyles.card}>
        <ListRow
          icon="mail-outline"
          title={user?.email ?? t('profile.notSignedIn')}
          subtitle={user?.email_confirmed_at ? t('profile.emailConfirmed') : t('profile.emailUnconfirmed')}
        />
        {appearanceOn ? (
          <ListRow
            icon="color-palette-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('settings.appearance')}
            subtitle={t('settings.appearanceHint')}
            showChevron
            onPress={() => router.push('/settings/appearance')}
          />
        ) : null}
        {sessionsOn ? (
          <ListRow
            icon="phone-portrait-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('settings.sessions')}
            subtitle={t('settings.sessionsHint')}
            showChevron
            onPress={() => router.push('/settings/sessions')}
          />
        ) : null}
        {infoRequestsOn ? (
          <ListRow
            icon="document-text-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('infoRequests.title')}
            subtitle={t('infoRequests.trackHint')}
            showChevron
            onPress={() => router.push('/info-requests')}
          />
        ) : null}
        {infoRequestsOn ? (
          <ListRow
            icon="bookmark-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('infoRequests.myInfo.title')}
            subtitle={t('infoRequests.myInfo.hint')}
            showChevron
            onPress={() => router.push('/settings/info-details')}
          />
        ) : null}
        {announcementsOn ? (
          <ListRow
            icon="megaphone-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('announcements.title')}
            subtitle={t('announcements.subtitle')}
            showChevron
            right={
              announcementUnread.unread > 0 ? (
                <Badge
                  label={t('announcements.banner.newCount', { count: announcementUnread.unread })}
                  tone="accent"
                />
              ) : null
            }
            onPress={() => router.push('/announcements')}
          />
        ) : null}
        {helpOn ? (
          <ListRow
            icon="help-circle-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('settings.help')}
            subtitle={t('settings.helpHint')}
            showChevron
            onPress={() => router.push('/help')}
          />
        ) : null}
        {whatsappOn ? (
          <ListRow
            icon="logo-whatsapp"
            iconBackground="#E7F9EF"
            iconColor="#128C7E"
            title={t('support.whatsappTitle')}
            subtitle={SUPPORT_WHATSAPP_DISPLAY}
            showChevron
            onPress={() => openWhatsAppSupport(t('support.whatsappPrefill'))}
          />
        ) : null}
        {telegramOn ? (
          <ListRow
            icon="paper-plane"
            iconBackground="#E8F5FD"
            iconColor="#1D8FD0"
            title={t('support.telegramTitle')}
            subtitle={supportLinkDisplay(telegramUrl)}
            showChevron
            onPress={() => openSupportLink(telegramUrl)}
          />
        ) : null}
        {legalOn ? (
          <ListRow
            icon="shield-checkmark-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('legal.allPoliciesTitle')}
            subtitle={t('legal.allPoliciesIntro')}
            showChevron
            onPress={() => router.push('/legal')}
          />
        ) : null}
        {complaintsOn ? (
          <ListRow
            icon="document-text-outline"
            iconBackground={colors.accentSoft}
            iconColor={colors.accent}
            title={t('legal.complaintsAppealsTitle')}
            subtitle={t('legal.complaintsAppealsSummary')}
            showChevron
            onPress={() => router.push('/legal/complaints-appeals')}
          />
        ) : null}
        {user && deleteAccountOn ? (
          <ListRow
            icon="trash-outline"
            title={t('settings.deleteAccount')}
            subtitle={t('settings.deleteAccountHint')}
            iconColor={colors.danger}
            iconBackground={colors.dangerSoft}
            showChevron
            onPress={() => router.push('/settings/delete-account')}
          />
        ) : null}
        {user ? (
          logoutOn ? (
            <ListRow
              icon="log-out-outline"
              title={t('settings.logout')}
              iconColor={colors.danger}
              iconBackground={colors.dangerSoft}
              onPress={() => void handleLogout()}
            />
          ) : null
        ) : (
          signInOn ? (
            <ListRow
              icon="log-in-outline"
              title={t('profile.signIn')}
              iconColor={colors.accent}
              iconBackground={colors.accentSoft}
              onPress={() => router.push('/login')}
            />
          ) : null
        )}
      </View>

      <View style={{ alignItems: 'center', marginTop: spacing.xxl, gap: 2 }}>
        <AppText variant="small" color={colors.muted} style={{ letterSpacing: 3, fontWeight: '600' }}>
          SIGO
        </AppText>
      </View>
      <View style={{ height: spacing.xl }} />
    </Screen>
  );
}

function SectionLabel({ icon, title }: { icon: IconName; title: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: spacing.xl,
        marginBottom: spacing.sm,
      }}
    >
      <Ionicons name={icon} size={14} color={colors.muted} />
      <AppText
        variant="small"
        color={colors.muted}
        style={{ letterSpacing: 1.1, fontWeight: '600', textTransform: 'uppercase' }}
      >
        {title}
      </AppText>
    </View>
  );
}

function ToggleRow({
  icon,
  title,
  hint,
  value,
  onChange,
  disabled = false,
  divider = false,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  value: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
  divider?: boolean;
}) {
  const { t } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.sm + 2,
        opacity: disabled ? 0.5 : 1,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: colors.border,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: radius.sm,
          backgroundColor: disabled ? colors.surfaceStrong : colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={17} color={disabled ? colors.muted : colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" style={{ fontWeight: '500' }}>
          {title}
        </AppText>
        {hint ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {disabled ? <Badge label={t('common.soon')} tone="neutral" /> : null}
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
        thumbColor={colors.background}
      />
    </View>
  );
}

function StatusRow({ label, result }: { label: string; result: CheckResult }) {
  const { t } = useI18n();
  const stateLabel =
    result.state === 'running'
      ? t('settings.statusChecking')
      : result.state === 'ok'
        ? t('settings.statusOk')
        : result.state === 'error'
          ? t('settings.statusFailed')
          : result.state === 'needLogin'
            ? t('settings.statusNeedLogin')
            : t('settings.statusIdle');

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: radius.full,
          backgroundColor: dotColor(result.state),
        }}
      />
      <AppText variant="body" style={{ flex: 1, fontWeight: '500' }}>
        {label}
      </AppText>
      <AppText
        variant="caption"
        color={result.state === 'error' ? colors.danger : colors.textSecondary}
      >
        {stateLabel}
        {result.detail ? ` · ${result.detail}` : ''}
      </AppText>
    </View>
  );
}
