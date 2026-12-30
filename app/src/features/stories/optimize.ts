import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import {
  compressVideo,
  mediaFileSize,
  type CompressResult,
  type CompressSource,
  type VideoCompressTuning,
} from '@/features/media/compress';

/**
 * Hikâye medyası cihazdan çıkmadan tek biçime getirilir:
 * - fotoğraflar 1080×1920 kutusuna sığdırılmış, çift ölçülü JPEG,
 * - videolar uzun kenarı en fazla 1280 px olan, çift ölçülü MP4.
 *
 * Oran korunur (kırpma yapılmaz); sınır yalnızca taşan kenarları küçültür.
 * Düzenleyicide önizleme çerçevesi kadar kırpılan fotoğraf için kullanıcının
 * seçtiği odak (`cropX`, `cropY`), oran (`zoom`) ve taban penceresi (`bw`,
 * `bh`) aynı 1080×1920 kutusuna yerleştirilmeden önce kırpılır; yayına çıkan
 * kare düzenleyicide görünenle birebir aynıdır.
 *
 * Seçici orijinali hızlı döndürdüğü için optimizasyon kuyrukta ilk iş olarak
 * koşar ve yüklenen dosyanın ölçüsü sunucuya da bu temiz değerlerle yazılır.
 * Hızlı yol yalnızca zaten temiz ölçülü dosyaları geçirir; küçük ama tuhaf
 * ölçülü (tek sayılı, sınır dışı) medya olduğu gibi kalmaz.
 */

export const STORY_IMAGE_MAX_WIDTH = 1080;
export const STORY_IMAGE_MAX_HEIGHT = 1920;
export const STORY_IMAGE_QUALITY = 0.82;
export const STORY_VIDEO_MAX_DIMENSION = 1280;
/** İki parmaklık büyütme sınırları; düzenleyici ve kırpma aynı aralığı paylaşır. */
export const STORY_MIN_ZOOM = 1;
export const STORY_MAX_ZOOM = 4;

export const STORY_VIDEO_TUNING: VideoCompressTuning = {
  maxDimension: STORY_VIDEO_MAX_DIMENSION,
  targetBitrate: 1_200_000,
  maxOutputBytes: 24 * 1024 * 1024,
  // Hızlı yol eşiği artık hikâye sınırıdır: 1080×1920 gibi uzun kenarı
  // 1280'i aşan klipler optimize edilir, sıfır ölçü/tek sayı da geçmez.
  fastPathMaxDimension: STORY_VIDEO_MAX_DIMENSION,
  requireEvenDimensions: true,
};

/** Düzenleyicinin fotoğraf çerçevesiyle yayına basılan kırpımın ortak dili. */
export interface StoryPhotoCrop {
  /**
   * 1 = taban penceresinin çerçeveyi tam kaplaması; 2 = görünen alanın tam
   * olarak yarısı. Eski kayıtlarda `bw`/`bh` yoktur: o zaman taban penceresi
   * fotoğrafın tamamıdır ve 1 = tam kare anlamına gelir.
   */
  zoom: number;
  /** Kırpım merkezi, fotoğrafın 0..1 biriminde. */
  cropX: number;
  cropY: number;
  /**
   * Taban pencerenin fotoğraftan aldığı oranlar (zoom 1'deki görünür alan).
   * Düzenleyici, medyayı çerçeveye kırparak doldurduğu için biri 1, diğeri
   * çerçevenin oranına göre daha küçüktür; yoksa ikisi de 1 sayılır.
   */
  bw?: number | null;
  bh?: number | null;
}

/** Taban penceresi okunamayan fotoğrafta güvenli alt sınır (pankarta karşı). */
const STORY_WINDOW_MIN = 0.05;

function baseWindow(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return clampValue(value, STORY_WINDOW_MIN, 1);
}

