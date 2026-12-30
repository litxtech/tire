import { EXTRA_WARDROBE } from './appearance.generated';
import type {
  WardrobeGender,
  WardrobeItem,
  WardrobeSlot,
} from './wardrobe.generated';

/** Paket içi ek parçalar (dantelli/saten takımlar, deniz şortları). */
export function extraWardrobeItems(
  gender: WardrobeGender,
  slot: WardrobeSlot
): WardrobeItem[] {
  return EXTRA_WARDROBE[gender][slot] ?? [];
}

export function findExtraWardrobeItem(
  gender: WardrobeGender,
  slot: WardrobeSlot,
  id: string | null | undefined
): WardrobeItem | null {
  if (!id) return null;
  return extraWardrobeItems(gender, slot).find((item) => item.id === id) ?? null;
}
