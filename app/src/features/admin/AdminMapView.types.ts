import type { StyleProp, ViewStyle } from 'react-native';
import type { MapMarker } from '@/features/maps/components/MapboxView';
import type { GeoPoint } from '@/features/maps/types';

/**
 * Yönetim haritası (önizleme ve tam ekran) için ortak harita arayüzü.
 * iOS'ta yerel Apple Haritalar, diğer platformlarda Mapbox/WebView motoru kullanılır.
 */
export interface AdminMapViewProps {
  initialCenter: GeoPoint;
  initialZoom?: number;
  markers?: MapMarker[];
  threeD?: boolean;
  focusPoint?: GeoPoint | null;
  focusZoom?: number;
  focusKey?: string | number;
  resetNorthKey?: number;
  onBearingChange?: (bearing: number) => void;
  onMarkerPress?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
}
