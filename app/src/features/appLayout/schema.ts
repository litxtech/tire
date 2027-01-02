/**
 * Uygulama yerleşim belgesi: yönetici panelindeki "Yerleşim Stüdyosu"ndan
 * yayınlanan, uygulamanın hangi öğeyi nerede çizeceğini belirten tek jsonb belge.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270229600000_app_layout_designer.sql
 * Yönetici paneli aynası:  admin/src/lib/layoutCatalog.ts
 *
 * Tasarım kuralları:
 *  - Belgede OLMAYAN bir anahtar = varsayılan. Varsayılan, ekranın kendi kod
 *    sırası ve kod bölgesidir. Böylece yeni derlemeye eklenen bir buton ne göç
 *    ne de yayın bekler; kendiliğinden doğru yere düşer.
 *  - Serbest konumlar piksel değil YÜZDE. 360px ile 430px genişliğindeki
 *    cihazlar aynı tasarımı oransal olarak uygular.
 *  - Bu modül saf veridir: React'a, ağa veya önbelleğe bağlı değildir; depoda
 *    normalize edilmiş olarak saklanır.
 */

export type LayoutScreen = 'tabs' | 'discover' | 'profile' | 'call';

/** flow = akış içinde (bölge + sıra), float = ekranın üzerinde serbest konum. */
export type LayoutPlace = 'flow' | 'float';

export type LayoutSize = 'sm' | 'md' | 'lg';

export type LayoutShape =
  | 'default'
  | 'pill'
  | 'circle'
  | 'card'
  | 'strip'
  | 'window'
  | 'tile'
  | 'chip'
  | 'compact'
  | 'wide';

export interface LayoutFloatPos {
  /** Kapsayıcının sol kenarına göre yüzde. */
  x: number;
  /** Kapsayıcının üst kenarına göre yüzde. */
  y: number;
  /** Verildiyse öğenin yüzde genişliği. */
  w?: number;
}

export interface LayoutNode {
  key: string;
  screen: LayoutScreen;
  zone: string;
  order: number;
  visible: boolean;
  place: LayoutPlace;
  size?: LayoutSize;
  shape?: LayoutShape;
  labelTr?: string;
  labelEn?: string;
  float?: LayoutFloatPos;
}

export interface LayoutDoc {
  version: number;
  nodes: LayoutNode[];
}

export const LAYOUT_SCREENS: LayoutScreen[] = ['tabs', 'discover', 'profile', 'call'];

const SCREEN_SET = new Set<string>(LAYOUT_SCREENS);
const SIZE_SET = new Set<string>(['sm', 'md', 'lg']);
const SHAPE_SET = new Set<string>([
  'default',
  'pill',
  'circle',
  'card',
  'strip',
  'window',
  'tile',
  'chip',
  'compact',
  'wide',
]);
const KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
const ZONE_PATTERN = /^[a-z][a-z0-9_.]{1,39}$/;

export const EMPTY_LAYOUT_DOC: LayoutDoc = { version: 1, nodes: [] };

function clampPercent(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

function readString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 40) : undefined;
}

/**
 * Sunucudan veya önbellekten gelen serbest nesneyi güvenli belge indirger.
 * Bozuk tek bir düğüm bütün yerleşimi çökertmez: tanınmayan alan atılır,
 * geçersiz anahtar/bölge/ekran ise düğüm tamamen düşürülür.
 */
