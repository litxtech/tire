import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAccountState } from '@/features/account/api';
import {
  clearAccountNotice,
  describeAccountNotice,
  saveAccountNotice,
  type AccountNotice,
} from '@/features/account/notice';
import { exitImpersonation, readImpersonationMark } from '@/features/impersonation/store';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

/**
 * Oturum koruması: yalnızca yasaklı, askıya alınmış, kapatılmış veya silinmiş
 * hesaplar çıkışa zorlanır. Ağ hatalarında oturum asla sonlandırılmaz.
 *
 * Çıkışta bildirim cihazda saklanır ve kullanıcı lobiye yönlendirilir; böylece
 * yönetici hangi süreyi girdiyse kullanıcı onu hem uyarıda hem de lobi ekranında
 * görür (hesap silindiyse bildirim merkezi okunamadığı için tek kanal budur).
 */
export function SessionGuard() {
  const { user, loading } = useAuth();
  const { t, formatDateTime } = useI18n();
  const router = useRouter();
  const checkingRef = useRef(false);
  const handledRef = useRef(false);

  const forceSignOut = useCallback(
    async (notice: Omit<AccountNotice, 'createdAt'>) => {
      if (handledRef.current) return;
      handledRef.current = true;

      // Yönetici hesap takasındaysa hedefin takas oturumu kapatılır ve
      // yönetici hesabına dönülür; kullanıcının kendi oturumu kapatılmaz.
      const mark = await readImpersonationMark();
      const { data: sessionData } = await supabase.auth.getSession();
      const text = describeAccountNotice(notice, t, formatDateTime);
      if (mark && sessionData.session?.user.id === mark.targetUserId) {
        const exited = await exitImpersonation('target_restricted');
        if (exited.ok) {
          handledRef.current = false;
          router.replace(`/admin/users/${mark.targetUserId}`);
          Alert.alert(
            text.title,
            `${text.body}\n\n${t('impersonation.sessionClosedNotice')}`
          );
        } else {
          router.replace('/login');
          Alert.alert(text.title, text.body, [{ text: t('common.close') }], { cancelable: false });
        }
        return;
      }

      await saveAccountNotice(notice);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      // Kullanıcı uyarıyı kapatmadan lobiye döner; bildirim lobide de görünür.
      router.replace('/login');
      Alert.alert(text.title, text.body, [{ text: t('common.close') }], { cancelable: false });
    },
    [formatDateTime, router, t]
  );

  const enforce = useCallback(async () => {
    if (!user || checkingRef.current || handledRef.current) return;
    checkingRef.current = true;
    try {
      const state = await fetchAccountState();
      // Silinen hesapta profil satırı yoktur ve kabuk auth satırı kalıcı yasaklıdır;
      // yalnızca bu iki koşum birlikte "silindi" sayılır (eksik profil satırı tek
      // başına oturumu düşürmez).
      if (!state || (!state.hasProfile && state.banned)) {
        await forceSignOut({ kind: 'deleted', until: null, reason: null });
        return;
      }
      const until = state.suspendedUntil;
      const expired =
        until !== null && !Number.isNaN(Date.parse(until)) && Date.parse(until) <= Date.now();
      const notice = {
        until,
        reason: state.suspensionReason,
        reasonCode: state.suspensionCode,
      };
      if (state.banned) {
        await forceSignOut({ kind: 'banned', ...notice });
      } else if (state.status === 'suspended' && !expired) {
        // Süresi dolmuş askı, cron çalışmasa bile kullanıcıyı dışarı atmaz.
        await forceSignOut({ kind: 'suspended', ...notice });
      } else if (state.status === 'closed') {
        await forceSignOut({ kind: 'closed', until: null, reason: null });
      } else {
        await clearAccountNotice();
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
