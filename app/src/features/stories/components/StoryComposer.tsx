import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import {
  Animated,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { isAdminUserId } from '@/config/admin';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { detectDeviceRegion } from '@/i18n/languages';
import {
  DEFAULT_TEXT_SIZE,
  MAX_TEXT_LENGTH,
  MAX_LOCATION_LABEL,
} from '../overlays';
import {
  callOverlayOf,
  findEditable,
  editableFromServer,
  linkOverlayOf,
  locationOverlayOf,
  makeCallOverlay,
  makeLinkOverlay,
  makeLocationOverlay,
  makeStoreOverlay,
  makeTextOverlay,
  mediaRectFor,
  newOverlayKey,
  normalizeLinkUrl,
  overlaysForPublish,
  removeEditable,
  resizeOverlay,
  storeOverlayOf,
  upsertEditable,
  withoutLinks,
  type EditableOverlay,
  type MediaRect,
} from '../overlays';
import { pickStoryAssets, type PickedStoryAsset } from '../pick';
import type { StoryPhotoCrop } from '../optimize';
import { baseTextColorFor, paintFor } from '../textTools';
import { useMyCallPrice } from '../useMyCallPrice';
import { enqueueStoryUpload } from '../uploadQueue';
import { StoryCameraStage } from './StoryCameraStage';
import { StoryOverlayLayer } from './StoryOverlayLayer';
import { StoryPhotoStage } from './StoryPhotoStage';
import { StoryLocationPanel } from './StoryLocationPanel';
import { StoryTextPanel } from './StoryTextPanel';
import type {
  StoryLocationInput,
  StoryMediaKind,
  StorySettings,
  StoryTextAlign,
} from '../types';

/**
 * Hikâye düzenleyici. Parça şeridi, medya önizlemesi ve katman paneli tek
 * ekranda durur; katmanlar sürüklenirken React durumu yalnızca bırakışta
 * yazılır (StoryOverlayLayer), böylece akış hiç kesilmez.
 *
 * Metin akışı Instagram'daki gibidir: "Aa"ya bas → yaz → "Bitti"ye bas.
 * Yazarken metin önizlemede gerçek yerinde görünür, çünkü her tuşta katman
 * güncellenir; böylece sürükleme/silme yolu ikiz bir kod gerektirmez.
 */

interface StoryComposerProps {
  userId: string;
  settings: StorySettings;
  onDone: () => void;
  onClose: () => void;
}

interface ComposerAsset {
  id: string;
  uri: string;
  kind: StoryMediaKind;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
  /** Fotoğrafta iki parmakla yapılan büyütme/kaydırma; yayına kırpılarak gider. */
  zoom: number;
  cropX: number;
  cropY: number;
  /**
   * Fotoğrafın önizleme çerçevesini kaplayan taban penceresi (zoom 1'deki
   * görünür alan). Çerçeve medyayı kırparak doldurduğu için biri 1, diğeri
   * çerçevenin oranına göre daha küçüktür; yayına aynı pencere basılır.
   */
  bw: number | null;
  bh: number | null;
  overlays: EditableOverlay[];
}

type Panel = 'none' | 'text' | 'link' | 'location';

interface StageSize {
  width: number;
  height: number;
}

/**
 * Fotoğrafın zoom 1'deki taban penceresi: fotoğrafın tamamı görünür (contain)
 * ve çerçeveye oranı korunarak sığdırılır. Görsel kırpılmaz; büyütme/kaydırma
 * kullanıcı isterse pencereyi küçültür.
 */
function photoBaseFor(width: number, height: number, box: StageSize): { bw: number; bh: number } | null {
  if (!(width > 0) || !(height > 0) || box.width <= 0 || box.height <= 0) return null;
  return { bw: 1, bh: 1 };
}

function effectiveBase(asset: ComposerAsset, box: StageSize): { bw: number; bh: number } {
  if (asset.bw != null && asset.bh != null) return { bw: asset.bw, bh: asset.bh };
  if (asset.kind === 'photo' && asset.width && asset.height) {
    const base = photoBaseFor(asset.width, asset.height, box);
    if (base) return base;
  }
  return { bw: 1, bh: 1 };
}

/**
 * Parçanın önizleme çerçevesi. Fotoğraf kırparak doldurur: pencere oranı
 * normalde sahneyle birebir aynıdır; klavye açılıp sahne kısalırsa pencere
 * aynı kalır, çerçeve içeride ortalanır (katmanlar yerinden kaymaz).
 * Video izleyicide `contain` gösterildiği için kutusu aynı dikdörtgendir.
 */
function frameRectFor(asset: ComposerAsset, box: StageSize): MediaRect | null {
  if (box.width <= 0 || box.height <= 0) return null;
  if (asset.kind === 'photo') {
    if (asset.width && asset.height) {
      const base = effectiveBase(asset, box);
      const windowAspect = (base.bw * asset.width) / (base.bh * asset.height);
      if (windowAspect > 0) {
        if (box.width / box.height > windowAspect) {
          const height = box.height;
          const width = height * windowAspect;
          return { x: (box.width - width) / 2, y: 0, width, height };
        }
        const width = box.width;
        const height = width / windowAspect;
        return { x: 0, y: (box.height - height) / 2, width, height };
      }
    }
    return { x: 0, y: 0, width: box.width, height: box.height };
  }
  return mediaRectFor({ width: asset.width, height: asset.height }, box);
}

export function StoryComposer({ userId, settings, onDone, onClose }: StoryComposerProps) {
  const { t } = useI18n();
  const textToolOn = useFeature('stories.text_tool');
  const locationToolOn = useFeature('stories.location_tool');
  const linkToolOn = useFeature('stories.link_tool');
  const storeStickerOn = useFeature('stories.store_sticker');
  const callStickerOn = useFeature('stories.call_sticker');
  const videoToolOn = useFeature('stories.video_tool');
  /**
   * "Ara" düğmesi otomatiktir: ücret hikâyeye yazılmaz, kullanıcının
   * profilindeki dakika başı coin hem düğmede görünür hem de aramada
   * sunucuda uygulanır. Değer önbellekten anında gelir, ağ arkadan tazeler.
   */
  const callPricePerMinute = useMyCallPrice(userId);
  /**
   * Mağaza rozeti yalnızca yönetici hesabına açıktır; istemcideki kontrol
   * UX içindir, asıl kapı sunucuda `story_validate_overlays` içindedir.
   */
  const adminTools = isAdminUserId(userId);
  const insets = useSafeAreaInsets();
  const lift = useKeyboardLift();
  const [assets, setAssets] = useState<ComposerAsset[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('none');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [textValue, setTextValue] = useState('');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textSize, setTextSize] = useState<number>(DEFAULT_TEXT_SIZE);
  const [textBg, setTextBg] = useState<string | null>(null);
  const [textAlign, setTextAlign] = useState<StoryTextAlign>('center');
  const [linkValue, setLinkValue] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [location, setLocation] = useState<StoryLocationInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  /**
   * Yeni hikâye doğrudan tam ekran kamerayla karşılanır. Sahne, yerel kamera
   * modülü bu yapıda olmasa bile aynı biçimde durur ve deklanşör sistem
   * kamerasını çağırır; parça birikmeden ekran boş bir seçim kartına dönmez.
   */
  const [cameraOpen, setCameraOpen] = useState(true);
  /**
   * Katmanlar ilk kez sürüklendiğinde ipucu kalkar: uyarı kalıcı olsaydı her
   * düzenlemede ekranın altına çöp gibi asılı kalırdı.
   */
  const [draggedOnce, setDraggedOnce] = useState(false);
  /** Ölçeklenebilir katman (metin/mağaza/ara) ilk kez taşınınca iki parmak ipucu kalkar. */
  const [pinchHintDone, setPinchHintDone] = useState(false);
  /** Kamera sahnesi video moduyla mı açılsın (raydaki "Video" düğmesi). */
  const [cameraMode, setCameraMode] = useState<'picture' | 'video'>('picture');

  const active = assets.find((asset) => asset.id === activeId) ?? null;

  /**
   * Yüklemenin sonu artık bu ekranda beklenmez: parçalar kuyruğa geçtikten
   * sonra düzenleyici kapanır, ilerlemeyi şerit avatarı ve küresel şerit
   * taşır. Ekran yine de geri tuşuyla düşebilir, o yüzden klavye ve odak
   * burada bırakılır.
   */
  useEffect(
    () => () => {
      // Geri tuşuyla çıkıldığında giriş kutusu odaklıyken ekran yok olur; klavye
      // ve odağı birlikte bırakmazsa alttaki ekran dokunuşları almaz.
      Keyboard.dismiss();
    },
    []
  );

  /** Seçilen ham dosyalar düzenlenebilir katman listesiyle buluşur. */
  const addAssets = useCallback(
    (picked: PickedStoryAsset[]) => {
      if (picked.length === 0) return;
      const mapped: ComposerAsset[] = picked.map((asset) => {
        // Sahne zaten ölçülmüşse taban pencere burada bir kez hesaplanır;
        // sahne henüz yoksa (0×0) aşağıdaki effect ilk ölçümde doldurur.
        const base =
          asset.kind === 'photo' ? photoBaseFor(asset.width ?? 0, asset.height ?? 0, box) : null;
        return {
          ...asset,
          zoom: 1,
          cropX: 0.5,
          cropY: 0.5,
          bw: base?.bw ?? null,
          bh: base?.bh ?? null,
          overlays: editableFromServer(asset.overlays),
        };
      });
      setAssets((prev) => [...prev, ...mapped].slice(0, settings.maxSegments));
      setActiveId((current) => current ?? mapped[0]?.id ?? null);
    },
    [box, settings.maxSegments]
  );

  /**
   * Önizleme çerçevesi fotoğrafı kırparak doldurur; taban pencere sahne ilk
   * ölçüldüğünde (onLayout) eksik kalan parçalara yazılır. Sonradan klavye
   * açılıp sahne kısalınca kadraj değişmez, yalnızca çerçeve içeride ortalanır.
   */
  function handleStageLayout(width: number, height: number) {
    if (width === box.width && height === box.height) return;
    if (width <= 0 || height <= 0) {
      setBox({ width, height });
      return;
    }
    const next = { width, height };
    setBox(next);
    setAssets((prev) => {
      let changed = false;
      const mapped = prev.map((asset) => {
        if (asset.kind !== 'photo' || (asset.bw != null && asset.bh != null)) return asset;
        const base = photoBaseFor(asset.width ?? 0, asset.height ?? 0, next);
        if (!base) return asset;
        changed = true;
        return { ...asset, bw: base.bw, bh: base.bh };
      });
      return changed ? mapped : prev;
    });
  }

  /** Kameradan gelen parça şeride eklenir; sahne düzenleyiciye bırakır. */
  const acceptCaptured = useCallback(
    (picked: PickedStoryAsset[]) => {
      setCameraOpen(false);
      addAssets(picked);
    },
    [addAssets]
  );

  async function pick(source: 'library' | 'camera', kind?: 'photo' | 'video') {
    setError(null);
    try {
      const picked = await pickStoryAssets(
        source,
        settings,
        settings.maxSegments - assets.length,
        kind
      );
      addAssets(picked);
      if (picked.length > 0) {
        // Parça geldiğinde söz düzenleyicinin: kamera, galeri ya da sistem
        // kamerasından gelen her seçim aynı şeride düşer. Açık kalan metin
        // taslağı önce kaydedilir; boş taslak katman olarak sızmaz.
        setCameraOpen(false);
        if (panel === 'text') commitText();
        setPanel('none');
        setEditingKey(null);
      }
    } catch (caught) {
      setError(
        caught instanceof DataError
          ? t(caught.messageKey, { seconds: settings.maxVideoSeconds })
          : t('story.errors.invalidMedia')
      );
    }
  }

  /**
   * Kamera isteğinin tek yolu. Yerel `expo-camera` bu yapıda varsa uygulama içi
   * sahne istenen modla açılır; yoksa sahne yine aynı modla açılır ve deklanşör
   * sistem kamerasını çağırır. Sistem kamerasına hem fotoğraf hem video türü
   * birden verilirse Android `ACTION_IMAGE_CAPTURE` seçiyor, yani mod
   * yalnızca istenen türle gitmelidir.
   */
  function openCamera(mode: 'picture' | 'video') {
    setCameraMode(mode);
    setCameraOpen(true);
  }

  function selectAsset(id: string) {
    // Parça değişirken açık metin taslağı o parçaya yazılır; boş taslak katman
    // olarak arkada kalmaz.
    if (panel === 'text') {
      commitText();
    } else {
      setPanel('none');
      setEditingKey(null);
    }
    setActiveId(id);
  }

  function removeAsset(id: string) {
    const remaining = assets.filter((asset) => asset.id !== id);
    setAssets(remaining);
    if (id === activeId) {
      setActiveId(remaining[0]?.id ?? null);
      // Silinen parçanın paneli yeni parçaya taşınmasın: açık katman anahtarı
      // başka parçada olmadığı için panele yazılanlar boşa giderdi.
      setPanel('none');
      setEditingKey(null);
    }
  }

  /**
   * Parça şeridi `memo` ile sarılıdır: yazarken ya da araç kullanırken şerit
   * kartları yeniden çizilmesin diye geri çağrılar kararlıdır ve güncel
   * işleve ref üzerinden devreder.
   */
  const assetActionsRef = useRef({ select: selectAsset, remove: removeAsset });
  useEffect(() => {
    assetActionsRef.current = { select: selectAsset, remove: removeAsset };
  });
  const handleSegmentSelect = useCallback(
    (id: string) => assetActionsRef.current.select(id),
    []
  );
  const handleSegmentRemove = useCallback(
    (id: string) => assetActionsRef.current.remove(id),
    []
  );

  function patchActive(updater: (asset: ComposerAsset) => ComposerAsset) {
    setAssets((prev) => prev.map((asset) => (asset.id === activeId ? updater(asset) : asset)));
  }

  /**
   * Fotoğraf çerçevesindeki iki parmaklık büyütme/kaydırma bittiğinde kadraj
   * parçaya yazılır; kırpma yükleme kuyruğunda gerçek dosyaya basılır.
   */
  function commitPhotoFraming(id: string, framing: StoryPhotoCrop) {
    setAssets((prev) =>
      prev.map((asset) =>
        asset.id === id
          ? {
              ...asset,
              zoom: framing.zoom,
              cropX: framing.cropX,
              cropY: framing.cropY,
              bw: asset.bw ?? framing.bw ?? null,
              bh: asset.bh ?? framing.bh ?? null,
            }
          : asset
      )
    );
  }

  // ------------------------------------------------------------- text panel --

  function startText(existing?: EditableOverlay) {
    if (!active) return;
    // Aynı metne tekrar dokunmak paneli baştan kurmaz: yazılan taslak ve
    // imleç korunur, yalnızca sahne odaklanır.
    if (existing && existing.key === editingKey && panel === 'text') return;
    if (active.overlays.length >= 16 && !existing) {
      setError(t('story.errors.tooManyOverlays'));
      return;
    }
    setError(null);
    if (existing && existing.overlay.t === 'text') {
      const overlay = existing.overlay;
      setEditingKey(existing.key);
      setTextValue(overlay.text);
      setTextSize(overlay.s);
      setTextAlign(overlay.align);
      setTextBg(overlay.bg);
      // Vurgulu zeminde sunucudaki `c` okunur mürekkebe çevrilmiş olabilir;
      // taban rengi kurtar ki vurgu kapanınca yazı karanlıkta kalmasın.
      setTextColor(baseTextColorFor(overlay.c, overlay.bg));
    } else {
      // Yeni metin varsayılan boyut ve ortalamayla başlar; boyut panelden ya
      // da sahneyi iki parmakla yakınlaştırıp uzaklaştırarak değişir.
      const paint = paintFor(textColor, textBg);
      const key = newOverlayKey();
      const overlay = makeTextOverlay('', 0.5, 0.46, {
        size: DEFAULT_TEXT_SIZE,
        color: paint.color,
        bg: paint.bg,
        align: 'center',
      });
      setEditingKey(key);
      setTextValue('');
      setTextSize(DEFAULT_TEXT_SIZE);
      setTextAlign('center');
      patchActive((asset) => ({ ...asset, overlays: upsertEditable(asset.overlays, key, overlay) }));
    }
    setPanel('text');
  }

  /**
   * Metin paneliyle sahnedeki katmanın tek yazma yolu: her tuşta ve her araç
   * dokunuşunda katman anında güncellenir, böylece önizleme yazdığın gibidir.
   * Renk/zemin çifti `paintFor`'dan geçer: düz vurgu zemininde yazı rengi
   * okunacak mürekkebe çevrilir, eski yarı saydam zeminler korunur.
   */
  function syncTextOverlay(
    text: string,
    color: string,
    bg: string | null,
    size: number,
    align: StoryTextAlign
  ) {
    const key = editingKey;
    if (!key) return;
    const paint = paintFor(color, bg);
    patchActive((asset) => {
      // Çapa son listeden okunur: tuş yazarken eşzamanlı bir sürükleme
      // yeni konumu yazdıysa eski kareyle üzerine yazılmasın.
      const current = findEditable(asset.overlays, key);
      const x = current?.overlay.x ?? 0.5;
      const y = current?.overlay.y ?? 0.46;
      return {
        ...asset,
        overlays: upsertEditable(
          asset.overlays,
          key,
          makeTextOverlay(text, x, y, { size, color: paint.color, bg: paint.bg, align })
        ),
      };
    });
  }

  function commitText() {
    const key = editingKey;
    if (!key) {
      setPanel('none');
      return;
    }
    const value = textValue.trim();
    const paint = paintFor(textColor, textBg);
    patchActive((asset) => {
      const existing = findEditable(asset.overlays, key);
      const anchor = existing ? { x: existing.overlay.x, y: existing.overlay.y } : { x: 0.5, y: 0.46 };
      if (!value) return { ...asset, overlays: removeEditable(asset.overlays, key) };
      return {
        ...asset,
        overlays: upsertEditable(
          asset.overlays,
          key,
          makeTextOverlay(value, anchor.x, anchor.y, {
            size: textSize,
            color: paint.color,
            bg: paint.bg,
            align: textAlign,
          })
        ),
      };
    });
    setEditingKey(null);
    setPanel('none');
    Keyboard.dismiss();
  }

  function onOverlaySelect(key: string) {
    const item = active ? findEditable(active.overlays, key) : null;
    if (!item) return;
    if (item.overlay.t === 'store') {
      if (!storeStickerOn) return;
      // Rozet kendi sahnesinde düzenlenir: panel açmadan seçili bırak.
      setEditingKey(key);
      setPanel('none');
      return;
    }
    if (item.overlay.t === 'text') {
      startText(item);
      return;
    }
    if (item.overlay.t === 'call') {
      if (!callStickerOn) return;
      addCall(item);
      return;
    }
    if (item.overlay.t === 'link') {
      openLinkPanel();
      return;
    }
    openLocationPanel();
  }

  /**
   * "Ara" düğmesi her kullanıcıya açıktır ve parça başına tektir. Dakika
   * sorulmaz, panel açılmaz: düğme otomatik eklenir ve aramanın ücreti
   * hikâye sahibinin profilindeki dakika başı coinden gelir (düğme de bu
   * ücreti gösterir). Ray düğmesi ya da katmana dokunuş var olanı seçer,
   * yoksa varsayılan konum ve boyutla ekler.
   */
  function addCall(existing?: EditableOverlay) {
    if (!callStickerOn || !active) return;
    const found =
      existing && existing.overlay.t === 'call' ? existing : callOverlayOf(active.overlays);
    if (found && found.overlay.t === 'call') {
      setError(null);
      setPinchHintDone(false);
      setEditingKey(found.key);
      setPanel('none');
      return;
    }
    if (active.overlays.length >= 16) {
      setError(t('story.errors.tooManyOverlays'));
      return;
    }
    const key = newOverlayKey();
    setError(null);
    setPinchHintDone(false);
    patchActive((asset) => ({
      ...asset,
      overlays: upsertEditable(asset.overlays, key, makeCallOverlay()),
    }));
    setEditingKey(key);
    setPanel('none');
  }

  /**
   * Mağaza rozeti çıkartması yalnızca yönetici için rayda görünür. Tekildir:
   * ikinci dokunuş yenisini yığmak yerine var olanı seçer.
   */
  function addStore() {
    if (!storeStickerOn || !active) return;
    const existing = storeOverlayOf(active.overlays);
    if (existing) {
      setEditingKey(existing.key);
      setPinchHintDone(false);
      setError(null);
      return;
    }
    if (active.overlays.length >= 16) {
      setError(t('story.errors.tooManyOverlays'));
      return;
    }
    const key = newOverlayKey();
    setError(null);
    setPinchHintDone(false);
    patchActive((asset) => ({
      ...asset,
      overlays: upsertEditable(asset.overlays, key, makeStoreOverlay()),
    }));
    setEditingKey(key);
  }

  /**
   * Bağlantı paneli eldeki adresle açılır. Ray düğmesi de katmana dokunuş da
   * bu yolu kullanır; aksi halde ray, var olan bağlantıyı boş kutunun
   * arkasında gizler, boş kutuyla yapılan ilk onay bağlantıyı silerdi.
   */
  function openLinkPanel() {
    const current = active ? linkOverlayOf(active.overlays) : null;
    const url = current && current.overlay.t === 'link' ? current.overlay.url : '';
    setLinkValue(url);
    setError(null);
    setPanel('link');
  }

  /**
   * Konum paneli her açılışta var olan etiketi ve koordinatı geri yükler; arama
   * kutusu boş değil, seçili yerin adıyla başlar.
   */
  function openLocationPanel() {
    const current = active ? locationOverlayOf(active.overlays) : null;
    setLocationLabel(current?.overlay.label ?? '');
    setLocation(
      current
        ? {
            label: current.overlay.label,
            lat: current.overlay.lat ?? null,
            lng: current.overlay.lng ?? null,
          }
        : null
    );
    setError(null);
    setPanel('location');
  }

  function onOverlayMove(key: string, x: number, y: number) {
    setDraggedOnce(true);
    const moving = active?.overlays.find((item) => item.key === key);
    if (
      moving &&
      (moving.overlay.t === 'store' || moving.overlay.t === 'call' || moving.overlay.t === 'text')
    ) {
      setPinchHintDone(true);
    }
    patchActive((asset) => ({
      ...asset,
      overlays: asset.overlays.map((item) =>
        item.key === key ? { ...item, overlay: { ...item.overlay, x, y } } : item
      ),
    }));
  }

  /**
   * İki parmakla ölçekleme bitti: metin punto, mağaza/ara genişlik oranı tek
   * durum yazımıyla kaydedilir. Metin paneli açıkken boyut girişi de eşitlenir.
   */
  function onOverlayResize(key: string, size: number) {
    setDraggedOnce(true);
    setPinchHintDone(true);
    const target = active?.overlays.find((item) => item.key === key);
    if (target) {
      const resized = resizeOverlay(target.overlay, size);
      if (resized.t === 'text' && key === editingKey) setTextSize(resized.s);
    }
    patchActive((asset) => ({
      ...asset,
      overlays: asset.overlays.map((item) =>
        item.key === key ? { ...item, overlay: resizeOverlay(item.overlay, size) } : item
      ),
    }));
  }

  function onOverlayDelete(key: string) {
    const removed = active?.overlays.find((item) => item.key === key);
    patchActive((asset) => ({ ...asset, overlays: removeEditable(asset.overlays, key) }));
    if (removed?.overlay.t === 'location') {
      // Katman çöpe bırakıldı: hikâyenin konum alanı da temiz kalmalı.
      setLocation(null);
      setLocationLabel('');
    }
    if (key === editingKey) {
      setEditingKey(null);
      setPanel('none');
    }
  }

  // ------------------------------------------------------------ link panel --

  function commitLink() {
    const url = normalizeLinkUrl(linkValue);
    if (!linkValue.trim()) {
      // Boş bırakmak bağlantıyı kaldırır.
      patchActive((asset) => ({ ...asset, overlays: withoutLinks(asset.overlays) }));
      setPanel('none');
      return;
    }
    if (!url) {
      setError(t('story.composer.linkInvalid'));
      return;
    }
    patchActive((asset) => {
      const previous = linkOverlayOf(asset.overlays);
      const anchor = previous ? { x: previous.overlay.x, y: previous.overlay.y } : { x: 0.5, y: 0.84 };
      const host = url.replace(/^https:\/\//, '').split(/[/?#]/)[0];
      return {
        ...asset,
        overlays: upsertEditable(
          asset.overlays,
          previous?.key ?? newOverlayKey(),
          makeLinkOverlay(url, host.slice(0, 48), anchor.x, anchor.y)
        ),
      };
    });
    setError(null);
    setPanel('none');
    Keyboard.dismiss();
  }

  // --------------------------------------------------------- location panel --

  /**
   * Konum panelinden çıkan tek sonuç: etiket ve — listeden bir yer seçildiyse —
   * koordinat. Boş etiket konum katmanını kaldırır. Elle yazılan serbest metin
   * koordinatsız kalır; hikâye yanlış bir noktaya bağlanmaz.
   *
   * Yeni katman ekranın üstünden %16'ya yerleşir: etiket Instagram ölçüsüne
   * çıkınca %10'daki konum, izleyicideki avatar/kapat satırının altında kalıyordu.
   */
  function applyLocation(rawLabel: string, lat: number | null, lng: number | null) {
    const label = rawLabel.trim().slice(0, MAX_LOCATION_LABEL);
    if (!label) {
      patchActive((asset) => ({
        ...asset,
        overlays: asset.overlays.filter((item) => item.overlay.t !== 'location'),
      }));
      setLocation(null);
      setLocationLabel('');
      setPanel('none');
      Keyboard.dismiss();
      return;
    }
    patchActive((asset) => {
      const existing = asset.overlays.find((item) => item.overlay.t === 'location');
      const x = existing ? existing.overlay.x : 0.5;
      const y = existing ? existing.overlay.y : 0.16;
      return {
        ...asset,
        overlays: upsertEditable(
          asset.overlays,
          existing?.key ?? newOverlayKey(),
          makeLocationOverlay(label, lat, lng, x, y)
        ),
      };
    });
    setLocation({ label, lat, lng });
    setLocationLabel(label);
    setError(null);
    setPanel('none');
    Keyboard.dismiss();
  }

  /**
   * Konum panelini uygulamadan kapatır: yazılan etiket yok sayılır, var olan
   * konum katmanı olduğu gibi kalır. Sahnenin boşluğuna dokunmak da bu yola düşer.
   */
  function cancelLocation() {
    setPanel('none');
    Keyboard.dismiss();
  }

  /**
   * Sahnenin boş yerine dokunmak düzenlemeyi bitirir: Instagram'da olduğu
   * gibi klavye iner ve panel kapanır, "Bitir" düğmesine basmak gerekmez.
   * Yazılan değer gitmesin diye metin ve bağlantı panelleri burada
   * kaydedilir; konum paneli ise seçim yapılmadan kapanır, çünkü listeden
   * bir yer seçilmedikçe uygulanacak yeni bir konum yoktur.
   */
  function finishEditing() {
    if (panel === 'none') return;
    if (panel === 'text') {
      commitText();
      return;
    }
    if (panel === 'link') {
      // Boş kutuyla kapatmak var olan bağlantıyı silmez; silmek paneldeki
      // onay işaretinin işi. Yazılmış geçerli bir adres varsa kaydedilir.
      if (!linkValue.trim()) {
        setPanel('none');
        Keyboard.dismiss();
        return;
      }
      commitLink();
      return;
    }
    cancelLocation();
  }

  // ---------------------------------------------------------------- publish --

  /**
   * Paylaşım kuyruğa bırakılır ve ekran kapanır. Instagram'daki gibi: kullanıcı
   * videonun bitmesini beklemek zorunda değildir, uygulamada gezinmeye devam
   * eder; ilerlemeyi hikâye şeritindeki kendi avatarından izler, istersen oradan
   * vazgeçer. Kuyruk modül seviyesinde yaşadığı için ekranın kapanması yüklemeyi
   * kesmez.
   */
  function publish() {
    if (assets.length === 0) {
      setError(t('story.errors.mediaRequired'));
      return;
    }
    if (assets.length > settings.maxSegments) {
      setError(t('story.errors.tooManySegments'));
      return;
    }
    setError(null);
    Keyboard.dismiss();
    enqueueStoryUpload({
      userId,
      // Açıklama kaldırıldı: yazı artık metin katmanıyla basılıyor. Sunucu
      // sözleşmesi bozulmasın diye alan boş gönderilir.
      caption: '',
      assets: assets.map((asset) => {
        const base = asset.kind === 'photo' ? effectiveBase(asset, box) : null;
        return {
          id: asset.id,
          uri: asset.uri,
          kind: asset.kind,
          width: asset.width,
          height: asset.height,
          durationMs: asset.durationMs,
          sizeBytes: asset.sizeBytes,
          fileName: asset.fileName,
          contentType: asset.contentType,
          rawFile: asset.rawFile,
          zoom: asset.zoom,
          cropX: asset.cropX,
          cropY: asset.cropY,
          bw: base?.bw ?? null,
          bh: base?.bh ?? null,
          overlays: overlaysForPublish(asset.overlays),
        };
      }),
      countryCode: detectDeviceRegion(),
      location: location ? { ...location, label: location.label.slice(0, 96) } : null,
    });
    onDone();
  }

  // ------------------------------------------------------------------ view --

  const rect = active ? frameRectFor(active, box) : null;
  /** Fotoğrafın taban penceresi (zoom 1'de görünen alan); kaydırma/büyütme bunun üstüne biner. */
  const base = active ? effectiveBase(active, box) : { bw: 1, bh: 1 };
  const hasStore = Boolean(active && storeOverlayOf(active.overlays));
  const hasCall = Boolean(active && callOverlayOf(active.overlays));
  /** İki parmakla ölçeklenebilir katman var mı: metin, mağaza ya da ara düğmesi. */
  const hasPinchable = Boolean(
    active &&
      active.overlays.some(
        (item) =>
          item.overlay.t === 'store' || item.overlay.t === 'call' || item.overlay.t === 'text'
      )
  );

  /**
   * Önizleme katmanları `memo` ile sarılıdır: metin yazarken, renk seçerken
   * ya da panel açıp kapatırken video yüzeyi, fotoğraf karesi ve katman kabuğu
   * gereksiz yere yeniden çizilmesin (Android'de her çizim kare düşürür).
   * Nesne prop'ları yalnızca ölçü/değer değişince yeni kimlik alır; geri
   * çağrılar da her çizimde tazelenen ref'ten güncel işlevi çağırır.
   */
  const rectX = rect?.x ?? 0;
  const rectY = rect?.y ?? 0;
  const rectWidth = rect?.width ?? 0;
  const rectHeight = rect?.height ?? 0;
  const overlayBox = useMemo(
    () => ({ width: rectWidth, height: rectHeight }),
    [rectWidth, rectHeight]
  );
  const photoRect = useMemo(
    () => ({ x: rectX, y: rectY, width: rectWidth, height: rectHeight }),
    [rectX, rectY, rectWidth, rectHeight]
  );
  const activePhotoUri = active?.kind === 'photo' ? active.uri : null;
  const activePhotoSource = useMemo(
    () => (activePhotoUri ? { uri: activePhotoUri } : null),
    [activePhotoUri]
  );
  const activeZoom = active?.zoom ?? 1;
  const activeCropX = active?.cropX ?? 0.5;
  const activeCropY = active?.cropY ?? 0.5;
  const photoFraming = useMemo<StoryPhotoCrop>(
    () => ({ zoom: activeZoom, cropX: activeCropX, cropY: activeCropY, bw: base.bw, bh: base.bh }),
    [activeZoom, activeCropX, activeCropY, base.bw, base.bh]
  );
  const stageRef = useRef({
    activeId,
    commitPhoto: commitPhotoFraming,
    finish: finishEditing,
    move: onOverlayMove,
    resize: onOverlayResize,
    remove: onOverlayDelete,
    select: onOverlaySelect,
  });
  useEffect(() => {
    stageRef.current = {
      activeId,
      commitPhoto: commitPhotoFraming,
      finish: finishEditing,
      move: onOverlayMove,
      resize: onOverlayResize,
      remove: onOverlayDelete,
      select: onOverlaySelect,
    };
  });
  const handleStageTap = useCallback(() => stageRef.current.finish(), []);
  const handlePhotoCommit = useCallback((framing: StoryPhotoCrop) => {
    const current = stageRef.current;
    if (current.activeId) current.commitPhoto(current.activeId, framing);
  }, []);
  const handleOverlayMove = useCallback(
    (key: string, x: number, y: number) => stageRef.current.move(key, x, y),
    []
  );
  const handleOverlayResize = useCallback(
    (key: string, size: number) => stageRef.current.resize(key, size),
    []
  );
  const handleOverlayDelete = useCallback((key: string) => stageRef.current.remove(key), []);
  const handleOverlaySelect = useCallback((key: string) => stageRef.current.select(key), []);

  // Parça yokken ekran her koşulda kameradır: düzenleyici şeridi boş bir
  // seçim kartıyla beklemek yerine önizlemeyi (ya da onun biçimini) gösterir.
  if (cameraOpen || assets.length === 0) {
    return (
      <StoryCameraStage
        settings={settings}
        remaining={settings.maxSegments - assets.length}
        initialMode={cameraMode}
        onCaptured={acceptCaptured}
        onFallbackPick={(source, kind) => void pick(source, kind)}
        externalError={error}
        onBack={assets.length > 0 ? () => setCameraOpen(false) : undefined}
        onClose={onClose}
      />
    );
  }

  return (
    <View style={[styles.lobby, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={styles.iconButton}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={styles.strip}
        >
          {assets.map((asset, position) => (
            <SegmentCard
              key={asset.id}
              id={asset.id}
              uri={asset.uri}
              kind={asset.kind}
              active={asset.id === activeId}
              index={position}
              total={assets.length}
              onSelect={handleSegmentSelect}
              onRemove={handleSegmentRemove}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              openCamera('picture');
            }}
            style={styles.addSegment}
            disabled={assets.length >= settings.maxSegments}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
          </Pressable>
        </ScrollView>
      </View>

      {/* Sahne aynı zamanda bitirme yüzeyidir: panel açıkken boşluğa dokunmak
          düzenlemeyi kapatır. Katmanlar kendi dokunuşlarını elçileriyle
          tuttuğu için bu basış yalnızca boş alana iner. */}
      <Pressable
        style={styles.stage}
        onPress={finishEditing}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          handleStageLayout(width, height);
        }}
      >
        {activePhotoSource ? (
          <Image
            source={activePhotoSource}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={28}
            cachePolicy="memory-disk"
            pointerEvents="none"
          />
        ) : null}
        {active &&
        active.kind === 'photo' &&
        rect &&
        active.width &&
        active.height &&
        active.width > 0 &&
        active.height > 0 &&
        rect.width > 0 &&
        rect.height > 0 ? (
          <StoryPhotoStage
            key={active.id}
            uri={active.uri}
            framing={photoFraming}
            rect={photoRect}
            onCommit={handlePhotoCommit}
            onTap={handleStageTap}
          />
        ) : active ? (
          <ActivePreview uri={active.uri} kind={active.kind} />
        ) : null}
        {active && rect && box.width > 0 ? (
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
              items={active.overlays}
              box={overlayBox}
              mode="editable"
              selectedKey={editingKey}
              callPricePerMinute={callPricePerMinute}
              onMove={handleOverlayMove}
              onResize={handleOverlayResize}
              onDelete={handleOverlayDelete}
              onSelect={handleOverlaySelect}
            />
          </View>
        ) : null}
        {/* Uyarı katman VARKEN anlam taşır: boş ekranda sürüklenecek bir şey
            yoktur. Kullanıcı ilk sürüklemeyi yapana kadar satırda durur;
            ölçeklenebilir katman (metin/mağaza/ara) eklenince önce iki parmak
            ipucu gösterilir. */}
        {panel === 'none' && active && active.overlays.length > 0 && hasPinchable && !pinchHintDone ? (
          <View pointerEvents="none" style={styles.dragHint}>
            <AppText variant="small" color="#FFFFFF" style={styles.dragHintText}>
              {t('story.composer.storeHint')}
            </AppText>
          </View>
        ) : panel === 'none' && active && active.overlays.length > 0 && !draggedOnce ? (
          <View pointerEvents="none" style={styles.dragHint}>
            <AppText variant="small" color="#FFFFFF" style={styles.dragHintText}>
              {t('story.composer.dragHint')}
            </AppText>
          </View>
        ) : null}

        {/* Araçlar artık sahnenin üstünde değil: medya çerçevesi baştan sona
            görünür kalır. Satır önizlemenin hemen altına taşındı (aşağıda). */}
      </Pressable>

      {panel !== 'none' ? (
        <View style={styles.panelHost}>
          <View style={{ paddingBottom: insets.bottom }}>
            {panel === 'text' ? (
              <StoryTextPanel
                value={textValue}
                onChangeText={(value) => {
                  const clipped = value.slice(0, MAX_TEXT_LENGTH);
                  setTextValue(clipped);
                  syncTextOverlay(clipped, textColor, textBg, textSize, textAlign);
                }}
                color={textColor}
                bg={textBg}
                size={textSize}
                align={textAlign}
                onPickColor={(picked) => {
                  // Vurgu açıkken renk seçimi zeminin rengini değiştirir,
                  // kapalıyken yazının kendi rengini.
                  const nextBg = textBg !== null ? picked : textBg;
                  const nextColor = textBg !== null ? textColor : picked;
                  if (textBg !== null) setTextBg(picked);
                  else setTextColor(picked);
                  syncTextOverlay(textValue, nextColor, nextBg, textSize, textAlign);
                }}
                onToggleHighlight={() => {
                  // Açarken zemin seçili yazı rengiyle dolar ve yazı okunur
                  // mürekkebe çevrilir; kapanınca taban renk geri gelir.
                  const nextBg = textBg !== null ? null : textColor;
                  setTextBg(nextBg);
                  syncTextOverlay(textValue, textColor, nextBg, textSize, textAlign);
                }}
                onSizeChange={(size) => {
                  setTextSize(size);
                  syncTextOverlay(textValue, textColor, textBg, size, textAlign);
                }}
                onAlignChange={(align) => {
                  setTextAlign(align);
                  syncTextOverlay(textValue, textColor, textBg, textSize, align);
                }}
              />
            ) : null}

            {panel === 'link' ? (
              <View style={styles.rowInput}>
                <TextInput
                  value={linkValue}
                  onChangeText={setLinkValue}
                  placeholder={t('story.composer.linkPlaceholder')}
                  placeholderTextColor="rgba(255,255,255,0.55)"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  autoFocus
                  onSubmitEditing={commitLink}
                  style={styles.inlineInput}
                />
                <Pressable accessibilityRole="button" onPress={commitLink} hitSlop={8} style={styles.iconButton}>
                  <Ionicons name="checkmark" size={24} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}

            {panel === 'location' ? (
              <StoryLocationPanel
                initialLabel={locationLabel}
                onApply={applyLocation}
                onCancel={cancelLocation}
              />
            ) : null}

            {error ? (
              <AppText variant="small" color="#FF9A9A" style={styles.panelError}>
                {error}
              </AppText>
            ) : null}

            {/* Metin panelinde bitirme düğmesi yok: Instagram'da olduğu gibi
                sahnenin boş yerine dokunmak yeterli (finishEditing). */}
          </View>
        </View>
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          {/* Araçlar Instagram'daki gibi önizlemenin altında yatay tek satırda
              durur: medyanın (fotoğraf/video) üstüne binmez, çok dar ekranda
              satır yana kaydırılabilir. Her araç Özellik Kontrolü'nden ayrı
              ayrı kapatılabilir; hepsi kapalıysa satır hiç çizilmez. */}
          {textToolOn ||
          (locationToolOn && settings.locationAllowed) ||
          (linkToolOn && settings.linkAllowed) ||
          callStickerOn ||
          (storeStickerOn && adminTools) ||
          videoToolOn ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.toolScroll}
              contentContainerStyle={styles.toolRow}
            >
              {textToolOn ? (
                <RailButton
                  icon="text-outline"
                  label={t('story.composer.text')}
                  onPress={() => startText()}
                />
              ) : null}
              {locationToolOn && settings.locationAllowed ? (
                <RailButton
                  icon="location-outline"
                  label={t('story.composer.location')}
                  onPress={openLocationPanel}
                  on={Boolean(location)}
                />
              ) : null}
              {linkToolOn && settings.linkAllowed ? (
                <RailButton
                  icon="link-outline"
                  label={t('story.composer.link')}
                  onPress={openLinkPanel}
                  on={Boolean(active && linkOverlayOf(active.overlays))}
                />
              ) : null}
              {callStickerOn ? (
                <RailButton
                  icon={hasCall ? 'call' : 'call-outline'}
                  label={t('story.composer.call')}
                  onPress={() => addCall()}
                  on={hasCall}
                />
              ) : null}
              {adminTools && storeStickerOn ? (
                <RailButton
                  icon="storefront-outline"
                  label={t('story.composer.stores')}
                  onPress={addStore}
                  on={hasStore}
                />
              ) : null}
              {videoToolOn ? (
                <RailButton
                  icon="videocam-outline"
                  label={t('story.composer.video')}
                  onPress={() => openCamera('video')}
                />
              ) : null}
            </ScrollView>
          ) : null}
          {error ? (
            <AppText variant="small" color="#FF9A9A" style={styles.panelError}>
              {error}
            </AppText>
          ) : null}
          {/* Yayınlama satırın altında tam genişlikte kalır: dar ekranda da
              "Paylaş" düğmesi kenara sıkışmaz. */}
          <View style={styles.actionBar}>
            <Pressable
              accessibilityRole="button"
              onPress={publish}
              style={({ pressed }) => [styles.publish, pressed ? { opacity: 0.85 } : null]}
            >
              <AppText variant="caption" color="#FFFFFF" style={styles.publishText}>
                {t('story.composer.publish')}
              </AppText>
            </Pressable>
          </View>
        </View>
      )}

      {/* Klavye açılınca paneli yukarı kaydırmak yerine akışın altına gerçek
          boşluk eklenir: önizleme kartı klavyenin üstünde daralır, metin ve
          katmanlar görünür kalır; panel de klavyenin üstünde durur. */}
      <Animated.View pointerEvents="none" style={{ height: lift.lift }} />
    </View>
  );
}

// ---------------------------------------------------------------------------

interface SegmentCardProps {
  id: string;
  uri: string;
  kind: StoryMediaKind;
  active: boolean;
  index: number;
  total: number;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}

/**
 * Şerit kartı `memo` ile sarılıdır: metin yazarken, renk seçerken ya da panel
 * açıp kapatırken yalnızca gerçekten değişen kart yeniden çizilir.
 */
const SegmentCard = memo(function SegmentCard({
  id,
  uri,
  kind,
  active,
  index,
  total,
  onSelect,
  onRemove,
}: SegmentCardProps) {
  const { t } = useI18n();
  const source = useMemo(() => ({ uri }), [uri]);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('story.composer.segmentOf', { current: index + 1, total })}
        onPress={() => onSelect(id)}
        style={({ pressed }) => [styles.segment, active ? styles.segmentOn : null, pressed ? { opacity: 0.9 } : null]}
      >
        <Image
          source={source}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
        {kind === 'video' ? (
          <View pointerEvents="none" style={styles.segmentBadge}>
            <Ionicons name="play" size={10} color="#FFFFFF" />
          </View>
        ) : null}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onRemove(id)} hitSlop={6} style={styles.segmentRemove}>
        <Ionicons name="close-circle" size={17} color="#FFFFFF" />
      </Pressable>
    </View>
  );
});

