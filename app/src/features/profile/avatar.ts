import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { MediaFile } from '@/features/media/upload';

export const AVATAR_MAX_SOURCE_BYTES = 5 * 1024 * 1024;
export const AVATAR_MAX_DIMENSION = 512;
const ALLOWED_MIME = /^image\/(jpeg|png|webp|heic|heif)$/i;
const ALLOWED_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

export class AvatarPickError extends Error {
  constructor(public readonly code: 'permission' | 'type' | 'size') {
    super(code);
    this.name = 'AvatarPickError';
  }
}

export type PickAvatarResult = { status: 'cancelled' } | { status: 'ok'; file: MediaFile };

/**
 * Galeriden görsel seçer, 512 px'e küçültüp JPEG olarak sıkıştırır.
 * Kaynak formatı/boyutu doğrulanır; çıktı her zaman image/jpeg olur.
 */
export async function pickAvatar(): Promise<PickAvatarResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new AvatarPickError('permission');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    exif: false,
  });
  if (result.canceled) return { status: 'cancelled' };

  const asset = result.assets[0];
  const mime = asset.mimeType ?? '';
  const name = asset.fileName ?? '';
  if (mime ? !ALLOWED_MIME.test(mime) : !ALLOWED_EXT.test(name)) {
    throw new AvatarPickError('type');
  }
  if (asset.fileSize && asset.fileSize > AVATAR_MAX_SOURCE_BYTES) {
    throw new AvatarPickError('size');
  }

  const target = Math.min(AVATAR_MAX_DIMENSION, Math.max(asset.width, asset.height));
  const size =
    asset.width >= asset.height ? { width: target, height: null } : { width: null, height: target };

  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: 1024,
    maxHeight: 1024,
  });
  context.resize(size);
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });

  return {
    status: 'ok',
    file: { uri: saved.uri, name: 'avatar.jpg', contentType: 'image/jpeg' },
  };
}
