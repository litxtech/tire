import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { formatLastSeen } from '@/features/discover/utils';
import {
  cancelFriendRequest,
  fetchFriendList,
  removeFriend,
  respondFriendRequest,
  subscribeFriendships,
} from '@/features/friends/api';
import type { FriendItem, FriendTab } from '@/features/friends/types';
import { fetchProfileViewers } from '@/features/profile/api';
import type { ProfileViewer } from '@/features/profile/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const TABS: { key: FriendTab; labelKey: TranslationKey }[] = [
  { key: 'viewers', labelKey: 'friends.tabViewers' },
  { key: 'incoming', labelKey: 'friends.tabIncoming' },
  { key: 'outgoing', labelKey: 'friends.tabOutgoing' },
  { key: 'friends', labelKey: 'friends.tabFriends' },
];

export default function FriendsScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const paramTab = TABS.some((item) => item.key === params.tab)
    ? (params.tab as FriendTab)
    : null;
  const [tab, setTab] = useState<FriendTab>(paramTab ?? 'viewers');
  const [items, setItems] = useState<FriendItem[]>([]);
  const [viewers, setViewers] = useState<ProfileViewer[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async (kind: FriendTab) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      if (kind === 'viewers') {
        const list = await fetchProfileViewers();
        if (requestRef.current !== requestId) return;
        setViewers(list);
      } else {
        const list = await fetchFriendList(kind);
        if (requestRef.current !== requestId) return;
        setItems(list);
      }
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      setError(caught instanceof DataError ? caught.messageKey : 'friends.errors.load');
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(tab);
    }, [tab, load])
  );

  useEffect(() => {
    if (tab === 'viewers') return;
    const unsubscribe = subscribeFriendships(() => {
      void load(tab);
    });
    return unsubscribe;
  }, [tab, load]);

  async function run(id: string, action: () => Promise<void>, success?: TranslationKey) {
    setBusyId(id);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
      await load(tab);
    } catch (caught) {
      Alert.alert(
        t('friends.title'),
        t(caught instanceof DataError ? caught.messageKey : 'friends.errors.generic')
      );
    } finally {
      setBusyId(null);
    }
  }

  function confirmRemove(item: FriendItem) {
    Alert.alert(t('friends.removeTitle'), t('friends.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('friends.remove'),
        style: 'destructive',
        onPress: () => void run(item.requestId, () => removeFriend(item.userId), 'friends.removed'),
      },
    ]);
  }

  function openUser(userId: string, username: string) {
    router.push({ pathname: '/u/[username]', params: { username, id: userId } });
  }

  const emptyKey: TranslationKey =
    tab === 'viewers'
      ? 'friends.emptyViewers'
      : tab === 'incoming'
        ? 'friends.emptyIncoming'
        : tab === 'outgoing'
          ? 'friends.emptyOutgoing'
          : 'friends.emptyFriends';

  const isEmpty = tab === 'viewers' ? viewers.length === 0 : items.length === 0;

  const rowStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  } as const;

  const pillStyle = {
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  } as const;

  const iconButtonStyle = {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  } as const;

  return (
    <Screen scroll>
      <BackHeader title={t('friends.title')} />
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.xs, paddingRight: spacing.sm }}
        style={{ marginTop: spacing.sm, flexGrow: 0, flexShrink: 0 }}
      >
        {TABS.map((entry) => {
          const active = tab === entry.key;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(entry.key)}
              style={{
                height: 36,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? colors.text : colors.surface,
              }}
            >
              <AppText variant="caption" color={active ? colors.background : colors.muted} numberOfLines={1}>
                {t(entry.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : isEmpty ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={tab === 'viewers' ? 'eye-outline' : 'people-outline'}
              size={26}
              color={colors.muted}
            />
          </View>
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {t(emptyKey)}
          </AppText>
        </View>
      ) : tab === 'viewers' ? (
        <View style={{ marginTop: spacing.sm, paddingBottom: spacing.xxl }}>
          {viewers.map((viewer) => {
            const viewedAt = formatLastSeen(viewer.viewedAt, locale);
            return (
              <Pressable
                key={viewer.userId}
                accessibilityRole="button"
                onPress={() => openUser(viewer.userId, viewer.username)}
                style={({ pressed }) => [rowStyle, pressed && { opacity: 0.8 }]}
              >
                <Avatar uri={viewer.avatarUrl} name={viewer.username} size={46} userId={viewer.userId} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
                    @{viewer.username}
                  </AppText>
                  {viewedAt ? (
                    <AppText variant="small" color={colors.muted} numberOfLines={1}>
                      {t('friends.viewedAt', { time: viewedAt })}
                    </AppText>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={{ marginTop: spacing.sm, paddingBottom: spacing.xxl }}>
          {items.map((item) => (
            <View key={item.requestId} style={rowStyle}>
              <Pressable
                accessibilityRole="button"
                onPress={() => openUser(item.userId, item.username)}
              >
                <Avatar uri={item.avatarUrl} name={item.username} size={46} userId={item.userId} />
              </Pressable>
              <Pressable style={{ flex: 1 }} onPress={() => openUser(item.userId, item.username)}>
                <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
                  @{item.username}
                </AppText>
              </Pressable>

              {tab === 'incoming' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busyId === item.requestId }}
                    onPress={() =>
                      void run(item.requestId, async () => {
                        await respondFriendRequest(item.requestId, true);
                      }, 'friends.accepted')
                    }
                    style={({ pressed }) => [
                      pillStyle,
                      { backgroundColor: colors.primary },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    {busyId === item.requestId ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '600' }}>
                        {t('friends.accept')}
                      </AppText>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === item.requestId}
                    onPress={() =>
                      void run(item.requestId, async () => {
                        await respondFriendRequest(item.requestId, false);
                      }, 'friends.declined')
                    }
                    style={({ pressed }) => [
                      iconButtonStyle,
                      { backgroundColor: colors.surface },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Ionicons name="close" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ) : tab === 'outgoing' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busyId === item.requestId }}
                  onPress={() =>
                    void run(item.requestId, () => cancelFriendRequest(item.userId), 'friends.requestCancelled')
                  }
                  style={({ pressed }) => [
                    pillStyle,
                    { backgroundColor: colors.surface },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  {busyId === item.requestId ? (
                    <ActivityIndicator size="small" color={colors.muted} />
                  ) : (
                    <AppText variant="small" color={colors.text}>
                      {t('friends.cancelRequest')}
                    </AppText>
                  )}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={busyId === item.requestId}
                  onPress={() => confirmRemove(item)}
                  style={({ pressed }) => [
                    iconButtonStyle,
                    { backgroundColor: colors.surface },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  {busyId === item.requestId ? (
                    <ActivityIndicator size="small" color={colors.muted} />
                  ) : (
                    <Ionicons name="person-remove-outline" size={18} color={colors.danger} />
                  )}
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
