import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { isFeatureEnabledSync } from '@/features/featureControls';
import { mediaApiFetch } from '@/services/apiClient';

/**
 * Mesaj bağlantısının önizleme metadata'sı (başlık, açıklama, görsel).
 *
 * Sayfayı aygıt değil Worker açar: `GET /link/preview`. Böylece kullanıcının IP
 * adresi paylaşılan siteye görünmez ve CDN'lerin istemci isteklerini bot sayıp
 * 403 dönmesi önlenir. Worker'da da isolate önbelleği var; istemci tarafındaki
 * bu kata ek olarak aygıt yeniden başladığında kartlar hemen görünsün diye
 * sonuçlar AsyncStorage'a da yazılır.
 *
 * Metadata gelmezse kart hiç çizilmez; bağlantı tıklanabilir kalır.
 */

export interface LinkPreview {
  href: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
}

interface WorkerLinkPreview {
  url?: string | null;
  final_url?: string | null;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  site_name?: string | null;
  favicon?: string | null;
  reason?: string | null;
}

interface Entry {
  preview: LinkPreview | null;
  /** Başarılı sonuçlar uzun, boş sonuçlar kısa süre tutulur. */
  expiresAt: number;
  requested: boolean;
}

const STORAGE_KEY = 'sigo.link-previews.v1';
const READY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMPTY_TTL_MS = 30 * 60 * 1000;
const PERSIST_LIMIT = 60;
const PERSIST_DEBOUNCE_MS = 1_500;

const entries = new Map<string, Entry>();
const listeners = new Set<(href: string) => void>();
let hydrated = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function emit(href: string): void {
  for (const listener of [...listeners]) listener(href);
}

function readEntry(href: string): Entry | undefined {
  const entry = entries.get(href);
  if (!entry) return undefined;
  if (entry.expiresAt > Date.now()) return entry;
  entries.delete(href);
  return undefined;
}

function textOf(value: string | null | undefined, limit: number): string | null {
  const value2 = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!value2) return null;
  return value2.length > limit ? `${value2.slice(0, limit - 1).trimEnd()}…` : value2;
}

function imageUrlOf(value: string | null | undefined): string | null {
  const url = typeof value === 'string' ? value.trim() : '';
  // expo-image uzak SVG'yi çözemez; kart görseli olarak işe yaramaz.
  if (!/^https:\/\/\S+$/i.test(url)) return null;
  if (/\.svg([?#]|$)/i.test(url)) return null;
  return url.length <= 2048 ? url : null;
}

function faviconUrlOf(value: string | null | undefined): string | null {
  const url = typeof value === 'string' ? value.trim() : '';
  return /^https?:\/\/\S+$/i.test(url) && url.length <= 2048 ? url : null;
}

function mapPreview(href: string, row: WorkerLinkPreview | null): LinkPreview | null {
  if (!row) return null;
  const title = textOf(row.title, 180);
  const description = textOf(row.description, 320);
  const image = imageUrlOf(row.image);
  const siteName = textOf(row.site_name, 60);
  // Üç alan boşsa kart çizilecek bir şey yok: bağlantı yine tıklanabilir.
  if (!title && !description && !image) return null;
  return {
    href,
    title,
    description,
    image,
    siteName,
    favicon: faviconUrlOf(row.favicon),
  };
}

function persistSoon(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const rows: Record<string, LinkPreview> = {};
    const now = Date.now();
    for (const [href, entry] of [...entries].reverse()) {
      if (!entry.preview || entry.expiresAt <= now) continue;
      rows[href] = entry.preview;
      if (Object.keys(rows).length >= PERSIST_LIMIT) break;
    }
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rows)).catch(() => undefined);
  }, PERSIST_DEBOUNCE_MS);
}

/** Kalıcı önizlemeler ilk kullanımda bir kez yüklenir. */
function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  void (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, LinkPreview>;
      if (!parsed || typeof parsed !== 'object') return;
      let touched = false;
      for (const [href, preview] of Object.entries(parsed)) {
        if (!preview || typeof preview !== 'object' || entries.has(href)) continue;
        entries.set(href, { preview, expiresAt: Date.now() + READY_TTL_MS, requested: true });
        touched = true;
      }
      if (touched) for (const href of Object.keys(parsed)) emit(href);
    } catch {
      // bozuk önbellek yok sayılır
    }
  })();
}

/**
 * Bağlantı metadata'sını ister. Aynı adres için tek istek gider; yanıt yoksa
 * kısa süreli "boş" kaydı bırakılır ki her yeniden çizimde ağa çıkılmasın.
 */
export function requestLinkPreview(href: string): void {
  hydrate();
  if (!isFeatureEnabledSync('chat.link_preview')) return;
  const current = readEntry(href);
  if (current?.requested) return;
  entries.set(href, { preview: current?.preview ?? null, expiresAt: Date.now() + EMPTY_TTL_MS, requested: true });

  void (async () => {
    try {
      const row = await mediaApiFetch<WorkerLinkPreview>(
        `/link/preview?u=${encodeURIComponent(href)}`
      );
      const preview = mapPreview(href, row);
      entries.set(href, {
        preview,
        expiresAt: Date.now() + (preview ? READY_TTL_MS : EMPTY_TTL_MS),
        requested: true,
      });
      if (preview) persistSoon();
    } catch {
      // Worker henüz bu uç noktayı sunmuyorsa ya da adres kapalıysa sessiz kal:
      // bağlantı yine tıklanabilir, yalnızca kart çizilmez.
      entries.set(href, { preview: null, expiresAt: Date.now() + EMPTY_TTL_MS, requested: true });
    }
    emit(href);
  })();
}

export function getLinkPreview(href: string): LinkPreview | null {
  hydrate();
  return readEntry(href)?.preview ?? null;
}

export function subscribeLinkPreview(listener: (href: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Balon içindeki kartın abonesi: metadata geldiğinde yalnız o kart yeniden çizilir. */
export function useLinkPreview(href: string | null): LinkPreview | null {
  const key = href ?? '';
  const subscribe = useCallback(
    (onChange: () => void): (() => void) =>
      subscribeLinkPreview((changed) => {
        if (changed === key) onChange();
      }),
    [key]
  );
  const preview = useSyncExternalStore(subscribe, () => (key ? getLinkPreview(key) : null));

  useEffect(() => {
    if (!key) return;
    requestLinkPreview(key);
  }, [key]);

  return preview;
}
