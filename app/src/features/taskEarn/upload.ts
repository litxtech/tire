import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import { env } from '@/config/env';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { EarnEvidenceInput } from './types';

const BUCKET = 'task-evidence';
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1600;

export type TaskEvidenceSource = 'camera' | 'library';

export interface PickedEvidence {
  kind: 'image' | 'video';
  uri: string;
  mimeType: string;
  sizeBytes: number;
  contentHash: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  /** Yüklenecek hazır baytlar; orijinal görsel küçültüldüyse sıkıştırılmış sürümdür. */
  bytes: Uint8Array;
}

function readBytes(uri: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', uri);
    xhr.responseType = 'arraybuffer';
    xhr.timeout = 60000;
    xhr.onload = () => {
      if (xhr.response) resolve(new Uint8Array(xhr.response as ArrayBuffer));
      else reject(new Error('empty_file'));
    };
    xhr.onerror = () => reject(new Error('read_failed'));
    xhr.ontimeout = () => reject(new Error('read_timeout'));
    xhr.onabort = () => reject(new Error('read_aborted'));
    xhr.send();
  });
}

/**
 * Storage'a doğrudan XHR ile yükler. Expo SDK 58'in global fetch'i ArrayBuffer
 * gövdesinde bazı cihazlarda takılabildiği için XHR + zaman aşımı kullanılır.
 */
function uploadToStorage(path: string, bytes: Uint8Array, contentType: string, token: string): Promise<void> {
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const baseUrl = env.supabaseUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/storage/v1/object/${BUCKET}/${path}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 90000;
    xhr.responseType = 'text';
    xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', env.supabaseKey);
    xhr.setRequestHeader('content-type', contentType);
    xhr.setRequestHeader('cache-control', 'max-age=3600');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      let reason = `storage_${xhr.status}`;
      try {
        const payload = JSON.parse(xhr.responseText || '{}') as { message?: string; error?: string };
        if (payload.message || payload.error) reason = String(payload.message ?? payload.error);
      } catch {
        // yanıt JSON değilse durum koduyla devam et
      }
      reject(new Error(reason));
    };
    xhr.onerror = () => reject(new Error('network_error'));
    xhr.ontimeout = () => reject(new Error('upload_timeout'));
    xhr.onabort = () => reject(new Error('upload_aborted'));
    xhr.send(body);
  });
}

/**
 * Aynı dosyanın farklı kullanıcılar tarafından yeniden yüklenmesini yakalamak
 * için içerik parmak izi. Sunucu 64 karakterlik onaltılık değer bekler.
 */
async function contentHash(bytes: Uint8Array): Promise<string> {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : // Expo Go/web dışında Node tamponu varsa
        (globalThis as unknown as { Buffer?: { from(data: Uint8Array): { toString(enc: string): string } } }).Buffer?.from(
          bytes
        ).toString('base64') ?? '';
  if (!base64) throw new DataError('tasks.earn.error.evidenceInvalid');
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, base64);
  return digest.toLowerCase();
}

async function prepareImage(asset: ImagePicker.ImagePickerAsset): Promise<PickedEvidence> {
  const originalBytes = await readBytes(asset.uri).catch(() => {
    throw new DataError('tasks.earn.error.uploadFailed');
  });
  if (originalBytes.byteLength === 0) throw new DataError('tasks.earn.error.evidenceInvalid');
  if (originalBytes.byteLength > MAX_BYTES) throw new DataError('tasks.earn.error.fileSize');

  // Tekrar kullanım tespiti orijinal dosya üzerinden yapılır.
  const hash = await contentHash(originalBytes);

  let uploadBytes = originalBytes;
  let mimeType = (asset.mimeType ?? 'image/jpeg').toLowerCase();
  const width = asset.width ?? null;
  const height = asset.height ?? null;
  let outWidth = width;
  let outHeight = height;

  try {
    const longest = Math.max(asset.width ?? 0, asset.height ?? 0);
    const scale = longest > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / longest : 1;
    const context = ImageManipulator.manipulate(asset.uri, {
      maxWidth: MAX_IMAGE_DIMENSION,
      maxHeight: MAX_IMAGE_DIMENSION,
    });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    uploadBytes = await readBytes(saved.uri).catch(() => originalBytes);
    mimeType = 'image/jpeg';
    if (width && height) {
      outWidth = Math.max(1, Math.round(width * scale));
      outHeight = Math.max(1, Math.round(height * scale));
    }
  } catch {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      throw new DataError('tasks.earn.error.fileType');
    }
  }

  if (uploadBytes.byteLength === 0) throw new DataError('tasks.earn.error.evidenceInvalid');
  if (uploadBytes.byteLength > MAX_BYTES) throw new DataError('tasks.earn.error.fileSize');

  return {
    kind: 'image',
    uri: asset.uri,
    mimeType,
    sizeBytes: uploadBytes.byteLength,
    contentHash: hash,
    width: outWidth,
    height: outHeight,
    durationSeconds: null,
    bytes: uploadBytes,
  };
}

