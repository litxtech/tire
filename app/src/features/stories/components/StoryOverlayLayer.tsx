import { Ionicons } from '@expo/vector-icons';
import {
  PanResponder,
  Pressable,
  View,
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import {
  CALL_MAX_SCALE,
  CALL_MIN_SCALE,
  STORE_MAX_SCALE,
  STORE_MIN_SCALE,
  TEXT_MAX_SIZE,
  TEXT_MIN_SIZE,
  nextOverlayScale,
} from '../overlays';
import type { StoryOverlay } from '../types';
import { StoryCallSticker } from './StoryCallSticker';
import { StoryStoreSticker } from './StoryStoreSticker';

/**
 * Medyanın üstüne basılan katmanlar.
 *
 * Okuma modunda (izleyici) katmanlar dokunmayı kendine geçirmez; tek istisna
 * bağlantı, mağaza ve "Ara" etiketleridir. Yazma modunda (düzenleyici) her
 * katman doğrudan parmağı izler: tek parmak anında sürükler (uzun basma
 * beklemez), iki parmak metin / mağaza / ara düğmesini ölçekler ve orta noktayı
 * taşır. Sürükleme sırasında React durumu değişmez; yalnızca Animated çeviri ve
 * ölçek değerleri güncellenir ve hareket kutunun içine kırpılır: katman kenara
 * yapışır, dışına taşmaz.
 *
 * Bırakış tek çizimde atomiktir: canlı görsel (animasyonlu çeviri/ölçek) React
 * katmanından yeni taban konumla AYNI çizimde kalkar. Eskiden görsel önce
 * sıfırlanıp taban sonra taşınıyordu; iki ayrı yerel güncelleme arasına bir kare
 * girdiğinde katman eski konuma sıçrayıp geri geliyordu ("ileri geri titreme").
 * Kırpma da bırakışta değil hareket boyunca yapıldığı için bırakılan yer ile
 * çizilen yer birebir aynıdır; animasyon yok.
 *
 * Pan elçisi katmanın kendisinde değil HER katmanın düğümünde durur. Eskiden tek
 * elçi kökteydi ve parmağın hangi katmana indiği `locationX/locationY` okunarak
 * bulunuyordu; Android bu koordinatları dokunan çocuğa göre verip kök elçiye
 * öyle ilettiği için eşleşme çoğu zaman boşa düşüyor, ne sürükleme ne de
 * dokunup seçme çalışıyordu. Şimdi dokunan düğüm kendi anahtarını closure'dan
 * bilir, mutlak koordinat hiç okunmaz; yalnızca parmak farkı kullanılır.
 */

/** Katman + istemci kimliği. Düzenleyicide kimlik `EditableOverlay.key`dir. */
export interface StoryOverlayItem {
  key: string;
  overlay: StoryOverlay;
}

interface OverlayBox {
  width: number;
  height: number;
}

export interface StoryOverlayLayerProps {
  items: StoryOverlayItem[];
  /** Medyanın çizildiği kutu; birim koordinatlar bu kutuya göre piksele döner. */
  box: { width: number; height: number };
  mode: 'readonly' | 'editable';
  onOpenLink?: (url: string) => void;
  /** İzleyicide mağaza rozetine dokunma; düzenleyicide kullanılmaz. */
  onOpenStore?: (url: string) => void;
  /** İzleyicide "Ara" düğmesine dokunma; düzenleyicide kullanılmaz. */
  onOpenCall?: () => void;
  /**
   * "Ara" düğmesinde gösterilen dakika başı coin: hikâye sahibinin profilindeki
   * `price_per_minute`. Aramada sunucunun faturaladığı değerle aynıdır.
   */
  callPricePerMinute?: number | null;
  /** Sürükleme bittiğinde yeni birim konum. */
  onMove?: (key: string, x: number, y: number) => void;
  /**
   * İki parmakla ölçekleme bittiğinde katmanın yeni `s` değeri: metin için
   * punto (12..140), mağaza/ara için medya genişliği oranı (0.25..0.95 / 0.30..0.95).
   */
  onResize?: (key: string, scale: number) => void;
  /** Çöp kutusuna bırakılan katman. */
  onDelete?: (key: string) => void;
  /** Katmana kısa dokunma (metni/bağlantıyı/ara düğmesini düzenlemek için). */
  onSelect?: (key: string) => void;
  selectedKey?: string | null;
  style?: StyleProp<ViewStyle>;
}

const TRASH_ZONE = 128;
const TRASH_HALF_WIDTH = 78;
/**
 * Dokunuş ile sürükleme arasındaki eşik. 3 px parmak titremesiyle aşılıyor,
 * metne kısa dokunuşlar yanlışlıkla taşıma sayılıp düzenlemeyi açmıyordu;
 * eşiğin altındaki oynama dokunuş sayılır ve bırakışta geri sıfırlanır.
 */
const DRAG_SLOP = 8;
/** İki parmak hareketi bu eşiğin altında dokunmadır; ölçek değişimi sayılmaz. */
const SCALE_SLOP = 0.015;
/** Sığdırma için puntoun inebileceği en alt sınır; altında okunmazdı. */
const TEXT_FIT_MIN = 8;

/** Ölçeklenebilir katmanın sınırları; ölçeklenemeyenlerde null. */
function scaleBoundsFor(overlay: StoryOverlay): { min: number; max: number } | null {
  if (overlay.t === 'store') return { min: STORE_MIN_SCALE, max: STORE_MAX_SCALE };
  if (overlay.t === 'call') return { min: CALL_MIN_SCALE, max: CALL_MAX_SCALE };
  if (overlay.t === 'text') return { min: TEXT_MIN_SIZE, max: TEXT_MAX_SIZE };
  return null;
}

/** Ölçeklenebilir katmanın taban `s` değeri; ölçeklenemeyende null. */
function baseScaleOf(overlay: StoryOverlay): number | null {
  if (overlay.t === 'store' || overlay.t === 'call' || overlay.t === 'text') return overlay.s;
  return null;
}

/**
 * Katmanın canlı el hareketi. `drag` tek parmak taşıması, `pinch` iki parmak
 * ölçekleme + orta nokta taşımasıdır. Parmak sayısı değişince (ikinci parmak
 * inince ya da biri kalkınca) taban yeniden alınır; böylece geçiş anında katman
 * sıçramaz, o ana kadarki çeviri/ölçek korunarak devam eder.
 */
type OverlayGesture =
  | {
      kind: 'drag';
      startX: number;
      startY: number;
      baseX: number;
      baseY: number;
      baseMult: number;
    }
  | {
      kind: 'pinch';
      startDist: number;
      startMidX: number;
      startMidY: number;
      baseX: number;
      baseY: number;
      baseMult: number;
    };

function overlayItemsFrom(overlays: StoryOverlay[], prefix: string): StoryOverlayItem[] {
  return overlays.map((overlay, index) => ({ key: `${prefix}:${index}`, overlay }));
}

export const storyOverlayItems = overlayItemsFrom;

/**
 * Sahnedeki metin katmanı; düzenleyici ve izleyici aynı sığdırma kuralını
 * paylaşır. Metin kutuya sığmıyorsa (çok uzun metin ya da klavye açıkken
 * küçülen sahne) punto ölçülen yüksekliğe göre kendiliğinden küçülür, taşıp
 * kesilmez. Ölçüm taban punto ve kutu ölçüsü değiştikçe baştan yapılır.
 */
function TextOverlayContent({
  overlay,
  box,
  selected,
  editable,
}: {
  overlay: Extract<StoryOverlay, { t: 'text' }>;
  box: OverlayBox;
  selected: boolean;
  editable: boolean;
}) {
  const { t } = useI18n();
  const empty = overlay.text.length === 0;
  const padH = overlay.bg ? spacing.sm : 0;
  const maxWidth = Math.max(64, box.width - spacing.xl);
  const maxHeight = Math.max(36, Math.round(box.height * 0.84));
  const textMaxWidth = Math.max(48, maxWidth - padH * 2 - 3);
  const textMaxHeight = Math.max(24, maxHeight - (overlay.bg ? 6 : 0) - 3);
  const baseSize = overlay.s;
  // Metin, punto, hizalama ya da kutu değişince sığdırma sıfırdan hesaplanır.
  const fitKey = `${baseSize}|${overlay.align}|${Math.round(textMaxWidth)}|${Math.round(textMaxHeight)}|${overlay.text}`;
  const [fit, setFit] = useState<{ key: string; size: number }>({ key: fitKey, size: baseSize });
  const size = fit.key === fitKey ? fit.size : baseSize;
  const placeholder = editable && empty;
  const placeholderSize = Math.min(baseSize, 28);

  return (
    <View
      style={{
        paddingHorizontal: padH,
        paddingVertical: overlay.bg ? 3 : 0,
        borderRadius: radius.sm,
        backgroundColor: overlay.bg ?? 'transparent',
        // Çerçeve her zaman aynı kalınlıkta: seçim anında ölçü
        // değişirse metin birkaç piksel zıplardı.
        borderWidth: 1.5,
        borderColor: selected ? 'rgba(255,255,255,0.85)' : 'transparent',
        maxWidth,
        maxHeight,
        overflow: 'hidden',
      }}
    >
      {placeholder ? (
        <AppText
          style={{
            color: 'rgba(255,255,255,0.5)',
            fontSize: placeholderSize,
            lineHeight: Math.round(placeholderSize * 1.22),
            fontWeight: '600',
            textAlign: overlay.align,
          }}
        >
          {t('story.composer.tapToType')}
        </AppText>
      ) : !empty ? (
        <AppText
          style={{
            color: overlay.c,
            fontSize: size,
            fontWeight: '700',
            lineHeight: Math.round(size * 1.24),
            textAlign: overlay.align,
            maxWidth: textMaxWidth,
            textShadowColor: overlay.bg ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0.45)',
            textShadowRadius: overlay.bg ? 0 : 6,
            textShadowOffset: { width: 0, height: 1 },
          }}
          onLayout={(event) => {
            const measured = event.nativeEvent.layout.height;
            if (measured <= 0.5 || measured <= textMaxHeight + 0.5 || size <= TEXT_FIT_MIN) return;
            const next = Math.max(
              TEXT_FIT_MIN,
              Math.min(size - 1, Math.floor((size * textMaxHeight) / Math.max(1, measured)))
            );
            if (next < size) setFit({ key: fitKey, size: next });
          }}
        >
          {overlay.text}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * `memo` ile sarılıdır: ebeveyn düzenleyici başka sebeplerle (ör. bağlantı
 * ya da konum yazma) yeniden çizildiğinde katman listesi, kutu ve geri
 * çağrılar aynı kaldıysa bu kabuk ve içindeki animasyonlu görünümler yeniden
 * kurulmaz. Android'de katman başına çizim maliyeti en çok burada birikir.
 */
export const StoryOverlayLayer = memo(function StoryOverlayLayer({
  items,
  box,
  mode,
  onOpenLink,
  onOpenStore,
  onOpenCall,
  callPricePerMinute,
  onMove,
  onResize,
  onDelete,
  onSelect,
  selectedKey,
  style,
}: StoryOverlayLayerProps) {
  const { t } = useI18n();
  const storeStickerOn = useFeature('stories.store_sticker');
  const callStickerOn = useFeature('stories.call_sticker');
  const editable = mode === 'editable';
  const [sizes, setSizes] = useState<Record<string, OverlayBox>>({});
  const dragKey = useRef<string | null>(null);
  const moved = useRef(false);
  /** Yakalanan katmanın anahtarı; çizimde seçim çerçevesi için. */
  const [grabbed, setGrabbed] = useState<string | null>(null);
  /**
   * Canlı çeviri/ölçek yalnızca parmağın altındaki katmana bağlanır. Bırakışta
   * `null` olur ve yeni taban konum aynı React çiziminde yazılır; animasyonlu
   * değerler o çizimde düğümden ayrıldığı için sıfırlanmaları görünür bir ara
   * kare yaratmaz.
   */
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // Animated değerler render sırasında okunur; ref yerine useState ile üretilir.
  const [trashOpacity] = useState(() => new Animated.Value(0));
  const [trashShift] = useState(() => new Animated.Value(spacing.lg));
  const [trashScale] = useState(() => new Animated.Value(0));
  const [hoveringTrash, setHoveringTrash] = useState(false);
  // Katmanın canlı ölçeği ve parmak oturumu; bırakışta tek durum yazılır.
  const overlayGesture = useRef<OverlayGesture | null>(null);
  const gestureLive = useRef({ x: 0, y: 0, mult: 1 });
  /** Bu dokunuşta çöp kutusu/çerçeve bir kez açılsın (her hareket karesinde değil). */
  const grabShown = useRef(false);

  /**
   * Her katmanın sürükleme çevirisi ve canlı ölçeği. Yalnızca katman anahtarları
   * değiştiğinde yeniden üretilir; sürükleme sırasında liste dokunulmadığı için
   * canlı değerler korunur. Yeni değerler her zaman sıfırdan başlar, bu yüzden
   * yenilenme görünmez.
   */
  const signature = items.map((item) => item.key).join('|');
  const visuals = useMemo(() => {
    const map = new Map<string, Animated.ValueXY>();
    for (const item of items) map.set(item.key, new Animated.ValueXY({ x: 0, y: 0 }));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const scales = useMemo(() => {
    const map = new Map<string, Animated.Value>();
    for (const item of items) map.set(item.key, new Animated.Value(1));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // Ölçümler kutu küçüldüğünde (klavye) bayat kalmasın: ölçüm geri çağrısı
  // yazıldığında yalnızca canlı katmanların boyutları tutulur.
  const measure = (key: string, event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSizes((current) => {
      const known = current[key];
      if (known && Math.abs(known.width - width) < 0.5 && Math.abs(known.height - height) < 0.5) {
        return current;
      }
      const next: Record<string, OverlayBox> = {};
      for (const item of items) {
        const entry = item.key === key ? { width, height } : current[item.key];
        if (entry) next[item.key] = entry;
      }
      return next;
    });
  };

  useEffect(
    () => () => {
      dragKey.current = null;
    },
    []
  );

  const revealTrash = useCallback(
    (show: boolean) => {
      Animated.parallel([
        Animated.timing(trashOpacity, {
          toValue: show ? 1 : 0,
          duration: show ? 130 : 190,
          useNativeDriver: true,
        }),
        Animated.timing(trashShift, {
          toValue: show ? 0 : spacing.lg,
          duration: show ? 170 : 210,
          useNativeDriver: true,
        }),
        Animated.timing(trashScale, {
          toValue: show ? 1 : 0,
          duration: 170,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [trashOpacity, trashShift, trashScale]
  );

  /**
   * Elçiler bayat kapanış okumasın: liste, ölçü, kutu ve geri çağrılar her
   * çizimden sonra bu aynaya yazılır, dokunuş geri çağrısı oradan okur.
   */
  const live = useRef({
    items,
    sizes,
    box,
    onMove,
    onResize,
    onDelete,
    onSelect,
    onOpenLink,
    onOpenStore,
    onOpenCall,
    visuals,
    scales,
  });
  useEffect(() => {
    live.current = {
      items,
      sizes,
      box,
      onMove,
      onResize,
      onDelete,
      onSelect,
      onOpenLink,
      onOpenStore,
      onOpenCall,
      visuals,
      scales,
    };
  });

  /** Katmanın sürükleme sırasındaki merkezi; yalnızca dx/dy farkı okunur. */
  const centerOf = (key: string, dx: number, dy: number) => {
    const st = live.current;
    const item = st.items.find((entry) => entry.key === key);
    if (!item) return null;
    return { x: item.overlay.x * st.box.width + dx, y: item.overlay.y * st.box.height + dy };
  };

  const overTrash = (point: { x: number; y: number }) => {
    const current = live.current.box;
    return (
      point.y >= current.height - TRASH_ZONE &&
      Math.abs(point.x - current.width / 2) <= TRASH_HALF_WIDTH
    );
  };

  /**
   * Bırakış konumu kutu içinde tutulur. Dışarı taşan çapa, çizimdeki
   * `Math.max(0, …)` kırpmasıyla birim konum arasında fark biriktirir; katman
   * her sürükleyişte biraz kayardı.
   */
  const clampUnit = (point: { x: number; y: number }, key: string, scale = 1) => {
    const st = live.current;
    const size = st.sizes[key];
    const width = Math.max(1, st.box.width);
    const height = Math.max(1, st.box.height);
    // Ölçülen kutu doğal ölçektir; iki parmakla ölçeklenen katman bırakışta
    // yeni ölçekle ölçülür, o yüzden yarım boy da ölçekle çarpılır.
    const halfW = size ? (size.width * scale) / 2 : 0;
    const halfH = size ? (size.height * scale) / 2 : 0;
    return {
      x:
        Math.min(
          Math.max(point.x, Math.min(halfW, width / 2)),
          Math.max(width - halfW, width / 2)
        ) / width,
      y:
        Math.min(
          Math.max(point.y, Math.min(halfH, height / 2)),
          Math.max(height - halfH, height / 2)
        ) / height,
    };
  };

  /**
   * Canlı el hareketini kutu içinde tutar; `clampUnit` ile birebir aynı sınırı
   * kullanır (katman merkezi yarım boy ile kutunun içinde kalır). Ölçeklenen
   * katmanda yarım boy canlı `mult` ile büyür. Kırpma bırakışa bırakılsaydı
   * katman kenarın dışında görünüp bırakışta geri sıçrardı; hareket boyunca
   * kırpılınca bırakılan yer ile çizilen yer aynı olur.
   */
  const clampGesture = (
    key: string,
    item: StoryOverlayItem,
    dx: number,
    dy: number,
    mult: number
  ) => {
    const st = live.current;
    const size = st.sizes[key];
    if (!size) return { x: dx, y: dy };
    const width = Math.max(1, st.box.width);
    const height = Math.max(1, st.box.height);
    const halfW = (size.width * mult) / 2;
    const halfH = (size.height * mult) / 2;
    // Taban konum, merkezi birim koordinattan piksele çevirir.
    const centerX = item.overlay.x * st.box.width + dx;
    const centerY = item.overlay.y * st.box.height + dy;
    const minX = Math.min(halfW, width / 2);
    const maxX = Math.max(width - halfW, width / 2);
    const minY = Math.min(halfH, height / 2);
    const maxY = Math.max(height - halfH, height / 2);
    const nextX = Math.min(Math.max(centerX, minX), maxX);
    const nextY = Math.min(Math.max(centerY, minY), maxY);
    return { x: dx + (nextX - centerX), y: dy + (nextY - centerY) };
  };

  /**
   * Her katman doğrudan tutulur: tek parmak anında sürükler, iki parmak
   * ölçekler (metin/mağaza/ara) ve orta noktayı taşır. Bırakışa kadar React
   * durumu yazılmaz; görsel `visual` çevirisi + `scale` ölçeği anında güncellenir.
   * Sürükleme sırasında görsel hiçbir animasyona bağlanmaz; parmak nereye
   * giderse katman oradadır.
   */
  const handleOverlayMove = (key: string, evt: GestureResponderEvent) => {
    const st = live.current;
    const item = st.items.find((entry) => entry.key === key);
    if (!item) return;
    const bounds = scaleBoundsFor(item.overlay);
    const touches = evt.nativeEvent.touches ?? [];
    const current = gestureLive.current;
    let rawX: number;
    let rawY: number;
    let mult = current.mult;
    if (touches.length >= 2) {
      const first = touches[0];
      const second = touches[1];
      const distance = Math.max(
        1,
        Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY)
      );
      const midX = (first.pageX + second.pageX) / 2;
      const midY = (first.pageY + second.pageY) / 2;
      let gesture = overlayGesture.current;
      if (!gesture || gesture.kind !== 'pinch') {
        gesture = {
          kind: 'pinch',
          startDist: distance,
          startMidX: midX,
          startMidY: midY,
          baseX: current.x,
          baseY: current.y,
          baseMult: current.mult,
        };
        overlayGesture.current = gesture;
      }
      const ratio = distance / gesture.startDist;
      if (bounds) {
        const baseS = Math.max(0.0001, baseScaleOf(item.overlay) ?? 1);
        mult = Math.min(bounds.max / baseS, Math.max(bounds.min / baseS, gesture.baseMult * ratio));
      }
      rawX = gesture.baseX + (midX - gesture.startMidX);
      rawY = gesture.baseY + (midY - gesture.startMidY);
    } else if (touches.length === 1) {
      const touch = touches[0];
      let gesture = overlayGesture.current;
      if (!gesture || gesture.kind !== 'drag') {
        gesture = {
          kind: 'drag',
          startX: touch.pageX,
          startY: touch.pageY,
          baseX: current.x,
          baseY: current.y,
          baseMult: current.mult,
        };
        overlayGesture.current = gesture;
      }
      rawX = gesture.baseX + (touch.pageX - gesture.startX);
      rawY = gesture.baseY + (touch.pageY - gesture.startY);
      mult = bounds ? current.mult : 1;
    } else {
      return;
    }
    // Kırpma hareketin her karesinde uygulanır: katman kenarda durur, bırakışta
    // geri sıçramaz. Eşik kararı ham parmak farkına bakar; kenara yaslanmış
    // katmanı dışarı çekmek de sürükleme sayılır, dokunuş değil.
    const clamped = clampGesture(key, item, rawX, rawY, mult);
    const next = { x: clamped.x, y: clamped.y, mult };
    gestureLive.current = next;
    const beyondSlop =
      Math.abs(rawX) > DRAG_SLOP ||
      Math.abs(rawY) > DRAG_SLOP ||
      Math.abs(next.mult - 1) > SCALE_SLOP;
    // Görsel her karede parmağı izler; eşik altındaki oynama bırakışta
    // sıfırlanır, böylece kısa dokunuş katmanı yerinden oynatmaz.
    st.visuals.get(key)?.setValue({ x: next.x, y: next.y });
    if (bounds) st.scales.get(key)?.setValue(next.mult);
    if (!beyondSlop && !moved.current) return;
    moved.current = true;
    if (!grabShown.current) {
      grabShown.current = true;
      setGrabbed(key);
      revealTrash(true);
    }
    const point = centerOf(key, next.x, next.y);
    const over = point ? overTrash(point) : false;
    setHoveringTrash((prev) => (prev === over ? prev : over));
  };

  /**
   * Dokunuş durumunu bırakır. Canlı görsel düğümden aynı React çiziminde ayrılır
   * (bkz. `activeKey`); animasyonlu değerler burada sıfırlanmaz, çünkü o anda
   * hâlâ eski taban konuma bağlıdırlar ve sıfırlama katmanı bir kare eski
   * konuma sıçratırdı. Bir sonraki dokunuş `onPanResponderGrant` ile sıfırdan
   * yazar.
   */
  const resetTouch = (key: string) => {
    if (dragKey.current === key) dragKey.current = null;
    grabShown.current = false;
    overlayGesture.current = null;
    gestureLive.current = { x: 0, y: 0, mult: 1 };
    setActiveKey(null);
    setGrabbed(null);
    setHoveringTrash(false);
    revealTrash(false);
  };

  /** Bırakış: çöpe atar, seçer ya da yeni konum/ölçeği tek seferde yazar. */
  const finishOverlayGesture = (key: string) => {
    const st = live.current;
    const item = st.items.find((entry) => entry.key === key);
    const dragged = moved.current && dragKey.current === key;
    const snapshot = gestureLive.current;
    resetTouch(key);
    if (!item) return;
    if (!dragged) {
      // Kısa dokunma: katman düzenleme panelini açar (bağlantı da düzenlemeye
      // gider; izleyicide bağlantı kendi Pressable'ıyla açılır).
      st.onSelect?.(key);
      return;
    }
    const point = centerOf(key, snapshot.x, snapshot.y);
    if (!point) return;
    if (overTrash(point)) {
      st.onDelete?.(key);
      return;
    }
    const baseS = baseScaleOf(item.overlay);
    const nextScale = nextOverlayScale(item.overlay, snapshot.mult);
    const ratio = nextScale !== null && baseS !== null && baseS > 0 ? nextScale / baseS : 1;
    // Ölçülen kutu eski `s`e aittir; yeni yarım boy için ölçek oranı verilir.
    const placed = clampUnit(point, key, ratio);
    if (
      Math.abs(placed.x - item.overlay.x) > 0.0005 ||
      Math.abs(placed.y - item.overlay.y) > 0.0005
    ) {
      st.onMove?.(key, placed.x, placed.y);
    }
    if (nextScale !== null && baseS !== null && Math.abs(nextScale - baseS) > 0.0005) {
      st.onResize?.(key, nextScale);
    }
  };

  /** İptal edilen dokunuş: hiçbir şey yazılmaz, görsel sıfırlanır. */
  const cancelOverlayGesture = (key: string) => {
    resetTouch(key);
  };

  /**
   * Her katmanın kendi pan elçisi var; yalnızca anahtar listesi değiştiğinde
   * üretilir. Sürükleme sırasında liste yenilense bile elçi aynı kalır, parmak
   * havadayken sahibi değişmez.
   */
  const responders = useMemo(() => {
    const map = new Map<string, ReturnType<typeof PanResponder.create>>();
    if (!editable || signature === '') return map;
    for (const key of signature.split('|')) {
      map.set(
        key,
        // Elleçleyiciler ref'leri yalnızca dokunuş geri çağrılarında okur; fabrika
        // çağrısı bu yüzden muaf tutulur.
        // eslint-disable-next-line react-hooks/refs
        PanResponder.create({
          // Düğüm zaten dokunan katmanın kendisi: hangi anahtarın yakalandığı
          // koordinat okumadan bilinir.
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponderCapture: () => true,
          onShouldBlockNativeResponder: () => false,
          // Parmak havadayken elçiyi kimseye devretmez: iki parmaklık ölçekleme
          // sırasında üst görünüm süreci kesmemeli.
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: () => {
            moved.current = false;
            grabShown.current = false;
            dragKey.current = key;
            overlayGesture.current = null;
            gestureLive.current = { x: 0, y: 0, mult: 1 };
            // Değerler düğüme bağlanmadan önce sıfırlanır: yeni dokunuş her
            // zaman sıfır ofset ve 1 ölçekle başlar.
            live.current.visuals.get(key)?.setValue({ x: 0, y: 0 });
            live.current.scales.get(key)?.setValue(1);
            setActiveKey(key);
          },
          onPanResponderMove: (evt) => {
            handleOverlayMove(key, evt);
          },
          onPanResponderRelease: () => {
            finishOverlayGesture(key);
          },
          onPanResponderTerminate: () => {
            cancelOverlayGesture(key);
          },
        })
      );
    }
    return map;
    // Elçiler yalnızca anahtar listesi değişince yeniden üretilir; katman
    // yardımcıları ref okuyan kararlı kapanışlardır, deps'e girseydi parmak
    // havadayken elçi yeniden yaratılırdı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, revealTrash, signature]);

  if (box.width <= 0 || box.height <= 0 || items.length === 0) {
    // Kutu ölçülmeden katman çizmek, hepsini sol üst köşeye yığardı.
    return editable ? (
      <View
        pointerEvents="none"
        style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]}
      />
    ) : null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]}
    >
      {items.map(({ key, overlay }) => {
        if (overlay.t === 'store' && !storeStickerOn) return null;
        if (overlay.t === 'call' && !callStickerOn) return null;
        // Canlı çeviri/ölçek yalnızca parmağın altındaki katmanda bağlıdır;
        // diğer katmanlar dinlenirken düz (animasyonsuz) çizilir.
        const liveNow = editable && activeKey === key;
        const visual = liveNow ? visuals.get(key) ?? null : null;
        const handlers = editable ? responders.get(key)?.panHandlers : undefined;
        const size = sizes[key];
        const halfW = size ? size.width / 2 : 0;
        const halfH = size ? size.height / 2 : 0;
        const grabbedNow = editable && grabbed === key;
        const selected = selectedKey === key || grabbedNow;
        // Metin / mağaza / ara düğmesi iki parmakla ölçeklenir; canlı ölçek
        // değeri parmakların altında büyür ve bırakışta 1'e döner.
        const scalable =
          overlay.t === 'text' || overlay.t === 'store' || overlay.t === 'call';
        const liveScale = liveNow && scalable ? scales.get(key) ?? null : null;
        const base: StyleProp<ViewStyle> = {
          position: 'absolute',
          left: Math.max(0, overlay.x * box.width - halfW),
          top: Math.max(0, overlay.y * box.height - halfH),
          opacity: size ? 1 : 0,
          transform: [
            ...(visual ? [{ translateX: visual.x }, { translateY: visual.y }] : []),
            ...(liveScale ? [{ scale: liveScale }] : []),
          ],
        };

        if (overlay.t === 'text') {
          return (
            <Animated.View
              key={key}
              style={base}
              onLayout={(event) => measure(key, event)}
              pointerEvents={editable ? 'auto' : 'none'}
              {...handlers}
            >
              <TextOverlayContent overlay={overlay} box={box} selected={selected} editable={editable} />
            </Animated.View>
          );
        }

        if (overlay.t === 'location') {
          return (
            <Animated.View
              key={key}
              style={base}
              onLayout={(event) => measure(key, event)}
              pointerEvents={editable ? 'auto' : 'none'}
              {...handlers}
            >
              {/* Instagram'ın hikâye konum etiketi ölçüsü: ~36 bp yükseklik,
                  16 bp iğne, 15 bp yarı kalın metin, tam kapsül. */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: radius.full,
                  backgroundColor: 'rgba(0,0,0,0.55)',
                  borderWidth: 1.5,
                  borderColor: selected ? 'rgba(255,255,255,0.85)' : 'transparent',
                  maxWidth: Math.max(140, box.width - spacing.lg),
                  shadowColor: '#000000',
                  shadowOpacity: 0.28,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 4,
                }}
              >
                <Ionicons name="location" size={16} color="#FFFFFF" />
                <AppText
                  numberOfLines={1}
                  style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 }}
                >
                  {overlay.label}
                </AppText>
              </View>
            </Animated.View>
          );
        }

        if (overlay.t === 'store') {
          // Rozet satırı medyanın genişliğine oranla ölçeklenir; izleyicide
          // her rozet kendi mağazasını açar, düzenleyicide dokunuşu katman
          // elçisi yönetir (sürükleme + iki parmak).
          const storeWidth = Math.max(40, overlay.s * box.width);
          if (editable) {
            return (
              <Animated.View
                key={key}
                style={base}
                onLayout={(event) => measure(key, event)}
                pointerEvents="auto"
                {...handlers}
              >
                <View
                  style={{
                    padding: 3,
                    borderRadius: radius.sm,
                    borderWidth: 1.5,
                    borderColor: selected ? 'rgba(255,255,255,0.9)' : 'transparent',
                    backgroundColor: selected ? 'rgba(0,0,0,0.22)' : 'transparent',
                  }}
                >
                  <StoryStoreSticker width={Math.max(32, storeWidth - 9)} />
                </View>
              </Animated.View>
            );
          }
          return (
            <Animated.View
              key={key}
              style={base}
              onLayout={(event) => measure(key, event)}
              pointerEvents="box-none"
            >
              <StoryStoreSticker width={storeWidth} onOpen={onOpenStore} />
            </Animated.View>
          );
        }

        if (overlay.t === 'call') {
          // "Ara" düğmesi de mağaza rozeti gibi doğrudan tutulur ve iki
          // parmakla ölçeklenir; izleyicide dokunuş hikâye sahibini arar.
          // Ücret düğmeye yazılmaz: iki modda da sahibin profilindeki dakika
          // başı coin gösterilir.
          const callWidth = Math.max(56, overlay.s * box.width);
          const callPrice = callPricePerMinute ?? null;
          if (editable) {
            return (
              <Animated.View
                key={key}
                style={base}
                onLayout={(event) => measure(key, event)}
                pointerEvents="auto"
                {...handlers}
              >
                <View
                  style={{
                    padding: 3,
                    borderRadius: radius.full,
                    borderWidth: 1.5,
                    borderColor: selected ? 'rgba(255,255,255,0.9)' : 'transparent',
                    backgroundColor: selected ? 'rgba(0,0,0,0.22)' : 'transparent',
                  }}
                >
                  <StoryCallSticker
                    width={Math.max(52, callWidth - 9)}
                    pricePerMinute={callPrice}
                  />
                </View>
              </Animated.View>
            );
          }
          return (
            <Animated.View
              key={key}
              style={base}
              onLayout={(event) => measure(key, event)}
              pointerEvents="box-none"
            >
              <StoryCallSticker
                width={callWidth}
                pricePerMinute={callPrice}
                onCall={() => onOpenCall?.()}
              />
            </Animated.View>
          );
        }

        if (editable) {
          // Düzenleyicide bağlantı da sürüklenen bir katmandır: Pressable
          // olsaydı dokunma anı çalışırdı. Dokunma, kendi elçisinin
          // bırakışından hareketle ayrıştırılır.
          return (
            <Animated.View
              key={key}
              style={base}
              onLayout={(event) => measure(key, event)}
              pointerEvents="auto"
              {...handlers}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 8,
                  borderRadius: radius.full,
                  backgroundColor: 'rgba(255,255,255,0.94)',
                  borderWidth: 1.5,
                  borderColor: selected ? 'rgba(120,120,120,0.6)' : 'transparent',
                  maxWidth: Math.max(140, box.width - spacing.xl),
                }}
              >
                <Ionicons name="link" size={13} color={colors.text} />
                <AppText numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                  {overlay.label || t('story.player.linkLabel')}
                </AppText>
              </View>
            </Animated.View>
          );
        }

        return (
          <Pressable
            key={key}
            onPress={() => onOpenLink?.(overlay.url)}
            accessibilityRole="link"
            accessibilityLabel={overlay.label || t('story.player.openLink')}
            style={[
              {
                position: 'absolute',
                left: Math.max(0, overlay.x * box.width - halfW),
                top: Math.max(0, overlay.y * box.height - halfH),
                opacity: size ? 1 : 0,
              },
              style,
            ]}
            onLayout={(event) => measure(key, event)}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: spacing.md,
                paddingVertical: 8,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.94)',
              }}
            >
              <Ionicons name="link" size={13} color={colors.text} />
              <AppText numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                {overlay.label || t('story.player.openLink')}
              </AppText>
            </View>
          </Pressable>
        );
      })}

      {editable ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: spacing.xl,
            alignItems: 'center',
            gap: spacing.xs,
            opacity: trashOpacity,
            transform: [{ translateY: trashShift }],
          }}
        >
          <Animated.View
            style={{
              width: 58,
              height: 58,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: hoveringTrash ? colors.danger : 'rgba(20,20,24,0.55)',
              borderWidth: 2,
              borderColor: hoveringTrash ? colors.danger : 'rgba(255,255,255,0.7)',
              transform: [{ scale: trashScale.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.06] }) }],
            }}
          >
            <Ionicons name="trash" size={25} color="#FFFFFF" />
          </Animated.View>
          <AppText variant="small" color="#FFFFFF" style={{ opacity: 0.86 }}>
            {t('story.composer.trashHint')}
          </AppText>
        </Animated.View>
      ) : null}
    </View>
  );
});
