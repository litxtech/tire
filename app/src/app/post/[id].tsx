import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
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
import { UserName } from '@/features/nameBadges/components/UserName';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCoinWallet } from '@/features/coins/api';
import type { CoinWallet } from '@/features/coins/types';
import {
  addFeedComment,
  deleteFeedComment,
  deleteFeedPost,
  editFeedCaption,
  editFeedComment,
  fetchFeedComments,
  fetchFeedPost,
  fetchMyDiscoverCover,
  recordFeedView,
  reportFeedContent,
  setDiscoverCover,
  setFeedCommentLike,
  setFeedLike,
  toFeedError,
} from '@/features/feed/api';
import { notifyDiscoverCoverChanged } from '@/features/discover/cache';
import { hideFeedWindow, useFeedAdminAccess } from '@/features/feed/adminAccess';
import { FeedAdminSheet } from '@/features/feed/components/FeedAdminSheet';
import { readFeedPaneCache } from '@/features/feed/paneCache';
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
import { LinkedText } from '@/features/messages/components/LinkedText';
import { MentionSuggestions } from '@/features/mentions/MentionSuggestions';
import {
  applyMention,
  caretAfterEdit,
  filterMentionCandidates,
  findActiveMention,
  type MentionCandidate,
} from '@/features/mentions/core';
import { useMentionUserSearch } from '@/features/mentions/useMentionUserSearch';
import { formatCommentTime } from '@/features/feed/commentTime';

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

function firstMediaPreviewUri(post: FeedPost | null): string | null {
  const media = post && post.status !== 'removed' ? post.media[0] ?? null : null;
  if (!media) return null;
  return media.kind === 'video' ? media.thumbUrl : media.url;
}

export default function PostViewerScreen() {
  return (
    <FeatureGuard feature="post.detail_screen" fallback="/">
      <PostViewerScreenInner />
    </FeatureGuard>
  );
}

