import { useMemo } from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';
import {
  facePatchFor,
  resolveFace,
  resolveSkinTone,
  skinBaseSource,
  toneOverlayFor,
  type FaceExpression,
  type SkinTone,
} from '../appearance';
import { LAYER_CANVAS, LAYER_PORTRAIT, resolveWardrobeItem } from '../catalog';
import { useRemoteWardrobeSnapshot } from '../remoteWardrobe';
import type { CharacterGender, WardrobeLook, WardrobeSlot } from '../types';

/** Gövde katmanları: üst → alt → ayakkabı/terlik; ardından yüz ifadesi, sonra saç/sakal. */
const BODY_ORDER: WardrobeSlot[] = ['top', 'bottom', 'shoes', 'slippers'];
const HEAD_ORDER: WardrobeSlot[] = ['hair', 'beard'];

interface StackEntry {
  key: string;
  meta: { source: ImageSourcePropType; x: number; y: number; w: number; h: number };
}

/**
 * Özel (katmanlı) karakter: temel manken görselinin üzerine seçilen parçalar
 * 768×1024 kanvas koordinatlarına göre üst üste bindirilir. Tüm katmanlar
 * paket içi PNG'lerdir; ağ isteği yapılmaz. Ten rengi 'tan' dışındaysa temel
 * manken o tonun görseliyle değişir ve her katmandaki ten bölgeleri tona
 * boyayan saydam kaplama katmanın üstüne eklenir. Yüz ifadesi yaması gövde
 * katmanlarının üstüne, saç/sakalın altına çizilir (kahküller yüzün üstünde kalır).
 */
export function LayeredCharacter({
  gender,
  look,
  skin,
  face,
  width,
  height,
  left = 0,
  top = 0,
}: {
  gender: CharacterGender;
  look: WardrobeLook;
  skin?: SkinTone;
  face?: FaceExpression;
  /** Görüntülenecek kanvas ölçüsü (dp); kanvas oranı 3:4 korunmalıdır. */
  width: number;
  height: number;
  left?: number;
  top?: number;
}) {
  // Yönetici onaylı uzaktan parçalar sunucudan gelince (veya güncellenince)
  // katmanlar yeniden çözümlenir; paket içi parçalarda ek istek yapılmaz.
  const catalog = useRemoteWardrobeSnapshot();
  const layers = useMemo(() => {
    const stack: StackEntry[] = [];
    const tone = resolveSkinTone(skin);
    const expression = resolveFace(face);
    const pushSlot = (slot: WardrobeSlot) => {
      const item = resolveWardrobeItem(gender, slot, look[slot], catalog);
      if (!item?.layer) return;
      const layer = item.layer;
      stack.push({ key: `${slot}-${item.id}`, meta: layer });
      const overlay = toneOverlayFor(tone, layer.source);
      if (overlay) {
        stack.push({
          key: `${slot}-${item.id}-tone-${tone}`,
          meta: overlay,
        });
      }
    };
    for (const slot of BODY_ORDER) pushSlot(slot);
    const patch = facePatchFor(gender, expression, tone);
    if (patch) stack.push({ key: `face-${expression}-${tone}`, meta: patch });
    for (const slot of HEAD_ORDER) pushSlot(slot);
    return stack;
  }, [gender, look, catalog, skin, face]);

  const base = skinBaseSource(gender, resolveSkinTone(skin));
  const kx = width / LAYER_CANVAS.w;
  const ky = height / LAYER_CANVAS.h;

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left, top, width, height }}
    >
      <Image
        source={base}
        resizeMode="stretch"
        fadeDuration={0}
        style={{ width, height }}
      />
      {layers.map(({ key, meta }) => (
        <Image
          key={key}
          source={meta.source}
          resizeMode="stretch"
          fadeDuration={0}
          style={{
            position: 'absolute',
            left: meta.x * kx,
            top: meta.y * ky,
            width: meta.w * kx,
            height: meta.h * ky,
          }}
        />
      ))}
    </View>
  );
}

/**
 * Özel karakterin daire portresi: kanvasın baş bölgesi kare kırpılıp daire
 * içine yerleştirilir (hazır kombinlerdeki portraitCrop ile aynı görünüm).
 */
export function LayeredPortrait({
  gender,
  look,
  skin,
  face,
  size,
}: {
  gender: CharacterGender;
  look: WardrobeLook;
  skin?: SkinTone;
  face?: FaceExpression;
  size: number;
}) {
  const crop = LAYER_PORTRAIT;
  const scale = size / crop.size;
  return (
    <View style={{ width: size, height: size, overflow: 'hidden' }}>
      <LayeredCharacter
        gender={gender}
        look={look}
        skin={skin}
        face={face}
        width={LAYER_CANVAS.w * scale}
        height={LAYER_CANVAS.h * scale}
        left={-crop.originX[gender] * scale}
        top={-crop.originY[gender] * scale}
      />
    </View>
  );
}
