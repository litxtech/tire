import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

const MAX_VIDEO_DIMENSION = 1280;
const TARGET_VIDEO_BITRATE = 2_000_000;
/** Uzun videolarda çıktıyı bu boyutun altında tutacak bit hızı seçilir. */
const MAX_VIDEO_OUTPUT_BYTES = 20 * 1024 * 1024;
const MIN_VIDEO_BITRATE = 600_000;
const MAX_IMAGE_DIMENSION = 2048;
const IMAGE_QUALITY = 0.8;
/**
 * Zaten küçük görselleri yeniden kodlamadan gönderir: sıkıştırma süresi
 * kazancından daha büyük olur. Yalnızca tarayıcısız (doğrudan yüklenebilen)
 * biçimlerde uygulanır.
 */
const FAST_IMAGE_SEND_BYTES = 500 * 1024;

/**
 * Zaten küçük ve makul çözünürlükteki videoları yeniden kodlamadan gönderir.
 * Yeniden kodlama (özellikle 4K/uzun kliplerde) saniyeler değil dakikalar
 * sürebiliyor; bu eşiğin altındaki dosyalar doğrudan yüklenince "anında"
 * iletilir ve kalite de korunur.
 */
const FAST_VIDEO_SEND_BYTES = 20 * 1024 * 1024;
const FAST_VIDEO_MAX_DIMENSION = 1920;

type CompressorModule = typeof import('react-native-compressor');
type FileSystemModule = typeof import('expo-file-system');

let compressorModule: CompressorModule | null | undefined;
let fileSystemModule: FileSystemModule | null | undefined;

/**
 * Kurulu build bu native modülleri içermiyorsa paketi hiç `require` etmeyiz:
 * Metro, modül başlatma hatasını try/catch'e rağmen fatal hata olarak bildiriyor.
 */
function compressorNativePresent(): boolean {
  try {
    return TurboModuleRegistry.get('Compressor') != null || NativeModules.Compressor != null;
  } catch {
    return false;
  }
}

function fileSystemNativePresent(): boolean {
  try {
    return requireOptionalNativeModule('FileSystem') != null;
  } catch {
    return false;
  }
}

/** Yeni native modüller eski dev client'ta yoksa uygulama çökmemeli. */
function compressor(): CompressorModule | null {
  if (Platform.OS === 'web') return null;
  if (compressorModule !== undefined) return compressorModule;
  if (!compressorNativePresent()) {
    compressorModule = null;
    return null;
  }
  try {
    compressorModule = require('react-native-compressor') as CompressorModule;
  } catch {
    compressorModule = null;
  }
  return compressorModule;
}

function fileSystem(): FileSystemModule | null {
  if (Platform.OS === 'web') return null;
  if (fileSystemModule !== undefined) return fileSystemModule;
  if (!fileSystemNativePresent()) {
    fileSystemModule = null;
    return null;
  }
  try {
    fileSystemModule = require('expo-file-system') as FileSystemModule;
  } catch {
    fileSystemModule = null;
  }
  return fileSystemModule;
}

export function mediaCompressionAvailable(): boolean {
  return compressor() !== null;
}

export interface CompressSource {
  uri: string;
  fileName: string;
  sizeBytes: number | null;
  /** Sıkıştırıcı dosya türünü koruyamadığında kullanılacak MIME. */
  contentType?: string | null;
  /** Kaynak çözünürlük (varsa); gereksiz yeniden kodlamayı önlemek için. */
  width?: number | null;
  height?: number | null;
  /** Kaynak süresi; uzun videolarda bit hızını bütçeye göre ayarlamak için. */
  durationMs?: number | null;
}

export interface CompressResult {
  uri: string;
  fileName: string;
  sizeBytes: number | null;
  contentType?: string;
  /** Üretilen dosyanın gerçek piksel ölçüleri (biliniyorsa). */
  width?: number | null;
  height?: number | null;
}

/**
 * Hedefe göre hız/kalite dengesi. Varsayılanlar besleme (feed) yüklemesinin
 * 720p sözünü korur; sohbet daha hızlı gönderim için daraltılmış değerler geçer.
 */
