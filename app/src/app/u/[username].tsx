import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { CountryField } from '@/features/countries/CountryField';
import { fetchProfilePresence } from '@/features/discover/api';
import type { ProfilePresence } from '@/features/discover/types';
import { formatLastSeen } from '@/features/discover/utils';
import { fetchPublicProfile } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import { displayName, formatDate } from '@/features/profile/utils';
import { startDirectConversation } from '@/features/messages/api';
import { blockUser, isBlocked, unblockUser } from '@/features/safety/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function PublicProfileScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const { startCall } = useCall();
  const { username } = useLocalSearchParams<{ username: string }>();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [presence, setPresence] = useState<ProfilePresence | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(null);
      setPresence(null);
      setBlocked(false);
      fetchPublicProfile(username ?? '')
        .then(async (data) => {
          if (!active) return;
          setProfile(data);
          if (data) {
            fetchProfilePresence(data.id)
              .then((next) => active && setPresence(next))
              .catch(() => active && setPresence(null));
            if (user) {
              try {
                const isBlockedNow = await isBlocked(data.id);
                if (active) setBlocked(isBlockedNow);
              } catch {
                // engel durumu okunamazsa eylemler yine de sunucuda doğrulanır
              }
            }
          }
        })
        .catch(() => active && setError('errors.loadFailed'))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [username, user])
  );

  const isSelf = Boolean(user && profile && user.id === profile.id);
  const lastSeenLabel =
    presence && !presence.isOnline && presence.lastSeenAt
      ? formatLastSeen(presence.lastSeenAt, locale)
      : null;

  function handleCall() {
    if (!profile) return;
    startCall(profile.id).catch((error) => {
      Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
    });
  }

  async function handleMessage() {
    if (!profile) return;
    if (!user) {
      router.push('/login');
      return;
    }
    setMessaging(true);
    try {
      const conversationId = await startDirectConversation(profile.id);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
    } finally {
      setMessaging(false);
    }
  }

  async function handleBlockToggle() {
    if (!profile) return;
    if (!user) {
      router.push('/login');
      return;
    }
    if (blocked) {
      setBusy(true);
      setNotice(null);
      try {
        await unblockUser(profile.id);
        setBlocked(false);
        setNotice('safety.unblockSuccess');
      } catch {
        setError('errors.unknown');
      } finally {
        setBusy(false);
      }
      return;
    }

    Alert.alert(t('safety.blockConfirmTitle'), t('safety.blockConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setNotice(null);
          try {
            await blockUser(profile.id);
            setBlocked(true);
            setNotice('safety.blockSuccess');
          } catch {
            setError('errors.unknown');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <Screen scroll>
      <BackHeader title={profile ? `@${profile.username}` : t('profile.title')} />

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="caption" color={colors.muted}>
            {t('public.loading')}
          </AppText>
        </View>
      ) : !profile ? (
        <Notice tone="error" message={t('public.notFound')} />
      ) : (
        <>
          {notice ? <Notice tone="success" message={t(notice)} /> : null}
          {error ? <Notice tone="error" message={t(error)} /> : null}
          {blocked ? (
            <View style={{ marginTop: spacing.sm }}>
              <Notice tone="info" message={t('public.blockedNotice')} />
            </View>
          ) : null}

          <Card style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
            <Avatar
              uri={profile.avatarUrl}
              name={displayName(profile)}
              size={96}
            />
            <AppText variant="title">{displayName(profile)}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              @{profile.username}
            </AppText>
            <CountryField code={profile.countryCode} />

            {presence ? (
              <View style={{ alignItems: 'center', gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: presence.isOnline ? colors.success : colors.muted,
                    }}
                  />
                  <AppText variant="caption" color={presence.isOnline ? colors.success : colors.muted}>
                    {presence.isOnline ? t('discover.online') : t('discover.offline')}
                  </AppText>
                </View>
                {lastSeenLabel ? (
                  <AppText variant="small" color={colors.muted}>
                    {t('discover.lastSeen', { time: lastSeenLabel })}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.coinSoft,
                borderRadius: radius.full,
                paddingHorizontal: spacing.md,
                paddingVertical: 4,
              }}
            >
              <Ionicons name="logo-bitcoin" size={14} color={colors.coin} />
              <AppText variant="caption" color={colors.coin}>
                {t('discover.pricePerMinute', { price: profile.pricePerMinute })}
              </AppText>
            </View>

            <AppText variant="caption" color={colors.muted}>
              {t('public.joined', { date: formatDate(profile.createdAt, locale) })}
            </AppText>
            {profile.bio ? (
              <View style={{ alignSelf: 'stretch', marginTop: spacing.md, gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('public.about')}
                </AppText>
                <AppText variant="body">{profile.bio}</AppText>
              </View>
            ) : null}
          </Card>

          {isSelf ? (
            <Button
              label={t('public.editProfile')}
              variant="secondary"
              onPress={() => router.push('/profile/edit')}
              style={{ marginTop: spacing.lg }}
            />
          ) : (
            <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
              {!blocked ? (
                <>
                  <Button
                    label={t('messages.startChat')}
                    variant="secondary"
                    loading={messaging}
                    onPress={() => void handleMessage()}
                  />
                  <Button label={t('discover.call')} onPress={handleCall} />
                </>
              ) : null}
              <Button
                label={blocked ? t('safety.unblock') : t('safety.block')}
                variant="secondary"
                loading={busy}
                onPress={handleBlockToggle}
              />
              <Button
                label={t('safety.report')}
                variant="danger"
                onPress={() => {
                  if (!user) {
                    router.push('/login');
                    return;
                  }
                  router.push({ pathname: '/report/[userId]', params: { userId: profile.id } });
                }}
              />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
