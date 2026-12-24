import { Ionicons } from '@expo/vector-icons';
import { Image, type ImageLoadEventData } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PanResponderGestureState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { RichBadge } from '@/components/ui/RichBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { fetchCoinWallet } from '@/features/coins/api';
import type { CoinWallet } from '@/features/coins/types';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { fetchProfilePresence } from '@/features/discover/api';
import {
  DiscoverCoverPicker,
  type DiscoverCoverOwner,
  type DiscoverCoverPhoto,
} from '@/features/discover/components/DiscoverCoverPicker';
import type { ProfilePresence } from '@/features/discover/types';
import { useFeature } from '@/features/featureControls';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { fetchFeedPage, fetchMyDiscoverCover } from '@/features/feed/api';
import { GiftOverlay } from '@/features/gifts/GiftOverlay';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { sendProfileGiftWithRetry } from '@/features/gifts/api';
import type { ProfileGiftEvent } from '@/features/gifts/types';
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

/** Alt bilgi panelinin ayırdığı asgari yükseklik. Görsel kartın tamamını
 * kaplar, panel ise görselin üzerine şeffaf olarak biner; bu yüzden panel
 * içeriği sonradan uzasa bile görsel yeniden ölçülmez. */
const SHEET_MIN_HEIGHT = 240;
/** Meta satırı yaş/ülke/çevrimiçi bilgileri sonradan gelse bile aynı
 * yükseklikte kalır; satır içindeki rozetler yerine oturur. */
const META_ROW_HEIGHT = 30;
/** Kart, tam ekran uzun bir çerçeve olduğu için cover kırpması kare ve 4:3
 * gibi görselleri aşırı yakınlaştırıyordu. Bu eşiği aşan slaytlar kartı
 * doldurmak yerine bulanık arka plan üstünde eksiksiz gösterilir. */
const MAX_CROP_FACTOR = 1.2;
/** Eksiksiz gösterim kutusunun tabandan uzaklığı: alt bilgi panelinin üst
 * kısmı görselin üzerine biner, panelin altındaki alan bulanık fona kalır. */
const FIT_BOX_BOTTOM_INSET = SHEET_MIN_HEIGHT - 44;
/** Eksiksiz gösterimde arkadaki kopyanın bulanıklığı. */
const FIT_BACKDROP_BLUR = 32;
/** Eksiksiz gösterimde bulanık fonun üzerine binen yumuşak karartma. */
const FIT_SCRIM_COLOR = 'rgba(0,0,0,0.30)';
const OPEN_DURATION_MS = 320;
const CLOSE_DURATION_MS = 230;
const DRAG_CLOSE_DURATION_MS = 185;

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
  isRich: boolean;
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
    isRich: profile.isRich === true,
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
    isRich: Boolean(target.isRich),
  };
}

/** cover uygulanırsa kenarlarda kaybolan oranın çarpanı (1 = kırpma yok).
 * Ölçüler bilinmiyorsa sonsuz döner ve slayt temkinli biçimde eksiksiz
 * gösterilir; görsel yüklenince gerçek oranla yeniden karar verilir. */
function cropFactor(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number
): number {
  if (!(boxWidth > 0) || !(boxHeight > 0) || !(imageWidth > 0) || !(imageHeight > 0)) {
    return Number.POSITIVE_INFINITY;
  }
  const box = boxHeight / boxWidth;
  const image = imageHeight / imageWidth;
  return image > box ? image / box : box / image;
}

/** Önizleme kartındaki video slaytı: sessiz, döngülü, yalnızca aktifken oynar. */
function PreviewVideo({
  uri,
  contentFit,
}: {
  uri: string;
  contentFit: 'cover' | 'contain';
}) {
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
      style={contentFit === 'contain' ? styles.fitBox : StyleSheet.absoluteFill}
      nativeControls={false}
      contentFit={contentFit}
      pointerEvents="none"
    />
  );
}

