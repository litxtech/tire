import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import type * as ExpoAudio from 'expo-audio';
import { uploadFileWithProgress, type UploadHandle } from '@/features/media/uploadFile';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import type { ChatAttachmentDestination } from './attachmentDestination';
import { beginManualAudioPlayback } from './audioPlaybackBus';
import { audioNativeAvailable, loadAudioRuntime } from './audioRuntime';

/** Kayıt süre sayacı tazeleme aralığı. */
const STATUS_POLL_MS = 200;
/** Kazara dokunuşla oluşan boş kayıtları göndermemek için alt sınır. */
const MIN_VOICE_MS = 700;
/** Kayıt önizlemesi oynatılırken diğer sesli mesajları duraklatmak için sahte anahtar. */
const PREVIEW_AUDIO_KEY = 'voice-draft-preview';

interface FinishedRecording {
  uri: string;
  durationMs: number;
  sizeBytes: number | null;
}

export interface VoiceDraft {
  uri: string;
  durationMs: number;
  sizeBytes: number | null;
}

/** Platforma uygun kayıt seçenekleri (expo-audio'nun kendi dönüşümüyle aynı). */
function recorderOptions(runtime: typeof ExpoAudio): ExpoAudio.RecordingOptions {
  const preset = runtime.RecordingPresets.HIGH_QUALITY;
  const common = {
    extension: preset.extension,
    sampleRate: preset.sampleRate,
    numberOfChannels: preset.numberOfChannels,
    bitRate: preset.bitRate,
    isMeteringEnabled: false,
  };
  if (Platform.OS === 'ios') return { ...common, ...preset.ios } as unknown as ExpoAudio.RecordingOptions;
  if (Platform.OS === 'android') {
    return { ...common, ...preset.android } as unknown as ExpoAudio.RecordingOptions;
  }
  return { ...common, ...preset.web } as unknown as ExpoAudio.RecordingOptions;
}

export interface VoiceMessageSender {
  /** Bu derlemede ses kaydı yapılabilir mi? */
  available: boolean;
  recording: boolean;
  preparing: boolean;
  uploading: boolean;
  uploadProgress: number;
  /** Kayıt sırasında geçen süre. */
  durationMs: number;
  /** Durdurulmuş, dinlenebilir kayıt taslağı (gönderilmeden önce). */
  draft: VoiceDraft | null;
  previewPlaying: boolean;
  previewPositionMs: number;
  start: () => Promise<void>;
  /** Kaydı durdurur ve göndermeden önce dinlenebilir taslağa alır. */
  stopRecording: () => Promise<void>;
  /** Taslak kaydı oynat/duraklat. */
  togglePreview: () => Promise<void>;
  /** Taslağı yükleyip mesaj olarak gönderir. */
  sendDraft: () => Promise<void>;
  /** Kaydı/taslağı iptal edip siler. */
  cancel: () => Promise<void>;
}

/**
 * Sohbet için sesli mesaj kayıt/gönderim hattı.
 *
 * Kayıt cihazda expo-audio ile m4a/AAC olarak alınır. Durdurulunca doğrudan
 * gönderilmez; önce yerel taslak dinlenir, duraklatılır, istenirse gönderilir
 * ya da silinir. Gönderimde Worker'a `chat` klasörüne yüklenir ve tek ekli
 * `audio` mesajı olarak çağırana iletilir. Böylece oda ekranı kendi
 * iyimser/kuyruk yolunu kullanmaya devam eder.
 */
