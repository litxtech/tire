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
  /** Daire içinde gösterilecek avatar/ikon görseli (https). Yoksa baş harf. */
  imageUrl?: string | null;
  /** Küme markerında yan yana dizilecek avatar görselleri (en fazla 3). */
  images?: (string | null | undefined)[];
  /** Sağ üste çizilen küçük sayaç rozeti (örn. ülkedeki kullanıcı sayısı). */
  badge?: number | null;
  /** Marker altında küçük etiket (örn. @kullanıcı adı). */
  label?: string | null;
  /** Etiketin görünmeye başladığı en düşük yakınlık; boşsa her zaman görünür. */
  labelMinZoom?: number | null;
  /** Görsel yüklenemezse daire içinde yazılacak kısa metin (örn. bayrak ya da harf). */
  fallback?: string | null;
}

interface MapboxViewProps {
  initialCenter: GeoPoint;
  initialZoom?: number;
  markers?: MapMarker[];
  mode?: 'view' | 'picker';
  focusPoint?: GeoPoint | null;
  focusZoom?: number;
  focusKey?: string | number;
  threeD?: boolean;
  onMarkerPress?: (id: string) => void;
  onCenterChange?: (point: GeoPoint, meta: { initial: boolean }) => void;
  onBearingChange?: (bearing: number) => void;
  resetNorthKey?: number;
  style?: StyleProp<ViewStyle>;
}

interface BridgeMessage {
  type?: string;
  id?: string;
  latitude?: number;
  longitude?: number;
  initial?: boolean;
  bearing?: number;
  message?: string;
}

// react-native-webview 14'ün sınıf tipi varsayılan generic'i nedeniyle JSX props'u
// `never` olarak çözülüyor; burada kullanılan alt küme için doğru tipe daraltılıyor.
type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

const MARKER_CSS = `
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; overscroll-behavior: none; background: ${colors.surfaceStrong}; }
  #scene {
    position: absolute; inset: 0; overflow: hidden; touch-action: none; user-select: none;
    -webkit-user-select: none; perspective: 1200px; background: ${colors.surfaceStrong};
  }
  :root { --bearing: 0deg; --counter-bearing: 0deg; }
  #tilt {
    position: absolute; left: 0; top: 0; width: 100%; height: 100%;
    transform-origin: 50% 50%; transform: rotateX(0deg) scale(1) rotate(var(--bearing));
    will-change: transform;
  }
  #tilt.smooth { transition: transform 0.45s cubic-bezier(0.22, 0.75, 0.25, 1); }
  body.is3d #tilt { transform: rotateX(55deg) scale(1.8) rotate(var(--bearing)); }
  #tiles, #markers { position: absolute; inset: 0; }
  .tile {
    position: absolute; left: 0; top: 0; width: 256px; height: 256px;
    opacity: 0; transition: opacity 0.16s linear; pointer-events: none;
    user-select: none; -webkit-user-drag: none; background: ${colors.surfaceStrong};
  }
  .tile.loaded { opacity: 1; }
  .m-anchor { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; }
  .m-inner {
    position: absolute; left: 0; top: 0; width: 0; height: 0;
    transform: rotate(var(--counter-bearing)); transform-origin: 50% 50%;
  }
  #tilt.smooth .m-inner { transition: transform 0.45s cubic-bezier(0.22, 0.75, 0.25, 1); }
  body.is3d .m-inner {
    transform: rotate(var(--counter-bearing)) rotateX(-55deg) scale(0.82);
  }
  .six7-marker {
    position: absolute; left: 0; top: 0; transform: translate(-50%, -50%);
    min-width: 36px; height: 36px; border-radius: 999px; padding: 0;
    border: 3px solid ${colors.background}; background: ${colors.accent}; color: ${colors.onPrimary};
    font: 700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    display: inline-flex; align-items: center; justify-content: center;
    box-shadow: 0 3px 10px rgba(17, 20, 24, 0.3); cursor: pointer; touch-action: none;
  }
  .six7-marker.single { width: 36px; overflow: visible; }
  .six7-marker.cluster { padding: 0 5px 0 3px; overflow: visible; }
  .six7-marker.me {
    box-shadow: 0 0 0 3px ${colors.accent}, 0 4px 12px rgba(17, 20, 24, 0.36);
    background: ${colors.primary};
  }
  .six7-marker img { display: block; object-fit: cover; background: ${colors.surfaceStrong}; }
  .six7-marker.single img { width: 30px; height: 30px; border-radius: 50%; }
  .six7-marker.cluster .av {
    width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${colors.background};
    margin-left: -8px; flex: 0 0 auto;
  }
  .six7-marker.cluster .av:first-child { margin-left: 0; }
  .six7-initial { display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
  .six7-marker .six7-badge {
    position: absolute; top: -8px; right: -9px; min-width: 18px; height: 18px;
    padding: 0 4px; border-radius: 9px; background: ${colors.danger}; color: ${colors.onPrimary};
    font: 700 10px/14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    text-align: center; border: 2px solid ${colors.background}; box-sizing: content-box;
  }
  .six7-label {
    position: absolute; left: 0; top: 24px; transform: translateX(-50%);
    padding: 2px 6px; border-radius: 7px; background: ${colors.background};
    color: ${colors.text}; font: 700 10px/14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    white-space: nowrap; box-shadow: 0 1px 4px rgba(17, 20, 24, 0.2); pointer-events: none;
  }
  .attrib {
    position: absolute; left: 8px; bottom: 8px; z-index: 600; pointer-events: none;
    padding: 2px 6px; border-radius: 6px; background: ${colors.background};
    color: ${colors.textSecondary}; font: 500 9px/12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    opacity: 0.88;
  }
  .status {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    z-index: 700; display: flex; align-items: center; gap: 8px; padding: 8px 12px;
    border-radius: 999px; background: ${colors.background}; color: ${colors.textSecondary};
    font: 600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    box-shadow: 0 2px 10px rgba(17, 20, 24, 0.16); pointer-events: none;
  }
  .spinner {
    width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid ${colors.borderStrong}; border-top-color: ${colors.accent};
    animation: six7spin 0.8s linear infinite;
  }
  @keyframes six7spin { to { transform: rotate(360deg); } }
`;

