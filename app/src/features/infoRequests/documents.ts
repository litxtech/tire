import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { INFO_REQUEST_BUCKET } from './api';

/**
 * Bilgi talebi görselleri — sunucu sözleşmesi:
 * 20270228781000_info_requests_revisions_documents.sql
 *   * özel `info-request-docs` kovası, yol `<uid>/info-requests/<request>/<dosya>`
 *   * register_info_request_document / delete_info_request_document
 * Kullanıcı yalnız kendi yüklediği, kayıtlı yolları beyana koyabilir; yönetici
 * görüntüleri kısa süreli imzalı URL ile görür (herkese açık URL yoktur).
 */

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export interface InfoImageItem {
  /** info_request_documents satırı; henüz kaydedilmemiş yerel dosyada yoktur. */
  id?: string;
  path: string;
  mime: string;
  size: number;
  /** Yeni seçilen dosyanın yerel adresi; kayıtlı görsellerde imzalı URL üretilir. */
  localUri?: string;
  /** Sunucuda info_request_documents satırı var mı. */
  registered: boolean;
  /** Beyanda kullanılmış mı (revizyon damgalı) — silinemez, yalnız görüntülenir. */
  declared: boolean;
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

/** Belge okunur kalsın diye en uzun kenar 1600 px'e indirilir ve JPEG'e çevrilir. */
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<{ uri: string; mime: string }> {
  if (asset.width > 0 && asset.height > 0) {
    try {
      const target = Math.min(MAX_DIMENSION, Math.max(asset.width, asset.height));
      const size = asset.width >= asset.height ? { width: target, height: null } : { width: null, height: target };
      const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: MAX_DIMENSION,
        maxHeight: MAX_DIMENSION,
      });
      context.resize(size);
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
      return { uri: saved.uri, mime: 'image/jpeg' };
    } catch {
      // Aşağıdaki uyumlu dosya yoluna düşülür.
    }
  }
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (ALLOWED_MIME.test(mime)) return { uri: asset.uri, mime };
  throw new DataError('infoRequests.error.upload');
}

export type InfoImageSource = 'camera' | 'library';

export async function pickInfoImage(source: InfoImageSource): Promise<{ uri: string; mime: string } | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('infoRequests.error.upload');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      exif: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    return prepare(result.assets[0]);
  }

  // Android 13+ sistem seçicisi ek izin gerektirmez.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('infoRequests.error.upload');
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

/** Yükleme + sunucu kaydı; kayıt başarısızsa yetim nesne bırakılmaz. */
export async function uploadInfoRequestImage(params: {
  requestId: string;
  fieldKey: string;
  file: { uri: string; mime: string };
}): Promise<InfoImageItem> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new DataError('errors.sessionRequired');

  const bytes = await readBytes(params.file.uri).catch(() => {
    throw new DataError('infoRequests.error.upload');
  });
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
    throw new DataError('infoRequests.error.upload');
  }

  const ext = params.file.mime === 'image/png' ? 'png' : params.file.mime === 'image/webp' ? 'webp' : 'jpg';
  const random = Math.random().toString(36).slice(2, 10);
  const path = `${user.id}/info-requests/${params.requestId}/${Date.now().toString(36)}-${random}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(INFO_REQUEST_BUCKET)
    .upload(path, bytes, { contentType: params.file.mime, upsert: false });
  if (uploadError) throw new DataError('infoRequests.error.upload', uploadError.name, uploadError);

  const { data: registered, error: registerError } = await supabase.rpc(
    'register_info_request_document',
    {
      p_request_id: params.requestId,
      p_field_key: params.fieldKey,
      p_storage_path: path,
      p_mime_type: params.file.mime,
      p_size_bytes: bytes.byteLength,
    }
  );
  if (registerError) {
    await supabase.storage.from(INFO_REQUEST_BUCKET).remove([path]).catch(() => undefined);
    throw new DataError('infoRequests.error.upload', registerError.code, registerError);
  }

  return {
    id: (registered as { id?: string } | null)?.id,
    path,
    mime: params.file.mime,
    size: bytes.byteLength,
    localUri: params.file.uri,
    registered: true,
    declared: false,
  };
}

/** Henüz beyana girmemiş görseli siler (kayıt + nesne). */
export async function deleteInfoRequestImage(item: InfoImageItem): Promise<void> {
  if (!item.registered || !item.id) {
    await supabase.storage.from(INFO_REQUEST_BUCKET).remove([item.path]).catch(() => undefined);
    return;
  }
  const { data, error } = await supabase.rpc('delete_info_request_document', {
    p_document_id: item.id,
  });
  if (error) throw new DataError('infoRequests.error.upload', error.code, error);
  const path = (data as { storage_path?: string } | null)?.storage_path ?? item.path;
  await supabase.storage.from(INFO_REQUEST_BUCKET).remove([path]).catch(() => undefined);
}

const urlCache = new Map<string, { url: string; expiresAt: number }>();

/** Kayıtlı görsel için kısa süreli imzalı URL (240 sn önbellekli). */
export async function infoImageUrl(path: string): Promise<string | null> {
  const cached = urlCache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const { data, error } = await supabase.storage
    .from(INFO_REQUEST_BUCKET)
    .createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return null;
  urlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + 240_000 });
  return data.signedUrl;
}

type DeclaredDoc = {
  id: string;
  field_key: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  revision: number | null;
};

/** Beyan değerindeki (dizi) yolları görsel öğeye çevirir. */
export function declaredImages(
  value: string | string[] | null | undefined,
  documents: DeclaredDoc[] = [],
  fieldKey: string
): InfoImageItem[] {
  const paths = Array.isArray(value) ? value : value ? [value] : [];
  return paths.map((path) => {
    const doc = documents.find((d) => d.field_key === fieldKey && d.storage_path === path);
    return {
      id: doc?.id,
      path,
      mime: doc?.mime_type ?? 'image/jpeg',
      size: doc?.size_bytes ?? 0,
      registered: Boolean(doc),
      declared: Boolean(doc?.revision),
    };
  });
}
