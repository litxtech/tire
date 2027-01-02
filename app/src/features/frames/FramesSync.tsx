import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import {
  getCoinWalletCreditRevision,
  getCoinWalletSnapshot,
  subscribeCoinWallet,
} from '@/features/coins/walletStore';
import { bumpFrameLevelTotal, refreshFramesFromServer } from './live';

/** Açılıştaki ilk çerçeve mağazası çekiminin ertelemesi (ms). */
const STARTUP_REFRESH_DELAY_MS = 700;

/**
 * Coin satın alımı ile seviye/çerçeve ödüllerini birbirine bağlar.
 * - Uygulama açılışında ve öne geldiğinde çerçeve mağazası tazelenir; böylece
 *   başka cihazdan/işlemden gelen seviye çerçeveleri de yakalanır. Açılışta bu
 *   çekim kısa bir ertelemeyle yapılır: ilk ekran çizilmeden önce ağ işi olmasın.
 * - Cüzdana satın alınan coin eklenince seviye toplamı anında iyimser artırılır
 *   ve sunucudaki kesin seviye + yeni çerçeve ödülleri hemen çekilir.
 */
export function FramesSync() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const startupTimer = setTimeout(() => {
      if (!cancelled) void refreshFramesFromServer();
    }, STARTUP_REFRESH_DELAY_MS);

    let lastWallet = getCoinWalletSnapshot(userId);
    let lastCreditRevision = getCoinWalletCreditRevision();

    const unsubscribe = subscribeCoinWallet((wallet) => {
      if (wallet.userId !== userId) {
        lastWallet = wallet;
        return;
      }
      const previous = lastWallet;
      const creditRevision = getCoinWalletCreditRevision();
      const creditChanged = creditRevision !== lastCreditRevision;
      lastCreditRevision = creditRevision;
      lastWallet = wallet;

      if (!previous || previous.userId !== wallet.userId) return;
      const purchasedDelta = wallet.purchasedCoins - previous.purchasedCoins;
      if (purchasedDelta <= 0 && !creditChanged) return;
      if (creditChanged && purchasedDelta > 0) {
        bumpFrameLevelTotal(userId, purchasedDelta);
      }
      void refreshFramesFromServer();
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshFramesFromServer();
    });

    return () => {
      cancelled = true;
      clearTimeout(startupTimer);
      unsubscribe();
      appStateSub.remove();
    };
  }, [userId]);

  return null;
}
