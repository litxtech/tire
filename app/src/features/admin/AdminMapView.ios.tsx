import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { AppleMaps, type CameraMoveEvent } from 'expo-maps';
import { colors } from '@/constants/theme';
import { MapboxView } from '@/features/maps/components/MapboxView';
import type { MapMarker } from '@/features/maps/components/MapboxView';
import type { AdminMapViewProps } from './AdminMapView.types';

/** expo-maps Apple Haritalar görünümü iOS 17 ve üzerini gerektirir. */
const IOS_MAJOR = parseInt(String(Platform.Version), 10) || 0;

const APPLE_UI_SETTINGS: AppleMaps.MapUISettings = {
  compassEnabled: true,
  togglePitchEnabled: true,
};

function markerMonogram(marker: MapMarker): string | undefined {
  if (marker.kind === 'me') {
    const raw = (marker.fallback ?? '').replace(/[^A-Za-z0-9]/g, '');
    return raw ? raw.slice(0, 2).toUpperCase() : undefined;
  }
  if (marker.id.startsWith('c:')) return marker.id.slice(2, 4).toUpperCase() || undefined;
  const raw = (marker.label ?? marker.fallback ?? '').replace(/[^A-Za-z0-9]/g, '');
  return raw ? raw.slice(0, 2).toUpperCase() : undefined;
}

/**
 * Yönetim haritasının iOS sürümü: Mapbox WebView yerine yerel Apple
 * Haritalar (MapKit) kullanır. Kamera kontrolleri, işaretçi tıklamaları ve
 * 2D/3D görünüm aynı ekran API'siyle korunur.
 */
export function AdminMapView({
  initialCenter,
  initialZoom = 12,
  markers,
  threeD = false,
  focusPoint = null,
  focusZoom = 14,
  focusKey,
  resetNorthKey,
  onBearingChange,
  onMarkerPress,
  style,
}: AdminMapViewProps) {
  const mapRef = useRef<AppleMaps.MapView | null>(null);
  const lastBearingRef = useRef(0);
  const usesAppleMaps = IOS_MAJOR >= 17;

  const appleMarkers = useMemo<AppleMaps.Marker[]>(
    () =>
      (markers ?? []).map((marker) => ({
        id: marker.id,
        coordinates: { latitude: marker.point.latitude, longitude: marker.point.longitude },
        title: marker.title,
        monogram: markerMonogram(marker),
        tintColor: marker.kind === 'me' ? colors.primary : colors.accent,
      })),
    [markers]
  );

  const cameraPosition = useMemo(
    () => ({
      coordinates: { latitude: initialCenter.latitude, longitude: initialCenter.longitude },
      zoom: initialZoom,
    }),
    [initialCenter.latitude, initialCenter.longitude, initialZoom]
  );

  const properties = useMemo<AppleMaps.MapProperties>(
    () => ({
      elevation: threeD ? AppleMaps.MapStyleElevation.REALISTIC : AppleMaps.MapStyleElevation.FLAT,
    }),
    [threeD]
  );

  const moveCamera = useCallback(
    (point: { latitude: number; longitude: number }, nextZoom?: number) => {
      const map = mapRef.current;
      if (!map) return;
      void Promise.resolve(
        map.setCameraPosition({
          coordinates: { latitude: point.latitude, longitude: point.longitude },
          zoom: nextZoom ?? initialZoom,
        })
      ).catch(() => undefined);
    },
    [initialZoom]
  );

  useEffect(() => {
    if (!usesAppleMaps) return undefined;
    const timer = setTimeout(
      () => moveCamera(initialCenter, initialZoom),
      0
    );
    return () => clearTimeout(timer);
  }, [initialCenter, initialZoom, moveCamera, usesAppleMaps]);

  useEffect(() => {
    if (!usesAppleMaps || !focusPoint) return undefined;
    const timer = setTimeout(() => moveCamera(focusPoint, focusZoom), 0);
    return () => clearTimeout(timer);
  }, [focusPoint, focusZoom, focusKey, moveCamera, usesAppleMaps]);

  const handleCameraMove = useCallback(
    (event: CameraMoveEvent) => {
      const bearing = Number.isFinite(event.bearing) ? event.bearing : 0;
      if (Math.abs(bearing - lastBearingRef.current) < 0.5) return;
      lastBearingRef.current = bearing;
      onBearingChange?.(bearing);
    },
    [onBearingChange]
  );

  const handleMarkerClick = useCallback(
    (marker: AppleMaps.Marker) => {
      if (marker.id) onMarkerPress?.(marker.id);
    },
    [onMarkerPress]
  );

  if (!usesAppleMaps) {
    return (
      <MapboxView
        initialCenter={initialCenter}
        initialZoom={initialZoom}
        markers={markers}
        threeD={threeD}
        focusPoint={focusPoint}
        focusZoom={focusZoom}
        focusKey={focusKey}
        resetNorthKey={resetNorthKey}
        onBearingChange={onBearingChange}
        onMarkerPress={onMarkerPress}
        style={style}
      />
    );
  }

  return (
    <AppleMaps.View
      ref={mapRef}
      style={style}
      cameraPosition={cameraPosition}
      markers={appleMarkers}
      colorScheme={AppleMaps.MapColorScheme.AUTOMATIC}
      properties={properties}
      uiSettings={APPLE_UI_SETTINGS}
      onCameraMove={handleCameraMove}
      onMarkerClick={handleMarkerClick}
    />
  );
}
