import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { env } from '@/config/env';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { uploadFileWithProgress } from '@/features/media/uploadFile';

/** Önizleme bilinçli olarak küçük tutulur; büyütüldüğünde ayrıntı seçilemez. */
const PREVIEW_MAX_WIDTH = 256;
const PREVIEW_MAX_HEIGHT = 340;
const ORIGINAL_MAX_DIMENSION = 2048;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export type PrivatePhotoSource = 'camera' | 'library';

export interface PickedPrivatePhoto {
  uri: string;
  width: number;
  height: number;
}

export interface UploadedPrivatePhoto {
  previewUrl: string;
  originalKey: string;
}

export interface PrivatePhotoUploadHandle {
  promise: Promise<UploadedPrivatePhoto>;
  abort: () => void;
}



/** Galeriden veya kameradan tek bir fotoğraf seçer. Orijinal görsel döner. */
export async function pickPrivatePhoto(
  source: PrivatePhotoSource
): Promise<PickedPrivatePhoto | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('feed.errors.permission');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      exif: false,
    });
    const asset = result.canceled ? null : result.assets?.[0] ?? null;
    if (!asset) return null;
    return { uri: asset.uri, width: asset.width ?? 0, height: asset.height ?? 0 };
  }

  // Android 13+ sistem fotoğraf seçicisi çalışma zamanı izni gerektirmez.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('feed.errors.permission');
    }
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
    allowsMultipleSelection: false,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const asset = result.canceled ? null : result.assets?.[0] ?? null;
  if (!asset) return null;
  if (asset.mimeType && !ALLOWED_MIME.test(asset.mimeType) && !asset.mimeType.startsWith('image/')) {
    throw new DataError('feed.errors.unsupportedType');
  }
  return { uri: asset.uri, width: asset.width ?? 0, height: asset.height ?? 0 };
}

