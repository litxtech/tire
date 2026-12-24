import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCoinWallet } from '@/features/coins/api';
import type { CoinWallet } from '@/features/coins/types';
import {
  addFeedComment,
  deleteFeedComment,
  deleteFeedPost,
  editFeedCaption,
  fetchFeedComments,
  fetchFeedPost,
  fetchMyDiscoverCover,
  recordFeedView,
  reportFeedContent,
  setDiscoverCover,
  setFeedLike,
  toFeedError,
} from '@/features/feed/api';
import { notifyDiscoverCoverChanged } from '@/features/discover/cache';
import { hideFeedWindow, useFeedAdminAccess } from '@/features/feed/adminAccess';
import { FeedAdminSheet } from '@/features/feed/components/FeedAdminSheet';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import type { FeedComment, FeedMedia, FeedMyReport, FeedPost } from '@/features/feed/types';
import { FriendButton } from '@/features/friends/FriendButton';
import { GiftOverlay } from '@/features/gifts/GiftOverlay';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { sendPostGiftWithRetry } from '@/features/gifts/api';
import type { PostGiftEvent } from '@/features/gifts/types';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { StarRailAction } from '@/features/star/StarRailAction';
import { StarRatingSheet } from '@/features/star/StarRatingSheet';
import { useVipFlags } from '@/features/vip/flagsCache';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

interface ResumeEntry {
  position: number;
  muted: boolean;
}

const resumeMap = new Map<string, ResumeEntry>();
// Yorum paneli tekrar açıldığında mevcut yorumlar beklemeden görünsün.
const commentsCache = new Map<string, FeedComment[]>();
const COMMENTS_CACHE_LIMIT = 24;

function writeCommentsCache(postId: string, items: FeedComment[]) {
  commentsCache.delete(postId);
  commentsCache.set(postId, items);
  while (commentsCache.size > COMMENTS_CACHE_LIMIT) {
    const oldest = commentsCache.keys().next().value;
    if (!oldest) break;
    commentsCache.delete(oldest);
  }
}

