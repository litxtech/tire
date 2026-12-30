/**
 * Hikâye kapatılırken "toplanıp avatarın içine girme" animasyonu için şerit
 * kartlarının ekran üzerindeki dikdörtgenleri. Bileşenler yerleşimlerini
 * buraya kaydeder; tam ekran izleyici kapanışta okuyup yolculuğu hesaplar.
 *
 * Kayıt bilinçli olarak React durumu değil modül düzeyi bir haritadır:
 * yerleşim ölçümleri sık değişir, durum olarak tutulsaydı her ölçümde tüm
 * şerit yeniden render olurdu.
 */

export interface HeroAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const anchors = new Map<string, HeroAnchor>();

export function registerHeroAnchor(userId: string, anchor: HeroAnchor | null): void {
  if (!userId) return;
  if (!anchor || anchor.width <= 0 || anchor.height <= 0) {
    anchors.delete(userId);
    return;
  }
  anchors.set(userId, anchor);
}

export function readHeroAnchor(userId: string | null | undefined): HeroAnchor | null {
  if (!userId) return null;
  return anchors.get(userId) ?? null;
}

export function clearHeroAnchors(): void {
  anchors.clear();
}

/**
 * Kapalı kutudan (avatar) açık kutuya (tam ekran) geçiş için Animated
 * dönüşüm değerleri. İzleyici tam ekranda durduğu için ölçek 1'dir;
 * kapanışta hedef avatardır.
 */
export function heroTransform(
  from: HeroAnchor,
  to: HeroAnchor,
  screen: { width: number; height: number }
): { translateX: number; translateY: number; scale: number } {
  const scale = to.width > 0 ? to.width / Math.max(1, screen.width) : 0.1;
  return {
    // transform origin merkez olduğu için merkezi fark, ölçek farkına göre düzeltilir.
    translateX: to.x + to.width / 2 - screen.width / 2,
    translateY: to.y + to.height / 2 - screen.height / 2,
    scale: Math.max(0.02, Math.min(1, scale)),
  };
}
