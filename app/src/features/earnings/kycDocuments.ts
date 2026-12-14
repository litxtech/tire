import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { KycDocumentKind } from './types';

/** Supabase kovası ve kyc_documents tablosu 10 MB sınırı uygular. */
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export interface KycFile {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

function readBytes(uri: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', uri);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      if (xhr.response) resolve(new Uint8Array(xhr.response as ArrayBuffer));
      else reject(new Error('empty_file'));
    };
    xhr.onerror = () => reject(new Error('read_failed'));
    xhr.send();
  });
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
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new DataError('errors.sessionRequired');

  const bytes = await readBytes(file.uri).catch(() => {
    throw new DataError('earnings.kyc.uploadFailed');
  });
  if (bytes.byteLength === 0) throw new DataError('earnings.kyc.uploadFailed');
  if (bytes.byteLength > MAX_BYTES) throw new DataError('earnings.kyc.fileTooLarge');

  const ext = file.mimeType === 'image/png' ? 'png' : file.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${user.id}/${kind}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('kyc-documents')
    .upload(path, bytes, { contentType: file.mimeType, upsert: false });
  if (uploadError) throw new DataError('earnings.kyc.uploadFailed', uploadError.name, uploadError);

  const { error: registerError } = await supabase.rpc('register_kyc_document', {
    p_kind: kind,
    p_storage_path: path,
    p_mime_type: file.mimeType,
    p_size_bytes: bytes.byteLength,
  });
  if (registerError) {
    await supabase.storage
      .from('kyc-documents')
      .remove([path])
      .catch(() => undefined);
    throw new DataError('earnings.kyc.uploadFailed', registerError.code, registerError);
  }
}
