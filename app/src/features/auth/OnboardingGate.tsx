import { useRouter, useSegments } from 'expo-router';
import { useEffect, type PropsWithChildren } from 'react';
import { useAuth } from '@/contexts/AuthContext';

/**
 * OAuth hesapları profil tamamlanana kadar uygulama içine alınmaz.
 * Sunucu tarafında da bu hesaplar 18+ kontrollerini geçemez (bkz. complete_onboarding).
 */
export function OnboardingGate({ children }: PropsWithChildren) {
  const { session, loading, onboardingCompleted } = useAuth();
  const segments = useSegments() as string[];
  const router = useRouter();

  useEffect(() => {
    if (loading || !session || onboardingCompleted !== false) return;
    const inOnboarding = segments[0] === '(auth)' && segments[1] === 'complete-profile';
    if (!inOnboarding) router.replace('/(auth)/complete-profile');
  }, [loading, session, onboardingCompleted, segments, router]);

  return <>{children}</>;
}
