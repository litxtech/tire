import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { requireOptionalNativeModule } from 'expo-modules-core';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { mediaCompressionAvailable } from '@/features/media/compress';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { pickStoryAssets, type PickedStoryAsset, type StoryPickSource } from '../pick';
import type { CameraMode, CameraType } from 'expo-camera';
import type { StoryMediaKind, StorySettings } from '../types';

/**
 * Hikâye kamerası. Yeni hikâye yazmaya girildiğinde karşılayan ekran budur:
 * önizleme tüm ekranı kaplar, kenar tarafta dikey mod rayı (Fotoğraf/Video)
 * durur; altında solda galeri, ortada deklanşör, sağda ön/arka kamera düğmesi
 * vardır. Ray, akışın önizlemeyle aynı düzlemde kalması için metin etiketli ve
 * çerçevesizdir; seçili mod tam beyaz, diğerleri soluktur.
 *
 * Yerel kamera bu yapıda yoksa ya da izin yoksa ekran forma sadık kalır: önizleme
 * alanı boş kalır, tek satırlık bir uyarı ortada belirir, ray ve deklanşör çalışmaya
 * devam eder; deklanşör sistem kamerasını çağırır. Böylece kullanıcı hiçbir koşulda
 * bir seçim düğmesi yığınıyla karşılaşmaz.
 *
 * `expo-camera` yerel modülü dinamik ve yalnızca yerel taraf gerçekten varsa
 * yüklenir (eski geliştirme build'i, web). Sıra önemlidir: paketin
 * `ExpoCameraManager.js` dosyası modül gövdesinde `requireNativeModule('ExpoCamera')`
 * çağırır, Metro ise modül başlarken fırlayan hatayı dışarıdaki `try/catch`e
 * ulaşmadan fatal hata olarak bildirir. Bu yüzden önce yerel modül fırlatmadan
 * sorgulanır; yoksa paket hiç istenmez ve sahne uyarılı ama çalışan yüzüyle burada
 * kalır. Ayrıca önizleme bir ErrorBoundary ile sarılır: Android'de kayıt
 * yöneticisi başlatılamazsa uçtan uca hata yerine galeri yolu önerilir.
 */

type CameraModule = typeof import('expo-camera');
type CameraInstance = InstanceType<CameraModule['CameraView']>;

let cachedModule: CameraModule | null | undefined;

/**
 * Uygulama oturumu boyunca son bilinen kamera izni. İzin bir kez verildikten
 * sonra kamera görünümü ilk karede bağlanır (Instagram'daki gibi beklemesiz
 * açılış); izin yine de her açılışta arka planda tazelenir ve sistem
 * ayarlarından geri alındıysa görünüm sökülüp uyarı kartı gösterilir.
 */
let cameraGrantedCache = false;

/** Yerel kamera modülü bu build'de var mı; hata fırlatmadan sorgulanır. */
function cameraNativePresent(): boolean {
  try {
    return requireOptionalNativeModule('ExpoCamera') != null;
  } catch {
    return false;
  }
}

