import { useCallback, useEffect, useRef, useState } from 'react';
import type { UploadHandle } from '@/features/media/uploadFile';
import {
  MAX_BROADCAST_MEDIA,
  uploadBroadcastAsset,
  type BroadcastAttachment,
  type BroadcastMediaAsset,
  type BroadcastMediaKind,
} from './media';

/**
 * Toplu mesaj ekleri için taslak kuyruğu.
 *
 * Seçilen her resim/video anında yüklenmeye başlar (en fazla üçü eşzamanlı);
 * öğe hazır olunca gönderim yükü üretilir. Yükleme sürerken gönderim kilitli
 * kalır; başarısız öğe kaldırılabilir veya yeniden denenebilir.
 */

export interface BroadcastDraftItem {
  id: string;
  kind: BroadcastMediaKind;
  /** Seçilen yerel dosya; küçük resim yükleme bitmeden görünür. */
  previewUri: string;
  fileName: string;
  phase: 'uploading' | 'ready' | 'error';
  /** Sıkıştırma/yükleme ilerlemesi (0–1). */
  progress: number;
  attachment: BroadcastAttachment | null;
}

interface DraftJob {
  item: BroadcastDraftItem;
  asset: BroadcastMediaAsset;
  cancelled: boolean;
  running: boolean;
  upload: UploadHandle | null;
  cancelCompress: (() => void) | null;
}

const PARALLEL_UPLOADS = 3;

export function useBroadcastMediaDraft() {
  const [items, setItems] = useState<BroadcastDraftItem[]>([]);
  const jobsRef = useRef(new Map<string, DraftJob>());
  const queueRef = useRef<string[]>([]);
  const activeRef = useRef(0);
  const mountedRef = useRef(true);
  const seqRef = useRef(0);
  const pumpRef = useRef<() => void>(() => {});

  useEffect(() => {
    mountedRef.current = true;
    const jobs = jobsRef.current;
    return () => {
      mountedRef.current = false;
      for (const job of jobs.values()) {
        job.cancelled = true;
        try {
          job.upload?.abort();
        } catch {
          // yükleme zaten bitmiş olabilir
        }
        job.cancelCompress?.();
      }
      jobs.clear();
      queueRef.current = [];
    };
  }, []);

  const patch = useCallback((id: string, changes: Partial<BroadcastDraftItem>) => {
    const job = jobsRef.current.get(id);
    if (!job) return;
    const next = { ...job.item, ...changes };
    job.item = next;
    if (!mountedRef.current) return;
    setItems((prev) => prev.map((entry) => (entry.id === id ? next : entry)));
  }, []);

  const patchProgress = useCallback(
    (id: string, ratio: number) => {
      const job = jobsRef.current.get(id);
      if (!job) return;
      const next = Math.min(1, Math.max(0, ratio));
      // Yüzde göstergesi 1 puanın altındaki değişimlerde yeniden çizilmesin.
      if (Math.abs(job.item.progress - next) < 0.01 && next < 1) return;
      patch(id, { progress: next });
    },
    [patch]
  );

  const startJob = useCallback(
    (job: DraftJob) => {
      job.running = true;
      const id = job.item.id;
      patch(id, { phase: 'uploading', progress: 0 });
      void (async () => {
        try {
          const attachment = await uploadBroadcastAsset(job.asset, {
            onProgress: (ratio) => {
              if (!job.cancelled) patchProgress(id, ratio);
            },
            onCancelReady: (cancel) => {
              job.cancelCompress = cancel;
            },
            onUploadReady: (handle) => {
              job.upload = handle;
            },
            isCancelled: () => job.cancelled,
          });
          if (job.cancelled) return;
          patch(id, { phase: 'ready', progress: 1, attachment });
        } catch {
          if (job.cancelled) return;
          patch(id, { phase: 'error', progress: 0, attachment: null });
        } finally {
          job.running = false;
          job.upload = null;
          job.cancelCompress = null;
          activeRef.current = Math.max(0, activeRef.current - 1);
          pumpRef.current();
        }
      })();
    },
    [patch, patchProgress]
  );

  const pump = useCallback(() => {
    while (activeRef.current < PARALLEL_UPLOADS) {
      const nextId = queueRef.current.find((id) => {
        const job = jobsRef.current.get(id);
        return Boolean(job && !job.cancelled && !job.running);
      });
      if (!nextId) break;
      queueRef.current = queueRef.current.filter((id) => id !== nextId);
      const job = jobsRef.current.get(nextId);
      if (!job) continue;
      activeRef.current += 1;
      startJob(job);
    }
  }, [startJob]);

  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  const addAssets = useCallback((assets: BroadcastMediaAsset[]) => {
    const room = MAX_BROADCAST_MEDIA - jobsRef.current.size;
    if (room <= 0 || assets.length === 0) return;
    const created: DraftJob[] = [];
    for (const asset of assets.slice(0, room)) {
      seqRef.current += 1;
      const id = `bmedia-${Date.now().toString(36)}-${seqRef.current}`;
      const item: BroadcastDraftItem = {
        id,
        kind: asset.kind,
        previewUri: asset.uri,
        fileName: asset.fileName,
        phase: 'uploading',
        progress: 0,
        attachment: null,
      };
      const job: DraftJob = {
        item,
        asset,
        cancelled: false,
        running: false,
        upload: null,
        cancelCompress: null,
      };
      jobsRef.current.set(id, job);
      created.push(job);
    }
    if (created.length === 0) return;
    if (mountedRef.current) setItems((prev) => [...prev, ...created.map((job) => job.item)]);
    for (const job of created) queueRef.current.push(job.item.id);
    pumpRef.current();
  }, []);

  const remove = useCallback((id: string) => {
    const job = jobsRef.current.get(id);
    if (!job) return;
    job.cancelled = true;
    try {
      job.upload?.abort();
    } catch {
      // yükleme zaten bitmiş olabilir
    }
    job.cancelCompress?.();
    queueRef.current = queueRef.current.filter((entry) => entry !== id);
    jobsRef.current.delete(id);
    if (mountedRef.current) setItems((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const retry = useCallback(
    (id: string) => {
      const job = jobsRef.current.get(id);
      if (!job || job.item.phase !== 'error' || job.running || job.cancelled) return;
      queueRef.current.push(id);
      patch(id, { phase: 'uploading', progress: 0, attachment: null });
      pumpRef.current();
    },
    [patch]
  );

  const clear = useCallback(() => {
    for (const job of jobsRef.current.values()) {
      job.cancelled = true;
      try {
        job.upload?.abort();
      } catch {
        // yükleme zaten bitmiş olabilir
      }
      job.cancelCompress?.();
    }
    jobsRef.current.clear();
    queueRef.current = [];
    if (mountedRef.current) setItems([]);
  }, []);

  const uploadingCount = items.filter((item) => item.phase === 'uploading').length;
  const failedCount = items.filter((item) => item.phase === 'error').length;
  const attachments = items.flatMap((item) =>
    item.phase === 'ready' && item.attachment ? [item.attachment] : []
  );

  return { items, attachments, uploadingCount, failedCount, addAssets, remove, retry, clear };
}
