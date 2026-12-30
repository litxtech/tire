import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '@/i18n';
import {
  arrangeFloat,
  arrangeZone,
  type LayoutNode,
  type LayoutScreen,
  type LayoutShape,
  type LayoutSize,
} from './schema';
import { getLayoutIndex, useAppLayout, useLayoutNode } from './store';

/**
 * Yerleşim primitifleri.
 *
 * Bir ekran çizdirebilir öğelerini `LayoutNodeMap` olarak bildirir:
 * anahtar → { zone, render }. Kodda yazılış sırası ve bildirilen bölge
 * VARSAYILANDIR. Yayınlanmış belge yoksa ekran bugünkü görünümünü birebir
 * korur. Haritaya yeni bir öğe eklemek onu hem uygulamada hem yönetici
 * simülasyonunda anında görünür kılar; göç veya yayın gerekmez.
 *
 * Bilerek useMemo yok: bölge başına kırk anahtarlık bir dizme, yeniden
 * çizim başına ihmal edilebilir bir maliyettir ve belge değişmedikçe
 * bileşen zaten çizilmez.
 */

export interface LayoutEntry {
  /** Öğenin varsayılan bölgesi (kod düzeni). */
  zone: string;
  render: () => ReactNode;
  /** Bölge içinde esneyerek mi büyüsün (arama kutusu, çip rayı gibi). */
  grow?: boolean;
  /**
   * Öğenin doğduğu ekran. Bu harita başka bir ekrana aitse ve `home` bu
   * ekranla eşleşmiyorsa öğe, yönetici onu buraya taşıyana dek çizilmez.
   */
  home?: LayoutScreen;
  /** Denetçide gösterilecek boyut varyantları. */
  sizes?: LayoutSize[];
  /** Denetçide gösterilecek şekil varyantları (banner → pencere dönüşümü). */
  shapes?: LayoutShape[];
}

export type LayoutNodeMap = Record<string, LayoutEntry>;

export function zoneKeys(screen: LayoutScreen, zone: string, nodes: LayoutNodeMap): string[] {
  const keys = Object.keys(nodes);
  return arrangeZone(getLayoutIndex(), {
    screen,
    zone,
    keys,
    defaultZone: (key) => nodes[key]?.zone ?? zone,
    homeScreen: (key) => nodes[key]?.home,
  });
}

/**
 * Şekil → akış içinde ayrılacak satır payı (yüzde). Yönetici bir öğeyi
 * "pencere" veya "karo" yaptığında komşularıyla aynı satırı bölüşür; akış
 * olduğu için üst üste binme olmaz, sığmayan alt satıra iner.
 */
const SHAPE_BASIS: Partial<Record<LayoutShape, number>> = {
  window: 46,
  tile: 46,
  card: 70,
  strip: 100,
  wide: 100,
};

/** Boyut varyantı, ayrılacak payı oransal olarak büzer/büyütür. */
const SIZE_FACTOR: Record<LayoutSize, number> = { sm: 0.82, md: 1, lg: 1.2 };

function percentWidth(basis: number, size?: LayoutSize): number {
  const scaled = Math.round(basis * (size ? SIZE_FACTOR[size] : 1));
  return Math.min(100, Math.max(20, scaled));
}

/**
 * Akış öğesinin şekil/boyut giysisi. Belgede kayıt yoksa veya şekil bir yer
 * istemiyorsa undefined döner ve öğe bugünkü davranışını birebir korur.
 */
export function flowItemStyle(node: LayoutNode | undefined): ViewStyle | undefined {
  if (!node || node.place === 'float') return undefined;
  const basis = node.shape ? SHAPE_BASIS[node.shape] : undefined;
  if (!basis) return undefined;
  return { width: `${percentWidth(basis, node.size)}%` };
}

/** Şekle göre serbest katmandaki varsayılan genişlik (yüzde). */
const FLOAT_WIDTH: Partial<Record<LayoutShape, number>> = {
  window: 34,
  tile: 34,
  card: 60,
  strip: 92,
  wide: 96,
};

/** Yüzen öğenin şekli kenar yumuşaklığı ve çerçeve taşır; geometri oransaldır. */
const SHAPE_CHROME: Partial<Record<LayoutShape, { radius: number; framed: boolean }>> = {
  window: { radius: 16, framed: true },
  card: { radius: 18, framed: true },
  tile: { radius: 14, framed: true },
  strip: { radius: 12, framed: true },
  wide: { radius: 12, framed: true },
  pill: { radius: 999, framed: false },
  chip: { radius: 999, framed: false },
  circle: { radius: 999, framed: false },
  compact: { radius: 10, framed: false },
  default: { radius: 0, framed: false },
};

/**
 * Yüzde tabanlı mutlak konum. Kapsayıcı `position: relative` olmalıdır.
 * X/Y öğenin sol-üst köşesidir; yönetici canvas'ı taşımayı merkezden sürükler,
 * köşeyi o şekilde yazar. Yüzde olduğu için her cihaz genişliğinde oransal
 * kalır ve dikey/dosya taşması oluşmaz.
 */
