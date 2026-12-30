import { useCallback, useMemo, useState, type PropsWithChildren } from 'react';
import { BadgeInfoContext } from './badgeInfoContext';
import { BadgeInfoSheet } from './components/BadgeInfoSheet';
import type { NameBadgeDef } from './types';

/**
 * Uygulama kökünde tek bir rozet bilgi kartı örneği tutar. Herhangi bir yüzeyde
 * (profil, keşfet, akış, sohbet listesi, kişiler, önizleme kartı) bir tike veya
 * unvana dokunulduğunda kart açılır; ekranı kaplamaz, ortada küçük bir kart
 * olarak belirir ve kullanıcıya rozetin ne anlama geldiğini anlatır.
 */
export function BadgeInfoProvider({ children }: PropsWithChildren) {
  const [badge, setBadge] = useState<NameBadgeDef | null>(null);

  const openBadgeInfo = useCallback((next: NameBadgeDef) => {
    if (!next) return;
    setBadge(next);
  }, []);

  const closeBadgeInfo = useCallback(() => {
    setBadge(null);
  }, []);

  const value = useMemo(
    () => ({ openBadgeInfo, closeBadgeInfo }),
    [openBadgeInfo, closeBadgeInfo]
  );

  return (
    <BadgeInfoContext.Provider value={value}>
      {children}
      {badge ? <BadgeInfoSheet key={badge.id} badge={badge} onClose={closeBadgeInfo} /> : null}
    </BadgeInfoContext.Provider>
  );
}
