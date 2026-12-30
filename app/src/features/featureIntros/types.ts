/**
 * Özellik tanıtım pencereleri: yönetici panelinden hazırlanan bağımsız duyuru
 * pencereleri. Uygulamada Keşfet'in "Akış" ızgarasına ve "Kişiler" listesinin
 * başına, yöneticinin seçtiği sırada ve genişlikte (1/2/3 pencere) düşer.
 * Pencereye dokununca temiz, tam ekran izleyici açılır.
 */
export type FeatureIntroSurface = 'feed' | 'people' | 'both';
export type FeatureIntroMediaKind = 'none' | 'image' | 'video' | 'youtube';

export interface FeatureIntro {
  id: string;
  title: string;
  body: string | null;
  surface: FeatureIntroSurface;
  mediaKind: FeatureIntroMediaKind;
  mediaUrl: string | null;
  youtubeId: string | null;
  /** Yatay genişlik: 1/2/3 pencere. Kişiler listesinde 2 ve üzeri tam genişliktir. */
  widthColumns: 1 | 2 | 3;
  sortOrder: number;
}
