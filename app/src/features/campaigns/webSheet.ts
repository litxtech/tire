import { useEffect, useMemo, useState } from 'react';

/**
 * Kampanya bannerlarının web hedefleri HARİCİ tarayıcıda değil, uygulama
 * içindeki alttan açılan sayfada açılır. Bu küçük kasa, ızgara/pano bileşeninin
 * kökteki <CampaignWebHost /> ile haberleşmesini sağlar (props taşıma yok).
 */
export interface CampaignWebSheetState {
  url: string;
  /** Sayfanın üstünde gösterilen kampanya adı; boşsa adresin alan adı gösterilir. */
  title: string | null;
  /** Her açışta artar; aynı adrese tekrar dokununca WebView baştan yüklenir. */
  token: number;
}

let current: CampaignWebSheetState | null = null;
let token = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openCampaignWebSheet(url: string, title?: string | null): void {
  if (!url) return;
  token += 1;
  current = { url, title: title?.trim() || null, token };
  emit();
}

export function closeCampaignWebSheet(): void {
  if (!current) return;
  current = null;
  emit();
}

export function getCampaignWebSheet(): CampaignWebSheetState | null {
  return current;
}

export function subscribeCampaignWebSheet(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kökte duran ev sahibinin abonesi. */
export function useCampaignWebSheet(): CampaignWebSheetState | null {
  const [revision, setRevision] = useState(0);
  useEffect(
    () => subscribeCampaignWebSheet(() => setRevision((value) => value + 1)),
    []
  );
  return useMemo(() => {
    void revision;
    return current;
  }, [revision]);
}
