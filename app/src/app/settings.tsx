import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  Children,
  useCallback,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { env } from '@/config/env';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { signOutLocal } from '@/features/auth/api';
import { accountDisplayEmail } from '@/features/identitySwitch/personalAccount';
import { checkLivekitStatus } from '@/features/livekit/api';
import { unregisterCurrentPushDevice } from '@/features/notifications/push';
import { fetchRichBadgeState, setRichBadgeHidden, type RichBadgeState } from '@/features/profile/api';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { ThemeModeStrip } from '@/features/theme/ThemeModeStrip';
import { LANGUAGES, useI18n } from '@/i18n';
import { openWhatsAppSupport } from '@/features/support/whatsapp';
import { openSupportLink, supportLinkDisplay } from '@/features/support/telegram';
import { openStoreListing } from '@/features/storeReview/prompt';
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

function statePalette(state: CheckState): { fg: string; bg: string } {
  switch (state) {
    case 'running':
    case 'needLogin':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'ok':
      return { fg: colors.success, bg: colors.successSoft };
    case 'error':
      return { fg: colors.danger, bg: colors.dangerSoft };
    default:
      return { fg: colors.muted, bg: colors.surfaceStrong };
  }
}

const settingsStyles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    overflow: 'hidden' as const,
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
  const publisherOn = useFeature('settings.publisher');
  const publisherScreenOn = useFeature('publisher.screen');
  // Tüm bildirim anahtarları Bildirim ayarları ekranında yaşar; burada yalnızca
  // o ekrana giriş satırı kalır.
  const notifPrefsOn = useFeature('settings.notification_preferences');
  const autoMsgOn = useFeature('settings.auto_message');
  const capsOn = useFeature('settings.caps');
  const appearanceOn = useFeature('settings.appearance');
  const callFxOn = useFeature('settings.call_effects');
  const sessionsOn = useFeature('settings.sessions');
  const infoRequestsOn = useFeature('settings.info_requests');
  const linkedAccountsOn = useFeature('settings.linked_accounts');
  const infoDetailsOn = useFeature('settings.info_details');
  const guideOn = useFeature('settings.guide');
  const commissionCardsOn = useFeature('settings.commission_cards');
  const helpOn = useFeature('settings.help');
  const rateStoreOn = useFeature('settings.rate_store');
  const shareAppOn = useFeature('settings.share_app');
  const logoutOn = useFeature('settings.logout');
  const whatsappOn = useFeature('support.whatsapp');
  const telegramOn = useFeature('support.telegram');
  const blockedOn = useFeature('settings.blocked');
  const reportsOn = useFeature('settings.reports');
  const hiddenOn = useFeature('settings.hidden');
  const friendsOn = useFeature('settings.friends');
  const richBadgeOn = useFeature('settings.rich_badge');
  const legalOn = useFeature('settings.legal');
  const complaintsOn = useFeature('settings.complaints');
  const deleteAccountOn = useFeature('settings.delete_account');
  const signInOn = useFeature('settings.sign_in');
  const adminChecksOn = useFeature('settings.admin_checks');
  const { telegramUrl, whatsappNumber, whatsappDisplay } = useSupportChannels();
  const router = useRouter();
  const { user, session, isAdmin: isListedAdmin } = useAuth();
  const displayEmail = accountDisplayEmail(user);
  // Bağlantı durumu yalnızca yöneticilere gösterilir; listede olmayan ama
  // sunucuda yetkili hesaplar da görebilsin diye admin_me ile doğrulanır.
  const adminCheck = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), [])
  );
  const isAdmin = isListedAdmin || adminCheck.data !== null;
  const [checks, setChecks] = useState(INITIAL_CHECKS);
  const [richBadge, setRichBadgeState] = useState<RichBadgeState | null>(null);
  const [richError, setRichError] = useState<string | null>(null);
  const [richSaving, setRichSaving] = useState(false);
  const running = Object.values(checks).some((check) => check.state === 'running');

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
          colors={[colors.accent, colors.lobbyBackgroundAlt]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: radius.xl,
            padding: spacing.lg,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.14)',
          }}
        >
          {/* Yumuşak ışık lekeleri: düz gradyana derinlik katar. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 190,
              height: 190,
              borderRadius: 95,
              backgroundColor: colors.lobbyGlowAlt,
              opacity: 0.22,
              top: -80,
              right: -60,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: colors.lobbyGlowWarm,
              opacity: 0.18,
              bottom: -70,
              left: -40,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                padding: 2,
                borderRadius: radius.full,
                borderWidth: 2,
                borderColor: 'rgba(255,255,255,0.6)',
                backgroundColor: 'rgba(255,255,255,0.14)',
              }}
            >
              <Avatar name={displayEmail?.split('@')[0] ?? t('common.user')} size={56} userId={user.id} />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <AppText variant="heading" color={colors.lobbyText} numberOfLines={1}>
                {displayEmail ?? t('linkedAccounts.noEmail')}
              </AppText>
              {displayEmail ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    alignSelf: 'flex-start',
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    borderRadius: radius.full,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 3,
                  }}
                >
                  <Ionicons
                    name={user.email_confirmed_at ? 'checkmark-circle' : 'alert-circle'}
                    size={12}
                    color={user.email_confirmed_at ? '#86EFAC' : '#FCD34D'}
                  />
                  <AppText variant="small" color={colors.lobbyText}>
                    {user.email_confirmed_at ? t('profile.emailConfirmed') : t('profile.emailUnconfirmed')}
                  </AppText>
                </View>
              ) : null}
            </View>
            {editOn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profile.edit')}
                hitSlop={8}
                onPress={() => router.push('/profile/edit')}
                style={({ pressed }) => [
                  {
                    width: 40,
                    height: 40,
                    borderRadius: radius.full,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.32)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons name="create-outline" size={19} color={colors.lobbyText} />
              </Pressable>
            ) : null}
          </View>
        </LinearGradient>
      ) : (
        <LinearGradient
          colors={[colors.accentSoft, colors.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.xl,
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="person-add" size={26} color={colors.onPrimary} />
          </View>
          <AppText variant="heading">{t('profile.loggedOutTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('profile.loggedOutBody')}
          </AppText>
          <Button
            label={t('profile.signIn')}
            pill
            onPress={() => router.push('/login')}
            style={{ alignSelf: 'stretch', marginTop: spacing.xs }}
          />
        </LinearGradient>
      )}

      {appearanceOn ? (
        <>
          <SectionLabel
            icon="color-palette-outline"
            title={t('settings.appearance')}
            onPress={() => router.push('/settings/appearance')}
          />
          <ThemeModeStrip />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: spacing.sm,
              paddingHorizontal: 4,
            }}
          >
            <Ionicons name="information-circle-outline" size={14} color={colors.muted} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('settings.appearanceHint')}
            </AppText>
          </View>
        </>
      ) : null}

      {callFxOn ? (
        <>
          <SectionLabel icon="sparkles-outline" title={t('settings.callEffects')} />
          <RowGroup>
            <SettingsRow
              icon="sparkles"
              title={t('settings.callEffects')}
              subtitle={t('settings.callEffectsHint')}
              showChevron
              onPress={() => router.push('/settings/call-effects')}
            />
          </RowGroup>
        </>
      ) : null}

      <SectionLabel icon="language-outline" title={t('localization.title')} />
      <RowGroup>
        {langOn ? (
          <SettingsRow
            icon="language"
            title={currentLanguage?.nativeName ?? t('settings.language')}
            subtitle={t('settings.language')}
            right={<Badge label={t('localization.current')} tone="accent" />}
            showChevron
            onPress={() => router.push('/settings/language')}
          />
        ) : null}
        {locOn ? (
          <SettingsRow
            icon="map-outline"
            title={t('localization.title')}
            subtitle={t('localization.subtitle')}
            showChevron
            onPress={() => router.push('/settings/localization')}
          />
        ) : null}
        {/* Yayıncılık başvurusu dil/bölge kartının altında: kazanç değil,
            platformda çalışma başvurusu olduğu için ayrı bir bölüm açılmaz. */}
        {publisherOn && publisherScreenOn ? (
          <SettingsRow
            icon="megaphone-outline"
            title={t('publisher.settingsEntry')}
            subtitle={t('publisher.settingsEntryHint')}
            iconColor={colors.warning}
            iconBackground={colors.warningSoft}
            showChevron
            onPress={() => router.push('/publisher')}
          />
        ) : null}
      </RowGroup>

      {user && notifPrefsOn ? (
        <>
          <SectionLabel icon="notifications-outline" title={t('wealth.push.section')} />
          <RowGroup>
            <SettingsRow
              icon="notifications-outline"
              title={t('notifications.settingsTitle')}
              subtitle={t('notifications.settingsSubtitle')}
              showChevron
              onPress={() => router.push('/notification-settings')}
            />
          </RowGroup>
        </>
      ) : null}

      {user && (autoMsgOn || capsOn) ? (
        <>
          <SectionLabel icon="chatbubbles-outline" title={t('settings.messaging')} />
          <RowGroup>
            {capsOn ? (
              <SettingsRow
                icon="happy-outline"
                title={t('settings.caps')}
                subtitle={t('settings.capsHint')}
                showChevron
                onPress={() => router.push('/settings/stickers')}
              />
            ) : null}
            {autoMsgOn ? (
              <SettingsRow
                icon="chatbubble-ellipses-outline"
                title={t('settings.autoMessage')}
                subtitle={t('settings.autoMessageHint')}
                showChevron
                onPress={() => router.push('/settings/auto-message')}
              />
            ) : null}
          </RowGroup>
        </>
      ) : null}

      {blockedOn || reportsOn || hiddenOn || friendsOn || (richBadgeOn && richBadge?.active) ? (
        <>
          <SectionLabel icon="shield-checkmark-outline" title={t('settings.privacy')} />
          <RowGroup>
            {blockedOn ? (
              <SettingsRow
                icon="ban-outline"
                title={t('settings.blocked')}
                iconColor={colors.success}
                iconBackground={colors.successSoft}
                showChevron
                onPress={() => router.push('/safety/blocked')}
              />
            ) : null}
            {reportsOn ? (
              <SettingsRow
                icon="flag-outline"
                title={t('settings.myReports')}
                iconColor={colors.warning}
                iconBackground={colors.warningSoft}
                showChevron
                onPress={() => router.push('/safety/reports')}
              />
            ) : null}
            {user && hiddenOn ? (
              <SettingsRow
                icon="eye-off-outline"
                title={t('settings.hidden')}
                subtitle={t('settings.hiddenHint')}
                showChevron
                onPress={() => router.push('/settings/hidden')}
              />
            ) : null}
            {friendsOn ? (
              <SettingsRow
                icon="people-outline"
                title={t('friends.title')}
                showChevron
                onPress={() => router.push({ pathname: '/friends', params: { tab: 'friends' } })}
              />
            ) : null}
            {richBadgeOn && richBadge?.active ? (
              <SettingsToggleRow
                icon="cash-outline"
                title={t('rich.toggleLabel')}
                hint={t('rich.toggleHint')}
                value={!richBadge.hidden}
                onChange={(value) => void toggleRichBadge(value)}
                iconColor={colors.coin}
                iconBackground={colors.coinSoft}
              />
            ) : null}
          </RowGroup>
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
          <RowGroup dividerInset={58}>
            <StatusRow label="Supabase" result={checks.supabase} />
            <StatusRow label="Cloudflare Media API" result={checks.mediaApi} />
            <StatusRow label="LiveKit" result={checks.livekit} />
          </RowGroup>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ marginTop: spacing.sm, paddingHorizontal: 4 }}
          >
            {t('settings.hint')}
          </AppText>
          {adminChecksOn ? (
            <Button
              label={running ? t('settings.testing') : t('settings.testConnections')}
              onPress={runChecks}
              loading={running}
              variant="secondary"
              pill
              style={{ marginTop: spacing.md }}
            />
          ) : null}
        </>
      ) : null}

      <SectionLabel icon="person-circle-outline" title={t('settings.account')} />
      <RowGroup>
        <SettingsRow
          icon="mail-outline"
          title={displayEmail ?? t('linkedAccounts.noEmail')}
          subtitle={
            displayEmail
              ? user?.email_confirmed_at
                ? t('profile.emailConfirmed')
                : t('profile.emailUnconfirmed')
              : t('linkedAccounts.noEmailHint')
          }
        />
        {user && linkedAccountsOn ? (
          <SettingsRow
            icon="at-outline"
            title={t('settings.linkedAccounts')}
            subtitle={t('settings.linkedAccountsHint')}
            showChevron
            onPress={() => router.push('/settings/linked-accounts')}
          />
        ) : null}
        {sessionsOn ? (
          <SettingsRow
            icon="phone-portrait-outline"
            title={t('settings.sessions')}
            subtitle={t('settings.sessionsHint')}
            showChevron
            onPress={() => router.push('/settings/sessions')}
          />
        ) : null}
        {infoRequestsOn ? (
          <SettingsRow
            icon="document-text-outline"
            title={t('infoRequests.title')}
            subtitle={t('infoRequests.trackHint')}
            showChevron
            onPress={() => router.push('/info-requests')}
          />
        ) : null}
        {infoRequestsOn && infoDetailsOn ? (
          <SettingsRow
            icon="bookmark-outline"
            title={t('infoRequests.myInfo.title')}
            subtitle={t('infoRequests.myInfo.hint')}
            showChevron
            onPress={() => router.push('/settings/info-details')}
          />
        ) : null}
        {guideOn ? (
          <SettingsRow
            icon="book-outline"
            title={t('settings.guide')}
            subtitle={t('settings.guideHint')}
            iconColor={colors.accent}
            iconBackground={colors.accentSoft}
            showChevron
            onPress={() => router.push('/guide')}
          />
        ) : null}
        {commissionCardsOn ? (
          <SettingsRow
            icon="albums-outline"
            title={t('settings.commissionCards')}
            subtitle={t('settings.commissionCardsHint')}
            iconColor={colors.coin}
            iconBackground={colors.coinSoft}
            showChevron
            onPress={() => router.push('/guide/cards')}
          />
        ) : null}
        {helpOn ? (
          <SettingsRow
            icon="help-circle-outline"
            title={t('settings.help')}
            subtitle={t('settings.helpHint')}
            showChevron
            onPress={() => router.push('/help')}
          />
        ) : null}
        {shareAppOn ? (
          <SettingsRow
            icon="share-social-outline"
            title={t('settings.shareApp')}
            subtitle={t('settings.shareAppHint')}
            iconColor={colors.accent}
            iconBackground={colors.accentSoft}
            showChevron
            onPress={() => router.push('/settings/share-app')}
          />
        ) : null}
        {/* Mağaza kısayolu: native dialog bütçesini harcamadan, kullanıcı
            kendisi isterse mağaza sayfasını açar. Ödül/puan dayatması yoktur. */}
        {rateStoreOn ? (
          <SettingsRow
            icon="star-outline"
            title={t('settings.rateStore')}
            subtitle={t('settings.rateStoreHint')}
            iconColor={colors.coin}
            iconBackground={colors.coinSoft}
            showChevron
            onPress={() => void openStoreListing('settings')}
          />
        ) : null}
        {whatsappOn ? (
          <SettingsRow
            icon="logo-whatsapp"
            title={t('support.whatsappTitle')}
            subtitle={whatsappDisplay}
            iconColor="#128C7E"
            iconBackground="rgba(18,140,126,0.14)"
            showChevron
            onPress={() => openWhatsAppSupport(t('support.whatsappPrefill'), whatsappNumber)}
          />
        ) : null}
        {telegramOn ? (
          <SettingsRow
            icon="paper-plane"
            title={t('support.telegramTitle')}
            subtitle={supportLinkDisplay(telegramUrl)}
            iconColor="#1D8FD0"
            iconBackground="rgba(29,143,208,0.14)"
            showChevron
            onPress={() => openSupportLink(telegramUrl)}
          />
        ) : null}
        {legalOn ? (
          <SettingsRow
            icon="shield-checkmark-outline"
            title={t('legal.allPoliciesTitle')}
            subtitle={t('legal.allPoliciesIntro')}
            iconColor={colors.success}
            iconBackground={colors.successSoft}
            showChevron
            onPress={() => router.push('/legal')}
          />
        ) : null}
        {complaintsOn ? (
          <SettingsRow
            icon="document-text-outline"
            title={t('legal.complaintsAppealsTitle')}
            subtitle={t('legal.complaintsAppealsSummary')}
            iconColor={colors.warning}
            iconBackground={colors.warningSoft}
            showChevron
            onPress={() => router.push('/legal/complaints-appeals')}
          />
        ) : null}
        {user && deleteAccountOn ? (
          <SettingsRow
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
            <SettingsRow
              icon="log-out-outline"
              title={t('settings.logout')}
              iconColor={colors.danger}
              iconBackground={colors.dangerSoft}
              onPress={() => void handleLogout()}
            />
          ) : null
        ) : signInOn ? (
          <SettingsRow
            icon="log-in-outline"
            title={t('profile.signIn')}
            onPress={() => router.push('/login')}
          />
        ) : null}
      </RowGroup>

      <View style={{ alignItems: 'center', marginTop: spacing.xxl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 24, height: 2, borderRadius: 1, backgroundColor: colors.border }} />
          <AppText
            variant="small"
            color={colors.muted}
            style={{ letterSpacing: 4, fontWeight: '700' }}
          >
            SIGO
          </AppText>
          <View style={{ width: 24, height: 2, borderRadius: 1, backgroundColor: colors.border }} />
        </View>
      </View>
      <View style={{ height: spacing.xl }} />
    </Screen>
  );
}

