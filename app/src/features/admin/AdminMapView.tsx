import { MapboxView } from '@/features/maps/components/MapboxView';
import type { AdminMapViewProps } from './AdminMapView.types';

/**
 * iOS dışı platformlarda (Android/web) yönetim haritasını mevcut Mapbox
 * görünümüyle gösterir. iOS'ta aynı adlı `AdminMapView.ios.tsx` yerel Apple
 * Haritalar görünümünü kullanır.
 */
export function AdminMapView(props: AdminMapViewProps) {
  return <MapboxView {...props} />;
}
