import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import { usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { allowScreenCaptureAsync, isAvailableAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import {
  ConnectionQuality,
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RoomOptions,
  type TrackPublication,
} from 'livekit-client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { setLiveCallOnIOS } from '@/features/security/captureGate';
import { setActiveCallCaptureContext } from '@/features/security/captureContext';
import { useCall } from '@/features/calls/CallContext';
import { CALL_VOICE_UNLOCK_COINS, callErrorMessage, unlockCallVoice, type CallBilling } from '@/features/calls/api';
import { formatDuration } from '@/features/calls/utils';
import { useCallPreferences } from '@/features/calls/preferences';
import type { CallRecord } from '@/features/calls/types';
import { fetchCoinWallet } from '@/features/coins/api';
import type { CoinWallet } from '@/features/coins/types';
import { getCoinWalletSnapshot, publishCoinWallet } from '@/features/coins/walletStore';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import { useCallBilling } from '@/features/calls/useCallBilling';
import { fetchLivekitToken, type LiveKitToken } from '@/features/livekit/api';
import { GiftOverlay } from '@/features/gifts/GiftOverlay';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { useCallGifts } from '@/features/gifts/useCallGifts';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { blockUser } from '@/features/safety/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { CallCoinShop } from './CallCoinShop';
import { CallChatOverlay } from './CallChatOverlay';
import { useCallChat } from './useCallChat';
import { useCallSpeechToText } from './useCallSpeechToText';
import { SelfPreview } from './SelfPreview';
import { isAuditObserver } from './auditObserver';

const DARK_BACKGROUND = '#0B0D10';
const MINI_MIN_WIDTH = 132;
const MINI_ASPECT = 3 / 4;

// SelfPreview, üst kontrol şeridinin altına inmek için bu kadar yer ayırır.
// Şeridin sağındaki en yüksek unsur 44px kontrol düğmeleri (+ denetim rozeti);
// 100, PiP penceresini butonlara değdirmeden mümkün olduğunca yukarı taşır.
const HEADER_RESERVED = 100;
// Bakiye sayacı video yüzeyinde sabit kırmızı kalır (tema renkleri açık
// temada video üzerinde okunmuyor).
const BALANCE_ALERT_RED = '#F87171';
// Kalan ödenebilir süre bu saniyenin altına inince coin paketi kendiliğinden açılır.
const COIN_SHOP_AUTO_OPEN_SECONDS = 30;
const TOP_SCRIM_COLORS = ['rgba(11,13,16,0.78)', 'rgba(11,13,16,0)'] as const;
const BOTTOM_SCRIM_COLORS = ['rgba(11,13,16,0)', 'rgba(11,13,16,0.8)'] as const;

// Karşı taraf odadan düştüğünde tanınan toleranslar (ms).
// PEER_ABSENT_MS: LiveKit katılımcısı hiç görünmüyorsa bekleme süresi.
// PEER_LOST_CLOSE_MS: kopma kesinleştikten sonra kartın kapanmasına kalan süre.
// Mobil ağ geçişleri ve kısa tünellerde yeniden bağlanma birkaç saniye
// sürebilir; çağrıyı erken kapatmamak için kopma toleransı geniş tutulur.
// Kullanıcı karşı taraftan açıkça ayrılırsa sunucu durumu zaten anında kapatır.
const PEER_ABSENT_MS = 12_000;
const PEER_LOST_CLOSE_MS = 25_000;
const TOKEN_MAX_RETRIES = 2;

const roomOptions: RoomOptions = {
  // React Native'de tek-PeerConnection modu uzak kamerayı bağlamıyor
  // (livekit/client-sdk-js #1977, #2194): ses gelirken video siyah kalıyor.
  // RN için belgelenen geçici çözüm ayrı PeerConnection kullanmaktır.
  singlePeerConnection: false,
  adaptiveStream: true,
  // 1:1 odalarda (2 kişi) simulcast/dynacast yalnızca katman geçişi riski üretir:
  // iOS'ta katman askıya alınması/değişimi uzak videoyu siyah bırakabilir.
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution, facingMode: 'user' },
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  publishDefaults: {
    dtx: true,
    red: true,
    simulcast: false,
  },
  reconnectPolicy: {
    nextRetryDelayInMs: (context) => Math.min(500 * 2 ** context.retryCount, 5000),
  },
};

interface CallStageContextValue {
  liveReady: boolean;
  tokenError: TranslationKey | null;
  retryToken: () => void;
  fatalError: TranslationKey | null;
}

const CallStageContext = createContext<CallStageContextValue | null>(null);

type TokenState =
  | { callId: string; attempt: number; token: LiveKitToken; error?: undefined }
  | { callId: string; attempt: number; token?: undefined; error: TranslationKey };

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function touchDistance(touches: readonly { pageX: number; pageY: number }[]): number {
  if (touches.length < 2) return 0;
  return Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
}

function useLiveDuration(startedAt: string | null, active: boolean, locale: string): string {
  const build = useCallback(() => {
    if (!startedAt) return '00:00';
    const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
    return formatDuration(Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0, locale);
  }, [locale, startedAt]);
  const [label, setLabel] = useState(build);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setLabel(build()), 1000);
    return () => clearInterval(timer);
  }, [active, build]);

  return label;
}

