import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { uploadMedia, type MediaFile } from '@/features/media/upload';

/**
 * Kampanya bannerı görselinin galeriden seçilip R2'ye yüklenmesi.
 *
 * Worker yalnızca kullanıcının kendi klasörüne yazmaya izin verir
 * (`avatars/<uid>`), bu yüzden yönetici görselleri ayrı bir klasör istemez:
 * klasör söylenmezse sunucu kişinin kendi ön ekini kullanır ve adres herkese
 * açık okunur. Banner ızgarada en fazla ekran genişliğinde basılır; 960 px
 * genişlik ve JPEG sıkıştırması hem açık kalır hem akışı yavaşlatmaz.
 */

/** Seçilen kaynak dosya için üst sınır; daha büyüğü işlenmeden reddedilir. */
const MAX_SOURCE_BYTES = 16 * 1024 * 1024;
const MAX_WIDTH = 960;
const MAX_HEIGHT = 1_200;
const JPEG_QUALITY = 0.82;

export type BannerImageFailure = 'permission' | 'type' | 'size' | 'upload';

export class BannerImageError extends Error {
  readonly reason: BannerImageFailure;
  constructor(reason: BannerImageFailure) {
    super(reason);
    this.name = 'BannerImageError';
    this.reason = reason;
  }
}

const FAILURES: Record<BannerImageFailure, string> = {
  permission: 'Galeri izni verilmedi.',
  type: 'Seçilen dosya bir resim değil.',
  size: 'Resim çok büyük (16 MB üstü).',
  upload: 'Resim yüklenemedi. Bağlantıyı deneyin.',
};

export function bannerImageErrorMessage(error: unknown): string {
  if (error instanceof BannerImageError) return FAILURES[error.reason];
  return error instanceof Error ? error.message : FAILURES.upload;
}

/** Galeriden tek resim seçer ve banner boyutuna küçültüp JPEG'e çevirir. */
export async function pickCampaignBannerImage(): Promise<MediaFile | null> {
  // Android 13+ sistem seçicisi çalışma zamanı izni istemez; iOS/macOS ister.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new BannerImageError('permission');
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
  if (asset.mimeType && !asset.mimeType.startsWith('image/')) {
    throw new BannerImageError('type');
  }
  if (asset.fileSize && asset.fileSize > MAX_SOURCE_BYTES) {
    throw new BannerImageError('size');
  }

  const name = `campaign-${Date.now().toString(36)}.jpg`;
  try {
    const context = ImageManipulator.manipulate(asset.uri, {
      maxWidth: MAX_WIDTH,
      maxHeight: MAX_HEIGHT,
    });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
    return { uri: saved.uri, name, contentType: 'image/jpeg' };
  } catch {
    // Görsel işleyici başarısız olursa (bazı HEIC/uzun PNG'ler) kaynak doğrudan denenir.
    if (asset.fileName && /\.(heic|heif|tiff|bmp|gif)$/i.test(asset.fileName)) {
      throw new BannerImageError('type');
    }
    return {
      uri: asset.uri,
      name: asset.fileName ?? name,
      contentType: asset.mimeType ?? 'image/jpeg',
    };
  }
}

/**
 * Görseli herkese açık kovaya yükler ve bannerda kullanılacak adresi döndürür.
 * Yönetici aynı görseli tekrar kaydederse eski dosya kovada kalır; tabela
 * yalnızca yeni adresi taşır (temizlik kampanya bütçesi gerektirmez).
 */
export async function uploadCampaignBannerImage(file: MediaFile): Promise<string> {
  try {
    const uploaded = await uploadMedia(file);
    const url = uploaded.url?.trim();
    if (!url || !url.startsWith('https://')) throw new BannerImageError('upload');
    return url;
  } catch (error) {
    if (error instanceof BannerImageError) throw error;
    throw new BannerImageError('upload');
  }
}