function PostViewerScreenInner() {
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
  // Komşu katmanlar sayfa değişiminden bir kare sonra güncellenir: aksi halde
  // kaydırma tamamlanırken yeni komşu görseli hedefin yerine bir an görünüp
  // hemen kayboluyordu.
  const [previewIndex, setPreviewIndex] = useState(index);

  const [fetched, setFetched] = useState<FeedPost | null>(null);
  // Izgaradan açıldıysa sıradaki gönderiler zaten akış önbelleğinde hazır:
  // dikey kaydırmada ekran boşalmasın, her karede ağ beklemesin.
  const [postCache, setPostCache] = useState<Record<string, FeedPost>>(() => {
    const snapshot = readFeedPaneCache(user?.id);
    if (!snapshot || snapshot.items.length === 0) return {};
    const queue = new Set(idList);
    const initial: Record<string, FeedPost> = {};
    for (const item of snapshot.items) {
      if (queue.has(item.id)) initial[item.id] = item;
    }
    return initial;
  });
  const pendingFetchesRef = useRef<Set<string>>(new Set());
  const [errorState, setErrorState] = useState<{ id: string; key: TranslationKey } | null>(null);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(() => optionalParam(params.comments) === '1');
  const [starOpen, setStarOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportStatusOpen, setReportStatusOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  // Sayfa değişimi karesinde yeni medya çizilene kadar önceki karenin
  // görüntüsünü üstte tut; böylece siyah/boş kare oluşmaz.
  const [handoff, setHandoff] = useState<{ id: string; uri: string } | null>(null);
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

  // Komşu gönderileri (başa/sona sarmalı) birkaç adım önceden yükle:
  // hızlı üst üste kaydırmalarda bile hedef gönderi hazır olsun.
  useEffect(() => {
    const count = idList.length;
    if (count < 2) return;
    const offsets = [-2, -1, 1, 2];
    for (const offset of offsets) {
      if (count === 2 && Math.abs(offset) === 2) continue;
      if (count === 3 && Math.abs(offset) === 2) continue;
      const neighborId = idList[(((index + offset) % count) + count) % count];
      if (!neighborId || postCache[neighborId] || pendingFetchesRef.current.has(neighborId)) continue;
      pendingFetchesRef.current.add(neighborId);
      fetchFeedPost(neighborId)
        .then((data) => setPostCache((prev) => (prev[neighborId] ? prev : { ...prev, [neighborId]: data })))
        .catch(() => {})
        .finally(() => {
          pendingFetchesRef.current.delete(neighborId);
        });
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

  const loopCount = idList.length;
  const nextNeighborPost =
    loopCount > 1 ? postCache[idList[(index + 1) % loopCount]] ?? null : null;
  const prevNeighborPost =
    loopCount > 1 ? postCache[idList[(index - 1 + loopCount) % loopCount]] ?? null : null;
  const nextPreviewPost =
    loopCount > 1 ? postCache[idList[(previewIndex + 1) % loopCount]] ?? null : null;
  const prevPreviewPost =
    loopCount > 1 ? postCache[idList[(previewIndex - 1 + loopCount) % loopCount]] ?? null : null;

  // Komşu medyaları belleğe önceden çöz: kaydırmada ilk kare anında görünsün.
  useEffect(() => {
    const uris = [prevNeighborPost, nextNeighborPost]
      .map(firstMediaPreviewUri)
      .filter((uri): uri is string => Boolean(uri));
    if (uris.length === 0) return;
    void Image.prefetch([...new Set(uris)], 'memory-disk').catch(() => undefined);
  }, [prevNeighborPost, nextNeighborPost]);

  // Handoff görüntüsü medya hazır olmazsa sonsuza kadar ekranda kalmasın.
  useEffect(() => {
    if (!handoff) return undefined;
    const timer = setTimeout(() => {
      setHandoff((current) => (current === handoff ? null : current));
    }, 700);
    return () => clearTimeout(timer);
  }, [handoff]);

  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));
  const transitioningRef = useRef(false);
  const pendingSwapRef = useRef(false);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const dragAxisRef = useRef<'x' | 'y' | null>(null);
  const dragStartRef = useRef({ dx: 0, dy: 0 });

  // Dikey geçişte sıradaki/önceki gönderinin medyası alttan/üstten akar;
  // böylece parmak hareketi sırasında siyah boşluk ve sıçrama görünmez.
  const nextTranslate = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [-height, 0, height],
        outputRange: [0, height, height * 2],
      }),
    [height, translateY]
  );
  const prevTranslate = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [-height, 0, height],
        outputRange: [-height * 2, -height, 0],
      }),
    [height, translateY]
  );

  useEffect(
    () => () => {
      animationRef.current?.stop();
    },
    []
  );

  // Sayfa değişimi React'e yansıyıp yeni medya gerçekten çizilene kadar
  // bekle (iki kare): imleç ancak ondan sonra sıfırlanır. Böylece eski sayfa
  // bir an görünüp kaybolmaz; bekleme süresince hedefin önizlemesi ekranda
  // kalır. Yeni komşular da aynı anda güncellenir, geçiş kilidi açılır.
  useEffect(() => {
    if (!pendingSwapRef.current) return undefined;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (!pendingSwapRef.current) return;
        pendingSwapRef.current = false;
        translateY.setValue(0);
        setPreviewIndex(index);
        transitioningRef.current = false;
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [index, translateY]);

  const handleCountChange = useCallback(
    (count: number) => {
      patchPost(activeId, { commentCount: count });
    },
    [activeId, patchPost]
  );

  const clearActiveHandoff = useCallback(() => {
    setHandoff((current) => (current && current.id === activeId ? null : current));
  }, [activeId]);

  const snapBack = useCallback(
    (velocityY = 0, velocityX = 0) => {
      if (transitioningRef.current) return;
      transitioningRef.current = true;
      const clampVelocity = (value: number) => Math.max(-3200, Math.min(3200, value * 1000));
      const animation = Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          velocity: clampVelocity(velocityY),
          stiffness: 320,
          damping: 35,
          mass: 1,
          overshootClamping: true,
          restDisplacementThreshold: 0.5,
          restSpeedThreshold: 20,
          useNativeDriver: true,
        }),
        Animated.spring(translateX, {
          toValue: 0,
          velocity: clampVelocity(velocityX),
          stiffness: 320,
          damping: 35,
          mass: 1,
          overshootClamping: true,
          restDisplacementThreshold: 0.5,
          restSpeedThreshold: 20,
          useNativeDriver: true,
        }),
      ]);
      animationRef.current = animation;
      animation.start(() => {
        animationRef.current = null;
        transitioningRef.current = false;
      });
    },
    [translateX, translateY]
  );

  const advancePage = useCallback(
    (step: number, velocityY: number) => {
      if (transitioningRef.current || loopCount < 2) return;
      const target = (((index + step) % loopCount) + loopCount) % loopCount;
      const toValue = step > 0 ? -height : height;
      transitioningRef.current = true;
      const animation = Animated.spring(translateY, {
        toValue,
        velocity: Math.max(-3200, Math.min(3200, velocityY * 1000)),
        stiffness: 250,
        damping: 33,
        mass: 1,
        overshootClamping: true,
        restDisplacementThreshold: 0.5,
        restSpeedThreshold: 20,
        useNativeDriver: true,
      });
      animationRef.current = animation;
      animation.start(({ finished }) => {
        animationRef.current = null;
        if (!finished) {
          transitioningRef.current = false;
          return;
        }
        const targetPost = step > 0 ? nextNeighborPost : prevNeighborPost;
        const targetUri = firstMediaPreviewUri(targetPost);
        setHandoff(targetUri ? { id: idList[target], uri: targetUri } : null);
        pendingSwapRef.current = true;
        setMediaIndex(0);
        setNotice(null);
        setIndex(target);
        translateX.setValue(0);
      });
    },
    [
      height,
      idList,
      index,
      loopCount,
      nextNeighborPost,
      prevNeighborPost,
      translateX,
      translateY,
    ]
  );

  // Ref'ler yalnızca dokunuş geri çağrılarında okur, render sırasında değil.
  const panResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => {
          if (transitioningRef.current) return false;
          const absX = Math.abs(gesture.dx);
          const absY = Math.abs(gesture.dy);
          if (absY > 10 && absY > absX * 1.2) return true;
          return Boolean(isVideo) && gesture.dx > 14 && absX > absY * 1.4;
        },
        onPanResponderGrant: (_event, gesture) => {
          dragAxisRef.current = Math.abs(gesture.dy) >= Math.abs(gesture.dx) ? 'y' : 'x';
          dragStartRef.current = { dx: gesture.dx, dy: gesture.dy };
        },
        onPanResponderMove: (_event, gesture) => {
          if (dragAxisRef.current === 'y') {
            const raw = gesture.dy - dragStartRef.current.dy;
            const limit = height;
            const softened =
              Math.abs(raw) <= limit
                ? raw
                : Math.sign(raw) * (limit + (Math.abs(raw) - limit) * 0.18);
            translateY.setValue(loopCount > 1 ? softened : softened * 0.35);
          } else if (dragAxisRef.current === 'x' && isVideo) {
            translateX.setValue(Math.max(0, gesture.dx - dragStartRef.current.dx));
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          const axis = dragAxisRef.current;
          dragAxisRef.current = null;
          if (axis === 'y') {
            const dy = gesture.dy - dragStartRef.current.dy;
            if (loopCount > 1) {
              const projected = dy + gesture.vy * 160;
              const threshold = Math.max(56, Math.min(96, height * 0.11));
              if (projected <= -threshold) {
                advancePage(1, gesture.vy);
                return;
              }
              if (projected >= threshold) {
                advancePage(-1, gesture.vy);
                return;
              }
            }
            snapBack(gesture.vy, 0);
            return;
          }
          const dx = gesture.dx - dragStartRef.current.dx;
          if (isVideo && (dx > 96 || gesture.vx > 0.65)) {
            transitioningRef.current = true;
            const animation = Animated.timing(translateX, {
              toValue: width,
              duration: 180,
              useNativeDriver: true,
            });
            animationRef.current = animation;
            animation.start(({ finished }) => {
              animationRef.current = null;
              if (!finished) {
                transitioningRef.current = false;
                return;
              }
              router.back();
            });
          } else {
            snapBack(0, gesture.vx);
          }
        },
        onPanResponderTerminate: () => {
          dragAxisRef.current = null;
          snapBack(0, 0);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [advancePage, height, isVideo, loopCount, router, snapBack, translateX, translateY, width]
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
              accessibilityLabel={t('adminActions.title')}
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
      {loopCount > 1 ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { transform: [{ translateY: prevTranslate }] }]}
          >
            <NeighborPreview post={prevPreviewPost} width={width} height={height} />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { transform: [{ translateY: nextTranslate }] }]}
          >
            <NeighborPreview post={nextPreviewPost} width={width} height={height} />
          </Animated.View>
        </>
      ) : null}
      <Animated.View
        style={{ flex: 1, backgroundColor: '#000', transform: [{ translateX }, { translateY }] }}
        {...panResponder.panHandlers}
      >
        {isVideo ? (
          <VideoStage
            key={`${activeId}-${stageUri}`}
            postId={activeId}
            uri={stageUri}
            thumbUri={stageThumb}
            onReady={clearActiveHandoff}
          />
        ) : stageMedia ? (
          <PhotoStage
            key={`${activeId}-photo`}
            media={stageMedia}
            index={mediaIndex}
            onIndexChange={setMediaIndex}
            onFirstReady={clearActiveHandoff}
            width={width}
            height={height}
          />
        ) : (
          <Image
            source={{ uri: stageUri }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={0}
          />
        )}

        {handoff && handoff.id === activeId ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: handoff.uri }}
              style={{ width, height }}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={0}
            />
          </View>
        ) : null}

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
                <UserName
                  name={`@${post.username}`}
                  userId={post.userId}
                  surface="feed"
                  badgeSize="xs"
                  variant="caption"
                  color="#FFFFFF"
                  numberOfLines={1}
                  gap={4}
                  style={{ color: '#FFFFFF', fontWeight: '600' }}
                  rowStyle={{ minWidth: 0 }}
                  trailing={postVip.isVip ? <VipBadge size="xs" /> : null}
                />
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
              accessibilityLabel={t('adminActions.title')}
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
          postAuthor={{ userId: post.userId, username: post.username, avatarUrl: post.avatarUrl }}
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

