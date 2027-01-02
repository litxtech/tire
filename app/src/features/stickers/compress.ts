import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import { DataError } from '@/services/dataErrors';
import { mediaFileSize } from '@/features/media/compress';
import { STICKER_MAX_BYTES, STICKER_MAX_SIDE } from './types';

export type StickerContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface PreparedSticker {
  uri: string;
  fileName: string;
  contentType: StickerContentType;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface PreparedStickerOptions {
  /**
   * PNG/WebP kaynaklarda saydamlığı koru. Saydam zeminli çıkartmalar JPEG'e
   * çevrilirse arka planı düz renge döner; bu seçenek PNG olarak kodlar ve
   * 400 KB sınırına sığana kadar kademeli küçültür.
   */
  preserveAlpha?: boolean;
}

const QUALITIES = [0.86, 0.74, 0.62, 0.5];
const ALPHA_SCALES = [1, 0.75, 0.56, 0.42];

function clampSide(value: number): number {
  return Math.max(1, Math.min(STICKER_MAX_SIDE, Math.round(value)));
}

function baseScaleFor(width: number, height: number): number {
  const longest = Math.max(1, width, height);
  return Math.min(1, STICKER_MAX_SIDE / longest);
}

function stamp(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

async function resizedRef(source: ImageRef, width: number, height: number): Promise<ImageRef> {
  const targetW = Math.max(1, Math.round(width));
  const targetH = Math.max(1, Math.round(height));
  if (targetW === source.width && targetH === source.height) return source;
  return ImageManipulator.manipulate(source)
    .resize({ width: targetW, height: targetH })
    .renderAsync();
}

function preparedFrom(
  saved: { uri: string; width: number; height: number },
  contentType: StickerContentType,
  sizeBytes: number,
  fallbackWidth: number,
  fallbackHeight: number
): PreparedSticker {
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  return {
    uri: saved.uri,
    fileName: `caps-${stamp()}.${ext}`,
    contentType,
    sizeBytes,
    width: clampSide(saved.width || fallbackWidth),
    height: clampSide(saved.height || fallbackHeight),
  };
}

/** PNG olarak kodu: saydamlık korunur; sığmazsa kademeli küçültülür. */
async function encodePng(source: ImageRef, scale: number): Promise<PreparedSticker | null> {
  for (const factor of ALPHA_SCALES) {
    const width = clampSide(source.width * scale * factor);
    const height = clampSide(source.height * scale * factor);
    const resized = await resizedRef(source, width, height);
    const saved = await resized.saveAsync({ format: SaveFormat.PNG });
    const observed = mediaFileSize(saved.uri, null);
    if (observed === null) {
      // Boyut okunamadığında ilk kaliteyle devam et; sunucu üst sınırı denetler.
      return preparedFrom(saved, 'image/png', STICKER_MAX_BYTES, width, height);
    }
    if (observed > 0 && observed <= STICKER_MAX_BYTES) {
      return preparedFrom(saved, 'image/png', observed, width, height);
    }
  }
  return null;
}

/** JPEG kalitesini kademeli düşürerek 400 KB altına indirir. */
async function encodeJpeg(source: ImageRef, scale: number): Promise<PreparedSticker> {
  const width = clampSide(source.width * scale);
  const height = clampSide(source.height * scale);
  const base = await resizedRef(source, width, height);
  for (const quality of QUALITIES) {
    const saved = await base.saveAsync({ compress: quality, format: SaveFormat.JPEG });
    const observed = mediaFileSize(saved.uri, null);
    if (observed === null) {
      return preparedFrom(saved, 'image/jpeg', STICKER_MAX_BYTES, width, height);
    }
    if (observed <= STICKER_MAX_BYTES) {
      return preparedFrom(saved, 'image/jpeg', observed, width, height);
    }
  }
  throw new DataError('stickers.errors.tooLarge');
}

/**
 * Hazır bir görsel referansını caps sınırlarına getirir: en uzun kenar en
 * fazla 512 px, dosya en fazla 400 KB. Saydam kaynak (`preserveAlpha`) PNG
 * kalır; PNG sığmazsa JPEG'e düşer. Böylece her çıkartma R2'de tek ve küçük
 * bir nesne olarak kalır; mesaj gönderiminde dosya tekrar yüklenmez.
 */
export async function encodeStickerImage(
  source: ImageRef,
  options?: PreparedStickerOptions
): Promise<PreparedSticker> {
  const scale = baseScaleFor(source.width, source.height);
  if (options?.preserveAlpha) {
    const alpha = await encodePng(source, scale);
    if (alpha) return alpha;
  }
  return encodeJpeg(source, scale);
}

/** Bir görsel dosyasını kırpmadan caps sınırlarına indirger. */
export async function prepareStickerImage(
  uri: string,
  options?: PreparedStickerOptions
): Promise<PreparedSticker> {
  const rendered = await ImageManipulator.manipulate(uri).renderAsync();
  return encodeStickerImage(rendered, options);
}
