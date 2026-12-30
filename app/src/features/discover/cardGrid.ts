/**
 * Kişiler (Keşfet) kişi kartı ızgarasının ölçü hesabı.
 *
 * Yönetici panelindeki önizleme de bu kuralları birebir uygular:
 * bir satırda `columns` (1 büyük, 2 orta, 3 küçük) pencere yan yana durur,
 * pencereler satırı eşit doldurur; aralarında 10px, iki yanda 12px boşluk kalır.
 */
export const DISCOVER_CARD_COLUMNS_MIN = 1;
export const DISCOVER_CARD_COLUMNS_MAX = 3;
export const DISCOVER_CARD_COLUMNS_DEFAULT = 2;
/** Kartlar arası yatay boşluk (px). */
export const DISCOVER_GRID_GAP = 10;
/** Listenin iki yanındaki iç boşluk (spacing.md = 12). */
export const DISCOVER_GRID_SIDE_PADDING = 12;

export function clampDiscoverCardColumns(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return DISCOVER_CARD_COLUMNS_DEFAULT;
  return Math.min(
    DISCOVER_CARD_COLUMNS_MAX,
    Math.max(DISCOVER_CARD_COLUMNS_MIN, Math.round(numeric))
  );
}

export interface DiscoverGrid {
  columns: number;
  /** Tek pencere genişliği (px, tam sayıya aşağı yuvarlanır). */
  cardWidth: number;
}

/**
 * `windowWidth`: ekran genişliği (dp). Dönüş: sütun sayısı + pencere genişliği.
 * %100 varsayılan (2 sütun) bugünkü görünümün aynısıdır:
 * (genişlik - 24 - 10) / 2.
 */
export function computeDiscoverGrid(windowWidth: number, columns: number): DiscoverGrid {
  const width = Number.isFinite(windowWidth) && windowWidth > 0 ? windowWidth : 360;
  const safeColumns = clampDiscoverCardColumns(columns);
  const usable = Math.max(180, width - DISCOVER_GRID_SIDE_PADDING * 2);
  const cardWidth = Math.floor(
    (usable - DISCOVER_GRID_GAP * (safeColumns - 1)) / safeColumns
  );
  return { columns: safeColumns, cardWidth };
}
