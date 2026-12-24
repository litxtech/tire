/**
 * PDF raporlarına gömülecek avatarları base64 data URL'e çevirir.
 *
 * expo-print HTML'i yerel bir WebView'de-render edip PDF'e basar: uzak `https://`
 * görseller yükleme yarışına girdiği için sayfada görünmeyebilir ve rapor
 * paylaşıldığında kaybolur. Bu yüzden görsel önce indirilir, küçük JPEG'e
 * küçültülür ve data URL olarak HTML'e gömülür.
 *
 * Küçültme zorunlu: ham avatar ~30 KB; 300 satırlık bir dökümde rapor onlarca
 * MB olurdu. 32 px JPEG kare başına ~1 KB'a düşer.
 */

import { Platform } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

const MAX_PARALLEL = 5;
const MAX_UNIQUE = 120;
/** Tek avatar için üst sınır (~90 KB); bozuk/çok büyük kaynak raporu şişirmesin. */
const MAX_BASE64_CHARS = 120_000;

const cache = new Map<string, Promise<string | null>>();

function normalize(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed) && !/^data:image\//i.test(trimmed)) return null;
  return trimmed;
}

function hashUrl(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = ((hash << 5) + hash + value.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

function extensionHint(url: string): string {
  const match = url.match(/\.(jpe?g|png|webp|gif)(\?|#|$)/i);
  const ext = (match?.[1] ?? 'jpg').toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext === 'gif' ? 'jpg' : ext;
}

function finish(base64: string | undefined): string | null {
  if (!base64 || base64.length > MAX_BASE64_CHARS) return null;
  return `data:image/jpeg;base64,${base64}`;
}

async function convertNative(url: string, maxPx: number): Promise<string | null> {
  const FileSystem = await import('expo-file-system/legacy');
  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) return null;
  const target = `${directory}sigo-pdf-${hashUrl(url)}.${extensionHint(url)}`;
  const downloaded = await FileSystem.downloadAsync(url, target);
  if (!downloaded || downloaded.status < 200 || downloaded.status >= 300) return null;
  // Yalnız genişlik verilir; oran korunur. HTML tarafında object-fit ile kare kırpılır.
  const edited = await manipulateAsync(
    downloaded.uri,
    [{ resize: { width: maxPx } }],
    { compress: 0.8, format: SaveFormat.JPEG, base64: true },
  );
  return finish(edited.base64);
}

async function convertWeb(url: string, maxPx: number): Promise<string | null> {
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) return null;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await new Promise<HTMLImageElement | null>((resolve) => {
      const node = new Image();
      node.crossOrigin = 'anonymous';
      node.onload = () => resolve(node);
      node.onerror = () => resolve(null);
      node.src = objectUrl;
    });
    if (!image || !image.width || !image.height) return null;
    const scale = Math.min(1, maxPx / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return finish(canvas.toDataURL('image/jpeg', 0.82).split(',')[1]);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function convert(url: string, maxPx: number): Promise<string | null> {
  try {
    return url.startsWith('data:')
      ? await convertWeb(url, maxPx)
      : Platform.OS === 'web'
        ? await convertWeb(url, maxPx)
        : await convertNative(url, maxPx);
  } catch {
    // Ağ, dosya veya kodlama hatası: avatar rapor dışında kalır, metin akışı bozulmaz.
    return null;
  }
}

/** Tek avatarı data URL'e çevirir; çevrilemiyorsa `null`. Sonuç önbelleğe alınır. */
export function pdfImageDataUrl(url: string | null | undefined, maxPx = 48): Promise<string | null> {
  const abs = normalize(url);
  if (!abs) return Promise.resolve(null);
  const size = Math.max(16, Math.min(512, Math.round(maxPx)));
  const key = `${abs}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const task = convert(abs, size);
  cache.set(key, task);
  return task;
}

/**
 * Verilen URL'ler için `url → data URL` eşlemesi. Yalnızca çözülenler girer,
 * aynı avatar birkaç satırda geçse tek indirme yapılır, ilk `MAX_UNIQUE` ile sınırlıdır.
 */
export async function resolvePdfImages(
  urls: Iterable<string | null | undefined>,
  maxPx = 48,
): Promise<Map<string, string>> {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const abs = normalize(raw);
    if (!abs || seen.has(abs)) continue;
    seen.add(abs);
    unique.push(abs);
    if (unique.length >= MAX_UNIQUE) break;
  }

  const out = new Map<string, string>();
  let cursor = 0;
  const workers = Array.from({ length: Math.min(MAX_PARALLEL, unique.length) }, async () => {
    while (cursor < unique.length) {
      const index = cursor++;
      const url = unique[index];
      const dataUrl = await pdfImageDataUrl(url, maxPx);
      if (dataUrl) out.set(url, dataUrl);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Eşlemeden görünür avatar HTML'i üretir; yoksa baş harfler. */
export function pdfAvatarHtml(
  images: Map<string, string>,
  url: string | null | undefined,
  opts: { px: number; name?: string | null; cls?: string } = { px: 24 },
): string {
  const abs = normalize(url);
  const image = abs ? images.get(abs) : undefined;
  const size = opts.px;
  const cls = opts.cls ? ` ${opts.cls}` : '';
  if (image) {
    return `<img class="pdf-avatar${cls}" src="${image}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;vertical-align:middle" />`;
  }
  const initials = (opts.name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  if (!initials) return '';
  return `<span class="pdf-avatar-fallback" style="display:inline-block;width:${size}px;height:${size}px;line-height:${size}px;border-radius:50%;background:#ece8fb;color:#3a2f66;font-size:${Math.round(
    size * 0.42,
  )}px;text-align:center;font-weight:700;vertical-align:middle">${initials}</span>`;
}