/**
 * Kırpım değerlerini güvenli aralığa oturtur. Görünen alan `bw/zoom` ×
 * `bh/zoom` oranındadır; odak, pencere fotoğrafın dışına taşmayacak şekilde
 * `[yarı, 1-yarı]` içinde kalır. Eski kayıtta (bw = bh = 1, zoom = 1) pencere
 * fotoğrafın tamamı olduğundan odak zorunlu olarak merkezdir.
 */
export function normalizeStoryPhotoCrop(
  crop?: { zoom?: number | null; cropX?: number | null; cropY?: number | null; bw?: number | null; bh?: number | null } | null
): StoryPhotoCrop {
  const rawZoom = crop?.zoom;
  const zoom =
    typeof rawZoom === 'number' && Number.isFinite(rawZoom)
      ? Math.min(STORY_MAX_ZOOM, Math.max(STORY_MIN_ZOOM, rawZoom))
      : STORY_MIN_ZOOM;
  const bw = baseWindow(crop?.bw);
  const bh = baseWindow(crop?.bh);
  const halfX = Math.min(0.5, bw / (2 * zoom));
  const halfY = Math.min(0.5, bh / (2 * zoom));
  const place = (value: number | null | undefined, half: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(1 - half, Math.max(half, value))
      : 0.5;
  return { zoom, cropX: place(crop?.cropX, halfX), cropY: place(crop?.cropY, halfY), bw, bh };
}

export interface StoryPhotoSource {
  uri: string;
  fileName: string;
  sizeBytes: number | null;
  contentType?: string | null;
  width?: number | null;
  height?: number | null;
  /** Düzenleyicide yapılan büyütme/kaydırma; yoksa tam fotoğraf optimize edilir. */
  zoom?: number | null;
  cropX?: number | null;
  cropY?: number | null;
  /** Düzenleyici önizleme çerçevesinin taban penceresi (bkz. StoryPhotoCrop). */
  bw?: number | null;
  bh?: number | null;
}

export type StoryPhotoResult = CompressResult & {
  width: number | null;
  height: number | null;
};

function jpegName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return `${base || `story-${Date.now().toString(36)}`}.jpg`;
}

