import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused } from 'expo-router';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { CampaignWebStage, type CampaignWebSheetState } from '@/features/campaigns';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee, useProfileGender } from '@/features/calls/calleePolicy';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { useI18n } from '@/i18n';
import { recordStoryViews, replyToStory, setStoryLike } from '../api';
import { sendStoryReplyMessage } from '../chat';
import {
  buildAuthorQueue,
  firstShardOfStory,
  indexAfterStoryRemoval,
  shardAt,
  type StoryShard,
} from '../queue';
import { readHeroAnchor, type HeroAnchor } from '../heroAnchors';
import { mediaRectFor } from '../overlays';
import { storyViewersHref } from '../routes';
import {
  getAuthorStoriesSnapshot,
  loadAuthorStories,
  markAuthorViewedLocally,
  patchStoryLocal,
  removeStoryLocal,
  useAuthorStories,
  useStoryTray,
} from '../store';
import type { Story, StorySettings } from '../types';
import { StoryAuthorCallBar } from './StoryAuthorCallBar';
import { StoryOverlayLayer, storyOverlayItems } from './StoryOverlayLayer';
import { StoryProgressRail } from './StoryProgressRail';
import { StoryShareSheet } from './StoryShareSheet';
import { useMyCallPrice } from '../useMyCallPrice';
import { useStoryAuthorInfo } from '../useStoryAuthorInfo';

/**
 * Tam ekran hikâye izleyicisi.
 *
 * Saat iki kaynaktan beslenir: fotoğrafta native sürücüyle ilerleyen doğrusal
 * Animated zamanlama, videoda oynatıcının kendi süresi. Duraklatma ve ileri
 * sarma, animasyonu durdurup geçen süreyi kendi duvar saatimizden hesaplayarak
 * kaldığı yerden devam eder; native sürücünün anlık değerini JS tarafında
 * okumak güvenilir olmadığı için tek kaynak zaman tutmaktır.
 */

interface StoryPlayerViewProps {
  userId: string;
  startAuthorId: string;
  startStoryId: string | null;
  settings: StorySettings;
  onClose: () => void;
  onOpenComposer: () => void;
}

const HOLD_MS = 300;
const SWIPE_RATIO = 0.3;
const DISMISS_DISTANCE = 140;
const AXIS_SLOP_X = 12;
const AXIS_SLOP_Y = 18;
/** Dokunma bölgelerinin genişlik payı: kenar üçleri geçiş, orta duraklatma. */
const TAP_ZONE = 1 / 3;
const PHOTO_FAST_RATE = 5;
const VIDEO_FAST_RATE = 4;
/** Örtü altında bekleyen kapanışın en fazla kaç kez yoklanacağı. */
const CLOSE_RETRY_LIMIT = 12;

/**
 * Animasyon değerini yerel grafikten koparır. React Native bunu çalışma
 * zamanında uygular ama herkese açık tipinde yayımlamaz; kopya ekranlar
 * sökülürken yerel düğümler kendiliğinden düşmediği için çağrılır.
 */
function detachLocal(value: Animated.Value): void {
  const node = value as unknown as { __detach?: () => void };
  node.__detach?.();
}

interface HeroVector {
  tx: number;
  ty: number;
  scale: number;
}

