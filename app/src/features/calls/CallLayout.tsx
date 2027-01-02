import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  flowItemStyle,
  getLayoutIndex,
  useAppLayout,
  useLayoutNode,
  zoneKeys,
  type LayoutEntry,
  type LayoutNode,
  type LayoutNodeMap,
  type LayoutShape,
  type LayoutSize,
} from '@/features/appLayout';

/**
 * Görüntülü görüşme ekranının yerleşim bağlantısı.
 *
 * Buradaki her şey YALNIZCA stil, sıra ve görünürlük okur: canlı görüşmenin
 * bağlantı, medya veya fatura durumuna dokunmaz. Yayınlanan yerleşim belgesi
 * değiştiğinde sadece bu kontrol sarmalayıcıları yeniden çizilir; LiveKitRoom,
 * VideoTrack, SelfPreview ve CallEffectsLayer ağacı aynı kalır.
 *
 * Böylece yönetici görüşme sürerken butonu taşıyabilir, küçültüp büyütebilir;
 * karşı tarafın görüntüsü/sesi kesilmeden değişiklik anında ekrana yansır.
 */

export const CALL_LAYOUT_SCREEN = 'call' as const;

const SIZE_FACTOR: Record<LayoutSize, number> = { sm: 0.82, md: 1, lg: 1.2 };

export function callScale(size?: LayoutSize): number {
  return size ? SIZE_FACTOR[size] : 1;
}

/** Buton şekli yalnızca köşe yumuşaklığını değiştirir; çağrı davranışını değil. */
export function callShapeStyle(shape?: LayoutShape): ViewStyle | undefined {
  if (!shape) return undefined;
  if (shape === 'compact') return { borderRadius: 12 };
  if (shape === 'circle' || shape === 'pill') return { borderRadius: 999 };
  return undefined;
}

export interface CallControlState {
  node?: LayoutNode;
  scale: number;
  shape?: LayoutShape;
  floating: boolean;
}

/**
 * Tek bir görüşme kontrolünün yerleşim kaydına abone olur. Kontrol düğmesi
 * `children` içinde çizilir; sarmalayıcı ekstra View üretmez, böylece akış
 * düzeni (satır/boşluk) bozulmaz.
 */
export function CallControlVariant({
  layoutKey,
  children,
}: {
  layoutKey: string;
  children: (state: CallControlState) => ReactNode;
}) {
  const node = useLayoutNode(layoutKey);
  return (
    <>
      {children({
        node,
        scale: callScale(node?.size),
        shape: node?.shape,
        floating: node?.place === 'float',
      })}
    </>
  );
}

/**
 * Uygulamanın LayoutZone'unun görüşme ekranına özel eşi. Tek farkı büyüyen
 * öğenin (mesaj çubuğu) sarmalayıcısının satır yönlü olması: böylece içindeki
 * `flex: 1` çubuk yüksekliğini kaybetmez.
 */
export function CallLayoutZone({
  screen = CALL_LAYOUT_SCREEN,
  zone,
  nodes,
  style,
}: {
  screen?: typeof CALL_LAYOUT_SCREEN;
  zone: string;
  nodes: LayoutNodeMap;
  style?: StyleProp<ViewStyle>;
}) {
  useAppLayout();
  const index = getLayoutIndex();
  const keys = zoneKeys(screen, zone, nodes);

  if (keys.length === 0) return null;

  const items = keys
    .map((key) => ({ key, entry: nodes[key], node: index.get(key) }))
    .filter((item): item is { key: string; entry: LayoutEntry; node: LayoutNode | undefined } =>
      Boolean(item.entry)
    );
  if (items.length === 0) return null;

  const needsWrap = items.some((item) => flowItemStyle(item.node));

  return (
    <View style={[needsWrap ? styles.wrapRow : undefined, style]}>
      {items.map(({ key, entry, node }) => {
        const child = entry.render();
        if (child === null || child === undefined || child === false) return null;
        const shape = flowItemStyle(node);
        const wrapStyle = shape ?? (entry.grow ? styles.grow : undefined);
        return (
          <View key={key} collapsable={false} style={wrapStyle}>
            {child}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapRow: {
    flexWrap: 'wrap',
  },
  grow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
});
