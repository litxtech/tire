import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { fetchProfilePresence } from '@/features/discover/api';
import {
  DiscoverCoverPicker,
  type DiscoverCoverOwner,
  type DiscoverCoverPhoto,
} from '@/features/discover/components/DiscoverCoverPicker';
import type { ProfilePresence } from '@/features/discover/types';
import { useFeature } from '@/features/featureControls';
import { fetchFeedPage, fetchMyDiscoverCover } from '@/features/feed/api';
import { FriendButton } from '@/features/friends/FriendButton';
import { startDirectConversation } from '@/features/messages/api';
import { isBlocked } from '@/features/safety/api';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  ensureProfileCardMedia,
  fetchProfileCardMedia,
  type CardMediaItem,
} from '../cardMedia';
import {
  buildPreviewSlides,
  buildPreviewSlidesFromCardMedia,
  fetchProfileAge,
  previewSlideCoverMediaId,
  readPreviewMediaCache,
  writePreviewMediaCache,
  type PreviewSlide,
  type UserPreviewTarget,
} from '../preview';
import {
  fetchPublicProfileDeduped,
  isPublicProfileFresh,
  prefetchPublicProfile,
  readPublicProfileCache,
} from '../publicProfileCache';
import type { PublicProfile } from '../types';
import { displayName } from '../utils';
import { ProfileCardMediaEditor } from './ProfileCardMediaEditor';

interface PreviewInfo {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  identityVerified: boolean;
  identityGender: 'male' | 'female' | null;
  pricePerMinute: number;
}

function infoFromPublic(profile: PublicProfile): PreviewInfo {
  return {
    id: profile.id,
    username: profile.username,
    firstName: profile.firstName,
    lastName: profile.lastName,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    countryCode: profile.countryCode,
    identityVerified: profile.identityVerified,
    identityGender: profile.identityGender ?? null,
    pricePerMinute: profile.pricePerMinute,
  };
}

function infoFromTarget(target: UserPreviewTarget): PreviewInfo | null {
  if (typeof target.pricePerMinute !== 'number') return null;
  return {
    id: target.id,
    username: target.username,
    firstName: target.firstName ?? null,
    lastName: target.lastName ?? null,
    bio: target.bio ?? null,
    avatarUrl: target.avatarUrl ?? null,
    countryCode: target.countryCode ?? null,
    identityVerified: Boolean(target.identityVerified),
    identityGender: target.identityGender ?? null,
    pricePerMinute: target.pricePerMinute,
  };
}

/** Önizleme kartındaki video slaytı: sessiz, döngülü, yalnızca aktifken oynar. */
function PreviewVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = true;
    instance.timeUpdateEventInterval = 1;
    instance.bufferOptions = { preferredForwardBufferDuration: 3, minBufferForPlayback: 1 };
  });

  useEffect(() => {
    player.play();
    return () => {
      player.pause();
    };
  }, [player]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls={false}
      contentFit="cover"
      pointerEvents="none"
    />
  );
}

interface UserPreviewCardProps {
  target: UserPreviewTarget;
  visible: boolean;
  onClose: () => void;
}

