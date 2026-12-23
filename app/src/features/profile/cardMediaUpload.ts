import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { compressImage, compressVideo, mediaCompressionAvailable } from '@/features/media/compress';
import { createVideoThumb } from '@/features/media/thumbs';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import type { FeedMediaInput } from '@/features/feed/types';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PICKER_IMAGE_TYPES = [...IMAGE_TYPES, 'image/heic', 'image/heif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];

const IMAGE_TUNING = { maxDimension: 1600, quality: 0.74 };
const VIDEO_TUNING = {
  maxDimension: 1280,
  targetBitrate: 1_600_000,
  maxOutputBytes: 16 * 1024 * 1024,
};

export interface CardPickedAsset {
  id: string;
  uri: string;
  kind: 'photo' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
}

export type CardUploadStage = 'compressing' | 'uploading';

export interface CardUploadProgress {
  stage: CardUploadStage;
  ratio: number;
}

function extensionOf(nameOrUri: string): string {
  const clean = nameOrUri.split('?')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function resolveContentType(
  kind: 'photo' | 'video',
  declared: string | undefined,
  name: string
): string {
  if (declared && (PICKER_IMAGE_TYPES.includes(declared) || VIDEO_TYPES.includes(declared))) {
    return declared;
  }
  const ext = extensionOf(name);
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
    avif: 'image/avif',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
    '3gp': 'video/3gpp',
  };
  return map[ext] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

function contentTypeForName(name: string): string {
  const ext = extensionOf(name);
  switch (ext) {
    case 'mov':
      return 'video/quicktime';
    case 'webm':
      return 'video/webm';
    case 'm4v':
      return 'video/x-m4v';
    case '3gp':
      return 'video/3gpp';
    default:
      return 'video/mp4';
  }
}

function webFileSize(raw: unknown): number | null {
  const file = raw as { size?: number } | undefined;
  return typeof file?.size === 'number' ? file.size : null;
}

function assetFromPicker(asset: ImagePicker.ImagePickerAsset, index: number): CardPickedAsset {
  const kind = asset.type === 'video' ? 'video' : 'photo';
  const name =
    asset.fileName ??
    `card-${Date.now()}-${index}.${kind === 'video' ? 'mp4' : 'jpg'}`;
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    uri: asset.uri,
    kind,
    width: asset.width ? Math.round(asset.width) : null,
    height: asset.height ? Math.round(asset.height) : null,
    durationMs: kind === 'video' && asset.duration != null ? Math.round(asset.duration) : null,
    sizeBytes: (() => {
      const size = asset.fileSize ?? webFileSize(asset.file);
      return size != null ? Math.round(size) : null;
    })(),
    fileName: name,
    contentType: resolveContentType(kind, asset.mimeType, name),
    rawFile: asset.file,
  };
}

export async function pickCardAssets(
  kind: 'photo' | 'video',
  maxCount: number
): Promise<CardPickedAsset[]> {
  if (maxCount <= 0) return [];
  if (Platform.OS === 'ios' && kind === 'video') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('profile.cardMediaPermission');
    }
  }
  const fastLibrary = mediaCompressionAvailable();
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: [kind === 'photo' ? 'images' : 'videos'],
    allowsMultipleSelection: kind === 'photo',
    selectionLimit: kind === 'photo' ? maxCount : 1,
    quality: fastLibrary ? 1 : 0.85,
    ...(Platform.OS === 'ios'
      ? {
          preferredAssetRepresentationMode: fastLibrary
            ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
            : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }
      : null),
  });
  if (result.canceled) return [];
  return result.assets.slice(0, maxCount).map(assetFromPicker);
}

export function validateCardAsset(asset: CardPickedAsset): TranslationKey | null {
  if (asset.kind === 'photo') {
    if (!PICKER_IMAGE_TYPES.includes(asset.contentType)) return 'profile.cardMediaUnsupported';
    return null;
  }
  if (!VIDEO_TYPES.includes(asset.contentType)) return 'profile.cardMediaUnsupported';
  if (!asset.durationMs) return 'feed.errors.videoDuration';
  return null;
}

