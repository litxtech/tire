import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { refreshVipStatus } from './statusStore';
import { syncVipPurchasesFromStore } from './useVipBilling';

/**
 * VIP aboneliklerini mağazayla sessizce eşitler: uygulama açılırken ve ön
 * plana dönerken yenilenen aboneliğin yeni dönemini sunucuya işler, ardından
 * sunucudaki güncel VIP durumunu çeker. 2 günlük yenileme bekleme süresi
 * dolduysa ayrıcalıklar bir sonraki ön plana gelişte geri alınmış görünür.
 */
export function VipSync() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastRunRef = useRef(0);

  useEffect(() => {
    if (!userId) return;
    const run = () => {
      const now = Date.now();
      if (now - lastRunRef.current < 5000) return;
      lastRunRef.current = now;
      void syncVipPurchasesFromStore()
        .then((applied) => (applied ? undefined : refreshVipStatus()))
        .catch(() => {
          void refreshVipStatus();
        });
    };
    // Mağaza bağlantısı açılışta kurulurken ilk sorgu boş dönmesin diye kısa
    // gecikmeyle başlatılır; ön plana dönüşlerde bağlantı zaten hazırdır.
    const startupTimer = setTimeout(run, 1500);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      clearTimeout(startupTimer);
      subscription.remove();
    };
  }, [userId]);

  return null;
}