export function UserPreviewCard({ target, visible, onClose }: UserPreviewCardProps) {
  const { t, language } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAuth();
  const { startCall } = useCall();
  const callEnabled = useFeature('discover.card_call');
  const coverPickerOn = useFeature('discover.cover_picker');
  const vipFlags = useVipFlags(target.id);

  const cachedSnapshot = readPublicProfileCache(target.id) ?? readPublicProfileCache(target.username.toLowerCase());
  const freshCachedSnapshot = isPublicProfileFresh(cachedSnapshot) ? cachedSnapshot : null;
  const seededInfo = freshCachedSnapshot?.profile
    ? infoFromPublic(freshCachedSnapshot.profile)
    : infoFromTarget(target) ??
      (cachedSnapshot?.profile ? infoFromPublic(cachedSnapshot.profile) : null);
  const initialMedia = readPreviewMediaCache(target.id);
  const initialSnapshotSlides = freshCachedSnapshot?.ready
    ? buildPreviewSlides(
        freshCachedSnapshot.profile.avatarUrl ?? target.avatarUrl ?? null,
        freshCachedSnapshot.posts
      )
    : null;

  const [info, setInfo] = useState<PreviewInfo | null>(seededInfo);
  const [slides, setSlides] = useState<PreviewSlide[]>(() =>
    initialMedia ??
    initialSnapshotSlides ??
    buildPreviewSlides(seededInfo?.avatarUrl ?? target.avatarUrl ?? null, cachedSnapshot?.posts ?? [])
  );
  const [mediaLoaded, setMediaLoaded] = useState(
    initialMedia !== null || initialSnapshotSlides !== null
  );
  const [age, setAge] = useState<number | null>(null);
  const [presence, setPresence] = useState<ProfilePresence | null>(
    () =>
      cachedSnapshot?.presence ??
      (typeof target.isOnline === 'boolean'
        ? { isOnline: target.isOnline, lastSeenAt: target.lastSeenAt ?? null }
        : null)
  );
  const [blocked, setBlocked] = useState(Boolean(cachedSnapshot?.blocked));
  const [loadingProfile, setLoadingProfile] = useState(!seededInfo);
  const [notFound, setNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [coverNoticeKey, setCoverNoticeKey] = useState<TranslationKey | null>(null);
  const [cardItems, setCardItems] = useState<CardMediaItem[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorOpening, setEditorOpening] = useState(false);
  const [editorErrorKey, setEditorErrorKey] = useState<TranslationKey | null>(null);
  const [closing, setClosing] = useState(false);
  const isSelf = Boolean(user && user.id === target.id);

  const avatarRef = useRef<string | null>(seededInfo?.avatarUrl ?? target.avatarUrl ?? null);
  const listRef = useRef<FlatList<PreviewSlide>>(null);
  const offsetRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [translateY] = useState(() => new Animated.Value(0));

  const topGap = Math.max(insets.top, spacing.md);
  const cardWidth = width;
  const cardHeight = Math.max(320, Math.min(height - topGap, 900));
  const slideWidth = cardWidth;

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(0);
  }, [visible, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        // Yakalama (capture) aşamasında al: kart içindeki yatay FlatList/native
        // ScrollView dokunuşu önce kapmasın; yalnızca aşağı yönlü dikey sürükleme
        // kapatma hareketi sayılır, yatay kaydırma slayt kaydırmaya kalır.
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          !closing &&
          !editorOpen &&
          !coverPickerOpen &&
          gesture.dy > 6 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.15,
        onMoveShouldSetPanResponder: (_, gesture) =>
          !closing &&
          !editorOpen &&
          !coverPickerOpen &&
          gesture.dy > 6 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.15,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderMove: (_, gesture) => {
          translateY.setValue(gesture.dy > 0 ? gesture.dy : gesture.dy * 0.12);
        },
        onPanResponderRelease: (_, gesture) => {
          const threshold = Math.min(96, cardHeight * 0.1);
          if (gesture.dy > threshold || (gesture.vy > 0.5 && gesture.dy > 14)) {
            setClosing(true);
            Animated.timing(translateY, {
              toValue: cardHeight,
              duration: 140,
              useNativeDriver: true,
            }).start(() => {
              setClosing(false);
              onClose();
            });
            return;
          }
          Animated.spring(translateY, {
            toValue: 0,
            friction: 9,
            tension: 120,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            friction: 9,
            tension: 120,
            useNativeDriver: true,
          }).start();
        },
      }),
    [cardHeight, closing, coverPickerOpen, editorOpen, onClose, translateY]
  );

  useEffect(() => {
    let active = true;
    const snapshot = readPublicProfileCache(target.id) ?? readPublicProfileCache(target.username.toLowerCase());
    const freshSnapshot = isPublicProfileFresh(snapshot) ? snapshot : null;
    const cachedMedia = readPreviewMediaCache(target.id);

    if (freshSnapshot?.profile) {
      // Taze önbellek başlangıç durumunda zaten kullanıldı; yalnızca avatar
      // referansını eşitle, ekstra istek atma.
      avatarRef.current = freshSnapshot.profile.avatarUrl ?? null;
    } else {
      fetchPublicProfileDeduped({ id: target.id, username: target.username })
        .then((profile) => {
          if (!active) return;
          if (!profile) {
            setNotFound(true);
            return;
          }
          const next = infoFromPublic(profile);
          avatarRef.current = next.avatarUrl;
          setInfo(next);
          setSlides((prev) => {
            if (prev.length > 0 || !next.avatarUrl) return prev;
            return buildPreviewSlides(next.avatarUrl, null);
          });
        })
        .catch(() => {
          if (active) setLoadFailed(true);
        })
        .finally(() => {
          if (active) setLoadingProfile(false);
        });
    }

    fetchProfilePresence(target.id)
      .then((next) => {
        if (active && next) setPresence(next);
      })
      .catch(() => undefined);

    fetchProfileAge(target.id)
      .then((next) => {
        if (active && next !== null) setAge(next);
      })
      .catch(() => undefined);

    if (user && user.id !== target.id) {
      isBlocked(target.id)
        .then((value) => {
          if (active) setBlocked(value);
        })
        .catch(() => undefined);
    }

    const applySlides = (nextSlides: PreviewSlide[]) => {
      setSlides(nextSlides);
      setSlideIndex((prev) =>
        nextSlides.length === 0 || prev > nextSlides.length - 1 ? 0 : prev
      );
      if (nextSlides.length === 0) {
        offsetRef.current = 0;
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
      writePreviewMediaCache(target.id, nextSlides);
    };

    if (cachedMedia !== null) {
      // Başlangıç slaytları önbellekten geldi; tazelemeye gerek yok.
    } else {
      const legacySlides = freshSnapshot?.ready
        ? buildPreviewSlides(
            freshSnapshot.profile.avatarUrl ?? target.avatarUrl ?? null,
            freshSnapshot.posts
          )
        : null;
      if (legacySlides) writePreviewMediaCache(target.id, legacySlides);

      const loadCardOrLegacy = async () => {
        try {
          const state = await fetchProfileCardMedia(target.id);
          if (!active) return;
          if (state.customized) {
            setCardItems(state.items);
            applySlides(buildPreviewSlidesFromCardMedia(state.items));
            setMediaLoaded(true);
            return;
          }
        } catch {
          // Kart medyası RPC'si yoksa/hata verirse eski akışa düş.
        }
        if (!active) return;
        if (legacySlides) {
          setMediaLoaded(true);
          return;
        }
        try {
          const page = await fetchFeedPage(null, target.id, 24);
          if (!active) return;
          applySlides(buildPreviewSlides(avatarRef.current, page.items));
        } catch {
          // Akış alınamazsa boş durum gösterilir.
        } finally {
          if (active) setMediaLoaded(true);
        }
      };

      void loadCardOrLegacy();
    }

    return () => {
      active = false;
    };
    // Kart hedef başına key ile yeniden kurulur; hedef kimliği ve oturum yeterlidir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, target.username, user?.id]);

  // Kendi kartını önizlerken mevcut keşfet kartı resmi seçimini getir.
  useEffect(() => {
    if (!visible || !isSelf) return;
    let active = true;
    fetchMyDiscoverCover()
      .then((mediaId) => {
        if (active) setCoverMediaId(mediaId);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible, isSelf]);

  // Slayt listesi sonradan değişirse geçerli indeks ve kaydırma konumunu sınırda tut.
  const slideIndexSafe =
    slides.length === 0 ? 0 : Math.min(Math.max(0, slideIndex), slides.length - 1);
  const currentSlideIsVideo = slides[slideIndexSafe]?.kind === 'video';

  useEffect(() => {
    if (!visible) return;
    const maxOffset = Math.max(0, (slides.length - 1) * slideWidth);
    if (offsetRef.current > maxOffset) {
      offsetRef.current = maxOffset;
      listRef.current?.scrollToOffset({ offset: maxOffset, animated: false });
    }
  }, [slides.length, slideWidth, visible]);

  // Fotoğraflarda 3 saniyede bir sonraki slayta otomatik geçer; videolar
  // otomatik geçmez. Kullanıcı sürüklerken, düzenleyici veya kapak seçici
  // açıkken durur, parmağını bıraktıktan sonra yeniden başlar.
  useEffect(() => {
    if (
      !visible ||
      dragging ||
      slides.length <= 1 ||
      currentSlideIsVideo ||
      coverPickerOpen ||
      editorOpen
    ) {
      return;
    }
    const timer = setTimeout(() => {
      const next = (slideIndexSafe + 1) % slides.length;
      setSlideIndex(next);
      listRef.current?.scrollToIndex({ index: next, animated: true });
    }, 3000);
    return () => clearTimeout(timer);
  }, [
    visible,
    dragging,
    slideIndexSafe,
    slides.length,
    currentSlideIsVideo,
    coverPickerOpen,
    editorOpen,
  ]);

  useEffect(
    () => () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    },
    []
  );

  const isVip = vipFlags.isVip || Boolean(target.isVip);
  const price =
    info?.pricePerMinute ?? (typeof target.pricePerMinute === 'number' ? target.pricePerMinute : null);
  const country = getCountry(info?.countryCode ?? target.countryCode ?? null);
  const display = info ? displayName(info) : target.username;
  const username = info?.username ?? target.username;
  const targetId = info?.id ?? target.id;
  const avatarUri = info?.avatarUrl ?? target.avatarUrl ?? null;
  const bio = info?.bio?.trim() ?? '';
  const showEmptyMedia = slides.length === 0;
  const coverPhotos: DiscoverCoverPhoto[] = slides
    .map((slide) => ({ slide, mediaId: previewSlideCoverMediaId(slide) }))
    .filter(
      (entry): entry is { slide: PreviewSlide; mediaId: string } =>
        typeof entry.mediaId === 'string' && entry.mediaId.length > 0
    )
    .map(({ slide, mediaId }) => ({ id: mediaId, url: slide.url }));
  const currentSlide = slides[slideIndexSafe];
  const initialCoverMediaId = previewSlideCoverMediaId(currentSlide);
  const coverOwner: DiscoverCoverOwner | null = info
    ? {
        id: info.id,
        username: info.username,
        firstName: info.firstName,
        lastName: info.lastName,
        avatarUrl: info.avatarUrl,
        countryCode: info.countryCode,
        identityVerified: info.identityVerified,
        identityGender: info.identityGender,
        pricePerMinute: price ?? 0,
        isVip,
        isOnline: presence?.isOnline ?? false,
        lastSeenAt: presence?.lastSeenAt ?? null,
      }
    : null;

  function handleCoverSaved() {
    setCoverNoticeKey('feed.discoverCoverUpdated');
  }

  function settleAtOffset(x: number) {
    if (slides.length === 0) return;
    const index = Math.max(0, Math.min(slides.length - 1, Math.round(x / slideWidth)));
    setSlideIndex(index);
    setDragging(false);
  }

  async function openCardEditor() {
    if (editorOpening) return;
    setEditorErrorKey(null);
    setEditorOpening(true);
    try {
      const state = await ensureProfileCardMedia();
      const nextSlides = buildPreviewSlidesFromCardMedia(state.items);
      setCardItems(state.items);
      setSlides(nextSlides);
      setSlideIndex((prev) =>
        nextSlides.length === 0 || prev > nextSlides.length - 1 ? 0 : prev
      );
      if (nextSlides.length === 0) {
        offsetRef.current = 0;
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
      writePreviewMediaCache(target.id, nextSlides);
      setEditorOpen(true);
    } catch (caught) {
      setEditorErrorKey(
        caught instanceof DataError ? caught.messageKey : 'profile.cardMediaError'
      );
    } finally {
      setEditorOpening(false);
    }
  }

  function handleCardItemsChange(nextItems: CardMediaItem[]) {
    const nextSlides = buildPreviewSlidesFromCardMedia(nextItems);
    setCardItems(nextItems);
    setSlides(nextSlides);
    setSlideIndex((prev) =>
      nextSlides.length === 0 || prev > nextSlides.length - 1 ? 0 : prev
    );
    if (nextSlides.length === 0) {
      offsetRef.current = 0;
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
    writePreviewMediaCache(target.id, nextSlides);
  }

  function handleScrollEndDrag(event: NativeSyntheticEvent<NativeScrollEvent>) {
    offsetRef.current = event.nativeEvent.contentOffset.x;
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(() => {
      settleTimerRef.current = null;
      settleAtOffset(offsetRef.current);
    }, 300);
  }

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    offsetRef.current = event.nativeEvent.contentOffset.x;
    settleAtOffset(offsetRef.current);
  }

  function handleVisitProfile() {
    const nextUsername = info?.username ?? target.username;
    const nextId = info?.id ?? target.id;
    prefetchPublicProfile({ id: nextId, username: nextUsername });
    onClose();
    router.push({ pathname: '/u/[username]', params: { username: nextUsername, id: nextId } });
  }

  function handleCall() {
    if (!user) {
      onClose();
      router.push('/login');
      return;
    }
    const targetId = info?.id ?? target.id;
    onClose();
    startCall(targetId).catch((error) => {
      Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
    });
  }

  async function handleMessage() {
    if (!user) {
      onClose();
      router.push('/login');
      return;
    }
    if (messaging) return;
    setMessaging(true);
    try {
      const conversationId = await startDirectConversation(info?.id ?? target.id);
      onClose();
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
    } finally {
      setMessaging(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.card,
            { width: cardWidth, height: cardHeight, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.media}>
            {showEmptyMedia ? (
              <View style={styles.mediaFallback}>
                <LinearGradient
                  colors={[colors.surface, colors.accentSoft]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  pointerEvents="none"
                  style={StyleSheet.absoluteFill}
                />
                {loadingProfile || !mediaLoaded ? (
                  <ActivityIndicator color={colors.accent} />
                ) : (
                  <>
                    <View style={styles.fallbackStage}>
                      <View pointerEvents="none" style={styles.fallbackGlow} />
                      <Avatar
                        uri={avatarUri}
                        name={display}
                        size={136}
                        userId={targetId}
                      />
                    </View>
                    <View style={styles.fallbackHint}>
                      <Ionicons
                        name="images-outline"
                        size={15}
                        color={colors.textSecondary}
                      />
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('public.previewEmptyMedia')}
                      </AppText>
                    </View>
                    {isSelf ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('profile.cardMediaAdd')}
                        disabled={editorOpening}
                        onPress={() => void openCardEditor()}
                        style={({ pressed }) => [
                          styles.emptyAddButton,
                          pressed ? { opacity: 0.8 } : null,
                          editorOpening ? { opacity: 0.6 } : null,
                        ]}
                      >
                        {editorOpening ? (
                          <ActivityIndicator size="small" color={colors.onPrimary} />
                        ) : (
                          <Ionicons name="add" size={18} color={colors.onPrimary} />
                        )}
                        <AppText style={[styles.emptyAddLabel, { color: colors.onPrimary }]}>
                          {t('profile.cardMediaAdd')}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </>
                )}
              </View>
            ) : (
              <FlatList
                ref={listRef}
                data={slides}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.id}
                getItemLayout={(_, index) => ({
                  length: slideWidth,
                  offset: slideWidth * index,
                  index,
                })}
                initialNumToRender={2}
                windowSize={3}
                onScrollBeginDrag={() => setDragging(true)}
                onScroll={(event) => {
                  offsetRef.current = event.nativeEvent.contentOffset.x;
                }}
                scrollEventThrottle={16}
                onScrollEndDrag={handleScrollEndDrag}
                onMomentumScrollEnd={handleMomentumEnd}
                onScrollToIndexFailed={(result) => {
                  listRef.current?.scrollToOffset({
                    offset: result.index * slideWidth,
                    animated: true,
                  });
                }}
                style={StyleSheet.absoluteFill}
                renderItem={({ item, index }) => {
                  const isVideo = item.kind === 'video';
                  const cover = isVideo ? item.thumbUrl ?? null : item.url;
                  const active = index === slideIndexSafe;
                  return (
                    <View style={{ width: slideWidth, height: '100%', backgroundColor: '#050505' }}>
                      {cover ? (
                        <Image
                          source={{ uri: cover }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={120}
                          recyclingKey={item.id}
                        />
                      ) : (
                        <View style={styles.videoCoverFallback}>
                          <Ionicons name="videocam-outline" size={34} color="rgba(255,255,255,0.75)" />
                        </View>
                      )}
                      {isVideo && active && visible ? <PreviewVideo uri={item.url} /> : null}
                    </View>
                  );
                }}
              />
            )}

            <LinearGradient
              colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']}
              style={styles.topScrim}
              pointerEvents="none"
            />

            {isSelf ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profile.cardMediaEdit')}
                hitSlop={8}
                disabled={editorOpening}
                onPress={() => void openCardEditor()}
                style={({ pressed }) => [
                  styles.closeButton,
                  styles.editButton,
                  pressed ? { opacity: 0.75 } : null,
                ]}
              >
                {editorOpening ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="create-outline" size={19} color="#FFFFFF" />
                )}
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                styles.closeButtonEnd,
                pressed ? { opacity: 0.75 } : null,
              ]}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>

            {slides.length > 1 ? (
              slides.length <= 12 ? (
                <View style={styles.dots} pointerEvents="none">
                  {slides.map((slide, index) => (
                    <View
                      key={slide.id}
                      style={[styles.dot, index === slideIndexSafe ? styles.dotActive : null]}
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.counter} pointerEvents="none">
                  <AppText variant="small" style={{ color: '#FFFFFF' }}>
                    {`${slideIndexSafe + 1} / ${slides.length}`}
                  </AppText>
                </View>
              )
            ) : null}
          </View>

          <View
            {...panResponder.panHandlers}
            style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm }]}
          >
            <View style={styles.grabber} pointerEvents="none" />
            <View style={styles.identityRow}>
              {slides.length > 0 ? (
                <Avatar uri={avatarUri} name={display} size={64} userId={targetId} />
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.nameRow}>
                  <AppText
                    variant="title"
                    style={{ fontSize: 20, flexShrink: 1 }}
                    numberOfLines={1}
                  >
                    {display}
                  </AppText>
                  {info?.identityVerified ? (
                    <VerifiedBadge size={17} gender={info.identityGender} />
                  ) : null}
                  {isVip ? <VipBadge size="xs" /> : null}
                </View>
                <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                  @{username}
                </AppText>
              </View>
            </View>

            {notFound ? (
              <Notice tone="error" message={t('public.notFound')} />
            ) : loadFailed && !info ? (
              <Notice tone="error" message={t('errors.loadFailed')} />
            ) : (
              <>
                {age !== null || country || presence ? (
                  <View style={styles.metaRow}>
                    {age !== null ? (
                      <LinearGradient
                        colors={[colors.accent, colors.primary]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.agePill}
                      >
                        <Ionicons name="sparkles" size={11} color={colors.onPrimary} />
                        <AppText style={[styles.agePillText, { color: colors.onPrimary }]}>
                          {t('public.ageYears', { age })}
                        </AppText>
                      </LinearGradient>
                    ) : null}
                    {country ? (
                      <View style={styles.metaItem}>
                        <AppText style={{ fontSize: 14 }}>{flagEmoji(country.code)}</AppText>
                        <AppText
                          variant="caption"
                          color={colors.textSecondary}
                          numberOfLines={1}
                          style={{ flexShrink: 1 }}
                        >
                          {countryName(country, language)}
                        </AppText>
                      </View>
                    ) : null}
                    {presence ? (
                      <View style={styles.metaItem}>
                        <View
                          style={[
                            styles.onlineDot,
                            { backgroundColor: presence.isOnline ? colors.success : colors.muted },
                          ]}
                        />
                        <AppText
                          variant="caption"
                          color={presence.isOnline ? colors.success : colors.muted}
                        >
                          {presence.isOnline ? t('discover.online') : t('discover.offline')}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {bio ? (
                  <View style={{ gap: 2 }}>
                    <AppText variant="small" color={colors.muted}>
                      {t('public.about')}
                    </AppText>
                    <AppText variant="body" numberOfLines={2}>
                      {bio}
                    </AppText>
                  </View>
                ) : null}

                {blocked ? (
                  <Notice tone="info" message={t('public.blockedNotice')} />
                ) : (
                  <View style={{ gap: spacing.sm }}>
                    {isSelf ? (
                      <View style={{ gap: spacing.sm }}>
                        {editorErrorKey ? (
                          <Notice tone="error" message={t(editorErrorKey)} />
                        ) : null}
                        {coverNoticeKey ? (
                          <Notice tone="success" message={t(coverNoticeKey)} />
                        ) : null}
                        <Button
                          label={t('profile.cardMediaEdit')}
                          loading={editorOpening}
                          onPress={() => void openCardEditor()}
                        />
                        {coverPickerOn && coverOwner && coverPhotos.length > 0 ? (
                          <Button
                            label={t('feed.discoverCoverTitle')}
                            variant="secondary"
                            onPress={() => {
                              setCoverNoticeKey(null);
                              setCoverPickerOpen(true);
                            }}
                          />
                        ) : null}
                        <Button
                          label={t('public.visitProfile')}
                          variant="secondary"
                          onPress={handleVisitProfile}
                        />
                      </View>
                    ) : (
                      <>
                        <View style={styles.actionRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('public.previewMessage')}
                            disabled={messaging}
                            onPress={() => void handleMessage()}
                            style={({ pressed }) => [
                              styles.messageButton,
                              pressed ? { opacity: 0.82 } : null,
                              messaging ? { opacity: 0.6 } : null,
                            ]}
                          >
                            {messaging ? (
                              <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={19}
                                color={colors.accent}
                              />
                            )}
                            <AppText style={[styles.messageLabel, { color: colors.accent }]}>
                              {t('public.previewMessage')}
                            </AppText>
                          </Pressable>
                          {callEnabled && price !== null ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${t('public.previewCall')} · ${t('discover.priceShort', { price })}`}
                              onPress={handleCall}
                              style={({ pressed }) => [
                                styles.callButton,
                                pressed ? { opacity: 0.85 } : null,
                              ]}
                            >
                              <Ionicons name="videocam" size={19} color={colors.onPrimary} />
                              <View style={{ flexShrink: 1 }}>
                                <AppText
                                  style={[styles.callLabel, { color: colors.onPrimary }]}
                                  numberOfLines={1}
                                >
                                  {t('public.previewCall')}
                                </AppText>
                                <AppText
                                  variant="small"
                                  style={{ color: colors.onPrimary, opacity: 0.88 }}
                                  numberOfLines={1}
                                >
                                  {t('discover.priceShort', { price })}
                                </AppText>
                              </View>
                            </Pressable>
                          ) : null}
                        </View>

                        <FriendButton targetUserId={info?.id ?? target.id} />

                        <Button
                          label={t('public.visitProfile')}
                          variant="secondary"
                          onPress={handleVisitProfile}
                        />
                      </>
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        </Animated.View>
        {coverPickerOn && coverPickerOpen && coverOwner && coverPhotos.length > 0 ? (
          <DiscoverCoverPicker
            owner={coverOwner}
            photos={coverPhotos}
            coverMediaId={coverMediaId}
            initialMediaId={initialCoverMediaId}
            onClose={() => setCoverPickerOpen(false)}
            onSaved={(mediaId) => {
              setCoverMediaId(mediaId);
              handleCoverSaved();
            }}
          />
        ) : null}
        {editorOpen && user ? (
          <ProfileCardMediaEditor
            items={cardItems}
            userId={user.id}
            onItemsChange={handleCardItemsChange}
            onClose={() => setEditorOpen(false)}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.72)',
    },
    card: {
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      overflow: 'hidden',
      backgroundColor: colors.background,
      elevation: 12,
    },
    media: {
      flex: 1,
      backgroundColor: '#050505',
      overflow: 'hidden',
    },
    mediaFallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.lg,
      paddingBottom: spacing.lg,
      backgroundColor: colors.surface,
    },
    fallbackStage: {
      width: 176,
      height: 176,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fallbackGlow: {
      position: 'absolute',
      width: 196,
      height: 196,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      opacity: 0.14,
    },
    fallbackHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    videoCoverFallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#141416',
    },
    topScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 96,
    },
    closeButton: {
      position: 'absolute',
      top: spacing.md,
      width: 38,
      height: 38,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.48)',
    },
    closeButtonEnd: {
      end: spacing.md,
    },
    editButton: {
      start: spacing.md,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    emptyAddButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.lg,
      paddingVertical: 10,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    emptyAddLabel: {
      fontSize: 14,
      fontWeight: '700',
    },
    dots: {
      position: 'absolute',
      bottom: 34,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.28)',
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    dotActive: {
      width: 18,
      backgroundColor: '#FFFFFF',
    },
    counter: {
      position: 'absolute',
      bottom: 30,
      alignSelf: 'center',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    sheet: {
      marginTop: -22,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      gap: spacing.sm,
    },
    grabber: {
      alignSelf: 'center',
      width: 42,
      height: 5,
      borderRadius: radius.full,
      backgroundColor: colors.border,
      marginBottom: 2,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 12,
      rowGap: 6,
    },
    agePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.full,
    },
    agePillText: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    metaItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
    },
    onlineDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    actionRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    messageButton: {
      flex: 1,
      height: 52,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: spacing.md,
    },
    messageLabel: {
      fontSize: 15,
      fontWeight: '700',
    },
    callButton: {
      flex: 1,
      height: 52,
      borderRadius: radius.lg,
      backgroundColor: colors.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: spacing.md,
    },
    callLabel: {
      fontSize: 15,
      fontWeight: '700',
    },
  })
);