/**
 * Slayt görseli (video için kapak karesi). Kart tam ekran olduğu için cover,
 * kare avatar ve 4:3 gibi görselleri aşırı yakınlaştırıyordu: kırpma eşiği
 * aşıldığında görsel, aynı karenin bulanık kopyası üstünde eksiksiz gösterilir.
 * FlatList hücresi yeniden kurulurken expo-image'ın recyclingKey/geçiş
 * animasyonuyla görüntüyü temizlemesine izin verilmez; Android'de ilk açılışta
 * büyük görselin boş kalmasının önüne geçer.
 */
const PreviewSlideMedia = memo(function PreviewSlideMedia({
  slide,
  showVideo,
  boxWidth,
  boxHeight,
}: {
  slide: PreviewSlide;
  showVideo: boolean;
  boxWidth: number;
  boxHeight: number;
}) {
  const isVideo = slide.kind === 'video';
  const cover = isVideo ? slide.thumbUrl ?? null : slide.url;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);

  const handleLoad = useCallback((event: ImageLoadEventData) => {
    const { width, height } = event.source;
    if (width > 0 && height > 0) {
      setMeasured((prev) =>
        prev?.width === width && prev?.height === height ? prev : { width, height }
      );
    }
  }, []);

  const naturalWidth = slide.width ?? measured?.width ?? 0;
  const naturalHeight = slide.height ?? measured?.height ?? 0;
  const fit: 'cover' | 'contain' =
    cropFactor(boxWidth, boxHeight, naturalWidth, naturalHeight) <= MAX_CROP_FACTOR
      ? 'cover'
      : 'contain';

  if (!cover || failedUri === cover) {
    return (
      <View style={styles.videoCoverFallback}>
        <Ionicons
          name={isVideo ? 'videocam-outline' : 'image-outline'}
          size={34}
          color="rgba(255,255,255,0.75)"
        />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {fit === 'contain' ? (
        <>
          <Image
            source={{ uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={FIT_BACKDROP_BLUR}
            cachePolicy="memory-disk"
            transition={0}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: FIT_SCRIM_COLOR }]} />
        </>
      ) : null}
      <Image
        source={{ uri: cover }}
        style={fit === 'contain' ? styles.fitBox : StyleSheet.absoluteFill}
        contentFit={fit}
        cachePolicy="memory-disk"
        transition={Platform.OS === 'android' ? 0 : 120}
        onLoad={handleLoad}
        onError={() => setFailedUri(cover)}
      />
      {isVideo && showVideo ? <PreviewVideo uri={slide.url} contentFit={fit} /> : null}
    </View>
  );
});

interface UserPreviewCardProps {
  target: UserPreviewTarget;
  visible: boolean;
  onClose: () => void;
}

