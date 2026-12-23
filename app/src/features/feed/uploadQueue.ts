import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { createFeedPost, toFeedError } from './api';
import { compressImage, compressVideo } from '@/features/media/compress';
import { createImageThumb, createVideoThumb } from '@/features/media/thumbs';
import { markFeedDirty } from './refreshFlag';
import type { FeedMediaInput } from './types';
import { uploadFileWithProgress } from '@/features/media/uploadFile';

export type UploadPhase =
  | 'queued'
  | 'compressing'
  | 'uploading'
  | 'publishing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface UploadJob {
  id: string;
  userId: string;
  caption: string;
  countryCode: string | null;
  kind: 'video' | 'photos';
  count: number;
  phase: UploadPhase;
  progress: number;
  errorKey: TranslationKey | null;
  postId: string | null;
  underReview: boolean;
  createdAt: number;
}

export interface QueueAsset {
  id: string;
  uri: string;
  kind: 'photo' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
}

interface Runner {
  assets: QueueAsset[];
  cancelled: boolean;
  finished: boolean;
  cancel: (() => void) | null;
}

const MAX_JOBS = 20;

let jobs: UploadJob[] = [];
let pumping = false;
const runners = new Map<string, Runner>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): UploadJob[] {
  return jobs;
}

function patchJob(id: string, patch: Partial<UploadJob>) {
  let changed = false;
  jobs = jobs.map((job) => {
    if (job.id !== id) return job;
    changed = true;
    return { ...job, ...patch };
  });
  if (changed) emit();
}

export function useUploadJobs(): UploadJob[] {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Ülke galerisi için yalnızca tamamlanan yüklemelerin kimliğini izler. */
export function useCountryUploadDoneVersion(countryCode: string): string {
  return useSyncExternalStore(
    subscribe,
    () =>
      jobs
        .filter((job) => job.countryCode === countryCode && job.phase === 'done')
        .map((job) => `${job.id}:${job.postId ?? ''}`)
        .join('|'),
    () => ''
  );
}

function isActivePhase(phase: UploadPhase): boolean {
  return phase === 'queued' || phase === 'compressing' || phase === 'uploading' || phase === 'publishing';
}

export function activeUploadCount(list: UploadJob[]): number {
  return list.filter((job) => isActivePhase(job.phase)).length;
}

export function latestUnfinishedJob(list: UploadJob[]): UploadJob | null {
  const active = list.filter((job) => isActivePhase(job.phase));
  return active.find((job) => job.phase !== 'queued') ?? active[0] ?? null;
}

export function latestProblemJob(list: UploadJob[]): UploadJob | null {
  return list.find((job) => job.phase === 'error') ?? null;
}

export function enqueueFeedPost(input: {
  userId: string;
  caption: string;
  assets: QueueAsset[];
  countryCode?: string | null;
}): string {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const normalizedCountry = input.countryCode ? input.countryCode.trim().toUpperCase() : null;
  const job: UploadJob = {
    id,
    userId: input.userId,
    caption: input.caption,
    countryCode:
      normalizedCountry && /^[A-Z]{2}$/.test(normalizedCountry) ? normalizedCountry : null,
    kind: input.assets.some((asset) => asset.kind === 'video') ? 'video' : 'photos',
    count: input.assets.length,
    phase: 'queued',
    progress: 0,
    errorKey: null,
    postId: null,
    underReview: false,
    createdAt: Date.now(),
  };
  jobs = [job, ...jobs].slice(0, MAX_JOBS);
  runners.set(id, { assets: input.assets, cancelled: false, finished: false, cancel: null });
  emit();
  void pump();
  return id;
}

export function cancelUploadJob(id: string) {
  const runner = runners.get(id);
  if (!runner || runner.finished) return;
  const job = jobs.find((entry) => entry.id === id);
  // Yayın isteği sunucuya gittikten sonra iptal, gönderiyi yarım bırakabilir.
  if (job?.phase === 'publishing') return;
  runner.cancelled = true;
  runner.cancel?.();
  runner.cancel = null;
  patchJob(id, { phase: 'cancelled' });
}

export function dismissUploadJob(id: string) {
  const job = jobs.find((entry) => entry.id === id);
  if (job && isActivePhase(job.phase)) return;
  jobs = jobs.filter((entry) => entry.id !== id);
  runners.delete(id);
  emit();
}

export function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      const next = jobs.find((job) => job.phase === 'queued');
      if (!next) break;
      const runner = runners.get(next.id);
      if (!runner || runner.cancelled) {
        patchJob(next.id, { phase: 'cancelled' });
        continue;
      }
      await runJob(next, runner);
    }
  } finally {
    pumping = false;
  }
}

