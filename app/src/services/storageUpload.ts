import { env } from '@/config/env';

/** Storage'a doğrudan XHR ile yüklemede fırlatılan hata; `status` ağ hatasında null olur. */
export class StorageUploadError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'StorageUploadError';
    this.status = status;
  }
}

function reasonFrom(status: number, responseText: string): string {
  let reason = `storage_${status}`;
  try {
    const payload = JSON.parse(responseText || '{}') as { message?: string; error?: string };
    if (payload.message || payload.error) reason = String(payload.message ?? payload.error);
  } catch {
    // yanıt JSON değilse durum koduyla devam et
  }
  return reason;
}

/**
 * Baytları Supabase Storage'a (`POST /storage/v1/object/<bucket>/<path>`)
 * kimlik doğrulamalı XHR ile yükler. Expo SDK 58'in global fetch'i ArrayBuffer
 * gövdesinde bazı cihazlarda takılabildiği için XHR + zaman aşımı kullanılır;
 * hata kullanıcıya hemen dönsün.
 */
export function uploadStorageBytes(
  bucket: string,
  path: string,
  bytes: Uint8Array,
  contentType: string,
  token: string
): Promise<void> {
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const baseUrl = env.supabaseUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/storage/v1/object/${bucket}/${path}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 90000;
    xhr.responseType = 'text';
    xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', env.supabaseKey);
    xhr.setRequestHeader('content-type', contentType);
    xhr.setRequestHeader('cache-control', 'max-age=3600');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      reject(new StorageUploadError(reasonFrom(xhr.status, xhr.responseText), xhr.status));
    };
    xhr.onerror = () => reject(new StorageUploadError('network_error'));
    xhr.ontimeout = () => reject(new StorageUploadError('upload_timeout'));
    xhr.onabort = () => reject(new StorageUploadError('upload_aborted'));
    xhr.send(body);
  });
}
