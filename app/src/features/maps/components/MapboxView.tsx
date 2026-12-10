import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { env } from '@/config/env';
import { useI18n } from '@/i18n';
import type { GeoPoint } from '../types';

export interface MapMarker {
  id: string;
  point: GeoPoint;
  title: string;
  kind?: 'peer' | 'me';
}

interface MapboxViewProps {
  initialCenter: GeoPoint;
  initialZoom?: number;
  markers?: MapMarker[];
  mode?: 'view' | 'picker';
  focusPoint?: GeoPoint | null;
  onMarkerPress?: (id: string) => void;
  onCenterChange?: (point: GeoPoint, meta: { initial: boolean }) => void;
  style?: StyleProp<ViewStyle>;
}

interface BridgeMessage {
  type?: string;
  id?: string;
  latitude?: number;
  longitude?: number;
  initial?: boolean;
}

// react-native-webview 14'ün sınıf tipi varsayılan generic'i nedeniyle JSX props'u
// `never` olarak çözülüyor; burada kullanılan alt küme için doğru tipe daraltılıyor.
type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function buildHtml(token: string, center: GeoPoint, zoom: number): string {
  const centerJson = safeJson([center.longitude, center.latitude]);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link href="https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css" rel="stylesheet" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${colors.surface}; }
  .six7-marker {
    width: 36px; height: 36px; border-radius: 18px; border: 3px solid #ffffff;
    background: ${colors.accent}; color: ${colors.onPrimary}; font: 600 14px -apple-system, sans-serif;
    display: flex; align-items: center; justify-content: center; padding: 0;
    box-shadow: 0 2px 8px rgba(17, 20, 24, 0.28); cursor: pointer;
  }
  .six7-marker.me { background: ${colors.primary}; }
  .mapboxgl-ctrl-logo { opacity: 0.8; }
</style>
<script src="https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js"></script>
</head>
<body>
<div id="map"></div>
<script>
  (function () {
    var post = function (data) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(data));
      }
    };
    mapboxgl.accessToken = ${safeJson(token)};
    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: ${centerJson},
      zoom: ${zoom},
      attributionControl: true
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    var markers = [];
    window.__setMarkers = function (items) {
      markers.forEach(function (marker) { marker.remove(); });
      markers = [];
      (items || []).forEach(function (item) {
        var element = document.createElement('button');
        element.type = 'button';
        element.className = 'six7-marker' + (item.kind === 'me' ? ' me' : '');
        element.textContent = String(item.title || '?').slice(0, 1).toUpperCase();
        element.setAttribute('aria-label', String(item.title || ''));
        element.addEventListener('click', function () { post({ type: 'marker', id: item.id }); });
        markers.push(
          new mapboxgl.Marker({ element: element })
            .setLngLat([item.longitude, item.latitude])
            .addTo(map)
        );
      });
    };
    window.__setCenter = function (latitude, longitude, nextZoom) {
      map.jumpTo({ center: [longitude, latitude], zoom: nextZoom || map.getZoom() });
    };
    window.__flyTo = function (latitude, longitude, nextZoom) {
      map.flyTo({ center: [longitude, latitude], zoom: nextZoom || 14, duration: 650 });
    };
    var reportCenter = function (initial) {
      var c = map.getCenter();
      post({ type: 'center', latitude: c.lat, longitude: c.lng, initial: Boolean(initial) });
    };
    map.on('load', function () {
      post({ type: 'ready' });
      reportCenter(true);
    });
    map.on('moveend', function () { reportCenter(false); });
    map.on('error', function (event) {
      if (event && event.error && event.error.status === 401) post({ type: 'auth' });
    });
  })();
</script>
</body>
</html>`;
}

export function MapboxView({
  initialCenter,
  initialZoom = 12,
  markers = [],
  mode = 'view',
  focusPoint = null,
  onMarkerPress,
  onCenterChange,
  style,
}: MapboxViewProps) {
  const { t } = useI18n();
  const webRef = useRef<WebViewInstance>(null);
  const [mapCenter] = useState(initialCenter);
  const readyRef = useRef(false);
  const pendingRef = useRef<string[]>([]);
  const markersJsonRef = useRef('');
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const html = useMemo(() => {
    if (!env.mapboxToken) return null;
    return buildHtml(env.mapboxToken, mapCenter, initialZoom);
  }, [mapCenter, initialZoom]);

  const send = useCallback((script: string) => {
    if (readyRef.current) {
      webRef.current?.injectJavaScript(`${script}; true;`);
    } else {
      pendingRef.current.push(script);
    }
  }, []);

  useEffect(() => {
    const payload = markers.map((marker) => ({
      id: marker.id,
      latitude: marker.point.latitude,
      longitude: marker.point.longitude,
      title: marker.title,
      kind: marker.kind ?? 'peer',
    }));
    const json = safeJson(payload);
    if (json === markersJsonRef.current) return;
    markersJsonRef.current = json;
    send(`window.__setMarkers && window.__setMarkers(${json})`);
  }, [markers, reloadKey, send]);

  useEffect(() => {
    send(
      `window.__setCenter && window.__setCenter(${initialCenter.latitude}, ${initialCenter.longitude}, ${initialZoom})`
    );
  }, [initialCenter.latitude, initialCenter.longitude, initialZoom, send]);

  useEffect(() => {
    if (!focusPoint) return;
    send(`window.__flyTo && window.__flyTo(${focusPoint.latitude}, ${focusPoint.longitude}, 14)`);
  }, [focusPoint, send]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let message: BridgeMessage;
      try {
        message = JSON.parse(event.nativeEvent.data) as BridgeMessage;
      } catch {
        return;
      }

      if (message.type === 'ready') {
        readyRef.current = true;
        const queued = pendingRef.current;
        pendingRef.current = [];
        queued.forEach((script) => webRef.current?.injectJavaScript(`${script}; true;`));
        return;
      }
      if (message.type === 'marker' && message.id) {
        onMarkerPress?.(message.id);
        return;
      }
      if (message.type === 'center') {
        const latitude = Number(message.latitude);
        const longitude = Number(message.longitude);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          onCenterChange?.({ latitude, longitude }, { initial: Boolean(message.initial) });
        }
        return;
      }
      if (message.type === 'auth') {
        setFailed(true);
      }
    },
    [onCenterChange, onMarkerPress]
  );

  if (!html || failed || Platform.OS === 'web') {
    return (
      <View
        style={[
          {
            flex: 1,
            minHeight: 220,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            padding: spacing.xl,
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
          },
          style,
        ]}
      >
        <Ionicons name="map-outline" size={30} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('maps.notConfigured')}
        </AppText>
        {failed ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              readyRef.current = false;
              pendingRef.current = [];
              markersJsonRef.current = '';
              setFailed(false);
              setReloadKey((value) => value + 1);
            }}
            style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.lg }}
          >
            <AppText variant="caption" color={colors.accent}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, overflow: 'hidden', backgroundColor: colors.surface }, style]}>
      <WebView
        key={reloadKey}
        ref={webRef}
        source={{ html }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures={false}
        scrollEnabled={false}
        onMessage={handleMessage}
        onError={() => setFailed(true)}
        style={{ flex: 1, backgroundColor: colors.surface }}
        startInLoadingState
        renderLoading={() => (
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            }}
          >
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
      />
      {mode === 'picker' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            marginLeft: -14,
            marginTop: -30,
            alignItems: 'center',
          }}
        >
          <Ionicons name="location" size={28} color={colors.accent} />
          <View style={{ width: 2, height: 8, backgroundColor: colors.accent, opacity: 0.6 }} />
        </View>
      ) : null}
    </View>
  );
}
