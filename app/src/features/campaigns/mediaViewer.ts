import { useEffect, useMemo, useState } from 'react';

/**
 * Bağlantısız kampanya penceresinin tam ekran medya görüntüleyicisi.
 *
 * Yönetici "Bağlantı yok" seçtiğinde banner dokunuşu hiçbir sayfaya gitmez;
 * görsel veya video uygulama içinde tam ekran açılır. Bu küçük kasa, ızgara
 * karosunun kökteki <CampaignMediaHost /> ile haberleşmesini sağlar (tıpkı
 * web sayfası için CampaignWebHost gibi; props taşıma yok).
 */
export interface CampaignMediaState {
  id: string;
  kind: 'image' | 'video';
  title: string;
  subtitle: string | null;
  /** Görüntülenecek görsel adresi (görselde kendisi, videoda kapak resmi). */
  imageUrl: string | null;
  /** Yalnızca kind='video' iken dolu olan https video adresi. */
  videoUrl: string | null;
  /** Her açılışta artar; aynı banner tekrar dokununca oynatıcı baştan kurulur. */
  token: number;
}

let current: CampaignMediaState | null = null;
let token = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function httpsUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.startsWith('https://') ? trimmed : null;
}

/**
 * Tam ekran görüntüleyiciyi açar. Gösterilecek medya yoksa (video adresi
 * bozuk ya da görsel eksik) hiçbir şey açılmaz ve false döner.
 */
export function openCampaignMedia(input: {
  id: string;
  kind: 'image' | 'video';
  title: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
}): boolean {
  const videoUrl = httpsUrl(input.videoUrl);
  const imageUrl = httpsUrl(input.imageUrl);
  const kind = input.kind === 'video' && videoUrl ? 'video' : imageUrl ? 'image' : null;
  if (!kind) return false;
  token += 1;
  current = {
    id: input.id,
    kind,
    title: input.title,
    subtitle: input.subtitle?.trim() || null,
    imageUrl,
    videoUrl: kind === 'video' ? videoUrl : null,
    token,
  };
  emit();
  return true;
}

export function closeCampaignMedia(): void {
  if (!current) return;
  current = null;
  emit();
}

export function getCampaignMedia(): CampaignMediaState | null {
  return current;
}

export function subscribeCampaignMedia(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kökte duran ev sahibinin abonesi. */
export function useCampaignMedia(): CampaignMediaState | null {
  const [revision, setRevision] = useState(0);
  useEffect(
    () => subscribeCampaignMedia(() => setRevision((value) => value + 1)),
    []
  );
  return useMemo(() => {
    void revision;
    return current;
  }, [revision]);
}