export function CallStageProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { prefs } = useCallPreferences();
  const {
    call,
    peer,
    phase,
    hangUp,
    markConnected,
    markDisconnected,
  } = useCall();

  const [tokenState, setTokenState] = useState<TokenState | null>(null);
  const [attempts, setAttempts] = useState<{ callId: string | null; value: number }>({
    callId: null,
    value: 0,
  });
  const [audioState, setAudioState] = useState<{ callId: string | null; token: LiveKitToken | null }>({
    callId: null,
    token: null,
  });
  const [localFailure, setLocalFailure] = useState<{ callId: string | null; error: TranslationKey | null }>({
    callId: null,
    error: null,
  });
  const [hidden, setHidden] = useState<{ callId: string | null; value: boolean }>({
    callId: null,
    value: false,
  });

  const callId = call?.id ?? null;
  const attempt = attempts.callId === callId ? attempts.value : 0;
  const token =
    tokenState && tokenState.callId === callId && tokenState.attempt === attempt
      ? tokenState.token ?? null
      : null;
  const tokenError =
    tokenState && tokenState.callId === callId && tokenState.attempt === attempt
      ? tokenState.error ?? null
      : null;

  useEffect(() => {
    if (!callId || call?.status !== 'accepted') return;
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const loadToken = async (retry: number): Promise<void> => {
      try {
        const next = await fetchLivekitToken(callId);
        if (active) setTokenState({ callId, attempt, token: next });
      } catch {
        if (!active) return;
        if (retry < TOKEN_MAX_RETRIES) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (active) void loadToken(retry + 1);
          }, retry === 0 ? 1_000 : 2_000);
          return;
        }
        setTokenState({ callId, attempt, error: 'calls.error.token' });
      }
    };
    void loadToken(0);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [attempt, call?.status, callId]);

  useEffect(() => {
    if (!token || !callId) return;
    let active = true;
    AudioSession.startAudioSession()
      .catch(() => {
        // Ses oturumu açılamazsa LiveKit varsayılanlarıyla devam edilir.
      })
      .finally(() => {
        if (active) setAudioState({ callId, token });
      });
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, [callId, token]);

  const retryToken = useCallback(() => {
    if (!callId) return;
    setAttempts((current) => ({
      callId,
      value: (current.callId === callId ? current.value : 0) + 1,
    }));
  }, [callId]);

  const failure =
    localFailure.callId === callId ? localFailure.error : null;

  const handleFatal = useCallback(
    (key: TranslationKey) => {
      if (!callId) return;
      setLocalFailure((current) =>
        current.callId === callId && current.error ? current : { callId, error: key }
      );
      void hangUp('connection_lost');
    },
    [callId, hangUp]
  );

  const [balanceGrace, setBalanceGrace] = useState<{ callId: string | null; active: boolean }>({
    callId: null,
    active: false,
  });

  const handleBalanceExhausted = useCallback(() => {
    if (!callId) return;
    setBalanceGrace((current) =>
      current.callId === callId && current.active ? current : { callId, active: true }
    );
  }, [callId]);

  const billing = useCallBilling({
    callId,
    enabled:
      call?.status === 'accepted' && (phase === 'connected' || phase === 'reconnecting'),
    isCaller: call?.callerId === user?.id,
    onFatal: handleFatal,
    onExhausted: handleBalanceExhausted,
  });

  const audioReady = audioState.callId === callId && audioState.token === token;
  const liveReady = call?.status === 'accepted' && !!token && audioReady;
  const onCallRoute = !!call && pathname === `/call/${call.id}`;
  const hiddenNow = hidden.callId === callId && hidden.value;

  // Cüzdan bakiyesi: çağrı boyunca periyodik ve satın alma sonrası güncellenir.
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const refreshWallet = useCallback(() => {
    void fetchCoinWallet()
      .then((next) => {
        publishCoinWallet(next);
        setWallet(next);
      })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!liveReady) return;
    refreshWallet();
    const timer = setInterval(refreshWallet, 15_000);
    // iOS/web satın alma akışından dönüşte bakiye hemen yansısın: uygulama ön
    // plana gelince cüzdan tazelenir, hediyeler beklemeden aktifleşir.
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') refreshWallet();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [liveReady, refreshWallet]);
  useEffect(() => {
    if (billing?.isCaller && billing.balanceTotal != null) {
      setTimeout(() => {
        setWallet((current) => {
          if (current && current.totalCoins === billing.balanceTotal) return current;
          return current ? { ...current, totalCoins: billing.balanceTotal! } : null;
        });
      }, 0);
    }
  }, [billing?.balanceTotal, billing?.isCaller]);

  const [purchaseVersion, setPurchaseVersion] = useState(0);
  const play = useCoinBilling({
    onCredited: () => {
      // Sunucu yanıtı bakiyeye anında yazıldı; görüşme içi tutar beklemeden görünür.
      const credited = getCoinWalletSnapshot(user?.id);
      if (credited) setWallet(credited);
      setPurchaseVersion((v) => v + 1);
      refreshWallet();
    },
  });

  const balanceGraceActive = balanceGrace.callId === callId && balanceGrace.active;
  const clearBalanceGrace = useCallback(() => {
    setBalanceGrace((current) =>
      current.callId === callId && !current.active ? current : { callId, active: false }
    );
  }, [callId]);

  // Bakiye toparlanırsa (yeni satın alma) geri sayım kapanır. Peşin dakika
  // modelinde kalan süre, sıradaki dakika ödenemeyecekken de 60 saniyeye kadar
  // dolu görünür; bu yüzden iptal yalnızca ödeme yeniden mümkün olduğunda.
  useEffect(() => {
    if (
      billing?.remainingSeconds != null &&
      billing.remainingSeconds > 15 &&
      billing.nextMinutePayable
    ) {
      setTimeout(() => clearBalanceGrace(), 0);
    }
  }, [billing?.nextMinutePayable, billing?.remainingSeconds, clearBalanceGrace]);
  useEffect(() => {
    if (purchaseVersion > 0) setTimeout(() => clearBalanceGrace(), 0);
  }, [purchaseVersion, clearBalanceGrace]);

  // Bakiye sıradaki dakikayı karşılamıyor: geri sayım, ödemesi yapılmış
  // dakikanın bitişine kurulur ve süre dolunca görüşme 'insufficient_balance'
  // ile kapanır (coin mağazası açık kalır, borç yazılmaz). Bakiye anlık
  // görüntüsü okunamazsa 8 saniyelik yedek süre devreye girer.
  useEffect(() => {
    if (!balanceGraceActive || !callId) return;
    const paidUntil = billing?.remainingSeconds ?? null;
    const delay =
      paidUntil === null ? 8_000 : Math.min(Math.max(paidUntil, 0) * 1_000 + 4_000, 90_000);
    const timer = setTimeout(() => {
      setLocalFailure((current) =>
        current.callId === callId && current.error
          ? current
          : { callId, error: 'calls.result.insufficientBalance' }
      );
      void hangUp('insufficient_balance');
    }, delay);
    return () => clearTimeout(timer);
  }, [balanceGraceActive, billing?.remainingSeconds, callId, hangUp]);

  // iOS: SecureWindowCanvas çağrı sırasında video yüzeylerini kararttığı için canlı
  // görüşme boyunca TÜM ekran koruma kilitleri askıya alınır (bkz. captureGate).
  // Mini pencere modunda kullanıcı mesajlar/sohbet sekmelerindeyken o ekranların
  // kendi kilitleri de bu kapıyla devre dışı kalır; görüşme bitince kilitler döner.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    setLiveCallOnIOS(liveReady);
    return () => setLiveCallOnIOS(false);
  }, [liveReady]);

  // Ekran görüntüsü denemesi kaydı için aktif canlı görüşmenin hedefini yayınlar.
  useEffect(() => {
    if (!liveReady || !callId) {
      setActiveCallCaptureContext(null);
      return;
    }
    const fallbackTarget = call?.callerId === user?.id ? call?.calleeId : call?.callerId;
    setActiveCallCaptureContext({
      callId,
      targetUserId: peer?.id ?? fallbackTarget ?? null,
      targetUsername: peer?.username ?? null,
    });
    return () => setActiveCallCaptureContext(null);
  }, [
    call?.calleeId,
    call?.callerId,
    callId,
    liveReady,
    peer?.id,
    peer?.username,
    user?.id,
  ]);

  // Mini window can expose video outside the call route; keep capture blocked while the call is live.
  useEffect(() => {
    if (!liveReady) return;
    // iOS'ta ekran-karartma koruması SecureWindowCanvas ile çalışır: pencere layer'ı
    // güvenli canvas'a taşınır ve native video render'ı bozulur (görüşme kararır).
    // iOS'ta koruma, canlı görüşme boyunca captureGate üzerinden askıdadır.
    if (Platform.OS === 'ios') return;
    let active = true;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const lock = async () => {
      attempts += 1;
      try {
        if (!(await isAvailableAsync()) || !active) return;
        await preventScreenCaptureAsync('call:active');
      } catch {
        if (active && attempts < 4) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (active) void lock();
          }, 300);
        }
      }
    };
    void lock();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      void allowScreenCaptureAsync('call:active').catch(() => undefined);
    };
  }, [liveReady]);

  const expand = useCallback(() => {
    if (!call) return;
    setHidden({ callId: call.id, value: false });
    if (pathname !== `/call/${call.id}`) {
      router.push({ pathname: '/call/[id]', params: { id: call.id } });
    }
  }, [call, pathname, router]);

  const hideMini = useCallback(() => {
    if (!call) return;
    setHidden({ callId: call.id, value: true });
  }, [call]);

  const showMini = useCallback(() => {
    if (!call) return;
    setHidden({ callId: call.id, value: false });
  }, [call]);

  const minimize = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  useEffect(() => {
    if (!liveReady || !onCallRoute) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      minimize();
      return true;
    });
    return () => subscription.remove();
  }, [liveReady, minimize, onCallRoute]);

  const mode: 'full' | 'mini' | 'none' = liveReady
    ? onCallRoute
      ? 'full'
      : prefs.miniWindow && !hiddenNow
        ? 'mini'
        : 'none'
    : 'none';
  const showPill = liveReady && !onCallRoute && (hiddenNow || !prefs.miniWindow);

  const value = useMemo<CallStageContextValue>(
    () => ({ liveReady, tokenError, retryToken, fatalError: failure }),
    [failure, liveReady, retryToken, tokenError]
  );

  return (
    <CallStageContext.Provider value={value}>
      {children}
      {liveReady && token && call ? (
        <View style={styles.portal} pointerEvents="box-none">
          <LiveKitRoom
            serverUrl={token.url}
            token={token.token}
            connect
            audio
            video
            options={roomOptions}
            onConnected={markConnected}
            onDisconnected={() => {
              void markDisconnected();
            }}
            onError={() => {
              handleFatal('calls.error.connection');
            }}
            onMediaDeviceFailure={() => {
              handleFatal('calls.error.permission');
            }}
          >
            <StageRenderer
              key={call.id}
              mode={mode}
              call={call}
              peer={peer}
              billing={billing}
              wallet={wallet}
              play={play}
              purchaseVersion={purchaseVersion}
              balanceGraceActive={balanceGraceActive}
              onRefreshWallet={refreshWallet}
              onClearBalanceGrace={clearBalanceGrace}
              onExpand={expand}
              onHide={hideMini}
              onMinimize={minimize}
              onEnd={() => void hangUp()}
            />
          </LiveKitRoom>
        </View>
      ) : null}
      {showPill && call ? (
        <ActiveCallPill call={call} peer={peer} onPress={showMini} />
      ) : null}
    </CallStageContext.Provider>
  );
}

