import { useEffect, type PropsWithChildren } from 'react';
import { startAppLayout } from './store';

export { EMPTY_LAYOUT_DOC, normalizeLayoutDoc } from './schema';
export type {
  LayoutDoc,
  LayoutFloatPos,
  LayoutNode,
  LayoutPlace,
  LayoutScreen,
  LayoutShape,
  LayoutSize,
} from './schema';
export {
  floatStyle,
  flowItemStyle,
  LayoutFloatLayer,
  LayoutZone,
  useLayoutLabel,
  useLayoutSequence,
  useLayoutVariant,
  zoneKeys,
  type LayoutEntry,
  type LayoutNodeMap,
} from './LayoutParts';
export { PORTABLE_ELEMENTS, PortableElement, portableNodes, type PortableSpec } from './portable';
export { useResetOnLeave } from './useResetOnLeave';
export {
  getAppLayoutSnapshot,
  getAppLayoutVersion,
  getLayoutIndex,
  getLayoutNodeSync,
  isLayoutHiddenSync,
  refreshAppLayout,
  resolveLayoutLabel,
  subscribeAppLayout,
  useAppLayout,
  useLayoutNode,
} from './store';

/**
 * Kök dizilişe bir kez yerleştirilir; önbellekten anında çizer, ağdan tazeler,
 * yayını Realtime ile anında alır. Çocuklarını değiştirmez, ekstra çizim
 * katmanı üretmez.
 */
export function AppLayoutProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    startAppLayout();
  }, []);
  return <>{children}</>;
}
