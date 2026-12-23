import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { fetchMyProfile, fetchOnboardingCompleted, signOut as apiSignOut } from '@/lib/api';
import { reportAcquisition } from '@/lib/attribution';
import { supabase } from '@/lib/supabase';
import type { MyProfile } from '@/lib/types';

interface AuthValue {
  session: Session | null;
  user: User | null;
  profile: MyProfile | null;
  onboardingCompleted: boolean | null;
  loading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfile = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.user) {
      setProfile(null);
      setOnboardingCompleted(null);
      setProfileError(null);
      return;
    }
    try {
      const [nextProfile, completed] = await Promise.all([
        fetchMyProfile(nextSession.user.id),
        fetchOnboardingCompleted(nextSession.user.id),
      ]);
      setProfile(nextProfile);
      setOnboardingCompleted(completed ?? true);
      setProfileError(null);
    } catch (error) {
      setProfile(null);
      setProfileError(error instanceof Error ? error.message : 'Could not load your profile.');
      setOnboardingCompleted(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      void loadProfile(data.session).finally(() => {
        if (active) setLoading(false);
      });
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
      void loadProfile(nextSession);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // Oturum kurulunca kayıt kaynağını bildir (sosyal girişte metadata taşınamaz).
  useEffect(() => {
    if (!session?.user) return;
    void reportAcquisition();
  }, [session?.user?.id]);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await loadProfile(data.session);
  }, [loadProfile]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      onboardingCompleted,
      loading,
      profileError,
      refreshProfile,
      signOut: apiSignOut,
    }),
    [session, profile, onboardingCompleted, loading, profileError, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}
