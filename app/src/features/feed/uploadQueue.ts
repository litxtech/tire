import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { createFeedPost, toFeedError } from './api';
import { compressImage, compressVideo } from '@/features/media/compress';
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

export function enqueueFeedPost(input: { userId: string; caption: string; assets: QueueAsset[] }): string {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const job: UploadJob = {
    id,
    userId: input.userId,
    caption: input.caption,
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

async function runJob(job: UploadJob, runner: Runner) {
  const id = job.id;
  const folder = `avatars/${job.userId}`;
  const cancelled = () => runner.cancelled;
  const total = runner.assets.length;
  const uploaded: FeedMediaInput[] = [];

  try {
    for (let index = 0; index < total; index += 1) {
      if (cancelled()) return finishCancelled(id);
      const base = index / total;
      const span = 1 / total;
      let asset = runner.assets[index];

      if (asset.kind === 'video' && Platform.OS !== 'web') {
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
            }
          );
          asset = {
            ...asset,
            uri: compressed.uri,
            fileName: compressed.fileName,
            sizeBytes: compressed.sizeBytes,
            contentType: contentTypeForName(compressed.fileName),
          };
        } catch (caught) {
          if (cancelled()) return finishCancelled(id);
          // 4K/H.265 gibi codec hatalarında dev dosyayı yükleyip faturayı şişirmemek için
          // yalnızca zaten küçük videolarda sıkıştırmasız devam edilir.
          if ((asset.sizeBytes ?? 0) > 80 * 1024 * 1024) {
            throw caught instanceof DataError ? caught : new DataError('feed.errors.compress');
          }
        }
      }

      // Fotoğraflar da yüklemeden önce 2048 px JPEG'e indirilir: on karelik bir
      // gönderi onlarca MB yerine birkaç MB olur ve çok daha hızlı iletilir.
      if (asset.kind === 'photo' && Platform.OS !== 'web') {
        patchJob(id, { phase: 'compressing', progress: base });
        const compressed = await compressImage({
          uri: asset.uri,
          fileName: asset.fileName,
          sizeBytes: asset.sizeBytes,
          contentType: asset.contentType,
        });
        asset = {
          ...asset,
          uri: compressed.uri,
          fileName: compressed.fileName,
          sizeBytes: compressed.sizeBytes,
          contentType: compressed.contentType ?? asset.contentType,
        };
      }

      if (cancelled()) return finishCancelled(id);
      patchJob(id, { phase: 'uploading' });

      // Videonun küçük resmi, video yüklenirken eşzamanlı hazırlanıp gönderilir;
      // böylece yükleme bittikten sonra ekstra bekleme olmaz.
      let thumbHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
      const thumbPromise: Promise<string | null> | null =
        asset.kind === 'video'
          ? (async () => {
              try {
                const thumb = await getThumbnailAsync(asset.uri, { time: 300, quality: 60 });
                if (cancelled()) return null;
                const handle = uploadFileWithProgress(
                  {
                    uri: thumb.uri,
                    name: `thumb-${asset.fileName.replace(/\.[^.]+$/, '')}.jpg`,
                    contentType: 'image/jpeg',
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
            })()
          : null;

      const uploadBase = asset.kind === 'video' ? 0.4 : 0;
      const uploadSpan = asset.kind === 'video' ? 0.5 : 0.9;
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
      const thumbUrl = thumbPromise ? await thumbPromise : null;
      runner.cancel = null;
      if (cancelled()) return finishCancelled(id);

      uploaded.push({
        kind: asset.kind,
        url: media.url,
        thumbUrl,
        width: asset.width,
        height: asset.height,
        durationMs: asset.durationMs,
        sizeBytes: media.size ?? asset.sizeBytes,
      });
      patchJob(id, { progress: base + span });
    }

    if (cancelled()) return finishCancelled(id);
    patchJob(id, { phase: 'publishing', progress: 0.99 });
    const created = await createFeedPost(job.caption, uploaded);
    markFeedDirty();
    patchJob(id, {
      phase: 'done',
      progress: 1,
      postId: created.id,
      underReview: created.status === 'under_review',
    });
  } catch (caught) {
    if (cancelled() || (caught instanceof DataError && caught.messageKey === 'feed.errors.cancelled')) {
      return finishCancelled(id);
    }
    const key = caught instanceof DataError ? caught.messageKey : toFeedError(caught, 'feed.errors.upload').messageKey;
    patchJob(id, { phase: 'error', errorKey: key });
  } finally {
    runner.finished = true;
    runner.cancel = null;
  }
}
