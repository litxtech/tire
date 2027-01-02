import { ImageManipulator, type ImageRef } from 'expo-image-manipulator';
import {
  encodeStickerImage,
  type PreparedSticker,
  type PreparedStickerOptions,
} from './compress';

/**
 * Caps kırpma geometrisi.
 *
 * Kırpma penceresi her zaman karedir (caps'ler kütüphane, keşfet, seçici ve
 * mesaj balonunda kare kutuda gösterilir). Görsel kareye "cover" yerleşir:
 * `zoom = 1` görselin kareyi tamamen dolduran kısmıdır; parmakla büyütmek
 * (`zoom > 1`) görünen pencereyi daraltır, sürüklemek pencereyi kaydırır.
 * Kırpım merkezi `cropX`/`cropY` görselin 0..1 biriminde tutulur; kırpma
 * ekranı ve dosyaya basma aynı hesabı paylaştığı için sonuç ekranda görünenle
 * birebir aynıdır.
 */
export const STICKER_MIN_ZOOM = 1;
export const STICKER_MAX_ZOOM = 4;

export interface StickerCrop {
  zoom: number;
  /** Görünen karenin merkezi, görselin 0..1 biriminde. */
  cropX: number;
  cropY: number;
}

export const DEFAULT_STICKER_CROP: StickerCrop = { zoom: 1, cropX: 0.5, cropY: 0.5 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Kare pencerenin görselden aldığı oranlar (0..1). En-boy oranı 1'den farklı
 * görselde `zoom = 1` kareyi dolduran kırpımdır; örneğin 2:1 görselde kare
 * pencerenin genişliği görselin yarısı, yüksekliği tamamıdır.
 */
export function stickerWindowRatios(
  aspect: number,
  zoom: number
): { zoom: number; width: number; height: number } {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1, STICKER_MIN_ZOOM, STICKER_MAX_ZOOM);
  return {
    zoom: safeZoom,
    width: Math.min(1, 1 / (safeZoom * Math.max(1, safeAspect))),
    height: Math.min(1, 1 / (safeZoom * Math.max(1, 1 / safeAspect))),
  };
}

export function normalizeStickerCrop(
  crop: Partial<StickerCrop> | null | undefined,
  aspect = 1
): StickerCrop {
  const safeZoom = clamp(
    typeof crop?.zoom === 'number' && Number.isFinite(crop.zoom) ? crop.zoom : 1,
    STICKER_MIN_ZOOM,
    STICKER_MAX_ZOOM
  );
  const ratios = stickerWindowRatios(aspect, safeZoom);
  const halfX = ratios.width / 2;
  const halfY = ratios.height / 2;
  const cropX =
    typeof crop?.cropX === 'number' && Number.isFinite(crop.cropX)
      ? clamp(crop.cropX, halfX, 1 - halfX)
      : 0.5;
  const cropY =
    typeof crop?.cropY === 'number' && Number.isFinite(crop.cropY)
      ? clamp(crop.cropY, halfY, 1 - halfY)
      : 0.5;
  return { zoom: safeZoom, cropX, cropY };
}

export interface StickerCropPixels {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Kırpımı kaynak piksel kutusuna çevirir. */
export function stickerCropPixels(
  crop: StickerCrop,
  sourceWidth: number,
  sourceHeight: number
): StickerCropPixels {
  const W = Math.max(1, Math.round(sourceWidth));
  const H = Math.max(1, Math.round(sourceHeight));
  const normalized = normalizeStickerCrop(crop, W / H);
  const ratios = stickerWindowRatios(W / H, normalized.zoom);
  const width = Math.max(1, Math.min(W, Math.round(ratios.width * W)));
  const height = Math.max(1, Math.min(H, Math.round(ratios.height * H)));
  const originX = clamp(
    Math.round((normalized.cropX - ratios.width / 2) * W),
    0,
    Math.max(0, W - width)
  );
  const originY = clamp(
    Math.round((normalized.cropY - ratios.height / 2) * H),
    0,
    Math.max(0, H - height)
  );
  return { originX, originY, width, height };
}

/** Galeriden seçilen görseli kırpma için makul bir çalışma boyutuna indirger. */
export async function loadStickerSource(uri: string): Promise<ImageRef> {
  return ImageManipulator.manipulate(uri, { maxWidth: 1600, maxHeight: 1600 }).renderAsync();
}

/**
 * Seçilen kadrajı gerçek dosyaya basar: orijinalden kırpar, en uzun kenarı
 * 512 px'e indirir ve 400 KB altına sıkıştırır. `preserveAlpha` saydam
 * kaynaklarda PNG çıktısını korur.
 */
export async function renderStickerCrop(
  original: ImageRef,
  crop: StickerCrop,
  options?: PreparedStickerOptions
): Promise<PreparedSticker> {
  const pixels = stickerCropPixels(crop, original.width, original.height);
  const cropped = await ImageManipulator.manipulate(original).crop(pixels).renderAsync();
  return encodeStickerImage(cropped, options);
}
