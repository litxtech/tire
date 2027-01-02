import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { env } from '@/config/env';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { UploadedMedia } from './upload';

type FileSystemModule = typeof import('expo-file-system');
let fileSystemModule: FileSystemModule | null | undefined;

/**
 * Native modül yokken paketi hiç `require` etmeyiz: Metro, modül başlatma
 * hatasını try/catch'e rağmen fatal olarak bildiriyor.
 */
function fileSystem(): FileSystemModule | null {
  if (Platform.OS === 'web') return null;
  if (fileSystemModule !== undefined) return fileSystemModule;
  try {
    if (requireOptionalNativeModule('FileSystem') == null) {
      fileSystemModule = null;
      return null;
    }
    fileSystemModule = require('expo-file-system') as FileSystemModule;
  } catch {
    fileSystemModule = null;
  }
  return fileSystemModule;
}

export interface UploadHandle {
  promise: Promise<UploadedMedia>;
  abort: () => void;
}

export interface UploadFileInput {
  uri: string;
  name: string;
  contentType: string;
  sizeBytes: number | null;
  rawFile?: unknown;
}

/**
 * Worker tek istekte ~100 MB alabildiği için parçalı yol yalnızca gerçekten
 * büyük dosyalara ayrılır. Eşik, sohbet videosunun çıktı bütçesini (16 MB) ve
 * hızlı yol sınırını (20 MB) tek istekte kapsayacak şekilde seçildi; böylece
 * init → parçalar → complete turu çoğu gönderimde hiç yapılmaz.
 */
const DIRECT_UPLOAD_MAX = 20 * 1024 * 1024;
const CHUNK_BYTES = 8 * 1024 * 1024;
/** Parçalar sırayla değil, eşzamanlı gönderilir; büyük videolarda süreyi kısaltır. */
const PARALLEL_PARTS = 4;

/**
 * Gövde olarak tam buffer'ı ver.
 *
 * Yerel dosyadan okunan `Uint8Array` bazen daha büyük bir tamponun penceresi
 * olur (byteOffset > 0). `xhr.send()` ArrayBuffer'i olduğu gibi gönderdiği için
 * pencereyi değil bütün tamponu taşır; parça ya yanlış uzunlukta ya da yanlış
 * veriyle varır ve R2 birleştirmede etag uyuşmazlığı verir. Pencere zaten
 * tamponun kendisiyse kopyalama yapılmaz.
 */
function exactBuffer(bytes: Uint8Array): ArrayBuffer {
  const own =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? bytes
      : new Uint8Array(bytes);
  return own.buffer as ArrayBuffer;
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new DataError('errors.sessionRequired');
  return token;
}

function uploadErrorFrom(status: number, responseText: string, contentType: string): DataError {
  let body: { error?: string } = {};
  try {
    body = JSON.parse(responseText) as typeof body;
  } catch {
    // yanıt JSON değil
  }
  const message = (body.error ?? '').toLowerCase();
  if (status === 413 || message.includes('size') || message.includes('büyük')) {
    return new DataError(
      contentType === 'application/pdf'
        ? 'messages.pdfTooLarge'
        : contentType.startsWith('video/')
          ? 'feed.errors.videoTooLarge'
          : 'feed.errors.imageTooLarge'
    );
  }
  if (message.includes('type')) return new DataError('feed.errors.unsupportedType');
  if (status === 401) return new DataError('errors.sessionRequired');
  return new DataError('feed.errors.upload');
}

interface MultipartInit {
  key: string;
  uploadId: string;
  partSize: number;
}

interface MultipartPart {
  partNumber: number;
  etag: string;
}