export function useVoiceMessageSender(
  send: (destination: ChatAttachmentDestination) => Promise<void>
): VoiceMessageSender {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [draft, setDraft] = useState<VoiceDraft | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewPositionMs, setPreviewPositionMs] = useState(0);

  const runtimeRef = useRef<typeof ExpoAudio | null>(null);
  const recorderRef = useRef<ExpoAudio.AudioRecorder | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const uploadRef = useRef<UploadHandle | null>(null);
  const uploadingRef = useRef(false);
  const mountedRef = useRef(true);
  const sendRef = useRef(send);
  const draftRef = useRef<VoiceDraft | null>(null);
  const previewPlayerRef = useRef<ExpoAudio.AudioPlayer | null>(null);
  const previewSubscriptionRef = useRef<{ remove: () => void } | null>(null);
  const previewPlayingRef = useRef(false);
  const previewFailedRef = useRef(false);
  const available = audioNativeAvailable();

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const clearPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const releasePreviewPlayer = useCallback((updateState = true) => {
    previewPlayingRef.current = false;
    previewFailedRef.current = false;
    const subscription = previewSubscriptionRef.current;
    previewSubscriptionRef.current = null;
    try {
      subscription?.remove();
    } catch {
      // yoksay
    }
    const player = previewPlayerRef.current;
    previewPlayerRef.current = null;
    try {
      player?.remove();
    } catch {
      // yoksay
    }
    if (updateState && mountedRef.current) {
      setPreviewPlaying(false);
      setPreviewPositionMs(0);
    }
  }, []);

  const applyDraft = useCallback((next: VoiceDraft | null) => {
    draftRef.current = next;
    if (mountedRef.current) setDraft(next);
  }, []);

  /** Kaydı durdurur, dosya bilgisini toplar ve ses oturumunu normale döndürür. */
  const finishRecording = useCallback(async (): Promise<FinishedRecording | null> => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    clearPoll();
    let status: ExpoAudio.RecorderState | null = null;
    if (recorder) {
      try {
        status = recorder.getStatus();
      } catch {
        status = null;
      }
      try {
        await recorder.stop();
      } catch {
        // kayıt zaten durmuş olabilir
      }
    }
    const uri = recorder?.uri ?? status?.url ?? null;
    const elapsed = Math.max(status?.durationMillis ?? 0, Date.now() - startedAtRef.current);
    const size = status?.fileSize && status.fileSize > 0 ? status.fileSize : null;
    try {
      (recorder as unknown as { release?: () => void } | null)?.release?.();
    } catch {
      // paylaşılan nesne zaten bırakılmış olabilir
    }
    const runtime = runtimeRef.current;
    runtimeRef.current = null;
    if (runtime) {
      try {
        await runtime.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      } catch {
        // ses oturumu sıfırlanamadıysa kayıt yine de bitti
      }
    }
    if (!uri) return null;
    return { uri, durationMs: Math.round(elapsed), sizeBytes: size };
  }, [clearPoll]);

  const cancel = useCallback(async () => {
    if (recorderRef.current) {
      setRecording(false);
      setDurationMs(0);
      try {
        await finishRecording();
      } catch {
        // iptalde dosya silinemese de akış devam eder
      }
      return;
    }
    if (!mountedRef.current) return;
    setRecording(false);
    setDurationMs(0);
    releasePreviewPlayer();
    applyDraft(null);
  }, [applyDraft, finishRecording, releasePreviewPlayer]);

  const start = useCallback(async () => {
    if (recording || preparing || uploading || draftRef.current) return;
    const runtime = await loadAudioRuntime();
    if (!runtime) {
      Alert.alert(t('messages.errorTitle'), t('messages.voiceUnavailable'));
      return;
    }
    setPreparing(true);
    try {
      const permission = await runtime.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('messages.voicePermissionTitle'), t('messages.voicePermissionBody'));
        return;
      }
      await runtime.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const recorder = new runtime.AudioModule.AudioRecorder(recorderOptions(runtime));
      await recorder.prepareToRecordAsync();
      recorder.record();
      runtimeRef.current = runtime;
      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      if (mountedRef.current) {
        setDurationMs(0);
        setRecording(true);
      }
      clearPoll();
      pollRef.current = setInterval(() => {
        const current = recorderRef.current;
        if (!current) return;
        try {
          const status = current.getStatus();
          const elapsed = Math.max(
            status?.durationMillis ?? 0,
            Date.now() - startedAtRef.current
          );
          if (mountedRef.current) setDurationMs(elapsed);
        } catch {
          // durum okunamadıysa bir sonraki turda tekrar denenir
        }
      }, STATUS_POLL_MS);
    } catch {
      try {
        await runtime.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      } catch {
        // yoksay
      }
      try {
        (recorderRef.current as unknown as { release?: () => void } | null)?.release?.();
      } catch {
        // yoksay
      }
      recorderRef.current = null;
      runtimeRef.current = null;
      clearPoll();
      if (mountedRef.current) {
        setRecording(false);
        setDurationMs(0);
      }
      Alert.alert(t('messages.errorTitle'), t('messages.voiceRecordFailed'));
    } finally {
      if (mountedRef.current) setPreparing(false);
    }
  }, [clearPoll, preparing, recording, t, uploading]);

  const stopRecording = useCallback(async () => {
    if (!recorderRef.current) return;
    setPreparing(true);
    let finished: FinishedRecording | null = null;
    try {
      finished = await finishRecording();
    } catch {
      finished = null;
    }
    if (!mountedRef.current) return;
    setPreparing(false);
    setRecording(false);
    setDurationMs(0);
    if (!finished) {
      Alert.alert(t('messages.errorTitle'), t('messages.voiceRecordFailed'));
      return;
    }
    if (finished.durationMs < MIN_VOICE_MS) {
      Alert.alert(t('messages.errorTitle'), t('messages.voiceTooShort'));
      return;
    }
    releasePreviewPlayer();
    applyDraft(finished);
    setPreviewPlaying(false);
    setPreviewPositionMs(0);
  }, [applyDraft, finishRecording, releasePreviewPlayer, t]);

  const togglePreview = useCallback(async () => {
    const current = draftRef.current;
    if (!current || uploadingRef.current) return;
    const existing = previewPlayerRef.current;
    if (existing && previewPlayingRef.current) {
      try {
        existing.pause();
      } catch {
        // oynatıcı bırakılmış olabilir
      }
      previewPlayingRef.current = false;
      setPreviewPlaying(false);
      return;
    }
    const runtime = await loadAudioRuntime();
    if (!runtime) {
      Alert.alert(t('messages.errorTitle'), t('messages.voiceUnavailable'));
      return;
    }
    if (!mountedRef.current || draftRef.current !== current) return;
    if (previewFailedRef.current) releasePreviewPlayer(false);
    beginManualAudioPlayback(PREVIEW_AUDIO_KEY);
    try {
      await runtime.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch {
      // ses modu zaten uygunsa devam et
    }
    if (!mountedRef.current || draftRef.current !== current) return;
    let player = previewPlayerRef.current;
    if (!player) {
      try {
        player = runtime.createAudioPlayer({ uri: current.uri }, { updateInterval: 100 });
      } catch {
        Alert.alert(t('messages.errorTitle'), t('messages.voicePlayFailed'));
        return;
      }
      previewPlayerRef.current = player;
      const created = player;
      const subscription = created.addListener(
        'playbackStatusUpdate',
        (status: ExpoAudio.AudioStatus) => {
          if (previewPlayerRef.current !== created || !mountedRef.current) return;
          const position = Math.max(0, Math.round((status.currentTime ?? 0) * 1000));
          const total = Math.max(
            typeof status.duration === 'number' && Number.isFinite(status.duration)
              ? Math.round(status.duration * 1000)
              : 0,
            draftRef.current?.durationMs ?? 0
          );
          setPreviewPositionMs(status.didJustFinish ? 0 : Math.min(position, total || position));
          const isPlaying = Boolean(status.playing);
          previewPlayingRef.current = isPlaying;
          setPreviewPlaying(isPlaying);
          if (
            !previewFailedRef.current &&
            (status.error || status.playbackState === 'failed' || status.playbackState === 'error')
          ) {
            previewFailedRef.current = true;
            try {
              created.pause();
            } catch {
              // yoksay
            }
            previewPlayingRef.current = false;
            setPreviewPlaying(false);
            setPreviewPositionMs(0);
            Alert.alert(t('messages.errorTitle'), t('messages.voicePlayFailed'));
          }
          if (status.didJustFinish) {
            previewPlayingRef.current = false;
            setPreviewPlaying(false);
            setPreviewPositionMs(0);
          }
        }
      );
      previewSubscriptionRef.current = subscription;
    }
    try {
      previewFailedRef.current = false;
      const totalSec = current.durationMs / 1000;
      let atEnd = false;
      try {
        atEnd = player.isLoaded && player.currentTime >= Math.max(0, totalSec - 0.08);
      } catch {
        atEnd = false;
      }
      if (atEnd) {
        await player.seekTo(0);
        if (mountedRef.current) setPreviewPositionMs(0);
      }
      player.play();
      previewPlayingRef.current = true;
      setPreviewPlaying(true);
    } catch {
      previewPlayingRef.current = false;
      setPreviewPlaying(false);
      Alert.alert(t('messages.errorTitle'), t('messages.voicePlayFailed'));
    }
  }, [releasePreviewPlayer, t]);

  const sendDraft = useCallback(async () => {
    const current = draftRef.current;
    if (!current || uploadingRef.current) return;
    const player = previewPlayerRef.current;
    if (player) {
      try {
        player.pause();
      } catch {
        // yoksay
      }
    }
    previewPlayingRef.current = false;
    setPreviewPlaying(false);
    uploadingRef.current = true;
    setUploading(true);
    setUploadProgress(0);
    const contentType = Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
    const fileName = `ses-${Date.now()}.${Platform.OS === 'web' ? 'webm' : 'm4a'}`;
    let sent = false;
    try {
      const handle = uploadFileWithProgress(
        {
          uri: current.uri,
          name: fileName,
          contentType,
          sizeBytes: current.sizeBytes,
        },
        'chat',
        (ratio) => {
          if (mountedRef.current) setUploadProgress(ratio);
        }
      );
      uploadRef.current = handle;
      const uploaded = await handle.promise;
      if (uploadRef.current === handle) uploadRef.current = null;
      if (!mountedRef.current || draftRef.current !== current) return;
      await sendRef.current({
        kind: 'audio',
        url: uploaded.url,
        storageKey: uploaded.key,
        fileName,
        contentType: uploaded.contentType || contentType,
        sizeBytes: uploaded.size ?? current.sizeBytes,
        durationMs: current.durationMs,
      });
      sent = true;
    } catch (error) {
      if (!(error instanceof DataError && error.messageKey === 'feed.errors.cancelled')) {
        if (mountedRef.current) {
          Alert.alert(t('messages.errorTitle'), t('messages.voiceUploadFailed'));
        }
      }
    } finally {
      uploadRef.current = null;
      uploadingRef.current = false;
      if (mountedRef.current) {
        setUploading(false);
        setUploadProgress(0);
      }
    }
    if (sent && mountedRef.current) {
      releasePreviewPlayer();
      applyDraft(null);
      setDurationMs(0);
    }
  }, [applyDraft, releasePreviewPlayer, t]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPoll();
      if (recorderRef.current) {
        const recorder = recorderRef.current;
        recorderRef.current = null;
        void recorder.stop().catch(() => undefined);
        try {
          (recorder as unknown as { release?: () => void }).release?.();
        } catch {
          // yoksay
        }
        const runtime = runtimeRef.current;
        runtimeRef.current = null;
        if (runtime) {
          void runtime
            .setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
            .catch(() => undefined);
        }
      }
      uploadRef.current?.abort();
      uploadRef.current = null;
      uploadingRef.current = false;
      releasePreviewPlayer(false);
    };
  }, [clearPoll, releasePreviewPlayer]);

  return {
    available,
    recording,
    preparing,
    uploading,
    uploadProgress,
    durationMs,
    draft,
    previewPlaying,
    previewPositionMs,
    start,
    stopRecording,
    togglePreview,
    sendDraft,
    cancel,
  };
}
