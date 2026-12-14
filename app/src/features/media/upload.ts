import { env } from '@/config/env';
import { ApiError } from '@/services/errors';
import { supabase } from '@/services/supabase';

export interface MediaFile {
  /** Yerel dosya URI'si (ör. expo-image-picker sonucu). */
  uri: string;
  name: string;
  contentType: string;
}

export interface UploadedMedia {
  key: string;
  size: number;
  contentType: string;
  /** Herkese açık okuma adresi (r2.dev). */
  url: string;
}

/**
 * Cloudflare R2'ye dosya yükler (Worker üzerinden `POST /upload`).
 * Profil fotoğrafı ve medya ekleri bu servisi kullanır.
 *
 * Not: Expo SDK 58'de global `fetch` artık `expo/fetch`'tir ve React Native'in
 * `{ uri, name, type }` FormData parçalarını desteklemez ("Unsupported
 * FormDataPart implementation" hatası). XHR ise dosyayı diskten akıtarak
 * gönderir ve bu biçimi destekler; büyük videolarda belleği şişirmez.
 */
export async function uploadMedia(file: MediaFile, folder?: string): Promise<UploadedMedia> {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new ApiError('errors.sessionRequired', 401);

  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.contentType,
  } as unknown as Blob);
  if (folder) form.append('folder', folder);

  return await new Promise<UploadedMedia>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${env.mediaApiUrl}/upload`);
    xhr.setRequestHeader('authorization', `Bearer ${accessToken}`);
    xhr.onload = () => {
      let body: (Partial<UploadedMedia> & { error?: string }) | null = null;
      try {
        body = JSON.parse(xhr.responseText) as Partial<UploadedMedia> & { error?: string };
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.url && body.key) {
        resolve(body as UploadedMedia);
        return;
      }
      reject(new ApiError(body?.error ?? 'errors.unknown', xhr.status));
    };
    xhr.onerror = () => reject(new ApiError('errors.network'));
    xhr.send(form);
  });
}
