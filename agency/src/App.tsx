import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { ChangePasswordGate } from './components/ChangePasswordGate';
import { Shell } from './components/Shell';
import { SimpleLayout } from './components/Layouts';
import { Alert, Card, Empty, ErrorBlock, Loading } from './components/ui';
import type { AgencyCapabilities } from './lib/labels';
import Agreements from './pages/Agreements';
import Applications from './pages/Applications';
import Campaigns from './pages/Campaigns';
import Codes from './pages/Codes';
import Contact from './pages/Contact';
import Creators from './pages/Creators';
import Earnings from './pages/Earnings';
import Forgot from './pages/Forgot';
import Live from './pages/Live';
import Login from './pages/Login';
import Notifications from './pages/Notifications';
import Onboarding from './pages/Onboarding';
import Overview from './pages/Overview';
import Payouts from './pages/Payouts';
import Performance from './pages/Performance';
import Reset from './pages/Reset';
import Settings from './pages/Settings';
import Signup from './pages/Signup';
import Team from './pages/Team';
import VerifyOtp from './pages/VerifyOtp';
import Wallet from './pages/Wallet';

function FullPageLoading() {
  return (
    <div className="full-loading">
      <Loading label="Yükleniyor…" />
    </div>
  );
}

/** Oturum gerektiren rotalar; giriş yapılmamışsa mevcut yolu koruyarak /login'e yönlendirir. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { session, booting, configured, mustChangePassword } = useAuth();
  const location = useLocation();
  if (!configured) {
    return (
      <SimpleLayout>
        <Alert kind="error">
          Supabase yapılandırması eksik (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Lütfen yöneticinize başvurun.
        </Alert>
      </SimpleLayout>
    );
  }
  if (booting) return <FullPageLoading />;
  if (!session) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (mustChangePassword) return <ChangePasswordGate />;
  return <>{children}</>;
}

/** Aktif ajans üyeliği gerektiren kabuk rotaları; üyelik yoksa /onboarding'e yönlendirir. */
function RequireAgency() {
  const { me, meLoading, meError, activeAgencyId, refreshMe } = useAuth();
  if (meLoading && !me) return <FullPageLoading />;
  if (meError && !me) {
    return (
      <SimpleLayout>
        <ErrorBlock message={meError} onRetry={() => void refreshMe()} />
      </SimpleLayout>
    );
  }
  if (!activeAgencyId) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

function RequireCapability({ cap, children }: { cap: keyof AgencyCapabilities; children: ReactNode }) {
  const { capabilities } = useAuth();
  if (!capabilities[cap]) {
    return (
      <Card>
        <Empty
          icon="lock"
          title="Bu sayfaya erişim yetkiniz yok."
          body="Sayfayı görüntülemek için ajans rolünüzün yetkili olması gerekir. Rol değişikliği için ajans sahibi veya yöneticiyle iletişime geçin."
          action={
            <Link to="/" className="btn btn-primary">
              <span>Ana sayfaya dön</span>
            </Link>
          }
        />
      </Card>
    );
  }
  return <>{children}</>;
}

function Home() {
  const { session, booting, me, meLoading, meError, activeAgencyId, refreshMe, mustChangePassword } = useAuth();
  if (booting) return <FullPageLoading />;
  if (!session) return <Navigate to="/login" replace />;
  if (mustChangePassword) return <ChangePasswordGate />;
  if (meLoading && !me) return <FullPageLoading />;
  if (meError && !me) {
    return (
      <SimpleLayout>
        <ErrorBlock message={meError} onRetry={() => void refreshMe()} />
      </SimpleLayout>
    );
  }
  return <Navigate to={activeAgencyId ? '/overview' : '/onboarding'} replace />;
}

/**
 * İletişim sayfası: ajans üyeliği olan kullanıcılar kabuk içinde (ajans kapsamı),
 * üyeliği olmayanlar sade düzen içinde (kendi hesap kapsamı) görür.
 */
function ContactRoute() {
  const { me, meLoading, meError, activeAgencyId, refreshMe } = useAuth();
  if (meLoading && !me) return <FullPageLoading />;
  if (meError && !me) {
    return (
      <SimpleLayout>
        <ErrorBlock message={meError} onRetry={() => void refreshMe()} />
      </SimpleLayout>
    );
  }
  if (activeAgencyId) {
    return (
      <Shell>
        <Contact />
      </Shell>
    );
  }
  return <Contact standalone />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Herkese açık kimlik doğrulama akışı */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/verify" element={<VerifyOtp />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />

        {/* Giriş sonrası ajans üyeliği olmayan kullanıcı yönlendirmeleri */}
        <Route
          path="/onboarding"
          element={
            <RequireAuth>
              <Onboarding />
            </RequireAuth>
          }
        />
        <Route
          path="/contact"
          element={
            <RequireAuth>
              <ContactRoute />
            </RequireAuth>
          }
        />

        {/* Ajans kabuğu — her sayfa sunucu RPC yetkisi + rol yeteneği ile korunur */}
        <Route
          element={
            <RequireAuth>
              <RequireAgency />
            </RequireAuth>
          }
        >
          <Route element={<Shell />}>
            <Route
              path="/overview"
              element={
                <RequireCapability cap="viewDashboard">
                  <Overview />
                </RequireCapability>
              }
            />
            <Route
              path="/live"
              element={
                <RequireCapability cap="viewDashboard">
                  <Live />
                </RequireCapability>
              }
            />
            <Route
              path="/performance"
              element={
                <RequireCapability cap="viewDashboard">
                  <Performance />
                </RequireCapability>
              }
            />
            <Route
              path="/applications"
              element={
                <RequireCapability cap="manageCreators">
                  <Applications />
                </RequireCapability>
              }
            />
            <Route
              path="/creators"
              element={
                <RequireCapability cap="viewDashboard">
                  <Creators />
                </RequireCapability>
              }
            />
            <Route
              path="/team"
              element={
                <RequireCapability cap="viewTeam">
                  <Team />
                </RequireCapability>
              }
            />
            <Route
              path="/codes"
              element={
                <RequireCapability cap="viewCodes">
                  <Codes />
                </RequireCapability>
              }
            />
            <Route
              path="/campaigns"
              element={
                <RequireCapability cap="viewCampaigns">
                  <Campaigns />
                </RequireCapability>
              }
            />
            <Route
              path="/earnings"
              element={
                <RequireCapability cap="viewFinance">
                  <Earnings />
                </RequireCapability>
              }
            />
            <Route
              path="/wallet"
              element={
                <RequireCapability cap="viewFinance">
                  <Wallet />
                </RequireCapability>
              }
            />
            <Route
              path="/payouts"
              element={
                <RequireCapability cap="viewFinance">
                  <Payouts />
                </RequireCapability>
              }
            />
            <Route
              path="/agreements"
              element={
                <RequireCapability cap="viewAgreements">
                  <Agreements />
                </RequireCapability>
              }
            />
            <Route path="/notifications" element={<Notifications />} />
            <Route
              path="/settings"
              element={
                <RequireCapability cap="viewSettings">
                  <Settings />
                </RequireCapability>
              }
            />
          </Route>
        </Route>

        <Route path="/" element={<Home />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