export function floatStyle(node: LayoutNode): ViewStyle {
  if (node.place !== 'float') return styles.hiddenFloat;
  const chrome = node.shape ? SHAPE_CHROME[node.shape] : undefined;
  const shaped = node.shape ? FLOAT_WIDTH[node.shape] : undefined;
  const width =
    node.float?.w ?? (shaped ? percentWidth(shaped, node.size) : undefined);
  const base: ViewStyle = {
    position: 'absolute',
    left: node.float ? `${node.float.x}%` : '0%',
    top: node.float ? `${node.float.y}%` : '0%',
    ...(width ? { width: `${width}%` } : null),
    ...(chrome && chrome.radius ? { borderRadius: chrome.radius } : null),
    ...(chrome && chrome.framed ? FLOAT_FRAME : null),
  };
  return base;
}

const FLOAT_FRAME = {
  backgroundColor: 'rgba(255,255,255,0.06)',
  borderWidth: 1,
  borderColor: 'rgba(140,140,160,0.28)',
  overflow: 'hidden' as const,
};

/**
 * Akış bölgesi: öğeleri belgedeki sırada esnek satır içinde dizer.
 * Üst üste binme yapısal olarak mümkün değildir, yeri flex üretir.
 */
export function LayoutZone({
  screen,
  zone,
  nodes,
  style,
  fallback,
}: {
  screen: LayoutScreen;
  zone: string;
  nodes: LayoutNodeMap;
  style?: StyleProp<ViewStyle>;
  fallback?: ReactNode;
}) {
  // Abonelik: yayınlandığında bölge yeniden dizilir.
  useAppLayout();
  const index = getLayoutIndex();
  const keys = zoneKeys(screen, zone, nodes);

  if (keys.length === 0) return fallback ? <>{fallback}</> : null;

  const items = keys
    .map((key) => ({ key, entry: nodes[key], node: index.get(key) }))
    .filter((item) => Boolean(item.entry));
  // Şekil verilmiş bir öğe satır payı istediği için bölge sarılabilir hale
  // gelir: sığmayan alt satıra iner, hiçbir zaman üst üste binmez.
  const needsWrap = items.some((item) => flowItemStyle(item.node));

  return (
    <View style={[needsWrap ? styles.wrapRow : undefined, style ?? styles.row]}>
      {items.map(({ key, entry, node }) => {
        const child = entry!.render();
        if (child === null || child === undefined || child === false) return null;
        const shape = flowItemStyle(node);
        const wrapStyle = shape ?? (entry!.grow ? styles.grow : undefined);
        return (
          <View key={key} collapsable={false} style={wrapStyle}>
            {child}
          </View>
        );
      })}
    </View>
  );
}

/** Serbest konumdaki öğeleri ekranın üstüne bindirir (banner → yüzen pencere). */
export function LayoutFloatLayer({
  screen,
  nodes,
  style,
}: {
  screen: LayoutScreen;
  nodes: LayoutNodeMap;
  style?: StyleProp<ViewStyle>;
}) {
  useAppLayout();
  const items = arrangeFloat(getLayoutIndex(), screen, Object.keys(nodes))
    .map((node) => ({ node, render: nodes[node.key]?.render }))
    .filter((item) => Boolean(item.render));

  if (items.length === 0) return null;

  return (
    <View pointerEvents="box-none" style={[styles.floatHost, style]}>
      {items.map(({ node, render }) => (
        <View key={node.key} pointerEvents="box-none" style={floatStyle(node)}>
          {render ? render() : null}
        </View>
      ))}
    </View>
  );
}

/** Öğenin görünür adı: yönetici yeniden adlandırdıysa o, değilse kod etiketi. */
export function useLayoutLabel(key: string, fallback: string): string {
  const { language } = useI18n();
  const node = useLayoutNode(key);
  if (!node) return fallback;
  const preferred = language === 'tr' ? node.labelTr : node.labelEn;
  return preferred || node.labelTr || node.labelEn || fallback;
}

export function useLayoutVariant(key: string): {
  visible: boolean;
  size?: LayoutSize;
  shape?: LayoutShape;
} {
  const node = useLayoutNode(key);
  return {
    visible: node ? node.visible : true,
    size: node?.size,
    shape: node?.shape,
  };
}

/**
 * JSX üretmeyen yüzeyler (alt sekme çubuğu bir veri dizisidir) için:
 * diziyi belgedeki görünürlük ve sıraya göre yeniden kurar.
 */
export function useLayoutSequence<T extends { key: string }>(
  screen: LayoutScreen,
  zone: string,
  items: T[],
  defaultZone: string = zone
): T[] {
  useAppLayout();
  const ordered = arrangeZone(getLayoutIndex(), {
    screen,
    zone,
    keys: items.map((item) => item.key),
    defaultZone: () => defaultZone,
  });
  const byKey = new Map(items.map((item) => [item.key, item]));
  return ordered.map((key) => byKey.get(key)).filter((item): item is T => Boolean(item));
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // Yalnızca bir öğe şekille yer istediğinde devreye girer; dokunulmamış
  // bölgeler bugünkü gibi tek satırda kalır.
  wrapRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 6,
  },
  grow: {
    flex: 1,
  },
  floatHost: {
    ...StyleSheet.absoluteFill,
  },
  hiddenFloat: {
    position: 'absolute',
    opacity: 0,
  },
});