export function useCallStage(): CallStageContextValue {
  const context = useContext(CallStageContext);
  if (!context) {
    throw new Error('useCallStage must be used within CallStageProvider');
  }
  return context;
}

function ActiveCallPill({
  call,
  peer,
  onPress,
}: {
  call: CallRecord;
  peer: PublicProfile | null;
  onPress: () => void;
}) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const duration = useLiveDuration(call.answeredAt, true, locale);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('calls.returnToCall')}
      onPress={onPress}
      style={[styles.pill, { bottom: insets.bottom + 78 }]}
    >
      <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={30} />
      <View style={{ flex: 1 }}>
        <AppText variant="small" color="#FFFFFF" numberOfLines={1}>
          {peer ? displayName(peer) : t('common.user')}
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.66)">
          {duration} · {t('calls.activeCall')}
        </AppText>
      </View>
      <Ionicons name="videocam" size={18} color={colors.lobbyLive} />
    </Pressable>
  );
}

/**
 * Şeffaf zeminli dakika satırı: aranan kişinin dakikalık ücreti her iki
 * tarafta, arayan tarafta ayrıca ödenebilir kalan süre. Video üzerinde kart
 * gibi durmaz; zemini tamamen şeffaftır.
 */
function MinuteLine({
  price,
  remaining,
  alert,
  buyable,
  onPress,
}: {
  price: number;
  remaining: string | null;
  alert: boolean;
  buyable: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const color = alert ? BALANCE_ALERT_RED : 'rgba(255,255,255,0.92)';
  const label = remaining
    ? `${t('discover.pricePerMinute', { price })} · ${t('calls.coinRemaining', { duration: remaining })}`
    : t('discover.pricePerMinute', { price });
  const content = (
    <>
      <Ionicons name={alert ? 'alert-circle' : 'time-outline'} size={13} color={color} />
      <AppText variant="small" color={color} numberOfLines={1} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </>
  );
  if (!buyable) {
    return <View style={styles.balanceCounter}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('calls.coinAdd')}
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
      style={styles.balanceCounter}
    >
      {content}
    </Pressable>
  );
}