export interface ImageCompressTuning {
  /** En uzun kenar (px). */
  maxDimension?: number;
  /** JPEG kalitesi (0–1). */
  quality?: number;
}

export interface VideoCompressTuning {
  /** En uzun kenar (px). */
  maxDimension?: number;
  /** Kısa kliplerde üst bit hızı. */
  targetBitrate?: number;
  /** Uzun kliplerde çıktıyı sınırlayan toplam boyut. */
  maxOutputBytes?: number;
  /** Bu boyutun altındaki videolar yeniden kodlanmadan gönderilir. */
  fastPathBytes?: number;
  /** Hızlı yolda kabul edilen en uzun kenar. */
  fastPathMaxDimension?: number;
  /** Hızlı yolda ölçülerin çift (2'ye bölünür) olmasını zorunlu kılar. */
  requireEvenDimensions?: boolean;
}

function fileSize(uri: string, fallback: number | null): number | null {
  const fs = fileSystem();
  if (!fs) return fallback;
  try {
    return new fs.File(uri).size ?? fallback;
  } catch {
    return fallback;
  }
}

/** Üretilen/indirilen dosyanın bayt cinsinden boyutu; okunamazsa yedek değer. */
export function mediaFileSize(uri: string, fallback: number | null = null): number | null {
  return fileSize(uri, fallback);
}

function extensionOf(value: string): string {
  const match = /\.([a-z0-9]+)(?:$|\?)/i.exec(value);
  return match?.[1]?.toLowerCase() ?? '';
}

function outputName(original: string, output: string, allowed: string[], fallback: string): string {
  const ext = extensionOf(output);
  const base = original.replace(/\.[^.]+$/, '');
  return `${base}.${ext && allowed.includes(ext) ? ext : fallback}`;
}

/** Sıkıştırıcının ürettiği dosya adına göre Worker'ın kabul ettiği MIME. */
function contentTypeForName(value: string): string | null {
  switch (extensionOf(value)) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'mp4':
      return 'video/mp4';
    case 'mov':
    case 'qt':
      return 'video/quicktime';
    case 'webm':
      return 'video/webm';
    case 'm4v':
      return 'video/x-m4v';
    case '3gp':
      return 'video/3gpp';
    default:
      return null;
  }
}

/** Uzantısı bilinen bir dosya doğrudan yüklenebilir görsel biçiminde mi? */
function isDirectImagePath(value: string): boolean {
  const ext = extensionOf(value);
  return ext === '' || ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp';
}

/**
 * Kaynak video zaten hızlıca yüklenebilecek boyut/çözünürlükte mi?
 * Boyut eksikse diskten okunur; hiç okunamıyorsa güvenli tarafta kalıp sıkıştırırız.
 *
 * iPhone kütüphanesi/kamerası .MOV (QuickTime) döndürür ve bu dosyalar HEVC Main 10
 * (10-bit) olabilir; expo-video bu codec'i oynatamıyor. Bu yüzden .mov/.qt dosyaları
 * boyutları küçük olsa da her zaman H.264 MP4'e dönüştürülür.
 */
function canSendVideoAsIs(source: CompressSource, tuning?: VideoCompressTuning): boolean {
  const isQuickTime =
    source.contentType === 'video/quicktime' ||
    extensionOf(source.fileName) === 'mov' ||
    extensionOf(source.fileName) === 'qt' ||
    extensionOf(source.uri) === 'mov' ||
    extensionOf(source.uri) === 'qt';
  if (isQuickTime) return false;
  if (tuning?.requireEvenDimensions) {
    // Ölçü bilinmiyorsa ya da tek sayıysa yeniden kodlanır; kodlayıcı çift
    // ölçülü çıktı üretir ve hikâye her cihazda aynı temiz boyutta durur.
    const width = source.width ?? 0;
    const height = source.height ?? 0;
    if (width <= 0 || height <= 0 || width % 2 !== 0 || height % 2 !== 0) return false;
  }
  const limit = tuning?.fastPathBytes ?? FAST_VIDEO_SEND_BYTES;
  const maxDimension = tuning?.fastPathMaxDimension ?? FAST_VIDEO_MAX_DIMENSION;
  const size = source.sizeBytes ?? fileSize(source.uri, null);
  if (size == null || size > limit) return false;
  const longestSide = Math.max(source.width ?? 0, source.height ?? 0);
  // Çözünürlük bilinmiyorsa yalnızca boyuta göre karar ver.
  return longestSide === 0 || longestSide <= maxDimension;
}

