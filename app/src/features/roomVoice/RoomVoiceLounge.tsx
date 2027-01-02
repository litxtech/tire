import { Ionicons } from '@expo/vector-icons';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useSpeakingParticipants,
  useTrackVolume,
  useTracks,
} from '@livekit/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ConnectionState,
  Track,
  type LocalAudioTrack,
  type RemoteAudioTrack,
  type RoomOptions,
} from 'livekit-client';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { replyTick } from '@/features/messages/haptics';
import { useCall } from '@/features/calls/CallContext';
import { CallChatInputBar } from '@/features/calls/CallChatInputBar';
import { CallChatOverlay } from '@/features/calls/CallChatOverlay';
import { useCallChat } from '@/features/calls/useCallChat';
import { isTerminalCall } from '@/features/calls/types';
import { useFeature } from '@/features/featureControls';
import { useI18n, type TranslationKey } from '@/i18n';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import {
  fetchGlobalVoiceRoomId,
  fetchRoomVoiceToken,
  heartbeatRoomVoice,
  joinRoomVoice,
  leaveRoomVoice,
  leaveRoomVoiceSeat,
  releaseRoomVoiceFloor,
  requestRoomVoiceFloor,
  roomVoiceErrorKey,
  setRoomVoiceMuted,
  setRoomVoiceSpeaking,
  takeRoomVoiceSeat,
} from './api';
import { RoomMusicBar } from './RoomMusicBar';
import { RoomMusicSheet } from './RoomMusicSheet';
import { useMusicAudiblePreference } from './musicAudible';
import { useRoomMusicPlaybackPublisher } from './roomMusicPlayback';
import { RoomVoiceAdminSheet } from './RoomVoiceAdminSheet';
import { RoomVoiceAvatar } from './RoomVoiceAvatar';
import { RoomVoiceSeatChair } from './RoomVoiceSeatChair';
import { clearRoomVoiceControl, publishRoomVoiceControl } from './roomVoiceControl';
import {
  ROOM_VOICE_MAX_SEAT_COUNT,
  ROOM_VOICE_MIN_SEAT_COUNT,
  roomVoiceDisplayName,
  type RoomVoiceParticipant,
  type RoomVoicePayload,
  type RoomVoiceToken,
} from './types';
import { useRecentSpeakerOrder } from './useRecentSpeakerOrder';
import { useRoomMusic } from './useRoomMusic';
import {
  applyRoomVoicePayload,
  publishRoomVoiceSeatChange,
  useRoomVoice,
} from './useRoomVoice';
import { useVoiceAdmin } from './useVoiceAdmin';
import { setRoomVoiceSeatCount, type RoomVoiceAdminResult } from './adminModeration';

/**
 * Grup sesli sohbet salonu (tam ekran, koyu lobi tasarımı).
 *
 * Akış:
 *   1. `room_voice_join` → şeritte/katılımcı listesinde anında görün.
 *   2. `POST /rooms/voice-token` → Worker üyeliği doğrular, LiveKit token'ı basar.
 *   3. `AudioSession.startAudioSession` → ses yolu açılır, `LiveKitRoom` bağlanır.
 *   4. Bağlıyken 20 sn'de bir `room_voice_heartbeat` (susturma durumunu da taşır).
 *   5. Ayrılınca/kapanınca `room_voice_leave` satırı siler, ses oturumu kapanır.
 *
 * Kullanıcı başlangıçta SESSİZ girer; mikrofon yalnızca kendi jestiyle
 * açılır (izin istemi o an tetiklenir): mikrofon düğmesi "basılı tut konuş"
 * çalışır, basılıyken sağa/sola kaydırınca mandal (latch) takılır ve mikrofon
 * eller serbest açık kalır. Aynı anda yalnızca bir kişi konuşur:
 * söz doluysa dokunan kişi sıraya girer; söz sahibi bitirince/ayrılınca
 * sıradaki ilk kişiye söz sunucuda anında devredilir ve mikrofonu otomatik
 * açılır. Konuşma sırasında diğer uzak katılımcıların sesi kısılır (ducking),
 * konuşma bitince eski seviyesine döner.
 */

type LoungeErrorKey = TranslationKey;

/** Sesli sohbet arayüz durumu: tam ekran, yüzen baloncuk veya arka plan. */
export type RoomVoiceMode = 'full' | 'mini' | 'compact';

interface RoomVoiceLoungeProps {
  conversationId: string;
  title?: string | null;
  mode: RoomVoiceMode;
  onMinimize: () => void;
  onExpand: () => void;
  onLeave: () => void;
}

// Ses oturumu artık token ile paralel açıldığı için yedek kapı süresi kısa:
// startAudioSession takılırsa LiveKit bağlantısı uzun süre beklemez.
const AUDIO_SESSION_FALLBACK_MS = 900;
const HEARTBEAT_MS = 20_000;

const voiceRoomOptions: RoomOptions = {
  // RN'de tek-PeerConnection modu uzak medyayı bağlamıyor; ses için de kapalı.
  singlePeerConnection: false,
  adaptiveStream: true,
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  publishDefaults: {
    dtx: true,
    red: true,
  },
  reconnectPolicy: {
    nextRetryDelayInMs: (context) => Math.min(500 * 2 ** context.retryCount, 5000),
  },
};

