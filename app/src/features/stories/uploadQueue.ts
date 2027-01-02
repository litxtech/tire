import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  optimizeStoryPhoto,
  optimizeStoryVideo,
} from './optimize';
import {
  normalizeDurationMs,
  normalizeSizeBytes,
  probeVideoDurationMs,
} from '@/features/media/duration';
import { createImageThumb, createVideoThumb } from '@/features/media/thumbs';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import { createStory, toStoryError } from './api';
import { markStoriesDirty } from './refreshFlag';
import { ingestOwnStory } from './store';
import type { StoryLocationInput, StoryMediaInput, StoryMediaKind, StoryOverlay } from './types';

/**
 * Hikâye yüklemesi besleme kuyruğunun kopyası değil, aynı işi hikâyeye göre
 * ayarlanmış hâlidir: dikey kırpış payı, daha düşük bit hızı ve shard
 * başına katman (metin/konum/bağlantı) taşıma farkları burada yaşar.
 * Sohbet ve besleme akışı bu modüle dokunmaz.
 */

export type StoryUploadPhase =
  | 'queued'
  | 'compressing'
  | 'uploading'
  | 'publishing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface StoryUploadJob {
  id: string;
  userId: string;
  caption: string;
  count: number;
  /** Satırdaki işaret: video yüklemesi fotoğraf yüklemesinden farklı görünür. */
  kind: StoryMediaKind;
  phase: StoryUploadPhase;
  progress: number;
  errorKey: TranslationKey | null;
  storyId: string | null;
  underReview: boolean;
  createdAt: number;
}

/** Seçim ekranından kuyruğa geçen ham dosya; feed'deki ile aynı sözlük. */
export interface StoryQueueAsset {
  id: string;
  uri: string;
  kind: StoryMediaKind;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
  /** Fotoğrafta düzenleyicide yapılan büyütme (1 = taban pencere) ve odak noktası. */
  zoom?: number | null;
  cropX?: number | null;
  cropY?: number | null;
  /** Taban pencerenin fotoğraftan aldığı oranlar (bkz. StoryPhotoCrop). */
  bw?: number | null;
  bh?: number | null;
  /** Bu parçanın üstüne basılacak katmanlar. */
  overlays: StoryOverlay[];
}

/**
 * Kuyruğun yeniden kurabileceği tam istek. Yükleme artık düzenleyici
 * ekranının içinde beklemiyor: kullanıcı paylaşır paylaşmaz uygulamada
 * gezinmeye devam ettiği için, abone ekrandan düştüğünde iş de düşmesin diye
 * girdinin kopyası burada durur ve "tekrar dene" bu kopyadan üretilir.
 */
interface StoryQueueInput {
  userId: string;
  caption: string;
  assets: StoryQueueAsset[];
  countryCode: string | null;
  location: StoryLocationInput | null;
}

interface StoryRunner {
  input: StoryQueueInput;
  assets: StoryQueueAsset[];
  caption: string;
  countryCode: string | null;
  location: StoryLocationInput | null;
  cancelled: boolean;
  finished: boolean;
  cancel: (() => void) | null;
}

const MAX_JOBS = 10;
const PHOTO_COMPRESS_CONCURRENCY = 3;
const PHOTO_UPLOAD_CONCURRENCY = 3;

/**
 * Hikâye 1080×1920 basılır. Fotoğraflar bu tuvalin içine sığdırılmış çift
 * ölçülü JPEG'e (kalite 0.82, tipik 250–500 KB), videolar uzun kenarı 1080
 * px'i aşmayan çift ölçülü MP4'e indirgenir; 0.9 Mbps ve 16 MB bütçe, 180
 * saniyelik klipti hem sunucu sınırı (40 MB) hem de tek istekli doğrudan
 * yükleme eşiği (20 MB) içinde tutar; böylece yükleme bölünmeden hızlı biter. Seçilen dosyanın
 * orijinal ölçüsü ne olursa olsun yayına çıkan medya temiz ölçülerdedir ve
 * sunucuya yüklenen dosyanın gerçek ölçüsü yazılır.
 */

