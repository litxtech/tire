/**
 * PDF gömme için uzak avatar/görsel URL'lerini küçük JPEG data URL'lere çevirir.
 *
 * pdfmake yalnızca belge içine gömülü (data URL) görüntü kabul eder; URL bırakılırsa
 * PDF yalnızca bakılan makinede görüntüyü çözebilir ve rapor paylaşıldığında avatar
 * kaybolur. Bu modül indirme + yeniden boyutlandırma + önbellek işini tek yerden yapar
 * ve herhangi bir adımda başarısız olursa `null` döner (metin akışı bozulmaz).
 *
 * Yeniden boyutlandırma zorunlu: ham avatar ~30 KB, rapor satırında 12 px görünür.
 * 300 satırlık bir dökümde ham görüntü PDF'i megabaytlara çıkarırdı; 12–56 px JPEG
 * kare başına ~1 KB'a düşer.
 */

const MAX_PARALLEL = 6;
const MAX_UNIQUE = 140;

/** Aynı URL + boyut kombinasyonu için tekrar indirmeyi engelleyen bellek içi önbellek. */
const cache = new Map<string, Promise<string | null>>();

function absolutize(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed) && !/^data:image\//i.test(trimmed)) return null;
  return trimmed;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function convert(url: string, maxPx: number): Promise<string | null> {
  let source: HTMLImageElement | ImageBitmap | null = null;
  let revoke: (() => void) | null = null;

  if (url.startsWith('data:')) {
    source = await loadImageElement(url);
  } else {
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow' });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.size || (blob.type && !/^image\//i.test(blob.type))) return null;
      if (typeof createImageBitmap === 'function') {
        source = await createImageBitmap(blob).catch(() => null);
      }
      if (!source) {
        const objectUrl = URL.createObjectURL(blob);
        revoke = () => URL.revokeObjectURL(objectUrl);
        source = await loadImageElement(objectUrl);
      }
    } catch {
      // CORS engeli, DNS hatası veya tarayıcı desteklememesi: avatar rapor dışında kalır.
      return null;
    }
  }

  if (!source) return null;
  try {
    const width = 'width' in source ? source.width : 0;
    const height = 'height' in source ? source.height : 0;
    if (!width || !height) return null;
    const scale = Math.min(1, maxPx / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(source as CanvasImageSource, 0, 0, targetW, targetH);
    // Tainted canvas'ta toDataURL SecurityError fırlatır; aşağıdaki catch null'a çevirir.
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  } finally {
    if ('close' in source && typeof source.close === 'function') source.close();
    revoke?.();
  }
}

/** Tek bir görseli data URL'e çevirir; çevrilemiyorsa `null`. Sonuç önbelleğe alınır. */
export function pdfImageDataUrl(url: string | null | undefined, maxPx = 48): Promise<string | null> {
  const abs = absolutize(url);
  if (!abs) return Promise.resolve(null);
  const size = Math.max(8, Math.min(512, Math.round(maxPx)));
  const key = `${abs}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const task = convert(abs, size).catch(() => null);
  cache.set(key, task);
  return task;
}

/**
 * Verilen URL listesi için `url → data URL` eşlemesi üretir. Yalnızca başarıyla
 * çözülenler haritaya girer; aynı URL birkaç kez geçse tek indirme yapılır.
 */
export async function resolvePdfImages(
  urls: Iterable<string | null | undefined>,
  maxPx = 48,
): Promise<Map<string, string>> {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const abs = absolutize(raw);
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
