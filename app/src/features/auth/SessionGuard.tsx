import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAccountState } from '@/features/account/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

/**
 * Oturum koruması: yalnızca yasaklı, askıya alınmış veya kapatılmış hesaplar
 * çıkışa zorlanır. Ağ hatalarında oturum asla sonlandırılmaz.
 */
export function SessionGuard() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const checkingRef = useRef(false);
  const handledRef = useRef(false);

  const forceSignOut = useCallback(
    async (titleKey: TranslationKey, bodyKey: TranslationKey) => {
      if (handledRef.current) return;
      handledRef.current = true;
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      Alert.alert(t(titleKey), t(bodyKey), [
        {
          text: t('common.close'),
          onPress: () => router.replace('/login'),
        },
      ], { cancelable: false });
    },
    [router, t]
  );

  const enforce = useCallback(async () => {
    if (!user || checkingRef.current || handledRef.current) return;
    checkingRef.current = true;
    try {
      const state = await fetchAccountState();
      if (!state) {
        await forceSignOut('sessionGuard.closedTitle', 'sessionGuard.closedBody');
        return;
      }
      if (state.banned) {
        await forceSignOut('sessionGuard.bannedTitle', 'sessionGuard.bannedBody');
      } else if (state.status === 'suspended') {
        await forceSignOut('sessionGuard.suspendedTitle', 'sessionGuard.suspendedBody');
      } else if (state.status === 'closed') {
        await forceSignOut('sessionGuard.closedTitle', 'sessionGuard.closedBody');
      }
    } catch {
      // Ağ/sunucu hatası: oturum korunur, bir sonraki denetimde tekrar denenir.
    } finally {
      checkingRef.current = false;
    }
  }, [forceSignOut, user]);

  useEffect(() => {
    if (loading || !user) {
      handledRef.current = false;
      return;
    }
    void enforce();
  }, [enforce, loading, user]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void enforce();
    });
    const timer = setInterval(() => void enforce(), 5 * 60 * 1000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [enforce]);

  return null;
}