let jobs: StoryUploadJob[] = [];
let pumping = false;
const runners = new Map<string, StoryRunner>();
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

function snapshot(): StoryUploadJob[] {
  return jobs;
}

function patchJob(id: string, patch: Partial<StoryUploadJob>) {
  let changed = false;
  jobs = jobs.map((job) => {
    if (job.id !== id) return job;
    changed = true;
    return { ...job, ...patch };
  });
  if (changed) emit();
}

export function useStoryUploadJobs(): StoryUploadJob[] {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * Tek bir işin sonucunu abone geri çağrısı olarak bildirir. Bileşenler durum
 * güncellemesini efekt gövdesinde değil burada yapar; böylece kuyruk ile render
 * zinciri iç içe geçmez. İş zaten sonuca ulaşmışsa geri çağrı hemen, ulaşmadıysa
 * yayında tam bir kez çalışır.
 */
export function watchStoryUpload(id: string, onSettled: (job: StoryUploadJob) => void): () => void {
  let delivered = false;
  const deliver = () => {
    if (delivered) return;
    const job = jobs.find((entry) => entry.id === id);
    if (!job || isActivePhase(job.phase)) return;
    delivered = true;
    onSettled(job);
  };
  listeners.add(deliver);
  deliver();
  return () => {
    listeners.delete(deliver);
  };
}

function isActivePhase(phase: StoryUploadPhase): boolean {
  return phase === 'queued' || phase === 'compressing' || phase === 'uploading' || phase === 'publishing';
}

export function latestUnfinishedStoryJob(list: StoryUploadJob[]): StoryUploadJob | null {
  const active = list.filter((job) => isActivePhase(job.phase));
  return active.find((job) => job.phase !== 'queued') ?? active[0] ?? null;
}

/**
 * Uyarı şeridinin işi: önce süren paylaşım, yoksa sahibinin kapatmadığı
 * başarısız iş. `done` dönmez; yayınlanan hikâye zaten şerit avatarında görünür,
 * şeridin üstünde bir de "yayınlandı" bandı taşmak olurdu.
 */
export function storyUploadBannerJob(list: StoryUploadJob[]): StoryUploadJob | null {
  return (
    list.find((job) => job.phase === 'error') ?? latestUnfinishedStoryJob(list) ?? null
  );
}

/**
 * Şerit avatarı ve uyarı şeridi için iş seçimi: önce süren iş, yoksa
 * kullanıcının henüz kapatmadığı başarısız işi. `done` burada dönmez;
 * yayınlanan hikâye zaten avatarın kendisinde görünür.
 */
export function storyUserJob(list: StoryUploadJob[], userId: string): StoryUploadJob | null {
  const own = list.filter((job) => job.userId === userId);
  return latestUnfinishedStoryJob(own) ?? own.find((job) => job.phase === 'error') ?? null;
}

/** Bir yazarın kuyruktaki tüm işleri (durum sayfası sıralı liste için). */
export function storyUserJobs(list: StoryUploadJob[], userId: string): StoryUploadJob[] {
  return list.filter((job) => job.userId === userId);
}

export function enqueueStoryUpload(input: {
  userId: string;
  caption: string;
  assets: StoryQueueAsset[];
  countryCode?: string | null;
  location?: StoryLocationInput | null;
}): string {
  const id = `story-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const normalizedCountry = input.countryCode ? input.countryCode.trim().toUpperCase() : null;
  const job: StoryUploadJob = {
    id,
    userId: input.userId,
    caption: input.caption,
    count: input.assets.length,
    kind: input.assets.some((asset) => asset.kind === 'video') ? 'video' : 'photo',
    phase: 'queued',
    progress: 0,
    errorKey: null,
    storyId: null,
    underReview: false,
    createdAt: Date.now(),
  };
  const queueInput: StoryQueueInput = {
    userId: input.userId,
    caption: input.caption,
    assets: input.assets,
    countryCode:
      normalizedCountry && /^[A-Z]{2}$/.test(normalizedCountry) ? normalizedCountry : null,
    location: input.location ?? null,
  };
  jobs = [job, ...jobs].slice(0, MAX_JOBS);
  runners.set(id, {
    input: queueInput,
    assets: queueInput.assets,
    caption: queueInput.caption,
    countryCode: queueInput.countryCode,
    location: queueInput.location,
    cancelled: false,
    finished: false,
    cancel: null,
  });
  emit();
  void pump();
  return id;
}

/**
 * Başarısız paylaşımı aynı parçalarla yeniden kuyruğa alır. Eski iş yerinden
 * silinir, böylece şeritte ve durum sayfasında tek bir satır kalır.
 */
export function retryStoryUpload(id: string): string | null {
  const runner = runners.get(id);
  if (!runner || !runner.finished) return null;
  const input = runner.input;
  const same = jobs.find((entry) => entry.id === id);
  jobs = jobs.filter((entry) => entry.id !== id);
  runners.delete(id);
  if (!same) return null;
  return enqueueStoryUpload({
    userId: input.userId,
    caption: input.caption,
    assets: input.assets.map((asset) => ({ ...asset, overlays: [...asset.overlays] })),
    countryCode: input.countryCode,
    location: input.location,
  });
}

export function cancelStoryUpload(id: string) {
  const runner = runners.get(id);
  if (!runner || runner.finished) return;
  const job = jobs.find((entry) => entry.id === id);
  // Yayın isteği gittikten sonra iptal, hikâyeyi yarım bırakabilir.
  if (job?.phase === 'publishing') return;
  runner.cancelled = true;
  runner.cancel?.();
  runner.cancel = null;
  patchJob(id, { phase: 'cancelled' });
}

export function dismissStoryUpload(id: string) {
  const job = jobs.find((entry) => entry.id === id);
  if (job && isActivePhase(job.phase)) return;
  jobs = jobs.filter((entry) => entry.id !== id);
  runners.delete(id);
  emit();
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

function thumbName(name: string): string {
  return `thumb-${name.replace(/\.[^.]+$/, '')}.jpg`;
}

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

/** Fotoğraflar paralel sıkıştırılır ve paralel yüklenir; sıra korunur. */
async function runPhotoShards(
  id: string,
  runner: StoryRunner,
  folder: string
): Promise<StoryMediaInput[] | null> {
  const total = runner.assets.length;
  const cancelled = () => runner.cancelled;
  const prepared: (StoryQueueAsset | null)[] = new Array<StoryQueueAsset | null>(total).fill(null);
  const uploaded: (StoryMediaInput | null)[] = new Array<StoryMediaInput | null>(total).fill(null);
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
    patchJob(id, { progress: Math.min(0.96, avg(compressRatios) * 0.15 + avg(uploadRatios) * 0.8) });
  };

  runner.cancel = () => {
    activeUploads.forEach((handle) => handle.abort());
    activeUploads.clear();
  };

  patchJob(id, { phase: 'compressing', progress: 0 });
  await runPool(
    total,
    PHOTO_COMPRESS_CONCURRENCY,
    async (index) => {
      const asset = runner.assets[index];
      try {
        const compressed = await optimizeStoryPhoto({
          uri: asset.uri,
          fileName: asset.fileName,
          sizeBytes: asset.sizeBytes,
          contentType: asset.contentType,
          width: asset.width,
          height: asset.height,
          zoom: asset.zoom,
          cropX: asset.cropX,
          cropY: asset.cropY,
          bw: asset.bw,
          bh: asset.bh,
        });
        if (cancelled()) return;
        prepared[index] = {
          ...asset,
          uri: compressed.uri,
          fileName: compressed.fileName,
          sizeBytes: compressed.sizeBytes,
          contentType: compressed.contentType ?? asset.contentType,
          width: compressed.width ?? asset.width,
          height: compressed.height ?? asset.height,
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
          // Şerit avatardaki önizleme bu küçük kopyayı indirir; orijinali değil.
          let thumbUrl: string | null = null;
          try {
            const thumb = await createImageThumb(asset.uri);
            if (cancelled()) return;
            const thumbHandle = uploadFileWithProgress(
              {
                uri: thumb.uri,
                name: thumbName(asset.fileName),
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
            durationMs: null,
            sizeBytes: media.size ?? asset.sizeBytes,
            overlays: runner.assets[index]?.overlays ?? [],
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
  return uploaded.filter((item): item is StoryMediaInput => item !== null);
}

async function runVideoShards(
  id: string,
  runner: StoryRunner,
  folder: string
): Promise<StoryMediaInput[] | null> {
  const total = runner.assets.length;
  const cancelled = () => runner.cancelled;
  const uploaded: StoryMediaInput[] = [];

  for (let index = 0; index < total; index += 1) {
    if (cancelled()) return null;
    const base = index / total;
    const span = 1 / total;
    let asset = runner.assets[index];

    // Süreyi sıkıştırmadan önce kaynağın kendisinden oku: seçici bazı Android
    // kliplerinde 0 verebiliyor ve sıkıştırıcı bit hızı bütçesini süreye göre
    // seçiyor. Doğru süreyle 3 dakikalık klip 16 MB bütçesine sığar ve tek
    // istekli doğrudan yükleme eşiğinin (20 MB) altında kalır; ayrıca yükleme
    // öncesi ikinci bir ölçüm yapmaya gerek kalmaz.
    if (Platform.OS !== 'web') {
      const probed = await probeVideoDurationMs(asset.uri);
      if (cancelled()) return null;
      if (probed) asset = { ...asset, durationMs: probed };
    }

    if (Platform.OS !== 'web') {
      patchJob(id, { phase: 'compressing', progress: base });
      try {
        const compressed = await optimizeStoryVideo(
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
          width: compressed.width ?? asset.width,
          height: compressed.height ?? asset.height,
        };
      } catch (caught) {
        if (cancelled()) return null;
        // 4K/H.265 gibi codec hatalarında dev dosyayı yükleyip kotayı
        // şişirmemek için yalnızca zaten küçük videolarda sıkıştırmasız devam.
        if ((asset.sizeBytes ?? 0) > 60 * 1024 * 1024) {
          throw caught instanceof DataError ? caught : new DataError('story.errors.compress');
        }
      }
    }

    if (cancelled()) return null;

    // Kaynak ölçümü alınamadıysa sıkıştırılmış dosyadan süreyi yeniden oku;
    // sunucu süreyi reddetmesin. Elimizdeki tahmin yoksa da bu değer kalır.
    if (Platform.OS !== 'web' && !(asset.durationMs && asset.durationMs > 0)) {
      const probed = await probeVideoDurationMs(asset.uri);
      if (cancelled()) return null;
      if (probed) asset = { ...asset, durationMs: probed };
    }

    patchJob(id, { phase: 'uploading' });

    // Küçük resim videoyla eşzamanlı hazırlanır; yükleme bitince bekleme olmaz.
    let thumbHandle: ReturnType<typeof uploadFileWithProgress> | null = null;
    const thumbPromise: Promise<string | null> = (async () => {
      try {
        const thumb = await createVideoThumb(asset.uri, 300);
        if (cancelled()) return null;
        const handle = uploadFileWithProgress(
          {
            uri: thumb.uri,
            name: thumbName(asset.fileName),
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

    const handle = uploadFileWithProgress(
      {
        uri: asset.uri,
        name: asset.fileName,
        contentType: asset.contentType,
        sizeBytes: asset.sizeBytes,
        rawFile: asset.rawFile,
      },
      folder,
      (ratio) => patchJob(id, { progress: base + span * (0.4 + 0.55 * ratio) })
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
      kind: 'video',
      url: media.url,
      thumbUrl,
      width: asset.width,
      height: asset.height,
      durationMs: asset.durationMs,
      sizeBytes: media.size ?? asset.sizeBytes,
      overlays: runner.assets[index]?.overlays ?? [],
    });
    patchJob(id, { progress: base + span * 0.97 });
  }

  return uploaded;
}

/**
 * Sunucunun kabul edeceği biçim. `story_media` tablosunda genişlik, yükseklik,
 * süre ve boyut alanları "null ya da pozitif" kuralıyla duruyor; 0 göndermek
 * kısıt ihlali doğuruyor ve PostgREST bu ihlali tanınmayan bir metinle
 * döndürdüğü için kullanıcı "Hikâye paylaşılamadı." dışında bir şey görmüyordu.
 * Bu yüzden ölçülemeyen değer burada alandan tamamen düşürülür.
 */
function sanitizeMediaInput(item: StoryMediaInput): StoryMediaInput {
  return {
    ...item,
    width: normalizeSizeBytes(item.width),
    height: normalizeSizeBytes(item.height),
    durationMs: item.kind === 'video' ? normalizeDurationMs(item.durationMs) : null,
    sizeBytes: normalizeSizeBytes(item.sizeBytes),
  };
}

async function runJob(job: StoryUploadJob, runner: StoryRunner) {
  const id = job.id;
  // Worker bu öneki `stories` klasör anahtarıyla eşleştirir ve yalnızca
  // sahibinin yazmasına izin verir (cloudflare/src/index.ts).
  const folder = `stories/${job.userId}`;
  const hasVideo = runner.assets.some((asset) => asset.kind === 'video');

  try {
    const media = hasVideo
      ? await runVideoShards(id, runner, folder)
      : await runPhotoShards(id, runner, folder);
    if (!media || runner.cancelled) return finishCancelled(id);
    if (media.length === 0) {
      throw new DataError('story.errors.mediaRequired');
    }
    const payload = media.map(sanitizeMediaInput);

    patchJob(id, { phase: 'publishing', progress: 0.99 });
    const created = await createStory({
      media: payload,
      caption: runner.caption.trim() || null,
      countryCode: runner.countryCode,
      location: runner.location,
    });

    // Şerit hemen güncellenir: sunucudan dönüşü beklemek, yayın sonrası
    // ekranda boşluk hissi yaratırdı.
    const now = new Date().toISOString();
    ingestOwnStory({
      userId: job.userId,
      username: '',
      avatarUrl: null,
      storyCount: 1,
      segmentCount: payload.length,
      unreadCount: 1,
      viewedByMe: false,
      latestStoryId: created.id,
      firstStoryId: created.id,
      previewThumbUrl: payload[0]?.thumbUrl ?? payload[0]?.url ?? null,
      previewKind: payload[0]?.kind ?? 'photo',
      latestAt: now,
      totalMs: payload.reduce((sum, item) => sum + (item.durationMs ?? 6000), 0),
    });
    markStoriesDirty();
    patchJob(id, {
      phase: 'done',
      progress: 1,
      storyId: created.id,
      underReview: created.status === 'under_review',
    });
  } catch (caught) {
    if (runner.cancelled || (caught instanceof DataError && caught.messageKey === 'feed.errors.cancelled')) {
      return finishCancelled(id);
    }
    const key =
      caught instanceof DataError
        ? caught.messageKey
        : toStoryError(caught, 'story.errors.create').messageKey;
    // Kuyruk sessizdir: hata yalnızca işin üstüne yazılırdı, ham sebebi ise
    // hiçbir yerde görünmüyordu. Anahtar tek başına "paylaşılamadı" demek
    // olduğundan geliştirme yapılarında gerçek sebep konsola bırakılır.
    if (__DEV__) console.warn('[story] upload failed', key, caught);
    patchJob(id, { phase: 'error', errorKey: key });
  } finally {
    runner.finished = true;
    runner.cancel = null;
  }
}