function evenTarget(value: number): number {
  const safe = Math.max(2, Math.round(value));
  return safe % 2 === 0 ? safe : safe - 1;
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** JPEG kodlayıcıları tek sayılı kenarları sevmez; en yakın çift ölçüye indirir. */
async function evenRendered(rendered: ImageRef): Promise<ImageRef> {
  if (rendered.width % 2 === 0 && rendered.height % 2 === 0) return rendered;
  return ImageManipulator.manipulate(rendered)
    .resize({
      width: evenTarget(rendered.width),
      height: evenTarget(rendered.height),
    })
    .renderAsync();
}

async function saveStoryImage(
  rendered: ImageRef,
  source: StoryPhotoSource
): Promise<StoryPhotoResult> {
  const saved = await rendered.saveAsync({
    compress: STORY_IMAGE_QUALITY,
    format: SaveFormat.JPEG,
  });
  return {
    uri: saved.uri,
    fileName: jpegName(source.fileName),
    sizeBytes: mediaFileSize(saved.uri, source.sizeBytes),
    contentType: 'image/jpeg',
    width: saved.width > 0 ? saved.width : rendered.width,
    height: saved.height > 0 ? saved.height : rendered.height,
  };
}

/** Fotoğrafın tamamını 1080×1920 kutusuna sığdırır (küçültür, büyütmez). */
async function renderWholeStoryPhoto(source: StoryPhotoSource): Promise<ImageRef> {
  const rendered = await ImageManipulator.manipulate(source.uri, {
    maxWidth: STORY_IMAGE_MAX_WIDTH,
    maxHeight: STORY_IMAGE_MAX_HEIGHT,
  }).renderAsync();
  return evenRendered(rendered);
}

/**
 * Düzenleyicide seçilen kadrajı gerçek dosyaya basar: görünen pencere
 * (`bw/zoom` × `bh/zoom`, odak merkezli) orijinalden kırpılır ve 1080×1920
 * kutusuna sığdırılır. Önizleme de aynı pencereyi çerçeveye kırparak
 * gösterdiği için yayına çıkan kare ile düzenleyici birebir aynıdır; katman
 * konumları yayına basılan fotoğrafın 0..1 biriminde aynı yere düşer.
 */
async function renderCroppedStoryPhoto(
  source: StoryPhotoSource,
  crop: StoryPhotoCrop
): Promise<ImageRef> {
  const original = await ImageManipulator.manipulate(source.uri).renderAsync();
  if (original.width <= 0 || original.height <= 0) {
    throw new Error('story photo has no pixels');
  }
  const bw = baseWindow(crop.bw);
  const bh = baseWindow(crop.bh);
  const windowW = Math.min(1, bw / crop.zoom);
  const windowH = Math.min(1, bh / crop.zoom);
  const cropWidth = Math.max(1, Math.min(original.width, Math.round(original.width * windowW)));
  const cropHeight = Math.max(1, Math.min(original.height, Math.round(original.height * windowH)));
  const originX = clampValue(
    Math.round((crop.cropX - windowW / 2) * original.width),
    0,
    original.width - cropWidth
  );
  const originY = clampValue(
    Math.round((crop.cropY - windowH / 2) * original.height),
    0,
    original.height - cropHeight
  );
  // Kırpılmış kare kutunun içinde kalacak şekilde (büyütmeden) ölçeklenir.
  const scale = Math.min(
    1,
    STORY_IMAGE_MAX_WIDTH / cropWidth,
    STORY_IMAGE_MAX_HEIGHT / cropHeight
  );
  const targetWidth = evenTarget(cropWidth * scale);
  const targetHeight = evenTarget(cropHeight * scale);
  const rendered = await ImageManipulator.manipulate(original)
    .crop({ originX, originY, width: cropWidth, height: cropHeight })
    .resize({ width: targetWidth, height: targetHeight })
    .renderAsync();
  return evenRendered(rendered);
}

/**
 * Fotoğrafı 1080×1920 tuvalin içine sığdırıp JPEG'e çevirir. Görsel işleyici
 * çökerse orijinal dosya daha önce olduğu gibi yüklenir; kullanıcı veri
 * kaybetmez. Kırpma başarısız olursa kadraj düşse de tam kare optimize edilir.
 */
export async function optimizeStoryPhoto(source: StoryPhotoSource): Promise<StoryPhotoResult> {
  const fallback: StoryPhotoResult = {
    uri: source.uri,
    fileName: source.fileName,
    sizeBytes: source.sizeBytes,
    contentType: source.contentType ?? undefined,
    width: source.width ?? null,
    height: source.height ?? null,
  };
  if (Platform.OS === 'web') return fallback;

  const crop = normalizeStoryPhotoCrop(source);
  const windowW = Math.min(1, (crop.bw ?? 1) / crop.zoom);
  const windowH = Math.min(1, (crop.bh ?? 1) / crop.zoom);
  try {
    if (windowW < 0.9995 || windowH < 0.9995) {
      try {
        return await saveStoryImage(await renderCroppedStoryPhoto(source, crop), source);
      } catch {
        // Kırpma becerilemezse kullanıcı yine de fotoğrafını paylaşabilsin.
      }
    }
    return await saveStoryImage(await renderWholeStoryPhoto(source), source);
  } catch {
    return fallback;
  }
}

/** Videoyu hikâye sınırlarına indirger; hızlı yol yalnızca temiz dosyalara açık. */
export async function optimizeStoryVideo(
  source: CompressSource,
  onProgress: (ratio: number) => void,
  onCancelReady: (cancel: () => void) => void
): Promise<CompressResult> {
  return compressVideo(source, onProgress, onCancelReady, STORY_VIDEO_TUNING);
}
