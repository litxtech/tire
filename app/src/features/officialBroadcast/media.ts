import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import {
  compressImage,
  compressVideo,
  mediaCompressionAvailable,
  type CompressResult,
} from '@/features/media/compress';
import { uploadFileWithProgress, type UploadHandle } from '@/features/media/uploadFile';
import { resolveMediaContentType } from '@/features/messages/useChatMediaComposer';
import { MAX_CHAT_MEDIA } from '@/features/messages/useChatMediaSend';

/**
 * Resmî toplu mesaj ekleri: seçim, sıkıştırma ve yükleme.
 *
 * Sohbet medya hattıyla aynı ayarlar kullanılır (görsel 1440 px/0.70 JPEG,
 * video 1152 px/1.5 Mbps, en fazla 16 MB) ve dosyalar aynı `chat` klasörüne
 * yüklenir; böylece alıcı mesajı sohbette birebir normal resim/video gibi görür.
 */

export type BroadcastMediaKind = 'image' | 'video';
export const MAX_BROADCAST_MEDIA = MAX_CHAT_MEDIA;

export interface BroadcastMediaAsset {
  kind: BroadcastMediaKind;
  uri: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  width?: number;
  height?: number;
  durationMs?: number;
}

/** Sunucuya giden (snake_case) ek yükü; admin_official_broadcast_create_media doğrular. */
export interface BroadcastAttachment {
  kind: BroadcastMediaKind;
  url: string;
  storage_key: string;
  file_name: string;
  content_type: string;
  size_bytes?: number;
  duration_ms?: number;
  width?: number;
  height?: number;
}

const BROADCAST_IMAGE = { maxDimension: 1440, quality: 0.7 } as const;
const BROADCAST_VIDEO = {
  maxDimension: 1152,
  targetBitrate: 1_500_000,
  maxOutputBytes: 16 * 1024 * 1024,
} as const;

export type BroadcastPickResult =
  | { status: 'canceled' }
  | { status: 'denied' }
  | { status: 'picked'; assets: BroadcastMediaAsset[] };

/** Picker öğelerini yükleme girdisine çevirir; canlı fotoğraf görsel sayılır. */
export function broadcastAssetsFromPicker(
  picked: ImagePicker.ImagePickerAsset[]
): BroadcastMediaAsset[] {
  return picked.flatMap((asset) => {
    const kind: BroadcastMediaKind | null =
      asset.type === 'video'
        ? 'video'
        : asset.type === 'image' || asset.type === 'livePhoto'
          ? 'image'
          : null;
    if (!kind) return [];
    const rawName = asset.fileName ?? `broadcast-${Date.now()}.${kind === 'video' ? 'mp4' : 'jpg'}`;
    const contentType = resolveMediaContentType(kind, asset.mimeType, rawName);
    const fileName =
      contentType === 'image/jpeg' && /\.(heic|heif)$/i.test(rawName)
        ? rawName.replace(/\.(heic|heif)$/i, '.jpg')
        : rawName;
    return [
      {
        kind,
        uri: asset.uri,
        fileName,
        contentType,
        sizeBytes:
          asset.fileSize != null && Number.isFinite(asset.fileSize)
            ? Math.round(asset.fileSize)
            : null,
        durationMs:
          kind === 'video' && asset.duration != null && Number.isFinite(asset.duration)
            ? Math.round(asset.duration)
            : undefined,
        width: asset.width ? Math.round(asset.width) : undefined,
        height: asset.height ? Math.round(asset.height) : undefined,
      },
    ];
  });
}

/** Galeriden çoklu resim/video seçimi (karışık). */
export async function pickBroadcastMedia(selectionLimit: number): Promise<BroadcastPickResult> {
  // Android 13+ sistem fotoğraf seçicisi izin istemez; iOS'ta sınırlı erişim de kabul.
  if (Platform.OS === 'ios') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      return { status: 'denied' };
    }
  }

  const fastLibrary = mediaCompressionAvailable();
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: Math.max(1, selectionLimit),
    quality: fastLibrary ? 1 : 0.8,
    ...(Platform.OS === 'ios'
      ? {
          preferredAssetRepresentationMode: fastLibrary
            ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
            : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }
      : {}),
  });
  if (result.canceled) return { status: 'canceled' };
  return { status: 'picked', assets: broadcastAssetsFromPicker(result.assets) };
}

export interface BroadcastUploadControl {
  /** Sıkıştırma ve yükleme ilerlemesi (0–1). */
  onProgress: (ratio: number) => void;
  /** Sıkıştırma iptal edicisi hazır olunca çağrılır. */
  onCancelReady: (cancel: () => void) => void;
  /** Yükleme isteği başlayınca iptal edilebilir tutamak verilir. */
  onUploadReady: (handle: UploadHandle) => void;
  /** Öğe kaldırıldıysa/ekran kapandıysa true döner; işlem kesilir. */
  isCancelled: () => boolean;
}

/** Tek eki sıkıştırıp `chat` klasörüne yükler ve gönderime hazır eki döndürür. */
export async function uploadBroadcastAsset(
  asset: BroadcastMediaAsset,
  control: BroadcastUploadControl
): Promise<BroadcastAttachment> {
  const source = {
    uri: asset.uri,
    fileName: asset.fileName,
    sizeBytes: asset.sizeBytes,
    contentType: asset.contentType,
    width: asset.width,
    height: asset.height,
    durationMs: asset.durationMs,
  };

  let compressed: CompressResult;
  if (asset.kind === 'video') {
    try {
      compressed = await compressVideo(source, control.onProgress, control.onCancelReady, BROADCAST_VIDEO);
    } catch (error) {
      if (control.isCancelled()) throw error;
      // Sıkıştırıcı bu videoyu işleyemiyorsa orijinal dosya yüklenir.
      compressed = {
        uri: asset.uri,
        fileName: asset.fileName,
        sizeBytes: asset.sizeBytes,
        contentType: asset.contentType,
      };
    }
  } else {
    compressed = await compressImage(source, BROADCAST_IMAGE);
  }
  if (control.isCancelled()) throw new Error('broadcast_upload_cancelled');

  control.onProgress(0);
  const handle = uploadFileWithProgress(
    {
      uri: compressed.uri,
      name: compressed.fileName,
      contentType: compressed.contentType ?? asset.contentType,
      sizeBytes: compressed.sizeBytes,
    },
    'chat',
    control.onProgress
  );
  control.onUploadReady(handle);
  const uploaded = await handle.promise;

  const sizeBytes = uploaded.size ?? compressed.sizeBytes ?? asset.sizeBytes ?? null;
  const width = Math.round(compressed.width ?? asset.width ?? 0);
  const height = Math.round(compressed.height ?? asset.height ?? 0);

  const attachment: BroadcastAttachment = {
    kind: asset.kind,
    url: uploaded.url,
    storage_key: uploaded.key,
    file_name: compressed.fileName,
    content_type: uploaded.contentType || compressed.contentType || asset.contentType,
  };
  if (sizeBytes != null && Number.isFinite(sizeBytes)) {
    attachment.size_bytes = Math.round(sizeBytes);
  }
  if (asset.kind === 'video' && asset.durationMs != null && Number.isFinite(asset.durationMs)) {
    attachment.duration_ms = Math.round(asset.durationMs);
  }
  if (width > 0) attachment.width = width;
  if (height > 0) attachment.height = height;
  return attachment;
}
