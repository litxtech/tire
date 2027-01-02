import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { mediaCompressionAvailable } from '@/features/media/compress';
import { storyCameraModule } from '@/features/stories/components/StoryCameraStage';
import { useI18n } from '@/i18n';
import type { ChatMediaAsset } from '../useChatMediaSend';

/**
 * Mesaj girişindeki kameranın uygulama içi çekim ekranı.
 *
 * Sistem kamerası uygulamadan çıkıp geri döndüğü için yavaş kalıyordu; burası
 * aynı `expo-camera` sahnesini doğrudan modal içinde açar. İzin bir kez
 * verildikten sonra modül düzeyindeki önbellek sayesinde kamera ilk karede
 * bağlanır (hikâye kamerasındaki desenin aynısı). Çekim biçimi (Fotoğraf /
 * Video) alttaki modern iki seçenekli anahtardan değiştirilir; kayıt sırasında
 * kırmızı sayaç ve durdur düğmesi görünür. Uygulama içi kamera bu yapıda yoksa
 * ya da önizleme açılamazsa çağıran ekran sistem kamerasına düşer.
 */

type CameraMode = 'picture' | 'video';
type CameraFacing = 'back' | 'front';
type CameraModule = typeof import('expo-camera');
type CameraInstance = InstanceType<CameraModule['CameraView']>;

/** Sohbet videosu için üst sınır; kayıt süresi burada kesilir. */
export const CHAT_CAMERA_MAX_VIDEO_SECONDS = 60;

const SHUTTER = 78;
const CAMERA_DIM = 'rgba(255,255,255,0.78)';
const CAMERA_LINE = 'rgba(255,255,255,0.16)';
const CAMERA_GLASS = 'rgba(0,0,0,0.42)';

/**
 * Uygulama oturumu boyunca son bilinen kamera izni. İzin verildiyse kamera
 * görünümü ilk karede bağlanır; izin yine de her açılışta arka planda tazelenir
 * ve sistem ayarlarından geri alındıysa ekran izin kartına düşer.
 */
let cameraGrantedCache = false;

