import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { compressVideo } from '@/features/media/compress';
import { uploadFileWithProgress } from '@/features/media/uploadFile';

/**
 * Kampanya videosunun galeriden seçilip herkese açık kovaya yüklenmesi.
 *
 * Worker video için en fazla 120 MB kabul eder ve büyük dosyaları parçalı
 * yükler. Önce cihazda makul bir çözünürlüğe sıkıştırılır (uzun kenar 1280,
 * ~2.5 Mbps); zaten küçük ve makul çözünürlükteki klipler yeniden kodlanmadan
 * yüklenir. Sıkıştırıcı bir videoyu işleyemezse dosya olduğu gibi gönderilir.
 */

export type BannerVideoFailure = 'permission' | 'type' | 'size' | 'duration' | 'upload';

export class BannerVideoError extends Error {
  readonly reason: BannerVideoFailure;
  constructor(reason: BannerVideoFailure) {
    super(reason);
    this.name = 'BannerVideoError';
    this.reason = reason;
  }
}

const FAILURES: Record<BannerVideoFailure, string> = {
  permission: 'Galeri izni verilmedi.',
  type: 'Seçilen dosya desteklenen bir video değil (MP4, MOV, WebM).',
  size: 'Video çok büyük (120 MB üstü). Daha kısa bir klip seçin.',
  duration: 'Video en fazla 1 dakika olabilir. Daha kısa bir klip seçin.',
  upload: 'Video yüklenemedi. Bağlantıyı deneyin.',
};

export function campaignVideoErrorMessage(error: unknown): string {
  if (error instanceof BannerVideoError) return FAILURES[error.reason];
  const message = error instanceof Error ? error.message : '';
  if (message.includes('tooLong') || message.includes('durationTooLong')) return FAILURES.duration;
  if (message.includes('tooLarge') || message.includes('videoTooLarge')) return FAILURES.size;
  if (message.includes('unsupportedType')) return FAILURES.type;
  return FAILURES.upload;
}

/** Worker'ın kabul ettiği video türleri ve uzantıları. */
const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/x-m4v': 'm4v',
  'video/3gpp': '3gp',
};
const EXT_TO_TYPE: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
};

/** Kaynak dosya üst sınırı: Worker'ın video sınırıyla aynı (120 MB). */
const MAX_SOURCE_BYTES = 120 * 1024 * 1024;
/** Kampanya klibi en fazla 1 dakika: kısa klip hızlı sıkışır, çabuk yüklenir ve anında oynar. */
export const MAX_BANNER_VIDEO_DURATION_MS = 60_000;

const CAMPAIGN_VIDEO_TUNING = {
  maxDimension: 1280,
  targetBitrate: 2_500_000,
  maxOutputBytes: 48 * 1024 * 1024,
  fastPathBytes: 30 * 1024 * 1024,
  fastPathMaxDimension: 1920,
} as const;

export interface BannerVideoFile {
  uri: string;
  name: string;
  contentType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
}

/** MIME ve uzantıdan desteklenen video türünü bulur; değilse null. */
function resolveVideoType(mimeType: string | null | undefined, fileName: string): string | null {
  const mime = (mimeType ?? '').toLowerCase().trim();
  if (VIDEO_TYPES[mime]) return mime;
  const ext = fileName.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_TYPE[ext] ?? null;
}

/** Galeriden tek video seçer; boyut ve tür doğrulanır. */
export async function pickCampaignBannerVideo(): Promise<BannerVideoFile | null> {
  // Android 13+ sistem seçicisi çalışma zamanı izni istemez; iOS/macOS ister.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new BannerVideoError('permission');
    }
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    quality: 1,
    allowsMultipleSelection: false,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const asset = result.canceled ? null : result.assets?.[0] ?? null;
  if (!asset) return null;
  if (asset.type && asset.type !== 'video') {
    throw new BannerVideoError('type');
  }
  const rawName = asset.fileName ?? `campaign-${Date.now()}.mp4`;
  const contentType = resolveVideoType(asset.mimeType, rawName);
  if (!contentType) {
    throw new BannerVideoError('type');
  }
  const sizeBytes =
    asset.fileSize != null && Number.isFinite(asset.fileSize) ? Math.round(asset.fileSize) : null;
  if (sizeBytes != null && sizeBytes > MAX_SOURCE_BYTES) {
    throw new BannerVideoError('size');
  }
  const durationMs =
    asset.duration != null && Number.isFinite(asset.duration) ? Math.round(asset.duration) : null;
  if (durationMs != null && durationMs > MAX_BANNER_VIDEO_DURATION_MS) {
    throw new BannerVideoError('duration');
  }
  const ext = VIDEO_TYPES[contentType];
  const name = /\.(mp4|m4v|mov|qt|webm|3gp)$/i.test(rawName) ? rawName : `${rawName}.${ext}`;
  return {
    uri: asset.uri,
    name,
    contentType,
    sizeBytes,
    width: asset.width ? Math.round(asset.width) : null,
    height: asset.height ? Math.round(asset.height) : null,
    durationMs,
  };
}

/**
 * Videoyu sıkıştırıp herkese açık kovaya yükler ve https adresini döndürür.
 * İlerleme 0–1 aralığında raporlanır: %0–35 sıkıştırma, kalanı yükleme.
 */
export async function uploadCampaignBannerVideo(
  file: BannerVideoFile,
  onProgress?: (ratio: number) => void
): Promise<string> {
  let prepared: {
    uri: string;
    name: string;
    contentType: string;
    sizeBytes: number | null;
  } = {
    uri: file.uri,
    name: file.name,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
  };
  try {
    const compressed = await compressVideo(
      {
        uri: file.uri,
        fileName: file.name,
        sizeBytes: file.sizeBytes,
        contentType: file.contentType,
        width: file.width,
        height: file.height,
        durationMs: file.durationMs,
      },
      (ratio) => onProgress?.(Math.max(0, Math.min(1, ratio)) * 0.35),
      () => undefined,
      CAMPAIGN_VIDEO_TUNING
    );
    const contentType = resolveVideoType(compressed.contentType, compressed.fileName) ?? file.contentType;
    prepared = {
      uri: compressed.uri,
      name: compressed.fileName,
      contentType,
      sizeBytes: compressed.sizeBytes ?? file.sizeBytes,
    };
  } catch {
    // Sıkıştırıcı bu videoyu işleyemiyorsa orijinal dosya yüklenir.
  }
  if (prepared.sizeBytes != null && prepared.sizeBytes > MAX_SOURCE_BYTES) {
    throw new BannerVideoError('size');
  }

  try {
    onProgress?.(0.35);
    // Klasör verilmez: Worker dosyayı kişinin kendi herkese açık klasörüne yazar.
    const handle = uploadFileWithProgress(
      {
        uri: prepared.uri,
        name: prepared.name,
        contentType: prepared.contentType,
        sizeBytes: prepared.sizeBytes,
      },
      '',
      (ratio) => onProgress?.(0.35 + Math.max(0, Math.min(1, ratio)) * 0.65)
    );
    const uploaded = await handle.promise;
    const url = uploaded.url?.trim();
    if (!url || !url.startsWith('https://')) throw new BannerVideoError('upload');
    onProgress?.(1);
    return url;
  } catch (error) {
    if (error instanceof BannerVideoError) throw error;
    const message = error instanceof Error ? error.message : '';
    if (message.includes('TooLarge') || message.includes('too_large') || message.includes('too large')) {
      throw new BannerVideoError('size');
    }
    if (message.includes('unsupportedType') || message.includes('not allowed')) {
      throw new BannerVideoError('type');
    }
    throw new BannerVideoError('upload');
  }
}
