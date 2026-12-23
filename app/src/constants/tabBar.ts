import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Yüzen (floating) buzlu alt sekme kapsülünün yüksekliği (px). */
export const TAB_BAR_HEIGHT = 54;

/** Kapsülün ekran kenarlarına ve alt güvenli alana olan boşluğu (px). */
export const TAB_BAR_EDGE_GAP = 10;
export const TAB_BAR_SIDE_MARGIN = 14;

/**
 * Alt sekme kapsülü ekran içeriğinin üzerine bindiği için liste/sayfa sonuna
 * eklenmesi gereken boşluk: kapsül yüksekliği + alt boşluklar + alt güvenli alan + ek pay.
 */
export function useTabBarBottomInset(extra = 16) {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + TAB_BAR_EDGE_GAP + insets.bottom + extra;
}