/** Yerel kamera modülü bu build'de var mı (hata fırlatmadan sorgulanır). */
export function chatCameraAvailable(): boolean {
  return storyCameraModule() !== null;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface ChatCameraModalProps {
  visible: boolean;
  /** Her açılışta artan oturum anahtarı: sahne durumu sıfırdan kurulur. */
  session: number;
  initialMode: CameraMode;
  photoEnabled: boolean;
  videoEnabled: boolean;
  onClose: () => void;
  /** iOS'ta modal kapanış animasyonu tamamen bittiğinde tetiklenir. */
  onDismiss?: () => void;
  onCaptured: (asset: ChatMediaAsset) => void;
  /** Uygulama içi kamera açılamazsa sistem kamerasıyla devam edilir. */
  onFallback: (kind: 'image' | 'video') => void;
}

interface ChatCameraContentProps {
  initialMode: CameraMode;
  photoEnabled: boolean;
  videoEnabled: boolean;
  onClose: () => void;
  onCaptured: (asset: ChatMediaAsset) => void;
  onFallback: (kind: 'image' | 'video') => void;
}

function ChatCameraContent({
  initialMode,
  photoEnabled,
  videoEnabled,
  onClose,
  onCaptured,
  onFallback,
}: ChatCameraContentProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const mod = useMemo(() => storyCameraModule(), []);
  const Camera = mod?.CameraView ?? null;
  const viewRef = useRef<CameraInstance | null>(null);
  const recordingRef = useRef(false);
  const startedAt = useRef(0);
  const micAsked = useRef(false);

  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>(() =>
    cameraGrantedCache ? 'granted' : 'unknown'
  );
  const [askable, setAskable] = useState(true);
  const [micOn, setMicOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [facing, setFacing] = useState<CameraFacing>('back');
  const [error, setError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const [mode, setMode] = useState<CameraMode>(() => {
    if (initialMode === 'video' && videoEnabled) return 'video';
    if (photoEnabled) return 'picture';
    return 'video';
  });
  const bothModes = photoEnabled && videoEnabled;

  // Ekrana girer girmez izin sorgulanır: kullanıcı kamerayı açtıysa bir düğme
  // daha tıklamak istemez. İzin önbellekte varsa önizleme anında bağlanır.
  useEffect(() => {
    let alive = true;
    if (!mod) return () => { alive = false; };
    void (async () => {
      try {
        const current = await mod.Camera.getCameraPermissionsAsync();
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
        const next = await mod.Camera.requestCameraPermissionsAsync();
        if (!alive) return;
        cameraGrantedCache = Boolean(next.granted);
        setAskable(Boolean(next.canAskAgain));
        setPermission(next.granted ? 'granted' : 'denied');
      } catch {
        if (alive) {
          cameraGrantedCache = false;
          setReady(false);
          setError(null);
          setPermission('denied');
        }
      }
    })();
    return () => { alive = false; };
  }, [mod]);

  // Video moduna geçişte mikrofon izni bir kez tazelenir; izin yoksa kayıt
  // sessiz (mute) yapılır, kullanıcı yine de video çekebilir.
  useEffect(() => {
    if (mode !== 'video' || !mod) return undefined;
    if (micAsked.current) return undefined;
    micAsked.current = true;
    let alive = true;
    void (async () => {
      try {
        const current = await mod.Camera.getMicrophonePermissionsAsync();
        if (!alive) return;
        if (current.granted) {
          setMicOn(true);
          return;
        }
        if (!current.canAskAgain) {
          setMicOn(false);
          return;
        }
        const next = await mod.Camera.requestMicrophonePermissionsAsync();
        if (alive) setMicOn(Boolean(next.granted));
      } catch {
        if (alive) setMicOn(false);
      }
    })();
    return () => { alive = false; };
  }, [mode, mod]);

  // Kayıt süresi sayacı yalnızca bu etiketi tazeler.
  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startedAt.current));
    }, 250);
    return () => clearInterval(timer);
  }, [recording]);

  // Yarım kalan kayıt ekranla birlikte bırakılmaz.
  useEffect(
    () => () => {
      if (recordingRef.current) viewRef.current?.stopRecording();
    },
    []
  );

  const askAgain = useCallback(() => {
    if (!mod) return;
    void (async () => {
      try {
        const next = await mod.Camera.requestCameraPermissionsAsync();
        cameraGrantedCache = Boolean(next.granted);
        setAskable(Boolean(next.canAskAgain));
        setPermission(next.granted ? 'granted' : 'denied');
        if (!next.granted) {
          setReady(false);
          setError(null);
        }
      } catch {
        cameraGrantedCache = false;
        setReady(false);
        setError(null);
        setPermission('denied');
      }
    })();
  }, [mod]);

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
      const shot = await view.takePictureAsync({
        quality: mediaCompressionAvailable() ? 1 : 0.85,
      });
      if (shot?.uri) {
        const stamp = Date.now();
        onCaptured({
          kind: 'image',
          uri: shot.uri,
          fileName: `chat-photo-${stamp}.jpg`,
          contentType: 'image/jpeg',
          sizeBytes: null,
          width: shot.width ? Math.round(shot.width) : undefined,
          height: shot.height ? Math.round(shot.height) : undefined,
        });
      }
    } catch {
      setError(t('messages.cameraFailed'));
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
    setElapsedMs(0);
    setRecording(true);
    recordingRef.current = true;
    try {
      // Sunucu/sohbet sınırı kayıt uzunluğuna gömülür. iOS'ta kodec açıkça
      // H.264 seçilir; varsayılan HEVC kaydı Android oynatıcıda açılmıyordu.
      const clip = await view.recordAsync({
        maxDuration: CHAT_CAMERA_MAX_VIDEO_SECONDS,
        ...(Platform.OS === 'ios' ? { codec: 'avc1' as const } : null),
      });
      if (clip?.uri) {
        const stamp = Date.now();
        onCaptured({
          kind: 'video',
          uri: clip.uri,
          fileName: `chat-video-${stamp}.mp4`,
          contentType: 'video/mp4',
          sizeBytes: null,
          durationMs: Math.min(
            Math.max(0, Date.now() - startedAt.current),
            CHAT_CAMERA_MAX_VIDEO_SECONDS * 1000
          ),
        });
      }
    } catch {
      setError(t('messages.cameraFailed'));
    } finally {
      recordingRef.current = false;
      setRecording(false);
    }
  }, [onCaptured, ready, recording, t]);

  const live = Boolean(Camera) && permission === 'granted' && !previewFailed;
  const missing = !mod;
  const shutterDisabled = !live || (mode === 'video' ? !ready && !recording : !ready || busy);
  const shutterLabel = t(
    mode === 'video'
      ? recording
        ? 'messages.cameraStopRecording'
        : 'messages.cameraRecordVideo'
      : 'messages.cameraTakePhoto'
  );

  return (
    <View style={styles.root}>
      {live && Camera ? (
        <CameraBoundary
          onFail={() => {
            setPreviewFailed(true);
            setError(t('messages.cameraFailed'));
          }}
          fallback={<View style={StyleSheet.absoluteFill} />}
        >
          <Camera
            ref={viewRef}
            style={StyleSheet.absoluteFill}
            mode={mode}
            facing={facing}
            mute={!micOn}
            onCameraReady={() => setReady(true)}
            onMountError={() => {
              setPreviewFailed(true);
              setError(t('messages.cameraFailed'));
            }}
          />
        </CameraBoundary>
      ) : null}

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0)']}
        style={styles.topShade}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.74)']}
        style={styles.bottomShade}
      />

      <View
        pointerEvents="box-none"
        style={[
          styles.hud,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm,
          },
        ]}
      >
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.cameraClose')}
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => [styles.topButton, pressed ? { opacity: 0.75 } : null]}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        <View pointerEvents="box-none" style={styles.center}>
          {recording ? (
            <View style={styles.timerPill}>
              <View style={styles.recordDot} />
              <AppText variant="small" color="#FFFFFF" style={styles.timerText}>
                {formatDuration(elapsedMs)} / {formatDuration(CHAT_CAMERA_MAX_VIDEO_SECONDS * 1000)}
              </AppText>
            </View>
          ) : null}
          {!live && (missing || previewFailed || permission !== 'unknown') ? (
            previewFailed || missing ? (
              <NoticeCard
                icon="camera-outline"
                title={t('messages.cameraUnavailableTitle')}
                body={t('messages.cameraUnavailableBody')}
                actionLabel={t('messages.cameraUseSystem')}
                onAction={() => onFallback(mode === 'video' ? 'video' : 'image')}
              />
            ) : (
              <NoticeCard
                icon="videocam-off-outline"
                title={t('messages.cameraDeniedTitle')}
                body={t('messages.cameraDeniedBody')}
                actionLabel={askable ? t('messages.cameraAllow') : undefined}
                onAction={askable ? askAgain : undefined}
              />
            )
          ) : null}
          {error && live ? (
            <AppText variant="small" color="#FF9A9A" style={styles.errorText}>
              {error}
            </AppText>
          ) : null}
        </View>

        <View style={styles.bottomArea}>
          {bothModes && !recording ? (
            <View style={styles.modeTrack}>
              {(['picture', 'video'] as CameraMode[]).map((item) => {
                const active = item === mode;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      item === 'picture' ? 'messages.cameraPhotoMode' : 'messages.cameraVideoMode'
                    )}
                    accessibilityState={{ selected: active }}
                    onPress={() => chooseMode(item)}
                    style={({ pressed }) => [
                      styles.modeOption,
                      active ? styles.modeOptionActive : null,
                      pressed ? { opacity: 0.82 } : null,
                    ]}
                  >
                    <Ionicons
                      name={item === 'picture' ? 'image-outline' : 'videocam-outline'}
                      size={16}
                      color={active ? colors.onPrimary : CAMERA_DIM}
                    />
                    <AppText
                      variant="caption"
                      color={active ? colors.onPrimary : CAMERA_DIM}
                      style={styles.modeLabel}
                    >
                      {t(
                        item === 'picture' ? 'messages.cameraPhotoMode' : 'messages.cameraVideoMode'
                      )}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.controlRow}>
            <View style={styles.hudSide} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={shutterLabel}
              onPress={() => {
                if (mode === 'video') void toggleRecording();
                else void shoot();
              }}
              disabled={shutterDisabled}
              style={({ pressed }) => [
                styles.shutter,
                pressed ? { opacity: 0.86 } : null,
                shutterDisabled ? { opacity: 0.42 } : null,
              ]}
            >
              <View
                style={[
                  styles.shutterCore,
                  mode === 'video'
                    ? recording
                      ? styles.coreStop
                      : styles.coreRecord
                    : styles.corePhoto,
                ]}
              />
            </Pressable>
            {live ? (
              <View style={styles.hudSide}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.cameraFlip')}
                  onPress={() => setFacing((current) => (current === 'back' ? 'front' : 'back'))}
                  disabled={recording || busy}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.hudButton,
                    pressed ? { opacity: 0.75 } : null,
                    recording || busy ? { opacity: 0.45 } : null,
                  ]}
                >
                  <Ionicons name="camera-reverse-outline" size={22} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : (
              <View style={styles.hudSide} />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

function NoticeCard({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.noticeCard}>
      <View style={styles.noticeIcon}>
        <Ionicons name={icon} size={24} color="#FFFFFF" />
      </View>
      <AppText variant="heading" color="#FFFFFF" style={styles.noticeTitle}>
        {title}
      </AppText>
      <AppText color="rgba(255,255,255,0.72)" style={styles.noticeBody}>
        {body}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [styles.noticeButton, pressed ? { opacity: 0.85 } : null]}
        >
          <AppText variant="caption" color={colors.onPrimary} style={styles.noticeButtonText}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

class CameraBoundary extends Component<
  { fallback: ReactNode; onFail?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Modal her zaman ağaçta kalır; görünürlük `visible` ile yönetilir. Kamera
 * içeriği `session` anahtarıyla her açılışta sıfırdan kurulur, böylece mod ve
 * izin durumu önceki oturumdan taşınmaz. Kapanış animasyonu bittiğinde
 * `onDismiss` çağıran ekrana önizlemeyi ya da sistem kamerasını açar.
 */
export function ChatCameraModal({
  visible,
  session,
  initialMode,
  photoEnabled,
  videoEnabled,
  onClose,
  onDismiss,
  onCaptured,
  onFallback,
}: ChatCameraModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
      onDismiss={onDismiss}
      style={styles.modal}
    >
      <ChatCameraContent
        key={session}
        initialMode={initialMode}
        photoEnabled={photoEnabled}
        videoEnabled={videoEnabled}
        onClose={onClose}
        onCaptured={onCaptured}
        onFallback={onFallback}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: '#000000' },
  root: { flex: 1, backgroundColor: '#000000' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 150 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 260 },
  hud: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
  },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  topButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CAMERA_GLASS,
    borderWidth: 1,
    borderColor: CAMERA_LINE,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderWidth: 1,
    borderColor: CAMERA_LINE,
  },
  recordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  timerText: { fontWeight: '800', letterSpacing: 0.4 },
  errorText: {
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: 'rgba(0,0,0,0.55)',
    overflow: 'hidden',
  },
  bottomArea: { gap: spacing.md },
  modeTrack: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.46)',
    borderWidth: 1,
    borderColor: CAMERA_LINE,
  },
  modeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
  },
  modeOptionActive: { backgroundColor: colors.accent },
  modeLabel: { fontWeight: '800', letterSpacing: 0.2 },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hudSide: { width: 52, alignItems: 'center' },
  hudButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: CAMERA_LINE,
  },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: SHUTTER / 2,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: { borderRadius: SHUTTER / 2 },
  corePhoto: { width: SHUTTER - 22, height: SHUTTER - 22, backgroundColor: '#FFFFFF' },
  coreRecord: { width: SHUTTER - 22, height: SHUTTER - 22, backgroundColor: colors.danger },
  coreStop: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.danger },
  noticeCard: {
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 330,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(20,20,26,0.92)',
    borderWidth: 1,
    borderColor: CAMERA_LINE,
  },
  noticeIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  noticeTitle: { textAlign: 'center' },
  noticeBody: { textAlign: 'center' },
  noticeButton: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  noticeButtonText: { fontWeight: '800' },
});
