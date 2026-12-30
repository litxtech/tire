import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { takeCheckoutReturn } from '@/lib/checkoutReturn';
import { AuthLayout, FormNotice } from './AuthLayout';

function readErrorFromUrl(): string | null {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const code = search.get('error') ?? hash.get('error');
  if (!code) return null;
  if (code === 'access_denied') {
    return 'Sign-in was cancelled. You can try again or sign in with email and password.';
  }
  const description = search.get('error_description') ?? hash.get('error_description');
  return description
    ? description.replace(/\+/g, ' ')
    : 'Sign-in could not be completed. Please try again.';
}

export function OAuthCallbackPage() {
  const navigate = useNavigate();
  const { session, loading, onboardingCompleted } = useAuth();
  const [urlError] = useState(readErrorFromUrl);

  useEffect(() => {
    if (loading) return;
    if (session) {
      // Sosyal giriş turu adres çubuğunu düşürüyor; coin/VIP niyeti varsa
      // kullanıcı doğrudan ödeme sayfasına döner (bu yollar profil duvarı dışında).
      const checkout = takeCheckoutReturn();
      navigate(checkout ?? (onboardingCompleted === false ? '/complete-profile' : '/discover'), {
        replace: true,
      });
    }
  }, [loading, session, onboardingCompleted, navigate]);

  useEffect(() => {
    // Hata parametreleri adres çubuğunda kalmasın.
    if (urlError) window.history.replaceState(null, '', '/app/auth/callback');
  }, [urlError]);

  if (loading || (session && !urlError)) {
    return (
      <div className="splash">
        <Logo />
        <span className="splash__pulse" aria-hidden="true" />
        <p>Signing you in…</p>
      </div>
    );
  }

  const message = urlError ?? 'Sign-in could not be completed. Please try again.';

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Social sign-in could not be completed."
    >
      <FormNotice>{message}</FormNotice>
      <p className="auth__switch">
        <Link to="/login">Back to sign in</Link> · <Link to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