function StageRenderer({
  mode,
  call,
  peer,
  billing,
  wallet,
  play,
  purchaseVersion,
  balanceGraceActive,
  onRefreshWallet,
  onClearBalanceGrace,
  onExpand,
  onHide,
  onMinimize,
  onEnd,
}: {
  mode: 'full' | 'mini' | 'none';
  call: CallRecord;
  peer: PublicProfile | null;
  billing: CallBilling | null;
  wallet: CoinWallet | null;
  play: ReturnType<typeof useCoinBilling>;
  purchaseVersion: number;
  balanceGraceActive: boolean;
  onRefreshWallet: () => void;
  onClearBalanceGrace: () => void;
  onExpand: () => void;
  onHide: () => void;
  onMinimize: () => void;
  onEnd: () => void;
}) {
  const { t, locale, formatNumber, language } = useI18n();
  const router = useRouter();
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const rawRemotes = useRemoteParticipants();
  // Yönetici denetim gözlemcisi gerçek görüşme tarafı sayılmaz: eş bilgisi,
  // kalite ve bağlantı bekleme mantığı yalnızca karşı tarafı görür.
  const remotes = useMemo(
    () => rawRemotes.filter((participant) => !isAuditObserver(participant)),
    [rawRemotes]
  );
  const auditObserverPresent = useMemo(
    () => rawRemotes.some((participant) => isAuditObserver(participant)),
    [rawRemotes]
  );
  const tracks = useTracks([Track.Source.Camera]);
  const { hangUp, markConnected, markReconnecting, markDisconnected } = useCall();
  const { prefs } = useCallPreferences();
  const insets = useSafeAreaInsets();
  const chatOn = useFeature('call.chat');
  const giftOn = useFeature('call.gift');
  const coinShopOn = useFeature('call.coin_shop');
  const minimizeOn = useFeature('call.minimize');
  const flipOn = useFeature('call.flip');
  const cameraOn = useFeature('call.camera');
  const micOn = useFeature('call.mic');

  const remote = remotes[0];
  const remoteTrack = tracks.find((ref) => ref.participant.identity !== localParticipant.identity);
  const localTrack = tracks.find((ref) => ref.participant.identity === localParticipant.identity);
  const quality = usePeerQuality(remote?.identity);
  const duration = useLiveDuration(call.answeredAt, true, locale);
  const wasConnected = useRef(false);
  const [flipping, setFlipping] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [coinOpen, setCoinOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [voicePaying, setVoicePaying] = useState(false);
  const voiceUnlockedRef = useRef(false);
  const voicePayingRef = useRef(false);
  const voiceMountedRef = useRef(true);
  useEffect(() => {
    voiceMountedRef.current = true;
    return () => {
      voiceMountedRef.current = false;
    };
  }, []);
  // Panel kendi açma/kapatma işleyicilerini hook'tan önce tanımlar; gelen mesaj
  // paneli kendiliğinden açarken okundu işaretini ref üzerinden çağır.
  const markChatReadRef = useRef<() => void>(() => {});
  const openChat = useCallback(() => {
    if (!chatOn) return;
    // Görüşme sohbeti kalıcı sohbetten bağımsızdır; açmak için sohbet
    // oluşturmaya gerek yoktur.
    markChatReadRef.current();
    setChatOpen(true);
  }, [chatOn]);
  const closeChat = useCallback(() => {
    markChatReadRef.current();
    setChatOpen(false);
  }, []);
  // Coin mağazası ve hediye sepeti aynı bakiyeyi paylaşır: her açılışta taze
  // cüzdan çekilir, böylece satın alma sonrası hediyeler beklemeden açılır.
  const openCoinShop = useCallback(() => {
    if (!coinShopOn) return;
    setCoinOpen(true);
    onRefreshWallet();
  }, [coinShopOn, onRefreshWallet]);
  // Görüşme içi sohbet çağrıya özeldir: DB'ye yazılmaz, her yeni çağrıda boş başlar.
  const {
    messages: chatMessages,
    unread: chatUnread,
    peekId: chatPeekId,
    peerLanguage: chatPeerLanguage,
    translatingIds: chatTranslatingIds,
    send: sendChatText,
    retry: retryChatText,
    appendGift: appendChatGift,
    markRead: markChatRead,
  } = useCallChat({
    callId: call.id,
    room,
    viewerId: localParticipant.identity,
    language,
    open: chatOpen,
  });
  useEffect(() => {
    markChatReadRef.current = markChatRead;
  }, [markChatRead]);
  // Sesle yazma: konuşulan metin mevcut sohbet gönderim/çeviri akışına girer.
  const sendSpokenChat = useCallback(
    (text: string) => {
      openChat();
      sendChatText(text);
    },
    [openChat, sendChatText]
  );
  const {
    listening: speechListening,
    busy: speechBusy,
    transcript: speechTranscript,
    start: startSpeech,
    stop: stopSpeech,
    cancel: cancelSpeech,
  } = useCallSpeechToText({
    callId: call.id,
    enabled: connectionState === ConnectionState.Connected && mode === 'full',
    onSend: sendSpokenChat,
  });
  // Sohbet kapanınca veya çağrı küçük pencereye inince tanıma oturumu biter.
  useEffect(() => {
    if (mode !== 'full' || !chatOpen) cancelSpeech();
  }, [cancelSpeech, chatOpen, mode]);
  // Mikrofon her görüşmede ilk açılışta 10 coin; aynı görüşmede tekrar açmak
  // ücretsizdir. Ücret sunucuda düşülür, başarısız olursa konuşma başlamaz.
  const ensureVoiceUnlockedAndStart = useCallback(async () => {
    if (voicePayingRef.current) return;
    if (voiceUnlockedRef.current) {
      startSpeech();
      return;
    }
    voicePayingRef.current = true;
    setVoicePaying(true);
    try {
      await unlockCallVoice(call.id);
      voiceUnlockedRef.current = true;
      if (!voiceMountedRef.current) return;
      setVoiceUnlocked(true);
      onRefreshWallet();
      startSpeech();
    } catch (error) {
      if (!voiceMountedRef.current) return;
      const key = callErrorMessage(error);
      if (key === 'calls.error.insufficientBalance') {
        Alert.alert(
          t('calls.voiceTitle'),
          t('calls.voiceInsufficient', { coins: CALL_VOICE_UNLOCK_COINS }),
          [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('calls.coinAdd'), onPress: openCoinShop },
          ]
        );
      } else if (key === 'calls.voiceCallInactive') {
        Alert.alert(t('calls.voiceTitle'), t('calls.voiceCallInactive'));
      } else {
        Alert.alert(t('calls.voiceTitle'), t('calls.voiceUnlockFailed'));
      }
    } finally {
      voicePayingRef.current = false;
      if (voiceMountedRef.current) setVoicePaying(false);
    }
  }, [call.id, onRefreshWallet, openCoinShop, startSpeech, t]);
  const handleVoicePress = useCallback(() => {
    if (!micOn || coinOpen || giftOpen || voicePayingRef.current) return;
    if (speechListening) {
      stopSpeech();
      return;
    }
    if (!chatOpen) openChat();
    void ensureVoiceUnlockedAndStart();
  }, [micOn, chatOpen, coinOpen, giftOpen, openChat, speechListening, stopSpeech, ensureVoiceUnlockedAndStart]);
  // Hediye olayları oda üzerinden gelir; sunucu kaydıyla doğrulanmadan oynatılmaz.
  const {
    current: currentGift,
    sendGift,
    dismiss: dismissGift,
  } = useCallGifts({
    callId: call.id,
    room,
    connected: connectionState === ConnectionState.Connected,
  });
  // Oynatılan her doğrulanmış hediye görüşme sohbetinde de listelenir.
  useEffect(() => {
    if (currentGift) appendChatGift(currentGift);
  }, [appendChatGift, currentGift]);
  // Küçük kendi önizlemene dokununca büyük ekranda kendi görüntün gösterilir;
  // tekrar dokununca karşı taraf büyük ekrana döner.
  const [selfView, setSelfView] = useState<{ callId: string; expanded: boolean }>({
    callId: call.id,
    expanded: false,
  });
  const selfExpanded = selfView.callId === call.id && selfView.expanded;
  const openedFromGraceRef = useRef(false);
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [peerWaiting, setPeerWaiting] = useState(false);
  const cameraBeforeBackgroundRef = useRef(false);
  const backgroundPauseRef = useRef(false);

  useEffect(() => {
    if (connectionState === ConnectionState.Connected) {
      wasConnected.current = true;
      markConnected();
    } else if (
      connectionState === ConnectionState.Reconnecting ||
      connectionState === ConnectionState.SignalReconnecting
    ) {
      markReconnecting();
    } else if (connectionState === ConnectionState.Disconnected && wasConnected.current) {
      void markDisconnected();
    }
  }, [connectionState, markConnected, markDisconnected, markReconnecting]);

  // Uygulama arka plana alınırken/ön plana dönerken izlenen durum.
  // iOS'ta kilit ekranı, kontrol merkezi veya bildirim kaydırma 'inactive' üretir;
  // kamera duraklatması bu geçişlerde de devreye girer. iOS'ta ön plana dönüşte
  // Metal video yüzeyi donuk kalabildiği için uzak VideoView yeniden monte edilir.
  const [resumeNonce, setResumeNonce] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      setAppActive(status === 'active');
      if (status === 'active' && Platform.OS === 'ios') {
        setResumeNonce((n) => n + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  // iOS: uzak kamera aboneliği gecikmeli bağlanınca VideoView bazen siyah kalır
  // (VideoTrack bileşeni mediaStream'i yalnızca track nesnesi değişince okur).
  // Abone olma ve kamera açma olaylarında yüzeyi kısa gecikmelerle tazeleyerek
  // akışın yeniden bağlanmasını garantile.
  const [videoEpoch, setVideoEpoch] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const refresh = (delay: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        setVideoEpoch((value) => value + 1);
      }, delay);
      timers.add(timer);
    };
    const isRemote = (participant: Participant) =>
      participant.identity !== room.localParticipant.identity && !isAuditObserver(participant);
    const onSubscribed = (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: RemoteParticipant
    ) => {
      if (track.source !== Track.Source.Camera || !isRemote(participant)) return;
      if (__DEV__) console.log('[call-diag] remote camera subscribed', participant.identity);
      refresh(300);
      refresh(1_200);
    };
    const onCameraChanged = (publication: TrackPublication, participant: Participant) => {
      if (publication.source !== Track.Source.Camera || !isRemote(participant)) return;
      refresh(250);
    };
    room.on(RoomEvent.TrackSubscribed, onSubscribed);
    room.on(RoomEvent.TrackMuted, onCameraChanged);
    room.on(RoomEvent.TrackUnmuted, onCameraChanged);
    return () => {
      room.off(RoomEvent.TrackSubscribed, onSubscribed);
      room.off(RoomEvent.TrackMuted, onCameraChanged);
      room.off(RoomEvent.TrackUnmuted, onCameraChanged);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, [room]);

  // Arka planda görüntü yayını durur, sesli görüşme devam eder.
  // Ön plana dönülünce kamera gecikmeden yeniden açılır.
  // Kamera durumu ref üzerinden okunur: setCameraEnabled(false) tetikleyici
  // efekti tekrar çalıştırıp "kamera zaten kapalıydı" izlenimi yaratmamalı.
  const isCameraEnabledRef = useRef(isCameraEnabled);
  useEffect(() => {
    isCameraEnabledRef.current = isCameraEnabled;
  }, [isCameraEnabled]);

  useEffect(() => {
    if (appActive) {
      if (!backgroundPauseRef.current) return undefined;
      backgroundPauseRef.current = false;
      if (!cameraBeforeBackgroundRef.current) return undefined;
      const timer = setTimeout(() => {
        void (async () => {
          try {
            await localParticipant.setCameraEnabled(true);
          } catch {
            // Aşağıdaki restart denemesi devralır.
          }
          // iOS'ta arka plan dönüşlerinde yakalama borusu bazen açılmaz; yayın
          // susturulmuş kaldıysa track yeniden başlatılır (kamera yeniden açılır).
          const publication = localParticipant.getTrackPublication(Track.Source.Camera);
          const cameraTrack = publication?.track;
          if (cameraTrack && cameraTrack.isMuted) {
            try {
              await cameraTrack.restartTrack();
            } catch {
              // Son çare: sessiz kalınır; kullanıcı kamera düğmesiyle tekrar açabilir.
            }
          }
        })();
      }, 120);
      return () => clearTimeout(timer);
    }
    if (!backgroundPauseRef.current) {
      cameraBeforeBackgroundRef.current = isCameraEnabledRef.current;
    }
    backgroundPauseRef.current = true;
    if (isCameraEnabledRef.current) {
      void localParticipant.setCameraEnabled(false).catch(() => undefined);
    }
    return undefined;
  }, [appActive, localParticipant]);

  // Karşı tarafın uygulaması kapandığında LiveKit katılımcısı anında düşer.
  useEffect(() => {
    const onPeerLeft = (participant: RemoteParticipant) => {
      if (isAuditObserver(participant)) return;
      setPeerWaiting(true);
    };
    const onPeerJoined = (participant: RemoteParticipant) => {
      if (isAuditObserver(participant)) return;
      setPeerWaiting(false);
    };
    room.on(RoomEvent.ParticipantDisconnected, onPeerLeft);
    room.on(RoomEvent.ParticipantConnected, onPeerJoined);
    return () => {
      room.off(RoomEvent.ParticipantDisconnected, onPeerLeft);
      room.off(RoomEvent.ParticipantConnected, onPeerJoined);
    };
  }, [room]);

  // Temiz kapanma gelmezse (anlık ağ kopması) boş oda toleransı devreye girer.
  // Sıfırlama ParticipantDisconnected/Connected olaylarında yapılır.
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return undefined;
    if (remotes.length > 0) return undefined;
    const timer = setTimeout(() => {
      setPeerWaiting(true);
    }, PEER_ABSENT_MS);
    return () => clearTimeout(timer);
  }, [connectionState, remotes.length]);

  // Karşı taraf geri dönmezse görüşme iki tarafta da sonlandırılır ve kart kapanır.
  useEffect(() => {
    if (!peerWaiting) return undefined;
    const timer = setTimeout(() => {
      void hangUp('connection_lost');
    }, PEER_LOST_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [hangUp, peerWaiting]);

  // Coin artık sunucuda dakika dakika düşüldüğü için (ilk dakika aramanın
  // başında) gösterge gerçek bakiyedir; istemci ayrıca tahmini kesinti yapmaz.
  const liveBalance = wallet?.totalCoins ?? billing?.balanceTotal ?? null;
  // Ödenebilir kalan süre. Sunucu düşük bakiyeyi hem "sıradaki dakika ödenemiyor"
  // hem de "son 30 saniye" için işaretler; eşik istemcide de kurulur ki eski
  // sunucu yanıtlarıyla da çalışsın.
  const remainingSeconds = billing?.isCaller ? billing.remainingSeconds ?? null : null;
  const callerLowBalance =
    !!billing?.isCaller &&
    (billing.lowBalance ||
      (remainingSeconds !== null && remainingSeconds <= COIN_SHOP_AUTO_OPEN_SECONDS));
  // Geniş uyarı kartı yerine geçen dakika satırı düşük bakiyede kırmızıya döner.
  const minutesAlert = callerLowBalance || balanceGraceActive;
  // Görüşme sırasında dakikalık ücret her iki tarafta da görünür: aranan
  // kişinin dakikası ücretin kaynağı olduğu için CallRecord üzerinden okunur
  // (aranan tarafta billing anlık görüntüsü hiç üretilmez).
  const perMinutePrice = call.pricePerMinute > 0 ? call.pricePerMinute : billing?.pricePerMinute ?? 0;
  /** Kalan süre yalnızca arayan tarafta ve sunucu görüntüsü geldiğinde bilinir. */
  const remainingLabel =
    billing?.isCaller && remainingSeconds !== null
      ? formatDuration(Math.max(0, remainingSeconds ?? 0), locale)
      : null;

  // Son 30 saniyeye girince (veya bakiye sıradaki dakikayı karşılamıyorsa) coin
  // paketi kendiliğinden açılır. Kullanıcı kapatırsa bir daha ancak durum
  // sıfırlanıp yeniden eşiğe düşerse açılır — satın alma sonrası tekrar kollanır.
  useEffect(() => {
    const shouldOpen = coinShopOn && (callerLowBalance || balanceGraceActive);
    if (shouldOpen && !openedFromGraceRef.current) {
      setCoinOpen(true);
      openedFromGraceRef.current = true;
    } else if (!shouldOpen) {
      openedFromGraceRef.current = false;
    }
  }, [coinShopOn, callerLowBalance, balanceGraceActive]);

  const reconnecting =
    connectionState === ConnectionState.Reconnecting ||
    connectionState === ConnectionState.SignalReconnecting;
  const statusLabel = reconnecting
    ? t('calls.status.reconnecting')
    : connectionState !== ConnectionState.Connected
      ? t('calls.status.connecting')
      : quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost
        ? t('calls.status.weak')
        : t('calls.onlineLabel');
  const statusColor =
    reconnecting ||
    connectionState !== ConnectionState.Connected ||
    quality === ConnectionQuality.Poor ||
    quality === ConnectionQuality.Lost
      ? colors.warning
      : colors.success;

  async function toggleMicrophone() {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {
      // Donanım/izin hatası LiveKit durumuna yansır.
    }
  }

  async function toggleCamera() {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch {
      // Kamera izni yoksa kontrol sessizce yoksayılır.
    }
  }

  async function flipCamera() {
    if (flipping) return;
    setFlipping(true);
    try {
      const devices = await Room.getLocalDevices('videoinput');
      if (devices.length > 1) {
        const currentId = room.getActiveDevice('videoinput');
        const currentIndex = devices.findIndex((device) => device.deviceId === currentId);
        const next = devices[(currentIndex + 1) % devices.length];
        await room.switchActiveDevice('videoinput', next.deviceId);
      }
    } catch {
      // Tek kamera veya desteklenmeyen cihazlarda sessizce yoksay.
    } finally {
      setFlipping(false);
    }
  }

  const toggleSelfView = useCallback(() => {
    const canExpand = isCameraEnabled && !!localTrack;
    setSelfView((current) => {
      const expanded = current.callId === call.id && current.expanded;
      // Kamera kapalıyken büyütülecek bir kendi görüntü yok; dokunuş yoksayılır.
      if (!expanded && !canExpand) return current;
      return { callId: call.id, expanded: !expanded };
    });
  }, [call.id, isCameraEnabled, localTrack]);

  async function toggleSpeaker() {
    const next = !speakerOn;
    try {
      const outputs = await AudioSession.getAudioOutputs();
      const target =
        Platform.OS === 'ios'
          ? next
            ? 'force_speaker'
            : 'default'
          : next
            ? 'speaker'
            : 'earpiece';
      const fallback = outputs[0];
      await AudioSession.selectAudioOutput(outputs.includes(target) ? target : fallback);
      setSpeakerOn(next);
    } catch {
      // Ses yönlendirmesi desteklenmiyorsa mevcut çıkış korunur.
    }
  }

  const toggleChat = useCallback(() => {
    if (!chatOn || coinOpen || giftOpen) return;
    if (chatOpen) {
      closeChat();
    } else {
      openChat();
    }
  }, [chatOn, chatOpen, coinOpen, giftOpen, closeChat, openChat]);

  const openGiftSheet = useCallback(() => {
    if (!giftOn) return;
    setGiftOpen(true);
    onRefreshWallet();
  }, [giftOn, onRefreshWallet]);

  const handleGiftSend = useCallback(
    async (giftId: string, quantity: number) => {
      await sendGift(giftId, quantity);
      onRefreshWallet();
    },
    [onRefreshWallet, sendGift]
  );

  async function handleBlock() {
    if (!peer) return;
    await hangUp();
    try {
      await blockUser(peer.id);
      Alert.alert(t('safety.blockSuccess'));
    } catch {
      Alert.alert(t('common.error'), t('errors.unknown'));
    }
  }

  function handleReport() {
    if (!peer) return;
    void hangUp().then(() => {
      router.replace({ pathname: '/report/[userId]', params: { userId: peer.id } });
    });
  }

  function openSafetyMenu() {
    if (!peer) return;
    Alert.alert(t('calls.safetyTitle'), undefined, [
      { text: t('safety.block'), style: 'destructive', onPress: () => void handleBlock() },
      { text: t('safety.report'), onPress: handleReport },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  const remoteCameraOn = remoteTrack && remote?.isCameraEnabled !== false;

  // Sohbet, coin veya hediye açıkken geri tuşu önce onları kapatır.
  // Coin mağazası hediye sepetinin üstünde açıldığı için önce o kapanır.
  useEffect(() => {
    if (mode !== 'full') return;
    if (!chatOpen && !coinOpen && !giftOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (coinOpen) {
        setCoinOpen(false);
        onRefreshWallet();
      } else if (giftOpen) {
        setGiftOpen(false);
      } else if (chatOpen) {
        setChatOpen(false);
      }
      return true;
    });
    return () => sub.remove();
  }, [chatOpen, coinOpen, giftOpen, mode, onRefreshWallet]);

  if (mode === 'mini') {
    return (
      <MiniWindow
        call={call}
        peer={peer}
        duration={duration}
        micEnabled={isMicrophoneEnabled}
        localTrack={localTrack}
        cameraEnabled={isCameraEnabled}
        remoteTrack={remoteCameraOn ? remoteTrack : null}
        peerName={peer ? displayName(peer) : t('common.user')}
        miniWindowEnabled={prefs.miniWindow}
        onExpand={onExpand}
        onGift={() => {
          onExpand();
          openGiftSheet();
        }}
        onHide={onHide}
      />
    );
  }

  if (mode !== 'full') return null;

  return (
    <View style={styles.fullStage}>
      <StatusBar style="light" />
      {/* Katman 1: büyük görüntü (dokunma almaz). Küçük önizlemeye dokunulunca
          kendi kameramız, tekrar dokunulunca karşı taraf büyük ekrana gelir. */}
      {selfExpanded ? (
        isCameraEnabled && localTrack ? (
          <VideoTrack
            trackRef={localTrack}
            key={`local:${localTrack.publication?.trackSid ?? 'local'}:${resumeNonce}:${videoEpoch}`}
            style={styles.remoteVideo}
            objectFit="cover"
            mirror
            zOrder={0}
          />
        ) : (
          <View style={[styles.remoteFallback, { gap: spacing.sm }]} pointerEvents="none">
            <Ionicons name="videocam-off" size={42} color="rgba(255,255,255,0.6)" />
            <AppText variant="body" color="rgba(255,255,255,0.7)">
              {t('calls.selfPreviewOff')}
            </AppText>
          </View>
        )
      ) : remoteCameraOn ? (
        <VideoTrack
          trackRef={remoteTrack}
          key={`${remoteTrack.publication?.trackSid ?? 'remote'}:${resumeNonce}:${videoEpoch}`}
          style={styles.remoteVideo}
          objectFit="cover"
          mirror={false}
          zOrder={0}
        />
      ) : (
        <View style={styles.remoteFallback} pointerEvents="none">
          <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={112} />
        </View>
      )}

      {/* Katman 2: dekoratif karartmalar — yalnızca görsel, dokunmayı geçirir */}
      <LinearGradient
        colors={TOP_SCRIM_COLORS}
        style={[styles.scrimTop, { height: insets.top + 118 }]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={BOTTOM_SCRIM_COLORS}
        style={styles.scrimBottom}
        pointerEvents="none"
      />

      {/* Katman 3: boş alana dokununca sohbeti aç/kapa. Kontroller üstte kaldığı için
          butonların dokunmasını engellemez (tapLayer'ın own zIndex'i kontrollerden küçük). */}
      {chatOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.chatToggle')}
        onPress={toggleChat}
        style={styles.tapLayer}
      />
      ) : null}

      {/* ÜST KISIM: Peer bilgisi + Coin + Kontroller */}
      <View
        style={[styles.callHeader, { paddingTop: insets.top + spacing.md }]}
        pointerEvents="box-none"
      >
        {/* Sol: Peer bilgisi + Coin */}
        <View style={{ flex: 1, gap: spacing.sm }} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} pointerEvents="none">
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={40} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppText variant="heading" color="#FFFFFF" numberOfLines={1} style={{ fontWeight: '700' }}>
                  {peer ? displayName(peer) : t('common.user')}
                </AppText>
                <View style={styles.verifiedBadge}>
                  <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                <AppText variant="small" color="rgba(255,255,255,0.86)">
                  {statusLabel} · {duration}
                </AppText>
              </View>
            </View>
          </View>

          {/* Coin Pill + şeffaf dakika satırı aynı sütunda, pill'in altında.
              PiP önizlemesi header bandının altına sürüklenmek zorunda olduğu için
              (minY = insets.top + HEADER_RESERVED) satır asla küçültülen pencerenin
              altında kalmaz; eskisi gibi geniş uyarı kartı da kullanılmaz. */}
          <View style={styles.coinStack} pointerEvents="box-none">
            {coinShopOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('calls.coinAdd')}
              onPress={openCoinShop}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={styles.coinPill}
            >
              <Ionicons name="ellipse" size={10} color={colors.coin} />
              <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
                {liveBalance !== null ? formatNumber(liveBalance) : '—'}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.86)" style={{ marginLeft: 2 }}>
                Coin
              </AppText>
              <View style={styles.coinPlus} pointerEvents="none">
                <Ionicons name="add" size={14} color={colors.background} />
              </View>
            </Pressable>
            ) : null}

            {perMinutePrice > 0 ? (
              <MinuteLine
                price={perMinutePrice}
                remaining={remainingLabel}
                alert={minutesAlert}
                buyable={billing?.isCaller === true && coinShopOn}
                onPress={openCoinShop}
              />
            ) : null}
          </View>
        </View>

        {/* Sağ: küçült + bildir + kamera kontrolleri; denetim rozeti kontrol
            şeridinin hemen altında dar bir alanda kalır, başlık genişliğini ezmez. */}
        <View style={styles.topControlsColumn}>
        <View style={styles.topControls}>
          {minimizeOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.minimize')}
            onPress={onMinimize}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            style={({ pressed }) => [styles.minimizeControl, pressed ? { opacity: 0.78 } : null]}
          >
            <Ionicons name="chevron-down" size={21} color="#FFFFFF" />
          </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('safety.report')}
            onPress={openSafetyMenu}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            style={({ pressed }) => [styles.reportControl, pressed ? { opacity: 0.78 } : null]}
          >
            <Ionicons name="flag-outline" size={15} color="rgba(255,255,255,0.92)" />
          </Pressable>
          {flipOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.flip')}
            onPress={() => void flipCamera()}
            disabled={flipping}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.topControl, pressed ? { opacity: 0.78 } : null]}
          >
            {flipping ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons name="camera-reverse-outline" size={20} color="#FFFFFF" />
            )}
          </Pressable>
          ) : null}
          {cameraOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isCameraEnabled ? t('calls.camera') : t('calls.cameraOff')}
            onPress={() => void toggleCamera()}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [
              styles.topControl,
              !isCameraEnabled ? styles.topControlActive : null,
              pressed ? { opacity: 0.78 } : null,
            ]}
          >
            <Ionicons
              name={isCameraEnabled ? 'videocam' : 'videocam-off'}
              size={20}
              color="#FFFFFF"
            />
          </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.end')}
            onPress={onEnd}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            style={({ pressed }) => [styles.endButton, pressed ? { opacity: 0.82 } : null]}
          >
            <Ionicons name="call" size={22} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
          </Pressable>
        </View>
        {auditObserverPresent ? (
          <View style={styles.auditBadge} pointerEvents="none">
            <MaterialCommunityIcons name="robot-outline" size={13} color="#FFFFFF" />
            <AppText variant="small" color="#FFFFFF" style={styles.auditBadgeText}>
              {t('calls.auditBadge')}
            </AppText>
          </View>
        ) : null}
        </View>
      </View>

      {/* Karşı taraf bağlantısı koptu: kısa tolerans sonrası görüşme kapanır */}
      {peerWaiting ? (
        <View style={styles.peerWaitingBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color={colors.warning} />
          <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
            {t('calls.peerWaitingBody')}
          </AppText>
        </View>
      ) : null}

      {/* Bakiye uyarısı: coin satırındaki kompakt kırmızı sayaç + otomatik coin
          paketi (bkz. coinStack / callerLowBalance). Geniş uyarı kartı PiP
          önizlemesinin altında kaldığı için kaldırıldı. */}

      <View style={{ flex: 1 }} pointerEvents="none" />

      {/* Self Preview - Sağ üstte; dokununca büyük/küçük görüntü yer değiştirir */}
      <SelfPreview
        localTrack={localTrack}
        cameraEnabled={isCameraEnabled}
        remoteTrack={remoteTrack}
        remoteCameraOn={!!remoteCameraOn}
        expanded={selfExpanded}
        onToggle={toggleSelfView}
        peerAvatarUrl={peer?.avatarUrl ?? null}
        peerName={peer ? displayName(peer) : null}
        peerUserId={peer?.id ?? null}
        headerHeight={HEADER_RESERVED}
        videoEpoch={videoEpoch}
      />

      {/* ALT KISIM: Sadece Mesaj Inputu (sohbet açıkken gizlenir, overlay kendi composer'ını gösterir) */}
      {chatOpen || (!chatOn && !micOn && !giftOn) ? null : (
        <View style={[styles.bottomInputContainer, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.bottomRow}>
            {chatOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                chatUnread > 0
                  ? `${t('calls.chatUnread')} (${chatUnread})`
                  : t('calls.chatToggle')
              }
              onPress={openChat}
              style={styles.messageInputBox}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={20} color="rgba(255,255,255,0.72)" />
              <TextInput
                style={styles.messageInput}
                placeholder={t('calls.messagePlaceholder')}
                placeholderTextColor="rgba(255,255,255,0.62)"
                value=""
                editable={false}
                pointerEvents="none"
              />
              <View style={styles.translateButton} pointerEvents="none">
                <AppText variant="small" color="rgba(255,255,255,0.7)" style={{ fontWeight: '700' }}>
                  A
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.7)" style={{ fontWeight: '700', fontSize: 10 }}>
                  A
                </AppText>
              </View>
              <View style={styles.sendButton}>
                <Ionicons name="send" size={18} color="#FFFFFF" />
              </View>
              {chatUnread > 0 ? (
                <View style={styles.chatUnreadBadge} pointerEvents="none">
                  <AppText variant="small" color="#FFFFFF" style={styles.chatUnreadBadgeText}>
                    {chatUnread > 9 ? '9+' : chatUnread}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
            ) : null}

            {micOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                speechListening
                  ? t('calls.voiceStop')
                  : voiceUnlocked
                    ? t('calls.voiceInput')
                    : t('calls.voiceCostLabel', { coins: CALL_VOICE_UNLOCK_COINS })
              }
              accessibilityState={{
                selected: speechListening,
                busy: speechBusy || voicePaying,
                disabled: connectionState !== ConnectionState.Connected || speechBusy || voicePaying,
              }}
              onPress={handleVoicePress}
              disabled={connectionState !== ConnectionState.Connected || speechBusy || voicePaying}
              style={({ pressed }) => [
                styles.voiceButton,
                speechListening ? styles.voiceButtonActive : null,
                connectionState !== ConnectionState.Connected ? { opacity: 0.4 } : null,
                pressed ? { opacity: 0.78 } : null,
              ]}
            >
              {speechBusy || voicePaying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="mic-outline" size={21} color="#FFFFFF" />
              )}
              {!voiceUnlocked && !speechListening && !speechBusy && !voicePaying ? (
                <View style={styles.voiceBadge} pointerEvents="none">
                  <AppText variant="small" color="#1A1200" style={styles.voiceBadgeText}>
                    {CALL_VOICE_UNLOCK_COINS}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
            ) : null}

            {giftOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('gifts.open')}
              onPress={openGiftSheet}
              style={({ pressed }) => [
                styles.giftButton,
                pressed ? { opacity: 0.78 } : null,
              ]}
            >
              <LinearGradient
                colors={['#FF3DC8', '#A855F7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name="gift" size={21} color="#FFFFFF" />
            </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {/* Mesaj Overlay - Input'un üstünde. Görüşme sohbeti çağrıya özeldir. */}
      <CallChatOverlay
        peer={peer}
        visible={chatOpen && chatOn}
        viewerId={localParticipant.identity}
        messages={chatMessages}
        peekId={chatPeekId}
        peerLanguage={chatPeerLanguage}
        translatingIds={chatTranslatingIds}
        onSend={sendChatText}
        onRetry={retryChatText}
        onOpenGift={openGiftSheet}
        canSend={connectionState === ConnectionState.Connected}
        speechListening={speechListening}
        speechBusy={speechBusy}
        speechLocked={!voiceUnlocked}
        speechPaying={voicePaying}
        speechTranscript={speechTranscript}
        onToggleSpeech={handleVoicePress}
      />

      <CallCoinShop
        visible={coinOpen && coinShopOn}
        onClose={() => {
          setCoinOpen(false);
          onRefreshWallet();
        }}
        play={play}
        wallet={wallet}
        onWalletRefresh={onRefreshWallet}
        purchaseVersion={purchaseVersion}
      />

      <GiftSheet
        key={giftOpen ? 'gift-open' : 'gift-closed'}
        visible={giftOpen && giftOn}
        wallet={wallet}
        onClose={() => setGiftOpen(false)}
        onSend={handleGiftSend}
        onOpenCoinShop={openCoinShop}
      />

      {currentGift ? (
        <GiftOverlay
          key={currentGift.eventId}
          event={currentGift}
          selfId={localParticipant.identity}
          onDone={dismissGift}
        />
      ) : null}
    </View>
  );
}

function MiniWindow({
  call,
  peer,
  duration,
  micEnabled,
  cameraEnabled,
  localTrack,
  remoteTrack,
  peerName,
  miniWindowEnabled,
  onExpand,
  onGift,
  onHide,
}: {
  call: CallRecord;
  peer: PublicProfile | null;
  duration: string;
  micEnabled: boolean;
  cameraEnabled: boolean;
  localTrack: ReturnType<typeof useTracks>[number] | undefined;
  remoteTrack: ReturnType<typeof useTracks>[number] | null | undefined;
  peerName: string;
  miniWindowEnabled: boolean;
  onExpand: () => void;
  onGift: () => void;
  onHide: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const giftOn = useFeature('call.gift');
  const [size, setSize] = useState({ w: 152, h: 203 });
  const [pan] = useState(
    () =>
      new Animated.ValueXY({
        x: Math.max(8, width - 152 - 12),
        y: Math.max(insets.top + 8, height - 203 - insets.bottom - 96),
      })
  );
  const [zoom] = useState(() => new Animated.Value(1));
  const posRef = useRef({
    x: Math.max(8, width - 152 - 12),
    y: Math.max(insets.top + 8, height - 203 - insets.bottom - 96),
  });
  const gestureRef = useRef({ startX: 0, startY: 0, pinchStart: 0, pinching: false, scale: 1 });
  const maxWidth = Math.min(width * 0.72, 340);

  const commit = useCallback(() => {
    const factor = gestureRef.current.pinching ? gestureRef.current.scale : 1;
    let nextW = size.w;
    let nextH = size.h;
    const origin = { ...posRef.current };
    if (factor !== 1) {
      nextW = clamp(size.w * factor, MINI_MIN_WIDTH, maxWidth);
      nextH = Math.round(nextW / MINI_ASPECT);
      // Scale transforms around the center; shift the origin so the release does not jump.
      origin.x += (size.w - nextW) / 2;
      origin.y += (size.h - nextH) / 2;
      setSize({ w: nextW, h: nextH });
    }
    const maxX = Math.max(8, width - nextW - 8);
    const maxY = Math.max(insets.top + 8, height - nextH - insets.bottom - 96);
    const nx = clamp(origin.x, 8, maxX);
    const ny = clamp(origin.y, insets.top + 8, maxY);
    posRef.current = { x: nx, y: ny };
    pan.setValue({ x: nx, y: ny });
    zoom.setValue(1);
    gestureRef.current = { ...gestureRef.current, pinching: false, scale: 1, pinchStart: 0 };
  }, [height, insets.bottom, insets.top, maxWidth, pan, size.h, size.w, width, zoom]);

  const responder = useMemo(
    () =>
      // Handlers read gesture refs only inside touch callbacks, never during render.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (event, state) =>
          event.nativeEvent.touches.length >= 2 ||
          Math.abs(state.dx) > 6 ||
          Math.abs(state.dy) > 6,
        onPanResponderGrant: (event) => {
          gestureRef.current.startX = posRef.current.x;
          gestureRef.current.startY = posRef.current.y;
          gestureRef.current.scale = 1;
          gestureRef.current.pinching = event.nativeEvent.touches.length >= 2;
          gestureRef.current.pinchStart = gestureRef.current.pinching
            ? touchDistance(event.nativeEvent.touches)
            : 0;
        },
        onPanResponderMove: (event, state) => {
          const touches = event.nativeEvent.touches;
          if (touches.length >= 2) {
            const distance = touchDistance(touches);
            if (!gestureRef.current.pinching) {
              gestureRef.current.pinching = true;
              gestureRef.current.pinchStart = distance;
              gestureRef.current.scale = 1;
              return;
            }
            if (gestureRef.current.pinchStart > 0) {
              const factor = clamp(
                distance / gestureRef.current.pinchStart,
                MINI_MIN_WIDTH / size.w,
                maxWidth / size.w
              );
              gestureRef.current.scale = factor;
              zoom.setValue(factor);
            }
            return;
          }
          if (gestureRef.current.pinching) return;
          const maxX = Math.max(8, width - size.w - 8);
          const maxY = Math.max(insets.top + 8, height - size.h - insets.bottom - 96);
          const nx = clamp(gestureRef.current.startX + state.dx, 8, maxX);
          const ny = clamp(gestureRef.current.startY + state.dy, insets.top + 8, maxY);
          posRef.current = { x: nx, y: ny };
          pan.setValue({ x: nx, y: ny });
        },
        onPanResponderRelease: commit,
        onPanResponderTerminate: commit,
      }),
    [commit, height, insets.bottom, insets.top, maxWidth, pan, size.h, size.w, width, zoom]
  );

  useEffect(() => {
    const maxX = Math.max(8, width - size.w - 8);
    const maxY = Math.max(insets.top + 8, height - size.h - insets.bottom - 96);
    const nx = clamp(posRef.current.x, 8, maxX);
    const ny = clamp(posRef.current.y, insets.top + 8, maxY);
    posRef.current = { x: nx, y: ny };
    pan.setValue({ x: nx, y: ny });
  }, [height, insets.bottom, insets.top, pan, size.h, size.w, width]);

  if (!miniWindowEnabled) return null;

  return (
    <Animated.View
      style={[
        styles.miniWindow,
        { width: size.w, height: size.h },
        { transform: [...pan.getTranslateTransform(), { scale: zoom }] },
      ]}
      {...responder.panHandlers}
    >
      {remoteTrack ? (
        <VideoTrack
          trackRef={remoteTrack.publication ? remoteTrack : undefined}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          mirror={false}
          zOrder={0}
        />
      ) : (
        <View style={styles.miniFallback}>
          <Avatar uri={peer?.avatarUrl ?? null} name={peerName} size={56} userId={peer?.id} />
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.expand')}
        onPress={onExpand}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.miniTopLeft} pointerEvents="none">
        <View style={styles.miniChip}>
          <Ionicons name="time-outline" size={11} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF">
            {duration}
          </AppText>
        </View>
        {!micEnabled ? (
          <View style={styles.miniChip}>
            <Ionicons name="mic-off" size={11} color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.hideMini')}
        onPress={onHide}
        hitSlop={8}
        style={styles.miniClose}
      >
        <Ionicons name="close" size={14} color="#FFFFFF" />
      </Pressable>

      {cameraEnabled && localTrack ? (
        <View style={styles.miniLocal}>
          <VideoTrack
            trackRef={localTrack.publication ? localTrack : undefined}
            style={{ flex: 1 }}
            objectFit="cover"
            // Yalnızca kendi küçük önizlememiz aynalı; uzak görüntü aynasız kalır.
            mirror
            zOrder={1}
          />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.expand')}
        onPress={onExpand}
        hitSlop={8}
        style={styles.miniExpand}
      >
        <Ionicons name="expand-outline" size={15} color="#FFFFFF" />
      </Pressable>

      {giftOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('gifts.open')}
        onPress={onGift}
        hitSlop={6}
        style={styles.miniGift}
      >
        <LinearGradient
          colors={['#FF3DC8', '#A855F7']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons name="gift" size={13} color="#FFFFFF" />
      </Pressable>
      ) : null}
    </Animated.View>
  );
}

function usePeerQuality(peerIdentity: string | undefined): ConnectionQuality {
  const room = useRoomContext();
  const subscribe = useCallback(
    (onChange: () => void) => {
      room.on(RoomEvent.ConnectionQualityChanged, onChange);
      return () => {
        room.off(RoomEvent.ConnectionQualityChanged, onChange);
      };
    },
    [room]
  );
  const getSnapshot = useCallback(() => {
    if (!peerIdentity) return ConnectionQuality.Unknown;
    return room.remoteParticipants.get(peerIdentity)?.connectionQuality ?? ConnectionQuality.Unknown;
  }, [peerIdentity, room]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const styles = themedStyles(() =>
  StyleSheet.create({
  portal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  fullStage: {
    flex: 1,
    backgroundColor: DARK_BACKGROUND,
  },
  remoteVideo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  remoteFallback: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DARK_BACKGROUND,
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 220,
    zIndex: 1,
  },
  callHeader: {
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  verifiedBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#8B5CF6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinStack: {
    gap: 6,
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: 'rgba(139,92,246,0.3)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.5)',
    alignSelf: 'flex-start',
  },
  balanceCounter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    // Arka şeffaf: video üzerinde kart gibi durmaz, yalnız dakika satırı.
    backgroundColor: 'transparent',
    paddingVertical: 4,
    paddingRight: spacing.xs,
  },
  coinPlus: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.coin,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  topControlsColumn: {
    alignItems: 'flex-end',
    gap: 6,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  auditBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(139,92,246,0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  auditBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  topControl: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  minimizeControl: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  reportControl: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  topControlActive: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  endButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  billingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,13,16,0.62)',
  },
  peerWaitingBanner: {
    zIndex: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,13,16,0.72)',
    borderWidth: 1,
    borderColor: colors.warning,
  },
  localPreview: {
    position: 'absolute',
    end: spacing.lg,
    bottom: 178,
    width: 96,
    height: 134,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  localOff: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  controlsBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: 'rgba(11,13,16,0.72)',
  },
  controlButton: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  miniWindow: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#111418',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    elevation: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  miniFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111418',
  },
  miniTopLeft: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  miniClose: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  miniLocal: {
    position: 'absolute',
    left: 7,
    bottom: 7,
    width: 42,
    height: 58,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  miniExpand: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  miniGift: {
    position: 'absolute',
    right: 7,
    bottom: 40,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  pill: {
    position: 'absolute',
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 250,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    elevation: 10,
    zIndex: 1001,
  },
  tapLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Kontroller (zIndex 5+) bu katmanın ÜSTÜNDE kalmalı; aksi halde şeffaf
    // tam ekran Pressable tüm dokunuşları kendisi yer.
    zIndex: 2,
  },
  bottomInputContainer: {
    zIndex: 5,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  messageInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    // Sohbet composer'ıyla aynı dil: yarı saydam koyu zemin, video görünür kalır.
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  // Sohbet kapalıyken gelen görüşme mesajları: giriş alanının köşesinde sayaç.
  chatUnreadBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#0B0D10',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatUnreadBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  messageInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  giftButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  voiceButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  voiceButtonActive: {
    backgroundColor: '#EF4444',
    borderColor: '#F87171',
  },
  voiceBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FACC15',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.22)',
  },
  voiceBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
  },
  translateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  verticalControls: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: spacing.sm,
  },
  verticalControl: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  endButtonVertical: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  bottomControl: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  bottomControlActive: {
    backgroundColor: 'rgba(255,255,255,0.26)',
  },
  })
);
