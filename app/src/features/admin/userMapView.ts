import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { MapMarker } from '@/features/maps/components/MapboxView';
import type { GeoPoint } from '@/features/maps/types';
import { fmtNumber } from './format';
import { CITY_CENTERS } from './cityCenters';
import {
  COUNTRY_CENTERS,
  type AdminUserMapCountry,
  type AdminUserMapPayload,
  type AdminUserMapPrecise,
  type AdminUserMapSample,
} from './userMap';

export const USER_MAP_COUNTRY_PREFIX = 'c:';
export const USER_MAP_USER_PREFIX = 'u:';
export const USER_MAP_CITY_PREFIX = 'ci:';
export const USER_MAP_DEFAULT_CENTER: GeoPoint = { latitude: 30, longitude: 20 };
export const USER_MAP_WORLD_ZOOM = 2;
export const USER_MAP_COUNTRY_ZOOM = 5;
export const USER_MAP_LATEST_ZOOM = 12;
export const USER_MAP_EXACT_ZOOM = 14;

export function flagForCountry(code: string): string {
  const flag = flagEmoji(code);
  return flag || code.slice(0, 1).toUpperCase();
}

type MapLanguage = Parameters<typeof countryName>[1];

export interface AdminUserMapView {
  markers: MapMarker[];
  center: GeoPoint;
  zoom: number;
  latest: AdminUserMapPrecise | null;
}

function sampleImages(samples: AdminUserMapSample[] | undefined): string[] {
  return (samples ?? [])
    .map((sample) => sample.avatar_url)
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url));
}

function mergeSamples(
  current: AdminUserMapSample[],
  extra: AdminUserMapSample[]
): AdminUserMapSample[] {
  const out = [...current];
  const seen = new Set(out.map((sample) => sample.user_id));
  for (const sample of extra) {
    if (out.length >= 3) break;
    if (seen.has(sample.user_id)) continue;
    seen.add(sample.user_id);
    out.push(sample);
  }
  return out;
}

/**
 * Admin haritası için RPC yükünden marker/odak verisini üretir.
 * Hem tam ekran harita hem yönetim merkezindeki önizleme aynı hesabı kullanır.
 *
 * Katmanlar: `cities` (şehir merkezine yaklaşık pin), `clusters` (şehri
 * olmayanların ülke balonu) ve `precise` (tam GPS/elle seçilmiş pin).
 * Şehir koordinatı sözlükte yoksa o şehirdeki hesaplar ülke balonuna katılır;
 * böylece hiçbir kullanıcı haritadan düşmez.
 */
export function buildAdminUserMapView(
  data: AdminUserMapPayload | null | undefined,
  language: MapLanguage
): AdminUserMapView {
  const out: MapMarker[] = [];
  const latest = data?.precise[0] ?? null;
  if (!data) {
    return {
      markers: out,
      center: USER_MAP_DEFAULT_CENTER,
      zoom: USER_MAP_WORLD_ZOOM,
      latest: null,
    };
  }

  const countryNameFor = (code: string): string => {
    const option = getCountry(code);
    return option ? countryName(option, language) : code;
  };

  // Şehri bilinen ama sözlükte koordinatı olmayan hesaplar için ülke kovası.
  const countryBuckets = new Map<
    string,
    { code: string; users: number; samples: AdminUserMapSample[] }
  >();
  const addToCountry = (entry: AdminUserMapCountry) => {
    const existing = countryBuckets.get(entry.code);
    if (existing) {
      existing.users += entry.users;
      existing.samples = mergeSamples(existing.samples, entry.samples ?? []);
    } else {
      countryBuckets.set(entry.code, {
        code: entry.code,
        users: entry.users,
        samples: [...(entry.samples ?? [])],
      });
    }
  };
  for (const country of data.clusters ?? data.countries ?? []) addToCountry(country);

  for (const city of data.cities ?? []) {
    const coords = CITY_CENTERS[`${city.country}|${city.city}`];
    if (!coords) {
      addToCountry({
        code: city.country,
        users: city.users,
        samples: city.samples ?? [],
      });
      continue;
    }
    const name = countryNameFor(city.country);
    out.push({
      id: `${USER_MAP_CITY_PREFIX}${city.country}:${encodeURIComponent(city.city)}`,
      point: { latitude: coords[0], longitude: coords[1] },
      title: `${city.city}, ${name} · ${fmtNumber(city.users)} kullanıcı`,
      images: sampleImages(city.samples),
      badge: city.users > 1 ? city.users : null,
      label: city.city,
      labelMinZoom: 4.5,
      fallback: city.city.slice(0, 1).toUpperCase(),
    });
  }

  for (const entry of countryBuckets.values()) {
    const coords = COUNTRY_CENTERS[entry.code];
    if (!coords) continue;
    const name = countryNameFor(entry.code);
    out.push({
      id: `${USER_MAP_COUNTRY_PREFIX}${entry.code}`,
      point: { latitude: coords[0], longitude: coords[1] },
      title: `${name} · ${fmtNumber(entry.users)} kullanıcı`,
      images: sampleImages(entry.samples),
      badge: entry.users,
      label: name,
      labelMinZoom: 2.4,
      fallback: flagForCountry(entry.code),
    });
  }

  for (const user of data.precise) {
    out.push({
      id: `${USER_MAP_USER_PREFIX}${user.user_id}`,
      point: { latitude: user.latitude, longitude: user.longitude },
      title: `@${user.username ?? '—'}${user.label ? ` · ${user.label}` : ''}`,
      kind: 'me',
      imageUrl: user.avatar_url ?? null,
      label: `@${user.username ?? '—'}`,
      labelMinZoom: 9,
      fallback: (user.username ?? '?').slice(0, 1).toUpperCase(),
    });
  }

  if (latest) {
    return {
      markers: out,
      center: { latitude: latest.latitude, longitude: latest.longitude },
      zoom: USER_MAP_LATEST_ZOOM,
      latest,
    };
  }
  const top = data.countries
    .map((country) => ({ country, coords: COUNTRY_CENTERS[country.code] }))
    .find((entry) => entry.coords);
  return {
    markers: out,
    center: top?.coords
      ? { latitude: top.coords[0], longitude: top.coords[1] }
      : USER_MAP_DEFAULT_CENTER,
    zoom: top?.coords ? 2.4 : USER_MAP_WORLD_ZOOM,
    latest: null,
  };
}