function uploadChunked(
  file: UploadFileInput,
  folder: string,
  onProgress?: (ratio: number) => void
): UploadHandle {
  let aborted = false;
  // Aynı anda uçuşta olan parçalar; iptalde hepsi birlikte durdurulur.
  const activeParts = new Set<XMLHttpRequest>();
  let abortRemote: (() => void) | null = null;

  const promise = (async () => {
    const token = await accessToken();
    const fs = fileSystem();
    if (!fs) throw new DataError('feed.errors.upload');
    const local = new fs.File(file.uri);
    const handle = local.open();
    const total = handle.size ?? file.sizeBytes;
    if (!total || total <= 0) {
      handle.close();
      throw new DataError('feed.errors.upload');
    }

    const authHeaders = { authorization: `Bearer ${token}` };
    const initRes = await fetch(`${env.mediaApiUrl}/upload/init`, {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ name: file.name, contentType: file.contentType, size: total, folder }),
    });
    if (!initRes.ok) throw uploadErrorFrom(initRes.status, await initRes.text(), file.contentType);
    const init = (await initRes.json()) as MultipartInit;

    abortRemote = () => {
      void (async () => {
        try {
          const abortToken = await accessToken();
          await fetch(`${env.mediaApiUrl}/upload/abort`, {
            method: 'POST',
            headers: { authorization: `Bearer ${abortToken}`, 'content-type': 'application/json' },
            body: JSON.stringify({ key: init.key, uploadId: init.uploadId }),
          });
        } catch {
          // İptal isteği başarısız olsa da yerel yükleme durur.
        }
      })();
    };

    const parts: MultipartPart[] = [];
    const tasks = new Set<Promise<void>>();
    let sent = 0;
    let partNumber = 1;
    let failure: unknown = null;

    const isCancelled = (error: unknown) =>
      error instanceof DataError && error.messageKey === 'feed.errors.cancelled';

    // Tek bir parçayı yükler; hataları `failure` üzerinden raporlar ki
    // eşzamanlı görevlerden biri patladığında diğerleri askıda kalmasın.
    const uploadPart = (bytes: Uint8Array, number: number) => {
      const task = (async () => {
        try {
          if (aborted) throw new DataError('feed.errors.cancelled');
          // Uzun yüklemelerde oturum jetonu yenilenmiş olabilir; her parçada tazele.
          const partToken = await accessToken();
          const xhr = new XMLHttpRequest();
          activeParts.add(xhr);
          try {
            const part = await new Promise<MultipartPart>((resolve, reject) => {
              xhr.open(
                'POST',
                `${env.mediaApiUrl}/upload/part?key=${encodeURIComponent(init.key)}&uploadId=${encodeURIComponent(init.uploadId)}&part=${number}`
              );
              xhr.setRequestHeader('authorization', `Bearer ${partToken}`);
              xhr.setRequestHeader('content-type', 'application/octet-stream');
              xhr.onload = () => {
                try {
                  const body = JSON.parse(xhr.responseText) as MultipartPart & { error?: string };
                  if (xhr.status >= 200 && xhr.status < 300 && body.etag) resolve(body);
                  else reject(new DataError('feed.errors.upload'));
                } catch {
                  reject(new DataError('feed.errors.upload'));
                }
              };
              xhr.onerror = () => reject(new DataError('errors.network'));
              xhr.onabort = () => reject(new DataError('feed.errors.cancelled'));
              xhr.send(exactBuffer(bytes));
            });
            parts.push(part);
            sent += bytes.byteLength;
            onProgress?.(Math.min(0.99, sent / total));
          } finally {
            activeParts.delete(xhr);
          }
        } catch (error) {
          if (failure == null || (!isCancelled(failure) && isCancelled(error))) {
            failure = error;
          }
        }
      })();
      const tracked = task.finally(() => tasks.delete(tracked));
      tasks.add(tracked);
    };

    try {
      for (;;) {
        if (failure) throw failure;
        if (aborted) throw new DataError('feed.errors.cancelled');
        // Uçuştaki parça sayısı sınıra ulaştıysa birinin bitmesini bekle.
        while (tasks.size >= PARALLEL_PARTS) await Promise.race(tasks);
        if (failure) throw failure;
        const bytes = await handle.readBytes(CHUNK_BYTES);
        if (bytes.byteLength === 0) break;
        uploadPart(bytes, partNumber);
        partNumber += 1;
      }

      await Promise.all(tasks);
      if (failure) throw failure;
      if (aborted) throw new DataError('feed.errors.cancelled');

      const completeToken = await accessToken();
      const completeRes = await fetch(`${env.mediaApiUrl}/upload/complete`, {
        method: 'POST',
        headers: { authorization: `Bearer ${completeToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          key: init.key,
          uploadId: init.uploadId,
          parts: parts.sort((a, b) => a.partNumber - b.partNumber),
        }),
      });
      if (!completeRes.ok) throw new DataError('feed.errors.upload');
      const media = (await completeRes.json()) as UploadedMedia;
      onProgress?.(1);
      return media;
    } catch (error) {
      // Yarım kalan parçaları ve sunucudaki oturumu temizle.
      aborted = true;
      activeParts.forEach((xhr) => {
        try {
          xhr.abort();
        } catch {
          // istek zaten bitmiş olabilir
        }
      });
      await Promise.allSettled([...tasks]);
      abortRemote?.();
      throw error;
    } finally {
      handle.close();
    }
  })();

  return {
    promise,
    abort: () => {
      if (aborted) return;
      aborted = true;
      activeParts.forEach((xhr) => {
        try {
          xhr.abort();
        } catch {
          // istek zaten bitmiş olabilir
        }
      });
      abortRemote?.();
    },
  };
}

/**
 * Boyut bilinen büyük dosyalarda parçalı, diğerlerinde tek istekli yükleme.
 *
 * Parçalı yolun tek zorunluluğu `expo-file-system` ile dosyayı dilimleyebilmek.
 * Native taraf beklenmedik bir şekilde patlarsa (dosya açılamaz, API farklıdır)
 * hata `DataError` değildi ve kullanıcıya hiçbir şey söylemeyen bir
 * "paylaşılamadı" mesajı olarak dönüyordu. Worker tek istekte ~100 MB
 * alabildiği için böyle bir sürprizde tek istekli yola düşmek yüklemeyi
 * kurtarıyor; gerçek bir sunucu cevabı (`DataError`) ise denenmeden yukarı
 * taşınır.
 */
export function uploadFileWithProgress(
  file: UploadFileInput,
  folder: string,
  onProgress?: (ratio: number) => void
): UploadHandle {
  const needsChunks =
    fileSystem() !== null &&
    !file.rawFile &&
    (file.sizeBytes ?? 0) > DIRECT_UPLOAD_MAX;
  if (!needsChunks) return uploadDirect(file, folder, onProgress);

  let active = uploadChunked(file, folder, onProgress);
  let cancelled = false;
  const promise = active.promise.catch(async (error) => {
    if (cancelled || error instanceof DataError) throw error;
    if (__DEV__) console.warn('[upload] chunked path failed, retrying as a single request', error);
    onProgress?.(0);
    active = uploadDirect(file, folder, onProgress);
    return active.promise;
  });

  return {
    promise,
    abort: () => {
      cancelled = true;
      active.abort();
    },
  };
}

/** Worker'ın dosya anahtarı için ASCII bir ad üretir; görünen ad ayrıca taşınır. */
function storageSafeName(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/[\\/:*?"<>|]/g, '_').trim();
  return ascii || `upload-${Date.now()}`;
}

async function readLocalBytes(uri: string): Promise<Uint8Array | null> {
  const fs = fileSystem();
  if (!fs) return null;
  try {
    return await new fs.File(uri).bytes();
  } catch {
    return null;
  }
}

/** Medya yüklemesini ilerleme ve iptal desteğiyle Worker'a gönderir. */
export function uploadDirect(
  file: { uri: string; name: string; contentType: string; rawFile?: unknown },
  folder: string,
  onProgress?: (ratio: number) => void
): UploadHandle {
  const xhr = new XMLHttpRequest();
  let aborted = false;

  const promise = (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new DataError('errors.sessionRequired');

    // Native'de FormData yerine ham gövde gönderilir: Expo'nun ağ denetçisi
    // multipart akışını bazı sürümlerde erken kapatıyor ve yükleme %0'da
    // takılıyordu. Worker ham gövdeyi `x-file-name` başlığıyla zaten kabul ediyor.
    const bytes = file.rawFile || Platform.OS === 'web' ? null : await readLocalBytes(file.uri);

    return await new Promise<UploadedMedia>((resolve, reject) => {
      xhr.open('POST', `${env.mediaApiUrl}/upload`);
      xhr.timeout = 180_000;
      xhr.setRequestHeader('authorization', `Bearer ${token}`);
      if (bytes) {
        xhr.setRequestHeader('content-type', file.contentType);
        xhr.setRequestHeader('x-file-name', storageSafeName(file.name));
        xhr.setRequestHeader('x-folder', folder);
      }
      xhr.upload.onprogress = (event) => {
        if (onProgress && event.lengthComputable && event.total > 0) {
          onProgress(Math.min(0.99, event.loaded / event.total));
        }
      };
      xhr.onload = () => {
        let body: { error?: string } & Partial<UploadedMedia> = {};
        try {
          body = JSON.parse(xhr.responseText) as typeof body;
        } catch {
          // yanıt JSON değil
        }
        if (xhr.status >= 200 && xhr.status < 300 && (body.url || body.key)) {
          onProgress?.(1);
          resolve({ ...(body as UploadedMedia), url: body.url ?? '' });
          return;
        }
        const message = (body.error ?? '').toLowerCase();
        if (xhr.status === 413 || message.includes('size')) {
          reject(
            new DataError(
              file.contentType === 'application/pdf'
                ? 'messages.pdfTooLarge'
                : file.contentType.startsWith('video/')
                  ? 'feed.errors.videoTooLarge'
                  : 'feed.errors.imageTooLarge'
            )
          );
        } else if (message.includes('type')) {
          reject(new DataError('feed.errors.unsupportedType'));
        } else if (xhr.status === 401) {
          reject(new DataError('errors.sessionRequired'));
        } else {
          reject(new DataError('feed.errors.upload'));
        }
      };
      xhr.onerror = () => reject(new DataError('errors.network'));
      xhr.ontimeout = () => reject(new DataError('errors.network'));
      xhr.onabort = () => {
        aborted = true;
        reject(new DataError('feed.errors.cancelled'));
      };

      if (bytes) {
        xhr.send(exactBuffer(bytes));
        return;
      }

      const form = new FormData();
      if (file.rawFile) {
        form.append('file', file.rawFile as Blob, file.name);
      } else {
        form.append('file', { uri: file.uri, name: file.name, type: file.contentType } as unknown as Blob);
      }
      form.append('folder', folder);
      xhr.send(form);
    });
  })();

  return {
    promise,
    abort: () => {
      if (aborted) return;
      aborted = true;
      try {
        xhr.abort();
      } catch {
        // zaten bitmiş olabilir
      }
    },
  };
}