export function StoryPlayerView({
  userId,
  startAuthorId,
  startStoryId,
  settings,
  onClose,
  onOpenComposer,
}: StoryPlayerViewProps) {
  const { t } = useI18n();
  // Hikâyedeki "Ara" düğmesi: dokunan izleyici hikâye sahibini arar. Yetersiz
  // coin hatası satın alma sayfasına bağlanır (sohbet/profil ile aynı akış).
  const { startCall } = useCall();
  const coins = useCoinPurchaseSheet(userId);
  const insets = useSafeAreaInsets();
  const tray = useStoryTray();
  const [authorId, setAuthorId] = useState(startAuthorId);
  const authorState = useAuthorStories(authorId);
  const queue = useMemo(
    () => buildAuthorQueue(authorState.stories, settings.imageMs),
    [authorState.stories, settings.imageMs]
  );
  const shards = queue.shards;
  /**
   * Ray, yazarın KUYRUĞUNUN tamamını sayar. Eskiden yalnızca açık hikâyenin parça
   * sayısını alıyordu; art arda iki-üç hikâye paylaşan kullanıcıda her hikâye tek
   * parçalıysa tek çubuk çiziliyor, izleyici "sanki tek hikâye var" sanıyordu.
   * Yeni hikâyenin ilk parçasında çubuklar arasına boşluk girer, sınır sezilir.
   */
  const storyStarts = useMemo(
    () => queue.shards.map((shard) => shard.mediaIndex === 0),
    [queue]
  );
  const [index, setIndex] = useState(0);
  /** Geçiş yönü: 1 = sonraki sağdan, -1 = önceki soldan kayarak gelir. */
  const [enterDir, setEnterDir] = useState(1);
  /**
   * Parmakla yatay sürüklemede kenardan görünen komşu hikâye önizlemesi.
   * Tüm oynatıcı değil, yalnızca statik kare çizilir.
   */
  const [dragNeighbor, setDragNeighbor] = useState<{ dir: 1 | -1; uri: string | null } | null>(null);
  /**
   * Geçişte altta kalan önceki kare. Yeni kare bunun üstüne açılır; yazar
   * değişirken yeni kuyruk gelene kadar da ekranda bu kalır. Böylece hikâye
   * geçişi siyaha ya da yükleniyor göstergesine düşmez (Instagram akışı).
   */
  const [prevShard, setPrevShard] = useState<StoryShard | null>(null);
  const [paused, setPaused] = useState(false);
  const [fastForward, setFastForward] = useState(false);
  /**
   * Bozuk medyanın KİMİ: kare anahtarıyla tutulur. Bayrak tek bir boolean
   * olunca bir karedeki hata uyarısı sonraki karelere de taşınıyor ve ekranın
   * altında silinmeyen bir "medya yüklenemedi" yazısı kalıyordu.
   */
  const [failedKey, setFailedKey] = useState<string | null>(null);
  /**
   * Ses açık başlar: hikâye, hikâyeye dokunarak (kullanıcı hareketiyle)
   * açılıyor, kaydırmalı besleme akışı gibi sessiz başlatmak gerekmiyor.
   * Kapalı başlatınca paylaşılan videonun sesi yok sanılıyordu.
   */
  const [muted, setMuted] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyHint, setReplyHint] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /**
   * Bağlantı katmanı: izleyici zaten sunulu bir ekran olduğu için web sayfası
   * ikinci bir <Modal> ile değil, aynı ağacın en üstünde inline açılır. State
   * dokunma alanından önce gelir; `live` aynası responder kapısını bundan okur.
   */
  const [linkSheet, setLinkSheet] = useState<CampaignWebSheetState | null>(null);
  /** Sayfa açıkken gelen kapanış isteği; sayfa kapanınca tamamlanır. */
  const exitAfterLink = useRef(false);
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const [restartToken, setRestartToken] = useState(0);
  const [heroVec, setHeroVec] = useState<HeroVector>({ tx: 0, ty: 0, scale: 1 });

  // Uygulamadaki ortak kalıp: Animated değerler `useRef(new Animated.Value())
  // .current` ile değil useState ile üretilir. Değer render sırasında okunan bir
  // ref olmaz, böylece stil ifadeleri React'ın saflık kuralını bozmaz.
  const [progress] = useState(() => new Animated.Value(0));
  /** Yalnızca kapanış toplanmasını taşır; açılışta 1'de bekler. */
  const [hero] = useState(() => new Animated.Value(1));
  /** Siyah zemin: açılışta hızla kapanır, kapanışta şeridin altına çekilir. */
  const [backdrop] = useState(() => new Animated.Value(0));
  /** Medya katmanının açılış süzülmesi (hafif ölçek + solma). */
  const [enter] = useState(() => new Animated.Value(0));
  /** Aşağı çekme ilerlemesi: 0 = yerinde, 1 = kapatma eşiğinde. */
  const [pull] = useState(() => new Animated.Value(0));
  /** Aşağı sürükleyerek kapatmada ekranın sönümü. */
  const [fade] = useState(() => new Animated.Value(1));
  /** Üst/alt arayüz (ray, başlık, alt bar) açılış opaklığı. */
  const [chrome] = useState(() => new Animated.Value(0));
  const [panXY] = useState(() => ({ x: new Animated.Value(0), y: new Animated.Value(0) }));
  /**
   * Bölüm değişiminde yeni karenin kayma değeri (0 = kenarda, 1 = yerinde).
   * Yeni kare bir taraftan girerken önceki kare ters yöne kayar; solma yok.
   */
  const [shardIn] = useState(() => new Animated.Value(1));
  const clock = useRef<{ animation: Animated.CompositeAnimation | null; from: number; startedAt: number; lifetime: number; rate: number }>({
    animation: null,
    from: 0,
    startedAt: 0,
    lifetime: 1,
    rate: 1,
  });
  const lastShardKey = useRef<string | null>(null);
  /** Ekranda en son görünen kare; geçişte altta tutulacak karenin kaynağı. */
  const lastShown = useRef<StoryShard | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visited = useRef(new Set<string>());
  /**
   * Bu oturumda gezilen yazarların kuyruğu ve imleci. Şerit, izlenen yazarı
   * listenin sonuna taşıdığı için "bir önceki yazar" tray sırasından
   * okunamaz; kendi sırasını koruyan bu iz, geri dokunuşun yürüdüğü yoldur.
   */
  const trail = useRef<string[]>([startAuthorId]);
  const cursor = useRef(0);
  /** İleri/geri geçişte sayaçlar yeni yazar için sıfırlanır mı? */
  const landLast = useRef(false);
  const jumpedToStory = useRef(false);
  const gesture = useRef({
    axis: null as null | 'x' | 'y',
    moved: false,
    x0: 0,
    neighborDir: null as 1 | -1 | null,
  });
  /**
   * Dokunuş kökte mi (ray/sürükleme) yoksa bir düğmede mi? Bağlantı etiketi
   * dokunuşu alınca `grant` çalışmaz ve `gesture.axis` önceki kaydırmadan kalır;
   * o değerle hareket yakalayıcısı devreye girip dokunuşu ortadan çalarak
   * etikletin basılı bırakılmasını iptal ediyordu.
   */
  const ownsTouch = useRef(false);
  const closing = useRef(false);
  /** "Okundu" işareti hangi yazar için kondu; dokunuşta değil burada konur. */
  const viewedMarkedRef = useRef<string | null>(null);
  // Kapanış yalnızca animasyon geri çağrısına bırakılmaz: ekran örtüldüğünde
  // kare geri çağrıları gecikebilir, yarıda kesilen bir animasyon hiç
  // bitmeyebilir ve saydam hikâye ekranı dokunuşları yuttuğu için uygulama
  // donmuş görünür. Bekçi, süre dolunca kapanışı kendisi tamamlar.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeSent = useRef(false);
  const closePending = useRef(false);
  /** Bekletilen kapanışın deneme sayısı; sonsuz yoklamaya dönüşmez. */
  const closeRetry = useRef(0);
  const focusedRef = useRef(true);
  const [dismissing, setDismissing] = useState(false);
  const focused = useIsFocused();
  const lift = useKeyboardLift({ nativeDriver: true });

  const current = shardAt(queue, index);
  const story: Story | null = current
    ? authorState.stories.find((entry) => entry.id === current.storyId) ?? null
    : null;
  /**
   * Hikâye bana mı ait? Üç sinyalden biri yeter: sunucunun `is_owner` bayrağı,
   * izlenen yazarın kendi olmam, ya da satırın yazar kimliğinin bana çıkması.
   * Sonuncusu önemli: bellekteki yazar ile giriş yapmış kimlik bir şekilde
   * ayrışırsa da kendi hikâyemde sahip araçları görünmeli.
   */
  const isOwner = Boolean(story?.isOwner) || authorId === userId || story?.userId === userId;
  const authorInfo = useStoryAuthorInfo(isOwner ? null : authorId, !isOwner && focused);
  // "Ara" düğmesi aranabilirlik kuralına uyar: aynı cinsiyet yasağı (kadın
  // kadını, erkek erkeği arayamaz) ve calls.women_only_callees. Yazarın
  // cinsiyeti önbellekten gelir, yoksa tek seferlik sorguyla alınır; bilinene
  // kadar düğme gizlenmez, kural sunucudaki create_call içinde de denetlenir.
  const canCallCallee = useCallableCallee();
  const authorGender = useProfileGender(isOwner ? null : authorId);
  const authorCallable = canCallCallee(authorGender);
  /**
   * "Ara" düğmesi katmanında görünen dakika başı coin. Aramada sunucunun
   * faturaladığı değerle aynıdır: izleyicide yazarın herkese açık profili,
   * kendi hikâyende kendi profilim. Yüklenene kadar null kalır, düğme yalnızca
   * "Ara" yazar.
   */
  const myCallPrice = useMyCallPrice(isOwner ? userId : null);
  const callPricePerMinute = isOwner ? myCallPrice : authorInfo.pricePerMinute;
  const rect = current
    ? mediaRectFor(current.media, screen)
    : { x: 0, y: 0, width: screen.width, height: screen.height };
  /**
   * Ekrana çizilen kare: yeni yazarın kuyruğu henüz gelmediyse son görünen
   * kare tutulur. `current` yalnızca geçerli kuyruğun ilerleme mantığı için
   * kullanılmaya devam eder; boşken geçişin siyaha düşmemesi `display` sayesinde.
   */
  const display: StoryShard | null = current ?? prevShard;
  /** Yeni karenin altına serilen önceki kare; yalnızca kısa geçiş boyunca. */
  const underShard: StoryShard | null =
    current && prevShard && prevShard.key !== current.key ? prevShard : null;
  /** İlk açılışta şerit kartının küçük resmi: yüklenirken bulanık zemin olur. */
  const openingUri =
    tray.items.find((entry) => entry.userId === authorId)?.previewThumbUrl ?? null;

  useEffect(() => {
    if (!authorId) return;
    void loadAuthorStories(authorId);
  }, [authorId]);

  // Son görünen kare aynası: geçiş anında altta tutulacak kare buradan gelir.
  useEffect(() => {
    if (current) lastShown.current = current;
  }, [current]);

  useEffect(() => {
    visited.current.add(authorId);
  }, [authorId]);

  // Paylaşılan bağlantı belirli bir hikâyeye gelir: kuyruk dolunca bir kez
  // o hikâyenin ilk parçasına atlanır. Sıçrama bir sonraki turda yapılır ki
  // ölçüm ve kuyruk kurulumu ile aynı renderde ikincil bir render doğmasın.
  useEffect(() => {
    if (jumpedToStory.current || !startStoryId || shards.length === 0) return undefined;
    jumpedToStory.current = true;
    const target = firstShardOfStory(queue, startStoryId);
    if (target <= 0) return undefined;
    const timer = setTimeout(() => setIndex(target), 0);
    return () => clearTimeout(timer);
  }, [queue, shards.length, startStoryId]);

  // ---------------------------------------------------------------- clock --

  const ratioNow = useCallback(() => {
    const state = clock.current;
    if (!state.startedAt) return state.from;
    const elapsed = (Date.now() - state.startedAt) * state.rate;
    return Math.min(1, Math.max(0, state.from + elapsed / Math.max(1, state.lifetime)));
  }, []);

  const stopClock = useCallback(() => {
    const state = clock.current;
    if (state.animation) {
      const animation = state.animation;
      state.animation = null;
      animation.stop();
    }
    const ratio = ratioNow();
    state.from = ratio;
    state.startedAt = 0;
    progress.setValue(ratio);
  }, [progress, ratioNow]);

  const startClock = useCallback(
    (from: number, rate: number, lifetime: number) => {
      const state = clock.current;
      if (state.animation) {
        const previous = state.animation;
        state.animation = null;
        previous.stop();
      }
      if (from >= 1) return;
      state.from = from;
      state.rate = rate;
      state.lifetime = Math.max(500, lifetime);
      state.startedAt = Date.now();
      const animation = Animated.timing(progress, {
        toValue: 1,
        duration: Math.max(48, ((1 - from) * state.lifetime) / rate),
        easing: Easing.linear,
        useNativeDriver: true,
      });
      state.animation = animation;
      animation.start(({ finished }) => {
        if (state.animation !== animation) return;
        state.animation = null;
        state.from = 1;
        if (finished) {
          if (lastShown.current) setPrevShard(lastShown.current);
          setIndex((value) => value + 1);
        }
      });
    },
    [progress]
  );

  /**
   * Jest içinde güncel tutulan tek ayna. PanResponder nesnesinin her renderda
   * yeniden kurulmaması için dokunma işleyicileri state'i değil bu ref'i
   * okur; kurulma sırası değişmediğinde sürükleme yarıda kesilmez.
   */
  const live = useRef({
    index: 0,
    shard: null as StoryShard | null,
    paused: false,
    fast: false,
    width: 0,
    height: 0,
    composing: false,
    /** Yerleşik web sayfası açık: kök dokunma alanı parmağı sayfaya bırakır. */
    web: false,
  });
  useEffect(() => {
    live.current = {
      index,
      shard: current,
      paused,
      fast: fastForward,
      width: screen.width,
      height: screen.height,
      composing: replyOpen,
      web: linkSheet !== null,
    };
  });

  /** Kaydırma tamamlandıktan sonra yeni kareyi ikinci kez kaydırmamak için. */
  const skipSlideOnce = useRef(false);
  const neighborTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragNeighborRef = useRef<{ dir: 1 | -1; uri: string | null } | null>(null);
  const neighborPreview = useRef<(dir: 1 | -1) => string | null>(() => null);

  const clearNeighborAfter = useCallback((ms: number) => {
    if (neighborTimer.current) clearTimeout(neighborTimer.current);
    neighborTimer.current = setTimeout(() => {
      neighborTimer.current = null;
      dragNeighborRef.current = null;
      setDragNeighbor(null);
    }, ms);
  }, []);

  const next = useCallback(() => {
    if (lastShown.current) setPrevShard(lastShown.current);
    setEnterDir(1);
    setIndex((value) => value + 1);
  }, []);

  /** Aynı parçanın başına döner; sınırda geri sınırmak yerine yeniden oynatır. */
  const restart = useCallback(() => {
    stopClock();
    // Yeniden oynatma aynı kareyi baştan yükler: hata bayrağı da temizlenir,
    // yoksa uyarı ekranda kalıp tekrar denemeyi gölgeler.
    setFailedKey(null);
    const shard = live.current.shard;
    clock.current = {
      animation: null,
      from: 0,
      startedAt: 0,
      lifetime: shard?.lifetimeMs ?? 6000,
      rate: 1,
    };
    progress.setValue(0);
    setRestartToken((value) => value + 1);
    if (shard && shard.media.kind !== 'video' && !live.current.paused) {
      startClock(0, 1, shard.lifetimeMs);
    }
  }, [progress, startClock, stopClock]);

  /**
   * Yazarı değiştirir: sayaç, ray ve ileri sarma yeni kuyruğa göre sıfırlanır.
   * `atLast` verilirse konum SON parçaya bırakılır — iz geri sarılıyorken
   * önceki yazara varmak, onun gördüğümüz son karesinde durmalıdır. Kuyruk
   * istekten sonra gelir, bu yüzden bölüm burada değil landLast ile seçilir.
   */
  const applyAuthor = useCallback(
    (id: string, atLast: boolean, dir: 1 | -1) => {
      // Kuyruk boşalırken son kare ekranda kalır: yeni yazarın hikâyeleri
      // gelene kadar siyah ekran ya da yükleniyor göstergesi görünmez.
      if (lastShown.current) setPrevShard(lastShown.current);
      stopClock();
      setEnterDir(dir);
      setAuthorId(id);
      setIndex(0);
      setPaused(false);
      setFastForward(false);
      lastShardKey.current = null;
      landLast.current = atLast;
      progress.setValue(0);
      clock.current = { animation: null, from: 0, startedAt: 0, lifetime: 1, rate: 1 };
    },
    [progress, stopClock]
  );

  /** İzi bir geri sarar; başdaysa false döner. */
  const previousAuthor = useCallback(() => {
    if (cursor.current <= 0) return false;
    cursor.current -= 1;
    applyAuthor(trail.current[cursor.current], true, -1);
    return true;
  }, [applyAuthor]);

  /**
   * Önceki bölüm: yazarın ilk karesindeysek bir ÖNCEKİ YAZARA geçeriz (sürekli
   * geri dokunuş, şeritteki sıraya değil bu oturumun izine bakar), iz de
   * tükenmişse aynı parça baştan oynar.
   */
  const previous = useCallback(() => {
    if (live.current.index > 0) {
      if (lastShown.current) setPrevShard(lastShown.current);
      setEnterDir(-1);
      setIndex((value) => Math.max(0, value - 1));
      return;
    }
    if (!previousAuthor()) restart();
  }, [previousAuthor, restart]);

  const isVideo = current?.media.kind === 'video';
  // Ekran başka bir rota tarafından örtüldüğünde (yanıttan sohbete geçiş, profil,
  // izleyenler) akış durur; örtülüken kuyruk ilerleyip kapanış görünmeyen bir
  // yüzeyde başlamaz. Alttan açılan her yüzey (paylaş / yanıt) da
  // akışı dondurur: kullanıcı bir şey yazarken hikâye ilerleyip taslak başka
  // bir hikâyeye düşmesin. Toplanma sırasında da durur — kapanışta video yüzeyi
  // akmaya devam ederse alttaki ekranı birlikte yorar.
  // Yerleşik web sayfası bunun dışındadır: arka planda hikâye oynamaya devam
  // eder, sayfa kapanınca izleme kaldığı yerden sürer.
  const frozen = paused || !focused || sheetOpen || replyOpen || dismissing;

  useEffect(() => {
    if (!current || current.media.kind === 'video') {
      if (lastShardKey.current !== current?.key) {
        lastShardKey.current = current?.key ?? null;
        progress.setValue(0);
        clock.current.from = 0;
        clock.current.startedAt = 0;
      }
      if (clock.current.animation) stopClock();
      return undefined;
    }
    if (lastShardKey.current !== current.key) {
      lastShardKey.current = current.key;
      clock.current = { animation: null, from: 0, startedAt: 0, lifetime: current.lifetimeMs, rate: 1 };
      progress.setValue(0);
    }
    if (frozen) {
      stopClock();
      return undefined;
    }
    const from = clock.current.from;
    startClock(from, fastForward ? PHOTO_FAST_RATE : 1, current.lifetimeMs);
    return stopClock;
    // Yalnızca parça/durum değişimlerinde çalışır; current nesnesi her
    // bellek güncellemesinde yenilendiği için dependency listesinde tutulmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.key, isVideo, frozen, fastForward]);

  // ------------------------------------------------------------- dismissal --

  /** Kapanış tek seferdir: animasyon, bekçi ve hata yolu aynı yere çıkar. */
  const doClose = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    if (closeSent.current) return;
    closeSent.current = true;
    closePending.current = false;
    onClose();
  }, [onClose]);

  /**
   * Bekletilen kapanışın yoklama çağrısı. `finishClose` kendisini zamanlamak
   * zorundadır ama bildiriminden önce okunamaz; ayna buradan taşınır.
   */
  const closeTick = useRef<() => void>(() => {});

  const finishClose = useCallback(() => {
    if (closeSent.current) return;
    // Ekran örtülüyken geri gitmek üstteki rotayı (örneğin sohbeti) kapatır;
    // kapanış izleyici yeniden görünür olana kadar bekletilir. Bekletme tek
    // deneliktir: odak olayı bir şekilde kaçarsa saydam izleyici uygulamanın
    // üstünde boşta kalır ve akışa dönüldüğünde uygulama donmuş görünür. Bu
    // yüzden kısa aralıklarla yeniden yoklanır; her yoklama yalnızca odak geri
    // geldiğinde ilerler, örtülü üst rotaya hiçbir zaman dokunmaz.
    if (!focusedRef.current) {
      closePending.current = true;
      if (!closeTimer.current && closeRetry.current < CLOSE_RETRY_LIMIT) {
        closeRetry.current += 1;
        closeTimer.current = setTimeout(() => closeTick.current(), 600);
      }
      return;
    }
    doClose();
  }, [doClose]);

  useEffect(() => {
    closeTick.current = finishClose;
  }, [finishClose]);

  const collapse = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    stopClock();
    Keyboard.dismiss();
    // Toplanma boyunca dokunuşlar alttaki ekrana geçer; animasyon bir nedenle
    // tamamlanmazsa izleyici uygulamanın üstüne kilitlenmez.
    setDismissing(true);
    const anchor: HeroAnchor | null = readHeroAnchor(authorId);
    const width = screen.width || 1;
    const height = screen.height || 1;
    // Kart izlenince şeridin sonuna kayıyor; hedef ekranın dışına taşmışsa
    // oraya uçmak yerine izleyici yerinde yumuşakça söner.
    const onStage =
      anchor !== null &&
      anchor.x + anchor.width > -24 &&
      anchor.x < width + 24 &&
      anchor.y + anchor.height > -24 &&
      anchor.y < height + 24;
    const target =
      onStage && anchor && anchor.width > 0
        ? {
            // Şerit ekranın üstünde olduğu için kapanış yukarı doğru toplanır.
            tx: anchor.x + anchor.width / 2 - width / 2,
            ty: anchor.y + anchor.height / 2 - height / 2,
            scale: Math.max(0.06, Math.min(1, anchor.width / width)),
          }
        : null;
    const ms = target ? 260 : 190;
    closeTimer.current = setTimeout(finishClose, ms + 700);
    requestAnimationFrame(() => {
      // Ölçü güncellemesi animasyondan bir önceki karede işlenir; hero hâlâ 1
      // iken yeni çıkış aralığı ekranı taşımadığı için görünür sıçrama olmaz.
      if (target) setHeroVec(target);
      requestAnimationFrame(() => {
        try {
          Animated.parallel([
            Animated.timing(hero, {
              toValue: 0,
              duration: ms,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(backdrop, { toValue: 0, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            Animated.timing(chrome, { toValue: 0, duration: 150, useNativeDriver: true }),
          ]).start(finishClose);
        } catch {
          // Sürücü çatışması ya da ayırılmış yüzey yüzünden animasyon hiç
          // başlayamazsa rota yine de kapanır.
          finishClose();
        }
      });
    });
  }, [authorId, backdrop, chrome, finishClose, hero, screen.height, screen.width, stopClock]);

  // Odak durumu bir ref'e aynalanır: geri çağrılar render anındaki değeri değil
  // dokunuş sırasındaki gerçek durumu okusun. Örtü kalktığında bekleyen kapanış
  // hemen tamamlanır.
  useEffect(() => {
    focusedRef.current = focused;
    if (focused && closePending.current && !closeSent.current) doClose();
  }, [doClose, focused]);

  /**
   * Hikâye silindi: parça izleyiciden hemen kalkar, akış kırılmaz. Arkada
   * hikâye varsa ORAYA, yoksa önceki hikâyenin son parçasına durulur; yazarın
   * tek hikâyesi ise izleyici kapanır. Hedef sıra, bellek güncellenmeden ÖNCEki
   * kuyruğa göre hesaplanır: silinen parçalar listeden düşünce arkadaki hikâye
   * persin o sıraya kayar, tek `setIndex` yeter.
   */
  const handleStoryDeleted = useCallback(
    (deletedId: string) => {
      setSheetOpen(false);
      const target = indexAfterStoryRemoval(queue, deletedId);
      removeStoryLocal(deletedId);
      if (target === null) {
        markAuthorViewedLocally(authorId);
        collapse();
        return;
      }
      if (lastShown.current) setPrevShard(lastShown.current);
      setEnterDir(1);
      setIndex(target);
      // Silinen parçadan kalan "medya yüklenemedi" uyarısı sonraki hikâyeye
      // taşınmasın; kare anahtarı değişse de bayrak anahtarla tutulur.
      setFailedKey(null);
      setReplyHint(t('story.player.deleted'));
    },
    [authorId, collapse, queue, t]
  );

  // Açılış: tam ekranı karttan büyütmek tüm içeriği (yazı, degrade, video)
  // küçük ölçekte yeniden rasterize ettiği için titreme yaratıyordu. Instagram
  // gibi hızlı ve oturaklı açılış: siyah zemin 130 ms'de kapanır, medya 0.93
  // ölçekten 1'e 210 ms'de süzülür, arayüz ölçeklenmeden 180 ms'de belirir.
  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(backdrop, {
        toValue: 1,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(enter, {
        toValue: 1,
        duration: 210,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(chrome, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [backdrop, chrome, enter]);

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (neighborTimer.current) clearTimeout(neighborTimer.current);
      // Rota başka yoldan kapandıysa bekçi zamanlayıcısı alttaki ekranı
      // geri götürmemeli; burada sökülür.
      if (closeTimer.current) clearTimeout(closeTimer.current);
      const animation = clock.current.animation;
      clock.current.animation = null;
      animation?.stop();
      // Klavye odağı ekranla birlikte yok olmazsa alttaki ekran dokunulmaz
      // kalabilir: geri tuşu veya yönlendirme ile çıkan kullanıcı Keşfet'i
      // yanıt vermez hâlde bulur. Kapanırken bırakılmamalı.
      Keyboard.dismiss();
      // Yerel sürücüye bağlanan düğümler View ile birlikte yok olmaz: her
      // izleme oturumu animasyon grafiğine birkaç düğüm bırakır. Birikirlerse
      // çizim iş parçacığı yorulur ve akışa dönünce uygulama donmuş görünür.
      // Sökülme sırasında değerler de yerelden koparılır.
      detachLocal(progress);
      detachLocal(hero);
      detachLocal(backdrop);
      detachLocal(enter);
      detachLocal(pull);
      detachLocal(fade);
      detachLocal(chrome);
      detachLocal(shardIn);
      detachLocal(panXY.x);
      detachLocal(panXY.y);
    },
    [backdrop, chrome, enter, fade, hero, panXY, progress, pull, shardIn]
  );

  // ------------------------------------------------------------- analytics --

  /**
   * Yazar "okundu" işareti burada konur: hikâye görünmeye başladıktan ve siyah
   * zemin şeridi örttükten sonra. Şerit kartına dokunuş anında işaretlemek
   * listeyi yeniden sıralıyor; Android'de dokunulan avatar göz önünde kayıyor
   * ve hikâye ancak ondan sonra açılıyordu. İzleyici açıkken sıralama altta,
   * görünmeden güncellenir; kapanışta kart zaten "izlendi" hâlindedir.
   */
  const hasCurrent = current !== null;
  useEffect(() => {
    if (!hasCurrent || viewedMarkedRef.current === authorId) return undefined;
    const timer = setTimeout(() => {
      if (closing.current || viewedMarkedRef.current === authorId) return;
      viewedMarkedRef.current = authorId;
      markAuthorViewedLocally(authorId);
    }, 260);
    return () => clearTimeout(timer);
  }, [authorId, hasCurrent]);

  useEffect(() => {
    if (!current || !story || story.viewedByMe) return;
    patchStoryLocal(current.storyId, {
      viewedByMe: true,
      viewCount: story.viewCount + 1,
    });
    void recordStoryViews([current.storyId]).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.storyId]);

  // Yazarın kuyruğu bitti: izde ilerle, iz bittiyse şeritteki sıradaki yazara
  // geç, o da yoksa kapan.
  useEffect(() => {
    if (shards.length === 0 || index < shards.length) return;
    markAuthorViewedLocally(authorId);
    // Geri sarılmış bir yazarın sonuna varınca yeni bir yazar açılmaz; izdeki
    // sonraki durak neredeyse oraya dönülür.
    const known = trail.current[cursor.current + 1];
    if (known && known !== authorId) {
      cursor.current += 1;
      applyAuthor(known, false, 1);
      return;
    }
    const following = tray.items.find(
      (entry) => entry.userId !== authorId && !visited.current.has(entry.userId) && entry.storyCount > 0
    );
    if (!following) {
      // Sayfa açıkken izleyiciyi uçurmak, okunan bağlantıyla birlikte ekranı da
      // yok eder: kapanış sayfanın kapatılmasına devredilir.
      if (linkSheet !== null) {
        exitAfterLink.current = true;
        return;
      }
      collapse();
      return;
    }
    // İzin ucu her ileri geçişte budanır: geri, yalnızca gerçekten gelinen
    // yollarda yürür.
    trail.current = [...trail.current.slice(0, cursor.current + 1), following.userId];
    cursor.current += 1;
    applyAuthor(following.userId, false, 1);
    setReplyHint(t('story.player.nextAuthor'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, shards.length]);

  // İz geri sarılınca varılan yazarın kuyruğu yüklenir yüklenmez SON karesine
  // konulur; aksi halde "önceki yazar" onun hikâyesinin başına düşürürdü.
  useEffect(() => {
    if (!landLast.current || shards.length === 0) return;
    landLast.current = false;
    setIndex(shards.length - 1);
  }, [authorId, shards.length]);

  // Bölüm değişimi: Instagram'daki gibi yatay geçiş. Yeni kare bir taraftan
  // kayarak girer, önceki kare ters yöne kayar; solma/gölge yok. Konum sistemi
  // varsayılan bir ölçek/alfa değil doğrudan yer değiştirmedir.
  // İlk karede geçiş yok: onun açılışı zaten `enter` süzülmesiyle geliyor;
  // iki animasyon üst üste binince açılış titriyordu.
  const firstShardShown = useRef(false);
  useLayoutEffect(() => {
    if (!current) return undefined;
    if (!firstShardShown.current) {
      firstShardShown.current = true;
      shardIn.setValue(1);
      return undefined;
    }
    if (skipSlideOnce.current) {
      // Parmakla sürükleme zaten kareyi yerine taşıdı; ikinci kez kaydırma.
      skipSlideOnce.current = false;
      shardIn.setValue(1);
      return undefined;
    }
    shardIn.setValue(0);
    const animation = Animated.timing(shardIn, {
      toValue: 1,
      duration: 220,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.key]);

  // Sürükleme sırasında kenardan görünecek komşu karenin görseli: aynı yazar
  // kuyruğunda kardeş parça; sınırda bir sonraki/önceki yazarın ilk/son karesi.
  useEffect(() => {
    neighborPreview.current = (dir: 1 | -1) => {
      const adjacent = shards[index + dir];
      if (adjacent) {
        return adjacent.media.kind === 'photo' ? adjacent.media.url : adjacent.media.thumbUrl;
      }
      if (dir > 0) {
        const known = trail.current[cursor.current + 1];
        const nextAuthorId =
          known && known !== authorId
            ? known
            : tray.items.find(
                (entry) =>
                  entry.userId !== authorId && !visited.current.has(entry.userId) && entry.storyCount > 0
              )?.userId ?? null;
        if (!nextAuthorId) return null;
        const first = getAuthorStoriesSnapshot(nextAuthorId).stories[0]?.media[0];
        if (first) return first.kind === 'photo' ? first.url : first.thumbUrl;
        return tray.items.find((entry) => entry.userId === nextAuthorId)?.previewThumbUrl ?? null;
      }
      const prevAuthorId = trail.current[cursor.current - 1];
      if (!prevAuthorId) return null;
      const prevStories = getAuthorStoriesSnapshot(prevAuthorId).stories;
      const lastStory = prevStories[prevStories.length - 1];
      const lastMedia = lastStory?.media[lastStory.media.length - 1];
      if (lastMedia) return lastMedia.kind === 'photo' ? lastMedia.url : lastMedia.thumbUrl;
      return tray.items.find((entry) => entry.userId === prevAuthorId)?.previewThumbUrl ?? null;
    };
  });

  // Önceki kare yalnızca geçiş boyunca altta kalır; solma bitince sökülür ki
  // ikinci bir tam ekran görüntü bellekte oyalanmasın.
  useEffect(() => {
    if (!current || !prevShard) return undefined;
    const timer = setTimeout(() => setPrevShard(null), 360);
    return () => clearTimeout(timer);
  }, [current, prevShard]);

  // Sıradaki kareler önceden ısıtılır: aynı yazarın sonraki fotoğrafı ve kuyruk
  // sonuna yaklaşınca sıradaki yazarın hikâyeleri ile ilk fotoğrafı. Geçiş anı
  // ağ beklemesine düşmesin; yine de yalnızca birazdan izlenecek medya inilir.
  const nearEnd = shards.length > 0 && index >= shards.length - 2;
  useEffect(() => {
    if (!current) return undefined;
    const nextShard = shards[index + 1];
    if (nextShard?.media.kind === 'photo') {
      void Image.prefetch(nextShard.media.url, 'memory-disk');
    }
    if (!nearEnd) return undefined;
    const known = trail.current[cursor.current + 1];
    const nextAuthor =
      known && known !== authorId
        ? known
        : tray.items.find(
            (entry) => entry.userId !== authorId && !visited.current.has(entry.userId) && entry.storyCount > 0
          )?.userId ?? null;
    if (!nextAuthor) return undefined;
    let cancelled = false;
    void loadAuthorStories(nextAuthor)
      .then(() => {
        if (cancelled) return;
        const first = getAuthorStoriesSnapshot(nextAuthor).stories[0]?.media[0] ?? null;
        if (first?.kind === 'photo') void Image.prefetch(first.url, 'memory-disk');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authorId, current, index, nearEnd, shards, tray.items]);

  useEffect(() => {
    if (!replyHint) return undefined;
    const timer = setTimeout(() => setReplyHint(null), 1800);
    return () => clearTimeout(timer);
  }, [replyHint]);

  // ------------------------------------------------------------ gestures ---

  // Aşağı kaydırıp kapatma: kart parmağın bıraktığı yerden aşağı süzülüp
  // hafifçe küçülürken zemin ve arayüz söner; avatar toplanması beklenmez.
  const dismissDown = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    stopClock();
    Keyboard.dismiss();
    setDismissing(true);
    const height = screen.height || 1;
    const ms = 230;
    closeTimer.current = setTimeout(finishClose, ms + 600);
    try {
      Animated.parallel([
        Animated.timing(panXY.y, {
          toValue: height * 0.42,
          duration: ms,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pull, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(chrome, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) finishClose();
      });
    } catch {
      finishClose();
    }
  }, [backdrop, chrome, fade, finishClose, panXY, pull, screen.height, stopClock]);

  const releasePan = useCallback(() => {
    // Yay yerine kısa, tek yönli zamanlama: spring geri çağrısı sürüklemenin
    // ortasında gelince kare titreşerek yerine oturuyordu. Easing.out ile parmak
    // çekildiği yerden süzülüp durur, geçişin önünü kesmez.
    Animated.parallel([
      Animated.timing(panXY.x, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(panXY.y, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(pull, {
        toValue: 0,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [panXY, pull]);

  const clearHold = useCallback(() => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  /**
   * PanResponder bir kez kurulur ve elleçleyiciler güncel eylemleri bu aynadan
   * okur; böylece sürükleme, yeniden kurulumda yarıda kesilmez.
   */
  const gestureActions = useRef({ collapse, dismissDown, next, previous, releasePan });
  useEffect(() => {
    gestureActions.current = { collapse, dismissDown, next, previous, releasePan };
  });

  /**
   * Dokunuş sözleşmesi:
   * - basılı tutma (HOLD_MS) → ileri sarma,
   * - yatay sürükleme → sonraki/önceki, aşağı sürükleme → toplama,
   * - kıpırdamayan dokunuş → ekranın kenar üçlerinde geçiş, ortada duraklatma.
   * Sol kenar SÜREKLİ geri yürür: yazarın ilk karesindeyken bir önceki yazarın
   * SON karesine düşer, orada da geriye devam edilirse iz böylece uzar gider.
   * Bölge kararı sürüklemenin bitiş noktasından değil, parmağın değdiği
   * `x0`'dan yapılır; böylece küçük bir kayma geçiş sayılmaz, geçiş isteyen
   * kullanıcı da hikâyeyi dondurmaz.
   */
  const responder = useMemo(
    () =>
      // Elleçleyiciler ref'leri yalnızca dokunuş geri çağrılarında okur, render
      // sırasında değil; fabrika çağrısı bu yüzden muaf tutulur.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        // Yerleşik web sayfası açıkken parmak hikâyeye değil sayfaya aittir.
        // Kök responder'ı ele alırsa Android dokunmayı üstteki JS bileşenine
        // keser; WebView hiçbir kare alamaz, sayfa kaydırılamaz ve bağlantılara
        // dokunulamaz — düğmeler çalışırken sayfanın ölü görünmesinin nedeni bu.
        onStartShouldSetPanResponder: () => !live.current.web,
        onMoveShouldSetPanResponder: (_evt, state) =>
          ownsTouch.current && gesture.current.axis !== null && (Math.abs(state.dx) > 4 || Math.abs(state.dy) > 4),
        onMoveShouldSetPanResponderCapture: (_evt, state) =>
          ownsTouch.current && gesture.current.axis !== null && (Math.abs(state.dx) > 4 || Math.abs(state.dy) > 4),
        onShouldBlockNativeResponder: () => false,
        onPanResponderGrant: (_evt, state) => {
          // Dokunmanın başladığı yatay nokta: bölgeler sürüklenmeden sonra
          // değil, parmağın değdiği yerden belirlenir.
          ownsTouch.current = true;
          gesture.current = { axis: null, moved: false, x0: state.x0, neighborDir: null };
          clearHold();
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            gesture.current.moved = true;
            setFastForward(true);
          }, HOLD_MS);
        },
        onPanResponderMove: (_evt, state) => {
          const { dx, dy } = state;
          if (!gesture.current.axis) {
            if (Math.abs(dx) > AXIS_SLOP_X && Math.abs(dx) > Math.abs(dy)) gesture.current.axis = 'x';
            else if (dy > AXIS_SLOP_Y && Math.abs(dy) > Math.abs(dx)) gesture.current.axis = 'y';
          }
          if (!gesture.current.axis) return;
          if (live.current.fast) {
            setFastForward(false);
          }
          clearHold();
          gesture.current.moved = true;
          if (gesture.current.axis === 'x') {
            panXY.x.setValue(dx);
          } else {
            // Aşağı çekme: kart parmağı takip eder, ilerleme ölçeği ve zemini sürer.
            const height = live.current.height || 1;
            const dyDown = Math.max(0, dy);
            panXY.y.setValue(dyDown);
            pull.setValue(Math.min(1, dyDown / Math.max(1, height * 0.32)));
          }
          if (gesture.current.axis === 'x' && Math.abs(dx) > 6) {
            const dir: 1 | -1 = dx < 0 ? 1 : -1;
            if (gesture.current.neighborDir !== dir) {
              gesture.current.neighborDir = dir;
              const uri = neighborPreview.current(dir);
              const value = uri ? { dir, uri } : null;
              dragNeighborRef.current = value;
              setDragNeighbor(value);
            }
          }
        },
        onPanResponderRelease: (_evt, state) => {
          ownsTouch.current = false;
          clearHold();
          const wasFast = live.current.fast;
          const width = live.current.width || 1;
          const actions = gestureActions.current;
          setFastForward(false);
          const axis = gesture.current.axis;
          if (axis === 'x') {
            const forward = state.dx < -width * SWIPE_RATIO;
            const backward = state.dx > width * SWIPE_RATIO;
            if (forward || backward) {
              const dir: 1 | -1 = forward ? 1 : -1;
              const preview = dragNeighborRef.current;
              if (preview && preview.dir === dir && preview.uri) {
                // Önizleme zaten parmağın altında: kareyi Instagram'daki gibi
                // kalan mesafeyi tamamlayarak yerine kaydır, sonra kareyi devret.
                const finish = () => {
                  panXY.x.setValue(0);
                  panXY.y.setValue(0);
                  dragNeighborRef.current = null;
                  setDragNeighbor(null);
                  skipSlideOnce.current = true;
                  if (forward) actions.next();
                  else actions.previous();
                };
                Animated.parallel([
                  Animated.timing(panXY.x, {
                    toValue: -dir * width,
                    duration: 190,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                  }),
                  Animated.timing(panXY.y, {
                    toValue: 0,
                    duration: 190,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                  }),
                ]).start(({ finished }) => {
                  if (finished) finish();
                });
                return;
              }
              panXY.x.setValue(0);
              panXY.y.setValue(0);
              dragNeighborRef.current = null;
              setDragNeighbor(null);
              if (forward) actions.next();
              else actions.previous();
              return;
            }
            actions.releasePan();
            if (dragNeighborRef.current) clearNeighborAfter(200);
            return;
          }
          if (axis === 'y') {
            const dismiss = state.dy > DISMISS_DISTANCE || (state.dy > 48 && state.vy > 0.55);
            if (dismiss) {
              actions.dismissDown();
              return;
            }
            actions.releasePan();
            if (dragNeighborRef.current) clearNeighborAfter(200);
            return;
          }
          if (!gesture.current.moved) {
            if (wasFast) return;
            // Yanıt yazılırken ekranın boş yerine dokunmak yalnızca klavyeyi
            // kapatır: hikâye ne durur ne ilerler, yazılan metin yerinde kalır.
            if (live.current.composing) {
              Keyboard.dismiss();
              return;
            }
            // Üç bölgeli dokunuş: sol önceki, sağ sonraki, orta duraklat/sürdür.
            // Eskiden her dokunuş duraklattığı için "sonraki hikâyeye geçeyim"
            // diyen kullanıcı hikâyeyi donduruyordu. Ölçüm gelmeden bölgelere
            // güvenilmez; enlem 0 iken davranış eski hâline düşer. Bölgeler
            // fizikseldir ve RTL'de aynalanmaz: Arapça/Farsça yüzlerde de ekranın
            // sağı bir sonraki hikâye (akış yönüyle değil, parmakla anlatılır).
            const x = gesture.current.x0;
            if (width < 100) {
              setPaused((value) => !value);
            } else if (x < width * TAP_ZONE) {
              actions.previous();
            } else if (x > width * (1 - TAP_ZONE)) {
              actions.next();
            } else {
              setPaused((value) => !value);
            }
            return;
          }
          actions.releasePan();
        },
        onPanResponderTerminate: () => {
          ownsTouch.current = false;
          clearHold();
          setFastForward(false);
          gestureActions.current.releasePan();
          if (dragNeighborRef.current) clearNeighborAfter(200);
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [clearHold, clearNeighborAfter, gesture, live, ownsTouch, panXY, pull]
  );

  // -------------------------------------------------------------- actions --

  async function toggleLike() {
    if (!story) return;
    const wanted = !story.likedByMe;
    patchStoryLocal(story.id, {
      likedByMe: wanted,
      likeCount: Math.max(0, story.likeCount + (wanted ? 1 : -1)),
    });
    try {
      const out = await setStoryLike(story.id, wanted);
      patchStoryLocal(story.id, { likedByMe: out.likedByMe, likeCount: out.likeCount });
    } catch {
      patchStoryLocal(story.id, { likedByMe: story.likedByMe, likeCount: story.likeCount });
    }
  }

  async function sendReply() {
    const body = replyText.trim();
    if (!body || !story || replyBusy) return;
    setReplyBusy(true);
    // Hangi bölüm yanıtlandıysa sohbete o medyanın önizlemesi düşer.
    const media = current?.media ?? story.media[0] ?? null;
    try {
      const out = await replyToStory(story.id, body);
      patchStoryLocal(story.id, { replyCount: story.replyCount + 1 });
      setReplyText('');
      setReplyOpen(false);
      setReplyHint(t('story.player.replySent'));
      if (out.conversationId && media) {
        // Yanıt metni ve hikâye medyası normal sohbet hattıyla tek mesaj olur;
        // balon medya eklerinde çerçevesiz çizildiği için ekstra bir görünüm
        // gerekmez. Gönderim tutmazsa yanıt yine de sunucudadır.
        await sendStoryReplyMessage({ conversationId: out.conversationId, story, media, body });
        // Klavye sohbet ekranına taşınmaz; hikâye ekranı örtülünce kaldırma
        // animasyonu askıda kalmasın.
        Keyboard.dismiss();
        router.push({ pathname: '/chat/[id]', params: { id: out.conversationId } });
      }
    } catch {
      setReplyHint(t('story.errors.reply'));
    } finally {
      setReplyBusy(false);
    }
  }

  /**
   * Bağlantı uygulama içinde açılır; Sohbet'teki link davranışıyla aynı kural.
   * Sayfa bu ekranın kendi ağacında çizilir: izleyici zaten saydam bir modal
   * olarak sunulu, kökteki <CampaignWebHost /> ikinci bir sunum olmadığı için
   * dokunuş hiçbir şey olmadan kalıyordu.
   *
   * Akış bilinçli olarak durdurulmaz: sayfa ekranın çoğunu örtse de hikâye
   * kendi zamanında ilerler, kullanıcı sayfayı kapatınca izlemeye kaldığı yerden
   * devam eder. Kuyruk sayfa açıkken bitiyorsa kapanış bekletilir; okunan
   * bağlantının üstünde izleyici kaybolmaz.
   */
  const openLink = useCallback((url: string) => {
    if (!url) return;
    setLinkSheet({ url, title: null, token: Date.now() });
  }, []);

  /**
   * Mağaza rozetleri uygulama içi sayfada değil sistem üzerinden açılır:
   * App Store / Google Play bağlantıları kendi mağaza uygulamalarında
   * karşılanmalı, yoksa tarayıcıya düşmeli.
   */
  const openStore = useCallback((url: string) => {
    if (!url) return;
    void Linking.openURL(url).catch(() => {});
  }, []);

  /**
   * "Ara" düğmesi: kendi hikâyende arama başlatılmaz; izleyici için mevcut
   * arama akışı (`startCall`) çalışır, hata (yetersiz coin dâhil) aynı
   * `alertCallError` ile bildirilir. Ücret sunucuda arananın profilindeki
   * dakika başı coinden hesaplanır.
   */
  const openCall = useCallback(() => {
    const target = story?.userId ?? authorId;
    if (!target || isOwner || !authorCallable) return;
    startCall(target).catch(coins.alertCallError);
  }, [authorCallable, authorId, coins.alertCallError, isOwner, startCall, story?.userId]);

  const closeLink = useCallback(() => {
    setLinkSheet(null);
    if (exitAfterLink.current) {
      exitAfterLink.current = false;
      collapse();
    }
  }, [collapse]);

  /**
   * Android geri tuşu izleyiciyi doğrudan yığından düşürüyordu: klavye ve
   * odaklı giriş kutusu ekranla birlikte yok olur, akışa dönüldüğünde pencere
   * hâlâ klavyeye odaklı kaldığı için uygulama donmuş görünüyordu. Tuş artık
   * aynı yollardan geçer — önce açık yüzey kapanır, en son izleyici toplanır.
   * Yalnızca izleyici görünürken dinlenir; üstteki ekranın geri davranışına
   * dokunmaz.
   */
  useEffect(() => {
    if (!focused) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      // Toplanma zaten başladıysa söz hakkı yok: sistem yığından düşürsün.
      if (dismissing) return false;
      if (linkSheet) {
        closeLink();
        return true;
      }
      // Alt sayfa önce kendi kapanır: kullanıcı bir şey seçmişken bütün
      // izleyicinin uçmasını beklemeyiz.
      if (sheetOpen) {
        setSheetOpen(false);
        return true;
      }
      if (replyOpen) {
        setReplyOpen(false);
        Keyboard.dismiss();
        return true;
      }
      collapse();
      return true;
    });
    return () => subscription.remove();
  }, [closeLink, collapse, dismissing, focused, linkSheet, replyOpen, sheetOpen]);

  const dragDim = pull.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
  const dragScale = pull.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9], extrapolate: 'clamp' });
  const heroStyle = {
    transform: [
      { translateX: hero.interpolate({ inputRange: [0, 1], outputRange: [heroVec.tx, 0] }) },
      {
        translateY: Animated.add(
          hero.interpolate({ inputRange: [0, 1], outputRange: [heroVec.ty, 0] }),
          panXY.y
        ),
      },
      {
        scale: Animated.multiply(
          hero.interpolate({ inputRange: [0, 1], outputRange: [heroVec.scale, 1] }),
          dragScale
        ),
      },
    ],
    // Kapanışta büzülen şey koyu bir dikdörtgen değil, medyanın kendisi olsun:
    // siyah zemin ilk yarıda kalkar, kart son %12'ye kadar tam opak kalıp sonra
    // avatarın içinde erir. Opaklığın geç düşmesi Android'de önemlidir; video
    // yüzeyi ayrı çizildiği için üst görünümün saydamlığını tam izlemez ve
    // erken solma kareyi gri gösteriyordu.
    opacity: Animated.multiply(
      hero.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 0.8, 1] }),
      fade
    ),
  };

  const top = insets.top + spacing.sm;
  const bottom = insets.bottom + spacing.md;

  return (
    <Animated.View
      style={[styles.root, heroStyle]}
      pointerEvents={dismissing ? 'none' : 'auto'}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width === screen.width && height === screen.height) return;
        setScreen({ width, height });
      }}
      {...responder.panHandlers}
    >
      {/* Siyah zemin kendi katmanında: medya ve arayüzden bağımsız, aşağı
          çekildikçe açılır ve alttaki ekranı gösterir. */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: Animated.multiply(backdrop, dragDim) }]}
      />
      {display && screen.width > 0 ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: enter,
              transform: [
                { translateX: panXY.x },
                { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] }) },
              ],
            },
          ]}
        >
          {/* Alttaki kare: yeni kare kayarak girerken önceki kare ters yöne kayar. */}
          {underShard ? (
            <Animated.View
              key={`under:${underShard.key}`}
              style={[
                StyleSheet.absoluteFill,
                current
                  ? {
                      transform: [
                        {
                          translateX: shardIn.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, -enterDir * screen.width],
                          }),
                        },
                      ],
                    }
                  : null,
              ]}
            >
              <StillFrame
                uri={underShard.media.kind === 'photo' ? underShard.media.url : underShard.media.thumbUrl}
              />
            </Animated.View>
          ) : null}
          {/* Yatay sürüklemede komşu hikâye: parmakla birlikte kenardan girer. */}
          {dragNeighbor ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ translateX: dragNeighbor.dir * screen.width }] },
              ]}
            >
              {dragNeighbor.uri ? (
                <StillFrame uri={dragNeighbor.uri} />
              ) : (
                <View style={[StyleSheet.absoluteFill, styles.backdrop]} />
              )}
            </View>
          ) : null}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  {
                    translateX: shardIn.interpolate({
                      inputRange: [0, 1],
                      outputRange: [enterDir * screen.width, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <ShardSurface
              key={display.key}
              shard={display}
              muted={muted}
              // Tutulan kare bekleme boyunca donar: video geride akmaya devam etmez.
              paused={frozen || !current}
              fastForward={current ? fastForward : false}
              failed={failedKey === display.key}
              restartToken={restartToken}
              onFailed={() => setFailedKey(display.key)}
              onVideoProgress={(ratio) => {
                if (current) progress.setValue(ratio);
              }}
              onVideoEnd={next}
            />
          </Animated.View>
          {current ? (
            <View
              pointerEvents="box-none"
              style={{
                position: 'absolute',
                left: rect.x,
                top: rect.y,
                width: Math.max(1, rect.width),
                height: Math.max(1, rect.height),
              }}
            >
              <StoryOverlayLayer
                items={storyOverlayItems(current.media.overlays, current.key)}
                box={{ width: rect.width, height: rect.height }}
                mode="readonly"
                callPricePerMinute={callPricePerMinute}
                onOpenLink={openLink}
                onOpenStore={openStore}
                onOpenCall={openCall}
              />
            </View>
          ) : null}
        </Animated.View>
      ) : screen.width > 0 && authorState.status === 'loading' && shards.length === 0 ? (
        // İlk açılış: gösterge yerine şerit kartının bulanık küçük resmi durur.
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: enter,
              transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1] }) }],
            },
          ]}
        >
          <StillFrame uri={openingUri} />
        </Animated.View>
      ) : null}

      {/* Üst/alt örtüler degrade: düz siyah şerit, medyanın üstünde sert bir
          çizgi bırakıyordu. Yumuşak geçiş hem metni okunur kılar hem de ray ile
          başlığın ekrana "yapışık" değil medyanın üzerinde yüzen bir katman
          gibi durmasını sağlar. */}
      {current ? (
        <Animated.View pointerEvents="none" style={[styles.topScrim, { opacity: chrome }]}>
          <LinearGradient
            colors={['rgba(0,0,0,0.66)', 'rgba(0,0,0,0.30)', 'rgba(0,0,0,0)']}
            locations={[0, 0.42, 1]}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.bottomScrim, { opacity: chrome }]}>
        <LinearGradient
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0.74)']}
          locations={[0, 0.46, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {current ? (
        <Animated.View style={[styles.railWrap, { top, opacity: chrome }]} pointerEvents="none">
          <StoryProgressRail
            count={Math.max(1, shards.length)}
            index={current.shardIndex}
            storyStarts={storyStarts}
            progress={progress}
          />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[styles.header, { top: top + 16, opacity: chrome }]}
        pointerEvents={sheetOpen ? 'none' : 'box-none'}
      >
        {story ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/u/[username]', params: { username: story.username, id: story.userId } })
              }
              style={({ pressed }) => [styles.authorChip, pressed ? { opacity: 0.85 } : null]}
            >
              <View style={styles.authorRing}>
                <Image
                  source={{ uri: story.avatarUrl ?? undefined }}
                  style={styles.authorAvatar}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                {!isOwner && authorInfo.presence?.isOnline ? (
                  <View pointerEvents="none" style={styles.authorOnlineDot} />
                ) : null}
              </View>
              {/* Tek satır: kullanıcı adı ve kalan süre. İki satırlı künye,
                  ray ile birlikte gereksiz yere yer yiyordu. */}
              <View style={styles.authorMeta}>
                <AppText variant="caption" color="#FFFFFF" numberOfLines={1} style={styles.authorName}>
                  {story.username}
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.66)" numberOfLines={1} style={styles.authorDot}>
                  ·
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.66)" numberOfLines={1} style={styles.authorExpiry}>
                  {t('story.tray.expiringIn', { time: remainingLabel(story.expiresAt) })}
                </AppText>
              </View>
            </Pressable>
            <View style={styles.headerActions}>
              {isOwner ? (
                <HeaderButton
                  icon="eye-outline"
                  label={String(story.viewCount)}
                  onPress={() => current && router.push(storyViewersHref(current.storyId))}
                />
              ) : null}
              {/* Ses düğmesi sahibine de gerekiyor: kendi paylaşımını izlerken
                  sesi açacağı hiçbir yol yoktu. Simge şu anki durumu gösterir. */}
              <HeaderButton
                icon={muted ? 'volume-mute' : 'volume-high'}
                onPress={() => setMuted((value) => !value)}
                hideLabel
              />
              <HeaderButton icon="ellipsis-horizontal" onPress={() => setSheetOpen(true)} />
            </View>
          </>
        ) : null}
      </Animated.View>

      {paused ? (
        <View pointerEvents="none" style={[styles.stateHint, { top: screen.height * 0.42 }]}>
          <Ionicons name="pause" size={16} color="#FFFFFF" />
          <AppText variant="small" color="#FFFFFF">
            {t('story.player.paused')}
          </AppText>
        </View>
      ) : null}

      {fastForward ? (
        <View pointerEvents="none" style={[styles.stateHint, { top: screen.height * 0.42 }]}>
          <Ionicons name="play-skip-forward" size={16} color="#FFFFFF" />
        </View>
      ) : null}

      {replyHint ? (
        <View pointerEvents="none" style={[styles.toast, { bottom: bottom + 92 }]}>
          <AppText variant="caption" color="#FFFFFF">
            {replyHint}
          </AppText>
        </View>
      ) : null}

      {/* Klavye kaldırması ve arayüz opaklığı ayrı düğümlerde, ikisi de native
          sürücüyle yürür. İç düğüm box-none kalır ki satır aralarına dokunan
          dokunuşlar hikâyeyi ilerletmeye devam etsin. */}
      <Animated.View
        pointerEvents={sheetOpen ? 'none' : 'box-none'}
        style={[
          styles.footer,
          {
            bottom,
            transform: [
              { translateY: lift.lift.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) },
            ],
          },
        ]}
      >
        <Animated.View style={{ opacity: chrome }} pointerEvents="box-none">
          {story && story.caption ? (
            <View style={styles.caption}>
              <AppText variant="caption" color="#FFFFFF">
                {story.caption}
              </AppText>
              {story.locationLabel ? (
                <View style={styles.captionLocation}>
                  <Ionicons name="location" size={12} color="#FFFFFF" />
                  <AppText variant="small" color="#FFFFFF" numberOfLines={1}>
                    {story.locationLabel}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          {!isOwner && story && !replyOpen && authorCallable ? (
            <StoryAuthorCallBar
              username={story.username}
              pricePerMinute={authorInfo.pricePerMinute}
              presence={authorInfo.presence}
              onCall={openCall}
            />
          ) : null}

          {isOwner ? (
            <View style={styles.ownerRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => current && router.push(storyViewersHref(current.storyId))}
                style={styles.ownerPill}
              >
                <Ionicons name="eye-outline" size={16} color="#FFFFFF" />
                <AppText variant="caption" color="#FFFFFF">
                  {t('story.player.viewers', { count: story?.viewCount ?? 0 })}
                </AppText>
              </Pressable>
              {story && story.replyCount > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => current && router.push(storyViewersHref(current.storyId, 'repliers'))}
                  style={styles.ownerPill}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={15} color="#FFFFFF" />
                  <AppText variant="caption" color="#FFFFFF">
                    {t('story.player.replies', { count: story.replyCount })}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : replyOpen ? (
            <View style={styles.replyRow}>
              <TextInput
                value={replyText}
                onChangeText={setReplyText}
                placeholder={t('story.player.replyPlaceholder')}
                placeholderTextColor="rgba(255,255,255,0.62)"
                multiline
                maxLength={240}
                style={styles.replyInput}
                autoFocus
                submitBehavior="newline"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('story.player.send')}
                onPress={() => void sendReply()}
                disabled={replyBusy || replyText.trim().length === 0}
                hitSlop={6}
                style={[styles.replySend, replyBusy || replyText.trim().length === 0 ? styles.dimmed : null]}
              >
                {replyBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={18} color="#FFFFFF" />
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={() => {
                  setReplyOpen(false);
                  Keyboard.dismiss();
                }}
                hitSlop={8}
                style={styles.replyClose}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.footerRow}>
              <Pressable accessibilityRole="button" onPress={() => setReplyOpen(true)} style={styles.replyBar}>
                <AppText variant="caption" color="rgba(255,255,255,0.86)">
                  {t('story.player.replyPlaceholder')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={story?.likedByMe ? t('story.player.unlikeAria') : t('story.player.likeAria')}
                onPress={() => void toggleLike()}
                hitSlop={6}
                style={styles.likeButton}
              >
                <Ionicons
                  name={story?.likedByMe ? 'heart' : 'heart-outline'}
                  size={26}
                  color={story?.likedByMe ? '#FF4D6D' : '#FFFFFF'}
                />
              </Pressable>
            </View>
          )}
        </Animated.View>
      </Animated.View>

      {sheetOpen && story ? (
        <StoryShareSheet
          story={story}
          currentUserId={userId}
          onClose={() => setSheetOpen(false)}
          onOpenViewers={(storyId) => router.push(storyViewersHref(storyId))}
          onDeleted={handleStoryDeleted}
        />
      ) : null}

      {/* Toplanma sırasında boş kart açılmaz: son hikâye silinince kuyruk
          boşalır ve kapanış animasyonu sürerken "hikâye bulunamadı" kartı
          solan ekranın ortasında parlayıp sönerdi. */}
      {shards.length === 0 && authorState.status !== 'loading' && !dismissing ? (
        <EmptyState
          onRetry={() => void loadAuthorStories(authorId, { force: true })}
          onCompose={onOpenComposer}
          onClose={collapse}
        />
      ) : null}

      {linkSheet ? (
        <CampaignWebStage key={linkSheet.token} sheet={linkSheet} onClose={closeLink} inline />
      ) : null}

      {/* Yetersiz coin uyarısındaki "coin ekle" bu sayfayı açar; sohbet ve
          profille aynı satın alma sayfası. */}
      {coins.sheet}
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------

function remainingLabel(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return '0m';
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return '<1m';
}

function HeaderButton({
  icon,
  label,
  onPress,
  hideLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label?: string;
  onPress: () => void;
  hideLabel?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.headerButton, pressed ? { opacity: 0.75 } : null]}
    >
      <Ionicons name={icon} size={hideLabel ? 22 : 20} color="#FFFFFF" />
      {label ? <Text style={styles.headerCount}>{label}</Text> : null}
    </Pressable>
  );
}

function EmptyState({
  onRetry,
  onCompose,
  onClose,
}: {
  onRetry: () => void;
  onCompose: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <View style={styles.emptyCard}>
        <Ionicons name="film-outline" size={32} color="rgba(255,255,255,0.72)" />
        <AppText color="rgba(255,255,255,0.9)" style={styles.emptyText}>
          {t('story.player.notFound')}
        </AppText>
        <View style={styles.emptyActions}>
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.pill}>
            <AppText variant="caption" color="#FFFFFF">
              {t('story.tray.retry')}
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onCompose} style={styles.pill}>
            <AppText variant="caption" color="#FFFFFF">
              {t('story.tray.add')}
            </AppText>
          </Pressable>
          {/* Boş ekranda akışa dönen tek kapı burası: sürükleyerek kapatma
              medya olmadığı için sezgisel değil, başlıkta da düğme yok. */}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.pill}>
            <AppText variant="caption" color="#FFFFFF">
              {t('common.back')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

interface ShardSurfaceProps {
  shard: StoryShard;
  muted: boolean;
  paused: boolean;
  fastForward: boolean;
  failed: boolean;
  /** Her artışta video başa sarar; fotoğraf annede sıfırlanır. */
  restartToken: number;
  onFailed: () => void;
  onVideoProgress: (ratio: number) => void;
  onVideoEnd: () => void;
}

/** Hikâye oynatıcısının sessize/sese geçişini tek kapıdan uygular. */
function applyStoryAudio(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
  if (!muted) player.volume = 1;
}

/**
 * Android'de ilk kare çizilirken oynatıcı henüz ses odağına geçmemişse
 * sessiz başlayabiliyor. İlk kare sonrası sessiz→sesli kısa geçiş, yerel
 * oynatıcının sesini ve odak isteğini tazeler; kullanıcı ikinci kez girmek
 * zorunda kalmaz.
 */
function kickStoryAudio(player: VideoPlayer) {
  player.muted = true;
  player.muted = false;
}

/**
 * Tek parçanın yüzeyi. Oynatıcı bileşen her parçada `key` ile yeniden
 * kurulur; böylece hook kuralları bozulmadan temiz bir video örneği kalır.
 */
function ShardSurface({
  shard,
  muted,
  paused,
  fastForward,
  failed,
  restartToken,
  onFailed,
  onVideoProgress,
  onVideoEnd,
}: ShardSurfaceProps) {
  const { t } = useI18n();
  const media = shard.media;
  const isVideo = media.kind === 'video';
  const player = useVideoPlayer(isVideo ? media.url : null, (instance) => {
    instance.muted = muted;
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.1;
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const audioKicked = useRef(false);
  /**
   * Video ilk karesini çizene kadar (ya da oynatma hata verirse) küçük resim
   * videonun üstünde kalır. Android'in çözemediği HEVC/.mov dosyalarında kare
   * hiç gelmiyor ve ekran boş kalıyordu; küçük resim hem açılışta içeriği
   * gösterir hem de hata halinde ekranı doldurur.
   */
  const [posterVisible, setPosterVisible] = useState(true);

  useEffect(() => {
    applyStoryAudio(player, muted);
  }, [muted, player]);

  useEffect(() => {
    if (!isVideo || restartToken === 0) return;
    try {
      // eslint-disable-next-line react-hooks/immutability
      player.currentTime = 0;
      if (!paused) player.play();
    } catch {
      // oynatıcı henüz hazır değil
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartToken]);

  useEffect(() => {
    if (!isVideo) return;
    try {
      // eslint-disable-next-line react-hooks/immutability
      player.playbackRate = fastForward ? VIDEO_FAST_RATE : 1;
    } catch {
      // oynatıcı henüz hazır değil
    }
  }, [fastForward, isVideo, player]);

  useEffect(() => {
    if (!isVideo) return;
    if (status.status !== 'readyToPlay') return;
    try {
      // Hazır duruma geçerken sesi yeniden uygula: ilk açılışta oynatıcı
      // kurulumu sırasındaki sessiz varsayılan sesi bastırabiliyor.
      applyStoryAudio(player, muted);
      if (paused) player.pause();
      else player.play();
    } catch {
      // durum geçişinde oyunca henüz bağlı olmayabilir
    }
  }, [isVideo, muted, paused, player, status.status]);

  useEffect(() => {
    if (!isVideo) return;
    if (status.status === 'error') onFailed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVideo, status.status]);

  useEffect(() => {
    if (!isVideo || status.status !== 'readyToPlay') return undefined;
    // İlk kare olayı gecikebilir ya da hiç gelmeyebilir; hazır durumdan sonra
    // posterin videoyu sonsuza kadar örtmemesi için kısa bir süre sonra kaldır.
    const timer = setTimeout(() => setPosterVisible(false), 900);
    return () => clearTimeout(timer);
  }, [isVideo, status.status]);

  useEventListener(player, 'timeUpdate', (event) => {
    if (!isVideo) return;
    const total = player.duration || 0;
    if (total > 0) onVideoProgress(Math.min(1, event.currentTime / total));
  });

  useEventListener(player, 'playToEnd', () => {
    if (isVideo) onVideoEnd();
  });

  if (isVideo) {
    return (
      <View style={StyleSheet.absoluteFill}>
        {/* Android'de varsayılan SurfaceView ayrı bir pencere katmanına çizilir;
            kök PanResponder'ın kaydırma/toplama hareketini ve kapanış
            dönüşümünü izlemez, dokunuşu kendi üstünde tutabiliyordu. Video
            fotoğraftaki gibi davransın diye doku tabanlı yüzey kullanılır ve
            dokunuşlar köke geçirilir (pointerEvents="none"). */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls={false}
            surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
            pointerEvents="none"
            onFirstFrameRender={() => {
              setPosterVisible(false);
              if (Platform.OS !== 'android' || muted || audioKicked.current) return;
              audioKicked.current = true;
              kickStoryAudio(player);
            }}
          />
        </View>
        {/* İlk kare gelmeden poster kalkmaz; oynatma hata verdiyse (ör. Android'in
            çözemediği HEVC/.mov) poster ekranda kalır, boş yüzey görünmez. */}
        {(posterVisible || failed) && media.thumbUrl ? <StillFrame uri={media.thumbUrl} /> : null}
        {failed ? <FailureNotice text={t('story.player.mediaFailed')} /> : null}
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Siyah bant kalmasın diye aynı kare, flu ve karartılmış kopyasıyla
          arka plana serilir; ön plan olduğu gibi "contain" durur. */}
      <Image
        source={{ uri: media.url }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={28}
        cachePolicy="memory-disk"
        pointerEvents="none"
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image
          source={{ uri: media.url }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          onError={onFailed}
        />
      </View>
      {failed ? <FailureNotice text={t('story.player.mediaFailed')} /> : null}
    </View>
  );
}

/**
 * Geçişte altta kalan (ya da ilk açılışta bekleme zeminini dolduran) statik
 * kare. Yalnızca görüntü çizer; ikinci bir video oynatıcı doğurmaz. Video
 * küçük resmi varsa o kullanılır, yoksa hiçbir şey çizilmez.
 */
function StillFrame({ uri }: { uri: string | null }) {
  if (!uri) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={28}
        cachePolicy="memory-disk"
      />
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
    </View>
  );
}

function FailureNotice({ text }: { text: string }) {
  return (
    <View style={[styles.center, styles.noticeScrim]}>
      <View style={styles.noticeCard}>
        <Ionicons name="cloud-offline-outline" size={22} color="#FFFFFF" />
        <AppText variant="caption" color="#FFFFFF">
          {text}
        </AppText>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  backdrop: { backgroundColor: '#000000' },
  center: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 232,
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 268,
  },
  railWrap: { position: 'absolute', left: spacing.xs, right: spacing.xs },
  header: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    zIndex: 5,
  },
  authorChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 0 },
  /**
   * Rozet: saydam zemin üzerindeki avatar, medyanın koyu yerinde kayboluyordu.
   * İnce halka + loş dolgu, hikâyenin kime ait olduğunu tek bakışta söyler.
   */
  authorRing: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.42)',
    padding: 1.5,
    backgroundColor: 'rgba(18,18,22,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatar: { width: 30, height: 30, borderRadius: radius.full, backgroundColor: colors.surfaceStrong },
  authorOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: 'rgba(18,18,22,0.95)',
  },
  authorMeta: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 5, minWidth: 0 },
  authorName: { fontWeight: '700', letterSpacing: 0.2, flexShrink: 1 },
  authorDot: { fontSize: 12, flexShrink: 0 },
  authorExpiry: { flexShrink: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  headerButton: {
    minHeight: 34,
    minWidth: 34,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    // Loş cam düğme: ikon ile medya arasındaki sınırı yumuşatır, dokunma
    // alanını da görünür kılar.
    backgroundColor: 'rgba(20,20,24,0.34)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  headerCount: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  footer: { position: 'absolute', left: spacing.md, right: spacing.md, zIndex: 6 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  replyBar: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  replyRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  replyInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 112,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    color: '#FFFFFF',
    fontSize: 15,
  },
  replySend: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  replyClose: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.55 },
  likeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ownerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  caption: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(0,0,0,0.42)',
    gap: 3,
  },
  captionLocation: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stateHint: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    // Medyanın ortasında çıplak ikon/b Yazı yerine loş bir kapsül: kısa süreli
    // durum bildirimleri ekranın içinde yüzen bir nesne gibi durur.
    minWidth: 52,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: 'rgba(16,16,20,0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: 'rgba(20,20,24,0.86)',
    zIndex: 8,
  },
  emptyCard: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl },
  emptyText: { textAlign: 'center' },
  emptyActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  pill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  noticeScrim: { backgroundColor: 'rgba(0,0,0,0.35)' },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(20,20,24,0.8)',
  },
});
