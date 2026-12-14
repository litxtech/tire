import { ImageManipulator, SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import type { MediaFile } from '@/features/media/upload';

export const AVATAR_MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const AVATAR_MAX_DIMENSION = 512;
/** Worker'ın kabul ettiği türler; kaynak HEIC olsa da manipülatör JPEG'e çevirir. */
const UPLOADABLE_MIME = /^image\/(jpeg|png|webp)$/i;
const UPLOADABLE_EXT = /\.(jpe?g|png|webp)$/i;
const NON_IMAGE_MIME = /^(video|audio|application|text)\//i;

export class AvatarPickError extends Error {
  constructor(public readonly code: 'permission' | 'type' | 'size') {
    super(code);
    this.name = 'AvatarPickError';
  }
}

export type PickAvatarResult = { status: 'cancelled' } | { status: 'ok'; file: MediaFile };

function fromMime(uri: string, mime: string): MediaFile | null {
  if (!UPLOADABLE_MIME.test(mime)) return null;
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { uri, name: `avatar.${ext}`, contentType: mime };
}

/**
 * Manipülatör başarısız olduğunda (ör. HEIC kaynak) doğrudan yüklenebilir bir
 * dosya bulur: önce dosya uzantısına, sonra MIME türüne bakar; HEIC/HEIF ise
 * son bir kez JPEG'e çevirmeyi dener.
 */
async function fallbackFile(asset: ImagePicker.ImagePickerAsset): Promise<MediaFile | null> {
  const uriExt = asset.uri.match(UPLOADABLE_EXT);
  if (uriExt) {
    const ext = uriExt[1].toLowerCase().replace('jpeg', 'jpg');
    return {
      uri: asset.uri,
      name: `avatar.${ext}`,
      contentType: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg',
    };
  }

  const mime = (asset.mimeType ?? '').toLowerCase();
  const byMime = fromMime(asset.uri, mime);
  if (byMime) return byMime;

  try {
    const converted = await manipulateAsync(asset.uri, [], {
      compress: 0.8,
      format: SaveFormat.JPEG,
    });
    return { uri: converted.uri, name: 'avatar.jpg', contentType: 'image/jpeg' };
  } catch {
    return null;
  }
}

/**
 * Galeriden görsel seçer, 512 px'e küçültüp JPEG olarak sıkıştırır.
 * Görsel işleme başarısız olursa (ör. bazı HEIC cihaz çıktıları) doğrudan
 * yüklenebilir bir JPEG/PNG/WebP kaynağına geri düşer.
 */
export async function pickAvatar(): Promise<PickAvatarResult> {
  // Android 13+ sistem fotoğraf seçicisini kullanır ve çalışma zamanı izni
  // gerektirmez. Android 14'te "Seçili fotoğraflar" (limited) modunda izin
  // yanıtı granted=false dönebildiği için burada izin istemiyoruz; aksi halde
  // kullanıcı fotoğraf seçemeden hata görüyordu.
  if (Platform.OS !== 'android') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted && permission.accessPrivileges !== 'limited') {
      throw new AvatarPickError('permission');
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    exif: false,
    // iOS'ta HEIC yerine cihazın desteklediği en uyumlu gösterimi (JPEG) iste.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled) return { status: 'cancelled' };

  const asset = result.assets[0];
  if (!asset) return { status: 'cancelled' };
  const mime = asset.mimeType ?? '';
  if (NON_IMAGE_MIME.test(mime)) {
    throw new AvatarPickError('type');
  }
  if (asset.fileSize && asset.fileSize > AVATAR_MAX_SOURCE_BYTES) {
    throw new AvatarPickError('size');
  }

  try {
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
  } catch {
    const file = await fallbackFile(asset);
    if (!file) throw new AvatarPickError('type');
    return { status: 'ok', file };
  }
}