/**
 * Harita motoru tamamen sayfa içine gömülüdür: uzak CDN'den JS/CSS indirmez.
 * Mapbox raster karoları (EXPO_PUBLIC_MAPBOX_TOKEN varsa) ya da OpenStreetMap
 * karoları doğrudan <img> katmanında çizilir; böylece WebView'da WebGL ya da
 * script engeli yüzünden boş harita sorunu oluşmaz. Karo yüklenemezse Mapbox'tan
 * OSM'e otomatik düşer. Köprü API'si (__setMarkers/__setCenter/__flyTo/__set3D,
 * ready/center/marker mesajları) korunur.
 */
function buildHtml(
  token: string | null,
  center: GeoPoint,
  zoom: number,
  threeD: boolean,
  loadingLabel: string
): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  ${MARKER_CSS}
</style>
</head>
<body class="${threeD ? 'is3d' : ''}">
<div id="scene">
  <div id="tilt">
    <div id="tiles"></div>
    <div id="markers"></div>
  </div>
  <div id="attrib" class="attrib"></div>
  <div id="status" class="status"><span class="spinner"></span><span id="statusText"></span></div>
</div>
<script>
(function () {
  var MIN_ZOOM = 1;
  var MAX_ZOOM = 19;
  var mapboxToken = ${safeJson(token)};
  var loadingLabel = ${safeJson(loadingLabel)};
  var scene = document.getElementById('scene');
  var tilt = document.getElementById('tilt');
  var tileLayer = document.getElementById('tiles');
  var markerLayer = document.getElementById('markers');
  var attrib = document.getElementById('attrib');
  var status = document.getElementById('status');
  var statusText = document.getElementById('statusText');
  var tileEls = {};
  var markerNodes = [];
  var osmMode = !mapboxToken;
  var switchingProvider = false;
  var tileErrors = 0;
  var tileFailedSent = false;
  var loadedAnyTile = false;

  var state = {
    centerX: lngToX(${center.longitude}),
    centerY: latToY(${center.latitude}),
    zoom: clamp(${zoom}, MIN_ZOOM, MAX_ZOOM),
    bearing: 0,
    threeD: ${threeD ? 'true' : 'false'},
    w: window.innerWidth || 1,
    h: window.innerHeight || 1
  };

  var animHandle = 0;
  var inertiaHandle = 0;
  var inertia = null;
  var bearingReportTimer = 0;
  var renderFrame = 0;
  var pointers = {};
  var drag = null;
  var pinch = null;
  var lastDragEnd = 0;
  var lastTap = { time: 0, x: 0, y: 0 };
  var wheelReportTimer = 0;

  function post(data) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    }
  }
  window.onerror = function (msg) {
    post({ type: 'error', message: 'JS: ' + msg });
  };

  function clamp(value, min, max) {
    if (!isFinite(value)) return min;
    return Math.max(min, Math.min(max, value));
  }
  function normalizeBearing(value) {
    if (!isFinite(value)) return 0;
    var b = ((Number(value) + 180) % 360 + 360) % 360 - 180;
    return Math.abs(b) < 0.03 ? 0 : b;
  }
  function reportBearing(immediate) {
    if (immediate) {
      if (bearingReportTimer) {
        clearTimeout(bearingReportTimer);
        bearingReportTimer = 0;
      }
      post({ type: 'bearing', bearing: state.bearing });
      return;
    }
    if (bearingReportTimer) return;
    bearingReportTimer = setTimeout(function () {
      bearingReportTimer = 0;
      post({ type: 'bearing', bearing: state.bearing });
    }, 60);
  }
  function applyBearing(value, report) {
    state.bearing = normalizeBearing(value);
    var rootStyle = document.documentElement.style;
    rootStyle.setProperty('--bearing', state.bearing.toFixed(2) + 'deg');
    rootStyle.setProperty('--counter-bearing', (-state.bearing).toFixed(2) + 'deg');
    if (report) reportBearing(false);
  }
  function normalizeX(x) {
    if (!isFinite(x)) return 0.5;
    return ((x % 1) + 1) % 1;
  }
  function wrapDelta(delta) {
    return ((delta + 0.5) % 1 + 1) % 1 - 0.5;
  }
  function lngToX(lng) {
    return normalizeX((Number(lng) + 180) / 360);
  }
  function xToLng(x) {
    return normalizeX(x) * 360 - 180;
  }
  function latToY(lat) {
    var clamped = clamp(Number(lat), -85.05112878, 85.05112878);
    var s = Math.sin(clamped * Math.PI / 180);
    return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  }
  function yToLat(y) {
    var c = clamp(Number(y), 0, 1);
    var n = Math.PI - 2 * Math.PI * c;
    return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }
  function wrapTileX(x, count) {
    return ((x % count) + count) % count;
  }
  function tileUrl(z, x, y) {
    if (mapboxToken && !osmMode) {
      return 'https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/' + z + '/' + x + '/' + y + '?access_token=' + encodeURIComponent(mapboxToken);
    }
    return 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
  }
  function updateAttribution() {
    attrib.textContent = (mapboxToken && !osmMode) ? '© Mapbox · © OpenStreetMap' : '© OpenStreetMap';
  }
  function measure() {
    state.w = window.innerWidth || document.documentElement.clientWidth || 1;
    state.h = window.innerHeight || document.documentElement.clientHeight || 1;
  }
  function cancelInertia() {
    if (inertiaHandle) {
      cancelAnimationFrame(inertiaHandle);
      inertiaHandle = 0;
    }
    inertia = null;
  }
  function cancelAnim() {
    if (animHandle) {
      cancelAnimationFrame(animHandle);
      animHandle = 0;
    }
    cancelInertia();
  }
  function scheduleRender() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(function () {
      renderFrame = 0;
      render();
    });
  }
  function reportCenter(initial) {
    post({
      type: 'center',
      latitude: yToLat(state.centerY),
      longitude: xToLng(state.centerX),
      initial: Boolean(initial)
    });
  }

  function assignTileSrc(el) {
    el.src = tileUrl(el._z, el._wx, el._wy);
  }
  function reloadAllTiles(resetLoaded) {
    Object.keys(tileEls).forEach(function (key) {
      var el = tileEls[key];
      if (resetLoaded) el.classList.remove('loaded');
      assignTileSrc(el);
    });
  }
  function switchToOsm() {
    if (osmMode || switchingProvider) return;
    switchingProvider = true;
    setTimeout(function () {
      osmMode = true;
      switchingProvider = false;
      updateAttribution();
      tileErrors = 0;
      reloadAllTiles(true);
    }, 0);
  }
  function handleTileError(el) {
    if (mapboxToken && !osmMode) {
      switchToOsm();
      return;
    }
    tileErrors += 1;
    if (tileErrors >= 3 && !tileFailedSent) {
      tileFailedSent = true;
      status.style.display = 'none';
      post({ type: 'tilesfailed', message: 'Karolar yüklenemedi.' });
    }
  }
  function makeTileEl() {
    var el = document.createElement('img');
    el.className = 'tile';
    el.alt = '';
    el.draggable = false;
    el.onload = function () {
      el.classList.add('loaded');
      loadedAnyTile = true;
      tileErrors = 0;
      if (status.style.display !== 'none') status.style.display = 'none';
    };
    el.onerror = function () { handleTileError(el); };
    return el;
  }

  function panScreen(dx, dy) {
    var rad = state.bearing * Math.PI / 180;
    var cos = Math.cos(rad);
    var sin = Math.sin(rad);
    var mx = dx * cos + dy * sin;
    var my = -dx * sin + dy * cos;
    var scale = 256 * Math.pow(2, state.zoom);
    var fx = state.threeD ? 1.8 : 1;
    var fy = state.threeD ? 1.03 : 1;
    state.centerX = normalizeX(state.centerX - mx / (scale * fx));
    state.centerY = clamp(state.centerY - my / (scale * fy), 0, 1);
  }

  function renderMarkers(scale) {
    var marginX = 420;
    var marginTop = 480;
    var marginBottom = 500;
    for (var i = 0; i < markerNodes.length; i++) {
      var node = markerNodes[i];
      var dx = wrapDelta(node.x - state.centerX);
      var dy = node.y - state.centerY;
      var px = state.w / 2 + dx * scale;
      var py = state.h / 2 + dy * scale;
      if (px < -marginX || px > state.w + marginX || py < -marginTop || py > state.h + marginBottom) {
        node.anchor.style.display = 'none';
        continue;
      }
      node.anchor.style.display = 'block';
      node.anchor.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
      if (node.loadImages) node.loadImages();
      if (node.label) {
        var minZoom = typeof node.item.labelMinZoom === 'number' ? node.item.labelMinZoom : 0;
        node.label.style.display = state.zoom >= minZoom ? 'block' : 'none';
      }
    }
  }

  function render() {
    var scale = 256 * Math.pow(2, state.zoom);
    var tileZ = clamp(Math.round(state.zoom), 0, MAX_ZOOM);
    var tileN = Math.pow(2, tileZ);
    var tilePx = 256 * Math.pow(2, state.zoom - tileZ);
    var cxTile = state.centerX * tileN;
    var cyTile = state.centerY * tileN;
    var padX = state.w * 0.3 + 96;
    var padY = state.h * 0.3 + 96;
    var diagPad = Math.hypot(state.w / 2, state.h / 2) + 96;
    var halfW = Math.max(state.w / 2 + padX, diagPad);
    var halfH = Math.max(state.h / 2 + padY, diagPad);
    var minTx = Math.floor(cxTile - halfW / tilePx);
    var maxTx = Math.ceil(cxTile + halfW / tilePx);
    var minTy = Math.floor(cyTile - halfH / tilePx);
    var maxTy = Math.ceil(cyTile + halfH / tilePx);
    var used = {};

    for (var tx = minTx; tx <= maxTx; tx++) {
      var wx = wrapTileX(tx, tileN);
      for (var ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= tileN) continue;
        var key = tileZ + '|' + tx + '|' + ty;
        used[key] = true;
        var el = tileEls[key];
        if (!el) {
          el = makeTileEl();
          el._z = tileZ;
          el._wx = wx;
          el._wy = ty;
          tileEls[key] = el;
          tileLayer.appendChild(el);
          assignTileSrc(el);
        }
        el._z = tileZ;
        el._wx = wx;
        el._wy = ty;
        var size = Math.ceil(tilePx) + 1;
        var left = state.w / 2 + (tx - cxTile) * tilePx;
        var top = state.h / 2 + (ty - cyTile) * tilePx;
        el.style.width = size + 'px';
        el.style.height = size + 'px';
        el.style.transform = 'translate3d(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px,0)';
      }
    }
    Object.keys(tileEls).forEach(function (key) {
      if (!used[key]) {
        var stale = tileEls[key];
        if (stale.parentNode) stale.parentNode.removeChild(stale);
        delete tileEls[key];
      }
    });

    renderMarkers(scale);
  }

  function animateTo(latitude, longitude, nextZoom, duration, done, resetBearing) {
    cancelAnim();
    var startX = state.centerX;
    var startY = state.centerY;
    var startZ = state.zoom;
    var startB = state.bearing;
    var endX = startX + wrapDelta(lngToX(longitude) - startX);
    var endY = clamp(latToY(latitude), 0, 1);
    var endZ = clamp(Number(nextZoom) || startZ, MIN_ZOOM, MAX_ZOOM);
    var dB = resetBearing ? ((0 - startB + 540) % 360) - 180 : 0;
    var startedAt = Date.now();
    function step() {
      var p = Math.min(1, (Date.now() - startedAt) / Math.max(1, duration));
      var eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      state.centerX = normalizeX(startX + (endX - startX) * eased);
      state.centerY = startY + (endY - startY) * eased;
      state.zoom = startZ + (endZ - startZ) * eased;
      if (resetBearing && dB !== 0) applyBearing(startB + dB * eased, false);
      render();
      if (p < 1) {
        animHandle = requestAnimationFrame(step);
      } else {
        animHandle = 0;
        state.centerX = normalizeX(endX);
        state.centerY = endY;
        state.zoom = endZ;
        if (resetBearing) applyBearing(0, true);
        render();
        if (done) done();
      }
    }
    animHandle = requestAnimationFrame(step);
  }

  function buildMarker(item) {
    var anchor = document.createElement('div');
    anchor.className = 'm-anchor';
    var inner = document.createElement('div');
    inner.className = 'm-inner';
    var btn = document.createElement('button');
    btn.type = 'button';
    var fallback = item.fallback ? String(item.fallback) : String(item.title || '?').slice(0, 1).toUpperCase();
    var urls = [];
    if (Array.isArray(item.images)) {
      for (var i = 0; i < item.images.length && urls.length < 3; i++) {
        var candidate = item.images[i];
        if (typeof candidate === 'string' && /^https?:/i.test(candidate) && urls.indexOf(candidate) < 0) {
          urls.push(candidate);
        }
      }
    } else if (typeof item.imageUrl === 'string' && /^https?:/i.test(item.imageUrl)) {
      urls.push(item.imageUrl);
    }
    var isCluster = urls.length > 1;
    btn.className = 'six7-marker ' + (isCluster ? 'cluster' : 'single') + (item.kind === 'me' ? ' me' : '');
    btn.setAttribute('aria-label', String(item.title || ''));
    var pendingImages = [];
    if (!urls.length) {
      var initial = document.createElement('span');
      initial.className = 'six7-initial';
      initial.textContent = fallback;
      btn.appendChild(initial);
    } else {
      var remaining = urls.length;
      urls.forEach(function (url) {
        var img = document.createElement('img');
        if (isCluster) img.className = 'av';
        img.alt = '';
        img.draggable = false;
        img.onerror = function () {
          if (img.parentNode) img.parentNode.removeChild(img);
          remaining -= 1;
          if (remaining <= 0 && !btn.querySelector('img')) {
            btn.className = 'six7-marker single' + (item.kind === 'me' ? ' me' : '');
            var fallbackEl = document.createElement('span');
            fallbackEl.className = 'six7-initial';
            fallbackEl.textContent = fallback;
            btn.insertBefore(fallbackEl, btn.firstChild);
          }
        };
        img.setAttribute('data-src', url);
        pendingImages.push(img);
        btn.appendChild(img);
      });
    }
    var loadImages = function () {
      if (!pendingImages.length) return;
      var queue = pendingImages;
      pendingImages = [];
      for (var q = 0; q < queue.length; q++) {
        var pending = queue[q];
        pending.src = pending.getAttribute('data-src');
      }
    };
    if (item.badge && item.badge > 0) {
      var badge = document.createElement('span');
      badge.className = 'six7-badge';
      badge.textContent = item.badge > 999 ? '999+' : String(item.badge);
      btn.appendChild(badge);
    }
    btn.addEventListener('click', function (event) {
      event.stopPropagation();
      if (Date.now() - lastDragEnd < 260) return;
      post({ type: 'marker', id: item.id });
    });
    inner.appendChild(btn);
    var label = null;
    if (item.label) {
      label = document.createElement('div');
      label.className = 'six7-label';
      label.textContent = String(item.label);
      inner.appendChild(label);
    }
    anchor.appendChild(inner);
    return { anchor: anchor, btn: btn, label: label, loadImages: loadImages };
  }

  window.__setMarkers = function (items) {
    markerNodes = [];
    while (markerLayer.firstChild) markerLayer.removeChild(markerLayer.firstChild);
    var list = Array.isArray(items) ? items : [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.latitude !== 'number' || typeof item.longitude !== 'number') continue;
      if (!isFinite(item.latitude) || !isFinite(item.longitude)) continue;
      var built = buildMarker(item);
      built.anchor.style.zIndex = item.kind === 'me' ? '300' : String(100 + i);
      markerLayer.appendChild(built.anchor);
      markerNodes.push({
        item: item,
        anchor: built.anchor,
        label: built.label,
        loadImages: built.loadImages,
        x: lngToX(item.longitude),
        y: latToY(item.latitude)
      });
    }
    scheduleRender();
  };

  window.__setCenter = function (latitude, longitude, nextZoom) {
    cancelAnim();
    var lat = Number(latitude);
    var lng = Number(longitude);
    if (!isFinite(lat) || !isFinite(lng)) return;
    var targetX = lngToX(lng);
    var targetY = clamp(latToY(lat), 0, 1);
    var targetZ = clamp(Number(nextZoom) || state.zoom, MIN_ZOOM, MAX_ZOOM);
    var changed =
      Math.abs(wrapDelta(targetX - state.centerX)) > 1e-7 ||
      Math.abs(targetY - state.centerY) > 1e-7 ||
      Math.abs(targetZ - state.zoom) > 1e-4;
    state.centerX = targetX;
    state.centerY = targetY;
    state.zoom = targetZ;
    render();
    if (changed) reportCenter(false);
  };

  window.__flyTo = function (latitude, longitude, nextZoom) {
    var lat = Number(latitude);
    var lng = Number(longitude);
    if (!isFinite(lat) || !isFinite(lng)) return;
    animateTo(lat, lng, Number(nextZoom) || 14, 650, function () {
      reportCenter(false);
    }, true);
  };

  window.__set3D = function (on) {
    state.threeD = Boolean(on);
    tilt.classList.add('smooth');
    if (state.threeD) document.body.classList.add('is3d');
    else document.body.classList.remove('is3d');
    scheduleRender();
    setTimeout(function () { tilt.classList.remove('smooth'); }, 480);
  };

  window.__setBearing = function (deg) {
    cancelAnim();
    tilt.classList.remove('smooth');
    applyBearing(Number(deg) || 0, true);
    render();
  };

  window.__resetNorth = function () {
    cancelAnim();
    if (Math.abs(state.bearing) < 0.1) {
      applyBearing(0, true);
      return;
    }
    tilt.classList.remove('smooth');
    var startB = state.bearing;
    var startedAt = Date.now();
    function step() {
      var p = Math.min(1, (Date.now() - startedAt) / 320);
      var eased = 1 - Math.pow(1 - p, 2.2);
      applyBearing(startB * (1 - eased), false);
      if (p < 1) {
        animHandle = requestAnimationFrame(step);
      } else {
        animHandle = 0;
        applyBearing(0, true);
      }
    }
    animHandle = requestAnimationFrame(step);
  };

  window.__retryTiles = function () {
    tileErrors = 0;
    tileFailedSent = false;
    osmMode = !mapboxToken;
    updateAttribution();
    statusText.textContent = loadingLabel;
    status.style.display = 'flex';
    reloadAllTiles(true);
    render();
  };

  function startInertia(vx, vy, va, allowInertia) {
    cancelInertia();
    vx = Number(vx) || 0;
    vy = Number(vy) || 0;
    va = Number(va) || 0;
    if (allowInertia === false) {
      reportCenter(false);
      reportBearing(false);
      return;
    }
    var speed = Math.hypot(vx, vy);
    if (speed > 4.5) {
      vx = vx / speed * 4.5;
      vy = vy / speed * 4.5;
      speed = 4.5;
    }
    if (Math.abs(va) > 220) va = va > 0 ? 220 : -220;
    if (speed < 0.05 && Math.abs(va) < 0.02) {
      reportCenter(false);
      reportBearing(false);
      return;
    }
    tilt.classList.remove('smooth');
    inertia = { vx: vx, vy: vy, va: va, last: Date.now() };
    function step() {
      if (!inertia) return;
      var now = Date.now();
      var dt = Math.min(40, Math.max(1, now - inertia.last));
      inertia.last = now;
      if (inertia.vx || inertia.vy) panScreen(inertia.vx * dt, inertia.vy * dt);
      if (inertia.va) applyBearing(state.bearing + inertia.va * dt, false);
      var decay = Math.pow(0.92, dt / 16.67);
      inertia.vx *= decay;
      inertia.vy *= decay;
      inertia.va *= decay;
      render();
      if (Math.hypot(inertia.vx, inertia.vy) < 0.015 && Math.abs(inertia.va) < 0.005) {
        inertia = null;
        inertiaHandle = 0;
        reportCenter(false);
        reportBearing(false);
      } else {
        inertiaHandle = requestAnimationFrame(step);
      }
    }
    inertiaHandle = requestAnimationFrame(step);
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    var ids = Object.keys(pointers);
    var now = Date.now();
    cancelAnim();
    tilt.classList.remove('smooth');
    if (ids.length === 1) {
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        vx: 0,
        vy: 0,
        lastT: now,
        lastMoveT: 0
      };
    } else if (ids.length === 2) {
      drag = null;
      var a = pointers[ids[0]];
      var b = pointers[ids[1]];
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        vx: 0,
        vy: 0,
        va: 0,
        lastT: now,
        lastMoveT: 0,
        moved: false
      };
    }
  }

  function onPointerMove(event) {
    if (!pointers[event.pointerId]) return;
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    if (event.cancelable) event.preventDefault();
    var ids = Object.keys(pointers);
    var now = Date.now();
    if (ids.length >= 2 && pinch) {
      var a = pointers[ids[0]];
      var b = pointers[ids[1]];
      var dist = Math.hypot(a.x - b.x, a.y - b.y);
      var mx = (a.x + b.x) / 2;
      var my = (a.y + b.y) / 2;
      var angle = Math.atan2(b.y - a.y, b.x - a.x);
      var dt = Math.max(1, now - pinch.lastT);
      if (pinch.dist > 0 && dist > 0) {
        var dz = Math.log2(dist / pinch.dist);
        if (Math.abs(dz) > 0.002) {
          state.zoom = clamp(state.zoom + dz, MIN_ZOOM, MAX_ZOOM);
          pinch.dist = dist;
          pinch.moved = true;
        }
      }
      var dAng = angle - pinch.angle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      var dDeg = dAng * 180 / Math.PI;
      if (Math.abs(dDeg) > 0.12) {
        applyBearing(state.bearing + dDeg, false);
        pinch.va = pinch.va * 0.62 + (dDeg / dt) * 0.38;
        pinch.angle = angle;
        pinch.moved = true;
      }
      var pdx = mx - pinch.mx;
      var pdy = my - pinch.my;
      if (Math.abs(pdx) > 0.3 || Math.abs(pdy) > 0.3) {
        panScreen(pdx, pdy);
        pinch.vx = pinch.vx * 0.62 + (pdx / dt) * 0.38;
        pinch.vy = pinch.vy * 0.62 + (pdy / dt) * 0.38;
        pinch.mx = mx;
        pinch.my = my;
        pinch.moved = true;
      }
      pinch.lastT = now;
      if (pinch.moved) pinch.lastMoveT = now;
      scheduleRender();
      return;
    }
    if (drag && drag.id === event.pointerId) {
      var dx = event.clientX - drag.x;
      var dy = event.clientY - drag.y;
      if (Math.abs(event.clientX - drag.startX) > 3 || Math.abs(event.clientY - drag.startY) > 3) {
        drag.moved = true;
      }
      var mdt = Math.max(1, now - drag.lastT);
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.lastT = now;
      if (drag.moved && (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01)) {
        panScreen(dx, dy);
        drag.vx = drag.vx * 0.65 + (dx / mdt) * 0.35;
        drag.vy = drag.vy * 0.65 + (dy / mdt) * 0.35;
        drag.lastMoveT = now;
        scheduleRender();
      }
    }
  }

  function onPointerUp(event) {
    if (!pointers[event.pointerId]) return;
    delete pointers[event.pointerId];
    var ids = Object.keys(pointers);
    var now = Date.now();
    var allowInertia = event.type === 'pointerup';
    var fromMarker = event.target && event.target.closest && event.target.closest('.six7-marker');
    if (drag && drag.id === event.pointerId) {
      if (drag.moved) {
        lastDragEnd = now;
        var recent = now - drag.lastMoveT < 90;
        startInertia(recent ? drag.vx : 0, recent ? drag.vy : 0, 0, allowInertia);
      } else if (!fromMarker && allowInertia) {
        var tapNow = Date.now();
        if (tapNow - lastTap.time < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 32) {
          lastTap.time = 0;
          animateTo(yToLat(state.centerY), xToLng(state.centerX), state.zoom + 1, 260, function () {
            reportCenter(false);
          }, false);
        } else {
          lastTap = { time: tapNow, x: event.clientX, y: event.clientY };
        }
      }
      drag = null;
    }
    if (pinch && ids.length < 2) {
      var wasMoved = pinch.moved;
      var recentPinch = now - pinch.lastMoveT < 90;
      var pvx = recentPinch ? pinch.vx : 0;
      var pvy = recentPinch ? pinch.vy : 0;
      var pva = recentPinch ? pinch.va : 0;
      pinch = null;
      if (ids.length === 1) {
        if (wasMoved) {
          reportCenter(false);
          reportBearing(false);
        }
        var rem = pointers[ids[0]];
        drag = {
          id: ids[0],
          x: rem.x,
          y: rem.y,
          startX: rem.x,
          startY: rem.y,
          moved: false,
          vx: 0,
          vy: 0,
          lastT: now,
          lastMoveT: 0
        };
      } else if (wasMoved) {
        startInertia(pvx, pvy, pva, allowInertia);
      }
    }
  }

  scene.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  scene.addEventListener('wheel', function (event) {
    if (event.cancelable) event.preventDefault();
    cancelAnim();
    var delta = event.deltaY < 0 ? 0.5 : -0.5;
    state.zoom = clamp(state.zoom + delta, MIN_ZOOM, MAX_ZOOM);
    scheduleRender();
    clearTimeout(wheelReportTimer);
    wheelReportTimer = setTimeout(function () { reportCenter(false); }, 180);
  }, { passive: false });
  window.addEventListener('resize', function () {
    measure();
    scheduleRender();
  });

  updateAttribution();
  statusText.textContent = loadingLabel;
  applyBearing(0, false);
  if (${threeD ? 'true' : 'false'}) document.body.classList.add('is3d');
  measure();
  render();
  post({ type: 'ready' });
  reportCenter(true);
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
  focusZoom = 14,
  focusKey,
  threeD = false,
  onMarkerPress,
  onCenterChange,
  onBearingChange,
  resetNorthKey,
  style,
}: MapboxViewProps) {
  const { t } = useI18n();
  const webRef = useRef<WebViewInstance>(null);
  const [mapCenter] = useState(initialCenter);
  const [mapZoom] = useState(initialZoom);
  const [initialThreeD] = useState(threeD);
  const loadingLabel = t('common.loading');
  const readyRef = useRef(false);
  const pendingRef = useRef<string[]>([]);
  const markersJsonRef = useRef('');
  const [failed, setFailed] = useState(false);
  const [tileIssue, setTileIssue] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [failNote, setFailNote] = useState<string | null>(null);

  const html = useMemo(
    () => buildHtml(env.mapboxToken, mapCenter, mapZoom, initialThreeD, loadingLabel),
    [mapCenter, mapZoom, initialThreeD, loadingLabel]
  );

  const degrade = useCallback((note?: string) => {
    if (note) setFailNote(note);
    setFailed(true);
  }, []);

  // Motor hiç "ready" göndermezse (takılan web görünümü, sessiz hata) 12 sn'de düşür.
  useEffect(() => {
    if (failed || Platform.OS === 'web') return undefined;
    const timer = setTimeout(() => {
      if (!readyRef.current) degrade('Harita motoru yanıt vermedi (ağ ya da web görünümü).');
    }, 12000);
    return () => clearTimeout(timer);
  }, [degrade, html, failed]);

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
      imageUrl: marker.imageUrl ?? null,
      images: marker.images ?? null,
      badge: marker.badge ?? null,
      label: marker.label ?? null,
      labelMinZoom: marker.labelMinZoom ?? null,
      fallback: marker.fallback ?? null,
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
  }, [initialCenter.latitude, initialCenter.longitude, initialZoom, reloadKey, send]);

  useEffect(() => {
    if (!focusPoint) return;
    send(
      `window.__flyTo && window.__flyTo(${focusPoint.latitude}, ${focusPoint.longitude}, ${focusZoom})`
    );
  }, [focusPoint, focusZoom, focusKey, reloadKey, send]);

  useEffect(() => {
    send(`window.__set3D && window.__set3D(${threeD ? 'true' : 'false'})`);
  }, [threeD, reloadKey, send]);

  useEffect(() => {
    if (resetNorthKey === undefined) return;
    send('window.__resetNorth && window.__resetNorth()');
  }, [resetNorthKey, reloadKey, send]);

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
      if (message.type === 'bearing') {
        const nextBearing = Number(message.bearing);
        if (Number.isFinite(nextBearing)) onBearingChange?.(nextBearing);
        return;
      }
      if (message.type === 'tilesfailed') {
        setTileIssue(true);
        return;
      }
      if (message.type === 'error') {
        degrade(typeof message.message === 'string' ? message.message : 'Harita motoru hata verdi.');
      }
    },
    [onCenterChange, onMarkerPress, onBearingChange, degrade]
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
        {failNote ? (
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {failNote}
          </AppText>
        ) : null}
        {failed ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              readyRef.current = false;
              pendingRef.current = [];
              markersJsonRef.current = '';
              setFailed(false);
              setFailNote(null);
              setTileIssue(false);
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
        bounces={false}
        overScrollMode="never"
        contentInsetAdjustmentBehavior="never"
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
      {tileIssue ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '48%',
            alignItems: 'center',
          }}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setTileIssue(false);
              send('window.__retryTiles && window.__retryTiles()');
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
              shadowColor: colors.text,
              shadowOpacity: 0.16,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            })}
          >
            <Ionicons name="refresh" size={14} color={colors.accent} />
            <AppText variant="caption" color={colors.text}>
              {t('maps.tilesUnavailable')} {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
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
