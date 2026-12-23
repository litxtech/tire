import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { callErrorMessage } from '@/features/calls/api';
import { getCoinWalletSnapshot, subscribeCoinWallet } from '@/features/coins/walletStore';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { CoinPurchaseSheet } from './CoinPurchaseSheet';

/**
 * Arama başlatma hatasını bildirir. Yetersiz coin durumunda kullanıcı çıkmaz
 * yolda kalmaz: uyarının ikinci düğmesi doğrudan satın alma sayfasını açar.
 * Diğer hatalar eskisi gibi tek düğmeli kapanır.
 */
export function alertCallFailure(
  translate: (key: TranslationKey) => string,
  error: unknown,
  onBuyCoins: () => void
): void {
  const messageKey = callErrorMessage(error);
  if (messageKey !== 'calls.error.insufficientBalance') {
    Alert.alert(translate('calls.errorTitle'), translate(messageKey));
    return;
  }
  Alert.alert(translate('calls.errorTitle'), translate(messageKey), [
    { text: translate('common.cancel'), style: 'cancel' },
    { text: translate('calls.coinAdd'), onPress: onBuyCoins },
  ]);
}

/** Bakiye tek kaynaktan okunduğu için sayfaya geri yazmaya gerek yoktur. */
function ignoreWalletUpdate(): void {
  // publishCoinWallet zaten aboneyi uyandırır; türetilmiş bakiye kendini tazeler.
}

/**
 * Coin duvarını satın alma sayfasına bağlar: ekranlar tek bir `open` çağrısıyla
 * paket sayfasını açar. (tabs)/index ile aynı bileşen paylaşıldığı için katalog
 * önbelleği sıcaktır ve sayfa ilk dokunuşta da anında gelir.
 */
export function useCoinPurchaseSheet(userId?: string | null): {
  visible: boolean;
  open: () => void;
  close: () => void;
  /** Satın alma/harcama sonrası tazelenen bakiye (merkezi kasadan). */
  wallet: ReturnType<typeof getCoinWalletSnapshot>;
  /** Ekrana yerleştirilecek satın alma sayfası. */
  sheet: ReactNode;
  /** Yetersiz coin dahil arama hatalarını satın alma düğmesiyle bildirir. */
  alertCallError: (error: unknown) => void;
} {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [revision, setRevision] = useState(0);

  // Kasa yayını dinlenir; güncelleme geri çağrı içinde olduğu için render döngüsü yok.
  useEffect(() => subscribeCoinWallet(() => setRevision((value) => value + 1)), []);

  const wallet = useMemo(() => {
    // `revision` hesaplamaya girmez; kasa yayınında yeniden çizilmeyi sağlar.
    void revision;
    return getCoinWalletSnapshot(userId);
  }, [revision, userId]);

  const open = useCallback(() => setVisible(true), []);
  const close = useCallback(() => setVisible(false), []);

  const alertCallError = useCallback(
    (error: unknown) => alertCallFailure(t, error, open),
    [open, t]
  );

  const sheet = useMemo(
    () => (
      <CoinPurchaseSheet
        visible={visible}
        onClose={close}
        wallet={wallet}
        onWalletChange={ignoreWalletUpdate}
      />
    ),
    [close, visible, wallet]
  );

  return { visible, open, close, wallet, sheet, alertCallError };
}
