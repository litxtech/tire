import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { DataError } from '@/services/dataErrors';
import { readLocalFileBytes } from '@/services/localFileBytes';
import { uploadStorageBytes } from '@/services/storageUpload';
import { supabase } from '@/services/supabase';
import type { KycDocumentKind } from './types';

/** Supabase kovası ve kyc_documents tablosu 10 MB sınırı uygular. */
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;
const BUCKET = 'kyc-documents';

export interface KycFile {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

/**
 * Belgeyi yüklemeden önce en uzun kenarı 1600 px'e indirip JPEG'e çevirir.
 * Kimlik metni okunur kalırken dosya boyutu kova sınırının altında tutulur.
 */
async function prepare(
  asset: ImagePicker.ImagePickerAsset
): Promise<KycFile> {
  if (asset.width > 0 && asset.height > 0) {
    try {
      const target = Math.min(MAX_DIMENSION, Math.max(asset.width, asset.height));
      const size =
        asset.width >= asset.height
          ? { width: target, height: null }
          : { width: null, height: target };
      const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: MAX_DIMENSION,
        maxHeight: MAX_DIMENSION,
      });
      context.resize(size);
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      return { uri: saved.uri, mimeType: 'image/jpeg' };
    } catch {
      // Aşağıdaki uyumlu dosya yoluna düşülür.
    }
  }

  const mime = (asset.mimeType ?? '').toLowerCase();
  if (ALLOWED_MIME.test(mime)) {
    return {
      uri: asset.uri,
      mimeType: (mime === 'image/png'
        ? 'image/png'
        : mime === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg') as KycFile['mimeType'],
    };
  }
  // Bazı seçiciler/dosyalar mimeType alanını boş bırakır; uzantıdan çıkar.
  // Seçici yalnız görsel döndürdüğü için tanınmayan uzantı JPEG kabul edilir
  // (yükleme sunucuda mime kontrolüne yine takılabilir, hata görünür olur).
  const ext = asset.uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'png') return { uri: asset.uri, mimeType: 'image/png' };
  if (ext === 'webp') return { uri: asset.uri, mimeType: 'image/webp' };
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'heic' || ext === 'heif' || mime === '') {
    return { uri: asset.uri, mimeType: 'image/jpeg' };
  }
  throw new DataError('earnings.kyc.unsupportedType');
}

/** Kimlik belgeleri galeriden veya kameradan, selfie ön kameradan alınır. */
export type KycImageSource = 'camera' | 'library';

export async function pickKycImage(
  kind: KycDocumentKind,
  source: KycImageSource = kind === 'selfie' ? 'camera' : 'library'
): Promise<KycFile | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('earnings.kyc.cameraPermission');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType:
        kind === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
      quality: 1,
      exif: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    return prepare(result.assets[0]);
  }

  // Android 13+ sistem fotoğraf seçicisi çalışma zamanı izni gerektirmez.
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
 * Dosyayı özel `kyc-documents` kovasına `<uid>/<kind>-<zaman>.<uzantı>`
 * yoluna yükler, ardından sunucuya kaydı oluşturtur. Kayıt başarısızsa
 * yetim nesne bırakmamak için yükleme geri alınmaya çalışılır.
 */
export async function uploadKycDocument(kind: KycDocumentKind, file: KycFile): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  const token = session?.access_token;
  if (!user || !token) throw new DataError('errors.sessionRequired');

  const bytes = await readLocalFileBytes(file.uri).catch(() => {
    throw new DataError('earnings.kyc.uploadFailed');
  });
  if (bytes.byteLength === 0) throw new DataError('earnings.kyc.uploadFailed');
  if (bytes.byteLength > MAX_BYTES) throw new DataError('earnings.kyc.fileTooLarge');

  const ext = file.mimeType === 'image/png' ? 'png' : file.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${user.id}/${kind}-${Date.now()}.${ext}`;

  try {
    await uploadStorageBytes(BUCKET, path, bytes, file.mimeType, token);
  } catch (caught) {
    throw new DataError(
      'earnings.kyc.uploadFailed',
      caught instanceof Error ? caught.message : undefined,
      caught
    );
  }

  const { error: registerError } = await supabase.rpc('register_kyc_document', {
    p_kind: kind,
    p_storage_path: path,
    p_mime_type: file.mimeType,
    p_size_bytes: bytes.byteLength,
  });
  if (registerError) {
    // Yetim nesne bırakmamak için yüklemeyi geri almaya çalış (en iyi çaba).
    await supabase.storage
      .from(BUCKET)
      .remove([path])
      .catch(() => undefined);
    throw new DataError('earnings.kyc.uploadFailed', registerError.code, registerError);
  }
}

/**
 * Yüklenmiş belgenin kısa ömürlü imzalı önizleme bağlantısını üretir.
 * Kova özel; okuma politikası sahibin kendi klasörüne izin verir.
 */
export async function createKycPreviewUrl(
  storagePath: string,
  expiresIn = 600
): Promise<string | null> {
  if (!storagePath) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, expiresIn);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
