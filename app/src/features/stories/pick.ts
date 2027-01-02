import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { DataError } from '@/services/dataErrors';
import { mediaCompressionAvailable } from '@/features/media/compress';
import type { StoryMediaKind, StoryOverlay, StorySettings } from './types';

/**
 * Hikâyeye medya seçimi. Besleme akışındaki (`app/feed/new.tsx`) picker
 * davranışıyla aynı kurallar kullanılır: Android 13+ sistem seçicisi izin
 * istemez, iOS'ta PHPicker foto için izin istemez, yalnızca iOS video
 * seçiminde medya kütüphanesi izni sorulur. Sıkıştırma kuyrukta yapıldığı
 * için picker orijinali anında döndürür.
 */

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];

export interface PickedStoryAsset {
  id: string;
  uri: string;
  kind: StoryMediaKind;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
  overlays: StoryOverlay[];
}

function extensionOf(name: string): string {
  const clean = name.split(/[?#]/)[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function resolveContentType(kind: StoryMediaKind, declared: string | undefined, name: string): string {
  if (declared && (IMAGE_TYPES.includes(declared) || VIDEO_TYPES.includes(declared))) return declared;
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
    avif: 'image/avif',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
    '3gp': 'video/3gpp',
  };
  return map[extensionOf(name)] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

function webFileSize(raw: unknown): number | null {
  const file = raw as { size?: number } | undefined;
  return typeof file?.size === 'number' ? file.size : null;
}

async function assetFromPicker(asset: ImagePicker.ImagePickerAsset, index: number): Promise<PickedStoryAsset> {
  const kind: StoryMediaKind = asset.type === 'video' ? 'video' : 'photo';
  const name = asset.fileName ?? `story-${Date.now()}-${index}.${kind === 'video' ? 'mp4' : 'jpg'}`;
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    uri: asset.uri,
    kind,
    width: asset.width || null,
    height: asset.height || null,
    // expo-image-picker süreyi milisaniye verir.
    durationMs: kind === 'video' ? asset.duration ?? null : null,
    sizeBytes: asset.fileSize ?? webFileSize(asset.file) ?? null,
    fileName: name,
    contentType: resolveContentType(kind, asset.mimeType, name),
    rawFile: asset.file,
    overlays: [],
  };
}

/** Sunucu sınırı seçim anında denenir; uzun video kuyrukta boşa bekletilmez. */
export function validatePickedStoryAssets(assets: PickedStoryAsset[], settings: StorySettings): void {
  // Boyut sınırlarını sıkıştırma/kuyruk tarafı denetler; burada yalnızca
  // seçimden hemen sonra bilinebilen ve kullanıcının hatayı hemen duyması
  // gereken süre sınırı kontrol edilir. Anahtar {seconds} taşır: sınır sunucudan
  // geldiği için kullanıcı kaça kadar olduğunu da görür.
  for (const asset of assets) {
    if (asset.kind !== 'video') continue;
    if (asset.durationMs && asset.durationMs > settings.maxVideoSeconds * 1000) {
      throw new DataError('story.composer.videoTooLong');
    }
  }
}

async function ensureLibraryPermission(kind: StoryMediaKind): Promise<void> {
  if (Platform.OS === 'android') return;
  if (Platform.OS === 'ios' && kind === 'photo') return;
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted && permission.accessPrivileges !== 'limited') {
    throw new DataError('story.composer.permission');
  }
}

export type StoryPickSource = 'library' | 'camera';

/** Seçimden ne istendiği: kamera intent'i ve galeri tür filtresi buna göre kurulur. */
export type StoryCaptureKind = 'photo' | 'video';

/**
 * `expo-image-picker` Android'de fotoğraf ve video birlikte istenirse
 * `MediaStore.ACTION_IMAGE_CAPTURE` kullanıyor (ImagePickerOptions.kt
 * `toCameraIntentAction`), yani video türü sessizce düşer. Galeri tarafında da
 * aynı kurala uyuyoruz: karışık türde Android seçicisi ve iOS PHPicker'ı
 * çoklu seçimde videoları listelemiyor, bu yüzden kullanıcı Video modundayken
 * yalnızca `videos`, Fotoğraf modundayken yalnızca `images` isteniyor. Tür
 * belirtilmezse eski davranış korunur ve ikisi birlikte istenir.
 */
function mediaTypesFor(kind: StoryCaptureKind | undefined): ImagePicker.MediaType[] {
  if (kind === 'video') return ['videos'];
  if (kind === 'photo') return ['images'];
  return ['images', 'videos'];
}

/**
 * Galeriden parça seçer. `kind` verilirse seçici yalnızca o türü listeler;
 * `limit` kalan parça sayısı kadardır.
 */
export async function pickStoryAssets(
  source: StoryPickSource,
  settings: StorySettings,
  limit: number,
  kind?: StoryCaptureKind
): Promise<PickedStoryAsset[]> {
  const max = Math.max(1, Math.min(settings.maxSegments, limit));
  if (source === 'library') {
    await ensureLibraryPermission(kind === 'photo' ? 'photo' : 'video');
  } else {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new DataError('story.composer.permission');
  }
  const fast = mediaCompressionAvailable();
  const videoOnly = kind === 'video';
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: mediaTypesFor(kind),
    allowsMultipleSelection: source === 'library',
    selectionLimit: source === 'library' ? max : 1,
    quality: fast ? 1 : 0.85,
    exif: false,
    // Sunucu sınırı kayıtın kendisine gömülür: uzun çekim kuyrukta boşa bekletilmez.
    ...(videoOnly && source === 'camera'
      ? { maxDuration: Math.max(1, settings.maxVideoSeconds) }
      : null),
    // iOS galerisi HEVC (hvc1) QuickTime .mov döndürebiliyor; Android'de
    // oynatıcı bu dosyayı çözemeyince hikâye, küçük resimden sonra boş ekrana
    // düşüyordu. Sıkıştırıcı bir nedenle başarısız olduğunda da yedek yolun
    // Android'de oynayan bir dosya bırakması için videoyu seçim anında H.264
    // MP4'e (720p ön dışa aktarım; hikâye optimizasyonu ardından uzun kenarı
    // 1080 piksele indirir) çeviriyoruz.
    ...(Platform.OS === 'ios' && kind !== 'photo'
      ? { videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 }
      : null),
    ...(source === 'library' && Platform.OS === 'ios'
      ? {
          preferredAssetRepresentationMode: fast
            ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
            : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }
      : null),
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];
  const picked = await Promise.all(result.assets.slice(0, max).map(assetFromPicker));
  validatePickedStoryAssets(picked, settings);
  return picked;
}
