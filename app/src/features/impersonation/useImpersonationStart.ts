import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { adminErrorMessage } from '@/features/admin/api';
import { useI18n } from '@/i18n';
import { enterImpersonatedAccount, type EnterImpersonationInput } from './store';

/**
 * "Hesabına gir" akışı: önce onay sorar, sonra hedef hesabın AYRI oturumuna
 * geçer ve hedefin profil sekmesine götürür. Kullanıcının kendi cihazındaki
 * oturumu kapanmaz; yönetici üstteki şeritten yönetici hesabına döner.
 */
export function useImpersonationStart(): {
  busy: boolean;
  confirmAndEnter: (input: EnterImpersonationInput, onEntered?: () => void) => void;
} {
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const confirmAndEnter = useCallback(
    (input: EnterImpersonationInput, onEntered?: () => void) => {
      if (busy) return;
      const handle = input.targetUsername ? `@${input.targetUsername}` : t('impersonation.unknownUser');
      Alert.alert(
        t('impersonation.enterTitle'),
        t('impersonation.enterBody', { handle }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('impersonation.enterConfirm'),
            onPress: () => {
              setBusy(true);
              void (async () => {
                try {
                  await enterImpersonatedAccount(input);
                  onEntered?.();
                  router.replace('/(tabs)/profile');
                } catch (error) {
                  Alert.alert(t('impersonation.switchFailed'), adminErrorMessage(error));
                } finally {
                  setBusy(false);
                }
              })();
            },
          },
        ]
      );
    },
    [busy, router, t]
  );

  return { busy, confirmAndEnter };
}
