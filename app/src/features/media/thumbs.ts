import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { getThumbnailAsync } from 'expo-video-thumbnails';

/** Izgara kartlarında gösterilen küçük resimlerin en uzun kenarı. */
const GRID_THUMB_MAX_SIDE = 640;
const GRID_THUMB_QUALITY = 0.62;

export interface GridThumb {
  uri: string;
  contentType: 'image/jpeg';
}

/**
 * Küçük resmi 640 px JPEG'e indirger. `expo-video-thumbnails` kalite
 * parametresi 0–1 aralığındadır; 60 gibi değerler 1'e kırpılıp tam
 * çözünürlüklü (MB'larca) kare ürettiği için mutlaka burada küçültülür.
 */
async function shrinkToGridThumb(uri: string): Promise<string> {
  try {
    const context = ImageManipulator.manipulate(uri, {
      maxWidth: GRID_THUMB_MAX_SIDE,
      maxHeight: GRID_THUMB_MAX_SIDE,
    });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({
      compress: GRID_THUMB_QUALITY,
      format: SaveFormat.JPEG,
    });
    return saved.uri;
  } catch {
    return uri;
  }
}

/** Videodan ızgara kartı için küçük JPEG poster üretir (varsayılan ~40–80 KB). */
export async function createVideoThumb(uri: string, timeMs = 300): Promise<GridThumb> {
  const thumb = await getThumbnailAsync(uri, { time: timeMs, quality: 0.6 });
  return { uri: await shrinkToGridThumb(thumb.uri), contentType: 'image/jpeg' };
}

/** Fotoğraftan ızgara kartı için küçük JPEG önizleme üretir. */
export async function createImageThumb(uri: string): Promise<GridThumb> {
  return { uri: await shrinkToGridThumb(uri), contentType: 'image/jpeg' };
}
