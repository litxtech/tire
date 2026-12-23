import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { AgencyDocumentKind, AgencyDocumentRow } from './types';

/**
 * Ajans kurumsal doğrulama belgeleri: dosya özel `agency-documents` kovasına
 * `<uid>/...` klasörüne yüklenir, kayıt RPC ile bağlanır. Sunucu hem kova
 * politikasında hem RPC'de yalnızca yükleyicinin kendi klasörünü kabul eder.
 */
const BUCKET = 'agency-documents';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export interface AgencyDocFile {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
}

export type AgencyDocSource = 'camera' | 'library';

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

/** Belgeler okunur kalırken kova sınırını aşmamak için 1600 px'e indirilir. */
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<Omit<AgencyDocFile, 'sizeBytes'>> {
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
      return { uri: saved.uri, mimeType: 'image/jpeg' };
    } catch {
      // Aşağıdaki uyumlu dosya yoluna düşülür.
    }
  }
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (ALLOWED_MIME.test(mime)) {
    return {
      uri: asset.uri,
      mimeType: mime === 'image/png' ? 'image/png' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg',
    };
  }
  throw new DataError('agency.verification.unsupportedType');
}

export async function pickAgencyDocument(
  source: AgencyDocSource = 'library'
): Promise<AgencyDocFile | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('agency.verification.cameraPermission');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.back,
      quality: 1,
      exif: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    const file = await prepare(result.assets[0]);
    const bytes = await readBytes(file.uri).catch(() => {
      throw new DataError('agency.verification.uploadFailed');
    });
    return { ...file, sizeBytes: bytes.byteLength };
  }

  // Android 13+ sistem seçicisi çalışma zamanı izni gerektirmez.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('agency.verification.libraryPermission');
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
  const file = await prepare(result.assets[0]);
  const bytes = await readBytes(file.uri).catch(() => {
    throw new DataError('agency.verification.uploadFailed');
  });
  return { ...file, sizeBytes: bytes.byteLength };
}

/**
 * Yükleyip bağlar: yükleme → `agency_register_document` → kayıt hatası varsa
 * yetim nesneyi sil. Dönen kayıt, panelin yenilenmesinde kullanılır.
 */
export async function uploadAgencyDocument(
  kind: AgencyDocumentKind,
  file: AgencyDocFile,
  target: { agencyId?: string | null; applicationId?: string | null }
): Promise<{ id: string; storage_path: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new DataError('errors.sessionRequired');
  if (!target.agencyId && !target.applicationId) throw new DataError('agency.verification.noTarget');
  if (file.sizeBytes <= 0) throw new DataError('agency.verification.uploadFailed');
  if (file.sizeBytes > MAX_BYTES) throw new DataError('agency.verification.fileTooLarge');

  const ext = file.mimeType === 'image/png' ? 'png' : file.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
  const bytes = await readBytes(file.uri).catch(() => {
    throw new DataError('agency.verification.uploadFailed');
  });

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: file.mimeType, upsert: false });
  if (uploadError) throw new DataError('agency.verification.uploadFailed', uploadError.name, uploadError);

  const { data, error: registerError } = await supabase.rpc('agency_register_document', {
    p_kind: kind,
    p_storage_path: path,
    p_mime_type: file.mimeType,
    p_size_bytes: file.sizeBytes,
    p_agency_id: target.agencyId ?? null,
    p_application_id: target.applicationId ?? null,
    p_original_name: null,
  });
  if (registerError || !data) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw new DataError('agency.verification.registerFailed', registerError?.code, registerError);
  }
  return { id: String((data as { id?: string }).id ?? ''), storage_path: path };
}

/** İncelenmemiş kaydı geri çeker; sunucu kilitli kayıtları reddeder. */
export async function removeAgencyDocument(documentId: string): Promise<void> {
  const { error } = await supabase.rpc('agency_delete_document', { p_document_id: documentId });
  if (error) throw new DataError('agency.verification.removeFailed', error.code, error);
}

/** Kısa ömürlü önizleme bağlantıları; belge id'sine göre eşlenir. */
export async function agencyDocumentSignedUrls(
  rows: AgencyDocumentRow[]
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    rows.map(async (row) => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 600);
      if (!error && data?.signedUrl) out[row.id] = data.signedUrl;
    })
  );
  return out;
}