/** Yerel kamera modülü bir kez yüklenir; sonuç bellekte tutulur. */
export function storyCameraModule(): CameraModule | null {
  if (cachedModule !== undefined) return cachedModule;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    cachedModule = null;
    return cachedModule;
  }
  if (!cameraNativePresent()) {
    cachedModule = null;
    return cachedModule;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('expo-camera') as CameraModule;
    // Yükleme yarım kaldıysa boş bir isim uzluğu görebiliriz; yetenek uçtan
    // uca doğrulanmadan kamerayı açmayız.
    cachedModule =
      loaded != null &&
      loaded.CameraView != null &&
      typeof loaded.Camera?.getCameraPermissionsAsync === 'function'
        ? loaded
        : null;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

export function storyCameraAvailable(): boolean {
  return storyCameraModule() !== null;
}

/**
 * Çekilen dosyayı düzenleyicinin seçim tipiyle buluşturur. Boyut yerel
 * kamerasonucunda dönmediği için `sizeBytes` boş bırakılır; sıkıştırma
 * kademesi diskteki dosyadan okur.
 */
function capturedAsset(
  uri: string,
  kind: StoryMediaKind,
  size?: { width?: number; height?: number; durationMs?: number }
): PickedStoryAsset {
  const stamp = Date.now();
  return {
    id: `${stamp}-${Math.random().toString(36).slice(2, 7)}`,
    uri,
    kind,
    width: size?.width || null,
    height: size?.height || null,
    durationMs: kind === 'video' ? Math.max(0, Math.round(size?.durationMs ?? 0)) : null,
    sizeBytes: null,
    fileName: `story-${stamp}.${kind === 'video' ? 'mp4' : 'jpg'}`,
    contentType: kind === 'video' ? 'video/mp4' : 'image/jpeg',
    overlays: [],
  };
}

/** Raydaki soluk etiket rengi: seçili olmayan modlar önizlemenin önüne geçmesin. */
const RAIL_DIM = 'rgba(255,255,255,0.55)';

/**
 * Kenar raydaki modlar. Çekim biçimleri bu yapıda fotoğraf ve videoyla sınırlı;
 * akıllı/boomerang gibi ek biçimler yerel kamera modülünün ötesinde iş ister.
 */
const RAIL_ITEMS: {
  mode: CameraMode;
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: 'story.camera.photo' | 'story.camera.video';
}[] = [
  { mode: 'picture', icon: 'image-outline', labelKey: 'story.camera.photo' },
  { mode: 'video', icon: 'videocam-outline', labelKey: 'story.camera.video' },
];

interface StoryCameraStageProps {
  settings: StorySettings;
  /** Şeritte yer kalan parça sayısı; galeri çoklu seçimi buna göre kırpılır. */
  remaining: number;
  onCaptured: (assets: PickedStoryAsset[]) => void;
  /** Yerel kamera yokken düzenleyicinin sistem seçimini kullanır. */
  onFallbackPick: (source: StoryPickSource, kind?: 'photo' | 'video') => void;
  /**
   * Sahnenin açılış modu. Düzenleyicideki "Video" rayı video modunu ister;
   * mod her açılışta sıfırdan gelir çünkü sahne kapatıldığında sökülür.
   */
  initialMode?: CameraMode;
  /** Parça varsa kamera kapanıp düzenleyiciye döner. */
  onBack?: () => void;
  /**
   * Düzenleyicinin kendi hatta mesajı (ör. galeriden gelen çok uzun video).
   * Sahne açıkken seçim hataları burada görünür, başka bir ekrana düşmez.
   */
  externalError?: string | null;
  onClose: () => void;
}

export function StoryCameraStage({
  settings,
  remaining,
  initialMode,
  onCaptured,
  onFallbackPick,
  onBack,
  externalError,
  onClose,
}: StoryCameraStageProps) {
  const { t, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const mod = useMemo(() => storyCameraModule(), []);
  const Camera = mod?.CameraView ?? null;
  const viewRef = useRef<CameraInstance | null>(null);
  const recordingRef = useRef(false);
  const startedAt = useRef(0);

  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>(() =>
    cameraGrantedCache ? 'granted' : 'unknown'
  );
  const [askable, setAskable] = useState(true);
  const [micOn, setMicOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<CameraMode>(initialMode ?? 'picture');
  const [facing, setFacing] = useState<CameraType>('back');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Önizleme hata sınırına düştü: dönen yükleyici sonsuza kadar bekletilmez. */
  const [previewFailed, setPreviewFailed] = useState(false);

  /**
   * Ekrana girer girmez izin sorulur: kullanıcı kamera ekranını açtıysa
   * istediği şey çekmektir, bir düğme daha tıklamak değil.
   */
  useEffect(() => {
    let alive = true;
    const camera = mod?.Camera;
    if (!camera) {
      return () => {
        alive = false;
      };
    }
    void (async () => {
      try {
        const current = await camera.getCameraPermissionsAsync();
        if (!alive) return;
        if (current.granted) {
          cameraGrantedCache = true;
          setPermission('granted');
          return;
        }
        cameraGrantedCache = false;
        setReady(false);
        setError(null);
        setAskable(Boolean(current.canAskAgain));
        if (!current.canAskAgain) {
          setPermission('denied');
          return;
        }
        const next = await camera.requestCameraPermissionsAsync();
        if (alive) {
          cameraGrantedCache = Boolean(next.granted);
          setPermission(next.granted ? 'granted' : 'denied');
        }
      } catch {
        if (alive) {
          cameraGrantedCache = false;
          setReady(false);
          setError(null);
          setPermission('denied');
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [mod]);

  // Yarım kalan kayıt ekranla birlikte bırakılmaz.
  useEffect(
    () => () => {
      if (recordingRef.current) viewRef.current?.stopRecording();
    },
    []
  );

  /**
   * Video moduna geçiş tek bir yerden mikrofon izni ister: hem düğmeyle
   * değişimde hem de sahne doğrudan video moduyla açıldığında. İzin istekte
   * sorulduğu için efekt içinde durum yazılmaz, yanıt gelince yazılır.
   */
  const micAsked = useRef(false);
  useEffect(() => {
    if (mode !== 'video' || !mod) return undefined;
    if (micAsked.current) return undefined;
    micAsked.current = true;
    let alive = true;
    void (async () => {
      try {
        const mic = await mod.Camera.requestMicrophonePermissionsAsync();
        if (alive) setMicOn(Boolean(mic.granted));
      } catch {
        if (alive) setMicOn(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [mode, mod]);

  const chooseMode = useCallback(
    (next: CameraMode) => {
      if (next === mode || recording) return;
      setError(null);
      setMode(next);
    },
    [mode, recording]
  );

  const shoot = useCallback(async () => {
    const view = viewRef.current;
    if (!view || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const shot = await view.takePictureAsync({ quality: mediaCompressionAvailable() ? 1 : 0.85 });
      if (shot?.uri) onCaptured([capturedAsset(shot.uri, 'photo', shot)]);
    } catch {
      setError(t('story.camera.failed'));
    } finally {
      setBusy(false);
    }
  }, [busy, onCaptured, ready, t]);

  const toggleRecording = useCallback(async () => {
    const view = viewRef.current;
    if (!view || !ready) return;
    if (recording) {
      view.stopRecording();
      return;
    }
    setError(null);
    startedAt.current = Date.now();
    setRecording(true);
    recordingRef.current = true;
    try {
      // Sunucu sınırı kayıt uzunluğuna gömülür: süre aşımı kuyrukta değil
      // burada engellenir, kullanıcı hatayı beklerken değil çekerken görür.
      // iOS'ta kodec açıkça H.264 seçilir; yeni cihazlarda varsayılan HEVC
      // (.mov) kaydı Android oynatıcıda açılmayıp boş ekrana düşüyordu.
      const clip = await view.recordAsync({
        maxDuration: settings.maxVideoSeconds,
        ...(Platform.OS === 'ios' ? { codec: 'avc1' as const } : null),
      });
      if (clip?.uri) {
        // Durasyon duvar saatinden ölçülür ve kayıt/kayıt-durdur gecikmesiyle
        // limiti bir iki saniye aşabilir; sunucu o değeri reddediyor. Dosyanın
        // kendisi limiti aşamaz, o yüzden tahmini tavana çekiyoruz. Kuyruk
        // yüklenecek dosyadan gerçek süreyi ayrıca okur.
        onCaptured([
          capturedAsset(clip.uri, 'video', {
            durationMs: Math.min(Date.now() - startedAt.current, settings.maxVideoSeconds * 1000),
          }),
        ]);
      }
    } catch {
      setError(t('story.camera.failed'));
    } finally {
      recordingRef.current = false;
      setRecording(false);
    }
  }, [onCaptured, ready, recording, settings.maxVideoSeconds, t]);

  const fromGallery = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      // Seçici, modun istediği türü listeler: Video modunda galeri videoyu
      // göstermezse kullanıcı videoyu hiç seçemez hâle geliyor.
      const picked = await pickStoryAssets(
        'library',
        settings,
        remaining,
        mode === 'video' ? 'video' : 'photo'
      );
      if (picked.length > 0) onCaptured(picked);
    } catch (caught) {
      setError(
        caught instanceof DataError
          ? t(caught.messageKey, { seconds: settings.maxVideoSeconds })
          : t('story.errors.invalidMedia')
      );
    } finally {
      setBusy(false);
    }
  }, [mode, onCaptured, remaining, settings, t]);

  const closeLabel = onBack ? t('story.camera.back') : t('story.camera.close');

  const askAgain = useCallback(() => {
    if (!mod) return;
    void (async () => {
      try {
        const next = await mod.Camera.requestCameraPermissionsAsync();
        cameraGrantedCache = Boolean(next.granted);
        setAskable(Boolean(next.canAskAgain));
        if (!next.granted) {
          setReady(false);
          setError(null);
        }
        setPermission(next.granted ? 'granted' : 'denied');
      } catch {
        cameraGrantedCache = false;
        setReady(false);
        setError(null);
        setPermission('denied');
      }
    })();
  }, [mod]);

  const live = Boolean(Camera) && permission === 'granted';
  /**
   * Önizleme gerçekten akıyor mu? Yerel modül yoksa, izin bekliyorsa ya da
   * CameraBoundary düştüyse deklanşör sistem kamerasına devredilir; ekranın
   * biçimi (ray, galeri, deklanşör) her durumda aynı kalır.
   */
  const inAppCapture = live && !previewFailed;
  const missing = !mod;
  const shownError = error ?? externalError ?? null;

  return (
    <View style={styles.root}>
      {live && Camera ? (
        <CameraBoundary
          onFail={() => {
            setPreviewFailed(true);
            setError(t('story.camera.failed'));
          }}
          fallback={
            <NoticeCard
              icon="camera-outline"
              title={t('story.camera.unavailableTitle')}
              body={t('story.camera.failed')}
            />
          }
        >
          <Camera
            ref={viewRef}
            style={StyleSheet.absoluteFill}
            mode={mode}
            facing={facing}
            mute={!micOn}
            onCameraReady={() => setReady(true)}
            onMountError={() => setError(t('story.camera.failed'))}
          />
        </CameraBoundary>
      ) : null}

      {/* Kamera ısınırken ya da çekim sürerken dönen simge yok: ekran siyah
          kalır, önizleme hazır olunca kendiliğinden belirir (Instagram gibi).
          Deklanşör hazır olana kadar soluk durur ve dokunuşu yutmaz. */}
      <View
        pointerEvents="box-none"
        style={[styles.hud, { paddingBottom: insets.bottom + spacing.md, paddingTop: insets.top + spacing.md }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onBack ?? onClose}
          hitSlop={12}
          style={[
            styles.topButton,
            // Buton mutlak konumlu olduğu için üst güvenli alanı kendisi ekler:
            // HUD'ın paddingTop'u mutlak çocuğu aşağı itmez, aksi halde düğme
            // durum çubuğunun altında kalır ve dokunuşu sistem yutar.
            { top: insets.top + spacing.sm },
            isRTL ? styles.topButtonRtl : styles.topButtonLtr,
          ]}
        >
          <Ionicons name={onBack ? (isRTL ? 'chevron-forward' : 'chevron-back') : 'close'} size={24} color="#FFFFFF" />
        </Pressable>

        {/* Önizleme akamıyorsa uyarı ortada tek bir karta düşer; ray ve deklanşör
            altta durmaya devam eder, yani ekran yine bir kameradır. İzin ilk kez
            sorgulanırken (unknown) kart çıkmaz: sistem izin diyaloğu zaten
            ekranın üstündedir, arkada boş siyah zemin kalır. */}
        {!live && (missing || permission !== 'unknown') ? (
          <NoticeCard
            icon={missing ? 'camera-outline' : 'videocam-off-outline'}
            title={t(missing ? 'story.camera.unavailableTitle' : 'story.camera.deniedTitle')}
            body={t(missing ? 'story.camera.unavailableBody' : 'story.camera.permissionBody')}
            askable={!missing && askable}
            onAsk={askAgain}
          />
        ) : null}

        <View pointerEvents="none" style={styles.hudSpacer} />

        {recording ? (
          <RecordingClock />
        ) : (
          <ModeRail mode={mode} isRTL={isRTL} onChange={chooseMode} />
        )}

        {shownError ? (
          <AppText variant="small" color="#FF9A9A" style={styles.errorText}>
            {shownError}
          </AppText>
        ) : null}

        <View style={styles.controlRow}>
          <HudButton
            icon="images-outline"
            label={t('story.camera.gallery')}
            disabled={busy || recording}
            onPress={() => void fromGallery()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(mode === 'video' ? (recording ? 'story.camera.stop' : 'story.camera.record') : 'story.camera.capture')}
            onPress={() => {
              // Önizleme akmıyorsa aynı deklanşör sistem kamerasını açar:
              // ekranın biçimi, bulunduğu yapıdan bağımsız kalır.
              if (!inAppCapture) {
                onFallbackPick('camera', mode === 'video' ? 'video' : 'photo');
                return;
              }
              void (mode === 'video' ? toggleRecording() : shoot());
            }}
            disabled={inAppCapture ? !ready || busy : busy}
            style={({ pressed }) => [
              styles.shutter,
              pressed ? { opacity: 0.85 } : null,
              inAppCapture && (!ready || busy) ? { opacity: 0.6 } : null,
            ]}
          >
            <View
              style={[
                styles.shutterCore,
                mode === 'video' ? (recording ? styles.coreStop : styles.coreRecord) : styles.corePhoto,
              ]}
            />
          </Pressable>
          {inAppCapture ? (
            <HudButton
              icon="camera-reverse-outline"
              label={t('story.camera.flip')}
              disabled={recording || busy}
              onPress={() => setFacing((current) => (current === 'back' ? 'front' : 'back'))}
            />
          ) : (
            // Çevrilecek önizleme yok; deklanşörün ortalanması için boşluk korunur.
            <View style={styles.hudSide} />
          )}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

/**
 * Kenar mod rayı: ikon + etiket satırları alt alta, çerçevesiz. Seçili mod tam
 * beyaz ve koyu, diğerleri soluk; dokunma alanı etiketin kendisidir.
 */
function ModeRail({
  mode,
  isRTL,
  onChange,
}: {
  mode: CameraMode;
  isRTL: boolean;
  onChange: (next: CameraMode) => void;
}) {
  const { t } = useI18n();
  return (
    <View style={[styles.rail, isRTL ? styles.railRtl : null]}>
      {RAIL_ITEMS.map((item) => {
        const active = item.mode === mode;
        return (
          <Pressable
            key={item.mode}
            accessibilityRole="button"
            accessibilityLabel={t(item.labelKey)}
            onPress={() => onChange(item.mode)}
            hitSlop={6}
            style={({ pressed }) => [styles.railItem, pressed ? { opacity: 0.7 } : null]}
          >
            <Ionicons name={item.icon} size={17} color={active ? '#FFFFFF' : RAIL_DIM} />
            <AppText variant="caption" color={active ? '#FFFFFF' : RAIL_DIM} style={active ? styles.railOn : null}>
              {t(item.labelKey)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function HudButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.hudSide}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={disabled}
        hitSlop={6}
        style={({ pressed }) => [
          styles.hudButton,
          pressed ? { opacity: 0.75 } : null,
          disabled ? { opacity: 0.45 } : null,
        ]}
      >
        <Ionicons name={icon} size={22} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

/**
 * Ortada tek kartlık uyarı. Ekranı kaplayan mutlak katmandır ama boş yerlerden
 * dokunuşu geçirir: alttaki ray ve deklanşör uyarı görünürken de çalışır.
 */
function NoticeCard({
  icon,
  title,
  body,
  askable,
  onAsk,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  askable?: boolean;
  onAsk?: () => void;
}) {
  const { t } = useI18n();
  return (
    <View pointerEvents="box-none" style={styles.notice}>
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.noticeCard}>
        <Ionicons name={icon} size={30} color="rgba(255,255,255,0.9)" />
        <AppText variant="heading" color="#FFFFFF" style={styles.noticeTitle}>
          {title}
        </AppText>
        <AppText color="rgba(255,255,255,0.72)" style={styles.noticeBody}>
          {body}
        </AppText>
        {askable && onAsk ? (
          <Pressable
            accessibilityRole="button"
            onPress={onAsk}
            style={({ pressed }) => [styles.noticePrimary, pressed ? { opacity: 0.85 } : null]}
          >
            <AppText variant="caption" color="#FFFFFF" style={styles.noticePrimaryText}>
              {t('story.camera.allow')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Önizleme yerel tarafta patlarsa düzenleyici galeri yoluna düşebilsin. */
class CameraBoundary extends Component<
  { fallback: ReactNode; onFail?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Sahne, önizlemenin gelmeyeceğini bilsin: yükleyici dönmeye devam etmesin.
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// ---------------------------------------------------------------------------

const SHUTTER = 74;

/**
 * Kayıt süresi sayacı. 250 ms'lik tazeleme yalnızca bu küçük etikette kalır;
 * kamera sahnesi ve HUD her tikte yeniden çizilmez (kayıt sırasında ısınma ve
 * önizleme titremesi azalır).
 */
function RecordingClock() {
  const { t } = useI18n();
  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsed(Math.max(0, Date.now() - startedAt));
    }, 250);
    return () => clearInterval(timer);
  }, [startedAt]);

  return (
    <AppText variant="heading" color="#FFFFFF" style={styles.timer}>
      {t('story.composer.seconds', { count: Math.ceil(elapsed / 1000) })}
    </AppText>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0B10' },
  topButton: { position: 'absolute', padding: 6, zIndex: 6 },
  topButtonLtr: { left: spacing.xl },
  topButtonRtl: { right: spacing.xl },
  hud: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hudSpacer: { flex: 1 },
  errorText: { textAlign: 'center', paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  timer: { textAlign: 'center', marginBottom: spacing.sm },
  rail: {
    alignSelf: 'flex-start',
    gap: spacing.md,
    paddingStart: spacing.lg,
    marginBottom: spacing.lg,
  },
  railRtl: { alignSelf: 'flex-end', paddingStart: 0, paddingEnd: spacing.lg },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingEnd: spacing.md,
  },
  railOn: { fontWeight: '700' },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
  },
  hudSide: { width: SHUTTER, alignItems: 'center' },
  hudButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: radius.full,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: { borderRadius: radius.full },
  corePhoto: { width: SHUTTER - 20, height: SHUTTER - 20, backgroundColor: '#FFFFFF' },
  coreRecord: { width: SHUTTER - 20, height: SHUTTER - 20, backgroundColor: '#FF3B30' },
  coreStop: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#FF3B30' },
  notice: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  noticeCard: {
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 340,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(24,24,30,0.92)',
  },
  noticeTitle: { textAlign: 'center' },
  noticeBody: { textAlign: 'center' },
  noticePrimary: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  noticePrimaryText: { fontWeight: '700' },
});