/** Önizleme altındaki araç düğmesi: simge yuvarlak, etiket altında. */
function RailButton({
  icon,
  label,
  onPress,
  on,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  /** Katman zaten eklendiyse düğme dolu görünür (konum, bağlantı). */
  on?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.railButton, pressed ? { opacity: 0.75 } : null]}
    >
      <View style={[styles.railIcon, on ? styles.railIconOn : null]}>
        <Ionicons name={icon} size={22} color="#FFFFFF" />
      </View>
      <AppText
        variant="small"
        color="rgba(255,255,255,0.82)"
        numberOfLines={1}
        style={styles.railLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** Önizlemede video sesi açık oynatılır; ilk karede Android'de ses odağı tazelenir. */
function applyPreviewAudio(player: VideoPlayer) {
  player.muted = false;
  player.volume = 1;
}

function kickPreviewAudio(player: VideoPlayer) {
  player.muted = true;
  player.muted = false;
}

/**
 * Aktif parçanın önizlemesi; video sesli döngüde oynatılır. Yalnızca medya
 * adresi ya da türü değişince yeniden çizilir: metin yazarken Android'deki
 * video yüzeyi (textureView) baştan kurulmaz, kare düşmez.
 */
const ActivePreview = memo(function ActivePreview({ uri, kind }: { uri: string; kind: StoryMediaKind }) {
  const isVideo = kind === 'video';
  const player = useVideoPlayer(isVideo ? uri : null, (instance) => {
    instance.muted = false;
    instance.volume = 1;
    instance.loop = true;
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const audioKicked = useRef(false);
  const photoSource = useMemo(() => ({ uri }), [uri]);

  useEffect(() => {
    audioKicked.current = false;
  }, [uri]);

  useEffect(() => {
    if (!isVideo || status.status !== 'readyToPlay') return;
    applyPreviewAudio(player);
    try {
      player.play();
    } catch {
      // hazır değilse bir sonraki durumda denenecek
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVideo, status.status]);

  if (isVideo) {
    return (
      <VideoView
        player={player}
        style={styles.media}
        contentFit="contain"
        nativeControls={false}
        surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
        pointerEvents="none"
        onFirstFrameRender={() => {
          if (Platform.OS !== 'android' || audioKicked.current) return;
          audioKicked.current = true;
          kickPreviewAudio(player);
        }}
      />
    );
  }
  return (
    <Image
      source={photoSource}
      style={styles.media}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={120}
    />
  );
});

// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  lobby: {
    flex: 1,
    backgroundColor: '#0B0B0F',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  strip: { gap: spacing.xs, paddingHorizontal: spacing.xs, alignItems: 'center' },
  segment: {
    width: 44,
    height: 60,
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: '#1A1A1F',
  },
  segmentOn: { borderColor: '#FFFFFF' },
  segmentBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 15,
    height: 15,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  segmentRemove: { position: 'absolute', right: -3, top: -3, backgroundColor: '#0B0B0F', borderRadius: radius.full },
  addSegment: {
    width: 44,
    height: 60,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /**
   * Önizleme sahnesi Instagram'daki gibi kenardan kenara uzanır: fotoğraf
   * çerçeveyi kırparak doldurduğu için yanlarda boşluk ya da yuvarlak köşe
   * kalmaz; video `contain` gösterildiği için artan alan izleyicideki gibi
   * siyah kalır.
   */
  stage: {
    flex: 1,
    marginTop: spacing.xs,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  media: { width: '100%', height: '100%' },
  dragHint: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    alignItems: 'center',
  },
  dragHintText: {
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: 'rgba(16,16,22,0.62)',
  },
  panelHost: { paddingHorizontal: spacing.md },
  panelError: { paddingHorizontal: spacing.sm, marginBottom: spacing.xs },
  rowInput: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  inlineInput: {
    flex: 1,
    minHeight: 46,
    color: '#FFFFFF',
    fontSize: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.35)',
  },
  /** Alt araç satırı: yatay ScrollView içinde eşit aralıklı düğmeler. */
  toolScroll: { flexGrow: 0 },
  toolRow: {
    alignItems: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  railButton: { minWidth: 56, alignItems: 'center', gap: 4 },
  railIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  railIconOn: { borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.22)' },
  railLabel: { fontSize: 11, lineHeight: 13, textAlign: 'center' },
  actionBar: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  iconButton: { padding: 4, alignItems: 'center', justifyContent: 'center' },
  publish: {
    alignSelf: 'stretch',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  publishText: { fontWeight: '700' },
});
