import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { MfaGate } from './auth/MfaGate';
import { RequireAdmin } from './auth/RequireAdmin';
import { Guard } from './auth/Guard';
import { Layout } from './components/Layout';
import { isConfigured } from './lib/supabase';
import { Login } from './pages/Login';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { Users } from './pages/Users';
import { UserDetail } from './pages/UserDetail';
import { CoinPackages } from './pages/CoinPackages';
import { Pricing } from './pages/Pricing';
import { Commission } from './pages/Commission';
import { Finance } from './pages/Finance';
import { Earnings } from './pages/Earnings';
import { Kyc } from './pages/Kyc';
import { Calls } from './pages/Calls';
import { Reports } from './pages/Reports';
import { Support } from './pages/Support';
import { Localization } from './pages/Localization';
import { Settings } from './pages/Settings';
import { Audit } from './pages/Audit';
import { Ai } from './pages/Ai';

function ConfigScreen() {
  return (
    <div className="config-screen">
      <div className="config-card">
        <span className="brand-mark large">Sigo</span>
        <h1>Yönetim paneli yapılandırılmadı</h1>
        <p>
          Uygulama Supabase bağlantısı olmadan çalışamaz. Proje kökünde <code>.env</code> dosyası
          oluşturup aşağıdaki değerleri girin, ardından geliştirme sunucusunu yeniden başlatın.
        </p>
        <pre className="json">{`VITE_SUPABASE_URL=https://<proje>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon veya publishable key>`}</pre>
        <p className="muted">
          Bu istemciye service role anahtarı koymayın. Tüm yönetici yetkileri sunucuda RLS ve RPC
          fonksiyonlarıyla doğrulanır.
        </p>
      </div>
    </div>
  );
}

export function App() {
  if (!isConfigured) return <ConfigScreen />;

  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            element={
              <RequireAdmin>
                <MfaGate>
                  <Layout />
                </MfaGate>
              </RequireAdmin>
            }
          >
            <Route
              index
              element={
                <Guard any={['dashboard.view']}>
                  <Dashboard />
                </Guard>
              }
            />
            <Route
              path="ai"
              element={
                <Guard any={['dashboard.view']}>
                  <Ai />
                </Guard>
              }
            />
            <Route
              path="users"
              element={
                <Guard any={['users.view']}>
                  <Users />
                </Guard>
              }
            />
            <Route
              path="users/:id"
              element={
                <Guard any={['users.view']}>
                  <UserDetail />
                </Guard>
              }
            />
            <Route
              path="packages"
              element={
                <Guard any={['coin_packages.view']}>
                  <CoinPackages />
                </Guard>
              }
            />
            <Route
              path="pricing"
              element={
                <Guard any={['settings.view']}>
                  <Pricing />
                </Guard>
              }
            />
            <Route
              path="commission"
              element={
                <Guard any={['finance.view']}>
                  <Commission />
                </Guard>
              }
            />
            <Route
              path="finance"
              element={
                <Guard any={['finance.view']}>
                  <Finance />
                </Guard>
              }
            />
            <Route
              path="earnings"
              element={
                <Guard any={['earnings.view', 'withdrawals.view']}>
                  <Earnings />
                </Guard>
              }
            />
            <Route
              path="kyc"
              element={
                <Guard any={['kyc.view']}>
                  <Kyc />
                </Guard>
              }
            />
            <Route
              path="calls"
              element={
                <Guard any={['calls.view']}>
                  <Calls />
                </Guard>
              }
            />
            <Route
              path="reports"
              element={
                <Guard any={['reports.view']}>
                  <Reports />
                </Guard>
              }
            />
            <Route
              path="support"
              element={
                <Guard any={['support.view']}>
                  <Support />
                </Guard>
              }
            />
            <Route
              path="localization"
              element={
                <Guard any={['localization.view']}>
                  <Localization />
                </Guard>
              }
            />
            <Route
              path="settings"
              element={
                <Guard any={['settings.view']}>
                  <Settings />
                </Guard>
              }
            />
            <Route
              path="audit"
              element={
                <Guard any={['audit.view']}>
                  <Audit />
                </Guard>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