async function prepareVideo(asset: ImagePicker.ImagePickerAsset): Promise<PickedEvidence> {
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (mime !== 'video/mp4' && mime !== 'video/quicktime') {
    throw new DataError('tasks.earn.error.fileType');
  }
  const bytes = await readBytes(asset.uri).catch(() => {
    throw new DataError('tasks.earn.error.uploadFailed');
  });
  if (bytes.byteLength === 0) throw new DataError('tasks.earn.error.evidenceInvalid');
  if (bytes.byteLength > MAX_BYTES) throw new DataError('tasks.earn.error.fileSize');
  return {
    kind: 'video',
    uri: asset.uri,
    mimeType: mime,
    sizeBytes: bytes.byteLength,
    contentHash: await contentHash(bytes),
    width: asset.width ?? null,
    height: asset.height ?? null,
    durationSeconds: asset.duration ? Math.round(asset.duration / 1000) : null,
    bytes,
  };
}

export async function pickTaskEvidenceImage(source: TaskEvidenceSource = 'library'): Promise<PickedEvidence | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('tasks.earn.error.cameraPermission');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.back,
      quality: 1,
      exif: false,
    });
    if (result.canceled || !result.assets[0]) return null;
    return prepareImage(result.assets[0]);
  }

  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('tasks.earn.error.libraryPermission');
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
  return prepareImage(result.assets[0]);
}

export async function pickTaskEvidenceVideo(): Promise<PickedEvidence | null> {
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new DataError('tasks.earn.error.libraryPermission');
    }
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    quality: 1,
    videoMaxDuration: 60,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled || !result.assets[0]) return null;
  return prepareVideo(result.assets[0]);
}

/**
 * Kanıtı özel kovaya `<uid>/<submissionId>/<dosya>` yoluna yükler.
 * Sunucu, kaydı oluştururken nesnenin gerçekten var olduğunu doğrular.
 */
export async function uploadTaskEvidence(
  submissionId: string,
  picked: PickedEvidence
): Promise<EarnEvidenceInput> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user || !session.access_token) throw new DataError('errors.sessionRequired');
  const user = session.user;

  if (picked.bytes.byteLength === 0) throw new DataError('tasks.earn.error.evidenceInvalid');
  if (picked.bytes.byteLength > MAX_BYTES) throw new DataError('tasks.earn.error.fileSize');

  const ext =
    picked.mimeType === 'image/png'
      ? 'png'
      : picked.mimeType === 'image/webp'
        ? 'webp'
        : picked.mimeType === 'video/quicktime'
          ? 'mov'
          : picked.kind === 'video'
            ? 'mp4'
            : 'jpg';
  const random = Crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const path = `${user.id}/${submissionId}/${picked.kind}-${Date.now()}-${random}.${ext}`;

  // storage-js bazı cihazlarda ArrayBuffer gövdesiyle takılabiliyor; kimlik
  // doğrulamalı XHR + zaman aşımı kullanılır ki hata kullanıcıya hemen dönsün.
  try {
    await uploadToStorage(path, picked.bytes, picked.mimeType, session.access_token);
  } catch (caught) {
    throw new DataError(
      'tasks.earn.error.uploadFailed',
      caught instanceof Error ? caught.message : undefined,
      caught
    );
  }

  return {
    kind: picked.kind,
    storagePath: path,
    mimeType: picked.mimeType,
    sizeBytes: picked.bytes.byteLength,
    contentHash: picked.contentHash,
    width: picked.width,
    height: picked.height,
    durationSeconds: picked.durationSeconds,
  };
}

export async function removeTaskEvidenceObject(path: string | null): Promise<void> {
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
}

export async function taskEvidenceUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