function SectionLabel({
  icon,
  title,
  onPress,
}: {
  icon: IconName;
  title: string;
  onPress?: () => void;
}) {
  const { isRTL } = useI18n();
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginTop: spacing.xl,
        marginBottom: spacing.sm,
        paddingHorizontal: 2,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 8,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={13} color={colors.accent} />
      </View>
      <AppText
        variant="caption"
        color={colors.text}
        style={{ flex: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 }}
      >
        {title}
      </AppText>
      {onPress ? (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.muted} />
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
    >
      {content}
    </Pressable>
  );
}

/**
 * Kart içindeki satırları otomatik ayırır: koşullu satırlar (null) atlanır,
 * görünür satırların arasına metin hizasından başlayan ince çizgi koyar.
 */
function RowGroup({
  children,
  dividerInset = 66,
}: {
  children: ReactNode;
  dividerInset?: number;
}) {
  const items = Children.toArray(children);
  return (
    <View style={settingsStyles.card}>
      {items.map((child, index) => (
        <View key={index}>
          {index > 0 ? (
            <View
              style={{
                height: 1,
                backgroundColor: colors.border,
                marginStart: dividerInset,
              }}
            />
          ) : null}
          {child}
        </View>
      ))}
    </View>
  );
}

function SettingsRow({
  icon,
  title,
  subtitle,
  iconColor = colors.accent,
  iconBackground = colors.accentSoft,
  right,
  showChevron = false,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  iconColor?: string;
  iconBackground?: string;
  right?: ReactNode;
  showChevron?: boolean;
  onPress?: () => void;
}) {
  const { isRTL } = useI18n();
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md + 2,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 13,
          backgroundColor: iconBackground,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={19} color={iconColor} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" style={{ fontWeight: '600' }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {showChevron ? (
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: colors.surfaceStrong,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={14}
            color={colors.textSecondary}
          />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
    >
      {content}
    </Pressable>
  );
}

function SettingsToggleRow({
  icon,
  title,
  hint,
  value,
  onChange,
  iconColor = colors.accent,
  iconBackground = colors.accentSoft,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  iconColor?: string;
  iconBackground?: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md + 2,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 13,
          backgroundColor: iconBackground,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={19} color={iconColor} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" style={{ fontWeight: '600' }}>
          {title}
        </AppText>
        {hint ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
        thumbColor={colors.background}
        ios_backgroundColor={colors.surfaceStrong}
      />
    </View>
  );
}

function StatusRow({ label, result }: { label: string; result: CheckResult }) {
  const { t } = useI18n();
  const palette = statePalette(result.state);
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
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.sm + 4,
      }}
    >
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: palette.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: palette.fg }} />
      </View>
      <AppText variant="body" style={{ flex: 1, fontWeight: '600' }}>
        {label}
      </AppText>
      <View
        style={{
          backgroundColor: palette.bg,
          borderRadius: radius.full,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: 3,
        }}
      >
        <AppText variant="small" color={palette.fg} style={{ fontWeight: '700' }}>
          {stateLabel}
          {result.detail ? ` · ${result.detail}` : ''}
        </AppText>
      </View>
    </View>
  );
}
