import * as Location from 'expo-location';
import { env } from '@/config/env';
import { mediaApiFetch } from '@/services/apiClient';
import { reverseGeocode } from './api';
import type { GeoPoint } from './types';

/**
 * Yer önerileri (Instagram'daki "konum ekleme" listesi).
 *
 * İki yol var: birincil olarak Worker'ın `/maps/places` ucu — secret Mapbox
 * token'ı yalnızca sunucuda durur. Worker'e ulaşılamazsa (yayınlanmamış route,
 * ağ hatası) public `pk.` token ile doğrudan Mapbox'a gidilir; böylece öneri
 * listesi backend beklenmeden de çalışır. İkisi de olmazsa istemci konum
 * çözümleyicisi denenir.
 *
 * Arama boş bırakıldığında "yakınımdaki yerler" istenir: cihaz konumuna ters
 * kodlama yapılıp POI/mahalle/ilçe/şehir/ülke katmanları listelenir. Yazmaya
 * başlandığında ise aynı konum `proximity` olarak verilip sonuçlar öne alınır;
 * İstanbul'da aranan "Taksim" ile Berlin'de aranan "Taksim" aynı sırayı vermez.
 */

export interface PlaceSuggestion {
  /** Etiket olarak gösterilecek kısa ad ("Taksim Meydanı"). */
  name: string;
  /** Alt satırda gösterilen tamamlayıcı adres ("Beyoğlu, İstanbul, Türkiye"). */
  address: string;
  latitude: number;
  longitude: number;
  /** Mapbox kategori adı (poi, neighborhood, district, place, region, country). */
  kind: string;
}

const PLACE_LIMIT = 8;
const RESULT_TTL_MS = 10 * 60_000;
const resultCache = new Map<string, { places: PlaceSuggestion[]; expiresAt: number }>();

