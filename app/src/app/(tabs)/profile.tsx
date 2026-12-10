import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { signOutLocal } from '@/features/auth/api';
import { CountryField } from '@/features/countries/CountryField';
import { fetchMyProfile } from '@/features/profile/api';
import type { MyProfile } from '@/features/profile/types';
import { displayName, formatDate, profileCompletion } from '@/features/profile/utils';
import { useI18n } from '@/i18n';

export default function ProfileScreen() {
  const { t, locale, isRTL } = useI18n();
  const router = useRouter();
  const { user, loading, isAdmin } = useAuth();

  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        setProfile(null);
        return;
      }
      let active = true;
      setProfileLoading(true);
      fetchMyProfile()
        .then((data) => active && setProfile(data))
        .catch(() => active && setProfile(null))
        .finally(() => active && setProfileLoading(false));
      return () => {
        active = false;
      };
    }, [user])
  );

  async function handleLogout() {
    await signOutLocal();
    router.replace('/(tabs)/profile');
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen scroll>
        <PageHeader title={t('profile.title')} />
        <Card style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="person-add" size={26} color={colors.accent} />
          </View>
          <AppText variant="heading">{t('profile.loggedOutTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('profile.loggedOutBody')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button label={t('profile.signIn')} onPress={() => router.push('/login')} />
            <Button
              label={t('profile.createAccount')}
              variant="secondary"
              onPress={() => router.push('/register')}
            />
          </View>
        </Card>

        <View style={{ marginTop: spacing.xl }}>
          <ListRow
            icon="settings-outline"
            title={t('settings.title')}
            subtitle={t('settings.language')}
            showChevron
            onPress={() => router.push('/settings')}
          />
          <ListRow icon="help-circle-outline" title={t('profile.help')} right={<Badge label={t('common.soon')} />} />
        </View>
      </Screen>
    );
  }

  const completion = profile ? profileCompletion(profile) : 0;
  const emailVerified = Boolean(user.email_confirmed_at);

  return (
    <Screen scroll>
      <PageHeader
        title={t('profile.title')}
        right={
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/settings')}>
            <Ionicons name="settings-outline" size={22} color={colors.text} />
          </Pressable>
        }
      />

      {profileLoading && !profile ? (
        <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <ActivityIndicator color={colors.accent} />
        </Card>
      ) : (
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar
              uri={profile?.avatarUrl}
              name={profile ? displayName(profile) : user.email}
              size={64}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" numberOfLines={1}>
                {profile ? displayName(profile) : (user.email ?? t('common.user'))}
              </AppText>
              {profile ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  @{profile.username}
                </AppText>
              ) : null}
              {profile?.countryCode ? <CountryField code={profile.countryCode} /> : null}
            </View>
            <Badge
              label={`${completion}%`}
              tone={completion === 100 ? 'success' : 'accent'}
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Badge
              label={emailVerified ? t('profile.emailConfirmed') : t('profile.emailUnconfirmed')}
              tone={emailVerified ? 'success' : 'danger'}
            />
            {profile ? (
              <Badge
                label={t(`account.${profile.status}`)}
                tone={profile.status === 'active' ? 'success' : profile.status === 'restricted' ? 'warning' : 'danger'}
              />
            ) : null}
            {profile ? (
              <Badge
                label={t(`verification.${profile.verificationStatus}`)}
                tone={profile.verificationStatus === 'verified' ? 'success' : 'neutral'}
              />
            ) : null}
          </View>

          {!emailVerified ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="caption" color={colors.danger}>
                {t('auth.login.unconfirmed')}
              </AppText>
              <TextButton
                label={t('auth.verify.check')}
                onPress={() =>
                  router.push({ pathname: '/verify-email', params: { email: user.email ?? '' } })
                }
              />
            </View>
          ) : null}

          {profile ? (
            <AppText variant="caption" color={colors.muted}>
              {t('profile.memberSince', { date: formatDate(profile.createdAt, locale) })}
            </AppText>
          ) : null}

          <Button label={t('profile.edit')} onPress={() => router.push('/profile/edit')} variant="secondary" />
        </Card>
      )}

      {isAdmin ? (
        <Card onPress={() => router.push('/admin')} style={{ marginTop: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: radius.sm,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="shield-checkmark" size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '500' }}>
                {t('profile.adminPanel')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('profile.adminSubtitle')}
              </AppText>
            </View>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <ListRow
          icon="ban-outline"
          title={t('settings.blocked')}
          showChevron
          onPress={() => router.push('/safety/blocked')}
        />
        <ListRow
          icon="flag-outline"
          title={t('settings.myReports')}
          showChevron
          onPress={() => router.push('/safety/reports')}
        />
        <ListRow
          icon="settings-outline"
          title={t('settings.title')}
          subtitle={t('settings.language')}
          showChevron
          onPress={() => router.push('/settings')}
        />
        <ListRow icon="help-circle-outline" title={t('profile.help')} right={<Badge label={t('common.soon')} />} />
        <ListRow
          icon="log-out-outline"
          title={t('settings.logout')}
          iconColor={colors.danger}
          onPress={handleLogout}
        />
      </View>
    </Screen>
  );
}
