import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

interface VideoPlayerModalProps {
  visible: boolean;
  url: string | null;
  onClose: () => void;
  /**
   * Native Modal yerine aynı pencere içinde kaplama olarak çizer. Korunan
   * ekranlarda (FLAG_SECURE / iOS güvenli canvas) Modal ayrı pencere açtığı
   * için korumayı aşabiliyordu; tek kullanımlık video görüntüleyicisi bunu
   * kullanır.
   */
  inline?: boolean;
  /** Başlık; inline görüntüleyicide boş bırakılırsa yalnız kapat düğmesi olur. */
  title?: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&#39;');
}

function buildHtml(url: string): string {
  const src = escapeHtmlAttr(url);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; -webkit-tap-highlight-color: transparent; }
  #stage { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
  video { width: 100%; height: 100%; object-fit: contain; background: #000; }
  /* Kontroller varsayılan olarak gizli; videoya dokununca belirir ve oynatma
     sırasında birkaç saniye sonra kendiliğinden kaybolur. */
  #controls {
    position: absolute; left: 0; right: 0; bottom: 0;
    padding: 30px 16px 20px;
    display: flex; align-items: center; gap: 12px;
    background: linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0));
    opacity: 0; pointer-events: none;
    transition: opacity 180ms ease;
    color: #fff; font: 13px -apple-system, system-ui, sans-serif;
  }
  #controls.visible { opacity: 1; pointer-events: auto; }
  #toggle {
    width: 34px; height: 34px; border: 0; border-radius: 17px;
    background: rgba(255,255,255,0.18); color: #fff;
    display: flex; align-items: center; justify-content: center;
    padding: 0; flex: 0 0 auto;
  }
  #toggle svg { width: 16px; height: 16px; }
  #seek {
    flex: 1; height: 18px; margin: 0; -webkit-appearance: none; appearance: none; background: transparent;
  }
  #seek::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: rgba(255,255,255,0.28); }
  #seek::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 7px; background: #fff; }
  #time { font-variant-numeric: tabular-nums; opacity: 0.92; flex: 0 0 auto; }
</style>
</head>
<body>
<div id="stage">
  <video src="${src}" autoplay playsinline preload="metadata"></video>
</div>
<div id="controls">
  <button id="toggle" type="button" aria-label="play/pause">
    <svg id="icon-pause" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
    <svg id="icon-play" viewBox="0 0 24 24" fill="currentColor" style="display:none"><path d="M8 5.5v13l11-6.5z"/></svg>
  </button>
  <input id="seek" type="range" min="0" max="1000" value="0" step="1" />
  <span id="time">0:00</span>
</div>
<script>
  var video = document.querySelector('video');
  var controls = document.getElementById('controls');
  var toggle = document.getElementById('toggle');
  var iconPlay = document.getElementById('icon-play');
  var iconPause = document.getElementById('icon-pause');
  var seek = document.getElementById('seek');
  var timeEl = document.getElementById('time');
  var hideTimer = null;
  var seeking = false;

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var total = Math.floor(sec);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function syncIcons() {
    var paused = video.paused;
    iconPlay.style.display = paused ? 'block' : 'none';
    iconPause.style.display = paused ? 'none' : 'block';
  }
  function clearHide() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
  }
  function scheduleHide() {
    clearHide();
    if (video.paused) return;
    hideTimer = setTimeout(function () {
      controls.classList.remove('visible');
    }, 2600);
  }
  function showControls() {
    controls.classList.add('visible');
    scheduleHide();
  }
  function toggleControls() {
    if (controls.classList.contains('visible')) {
      clearHide();
      controls.classList.remove('visible');
    } else {
      showControls();
    }
  }
  function onPlaybackChange() {
    syncIcons();
    if (video.paused) {
      showControls();
    } else {
      scheduleHide();
    }
  }

  document.getElementById('stage').addEventListener('click', toggleControls);
  controls.addEventListener('click', function (e) { e.stopPropagation(); });

  toggle.addEventListener('click', function () {
    if (video.paused) video.play(); else video.pause();
  });

  video.addEventListener('play', onPlaybackChange);
  video.addEventListener('pause', onPlaybackChange);
  video.addEventListener('ended', onPlaybackChange);

  video.addEventListener('timeupdate', function () {
    if (seeking) return;
    if (isFinite(video.duration) && video.duration > 0) {
      seek.value = String(Math.round((video.currentTime / video.duration) * 1000));
    }
    timeEl.textContent = fmt(video.currentTime);
  });
  seek.addEventListener('input', function () {
    seeking = true;
    var d = video.duration;
    if (isFinite(d) && d > 0) {
      video.currentTime = (Number(seek.value) / 1000) * d;
    }
    timeEl.textContent = fmt(video.currentTime);
  });
  seek.addEventListener('change', function () { seeking = false; });

  video.addEventListener('error', function () {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('error');
  });
  syncIcons();
</script>
</body>
</html>`;
}

export function VideoPlayerModal({
  visible,
  url,
  onClose,
  inline = false,
  title,
}: VideoPlayerModalProps) {
  const { t } = useI18n();
  const [reloadKey, setReloadKey] = useState(0);
  const [failed, setFailed] = useState(false);
  const html = useMemo(() => (url ? buildHtml(url) : ''), [url]);

  if (!visible || !url) return null;

  const headerTitle = title ?? (inline ? null : t('messages.previewVideo'));
  const content = (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            gap: spacing.md,
          }}
        >
          {headerTitle ? (
            <AppText variant="body" color="#fff" style={{ flex: 1 }} numberOfLines={1}>
              {headerTitle}
            </AppText>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={10}
            onPress={onClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.16)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
        </View>

        {failed ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl }}>
            <Ionicons name="videocam-off-outline" size={36} color="rgba(255,255,255,0.6)" />
            <AppText variant="body" color="rgba(255,255,255,0.8)" style={{ textAlign: 'center' }}>
              {t('messages.videoError')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFailed(false);
                setReloadKey((value) => value + 1);
              }}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.16)',
              }}
            >
              <AppText variant="body" color="#fff">
                {t('common.retry')}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <WebView
            key={reloadKey}
            source={{ html }}
            originWhitelist={['*']}
            javaScriptEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            setSupportMultipleWindows={false}
            scrollEnabled={false}
            onMessage={(event) => {
              if (event.nativeEvent.data === 'error') setFailed(true);
            }}
            onError={() => setFailed(true)}
            style={{ flex: 1, backgroundColor: '#000' }}
          />
        )}
      </SafeAreaView>
  );

  if (inline) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.inlineOverlay]} pointerEvents="auto">
        {content}
      </View>
    );
  }

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineOverlay: {
    backgroundColor: '#000',
    zIndex: 3000,
    elevation: 3000,
  },
});
