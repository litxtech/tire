import type { StoryOverlay, StoryTextAlign } from './types';
import { TEXT_PALETTE } from './textTools';

/**
 * Katman matematiği. Konum her zaman 0..1 biriminde tutulur: piksel
 * yazsakta cihaz değiştince kayardı, birim yazınca aynı görselde aynı yere
 * düşer. Sürükleme de bu yüzden kutu boyutuna bölünerek birime çevrilir.
 */

/** Düzenleyicide her katmanın istemci tarafında bir kimliği olur. */
export interface EditableOverlay {
  key: string;
  overlay: StoryOverlay;
}

/** Renk seçici paleti tek yerde tanımlıdır (textTools); eski adıyla dışa açılır. */
export const TEXT_COLORS: readonly string[] = TEXT_PALETTE;

export const DEFAULT_TEXT_SIZE = 20;
/** İki parmakla ölçeklenen metnin sınırları; sunucu da aynı aralığa kırpar. */
export const TEXT_MIN_SIZE = 12;
export const TEXT_MAX_SIZE = 140;

export function clampTextSize(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TEXT_SIZE;
  return Math.round(Math.min(TEXT_MAX_SIZE, Math.max(TEXT_MIN_SIZE, value)));
}

let counter = 0;

export function newOverlayKey(): string {
  counter += 1;
  return `ov-${Date.now().toString(36)}-${counter}`;
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

export function makeTextOverlay(
  text: string,
  x = 0.5,
  y = 0.5,
  options?: { size?: number; color?: string; bg?: string | null; align?: StoryTextAlign }
): StoryOverlay {
  return {
    t: 'text',
    text,
    x: clampUnit(x),
    y: clampUnit(y),
    s: options?.size ?? DEFAULT_TEXT_SIZE,
    c: options?.color ?? '#FFFFFF',
    bg: options?.bg ?? null,
    align: options?.align ?? 'center',
  };
}

export function makeLocationOverlay(
  label: string,
  lat: number | null,
  lng: number | null,
  x = 0.5,
  y = 0.09
): StoryOverlay {
  return { t: 'location', label, lat, lng, x: clampUnit(x), y: clampUnit(y) };
}

export function makeLinkOverlay(url: string, label: string, x = 0.5, y = 0.82): StoryOverlay {
  return { t: 'link', url, label, x: clampUnit(x), y: clampUnit(y) };
}

/** Mağaza rozetleri tek çıkartmadır; ölçek medya kutusu genişliğinin oranıdır. */
export const STORE_MIN_SCALE = 0.25;
export const STORE_MAX_SCALE = 0.95;
export const STORE_DEFAULT_SCALE = 0.72;

export function clampStoreScale(value: number): number {
  if (!Number.isFinite(value)) return STORE_DEFAULT_SCALE;
  return Math.min(STORE_MAX_SCALE, Math.max(STORE_MIN_SCALE, value));
}

export function makeStoreOverlay(
  x = 0.5,
  y = 0.62,
  s = STORE_DEFAULT_SCALE
): StoryOverlay {
  return { t: 'store', x: clampUnit(x), y: clampUnit(y), s: clampStoreScale(s) };
}

/**
 * "Ara" düğmesi: genişlik oranı medya kutusuna göre ölçeklenir. Dakika ya da
 * ücret katmana yazılmaz; aramada hikâye sahibinin profilindeki dakika başı
 * coin (`profiles.price_per_minute`) geçerlidir.
 */
export const CALL_MIN_SCALE = 0.3;
export const CALL_MAX_SCALE = 0.95;
export const CALL_DEFAULT_SCALE = 0.55;

export function clampCallScale(value: number): number {
  if (!Number.isFinite(value)) return CALL_DEFAULT_SCALE;
  return Math.min(CALL_MAX_SCALE, Math.max(CALL_MIN_SCALE, value));
}

export function makeCallOverlay(
  x = 0.5,
  y = 0.72,
  options?: { scale?: number }
): StoryOverlay {
  return {
    t: 'call',
    x: clampUnit(x),
    y: clampUnit(y),
    s: clampCallScale(options?.scale ?? CALL_DEFAULT_SCALE),
  };
}

/** Katmanı kopyalayıp yeni birim konuma taşır; mutasyon yapmaz. */
export function moveOverlay(overlay: StoryOverlay, x: number, y: number): StoryOverlay {
  return { ...overlay, x: clampUnit(x), y: clampUnit(y) };
}

/**
 * Parmağın altındaki bağlama noktası. Metin/konum/etiket ortalanmış
 * basıldığı için katmanın kendisi de merkez kabul edilir; sürükleme
 * başlarken parmak ofseti korunur ki nesne "yakalanmış" hissi versin.
 */
export interface OverlayAnchor {
  x: number;
  y: number;
}

export function anchorFromPoint(
  point: { pageX: number; pageY: number },
  origin: { x: number; y: number },
  box: { width: number; height: number }
): OverlayAnchor {
  return {
    x: clampUnit((point.pageX - origin.x) / Math.max(1, box.width)),
    y: clampUnit((point.pageY - origin.y) / Math.max(1, box.height)),
  };
}

export function anchorDelta(
  anchor: OverlayAnchor,
  dxPixels: number,
  dyPixels: number,
  box: { width: number; height: number }
): OverlayAnchor {
  return {
    x: clampUnit(anchor.x + dxPixels / Math.max(1, box.width)),
    y: clampUnit(anchor.y + dyPixels / Math.max(1, box.height)),
  };
}

/** Sunucu 16 katmana izin verir; düzenleyici aynı sınırı önceden uygular. */
export const MAX_OVERLAYS = 16;

export const MAX_TEXT_LENGTH = 500;

export const MAX_LINK_LABEL = 60;

export const MAX_LOCATION_LABEL = 96;

/** Yalnızca https; şema taklitlerini (hTTps:// gibi) de küçük harfe çevirir. */
export function normalizeLinkUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value) ? value : `https://${value}`;
  const lowered = withScheme.replace(/^https:\/\//i, 'https://');
  if (!lowered.startsWith('https://')) return null;
  if (lowered.length > 2048) return null;
  const host = lowered.slice(8).split(/[/?#]/)[0];
  if (!host || !host.includes('.')) return null;
  return lowered;
}

export function overlayText(overlay: StoryOverlay): string {
  return overlay.t === 'text' ? overlay.text : '';
}

/**
 * Medyanın ekranda kapladığı dikdörtgen. Katmanlar 0..1 biriminde *medyanın
 * kendi kutusuna* göre saklandığı için izleyici ve düzenleyici aynı hesabı
 * kullanmak zorundadır; aksi halde aynı katman iki ekranda farklı yere düşerdi.
 */
export interface MediaRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function mediaRectFor(
  media: { width: number | null; height: number | null },
  screen: { width: number; height: number }
): MediaRect {
  const naturalW = media.width ?? 0;
  const naturalH = media.height ?? 0;
  if (screen.width <= 0 || screen.height <= 0 || naturalW <= 0 || naturalH <= 0) {
    return { x: 0, y: 0, width: screen.width, height: screen.height };
  }
  const scale = Math.min(screen.width / naturalW, screen.height / naturalH);
  const width = naturalW * scale;
  const height = naturalH * scale;
  return {
    x: (screen.width - width) / 2,
    y: (screen.height - height) / 2,
    width,
    height,
  };
}

/** Katmanların yayına hazır kopyası: istemci anahtarları düşürülür. */
export function overlaysForPublish(items: EditableOverlay[]): StoryOverlay[] {
  return items.slice(0, MAX_OVERLAYS).map((item) => item.overlay);
}

export function editableFromServer(items: StoryOverlay[]): EditableOverlay[] {
  return items.map((overlay) => ({ key: newOverlayKey(), overlay }));
}

/** Katmanı anahtarla günceller; yoksa sona ekler. Düzenleyicide tek yazma yolu. */
export function upsertEditable(
  items: EditableOverlay[],
  key: string,
  overlay: StoryOverlay
): EditableOverlay[] {
  const index = items.findIndex((item) => item.key === key);
  if (index < 0) {
    if (items.length >= MAX_OVERLAYS) return items;
    return [...items, { key, overlay }];
  }
  const next = items.slice();
  next[index] = { key, overlay };
  return next;
}

export function removeEditable(items: EditableOverlay[], key: string): EditableOverlay[] {
  return items.filter((item) => item.key !== key);
}

export function findEditable(items: EditableOverlay[], key: string | null): EditableOverlay | null {
  if (!key) return null;
  return items.find((item) => item.key === key) ?? null;
}

/** Bir bağlantı katmanı yazarın kendisi için de tek olmalıdır. */
export function withoutLinks(items: EditableOverlay[]): EditableOverlay[] {
  return items.filter((item) => item.overlay.t !== 'link');
}

export function linkOverlayOf(items: EditableOverlay[]): EditableOverlay | null {
  return items.find((item) => item.overlay.t === 'link') ?? null;
}

/** Mağaza rozeti de yazar başına tektir; ray düğmesi var olanı seçer. */
export function storeOverlayOf(items: EditableOverlay[]): EditableOverlay | null {
  return items.find((item) => item.overlay.t === 'store') ?? null;
}

/** "Ara" düğmesi de parça başına tektir; ray düğmesi var olanı düzenlemeye açar. */
export function callOverlayOf(
  items: EditableOverlay[]
): { key: string; overlay: Extract<StoryOverlay, { t: 'call' }> } | null {
  for (const item of items) {
    if (item.overlay.t === 'call') return { key: item.key, overlay: item.overlay };
  }
  return null;
}

/**
 * İki parmak ölçeği bittiğinde katmanın yeni `s` değeri. Metin punto (12..140),
 * mağaza ve ara düğmesi medya genişliği oranıdır; ölçeklenemeyen türler null.
 */
export function nextOverlayScale(overlay: StoryOverlay, mult: number): number | null {
  if (!Number.isFinite(mult) || mult <= 0) return null;
  if (overlay.t === 'text') return clampTextSize(overlay.s * mult);
  if (overlay.t === 'store') return clampStoreScale(overlay.s * mult);
  if (overlay.t === 'call') return clampCallScale(overlay.s * mult);
  return null;
}

/** Ölçeklenen katmanın `s` alanını güvenli aralığa kırparak yeni kopyasını döner. */
export function resizeOverlay(overlay: StoryOverlay, size: number): StoryOverlay {
  if (overlay.t === 'text') return { ...overlay, s: clampTextSize(size) };
  if (overlay.t === 'store') return { ...overlay, s: clampStoreScale(size) };
  if (overlay.t === 'call') return { ...overlay, s: clampCallScale(size) };
  return overlay;
}

/**
 * Listede varsa konum katmanı, daraltılmış türle. `label/lat/lng` yalnızca bu
 * tüörde durduğu için düzenleyicinin paneli bu yardımcıyla açılır.
 */
export function locationOverlayOf(
  items: EditableOverlay[]
): { key: string; overlay: Extract<StoryOverlay, { t: 'location' }> } | null {
  for (const item of items) {
    if (item.overlay.t === 'location') return { key: item.key, overlay: item.overlay };
  }
  return null;
}
