import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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
  type LayoutChangeEvent,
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
import { BadgeInfoProvider } from '@/features/nameBadges/BadgeInfoProvider';
import { UserName } from '@/features/nameBadges/components/UserName';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdminProfilePanel,
  AdminProfileTriggerButton,
  useAdminProfileMe,
} from '@/features/admin/AdminProfilePanel';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee } from '@/features/calls/calleePolicy';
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
import { PeerNetworkChip } from '@/features/network/PeerNetworkChip';
import { fetchUserReputation } from '@/features/reputation/api';
import { RatingControls } from '@/features/reputation/components/RatingControls';
import { ReputationBadgeRow } from '@/features/reputation/components/ReputationBadgeRow';
import type { UserReputation } from '@/features/reputation/types';
import { isBlocked } from '@/features/safety/api';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useVipTenure } from '@/features/vip/tenureCache';
import { isFemaleBroadcasterGender, useBroadcasterLevel } from '@/features/broadcasterLevels/cache';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { BroadcasterLevelBadge } from '@/features/broadcasterLevels/BroadcasterLevelCard';
import { VipMemberChip } from '@/components/ui/VipMemberChip';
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
  fetchProfileViewStats,
  previewSlideCoverMediaId,
  readPreviewMediaCache,
  reconcileAvatarSlides,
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
import type { Gender, PublicProfile } from '../types';
import { displayName } from '../utils';
import { ProfileCardMediaEditor } from './ProfileCardMediaEditor';

/** Alt bilgi panelinin ölçüm öncesi varsayılan yüksekliği. Panel ilk karede
 * bu yükseklikte kabul edilir; gerçek yükseklik ölçülünce görsel/video alanı
 * panelin üst kenarına (çentiğe) kadar uzatılır veya kısalır. */
const SHEET_MIN_HEIGHT = 240;
/** Meta satırı yaş/ülke/çevrimiçi bilgileri sonradan gelse bile aynı
 * yükseklikte kalır; satır içindeki rozetler yerine oturur. */
const META_ROW_HEIGHT = 30;
/** Görselin/videonun alt kenarından panele yumuşak geçiş için binen karartma
 * gradyanının yüksekliği. */
const MEDIA_BOTTOM_SCRIM_HEIGHT = 150;
const OPEN_DURATION_MS = 320;
const CLOSE_DURATION_MS = 260;
/** Henüz yüklenemeyen slayt yokken kullanılan sabit boş küme. */
const NO_FAILED_SLIDES: ReadonlySet<string> = new Set();

/**
 * Kart medyası satırlarındaki eski avatar adresini güncel avatarla eşitler.
 * Sunucu satırı avatar oluşturulduğu andaki URL'yi taşır; fotoğraf sonradan
 * değişince eski nesne R2'den silinir ve satır ölü adrese bakakalır.
 */
function syncCardItemsAvatar(items: CardMediaItem[], avatarUrl: string | null): CardMediaItem[] {
  const current = avatarUrl?.trim() ?? '';
  if (!current) return items;
  return items.map((item) =>
    item.source === 'avatar' && (item.url !== current || item.thumbUrl !== current)
      ? { ...item, url: current, thumbUrl: current }
      : item
  );
}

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
  /** Profil cinsiyeti; `undefined` ise henüz bilinmiyor (gönderi yazarı hedefi). */
  gender?: Gender | null;
  pricePerMinute: number;
  isRich: boolean;
  isPublisher: boolean;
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
    gender: profile.gender,
    pricePerMinute: profile.pricePerMinute,
    isRich: profile.isRich === true,
    isPublisher: profile.isPublisher === true,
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
    gender: target.gender,
    pricePerMinute: target.pricePerMinute,
    isRich: Boolean(target.isRich),
    isPublisher: Boolean(target.isPublisher),
  };
}

/** Önizleme kartındaki video slaytı: sessiz, döngülü, yalnızca aktifken oynar.
 * Görselle aynı alanı (kartın üstünden panelin çentiğine kadar) kaplar. */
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

/**
 * Slayt görseli (video için kapak karesi). Görsel ve video, kartın üst
 * kenarından alt bilgi panelinin üstündeki çentiğe kadar kalan alanı tamamen
 * kaplar (cover); bulanık harflendirme veya boşluk bırakılmaz. Alt bilgi
 * paneli yarı saydam kaldığı için görselin alt kenarı panelin hemen üstünde
 * biter. FlatList hücresi yeniden kurulurken expo-image'ın recyclingKey/geçiş
 * animasyonuyla görüntüyü temizlemesine izin verilmez; Android'de ilk açılışta
 * büyük görselin boş kalmasının önüne geçer.
 */