export function UserPreviewCard({ target, visible, onClose }: UserPreviewCardProps) {
  const { t, language, isRTL } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAuth();
  const { startCall } = useCall();
  const callEnabled = useFeature('discover.card_call');
  const coverPickerOn = useFeature('discover.cover_picker');
  const mediaEditOn = useFeature('card.media_edit');
  const messageOn = useFeature('card.message');
  const giftOn = useFeature('card.gift');
  const visitOn = useFeature('card.visit_profile');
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
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftWallet, setGiftWallet] = useState<CoinWallet | null>(null);
  const [overlayGift, setOverlayGift] = useState<ProfileGiftEvent | null>(null);
  const isSelf = Boolean(user && user.id === target.id);

  // Kart kapanınca veya hedef değişince açık hediye sayfası sıfırlanır;
  // yeni hediye animasyonu bir önceki kartın olayı olarak kalmaz.
  const giftResetKey = `${target.id}:${visible ? '1' : '0'}`;
  const [giftContext, setGiftContext] = useState(giftResetKey);
  if (giftContext !== giftResetKey) {
    setGiftContext(giftResetKey);
    setGiftOpen(false);
    setOverlayGift(null);
  }

  const topGap = Math.max(insets.top, spacing.md);
  const cardWidth = width;
  const cardHeight = Math.max(320, Math.min(height - topGap, 900));
  const slideWidth = cardWidth;

  const avatarRef = useRef<string | null>(seededInfo?.avatarUrl ?? target.avatarUrl ?? null);
  const listRef = useRef<FlatList<PreviewSlide>>(null);
  const offsetRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [translateY] = useState(() => new Animated.Value(cardHeight));

  // Kart açılırken alttan yumuşak bir süzülmeyle oturur; Modal'ın kendi
  // geçişi yerine native sürücüyle sabit süreli bir animasyon kullanılır.
  useEffect(() => {
    if (!visible) return;
    translateY.setValue(cardHeight);
    const openAnimation = Animated.timing(translateY, {
      toValue: 0,
      duration: OPEN_DURATION_MS,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    openAnimation.start();
    return () => openAnimation.stop();
  }, [visible, cardHeight, translateY]);

  // Kapatma istekleri (X, arka plan, geri tuşu, aşağı çekme) önce yumuşak
  // bir aşağı süzülme oynatır, ardından kartı kaldırır. Üst üste gelen
  // çağrılarda yalnızca son animasyon tamamlanır; öncekinin iptal geri
  // çağrısı yok sayılır.
  const runDismiss = useCallback(
    (duration: number, easing: (value: number) => number) => {
      if (closing) return;
      setClosing(true);
      Animated.timing(translateY, {
        toValue: cardHeight,
        duration,
        easing,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        setClosing(false);
        onClose();
      });
    },
    [cardHeight, closing, onClose, translateY]
  );
  const dismiss = useCallback(() => {
    runDismiss(CLOSE_DURATION_MS, Easing.in(Easing.cubic));
  }, [runDismiss]);

  const canDragCard = !closing && !editorOpen && !coverPickerOpen;
  const shouldClaimDrag = useCallback(
    (gesture: PanResponderGestureState) =>
      canDragCard &&
      gesture.dy > 4 &&
      Math.abs(gesture.dy) >= Math.abs(gesture.dx) * 1.05,
    [canDragCard]
  );
  const createDragResponder = useCallback(
    (claimOnStart: boolean) =>
      PanResponder.create({
        // Başlık tutamağında dokunuş başlar başlamaz, kartın geri kalanında
        // ise parmak aşağı yönde hareket eder etmez yakala. Böylece kartın her
        // yerinden (medya, bilgi, butonlar) aşağı çekerek kapatılabilir;
        // yatay slayt kaydırma ve dokunuşlar bozulmaz.
        onStartShouldSetPanResponder: () => claimOnStart && canDragCard,
        onStartShouldSetPanResponderCapture: () => claimOnStart && canDragCard,
        onMoveShouldSetPanResponder: (_, gesture) => shouldClaimDrag(gesture),
        onMoveShouldSetPanResponderCapture: (_, gesture) => shouldClaimDrag(gesture),
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          translateY.stopAnimation();
        },
        onPanResponderMove: (_, gesture) => {
          translateY.setValue(gesture.dy > 0 ? gesture.dy : gesture.dy * 0.12);
        },
        onPanResponderRelease: (_, gesture) => {
          const threshold = Math.min(96, cardHeight * 0.12);
          if (gesture.dy > threshold || (gesture.vy > 0.35 && gesture.dy > 12)) {
            // Parmakla fırlatılan kart beklemeden, kalan mesafeyi hızla
            // tamamlayarak aşağı süzülür.
            runDismiss(DRAG_CLOSE_DURATION_MS, Easing.out(Easing.quad));
            return;
          }
          Animated.spring(translateY, {
            toValue: 0,
            friction: 8,
            tension: 100,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            friction: 8,
            tension: 100,
            useNativeDriver: true,
          }).start();
        },
      }),
    [canDragCard, cardHeight, runDismiss, shouldClaimDrag, translateY]
  );
  const panResponder = useMemo(() => createDragResponder(false), [createDragResponder]);
  const handlePanResponder = useMemo(() => createDragResponder(true), [createDragResponder]);

  // Kart aşağı çekilirken arka plan perdesi de sönükleşir.
  const backdropOpacity = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [0, Math.max(1, cardHeight)],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    [cardHeight, translateY]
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
  const isRich = info ? info.isRich : Boolean(target.isRich);
  const price =
    info?.pricePerMinute ?? (typeof target.pricePerMinute === 'number' ? target.pricePerMinute : null);
  const country = getCountry(info?.countryCode ?? target.countryCode ?? null);
  const display = info ? displayName(info) : target.username;
  const username = info?.username ?? target.username;
  const targetId = info?.id ?? target.id;
  const avatarUri = info?.avatarUrl ?? target.avatarUrl ?? null;
  /** Yazarın taktığı çerçeve: kimlik satırındaki avatarda da görünsün. */
  const authorFrame = useAvatarFrame(targetId);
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

  const slideKey = useCallback((item: PreviewSlide) => item.id, []);
  const getSlideLayout = useCallback(
    (_data: ArrayLike<PreviewSlide> | null | undefined, index: number) => ({
      length: slideWidth,
      offset: slideWidth * index,
      index,
    }),
    [slideWidth]
  );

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

  function handleOpenGift() {
    if (!user) {
      onClose();
      router.push('/login');
      return;
    }
    void fetchCoinWallet()
      .then(setGiftWallet)
      .catch(() => undefined);
    setGiftOpen(true);
  }

  async function handleGiftSend(giftId: string, quantity: number) {
    const event = await sendProfileGiftWithRetry(info?.id ?? target.id, giftId, quantity);
    setOverlayGift(event);
    void fetchCoinWallet()
      .then(setGiftWallet)
      .catch(() => undefined);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      hardwareAccelerated
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdropOpacity }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={dismiss}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.card,
            { width: cardWidth, height: cardHeight, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.mediaPane}>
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
                    {isSelf && mediaEditOn ? (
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
                removeClippedSubviews={false}
                showsHorizontalScrollIndicator={false}
                keyExtractor={slideKey}
                getItemLayout={getSlideLayout}
                initialNumToRender={3}
                maxToRenderPerBatch={3}
                windowSize={5}
                onScrollBeginDrag={() => setDragging(true)}
                onScroll={(event) => {
                  offsetRef.current = event.nativeEvent.contentOffset.x;
                }}
                scrollEventThrottle={32}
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
                  const active = index === slideIndexSafe;
                  return (
                    <View
                      style={[
                        styles.slide,
                        { width: slideWidth, height: cardHeight },
                      ]}
                    >
                      <PreviewSlideMedia
                        slide={item}
                        showVideo={item.kind === 'video' && active && visible}
                        boxWidth={slideWidth}
                        boxHeight={cardHeight}
                      />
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
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0.72)']}
              locations={[0, 0.55, 1]}
              style={styles.bottomScrim}
              pointerEvents="none"
            />

            {isSelf && mediaEditOn ? (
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
              onPress={dismiss}
              style={({ pressed }) => [
                styles.closeButton,
                styles.closeButtonEnd,
                pressed ? { opacity: 0.75 } : null,
              ]}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm },
            ]}
          >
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
            <View {...handlePanResponder.panHandlers} style={styles.handleZone}>
              <View style={styles.grabber} pointerEvents="none" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('public.visitProfile')}
              disabled={!visitOn}
              onPress={visitOn ? handleVisitProfile : undefined}
              style={({ pressed }) => [
                styles.identityBlock,
                pressed && visitOn ? { opacity: 0.85 } : null,
              ]}
            >
              <View style={styles.identityRow}>
                <Avatar uri={avatarUri} name={display} size={46} frame={authorFrame} />
                <View style={styles.identityText}>
                  <View style={styles.nameRow}>
                    <AppText style={styles.nameText} numberOfLines={1}>
                      {display}
                    </AppText>
                    {info?.identityVerified ? (
                      <VerifiedBadge size={17} gender={info.identityGender} />
                    ) : null}
                    {isVip ? <VipBadge size="xs" /> : null}
                    {isRich ? <RichBadge size="xs" /> : null}
                  </View>
                  <AppText style={styles.usernameText} numberOfLines={1}>
                    @{username}
                  </AppText>
                </View>
              </View>
            </Pressable>

            {notFound ? (
              <Notice tone="error" message={t('public.notFound')} />
            ) : loadFailed && !info ? (
              <Notice tone="error" message={t('errors.loadFailed')} />
            ) : (
              <>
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
                    <View style={styles.metaPill}>
                      <AppText style={styles.metaFlag}>{flagEmoji(country.code)}</AppText>
                      <AppText style={styles.metaPillText} numberOfLines={1}>
                        {countryName(country, language)}
                      </AppText>
                    </View>
                  ) : null}
                  {presence ? (
                    <View
                      style={[styles.metaPill, presence.isOnline ? styles.metaPillOnline : null]}
                    >
                      <View
                        style={[
                          styles.onlineDot,
                          {
                            backgroundColor: presence.isOnline
                              ? '#4ADE80'
                              : 'rgba(255,255,255,0.45)',
                          },
                        ]}
                      />
                      <AppText
                        style={[
                          styles.metaPillText,
                          presence.isOnline
                            ? styles.metaPillTextOnline
                            : styles.metaPillTextOffline,
                        ]}
                      >
                        {presence.isOnline ? t('discover.online') : t('discover.offline')}
                      </AppText>
                    </View>
                  ) : null}
                </View>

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
                        {mediaEditOn ? (
                          <Button
                            label={t('profile.cardMediaEdit')}
                            loading={editorOpening}
                            onPress={() => void openCardEditor()}
                            style={styles.selfButton}
                          />
                        ) : null}
                        {coverPickerOn && coverOwner && coverPhotos.length > 0 ? (
                          <Button
                            label={t('feed.discoverCoverTitle')}
                            variant="secondary"
                            onPress={() => {
                              setCoverNoticeKey(null);
                              setCoverPickerOpen(true);
                            }}
                            style={styles.selfButton}
                          />
                        ) : null}
                        {visitOn ? (
                          <Button
                            label={t('public.visitProfile')}
                            variant="secondary"
                            onPress={handleVisitProfile}
                            style={styles.selfButton}
                          />
                        ) : null}
                      </View>
                    ) : (
                      <>
                        <View style={styles.actionRow}>
                          {messageOn ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t('public.previewMessage')}
                              disabled={messaging}
                              onPress={() => void handleMessage()}
                              style={({ pressed }) => [
                                styles.dockButton,
                                pressed ? styles.dockButtonPressed : null,
                                messaging ? { opacity: 0.6 } : null,
                              ]}
                            >
                              {messaging ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <Ionicons name="chatbubble-ellipses" size={21} color="#FFFFFF" />
                              )}
                            </Pressable>
                          ) : null}
                          {giftOn ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t('gifts.open')}
                              onPress={handleOpenGift}
                              style={({ pressed }) => [
                                styles.dockButton,
                                pressed ? styles.dockButtonPressed : null,
                              ]}
                            >
                              <Ionicons name="gift" size={21} color="#FFFFFF" />
                            </Pressable>
                          ) : null}
                          {callEnabled && price !== null ? (
                            <View style={styles.callWrap}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${t('public.previewCall')} · ${t('discover.priceShort', { price })}`}
                                onPress={handleCall}
                                style={({ pressed }) => [
                                  styles.callButton,
                                  pressed ? { opacity: 0.92, transform: [{ scale: 0.98 }] } : null,
                                ]}
                              >
                                <LinearGradient
                                  colors={[colors.accent, colors.primary]}
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 1 }}
                                  pointerEvents="none"
                                  style={StyleSheet.absoluteFill}
                                />
                                <Ionicons name="videocam" size={19} color={colors.onPrimary} />
                                <AppText
                                  style={[styles.callLabel, { color: colors.onPrimary }]}
                                  numberOfLines={1}
                                >
                                  {t('public.previewCall')}
                                </AppText>
                              </Pressable>
                              <View style={styles.priceChip} pointerEvents="none">
                                <Ionicons name="logo-bitcoin" size={11} color="#F6C445" />
                                <AppText style={styles.priceChipText} numberOfLines={1}>
                                  {t('discover.priceShort', { price })}
                                </AppText>
                              </View>
                            </View>
                          ) : null}
                        </View>

                        {visitOn ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('public.visitProfile')}
                            onPress={handleVisitProfile}
                            style={({ pressed }) => [
                              styles.profileButton,
                              pressed ? { opacity: 0.7 } : null,
                            ]}
                          >
                            <AppText style={styles.profileLabel}>{t('public.visitProfile')}</AppText>
                            <Ionicons
                              name={isRTL ? 'chevron-back' : 'chevron-forward'}
                              size={15}
                              color="rgba(255,255,255,0.55)"
                            />
                          </Pressable>
                        ) : null}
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
        {giftOn && user ? (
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
                onClose();
                router.push({ pathname: '/wallet', params: { tab: 'packages' } });
              }}
              subtitleKey="gifts.sheet.subtitleProfile"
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
    },
    backdrop: {
      backgroundColor: 'rgba(0,0,0,0.72)',
    },
    card: {
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      overflow: 'hidden',
      backgroundColor: 'transparent',
      elevation: 12,
    },
    mediaPane: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      bottom: 0,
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
    /** Eksiksiz gösterim kutusu: görsel alt bilgi panelinin altına taşmaz,
     * panelin üst kenarı hafifçe görselin üzerine biner. */
    fitBox: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: FIT_BOX_BOTTOM_INSET,
    },
    topScrim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 96,
    },
    bottomScrim: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: SHEET_MIN_HEIGHT + 150,
    },
    closeButton: {
      position: 'absolute',
      top: spacing.md,
      width: 40,
      height: 40,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.42)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    closeButtonEnd: {
      end: spacing.md,
    },
    editButton: {
      start: spacing.md,
      backgroundColor: 'rgba(0,0,0,0.46)',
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
      top: -30,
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
      top: -36,
      alignSelf: 'center',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    sheet: {
      marginTop: 'auto',
      minHeight: SHEET_MIN_HEIGHT,
      justifyContent: 'flex-end',
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      backgroundColor: 'rgba(9,9,13,0.72)',
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.08)',
      paddingHorizontal: 18,
      paddingTop: spacing.sm,
      gap: spacing.sm,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 10,
    },
    handleZone: {
      alignSelf: 'stretch',
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 6,
      paddingBottom: 8,
      marginTop: -6,
    },
    grabber: {
      width: 42,
      height: 4.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.26)',
    },
    identityBlock: {
      paddingVertical: 2,
      gap: 3,
    },
    /** Avatar solda, ad ve kullanıcı adı sağında: kart açılınca kim olduğu anlaşılsın. */
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    identityText: {
      flex: 1,
      gap: 3,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    nameText: {
      fontSize: 21,
      lineHeight: 26,
      fontWeight: '800',
      letterSpacing: -0.2,
      color: '#FFFFFF',
      flexShrink: 1,
    },
    usernameText: {
      fontSize: 13.5,
      lineHeight: 17,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.62)',
    },
    metaRow: {
      height: META_ROW_HEIGHT,
      flexDirection: 'row',
      flexWrap: 'nowrap',
      alignItems: 'center',
      gap: 6,
      overflow: 'hidden',
    },
    agePill: {
      height: 30,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      borderRadius: radius.full,
    },
    agePillText: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    metaPill: {
      height: 30,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.13)',
      flexShrink: 1,
    },
    metaPillOnline: {
      backgroundColor: 'rgba(74,222,128,0.16)',
    },
    metaFlag: {
      fontSize: 13,
      lineHeight: 16,
    },
    metaPillText: {
      fontSize: 12,
      lineHeight: 15,
      fontWeight: '700',
      color: 'rgba(255,255,255,0.88)',
      flexShrink: 1,
    },
    metaPillTextOnline: {
      color: '#4ADE80',
    },
    metaPillTextOffline: {
      color: 'rgba(255,255,255,0.62)',
    },
    onlineDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    slide: {
      backgroundColor: '#050505',
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    dockButton: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.13)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.16)',
    },
    dockButtonPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.96 }],
    },
    callWrap: {
      flex: 1,
    },
    callButton: {
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.accent,
      overflow: 'hidden',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: spacing.sm,
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.34,
      shadowRadius: 12,
      elevation: 6,
    },
    callLabel: {
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.1,
    },
    priceChip: {
      position: 'absolute',
      top: -11,
      end: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: radius.full,
      backgroundColor: '#101013',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.16)',
    },
    priceChipText: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    profileButton: {
      height: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    profileLabel: {
      fontSize: 13.5,
      fontWeight: '700',
      color: 'rgba(255,255,255,0.88)',
    },
    selfButton: {
      height: 50,
      borderRadius: 25,
    },
  })
);