function NeighborPreview({
  post,
  width,
  height,
}: {
  post: FeedPost | null;
  width: number;
  height: number;
}) {
  const uri = firstMediaPreviewUri(post);
  if (!uri) return <View style={{ width, height, backgroundColor: '#000' }} />;
  return (
    <View style={{ width, height, backgroundColor: '#000' }}>
      <Image
        source={{ uri }}
        style={{ width, height }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
      />
    </View>
  );
}

function PhotoStage({
  media,
  index,
  onIndexChange,
  onFirstReady,
  width,
  height,
}: {
  media: FeedMedia[];
  index: number;
  onIndexChange: (index: number) => void;
  onFirstReady?: () => void;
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
      {media.map((item, itemIndex) => (
        <View key={item.id} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
          <Image
            source={{ uri: item.url }}
            style={{ width, height }}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={0}
            onLoad={itemIndex === 0 ? onFirstReady : undefined}
          />
        </View>
      ))}
    </ScrollView>
  );
}

function VideoStage({
  postId,
  uri,
  thumbUri,
  onReady,
}: {
  postId: string;
  uri: string;
  thumbUri: string | null;
  onReady?: () => void;
}) {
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
      onReady?.();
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
        onFirstFrameRender={onReady}
      />

      {thumbUri && !ready && !error ? (
        <Image
          source={{ uri: thumbUri }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={0}
          onLoad={onReady}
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
  postAuthor,
  onClose,
  onCountChange,
}: {
  postId: string;
  /** Yorum girişinde `@` önerilerine ilk sırada giren gönderi sahibi. */
  postAuthor: { userId: string; username: string; avatarUrl: string | null } | null;
  onClose: () => void;
  onCountChange: (count: number) => void;
}) {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const cachedComments = commentsCache.get(postId);
  const [comments, setComments] = useState<FeedComment[]>(cachedComments ?? []);
  const [loading, setLoading] = useState(!cachedComments);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [body, setBody] = useState('');
  /** Yorum girişindeki imleç; aktif `@etiket` sorgusunu bulmak için. */
  const [caret, setCaret] = useState(0);
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const [sending, setSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const clientKey = useRef(newClientKey());
  const listRef = useRef<ScrollViewInstance>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const caretRef = useRef(0);
  const likeBusy = useRef(new Set<string>());

  // Yorum listesi (beğeni/düzenleme/silme farkları dahil) önbelleğe anında yazılır;
  // panel kapanıp açıldığında güncel hâli beklemeden görünür. İlk açılışta boş
  // liste yazılmaz; sunucu yanıtı gelene kadar yükleme durumu korunur.
  useEffect(() => {
    if (comments.length > 0 || commentsCache.has(postId)) {
      writeCommentsCache(postId, comments);
    }
  }, [postId, comments]);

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

  /**
   * Yorum @etiketleme: gönderi sahibi ve yorumcular sorgusuz önerilir; yazılan
   * adla eşleşen diğer aktif hesaplar `useMentionUserSearch` üzerinden eklenir.
   * Kendi hesabımız önerilmez.
   */
  const localMentionCandidates = useMemo<MentionCandidate[]>(() => {
    const map = new Map<string, MentionCandidate>();
    const add = (
      id: string,
      username: string,
      avatarUrl: string | null
    ) => {
      if (!id || !username || id === viewerId || map.has(id)) return;
      map.set(id, { id, username, displayName: null, avatarUrl });
    };
    if (postAuthor) add(postAuthor.userId, postAuthor.username, postAuthor.avatarUrl);
    for (const comment of comments) {
      add(comment.userId, comment.username, comment.avatarUrl);
    }
    return Array.from(map.values());
  }, [postAuthor, comments, viewerId]);
  const activeMention = useMemo(() => findActiveMention(body, caret), [body, caret]);
  const mentionSearch = useMentionUserSearch(
    activeMention?.query ?? '',
    Boolean(activeMention),
    viewerId
  );
  const mergedMentionCandidates = useMemo(() => {
    const map = new Map<string, MentionCandidate>();
    for (const candidate of localMentionCandidates) map.set(candidate.id, candidate);
    for (const candidate of mentionSearch.items) {
      if (!map.has(candidate.id)) map.set(candidate.id, candidate);
    }
    return Array.from(map.values());
  }, [localMentionCandidates, mentionSearch.items]);
  const mentionMatches = useMemo(
    () =>
      activeMention
        ? filterMentionCandidates(mergedMentionCandidates, activeMention.query, 6)
        : [],
    [activeMention, mergedMentionCandidates]
  );

  /** Yorum metnindeki değişiklikte imleci tahmin edip `@sorgu`yu güncel tutar. */
  function handleBodyChange(next: string) {
    const nextCaret = caretAfterEdit(body, next, caretRef.current);
    setBody(next);
    caretRef.current = nextCaret;
    setCaret(nextCaret);
  }

  /** Öneriden seçilen kullanıcıyı aktif `@sorgu` yerine yazar. */
  function insertMention(candidate: MentionCandidate) {
    if (!activeMention) return;
    const next = applyMention(body, activeMention, candidate.username);
    setBody(next.text);
    caretRef.current = next.caret;
    setCaret(next.caret);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelection(next.caret, next.caret);
    });
  }

  async function submit() {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      // Yanıta yanıt da kök yoruma bağlanır; sunucu iki seviyeden fazlasını kabul etmez.
      const parentId = replyTo ? (replyTo.parentId ?? replyTo.id) : null;
      await addFeedComment(postId, text, parentId, clientKey.current);
      setBody('');
      caretRef.current = 0;
      setCaret(0);
      setReplyTo(null);
      clientKey.current = newClientKey();
      await reload();
    } catch (caught) {
      Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.comment').messageKey));
    } finally {
      setSending(false);
    }
  }

  async function toggleCommentLike(comment: FeedComment) {
    if (likeBusy.current.has(comment.id)) return;
    likeBusy.current.add(comment.id);
    const nextLiked = !comment.likedByMe;
    setComments((prev) =>
      prev.map((item) =>
        item.id === comment.id
          ? { ...item, likedByMe: nextLiked, likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)) }
          : item
      )
    );
    try {
      const result = await setFeedCommentLike(comment.id, nextLiked);
      setComments((prev) =>
        prev.map((item) =>
          item.id === comment.id ? { ...item, likedByMe: result.liked, likeCount: result.likeCount } : item
        )
      );
    } catch (caught) {
      setComments((prev) =>
        prev.map((item) =>
          item.id === comment.id
            ? { ...item, likedByMe: comment.likedByMe, likeCount: comment.likeCount }
            : item
        )
      );
      Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.like').messageKey));
    } finally {
      likeBusy.current.delete(comment.id);
    }
  }

  async function editComment(comment: FeedComment, text: string): Promise<boolean> {
    try {
      const result = await editFeedComment(comment.id, text);
      setComments((prev) =>
        prev.map((item) =>
          item.id === comment.id ? { ...item, body: result.body, editedAt: result.editedAt } : item
        )
      );
      return true;
    } catch (caught) {
      Alert.alert(t('feed.errorTitle'), t(toFeedError(caught, 'feed.errors.commentEdit').messageKey));
      return false;
    }
  }

  function openCommentProfile(comment: FeedComment) {
    onClose();
    prefetchPublicProfile({ id: comment.userId, username: comment.username });
    router.push({ pathname: '/u/[username]', params: { username: comment.username, id: comment.userId } });
  }

  function removeComment(comment: FeedComment) {
    Alert.alert(t('feed.deleteCommentTitle'), t('feed.deleteCommentBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteFeedComment(comment.id)
            .then(() => {
              setReplyTo((current) =>
                current && (current.id === comment.id || current.parentId === comment.id) ? null : current
              );
              return reload();
            })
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
                    <CommentRow
                      comment={root}
                      onReply={() => setReplyTo(root)}
                      onDelete={() => removeComment(root)}
                      onLike={() => void toggleCommentLike(root)}
                      onEdit={(text) => editComment(root, text)}
                      onOpenProfile={() => openCommentProfile(root)}
                    />
                    {replies.map((reply) => (
                      <View key={reply.id} style={{ paddingStart: 42 }}>
                        <CommentRow
                          comment={reply}
                          onReply={() => setReplyTo(reply)}
                          onDelete={() => removeComment(reply)}
                          onLike={() => void toggleCommentLike(reply)}
                          onEdit={(text) => editComment(reply, text)}
                          onOpenProfile={() => openCommentProfile(reply)}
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

            {activeMention && (mentionMatches.length > 0 || mentionSearch.loading) ? (
              <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
                <MentionSuggestions
                  candidates={mentionMatches}
                  loading={mentionSearch.loading}
                  onSelect={insertMention}
                />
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
                  ref={inputRef}
                  value={body}
                  onChangeText={handleBodyChange}
                  onSelectionChange={(event) => {
                    const nextCaret = event.nativeEvent.selection.end;
                    caretRef.current = nextCaret;
                    if (nextCaret !== caret) setCaret(nextCaret);
                  }}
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
  onLike,
  onEdit,
  onOpenProfile,
  compact = false,
}: {
  comment: FeedComment;
  onReply: () => void;
  onDelete: () => void;
  onLike: () => void;
  onEdit: (text: string) => Promise<boolean>;
  onOpenProfile: () => void;
  compact?: boolean;
}) {
  const { t, formatDateTime } = useI18n();
  const commentVip = useVipFlags(comment.userId);
  const timeLabel = formatCommentTime(comment.createdAt, t, formatDateTime);
  const metaLabel = [timeLabel, comment.editedAt ? t('feed.edited') : null]
    .filter(Boolean)
    .join(' · ');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [saving, setSaving] = useState(false);

  function startEdit() {
    setDraft(comment.body);
    setEditing(true);
  }

  async function saveEdit() {
    const text = draft.trim();
    if (!text || saving) return;
    if (text === comment.body) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await onEdit(text);
    setSaving(false);
    if (ok) setEditing(false);
  }

  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Avatar
        uri={comment.avatarUrl}
        name={comment.username}
        size={compact ? 26 : 32}
        userId={comment.userId}
        onPress={onOpenProfile}
        accessibilityLabel={comment.username}
      />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText variant="body" style={{ fontSize: 14, lineHeight: 19, fontWeight: '600' }}>
            @{comment.username}
          </AppText>
          {commentVip.isVip ? <VipBadge size="xs" /> : null}
        </View>
        {editing ? (
          <>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={1000}
              autoFocus
              style={{
                fontSize: 14,
                lineHeight: 19,
                color: colors.text,
                backgroundColor: colors.surface,
                borderRadius: radius.md,
                paddingHorizontal: spacing.sm + 2,
                paddingVertical: 8,
              }}
            />
            <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
              <Pressable hitSlop={8} disabled={saving} onPress={() => setEditing(false)}>
                <AppText variant="small" color={colors.muted} style={{ fontSize: 12 }}>
                  {t('common.cancel')}
                </AppText>
              </Pressable>
              <Pressable hitSlop={8} disabled={!draft.trim() || saving} onPress={() => void saveEdit()}>
                {saving ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppText
                    variant="small"
                    color={draft.trim() ? colors.accent : colors.muted}
                    style={{ fontSize: 12, fontWeight: '600' }}
                  >
                    {t('common.save')}
                  </AppText>
                )}
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <LinkedText
              body={comment.body}
              variant="body"
              color={colors.text}
              highlightMentions
              mentionColor={colors.accent}
              style={{ fontSize: 14, lineHeight: 19 }}
            />
            {metaLabel ? (
              <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                {metaLabel}
              </AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
              {/* Uzun basma bilinçli olarak bağlanmaz: beğenenler listesi açılmaz,
                  yalnızca tek dokunuşla beğeni açılıp kapanır. */}
              <Pressable
                hitSlop={8}
                onPress={onLike}
                accessibilityRole="button"
                accessibilityLabel={t(comment.likedByMe ? 'feed.unlike' : 'feed.like')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
              >
                <Ionicons
                  name={comment.likedByMe ? 'heart' : 'heart-outline'}
                  size={14}
                  color={comment.likedByMe ? '#FF4D6D' : colors.muted}
                />
                {comment.likeCount > 0 ? (
                  <AppText
                    variant="small"
                    color={comment.likedByMe ? '#FF4D6D' : colors.muted}
                    style={{ fontSize: 12 }}
                  >
                    {comment.likeCount}
                  </AppText>
                ) : null}
              </Pressable>
              <Pressable hitSlop={8} onPress={onReply}>
                <AppText variant="small" color={colors.muted} style={{ fontSize: 12 }}>
                  {t('feed.reply')}
                </AppText>
              </Pressable>
              {comment.isOwner ? (
                <Pressable hitSlop={8} onPress={startEdit}>
                  <AppText variant="small" color={colors.muted} style={{ fontSize: 12 }}>
                    {t('common.edit')}
                  </AppText>
                </Pressable>
              ) : null}
              {comment.canDelete ? (
                <Pressable hitSlop={8} onPress={onDelete}>
                  <AppText variant="small" color={colors.danger} style={{ fontSize: 12 }}>
                    {t('common.delete')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          </>
        )}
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