function finishCancelled(id: string) {
  patchJob(id, { phase: 'cancelled', errorKey: null });
}

function contentTypeForName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'mov':
      return 'video/quicktime';
    case 'webm':
      return 'video/webm';
    case 'm4v':
      return 'video/x-m4v';
    case '3gp':
      return 'video/3gpp';
    default:
      return 'video/mp4';
  }
}

// Besleme yüklemesi hız odaklı ayarlanır: fotoğraflar 1600 px / 0.74 kalite,
// videolar 720p / ~1.6 Mbps ve 16 MB çıktı bütçesi. Böylece yükleme hem kısa
// sürer hem de boyut sınırına takılmadan sunucuya ulaşır.
const FEED_IMAGE_TUNING = { maxDimension: 1600, quality: 0.74 };
const FEED_VIDEO_TUNING = {
  maxDimension: 1280,
  targetBitrate: 1_600_000,
  maxOutputBytes: 16 * 1024 * 1024,
};
const PHOTO_COMPRESS_CONCURRENCY = 3;
const PHOTO_UPLOAD_CONCURRENCY = 4;

async function runPool(
  count: number,
  limit: number,
  worker: (index: number) => Promise<void>,
  shouldStop: () => boolean
) {
  let cursor = 0;
  const workers = Math.min(limit, count);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (;;) {
        if (shouldStop()) return;
        const index = cursor;
        cursor += 1;
        if (index >= count) return;
        await worker(index);
      }
    })
  );
}