// expo-video oynatıcısı buyurgan (imperative) bir dış nesnedir; zaman/ses atamaları
// yalnızca bu köprüler üzerinden yapılır ki React Compiler mutasyon kuralı sade kalsın.
function seekPlayer(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

function mutePlayer(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function newClientKey(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

const REPORT_REASONS: { value: string; labelKey: TranslationKey }[] = [
  { value: 'child_safety', labelKey: 'safety.reason.childSafety' },
  { value: 'non_consensual', labelKey: 'feed.report.nonConsensual' },
  { value: 'sexual_content', labelKey: 'feed.report.sexual' },
  { value: 'threats', labelKey: 'feed.report.threats' },
  { value: 'harassment', labelKey: 'safety.reason.harassment' },
  { value: 'spam', labelKey: 'safety.reason.spam' },
  { value: 'other', labelKey: 'safety.reason.other' },
];

const REPORT_STATUS_KEYS: Record<FeedMyReport['status'], TranslationKey> = {
  open: 'feed.reportStatus.open',
  reviewing: 'feed.reportStatus.reviewing',
  resolved: 'feed.reportStatus.resolved',
  dismissed: 'feed.reportStatus.dismissed',
};

function reportDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function optionalParam(raw: string | string[] | undefined): string | null {
  return !Array.isArray(raw) && raw ? raw : null;
}

function parseIdList(raw: string | string[] | undefined): string[] | null {
  const value = optionalParam(raw);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return null;
    const ids = parsed.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0);
    return ids.length > 0 ? ids : null;
  } catch {
    return null;
  }
}

export default function PostViewerScreen() {
  const { t } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const { openUserPreview } = useUserPreview();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const likeOn = useFeature('post.like');
  const commentOn = useFeature('post.comment');
  const shareOn = useFeature('post.share');
  const giftOn = useFeature('post.gift');
  const starOn = useFeature('post.star');
  const editOn = useFeature('post.edit');
  const deleteOn = useFeature('post.delete');
  const menuOn = useFeature('post.menu');
  const reportOn = useFeature('post.report');
  const adminPostOn = useFeature('post.admin');
  const coverPickerOn = useFeature('discover.cover_picker');
  const friendOn = useFeature('card.friend');
  const params = useLocalSearchParams<{
    id: string;
    poster?: string;
    url?: string;
    kind?: string;
    mediaId?: string;
    ids?: string;
    index?: string;
    gift?: string;
    comments?: string;
  }>();
  const postId = Array.isArray(params.id) ? params.id[0] : params.id;
  const posterUri = optionalParam(params.poster);
  const paramUrl = optionalParam(params.url);
  const paramMediaId = optionalParam(params.mediaId);
  const paramKind =
    optionalParam(params.kind) === 'video' ? 'video' : optionalParam(params.kind) === 'photo' ? 'photo' : null;

  const idList = useMemo(() => {
    const parsed = parseIdList(params.ids);
    if (!parsed) return [postId];
    return parsed.includes(postId) ? parsed : [postId, ...parsed];
  }, [params.ids, postId]);

  const [index, setIndex] = useState(() => {
    const rawIndex = Number(optionalParam(params.index));
    if (Number.isInteger(rawIndex) && rawIndex >= 0 && rawIndex < idList.length) return rawIndex;
    const found = idList.indexOf(postId);
    return found >= 0 ? found : 0;
  });
  const activeId = idList[index] ?? postId;

  const [fetched, setFetched] = useState<FeedPost | null>(null);
  const [postCache, setPostCache] = useState<Record<string, FeedPost>>({});
  const [errorState, setErrorState] = useState<{ id: string; key: TranslationKey } | null>(null);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(() => optionalParam(params.comments) === '1');
  const [starOpen, setStarOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportStatusOpen, setReportStatusOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftWallet, setGiftWallet] = useState<CoinWallet | null>(null);
  const [overlayGift, setOverlayGift] = useState<PostGiftEvent | null>(null);
  const [selectedCoverId, setSelectedCoverId] = useState<string | null>(null);
  const adminAccess = useFeedAdminAccess(user?.id ?? null);
  const [adminOpen, setAdminOpen] = useState(false);
  const giftIntroRef = useRef<string | null>(null);

  const post = (fetched && fetched.id === activeId ? fetched : null) ?? postCache[activeId] ?? null;
  const postVip = useVipFlags(post?.userId);
  const error = errorState && errorState.id === activeId ? errorState.key : null;

  const ownerId = post?.isOwner && user ? user.id : null;
  useEffect(() => {
    if (!ownerId) return;
    let active = true;
    fetchMyDiscoverCover()
      .then((mediaId) => {
        if (active) setSelectedCoverId(mediaId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ownerId]);

  const patchPost = useCallback((patchId: string, patch: Partial<FeedPost>) => {
    setFetched((prev) => (prev && prev.id === patchId ? { ...prev, ...patch } : prev));
    setPostCache((prev) =>
      prev[patchId] ? { ...prev, [patchId]: { ...prev[patchId], ...patch } } : prev
    );
  }, []);

  const refreshGiftWallet = useCallback(() => {
    void fetchCoinWallet()
      .then(setGiftWallet)
      .catch(() => undefined);
  }, []);

  const openGiftSheet = useCallback(() => {
    if (!post || post.isOwner || !user) return;
    refreshGiftWallet();
    setGiftOpen(true);
  }, [post, refreshGiftWallet, user]);

  const handleGiftSend = useCallback(
    async (giftId: string, quantity: number) => {
      if (!post) return;
      const event = await sendPostGiftWithRetry(post.id, giftId, quantity);
      setOverlayGift(event);
      refreshGiftWallet();
    },
    [post, refreshGiftWallet]
  );

  // Izgaradan "hediye" ile açıldıysa sayfa otomatik olarak hediye sayfasını
  // açar; aynı gönderi için kullanıcı kapattıktan sonra tekrar açılmaz.
  useEffect(() => {
    if (optionalParam(params.gift) !== '1') return;
    if (activeId !== postId) return;
    if (!post || post.isOwner || !user) return;
    if (giftIntroRef.current === post.id) return;
    giftIntroRef.current = post.id;
    refreshGiftWallet();
    setGiftOpen(true);
  }, [activeId, params.gift, post, postId, refreshGiftWallet, user]);

  // Başka bir gönderiye geçildiğinde açık hediye sayfası kapanır.
  const lastGiftIdRef = useRef(activeId);
  useEffect(() => {
    if (lastGiftIdRef.current === activeId) return;
    lastGiftIdRef.current = activeId;
    setGiftOpen(false);
  }, [activeId]);

  useEffect(() => {
    let active = true;
    const viewer = activeId;
    fetchFeedPost(viewer)
      .then((data) => {
        if (!active) return;
        setFetched(data);
        setPostCache((prev) => ({ ...prev, [viewer]: data }));
      })
      .catch((caught) => {
        if (!active) return;
        setErrorState({
          id: viewer,
          key: caught instanceof DataError ? caught.messageKey : 'feed.errors.notFound',
        });
      });
    recordFeedView(viewer)
      .then((count) => {
        if (!active) return;
        setFetched((prev) =>
          prev && prev.id === viewer ? { ...prev, viewCount: Math.max(prev.viewCount, count) } : prev
        );
        setPostCache((prev) =>
          prev[viewer]
            ? { ...prev, [viewer]: { ...prev[viewer], viewCount: Math.max(prev[viewer].viewCount, count) } }
            : prev
        );
      })
      .catch(() => {
        // Sayaç güncellenemezse görüntüleme deneyimi etkilenmez.
      });
    return () => {
      active = false;
    };
  }, [activeId]);

  // Komşu gönderileri önceden yükle: aşağı/yukarı kaydırmada bekleme olmasın.
  useEffect(() => {
    for (const neighbor of [index - 1, index + 1]) {
      const neighborId = idList[neighbor];
      if (!neighborId || postCache[neighborId]) continue;
      fetchFeedPost(neighborId)
        .then((data) => setPostCache((prev) => (prev[neighborId] ? prev : { ...prev, [neighborId]: data })))
        .catch(() => {});
    }
  }, [index, idList, postCache]);

  const media: FeedMedia | null = post?.media[mediaIndex] ?? post?.media[0] ?? null;
  // İlk gönderide medya RPC beklemeden anında oynatılabilsin diye parametrelerden gelir.
  const instant = !post && activeId === postId && paramUrl ? { url: paramUrl, kind: paramKind, thumb: posterUri } : null;
  /**
   * Parametrelerden üretilen geçici kare. Medya kimliği ızgaradakiyle aynı
   * taşındığı için RPC geldiğinde kaydırma listesindeki ilk kare yerinde
   * kalır; resim bir daha yüklenmez, yalnızca liste uzar.
   */
  const instantMedia: FeedMedia[] | null =
    instant && instant.kind
      ? [
          {
            id: paramMediaId ?? instant.url,
            kind: instant.kind as FeedMedia['kind'],
            url: instant.url,
            thumbUrl: instant.thumb ?? null,
            width: null,
            height: null,
            durationMs: null,
            position: 0,
          },
        ]
      : null;
  const stageMedia = post && post.media.length > 0 ? post.media : instantMedia;
  const stageUri = media?.url ?? instant?.url ?? null;
  const stageThumb = media?.thumbUrl ?? instant?.thumb ?? null;
  const stageKind = media?.kind ?? instant?.kind ?? null;
  const isVideo = stageKind === 'video';
  const loading = !post && !stageUri && !error;

  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));
  const handleCountChange = useCallback(
    (count: number) => {
      patchPost(activeId, { commentCount: count });
    },
    [activeId, patchPost]
  );

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= idList.length) {
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        return;
      }
      const direction = next > index ? -1 : 1;
      Animated.timing(translateY, {
        toValue: direction * height,
        duration: 160,
        useNativeDriver: true,
      }).start(() => {
        setMediaIndex(0);
        setNotice(null);
        setIndex(next);
        translateX.setValue(0);
        translateY.setValue(-direction * height);
        Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }).start();
      });
    },
    [height, idList.length, index, translateX, translateY]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => {
          const absX = Math.abs(gesture.dx);
          const absY = Math.abs(gesture.dy);
          if (absY > 16 && absY > absX * 1.2) return true;
          return Boolean(isVideo) && gesture.dx > 16 && absX > absY * 1.4;
        },
        onPanResponderMove: (_event, gesture) => {
          if (Math.abs(gesture.dy) >= Math.abs(gesture.dx)) {
            translateY.setValue(gesture.dy);
          } else {
            translateX.setValue(Math.max(0, gesture.dx));
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          if (Math.abs(gesture.dy) >= Math.abs(gesture.dx)) {
            if (gesture.dy < -90 || gesture.vy < -0.6) goTo(index + 1);
            else if (gesture.dy > 90 || gesture.vy > 0.6) goTo(index - 1);
            else Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
            return;
          }
          if (gesture.dx > 110 || gesture.vx > 0.7) {
            Animated.timing(translateX, {
              toValue: width,
              duration: 180,
              useNativeDriver: true,
            }).start(() => router.back());
          } else {
            Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [goTo, index, isVideo, router, translateX, translateY, width]
  );

  async function toggleLike() {
    if (!post || liking) return;
    setLiking(true);
    const targetId = post.id;
    const nextLiked = !post.likedByMe;
    patchPost(targetId, {
      likedByMe: nextLiked,
      likeCount: Math.max(0, post.likeCount + (nextLiked ? 1 : -1)),
    });
    try {
      const result = await setFeedLike(targetId, nextLiked);
      patchPost(targetId, { likedByMe: result.liked, likeCount: result.likeCount });
    } catch {
      patchPost(targetId, { likedByMe: post.likedByMe, likeCount: post.likeCount });
      Alert.alert(t('feed.errorTitle'), t('feed.errors.like'));
    } finally {
      setLiking(false);
    }
  }

  async function handleShare() {
    if (!post) return;
    try {
      await Share.share({
        message: `${post.caption ? `${post.caption}\n\n` : ''}@${post.username} · Sigo`,
      });
    } catch {
      // paylaşım iptal edildi
    }
  }

  function openProfile() {
    if (!post) return;
    if (post.isOwner) {
      prefetchPublicProfile({ id: post.userId, username: post.username });
      router.push({ pathname: '/u/[username]', params: { username: post.username, id: post.userId } });
      return;
    }
    openUserPreview({
      id: post.userId,
      username: post.username,
      avatarUrl: post.avatarUrl,
    });
  }

  function openOwnerMenu() {
    if (!post) return;
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      { text: t('common.cancel'), style: 'cancel' },
    ];
    if (editOn) {
      buttons.push({ text: t('feed.editCaption'), onPress: () => setEditOpen(true) });
    }
    if (deleteOn) {
      buttons.push({
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          Alert.alert(t('feed.deleteTitle'), t('feed.deleteBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('common.delete'),
              style: 'destructive',
              onPress: () => {
                deleteFeedPost(post.id)
                  .then(() => {
                    if (selectedCoverId && post.media.some((item) => item.id === selectedCoverId)) {
                      setSelectedCoverId(null);
                      if (user) notifyDiscoverCoverChanged(user.id, null);
                    }
                    markFeedDirty();
                    router.back();
                  })
                  .catch((caught) =>
                    Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.delete').messageKey))
                  );
              },
            },
          ]),
      });
    }
    if (buttons.length <= 1) return;
    Alert.alert(t('feed.ownerMenu'), undefined, buttons);
  }

  async function handleDiscoverCover() {
    if (!post || !post.isOwner || !user || !media || media.kind !== 'photo') return;
    const removing = selectedCoverId === media.id;
    try {
      await setDiscoverCover(removing ? null : media.id);
      setSelectedCoverId(removing ? null : media.id);
      notifyDiscoverCoverChanged(user.id, removing ? null : media.url);
      setNotice('feed.discoverCoverUpdated');
    } catch (caught) {
      Alert.alert(
        t('feed.errorTitle'),
        t(toFeedError(caught, 'feed.discoverCoverError').messageKey)
      );
    }
  }

  const leaveViewer = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [router]);

  const closeAdminSheet = useCallback(() => {
    setAdminOpen(false);
  }, []);

  const adminSheet = (
    <FeedAdminSheet
      visible={adminOpen && Boolean(post)}
      post={post}
      access={adminAccess}
      currentUserId={user?.id ?? null}
      onClose={closeAdminSheet}
      onPostPatched={(patchId, patch) => {
        patchPost(patchId, patch);
        markFeedDirty();
      }}
      onPostRemoved={() => {
        markFeedDirty();
        setAdminOpen(false);
        leaveViewer();
      }}
      onUserBanned={() => {
        markFeedDirty();
        setAdminOpen(false);
        leaveViewer();
      }}
      onHideWindow={(targetPost) => {
        if (!user) return;
        void hideFeedWindow(user.id, targetPost);
        markFeedDirty();
        setAdminOpen(false);
        leaveViewer();
      }}
    />
  );

  const topInset = Math.max(insets.top, 12);

  // Kaldırılan gönderi yalnızca şikâyet eden kullanıcıya açılır; medya tekrar gösterilmez.
  if (post && post.status === 'removed') {
    return (
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: topInset }}>
        <View
          style={{
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={10}
            onPress={() => router.back()}
            style={styles.roundButton}
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
          {adminAccess.available && adminPostOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Yönetici işlemleri"
              hitSlop={10}
              onPress={() => setAdminOpen(true)}
              style={styles.roundButton}
            >
              <Ionicons name="shield-half-outline" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.xl,
          }}
        >
          <View
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: 'rgba(220,38,38,0.18)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="shield-checkmark" size={36} color="#FF6B6B" />
          </View>
          <AppText variant="heading" style={{ color: '#FFFFFF', textAlign: 'center' }}>
            {t('feed.reportStatus.removedTitle')}
          </AppText>
          <AppText variant="caption" style={{ color: 'rgba(255,255,255,0.72)', textAlign: 'center' }}>
            {t('feed.reportStatus.removedBody')}
          </AppText>
          {post.myReport && reportOn ? (
            <Button
              label={t('feed.reportStatus.title')}
              variant="secondary"
              onPress={() => setReportStatusOpen(true)}
              style={{ marginTop: spacing.sm }}
            />
          ) : null}
        </View>
        {post.myReport ? (
          <ReportStatusSheet report={post.myReport} onClose={() => setReportStatusOpen(false)} />
        ) : null}
        {adminSheet}
      </View>
    );
  }

  if (!stageUri) {
    if (loading) {
      return (
        <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          {posterUri && activeId === postId ? (
            <Image
              source={{ uri: posterUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          ) : null}
        </View>
      );
    }

    return (
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <Ionicons name="alert-circle-outline" size={36} color="#FFFFFF" />
        <AppText variant="caption" style={{ color: '#FFFFFF' }}>
          {t(error ?? 'feed.errors.notFound')}
        </AppText>
        <Button label={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Animated.View
        style={{ flex: 1, transform: [{ translateX }, { translateY }] }}
        {...panResponder.panHandlers}
      >
        {isVideo ? (
          <VideoStage key={`${activeId}-${stageUri}`} postId={activeId} uri={stageUri} thumbUri={stageThumb} />
        ) : stageMedia ? (
          <PhotoStage
            media={stageMedia}
            index={mediaIndex}
            onIndexChange={setMediaIndex}
            width={width}
            height={height}
          />
        ) : (
          <Image
            source={{ uri: stageUri }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        )}

        {/* Açık renkli görsellerde üst/alt beyaz yazı ve düğmelerin kaybolmaması
            için izleyicinin üstüne ve altına koyu geçiş katmanı eklenir. */}
        <LinearGradient
          colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0)']}
          style={{ position: 'absolute', top: 0, start: 0, end: 0, height: topInset + 96 }}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']}
          style={{ position: 'absolute', bottom: 0, start: 0, end: 0, height: 230 }}
          pointerEvents="none"
        />

        {post ? (
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: topInset + 50,
              start: 12,
              end: 12,
              alignItems: 'center',
              gap: 6,
            }}
          >
            {post.status === 'under_review' ? (
              <View style={styles.reviewRibbon}>
                <Ionicons name="time-outline" size={13} color="#FFFFFF" />
                <AppText variant="small" style={{ color: '#FFFFFF' }}>
                  {t('feed.underReviewHint')}
                </AppText>
              </View>
            ) : null}
            {post.myReport ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setReportStatusOpen(true)}
                style={[
                  styles.reportRibbon,
                  post.myReport.status === 'dismissed' ? styles.reportRibbonMuted : styles.reportRibbonDanger,
                ]}
              >
                <Ionicons
                  name={post.myReport.status === 'dismissed' ? 'checkmark-circle' : 'flag'}
                  size={13}
                  color="#FFFFFF"
                />
                <AppText variant="small" style={{ color: '#FFFFFF' }}>
                  {post.myReport.status === 'open' || post.myReport.status === 'reviewing'
                    ? t('feed.reportStatus.pendingBanner')
                    : t('feed.reportStatus.resultBanner')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={{ position: 'absolute', top: topInset, start: 12, end: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={10}
            onPress={() => router.back()}
            style={styles.roundButton}
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
          {post ? (
            <Pressable
              accessibilityRole="button"
              onPress={openProfile}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}
            >
              <Avatar uri={post.avatarUrl} name={post.username} size={34} userId={post.userId} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <AppText variant="caption" style={{ color: '#FFFFFF', fontWeight: '600' }} numberOfLines={1}>
                    @{post.username}
                  </AppText>
                  {postVip.isVip ? <VipBadge size="xs" /> : null}
                </View>
                <AppText variant="small" style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10 }}>
                  {new Date(post.createdAt).toLocaleDateString()}
                </AppText>
              </View>
            </Pressable>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {post?.isOwner && menuOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('feed.ownerMenu')}
              hitSlop={10}
              onPress={openOwnerMenu}
              style={styles.roundButton}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
          {post && adminAccess.available && adminPostOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Yönetici işlemleri"
              hitSlop={10}
              onPress={() => setAdminOpen(true)}
              style={styles.roundButton}
            >
              <Ionicons name="shield-half-outline" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        {post ? (
          <View style={{ position: 'absolute', end: 10, bottom: Math.max(insets.bottom, 14) + 78, alignItems: 'center', gap: 10 }}>
            <Pressable accessibilityRole="button" onPress={openProfile} style={styles.railAvatar}>
              <Avatar uri={post.avatarUrl} name={post.username} size={44} userId={post.userId} />
            </Pressable>
            {!post.isOwner && giftOn ? (
              <RailAction
                icon="gift"
                label={t('gifts.rail')}
                color="#FF6BD6"
                onPress={openGiftSheet}
              />
            ) : null}
            {likeOn ? (
            <RailAction
              icon={post.likedByMe ? 'heart' : 'heart-outline'}
              label={String(post.likeCount)}
              color={post.likedByMe ? '#FF4D6D' : '#FFFFFF'}
              onPress={() => void toggleLike()}
            />
            ) : null}
            {starOn ? (
            <StarRailAction
              average={post.starAverage}
              ratedByMe={post.starMyRating !== null}
              onPress={() => setStarOpen(true)}
            />
            ) : null}
            {commentOn ? (
            <RailAction
              icon="chatbubble-ellipses-outline"
              label={String(post.commentCount)}
              onPress={() => setCommentsOpen(true)}
            />
            ) : null}
            {shareOn ? (
            <RailAction icon="paper-plane-outline" label={t('feed.share')} onPress={() => void handleShare()} />
            ) : null}
            {post.isOwner && media?.kind === 'photo' && coverPickerOn ? (
              <RailAction
                icon={selectedCoverId === media.id ? 'image' : 'image-outline'}
                label={
                  selectedCoverId === media.id
                    ? t('feed.discoverCoverRemove')
                    : t('feed.discoverCoverSet')
                }
                color={selectedCoverId === media.id ? colors.accent : '#FFFFFF'}
                onPress={() => void handleDiscoverCover()}
              />
            ) : null}
            {friendOn ? <FriendButton targetUserId={post.userId} variant="icon" /> : null}
            {!post.isOwner && reportOn ? (
              <RailAction
                icon="flag-outline"
                label={post.myReport ? t('feed.reportStatus.short') : t('feed.report')}
                color={post.myReport ? '#FF6B6B' : '#FFFFFF'}
                onPress={() => (post.myReport ? setReportStatusOpen(true) : setReportOpen(true))}
              />
            ) : null}
          </View>
        ) : null}

        {post ? (
          <View
            style={{
              position: 'absolute',
              start: 14,
              end: 78,
              bottom: Math.max(insets.bottom, 14),
              gap: 6,
            }}
          >
            {post.caption ? (
              <AppText variant="caption" style={{ color: '#FFFFFF' }} numberOfLines={3}>
                {post.caption}
              </AppText>
            ) : null}
            {notice ? (
              <AppText variant="small" style={{ color: colors.lobbyLive }}>
                {t(notice)}
              </AppText>
            ) : null}
            {post.media.length > 1 && !isVideo ? (
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {post.media.map((item, itemIndex) => (
                  <View
                    key={item.id}
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: itemIndex === mediaIndex ? '#FFFFFF' : 'rgba(255,255,255,0.4)',
                    }}
                  />
                ))}
              </View>
            ) : null}
            {idList.length > 1 ? (
              <AppText variant="small" style={{ color: 'rgba(255,255,255,0.55)', fontSize: 10 }}>
                {index + 1} / {idList.length}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </Animated.View>

      {post && starOn ? (
        <StarRatingSheet
          key={post.id}
          visible={starOpen}
          postId={post.id}
          isOwner={post.isOwner}
          onClose={() => setStarOpen(false)}
          onRated={(summary) => {
            patchPost(post.id, {
              starRatingCount: summary.ratingCount,
              starAverage: summary.average,
              starWeighted: summary.weighted,
              starMyRating: summary.myRating,
            });
            markFeedDirty();
          }}
        />
      ) : null}
      {post && commentOn && commentsOpen ? (
        <CommentsSheet
          postId={post.id}
          onClose={() => setCommentsOpen(false)}
          onCountChange={handleCountChange}
        />
      ) : null}
      {post && reportOpen ? (
        <ReportSheet
          onClose={() => setReportOpen(false)}
          onSubmit={async (reason, details) => {
            await reportFeedContent('feed_post', post.id, reason, details);
            patchPost(post.id, {
              myReport: {
                status: 'open',
                reason,
                createdAt: new Date().toISOString(),
                resolution: null,
                resolvedAt: null,
              },
            });
            setReportOpen(false);
            setNotice('feed.reportSuccess');
          }}
        />
      ) : null}
      {post && reportStatusOpen && post.myReport ? (
        <ReportStatusSheet report={post.myReport} onClose={() => setReportStatusOpen(false)} />
      ) : null}
      {post && editOn && editOpen ? (
        <EditCaptionSheet
          initial={post.caption ?? ''}
          onClose={() => setEditOpen(false)}
          onSave={async (caption) => {
            await editFeedCaption(post.id, caption);
            patchPost(post.id, { caption: caption.trim() || null });
            setEditOpen(false);
            markFeedDirty();
          }}
        />
      ) : null}
      {post && user && giftOn ? (
        // Video yüzeyi Android'de RN katmanlarını ezebildiği için hediye
        // sayfası ve animasyon katmanı native Modal içinde açılır.
        <Modal
          visible={giftOpen}
          transparent
          animationType="none"
          statusBarTranslucent
          onRequestClose={() => setGiftOpen(false)}
        >
          <GiftSheet
            visible={giftOpen}
            wallet={giftWallet}
            onClose={() => setGiftOpen(false)}
            onSend={handleGiftSend}
            onOpenCoinShop={() => {
              setGiftOpen(false);
              router.push({ pathname: '/wallet', params: { tab: 'packages' } });
            }}
            subtitleKey="gifts.sheet.subtitlePost"
          />
        </Modal>
      ) : null}
      {overlayGift && user ? (
        <Modal visible transparent animationType="none" statusBarTranslucent>
          <GiftOverlay
            key={overlayGift.eventId}
            event={overlayGift}
            selfId={user.id}
            onDone={() => setOverlayGift(null)}
          />
        </Modal>
      ) : null}
      {adminSheet}
    </View>
  );
}

function RailAction({
  icon,
  label,
  color = '#FFFFFF',
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.railAction}>
      <View style={styles.railIcon}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <View style={styles.railLabelWrap}>
        <AppText variant="small" style={styles.railLabel} numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

function PhotoStage({
  media,
  index,
  onIndexChange,
  width,
  height,
}: {
  media: FeedMedia[];
  index: number;
  onIndexChange: (index: number) => void;
  width: number;
  height: number;
}) {
  return (
    <ScrollView
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      onMomentumScrollEnd={(event) => {
        const next = Math.round(event.nativeEvent.contentOffset.x / width);
        if (next !== index) onIndexChange(next);
      }}
      style={{ flex: 1 }}
    >
      {media.map((item) => (
        <View key={item.id} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
          <Image
            source={{ uri: item.url }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={120}
          />
        </View>
      ))}
    </ScrollView>
  );
}

function VideoStage({ postId, uri, thumbUri }: { postId: string; uri: string; thumbUri: string | null }) {
  const { t } = useI18n();
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.4;
    // iOS'ta tampon ayarları varsayılanda bırakılır: waitsToMinimizeStalling
    // kapatılıp ileri tampon kısıtlanınca büyük uzak videolar hazır duruma
    // geçmeden poster üzerinde takılı kalıyordu. Android'de makul bir ileri
    // tampon, ilk karenin daha hızlı gelmesini sağlar.
    if (Platform.OS === 'android') {
      instance.bufferOptions = {
        preferredForwardBufferDuration: 2,
        minBufferForPlayback: 0.5,
      };
    }
    // Oynatmayı yükleme tamamlanmadan hemen başlat; yerel oynatıcı hazır
    // olur olmaz ilk kareyi gösterir, poster bu sırada üstte kalır.
    try {
      instance.play();
    } catch {
      // VideoView bağlanmadan çağrı başarısız olursa readyToPlay etkisi devralır.
    }
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const playing = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const time = useEvent(player, 'timeUpdate', null);
  const [ended, setEnded] = useState(false);
  const [duration, setDuration] = useState(0);
  // Açılışta kontrol katmanı görünmez: video doğrudan oynar, play/pause
  // düğmesi ekranı kaplamaz. Dokununca kısa süre görünür ve kendiliğinden gizlenir.
  const [controlsVisible, setControlsVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(() => resumeMap.get(postId)?.muted ?? Platform.OS === 'web');
  const initialized = useRef(false);
  const appWasPlaying = useRef(false);
  const barWidth = useRef(1);
  const ready = status.status === 'readyToPlay';
  const error = failed || status.status === 'error';
  const paused = ready && !playing.isPlaying && !ended;

  // Oynatma sürerken kontroller kısa süre sonra gizlenir.
  useEffect(() => {
    if (!controlsVisible || !playing.isPlaying) return;
    const timer = setTimeout(() => setControlsVisible(false), 2600);
    return () => clearTimeout(timer);
  }, [controlsVisible, playing.isPlaying]);

  // Video duraklatılınca kontrol çubuğu görünür kalır; play düğmesi kaybolmaz.
  useEffect(() => {
    if (!paused) return;
    const timer = setTimeout(() => setControlsVisible(true), 0);
    return () => clearTimeout(timer);
  }, [paused]);

  function seekTo(event: GestureResponderEvent) {
    if (duration <= 0) return;
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / barWidth.current));
    seekPlayer(player, ratio * duration);
    setEnded(false);
  }

  useEventListener(player, 'playToEnd', () => {
    setEnded(true);
    const entry = resumeMap.get(postId);
    resumeMap.set(postId, { position: 0, muted: entry?.muted ?? muted });
  });

  useEffect(() => {
    mutePlayer(player, muted);
  }, [player, muted]);

  useEventListener(player, 'statusChange', ({ status: nextStatus }) => {
    if (nextStatus === 'readyToPlay') {
      setDuration(player.duration || 0);
      setFailed(false);
    } else if (nextStatus === 'error') {
      setFailed(true);
    }
  });

  // İlk kare hazır olur olmaz kaldığı yerden oynat. Durum olayına ek olarak
  // hazır durumu üzerinden de tetiklenir; böylece olay kaçırılsa bile video
  // poster üzerinde takılı kalmaz.
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    const entry = resumeMap.get(postId);
    const total = player.duration || 0;
    if (entry && entry.position > 0.3 && (!total || entry.position < total - 0.6)) {
      seekPlayer(player, entry.position);
    }
    player.play();
  }, [ready, player, postId]);

  // Poster ve oynatıcı aynı anda hazırlanır; oynatıcı ilk kareyi çizene kadar
  // poster üstte kalır. Ekstra yükleme göstergesi yoktur.
  useEffect(() => {
    if (!ready && player.status === 'loading') {
      try {
        player.play();
      } catch {
        // henüz tutamaç yoksa yukarıdaki ready etkisi devralır
      }
    }
  }, [ready, player]);

  const retryPlayback = useCallback(() => {
    setFailed(false);
    initialized.current = false;
    player.replace(uri);
  }, [player, uri]);

  useEffect(() => {
    if (time && duration > 0 && !ended) {
      resumeMap.set(postId, { position: time.currentTime, muted });
    }
  }, [time, duration, ended, postId, muted]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        player.pause();
      };
    }, [player])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        appWasPlaying.current = player.playing;
        player.pause();
      } else if (appWasPlaying.current && !ended) {
        player.play();
      }
    });
    return () => sub.remove();
  }, [player, ended]);

  useEffect(
    () => () => {
      resumeMap.set(postId, {
        position: ended ? 0 : Math.max(0, player.currentTime),
        muted,
      });
    },
    [player, postId, ended, muted]
  );

  const current = ended ? 0 : (time?.currentTime ?? 0);
  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  function togglePlayback() {
    if (ended) {
      setEnded(false);
      player.replay();
      return;
    }
    if (player.playing) player.pause();
    else player.play();
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={false}
        contentFit="contain"
      />

      {thumbUri && !ready && !error ? (
        <Image
          source={{ uri: thumbUri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          pointerEvents="none"
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing.isPlaying ? t('feed.pause') : t('feed.play')}
        onPress={() => setControlsVisible((value) => !value)}
        style={StyleSheet.absoluteFill}
      />

      {controlsVisible || paused || ended ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View style={styles.centerControls} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={playing.isPlaying ? t('feed.pause') : t('feed.play')}
              onPress={togglePlayback}
              style={styles.playButton}
            >
              <Ionicons
                name={ended ? 'refresh' : playing.isPlaying ? 'pause' : 'play'}
                size={30}
                color="#FFFFFF"
              />
            </Pressable>
          </View>

          <View style={styles.bottomControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={muted ? t('feed.unmute') : t('feed.mute')}
              onPress={() => setMuted((value) => !value)}
              style={styles.smallRound}
            >
              <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#FFFFFF" />
            </Pressable>
            <AppText variant="small" style={{ color: '#FFFFFF', fontSize: 11 }}>
              {formatTime(current)}
            </AppText>
            <Pressable
              accessibilityRole="adjustable"
              accessibilityLabel={t('feed.progress')}
              onLayout={(event) => {
                barWidth.current = Math.max(1, event.nativeEvent.layout.width);
              }}
              onPress={seekTo}
              style={styles.progressTrack}
            >
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </Pressable>
            <AppText variant="small" style={{ color: '#FFFFFF', fontSize: 11 }}>
              {formatTime(duration)}
            </AppText>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.centerControls}>
          <View style={styles.playbackError}>
            <Ionicons name="alert-circle-outline" size={30} color="#FFFFFF" />
            <AppText variant="small" style={{ color: '#FFFFFF', textAlign: 'center' }}>
              {t('messages.videoError')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('feed.retry')}
              onPress={retryPlayback}
              style={styles.retryPill}
            >
              <Ionicons name="refresh" size={14} color="#FFFFFF" />
              <AppText variant="small" style={{ color: '#FFFFFF', fontWeight: '600' }}>
                {t('feed.retry')}
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function CommentsSheet({
  postId,
  onClose,
  onCountChange,
}: {
  postId: string;
  onClose: () => void;
  onCountChange: (count: number) => void;
}) {
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const cachedComments = commentsCache.get(postId);
  const [comments, setComments] = useState<FeedComment[]>(cachedComments ?? []);
  const [loading, setLoading] = useState(!cachedComments);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const [sending, setSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const clientKey = useRef(newClientKey());
  const listRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => setKeyboardHeight(event.endCoordinates.height));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const reload = useCallback(async () => {
    if (!commentsCache.has(postId)) setLoading(true);
    setError(null);
    try {
      const items = await fetchFeedComments(postId);
      writeCommentsCache(postId, items);
      setComments(items);
      onCountChange(items.length);
    } catch (caught) {
      setError(caught instanceof DataError ? caught.messageKey : 'feed.errors.load');
    } finally {
      setLoading(false);
    }
  }, [postId, onCountChange]);

  useEffect(() => {
    let active = true;
    fetchFeedComments(postId)
      .then((items) => {
        if (!active) return;
        writeCommentsCache(postId, items);
        setComments(items);
        onCountChange(items.length);
      })
      .catch((caught) => {
        if (!active) return;
        setError(caught instanceof DataError ? caught.messageKey : 'feed.errors.load');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [postId, onCountChange]);

  const groups = useMemo(() => {
    const roots = comments.filter((comment) => !comment.parentId);
    return roots.map((root) => ({
      root,
      replies: comments.filter((comment) => comment.parentId === root.id),
    }));
  }, [comments]);

  async function submit() {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await addFeedComment(postId, text, replyTo?.id ?? null, clientKey.current);
      setBody('');
      setReplyTo(null);
      clientKey.current = newClientKey();
      await reload();
    } catch (caught) {
      Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.comment').messageKey));
    } finally {
      setSending(false);
    }
  }

  function removeComment(comment: FeedComment) {
    Alert.alert(t('feed.deleteCommentTitle'), t('feed.deleteCommentBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteFeedComment(comment.id)
            .then(() => reload())
            .catch((caught) =>
              Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.delete').messageKey))
            );
        },
      },
    ]);
  }

  const sheetHeight = Math.max(
    300,
    Math.round(Math.min(height * 0.9, height - (Platform.OS === 'ios' ? keyboardHeight : 0) - insets.top - 16))
  );

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior="padding"
        >
          <View
            style={{
              height: sheetHeight,
              maxHeight: '100%',
              backgroundColor: colors.background,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              overflow: 'hidden',
            }}
          >
            <View style={styles.sheetHandle} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('feed.comments')}
              </AppText>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              ref={listRef}
              style={{ flex: 1 }}
              contentContainerStyle={{
                flexGrow: 1,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.xs,
                paddingBottom: spacing.md,
                gap: spacing.md,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            >
              {loading ? (
                <ActivityIndicator color={colors.accent} style={{ paddingVertical: spacing.lg }} />
              ) : error ? (
                <Pressable onPress={() => void reload()} style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                  <AppText variant="caption" color={colors.danger}>
                    {t(error)}
                  </AppText>
                </Pressable>
              ) : groups.length === 0 ? (
                <AppText variant="caption" color={colors.muted} style={{ paddingVertical: spacing.lg, textAlign: 'center' }}>
                  {t('feed.noComments')}
                </AppText>
              ) : (
                groups.map(({ root, replies }) => (
                  <View key={root.id} style={{ gap: spacing.md }}>
                    <CommentRow comment={root} onReply={() => setReplyTo(root)} onDelete={() => removeComment(root)} />
                    {replies.map((reply) => (
                      <View key={reply.id} style={{ paddingStart: 42 }}>
                        <CommentRow
                          comment={reply}
                          onReply={() => setReplyTo(root)}
                          onDelete={() => removeComment(reply)}
                          compact
                        />
                      </View>
                    ))}
                  </View>
                ))
              )}
            </ScrollView>

            {replyTo ? (
              <View style={styles.replyChip}>
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }} numberOfLines={1}>
                  @{replyTo.username} · {t('feed.replying')}
                </AppText>
                <Pressable hitSlop={8} onPress={() => setReplyTo(null)}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              </View>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: spacing.sm,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.sm,
                paddingBottom: keyboardHeight > 0 ? spacing.sm : Math.max(insets.bottom, 10),
              }}
            >
              <View
                style={{
                  flex: 1,
                  minHeight: 42,
                  justifyContent: 'center',
                  backgroundColor: colors.surface,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.lg,
                }}
              >
                <TextInput
                  value={body}
                  onChangeText={setBody}
                  placeholder={replyTo ? t('feed.replyPlaceholder', { name: replyTo.username }) : t('feed.commentPlaceholder')}
                  placeholderTextColor={colors.muted}
                  multiline
                  maxLength={1000}
                  style={{
                    fontSize: 15,
                    color: colors.text,
                    maxHeight: 96,
                    paddingTop: 10,
                    paddingBottom: 10,
                    paddingHorizontal: 0,
                    textAlign: isRTL ? 'right' : 'left',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  }}
                  onFocus={() => {
                    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 250);
                  }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                disabled={!body.trim() || sending}
                onPress={() => void submit()}
                style={{ paddingVertical: 10, paddingHorizontal: spacing.xs }}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppText
                    variant="body"
                    color={body.trim() ? colors.accent : colors.muted}
                    style={{ fontWeight: '600' }}
                  >
                    {t('feed.share')}
                  </AppText>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function CommentRow({
  comment,
  onReply,
  onDelete,
  compact = false,
}: {
  comment: FeedComment;
  onReply: () => void;
  onDelete: () => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const commentVip = useVipFlags(comment.userId);
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Avatar uri={comment.avatarUrl} name={comment.username} size={compact ? 26 : 32} userId={comment.userId} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText variant="body" style={{ fontSize: 14, lineHeight: 19, fontWeight: '600' }}>
            @{comment.username}
          </AppText>
          {commentVip.isVip ? <VipBadge size="xs" /> : null}
        </View>
        <AppText variant="body" style={{ fontSize: 14, lineHeight: 19 }}>
          {comment.body}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
          <Pressable hitSlop={8} onPress={onReply}>
            <AppText variant="small" color={colors.muted} style={{ fontSize: 12 }}>
              {t('feed.reply')}
            </AppText>
          </Pressable>
          {comment.isOwner ? (
            <Pressable hitSlop={8} onPress={onDelete}>
              <AppText variant="small" color={colors.danger} style={{ fontSize: 12 }}>
                {t('common.delete')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function ReportSheet({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (reason: string, details: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  async function submit() {
    if (!reason || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(reason, details);
    } catch (caught) {
      setError(toFeedError(caught, 'feed.errors.report').messageKey);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior="padding"
        >
          <View
            style={{
              backgroundColor: colors.background,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              maxHeight: '82%',
              overflow: 'hidden',
            }}
          >
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={{
                padding: spacing.lg,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
                gap: spacing.sm,
              }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <AppText variant="heading">{t('feed.reportTitle')}</AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('feed.reportBody')}
              </AppText>
              <View style={{ gap: 4 }}>
                {REPORT_REASONS.map((item) => (
                  <Pressable
                    key={item.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: reason === item.value }}
                    onPress={() => setReason(item.value)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingVertical: 10,
                      paddingHorizontal: spacing.sm,
                      borderRadius: radius.md,
                      backgroundColor: reason === item.value ? colors.accentSoft : 'transparent',
                    }}
                  >
                    <Ionicons
                      name={reason === item.value ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={reason === item.value ? colors.accent : colors.muted}
                    />
                    <AppText variant="caption" style={{ flex: 1 }}>
                      {t(item.labelKey)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <Input
                value={details}
                onChangeText={setDetails}
                placeholder={t('feed.reportDetails')}
                multiline
                maxLength={500}
                style={{ height: 76, textAlignVertical: 'top', paddingTop: 12 }}
                onFocus={() => {
                  // Klavye açılınca açıklama alanı ve gönder düğmesi görünür kalsın.
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
                }}
              />
              {error ? (
                <AppText variant="small" color={colors.danger}>
                  {t(error)}
                </AppText>
              ) : null}
              <Button label={t('feed.reportSubmit')} loading={busy} disabled={!reason} onPress={() => void submit()} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function ReportStatusSheet({ report, onClose }: { report: FeedMyReport; onClose: () => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const pending = report.status === 'open' || report.status === 'reviewing';
  const muted = report.status === 'dismissed';
  const reasonEntry = REPORT_REASONS.find((item) => item.value === report.reason);
  const accent = pending ? '#E5484D' : muted ? colors.muted : colors.accent;
  const icon = pending ? 'time' : muted ? 'checkmark-circle' : 'shield-checkmark';

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View
          style={{
            marginTop: 'auto',
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            padding: spacing.lg,
            paddingBottom: Math.max(insets.bottom, spacing.lg),
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText variant="heading" style={{ flex: 1 }}>
              {t('feed.reportStatus.title')}
            </AppText>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.lg,
              backgroundColor: pending ? 'rgba(229,72,77,0.1)' : colors.surface,
            }}
          >
            <Ionicons name={icon} size={26} color={accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {t(REPORT_STATUS_KEYS[report.status])}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('feed.reportStatus.hint')}
              </AppText>
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
            <ReportStatusRow
              label={t('feed.reportStatus.reasonLabel')}
              value={reasonEntry ? t(reasonEntry.labelKey) : report.reason}
            />
            <ReportStatusRow label={t('feed.reportStatus.dateLabel')} value={reportDate(report.createdAt)} />
            {report.resolution ? (
              <ReportStatusRow label={t('feed.reportStatus.resolutionLabel')} value={report.resolution} />
            ) : null}
          </View>

          <Button label={t('common.close')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function ReportStatusRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
      <AppText variant="small" color={colors.textSecondary} style={{ width: 120 }}>
        {label}
      </AppText>
      <AppText variant="caption" style={{ flex: 1 }}>
        {value || '—'}
      </AppText>
    </View>
  );
}

function EditCaptionSheet({
  initial,
  onClose,
  onSave,
}: {
  initial: string;
  onClose: () => void;
  onSave: (caption: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave(value);
    } catch (caught) {
      setError(toFeedError(caught, 'feed.errors.edit').messageKey);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            padding: spacing.lg,
            paddingBottom: Math.max(insets.bottom, spacing.lg),
            gap: spacing.sm,
          }}
        >
          <AppText variant="heading">{t('feed.editCaption')}</AppText>
          <Input
            value={value}
            onChangeText={setValue}
            placeholder={t('feed.captionPlaceholder')}
            multiline
            maxLength={2200}
            style={{ height: 110, textAlignVertical: 'top', paddingTop: 12 }}
          />
          {error ? (
            <AppText variant="small" color={colors.danger}>
              {t(error)}
            </AppText>
          ) : null}
          <Button label={t('common.save')} loading={busy} onPress={() => void save()} />
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
  roundButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railAvatar: {
    padding: 3,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  railAction: {
    alignItems: 'center',
    gap: 4,
  },
  railIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  railLabelWrap: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  railLabel: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  reviewRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(180,120,0,0.85)',
  },
  reportRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  reportRibbonDanger: {
    backgroundColor: 'rgba(200,32,48,0.9)',
  },
  reportRibbonMuted: {
    backgroundColor: 'rgba(82,82,91,0.9)',
  },
  centerControls: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playbackError: {
    alignItems: 'center',
    gap: 10,
    maxWidth: 260,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  bottomControls: {
    position: 'absolute',
    start: 14,
    end: 14,
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallRound: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    flex: 1,
    height: 18,
    justifyContent: 'center',
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
    minWidth: 2,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  replyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  })
);
