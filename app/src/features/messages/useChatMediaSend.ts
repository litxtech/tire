import { useCallback, useEffect, useRef, useState } from 'react';
import { compressImage, compressVideo, type CompressResult } from '@/features/media/compress';
import { uploadFileWithProgress, type UploadHandle } from '@/features/media/uploadFile';
import type { UploadedMedia } from '@/features/media/upload';
import { createViewOncePreview } from './viewOnce';

export type ChatMediaKind = 'image' | 'video';
export const MAX_CHAT_MEDIA = 20;
/**
 * Aynı anda sıkıştırılan/yüklenen medya sayısı. Üçlü eşzamanlılık 20 fotoğrafı
 * saniyeler içinde bitirir; daha fazlası cihazı ve ağı tıkar, arayüz akıcılığını
 * düşürür. Kalanlar sıraya girer ve ilerlemeleri yine canlı gösterilir.
 */
const PARALLEL_TRANSFERS = 3;

export interface ChatMediaAsset {
  kind: ChatMediaKind;
  uri: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  width?: number;
  height?: number;
  durationMs?: number;
  /** Tek kullanımlık (view once) fotoğraf/video olarak gönderilecek. */
  viewOnce?: boolean;
}

export interface ChatMediaDestination {
  kind: ChatMediaKind;
  url: string;
  storageKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  durationMs?: number;
  width?: number;
  height?: number;
  /** Tek kullanımlık (view once) olarak gönderilecek. */
  viewOnce?: boolean;
  /** Tek kullanımlık kartta gösterilecek bulanık önizleme (data URI). */
  preview?: string;
}

export interface ChatMediaGroupDestination {
  kind: ChatMediaKind;
  attachments: ChatMediaDestination[];
  body: string | null;
  replyToId: string | null;
}

/**
 * `compressing` = Hazırlanıyor, `uploading` = Yükleniyor,
 * `sending` = gönderim sırası bekliyor/gönderiliyor, `sent` = Gönderildi,
 * `error` = Başarısız.
 */
export type ChatMediaPhase = 'compressing' | 'uploading' | 'sending' | 'sent' | 'error';

export interface PendingChatMedia {
  id: string;
  groupId: string;
  kind: ChatMediaKind;
  phase: ChatMediaPhase;
  /** Sıkıştırma/yükleme ilerlemesi (0–1). */
  progress: number;
  fileName: string;
  /** Seçilen yerel dosya; küçük resim yükleme bitmeden görünür. */
  previewUri: string;
  durationMs?: number;
  /** Hata ayıklama için teknik ayrıntı; kullanıcıya gösterilmez. */
  errorDetail: string | null;
}

/**
 * Sohbete özel hız ayarları: görsel 1440 px/0.70 JPEG'e, video 648p/1.5 Mbps'e
 * indirilir. Böylece yükleme boyutu belirgin küçülür ve mesaj saniyeler içinde
 * karşı tarafa ulaşır (besleme yüklemelerinin 720p standardı değişmez).
 */
const CHAT_IMAGE = { maxDimension: 1440, quality: 0.7 } as const;
const CHAT_VIDEO = {
  maxDimension: 1152,
  targetBitrate: 1_500_000,
  maxOutputBytes: 16 * 1024 * 1024,
} as const;

interface MediaJob {
  id: string;
  groupId: string;
  asset: ChatMediaAsset;
  phase: ChatMediaPhase;
  progress: number;
  compressed: CompressResult | null;
  preview: string | null;
  uploaded: UploadedMedia | null;
  errorDetail: string | null;
  cancelled: boolean;
  running: boolean;
  cancelCompress: (() => void) | null;
  upload: UploadHandle | null;
}

interface MediaGroup {
  id: string;
  kind: ChatMediaKind;
  body: string | null;
  replyToId: string | null;
  jobs: MediaJob[];
  sending: boolean;
}

function toPending(job: MediaJob): PendingChatMedia {
  return {
    id: job.id,
    groupId: job.groupId,
    kind: job.asset.kind,
    phase: job.phase,
    progress: job.progress,
    fileName: job.asset.fileName,
    previewUri: job.asset.uri,
    durationMs: job.asset.durationMs,
    errorDetail: job.errorDetail,
  };
}

/**
 * Çoklu medya gönderim hattı: seçilen her fotoğraf/video cihazda sıkıştırılır,
 * en fazla üçü eşzamanlı yüklenir ve hepsi hazır olunca tek mesaj grubu olarak
 * gönderilir. Bir öğe başarısız olsa da diğerleri durmaz; başarısız öğe
 * yüklenmişse yeniden yükleme yapılmadan yalnızca mesaj yeniden denenir.
 */
