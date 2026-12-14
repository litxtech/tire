// iOS'ta canlı görüşme sırasında tüm ekran-koruma kilitlerini askıya alan paylaşılan kapı.
//
// Gerekçe: expo-screen-capture'ın iOS SecureWindowCanvas uygulaması, pencerenin
// layer'ını güvenli bir UITextField canvas'ına taşır (window.layer removeFromSuperlayer
// + canvasLayer.addSublayer). Bu yeniden konumlandırma sırasında native video yüzeyleri
// (LiveKit VideoView) render edemez; arayüz görünürken görüşme videosu siyah kalır.
// Android'de FLAG_SECURE video render'ını etkilemediği için kapı yalnızca iOS'ta kullanılır.

let liveCallOnIOS = false;
const listeners = new Set<() => void>();

export function isLiveCallOnIOS(): boolean {
  return liveCallOnIOS;
}

export function setLiveCallOnIOS(active: boolean): void {
  if (liveCallOnIOS === active) return;
  liveCallOnIOS = active;
  for (const listener of listeners) listener();
}

export function subscribeCaptureGate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
