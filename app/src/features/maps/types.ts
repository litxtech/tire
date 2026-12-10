import type { DiscoverUser } from '@/features/discover/types';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface MyLocation {
  point: GeoPoint | null;
  label: string | null;
  share: boolean;
  updatedAt: string | null;
}

export interface LocationMetadata extends GeoPoint {
  label: string | null;
}

export interface NearbyUser extends DiscoverUser {
  distanceKm: number;
  approximatePoint: GeoPoint;
}