/** Orijinali 2048 px JPEG'e indirger; HEIC gibi biçimler de yüklenebilir olur. */
async function prepareOriginal(picked: PickedPrivatePhoto): Promise<{
  uri: string;
  name: string;
  contentType: string;
}> {
  const context = ImageManipulator.manipulate(picked.uri, {
    maxWidth: ORIGINAL_MAX_DIMENSION,
    maxHeight: ORIGINAL_MAX_DIMENSION,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.88, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: `private-${Date.now()}.jpg`, contentType: 'image/jpeg' };
}

/** Sunucuya giden, ayrıntı içermeyen düşük çözünürlüklü bulanık önizleme. */
async function preparePreview(picked: PickedPrivatePhoto): Promise<{
  uri: string;
  name: string;
  contentType: string;
}> {
  const context = ImageManipulator.manipulate(picked.uri, {
    maxWidth: PREVIEW_MAX_WIDTH,
    maxHeight: PREVIEW_MAX_HEIGHT,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.5, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: `private-preview-${Date.now()}.jpg`, contentType: 'image/jpeg' };
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new DataError('errors.sessionRequired');
  return token;
}

/**
 * Önizlemeyi satıcının herkese açık avatar klasörüne, orijinali ise özel
 * `private/<uid>/` klasörüne (özel arşiv kovası) yükler. Orijinalin genel
 * adresi hiçbir zaman oluşturulmaz; sunucu yalnızca anahtar döndürür.
 */
export function uploadPrivatePhoto(
  userId: string,
  picked: PickedPrivatePhoto,
  onProgress?: (ratio: number) => void
): PrivatePhotoUploadHandle {
  let previewHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
  let originalHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
  let aborted = false;

  const promise = (async () => {
    const [original, preview] = await Promise.all([
      prepareOriginal(picked).catch(() => {
        throw new DataError('feed.errors.unsupportedType');
      }),
      preparePreview(picked).catch(() => null),
    ]);
    if (aborted) throw new DataError('feed.errors.cancelled');
    if (!preview) throw new DataError('privatePhotos.errors.invalidMedia');

    // Önizleme küçüktür; orijinal yüklenirken eşzamanlı gönderilir.
    previewHandle = uploadFileWithProgress(
      {
        uri: preview.uri,
        name: preview.name,
        contentType: preview.contentType,
        sizeBytes: null,
      },
      `avatars/${userId}`
    );
    originalHandle = uploadFileWithProgress(
      {
        uri: original.uri,
        name: original.name,
        contentType: original.contentType,
        sizeBytes: null,
      },
      'private',
      (ratio) => onProgress?.(Math.min(0.99, ratio * 0.98))
    );

    try {
      const [previewResult, originalResult] = await Promise.all([
        previewHandle.promise,
        originalHandle.promise,
      ]);
      if (aborted) throw new DataError('feed.errors.cancelled');
      if (!previewResult.url || !originalResult.key) {
        throw new DataError('privatePhotos.errors.upload');
      }
      onProgress?.(1);
      return { previewUrl: previewResult.url, originalKey: originalResult.key };
    } catch (error) {
      previewHandle?.abort();
      originalHandle?.abort();
      throw error;
    }
  })();

  return {
    promise,
    abort: () => {
      if (aborted) return;
      aborted = true;
      previewHandle?.abort();
      originalHandle?.abort();
    },
  };
}

/** Yetkili orijinal içerik adresi (Worker Bearer jetonu ile doğrular). */
export function privatePhotoMediaUrl(photoId: string, download = false): string {
  const base = `${env.mediaApiUrl}/private-photo/${encodeURIComponent(photoId)}`;
  return download ? `${base}?download=1` : base;
}

/** Koleksiyon pencerelerinde orijinali yetkili göstermek için Bearer başlıkları. */
export async function getPrivatePhotoMediaHeaders(): Promise<Record<string, string>> {
  const token = await accessToken();
  return { Authorization: `Bearer ${token}` };
}

/** Orijinali kimlik doğrulamalı olarak yerel önbelleğe/dosyaya indirir. */
export async function downloadPrivatePhotoFile(
  photoId: string,
  targetFileUri: string
): Promise<string> {
  const token = await accessToken();
  if (Platform.OS === 'web') {
    const res = await fetch(privatePhotoMediaUrl(photoId), {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new DataError('privatePhotos.errors.download');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = targetFileUri.split('/').pop() || `sigo-private-${photoId}.jpg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
    return 'web';
  }
  const FileSystem = await import('expo-file-system/legacy');
  const downloaded = await FileSystem.downloadAsync(
    privatePhotoMediaUrl(photoId),
    targetFileUri,
    { headers: { authorization: `Bearer ${token}` } }
  );
  if (downloaded.status < 200 || downloaded.status >= 300) {
    throw new DataError('privatePhotos.errors.download');
  }
  return downloaded.uri;
}

/**
 * Cihazda kalmış özel fotoğraf kopyasını siler. İlan yönetici tarafından
 * kaldırıldığında veya görüntüleme ekranından çıkıldığında çağrılır; böylece
 * silinen içerik alıcının cihaz önbelleğinde kalmaz.
 */
export async function clearPrivatePhotoCache(photoId: string): Promise<void> {
  if (Platform.OS === 'web' || !photoId) return;
  try {
    const FileSystem = await import('expo-file-system/legacy');
    const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
    if (!directory) return;
    await FileSystem.deleteAsync(`${directory}sigo-private-${photoId}.jpg`, {
      idempotent: true,
    });
  } catch {
    // Önbellek temizliği başarısız olsa bile erişim sunucuda zaten kapalıdır.
  }
}

/**
 * Web'de blob URL, native'de önbellek dosyası üretir. Orijinal görselin
 * uygulama içinde görüntülenebilmesi için kullanılır.
 */
export async function loadPrivatePhotoLocalUri(photoId: string): Promise<string> {
  if (Platform.OS === 'web') {
    const token = await accessToken();
    const res = await fetch(privatePhotoMediaUrl(photoId), {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new DataError('privatePhotos.errors.notAvailable');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
  const FileSystem = await import('expo-file-system/legacy');
  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  if (!directory) throw new DataError('privatePhotos.errors.download');
  await clearPrivatePhotoCache(photoId);
  return await downloadPrivatePhotoFile(photoId, `${directory}sigo-private-${photoId}.jpg`);
}