const PreviewSlideMedia = memo(function PreviewSlideMedia({
  slide,
  showVideo,
  onSlideError,
}: {
  slide: PreviewSlide;
  showVideo: boolean;
  /** Görsel yüklenemezse slayt kimliğini bildirir; kart ölü slaytı listeden düşürür. */
  onSlideError: (slideId: string) => void;
}) {
  const isVideo = slide.kind === 'video';
  const cover = isVideo ? slide.thumbUrl ?? null : slide.url;
  const [failedUri, setFailedUri] = useState<string | null>(null);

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
      <Image
        source={{ uri: cover }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={Platform.OS === 'android' ? 0 : 120}
        onError={() => {
          setFailedUri(cover);
          onSlideError(slide.id);
        }}
      />
      {isVideo && showVideo ? <PreviewVideo uri={slide.url} /> : null}
    </View>
  );
});

interface UserPreviewCardProps {
  target: UserPreviewTarget;
  visible: boolean;
  onClose: () => void;
}

export function UserPreviewCard({ target, visible, onClose }: UserPreviewCardProps) {
  const { t, language, isRTL, formatNumber } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAuth();
  const adminMe = useAdminProfileMe(user?.id ?? null);
  const { startCall } = useCall();
  const callEnabled = useFeature('discover.card_call');
  const canCallCallee = useCallableCallee();
  const coverPickerOn = useFeature('discover.cover_picker');
  const mediaEditOn = useFeature('card.media_edit');
  const messageOn = useFeature('card.message');
  const giftOn = useFeature('card.gift');
  const visitOn = useFeature('card.visit_profile');
  const networkSpeedOn = useFeature('app.network_speed');
  const vipFlags = useVipFlags(target.id);
  const vipTenure = useVipTenure(target.id);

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
  const broadcasterHint = isFemaleBroadcasterGender(info?.gender ?? target.gender);
  const broadcasterLevel = useBroadcasterLevel(target.id, broadcasterHint);
  const showBroadcasterLevel = broadcasterHint && broadcasterLevel?.isBroadcaster === true;
  const [slides, setSlides] = useState<PreviewSlide[]>(() =>
    initialMedia ??
    initialSnapshotSlides ??
    buildPreviewSlides(seededInfo?.avatarUrl ?? target.avatarUrl ?? null, cachedSnapshot?.posts ?? [])
  );
  const [mediaLoaded, setMediaLoaded] = useState(
    initialMedia !== null || initialSnapshotSlides !== null
  );
  /** Yüklenemeyen slaytlar (silinmiş medya vb.): ölü adres yerine listeden düşer. */
  const [failedSlideIds, setFailedSlideIds] = useState<ReadonlySet<string>>(NO_FAILED_SLIDES);
  /** Profil satırındaki güncel avatar; kart medyası eski avatar adresini taşıyabilir. */
  const avatarUri = info?.avatarUrl ?? target.avatarUrl ?? null;
  /**
   * Ekranda gösterilecek slaytlar: avatar slaytı güncel avatar adresine çekilir
   * ve yüklenemeyen slaytlar listeden düşürülür. Böylece değiştirilmiş avatar
   * veya silinmiş gönderi medyası kartta boş "resim yok" simgesi bırakmaz; hepsi
   * düşerse avatar varsa tek avatar slaytına inilir.
   */
  const displaySlides = useMemo(() => {
    const base = reconcileAvatarSlides(slides, avatarUri);
    const kept = base.filter((slide) => !failedSlideIds.has(slide.id));
    if (kept.length > 0 || base.length === 0) return kept;
    return buildPreviewSlides(avatarUri, null).filter((slide) => !failedSlideIds.has(slide.id));
  }, [slides, avatarUri, failedSlideIds]);
  const handleSlideError = useCallback((slideId: string) => {
    setFailedSlideIds((prev) => {
      if (prev.has(slideId)) return prev;
      const next = new Set(prev);
      next.add(slideId);
      return next;
    });
  }, []);
  const [age, setAge] = useState<number | null>(null);
  /** Kartı kaç kişinin görüntülediği: benzersiz görüntüleyen sayısı. */
  const [viewCount, setViewCount] = useState<number | null>(null);
  /** Tanıtım kartındaki itibar satırı: cevap verme olasılığı + saygı özeti. */
  const [reputation, setReputation] = useState<UserReputation | null>(null);
  const [presence, setPresence] = useState<ProfilePresence | null>(
    () =>
      cachedSnapshot?.presence ??
      (typeof target.isOnline === 'boolean'
        ? { isOnline: target.isOnline, lastSeenAt: target.lastSeenAt ?? null, speedMbps: null }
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
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftWallet, setGiftWallet] = useState<CoinWallet | null>(null);
  const [overlayGift, setOverlayGift] = useState<ProfileGiftEvent | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  /** Değerlendirme paneli: üst sağdaki yıldız simgesine dokununca açılır. */
  const [ratingOpen, setRatingOpen] = useState(false);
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
  // Değerlendirme paneli de hedef/kapanış değişiminde kapalı başlar.
  const ratingResetKey = `${target.id}:${visible ? '1' : '0'}`;
  const [ratingContext, setRatingContext] = useState(ratingResetKey);
  if (ratingContext !== ratingResetKey) {
    setRatingContext(ratingResetKey);
    setRatingOpen(false);
  }
  /** Değerlendirme yalnız etkileşim geçmişi olan ziyaretçiye açıktır (sunucu doğrular). */
  const canRate = !isSelf && Boolean(reputation?.viewer.canRate);
  const viewerRated = reputation?.viewer.respect != null;

  const topGap = Math.max(insets.top, spacing.md);
  const cardWidth = width;
  const cardHeight = Math.max(320, Math.min(height - topGap, 900));
  const slideWidth = cardWidth;
  /** Alt bilgi panelinin ilk ölçülen yüksekliği; görsel/video alanı kartın
   * üstünden panelin üst kenarına (çentiğe) kadar bu yüksekliğin dışını kaplar.
   * Ölçüm gelene kadar medya listesi kurulmaz: böylece görseller ilk kez doğru
   * boyutta yüklenir. Değer ilk ölçümde sabitlenir; panel sonradan uzasa bile
   * medya alanı yeniden boyutlanmaz (Android'de expo-image görünüm boyutu
   * değişince görüntüyü boşaltıp yeniden çözümlediği için kart açılışında
   * görsellerin kaybolup geri gelmesine yol açıyordu); panel görselin üzerine
   * biraz daha biner. */
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const mediaHeight = sheetHeight !== null ? Math.max(160, cardHeight - sheetHeight) : null;
  const handleSheetLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    if (!(next > 0)) return;
    setSheetHeight((prev) => (prev === null ? next : prev));
  }, []);

  const avatarRef = useRef<string | null>(seededInfo?.avatarUrl ?? target.avatarUrl ?? null);
  const listRef = useRef<FlatList<PreviewSlide>>(null);
  const offsetRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [translateY] = useState(() => new Animated.Value(cardHeight));
  /**
   * Kapanma kilidi bilinçli olarak state değil ref'tir: kapanma başlarken ya da
   * biterken setState çağırmak kartı yeniden render eder; native sürücüyle
   * aşağı akan cart bu sırada bir kare sıçrayıp titriyordu. Ref ile kapanma
   * boyunca hiçbir yeniden render tetiklenmez.
   */
  const closingRef = useRef(false);
  const cardHeightRef = useRef(cardHeight);
  useEffect(() => {
    cardHeightRef.current = cardHeight;
  }, [cardHeight]);

  // Kart açılırken alttan yumuşak bir süzülmeyle oturur; Modal'ın kendi
  // geçişi yerine native sürücüyle sabit süreli bir animasyon kullanılır.
  // Açılış animasyonu her mount'ta yalnızca bir kez oynar: pencere ölçüsü
  // (cardHeight) sonradan değişse bile animasyon yeniden başlatılmaz; aksi
  // halde kapanmakta olan kartın animasyonu kesilip kart yeniden yukarı
  // fırlayabiliyordu. Başlangıç değeri translateY oluşturulurken cardHeight
  // olarak verilir; burada yeniden yazılmaz.
  useEffect(() => {
    if (!visible) return;
    closingRef.current = false;
    const openAnimation = Animated.timing(translateY, {
      toValue: 0,
      duration: OPEN_DURATION_MS,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    openAnimation.start();
    return () => openAnimation.stop();
  }, [visible, translateY]);

  // Kapatma istekleri (X, arka plan, geri tuşu, aşağı çekme) önce yumuşak
  // bir aşağı süzülme oynatır, ardından kartı kaldırır. Üst üste gelen
  // çağrılarda yalnızca ilk istek animasyonu başlatır; animasyon kesilirse
  // kilit açılır, biterse kart kapanır.
  const startDismissAnimation = useCallback(
    (animation: Animated.CompositeAnimation) => {
      if (closingRef.current) return;
      closingRef.current = true;
      animation.start(({ finished }) => {
        if (!finished) {
          closingRef.current = false;
          return;
        }
        onClose();
      });
    },
    [onClose]
  );
  const runDismiss = useCallback(
    (duration: number, easing: (value: number) => number) => {
      startDismissAnimation(
        Animated.timing(translateY, {
          toValue: cardHeightRef.current,
          duration,
          easing,
          useNativeDriver: true,
        })
      );
    },
    [startDismissAnimation, translateY]
  );
  // Parmakla fırlatılan kart, parmağın bırakıldığı hızdan başlayıp sönümlenen
  // kritik sönümlü bir yayla aşağı akar: ne ani fren ne geri sıçrama olur.
  const dismissWithVelocity = useCallback(
    (vy: number) => {
      startDismissAnimation(
        Animated.spring(translateY, {
          toValue: cardHeightRef.current,
          velocity: Math.max(0, vy) * 1000,
          stiffness: 220,
          damping: 30,
          mass: 1,
          overshootClamping: true,
          restDisplacementThreshold: 0.5,
          restSpeedThreshold: 20,
          useNativeDriver: true,
        })
      );
    },
    [startDismissAnimation, translateY]
  );
  const dismiss = useCallback(() => {
    // Yumuşak giriş-çıkış eğrisi: kart yavaşça yola çıkar, hızlanır ve
    // ekranın altına yumuşakça süzülür; ease-in(cubic)'in son karelerdeki
    // ani hızlanıp durması titrek bir his veriyordu.
    runDismiss(CLOSE_DURATION_MS, Easing.bezier(0.4, 0, 0.2, 1));
  }, [runDismiss]);

  const canDragCard = !editorOpen && !coverPickerOpen && !adminOpen;
  const shouldClaimDrag = useCallback(
    (gesture: PanResponderGestureState) =>
      !closingRef.current &&
      canDragCard &&
      gesture.dy > 4 &&
      Math.abs(gesture.dy) >= Math.abs(gesture.dx) * 1.05,
    [canDragCard]
  );
  // Eşik altında bırakılan kart, geri sıçramadan (aşmayan, kritik sönümlü
  // yay) eski yerine oturur; eskiden kullanılan salınımlı yay kartı titretiyordu.
  const settleBack = useCallback(() => {
    Animated.spring(translateY, {
      toValue: 0,
      stiffness: 260,
      damping: 32,
      mass: 1,
      overshootClamping: true,
      restDisplacementThreshold: 0.5,
      restSpeedThreshold: 5,
      useNativeDriver: true,
    }).start();
  }, [translateY]);
  const createDragResponder = useCallback(
    (claimOnStart: boolean) =>
      PanResponder.create({
        // Başlık tutamağında dokunuş başlar başlamaz, kartın geri kalanında
        // ise parmak aşağı yönde hareket eder etmez yakala. Böylece kartın her
        // yerinden (medya, bilgi, butonlar) aşağı çekerek kapatılabilir;
        // yatay slayt kaydırma ve dokunuşlar bozulmaz.
        onStartShouldSetPanResponder: () => claimOnStart && !closingRef.current && canDragCard,
        onStartShouldSetPanResponderCapture: () => claimOnStart && !closingRef.current && canDragCard,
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
            // Parmakla fırlatılan kart parmak hızını koruyarak aşağı akar.
            dismissWithVelocity(gesture.vy);
            return;
          }
          settleBack();
        },
        onPanResponderTerminate: settleBack,
      }),
    [canDragCard, cardHeight, dismissWithVelocity, settleBack, shouldClaimDrag, translateY]
  );
  // Tutamaçlar ref'leri yalnızca dokunuş geri çağrılarında okur, render sırasında değil.
  // eslint-disable-next-line react-hooks/refs
  const panResponder = useMemo(() => createDragResponder(false), [createDragResponder]);
  // eslint-disable-next-line react-hooks/refs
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

    fetchProfileViewStats(target.id)
      .then((next) => {
        if (active && next !== null) setViewCount(next);
      })
      .catch(() => undefined);

    if (user && user.id !== target.id) {
      isBlocked(target.id)
        .then((value) => {
          if (active) setBlocked(value);
        })
        .catch(() => undefined);

      fetchUserReputation(target.id)
        .then((next) => {
          if (active && next) setReputation(next);
        })
        .catch(() => undefined);
    }

    const applySlides = (nextSlides: PreviewSlide[]) => {
      setFailedSlideIds(NO_FAILED_SLIDES);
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
    displaySlides.length === 0 ? 0 : Math.min(Math.max(0, slideIndex), displaySlides.length - 1);
  const currentSlideIsVideo = displaySlides[slideIndexSafe]?.kind === 'video';

  useEffect(() => {
    if (!visible) return;
    const maxOffset = Math.max(0, (displaySlides.length - 1) * slideWidth);
    if (offsetRef.current > maxOffset) {
      offsetRef.current = maxOffset;
      listRef.current?.scrollToOffset({ offset: maxOffset, animated: false });
    }
  }, [displaySlides.length, slideWidth, visible]);

  // Fotoğraflarda 3 saniyede bir sonraki slayta otomatik geçer; videolar
  // otomatik geçmez. Kullanıcı sürüklerken, düzenleyici veya kapak seçici
  // açıkken durur, parmağını bıraktıktan sonra yeniden başlar.
  useEffect(() => {
    if (
      !visible ||
      dragging ||
      displaySlides.length <= 1 ||
      currentSlideIsVideo ||
      coverPickerOpen ||
      editorOpen
    ) {
      return;
    }
    const timer = setTimeout(() => {
      // Kapanma animasyonu sırasında slayt değiştirme: kart aşağı süzülürken
      // görselin yatay kayması sıçrama gibi görünür.
      if (closingRef.current) return;
      const next = (slideIndexSafe + 1) % displaySlides.length;
      setSlideIndex(next);
      listRef.current?.scrollToIndex({ index: next, animated: true });
    }, 3000);
    return () => clearTimeout(timer);
  }, [
    visible,
    dragging,
    slideIndexSafe,
    displaySlides.length,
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
  const isOfficialAccount = isOfficialSigoAccount(info?.id ?? target.id);
  const country = isOfficialAccount
    ? null
    : getCountry(info?.countryCode ?? target.countryCode ?? null);
  const display = info ? displayName(info) : target.username;
  const username = info?.username ?? target.username;
  const targetId = info?.id ?? target.id;
  /** Yazarın taktığı çerçeve: kimlik satırındaki avatarda da görünsün. */
  const authorFrame = useAvatarFrame(targetId);
  const showEmptyMedia = displaySlides.length === 0;
  const coverPhotos: DiscoverCoverPhoto[] = displaySlides
    .map((slide) => ({ slide, mediaId: previewSlideCoverMediaId(slide) }))
    .filter(
      (entry): entry is { slide: PreviewSlide; mediaId: string } =>
        typeof entry.mediaId === 'string' && entry.mediaId.length > 0
    )
    .map(({ slide, mediaId }) => ({ id: mediaId, url: slide.url }));
  const currentSlide = displaySlides[slideIndexSafe];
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

  const refreshAdminTarget = useCallback(() => {
    const id = targetId;
    void fetchPublicProfileDeduped({ id })
      .then((profile) => {
        if (!profile) return;
        const next = infoFromPublic(profile);
        avatarRef.current = next.avatarUrl;
        setInfo(next);
        setNotFound(false);
        setLoadFailed(false);
        fetchProfilePresence(id)
          .then((nextPresence) => {
            if (nextPresence) setPresence(nextPresence);
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);
  }, [targetId]);

  const handleAdminDeleted = useCallback(
    (deletedId: string) => {
      if (deletedId !== target.id) return;
      setAdminOpen(false);
      onClose();
      setTimeout(() => {
        Alert.alert(
          'Hesap silindi',
          `@${target.username} hesabı silindi; kurtarma arşivine taşındı.`,
          [{ text: t('common.ok') }]
        );
      }, 220);
    },
    [onClose, t, target.id, target.username]
  );

  function handleCoverSaved() {
    setCoverNoticeKey('feed.discoverCoverUpdated');
  }

  function settleAtOffset(x: number) {
    if (displaySlides.length === 0) return;
    const index = Math.max(0, Math.min(displaySlides.length - 1, Math.round(x / slideWidth)));
    setSlideIndex(index);
    setDragging(false);
  }

  async function openCardEditor() {
    if (editorOpening) return;
    setEditorErrorKey(null);
    setEditorOpening(true);
    try {
      const state = await ensureProfileCardMedia();
      const syncedItems = syncCardItemsAvatar(state.items, avatarUri);
      const nextSlides = buildPreviewSlidesFromCardMedia(syncedItems);
      setCardItems(syncedItems);
      setSlides(nextSlides);
      setFailedSlideIds(NO_FAILED_SLIDES);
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
    const syncedItems = syncCardItemsAvatar(nextItems, avatarUri);
    const nextSlides = buildPreviewSlidesFromCardMedia(syncedItems);
    setCardItems(syncedItems);
    setSlides(nextSlides);
    setFailedSlideIds(NO_FAILED_SLIDES);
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
      onRequestClose={() => {
        if (adminOpen) setAdminOpen(false);
        else dismiss();
      }}
    >
      {/*
        Kart bir Modal içinde sunulur; iOS açık bir sunumun üstüne ikinci bir
        Modal sunamıyor. Rozet bilgi kartı da bir Modal olduğundan burada kartın
        kendi ağacına yerel bir sağlayıcı konur: rozete dokununca bilgi kartı
        kartın üstünde açılır.
      */}
      <BadgeInfoProvider>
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
            ) : mediaHeight !== null ? (
              <FlatList
                ref={listRef}
                data={displaySlides}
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
                style={[
                  styles.slideList,
                  { height: mediaHeight },
                ]}
                renderItem={({ item, index }) => {
                  const active = index === slideIndexSafe;
                  return (
                    <View
                      style={[
                        styles.slide,
                        { width: slideWidth, height: mediaHeight },
                      ]}
                    >
                      <PreviewSlideMedia
                        slide={item}
                        showVideo={item.kind === 'video' && active && visible}
                        onSlideError={handleSlideError}
                      />
                    </View>
                  );
                }}
              />
            ) : null}

            <LinearGradient
              colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']}
              style={styles.topScrim}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
              style={[styles.bottomScrim, { bottom: sheetHeight ?? 0 }]}
              pointerEvents="none"
            />

            {!isSelf && adminMe ? (
              <AdminProfileTriggerButton
                variant="overlay"
                onPress={() => setAdminOpen(true)}
                style={[styles.closeButton, styles.editButton]}
              />
            ) : null}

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

            {/* Değerlendirme: üst sağda kapat düğmesinin yanındaki yıldız simgesi
                paneli açar; oy verilmişse simge dolu ve altın renk görünür. */}
            {canRate && !blocked ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('reputation.rateUser')}
                accessibilityState={{ expanded: ratingOpen }}
                hitSlop={8}
                onPress={() => setRatingOpen((open) => !open)}
                style={({ pressed }) => [
                  styles.closeButton,
                  styles.ratingButtonEnd,
                  pressed ? { opacity: 0.75 } : null,
                ]}
              >
                <Ionicons
                  name={viewerRated || ratingOpen ? 'star' : 'star-outline'}
                  size={20}
                  color={viewerRated ? '#F5C451' : '#FFFFFF'}
                />
                {!viewerRated && !ratingOpen ? <View style={styles.ratingDot} /> : null}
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
            onLayout={handleSheetLayout}
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm },
            ]}
          >
            {displaySlides.length > 1 ? (
              displaySlides.length <= 12 ? (
                <View style={styles.dots} pointerEvents="none">
                  {displaySlides.map((slide, index) => (
                    <View
                      key={slide.id}
                      style={[styles.dot, index === slideIndexSafe ? styles.dotActive : null]}
                    />
                  ))}
                </View>
              ) : (
                <View style={styles.counter} pointerEvents="none">
                  <AppText variant="small" style={{ color: '#FFFFFF' }}>
                    {`${slideIndexSafe + 1} / ${displaySlides.length}`}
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
                  <UserName
                    name={display}
                    userId={targetId}
                    surface="profile"
                    badgeSize="md"
                    numberOfLines={1}
                    gap={4}
                    style={styles.nameText}
                    rowStyle={styles.nameRow}
                    trailing={
                      <>
                        {info?.identityVerified ? (
                          <VerifiedBadge size={17} gender={info.identityGender} />
                        ) : null}
                        {isVip ? <VipBadge size="xs" /> : null}
                        {isRich ? <RichBadge size="xs" /> : null}
                      </>
                    }
                  />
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
                  {age !== null && !isOfficialAccount ? (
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

                {/* Yayıncı seviyesi: kadın yayıncıların arama dakikası ve aktif
                    günlerine göre ulaştığı kademe ve toplam istatistikleri. */}
                {showBroadcasterLevel && broadcasterLevel ? (
                  <View style={{ marginTop: spacing.xs, alignItems: 'flex-start' }}>
                    <BroadcasterLevelBadge info={broadcasterLevel} tone="dark" showStats />
                  </View>
                ) : null}

                {/* VIP seviyesi ve kidemi: itibarı profil kartında görünür kılar. */}
                {vipTenure.memberLevel ? (
                  <View style={{ marginTop: spacing.xs }}>
                    <VipMemberChip level={vipTenure.memberLevel} months={vipTenure.memberMonths} />
                  </View>
                ) : null}

                {/* Kaç kişi görüntülediği: mor camsı rozet, göz simgesi ve
                    sıkıştırılmış sayı. Sayı yoksa (0 veya RPC yok) satır gizli. */}
                {viewCount !== null && viewCount > 0 ? (
                  <View style={styles.viewsPill}>
                    <Ionicons name="eye" size={12} color="#C4B5FD" />
                    <AppText style={styles.viewsPillText} numberOfLines={1}>
                      {t('public.viewedByCount', {
                        count: formatNumber(viewCount, {
                          notation: 'compact',
                          maximumFractionDigits: 1,
                        }),
                      })}
                    </AppText>
                  </View>
                ) : null}

                {/* Karşı tarafın internet durumu: kendi cihazından bildirdiği
                    taze hız varsa ayrı bir satırda rozet olarak görünür. */}
                {!isSelf && networkSpeedOn && presence?.speedMbps != null ? (
                  <PeerNetworkChip mbps={presence.speedMbps} />
                ) : null}

                {!isSelf && reputation ? <ReputationBadgeRow reputation={reputation} /> : null}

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
                          {callEnabled && !isOfficialAccount && price !== null && canCallCallee(info ? info.gender : target.gender) ? (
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

                        {canRate && ratingOpen ? (
                          <RatingControls
                            key={target.id}
                            rateeId={target.id}
                            initialRespect={reputation?.viewer.respect ?? null}
                            initialTags={reputation?.viewer.tags ?? []}
                            tone="dark"
                            expanded
                            title={t('reputation.rateUser')}
                            onSubmitted={() => {
                              // Yeni oy saygı sayaçlarını değiştirir; kartı tazele.
                              fetchUserReputation(target.id, { force: true })
                                .then((next) => {
                                  if (next) setReputation(next);
                                })
                                .catch(() => undefined);
                            }}
                          />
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
        {!isSelf && adminMe ? (
          <AdminProfilePanel
            me={adminMe}
            target={{
              id: targetId,
              username,
              name: display,
              avatarUrl: avatarUri,
            }}
            visible={adminOpen}
            onClose={() => setAdminOpen(false)}
            onChanged={refreshAdminTarget}
            onDeleted={handleAdminDeleted}
            onLeaveHost={onClose}
          />
        ) : null}
      </View>
      </BadgeInfoProvider>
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
    /** Slayt listesi kartın üst kenarından alt panelin üst kenarına kadar
     * uzanır; yükseklik panel ölçümüyle birlikte güncellenir. */
    slideList: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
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
      left: 0,
      right: 0,
      height: MEDIA_BOTTOM_SCRIM_HEIGHT,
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
    /** Kapat düğmesinin hemen yanında (solda/içeride) duran değerlendirme simgesi. */
    ratingButtonEnd: {
      end: spacing.md + 48,
    },
    ratingDot: {
      position: 'absolute',
      top: 7,
      end: 7,
      width: 9,
      height: 9,
      borderRadius: radius.full,
      backgroundColor: '#F5C451',
      borderWidth: 1.5,
      borderColor: 'rgba(0,0,0,0.55)',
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
    viewsPill: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 26,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: 'rgba(167,139,250,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(167,139,250,0.35)',
    },
    viewsPillText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      letterSpacing: 0.1,
      color: 'rgba(221,214,254,0.95)',
      flexShrink: 1,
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
