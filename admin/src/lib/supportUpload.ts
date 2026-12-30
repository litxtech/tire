import { supabase } from './supabase';
import type { SupportAttachment } from './command';

/**
 * Destek yanıtına eklenen resim/video yüklemesi.
 *
 * Dosyalar uygulama içi sohbetle aynı kaptan geçer (`folder: 'chat'`), böylece
 * kullanıcı tarafı da aynı bağlantıyı açabilir ve moderasyon kuralları tek yerde
 * kalır. Medya işçisi yöneticinin Supabase erişim jetonuyla konuşur; panelde
 * ayrı bir anahtar tutulmaz.
 */

const MEDIA_API_URL = (
  import.meta.env.VITE_MEDIA_API_URL?.trim() || 'https://tire.litxtech.com'
).replace(/\/+$/, '');

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];

export const SUPPORT_FILE_ACCEPT = [...IMAGE_TYPES, ...VIDEO_TYPES].join(',');
export const MAX_SUPPORT_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_SUPPORT_VIDEO_BYTES = 120 * 1024 * 1024;
export const MAX_SUPPORT_ATTACHMENTS = 4;

export function supportFileTypeError(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type) && !VIDEO_TYPES.includes(file.type)) {
    return 'Yalnızca JPEG, PNG, WebP resmi veya MP4, MOV, WebM videosu eklenebilir.';
  }
  const limit = IMAGE_TYPES.includes(file.type) ? MAX_SUPPORT_IMAGE_BYTES : MAX_SUPPORT_VIDEO_BYTES;
  if (file.size > limit) {
    return `Dosya çok büyük. Sınır ${Math.round(limit / 1024 / 1024)} MB.`;
  }
  return null;
}

/** Ek boyutları sunucuda doğrulanır; okunamazsa null bırakılır ve gönderim sürer. */
function readDimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  const url = URL.createObjectURL(file);
  const isVideo = file.type.startsWith('video');
  return new Promise((resolve) => {
    let settled = false;
    const done = (width: number | null, height: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    const timer = window.setTimeout(() => done(null, null), 4000);
    if (isVideo) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        done(video.videoWidth || null, video.videoHeight || null);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        done(null, null);
      };
      video.src = url;
      return;
    }
    const image = new Image();
    image.onload = () => {
      window.clearTimeout(timer);
      done(image.naturalWidth || null, image.naturalHeight || null);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      done(null, null);
    };
    image.src = url;
  });
}

export async function uploadSupportFile(file: File): Promise<SupportAttachment> {
  const invalid = supportFileTypeError(file);
  if (invalid) throw new Error(invalid);

  const { data, error } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error('Oturum süresi doldu, yeniden giriş yapın.');

  const form = new FormData();
  form.append('file', file, file.name);
  form.append('folder', 'chat');

  const response = await fetch(`${MEDIA_API_URL}/upload`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}` },
    body: form,
  });

  let payload: { url?: string; key?: string; error?: string } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.url || !payload?.key) {
    throw new Error(payload?.error ?? 'Ek yüklenemedi, tekrar deneyin.');
  }

  const { width, height } = await readDimensions(file);
  return {
    kind: file.type.startsWith('video') ? 'video' : 'image',
    url: payload.url,
    file_name: file.name.slice(0, 160),
    width,
    height,
  };
}
