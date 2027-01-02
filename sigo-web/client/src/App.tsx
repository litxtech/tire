import { useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { WalletProvider } from '@/contexts/WalletContext';
import { CallProvider } from '@/contexts/CallContext';
import { UnreadProvider } from '@/contexts/UnreadContext';
import { AppShell } from '@/components/AppShell';
import { CallOverlay } from '@/components/CallOverlay';
import { Logo } from '@/components/ui';
import {
  checkoutSearch,
  checkoutTargetFromSearch,
  clearCheckoutReturn,
  isCheckoutPath,
  isPaymentReturn,
  rememberCheckoutReturn,
} from '@/lib/checkoutReturn';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { VerifyPage } from '@/pages/auth/VerifyPage';
import { ForgotPage } from '@/pages/auth/ForgotPage';
import { ResetPage } from '@/pages/auth/ResetPage';
import { CompleteProfilePage } from '@/pages/auth/CompleteProfilePage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { DiscoverPage } from '@/pages/DiscoverPage';
import { MessagesPage } from '@/pages/MessagesPage';
import { CoinsPage } from '@/pages/CoinsPage';
import { VipPage } from '@/pages/VipPage';
import { ProfilePage } from '@/pages/ProfilePage';

function Splash() {
  return (
    <div className="splash">
      <Logo />
      <span className="splash__pulse" aria-hidden="true" />
      <p>Opening Sigo…</p>
    </div>
  );
}

function RequireSession() {
  const { session, loading, onboardingCompleted } = useAuth();
  const location = useLocation();
  // Ödeme sayfasına ulaşıldıysa sekme işareti işini tamamladı. Bekletmek,
  // aynı sekmedeki sonraki bir girişi alakasız bir anda Coins/VIP ekranına
  // gönderebilirdi; `?next=` ile yarışmamak için render'da değil burada silinir.
  useEffect(() => {
    if (session && isCheckoutPath(location.pathname)) clearCheckoutReturn();
  }, [session, location.pathname]);
  if (loading) return <Splash />;
  // The web app is new, so a visitor who taps a link without an account should
  // land on the sign-up screen first. Existing users can switch to sign-in there.
  if (!session) {
    // Niyet iki yoldan taşınır: adres çubuğu (`?next=`) ve sekme işareti (OAuth turu).
    rememberCheckoutReturn(location.pathname, location.search);
    // Mobil ödeme sekmesi Sigo oturumunu paylaşmayabilir. Dönüş URL'si
    // tahsilat kanıtı değildir; cüzdan verisi göstermeden geri dönüş sun.
    if (location.pathname === '/coins' && isPaymentReturn(new URLSearchParams(location.search))) {
      const tr = navigator.language.toLowerCase().startsWith('tr');
      return (
        <main className="splash">
          <Logo />
          <h1>{tr ? 'Ödeme durumunu kontrol et' : 'Check your payment status'}</h1>
          <p>{tr ? 'Bu sayfa ödeme onayı değildir. Tekrar ödeme yapmadan önce cüzdanını ve banka hareketlerini kontrol et.' : 'This page is not a receipt. Check your wallet and bank activity before paying again.'}</p>
          <a className="btn btn--primary btn--md" href="/sigo/wallet">
            {tr ? 'Sigo cüzdanını aç' : 'Open Sigo wallet'}
          </a>
          <a className="btn btn--secondary btn--md" href="/app/login?next=%2Fcoins">
            {tr ? 'Web’den giriş yap' : 'Sign in on the web'}
          </a>
        </main>
      );
    }
    return (
      <Navigate
        to={`/register${checkoutSearch(location.pathname)}`}
        replace
        state={{ from: location.pathname }}
      />
    );
  }
  // Coin ve VIP satın alma, profil tamamlama duvarının dışındadır. UTOPAY'ın
  // barındırılan ödeme sayfası alıcının ad, e-posta ve ülke bilgilerini kendisi
  // soruyor ve doğruluyor; sipariş ucu da yalnızca giriş yapmış hesabın
  // kimliğini istiyor. Aynı bilgiyi ödeme öncesinde ikinci kez sormak,
  // satıcının en çok müşteri kaybettiği an olan "karta geç" adımıydı.
  // Keşif ve sohbet tarafında duvar duruyor, eksik profil /profile'dan doldurulabiliyor.
  if (
    onboardingCompleted === false &&
    location.pathname !== '/complete-profile' &&
    !isCheckoutPath(location.pathname)
  ) {
    return <Navigate to="/complete-profile" replace />;
  }
  return <Outlet />;
}

function PublicOnly() {
  const { session, loading, onboardingCompleted } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (session) {
    // Niyeti bu render'dan da oku: kayıt sayfasının kendi yönlendirmesi oturum
    // işaretçisiyle yarışıyor, bu yüzden ikisi de aynı hedefi vermeli.
    const checkout = checkoutTargetFromSearch(location.search);
    if (checkout) return <Navigate to={checkout} replace />;
    return <Navigate to={onboardingCompleted === false ? '/complete-profile' : '/discover'} replace />;
  }
  return <Outlet />;
}

function CompleteProfileGate() {
  const { session, loading, onboardingCompleted } = useAuth();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/register" replace />;
  if (onboardingCompleted === true) return <Navigate to="/discover" replace />;
  return <CompleteProfilePage />;
}

function ShellProviders() {
  return (
    <WalletProvider>
      <CallProvider>
        <UnreadProvider>
          <AppShell />
          <CallOverlay />
        </UnreadProvider>
      </CallProvider>
    </WalletProvider>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="splash">
      <Logo />
      <h1>Page not found</h1>
      <p>The page you’re looking for doesn’t exist.</p>
      <a className="btn btn--primary btn--md" href="/app/discover">
        Go to Discover
      </a>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename="/app">
      <ToastProvider>
        <AuthProvider>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<Navigate to="/discover" replace />} />
            <Route element={<PublicOnly />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify" element={<VerifyPage />} />
              <Route path="/forgot" element={<ForgotPage />} />
              <Route path="/reset" element={<ResetPage />} />
            </Route>
            <Route path="/complete-profile" element={<CompleteProfileGate />} />
            <Route element={<RequireSession />}>
              <Route element={<ShellProviders />}>
                <Route path="/discover" element={<DiscoverPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/messages/:conversationId" element={<MessagesPage />} />
                <Route path="/coins" element={<CoinsPage />} />
                <Route path="/vip" element={<VipPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>
            <Route path="/auth/callback" element={<OAuthCallbackPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