export function useChatMediaSend(
  sendGroup: (destination: ChatMediaGroupDestination) => Promise<void>
) {
  const [pending, setPending] = useState<PendingChatMedia[]>([]);
  const groupsRef = useRef(new Map<string, MediaGroup>());
  const mountedRef = useRef(true);
  const sendRef = useRef(sendGroup);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const activeTransfersRef = useRef(0);
  const waitersRef = useRef<(() => void)[]>([]);

  useEffect(() => {
    sendRef.current = sendGroup;
  }, [sendGroup]);

  useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    const groups = groupsRef.current;
    return () => {
      mountedRef.current = false;
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      for (const group of groups.values()) {
        for (const job of group.jobs) {
          job.cancelled = true;
          try {
            job.upload?.abort();
          } catch {
            // yükleme zaten bitmiş olabilir
          }
          job.cancelCompress?.();
        }
      }
      groups.clear();
    };
  }, []);

  const patch = useCallback((job: MediaJob, changes: Partial<MediaJob>) => {
    Object.assign(job, changes);
    if (!mountedRef.current) return;
    const snapshot = toPending(job);
    setPending((prev) => prev.map((item) => (item.id === job.id ? snapshot : item)));
  }, []);

  const patchProgress = useCallback(
    (job: MediaJob, ratio: number) => {
      const next = Math.min(1, Math.max(0, ratio));
      // Yüzde göstergesi 1 puanın altındaki değişimlerde yeniden çizilmesin.
      if (Math.abs(job.progress - next) < 0.01 && next < 1) return;
      patch(job, { progress: next });
    },
    [patch]
  );

  const acquire = useCallback((): Promise<() => void> => {
    const makeRelease = (): (() => void) => {
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activeTransfersRef.current = Math.max(0, activeTransfersRef.current - 1);
        const next = waitersRef.current.shift();
        if (next) next();
      };
    };

    if (activeTransfersRef.current < PARALLEL_TRANSFERS) {
      activeTransfersRef.current += 1;
      return Promise.resolve(makeRelease());
    }
    return new Promise((resolve) => {
      waitersRef.current.push(() => {
        activeTransfersRef.current += 1;
        resolve(makeRelease());
      });
    });
  }, []);

  const removePending = useCallback((jobId: string) => {
    if (!mountedRef.current) return;
    setPending((prev) => prev.filter((item) => item.id !== jobId));
  }, []);

  const finishGroup = useCallback(
    async (group: MediaGroup) => {
      if (group.sending) return;
      const busy = group.jobs.some(
        (job) => job.running || job.phase === 'compressing' || job.phase === 'uploading'
      );
      if (busy) return;

      const batch = group.jobs.filter((job) => job.uploaded && job.phase === 'sending');
      if (batch.length === 0) return;

      group.sending = true;
      const destinations: ChatMediaDestination[] = batch.map((job) => ({
        kind: job.asset.kind,
        url: job.uploaded?.url ?? '',
        storageKey: job.uploaded?.key ?? '',
        fileName: job.compressed?.fileName ?? job.asset.fileName,
        contentType:
          job.compressed?.contentType ?? job.asset.contentType,
        sizeBytes: job.uploaded?.size ?? job.compressed?.sizeBytes ?? null,
        durationMs: job.asset.kind === 'video' ? job.asset.durationMs : undefined,
        width: job.asset.width,
        height: job.asset.height,
        viewOnce: job.asset.viewOnce || undefined,
        preview: job.preview ?? undefined,
      }));

      try {
        await sendRef.current({
          kind: group.kind,
          attachments: destinations,
          body: group.body,
          replyToId: group.replyToId,
        });
        for (const job of batch) {
          patch(job, { phase: 'sent', errorDetail: null });
          const timer = setTimeout(() => {
            timersRef.current.delete(timer);
            const current = groupsRef.current.get(group.id);
            if (!current || !current.jobs.includes(job) || job.phase !== 'sent') return;
            current.jobs = current.jobs.filter((entry) => entry.id !== job.id);
            removePending(job.id);
            if (current.jobs.length === 0) groupsRef.current.delete(current.id);
          }, 1600);
          timersRef.current.add(timer);
        }
      } catch (error) {
        const detail = __DEV__ && error instanceof Error ? error.message : null;
        for (const job of batch) {
          patch(job, { phase: 'error', errorDetail: detail });
        }
      } finally {
        group.sending = false;
      }
    },
    [patch, removePending]
  );

  const processJob = useCallback(
    async (group: MediaGroup, job: MediaJob) => {
      if (job.cancelled || job.running) return;
      job.running = true;
      const release = await acquire();
      if (job.cancelled || !groupsRef.current.has(group.id)) {
        job.running = false;
        release();
        void finishGroup(group);
        return;
      }

      try {
        if (!job.compressed) {
          patch(job, { phase: 'compressing', progress: 0, errorDetail: null });
          const source = {
            uri: job.asset.uri,
            fileName: job.asset.fileName,
            sizeBytes: job.asset.sizeBytes,
            contentType: job.asset.contentType,
            width: job.asset.width,
            height: job.asset.height,
            durationMs: job.asset.durationMs,
          };
          if (job.asset.kind === 'video') {
            try {
              job.compressed = await compressVideo(
                source,
                (ratio) => {
                  if (!job.cancelled) patchProgress(job, ratio);
                },
                (cancel) => {
                  job.cancelCompress = cancel;
                },
                CHAT_VIDEO
              );
            } catch (error) {
              if (job.cancelled) throw error;
              // Sıkıştırıcı bu videoyu işleyemiyorsa orijinal dosya gönderilir.
              job.compressed = {
                uri: job.asset.uri,
                fileName: job.asset.fileName,
                sizeBytes: job.asset.sizeBytes,
                contentType: job.asset.contentType,
              };
            }
          } else {
            job.compressed = await compressImage(source, CHAT_IMAGE);
          }
          job.cancelCompress = null;
          if (job.cancelled) return;
        }

        // Tek kullanımlık kartın bulanık karesi sıkıştırılmış dosyadan üretilir;
        // URL değildir, yalnızca 24 px JPEG base64'tür ve yüklemeden önce hazırdır.
        if (job.asset.viewOnce && !job.preview && job.compressed) {
          job.preview = await createViewOncePreview(job.asset.kind, job.compressed.uri);
          if (job.cancelled) return;
        }

        if (!job.uploaded) {
          patch(job, { phase: 'uploading', progress: 0 });
          const handle = uploadFileWithProgress(
            {
              uri: job.compressed.uri,
              name: job.compressed.fileName,
              contentType: job.compressed.contentType ?? job.asset.contentType,
              sizeBytes: job.compressed.sizeBytes,
            },
            'chat',
            (ratio) => {
              if (!job.cancelled) patchProgress(job, ratio);
            }
          );
          job.upload = handle;
          const uploaded = await handle.promise;
          job.upload = null;
          if (job.cancelled) return;
          job.uploaded = uploaded;
        }

        // Yükleme bitti; grup arkadaşları da bitince tek mesajda gönderilecek.
        patch(job, { phase: 'sending', progress: 1, errorDetail: null });
      } catch (error) {
        job.upload = null;
        job.cancelCompress = null;
        if (!job.cancelled) {
          patch(job, {
            phase: 'error',
            errorDetail: __DEV__ && error instanceof Error ? error.message : null,
          });
        }
      } finally {
        job.running = false;
        release();
        void finishGroup(group);
      }
    },
    [acquire, finishGroup, patch, patchProgress]
  );

  const start = useCallback(
    (assets: ChatMediaAsset[], replyToId: string | null = null) => {
      if (assets.length === 0) return;
      const groupId = `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const jobs: MediaJob[] = assets.slice(0, MAX_CHAT_MEDIA).map((asset, index) => ({
        id: `${groupId}-${index}`,
        groupId,
        asset,
        phase: 'compressing',
        progress: 0,
        compressed: null,
        preview: null,
        uploaded: null,
        errorDetail: null,
        cancelled: false,
        running: false,
        cancelCompress: null,
        upload: null,
      }));
      const group: MediaGroup = {
        id: groupId,
        kind: assets.some((asset) => asset.kind === 'image') ? 'image' : 'video',
        body: null,
        replyToId,
        jobs,
        sending: false,
      };
      groupsRef.current.set(groupId, group);
      if (mountedRef.current) {
        setPending((prev) => [...prev, ...jobs.map(toPending)]);
      }
      for (const job of jobs) void processJob(group, job);
    },
    [processJob]
  );

  const retry = useCallback(
    (id: string) => {
      for (const group of groupsRef.current.values()) {
        const job = group.jobs.find((entry) => entry.id === id);
        if (!job || job.phase !== 'error') return;
        job.cancelled = false;
        job.errorDetail = null;
        if (job.uploaded) {
          patch(job, { phase: 'sending', progress: 1 });
          void finishGroup(group);
        } else {
          patch(job, { phase: 'compressing', progress: 0 });
          void processJob(group, job);
        }
        return;
      }
    },
    [finishGroup, patch, processJob]
  );

  const cancel = useCallback(
    (id: string) => {
      for (const group of groupsRef.current.values()) {
        const job = group.jobs.find((entry) => entry.id === id);
        if (!job) return;
        job.cancelled = true;
        try {
          job.upload?.abort();
        } catch {
          // yükleme zaten bitmiş olabilir
        }
        job.cancelCompress?.();
        group.jobs = group.jobs.filter((entry) => entry.id !== job.id);
        removePending(job.id);
        if (group.jobs.length === 0) {
          groupsRef.current.delete(group.id);
        } else {
          void finishGroup(group);
        }
        return;
      }
    },
    [finishGroup, removePending]
  );

  /** Devam edenleri iptal eder, tamamlanan/başarısız şerit kayıtlarını temizler. */
  const dismissAll = useCallback(() => {
    for (const group of groupsRef.current.values()) {
      for (const job of group.jobs) {
        job.cancelled = true;
        try {
          job.upload?.abort();
        } catch {
          // yükleme zaten bitmiş olabilir
        }
        job.cancelCompress?.();
      }
    }
    groupsRef.current.clear();
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    if (mountedRef.current) setPending([]);
  }, []);

  const busy = pending.some(
    (item) => item.phase === 'compressing' || item.phase === 'uploading' || item.phase === 'sending'
  );

  return { pending, busy, start, retry, cancel, dismissAll };
}