async function runPhotoJob(job: UploadJob, runner: Runner, folder: string): Promise<FeedMediaInput[] | null> {
  const id = job.id;
  const total = runner.assets.length;
  const cancelled = () => runner.cancelled;
  const prepared: (QueueAsset | null)[] = new Array<QueueAsset | null>(total).fill(null);
  const uploaded: (FeedMediaInput | null)[] = new Array<FeedMediaInput | null>(total).fill(null);
  const compressRatios = new Array<number>(total).fill(0);
  const uploadRatios = new Array<number>(total).fill(0);
  const activeUploads = new Set<{ abort: () => void }>();
  let failure: unknown = null;
  let lastReport = 0;

  const reportProgress = (force = false) => {
    if (cancelled()) return;
    const now = Date.now();
    if (!force && now - lastReport < 100) return;
    lastReport = now;
    const avg = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
    const progress = Math.min(0.96, avg(compressRatios) * 0.15 + avg(uploadRatios) * 0.8);
    patchJob(id, { progress });
  };

  // İptal, o anda uçuşta olan tüm yükleme isteklerini durdurur.
  runner.cancel = () => {
    activeUploads.forEach((handle) => handle.abort());
    activeUploads.clear();
  };

  // 1) Fotoğrafları paralel sıkıştır (en fazla 3 eşzamanlı iş).
  patchJob(id, { phase: 'compressing', progress: 0 });
  await runPool(
    total,
    PHOTO_COMPRESS_CONCURRENCY,
    async (index) => {
      const asset = runner.assets[index];
      try {
        const compressed = await compressImage(
          {
            uri: asset.uri,
            fileName: asset.fileName,
            sizeBytes: asset.sizeBytes,
            contentType: asset.contentType,
          },
          FEED_IMAGE_TUNING
        );
        if (cancelled()) return;
        prepared[index] = {
          ...asset,
          uri: compressed.uri,
          fileName: compressed.fileName,
          sizeBytes: compressed.sizeBytes,
          contentType: compressed.contentType ?? asset.contentType,
        };
        compressRatios[index] = 1;
        reportProgress();
      } catch (caught) {
        if (!failure) failure = caught;
      }
    },
    () => cancelled() || failure !== null
  );
  if (cancelled()) return null;
  if (failure) throw failure;

  // 2) Sıkıştırılan fotoğrafları paralel yükle (en fazla 4 eşzamanlı istek).
  patchJob(id, { phase: 'uploading' });
  await runPool(
    total,
    PHOTO_UPLOAD_CONCURRENCY,
    async (index) => {
      const asset = prepared[index];
      if (!asset) return;
      try {
        const handle = uploadFileWithProgress(
          {
            uri: asset.uri,
            name: asset.fileName,
            contentType: asset.contentType,
            sizeBytes: asset.sizeBytes,
            rawFile: asset.rawFile,
          },
          folder,
          (ratio) => {
            uploadRatios[index] = Math.max(0, Math.min(1, ratio));
            reportProgress();
          }
        );
        activeUploads.add(handle);
        if (cancelled()) {
          handle.abort();
          activeUploads.delete(handle);
          return;
        }
        try {
          const media = await handle.promise;
          if (cancelled()) return;
          uploadRatios[index] = 1;
          reportProgress(true);
          // Izgara kartları tam boy fotoğrafı değil bu küçük kopyayı indirir.
          let thumbUrl: string | null = null;
          try {
            const thumb = await createImageThumb(asset.uri);
            if (cancelled()) return;
            const thumbHandle = uploadFileWithProgress(
              {
                uri: thumb.uri,
                name: `thumb-${asset.fileName.replace(/\.[^.]+$/, '')}.jpg`,
                contentType: thumb.contentType,
                sizeBytes: null,
              },
              folder
            );
            activeUploads.add(thumbHandle);
            if (cancelled()) {
              thumbHandle.abort();
              activeUploads.delete(thumbHandle);
              return;
            }
            try {
              thumbUrl = (await thumbHandle.promise).url;
            } finally {
              activeUploads.delete(thumbHandle);
            }
          } catch {
            thumbUrl = null;
          }
          if (cancelled()) return;
          uploaded[index] = {
            kind: 'photo',
            url: media.url,
            thumbUrl,
            width: asset.width,
            height: asset.height,
            durationMs: asset.durationMs,
            sizeBytes: media.size ?? asset.sizeBytes,
          };
        } finally {
          activeUploads.delete(handle);
        }
      } catch (caught) {
        if (!cancelled() && !failure) failure = caught;
      }
    },
    () => cancelled() || failure !== null
  );
  if (cancelled()) return null;
  if (failure) throw failure;
  return uploaded.filter((item): item is FeedMediaInput => item !== null);
}