/** Kodlayıcının kullandığı çift ölçü kuralı (VideoCompressionProfile ile aynı). */
function evenDimension(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

/** Yeniden kodlanan videonun beklenen ölçüsü: uzun kenar maxSize'a sığar. */
function scaledVideoDimensions(
  source: CompressSource,
  maxSize: number
): { width: number | null; height: number | null } {
  const width = source.width ?? 0;
  const height = source.height ?? 0;
  if (width <= 0 || height <= 0) return { width: null, height: null };
  const safeWidth = evenDimension(width);
  const safeHeight = evenDimension(height);
  const longest = Math.max(safeWidth, safeHeight);
  if (longest <= maxSize) return { width: safeWidth, height: safeHeight };
  const scale = maxSize / longest;
  return { width: evenDimension(safeWidth * scale), height: evenDimension(safeHeight * scale) };
}

/**
 * Çıktıyı makul boyutta tutan bit hızı: kısa kliplerde üst sınır (varsayılan
 * 2 Mbps), uzun kliplerde toplam bütçeye sığacak şekilde düşer. Böylece uzun
 * videolar da dakikalarca yükleme beklemeden iletilir.
 */
function videoBitrate(source: CompressSource, tuning?: VideoCompressTuning): number {
  const target = tuning?.targetBitrate ?? TARGET_VIDEO_BITRATE;
  const budgetBytes = tuning?.maxOutputBytes ?? MAX_VIDEO_OUTPUT_BYTES;
  const seconds = (source.durationMs ?? 0) / 1000;
  if (!(seconds > 0)) return target;
  const budget = Math.floor((budgetBytes * 8) / seconds);
  return Math.max(MIN_VIDEO_BITRATE, Math.min(target, budget));
}

/**
 * Videoyu cihazda hedef çözünürlüğe (varsayılan 720p) indirir. Bit hızı kısa
 * kliplerde üst sınırla, uzun videolarda toplam bütçeye sığacak şekilde
 * seçilir ki yükleme dakikalarca sürmesin.
 *
 * Hızlı yol: dosya zaten küçükse (varsayılan ≤ 20 MB) ve çözünürlüğü makulse
 * yeniden kodlama atlanır; dosya olduğu gibi yüklenir. Böylece sıkıştırma
 * beklemesi olmadan saniyeler içinde gönderilir. Web'de veya modül olmayan eski
 * derlemelerde de dosya olduğu gibi yüklenir.
 */
export async function compressVideo(
  source: CompressSource,
  onProgress: (ratio: number) => void,
  onCancelReady: (cancel: () => void) => void,
  tuning?: VideoCompressTuning
): Promise<CompressResult> {
  const mod = compressor();
  if (!mod || canSendVideoAsIs(source, tuning)) {
    return {
      uri: source.uri,
      fileName: source.fileName,
      sizeBytes: source.sizeBytes,
      width: source.width ?? null,
      height: source.height ?? null,
    };
  }

  let cancellationId: string | null = null;
  onCancelReady(() => {
    if (cancellationId) mod.Video.cancelCompression(cancellationId);
  });

  // Uzun sıkıştırmalar ekran kapanınca kesilmesin (yalnızca Android'de desteklenir).
  let backgroundTask = false;
  if (Platform.OS === 'android') {
    try {
      await mod.Video.activateBackgroundTask(() => undefined);
      backgroundTask = true;
    } catch {
      backgroundTask = false;
    }
  }

  try {
    const output = await mod.Video.compress(
      source.uri,
      {
        compressionMethod: 'manual',
        maxSize: tuning?.maxDimension ?? MAX_VIDEO_DIMENSION,
        bitrate: videoBitrate(source, tuning),
        minimumFileSizeForCompress: 6,
        progressDivider: 2,
        getCancellationId: (id) => {
          cancellationId = id;
        },
      },
      (progress) => onProgress(Math.min(1, Math.max(0, progress)))
    );

    const fileName = outputName(
      source.fileName,
      output,
      ['mp4', 'mov', 'm4v', 'webm', '3gp'],
      'mp4'
    );
    // Gerçek çıktı ölçüsü önce dosyadan okunur; oynatıcı katmanı (medya kutusu
    // ve katman konumları) yüklenen dosyanın ölçüsünü bilmelidir.
    const scaled = scaledVideoDimensions(source, tuning?.maxDimension ?? MAX_VIDEO_DIMENSION);
    let width = scaled.width;
    let height = scaled.height;
    try {
      if (typeof mod.getVideoMetaData === 'function') {
        const meta = await mod.getVideoMetaData(output);
        if (meta && meta.width > 0 && meta.height > 0) {
          width = meta.width;
          height = meta.height;
        }
      }
    } catch {
      // metadata okunamazsa hesaplanan ölçü kullanılır
    }
    return {
      uri: output,
      fileName,
      sizeBytes: fileSize(output, source.sizeBytes),
      contentType: contentTypeForName(output) ?? source.contentType ?? undefined,
      width,
      height,
    };
  } finally {
    if (backgroundTask) {
      mod.Video.deactivateBackgroundTask().catch(() => undefined);
    }
  }
}

/**
 * Kaynak görsel zaten küçük ve doğrudan yüklenebilir biçimdeyse yeniden
 * kodlama atlanır; yükleme saniyeler içinde başlar. Tür bilgisi kadar gerçek
 * dosya uzantısına da bakılır: picker orijinali hızlıca döndürdüğünde HEIC
 * bytes'ları .jpg sanıp yeniden kodlamadan göndermeyi önler.
 */
function canSendImageAsIs(source: CompressSource, maxDimension: number): boolean {
  const type = (source.contentType ?? '').toLowerCase();
  if (type !== 'image/jpeg' && type !== 'image/jpg' && type !== 'image/png' && type !== 'image/webp') {
    return false;
  }
  if (!isDirectImagePath(source.uri) || !isDirectImagePath(source.fileName)) return false;
  const size = source.sizeBytes ?? fileSize(source.uri, null);
  if (size == null || size > FAST_IMAGE_SEND_BYTES) return false;
  const longestSide = Math.max(source.width ?? 0, source.height ?? 0);
  return longestSide === 0 || longestSide <= maxDimension;
}

/**
 * Fotoğrafı JPEG'e çevirip en uzun kenarı sınırlar. Varsayılan 2048 px/0.8
 * kalite besleme yüklemesinin standardıdır; sohbet daha küçük ve hızlı
 * gönderim için kendi değerlerini geçer. Sıkıştırma başarısız olursa orijinal
 * dosya gönderilir; kullanıcı hiçbir zaman veri kaybetmez.
 */
export async function compressImage(
  source: CompressSource,
  tuning?: ImageCompressTuning
): Promise<CompressResult> {
  const mod = compressor();
  const maxDimension = tuning?.maxDimension ?? MAX_IMAGE_DIMENSION;
  if (!mod || canSendImageAsIs(source, maxDimension)) {
    return { uri: source.uri, fileName: source.fileName, sizeBytes: source.sizeBytes };
  }

  try {
    const output = await mod.Image.compress(source.uri, {
      compressionMethod: 'manual',
      maxWidth: maxDimension,
      maxHeight: maxDimension,
      quality: tuning?.quality ?? IMAGE_QUALITY,
      output: 'jpg',
      returnableOutputType: 'uri',
    });
    const fileName = outputName(source.fileName, output, ['jpg', 'jpeg'], 'jpg');
    return {
      uri: output,
      fileName,
      sizeBytes: fileSize(output, source.sizeBytes),
      contentType: contentTypeForName(output) ?? 'image/jpeg',
    };
  } catch {
    return { uri: source.uri, fileName: source.fileName, sizeBytes: source.sizeBytes };
  }
}
