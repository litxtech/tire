import { mediaApiFetch } from '@/services/apiClient';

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
 * Profil fotoğrafı ve medya ekleri FAZ 2'de bu servisi kullanacak.
 */
export function uploadMedia(file: MediaFile, folder?: string): Promise<UploadedMedia> {
  const form = new FormData();
  // RN'de FormData dosya nesnesi { uri, name, type } biçimindedir.
  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.contentType,
  } as unknown as Blob);
  if (folder) form.append('folder', folder);

  return mediaApiFetch<UploadedMedia>('/upload', { method: 'POST', body: form });
}
