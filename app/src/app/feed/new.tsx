import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useEvent } from 'expo';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { formatClockDate, formatClockTime } from '@/features/worldClock/clock';
import { COUNTRY_TIMEZONES } from '@/features/worldClock/timezones';
import { useClockNow } from '@/features/worldClock/useClockNow';
import { useContentConsent } from '@/features/legal/useContentConsent';
import { fetchFeedSettings } from '@/features/feed/api';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import { mediaCompressionAvailable } from '@/features/media/compress';
import { createVideoThumb } from '@/features/media/thumbs';
import type { FeedSettings } from '@/features/feed/types';
import {
  cancelUploadJob,
  enqueueFeedPost,
  latestUnfinishedJob,
  useUploadJobs,
  type QueueAsset,
} from '@/features/feed/uploadQueue';
import { STORY_ROUTE } from '@/features/stories/routes';
import { createPrivatePhoto, toPrivatePhotoError } from '@/features/privatePhotos/api';
import {
  pickPrivatePhoto,
  uploadPrivatePhoto,
  type PickedPrivatePhoto,
} from '@/features/privatePhotos/media';
import {
  PRIVATE_BADGE_GRADIENT,
  PRIVATE_GOLD_INK,
  PRIVATE_GOLD_PILL,
  PRIVATE_GRADIENT,
  PRIVATE_PINK,
} from '@/features/privatePhotos/tokens';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

interface DraftAsset {
  id: string;
  uri: string;
  kind: 'photo' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
}

