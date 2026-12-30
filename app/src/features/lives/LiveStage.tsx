import { Ionicons } from '@expo/vector-icons';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RoomOptions,
  type TrackPublication,
  type Participant,
} from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { radius, spacing } from '@/constants/theme';
import { trackAction } from '@/features/activity/tracker';
import { fetchCoinWallet } from '@/features/coins/api';
import { CoinBalanceChip } from '@/features/coins/components/CoinBalanceChip';
import type { CoinWallet } from '@/features/coins/types';
import { publishCoinWallet } from '@/features/coins/walletStore';
import { useFeature } from '@/features/featureControls';
import { formatDuration } from '@/features/calls/utils';
import { useCall } from '@/features/calls/CallContext';
import { CallCoinShop } from '@/features/calls/CallCoinShop';
import { useCoinBilling } from '@/features/payments/useCoinBilling';
import { LiveGiftStage } from './LiveGiftStage';
import { GiftSheet } from '@/features/gifts/GiftSheet';
import { useCallSpeechToText } from '@/features/calls/useCallSpeechToText';
import { fetchMyProfile } from '@/features/profile/api';
import { useMyAvatar } from '@/features/profile/avatarStore';
import { displayName } from '@/features/profile/utils';
import { blockUser } from '@/features/safety/api';
import {
  buildChatTranscript,
  newEvidenceToken,
  startLiveEvidence,
} from '@/features/safety/reportEvidence';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  closeLiveRoom,
  endLive,
  fetchLivePkAllowed,
  fetchLiveState,
  heartbeatLive,
  joinLive,
  leaveLive,
  liveErrorMessage,
  liveTokenPublishes,
  setLivePkAllowed,
} from './api';
import { DraggableFloating } from './FloatingBubble';
import { LiveChatOverlay } from './LiveChatOverlay';
import { LiveCoLayer, LiveCoSplit, buildCoPanels, buildPkPanels } from './LiveCoBroadcast';
import {
  dropLiveRoom,
  evictLiveTokens,
  patchLiveLocally,
  resolveLiveToken,
  setMyLive,
} from './liveStore';
import { LivePkLayer } from './LivePkLayer';
import { LivePkSplit } from './LivePkSplit';
import { LiveViewerJoinToast } from './LiveViewerJoinToast';
import { LiveViewerModal } from './LiveViewerModal';
import { useLiveViewerPresence } from './useLiveViewerPresence';
import { LivePrepScreen, LiveStatusChip, PulseRing, type LivePrepStep } from './LivePrep';
import { PulseDot } from '@/components/ui/PulseDot';
import { useLiveChat, type LiveChatMessage, type LiveChatProfile } from './useLiveChat';
import { useLiveCoHost } from './useLiveCoHost';
import { useLiveGifts } from './useLiveGifts';
import { useLivePk } from './useLivePk';
import { usePkOpponent } from './usePkOpponent';
import type { LiveCoBroadcast, LiveEndReason, LivePkBattle, LiveRoom, LiveToken } from './types';
import { isTerminalCall } from '@/features/calls/types';

const DARK_BACKGROUND = '#0B0D10';
// Video üzerindeki tüm yüzen kontroller aynı koyu cam yüzeyi paylaşır.
const GLASS_SURFACE = 'rgba(12,14,22,0.56)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const TOP_SCRIM_COLORS = ['rgba(11,13,16,0.78)', 'rgba(11,13,16,0)'] as const;
const BOTTOM_SCRIM_COLORS = ['rgba(11,13,16,0)', 'rgba(11,13,16,0.8)'] as const;
/** Alt giriş satırındaki kutu ve düğmelerin ortak yüksekliği. */
const INPUT_ROW_HEIGHT = 48;
/**
 * PK pencereli düzeninde ekranın altındaki mesaj penceresinin (güvenli alan
 * hariç) yüksekliği: üst çizgi + iç boşluklar + giriş satırı. PK bloğu bu
 * pencerenin üstünden başlar; iki yükseklik aynı sabitten türer.
 */
const PK_INPUT_WINDOW_CHROME = 1 + spacing.sm + INPUT_ROW_HEIGHT + spacing.md;
/** PK pencereli düzeninde alt mesaj penceresinin üstündeki ince çizgi. */
const PK_INPUT_LINE_COLOR = 'rgba(255,255,255,0.2)';
const TOKEN_MAX_RETRIES = 2;
/**
 * Token isteyenin yeniden denemesi anlamsız hatalar: oda kapanmış, hiç
 * var olmamış ya da izleyici engellenmiş. Bunlar kapıya mesaj olarak yazılır.
 */
const TERMINAL_TOKEN_ERRORS: TranslationKey[] = [
  'live.error.ended',
  'live.error.notFound',
  'live.error.forbidden',
  'live.error.blocked',
];
/** Yayıncı yoklaması: sunucu varlık penceresi 75 saniye, iki atış sığar. */
const HEARTBEAT_MS = 20_000;
/**
 * İzleyici yoklaması daha seyrek: izleyicinin tek işi varlığını tazelemek ve
 * sayacı/skoru almak. 30 saniye, 75 saniyelik pencereye bir kayıp atışta bile
 * iki atış sığdırır; cihaz başına istek yükü ve sunucu maliyeti üçte bir azalır.
 */
const VIEWER_HEARTBEAT_MS = 30_000;
/** Yayıncı odadan düştüğünde izleyicinin sunucuya sorma aralığı. */
const HOST_GONE_POLL_MS = 8_000;
/** Odanın boşalması ile "yayın kapandı" saymak arasındaki tanıma payı. */
const HOST_LEFT_GRACE_MS = 1_500;
/**
 * Yayıncının arka planda dayanabileceği en uzun süre. Kısa arka plana alma
 * (bildirim, arama, sekme değişimi) yayını bozmaz; kamera durur ve dönüşte
 * kaldığı yerden sürer. Uygulama bu süreden uzun kapalı kaldıysa kullanıcı
 * "çıkmış" sayılır: yayın bağlantı kopmasıyla kapanır, yerel durum sıfırlanır.
 * Eşik sunucunun varlık penceresinden (75 sn) kısadır ki kapanış sebebi
 * istemci tarafından yazılır ve askıda yayın kalmaz.
 */
const LIVE_BACKGROUND_GRACE_MS = 45_000;
/**
 * Yayın içi mağaza satın alımında (Google Play / App Store ödeme sayfası)
 * duraklatmanın askıda kalabileceği güvenlik sınırı (ms). Ödeme sayfası bu
 * süreden uzun açık kalırsa normal arka plan davranışı (yayıncı kamerası /
 * izleyici aboneliği duraklatma) geri devreye girer.
 */
const PURCHASE_PAUSE_HOLD_MAX_MS = 180_000;
/**
 * Yayıncının kamerası yayın açma ekranındaki önizlemeden devralınır. Önizleme
 * cihazı tamamen bırakmadan LiveKit aynı kamerayı açmaya çalışırsa yakalama
 * başarısız oluyor; bu yüzden bağlantı kısa bir bekletmeyle kurulur. Ekran bu
 * süreyi "kamera açılıyor" adımıyla gösterdiği için kullanıcı boş beklemez.
 */
const HOST_CAMERA_SETTLE_MS = 350;
/** Düşen bağlantıyı sessizce kaç kez yeniden kurmayı denediğimiz. */
const RECONNECT_MAX = 3;
/** Ses oturumu bu sürede kurulmazsa beklenmez; LiveKit varsayılanla bağlanır. */
const AUDIO_SESSION_FALLBACK_MS = 1_500;
/**
 * Canlı sahnedeki en uzun el sıkışma payı. LiveKit bu sürede odaya giremezse
 * bağlantı "takıldı" sayılır: anahtar yenilenip baştan denenir. Sahnenin
 * "Bağlanıyor" ekranında sonsuza kadar kalmasının tek çaresi kullanıcıdır.
 */
const CONNECT_STALL_MS = 25_000;
/**
 * Token ve bağlantı denemelerinin kısa imzası. Cihazda yaşanan bir düşüşü
 * sunucu logu olmadan görebilmenin tek yolu: olay adı `visitor_events`
 * tablosuna aynen düşer, alanlar kırpılarak gönderilir.
 */
function tokenFailureMeta(error: unknown, key: TranslationKey, liveId: string, host: boolean) {
  const row = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  const message = typeof row?.message === 'string' ? row.message.slice(0, 140) : '';
  return {
    key,
    host,
    live: liveId.slice(0, 8),
    status: typeof row?.status === 'number' ? row.status : 0,
    code: typeof row?.code === 'string' ? row.code.slice(0, 60) : '',
    detail: message.replace(/\s+/g, ' ').trim(),
  };
}

