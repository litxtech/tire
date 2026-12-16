import { env } from '@/config/env';
import { mediaApiFetch } from '@/services/apiClient';
import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { fetchIdentityBadges } from '@/features/profile/identityBadges';
import type { GeoPoint, LocationMetadata, MyLocation, NearbyUser } from './types';
import type { DiscoverUser } from '@/features/discover/types';

interface NearbyRow {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  price_per_minute: number;
  created_at: string;
  is_online: boolean;
  last_seen_at: string | null;
  is_vip: boolean;
  distance_km: number;
  approximate_latitude: number;
  approximate_longitude: number;
}

interface LocationRow {
  latitude: number | null;
  longitude: number | null;
  location_label: string | null;
  share_location: boolean | null;
  location_updated_at: string | null;
}

function isValidPoint(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function parseLocationMetadata(value: unknown): LocationMetadata | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const latitude = Number(row.latitude);
  const longitude = Number(row.longitude);
  if (!isValidPoint(latitude, longitude)) return null;
  return {
    latitude,
    longitude,
    label: typeof row.label === 'string' && row.label.trim() ? row.label.trim() : null,
  };
}

export async function fetchMyLocation(): Promise<MyLocation> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw toDataError(new Error('not_authenticated'), 'errors.sessionRequired');

  const { data, error } = await supabase
    .from('profiles_private')
    .select('latitude, longitude, location_label, share_location, location_updated_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = data as LocationRow | null;
  const latitude = row?.latitude ?? null;
  const longitude = row?.longitude ?? null;
  const point =
    latitude !== null && longitude !== null && isValidPoint(latitude, longitude)
      ? { latitude, longitude }
      : null;
  return {
    point,
    label: row?.location_label ?? null,
    share: Boolean(row?.share_location),
    updatedAt: row?.location_updated_at ?? null,
  };
}

export async function setMyLocation(
  point: GeoPoint,
  label: string | null,
  share: boolean
): Promise<void> {
  const { error } = await supabase.rpc('set_my_location', {
    p_latitude: point.latitude,
    p_longitude: point.longitude,
    p_label: label,
    p_share: share,
  });
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function clearMyLocation(): Promise<void> {
  const { error } = await supabase.rpc('clear_my_location');
  if (error) throw toDataError(error, 'errors.saveFailed');
}

export async function fetchNearbyUsers(radiusKm = 50, limit = 50): Promise<NearbyUser[]> {
  const { data, error } = await supabase.rpc('nearby_users', {
    p_radius_km: radiusKm,
    p_limit: limit,
  });
  if (error) throw toDataError(error, 'errors.loadFailed');
  const users = ((data ?? []) as NearbyRow[]).map(
    (row): NearbyUser => {
      const base: DiscoverUser = {
        id: row.id,
        publicId: '',
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        bio: row.bio,
        avatarUrl: row.avatar_url,
        coverUrl: null,
        countryCode: row.country_code,
        gender: null,
        identityVerified: false,
        identityGender: null,
        pricePerMinute: row.price_per_minute,
        createdAt: row.created_at,
        isOnline: Boolean(row.is_online),
        lastSeenAt: row.last_seen_at,
        inCall: false,
        isVip: Boolean(row.is_vip),
      };
      return {
        ...base,
        distanceKm: Number(row.distance_km),
        approximatePoint: {
          latitude: Number(row.approximate_latitude),
          longitude: Number(row.approximate_longitude),
        },
      };
    }
  );
  if (users.length > 0) {
    const badges = await fetchIdentityBadges(users.map((user) => user.id));
    for (const user of users) {
      const badge = badges.get(user.id);
      user.identityVerified = badge?.verified ?? false;
      user.identityGender = badge?.gender ?? null;
    }
  }
  return users;
}

/** Sunucu tarafı ters geocoding; Worker yapılandırılmadıysa null döner. */
export async function reverseGeocode(
  point: GeoPoint,
  language: string
): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      lat: String(point.latitude),
      lng: String(point.longitude),
      lang: language,
    });
    const data = await mediaApiFetch<{ label?: string | null }>(`/maps/reverse?${params.toString()}`, {
      method: 'GET',
    });
    return typeof data.label === 'string' && data.label.trim() ? data.label.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Mapbox Static Images API adresi. Token public (pk.) olmalıdır.
 * Token yoksa null döner; çağıran taraf yer tutucu gösterir.
 */
export function staticMapUrl(
  point: GeoPoint,
  width: number,
  height: number,
  zoom = 14
): string | null {
  if (!env.mapboxToken || !isValidPoint(point.latitude, point.longitude)) return null;
  const { latitude, longitude } = point;
  const marker = `pin-s+5B5BD6(${longitude},${latitude})`;
  const center = `${longitude},${latitude},${zoom},0`;
  const size = `${Math.round(width)}x${Math.round(height)}@2x`;
  return (
    `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${marker}/${center}/${size}` +
    `?access_token=${encodeURIComponent(env.mapboxToken)}`
  );
}
