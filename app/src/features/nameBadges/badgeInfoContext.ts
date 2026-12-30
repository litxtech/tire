import { createContext, useContext } from 'react';
import type { NameBadgeDef } from './types';

export interface BadgeInfoContextValue {
  /** Rozetin bilgi kartını açar (ekranı kaplamayan, ortada küçük bir kart). */
  openBadgeInfo: (badge: NameBadgeDef) => void;
  closeBadgeInfo: () => void;
}

/**
 * Rozet bilgi kartı bağlamı. `NameBadgeView` dokunulunca buradan karta rozeti
 * iletir; sağlayıcı uygulama kökünde tek bir kart örneği tutar. Bağlam yoksa
 * (ör. koddan tek başına çizilen bir önizleme) rozet sade çizilir, dokunma
 * sessizce yok sayılır.
 */
export const BadgeInfoContext = createContext<BadgeInfoContextValue | null>(null);

export function useBadgeInfo(): BadgeInfoContextValue {
  const value = useContext(BadgeInfoContext);
  if (!value) {
    throw new Error('useBadgeInfo must be used within BadgeInfoProvider');
  }
  return value;
}

export function useBadgeInfoOptional(): BadgeInfoContextValue | null {
  return useContext(BadgeInfoContext);
}
