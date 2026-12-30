import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { PulseDot } from '@/components/ui/PulseDot';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { formatLastSeen } from '@/features/discover/utils';
import {
  cancelFriendRequest,
  fetchFriendList,
  removeFriend,
  respondFriendRequest,
  restrictContact,
  subscribeFriendships,
  unrestrictContact,
} from '@/features/friends/api';
import { RELATION_COLOR, RELATION_ICON } from '@/features/friends/relationMeta';
import { invalidateProfileRelations } from '@/features/friends/relationsCache';
import type { FriendItem, FriendTab } from '@/features/friends/types';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { fetchProfileViewers } from '@/features/profile/api';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import type { ProfileViewer } from '@/features/profile/types';
import { blockUser } from '@/features/safety/api';
import { StoryRing } from '@/features/stories/components/StoryRing';
import { openStory } from '@/features/stories/routes';
import { loadAuthorStories } from '@/features/stories/store';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const TABS: { key: FriendTab; labelKey: TranslationKey }[] = [
  { key: 'viewers', labelKey: 'friends.tabViewers' },
  { key: 'incoming', labelKey: 'friends.tabIncoming' },
  { key: 'outgoing', labelKey: 'friends.tabOutgoing' },
  { key: 'friends', labelKey: 'friends.tabFriends' },
];

/**
 * Sekme başına oturum içi önbellek: sayfa tekrar açıldığında liste anında
 * görünür, tazeleme simge gösterilmeden arka planda yapılır.
 */
interface FriendsTabCache {
  items: FriendItem[];
  viewers: ProfileViewer[];
  loadedAt: number;
}

const FRIENDS_REVALIDATE_MS = 20_000;
const friendsCache = new Map<string, FriendsTabCache>();

/** Kapanan sheet'in solma süresi kadar bekleyip Alert açar (iOS'ta aynı karede açılan Alert yutulabiliyor). */
const SHEET_ALERT_DELAY_MS = 260;

/** Arkadaş satırındaki avatar kutusu; story halkası da bu kutuya oturur. */
const ROW_AVATAR_BOX = 54;
const ROW_AVATAR_SIZE = 46;
const ROW_STORY_RING = 54;

function friendsCacheKey(userId: string | null, kind: FriendTab): string {
  return `${userId ?? 'anon'}:${kind}`;
}

function normalizeText(value: string, locale: string): string {
  return value.toLocaleLowerCase(locale).trim();
}

/** Ad, soyad ya da kullanıcı adında arama. */
function friendMatches(item: FriendItem, needle: string, locale: string): boolean {
  if (!needle) return true;
  return [item.username, item.firstName, item.lastName]
    .filter((part): part is string => Boolean(part))
    .some((part) => part.toLocaleLowerCase(locale).includes(needle));
}

export default function FriendsScreen() {
  return (
    <FeatureGuard feature="friends.screen">
      <FriendsScreenInner />
    </FeatureGuard>
  );
}