export function RoomVoiceLounge({
  conversationId,
  title,
  mode,
  onMinimize,
  onExpand,
  onLeave,
}: RoomVoiceLoungeProps) {
  const { t } = useI18n();
  const { call } = useCall();
  const callBusy = call !== null && !isTerminalCall(call);
  const [token, setToken] = useState<RoomVoiceToken | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const [errorKey, setErrorKey] = useState<LoungeErrorKey | null>(null);
  const [attempt, setAttempt] = useState(0);
  const masterOn = useFeature('chat.room_voice');
  const homeOn = useFeature('chat.room_voice_home');
  const groupsOn = useFeature('chat.room_voice_groups');
  const [place, setPlace] = useState<'home' | 'groups' | null>(null);

  const mutedRef = useRef(true);
  const joinedRef = useRef(false);
  const leavingRef = useRef(false);
  const kickedRef = useRef(false);
  // Görüşme için askıya alınırken ses oturumunu kapatmayız: arama tarafı aynı
  // paylaşılan AudioSession'ı başlatmış olabilir; onu durdurmak aramayı sessize
  // sokardı. Oda LiveKit bağlantısı zaten söküldüğü için arka plan sesi kalmaz.
  const suspendedForCallRef = useRef(false);
  // Paralel açılan ses oturumunun hangi denemeye ait olduğunu izler; eski bir
  // temizliğin yeni oturumu kapatmasını engeller.
  const audioGenerationRef = useRef(0);

  const handleKicked = useCallback(() => {
    if (leavingRef.current) return;
    kickedRef.current = true;
    joinedRef.current = false;
    setToken(null);
    setErrorKey('roomVoice.errorKicked');
    // Kart gizliyken odadan atıldıysa kullanıcıyı bilgilendirme ekranına getir.
    if (mode === 'mini') onExpand();
  }, [mode, onExpand]);

  // 5) Ayrıl: sunucu satırı hemen silinir; LiveKit bağlantısı, ses oturumu ve
  // arayüz oturum katmanı kapanırken (kısa çıkış solması) sökülür. Burada
  // `token`ı sıfırlamak arayüzü "bağlanıyor" ekranına çevirip çıkışta boş bir
  // ekranın yanıp sönmesine yol açıyordu.
  const handleLeave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    joinedRef.current = false;
    void leaveRoomVoice(conversationId).catch(() => undefined);
    onLeave();
  }, [conversationId, onLeave]);

  // Bu oturumun genel oda (ana sayfa) mı grup odası mı olduğunu belirle;
  // admin panelinden yer kapatıldığında doğru anahtarı izlemek için gerekir.
  useEffect(() => {
    let cancelled = false;
    void fetchGlobalVoiceRoomId()
      .then((id) => {
        if (!cancelled) setPlace(id === conversationId ? 'home' : 'groups');
      })
      .catch(() => {
        if (!cancelled) setPlace('groups');
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const placeOn =
    place === null ? true : masterOn && (place === 'home' ? homeOn : groupsOn);

  // Yer admin panelinden kapatılınca açık oturumdan sessizce çık.
  useEffect(() => {
    if (place !== null && !placeOn) handleLeave();
  }, [handleLeave, place, placeOn]);

  // 1–2) Katıl + token. Her denemede sıfırdan kurulur; sıfırlama `handleRetry`
  // içinde (olay işleyicisi) yapılır, burada yalnızca asenkron iş yürür.
  // Token isteği ile katılım RPC'si paralel başlar: Worker oda üyeliğini
  // doğrular, katılım satırının yazılmasını beklemez. Yanıt yine katılım
  // başarılı olduktan sonra uygulanır; oturum açma süresi iki ağ turundan
  // tek tura iner.
  useEffect(() => {
    // Görüşme sırasında odaya bağlanılmaz; arama bitince etki yeniden çalışır.
    if (callBusy || leavingRef.current || kickedRef.current) return undefined;
    let cancelled = false;
    const tokenRequest = fetchRoomVoiceToken(conversationId).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error })
    );

    (async () => {
      try {
        await joinRoomVoice(conversationId, true);
        if (cancelled) return;
        joinedRef.current = true;
        const tokenResult = await tokenRequest;
        if (cancelled) return;
        if (!tokenResult.ok) throw tokenResult.error;
        setToken(tokenResult.value);
      } catch (error) {
        if (cancelled) return;
        const key = roomVoiceErrorKey(error);
        // Yer kapatıldığında giriş `not_a_member` döner; hata ekranı gösterme,
        // oturumu sessizce kapat.
        if (key === 'roomVoice.errorNotMember') {
          handleLeave();
          return;
        }
        setErrorKey(key);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attempt, callBusy, conversationId, handleLeave]);

  // Sayfadan çıkışta (geri jesti dahil) sunucu satırı silinir.
  useEffect(
    () => () => {
      if (!joinedRef.current) return;
      joinedRef.current = false;
      void leaveRoomVoice(conversationId).catch(() => undefined);
    },
    [conversationId]
  );

  // 3) Ses oturumu katılma/token isteğiyle PARALEL açılır. Önceden token
  // beklenip sonra startAudioSession çağrılıyordu (sıralı iki bekleme);
  // şimdi katılma, token ve ses yolu aynı anda hazırlanır. Görüşme başlarken
  // paylaşılan oturum kapatılmaz; arama bitince oda yeniden açar.
  useEffect(() => {
    if (callBusy || errorKey !== null) return undefined;
    const generation = audioGenerationRef.current + 1;
    audioGenerationRef.current = generation;
    let active = true;
    AudioSession.startAudioSession()
      .catch(() => {
        // Ses oturumu açılamazsa LiveKit varsayılan ses yoluyla devam eder.
      })
      .then(() => {
        if (active && audioGenerationRef.current === generation) setAudioReady(true);
      });
    return () => {
      active = false;
      // Temizlikler yeni etkiler kurulmadan önce çalışır; görüşme başlarken
      // suspend etkisinin işareti koymasını beklemek için bir mikro görev
      // sonrasına bırak. Yeni bir deneme başladıysa nesil değişmiştir, ona
      // dokunma.
      Promise.resolve().then(() => {
        if (suspendedForCallRef.current) return;
        if (audioGenerationRef.current !== generation) return;
        void AudioSession.stopAudioSession().catch(() => undefined);
      });
    };
  }, [attempt, callBusy, conversationId, errorKey]);

  // Görüşme bitince askıya alma işareti kalksın; oda ses oturumunu yeniden açar.
  useEffect(() => {
    if (!callBusy) suspendedForCallRef.current = false;
  }, [callBusy]);

  // startAudioSession bazı cihazlarda takılı kalabilir; kapı süre sonunda açılır.
  useEffect(() => {
    if (!token || audioReady) return undefined;
    const timer = setTimeout(() => setAudioReady(true), AUDIO_SESSION_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [audioReady, token]);

  // Sunucu kapı hataları: atılma bilgilendirme ekranını açar, yer kapanması /
  // üyelik kaybı ise oturumu sessizce kapatır.
  const handleGateError = useCallback(
    (error: unknown) => {
      const key = roomVoiceErrorKey(error);
      if (key === 'roomVoice.errorKicked') {
        if (placeOn) handleKicked();
        else handleLeave();
      } else if (key === 'roomVoice.errorNotMember' || key === 'roomVoice.errorUnavailable') {
        handleLeave();
      }
    },
    [handleKicked, handleLeave, placeOn]
  );

  // Görüşme başlarken sesli oda tamamen askıya alınır: LiveKit bağlantısı ve
  // ses oturumu kapanır, söz/sıra bırakılır, katılım sessiz olarak korunur.
  // Böylece arama sırasında odanın arka plan sesi duyulmaz; arama bitince
  // token yeniden alınıp odaya dönülür.
  useEffect(() => {
    if (!callBusy) return undefined;
    suspendedForCallRef.current = true;
    mutedRef.current = true;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setToken(null);
      setAudioReady(false);
      if (!joinedRef.current) return;
      try {
        const payload = await releaseRoomVoiceFloor(conversationId);
        if (!cancelled) applyRoomVoicePayload(conversationId, payload);
      } catch {
        // Söz zaten başkasına geçmiş olabilir; askıya almayı engellemez.
      }
      if (!cancelled) {
        void heartbeatRoomVoice(conversationId, true).catch(handleGateError);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [callBusy, conversationId, handleGateError]);

  // 4) Kalp atışı: 20 sn'de bir tazeler; uygulama ön plana dönünce hemen atar.
  // Görüşme sırasında da katılım satırı sessiz olarak tazelenir.
  useEffect(() => {
    if (!token && !callBusy) return undefined;
    const beat = () => {
      if (!joinedRef.current || AppState.currentState !== 'active') return;
      void heartbeatRoomVoice(conversationId, mutedRef.current).catch(handleGateError);
    };
    const timer = setInterval(beat, HEARTBEAT_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') beat();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [callBusy, conversationId, handleGateError, token]);

  const handleMuteChange = useCallback(
    (nextMuted: boolean) => {
      mutedRef.current = nextMuted;
      void heartbeatRoomVoice(conversationId, nextMuted).catch(handleGateError);
    },
    [conversationId, handleGateError]
  );

  const handleRetry = useCallback(() => {
    leavingRef.current = false;
    kickedRef.current = false;
    setErrorKey(null);
    setToken(null);
    setAudioReady(false);
    mutedRef.current = true;
    setAttempt((value) => value + 1);
  }, []);

  const handleDropped = useCallback(() => {
    if (leavingRef.current || kickedRef.current) return;
    setToken(null);
    setErrorKey('roomVoice.errorConnect');
    // Kart gizliyken bağlantı düşerse kullanıcıyı hata ekranına geri getir.
    if (mode === 'mini') onExpand();
  }, [mode, onExpand]);

  // Çubuktan (compact) başlatılan oturumda bağlantı/token hatası çubukta
  // gösterilsin ve "tekrar dene" ile aynı oturum yenilenebilsin.
  useEffect(() => {
    if (mode !== 'compact' || !errorKey) return undefined;
    publishRoomVoiceControl({
      conversationId,
      connected: false,
      busy: false,
      errorKey,
      micAction: null,
      holdStart: null,
      holdEnd: null,
      retryAction: handleRetry,
    });
    return () => {
      clearRoomVoiceControl(conversationId);
    };
  }, [conversationId, errorKey, handleRetry, mode]);

  const readyToConnect = !callBusy && token !== null && audioReady;

  const fullScreen = mode === 'full';

  // Görüşme sırasında sesli oda arayüzü (tam ekran/baloncuk) görünmez.
  if (callBusy) return null;

  return (
    <View
      pointerEvents={fullScreen ? 'auto' : 'box-none'}
      style={fullScreen ? { flex: 1, backgroundColor: colors.background } : StyleSheet.absoluteFill}
    >
      {readyToConnect ? (
        <SafeAreaView
          pointerEvents="box-none"
          style={fullScreen ? { flex: 1 } : StyleSheet.absoluteFill}
          edges={fullScreen ? ['top', 'bottom'] : []}
        >
          <LiveKitRoom
            key={`${conversationId}:${attempt}`}
            serverUrl={token.url}
            token={token.token}
            connect
            audio={false}
            video={false}
            options={voiceRoomOptions}
            onDisconnected={handleDropped}
            onError={handleDropped}
          >
            <LoungeRoom
              conversationId={conversationId}
              title={title}
              mode={mode}
              onMuteChange={handleMuteChange}
              onMinimize={onMinimize}
              onExpand={onExpand}
              onLeave={handleLeave}
              onKicked={handleKicked}
            />
          </LiveKitRoom>
        </SafeAreaView>
      ) : fullScreen ? (
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <LoungeShell title={title} onBack={handleLeave}>
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: spacing.xl,
                gap: spacing.md,
              }}
            >
              {errorKey ? (
                <>
                  <View
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 32,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Ionicons name="cloud-offline-outline" size={28} color={colors.textSecondary} />
                  </View>
                  <AppText
                    variant="heading"
                    color={colors.text}
                    style={{ textAlign: 'center' }}
                  >
                    {t(errorKey)}
                  </AppText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: spacing.sm,
                      marginTop: spacing.sm,
                    }}
                  >
                    {errorKey !== 'roomVoice.errorNotMember' &&
                    errorKey !== 'roomVoice.errorKicked' ? (
                      <GradientPill label={t('common.retry')} onPress={handleRetry} />
                    ) : null}
                    <GhostPill label={t('common.close')} onPress={handleLeave} />
                  </View>
                </>
              ) : (
                <>
                  <ActivityIndicator color={colors.accent} />
                  <AppText variant="body" color={colors.textSecondary}>
                    {t('roomVoice.connecting')}
                  </AppText>
                </>
              )}
            </View>
          </LoungeShell>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

interface LoungeShellProps {
  title?: string | null;
  onBack: () => void;
  backLabel?: string;
  /** Üst sağdaki kırmızı ayrıl düğmesi; verilmezse sağ taraf boş kalır. */
  onLeave?: () => void;
  leaveLabel?: string;
  statusText?: string;
  statusColor?: string;
  statusPulse?: boolean;
  children: ReactNode;
}

function LoungeShell({
  title,
  onBack,
  backLabel,
  onLeave,
  leaveLabel,
  statusText,
  statusColor,
  statusPulse,
  children,
}: LoungeShellProps) {
  const { t } = useI18n();
  const heading = title?.trim() || t('roomVoice.title');
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel ?? t('common.close')}
          hitSlop={8}
          onPress={onBack}
          style={({ pressed }) => ({
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name="chevron-down" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="heading" color={colors.text} numberOfLines={1}>
            {heading}
          </AppText>
          {statusText ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {statusPulse ? <PulseDot size={7} color={statusColor ?? colors.success} /> : null}
              <AppText variant="small" color={statusColor ?? colors.textSecondary} numberOfLines={1}>
                {statusText}
              </AppText>
            </View>
          ) : null}
        </View>
        {onLeave ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={leaveLabel ?? t('roomVoice.leave')}
            hitSlop={8}
            onPress={onLeave}
            style={({ pressed }) => ({
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.danger,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <Ionicons
              name="call"
              size={19}
              color={colors.onPrimary}
              style={{ transform: [{ rotate: '135deg' }] }}
            />
          </Pressable>
        ) : (
          /* Sağ denge: başlık ortada kalsın. */
          <View style={{ width: 42, height: 42 }} />
        )}
      </View>
      {children}
    </View>
  );
}

interface LoungeRoomProps {
  conversationId: string;
  title?: string | null;
  mode: RoomVoiceMode;
  onMuteChange: (muted: boolean) => void;
  onMinimize: () => void;
  onExpand: () => void;
  onLeave: () => void;
  onKicked: () => void;
}

function LoungeRoom({
  conversationId,
  title,
  mode,
  onMuteChange,
  onMinimize,
  onExpand,
  onLeave,
  onKicked,
}: LoungeRoomProps) {
  const { t, language } = useI18n();
  const { openUserPreview } = useUserPreview();
  const { canModerate } = useVoiceAdmin();
  const motion = useDecorativeMotion();
  const connection = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const room = useRoomContext();
  const speaking = useSpeakingParticipants();
  const micTracks = useTracks([Track.Source.Microphone]);
  const { participants, seatCount, refresh, loading } = useRoomVoice(conversationId);
  const localMicTrack = useMemo(() => {
    const localRef = micTracks.find((ref) => ref.participant?.isLocal);
    const track = localRef?.publication?.track;
    return track && track.kind === Track.Kind.Audio
      ? (track as LocalAudioTrack | RemoteAudioTrack)
      : undefined;
  }, [micTracks]);
  const [localVoiceActive, setLocalVoiceActive] = useState(false);
  const [micError, setMicError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [seatBusy, setSeatBusy] = useState(false);
  const [pendingSeat, setPendingSeat] = useState<number | null>(null);
  const actionLockRef = useRef(false);
  const [joinToast, setJoinToast] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [adminTarget, setAdminTarget] = useState<RoomVoiceParticipant | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);
  const micOnRef = useRef(false);
  const micEnableTokenRef = useRef(0);
  const micDeniedRef = useRef(false);
  const sawMeRef = useRef(false);
  const toastSeenRef = useRef<Set<string> | null>(null);
  const insets = useSafeAreaInsets();

  // Bas-konuş (basılı tut, bırakınca sus) durumu.
  const [holding, setHolding] = useState(false);
  const holdingRef = useRef(false);
  const denyLatchRef = useRef(false);
  const desiredFloorRef = useRef(false);
  const hasFloorRef = useRef(false);
  const syncingFloorRef = useRef(false);
  const connectedRef = useRef(false);
  const localParticipantRef = useRef(localParticipant);

  const connected = connection === ConnectionState.Connected;
  const reconnecting =
    connection === ConnectionState.Reconnecting || connection === ConnectionState.SignalReconnecting;

  // Jest/RPC işleyicileri en güncel bağlantıyı ve yerel katılımcıyı okusun.
  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);
  useEffect(() => {
    localParticipantRef.current = localParticipant;
  }, [localParticipant]);

  const statusText = connected
    ? `${t('roomVoice.joined')} · ${t('roomVoice.listening', { count: participants.length })}`
    : reconnecting
      ? t('roomVoice.reconnecting')
      : t('roomVoice.connecting');
  const statusColor = connected ? colors.success : colors.accent;

  const localIdentity = localParticipant?.identity ?? null;

  // Grup müziği: ortak durum kısa aralıklarla yenilenir; kontrol yalnız lidere/moderatöre açılır.
  const music = useRoomMusic({ conversationId, enabled: connected, room });
  const [musicSheetOpen, setMusicSheetOpen] = useState(false);
  // Kök oynatıcıya sahiplik: tercih varsayılan olarak açıktır; kullanıcı üstteki
  // hoparlör düğmesiyle kapatırsa gruptan çıkıp yeniden girse de kendisi açana
  // kadar sessiz kalır, lider "Herkese aç" dediğinde tüm cihazlarda açılır.
  const {
    audible: musicAudible,
    enable: enableMusicAudible,
    toggle: toggleMusicAudible,
  } = useMusicAudiblePreference(conversationId, music.state?.listeners_revision);
  const [musicPlaybackErrorFor, setMusicPlaybackErrorFor] = useState<string | null>(null);
  useEffect(() => {
    if (music.canControl || !musicSheetOpen) return undefined;
    const timer = setTimeout(() => setMusicSheetOpen(false), 0);
    return () => clearTimeout(timer);
  }, [music.canControl, musicSheetOpen]);
  const musicVideoId = music.state?.video_id ?? null;
  const musicPlaybackError =
    musicPlaybackErrorFor !== null && musicPlaybackErrorFor === musicVideoId;

  // Sesli salon oynatıcı sahipliğinde (öncelik 2) grup sohbetinden daha baskındır;
  // aynı kök WebView kullanıldığı için sohbet ↔ salon geçişinde ses kesilmez.
  useRoomMusicPlaybackPublisher({
    conversationId,
    enabled: connected && music.state !== null,
    state: music.state,
    positionMs: music.positionMs,
    canControl: music.canControl,
    actionBusy: music.actionBusy,
    control: music.control,
    priority: 2,
    onEnded: () => {
      if (!music.canControl) return;
      const current = music.state;
      if (!current?.video_id) return;
      void music.control('next', {
        fromVideoId: current.video_id,
        fromRevision: current.revision,
      });
    },
    onPlaybackError: () => setMusicPlaybackErrorFor(music.state?.video_id ?? null),
    onOpenSheet: music.canControl ? () => setMusicSheetOpen(true) : undefined,
  });

  const me = useMemo(() => participants.find((p) => p.is_me) ?? null, [participants]);
  const mySeatIndex =
    me?.seat_index != null && me.seat_index >= 0 && me.seat_index < seatCount
      ? me.seat_index
      : null;
  const mySeated = mySeatIndex !== null;
  const myOnFloor = mySeated;
  const myMuted = me?.muted === true;
  const myQueued = !mySeated && me?.queued_at != null;
  const iAmAdminMuted = me?.muted_by_admin === true;

  // Yerel ses seviyesi sunucunun "konuşuyor" bildiriminden önce gelir; kendi
  // avatarımızın animasyonu kullanıcı konuşmaya başlar başlamaz canlansın diye
  // anlık yerel seviyeyi LiveKit konuşmacı listesiyle birleştiriyoruz.
  const speakingIds = useMemo(() => {
    const ids = new Set(speaking.map((p) => p.identity));
    if (localVoiceActive && localIdentity && mySeated && !iAmAdminMuted && !myMuted) {
      ids.add(localIdentity);
    }
    return ids;
  }, [speaking, localVoiceActive, localIdentity, mySeated, iAmAdminMuted, myMuted]);
  const locallySpeaking = useMemo(
    () =>
      localVoiceActive ||
      (localIdentity ? speaking.some((p) => p.identity === localIdentity) : false),
    [localIdentity, localVoiceActive, speaking]
  );

  // Sunucuda satırım silindiyse (yönetici odadan attı) oturumu kapat.
  useEffect(() => {
    if (loading) return;
    if (me) {
      sawMeRef.current = true;
      return;
    }
    if (sawMeRef.current) {
      sawMeRef.current = false;
      onKicked();
    }
  }, [loading, me, onKicked]);
  const queue = useMemo(
    () =>
      participants
        .filter((p) => !p.is_sample && p.seat_index == null && p.queued_at != null)
        .slice()
        .sort((a, b) => (a.queued_at ?? '').localeCompare(b.queued_at ?? '')),
    [participants]
  );
  const myQueuePosition = myQueued ? queue.findIndex((p) => p.is_me) + 1 : 0;

  // Yerel mikrofonu açma/kapatma tek noktadan yönetilir. Açma isteği verildiği
  // anda (sunucu RPC yanıtı beklenmeden) LiveKit'e iletilir; izin/track
  // hazırlığı ağ turuyla paralel yürür ve ilk konuşma gecikmez. Kapatma da
  // aynı anda yerel yayını susturur; sunucu durumu ardından eşitlenir.
  const enableLocalMic = useCallback((): Promise<boolean> => {
    const local = localParticipantRef.current;
    if (!local) return Promise.resolve(false);
    if (micOnRef.current) return Promise.resolve(true);
    micDeniedRef.current = false;
    micOnRef.current = true;
    const token = micEnableTokenRef.current + 1;
    micEnableTokenRef.current = token;
    return local.setMicrophoneEnabled(true).then(
      () => {
        if (micEnableTokenRef.current !== token) {
          // Bu sırada mikrofon kapatıldı veya koltuktan kalkıldı: geç tamamlanan
          // yayını hemen sustur; son durum kazanır.
          if (!micOnRef.current && localParticipantRef.current === local) {
            void local.setMicrophoneEnabled(false).catch(() => undefined);
          }
          return false;
        }
        onMuteChange(false);
        return true;
      },
      () => {
        if (micEnableTokenRef.current !== token) return false;
        micOnRef.current = false;
        micDeniedRef.current = true;
        // İzin reddedildi: koltukta boşuna oturmasın, koltuktan kalk.
        setMicError('roomVoice.micDenied');
        void leaveRoomVoiceSeat(conversationId)
          .then((payload) => {
            applyRoomVoicePayload(conversationId, payload);
            return refresh();
          })
          .catch(() => undefined);
        return false;
      }
    );
  }, [conversationId, onMuteChange, refresh]);

  const disableLocalMic = useCallback(
    (notifyMute = true) => {
      const wasOn = micOnRef.current;
      micEnableTokenRef.current += 1;
      micOnRef.current = false;
      if (!wasOn) return;
      const local = localParticipantRef.current;
      if (local) void local.setMicrophoneEnabled(false).catch(() => undefined);
      if (notifyMute) onMuteChange(true);
    },
    [onMuteChange]
  );

  // Ayrıl: yayın hemen susturulur, ardından oturum kapanır. Çıkış solması
  // sürerken mikrofon bir an daha açık kalmasın.
  const handleLeavePress = useCallback(() => {
    disableLocalMic(false);
    onLeave();
  }, [disableLocalMic, onLeave]);

  // Bir RPC yanıtı uygulandığında yerel mikrofonu beklemeden eşle: koltuk veya
  // susturma durumu değişir değişmez (React çizimini beklemeden) aç ya da kapat.
  const syncLocalMicFromPayload = useCallback(
    (payload: RoomVoicePayload) => {
      const mine = payload.participants.find((p) => p.is_me);
      const shouldBeOn = Boolean(
        mine &&
          mine.seat_index != null &&
          mine.on_floor &&
          !mine.muted &&
          !mine.muted_by_admin
      );
      if (shouldBeOn) {
        if (!micDeniedRef.current && connectedRef.current) {
          void enableLocalMic();
        }
      } else if (micOnRef.current) {
        disableLocalMic(true);
      }
    },
    [disableLocalMic, enableLocalMic]
  );

  // Koltukta oturuyor ve mikrofonu açıksa yerel mikrofonu yayınla; koltuksuz,
  // susturulmuş veya yönetici tarafından susturulmuşsa mikrofonu kapat.
  const micShouldBeOn = mySeated && !iAmAdminMuted && !myMuted;
  useEffect(() => {
    if (!connected || !localParticipant) return undefined;
    if (micShouldBeOn) {
      if (!micOnRef.current && !micDeniedRef.current) {
        void enableLocalMic();
      }
    } else if (micOnRef.current) {
      disableLocalMic(true);
    }
    return undefined;
  }, [connected, disableLocalMic, enableLocalMic, localParticipant, micShouldBeOn]);

  // Konuşma bayrağını (şeritte avatarın öne kayması için) gecikmeli yaz.
  const canReportSpeaking = connected && mySeated && !iAmAdminMuted && !myMuted;
  useEffect(() => {
    if (!connected || !mySeated) return undefined;
    const timer = setTimeout(() => {
      void setRoomVoiceSpeaking(conversationId, canReportSpeaking && locallySpeaking).catch(
        () => undefined
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [canReportSpeaking, connected, conversationId, locallySpeaking, mySeated]);

  // Alttaki mikrofon düğmesi: koltuksuzken ilk boş koltuğa otur + mikrofonu
  // aç (boş koltuk yoksa sıraya gir); koltuktayken mikrofonu aç/kapat (koltukta
  // kalır). Sıradaysa sıradan çıkar.
  const handleMicPress = useCallback(async () => {
    if (!localParticipant || busy || !connected || actionLockRef.current) return;
    if (iAmAdminMuted) {
      setMicError('roomVoice.errorMutedByAdmin');
      return;
    }
    micDeniedRef.current = false;
    actionLockRef.current = true;
    setBusy(true);
    setMicError(null);
    let disabledLocally = false;
    try {
      if (mySeated) {
        if (myMuted) {
          // Sunucuda susturmayı kaldırırken yerel mikrofonu da paralel aç:
          // izin/track hazırlığı RPC yanıtını beklemez.
          const enablePromise = micOnRef.current ? null : enableLocalMic();
          try {
            const payload = await setRoomVoiceMuted(conversationId, false);
            applyRoomVoicePayload(conversationId, payload);
            syncLocalMicFromPayload(payload);
            if (enablePromise) void enablePromise;
          } catch (error) {
            if (enablePromise) disableLocalMic(true);
            throw error;
          }
        } else {
          if (micOnRef.current) {
            disabledLocally = true;
            disableLocalMic(true);
          }
          const payload = await setRoomVoiceMuted(conversationId, true);
          applyRoomVoicePayload(conversationId, payload);
          syncLocalMicFromPayload(payload);
        }
      } else if (myQueued) {
        const payload = await releaseRoomVoiceFloor(conversationId);
        applyRoomVoicePayload(conversationId, payload);
        syncLocalMicFromPayload(payload);
      } else {
        const payload = await requestRoomVoiceFloor(conversationId);
        applyRoomVoicePayload(conversationId, payload);
        syncLocalMicFromPayload(payload);
      }
    } catch (error) {
      if (disabledLocally) {
        void enableLocalMic();
      }
      setMicError(roomVoiceErrorKey(error));
    } finally {
      actionLockRef.current = false;
      setBusy(false);
    }
  }, [
    busy,
    connected,
    conversationId,
    disableLocalMic,
    enableLocalMic,
    iAmAdminMuted,
    localParticipant,
    myMuted,
    myQueued,
    mySeated,
    syncLocalMicFromPayload,
  ]);

  // Boş koltuğa dokun: otur + mikrofon aç. Kendi koltuğuna dokun: kalk.
  // Koltuk eylemleri global `busy` durumunu değiştirmez; yalnızca ilgili koltuk
  // hafifçe soluklaşır, böylece diğer koltuklar/karakterler yeniden çizilmez.
  const handleStandUp = useCallback(async () => {
    if (actionLockRef.current || !connected) return;
    actionLockRef.current = true;
    setPendingSeat(mySeatIndex);
    setMicError(null);
    let disabledLocally = false;
    try {
      if (micOnRef.current) {
        disabledLocally = true;
        disableLocalMic(true);
      }
      const payload = await leaveRoomVoiceSeat(conversationId);
      applyRoomVoicePayload(conversationId, payload);
      syncLocalMicFromPayload(payload);
    } catch (error) {
      if (disabledLocally) {
        void enableLocalMic();
      }
      setMicError(roomVoiceErrorKey(error));
    } finally {
      actionLockRef.current = false;
      setPendingSeat(null);
    }
  }, [
    connected,
    conversationId,
    disableLocalMic,
    enableLocalMic,
    mySeatIndex,
    syncLocalMicFromPayload,
  ]);

  const handleSeatPress = useCallback(
    async (seatIndex: number) => {
      if (!connected || actionLockRef.current) return;
      if (iAmAdminMuted) {
        setMicError('roomVoice.errorMutedByAdmin');
        return;
      }
      if (mySeated && mySeatIndex === seatIndex) {
        await handleStandUp();
        return;
      }
      micDeniedRef.current = false;
      actionLockRef.current = true;
      setPendingSeat(seatIndex);
      setMicError(null);
      try {
        const payload = await takeRoomVoiceSeat(conversationId, seatIndex);
        applyRoomVoicePayload(conversationId, payload);
        syncLocalMicFromPayload(payload);
      } catch (error) {
        setMicError(roomVoiceErrorKey(error));
        void refresh();
      } finally {
        actionLockRef.current = false;
        setPendingSeat(null);
      }
    },
    [
      connected,
      conversationId,
      handleStandUp,
      iAmAdminMuted,
      mySeatIndex,
      mySeated,
      refresh,
      syncLocalMicFromPayload,
    ]
  );

  // Söz isteğini/serbest bırakmayı tek sıraya sokar. Push-to-talk'ta parmak
  // kalkınca istek hâlâ yoldaysa önce istek tamamlanır, hemen ardından bırakma
  // çağrılır; sunucuda söz takılı kalmaz, sıra boşa işgal edilmez.
  const pumpFloor = useCallback(async () => {
    if (syncingFloorRef.current) return;
    if (!connectedRef.current || !localParticipantRef.current) return;
    syncingFloorRef.current = true;
    setBusy(true);
    setMicError(null);
    try {
      for (let step = 0; step < 6; step += 1) {
        const want = desiredFloorRef.current;
        if (want === hasFloorRef.current) break;
        const payload = want
          ? await requestRoomVoiceFloor(conversationId)
          : await releaseRoomVoiceFloor(conversationId);
        const mine = payload.participants.find((p) => p.is_me);
        hasFloorRef.current = mine ? mine.on_floor || mine.queued_at != null : want;
        // RPC yanıtı taze listeyi zaten taşıyor: ikinci bir list turu beklemeden
        // mağazaya yaz ki mikrofon (söz verilince) gecikmeden açılsın; söz
        // bırakıldıysa da yerel yayın aynı anda kapansın.
        applyRoomVoicePayload(conversationId, payload);
        syncLocalMicFromPayload(payload);
      }
    } catch (error) {
      denyLatchRef.current = true;
      desiredFloorRef.current = hasFloorRef.current;
      setMicError(roomVoiceErrorKey(error));
    } finally {
      syncingFloorRef.current = false;
      setBusy(false);
    }
  }, [conversationId, syncLocalMicFromPayload]);

  // Basılı tutma etkinleşti: boş koltuk varsa otur (sırada bekliyorsa koru);
  // koltukta oturup mikrofonu kapalıysa doğrudan mikrofonu aç.
  const handleHoldStart = useCallback(() => {
    if (iAmAdminMuted) {
      setMicError('roomVoice.errorMutedByAdmin');
      return;
    }
    micDeniedRef.current = false;
    holdingRef.current = true;
    denyLatchRef.current = false;
    setHolding(true);
    desiredFloorRef.current = true;
    setMicError(null);
    if (mySeated && myMuted) {
      // Basılı tutma başlar başlamaz mikrofonu hazırlamaya başla; sunucu
      // susturmayı kaldırırken izin/track kurulumu paralel ilerler.
      const enablePromise = micOnRef.current ? null : enableLocalMic();
      void setRoomVoiceMuted(conversationId, false)
        .then((payload) => {
          applyRoomVoicePayload(conversationId, payload);
          syncLocalMicFromPayload(payload);
          if (enablePromise) void enablePromise;
        })
        .catch((error) => {
          if (enablePromise) disableLocalMic(true);
          setMicError(roomVoiceErrorKey(error));
        });
    }
    void pumpFloor();
  }, [
    conversationId,
    disableLocalMic,
    enableLocalMic,
    iAmAdminMuted,
    myMuted,
    mySeated,
    pumpFloor,
    syncLocalMicFromPayload,
  ]);

  // Parmak kalktı: söz her zaman bırakılır ve mikrofon kapanır.
  const handleHoldEnd = useCallback(() => {
    holdingRef.current = false;
    setHolding(false);
    desiredFloorRef.current = false;
    void pumpFloor();
  }, [pumpFloor]);

  // Sunucu listesi değiştikçe söz/sıra gerçeğini yansıt. Jest sürerken ya da
  // RPC sırasındayken gelen ara anlık görüntüler kullanıcının niyetini ezmesin.
  useEffect(() => {
    if (syncingFloorRef.current || holdingRef.current) return;
    const serverHas = myOnFloor || myQueued;
    hasFloorRef.current = serverHas;
    desiredFloorRef.current = serverHas;
  }, [myOnFloor, myQueued]);

  // Dıştaki ana sayfa çubuğu aynı oturumda mikrofonu yönetebilsin diye
  // güncel bağlantı/söz durumunu ve eylemi yayınla; salon kapanınca temizle.
  useEffect(() => {
    publishRoomVoiceControl({
      conversationId,
      connected,
      busy,
      errorKey: micError,
      micAction: () => {
        void handleMicPress();
      },
      holdStart: handleHoldStart,
      holdEnd: handleHoldEnd,
      retryAction: null,
    });
  }, [
    busy,
    connected,
    conversationId,
    handleHoldEnd,
    handleHoldStart,
    handleMicPress,
    micError,
  ]);

  useEffect(
    () => () => {
      clearRoomVoiceControl(conversationId);
    },
    [conversationId]
  );

  const speakingUserIds = useMemo(
    () =>
      participants
        .filter((p) => !p.is_sample && (p.speaking || speakingIds.has(p.user_id)))
        .map((p) => p.user_id),
    [participants, speakingIds]
  );
  const recentOrdered = useRecentSpeakerOrder(participants, speakingUserIds);
  // Katılan kullanıcının kendi avatarı her zaman ilk sırada sabit kalır;
  // diğerleri en son konuşana göre sıralanır.
  const selfIndex = recentOrdered.findIndex((p) => p.is_me);
  const ordered =
    selfIndex > 0
      ? [recentOrdered[selfIndex], ...recentOrdered.filter((_, index) => index !== selfIndex)]
      : recentOrdered;
  const hasSample = participants.some((p) => p.is_sample);

  const handleOpenParticipant = useCallback(
    (participant: RoomVoiceParticipant) => {
      if (participant.is_sample || !participant.username) return;
      openUserPreview({
        id: participant.user_id,
        username: participant.username,
        firstName: participant.first_name,
        lastName: participant.last_name,
        avatarUrl: participant.avatar_url,
      });
    },
    [openUserPreview]
  );

  const handleParticipantLongPress = useCallback((participant: RoomVoiceParticipant) => {
    if (participant.is_sample || participant.is_me) return;
    replyTick();
    setAdminTarget(participant);
  }, []);

  const handleAdminDone = useCallback(
    (result: RoomVoiceAdminResult, target: RoomVoiceParticipant) => {
      applyRoomVoicePayload(conversationId, result.payload);
      setAdminTarget(null);
      const name = roomVoiceDisplayName(target);
      const toastKey =
        result.action === 'mute'
          ? 'roomVoice.adminToastMute'
          : result.action === 'unmute'
            ? 'roomVoice.adminToastUnmute'
            : result.action === 'kick'
              ? 'roomVoice.adminToastKick'
              : 'roomVoice.adminToastBan';
      setAdminNotice(t(toastKey, { name }));
      void refresh();
    },
    [conversationId, refresh, t]
  );

  // Yönetici: oda koltuk sayısını bir adım azaltır/artırır. Sunucu, sınır
  // dışında kalan oturanları dinleyiciye alır ve sıradakileri oturtur.
  const handleSeatCountChange = useCallback(
    async (delta: number) => {
      if (!canModerate || seatBusy) return;
      const next = Math.min(
        ROOM_VOICE_MAX_SEAT_COUNT,
        Math.max(ROOM_VOICE_MIN_SEAT_COUNT, seatCount + delta)
      );
      if (next === seatCount) return;
      setSeatBusy(true);
      try {
        const result = await setRoomVoiceSeatCount({
          conversationId,
          seatCount: next,
        });
        applyRoomVoicePayload(conversationId, result.payload);
        publishRoomVoiceSeatChange(conversationId, result.seat_count);
        setAdminNotice(
          result.unseated > 0
            ? t('roomVoice.adminToastSeatsUnseated', {
                count: result.seat_count,
                unseated: result.unseated,
              })
            : t('roomVoice.adminToastSeats', { count: result.seat_count })
        );
        void refresh();
      } catch (error) {
        setAdminNotice(
          error instanceof Error && error.message
            ? error.message
            : t('roomVoice.adminSeatError')
        );
      } finally {
        setSeatBusy(false);
      }
    },
    [canModerate, conversationId, refresh, seatBusy, seatCount, t]
  );

  // Yeni katılan (örnek olmayan, kendim olmayan) biri olduğunda kısa süreli
  // bildirim göster; ilk yüklemede odadakiler için bildirim üretilmez.
  useEffect(() => {
    if (loading) return;
    const currentIds = participants.map((p) => p.user_id);
    if (toastSeenRef.current === null) {
      toastSeenRef.current = new Set(currentIds);
      return;
    }
    const known = toastSeenRef.current;
    let newcomer: RoomVoiceParticipant | null = null;
    for (const participant of participants) {
      if (participant.is_me || participant.is_sample) continue;
      if (!known.has(participant.user_id)) newcomer = participant;
    }
    toastSeenRef.current = new Set(currentIds);
    if (newcomer) {
      setJoinToast(t('roomVoice.joinToast', { name: roomVoiceDisplayName(newcomer) }));
    }
  }, [loading, participants, t]);

  useEffect(() => {
    if (!joinToast) return undefined;
    const timer = setTimeout(() => setJoinToast(null), 2600);
    return () => clearTimeout(timer);
  }, [joinToast]);

  useEffect(() => {
    if (!adminNotice) return undefined;
    const timer = setTimeout(() => setAdminNotice(null), 2600);
    return () => clearTimeout(timer);
  }, [adminNotice]);

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // Koltuk yerleşimi ekrana ve odanın koltuk sayısına uyar: geniş yatay
  // ekranda 8 sütun, dar telefonlarda 2, normal telefon/tablette 4 sütun;
  // koltuk eni ekranla büyür, çok geniş tablette okunabilirlik için 148dp'de
  // sınırlanır.
  const preferredColumns =
    windowWidth >= 700 && windowWidth > windowHeight
      ? 8
      : windowWidth < 330
        ? 2
        : 4;
  const seatColumns = Math.max(1, Math.min(preferredColumns, seatCount));
  const seatGap = spacing.sm;
  const seatWidth = Math.min(
    148,
    Math.floor(
      (windowWidth - spacing.lg * 2 - seatGap * (seatColumns - 1)) / seatColumns
    )
  );

  const seatByIndex = useMemo(() => {
    const seats: (RoomVoiceParticipant | null)[] = new Array(seatCount).fill(null);
    for (const participant of participants) {
      if (participant.is_sample) continue;
      const seat = participant.seat_index;
      if (seat !== null && seat >= 0 && seat < seatCount) {
        seats[seat] = participant;
      }
    }
    return seats;
  }, [participants, seatCount]);
  const occupiedSeatCount = seatByIndex.reduce(
    (total, participant) => (participant ? total + 1 : total),
    0
  );
  const listenerParticipants = ordered.filter((participant) => {
    const seat = participant.seat_index;
    return seat === null || seat === undefined || seat < 0 || seat >= seatCount;
  });

  const micButtonActive = mySeated && !myMuted && !iAmAdminMuted;
  let hintColor: string = colors.textSecondary;
  let hintText = t('roomVoice.sitHint');
  if (holding) {
    hintColor = myOnFloor ? colors.success : colors.accent;
    hintText = myOnFloor ? t('roomVoice.releaseToStop') : t('roomVoice.connecting');
  } else if (mySeated) {
    if (myMuted) {
      hintColor = colors.textSecondary;
      hintText = t('roomVoice.seatedMicOffHint');
    } else {
      hintColor = colors.success;
      hintText = t('roomVoice.micOpenHint');
    }
  } else if (iAmAdminMuted) {
    hintColor = colors.warning;
    hintText = t('roomVoice.mutedByAdminHint');
  } else if (myQueued) {
    hintColor = colors.warning;
    hintText = t('roomVoice.queuedYou', { position: Math.max(1, myQueuePosition) });
  } else if (occupiedSeatCount >= seatCount) {
    hintColor = colors.warning;
    hintText = t('roomVoice.seatsFullHint');
  }

  let micButtonLabel = t('roomVoice.micOn');
  let micStatusLabel = t('roomVoice.takeFloor');
  let micStatusColor: string = colors.textSecondary;
  if (iAmAdminMuted) {
    micButtonLabel = t('roomVoice.mutedByAdminShort');
    micStatusLabel = micButtonLabel;
    micStatusColor = colors.danger;
  } else if (myQueued) {
    micButtonLabel = t('roomVoice.leaveQueue');
    micStatusLabel = t('roomVoice.inQueue');
    micStatusColor = colors.warning;
  } else if (mySeated) {
    micButtonLabel = myMuted ? t('roomVoice.micOn') : t('roomVoice.micOff');
    micStatusLabel = myMuted ? t('roomVoice.micClosedStatus') : t('roomVoice.micOpenHint');
    micStatusColor = myMuted ? colors.textSecondary : colors.success;
  } else if (occupiedSeatCount >= seatCount) {
    micButtonLabel = t('roomVoice.joinQueue');
    micStatusLabel = micButtonLabel;
    micStatusColor = colors.warning;
  }
  const micIconColor = micButtonActive
    ? colors.onPrimary
    : iAmAdminMuted
      ? colors.danger
      : myQueued
        ? colors.warning
        : colors.text;

  const canLongPressAny = canModerate && participants.some((p) => !p.is_me && !p.is_sample);
  const toastText = adminNotice ?? joinToast;

  // Görüşme içi sohbetin aynısı: mesajlar LiveKit veri kanalından taşınır,
  // kalıcı değildir; çağrı denetim kaydı (audit) sesli odada kapalıdır.
  const {
    messages: chatMessages,
    unread: chatUnread,
    peekId: chatPeekId,
    peerLanguage: chatPeerLanguage,
    translatingIds: chatTranslatingIds,
    send: sendChatText,
    retry: retryChatText,
    markRead: markChatRead,
  } = useCallChat({
    callId: conversationId,
    room,
    viewerId: localParticipant?.identity ?? null,
    language,
    open: chatOpen,
    audit: false,
  });

  const openChat = useCallback(() => {
    markChatRead();
    setChatOpen(true);
  }, [markChatRead]);

  const closeChat = useCallback(() => {
    markChatRead();
    setChatOpen(false);
  }, [markChatRead]);

  // Sohbet paneli şeffaf; üstündeki "boşluk" dokunuşu klavye açıkken önce
  // klavyeyi kapatır, klavye kapalıyken sohbeti kapatır.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardOpen(true)
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardOpen(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const handleChatBackdropPress = useCallback(() => {
    if (keyboardOpen) {
      Keyboard.dismiss();
      return;
    }
    closeChat();
  }, [keyboardOpen, closeChat]);

  const handleMinimize = useCallback(() => {
    if (chatOpen) closeChat();
    onMinimize();
  }, [chatOpen, closeChat, onMinimize]);

  const chatSenders = useMemo(() => {
    const map = new Map<string, { id: string; name: string; avatarUrl: string | null }>();
    for (const participant of participants) {
      map.set(participant.user_id, {
        id: participant.user_id,
        name: roomVoiceDisplayName(participant),
        avatarUrl: participant.avatar_url,
      });
    }
    return map;
  }, [participants]);

  const resolveChatSender = useCallback(
    (senderId: string) => chatSenders.get(senderId) ?? null,
    [chatSenders]
  );

  const toastNode = toastText ? (
    <View pointerEvents="none" style={[styles.toastWrap, { top: insets.top + 10 }]}>
      <View style={styles.toastPill}>
        <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }} numberOfLines={1}>
          {toastText}
        </AppText>
      </View>
    </View>
  ) : null;

  const musicOverlay = music.canControl ? (
    <RoomMusicSheet
      visible={musicSheetOpen}
      onClose={() => setMusicSheetOpen(false)}
      music={music}
      onLocalPlaybackStarted={enableMusicAudible}
    />
  ) : null;

  let content: ReactNode = null;

  if (mode === 'mini') {
    content = (
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <FloatingVoiceBubble
          title={title}
          participants={participants}
          speakingIds={speakingIds}
          motion={motion}
          onExpand={onExpand}
          onLeave={handleLeavePress}
        />
        {toastNode}
      </View>
    );
  } else if (mode !== 'compact') {
    content = (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
      <LoungeShell
        title={title}
        onBack={handleMinimize}
        backLabel={t('roomVoice.minimize')}
        onLeave={handleLeavePress}
        leaveLabel={t('roomVoice.leave')}
        statusText={statusText}
        statusColor={statusColor}
        statusPulse={connected}
      >
        <View style={{ flex: 1 }}>
        <RoomMusicBar
          music={music}
          onOpen={() => setMusicSheetOpen(true)}
          audible={musicAudible}
          onToggleAudible={toggleMusicAudible}
        />
        {musicPlaybackError && music.canControl ? (
          <AppText
            variant="small"
            color={colors.warning}
            style={{ textAlign: 'center', marginTop: spacing.xs, paddingHorizontal: spacing.md }}
          >
            {t('roomMusic.errorPlayback')}
          </AppText>
        ) : null}
        <View style={styles.topHintWrap}>
          <View style={styles.hintPill}>
            <AppText
              variant="small"
              color={hintColor}
              numberOfLines={1}
              style={{ flexShrink: 1, fontWeight: '600' }}
            >
              {hintText}
            </AppText>
          </View>
          {micError ? (
            <AppText variant="small" color={colors.warning} style={{ textAlign: 'center' }}>
              {t(micError)}
            </AppText>
          ) : null}
        </View>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.md,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.listenersSection}>
            <View style={styles.listenersTopRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('roomVoice.listenersTitle')} · ${listenerParticipants.length}`}
                accessibilityHint={t('roomVoice.viewersToggleHint')}
                accessibilityState={{ expanded: viewersOpen }}
                onPress={() => setViewersOpen((open) => !open)}
                style={({ pressed }) => [
                  styles.viewersToggle,
                  pressed ? { opacity: 0.82 } : null,
                ]}
              >
                <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
                <AppText variant="caption" color={colors.textSecondary} style={styles.sectionTitle}>
                  {t('roomVoice.listenersTitle')}
                </AppText>
                <View style={styles.viewersCountPill}>
                  <AppText variant="small" color={colors.text} style={styles.viewersCountText}>
                    {listenerParticipants.length}
                  </AppText>
                </View>
                <Ionicons
                  name={viewersOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.muted}
                />
              </Pressable>
            </View>
            {viewersOpen ? (
              listenerParticipants.length > 0 ? (
                <View style={styles.viewerList}>
                  {listenerParticipants.map((participant) => (
                    <ViewerRow
                      key={participant.user_id}
                      participant={participant}
                      speaking={speakingIds.has(participant.user_id) || participant.speaking}
                      motion={motion}
                      onOpenParticipant={handleOpenParticipant}
                      onLongPressParticipant={
                        canModerate ? handleParticipantLongPress : undefined
                      }
                    />
                  ))}
                </View>
              ) : (
                <AppText
                  variant="small"
                  color={colors.muted}
                  style={{ textAlign: 'center', marginTop: spacing.sm }}
                >
                  {t('roomVoice.viewersEmpty')}
                </AppText>
              )
            ) : null}
          </View>

          <View style={styles.sectionHead}>
            <AppText variant="caption" color={colors.textSecondary} style={styles.sectionTitle}>
              {t('roomVoice.seatsTitle')}
            </AppText>
            <View style={styles.seatHeadRight}>
              {canModerate ? (
                <View
                  style={styles.seatStepper}
                  accessibilityLabel={t('roomVoice.adminSeatCountLabel', { count: seatCount })}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomVoice.adminSeatDecrease')}
                    hitSlop={6}
                    disabled={seatBusy || seatCount <= ROOM_VOICE_MIN_SEAT_COUNT}
                    onPress={() => {
                      void handleSeatCountChange(-1);
                    }}
                    style={({ pressed }) => [
                      styles.seatStepperButton,
                      seatBusy || seatCount <= ROOM_VOICE_MIN_SEAT_COUNT
                        ? { opacity: 0.35 }
                        : null,
                      pressed ? { opacity: 0.7 } : null,
                    ]}
                  >
                    <Ionicons name="remove" size={16} color={colors.text} />
                  </Pressable>
                  <View style={styles.seatStepperValue}>
                    {seatBusy ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <AppText variant="small" color={colors.text} style={styles.seatStepperText}>
                        {seatCount}
                      </AppText>
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomVoice.adminSeatIncrease')}
                    hitSlop={6}
                    disabled={seatBusy || seatCount >= ROOM_VOICE_MAX_SEAT_COUNT}
                    onPress={() => {
                      void handleSeatCountChange(1);
                    }}
                    style={({ pressed }) => [
                      styles.seatStepperButton,
                      seatBusy || seatCount >= ROOM_VOICE_MAX_SEAT_COUNT
                        ? { opacity: 0.35 }
                        : null,
                      pressed ? { opacity: 0.7 } : null,
                    ]}
                  >
                    <Ionicons name="add" size={16} color={colors.text} />
                  </Pressable>
                </View>
              ) : null}
              <AppText variant="small" color={colors.muted}>
                {occupiedSeatCount}/{seatCount}
              </AppText>
            </View>
          </View>
          <View style={styles.seatGrid}>
            {seatByIndex.map((participant, index) => (
              <SeatCell
                key={`seat-${index}`}
                seatIndex={index}
                participant={participant}
                speaking={
                  participant
                    ? speakingIds.has(participant.user_id) || participant.speaking
                    : false
                }
                motion={motion}
                width={seatWidth}
                pending={pendingSeat === index}
                onPressSeat={handleSeatPress}
                onOpenParticipant={handleOpenParticipant}
                onLongPressParticipant={canModerate ? handleParticipantLongPress : undefined}
              />
            ))}
          </View>

          {participants.length === 0 ? (
            <AppText
              variant="body"
              color={colors.muted}
              style={{ textAlign: 'center', marginTop: spacing.xl }}
            >
              {t('roomVoice.emptyLounge')}
            </AppText>
          ) : null}

          {hasSample ? (
            <AppText
              variant="small"
              color={colors.muted}
              style={{ textAlign: 'center', marginTop: spacing.md }}
            >
              {t('roomVoice.sampleNote')}
            </AppText>
          ) : null}

          {canLongPressAny ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
                marginTop: spacing.md,
                paddingHorizontal: spacing.md,
              }}
            >
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.accent} />
              <AppText
                variant="small"
                color={colors.textSecondary}
                numberOfLines={2}
                style={{ flexShrink: 1, textAlign: 'center' }}
              >
                {t('roomVoice.adminLongPressHint')}
              </AppText>
            </View>
          ) : null}
        </ScrollView>

        {chatOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.chatToggle')}
            onPress={handleChatBackdropPress}
            style={styles.chatTapLayer}
          />
        ) : null}

        <CallChatOverlay
          peer={null}
          resolveSender={resolveChatSender}
          showSenderNames
          showSpeech={false}
          insideSafeArea
          visible={chatOpen}
          viewerId={localParticipant?.identity ?? null}
          messages={chatMessages}
          peekId={chatPeekId}
          peerLanguage={chatPeerLanguage}
          translatingIds={chatTranslatingIds}
          onSend={sendChatText}
          onRetry={retryChatText}
          canSend={connected}
          speechListening={false}
          speechBusy={false}
          speechLocked={false}
          speechPaying={false}
          speechTranscript=""
          onToggleSpeech={() => undefined}
        />

        {chatOpen ? null : (
          <View style={styles.bottomInputContainer}>
            <View style={styles.bottomRow}>
              <CallChatInputBar onPress={openChat} unread={chatUnread} />
              <View style={styles.bottomMicWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={micButtonLabel}
                  accessibilityState={{ selected: micButtonActive }}
                  hitSlop={8}
                  onPress={() => {
                    void handleMicPress();
                  }}
                  style={({ pressed }) => [
                    styles.bottomMic,
                    micButtonActive ? styles.bottomMicActive : null,
                    iAmAdminMuted ? styles.bottomMicMuted : null,
                    myQueued ? styles.bottomMicQueued : null,
                    pressed ? { opacity: 0.82, transform: [{ scale: 0.96 }] } : null,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={micIconColor} />
                  ) : (
                    <Ionicons
                      name={micButtonActive ? 'mic' : iAmAdminMuted ? 'mic-off' : 'mic-outline'}
                      size={28}
                      color={micIconColor}
                    />
                  )}
                </Pressable>
                <AppText
                  variant="small"
                  color={micStatusColor}
                  numberOfLines={2}
                  style={styles.bottomMicLabel}
                >
                  {micStatusLabel}
                </AppText>
              </View>
            </View>
          </View>
        )}
        </View>
      </LoungeShell>
      {toastNode}
      <RoomVoiceAdminSheet
        visible={Boolean(adminTarget)}
        conversationId={conversationId}
        target={adminTarget}
        onClose={() => setAdminTarget(null)}
        onDone={handleAdminDone}
      />
      </View>
    );
  }

  return (
    <View
      pointerEvents={mode === 'full' ? 'auto' : 'box-none'}
      style={mode === 'full' ? { flex: 1 } : StyleSheet.absoluteFill}
    >
      <VoiceActivityProbe
        track={localMicTrack}
        enabled={connected && mySeated && !iAmAdminMuted && !myMuted}
        onChange={setLocalVoiceActive}
      />
      {content}
      {musicOverlay}
    </View>
  );
}

const VOICE_START_LEVEL = 0.015;
const VOICE_RELEASE_LEVEL = 0.008;
const VOICE_RELEASE_MS = 420;

/**
 * Yerel mikrofon ses seviyesini yerel WebRTC katmanından (~40 ms) okuyup
 * konuşma bayrağına çevirir. LiveKit'in sunucu turlu `activeSpeakers`
 * güncellemesini beklemediğinden animasyon konuşmayla birlikte başlar.
 * Yalnızca bu küçük bileşen ham ses seviyesiyle yeniden çizilir; eşik
 * değişmedikçe üst ekran etkilenmez.
 */
function VoiceActivityProbe({
  track,
  enabled,
  onChange,
}: {
  track: LocalAudioTrack | RemoteAudioTrack | undefined;
  enabled: boolean;
  onChange: (speaking: boolean) => void;
}) {
  const volume = useTrackVolume(enabled ? track : undefined);
  const latestVolumeRef = useRef(0);
  const activeRef = useRef(false);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const setSpeaking = useCallback((next: boolean) => {
    if (activeRef.current === next) return;
    activeRef.current = next;
    onChangeRef.current(next);
  }, []);

  const clearReleaseTimer = useCallback(() => {
    if (!releaseTimerRef.current) return;
    clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = null;
  }, []);

  useEffect(() => {
    latestVolumeRef.current = volume;
    if (!enabled) {
      clearReleaseTimer();
      setSpeaking(false);
      return;
    }
    if (volume >= VOICE_START_LEVEL) {
      clearReleaseTimer();
      setSpeaking(true);
    } else if (
      activeRef.current &&
      volume <= VOICE_RELEASE_LEVEL &&
      !releaseTimerRef.current
    ) {
      releaseTimerRef.current = setTimeout(() => {
        releaseTimerRef.current = null;
        if (latestVolumeRef.current < VOICE_START_LEVEL) setSpeaking(false);
      }, VOICE_RELEASE_MS);
    }
  }, [clearReleaseTimer, enabled, setSpeaking, volume]);

  useEffect(
    () => () => {
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
    },
    []
  );

  return null;
}

function FloatingVoiceBubble({
  title,
  participants,
  speakingIds,
  motion,
  onExpand,
  onLeave,
}: {
  title?: string | null;
  participants: RoomVoiceParticipant[];
  speakingIds: Set<string>;
  motion: boolean;
  onExpand: () => void;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const size = 64;
  const closeSize = 72;
  const baseRight = spacing.md;
  const baseBottom = insets.bottom + 76;
  const closeCenterX = width / 2;
  const closeCenterY = height - insets.bottom - 112;

  const [position] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [dragging, setDragging] = useState(false);
  const [overClose, setOverClose] = useState(false);
  const offsetRef = useRef({ x: 0, y: 0 });
  const dragStartRef = useRef({ x: 0, y: 0 });
  const overCloseRef = useRef(false);
  const onLeaveRef = useRef(onLeave);
  const geometryRef = useRef({ baseLeft: 0, baseTop: 0, closeCenterX: 0, closeCenterY: 0 });

  const clampOffset = useCallback(
    (x: number, y: number) => {
      const baseLeft = width - baseRight - size;
      const baseTop = height - baseBottom - size;
      const minX = spacing.md - baseLeft;
      const maxX = 0;
      const minY = insets.top + spacing.md - baseTop;
      const maxY = baseBottom - (insets.bottom + spacing.md);
      return {
        x: Math.min(maxX, Math.max(Math.min(minX, maxX), x)),
        y: Math.min(maxY, Math.max(Math.min(minY, maxY), y)),
      };
    },
    [baseBottom, baseRight, height, insets.bottom, insets.top, size, width]
  );

  const clampRef = useRef(clampOffset);

  useEffect(() => {
    clampRef.current = clampOffset;
    const next = clampOffset(offsetRef.current.x, offsetRef.current.y);
    offsetRef.current = next;
    position.setValue(next);
  }, [position, clampOffset]);

  useEffect(() => {
    onLeaveRef.current = onLeave;
  }, [onLeave]);

  useEffect(() => {
    geometryRef.current = {
      baseLeft: width - baseRight - size,
      baseTop: height - baseBottom - size,
      closeCenterX: width / 2,
      closeCenterY: height - insets.bottom - 112,
    };
  }, [baseBottom, baseRight, height, insets.bottom, size, width]);

  const panResponder = useMemo(
    () =>
      // Ref'ler yalnızca dokunma işleyicileri çalışırken okunur; render sırasında değil.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5,
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5,
        onPanResponderGrant: () => {
          dragStartRef.current = offsetRef.current;
          overCloseRef.current = false;
          setDragging(true);
          setOverClose(false);
        },
        onPanResponderMove: (_event, gesture) => {
          const next = clampRef.current(
            dragStartRef.current.x + gesture.dx,
            dragStartRef.current.y + gesture.dy
          );
          offsetRef.current = next;
          position.setValue(next);
          const geo = geometryRef.current;
          const bubbleX = geo.baseLeft + next.x + size / 2;
          const bubbleY = geo.baseTop + next.y + size / 2;
          const dx = bubbleX - geo.closeCenterX;
          const dy = bubbleY - geo.closeCenterY;
          const threshold = size / 2 + closeSize / 2 - 8;
          const hit = dx * dx + dy * dy <= threshold * threshold;
          if (hit !== overCloseRef.current) {
            overCloseRef.current = hit;
            setOverClose(hit);
          }
        },
        onPanResponderRelease: () => {
          const shouldClose = overCloseRef.current;
          overCloseRef.current = false;
          setOverClose(false);
          setDragging(false);
          if (shouldClose) {
            onLeaveRef.current();
            return;
          }
          position.setValue(offsetRef.current);
        },
        onPanResponderTerminate: () => {
          overCloseRef.current = false;
          setOverClose(false);
          setDragging(false);
          position.setValue(offsetRef.current);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [closeSize, position, size]
  );

  const activeSpeaker =
    participants.find((p) => !p.is_sample && (speakingIds.has(p.user_id) || p.speaking)) ??
    participants.find((p) => !p.is_sample) ??
    participants[0] ??
    null;
  const count = participants.length;
  const active = speakingIds.size > 0;
  const closeLeft = closeCenterX - closeSize / 2;
  const closeTop = closeCenterY - closeSize / 2;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {dragging ? (
        <>
          <View
            pointerEvents="none"
            style={[styles.bubbleCloseLabelWrap, { top: closeTop - 34 }]}
          >
            <View style={styles.bubbleCloseLabelPill}>
              <AppText variant="small" color={colors.text} style={styles.bubbleCloseLabelText}>
                {t('roomVoice.dropToClose')}
              </AppText>
            </View>
          </View>
          <View
            pointerEvents="none"
            style={[
              styles.bubbleCloseZone,
              {
                left: closeLeft,
                top: closeTop,
                width: closeSize,
                height: closeSize,
                borderRadius: closeSize / 2,
              },
              overClose ? styles.bubbleCloseZoneActive : null,
            ]}
          >
            <Ionicons name="close" size={34} color={colors.onPrimary} />
          </View>
        </>
      ) : null}
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.bubbleWrap,
          { right: baseRight, bottom: baseBottom, width: size, height: size },
          { transform: position.getTranslateTransform() },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomVoice.expandCard')}
          onPress={onExpand}
          style={({ pressed }) => [styles.bubbleButton, pressed ? { opacity: 0.88 } : null]}
        >
          {activeSpeaker ? (
            <RoomVoiceAvatar
              participant={activeSpeaker}
              size={50}
              speaking={active}
              motion={motion}
              gapColor={colors.surface}
              showMuteBadge={false}
              showSampleBadge={false}
              showQueueBadge={false}
              showSpeakingBadge={false}
              plain
            />
          ) : (
            <Ionicons name="mic" size={26} color={colors.text} />
          )}
          {count > 1 ? (
            <View style={styles.bubbleCount}>
              <AppText variant="small" color={colors.text} style={{ fontWeight: '700', fontSize: 10 }}>
                {count}
              </AppText>
            </View>
          ) : null}
          {active ? <View style={styles.bubbleLiveDot} pointerEvents="none" /> : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const SeatCell = memo(function SeatCell({
  seatIndex,
  participant,
  speaking,
  motion,
  width,
  pending,
  onPressSeat,
  onOpenParticipant,
  onLongPressParticipant,
}: {
  seatIndex: number;
  participant: RoomVoiceParticipant | null;
  speaking: boolean;
  motion: boolean;
  width: number;
  pending: boolean;
  onPressSeat: (seatIndex: number) => void;
  onOpenParticipant?: (participant: RoomVoiceParticipant) => void;
  onLongPressParticipant?: (participant: RoomVoiceParticipant) => void;
}) {
  const { t } = useI18n();
  const longPressedRef = useRef(false);
  const handlePressIn = useCallback(() => {
    longPressedRef.current = false;
  }, []);
  const seatLabel = t('roomVoice.seatNumber', { number: seatIndex + 1 });
  // Kartın iç boşluğu ve kenarlığı çıkarılınca karakter taşmadan sığar.
  const figureWidth = Math.max(52, width - 12);

  if (!participant) {
    return (
      <View style={{ width }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomVoice.emptySeatLabel', { number: seatIndex + 1 })}
          onPress={() => onPressSeat(seatIndex)}
          style={({ pressed }) => [
            styles.seatCard,
            styles.seatCardEmpty,
            pressed ? { opacity: 0.82, transform: [{ scale: 0.98 }] } : null,
            pending ? { opacity: 0.55 } : null,
          ]}
        >
          <RoomVoiceSeatChair participant={null} width={figureWidth} motion={motion} />
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={styles.seatName}>
            {t('roomVoice.emptySeat')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.seatStatus}>
            {seatLabel}
          </AppText>
        </Pressable>
      </View>
    );
  }

  const isMe = participant.is_me;
  const name = roomVoiceDisplayName(participant);
  // Susturulmuşken eski konuşma bayrağı kalmışsa ışık/dalga gösterme.
  const actuallySpeaking = speaking && !participant.muted && !participant.muted_by_admin;
  let statusLabel: string;
  let statusColor: string = colors.textSecondary;
  if (participant.muted_by_admin) {
    statusLabel = t('roomVoice.mutedByAdminShort');
    statusColor = colors.warning;
  } else if (actuallySpeaking) {
    statusLabel = t('roomVoice.speakingNow');
    statusColor = colors.success;
  } else if (participant.muted) {
    statusLabel = t('roomVoice.seatMicOff');
    statusColor = colors.muted;
  } else {
    statusLabel = t('roomVoice.micOpenHint');
    statusColor = colors.success;
  }

  const handlePress = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    // Koltuktaki kişiye (kendisi dahil) dokununca profil önizleme kartı açılır.
    if (onOpenParticipant) {
      onOpenParticipant(participant);
      return;
    }
    if (isMe) onPressSeat(seatIndex);
  };
  const handleLongPress = () => {
    if (!onLongPressParticipant || isMe) return;
    longPressedRef.current = true;
    onLongPressParticipant(participant);
  };

  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${seatLabel} · ${name} · ${statusLabel}`}
        onPressIn={handlePressIn}
        onPress={handlePress}
        onLongPress={!isMe && onLongPressParticipant ? handleLongPress : undefined}
        delayLongPress={380}
        style={({ pressed }) => [
          styles.seatCard,
          isMe ? styles.seatCardMine : null,
          actuallySpeaking ? styles.seatCardSpeaking : null,
          pressed ? { opacity: 0.88, transform: [{ scale: 0.98 }] } : null,
          pending ? { opacity: 0.55 } : null,
        ]}
      >
        <RoomVoiceSeatChair
          participant={participant}
          width={figureWidth}
          speaking={actuallySpeaking}
          motion={motion}
        />
        <View style={styles.seatNameRow}>
          <Avatar
            uri={participant.avatar_url}
            name={name}
            size={18}
            userId={participant.user_id}
            storyRing={false}
          />
          <AppText
            variant="caption"
            color={actuallySpeaking ? colors.lobbyLive : colors.text}
            numberOfLines={1}
            style={styles.seatName}
          >
            {isMe ? `${name} (${t('roomVoice.you')})` : name}
          </AppText>
        </View>
        <AppText variant="small" color={statusColor} numberOfLines={1} style={styles.seatStatus}>
          {statusLabel}
        </AppText>
      </Pressable>
      {/* Kendi koltuğumda kartın tamamı profili açar; kalkmak için ayrı düğme. */}
      {isMe ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomVoice.leaveSeat')}
          onPress={() => onPressSeat(seatIndex)}
          disabled={pending}
          hitSlop={8}
          style={({ pressed }) => [
            styles.seatStandUp,
            pressed ? { opacity: 0.72, transform: [{ scale: 0.94 }] } : null,
            pending ? { opacity: 0.45 } : null,
          ]}
        >
          <Ionicons name="arrow-up" size={13} color={colors.lobbyText} />
        </Pressable>
      ) : null}
    </View>
  );
});

const ViewerRow = memo(function ViewerRow({
  participant,
  speaking,
  motion,
  onOpenParticipant,
  onLongPressParticipant,
}: {
  participant: RoomVoiceParticipant;
  speaking: boolean;
  motion: boolean;
  onOpenParticipant?: (participant: RoomVoiceParticipant) => void;
  onLongPressParticipant?: (participant: RoomVoiceParticipant) => void;
}) {
  const { t } = useI18n();
  const longPressedRef = useRef(false);
  const handlePressIn = useCallback(() => {
    longPressedRef.current = false;
  }, []);
  const handlePress = useCallback(() => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onOpenParticipant?.(participant);
  }, [onOpenParticipant, participant]);
  const handleLongPress = useCallback(() => {
    if (!onLongPressParticipant) return;
    longPressedRef.current = true;
    onLongPressParticipant(participant);
  }, [onLongPressParticipant, participant]);
  const name = roomVoiceDisplayName(participant);
  const actuallySpeaking = speaking && !participant.muted && !participant.muted_by_admin;
  let statusLabel = t('roomVoice.viewingNow');
  let statusColor: string = colors.muted;
  if (actuallySpeaking) {
    statusLabel = t('roomVoice.speakingNow');
    statusColor = colors.success;
  } else if (participant.muted_by_admin) {
    statusLabel = t('roomVoice.mutedByAdminShort');
    statusColor = colors.warning;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} · ${statusLabel}`}
      onPressIn={handlePressIn}
      onPress={handlePress}
      onLongPress={onLongPressParticipant ? handleLongPress : undefined}
      delayLongPress={380}
      style={({ pressed }) => [styles.viewerRow, pressed ? { opacity: 0.82 } : null]}
    >
      <RoomVoiceAvatar
        participant={participant}
        size={40}
        speaking={actuallySpeaking}
        motion={motion}
        gapColor={colors.surface}
        showMuteBadge={participant.muted_by_admin}
        showSampleBadge={false}
        showQueueBadge={false}
        showSpeakingBadge={false}
        plain
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" color={colors.text} numberOfLines={1} style={styles.viewerName}>
          {participant.is_me ? `${name} (${t('roomVoice.you')})` : name}
        </AppText>
        <AppText variant="small" color={statusColor} numberOfLines={1}>
          {statusLabel}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
    </Pressable>
  );
});

function GradientPill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <LinearGradient
        colors={[colors.accent, colors.lobbyGlowWarm]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingHorizontal: spacing.lg,
          paddingVertical: 10,
          borderRadius: 999,
        }}
      >
        <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
          {label}
        </AppText>
      </LinearGradient>
    </Pressable>
  );
}

function GhostPill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.8 : 1,
        paddingHorizontal: spacing.lg,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      })}
    >
      <AppText variant="caption" color={colors.text} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    toastWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 20,
      elevation: 20,
    },
    toastPill: {
      maxWidth: '86%',
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000000',
      shadowOpacity: 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    listenersSection: {
      marginBottom: spacing.md,
    },
    listenersTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingHorizontal: spacing.xs,
      marginBottom: spacing.xs,
    },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    sectionTitle: {
      fontWeight: '700',
      letterSpacing: 0.4,
    },
    seatGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    seatCard: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 3,
      paddingTop: spacing.xs,
      paddingBottom: spacing.sm,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    seatCardEmpty: {
      backgroundColor: colors.surfaceStrong,
      borderColor: colors.border,
    },
    seatCardMine: {
      borderColor: colors.accent,
      borderWidth: 2,
    },
    seatCardSpeaking: {
      borderColor: colors.lobbyLive,
      borderWidth: 2,
      backgroundColor: colors.successSoft,
      shadowColor: colors.lobbyLive,
      shadowOpacity: 0.45,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
    seatEmptyIcon: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: 'dashed',
    },
    seatAvatarWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    seatMicBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1.5,
      borderColor: colors.background,
    },
    seatNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      maxWidth: '100%',
    },
    seatName: {
      fontWeight: '700',
      textAlign: 'center',
      maxWidth: '100%',
      flexShrink: 1,
    },
    seatStandUp: {
      position: 'absolute',
      top: 4,
      left: 4,
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.lobbyBackgroundAlt,
      borderWidth: 1,
      borderColor: colors.lobbyCardBorder,
      zIndex: 3,
      elevation: 3,
    },
    seatStatus: {
      textAlign: 'center',
      fontSize: 10,
      fontWeight: '600',
      maxWidth: '100%',
    },
    viewersToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    viewersCountPill: {
      minWidth: 22,
      height: 20,
      paddingHorizontal: 6,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    viewersCountText: {
      fontWeight: '700',
      fontSize: 11,
      lineHeight: 14,
    },
    viewerList: {
      gap: spacing.xs,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.xs,
    },
    viewerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    viewerName: {
      fontWeight: '700',
    },
    chatTapLayer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      elevation: 10,
    },
    seatHeadRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    seatStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      padding: 2,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    seatStepperButton: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    seatStepperValue: {
      minWidth: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    seatStepperText: {
      fontWeight: '700',
    },
    topHintWrap: {
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xs,
    },
    bottomInputContainer: {
      zIndex: 15,
      elevation: 15,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    bottomMicWrap: {
      width: 84,
      alignItems: 'center',
      gap: 3,
    },
    bottomMic: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1.5,
      borderColor: colors.border,
      shadowColor: '#000000',
      shadowOpacity: 0.14,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 5,
    },
    bottomMicActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
      shadowColor: colors.accent,
      shadowOpacity: 0.4,
    },
    bottomMicMuted: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
    },
    bottomMicQueued: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warning,
    },
    bottomMicLabel: {
      textAlign: 'center',
      fontWeight: '700',
      fontSize: 11,
      lineHeight: 14,
      maxWidth: '100%',
    },
    hintPill: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dock: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-around',
      borderRadius: 30,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      shadowColor: '#000000',
      shadowOpacity: 0.06,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    },
    dockAction: {
      flex: 1,
      alignItems: 'center',
      gap: 5,
    },
    dockLabel: {
      maxWidth: 96,
      textAlign: 'center',
      fontSize: 11,
    },
    dockGradient: {
      flex: 1,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dockCircle: {
      flex: 1,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dockCircleNeutral: {
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleWrap: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 30,
      elevation: 30,
    },
    bubbleButton: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      shadowColor: '#000000',
      shadowOpacity: 0.18,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    bubbleCount: {
      position: 'absolute',
      top: -2,
      right: -2,
      minWidth: 20,
      height: 20,
      paddingHorizontal: 5,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleLiveDot: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: colors.lobbyLive,
      borderWidth: 2.5,
      borderColor: colors.surface,
    },
    bubbleCloseZone: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.danger,
      shadowColor: '#000000',
      shadowOpacity: 0.22,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 14,
      zIndex: 40,
    },
    bubbleCloseZoneActive: {
      transform: [{ scale: 1.14 }],
    },
    bubbleCloseLabelWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 40,
    },
    bubbleCloseLabelPill: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleCloseLabelText: {
      fontWeight: '700',
    },
  })
);
