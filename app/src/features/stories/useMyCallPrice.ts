import { useEffect, useState } from 'react';
import { readMyProfileCache } from '@/features/profile/myProfileCache';
import {
  fetchPublicProfileDeduped,
  readPublicProfileCache,
} from '@/features/profile/publicProfileCache';

interface OwnPriceState {
  userId: string;
  price: number;
}

function positivePrice(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Hikâye "Ara" düğmesinin otomatik dakika ücreti: kullanıcının profilindeki
 * dakika başı coin (`profiles.price_per_minute`). Sunucu aramayı da bu
 * değerden faturalar; düğme yalnızca aynı ücreti gösterir.
 *
 * Değer önbellekten anında gelir (önce kendi profil anlık görüntüsü, sonra
 * herkese açık profil önbelleği), ağ tazelemesi arkadan yazılır. İzleyici de
 * yazarın herkese açık profilini okuduğu için iki tarafta aynı sayı görünür.
 */
export function useMyCallPrice(userId: string | null | undefined): number | null {
  const activeId = userId ?? null;
  const [state, setState] = useState<OwnPriceState | null>(null);

  useEffect(() => {
    if (!activeId) return undefined;
    let active = true;
    fetchPublicProfileDeduped({ id: activeId })
      .then((profile) => {
        if (!active || !profile) return;
        const price = positivePrice(profile.pricePerMinute);
        if (price === null) return;
        setState((prev) =>
          prev && prev.userId === activeId && prev.price === price
            ? prev
            : { userId: activeId, price }
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeId]);

  if (!activeId) return null;
  if (state && state.userId === activeId) return state.price;
  return (
    positivePrice(readMyProfileCache(activeId)?.profile?.pricePerMinute) ??
    positivePrice(readPublicProfileCache(activeId)?.profile.pricePerMinute)
  );
}
