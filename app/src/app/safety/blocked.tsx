import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { listBlockedUsers, unblockUser } from '@/features/safety/api';
import type { BlockedUser } from '@/features/profile/types';
import { displayName, formatDate } from '@/features/profile/utils';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { useRouter } from 'expo-router';

export default function BlockedUsersScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();

  const [items, setItems] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await listBlockedUsers());
    } catch {
      setError('errors.loadFailed');
      setItems([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        router.replace('/login');
        return;
      }
      load();
    }, [user, load, router])
  );

  async function handleUnblock(blockedId: string) {
    setBusyId(blockedId);
    setNotice(null);
    try {
      await unblockUser(blockedId);
      setItems((prev) => prev?.filter((item) => item.blockedId !== blockedId) ?? null);
      setNotice('safety.unblockSuccess');
    } catch {
      setError('errors.unknown');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen scroll>
      <BackHeader title={t('safety.blockedTitle')} />

      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {!items ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : items.length === 0 ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="body" color={colors.muted}>
            {t('safety.blockedEmpty')}
          </AppText>
        </View>
      ) : (
        items.map((item) => {
          const name = item.profile ? displayName(item.profile) : item.blockedId.slice(0, 8);
          return (
            <View
              key={item.blockedId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.md,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
            >
              <Avatar uri={item.profile?.avatarUrl} name={name} size={44} userId={item.profile?.id} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" style={{ fontWeight: '500' }}>
                  {name}
                </AppText>
                {item.profile ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    @{item.profile.username}
                  </AppText>
                ) : null}
                <AppText variant="small" color={colors.muted}>
                  {formatDate(item.createdAt, locale)}
                </AppText>
              </View>
              <Button
                label={t('safety.unblock')}
                variant="secondary"
                onPress={() => handleUnblock(item.blockedId)}
                loading={busyId === item.blockedId}
                style={{ height: 36, paddingHorizontal: spacing.md }}
              />
            </View>
          );
        })
      )}
    </Screen>
  );
}
