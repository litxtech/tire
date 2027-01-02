import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { formatLastSeen } from '@/features/discover/utils';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import { fetchStoryRepliers, fetchStoryViewers } from '@/features/stories/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import type { StoryReplier, StoryViewer, StoryViewerCursor } from '@/features/stories/types';

/**
 * "Kim izledi" ekranı. Hikâye sahibine iki şey gösterir: görüntüleyenler (kim +
 * ne zaman) ve yanıt verenler. Görüntüleyen listesi keyset imleçle sayfalanan
 * tek bir akıştır; sonsuz kaydırmada tekrar tekrar aynı kişiyi görmemek için
 * imleç sunucudan gelen (zaman, kimlik) çiftidir.
 */

type Tab = 'viewers' | 'repliers';

const TABS: { key: Tab; labelKey: TranslationKey }[] = [
  { key: 'viewers', labelKey: 'story.viewers.title' },
  { key: 'repliers', labelKey: 'story.repliers.title' },
];

const PAGE_SIZE = 30;

/**
 * Liste üç parçalı tek bir yük olarak tutulur: ilk sayfa gelene kadar yük yoktur
 * ve ekran kendini "yükleniyor" sayar. Böylece yükleme bayrağı ayrı bir state
 * olmaz; efekt gövdesinde senkron durum yazmaya gerek kalmaz ve tüm yazmalar ağ
 * çağrısının geri çağrısında yapılır.
 */
interface ViewerList {
  viewers: StoryViewer[];
  repliers: StoryReplier[];
  cursor: StoryViewerCursor | null;
  /** Yanıt listesi alınamadı: boş liste ile yüklenemedi ayrı gösterilir. */
  repliersFailed: boolean;
}

/** Yükleme öncesi sabit boş diziler; FlatList her renderda yeni dizi görmez. */
const NO_VIEWERS: StoryViewer[] = [];
const NO_REPLIERS: StoryReplier[] = [];