async function runVideoJob(job: UploadJob, runner: Runner, folder: string): Promise<FeedMediaInput[] | null> {
  const id = job.id;
  const total = runner.assets.length;
  const cancelled = () => runner.cancelled;
  const uploaded: FeedMediaInput[] = [];

  for (let index = 0; index < total; index += 1) {
    if (cancelled()) return null;
    const base = index / total;
    const span = 1 / total;
    let asset = runner.assets[index];

    if (Platform.OS !== 'web') {
      patchJob(id, { phase: 'compressing', progress: base });
      try {
        const compressed = await compressVideo(
          {
            uri: asset.uri,
            fileName: asset.fileName,
            sizeBytes: asset.sizeBytes,
            contentType: asset.contentType,
            width: asset.width,
            height: asset.height,
            durationMs: asset.durationMs,
          },
          (ratio) => patchJob(id, { progress: base + span * 0.4 * ratio }),
          (cancel) => {
            runner.cancel = cancel;
          },
          FEED_VIDEO_TUNING
        );
        asset = {
          ...asset,
          uri: compressed.uri,
          fileName: compressed.fileName,
          sizeBytes: compressed.sizeBytes,
          contentType: contentTypeForName(compressed.fileName),
        };
      } catch (caught) {
        if (cancelled()) return null;
        // 4K/H.265 gibi codec hatalarında dev dosyayı yükleyip faturayı şişirmemek için
        // yalnızca zaten küçük videolarda sıkıştırmasız devam edilir.
        if ((asset.sizeBytes ?? 0) > 80 * 1024 * 1024) {
          throw caught instanceof DataError ? caught : new DataError('feed.errors.compress');
        }
      }
    }

    if (cancelled()) return null;
    patchJob(id, { phase: 'uploading' });

    // Videonun küçük resmi, video yüklenirken eşzamanlı hazırlanıp gönderilir;
    // böylece yükleme bittikten sonra ekstra bekleme olmaz.
    let thumbHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
    const thumbPromise: Promise<string | null> | null = (async () => {
      try {
        const thumb = await createVideoThumb(asset.uri, 300);
        if (cancelled()) return null;
        const handle = uploadFileWithProgress(
          {
            uri: thumb.uri,
            name: `thumb-${asset.fileName.replace(/\.[^.]+$/, '')}.jpg`,
            contentType: thumb.contentType,
            sizeBytes: null,
          },
          folder
        );
        thumbHandle = handle;
        if (cancelled()) {
          handle.abort();
          return null;
        }
        return (await handle.promise).url;
      } catch {
        return null;
      }
    })();

    const uploadBase = 0.4;
    const uploadSpan = 0.5;
    const handle = uploadFileWithProgress(
      {
        uri: asset.uri,
        name: asset.fileName,
        contentType: asset.contentType,
        sizeBytes: asset.sizeBytes,
        rawFile: asset.rawFile,
      },
      folder,
      (ratio) => patchJob(id, { progress: base + span * (uploadBase + uploadSpan * ratio) })
    );
    runner.cancel = () => {
      handle.abort();
      thumbHandle?.abort();
    };
    const media = await handle.promise;
    const thumbUrl = await thumbPromise;
    runner.cancel = null;
    if (cancelled()) return null;

    uploaded.push({
      kind: asset.kind,
      url: media.url,
      thumbUrl,
      width: asset.width,
      height: asset.height,
      durationMs: asset.durationMs,
      sizeBytes: media.size ?? asset.sizeBytes,
    });
    patchJob(id, { progress: base + span * 0.95 });
  }

  return uploaded;
}

async function runJob(job: UploadJob, runner: Runner) {
  const id = job.id;
  const folder = `avatars/${job.userId}`;
  const hasVideo = runner.assets.some((asset) => asset.kind === 'video');

  try {
    const uploaded = hasVideo
      ? await runVideoJob(job, runner, folder)
      : await runPhotoJob(job, runner, folder);
    if (!uploaded || runner.cancelled) return finishCancelled(id);

    patchJob(id, { phase: 'publishing', progress: 0.99 });
    const created = await createFeedPost(job.caption, uploaded, job.countryCode);
    markFeedDirty();
    patchJob(id, {
      phase: 'done',
      progress: 1,
      postId: created.id,
      underReview: created.status === 'under_review',
    });
  } catch (caught) {
    if (runner.cancelled || (caught instanceof DataError && caught.messageKey === 'feed.errors.cancelled')) {
      return finishCancelled(id);
    }
    const key = caught instanceof DataError ? caught.messageKey : toFeedError(caught, 'feed.errors.upload').messageKey;
    patchJob(id, { phase: 'error', errorKey: key });
  } finally {
    runner.finished = true;
    runner.cancel = null;
  }
}