/**
 * Kart medyasını sıkıştırıp R2'ye yükler ve feed_media_add için hazır medya
 * girdisini döner. Video küçük resmi video ile eşzamanlı yüklenir.
 */
export async function uploadCardAsset(
  asset: CardPickedAsset,
  userId: string,
  onProgress?: (progress: CardUploadProgress) => void
): Promise<FeedMediaInput> {
  const folder = `avatars/${userId}`;
  const validation = validateCardAsset(asset);
  if (validation) throw new DataError(validation);

  if (asset.kind === 'photo') {
    onProgress?.({ stage: 'compressing', ratio: 0 });
    const compressed = await compressImage(
      {
        uri: asset.uri,
        fileName: asset.fileName,
        sizeBytes: asset.sizeBytes,
        contentType: asset.contentType,
        width: asset.width,
        height: asset.height,
      },
      IMAGE_TUNING
    );
    onProgress?.({ stage: 'compressing', ratio: 1 });
    const handle = uploadFileWithProgress(
      {
        uri: compressed.uri,
        name: compressed.fileName,
        contentType: compressed.contentType ?? asset.contentType,
        sizeBytes: compressed.sizeBytes,
        rawFile: asset.rawFile,
      },
      folder,
      (ratio) => onProgress?.({ stage: 'uploading', ratio })
    );
    const uploaded = await handle.promise;
    return {
      kind: 'photo',
      url: uploaded.url,
      thumbUrl: null,
      width: asset.width,
      height: asset.height,
      durationMs: null,
      sizeBytes: uploaded.size ?? compressed.sizeBytes ?? asset.sizeBytes,
    };
  }

  let prepared = asset;
  if (Platform.OS !== 'web') {
    onProgress?.({ stage: 'compressing', ratio: 0 });
    try {
      const compressed = await compressVideo(
        {
          uri: asset.uri,
          fileName: asset.fileName,
          sizeBytes: asset.sizeBytes,
          contentType: asset.contentType,
          width: asset.width,
          height: asset.height,
          durationMs: asset.durationMs,
        },
        (ratio) => onProgress?.({ stage: 'compressing', ratio: Math.min(1, ratio) }),
        () => undefined,
        VIDEO_TUNING
      );
      prepared = {
        ...asset,
        uri: compressed.uri,
        fileName: compressed.fileName,
        sizeBytes: compressed.sizeBytes,
        contentType: contentTypeForName(compressed.fileName),
      };
    } catch (caught) {
      if ((asset.sizeBytes ?? 0) > 80 * 1024 * 1024) {
        throw caught instanceof DataError ? caught : new DataError('feed.errors.compress');
      }
    }
  }
  onProgress?.({ stage: 'compressing', ratio: 1 });

  let thumbHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
  const thumbPromise: Promise<string | null> = (async () => {
    try {
      const thumb = await createVideoThumb(prepared.uri, 300);
      const handle = uploadFileWithProgress(
        {
          uri: thumb.uri,
          name: `thumb-${prepared.fileName.replace(/\.[^.]+$/, '')}.jpg`,
          contentType: thumb.contentType,
          sizeBytes: null,
        },
        folder
      );
      thumbHandle = handle;
      return (await handle.promise).url;
    } catch {
      return null;
    }
  })();

  const handle = uploadFileWithProgress(
    {
      uri: prepared.uri,
      name: prepared.fileName,
      contentType: prepared.contentType,
      sizeBytes: prepared.sizeBytes,
      rawFile: prepared.rawFile,
    },
    folder,
    (ratio) => onProgress?.({ stage: 'uploading', ratio })
  );
  const uploaded = await handle.promise;
  const thumbUrl = await thumbPromise;
  void thumbHandle;
  return {
    kind: 'video',
    url: uploaded.url,
    thumbUrl,
    width: prepared.width,
    height: prepared.height,
    durationMs: prepared.durationMs,
    sizeBytes: uploaded.size ?? prepared.sizeBytes,
  };
}
