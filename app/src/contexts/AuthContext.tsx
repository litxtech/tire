import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isAdminUserId } from '@/config/admin';
import { stopActivitySession } from '@/features/activity/tracker';
import { rememberAccount } from '@/features/auth/savedAccounts';
import { unregisterCurrentPushDevice } from '@/features/notifications/push';
import { markPresenceOffline } from '@/features/presence/api';
import { supabase } from '@/services/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  /** İlk oturum okuması tamamlanana kadar true. */
  loading: boolean;
  isAdmin: boolean;
  /** OAuth hesaplarında profil tamamlanana kadar false; sütun yoksa null. */
  onboardingCompleted: boolean | null;
  refreshOnboarding: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session);
        if (data.session) void rememberAccount(data.session, true);
      })
      .finally(() => setLoading(false));

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        void rememberAccount(
          nextSession,
          event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED'
        );
      }
      // Giriş / yeni üye / çıkış bildirimleri ActivityTracker'ın başlattığı
      // ziyaretçi oturumu üzerinden Worker'da üretilir.
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;

  const refreshOnboarding = useCallback(async () => {
    if (!userId) {
      setOnboardingCompleted(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles_private')
      .select('onboarding_completed')
      .eq('user_id', userId)
      .maybeSingle();
    setOnboardingCompleted(error ? null : ((data as { onboarding_completed?: boolean } | null)?.onboarding_completed ?? null));
  }, [userId]);

  useEffect(() => {
    void refreshOnboarding();
  }, [refreshOnboarding]);

  const value = useMemo<AuthContextValue>(() => {
    const user = session?.user ?? null;
    return {
      session,
      user,
      loading,
      isAdmin: isAdminUserId(user?.id),
      onboardingCompleted,
      refreshOnboarding,
      signOut: async () => {
        // Oturum kapatmadan önce hesabı cihaz listesine kaydet; yerel çıkış
        // yenileme belirtecini geçersiz kılmaz, lobiden tekrar girilebilir.
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          await rememberAccount(data.session, false);
          // Ziyaretçi oturumu kapatılır; günün ilk oturumuysa Telegram "Çıkış"
          // bildirimi Worker tarafından gönderilir.
          await stopActivitySession('logout');
        }
        await unregisterCurrentPushDevice();
        // Oturum silinmeden önce çevrimdışı işaretle; cleanup sırasında JWT
        // geçersiz olacağı için bu çağrı burada yapılmalı.
        await markPresenceOffline().catch(() => undefined);
        await supabase.auth.signOut({ scope: 'local' });
      },
    };
  }, [session, loading, onboardingCompleted, refreshOnboarding]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth, AuthProvider içinde kullanılmalıdır');
  }
  return context;
}