function coordinate(value: unknown): number | null {
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

function isValidPoint(point: GeoPoint | null): point is GeoPoint {
  return (
    !!point &&
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180
  );
}

/** Worker satırı; zaten normalize edilmiş alanlar doğrudan alınır. */
function fromWorkerRow(row: Record<string, unknown>): PlaceSuggestion | null {
  const latitude = coordinate(row.latitude);
  const longitude = coordinate(row.longitude);
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  if (latitude === null || longitude === null || !name) return null;
  return {
    name: name.slice(0, 96),
    address: typeof row.address === 'string' ? row.address.trim().slice(0, 140) : '',
    latitude,
    longitude,
    kind: typeof row.kind === 'string' ? row.kind : '',
  };
}

/** Ham Mapbox v5 özelliği; Worker normalize etmemişse bu yol kullanılır. */
function fromMapboxFeature(feature: Record<string, unknown>): PlaceSuggestion | null {
  const center = Array.isArray(feature.center) ? feature.center : [];
  const longitude = coordinate(center[0]);
  const latitude = coordinate(center[1]);
  const name = typeof feature.text === 'string' ? feature.text.trim() : '';
  const full = typeof feature.place_name === 'string' ? feature.place_name.trim() : '';
  if (latitude === null || longitude === null || !name || !full) return null;
  const kinds = Array.isArray(feature.place_type) ? feature.place_type : [];
  const address = full.toLowerCase().startsWith(name.toLowerCase())
    ? full.slice(name.length).replace(/^[,\s]+/, '')
    : full;
  return {
    name: name.slice(0, 96),
    address: address.slice(0, 140),
    latitude,
    longitude,
    kind: String(kinds[0] ?? ''),
  };
}

/**
 * OpenStreetMap tabanlı Photon geocoder'ı. Anahtar istemez; Mapbox yapılandırılmamışsa
 * (public token yoksa veya Worker yayınlanmamışsa) öneri listesi bundan üretilir.
 * `lang` yalnızca de/en/fr destekliyor; hiç gönderilmez, böylece OSM yerel adı
 * (Taksim Meydanı, İstanbul) gelir — Türkçe kullanıcı için doğru olan da bu.
 */
function fromPhotonFeature(feature: Record<string, unknown>): PlaceSuggestion | null {
  const geometry = feature.geometry as { coordinates?: unknown } | undefined;
  const coords = Array.isArray(geometry?.coordinates) ? (geometry as { coordinates: unknown[] }).coordinates : [];
  const longitude = coordinate(coords[0]);
  const latitude = coordinate(coords[1]);
  const props = (feature.properties ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof props[key] === 'string' ? (props[key] as string).trim() : '');
  const name =
    text('name') || text('street') || text('locality') || text('district') || text('city') || text('state') || text('country');
  if (!name || latitude === null || longitude === null) return null;
  const unique: string[] = [];
  for (const key of ['street', 'locality', 'district', 'city', 'state', 'country']) {
    const value = text(key);
    if (!value || value.toLowerCase() === name.toLowerCase()) continue;
    if (unique.some((used) => used.toLowerCase() === value.toLowerCase())) continue;
    unique.push(value);
    if (unique.length >= 3) break;
  }
  return {
    name: name.slice(0, 96),
    address: unique.join(', ').slice(0, 140),
    latitude,
    longitude,
    kind: text('type') || text('osm_value'),
  };
}

/**
 * Aynı yerin ikinci kaydı listeyi doldurmasın: Photon'da bir meydan hem `street`
 * hem `locality` olarak dönebiliyor. Ada ek olarak ~150 m yakınındaki eşleşmeleri
 * tek sayıyoruz; gerçekten ayrı iki şube (aynı ad, farklı adres) korunur.
 */
function isSameRow(accepted: PlaceSuggestion[], place: PlaceSuggestion): boolean {
  const name = place.name.toLowerCase();
  return accepted.some((row) => {
    if (row.name.toLowerCase() !== name) return false;
    const dLat = (row.latitude - place.latitude) * 111_000;
    const dLng = (row.longitude - place.longitude) * 111_000 * Math.cos((row.latitude * Math.PI) / 180);
    return Math.hypot(dLat, dLng) < 150;
  });
}

function normalizePlaces(payload: unknown, source: 'worker' | 'mapbox' | 'photon' = 'worker'): PlaceSuggestion[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  const rows = Array.isArray(root.places) ? root.places : Array.isArray(root.features) ? root.features : [];
  const seen = new Set<string>();
  const out: PlaceSuggestion[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const place =
      source === 'photon'
        ? fromPhotonFeature(record)
        : 'latitude' in record
          ? fromWorkerRow(record)
          : fromMapboxFeature(record);
    if (!place) continue;
    const dedupeKey = `${place.name.toLowerCase()}|${place.address.toLowerCase()}`;
    if (seen.has(dedupeKey) || isSameRow(out, place)) continue;
    seen.add(dedupeKey);
    out.push(place);
    if (out.length >= PLACE_LIMIT) break;
  }
  return out;
}

/** Photon'a GET; `query` boşsa verilen koordinatın çevresi (reverse) istenir. */
async function searchPhoton(query: string, point: GeoPoint | null): Promise<PlaceSuggestion[]> {
  if (!query && !point) return [];
  // Tekilleştirme sonrası liste sekteye uğramasın diye fazlasıyla iste.
  const fetchLimit = PLACE_LIMIT * 2;
  const params = query
    ? `q=${encodeURIComponent(query)}&limit=${fetchLimit}${point ? `&lat=${point.latitude}&lon=${point.longitude}` : ''}`
    : `lat=${point?.latitude}&lon=${point?.longitude}&limit=${fetchLimit}`;
  const url = `https://photon.komoot.io/${query ? 'api' : 'reverse'}?${params}`;
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'SigoApp/1.0 (sigo chat)' },
    });
    if (!res.ok) return [];
    return normalizePlaces(await res.json().catch(() => null), 'photon');
  } catch {
    return [];
  }
}

/**
 * Public token ile doğrudan Mapbox çağrısı. Yalnızca istemcide public (pk.)
 * token tanımlıysa kullanılabilir; secret token istemcide bulunmaz.
 */