export function normalizeLayoutDoc(raw: unknown): LayoutDoc {
  if (!raw || typeof raw !== 'object') return EMPTY_LAYOUT_DOC;
  const source = raw as { version?: unknown; nodes?: unknown };
  if (!Array.isArray(source.nodes)) return EMPTY_LAYOUT_DOC;

  const seen = new Set<string>();
  const nodes: LayoutNode[] = [];

  for (const item of source.nodes.slice(0, 400)) {
    if (!item || typeof item !== 'object') continue;
    const node = item as Record<string, unknown>;
    const key = typeof node.key === 'string' ? node.key.trim().toLowerCase() : '';
    if (!KEY_PATTERN.test(key) || seen.has(key)) continue;
    const screen = typeof node.screen === 'string' ? node.screen.toLowerCase() : '';
    if (!SCREEN_SET.has(screen)) continue;
    const zone = typeof node.zone === 'string' ? node.zone.trim().toLowerCase() : '';
    if (!ZONE_PATTERN.test(zone)) continue;

    const place = node.place === 'float' ? 'float' : 'flow';
    const orderRaw = typeof node.order === 'number' ? node.order : Number(node.order);
    const size = typeof node.size === 'string' ? node.size.toLowerCase() : '';
    const shape = typeof node.shape === 'string' ? node.shape.toLowerCase() : '';

    const resolved: LayoutNode = {
      key,
      screen: screen as LayoutScreen,
      zone,
      order: Number.isFinite(orderRaw) ? Math.min(9999, Math.max(0, Math.floor(orderRaw))) : 0,
      // Görüşmeyi bitirme düğmesi hiçbir yerleşim belgesiyle gizlenemez:
      // kullanıcı her zaman çağrıyı kapatabilmelidir.
      visible: key === 'call.end' ? true : node.visible !== false,
      place,
    };

    if (SIZE_SET.has(size)) resolved.size = size as LayoutSize;
    if (SHAPE_SET.has(shape)) resolved.shape = shape as LayoutShape;

    const labelTr = readString(node.label_tr ?? node.labelTr);
    const labelEn = readString(node.label_en ?? node.labelEn);
    if (labelTr) resolved.labelTr = labelTr;
    if (labelEn) resolved.labelEn = labelEn;

    if (place === 'float') {
      const float = node.float as Record<string, unknown> | null | undefined;
      if (float && typeof float === 'object') {
        const pos: LayoutFloatPos = {
          x: clampPercent(float.x, 0),
          y: clampPercent(float.y, 0),
        };
        const w = typeof float.w === 'number' ? float.w : Number(float.w);
        if (Number.isFinite(w) && w >= 10 && w <= 100) pos.w = Math.min(100, Math.max(10, w));
        resolved.float = pos;
      } else {
        resolved.place = 'flow';
      }
    }

    seen.add(key);
    nodes.push(resolved);
  }

  return { version: 1, nodes };
}

/** Belgeyi anahtar haritasına çevirir; her öğe araması O(1) olsun diye. */
export function buildLayoutIndex(doc: LayoutDoc): Map<string, LayoutNode> {
  const index = new Map<string, LayoutNode>();
  for (const node of doc.nodes) index.set(node.key, node);
  return index;
}

export interface LayoutArrangement {
  screen: LayoutScreen;
  zone: string;
  /** Kodda yazılış sırası; belgede kayıt yoksa varsayılan yerleşim budur. */
  keys: string[];
  /** Her anahtarın kodda tanımlı varsayılan bölgesi. */
  defaultZone: (key: string) => string;
  /**
   * Öğenin DOĞDUĞU ekran. Bir ekranın haritası yabancı bir öğeyi de
   * barındırabilir (Profil başlığına taşınabilen "Hediyeler" gibi); doğum
   * yeri farklıysa öğe, yönetici onu açıkça buraya taşımadıkça çizilmez.
   */
  homeScreen?: (key: string) => LayoutScreen | undefined;
}

/**
 * Bir bölgede nelerin, hangi sırada çizileceğini çözer.
 *
 * Sıralama anahtarı `(order, kod indeksi)` ikilisidir: yönetici hiç oynanmamış
 * bir ekranda birebir kodun ürettiği görünümü görür, oynamışsa kendi sırasını.
 */
export function arrangeZone(
  index: Map<string, LayoutNode>,
  arrangement: LayoutArrangement
): string[] {
  const placed: { key: string; order: number }[] = [];

  arrangement.keys.forEach((key, codeIndex) => {
    const home = arrangement.homeScreen ? arrangement.homeScreen(key) : undefined;
    const node = index.get(key);
    if (!node) {
      // Yabancı ekranın öğesi buraya taşınmamışsa hiç çizilmez; kendi
      // ekranındaki öğe kod sırasıyla yerini alır.
      if (home && home !== arrangement.screen) return;
      // Belge kaydı yoksa öğe KODUNDAKİ bölgede çizilir. Bu filtre olmadan tek
      // haritayı birden çok bölgeye veren ekranlar aynı öğeyi iki kez çizer.
      if (arrangement.defaultZone(key) !== arrangement.zone) return;
      placed.push({ key, order: codeIndex });
      return;
    }
    if (!node.visible || node.screen !== arrangement.screen) return;
    if (node.place === 'float') return;
    if ((node.zone || arrangement.defaultZone(key)) !== arrangement.zone) return;
    placed.push({ key, order: Number.isFinite(node.order) ? node.order : codeIndex });
  });

  placed.sort((a, b) => a.order - b.order);
  return placed.map((item) => item.key);
}

/**
 * Serbest katmanda çizilecek anahtarlar: aynı ekran, görünür, place=float.
 * Yönetici panelinde canvas ölçeği sabit olduğu için üst üste binme orada
 * engellenir; cihazda aynı oransal konum korunur.
 */
export function arrangeFloat(
  index: Map<string, LayoutNode>,
  screen: LayoutScreen,
  keys: string[]
): LayoutNode[] {
  const out: LayoutNode[] = [];
  for (const key of keys) {
    const node = index.get(key);
    if (!node || !node.visible || node.place !== 'float' || node.screen !== screen) continue;
    out.push(node);
  }
  return out;
}