export default function StoryViewersScreen() {
  return (
    <FeatureGuard feature="stories.enabled" fallback="/">
    <FeatureGuard feature="stories.viewers_screen" fallback="/">
      <StoryViewersScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function StoryViewersScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; tab?: string }>();
  const storyId = typeof params.id === 'string' ? params.id : null;
  // Liste ekranın en altına kadar kaydığı için son satırın sistem çubuğunun
  // (home indicator / navigasyon çubuğu) altında kalmaması adına alt güvenli
  // alan payı içerik boşluğuna eklenir.
  const listContent = useMemo(
    () => ({
      paddingHorizontal: spacing.xl,
      paddingBottom: insets.bottom + spacing.xxl,
    }),
    [insets.bottom]
  );

  // Hikâyedeki "yanıtlar" rozeti buraya ?tab=repliers ile girer.
  const [tab, setTab] = useState<Tab>(() => (params.tab === 'repliers' ? 'repliers' : 'viewers'));
  const [list, setList] = useState<ViewerList | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const viewers = list ? list.viewers : NO_VIEWERS;
  const repliers = list ? list.repliers : NO_REPLIERS;
  const loading = storyId !== null && list === null && error === null;

  // Hikâye kimliği değişince liste baştan çekilir. Yazmalar yalnızca söz
  // vermelerin ardından gelir; iptal bayrağı, kapanmış ekrana yazmayı önler.
  useEffect(() => {
    if (!storyId) return undefined;
    let cancelled = false;
    Promise.all([
      fetchStoryViewers(storyId, null, PAGE_SIZE),
      fetchStoryRepliers(storyId, PAGE_SIZE).then(
        (replies) => ({ replies, failed: false }),
        () => ({ replies: [] as StoryReplier[], failed: true })
      ),
    ])
      .then(([firstPage, replies]) => {
        if (cancelled) return;
        setList({
          viewers: firstPage.items,
          repliers: replies.replies,
          cursor: firstPage.nextCursor,
          repliersFailed: replies.failed,
        });
      })
      .catch((caught) => {
        if (cancelled) return;
        setError(caught instanceof DataError ? caught.messageKey : 'story.errors.load');
      });
    return () => {
      cancelled = true;
    };
  }, [storyId]);

  async function loadMore() {
    const cursor = list ? list.cursor : null;
    if (!storyId || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchStoryViewers(storyId, cursor, PAGE_SIZE);
      setList((current) => {
        if (!current) return current;
        const seen = new Set(current.viewers.map((item) => item.userId));
        return {
          ...current,
          viewers: [...current.viewers, ...page.items.filter((item) => !seen.has(item.userId))],
          cursor: page.nextCursor,
        };
      });
    } catch {
      // Sayfalama hatası listeyi bozmaz; kullanıcı tekrar kaydırdığında dener.
    } finally {
      setLoadingMore(false);
    }
  }

  /**
   * Yanıtlar ayrı istektir: görüntüleyenler geldiği halde yanıtlar düşerse
   * sekme boş değil "alınamadı" gösterir ve tek dokunuşla yeniden dener.
   */
  function retryReplies() {
    if (!storyId) return;
    fetchStoryRepliers(storyId, PAGE_SIZE)
      .then((replies) => {
        setList((current) => (current ? { ...current, repliers: replies, repliersFailed: false } : current));
      })
      .catch(() => {
        setList((current) => (current ? { ...current, repliersFailed: true } : current));
      });
  }

  function openUser(userId: string, username: string) {
    prefetchPublicProfile({ id: userId, username });
    router.push({ pathname: '/u/[username]', params: { username, id: userId } });
  }

  const repliersFailed = list ? list.repliersFailed : false;
  const rows = tab === 'viewers' ? viewers.length : repliers.length;

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader title={t('story.viewers.title')} />
        {error ? <Notice tone="error" message={t(error)} /> : null}
        <View style={{ flexDirection: 'row', gap: spacing.xs, paddingBottom: spacing.sm }}>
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
        </View>
      </View>

      {loading ? (
        <View style={{ alignItems: 'center', paddingTop: spacing.xxl }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : rows === 0 ? (
        <View style={{ alignItems: 'center', paddingTop: spacing.xxl, gap: spacing.sm }}>
          {tab === 'repliers' && repliersFailed ? (
            <>
              <Ionicons name="cloud-offline-outline" size={26} color={colors.muted} />
              <AppText variant="caption" color={colors.muted}>
                {t('story.errors.load')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={retryReplies}
                hitSlop={6}
                style={({ pressed }) => [retryPill, pressed ? { opacity: 0.8 } : null]}
              >
                <AppText variant="caption" color={colors.accent}>
                  {t('story.tray.retry')}
                </AppText>
              </Pressable>
            </>
          ) : (
            <>
              <Ionicons
                name={tab === 'viewers' ? 'eye-outline' : 'chatbubbles-outline'}
                size={26}
                color={colors.muted}
              />
              <AppText variant="caption" color={colors.muted}>
                {t(tab === 'viewers' ? 'story.viewers.empty' : 'story.repliers.empty')}
              </AppText>
            </>
          )}
        </View>
      ) : tab === 'viewers' ? (
        <FlatList<StoryViewer>
          data={viewers}
          keyExtractor={(item) => item.userId}
          style={{ flex: 1 }}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={listContent}
          onEndReachedThreshold={0.4}
          onEndReached={() => void loadMore()}
          renderItem={({ item }) => (
            <ViewerRow viewer={item} locale={locale} onPress={() => openUser(item.userId, item.username)} />
          )}
          ListFooterComponent={loadingMore ? <LoadingFooter /> : undefined}
        />
      ) : (
        <FlatList<StoryReplier>
          data={repliers}
          keyExtractor={(item) => item.userId}
          style={{ flex: 1 }}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={listContent}
          renderItem={({ item }) => (
            <ReplierRow
              replier={item}
              locale={locale}
              onPress={() => {
                if (item.conversationId) {
                  router.push({ pathname: '/chat/[id]', params: { id: item.conversationId } });
                } else {
                  openUser(item.userId, item.username);
                }
              }}
            />
          )}
        />
      )}
    </Screen>
  );
}

function ViewerRow({
  viewer,
  locale,
  onPress,
}: {
  viewer: StoryViewer;
  locale: string;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const when = formatLastSeen(viewer.viewedAt, locale);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.8 }]}
    >
      <Avatar uri={viewer.avatarUrl} name={viewer.username} size={46} userId={viewer.userId} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
          @{viewer.username}
        </AppText>
        {when ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('story.viewers.viewedAt', { time: when })}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function ReplierRow({
  replier,
  locale,
  onPress,
}: {
  replier: StoryReplier;
  locale: string;
  onPress: () => void;
}) {
  const when = formatLastSeen(replier.createdAt, locale);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.8 }]}
    >
      <Avatar uri={replier.avatarUrl} name={replier.username} size={46} userId={replier.userId} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
          @{replier.username}
        </AppText>
        <AppText variant="small" numberOfLines={2}>
          {replier.body}
        </AppText>
        {when ? (
          <AppText variant="small" color={colors.muted}>
            {when}
          </AppText>
        ) : null}
      </View>
      <Ionicons name={replier.conversationId ? 'chatbubble-ellipses-outline' : 'chevron-forward'} size={16} color={colors.muted} />
    </Pressable>
  );
}

const rowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingVertical: spacing.sm,
} as const;

/** Boş yanıt listası ile alınamayan yanıt listası ayrımındaki yeniden deneme düğmesi. */
const retryPill = {
  paddingHorizontal: spacing.lg,
  paddingVertical: spacing.sm,
  borderRadius: radius.full,
  borderWidth: 1,
  borderColor: colors.border,
} as const;

/** Sayfa sonunda dönen ince simge; liste titremesin diye yüksekliği sabittir. */
function LoadingFooter() {
  return (
    <View style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
      <ActivityIndicator size="small" color={colors.accent} />
    </View>
  );
}