async function searchMapboxDirect(
  query: string,
  point: GeoPoint | null,
  language: string
): Promise<PlaceSuggestion[]> {
  if (!env.mapboxToken) return [];
  if (!query && !point) return [];
  // Metin yoksa yol koordinat olur ve aynı uç ters kodlamaya döner; ülke/bölge
  // katmanları yakındaki liste için gürültü olduğundan types daraltılır.
  const nearby = !query;
  const search = nearby ? `${point?.longitude},${point?.latitude}` : encodeURIComponent(query);
  const params = [
    `types=${encodeURIComponent(
      nearby ? 'poi,neighborhood,district,place' : 'poi,neighborhood,district,place,region,country'
    )}`,
    `limit=${PLACE_LIMIT}`,
    `language=${encodeURIComponent(language)}`,
    !nearby && point ? `proximity=${point.longitude},${point.latitude}` : '',
    `access_token=${encodeURIComponent(env.mapboxToken)}`,
  ]
    .filter(Boolean)
    .join('&');
  try {
    const res = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${search}.json?${params}`,
      { headers: { accept: 'application/json' } }
    );
    if (!res.ok) return [];
    return normalizePlaces(await res.json().catch(() => null), 'mapbox');
  } catch {
    return [];
  }
}

/**
 * Öneri listesinin üç katmanı: Worker (secret token sunucuda) → public token ile
 * doğrudan Mapbox → anahtarsız Photon. Herhangi biri sonuç verince durur; hepsi
 * tutmazsa boş liste döner ve panel yalnızca elle yazılan etiketi kullanır.
 */
export async function fetchPlaceSuggestions(input: {
  query: string;
  point: GeoPoint | null;
  language: string;
}): Promise<PlaceSuggestion[]> {
  const query = input.query.trim();
  const point = isValidPoint(input.point) ? input.point : null;
  if (!query && !point) return [];

  const cacheKey = `${query.toLowerCase()}|${point ? `${point.latitude.toFixed(3)},${point.longitude.toFixed(3)}` : ''}|${input.language}`;
  const cached = resultCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.places;

  const params = new URLSearchParams({ q: query, lang: input.language });
  if (point) {
    params.set('lat', String(point.latitude));
    params.set('lng', String(point.longitude));
  }

  let places: PlaceSuggestion[] = [];
  try {
    places = normalizePlaces(await mediaApiFetch<unknown>(`/maps/places?${params.toString()}`), 'worker');
  } catch {
    places = await searchMapboxDirect(query, point, input.language);
  }
  if (!places.length) places = await searchPhoton(query, point);

  if (resultCache.size >= 200) {
    const oldest = resultCache.keys().next().value;
    if (oldest !== undefined) resultCache.delete(oldest);
  }
  resultCache.set(cacheKey, { places, expiresAt: Date.now() + RESULT_TTL_MS });
  return places;
}

/**
 * Cihaz konumu: izin istenir, önce son bilinen konum (5 dk) denenir, yoksa
 * canlı ölçüm alınır. İzin yoksa veya ölçüm tutmazsa null.
 */
export async function readDevicePoint(): Promise<GeoPoint | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
    const picked =
      last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (!picked) return null;
    const point = {
      latitude: picked.coords.latitude,
      longitude: picked.coords.longitude,
    };
    return isValidPoint(point) ? point : null;
  } catch {
    return null;
  }
}

/**
 * Koordinatı okunur bir yere çevirir. Worker'daki sunucu çözümü tercih edilir;
 * tutmazsa anahtarsız Photon (yayınlanmamış backend için), o da tutmazsa aygıtın
 * kendi geocoder'ı denenir (Android'de boş dönebilir).
 */
export async function labelForPoint(point: GeoPoint, language: string): Promise<string | null> {
  const remote = await reverseGeocode(point, language);
  if (remote) return remote;

  const [nearby] = await searchPhoton('', point);
  if (nearby) {
    const region = nearby.address.split(',')[0]?.trim() ?? '';
    const label =
      region && region.toLowerCase() !== nearby.name.toLowerCase()
        ? `${nearby.name}, ${region}`
        : nearby.name;
    return label.slice(0, 96);
  }

  try {
    const rows = await Location.reverseGeocodeAsync({ latitude: point.latitude, longitude: point.longitude });
    const row = rows[0];
    if (!row) return null;
    // Android'ın kendi geocoder'ı birleşik adresi hazır veriyor; satır sonları
    // etikette kırık duracağı için virgüle çevrilir.
    const composed = typeof row.formattedAddress === 'string' ? row.formattedAddress.trim() : '';
    if (composed) return composed.replace(/\s*\n\s*/g, ', ').slice(0, 96);
    const parts = [row.name, row.district, row.city, row.subregion, row.region, row.country]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
      .map((part) => part.trim());
    const unique: string[] = [];
    for (const part of parts) {
      if (!unique.some((used) => used.toLowerCase() === part.toLowerCase())) unique.push(part);
      if (unique.length >= 3) break;
    }
    return unique.length ? unique.join(', ').slice(0, 96) : null;
  } catch {
    return null;
  }
}