const FALLBACK_LIMITS: FeedSettings = {
  enabled: true,
  maxPhotos: 10,
  maxImageBytes: 5 * 1024 * 1024,
  maxVideoBytes: 50 * 1024 * 1024,
  maxVideoSeconds: 180,
  maxCaptionLength: 2200,
  maxCommentLength: 1000,
  previewSeconds: 3,
  restrictedContent: false,
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// HEIC/HEIF/AVIF kaynakları picker'dan orijinal olarak gelir; gönderim kuyruğunda JPEG'e çevrilir.
const PICKER_IMAGE_TYPES = [...IMAGE_TYPES, 'image/heic', 'image/heif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];

/** Açıklama kutusunun yükseklik aralığı: boşken davet, dolarken satır satır büyür. */
const CAPTION_MIN_HEIGHT = 110;
const CAPTION_MAX_HEIGHT = 260;

const MIN_PRIVATE_PRICE = 10;
const MAX_PRIVATE_PRICE = 1_000_000;
const MAX_PRIVATE_CAPTION = 500;
const PRIVATE_PRICE_PRESETS = [250, 400, 500, 1000];
/** Canlı yayının mor–pembe rozeti; `/live` ekranındaki başlık kartıyla aynı dil. */
const LIVE_GRADIENT = ['#7C3AED', '#DB2777'] as const;
/** Gönderimin altına dizilen politika bağlantıları: tek satırda, yan yana. */
const POLICY_LINKS = [
  { slug: 'image-consent', titleKey: 'legal.imageConsentTitle' },
  { slug: 'adult-content', titleKey: 'legal.adultContentTitle' },
  { slug: 'complaints-appeals', titleKey: 'legal.complaintsAppealsTitle' },
] as const;

function extensionOf(nameOrUri: string): string {
  const clean = nameOrUri.split('?')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function resolveContentType(kind: 'photo' | 'video', declared: string | undefined, name: string): string {
  if (declared && (PICKER_IMAGE_TYPES.includes(declared) || VIDEO_TYPES.includes(declared))) return declared;
  const ext = extensionOf(name);
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
    avif: 'image/avif',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
    '3gp': 'video/3gpp',
  };
  return map[ext] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

function webFileSize(raw: unknown): number | null {
  const file = raw as { size?: number } | undefined;
  return typeof file?.size === 'number' ? file.size : null;
}

async function assetFromPicker(asset: ImagePicker.ImagePickerAsset, index: number): Promise<DraftAsset> {
  const kind = asset.type === 'video' ? 'video' : 'photo';
  const name =
    asset.fileName ??
    `feed-${Date.now()}-${index}.${kind === 'video' ? 'mp4' : 'jpg'}`;
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    uri: asset.uri,
    kind,
    width: asset.width || null,
    height: asset.height || null,
    durationMs: kind === 'video' ? (asset.duration ?? null) : null,
    sizeBytes: asset.fileSize ?? webFileSize(asset.file) ?? null,
    fileName: name,
    contentType: resolveContentType(kind, asset.mimeType, name),
    rawFile: asset.file,
  };
}

function DraftVideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = true;
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const ready = status.status === 'readyToPlay';
  const [poster, setPoster] = useState<string | null>(null);
  useEffect(() => {
    player.play();
    return () => player.pause();
  }, [player]);
  // Oynatıcı hazır olana kadar (ör. iPhone HEVC klibi geç açılırsa) ilk kareyi
  // göster; kart hiçbir zaman siyah beklemez.
  useEffect(() => {
    let active = true;
    void createVideoThumb(uri, 250)
      .then((result) => {
        if (active && result?.uri) setPoster(result.uri);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [uri]);
  if (ready) {
    return <VideoView player={player} style={{ width: '100%', height: 260 }} contentFit="contain" nativeControls />;
  }
  if (poster) {
    return (
      <Image source={{ uri: poster }} style={{ width: '100%', height: 260, backgroundColor: '#000' }} contentFit="contain" />
    );
  }
  return <VideoView player={player} style={{ width: '100%', height: 260 }} contentFit="contain" nativeControls />;
}

export default function NewPostScreen() {
  return (
    <FeatureGuard feature="feed.new_screen">
      <NewPostScreenInner />
    </FeatureGuard>
  );
}

function CountryGalleryDateTime({ code }: { code: string }) {
  const { locale, timeFormat } = useI18n();
  const now = useClockNow();
  const timeZone = COUNTRY_TIMEZONES[code] ?? 'UTC';
  const date = formatClockDate(now, timeZone, locale);
  const time = formatClockTime(now, timeZone, locale, timeFormat);
  return (
    <View style={styles.galleryDateTimeRow}>
      {date ? (
        <View style={styles.galleryDatePart}>
          <Ionicons name="calendar-outline" size={12} color="rgba(255,255,255,0.9)" />
          <AppText
            variant="small"
            color="rgba(255,255,255,0.94)"
            style={styles.galleryDateText}
            numberOfLines={2}
          >
            {date}
          </AppText>
        </View>
      ) : null}
      <View style={styles.galleryTimePill}>
        <Ionicons name="time-outline" size={12} color="#FFFFFF" />
        <AppText variant="small" color="#FFFFFF" style={styles.galleryTimeText}>
          {time}
        </AppText>
      </View>
    </View>
  );
}

function NewPostScreenInner() {
  const { t, language, formatNumber } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ country?: string }>();
  const galleryCountry = getCountry(
    typeof params.country === 'string' ? params.country.toUpperCase() : null
  );
  const galleryCountryCode = galleryCountry?.code ?? null;
  const privateEnabled = useFeature('private_photos.new') && !galleryCountry;
  // Hikâye ve canlı yayın kısayolları: hedef ekran kendi bayrağı kapalıysa
  // oraya giden düğme hiç gösterilmez, kullanıcı boş bir ekranla karşılaşmaz.
  const storyOn = useFeature('stories.enabled');
  const liveDirectoryOn = useFeature('live.directory');
  const liveStartOn = useFeature('live.start');
  const feedUploadOn = useFeature('feed.upload_screen');
  const liveOn = liveDirectoryOn && liveStartOn;
  const [mode, setMode] = useState<'public' | 'private'>('public');
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  // Genel gönderi durumu
  const [settings, setSettings] = useState<FeedSettings | null>(null);
  const [assets, setAssets] = useState<DraftAsset[]>([]);
  const [caption, setCaption] = useState('');
  // Açıklama kutusu yazıyla birlikte büyür: kısa not için dev bir alan, uzun
  // not için ise kaybolan satırlar yerine ekrana göre şekillenen bir yükseklik.
  const [captionHeight, setCaptionHeight] = useState(CAPTION_MIN_HEIGHT);
  const jobs = useUploadJobs();
  const activeJob = latestUnfinishedJob(jobs);

  // Özel fotoğraf durumu
  const [privatePicked, setPrivatePicked] = useState<PickedPrivatePhoto | null>(null);
  const [privateCaption, setPrivateCaption] = useState('');
  const [priceText, setPriceText] = useState('');
  const [accepted, setAccepted] = useState(false);
  // Yükleme öncesi hak/rıza beyanı (public feed + özel fotoğraf için ortak).
  // Hesap başına bir kez alınır; sunucuda kayıtlıysa kart hiç gösterilmez.
  const consent = useContentConsent(user?.id ?? null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [privateBusy, setPrivateBusy] = useState<'pick' | 'upload' | null>(null);
  const [privateProgress, setPrivateProgress] = useState(0);

  const [error, setError] = useState<TranslationKey | null>(null);

  useEffect(() => {
    fetchFeedSettings()
      .then(setSettings)
      .catch(() => setSettings(FALLBACK_LIMITS));
  }, []);

  const limits = settings ?? FALLBACK_LIMITS;
  const activeMode: 'public' | 'private' = privateEnabled && mode === 'private' ? 'private' : 'public';
  const videoDraft = assets.find((asset) => asset.kind === 'video') ?? null;
  const hasVideo = Boolean(videoDraft);
  const hasAssets = assets.length > 0;
  const countLimit = hasVideo ? 1 : limits.maxPhotos;
  // Karışım kuralı (tek gönderide video + fotoğraf yok) yüzünden seçim yolları
  // seçime göre daralır: fotoğraf varken video yolları, video varken fotoğraf
  // yolları gösterilmez — aksi hâlde dokunuş diğer türü sessizce siliyor.
  const photoCount = assets.filter((asset) => asset.kind === 'photo').length;
  const photosFull = photoCount >= limits.maxPhotos;
  const canAddPhoto = !hasVideo && !photosFull;
  const showVideoPaths = hasVideo || !hasAssets;

  const price = Number(priceText.replace(/[^\d]/g, ''));
  const validPrice = Number.isFinite(price) && price >= MIN_PRIVATE_PRICE && price <= MAX_PRIVATE_PRICE;
  const sellerShare = validPrice ? Math.floor((price * 60) / 100) : 0;
  const commission = validPrice ? price - sellerShare : 0;
  const uploadPercent = Math.min(100, Math.round(privateProgress * 100));

  const addPicked = useCallback((picked: ImagePicker.ImagePickerAsset[], pickMode: 'photo' | 'video') => {
    if (picked.length === 0) return;
    void Promise.all(picked.map(assetFromPicker)).then((next) => {
      setError(null);
      setAssets((prev) => {
        if (pickMode === 'video') return next.slice(0, 1);
        const photos = prev.filter((asset) => asset.kind === 'photo');
        return [...photos, ...next.filter((asset) => asset.kind === 'photo')].slice(0, limits.maxPhotos);
      });
    });
  }, [limits.maxPhotos]);

  async function pickFromLibrary(pickMode: 'photo' | 'video') {
    setError(null);
    // iOS PHPicker fotoğraf için izin istemez; Android 13+ sistem seçicisi de
    // çalışma zamanı izni gerektirmez (Android 14 "limited" modu granted=false
    // döndürebildiği için Android'de izin sormuyoruz). Passthrough video
    // orijinaline erişim için yalnızca iOS'ta video seçiminde izin istenir.
    if (Platform.OS === 'ios' && pickMode === 'video') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        setError('feed.errors.permission');
        return;
      }
    }
    // Sıkıştırıcı varsa picker orijinali anında döndürür; JPEG/H.264 dönüşümü
    // gönderim kuyruğunda (ilerleme kartıyla) yapılır. Eski derlemede
    // sıkıştırıcı yoksa picker içinde uyumlu temsile çevrilir.
    const fastLibrary = mediaCompressionAvailable();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: [pickMode === 'photo' ? 'images' : 'videos'],
      allowsMultipleSelection: pickMode === 'photo',
      selectionLimit: pickMode === 'photo' ? limits.maxPhotos : 1,
      quality: fastLibrary ? 1 : 0.85,
      ...(Platform.OS === 'ios'
        ? {
            preferredAssetRepresentationMode: fastLibrary
              ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
              : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
          }
        : null),
    });
    if (!result.canceled) addPicked(result.assets, pickMode);
  }

  async function captureWithCamera(pickMode: 'photo' | 'video') {
    setError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('feed.errors.permission');
      return;
    }
    const fastCapture = mediaCompressionAvailable();
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: [pickMode === 'photo' ? 'images' : 'videos'],
      // Kamera videoları .MOV/HEVC gelebilir; H.264 MP4'e çevrim seçim anında
      // değil gönderim kuyruğunda yapılır.
      quality: fastCapture ? 1 : 0.85,
    });
    if (!result.canceled && result.assets[0]) addPicked([result.assets[0]], pickMode);
  }

  function removeAsset(id: string) {
    setAssets((prev) => prev.filter((asset) => asset.id !== id));
  }

  /**
   * Kapağı değiştirir: gönderinin ilk karesi akış kartında kapak olarak
   * çizildiği için sıralamanın başına almak, kullanıcıya "hangisi görünsün"
   * sorusunun tek dokunuşluk yanıtını verir.
   */
  function moveToFront(id: string) {
    setAssets((prev) => {
      const index = prev.findIndex((asset) => asset.id === id);
      if (index <= 0) return prev;
      const next = prev.slice();
      const [picked] = next.splice(index, 1);
      return [picked, ...next];
    });
  }

  function validate(): TranslationKey | null {
    if (!limits.enabled) return 'feed.errors.disabled';
    if (assets.length === 0) return 'feed.errors.mediaRequired';
    if (caption.length > limits.maxCaptionLength) return 'feed.errors.captionTooLong';
    if (assets.some((asset) => asset.kind === 'photo') && hasVideo) return 'feed.errors.mix';
    if (assets.filter((asset) => asset.kind === 'photo').length > limits.maxPhotos) return 'feed.errors.tooMany';
    for (const asset of assets) {
      if (asset.kind === 'photo') {
        if (!PICKER_IMAGE_TYPES.includes(asset.contentType)) return 'feed.errors.unsupportedType';
        // Cihazda sıkıştırma varsa büyük orijinaller (ör. 12 MP kamera / HEIC)
        // kuyrukta JPEG'e indirilir; boyut sınırı yükleme sonrası sunucuda ve
        // sıkıştırılmış boyut üzerinden doğrulanır. Sıkıştırıcı yoksa (web)
        // orijinal dosya gideceği için burada reddedilir.
        if (!mediaCompressionAvailable() && asset.sizeBytes && asset.sizeBytes > limits.maxImageBytes) {
          return 'feed.errors.imageTooLarge';
        }
      } else {
        if (!VIDEO_TYPES.includes(asset.contentType)) return 'feed.errors.unsupportedType';
        if (!asset.durationMs) return 'feed.errors.videoDuration';
      }
    }
    return null;
  }

  async function publish() {
    if (consentBusy) return;
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    if (!user) {
      router.push('/login');
      return;
    }
    // Onay kutusu kaldırıldı: gönderim, hesabın ilk rıza beyanıdır ve beyan
    // aşağıdaki politikaların kabulü sayılarak aynı istekte sunucuya yazılır.
    setConsentBusy(true);
    setError(null);
    try {
      await consent.save();
    } catch {
      setError('legal.contentConsentSaveError');
      setConsentBusy(false);
      return;
    }
    setConsentBusy(false);
    const queueAssets: QueueAsset[] = assets.map((asset) => ({ ...asset }));
    enqueueFeedPost({
      userId: user.id,
      caption: caption.trim() || '',
      assets: queueAssets,
      countryCode: galleryCountryCode,
    });
    setError(null);
    setAssets([]);
    setCaption('');
    router.back();
  }

  async function choosePrivate(source: 'library' | 'camera') {
    setError(null);
    setPrivateBusy('pick');
    try {
      const result = await pickPrivatePhoto(source);
      if (result) setPrivatePicked(result);
    } catch (caught) {
      setError(caught instanceof DataError ? caught.messageKey : 'feed.errors.permission');
    } finally {
      setPrivateBusy(null);
    }
  }

  async function publishPrivate() {
    setError(null);
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!privateEnabled) return;
    if (!privatePicked) {
      setError('privatePhotos.errors.mediaRequired');
      return;
    }
    if (privateCaption.trim().length > MAX_PRIVATE_CAPTION) {
      setError('privatePhotos.errors.captionTooLong');
      return;
    }
    if (!validPrice) {
      setError('privatePhotos.errors.invalidPrice');
      return;
    }
    if (!accepted) {
      setError('privatePhotos.errors.termsRequired');
      return;
    }
    if (!consent.accepted) {
      setError('legal.contentConsentError');
      return;
    }
    setPrivateBusy('upload');
    setPrivateProgress(0);
    try {
      await consent.save();
      const uploaded = await uploadPrivatePhoto(user.id, privatePicked, (ratio) => setPrivateProgress(ratio)).promise;
      await createPrivatePhoto({
        caption: privateCaption.trim() || null,
        priceCoins: price,
        previewUrl: uploaded.previewUrl,
        originalKey: uploaded.originalKey,
      });
      markFeedDirty();
      router.replace('/private-photos/sales');
    } catch (caught) {
      setError(
        caught instanceof DataError
          ? caught.messageKey
          : toPrivatePhotoError(caught, 'privatePhotos.errors.publish').messageKey
      );
    } finally {
      setPrivateBusy(null);
    }
  }

  function phaseLabel(): TranslationKey {
    switch (activeJob?.phase) {
      case 'compressing':
        return 'feed.upload.phase.compressing';
      case 'uploading':
        return 'feed.upload.phase.uploading';
      case 'publishing':
        return 'feed.upload.phase.publishing';
      default:
        return 'feed.upload.phase.queued';
    }
  }

  const activePercent = activeJob ? Math.min(100, Math.round(activeJob.progress * 100)) : 0;
  // Klavye açılınca Screen'deki KeyboardAvoidingView alanı küçültür; kısa gecikmeden
  // sonra sona kaydırarak açıklama/fiyat alanını klavyenin üstünde tutarız.
  function scrollFieldIntoView() {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
  }
  const canPublish = hasAssets && limits.enabled && activeMode === 'public' && !consentBusy;
  // Soluk ve dokununca hiçbir şey olmayan düğme yerine: eksik adım düğmenin
  // üstünde yazılı, düğme de basıldığında ya gönderir ya da hatayı gösterir.
  const missingHint = consentBusy
    ? null
    : !limits.enabled
      ? t('feed.disabled')
      : !hasAssets
        ? t('feed.errors.mediaRequired')
        : null;

  function tapPublish() {
    const validation = validate();
    void publish();
    // Hata bandı ekranın başında: görülmeyen bir uyarı, uyarısız dokunuşla aynı.
    if (validation) setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 60);
  }

  const limitsHint = mediaCompressionAvailable()
    ? t('feed.limits', { photos: limits.maxPhotos })
    : t('feed.limitsNoCompress', { photos: limits.maxPhotos });
  const counterColor =
    caption.length > limits.maxCaptionLength * 0.9 ? colors.warning : colors.muted;
  const privateCanPublish =
    Boolean(privatePicked) && validPrice && accepted && consent.accepted && privateBusy === null && privateEnabled;
  const switchLocked = privateBusy === 'upload';

  function selectMode(next: 'public' | 'private') {
    if (switchLocked || next === mode) return;
    if (next === 'private' && !privateEnabled) return;
    setError(null);
    setMode(next);
  }

  return (
    <Screen scroll scrollRef={scrollRef}>
      <BackHeader
        title={t('feed.create')}
        subtitle={
          galleryCountry
            ? `${flagEmoji(galleryCountry.code)} ${countryName(galleryCountry, language)}`
            : undefined
        }
      />

      {galleryCountry ? (
        <View style={{ marginBottom: spacing.md }}>
          <LinearGradient
            colors={['#0EA5E9', '#6366F1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.galleryBanner}
          >
            <View style={styles.galleryBannerFlag}>
              <AppText style={{ fontSize: 24, lineHeight: 29 }}>
                {flagEmoji(galleryCountry.code)}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="small" color="rgba(255,255,255,0.86)" style={{ fontWeight: '700' }}>
                {t('countryGallery.badge')}
              </AppText>
              <AppText variant="heading" color="#FFFFFF">
                {countryName(galleryCountry, language)}
              </AppText>
              <CountryGalleryDateTime code={galleryCountry.code} />
              <AppText variant="small" color="rgba(255,255,255,0.9)">
                {t('countryGallery.composerHint', { country: countryName(galleryCountry, language) })}
              </AppText>
            </View>
          </LinearGradient>
        </View>
      ) : null}

      {activeJob ? (
        <View style={styles.uploadBanner}>
          <View style={styles.rowCenter}>
            <View style={styles.uploadIconCircle}>
              <Ionicons name="cloud-upload-outline" size={19} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" style={{ fontSize: 15 }}>
                {t('feed.upload.inProgress')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t(phaseLabel())}
              </AppText>
            </View>
            <View style={styles.percentPill}>
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                {activePercent}%
              </AppText>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={{ width: `${activePercent}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
          </View>
          <AppText variant="small" color={colors.muted}>
            {t('feed.upload.returnHint')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
            {activeJob.phase !== 'publishing' ? (
              <SmallAction label={t('feed.upload.cancel')} onPress={() => cancelUploadJob(activeJob.id)} />
            ) : null}
            {feedUploadOn ? (
              <SmallAction label={t('feed.upload.open')} primary onPress={() => router.push('/feed/upload')} />
            ) : null}
          </View>
        </View>
      ) : null}

      {privateEnabled ? (
        <View style={styles.segmentWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: activeMode === 'public' }}
            disabled={switchLocked}
            onPress={() => selectMode('public')}
            style={({ pressed }) => [
              styles.segmentTab,
              activeMode === 'public' ? styles.segmentTabActive : null,
              pressed ? { opacity: 0.85 } : null,
              switchLocked ? { opacity: 0.5 } : null,
            ]}
          >
            <Ionicons
              name="images-outline"
              size={16}
              color={activeMode === 'public' ? colors.onPrimary : colors.textSecondary}
            />
            <AppText
              variant="caption"
              color={activeMode === 'public' ? colors.onPrimary : colors.textSecondary}
              style={{ fontWeight: '800', fontSize: 13 }}
            >
              {t('feed.share')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: activeMode === 'private' }}
            disabled={switchLocked}
            onPress={() => selectMode('private')}
            style={({ pressed }) => [
              styles.segmentTab,
              activeMode === 'private' ? styles.segmentTabPrivateActive : null,
              pressed ? { opacity: 0.85 } : null,
              switchLocked ? { opacity: 0.5 } : null,
            ]}
          >
            <Ionicons
              name="lock-closed"
              size={15}
              color={activeMode === 'private' ? '#FFFFFF' : colors.textSecondary}
            />
            <AppText
              variant="caption"
              color={activeMode === 'private' ? '#FFFFFF' : colors.textSecondary}
              style={{ fontWeight: '800', fontSize: 13 }}
            >
              {t('privatePhotos.category')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {!limits.enabled && activeMode === 'public' ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="info" message={t('feed.disabled')} />
        </View>
      ) : null}
      {error ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      {activeMode === 'public' ? (
        <>
          <View style={styles.card}>
            {/* Bölüm başlığı yalnızca adı taşır: seçim daveti ve limit bilgisi
                tek yerde (boş medya alanının içinde) yazar, iki kez tekrarlanmaz. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={styles.sectionIcon}>
                <Ionicons name="images-outline" size={16} color={PRIVATE_PINK} />
              </View>
              <AppText variant="caption" color={colors.text} style={{ flex: 1, fontWeight: '800', fontSize: 13.5 }}>
                {t('feed.mediaSection')}
              </AppText>
              <View style={styles.countPill}>
                <AppText variant="small" color={hasAssets ? colors.accent : colors.muted} style={{ fontWeight: '800' }}>
                  {assets.length}/{countLimit}
                </AppText>
              </View>
            </View>

            {hasVideo && videoDraft ? (
              <View style={styles.videoPreview}>
                <DraftVideoPreview key={videoDraft.uri} uri={videoDraft.uri} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.remove')}
                  hitSlop={8}
                  onPress={() => removeAsset(videoDraft.id)}
                  style={styles.removeCircle}
                >
                  <Ionicons name="close" size={18} color="#FFFFFF" />
                </Pressable>
                <View style={styles.mediaBadge}>
                  <Ionicons name="videocam" size={12} color="#FFFFFF" />
                  <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                    {t('feed.video')}
                  </AppText>
                  {videoDraft.durationMs ? (
                    <AppText variant="small" color="rgba(255,255,255,0.8)">
                      · {Math.max(1, Math.round(videoDraft.durationMs / 1000))}s
                    </AppText>
                  ) : null}
                </View>
              </View>
            ) : hasAssets ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {assets.map((asset, index) => (
                  <View key={asset.id} style={styles.photoTile}>
                    <Image source={{ uri: asset.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    <LinearGradient
                      colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)']}
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    />
                    {index === 0 ? (
                      <View style={styles.coverBadge}>
                        <Ionicons name="star" size={10} color="#FFD34D" />
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('feed.makeCover')}
                        hitSlop={6}
                        onPress={() => moveToFront(asset.id)}
                        style={({ pressed }) => [
                          styles.coverPick,
                          pressed ? { backgroundColor: 'rgba(0,0,0,0.8)' } : null,
                        ]}
                      >
                        <Ionicons name="star-outline" size={13} color="#FFFFFF" />
                      </Pressable>
                    )}
                    <View style={styles.tileIndexBadge}>
                      <AppText style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{index + 1}</AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.remove')}
                      hitSlop={6}
                      onPress={() => removeAsset(asset.id)}
                      style={styles.tileRemove}
                    >
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ))}
                {canAddPhoto ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('feed.galleryPhotos')}
                    onPress={() => void pickFromLibrary('photo')}
                    style={({ pressed }) => [styles.photoTile, styles.addTile, pressed ? { opacity: 0.7 } : null]}
                  >
                    <View style={styles.addTileCircle}>
                      <Ionicons name="add" size={22} color={PRIVATE_PINK} />
                    </View>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('feed.galleryPhotos')}
                onPress={() => void pickFromLibrary('photo')}
                style={({ pressed }) => [styles.dropZone, pressed ? { opacity: 0.8 } : null]}
              >
                <LinearGradient colors={PRIVATE_BADGE_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dropIconCircle}>
                  <Ionicons name="images" size={26} color="#FFFFFF" />
                </LinearGradient>
                <AppText variant="heading" style={{ fontSize: 15.5, textAlign: 'center' }}>
                  {t('feed.pickHint')}
                </AppText>
                <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
                  {limitsHint}
                </AppText>
              </Pressable>
            )}

            {hasAssets && !hasVideo ? (
              <AppText variant="small" color={colors.muted}>
                {t('feed.coverHint')}
              </AppText>
            ) : null}

            {canAddPhoto || showVideoPaths ? (
              <View style={styles.sourceRow}>
                {canAddPhoto ? (
                  <MediaAction
                    icon="camera-outline"
                    label={t('feed.cameraPhoto')}
                    onPress={() => void captureWithCamera('photo')}
                  />
                ) : null}
                {showVideoPaths ? (
                  <>
                    <MediaAction
                      icon="film-outline"
                      label={t('feed.pickVideo')}
                      onPress={() => void pickFromLibrary('video')}
                    />
                    <MediaAction
                      icon="videocam-outline"
                      label={t('feed.recordVideo')}
                      onPress={() => void captureWithCamera('video')}
                    />
                  </>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={[styles.card, { marginTop: spacing.md }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={styles.sectionIcon}>
                <Ionicons name="create-outline" size={15} color={colors.accent} />
              </View>
              <AppText variant="caption" color={colors.text} style={{ flex: 1, fontWeight: '800', fontSize: 13.5 }}>
                {t('feed.captionSection')}
              </AppText>
              <AppText variant="small" color={counterColor} style={{ fontWeight: '700' }}>
                {caption.length}/{limits.maxCaptionLength}
              </AppText>
            </View>
            <Input
              value={caption}
              onChangeText={(value) => setCaption(value.slice(0, limits.maxCaptionLength))}
              placeholder={t('feed.captionPlaceholder')}
              onFocus={scrollFieldIntoView}
              multiline
              maxLength={limits.maxCaptionLength}
              onContentSizeChange={(event) =>
                setCaptionHeight(
                  Math.min(
                    CAPTION_MAX_HEIGHT,
                    Math.max(CAPTION_MIN_HEIGHT, event.nativeEvent.contentSize.height + spacing.lg)
                  )
                )
              }
              style={[styles.captionInput, { height: captionHeight }]}
            />
          </View>

          {/* Gönderinin yanı sıra iki paylaşım yolu daha var: hikâye ve canlı
              yayın kendi ekranında açılır, bu taslak onlara taşınmaz. */}
          {storyOn || liveOn ? (
            <View style={[styles.card, { marginTop: spacing.md, gap: spacing.sm }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={styles.sectionIcon}>
                  <Ionicons name="share-social-outline" size={15} color={colors.textSecondary} />
                </View>
                <AppText variant="caption" color={colors.text} style={{ fontWeight: '800', fontSize: 13.5 }}>
                  {t('feed.otherWays')}
                </AppText>
              </View>
              {storyOn ? (
                <ShareTarget
                  ramp={PRIVATE_BADGE_GRADIENT}
                  icon={<MaterialCommunityIcons name="filmstrip" size={15} color="#FFFFFF" />}
                  title={t('feed.storyTile')}
                  hint={t('feed.storyTileHint')}
                  onPress={() => router.push(STORY_ROUTE.composer)}
                />
              ) : null}
              {liveOn ? (
                <ShareTarget
                  ramp={LIVE_GRADIENT}
                  icon={<Ionicons name="videocam" size={14} color="#FFFFFF" />}
                  title={t('feed.liveTile')}
                  hint={t('feed.liveTileHint')}
                  onPress={() => router.push('/live')}
                />
              ) : null}
            </View>
          ) : null}

          {/* Onay kutusu yok: rıza beyanı hesap başına bir kez alınır ve
              gönderim sırasında sunucuya yazılır. Ekranda yalnızca politikaların
              yan yana dizilmiş küçük bağlantıları ile kabul varsayımı duruyor. */}
          <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.policyRail}
              contentContainerStyle={styles.policyRailContent}
            >
              {POLICY_LINKS.map((policy) => (
                <Pressable
                  key={policy.slug}
                  accessibilityRole="link"
                  hitSlop={8}
                  onPress={() => router.push(`/legal/${policy.slug}` as never)}
                  style={({ pressed }) => [styles.policyChip, pressed ? { opacity: 0.6 } : null]}
                >
                  <Ionicons name="document-text-outline" size={12} color={colors.textSecondary} />
                  <AppText
                    variant="small"
                    color={colors.textSecondary}
                    numberOfLines={1}
                    style={{ fontWeight: '600' }}
                  >
                    {t(policy.titleKey)}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <AppText variant="small" color={colors.muted}>
              {t('feed.policyAcceptHint')}
            </AppText>
          </View>

          <View style={{ gap: spacing.sm, marginTop: spacing.lg, paddingBottom: spacing.xxl }}>
            {missingHint ? (
              <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
                {missingHint}
              </AppText>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canPublish }}
              onPress={() => tapPublish()}
              style={({ pressed }) => [{ opacity: !canPublish ? 0.55 : pressed ? 0.88 : 1 }]}
            >
              <LinearGradient
                colors={PRIVATE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryCta}
              >
                <Ionicons
                  name={consentBusy ? 'cloud-upload-outline' : 'paper-plane'}
                  size={18}
                  color="#FFFFFF"
                />
                <AppText style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                  {t(consentBusy ? 'feed.publishing' : 'feed.publish')}
                </AppText>
              </LinearGradient>
            </Pressable>
            {hasAssets ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.back()}
                style={({ pressed }) => [styles.secondaryCta, pressed ? { opacity: 0.75 } : null]}
              >
                <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                  {t('common.cancel')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <View style={styles.privacyBanner}>
            <View style={styles.privacyIcon}>
              <MaterialCommunityIcons name="shield-lock-outline" size={20} color={PRIVATE_PINK} />
            </View>
            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('privatePhotos.sell.privacyHint')}
            </AppText>
          </View>

          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('privatePhotos.sell.pick')}
              onPress={() => void choosePrivate('library')}
              disabled={privateBusy !== null}
              style={({ pressed }) => [
                styles.privatePreview,
                !privatePicked ? styles.privatePreviewEmpty : null,
                pressed ? { opacity: 0.92 } : null,
              ]}
            >
              {privatePicked ? (
                <>
                  <Image source={{ uri: privatePicked.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <LinearGradient
                    colors={['rgba(24,6,16,0.12)', 'rgba(24,6,16,0.46)', 'rgba(12,3,10,0.86)']}
                    locations={[0, 0.55, 1]}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  <View style={styles.privateTopRow}>
                    <View style={styles.privateLockChip}>
                      <Ionicons name="lock-closed" size={12} color="#FFFFFF" />
                      <AppText style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>
                        {t('privatePhotos.card.title')}
                      </AppText>
                    </View>
                    <LinearGradient
                      colors={PRIVATE_BADGE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.exclusiveChip}
                    >
                      <MaterialCommunityIcons name="crown" size={12} color="#FFFFFF" />
                      <AppText style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>
                        {t('privatePhotos.badge.exclusive')}
                      </AppText>
                    </LinearGradient>
                  </View>
                  <View style={styles.privatePreviewCenter}>
                    <View style={styles.lockCircle}>
                      <Ionicons name="lock-closed" size={26} color="#FFFFFF" />
                    </View>
                    <AppText style={{ color: 'rgba(255,255,255,0.88)', fontSize: 11.5, fontWeight: '600', textAlign: 'center', paddingHorizontal: spacing.xl }}>
                      {t('privatePhotos.sell.previewHint')}
                    </AppText>
                  </View>
                  <View style={styles.changePill}>
                    <Ionicons name="camera-outline" size={13} color="#FFFFFF" />
                    <AppText style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                      {t('privatePhotos.sell.change')}
                    </AppText>
                  </View>
                </>
              ) : (
                <View style={styles.privatePreviewCenter}>
                  {privateBusy === 'pick' ? (
                    <ActivityIndicator color={PRIVATE_PINK} />
                  ) : (
                    <LinearGradient
                      colors={PRIVATE_BADGE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.privatePickCircle}
                    >
                      <Ionicons name="images-outline" size={28} color="#FFFFFF" />
                    </LinearGradient>
                  )}
                  <AppText variant="heading" style={{ fontSize: 15.5, textAlign: 'center' }}>
                    {t('privatePhotos.sell.pick')}
                  </AppText>
                  <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}>
                    {t('privatePhotos.sell.pickHint')}
                  </AppText>
                </View>
              )}
            </Pressable>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <MediaAction
                  icon="images-outline"
                  label={t('privatePhotos.sell.gallery')}
                  primary
                  onPress={() => void choosePrivate('library')}
                  disabled={privateBusy !== null}
                />
              </View>
              <View style={{ flex: 1 }}>
                <MediaAction
                  icon="camera-outline"
                  label={t('privatePhotos.sell.camera')}
                  onPress={() => void choosePrivate('camera')}
                  disabled={privateBusy !== null}
                />
              </View>
            </View>
          </View>

          <View style={[styles.card, { marginTop: spacing.md }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={styles.sectionIcon}>
                <Ionicons name="create-outline" size={15} color={colors.accent} />
              </View>
              <AppText variant="caption" color={colors.text} style={{ flex: 1, fontWeight: '800', fontSize: 13.5 }}>
                {t('privatePhotos.sell.captionLabel')}
              </AppText>
              <AppText variant="small" color={colors.muted} style={{ fontWeight: '700' }}>
                {privateCaption.length}/{MAX_PRIVATE_CAPTION}
              </AppText>
            </View>
            <Input
              placeholder={t('privatePhotos.sell.captionPlaceholder')}
              value={privateCaption}
              onChangeText={(value) => setPrivateCaption(value.slice(0, MAX_PRIVATE_CAPTION))}
              maxLength={MAX_PRIVATE_CAPTION}
              onFocus={scrollFieldIntoView}
              multiline
              style={styles.captionInput}
            />
            <View style={styles.rowCenter}>
              <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
              <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
                {t('privatePhotos.sell.captionHint')}
              </AppText>
            </View>

            <View style={styles.divider} />

            <Input
              label={t('privatePhotos.sell.priceLabel')}
              placeholder="250"
              value={priceText}
              onChangeText={(value) => setPriceText(value.replace(/[^\d]/g, '').slice(0, 7))}
              onFocus={scrollFieldIntoView}
              keyboardType="number-pad"
              style={{ fontWeight: '800', fontSize: 18 }}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PRIVATE_PRICE_PRESETS.map((quick) => {
                const active = price === quick;
                return (
                  <Pressable
                    key={quick}
                    accessibilityRole="button"
                    onPress={() => setPriceText(String(quick))}
                    style={({ pressed }) => [
                      styles.priceChip,
                      active ? styles.priceChipActive : null,
                      pressed ? { opacity: 0.8 } : null,
                    ]}
                  >
                    <Ionicons name="logo-bitcoin" size={11} color={active ? '#FFFFFF' : colors.coin} />
                    <AppText style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.text }}>
                      {quick}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.card, { marginTop: spacing.md }]}>
            <View style={styles.rowCenter}>
              <MaterialCommunityIcons name="crown" size={15} color={PRIVATE_PINK} />
              <AppText style={{ fontSize: 13.5, fontWeight: '800', color: colors.text, flex: 1 }}>
                {t('privatePhotos.sell.breakdownTitle')}
              </AppText>
              <View style={styles.goldPill}>
                <LinearGradient
                  colors={PRIVATE_GOLD_PILL}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <Ionicons name="logo-bitcoin" size={10} color={PRIVATE_GOLD_INK} />
                <AppText style={{ fontSize: 12, fontWeight: '800', color: PRIVATE_GOLD_INK }}>
                  {validPrice ? formatNumber(price) : '—'}
                </AppText>
              </View>
            </View>
            <View style={styles.breakdownRow}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('privatePhotos.sell.buyerPays')}
              </AppText>
              <AppText style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                {validPrice ? t('privatePhotos.coins', { count: formatNumber(price) }) : '—'}
              </AppText>
            </View>
            <View style={styles.breakdownRow}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('privatePhotos.sell.youEarn')}
              </AppText>
              <AppText style={{ fontSize: 14, fontWeight: '800', color: colors.success }}>
                {validPrice ? t('privatePhotos.coins', { count: formatNumber(sellerShare) }) : '—'}
              </AppText>
            </View>
            <View style={styles.breakdownRow}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('privatePhotos.sell.sigoShare')}
              </AppText>
              <AppText style={{ fontSize: 14, fontWeight: '800', color: PRIVATE_PINK }}>
                {validPrice ? t('privatePhotos.coins', { count: formatNumber(commission) }) : '—'}
              </AppText>
            </View>
            <View style={styles.splitTrack}>
              <View style={{ flex: 60, height: '100%', backgroundColor: colors.success }} />
              <View style={{ flex: 40, height: '100%', backgroundColor: PRIVATE_PINK }} />
            </View>
            <AppText variant="small" color={colors.muted}>
              {t('privatePhotos.sell.range', {
                min: formatNumber(MIN_PRIVATE_PRICE),
                max: formatNumber(MAX_PRIVATE_PRICE),
              })}
            </AppText>
          </View>

          <View style={[styles.card, { marginTop: spacing.md, gap: spacing.sm }]}>
            <Checkbox
              checked={accepted}
              disabled={privateBusy !== null}
              onToggle={() => setAccepted((value) => !value)}
              label={
                <View style={{ gap: 2 }}>
                  <AppText variant="caption" color={colors.text} style={{ fontWeight: '700' }}>
                    {t('privatePhotos.sell.termsTitle')}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('privatePhotos.sell.termsBody')}
                  </AppText>
                </View>
              }
            />
            {consent.needsPrompt ? (
              <>
                <Checkbox
                  checked={consent.accepted}
                  disabled={privateBusy !== null}
                  onToggle={consent.toggle}
                  label={
                    <View style={{ gap: 2 }}>
                      <AppText variant="small" color={colors.textSecondary}>
                        {t('legal.contentConsentLabel')}
                      </AppText>
                    </View>
                  }
                />
                <Pressable
                  accessibilityRole="link"
                  hitSlop={8}
                  onPress={() => router.push('/legal/image-consent' as never)}
                >
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600', textDecorationLine: 'underline' }}>
                    {t('legal.imageConsentTitle')}
                  </AppText>
                </Pressable>
              </>
            ) : null}
          </View>

          {privateBusy === 'upload' ? (
            <View style={[styles.card, { marginTop: spacing.md, gap: spacing.sm }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('privatePhotos.sell.uploading')}
                </AppText>
                <AppText variant="caption" color={PRIVATE_PINK} style={{ fontWeight: '800' }}>
                  {uploadPercent}%
                </AppText>
              </View>
              <View style={styles.progressTrack}>
                <View style={{ width: `${uploadPercent}%`, height: '100%', borderRadius: 3, backgroundColor: PRIVATE_PINK }} />
              </View>
            </View>
          ) : null}

          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !privateCanPublish }}
              disabled={privateBusy !== null}
              onPress={() => void publishPrivate()}
              style={({ pressed }) => [{ opacity: !privateCanPublish ? 0.45 : pressed ? 0.88 : 1 }]}
            >
              <LinearGradient
                colors={PRIVATE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryCta}
              >
                {privateBusy === 'upload' ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Ionicons name="rocket-outline" size={19} color="#FFFFFF" />
                )}
                <AppText style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                  {privateBusy === 'upload' ? t('privatePhotos.sell.uploading') : t('privatePhotos.sell.submit')}
                </AppText>
              </LinearGradient>
            </Pressable>
          </View>

          <View style={[styles.infoCard, { marginTop: spacing.md, marginBottom: spacing.xxl }]}>
            {(['privatePhotos.sell.info1', 'privatePhotos.sell.info2', 'privatePhotos.sell.info3'] as const).map((key) => (
              <View key={key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <Ionicons name="checkmark-circle" size={15} color={PRIVATE_PINK} style={{ marginTop: 1 }} />
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                  {t(key)}
                </AppText>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

function SmallAction({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radius.full,
        backgroundColor: primary ? colors.accent : colors.surfaceStrong,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <AppText variant="caption" color={primary ? colors.onPrimary : colors.text} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Diğer paylaşım yollarının satırı: rozet + başlık + tek satır açıklama.
 * Kartın içine gömülü düğme değil, sınırsız satır: basınçta yalnızca
 * opaklığı değişir, gölge biriktirmez.
 */
function ShareTarget({
  ramp,
  icon,
  title,
  hint,
  onPress,
}: {
  ramp: readonly [string, string];
  icon: ReactNode;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={({ pressed }) => [styles.shareTarget, pressed ? { opacity: 0.82 } : null]}
    >
      <LinearGradient colors={ramp} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.shareIconCircle}>
        {icon}
      </LinearGradient>
      {/* Başlık ve bilgi tek satırda: kart iki satır yükseklik kaybediyor,
          ekranın altına Yayınla düğmesi çıkmadan duruyor. */}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <AppText variant="caption" color={colors.text} style={{ fontWeight: '800', fontSize: 13 }}>
          {title}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
          {hint}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
    </Pressable>
  );
}

function MediaAction({
  icon,
  label,
  onPress,
  primary = false,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.mediaAction,
        primary ? styles.mediaActionPrimary : null,
        pressed ? { opacity: 0.75 } : null,
        disabled ? { opacity: 0.5 } : null,
      ]}
    >
      <Ionicons name={icon} size={15} color={primary ? PRIVATE_PINK : colors.textSecondary} />
      <AppText
        variant="caption"
        color={primary ? PRIVATE_PINK : colors.text}
        style={{ flexShrink: 1, fontWeight: '700', fontSize: 12.5 }}
        numberOfLines={2}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  galleryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  galleryBannerFlag: {
    width: 46,
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  galleryDateTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 2,
  },
  galleryDatePart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  galleryDateText: {
    fontWeight: '700',
    fontSize: 11.5,
    lineHeight: 15,
    flexShrink: 1,
  },
  galleryTimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
  },
  galleryTimeText: {
    fontWeight: '800',
    fontSize: 11.5,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
    marginBottom: spacing.md,
  },
  segmentTab: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  segmentTabActive: {
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  segmentTabPrivateActive: {
    backgroundColor: PRIVATE_PINK,
    shadowColor: PRIVATE_PINK,
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  countPill: {
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 999,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadBanner: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  uploadIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceStrong,
    overflow: 'hidden',
  },
  dropZone: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PRIVATE_PINK,
    backgroundColor: colors.background,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  dropIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  photoTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  addTile: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PRIVATE_PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTileCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,22,133,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIndexBadge: {
    position: 'absolute',
    bottom: 6,
    start: 6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  coverBadge: {
    position: 'absolute',
    top: 6,
    start: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Kapak olmayan karenin sol üstündeki "kapak yap" hedefi. */
  coverPick: {
    position: 'absolute',
    top: 5,
    start: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileRemove: {
    position: 'absolute',
    top: 5,
    end: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPreview: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  removeCircle: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaBadge: {
    position: 'absolute',
    bottom: 8,
    start: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  mediaAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  mediaActionPrimary: {
    backgroundColor: 'rgba(255,22,133,0.10)',
  },
  sourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  sectionIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  shareTarget: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  /** Politika bağlantılarının tek satırlık rayı: yer kaplamaz, kaydırılarak okunur. */
  policyRail: {
    flexGrow: 0,
  },
  policyRailContent: {
    gap: spacing.xs,
    alignItems: 'center',
    paddingVertical: 2,
  },
  policyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  shareIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionInput: {
    height: CAPTION_MIN_HEIGHT,
    borderWidth: 0,
    borderRadius: 16,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    textAlignVertical: 'top',
  },
  primaryCta: {
    height: 54,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: PRIVATE_PINK,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  secondaryCta: {
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: spacing.md,
    borderRadius: 18,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  privacyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privatePreview: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#1B0A14',
    height: 320,
  },
  privatePreviewEmpty: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PRIVATE_PINK,
    backgroundColor: colors.background,
  },
  privatePickCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privateTopRow: {
    position: 'absolute',
    top: 10,
    start: 10,
    end: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  privateLockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  exclusiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    height: 24,
    borderRadius: 999,
  },
  privatePreviewCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  lockCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.38)',
  },
  changePill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  priceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  priceChipActive: {
    backgroundColor: PRIVATE_PINK,
    borderColor: PRIVATE_PINK,
  },
  goldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 25,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(242,164,0,0.35)',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitTrack: {
    flexDirection: 'row',
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    gap: 2,
  },
  infoCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    padding: spacing.md,
    gap: 7,
  },
});
