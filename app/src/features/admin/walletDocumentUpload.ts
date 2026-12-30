import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { WALLET_DOCUMENTS_BUCKET } from '@/features/wallet/api';
import { readLocalFileBytes } from '@/services/localFileBytes';
import { uploadStorageBytes } from '@/services/storageUpload';
import { supabase } from '@/services/supabase';

/** Cüzdan belgesi kovasındaki görselin üst sınırı 10 MB'tır. */
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1800;
const ALLOWED_MIME = /^image\/(jpeg|png|webp)$/i;

export type WalletDocumentMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface PickedWalletDocument {
  uri: string;
  mimeType: WalletDocumentMime;
  originalName: string;
}

export interface UploadedWalletDocument {
  storagePath: string;
  mimeType: WalletDocumentMime;
  sizeBytes: number;
  originalName: string;
}

function pickMime(value: string | undefined | null): WalletDocumentMime | null {
  const mime = (value ?? '').toLowerCase();
  if (!ALLOWED_MIME.test(mime)) return null;
  return (mime === 'image/png' ? 'image/png' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg');
}

async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<PickedWalletDocument> {
  const originalName = asset.fileName ?? `belge-${Date.now()}.jpg`;
  if (asset.width > 0 && asset.height > 0) {
    try {
      const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: MAX_DIMENSION,
        maxHeight: MAX_DIMENSION,
      });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
      return { uri: saved.uri, mimeType: 'image/jpeg', originalName };
    } catch {
      // Aşağıdaki uyumlu dosya yoluna düşülür.
    }
  }
  const mime = pickMime(asset.mimeType);
  if (mime) return { uri: asset.uri, mimeType: mime, originalName };
  throw new Error('unsupported_document_type');
}

/** Galeriden ödeme gönderim belgesi (görsel) seçer; iptalde null döner. */
export async function pickWalletDocumentImage(): Promise<PickedWalletDocument | null> {
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new Error('library_permission');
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
 * Belgeyi `wallet-documents` kovasına `[userId]/[zaman]-[rastgele].[uzantı]`
 * yoluna yükler. Sunucudaki RPC başarısız olursa çağıran geri almalıdır.
 */
export async function uploadWalletDocumentImage(
  userId: string,
  file: PickedWalletDocument
): Promise<UploadedWalletDocument> {
  const bytes = await readLocalFileBytes(file.uri).catch(() => {
    throw new Error('read_failed');
  });
  if (bytes.byteLength === 0) throw new Error('empty_file');
  if (bytes.byteLength > MAX_BYTES) throw new Error('file_too_large');

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error('upload_failed');

  const ext =
    file.mimeType === 'image/png' ? 'png' : file.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const suffix = Math.random().toString(36).slice(2, 10);
  const storagePath = `${userId}/${Date.now()}-${suffix}.${ext}`;

  await uploadStorageBytes(WALLET_DOCUMENTS_BUCKET, storagePath, bytes, file.mimeType, token).catch(
    () => {
      throw new Error('upload_failed');
    }
  );

  return {
    storagePath,
    mimeType: file.mimeType,
    sizeBytes: bytes.byteLength,
    originalName: file.originalName,
  };
}

export async function removeWalletDocumentObject(storagePath: string): Promise<void> {
  await supabase.storage
    .from(WALLET_DOCUMENTS_BUCKET)
    .remove([storagePath])
    .catch(() => undefined);
}