const roomOptions: RoomOptions = {
  // React Native'de tek-PeerConnection modu uzak kamerayı bağlamıyor
  // (livekit/client-sdk-js #1977, #2194): ses gelirken video siyah kalıyor.
  singlePeerConnection: false,
  adaptiveStream: true,
  // Yayıncı tek akış basar; katman geçişi iOS'ta yüzeyi dondurabiliyor.
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
  // 540p / 25 fps yakalama: 720p'ye göre yaklaşık yarı yarıya daha az piksel.
  // Telefon kamerasını ve kodlayıcıyı yormaz (ısınma/pil), bant genişliği ve
  // izleyici çözme yükünü de düşürür; telefon ekranında kalite farkı siliktir.
  videoCaptureDefaults: { resolution: VideoPresets.h540.resolution, facingMode: 'user' },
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

interface LiveStageProps {
  liveId: string;
  /** Ekrandan gelen oda; yoksa sahne kendisi çeker. */
  initialRoom: LiveRoom | null;
  /** Yayıncının kendi yayını mı? (sunucu is_host alanı bunu doğrular) */
  onExit: () => void;
}

/**
 * Canlı yayın sahnesi. Katmanlar tiktok düzeninde: görüntü, karartmalar,
 * sohbet, PK şeridi, kontroller. Bağlantı kurulmadan önce kabuk çizilir,
 * böylece dokunuş ile görüntü arasında yalnızca LiveKit el sıkışması kalır.
 */
export function LiveStage({ liveId, initialRoom, onExit }: LiveStageProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [live, setLive] = useState<LiveRoom | null>(initialRoom);
  const [token, setToken] = useState<LiveToken | null>(null);
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [ended, setEnded] = useState<LiveEndReason | null>(
    initialRoom?.status === 'ended' ? initialRoom.endReason ?? 'host_ended' : null
  );
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [attempt, setAttempt] = useState(0);
  /**
   * Kopa bağlantı yayını bitmiş gibi gösterilmez: durum 'media' cihaz
   * (kamera/mikrofon) hatası, 'drop' ise el sıkışma düştü demek. İkisi de
   * önce yeniden kurulur, kullanıcı ancak denemeler biterse karar verir.
   */
  const [connectionIssue, setConnectionIssue] = useState<'media' | 'drop' | null>(null);
  /** Ses oturumu kurulmadan bağlantı denenmez (iOS'ta ses yolu buna bağlı). */
  const [audioReady, setAudioReady] = useState(false);
  /** Yayıncıda kamera devri: önizleme cihazı bırakmadan LiveKit açmaya geçmez. */
  const [cameraSettled, setCameraSettled] = useState(() => !(initialRoom?.isHost ?? false));
  /** Otomatik denemeler tükendi: bundan sonrası için ekranda düğme gösterilir. */
  const [exhausted, setExhausted] = useState(false);
  const recoveringRef = useRef(false);
  const recoveriesRef = useRef(0);
  /** Sahne kullanıcı kararıyla kapanıyorsa kopma doğrulamaları boşuna yapılır. */
  const leavingRef = useRef(false);
  /**
   * Bu kurulma denemesi LiveKit'e gerçekten ulaştı mı; tıkanma bekçisi ve
   * yolda kalan kopma yoklamaları bunu izler — sağlıklı akış bölünmez.
   */
  const connectedRef = useRef(false);
  /** Kurulma başarı olayı sahne başına bir kez yazılır (yeniden bağlanmalar sayılmaz). */
  const connectedLoggedRef = useRef(false);
  /**
   * Açılışta okunan açık ortak yayın paketi. Sahne yeniden kurulduğunda (konuk
   * daveti kabul edip taze yayın anahtarı alınca) iki yüz hemen görünsün diye
   * iç katmana bir kez tohumlanır; sonrasını Realtime ve kalp atışı taşır.
   */
  const [coSeed, setCoSeed] = useState<LiveCoBroadcast | null>(null);
  /**
   * Açılışta okunan PK eşleşmesi. Yayına maç sürerken giren izleyici ilk
   * kalp atışını beklemeden iki pencereyi görsün diye iç katmana tohumlanır.
   */
  const [pkSeed, setPkSeed] = useState<LivePkBattle | null>(null);

  const isHost = live?.isHost ?? false;
  /**
   * Yayın hakkı: yayıncı kendi odasında, konuk ise kabul edilmiş davettesinde
   * kamera/mikrofon verir. Rol iddiadan değil, Worker'ın anahtarından gelir.
   */
  const canPublish = isHost || liveTokenPublishes(token?.role);
  const endedRef = useRef(ended);
  // Görüşme açıkken yayın odası kurulmaz: LiveKit kamerayı ve ses oturumunu
  // tek yer tutabilir. Görüşme biter bitmez bu kapı kalkar, yayın bağlanır.
  const { call } = useCall();
  // Çalan (kabul bekleyen) görüşme de kamerayı ve sesi tuttuğu için
  // bitmemiş her görüşme kapıyı kurar.
  const callBusy = call !== null && !isTerminalCall(call);

  useEffect(() => {
    endedRef.current = ended;
  }, [ended]);

  // Açılış: token ve oda durumu paralel. İzleyici yoklaması beklenmez;
  // bağlantı zaten başlamış olur.
  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const boot = async (retry: number): Promise<void> => {
      // Ekrandan gelen oda ilk kurulumda yeter; yeniden kurmalarda (örneğin
      // ortak yayın için taze anahtar alınırken) durum sunucudan okunur ki
      // açık ortak yayının iki yüzü de eksiksiz gelsin.
      const roomTask =
        initialRoom && attempt === 0
          ? Promise.resolve({ live: initialRoom, pk: null, co: null })
          : fetchLiveState(liveId);
      const tokenTask = resolveLiveToken(liveId);
      const [roomResult, tokenResult] = await Promise.allSettled([roomTask, tokenTask]);
      if (!active) return;
      // Yeni bir kurulma denemesi başladı: önceki uyarı ekranda kalmasın.
      setConnectionIssue(null);
      connectedRef.current = false;
      recoveringRef.current = false;

      const room = roomResult.status === 'fulfilled' ? roomResult.value?.live ?? null : null;
      if (roomResult.status === 'fulfilled') {
        setCoSeed(roomResult.value?.co ?? null);
        setPkSeed(roomResult.value?.pk ?? null);
      }
      if (room) {
        setLive(room);
        if (room.status === 'ended') {
          setEnded(room.endReason ?? 'host_ended');
          return;
        }
      } else if (!initialRoom) {
        // Oda okunamadı: token denemesinin sonucu beklenmeden kapı gösterilir.
        setFailure('live.error.notFound');
        return;
      }

      if (tokenResult.status === 'fulfilled' && tokenResult.value) {
        setToken(tokenResult.value);
        return;
      }

      /**
       * Hata türü mesajla birlikte belirlenir. Worker 409 `live_not_active`
       * diyorsa oda gerçekten kapanmıştır: yeniden denemek kullanıcıyı
       * "Bağlanıyor"da tutmaktan başka işe yaramaz, yayıncıysa kendi
       * kaydını da düşürürüz ki "Yayın aç" düğmesi geri gelsin.
       */
      const reason = tokenResult.status === 'rejected' ? tokenResult.reason : null;
      const key = reason ? liveErrorMessage(reason) : 'live.error.token';
      trackAction(
        'live_token_failed',
        tokenFailureMeta(reason, key, liveId, room?.isHost ?? initialRoom?.isHost ?? false)
      );
      if (TERMINAL_TOKEN_ERRORS.includes(key)) {
        if (room?.isHost ?? initialRoom?.isHost ?? false) {
          setMyLive(null);
          dropLiveRoom(liveId);
        }
        setFailure(key);
        return;
      }
      if (retry < TOKEN_MAX_RETRIES) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void boot(retry + 1);
        }, retry === 0 ? 900 : 1_800);
        return;
      }
      setFailure(key);
    };

    void boot(0);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [attempt, initialRoom, liveId]);

  // İzleyici yoklaması: odaya bir kez girilir. `live` nesnesi her nefes
  // yanıtıyla yeniden oluştuğu için ona bağlanırsak izleyici aynı odaya
  // defalarca girip çıkar; sayı dalgalanır ve gereksiz istek doğar.
  const joined = live !== null && !live.isHost;
  useEffect(() => {
    if (!joined) return undefined;
    void joinLive(liveId).then((out) => {
      patchLiveLocally(liveId, { viewerCount: out.viewerCount });
    });
    return () => {
      void leaveLive(liveId);
    };
  }, [joined, liveId]);

  // Cüzdan: hediye sepeti ve coin pili aynı kaynağı paylaşır.
  const refreshWallet = useCallback(() => {
    void fetchCoinWallet()
      .then((next) => {
        setWallet(next);
        publishCoinWallet(next);
      })
      .catch(() => undefined);
  }, []);

  // Cüzdan açılışta ve ön plana dönüşte tazelenir. Süreli yoklama YOK:
  // sahne açıkken 30 saniyede bir cüzdan çekmek her izleyicide gereksiz istek
  // ve pil tüketimiydi; harcama/yükleme anları (hediye, coin dükkânı, satın
  // alma) zaten kendi tazelemesini yapar.
  useEffect(() => {
    refreshWallet();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshWallet();
    });
    return () => subscription.remove();
  }, [refreshWallet]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    AudioSession.startAudioSession()
      .catch(() => {
        // Ses oturumu açılamazsa LiveKit varsayılanlarıyla devam edilir.
      })
      .then(() => {
        if (active) setAudioReady(true);
      })
      .finally(() => {
        if (!active) void AudioSession.stopAudioSession().catch(() => undefined);
      });
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, [token]);

  /**
   * Bağlantı, ses oturumu kurulduktan sonra kurulur. Sahne açılırken önizleme
   * kamerası henüz cihazı bırakmamış olabilir; yayıncı için kısa bir devir
   * payı verilir ki ilk yakalama denemesi başarısız olmasın.
   */
  useEffect(() => {
    if (!token || !audioReady || cameraSettled) return undefined;
    const timer = setTimeout(() => setCameraSettled(true), HOST_CAMERA_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [audioReady, cameraSettled, token]);

  /**
   * Ortak yayında kamera hakkı token'da yazar: izleyici olarak girilmiş bir
   * anahtarla yayın açılmaz. Davet kabul edildiğinde önbellek düşürülür, oda
   * baştan kurulur ve Worker daveti görerek 'cohost' hakkıyla yeni anahtar verir.
   */
  const publisherMintRef = useRef(false);
  const publisherMintsRef = useRef(0);
  const needPublisherToken = useCallback(() => {
    if (publisherMintRef.current || leavingRef.current || endedRef.current) return;
    // Yayın hakkı gelmiyorsa iki denemeden sonra zorlanmaz; konuk izleyici kalır.
    if (publisherMintsRef.current >= 2) return;
    publisherMintsRef.current += 1;
    publisherMintRef.current = true;
    evictLiveTokens([liveId]);
    setToken(null);
    setAttempt((value) => value + 1);
    setTimeout(() => {
      publisherMintRef.current = false;
    }, 1500);
  }, [liveId]);
  // Hak geldi: sonraki ortak yayın için deneme hakkı tazelenir.
  useEffect(() => {
    if (canPublish) publisherMintsRef.current = 0;
  }, [canPublish]);

  /**
   * Ses yolu bekçisi: `startAudioSession` bir cihazda takılırsa yayın hiç
   * açılmamış olurdu. Süre dolunca kapı kalkar, LiveKit kendi varsayılan
   * ses yolunu kurar; kullanıcı beklemiş olur ama yayınsız kalmaz.
   */
  useEffect(() => {
    if (!token || audioReady) return undefined;
    const timer = setTimeout(() => setAudioReady(true), AUDIO_SESSION_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [audioReady, token]);

  /**
   * Yayıncının kendi yayını tek kapıdan kapanır: bitir düğmesi, çıkış, LiveKit
   * kopması ya da sahnenin tamamen kapanması. Sunucuya "bitti" denmezse oda
   * izleyicide nefes süresi kadar (75 sn) açık görünmeye devam eder; kart
   * düşmez, "Yayın aç" geri gelmez.
   */
  const finishingRef = useRef(false);
  const hostRef = useRef({
    isHost: initialRoom?.isHost ?? false,
    open: initialRoom?.status !== 'ended',
  });
  useEffect(() => {
    const room = live ?? initialRoom;
    hostRef.current = {
      isHost: room?.isHost ?? false,
      open: !ended && room?.status !== 'ended',
    };
  }, [ended, initialRoom, live]);

  const finishOwnLive = useCallback(
    (reason: LiveEndReason) => {
      if (finishingRef.current) return;
      if (!hostRef.current.isHost || !hostRef.current.open) return;
      finishingRef.current = true;
      setMyLive(null);
      dropLiveRoom(liveId);
      void (async () => {
        await endLive(liveId, reason).catch(() => undefined);
        void closeLiveRoom(liveId);
      })();
    },
    [liveId]
  );

  const markEnded = useCallback(
    (reason: LiveEndReason) => {
      setEnded((current) => current ?? reason);
      dropLiveRoom(liveId);
      if (live?.isHost) finishOwnLive(reason);
    },
    [finishOwnLive, live?.isHost, liveId]
  );

  const handleExit = useCallback(() => {
    leavingRef.current = true;
    finishOwnLive('host_ended');
    onExit();
  }, [finishOwnLive, onExit]);

  /** İç katman yayını kendi kapattığında aynı kapanışı iki kez göndermeyiz. */
  const markClosing = useCallback(() => {
    finishingRef.current = true;
    leavingRef.current = true;
  }, []);

  /**
   * Yeniden kurma: anahtar atılır, sahne bağlantıyı baştan kurar. Kopa bir
   * hatayı yayının bittiği ilan ederek gösterilmez; kullanıcı ancak denemeler
   * tükenirse ekrandaki düğmeyle kendi karar verir.
   */
  const recover = useCallback(
    (kind: 'media' | 'drop') => {
      if (endedRef.current || leavingRef.current || recoveringRef.current) return;
      setConnectionIssue(kind);
      evictLiveTokens([liveId]);
      setToken(null);
      if (recoveriesRef.current >= RECONNECT_MAX) {
        setExhausted(true);
        return;
      }
      recoveriesRef.current += 1;
      setExhausted(false);
      // Kısa bir bekleme: kapanan oturum sunucuda henüz temizleniyor olabilir,
      // aynı anda açılan ikinci el sıkışma eski oturumla çarpışır.
      recoveringRef.current = true;
      setTimeout(() => {
        recoveringRef.current = false;
        setAttempt((value) => value + 1);
      }, 700);
    },
    [liveId]
  );

  /**
   * Koptu sanılan bağlantı: önce sunucuya sorulur. Nefes hem yayıncının
   * varlığını tazeler hem süpürgeyi çalıştırır, böylece yanıt odayı gerçek
   * durumunda verir. "Kapandı" diyorsa yayın gerçekten bitmiştir; diyorsa
   * sorun bizim taraftadır ve yeniden kurulur.
   */
  const failOver = useCallback(() => {
    if (endedRef.current || leavingRef.current || connectedRef.current) return;
    void heartbeatLive(liveId)
      .then((out) => {
        // Yoklama geç kaldıysa ara verildi: ya bağlantı yeniden kuruldu ya
        // kullanıcı sahneyi bıraktı; ikisinde de yeniden kurma gereksiz.
        if (connectedRef.current || leavingRef.current || endedRef.current) return;
        if (!out || out.status === 'ended') {
          markEnded(out?.endReason ?? 'host_ended');
          return;
        }
        recover('drop');
      })
      .catch(() => {
        if (connectedRef.current || leavingRef.current || endedRef.current) return;
        recover('drop');
      });
  }, [liveId, markEnded, recover]);

  /**
   * Yayıncının varlığı token yoluna endeksli olamaz. Kalp atışı LiveKit odası
   * kurulduktan sonraki katmanda dönüyor; bağlantı kurulana kadar hiç yoklama
   * gitmezse `host_seen_at` bayatlar, sunucunun 75 saniyelik varlık penceresi
   * odayı süpürür ve token isteği 409 dönmeye başlar — kullanıcı "Bağlanıyor"
   * ekranında asılı kalır. Sahne açılır açılmaz ve token gelene kadar burada
   * yoklanır; token aldıktan sonra iç katmanın döngüsü devralır.
   */
  const hostRoom = Boolean(live?.isHost ?? initialRoom?.isHost ?? false);
  useEffect(() => {
    if (!hostRoom || token || ended) return undefined;
    let alive = true;
    const keepAlive = () => {
      void heartbeatLive(liveId)
        .then((out) => {
          if (!alive || !out) return;
          if (out.status === 'ended') markEnded(out.endReason ?? 'connection_lost');
        })
        .catch(() => undefined);
    };
    keepAlive();
    const timer = setInterval(keepAlive, HEARTBEAT_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [ended, hostRoom, liveId, markEnded, token]);

  /**
   * Tıkanma bekçisi: LiveKit el sıkışması kurulmazsa ne hata ne kopuş olayı
   * gelir; sahne sessizce "Bağlanıyor"da kalır. Süre dolunca anahtar atılır ve
   * bağlantı baştan kurulur, denemeler tükenirse ekranda kullanıcıya söz geçer.
   */
  useEffect(() => {
    if (!token || !live || ended || connectedRef.current) return undefined;
    const timer = setTimeout(() => {
      if (connectedRef.current || endedRef.current) return;
      trackAction('live_connect_stalled', {
        live: liveId.slice(0, 8),
        host: live?.isHost ?? false,
      });
      recover('drop');
    }, CONNECT_STALL_MS);
    return () => clearTimeout(timer);
  }, [ended, live, liveId, recover, token]);

  // Yayıncı sahneyi hangi yolla bırakırsa bıraksın (Android geri tuşu, kenar
  // kaydırma, bağlantı kurulmadan kapatma) yayın açık kalmaz.
  const finishRef = useRef(finishOwnLive);
  useEffect(() => {
    finishRef.current = finishOwnLive;
  }, [finishOwnLive]);
  useEffect(
    () => () => {
      leavingRef.current = true;
      finishRef.current('host_ended');
    },
    []
  );

  /**
   * Hata, oda elimizde olsa bile gösterilir: önceden yalnızca oda okunamadığında
   * kapı çiziliyordu, token hiç gelmezse ekran sonsuza kadar "Bağlanıyor"da
   * kalıyordu. Token alınmışsa yayına geçilir, hata unutulur.
   */
  if (failure && !token) {
    return (
      <StageGate
        title={t(failure)}
        body={t(failure === 'live.error.ended' ? 'live.endedBody' : 'live.connectHint')}
        actionLabel={t('common.retry')}
        onAction={() => {
          setFailure(null);
          setAttempt((value) => value + 1);
        }}
        onExit={handleExit}
        insetsTop={insets.top}
      />
    );
  }

  if (ended) {
    const stats = {
      viewers: live?.peakViewers || live?.viewerCount || 0,
      coins: live?.giftCoins ?? 0,
    };
    return (
      <StageGate
        title={t(live?.isHost ? 'live.endedYouTitle' : 'live.endedTitle')}
        body={
          live?.isHost
            ? t(ended === 'connection_lost' ? 'live.endedLostBody' : 'live.endedYouBody', stats)
            : t('live.endedBody')
        }
        actionLabel={t('common.back')}
        onAction={handleExit}
        onExit={handleExit}
        insetsTop={insets.top}
        endedReason={ended}
      />
    );
  }

  if (callBusy) {
    return (
      <StageGate
        title={t('live.title')}
        body={t('live.busyCall')}
        actionLabel={t('common.back')}
        onAction={handleExit}
        onExit={handleExit}
        insetsTop={insets.top}
      />
    );
  }

  /**
   * Açılış kapısı: sahne ya da anahtar elimize geçmediyse boş bir "Bağlanıyor"
   * yerine yayının hazırlandığı ekran çizilir. Adım listesi gerçek sırayı
   * söyler — oda, ses yolu, kamera — böylece bekleyen kişi işin sürdüğünü
   * görür, takıldığını sanmaz.
   */
  if (!token || !live || !audioReady || !cameraSettled) {
    const seat = live?.isHost ?? initialRoom?.isHost ?? false;
    const step: LivePrepStep =
      !live || !token ? 'room' : seat ? (audioReady ? 'camera' : 'link') : 'watch';
    return (
      <LivePrepScreen
        room={live ?? initialRoom ?? null}
        isHost={seat}
        step={step}
        notice={
          connectionIssue
            ? {
                title: t(connectionIssue === 'media' ? 'live.prep.mediaTitle' : 'live.prep.dropTitle'),
                body: t(
                  exhausted
                    ? connectionIssue === 'media'
                      ? 'live.prep.mediaFailed'
                      : 'live.prep.dropFailed'
                    : connectionIssue === 'media'
                      ? 'live.prep.mediaRetrying'
                      : 'live.prep.dropRetrying'
                ),
                tone: exhausted ? 'fail' : 'wait',
                ...(exhausted
                  ? {
                      actionLabel: t('common.retry'),
                      onAction: () => {
                        recoveriesRef.current = 0;
                        setExhausted(false);
                        setConnectionIssue(null);
                        setFailure(null);
                        setAttempt((value) => value + 1);
                      },
                    }
                  : null),
              }
            : undefined
        }
        onExit={handleExit}
        insetsTop={insets.top}
      />
    );
  }

  return (
    <LiveKitRoom
      key={`${liveId}:${attempt}`}
      serverUrl={token.url}
      token={token.token}
      connect
      audio={canPublish}
      video={canPublish}
      options={roomOptions}
      onConnected={() => {
        connectedRef.current = true;
        if (!connectedLoggedRef.current) {
          connectedLoggedRef.current = true;
          trackAction('live_connected', {
            live: liveId.slice(0, 8),
            host: live?.isHost ?? false,
          });
        }
        recoveriesRef.current = 0;
        setConnectionIssue(null);
        setExhausted(false);
      }}
      onMediaDeviceFailure={() => recover('media')}
      onError={() => failOver()}
      onDisconnected={() => failOver()}
    >
      <LiveStageInner
        live={live}
        setLive={setLive}
        isHost={isHost}
        canPublish={canPublish}
        coSeed={coSeed}
        pkSeed={pkSeed}
        onNeedPublisherToken={needPublisherToken}
        wallet={wallet}
        onRefreshWallet={refreshWallet}
        onEnded={markEnded}
        onMarkClosing={markClosing}
        onExit={handleExit}
      />
    </LiveKitRoom>
  );
}

interface InnerProps {
  live: LiveRoom;
  setLive: (updater: (current: LiveRoom | null) => LiveRoom | null) => void;
  isHost: boolean;
  /** Bu anahtar kameraya izin veriyor mu (yayıncı veya kabul edilmiş konuk). */
  canPublish: boolean;
  /** Açılışta okunan açık ortak yayın; iki yüzün ilk paketi buradan gelir. */
  coSeed: LiveCoBroadcast | null;
  /** Açılışta okunan PK eşleşmesi; maç sürerken giren izleyiciye ilk paket. */
  pkSeed: LivePkBattle | null;
  /** Konuk daveti kabul edince yayın hakkı için taze anahtar istenir. */
  onNeedPublisherToken: () => void;
  wallet: CoinWallet | null;
  onRefreshWallet: () => void;
  onEnded: (reason: LiveEndReason) => void;
  /** Yayıncı kapanışı üst katmandan yürütür; geri tuşu aynı işi tekrarlamasın. */
  onMarkClosing: () => void;
  onExit: () => void;
}

function LiveStageInner({
  live,
  setLive,
  isHost,
  canPublish,
  coSeed,
  pkSeed,
  onNeedPublisherToken,
  wallet,
  onRefreshWallet,
  onEnded,
  onMarkClosing,
  onExit,
}: InnerProps) {
  const { t, formatNumber, language } = useI18n();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera]);
  const meId = localParticipant.identity ?? null;
  const meAvatarUrl = useMyAvatar(meId);
  const [meName, setMeName] = useState('SIGO');
  const chatOn = useFeature('live.chat');
  const giftOn = useFeature('live.gift');
  const coinShopOn = useFeature('live.coin_shop');
  const pkOn = useFeature('live.pk');
  const coOn = useFeature('live.cobroadcast');
  const cameraOn = useFeature('live.camera');
  const micOn = useFeature('live.mic');

  const [chatOpen, setChatOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [coinOpen, setCoinOpen] = useState(false);
  const [pkPickerOpen, setPkPickerOpen] = useState(false);
  const [viewerListOpen, setViewerListOpen] = useState(false);
  // Yayıncının PK daveti alma tercihi; kapalıyken gelen davet kartı çizilmez.
  const [pkInvitesAllowed, setPkInvitesAllowed] = useState(true);
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const [resumeNonce, setResumeNonce] = useState(0);
  const [suppressTick, setSuppressTick] = useState(0);
  const [videoEpoch, setVideoEpoch] = useState(0);

  /**
   * Yeni izleyici uyarısı yalnızca yayıncıda çalışır: 8 saniyelik yoklama
   * yeni geleni yakalar, kısa uyarı şeridi gösterir ve izleyici düğmesindeki
   * uyarı noktasını yakar. Liste açılınca nokta söner.
   */
  const {
    viewers: liveViewerRows,
    revision: viewerRevision,
    alert: viewerJoinAlert,
    freshIds: freshViewerIds,
    unseenCount: unseenViewerCount,
    markSeen: markViewersSeen,
  } = useLiveViewerPresence({
    liveId: live.liveId,
    enabled: isHost && !ending,
  });

  useEffect(() => {
    if (!viewerListOpen) return;
    markViewersSeen();
  }, [markViewersSeen, unseenViewerCount, viewerListOpen]);

  useEffect(() => {
    if (!meId) return undefined;
    let active = true;
    void fetchMyProfile(meId)
      .then((profile) => {
        if (active) setMeName(displayName(profile) || 'SIGO');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [meId]);

  const remoteTrack = tracks.find(
    (ref) => ref.participant.identity !== localParticipant.identity
  );
  const localTrack = tracks.find((ref) => ref.participant.identity === localParticipant.identity);
  const remotePublication = remoteTrack?.publication as RemoteTrackPublication | undefined;
  const cameraOnScreen = !!remotePublication?.track && remotePublication.isMuted !== true;

  /**
   * Ortak yayında her yüz kendi kimliğiyle aranır. Kendi görüntümüzde kamera
   * düğmesi, karşıdakinde yayınlanan track'in susturulmamış olması söz verir.
   */
  const faceTrack = (identity: string | null) =>
    identity ? tracks.find((ref) => ref.participant.identity === identity) : undefined;
  const faceHasImage = (identity: string | null) => {
    const ref = faceTrack(identity);
    if (!ref || !identity) return false;
    if (identity === localParticipant.identity) return isCameraEnabled;
    const publication = ref.publication as RemoteTrackPublication | undefined;
    return !!publication?.track && publication.isMuted !== true;
  };

  // --- PK -----------------------------------------------------------------
  const pk = useLivePk({ liveId: live.liveId, hostId: live.hostId, meId, enabled: pkOn });

  // Açılışta okunan eşleşme bir kez tohumlanır; canlı kayıt (Realtime) varsa
  // tohum onu ezmez. Sonrasını Realtime ve kalp atışı taşır.
  const pkSeedRef = useRef<string | null>(null);
  const setPkBattle = pk.setBattle;
  const currentPkBattle = pk.battle;
  useEffect(() => {
    if (!pkOn || !pkSeed) return;
    if (pkSeedRef.current === pkSeed.battleId) return;
    pkSeedRef.current = pkSeed.battleId;
    if (!currentPkBattle) setPkBattle(pkSeed);
  }, [currentPkBattle, pkOn, pkSeed, setPkBattle]);

  // PK davet tercihi yayıncı için sunucudan okunur; izleyiciye anlamsız.
  useEffect(() => {
    if (!isHost || !meId) return undefined;
    let alive = true;
    void fetchLivePkAllowed(meId)
      .then((allowed) => {
        if (alive) setPkInvitesAllowed(allowed);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isHost, meId]);

  const disablePkInvites = useCallback(async (): Promise<boolean> => {
    if (!meId) return false;
    setPkInvitesAllowed(false);
    try {
      await setLivePkAllowed(meId, false);
      return true;
    } catch {
      setPkInvitesAllowed(true);
      return false;
    }
  }, [meId]);

  // --- PK: kabul edilen maç iki pencereye bölünür -------------------------
  // PK iki ayrı odanın yarışıdır. Maç etkinken rakip odanın yayıncısına
  // ikinci bir izleyici bağlantısı açılır; rakip görüntüsü oradan gelir.
  // Maç bitince, rakip yayından çıkınca ya da uygulama arka plana düşünce
  // bağlantı düşer, paneller boşalır ve sahne tek yüz tam ekrana döner.
  const pkBattle = pkOn && pk.battle?.status === 'active' ? pk.battle : null;
  // PK iki kişiliktir: eşleşme (davet/maç/sonuç) ya da bekleyen gelen davet
  // varken üçüncü kişi yüzeyleri (ortak yayın daveti, konuk katmanı) kapanır.
  const pkEngaged = pkOn && (pk.battle !== null || pk.incoming !== null);
  const pkCardOpen = pkOn && pk.battle !== null;
  const pkLocalIsA = pkBattle ? pkBattle.roomA === live.liveId : true;
  const pkOpponentRaw = pkBattle ? (pkLocalIsA ? pkBattle.roomB : pkBattle.roomA) : null;
  const pkOpponentLiveId =
    pkOpponentRaw && pkOpponentRaw !== live.liveId ? pkOpponentRaw : null;
  const pkOpponentHostId = pkBattle ? (pkLocalIsA ? pkBattle.hostB : pkBattle.hostA) : null;
  const pkOpponent = usePkOpponent({
    liveId: pkOpponentLiveId,
    hostId: pkOpponentHostId,
    enabled: appActive && pkBattle !== null,
  });
  const pkPanels = useMemo(
    () =>
      buildPkPanels({
        battle: pkBattle,
        liveId: live.liveId,
        meId,
        localTrack: faceTrack(live.hostId),
        opponentTrack: pkOpponent.trackRef,
        localCameraOff: !faceHasImage(live.hostId),
        opponentCameraOff: pkOpponent.cameraOff,
      }),
    // faceTrack/faceHasImage her renderde yenidir; izlenen değerler aşağıdadır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isCameraEnabled, live.hostId, live.liveId, meId, pkBattle, pkOpponent.cameraOff, pkOpponent.trackRef, tracks]
  );
  const pkRivalPanel = pkPanels.length === 2 ? pkPanels[1] : null;

  // PK pencereli düzeni: iki yatay pencere üst üste, altında birleşik mesaj
  // penceresi. Alt çubuk gizliyken (sohbet açık ya da giriş kapalı) blok
  // ekranın dibine uzanır.
  const pkWindowed = pkPanels.length === 2;
  const inputBarHidden = chatOpen || (!chatOn && !micOn && !(giftOn && !isHost));
  const pkBlockBottom =
    pkWindowed && !inputBarHidden ? insets.bottom + PK_INPUT_WINDOW_CHROME : 0;

  // --- Sohbet -------------------------------------------------------------
  const markChatReadRef = useRef<() => void>(() => {});
  const openChat = useCallback(() => {
    if (!chatOn) return;
    markChatReadRef.current();
    setChatOpen(true);
  }, [chatOn]);
  const closeChat = useCallback(() => {
    markChatReadRef.current();
    setChatOpen(false);
  }, []);

  const {
    messages: chatMessages,
    profiles: chatProfiles,
    unread: chatUnread,
    peekId: chatPeekId,
    translatingIds: chatTranslatingIds,
    send: sendChatText,
    retry: retryChatText,
    appendGift: appendChatGift,
    markRead: markChatRead,
  } = useLiveChat({
    liveId: live.liveId,
    room,
    // PK eşi: rakip odanın sohbeti de aynı listeye düşer (çapraz oda sohbeti).
    relayRoom: pkOpponent.room,
    relayLiveId: pkOpponentLiveId,
    viewerId: meId,
    viewerName: meName,
    viewerAvatarUrl: meAvatarUrl,
    language,
    open: chatOpen,
  });

  useEffect(() => {
    markChatReadRef.current = markChatRead;
  }, [markChatRead]);

  /**
   * Şikayet anında yayın sohbetinin dökümü bu son değerlerden çıkarılır:
   * güvenlik menüsü geri çağrısı sohbet her mesajda yeniden kurulmasın.
   */
  const liveEvidenceRef = useRef<{
    messages: LiveChatMessage[];
    profiles: Record<string, LiveChatProfile>;
  }>({ messages: [], profiles: {} });
  useEffect(() => {
    liveEvidenceRef.current = { messages: chatMessages, profiles: chatProfiles };
  }, [chatMessages, chatProfiles]);

  // --- Sesle yazma (yayında ücretsiz) -------------------------------------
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
    toggle: toggleSpeech,
    cancel: cancelSpeech,
  } = useCallSpeechToText({
    callId: live.liveId,
    enabled: appActive && connectionState === ConnectionState.Connected,
    onSend: sendSpokenChat,
  });
  useEffect(() => {
    if (!chatOpen && speechListening) cancelSpeech();
  }, [cancelSpeech, chatOpen, speechListening]);

  // --- Hediyeler ----------------------------------------------------------
  const {
    current: currentGift,
    combo: currentGiftCombo,
    sending: giftSending,
    sendGift,
    dismiss: dismissGift,
  } = useLiveGifts({
    liveId: live.liveId,
    // PK sürerken rakip odanın hediye akışı da dinlenir: iki pencere aynı anda görür.
    relayLiveId: pkOpponentLiveId,
    connected: connectionState === ConnectionState.Connected,
    onGift: appendChatGift,
  });

  const openGiftSheet = useCallback(() => {
    // Yayıncı kendine hediye gönderemez; hediye yüzeyi yalnızca izleyicide açılır.
    if (!giftOn || isHost) return;
    onRefreshWallet();
    setGiftOpen(true);
  }, [giftOn, isHost, onRefreshWallet]);

  const handleGiftSend = useCallback(
    async (giftId: string, quantity: number, targetUserId?: string | null) => {
      if (isHost) return;
      // Yüz seçilmemişse sunucu ödülleri iki yayıncı arasında yarı yarıya böler.
      await sendGift(giftId, quantity, targetUserId ?? null);
      onRefreshWallet();
    },
    [isHost, onRefreshWallet, sendGift]
  );

  const play = useCoinBilling({
    onCredited: onRefreshWallet,
    onError: () => undefined,
  });

  const openCoinShop = useCallback(() => {
    if (!coinShopOn) return;
    setCoinOpen(true);
    onRefreshWallet();
  }, [coinShopOn, onRefreshWallet]);

  // --- Ortak yayın: aynı odada ikinci yüz ---------------------------------
  const co = useLiveCoHost({
    liveId: live.liveId,
    hostId: live.hostId,
    meId,
    enabled: coOn,
    candidatesOpen: viewerListOpen && isHost && coOn,
  });
  const coActive = co.active;
  // PK sürerken (ya da daveti beklerken) ikinci yüz PK rakibidir; ortak yayın
  // yüzeyi tamamen susar. Üçüncü kişi aynı anda ekranda görünemez.
  const coShown = coActive && !pkEngaged;

  /**
   * İzleyici listesi sağ üstteki tek kapıdır; ortak yayın daveti de bu
   * listeden verilir (eski "Odadakiler" düğmesi listeyle aynı kişileri
   * gösterdiği için kaldırıldı). Açılışta adaylar tazelenir ki davet düğmesi
   * güncel izleyicileri görsün.
   */
  const openViewerList = useCallback(() => {
    markViewersSeen();
    if (isHost && coOn && !coActive && !co.outgoing && !pkEngaged) {
      void co.refreshCandidates();
    }
    setViewerListOpen(true);
  }, [co, coActive, coOn, isHost, markViewersSeen, pkEngaged]);

  // Açılışta okunan paket bir kez tohumlanır; sonrası Realtime ve kalp atışı.
  const coSeedRef = useRef<string | null>(null);
  const setCo = co.setCo;
  useEffect(() => {
    if (!coOn || !coSeed) return;
    const key = `${live.liveId}:${coSeed.cobroadcastId}`;
    if (coSeedRef.current === key) return;
    coSeedRef.current = key;
    setCo(coSeed);
  }, [coOn, coSeed, live.liveId, setCo]);

  /**
   * Daveti kabul eden konuk odaya izleyici anahtarıyla girmiş olabilir; yayın
   * hakkı token'da yazılı olduğu için kamera o anahtarla açılamaz. Taze anahtar
   * istenir, oda ikinci yayıncı gibi baştan kurulur.
   */
  useEffect(() => {
    if (!coActive || coActive.guestId !== meId || canPublish) return;
    onNeedPublisherToken();
  }, [canPublish, coActive, meId, onNeedPublisherToken]);

  // İki yüzde hediye kimi kazanacağını seçer: tek yüzse seçim gösterilmez.
  // PK sürerken iki yüz rakip odalardadır; seçim yoksa sunucu yarı yarıya böler.
  const giftTargets = useMemo(() => {
    if (pkBattle && pkOpponentHostId) {
      const localHostId = pkLocalIsA ? pkBattle.hostA : pkBattle.hostB;
      const localName =
        (pkLocalIsA ? pkBattle.hostAName : pkBattle.hostBName) ||
        live.host?.displayName ||
        t('common.user');
      const localAvatar =
        (pkLocalIsA ? pkBattle.hostAAvatar : pkBattle.hostBAvatar) ??
        live.host?.avatarUrl ??
        null;
      return [
        {
          userId: localHostId,
          name: localName,
          tag: t('live.coHost'),
          avatarUrl: localAvatar,
        },
        {
          userId: pkOpponentHostId,
          name: (pkLocalIsA ? pkBattle.hostBName : pkBattle.hostAName) || t('common.user'),
          tag: t('live.pk'),
          avatarUrl: pkLocalIsA ? pkBattle.hostBAvatar : pkBattle.hostAAvatar,
        },
      ].filter((item) => item.userId !== meId);
    }
    if (!coShown) return null;
    return [
      {
        userId: live.hostId,
        name: coActive.hostName || live.host?.displayName || t('common.user'),
        tag: t('live.coHost'),
        avatarUrl: coActive.hostAvatar ?? live.host?.avatarUrl ?? null,
      },
      {
        userId: coActive.guestId,
        name: coActive.guestName || live.cohost?.displayName || t('common.user'),
        tag: t('live.coGuest'),
        avatarUrl: coActive.guestAvatar ?? live.cohost?.avatarUrl ?? null,
      },
    ].filter((item) => item.userId !== meId);
  }, [
    coActive,
    coShown,
    live.cohost,
    live.host,
    live.hostId,
    meId,
    pkBattle,
    pkLocalIsA,
    pkOpponentHostId,
    t,
  ]);

  const coPanels = useMemo(
    () =>
      buildCoPanels({
        live,
        co: coActive,
        meId,
        hostTrack: faceTrack(live.hostId),
        guestTrack: faceTrack(coActive?.guestId ?? null),
        hostCameraOff: !faceHasImage(live.hostId),
        guestCameraOff: !faceHasImage(coActive?.guestId ?? null),
      }),
    // faceTrack/faceHasImage her renderde yenidir; izlenen değerler aşağıdadır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coActive, isCameraEnabled, live, meId, tracks]
  );

  // --- Yoklama: varlık, izleyici sayısı ve eşleşme skoru ------------------
  // Yayıncının LiveKit odasından düşmesi izleyici için en hızlı "yayın bitti"
  // işaretidir. Sunucu nefes süpürgesi 75 saniyeyi bulabildiği için izleyici
  // odanın boşaldığı anda sunucuya sorar ve cevabı hızlı aralıkla tekrarlar;
  // böylece pencere donmuş kare olarak ekranda asılı kalmaz.
  const [hostGone, setHostGone] = useState(false);
  const syncPkBattle = pk.syncBattle;
  const syncCo = co.syncCo;
  useEffect(() => {
    let cancelled = false;
    const beat = async () => {
      const out = await heartbeatLive(live.liveId);
      if (cancelled || !out) return;
      if (out.status === 'ended') {
        onEnded(out.endReason ?? 'host_ended');
        return;
      }
      // İzleyici sayısı değişmediyse yeni nesne üretilmez; sahne her nefeste
      // baştan çizilmez (boşa JS işi ve ısınma).
      setLive((current) => {
        if (!current || current.viewerCount === out.viewerCount) return current;
        return { ...current, viewerCount: out.viewerCount };
      });
      patchLiveLocally(live.liveId, { viewerCount: out.viewerCount });
      // Sunucu eşleşmeyi bıraktıysa bekleyen davet/maç şeridi de düşer;
      // bitmiş maçın sonucu kullanıcı kapatana kadar kalır.
      syncPkBattle(out.pk);
      // Ortak yayın süresi dolduysa veya öte tarafta kapandıysa panel düşer.
      syncCo(out.co);
    };
    if (hostGone) void beat();
    // Açılışta da hemen bir yoklama: maç ya da ortak yayın sürerken sahneye
    // giren izleyici ilk turu beklemeden iki pencereyi ve güncel skoru görsün.
    else void beat();
    const beatMs = hostGone ? HOST_GONE_POLL_MS : isHost ? HEARTBEAT_MS : VIEWER_HEARTBEAT_MS;
    const timer = setInterval(beat, beatMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [hostGone, isHost, live.liveId, onEnded, setLive, syncCo, syncPkBattle]);

  // Oda boşaldı mı? Yalnızca bağlantı kurulduktan sonra sorulur; ilk
  // saniyelerde katılımcı listesi dolmadan yayın bitmiş sanılmasın.
  useEffect(() => {
    if (isHost) return undefined;
    if (connectionState !== ConnectionState.Connected) return undefined;
    let settle: ReturnType<typeof setTimeout> | null = null;
    const clearSettle = () => {
      if (settle) clearTimeout(settle);
      settle = null;
    };
    const evaluate = () => {
      clearSettle();
      if (room.remoteParticipants.size > 0) {
        setHostGone(false);
        return;
      }
      // Kısa tanıma payı: anlık şebeke dalgalanmasında yayın sürebilir.
      settle = setTimeout(() => {
        settle = null;
        if (room.remoteParticipants.size === 0) setHostGone(true);
      }, HOST_LEFT_GRACE_MS);
    };
    room.on(RoomEvent.ParticipantConnected, evaluate);
    room.on(RoomEvent.ParticipantDisconnected, evaluate);
    room.on(RoomEvent.Reconnected, evaluate);
    evaluate();
    return () => {
      clearSettle();
      room.off(RoomEvent.ParticipantConnected, evaluate);
      room.off(RoomEvent.ParticipantDisconnected, evaluate);
      room.off(RoomEvent.Reconnected, evaluate);
    };
  }, [connectionState, isHost, room]);

  // --- Arka plan / ön plan ------------------------------------------------
  // Yayıncı: kamera durur, ses devam eder. İzleyici: uzak track aboneliği
  // askıya alınır; dönüşte aynı akış kaldığı yerden sürer.
  const isCameraEnabledRef = useRef(isCameraEnabled);
  useEffect(() => {
    isCameraEnabledRef.current = isCameraEnabled;
  }, [isCameraEnabled]);
  const cameraBeforeBackgroundRef = useRef(false);
  const backgroundPauseRef = useRef(false);
  // Yayın içi mağaza satın alımı ödeme sayfası uygulamayı kısa süre
  // duraklatır (Android'de AppState 'background'). Bu gerçek bir arka plana
  // dönüş değildir; bu sırada yayıncı kamerası ve izleyici aboneliği
  // duraklatılmaz, aksi halde satın alma sırasında görüntü kaybolur.
  // Uygulama ön plana dönünce ya da güvenlik sınırında normal davranışa dönülür.
  const purchaseHoldRef = useRef(false);
  const purchaseSuppressRef = useRef(false);
  const purchaseHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beginPurchasePauseHold = useCallback(() => {
    purchaseHoldRef.current = true;
    if (purchaseHoldTimerRef.current) clearTimeout(purchaseHoldTimerRef.current);
    purchaseHoldTimerRef.current = setTimeout(() => {
      purchaseHoldTimerRef.current = null;
      purchaseHoldRef.current = false;
      if (!purchaseSuppressRef.current) return;
      purchaseSuppressRef.current = false;
      // Ödeme sayfası güvenlik sınırını aştı: uygulama hâlâ ön planda değilse
      // normal arka plan duraklatması devreye girer.
      if (AppState.currentState !== 'active') setSuppressTick((tick) => tick + 1);
    }, PURCHASE_PAUSE_HOLD_MAX_MS);
  }, []);
  const endPurchasePauseHold = useCallback(() => {
    purchaseHoldRef.current = false;
    if (purchaseHoldTimerRef.current) {
      clearTimeout(purchaseHoldTimerRef.current);
      purchaseHoldTimerRef.current = null;
    }
  }, []);
  useEffect(
    () => () => {
      if (purchaseHoldTimerRef.current) clearTimeout(purchaseHoldTimerRef.current);
    },
    []
  );

  // iOS: Metal yüzeyi ön plana dönüşte donuk kalabiliyor; abone olma ve
  // kamera olaylarında kısa gecikmelerle yeniden monte edilir.
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const refresh = (delay: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        setVideoEpoch((value) => value + 1);
      }, delay);
      timers.add(timer);
    };
    const onSubscribed = (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: Participant
    ) => {
      if (track.source !== Track.Source.Camera) return;
      if (participant.identity === localParticipant.identity) return;
      refresh(300);
      refresh(1_200);
    };
    const onCameraChanged = (publication: TrackPublication, participant: Participant) => {
      if (publication.source !== Track.Source.Camera) return;
      if (participant.identity === localParticipant.identity) return;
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
  }, [localParticipant.identity, room]);

  useEffect(() => {
    if (appActive) {
      if (!backgroundPauseRef.current) {
        // Bastırılmış geçişte (mağaza ödeme sayfası) kamera hiç kapatılmamış
        // olabilir; sistem kesintisi parçayı "ended" bırakmışsa ön plana
        // dönüşte kurtarılır.
        if (isHost && isCameraEnabledRef.current) {
          const cameraTrack = localParticipant.getTrackPublication(Track.Source.Camera)?.track;
          if (cameraTrack && cameraTrack.mediaStreamTrack?.readyState === 'ended') {
            void cameraTrack.restartTrack().catch(() => undefined);
          }
        }
        return undefined;
      }
      backgroundPauseRef.current = false;
      if (isHost) {
        if (!cameraBeforeBackgroundRef.current) return undefined;
        const timer = setTimeout(() => {
          void (async () => {
            try {
              await localParticipant.setCameraEnabled(true);
            } catch {
              // Aşağıdaki yeniden başlatma devralır.
            }
            const publication = localParticipant.getTrackPublication(Track.Source.Camera);
            const cameraTrack = publication?.track;
            if (cameraTrack && cameraTrack.isMuted) {
              try {
                await cameraTrack.restartTrack();
              } catch {
                // Son çare sessiz kalmak; kullanıcı kamera düğmesiyle açabilir.
              }
            }
          })();
        }, 120);
        return () => clearTimeout(timer);
      }
      // Abonelik geri alma: görüntü kaldığı yerden devam eder.
      remotePublication?.setSubscribed(true);
      return undefined;
    }
    // Satın alma (mağaza ödeme sayfası) sırasında yayın duraklatılmaz.
    if (purchaseSuppressRef.current) return undefined;
    if (!backgroundPauseRef.current) {
      cameraBeforeBackgroundRef.current = isCameraEnabledRef.current;
    }
    backgroundPauseRef.current = true;
    if (isHost) {
      if (isCameraEnabledRef.current) {
        void localParticipant.setCameraEnabled(false).catch(() => undefined);
      }
      return undefined;
    }
    // Yayıncı izlerken kendi akışını kapatmak yayını bitirir; izleyicide
    // yalnızca abonelik askıya alınır.
    remotePublication?.setSubscribed(false);
    return undefined;
  }, [appActive, isHost, localParticipant, remotePublication, suppressTick]);

  // --- Kontroller ---------------------------------------------------------
  const toggleMicrophone = useCallback(() => {
    void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => undefined);
  }, [isMicrophoneEnabled, localParticipant]);

  const toggleCamera = useCallback(() => {
    void localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => undefined);
  }, [isCameraEnabled, localParticipant]);

  const flipCamera = useCallback(async () => {
    if (flipping) return;
    setFlipping(true);
    try {
      const devices = await Room.getLocalDevices('videoinput');
      if (devices.length > 1) {
        const currentId = room.getActiveDevice('videoinput');
        const currentIndex = devices.findIndex((device) => device.deviceId === currentId);
        const next = devices[(currentIndex + 1) % devices.length];
        if (next) await room.switchActiveDevice('videoinput', next.deviceId);
      }
    } catch {
      // Cihaz değişimi başarısız olursa mevcut kamera devam eder.
    } finally {
      setFlipping(false);
    }
  }, [flipping, room]);

  const requestEnd = useCallback(() => {
    if (ending) return;
    setConfirmEnd(true);
  }, [ending]);

  /**
   * Yayını kapatır ve her yeri sıfırlar: sunucu kaydı, worker odası, bellek
   * ve "benim yayınım" işaretinde hiç iz kalmaz. Sebeb dışarıdan gelir ki
   * düğme ile uygulama kapanması aynı yolu kullansın.
   */
  const closeLive = useCallback(
    async (reason: LiveEndReason) => {
      setConfirmEnd(false);
      setEnding(true);
      try {
        const closed = await endLive(live.liveId, reason);
        // Kapanış sunucuya ulaştı: sahne kapanırken aynı iş yeniden denenmez.
        onMarkClosing();
        setLive(() => closed);
        void closeLiveRoom(live.liveId);
        setMyLive(null);
        dropLiveRoom(live.liveId);
        onEnded(reason);
      } catch {
        setEnding(false);
        onExit();
      }
    },
    [live.liveId, onEnded, onExit, onMarkClosing, setLive]
  );

  const confirmEndLive = useCallback(() => {
    void closeLive('host_ended');
  }, [closeLive]);

  // --- Arka plan / ön plan ------------------------------------------------
  // Tek dinleyici: appActive'yi besler, ön plana dönüşü iOS'a bildirir ve
  // uygulama gerçekten kapatıldıysa yayını sonlandırır. setState çağrıları
  // abonelik geri çağrısında olduğu için render akışına dokunmaz.
  // Uygulama tamamen öldürüldüğünde bu dinleyici hiç çalışmaz; orada devreye
  // sunucunun süpürgesi girer ve yayıncının son nefesinden sonra yayın
  // 'connection_lost' ile kapanır.
  const backgroundedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') {
        // Mağaza ödeme sayfası açılırken kısa duraklama: yayın duraklatılmaz
        // ve uygulama arka plana çıkmış sayılmaz (kapanış sayacı başlamaz).
        if (purchaseHoldRef.current || purchaseSuppressRef.current) {
          purchaseSuppressRef.current = true;
          setAppActive(false);
          return;
        }
        backgroundedAtRef.current = Date.now();
        setAppActive(false);
        return;
      }
      // Satın alma sırasında askıya alınan duraklatma ön plana dönüşte
      // (kısa kuyrukla) serbest bırakılır.
      if (purchaseSuppressRef.current) {
        purchaseSuppressRef.current = false;
      }
      endPurchasePauseHold();
      setAppActive(true);
      if (Platform.OS === 'ios') setResumeNonce((value) => value + 1);
      const startedAt = backgroundedAtRef.current;
      backgroundedAtRef.current = null;
      // Kısa arka plana almalar yayını bölmez; eşikten uzun süre kapalı
      // kalan yayıncı uygulamadan çıkmış sayılır ve yayın tek tuşla
      // kapandığı yoldan geçer: sunucu, oda, bellek, hepsi sıfırlanır.
      if (isHost && startedAt !== null && Date.now() - startedAt >= LIVE_BACKGROUND_GRACE_MS) {
        void closeLive('connection_lost');
      }
    });
    return () => subscription.remove();
  }, [closeLive, endPurchasePauseHold, isHost]);

  // Satın alma akışı sonuçlandıysa (başarı/iptal/hata) ve uygulama ön plandaysa
  // ödeme sayfası hiç açılmamış olabilir: askı burada bırakılır ki sonraki
  // gerçek arka plan geçişi yayını normal şekilde duraklatsın. Uygulama hâlâ
  // ön planda değilse askıyı ön plana dönüşte AppState dinleyicisi kaldırır.
  const purchaseErrorVersion = play.errorEvent?.version ?? 0;
  useEffect(() => {
    if (play.buyingCode === null && AppState.currentState === 'active') {
      endPurchasePauseHold();
    }
  }, [endPurchasePauseHold, play.buyingCode, purchaseErrorVersion]);

  const openSafetyMenu = useCallback(() => {
    if (isHost) return;
    Alert.alert(t('calls.safetyTitle'), undefined, [
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: () => {
          void blockUser(live.hostId)
            .then(() => Alert.alert(t('safety.blockSuccess')))
            .catch(() => Alert.alert(t('common.error'), t('errors.unknown')));
          onExit();
        },
      },
      {
        text: t('safety.report'),
        onPress: () => {
          // Ekran görüntüsü ve sohbet dökümü arka planda toplanmaya başlar;
          // yönetici, yayın kapansa ya da silinse bile şikayet kaydında görür.
          const token = newEvidenceToken();
          const { messages, profiles } = liveEvidenceRef.current;
          startLiveEvidence(token, {
            chat: buildChatTranscript(messages, profiles),
            screenshotLabel: t('safety.report'),
          });
          // Yayın ekranı rapor ekranının altında kalmasın: doğrudan geçiş.
          router.replace({
            pathname: '/report/[userId]',
            params: {
              userId: live.hostId,
              contentType: 'live_stream',
              contentId: live.liveId,
              evidence: token,
              surface: 'live_stage',
            },
          });
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }, [isHost, live.hostId, live.liveId, onExit, router, t]);

  // Geri tuşu en üstteki kartı kapatır: PK seçici, coin mağazası, hediye, sohbet.
  useEffect(() => {
    if (!pkPickerOpen && !coinOpen && !giftOpen && !chatOpen && !viewerListOpen) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (viewerListOpen) setViewerListOpen(false);
      else if (pkPickerOpen) setPkPickerOpen(false);
      else if (coinOpen) {
        setCoinOpen(false);
        onRefreshWallet();
      } else if (giftOpen) setGiftOpen(false);
      else if (chatOpen) setChatOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [chatOpen, coinOpen, giftOpen, onRefreshWallet, pkPickerOpen, viewerListOpen]);

  const viewers = live.viewerCount;
  const balance = wallet?.totalCoins ?? null;
  // Bağlantı kurulmadan görüntü akması beklenmez; boş kare yerine neyin
  // beklendiği söylenir. Yayıncıda bu ifade kameranın açılması, izleyicide
  // akışın gelmesi demektir.
  const linked = connectionState === ConnectionState.Connected;
  // Sunucu başlık yazılmamışsa yayıncı adını başlık yapar; şeritte aynı
  // metni iki kez göstermemek için otomatik başlık ayıklanır.
  const hostName = live.host?.displayName ?? '';
  const streamTitle = live.title && live.title !== hostName ? live.title : '';
  const streamDescription = live.description?.trim() ?? '';
  const giftTotal = useMemo(() => formatNumber(live.giftCoins), [formatNumber, live.giftCoins]);

  return (
    <View style={styles.fullStage}>
      {/* Katman 1: görüntü — PK'da iki yatay pencere üst üste tek blokta;
          ortak yayında iki yüz; tek yüzde tam ekran */}
      {pkWindowed ? (
        <LivePkSplit
          panels={pkPanels}
          resumeNonce={resumeNonce}
          videoEpoch={videoEpoch}
          top={insets.top + spacing.sm}
          bottom={pkBlockBottom}
        />
      ) : coShown && coPanels.length === 2 ? (
        <LiveCoSplit panels={coPanels} resumeNonce={resumeNonce} videoEpoch={videoEpoch} />
      ) : isHost ? (
        isCameraEnabled && localTrack ? (
          <VideoTrack
            trackRef={localTrack}
            key={`local:${localTrack.publication?.trackSid ?? 'local'}:${resumeNonce}:${videoEpoch}`}
            style={styles.video}
            objectFit="cover"
            mirror
            zOrder={0}
          />
        ) : (
          <View style={styles.fallback} pointerEvents="none">
            {linked ? (
              <Ionicons name="videocam-off" size={42} color="rgba(255,255,255,0.6)" />
            ) : (
              <PulseRing color="rgba(255,255,255,0.45)" size={92}>
                <Ionicons name="videocam" size={40} color="rgba(255,255,255,0.7)" />
              </PulseRing>
            )}
            <LiveStatusChip
              label={t(linked ? 'calls.cameraOff' : 'live.prep.cameraWait')}
              tone={linked ? 'idle' : 'wait'}
            />
          </View>
        )
      ) : cameraOnScreen && remoteTrack ? (
        <VideoTrack
          trackRef={remoteTrack}
          key={`${remoteTrack.publication?.trackSid ?? 'remote'}:${resumeNonce}:${videoEpoch}`}
          style={styles.video}
          objectFit="cover"
          mirror={false}
          zOrder={0}
        />
      ) : (
        <View style={styles.fallback} pointerEvents="none">
          <PulseRing color="rgba(255,255,255,0.35)" size={132}>
            <Avatar
              uri={live.host?.avatarUrl ?? null}
              name={live.host?.displayName ?? null}
              userId={live.hostId}
              size={112}
            />
          </PulseRing>
          <LiveStatusChip
            label={t(linked ? 'live.hostCameraOff' : 'live.prep.videoWait')}
            tone={linked ? 'idle' : 'wait'}
          />
        </View>
      )}

      {/* Katman 2: karartmalar — PK pencereli düzeninde alt karartma yoktur;
          alt bölge kendi cam mesaj penceresini taşır. */}
      <LinearGradient
        colors={TOP_SCRIM_COLORS}
        style={[styles.scrimTop, { height: insets.top + 176 }]}
        pointerEvents="none"
      />
      {pkWindowed ? null : (
        <LinearGradient colors={BOTTOM_SCRIM_COLORS} style={styles.scrimBottom} pointerEvents="none" />
      )}

      {/* Yayıncı odadan düştü: izleyici donmuş kareyle baş başa bırakılmaz,
          sunucu kapanışı doğrulayana dek kısa bir şerit beklediğini söyler. */}
      {hostGone ? (
        <View style={[styles.hostAway, { top: insets.top + 126 }]} pointerEvents="none">
          <PulseDot size={8} color="#FCA5A5" />
          <AppText variant="caption" color="#FFFFFF">
            {t('live.hostAway')}
          </AppText>
        </View>
      ) : null}

      {/* Katman 3: sohbet kapalıyken boşluğa dokunmak kartı açar */}
      {chatOn && !chatOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calls.chatToggle')}
          onPress={openChat}
          style={styles.tapLayer}
        />
      ) : null}

      {/* Katman 4: üst şerit */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]} pointerEvents="box-none">
        <View style={styles.headerLeft} pointerEvents="box-none">
          <View style={styles.hostPill} pointerEvents="box-none">
            <Avatar
              uri={live.host?.avatarUrl ?? null}
              name={live.host?.displayName ?? null}
              userId={live.hostId}
              size={38}
            />
            {pkRivalPanel ? (
              /* PK'da rakip yayıncının resmi aynı yığına biner; PK önceliklidir. */
              <View style={styles.coStack} pointerEvents="none">
                <Avatar
                  uri={pkRivalPanel.avatarUrl}
                  name={pkRivalPanel.name}
                  userId={pkRivalPanel.userId}
                  size={30}
                />
              </View>
            ) : coShown ? (
              /* İkinci yüzün resmi yayıncının kartına biner: oda tek, yüz iki. */
              <View style={styles.coStack} pointerEvents="none">
                <Avatar
                  uri={coActive.guestAvatar || live.cohost?.avatarUrl || null}
                  name={coActive.guestName || live.cohost?.displayName || null}
                  userId={coActive.guestId}
                  size={30}
                />
              </View>
            ) : null}
            <View style={styles.hostInfo}>
              <View style={styles.nameRow}>
                <AppText
                  variant="heading"
                  color="#FFFFFF"
                  numberOfLines={1}
                  style={styles.hostName}
                >
                  {live.host?.displayName ?? t('common.user')}
                </AppText>
                {live.host?.verified ? <VerifiedBadge size={13} /> : null}
                <View style={styles.liveTag}>
                  <PulseDot size={4} color="#FFFFFF" />
                  <AppText variant="small" color="#FFFFFF" style={styles.liveTagText}>
                    {t('live.badge')}
                  </AppText>
                </View>
              </View>
              <View style={styles.metaRow}>
                <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.78)" />
                <LiveDuration startedAt={live.startedAt} active={appActive} />
                {pkBattle ? (
                  <>
                    <View style={styles.metaDot} />
                    <View style={styles.liveTag}>
                      <Ionicons name="thunderstorm" size={10} color="#FFFFFF" />
                      <AppText variant="small" color="#FFFFFF" style={styles.liveTagText}>
                        {t('live.pk')}
                      </AppText>
                    </View>
                  </>
                ) : coShown ? (
                  <>
                    <View style={styles.metaDot} />
                    <View style={styles.liveTag}>
                      <Ionicons name="people" size={10} color="#FFFFFF" />
                      <AppText variant="small" color="#FFFFFF" style={styles.liveTagText}>
                        {t('live.co')}
                      </AppText>
                    </View>
                  </>
                ) : null}
              </View>
            </View>
          </View>

          {!pkCardOpen && (streamTitle || streamDescription) ? (
            <View style={styles.titleCard} pointerEvents="none">
              {streamTitle ? (
                <AppText variant="small" color="#FFFFFF" numberOfLines={2} style={styles.titleText}>
                  {streamTitle}
                </AppText>
              ) : null}
              {streamDescription ? (
                <AppText
                  variant="caption"
                  color="rgba(255,255,255,0.74)"
                  numberOfLines={2}
                  style={streamTitle ? styles.titleDesc : null}
                >
                  {streamDescription}
                </AppText>
              ) : null}
            </View>
          ) : null}

          {/* Bakiye ve yayıncı hediye toplamı aynı cam dilde tek satırda durur.
              PK pencereli düzeninde üst sol sade kalır: kart solda açıldığı
              için bakiye ve hediye sayacı gizlenir, alan sıkışmaz. */}
          {pkWindowed ? null : (
          <View style={styles.coinStack} pointerEvents="box-none">
            {coinShopOn ? (
              <CoinBalanceChip coins={balance} onPress={openCoinShop} variant="glass" />
            ) : null}
            {isHost ? (
              <View style={styles.hostStats} pointerEvents="none">
                <LinearGradient
                  colors={['rgba(255,214,102,0.26)', 'rgba(224,138,0,0.12)']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons name="gift" size={13} color="#FFD66B" />
                <AppText variant="small" color="#FFE7B0" style={styles.hostStatsText}>
                  {giftTotal}
                </AppText>
              </View>
            ) : null}
          </View>
          )}
        </View>

        <View style={styles.topControls} pointerEvents="box-none">
          {isHost ? (
            /* Yayıncı eylemleri: PK daveti, kamera ve çevirme üstteki yüzen
               şeritte durur; burada yalnızca yayını kapat sabittir. */
            <View style={styles.hostTopRow} pointerEvents="box-none">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('live.end')}
                onPress={requestEnd}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={({ pressed }) => [styles.endButton, pressed ? { opacity: 0.82 } : null]}
              >
                {ending ? <PulseDot size={10} color="#FFFFFF" /> : (
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          ) : (
            /* Kapat ve bildir tek cam kapsülde alt alta durur: aynı çizgi, aynı boy. */
            <View style={styles.topControlGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={onExit}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={({ pressed }) => [styles.groupControl, pressed ? { opacity: 0.7 } : null]}
              >
                <Ionicons name="close" size={19} color="#FFFFFF" />
              </Pressable>
              <View style={styles.groupDivider} pointerEvents="none" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('safety.report')}
                onPress={openSafetyMenu}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={({ pressed }) => [styles.groupControl, pressed ? { opacity: 0.7 } : null]}
              >
                <Ionicons name="flag-outline" size={14} color="rgba(255,255,255,0.92)" />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {/* Yeni izleyici uyarısı: dokununca modern izleyici listesi açılır. */}
      <LiveViewerJoinToast
        alert={viewerListOpen ? null : viewerJoinAlert}
        onOpen={openViewerList}
      />

      {/* Katman 5: PK şeridi ve davet kartı */}
      {pkOn ? (
        <LivePkLayer
          pk={pk}
          isHost={isHost}
          live={live}
          pickerOpen={pkPickerOpen}
          onClosePicker={() => setPkPickerOpen(false)}
          onOpenGift={openGiftSheet}
          pkInvitesAllowed={pkInvitesAllowed}
          onDisableInvites={disablePkInvites}
          meId={meId}
        />
      ) : null}

      {/* Katman 5b: ortak yayın daveti ve iki yüz köprüsü. Aday seçimi artık
          izleyici listesinin içindedir; ayrı "Odadakiler" düğmesi yoktur. */}
      {coOn && !pkEngaged ? <LiveCoLayer co={co} isHost={isHost} live={live} meId={meId} /> : null}

      {/* Katman 5c: üstte yüzen yayıncı kontrolleri (PK daveti, kamera,
          çevirme) ve izleyici kapısı. Kullanıcı ikisini de istediği yere
          taşır; sohbet kartı (z20) ve modallar üstte kalır. */}
      <View pointerEvents="box-none" style={styles.floatingLayer}>
        {isHost ? (
          <DraggableFloating
            storageKey="live.host.controls"
            defaultPosition={({ screenW, width, topInset }) => ({
              // Yayını kapat düğmesinin hemen solunda, aynı üst sırada açılır.
              x: Math.max(spacing.sm, screenW - spacing.lg - 40 - 6 - width),
              y: topInset + spacing.md,
            })}
          >
            <View style={styles.hostControlRow} pointerEvents="box-none">
              {pkOn && !pk.battle && !coActive ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('live.pkSend')}
                  onPress={() => setPkPickerOpen(true)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={({ pressed }) => [
                    styles.topPkButton,
                    pressed ? { opacity: 0.82 } : null,
                  ]}
                >
                  <LinearGradient
                    colors={['#7C3AED', '#DB2777']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <Ionicons name="thunderstorm" size={18} color="#FFFFFF" />
                </Pressable>
              ) : null}
              {cameraOn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isCameraEnabled ? t('calls.camera') : t('calls.cameraOff')}
                  onPress={toggleCamera}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={({ pressed }) => [
                    styles.topGlassButton,
                    !isCameraEnabled ? styles.topGlassButtonMuted : null,
                    pressed ? { opacity: 0.78 } : null,
                  ]}
                >
                  <Ionicons
                    name={isCameraEnabled ? 'videocam-outline' : 'videocam-off-outline'}
                    size={19}
                    color="#FFFFFF"
                  />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('calls.flip')}
                onPress={() => void flipCamera()}
                disabled={flipping}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={({ pressed }) => [
                  styles.topGlassButton,
                  pressed ? { opacity: 0.78 } : null,
                ]}
              >
                {flipping ? (
                  <PulseDot size={12} color="#FFFFFF" />
                ) : (
                  <Ionicons name="camera-reverse-outline" size={19} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </DraggableFloating>
        ) : null}
        <DraggableFloating
          // Eski kayıtlı oran, izleyici düğmesini yeni üst şeridin üstüne
          // düşürebiliyordu; yeni anahtar temiz varsayılanı devreye alır.
          storageKey="live.viewers.v2"
          defaultPosition={({ screenW, topInset }) => ({
            x: screenW - spacing.lg - 40,
            // Yayıncıda kamera/çevir şeridinin (40px + 12px boşluk) altında,
            // izleyicide kapat/bildir kapsülünün altında başlar.
            y: topInset + spacing.md + (isHost ? 52 : 81),
          })}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('live.viewerListOpen')}
            onPress={openViewerList}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            style={({ pressed }) => [styles.viewerButton, pressed ? { opacity: 0.82 } : null]}
          >
            <Ionicons name="people-outline" size={18} color="#FFFFFF" />
            {unseenViewerCount > 0 ? (
              <View style={styles.viewerAlertDot} pointerEvents="none" />
            ) : null}
          </Pressable>
        </DraggableFloating>
      </View>

      <LiveViewerModal
        visible={viewerListOpen}
        liveId={live.liveId}
        count={isHost && liveViewerRows ? liveViewerRows.length : viewers}
        onClose={() => setViewerListOpen(false)}
        seed={isHost ? liveViewerRows : null}
        revision={isHost ? viewerRevision : 0}
        freshIds={isHost ? freshViewerIds : undefined}
        coInvite={
          isHost && coOn && !coActive && !co.outgoing && !pkEngaged
            ? {
                candidateIds: co.candidates.map((candidate) => candidate.userId),
                onInvite: (userId) => co.invite(userId),
                errorKey: co.errorKey,
              }
            : null
        }
      />

      <View style={{ flex: 1 }} pointerEvents="none" />

      {/* Katman 6: alt çubuk — PK'da alt mesaj penceresi: video bloğuna
          birleşik, üstünde ince çizgi, cam zemin. */}
      {inputBarHidden ? null : (
        <View
          style={[
            styles.bottomInputContainer,
            pkWindowed ? styles.pkInputWindow : null,
            { paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={styles.bottomRow}>
            {chatOn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  chatUnread > 0 ? `${t('calls.chatToggle')} (${chatUnread})` : t('calls.chatToggle')
                }
                onPress={openChat}
                style={({ pressed }) => [
                  styles.messageInputBox,
                  pressed ? { opacity: 0.9 } : null,
                ]}
              >
                <View style={styles.chatGlyph} pointerEvents="none">
                  <Ionicons name="chatbubble-ellipses" size={16} color="#FFFFFF" />
                </View>
                <TextInput
                  style={styles.messageInput}
                  placeholder={t('live.chatPlaceholder')}
                  placeholderTextColor="rgba(255,255,255,0.62)"
                  value=""
                  editable={false}
                  pointerEvents="none"
                />
                <View style={styles.translateBadge} pointerEvents="none">
                  <AppText variant="small" color="rgba(255,255,255,0.82)" style={styles.translateText}>
                    AA
                  </AppText>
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

            {micOn && isHost ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isMicrophoneEnabled ? t('calls.mic') : t('calls.micOff')}
                accessibilityState={{ selected: isMicrophoneEnabled }}
                onPress={toggleMicrophone}
                style={({ pressed }) => [
                  styles.actionButton,
                  !isMicrophoneEnabled ? styles.actionButtonMuted : null,
                  pressed ? { opacity: 0.78 } : null,
                ]}
              >
                <Ionicons
                  name={isMicrophoneEnabled ? 'mic' : 'mic-off'}
                  size={21}
                  color="#FFFFFF"
                />
              </Pressable>
            ) : null}

            {micOn && !isHost ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={speechListening ? t('calls.voiceStop') : t('calls.voiceInput')}
                accessibilityState={{
                  selected: speechListening,
                  busy: speechBusy,
                  disabled: connectionState !== ConnectionState.Connected,
                }}
                onPress={() => toggleSpeech()}
                disabled={connectionState !== ConnectionState.Connected || speechBusy}
                style={({ pressed }) => [
                  styles.actionButton,
                  speechListening ? styles.actionButtonActive : null,
                  connectionState !== ConnectionState.Connected ? { opacity: 0.4 } : null,
                  pressed ? { opacity: 0.78 } : null,
                ]}
              >
                {speechBusy ? (
                  <PulseDot size={13} color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={speechListening ? 'mic' : 'mic-outline'}
                    size={21}
                    color="#FFFFFF"
                  />
                )}
              </Pressable>
            ) : null}

            {giftOn && !isHost ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('gifts.open')}
                onPress={openGiftSheet}
                style={({ pressed }) => [styles.giftButton, pressed ? { opacity: 0.78 } : null]}
              >
                <LinearGradient
                  colors={['#FF3DC8', '#A855F7']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <Ionicons name={giftSending ? 'hourglass-outline' : 'gift'} size={21} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {/* Sağ dikey kontroller kaldırıldı: yayıncının kamera ve çevirme
          düğmeleri üstteki yüzen şeritte, PK davetinin yanında durur. */}

      <LiveChatOverlay
        visible={chatOpen && chatOn}
        viewerId={meId}
        viewerName={meName}
        viewerAvatarUrl={meAvatarUrl}
        messages={chatMessages}
        profiles={chatProfiles}
        peekId={chatPeekId}
        translatingIds={chatTranslatingIds}
        canSend={connectionState === ConnectionState.Connected}
        canGift={!isHost}
        speechListening={speechListening}
        speechBusy={speechBusy}
        speechTranscript={speechTranscript}
        onToggleSpeech={() => toggleSpeech()}
        onSend={sendChatText}
        onRetry={retryChatText}
        onOpenGift={openGiftSheet}
        onClose={closeChat}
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
        purchaseVersion={0}
        onPurchaseStart={beginPurchasePauseHold}
      />

      <GiftSheet
        key={giftOpen ? 'live-gift-open' : 'live-gift-closed'}
        visible={giftOpen && giftOn && !isHost}
        wallet={wallet}
        targets={giftTargets}
        onClose={() => setGiftOpen(false)}
        onSend={handleGiftSend}
        onOpenCoinShop={openCoinShop}
        subtitleKey="live.giftSubtitle"
      />

      {currentGift ? (
        <LiveGiftStage
          key={currentGift.eventId}
          event={currentGift}
          combo={currentGiftCombo}
          selfId={meId ?? ''}
          raised={chatOpen && chatOn}
          onDone={dismissGift}
        />
      ) : null}

      {confirmEnd ? (
        <View style={styles.dialogScrim}>
          <View style={[styles.dialogCard, { marginBottom: insets.bottom + 80 }]}>
            <AppText variant="heading" color="#FFFFFF">
              {t('live.endConfirmTitle')}
            </AppText>
            <AppText variant="body" color="rgba(255,255,255,0.78)">
              {t('live.endConfirmBody')}
            </AppText>
            <View style={styles.dialogRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirmEnd(false)}
                style={({ pressed }) => [styles.dialogGhost, pressed ? { opacity: 0.8 } : null]}
              >
                <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
                  {t('live.endConfirmNo')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void confirmEndLive()}
                style={({ pressed }) => [styles.dialogDanger, pressed ? { opacity: 0.86 } : null]}
              >
                <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
                  {t('live.endConfirmYes')}
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Yayın süresi etiketi. Saniyelik tazeleme bu küçük bileşende kalır; böylece
 * her saniye tüm sahne (video katmanı, sohbet, PK/ortak yayın panelleri)
 * yeniden çizilmez — sahnenin ısınmasının en büyük kaynağı buydu.
 */
function LiveDuration({ startedAt, active }: { startedAt: string | null; active: boolean }) {
  const { locale } = useI18n();
  const build = useCallback(() => {
    if (!startedAt) return '00:00';
    const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
    return formatDuration(Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0, locale);
  }, [locale, startedAt]);
  const [label, setLabel] = useState(build);

  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setLabel(build()), 1000);
    return () => clearInterval(timer);
  }, [active, build]);

  return (
    <AppText variant="small" color="rgba(255,255,255,0.88)" style={styles.metaText}>
      {label}
    </AppText>
  );
}

interface GateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  onExit: () => void;
  insetsTop: number;
  endedReason?: LiveEndReason;
}

/** Yayın neden kapandıysa kabuğun başlığındaki simge ona göre seçilir. */
const GATE_GLYPH: Record<LiveEndReason, keyof typeof Ionicons.glyphMap> = {
  host_ended: 'stop-circle',
  moderator_ended: 'shield-checkmark',
  connection_lost: 'cloud-offline-outline',
};

/** Bağlantı öncesi ve yayın sonrası tek ekran kabuğu. */
function StageGate({ title, body, actionLabel, onAction, onExit, insetsTop, endedReason }: GateProps) {
  return (
    <View style={styles.gate}>
      <View style={[styles.gateBody, { paddingTop: insetsTop + spacing.xxl }]}>
        <View style={styles.gateGlyph}>
          <Ionicons
            name={endedReason ? GATE_GLYPH[endedReason] : 'information-circle'}
            size={38}
            color="rgba(255,255,255,0.85)"
          />
        </View>
        <AppText variant="heading" color="#FFFFFF" style={{ textAlign: 'center' }}>
          {title}
        </AppText>
        {body ? (
          <AppText variant="body" color="rgba(255,255,255,0.72)" style={{ textAlign: 'center' }}>
            {body}
          </AppText>
        ) : null}
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={onAction}
            style={({ pressed }) => [styles.gateAction, pressed ? { opacity: 0.84 } : null]}
          >
            <AppText variant="body" color="#FFFFFF" style={{ fontWeight: '700' }}>
              {actionLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onExit}
        style={[styles.gateClose, { top: insetsTop + spacing.md }]}
      >
        <Ionicons name="close" size={22} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fullStage: {
    flex: 1,
    backgroundColor: DARK_BACKGROUND,
  },
  video: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  fallback: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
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
    height: 240,
    zIndex: 1,
  },
  hostAway: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    zIndex: 3,
  },
  tapLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  /** Yüzen balon katmanı: üst şeridin (5) ve PK katmanının (6) üstünde. */
  floatingLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 7,
  },
  header: {
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1,
    maxWidth: '100%',
    paddingLeft: 4,
    paddingRight: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: GLASS_SURFACE,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  hostInfo: {
    flexShrink: 1,
    minWidth: 0,
    gap: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hostName: {
    fontWeight: '800',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
    minWidth: 0,
  },
  metaText: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginHorizontal: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  titleCard: {
    alignSelf: 'flex-start',
    maxWidth: '82%',
    marginTop: spacing.xs,
    gap: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.md,
    backgroundColor: 'rgba(0,0,0,0.34)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  titleText: {
    fontWeight: '700',
    lineHeight: 17,
  },
  titleDesc: {
    lineHeight: 15,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: radius.full,
    backgroundColor: '#EF4444',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  liveTagText: {
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  coinStack: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  hostStats: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: 'rgba(18,14,10,0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255,214,102,0.36)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.26,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  hostStatsText: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  topControls: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    gap: 6,
  },
  hostTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  /** Üstte yüzen yayıncı şeridi: PK daveti, kamera, çevirme yan yana. */
  hostControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  /** Yüzen şeritteki cam düğme: bitir düğmesiyle aynı 40px ölçü ve dil. */
  topGlassButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: GLASS_SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  topGlassButtonMuted: {
    backgroundColor: 'rgba(239,68,68,0.62)',
    borderColor: 'rgba(248,113,113,0.7)',
  },
  topPkButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    shadowColor: '#7C3AED',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  /** İzleyici listesi kapısı: bitir düğmesinin altında yalnızca ikon. */
  viewerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: GLASS_SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  /** Yeni izleyici uyardısı: ikonun sağ üst köşesinde yanan nokta. */
  viewerAlertDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F43F5E',
    borderWidth: 2,
    borderColor: DARK_BACKGROUND,
  },
  /** İkinci yüzün küçük resmi yayıncının avatarına biner. */
  coStack: {
    marginLeft: -12,
    zIndex: 2,
    elevation: 2,
  },
  topControlGroup: {
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: GLASS_SURFACE,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  groupControl: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupDivider: {
    width: 16,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  endButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    shadowColor: '#EF4444',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  bottomInputContainer: {
    zIndex: 5,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  /** PK pencereli düzeninde alt mesaj penceresi: video bloğuyla aynı yan
      boşlukta durur, üst çizgiyle onun alt kenarına birleşir. Zemin yarı
      saydamdır; yüksekliği PK_INPUT_WINDOW_CHROME sabitiyle birebir aynıdır. */
  pkInputWindow: {
    marginHorizontal: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: PK_INPUT_LINE_COLOR,
    backgroundColor: 'rgba(12,14,22,0.72)',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  messageInputBox: {
    flex: 1,
    height: INPUT_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GLASS_SURFACE,
    borderRadius: radius.full,
    paddingLeft: 6,
    paddingRight: 10,
    gap: 9,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  chatGlyph: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139,92,246,0.38)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  chatUnreadBadge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: DARK_BACKGROUND,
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
    fontSize: 14.5,
    fontWeight: '600',
    paddingHorizontal: 0,
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  translateBadge: {
    height: 26,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  translateText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  giftButton: {
    width: 48,
    height: INPUT_ROW_HEIGHT,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  actionButton: {
    width: 48,
    height: INPUT_ROW_HEIGHT,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GLASS_SURFACE,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  actionButtonActive: {
    backgroundColor: '#EF4444',
    borderColor: '#F87171',
    shadowColor: '#EF4444',
    shadowOpacity: 0.45,
  },
  actionButtonMuted: {
    backgroundColor: 'rgba(239,68,68,0.55)',
    borderColor: 'rgba(248,113,113,0.6)',
  },
  dialogScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    backgroundColor: 'rgba(4,6,10,0.72)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: spacing.lg,
  },
  dialogCard: {
    width: '100%',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: '#141821',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  dialogRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  dialogGhost: {
    flex: 1,
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  dialogDanger: {
    flex: 1,
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EF4444',
  },
  gate: {
    flex: 1,
    backgroundColor: DARK_BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateBody: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  gateGlyph: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: spacing.xs,
  },
  gateAction: {
    minWidth: 160,
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139,92,246,0.9)',
  },
  gateClose: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
});
