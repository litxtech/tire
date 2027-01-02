import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fetchPresenceSignals } from '@/features/discover/api';

/** Başlık durumu için yeterli sıklıkta yenileme; çağrı açılıp kapanınca gecikmez. */
const REFRESH_MS = 30_000;

interface PeerCallState {
  id: string;
  inCall: boolean;
}

/**
 * Sohbet başlığında karşı taraf "Çevrimiçi" yerine "Görüşmede" göstersin
 * diye karşı tarafın canlı çağrı durumunu periyodik yeniler. Sunucu
 * `get_users_presence` yalnızca izleyici hariç başka biriyle aktif
 * görüşmesi olanları `in_call` ile döndürür; engellenmiş çiftler hariç.
 */
export function usePeerInCall(userId: string | null, active: boolean): boolean {
  const [state, setState] = useState<PeerCallState | null>(null);

  const refresh = useCallback(() => {
    if (!userId) return;
    fetchPresenceSignals([userId])
      .then((signals) => {
        setState({ id: userId, inCall: signals.get(userId)?.inCall ?? false });
      })
      .catch(() => {
        // Ağ hatasında önceki durum korunur; bir sonraki yenilemede denenir.
      });
  }, [userId]);

  useEffect(() => {
    if (!userId || !active) return undefined;
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, REFRESH_MS);
    // Uygulama öne döndüğünde (görüşmeden çıkış dahil) durumu hemen tazele.
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') void refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [userId, active, refresh]);

  // Karşı taraf değişirse eski cevap görünmesin; passive değilken de kapalı.
  return active && state?.id === userId ? state.inCall : false;
}