function FriendsScreenInner() {
  const { t, locale, isRTL } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const viewersTabOn = useFeature('friends.tab_viewers');
  const incomingTabOn = useFeature('friends.tab_incoming');
  const outgoingTabOn = useFeature('friends.tab_outgoing');
  const friendsTabOn = useFeature('friends.tab_friends');
  const storiesOn = useFeature('stories.enabled');
  const params = useLocalSearchParams<{ tab?: string }>();
  const isFriendTabOn = (kind: FriendTab) =>
    kind === 'viewers'
      ? viewersTabOn
      : kind === 'incoming'
        ? incomingTabOn
        : kind === 'outgoing'
          ? outgoingTabOn
          : friendsTabOn;
  const firstFriendTab =
    TABS.find((item) => isFriendTabOn(item.key))?.key ?? TABS[0].key;
  const paramTab = TABS.some((item) => item.key === params.tab && isFriendTabOn(item.key))
    ? (params.tab as FriendTab)
    : null;
  const initialTab = paramTab ?? firstFriendTab;
  const initialSnap = user ? friendsCache.get(friendsCacheKey(user.id, initialTab)) ?? null : null;
  const [tabState, setTab] = useState<FriendTab>(initialTab);
  // Seçili sekmenin özellik anahtarı kapatılmışsa ilk açık sekmeye düşülür; bu
  // türetme effect'siz yapılır ki kapanan sekme bir kare bile görünmesin.
  const tab: FriendTab = isFriendTabOn(tabState) ? tabState : firstFriendTab;
  const [items, setItems] = useState<FriendItem[]>(initialTab === 'viewers' ? [] : initialSnap?.items ?? []);
  const [viewers, setViewers] = useState<ProfileViewer[]>(
    initialTab === 'viewers' ? initialSnap?.viewers ?? [] : []
  );
  const [loading, setLoading] = useState(!initialSnap);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [query, setQuery] = useState('');
  /** Üç nokta menüsü açık olan arkadaş. */
  const [menuItem, setMenuItem] = useState<FriendItem | null>(null);
  const requestRef = useRef(0);
  /** Story izlendikten sonra dönüşte halka "okundu"ya dönsün diye zorla tazelenir. */
  const storiesOpenedRef = useRef(false);

  const applySnapshot = useCallback((kind: FriendTab, snapshot: FriendsTabCache) => {
    if (kind === 'viewers') setViewers(snapshot.viewers);
    else setItems(snapshot.items);
  }, []);

  const load = useCallback(
    async (kind: FriendTab, options?: { silent?: boolean; force?: boolean }) => {
      const requestId = ++requestRef.current;
      const key = friendsCacheKey(user?.id ?? null, kind);
      const cachedNow = friendsCache.get(key) ?? null;
      if (cachedNow) {
        applySnapshot(kind, cachedNow);
        setLoading(false);
      } else if (!options?.silent) setLoading(true);
      setError(null);
      if (
        cachedNow &&
        !options?.force &&
        Date.now() - cachedNow.loadedAt < FRIENDS_REVALIDATE_MS
      ) {
        setLoading(false);
        return;
      }
      try {
        if (kind === 'viewers') {
          const list = await fetchProfileViewers();
          if (requestRef.current !== requestId) return;
          setViewers(list);
          friendsCache.set(key, { items: [], viewers: list, loadedAt: Date.now() });
        } else {
          const list = await fetchFriendList(kind);
          if (requestRef.current !== requestId) return;
          setItems(list);
          friendsCache.set(key, { items: list, viewers: [], loadedAt: Date.now() });
        }
      } catch (caught) {
        if (requestRef.current !== requestId) return;
        setError(caught instanceof DataError ? caught.messageKey : 'friends.errors.load');
      } finally {
        if (requestRef.current === requestId) setLoading(false);
      }
    },
    [applySnapshot, user?.id]
  );

  useFocusEffect(
    useCallback(() => {
      // Story'den dönüşte okundu durumu anında yansısın; diğer dönüşler önbellekle açılır.
      const force = storiesOpenedRef.current;
      storiesOpenedRef.current = false;
      void load(tab, force ? { silent: true, force: true } : undefined);
    }, [tab, load])
  );

  useEffect(() => {
    if (tab === 'viewers') return;
    const unsubscribe = subscribeFriendships(() => {
      void load(tab, { silent: true, force: true });
    });
    return unsubscribe;
  }, [tab, load]);

  const needle = normalizeText(query, locale);

  const visibleViewers = useMemo(
    () =>
      needle
        ? viewers.filter((viewer) => viewer.username.toLocaleLowerCase(locale).includes(needle))
        : viewers,
    [viewers, needle, locale]
  );

  const visibleItems = useMemo(() => {
    const list = needle ? items.filter((item) => friendMatches(item, needle, locale)) : items;
    if (tab !== 'friends') return list;
    // Aktif olanlar üstte; eşitlikte sunucunun sırası (en yeni eklenen önce) korunur.
    return [...list].sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)));
  }, [items, needle, tab, locale]);

  const onlineFriends = tab === 'friends' ? visibleItems.filter((item) => item.isOnline) : [];
  const offlineFriends = tab === 'friends' ? visibleItems.filter((item) => !item.isOnline) : [];
  const showSections = onlineFriends.length > 0 && offlineFriends.length > 0;
  const listCount = tab === 'viewers' ? visibleViewers.length : visibleItems.length;

  async function run(id: string, action: () => Promise<void>, success?: TranslationKey) {
    setBusyId(id);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
      // Liste ekranda kalır; yalnızca veri sessizce tazelenir.
      await load(tab, { silent: true, force: true });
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
    // Kabul edilmiş ilişki (sevgili / dost / arkadaş) sonlandırılıyor: bağ
    // kopar, kapaktaki karakter kalkar ve tür istekleri temizlenir.
    if (item.relationKind) {
      Alert.alert(t('relations.endTitle'), t('relations.endBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('relations.endShort'),
          style: 'destructive',
          onPress: () =>
            void run(
              item.userId,
              async () => {
                await removeFriend(item.userId);
                invalidateProfileRelations();
              },
              'relations.ended'
            ),
        },
      ]);
      return;
    }
    Alert.alert(t('friends.removeTitle'), t('friends.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('friends.remove'),
        style: 'destructive',
        onPress: () =>
          void run(
            item.userId,
            async () => {
              await removeFriend(item.userId);
              invalidateProfileRelations();
            },
            'friends.removed'
          ),
      },
    ]);
  }

  function confirmRestrict(item: FriendItem) {
    Alert.alert(t('friends.restrictTitle'), t('friends.restrictBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('friends.restrict'),
        onPress: () =>
          void run(item.userId, () => restrictContact(item.userId), 'friends.restrictSuccess'),
      },
    ]);
  }

  function confirmBlock(item: FriendItem) {
    Alert.alert(t('safety.blockConfirmTitle'), t('safety.blockConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: () =>
          void run(
            item.userId,
            async () => {
              await blockUser(item.userId);
              invalidateProfileRelations();
            },
            'safety.blockSuccess'
          ),
      },
    ]);
  }

  function openUser(userId: string, username: string) {
    prefetchPublicProfile({ id: userId, username });
    router.push({ pathname: '/u/[username]', params: { username, id: userId } });
  }

  function openFriend(item: FriendItem) {
    openUser(item.userId, item.username);
  }

  function openFriendStory(item: FriendItem) {
    if (!item.storyFirstId) return;
    storiesOpenedRef.current = true;
    // Kuyruk, izleyici açılırken yolda başlasın. "Okundu" işareti dokunuş
    // anında değil, izleyici açılıp hikâye görününce kendisi konur.
    void loadAuthorStories(item.userId);
    openStory(item.storyFirstId, item.userId);
  }

  const emptyKey: TranslationKey =
    tab === 'viewers'
      ? 'friends.emptyViewers'
      : tab === 'incoming'
        ? 'friends.emptyIncoming'
        : tab === 'outgoing'
          ? 'friends.emptyOutgoing'
          : 'friends.emptyFriends';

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

  const renderFriendRow = (item: FriendItem) => (
    <FriendRow
      key={item.requestId || item.userId}
      item={item}
      storiesOn={storiesOn}
      busy={busyId === item.userId}
      onOpenProfile={openFriend}
      onOpenStory={openFriendStory}
      onOpenMenu={setMenuItem}
    />
  );

  return (
    <Screen scroll>
      <BackHeader title={t('friends.title')} />
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {/* Arama: geçerli sekmedeki kişileri kullanıcı adı, ad ve soyada göre süzer. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          height: 44,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          marginTop: spacing.sm,
        }}
      >
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('friends.searchPlaceholder')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t('friends.searchPlaceholder')}
          style={{
            flex: 1,
            fontSize: 15,
            color: colors.text,
            paddingVertical: 0,
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          }}
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('friends.searchClear')}
            hitSlop={8}
            onPress={() => setQuery('')}
          >
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.xs, paddingRight: spacing.sm }}
        style={{ marginTop: spacing.xs, flexGrow: 0, flexShrink: 0 }}
      >
        {TABS.filter((entry) => isFriendTabOn(entry.key)).map((entry) => {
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
                backgroundColor: active ? colors.primary : colors.surface,
              }}
            >
              <AppText
                variant="caption"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={active ? { fontWeight: '600' } : undefined}
                numberOfLines={1}
              >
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
      ) : listCount === 0 ? (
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
              name={needle ? 'search-outline' : tab === 'viewers' ? 'eye-outline' : 'people-outline'}
              size={26}
              color={colors.muted}
            />
          </View>
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {needle ? t('friends.searchEmpty') : t(emptyKey)}
          </AppText>
        </View>
      ) : tab === 'viewers' ? (
        <View style={{ marginTop: spacing.sm, paddingBottom: spacing.xxl }}>
          {visibleViewers.map((viewer) => {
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
      ) : tab === 'friends' ? (
        <View style={{ marginTop: spacing.xs, paddingBottom: spacing.xxl }}>
          {showSections ? <SectionLabel label={t('friends.activeNow')} /> : null}
          {onlineFriends.map(renderFriendRow)}
          {showSections ? <SectionLabel label={t('friends.others')} /> : null}
          {(showSections ? offlineFriends : visibleItems).map(renderFriendRow)}
        </View>
      ) : (
        <View style={{ marginTop: spacing.sm, paddingBottom: spacing.xxl }}>
          {visibleItems.map((item) => (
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
              ) : (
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
              )}
            </View>
          ))}
        </View>
      )}

      {/* Üç nokta menüsü: kısıtla, engelle, arkadaşlıktan çıkar. */}
      <BottomSheet
        visible={menuItem !== null}
        title={menuItem ? `@${menuItem.username}` : undefined}
        onClose={() => setMenuItem(null)}
      >
        {menuItem ? (
          <>
            <SheetAction
              icon={menuItem.restricted ? 'lock-open-outline' : 'lock-closed-outline'}
              label={menuItem.restricted ? t('friends.unrestrict') : t('friends.restrict')}
              onPress={() => {
                const item = menuItem;
                setMenuItem(null);
                if (item.restricted) {
                  void run(item.userId, () => unrestrictContact(item.userId), 'friends.unrestrictSuccess');
                  return;
                }
                setTimeout(() => confirmRestrict(item), SHEET_ALERT_DELAY_MS);
              }}
            />
            <SheetAction
              icon="ban"
              label={t('safety.block')}
              tone="danger"
              onPress={() => {
                const item = menuItem;
                setMenuItem(null);
                setTimeout(() => confirmBlock(item), SHEET_ALERT_DELAY_MS);
              }}
            />
            <SheetAction
              icon="person-remove-outline"
              label={t('friends.remove')}
              tone="danger"
              onPress={() => {
                const item = menuItem;
                setMenuItem(null);
                setTimeout(() => confirmRemove(item), SHEET_ALERT_DELAY_MS);
              }}
            />
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

function SectionLabel({ label }: { label: string }) {
  return (
    <AppText
      variant="small"
      color={colors.muted}
      style={{ fontWeight: '700', textTransform: 'uppercase', marginTop: spacing.md, marginBottom: spacing.xs }}
    >
      {label}
    </AppText>
  );
}

function FriendRow({
  item,
  storiesOn,
  busy,
  onOpenProfile,
  onOpenStory,
  onOpenMenu,
}: {
  item: FriendItem;
  storiesOn: boolean;
  busy: boolean;
  onOpenProfile: (item: FriendItem) => void;
  onOpenStory: (item: FriendItem) => void;
  onOpenMenu: (item: FriendItem) => void;
}) {
  const { t, locale } = useI18n();
  const storyActive = storiesOn && Boolean(item.hasStory) && Boolean(item.storyFirstId);
  const lastSeen = !item.isOnline && item.lastSeenAt ? formatLastSeen(item.lastSeenAt, locale) : null;
  const fullName = [item.firstName, item.lastName].filter(Boolean).join(' ').trim();
  const kind = item.relationKind && item.relationKind !== 'friend' ? item.relationKind : null;
  const kindColor = kind ? RELATION_COLOR[kind] : null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm }}>
      <View
        style={{
          width: ROW_AVATAR_BOX,
          height: ROW_AVATAR_BOX,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {storyActive ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('friends.openStory')}
            onPress={() => onOpenStory(item)}
            style={({ pressed }) => (pressed ? { opacity: 0.85 } : null)}
          >
            <StoryRing
              size={ROW_STORY_RING}
              variant={item.storyUnseen ? 'gradient' : 'plain'}
              avatarUri={item.avatarUrl}
              username={item.username}
              userId={item.userId}
            />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`@${item.username}`}
            onPress={() => onOpenProfile(item)}
          >
            <Avatar uri={item.avatarUrl} name={item.username} size={ROW_AVATAR_SIZE} userId={item.userId} />
          </Pressable>
        )}
        {item.isOnline ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 1,
              bottom: 1,
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 7,
              elevation: 7,
            }}
          >
            <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.success }} />
          </View>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => onOpenProfile(item)}
        style={{ flex: 1, gap: 2 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
          <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
            @{item.username}
          </AppText>
          {kind && kindColor ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                height: 18,
                paddingHorizontal: 6,
                borderRadius: radius.full,
                backgroundColor: kindColor.bg,
              }}
            >
              <Ionicons name={RELATION_ICON[kind]} size={10} color={kindColor.fg} />
              <AppText
                variant="small"
                color={kindColor.fg}
                style={{ fontWeight: '600' }}
                numberOfLines={1}
              >
                {t(`relations.kind.${kind}` as TranslationKey)}
              </AppText>
            </View>
          ) : null}
          {item.restricted ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                height: 18,
                paddingHorizontal: 6,
                borderRadius: radius.full,
                backgroundColor: colors.dangerSoft,
              }}
            >
              <Ionicons name="lock-closed" size={10} color={colors.danger} />
              <AppText
                variant="small"
                color={colors.danger}
                style={{ fontWeight: '600' }}
                numberOfLines={1}
              >
                {t('friends.restrictedBadge')}
              </AppText>
            </View>
          ) : null}
        </View>
        {item.isOnline ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <PulseDot size={6} color={colors.success} />
            <AppText variant="small" color={colors.success} numberOfLines={1}>
              {t('friends.online')}
            </AppText>
          </View>
        ) : lastSeen ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('friends.lastSeen', { time: lastSeen })}
          </AppText>
        ) : fullName ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {fullName}
          </AppText>
        ) : null}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('friends.actions')}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        hitSlop={6}
        onPress={() => onOpenMenu(item)}
        style={({ pressed }) => [
          {
            width: 36,
            height: 36,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surface,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.muted} />
        ) : (
          <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
        )}
      </Pressable>
    </View>
  );
}
