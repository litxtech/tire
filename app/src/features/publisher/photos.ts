import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { DataError } from '@/services/dataErrors';
import { readLocalFileBytes } from '@/services/localFileBytes';
import { uploadStorageBytes } from '@/services/storageUpload';
import { supabase } from '@/services/supabase';
import { publisherRpcError } from './api';

/**
 * Yayıncılık başvuru fotoğrafları. Depolama politikası yolu
 * `<uid>/publishers/<dosya>` biçimine kilitler; sunucu kaydı
 * publisher_register_photo RPC'si ile açılır.
 */
export const PUBLISHER_PHOTO_BUCKET = 'publisher-photos';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export interface PublisherPickedFile {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  bytes: Uint8Array;
}

/** Fotoğraf 1600 px'e indirilip JPEG'e çevrilir; kovanın 10 MB sınırı korunur. */
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<PublisherPickedFile> {
  let uri = asset.uri;
  let mimeType = (asset.mimeType ?? '').toLowerCase();

  if (asset.width > 0 && asset.height > 0) {
    try {
      const target = Math.min(MAX_DIMENSION, Math.max(asset.width, asset.height));
      const size =
        asset.width >= asset.height ? { width: target, height: null } : { width: null, height: target };
      const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: MAX_DIMENSION,
        maxHeight: MAX_DIMENSION,
      });
      context.resize(size);
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
      uri = saved.uri;
      mimeType = 'image/jpeg';
    } catch {
      // Küçültme başarısız olursa orijinal dosya denenecek.
    }
  }

  if (!ALLOWED_MIME.test(mimeType)) throw new DataError('publisher.error.photoType');
  const bytes = await readLocalFileBytes(uri).catch(() => {
    throw new DataError('publisher.error.photoUpload');
  });
  if (bytes.byteLength === 0) throw new DataError('publisher.error.photoUpload');
  if (bytes.byteLength > MAX_BYTES) throw new DataError('publisher.error.photoSize');

  return {
    uri,
    mimeType: (mimeType === 'image/png'
      ? 'image/png'
      : mimeType === 'image/webp'
        ? 'image/webp'
        : 'image/jpeg') as PublisherPickedFile['mimeType'],
    bytes,
  };
}

export type PublisherPhotoSource = 'camera' | 'library';

export async function pickPublisherPhoto(
  source: PublisherPhotoSource = 'library'
): Promise<PublisherPickedFile | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('earnings.kyc.cameraPermission');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.front,
      quality: 1,
      exif: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    return prepare(result.assets[0]);
  }

  // Android 13+ sistem seçicisi çalışma zamanı izni gerektirmez.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('earnings.kyc.libraryPermission');
    }
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled || !result.assets[0]) return null;
  return prepare(result.assets[0]);
}

/**
 * Nesneyi özel kovaya yükler ve sunucuya kaydeder. Kayıt reddedilirse yetim
 * nesne bırakmamak için yükleme geri alınır.
 */
export async function uploadPublisherPhoto(file: PublisherPickedFile): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new DataError('errors.sessionRequired');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new DataError('errors.sessionRequired');

  const ext =
    file.mimeType === 'image/png' ? 'png' : file.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const random = Crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const path = `${user.id}/publishers/self-${Date.now()}-${random}.${ext}`;

  try {
    await uploadStorageBytes(PUBLISHER_PHOTO_BUCKET, path, file.bytes, file.mimeType, token);
  } catch (uploadError) {
    throw new DataError(
      'publisher.error.photoUpload',
      uploadError instanceof Error ? uploadError.message : undefined,
      uploadError
    );
  }

  const { error } = await supabase.rpc('publisher_register_photo', {
    p_storage_path: path,
    p_mime_type: file.mimeType,
    p_size_bytes: file.bytes.byteLength,
  });
  if (error) {
    await supabase.storage
      .from(PUBLISHER_PHOTO_BUCKET)
      .remove([path])
      .catch(() => undefined);
    throw publisherRpcError(error, 'publisher.error.photoRegister');
  }

  return path;
}

/** Kovada tutulan nesneyi düşürür (kayıt silinse bile yetim kalmasın). */
export async function removePublisherPhotoObject(path: string | null): Promise<void> {
  if (!path) return;
  await supabase.storage.from(PUBLISHER_PHOTO_BUCKET).remove([path]).catch(() => undefined);
}

const urlCache = new Map<string, { url: string; expiresAt: number }>();
const URL_TTL_MS = 8 * 60 * 1000;

/** Özel kova görüntüsü için kısa ömürlü imzalı bağlantı (bellekte tutulur). */
export async function publisherPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const cached = urlCache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const { data } = await supabase.storage.from(PUBLISHER_PHOTO_BUCKET).createSignedUrl(path, 600);
  if (!data?.signedUrl) return null;
  urlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + URL_TTL_MS });
  return data.signedUrl;
}
