import { Ionicons } from '@expo/vector-icons';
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
import { useCall } from '@/features/calls/CallContext';
import type { CallBilling } from '@/features/calls/api';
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
import { SelfPreview } from './SelfPreview';

const DARK_BACKGROUND = '#0B0D10';
const MINI_MIN_WIDTH = 132;
const MINI_ASPECT = 3 / 4;

// SelfPreview, üst kontrol şeridinin altına inmek için bu kadar yer ayırır.
const HEADER_RESERVED = 104;
const TOP_SCRIM_COLORS = ['rgba(11,13,16,0.78)', 'rgba(11,13,16,0)'] as const;
const BOTTOM_SCRIM_COLORS = ['rgba(11,13,16,0)', 'rgba(11,13,16,0.8)'] as const;

// Karşı taraf odadan düştüğünde tanınan toleranslar (ms).
// PEER_ABSENT_MS: LiveKit katılımcısı hiç görünmüyorsa bekleme süresi.
// PEER_LOST_CLOSE_MS: kopma kesinleştikten sonra kartın kapanmasına kalan süre.
const PEER_ABSENT_MS = 12_000;
const PEER_LOST_CLOSE_MS = 6_000;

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

function useLiveElapsedSeconds(startedAt: string | null, active: boolean): number {
  const build = useCallback(() => {
    if (!startedAt) return 0;
    const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
    return Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  }, [startedAt]);
  const [seconds, setSeconds] = useState(build);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setSeconds(build()), 1000);
    return () => clearInterval(timer);
  }, [active, build]);

  return seconds;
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
    fetchLivekitToken(callId)
      .then((next) => {
        if (active) setTokenState({ callId, attempt, token: next });
      })
      .catch(() => {
        if (active) setTokenState({ callId, attempt, error: 'calls.error.token' });
      });
    return () => {
      active = false;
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

  // Bakiye toparlanırsa (yeni satın alma) grace kapanır.
  useEffect(() => {
    if (billing?.remainingSeconds != null && billing.remainingSeconds > 15) {
      setTimeout(() => clearBalanceGrace(), 0);
    }
  }, [billing?.remainingSeconds, clearBalanceGrace]);
  useEffect(() => {
    if (purchaseVersion > 0) setTimeout(() => clearBalanceGrace(), 0);
  }, [purchaseVersion, clearBalanceGrace]);

  // Grace süresi dolduğunda görüşme güvenli şekilde kapatılır.
  useEffect(() => {
    if (!balanceGraceActive || !callId) return;
    const timer = setTimeout(() => {
      setLocalFailure((current) =>
        current.callId === callId && current.error
          ? current
          : { callId, error: 'calls.result.insufficientBalance' }
      );
      void hangUp('completed');
    }, 30_000);
    return () => clearTimeout(timer);
  }, [balanceGraceActive, callId, hangUp]);

  // iOS: SecureWindowCanvas çağrı sırasında video yüzeylerini kararttığı için canlı
  // görüşme boyunca TÜM ekran koruma kilitleri askıya alınır (bkz. captureGate).
  // Mini pencere modunda kullanıcı mesajlar/sohbet sekmelerindeyken o ekranların
  // kendi kilitleri de bu kapıyla devre dışı kalır; görüşme bitince kilitler döner.
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    setLiveCallOnIOS(liveReady);
    return () => setLiveCallOnIOS(false);
  }, [liveReady]);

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
  const remotes = useRemoteParticipants();
  const tracks = useTracks([Track.Source.Camera]);
  const { hangUp, markConnected, markReconnecting, markDisconnected } = useCall();
  const { prefs } = useCallPreferences();
  const insets = useSafeAreaInsets();

  const remote = remotes[0];
  const remoteTrack = tracks.find((ref) => ref.participant.identity !== localParticipant.identity);
  const localTrack = tracks.find((ref) => ref.participant.identity === localParticipant.identity);
  const quality = usePeerQuality(remote?.identity);
  const duration = useLiveDuration(call.answeredAt, true, locale);
  const billingSeconds = useLiveElapsedSeconds(
    billing?.billingStartedAt ?? null,
    billing?.billingStatus === 'active'
  );
  const wasConnected = useRef(false);
  const [flipping, setFlipping] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [coinOpen, setCoinOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  // Panel kendi açma/kapatma işleyicilerini hook'tan önce tanımlar; gelen mesaj
  // paneli kendiliğinden açarken okundu işaretini ref üzerinden çağır.
  const markChatReadRef = useRef<() => void>(() => {});
  const openChat = useCallback(() => {
    // Görüşme sohbeti kalıcı sohbetten bağımsızdır; açmak için sohbet
    // oluşturmaya gerek yoktur.
    markChatReadRef.current();
    setChatOpen(true);
  }, []);
  const closeChat = useCallback(() => {
    markChatReadRef.current();
    setChatOpen(false);
  }, []);
  // Görüşme içi sohbet çağrıya özeldir: DB'ye yazılmaz, her yeni çağrıda boş başlar.
  const {
    messages: chatMessages,
    unread: chatUnread,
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
      participant.identity !== room.localParticipant.identity;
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
    const onPeerLeft = () => {
      setPeerWaiting(true);
    };
    const onPeerJoined = () => {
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

  // Bakiye yetersiz uyarısı açıldığında otomatik olarak coin mağazası gösterilir.
  useEffect(() => {
    if (balanceGraceActive && !openedFromGraceRef.current) {
      setCoinOpen(true);
      openedFromGraceRef.current = true;
    } else if (!balanceGraceActive) {
      openedFromGraceRef.current = false;
    }
  }, [balanceGraceActive]);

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
    if (coinOpen || giftOpen) return;
    if (chatOpen) {
      closeChat();
    } else {
      openChat();
    }
  }, [chatOpen, coinOpen, giftOpen, closeChat, openChat]);

  // Coin mağazası ve hediye sepeti aynı bakiyeyi paylaşır: her açılışta taze
  // cüzdan çekilir, böylece satın alma sonrası hediyeler beklemeden açılır.
  const openCoinShop = useCallback(() => {
    setCoinOpen(true);
    onRefreshWallet();
  }, [onRefreshWallet]);

  const openGiftSheet = useCallback(() => {
    setGiftOpen(true);
    onRefreshWallet();
  }, [onRefreshWallet]);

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

  const balanceTotal = wallet?.totalCoins ?? billing?.balanceTotal ?? null;
  // Ücret sunucuda görüşme sonunda tek seferde düşülür; gösterge dakika
  // doldukça aynı tarifeyle canlı azalsın diye tamamlanan dakikalar düşülür.
  const chargedMinutes = billing?.isCaller ? Math.floor(billingSeconds / 60) : 0;
  const liveBalance =
    balanceTotal !== null &&
    billing?.isCaller &&
    billing.billingStatus === 'active' &&
    chargedMinutes > 0
      ? Math.max(0, balanceTotal - chargedMinutes * billing.pricePerMinute)
      : balanceTotal;
  const lowBalance = !!billing?.isCaller && !!billing.lowBalance;
  const remainingLabel =
    billing?.isCaller && billing.remainingSeconds !== null
      ? t('calls.coinRemaining', { duration: formatDuration(billing.remainingSeconds, locale) })
      : null;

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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('calls.chatToggle')}
        onPress={toggleChat}
        style={styles.tapLayer}
      />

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

          {/* Coin Pill — bütünü tıklanabilir */}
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
        </View>

        {/* Sağ: bildir + kamera kontrolleri */}
        <View style={styles.topControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('safety.report')}
            onPress={openSafetyMenu}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            style={({ pressed }) => [styles.reportControl, pressed ? { opacity: 0.78 } : null]}
          >
            <Ionicons name="flag-outline" size={15} color="rgba(255,255,255,0.92)" />
          </Pressable>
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

      {/* Bakiye uyarıları */}
      {balanceGraceActive ? (
        <View style={styles.graceBanner}>
          <Ionicons name="alert-circle" size={16} color="#F87171" />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body" color="#FECACA" style={{ fontWeight: '700' }}>
              {t('calls.coinGraceTitle')}
            </AppText>
            <AppText variant="small" color="rgba(254,202,202,0.86)">
              {t('calls.coinGraceBody')}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.balanceLowAction')}
            onPress={openCoinShop}
            style={styles.graceAction}
          >
            <AppText variant="small" color={colors.background} style={{ fontWeight: '700' }}>
              {t('calls.balanceLowAction')}
            </AppText>
          </Pressable>
        </View>
      ) : lowBalance && billing?.remainingSeconds !== null ? (
        <View style={styles.lowBalanceBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.warning} />
          <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
            {t('calls.lowBalanceBody', { duration: formatDuration(billing.remainingSeconds, locale) })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.balanceLowAction')}
            onPress={openCoinShop}
            style={styles.graceAction}
          >
            <AppText variant="small" color={colors.background} style={{ fontWeight: '700' }}>
              {t('calls.balanceLowAction')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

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
      {chatOpen ? null : (
        <View style={[styles.bottomInputContainer, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.bottomRow}>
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
          </View>
        </View>
      )}

      {/* Mesaj Overlay - Input'un üstünde. Görüşme sohbeti çağrıya özeldir. */}
      <CallChatOverlay
        peer={peer}
        visible={chatOpen}
        onClose={closeChat}
        onOpen={openChat}
        viewerId={localParticipant.identity}
        messages={chatMessages}
        peerLanguage={chatPeerLanguage}
        translatingIds={chatTranslatingIds}
        onSend={sendChatText}
        onRetry={retryChatText}
        onOpenGift={openGiftSheet}
        canSend={connectionState === ConnectionState.Connected}
      />

      <CallCoinShop
        visible={coinOpen}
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
        visible={giftOpen}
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
  coinPlus: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.coin,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  lowBalanceBanner: {
    zIndex: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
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
  graceBanner: {
    zIndex: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  graceAction: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.coin,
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
