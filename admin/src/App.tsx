import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { VerifyGate } from './auth/VerifyGate';
import { RequireAdmin } from './auth/RequireAdmin';
import { Guard } from './auth/Guard';
import { Layout } from './components/Layout';
import { isConfigured } from './lib/supabase';
import { Login } from './pages/Login';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { Activity } from './pages/Activity';
import { Traffic } from './pages/Traffic';
import { PlatformHealth } from './pages/PlatformHealth';
import { Users } from './pages/Users';
import { CommandCenter } from './pages/CommandCenter';
import { ProblemAccounts } from './pages/ProblemAccounts';
import { DeviceAccounts } from './pages/DeviceAccounts';
import { BanCenter } from './pages/BanCenter';
import { UserMails } from './pages/UserMails';
import { UserDetail } from './pages/UserDetail';
import { Leaders } from './pages/Leaders';
import { DeletedUsers } from './pages/DeletedUsers';
import { SelfDeletedUsers } from './pages/SelfDeletedUsers';
import { ScreenshotAttempts } from './pages/ScreenshotAttempts';
import { UserReport } from './pages/UserReport';
import { WalletCoins } from './pages/WalletCoins';
import { InfoRequests } from './pages/InfoRequests';
import { CharacterNotices } from './pages/CharacterNotices';
import { CoinPackages } from './pages/CoinPackages';
import { PaymentProviders } from './pages/PaymentProviders';
import { AvatarFrames } from './pages/AvatarFrames';
import { AvatarWardrobe } from './pages/AvatarWardrobe';
import { NameBadges } from './pages/NameBadges';
import { Wealth } from './pages/Wealth';
import { Feed } from './pages/Feed';
import { PrivatePhotos } from './pages/PrivatePhotos';
import { Stories } from './pages/Stories';
import { Star } from './pages/Star';
import { Policies } from './pages/Policies';
import { Announcements } from './pages/Announcements';
import { FeatureIntros } from './pages/FeatureIntros';
import { Oversight } from './pages/Oversight';
import { Tasks } from './pages/Tasks';
import { TaskEarn } from './pages/TaskEarn';
import { Invite } from './pages/Invite';
import { UserInvites } from './pages/UserInvites';
import { Pricing } from './pages/Pricing';
import { Commission } from './pages/Commission';
import { Finance } from './pages/Finance';
import { FinanceCenter } from './pages/finance-center/FinanceCenter';
import { Purchases } from './pages/Purchases';
import { Today } from './pages/Today';
import { Earnings } from './pages/Earnings';
import { Kyc } from './pages/Kyc';
import { Calls } from './pages/Calls';
import { CallRecordings } from './pages/CallRecordings';
import { CallPackageSales } from './pages/CallPackageSales';
import { Campaigns } from './pages/Campaigns';
import { LiveCalls } from './pages/LiveCalls';
import { Reports } from './pages/Reports';
import { Takedowns } from './pages/Takedowns';
import { SupportMoved } from './pages/SupportMoved';
import { ChatAudit } from './pages/ChatAudit';
import { PlatformInvites } from './pages/PlatformInvites';
import { Localization } from './pages/Localization';
import { Settings } from './pages/Settings';
import { SystemCenter } from './pages/system-center/SystemCenter';
import { Features } from './pages/Features';
import { Designer } from './pages/Designer';
import { Audit } from './pages/Audit';
import { Ai } from './pages/Ai';
import { Agencies } from './pages/Agencies';
import { Publishers } from './pages/Publishers';
import { Official } from './pages/Official';
import { Sellers } from './pages/Sellers';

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
                <VerifyGate>
                  <Layout />
                </VerifyGate>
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
              path="command"
              element={
                <Guard any={['users.view']}>
                  <CommandCenter />
                </Guard>
              }
            />
            <Route
              path="problem-accounts"
              element={
                <Guard any={['users.view']}>
                  <ProblemAccounts />
                </Guard>
              }
            />
            <Route
              path="today"
              element={
                <Guard any={['finance.center.view']}>
                  <Today />
                </Guard>
              }
            />
            <Route
              path="purchases"
              element={
                <Guard any={['finance.center.view']}>
                  <Purchases />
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
              path="activity"
              element={
                <Guard any={['activity.view']}>
                  <Activity />
                </Guard>
              }
            />
            <Route
              path="traffic"
              element={
                <Guard any={['activity.view']}>
                  <Traffic />
                </Guard>
              }
            />
            <Route
              path="platform-health"
              element={
                <Guard any={['platform.health']}>
                  <PlatformHealth />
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
              path="user-mails"
              element={
                <Guard any={['users.email.view']}>
                  <UserMails />
                </Guard>
              }
            />
            <Route
              path="device-accounts"
              element={
                <Guard any={['users.view']}>
                  <DeviceAccounts />
                </Guard>
              }
            />
            <Route
              path="bans"
              element={
                <Guard any={['users.view']}>
                  <BanCenter />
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
              path="leaders"
              element={
                <Guard any={['users.view']}>
                  <Leaders />
                </Guard>
              }
            />
            <Route
              path="deleted-users"
              element={
                <Guard any={['users.manage']}>
                  <DeletedUsers />
                </Guard>
              }
            />
            <Route
              path="self-deleted-users"
              element={
                <Guard any={['self_deleted.view']}>
                  <SelfDeletedUsers />
                </Guard>
              }
            />
            <Route
              path="screenshot-attempts"
              element={
                <Guard any={['users.view']}>
                  <ScreenshotAttempts />
                </Guard>
              }
            />
            <Route
              path="users/:id/coins"
              element={
                <Guard any={['users.view']}>
                  <Guard any={['finance.view']}>
                    <UserReport />
                  </Guard>
                </Guard>
              }
            />
            <Route
              path="wallet-coins"
              element={
                <Guard any={['users.view']}>
                  <Guard any={['finance.view']}>
                    <WalletCoins />
                  </Guard>
                </Guard>
              }
            />
            <Route
              path="info-requests"
              element={
                <Guard any={['users.info_requests.view']}>
                  <InfoRequests />
                </Guard>
              }
            />
            <Route
              path="character-notices"
              element={
                <Guard any={['users.view']}>
                  <CharacterNotices />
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
              path="payment-providers"
              element={
                <Guard any={['payment_providers.view', 'finance.view']}>
                  <PaymentProviders />
                </Guard>
              }
            />
            <Route
              path="frames"
              element={
                <Guard any={['frames.view']}>
                  <AvatarFrames />
                </Guard>
              }
            />
            <Route
              path="avatar-wardrobe"
              element={
                <Guard any={['wardrobe.view']}>
                  <AvatarWardrobe />
                </Guard>
              }
            />
            <Route
              path="name-badges"
              element={
                <Guard any={['name_badges.view']}>
                  <NameBadges />
                </Guard>
              }
            />
            <Route
              path="invite"
              element={
                <Guard any={['invite.view']}>
                  <Invite />
                </Guard>
              }
            />
            <Route
              path="user-invites"
              element={
                <Guard any={['invite.view']}>
                  <UserInvites />
                </Guard>
              }
            />
            <Route
              path="wealth"
              element={
                <Guard any={['wealth.view']}>
                  <Wealth />
                </Guard>
              }
            />
            <Route
              path="feed"
              element={
                <Guard any={['feed.view']}>
                  <Feed />
                </Guard>
              }
            />
            <Route
              path="private-photos"
              element={
                <Guard any={['reports.view']}>
                  <PrivatePhotos />
                </Guard>
              }
            />
            <Route
              path="stories"
              element={
                <Guard any={['story.view']}>
                  <Stories />
                </Guard>
              }
            />
            <Route
              path="star"
              element={
                <Guard any={['star.view']}>
                  <Star />
                </Guard>
              }
            />
            <Route
              path="policies"
              element={
                <Guard any={['legal.view']}>
                  <Policies />
                </Guard>
              }
            />
            <Route
              path="announcements"
              element={
                <Guard any={['announcements.view']}>
                  <Announcements />
                </Guard>
              }
            />
            <Route
              path="feature-intros"
              element={
                <Guard any={['feature_intros.view']}>
                  <FeatureIntros />
                </Guard>
              }
            />
            <Route
              path="oversight"
              element={
                <Guard any={['platform_oversight.view']}>
                  <Oversight />
                </Guard>
              }
            />
            <Route
              path="agencies"
              element={
                <Guard any={['agencies.view']}>
                  <Agencies />
                </Guard>
              }
            />
            <Route
              path="publishers"
              element={
                <Guard any={['publishers.view']}>
                  <Publishers />
                </Guard>
              }
            />
            <Route
              path="official"
              element={
                <Guard any={['official_messages.view']}>
                  <Official />
                </Guard>
              }
            />
            <Route
              path="sellers"
              element={
                <Guard any={['sellers.view', 'sellers.reply', 'sellers.orders', 'sellers.manage']}>
                  <Sellers />
                </Guard>
              }
            />
            <Route
              path="tasks"
              element={
                <Guard any={['tasks.view']}>
                  <Tasks />
                </Guard>
              }
            />
            <Route
              path="task-earn"
              element={
                <Guard any={['tasks.view']}>
                  <TaskEarn />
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
              path="finance-center"
              element={
                <Guard any={['finance.center.view']}>
                  <FinanceCenter />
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
              path="call-recordings"
              element={
                <Guard any={['calls.recordings.manage']}>
                  <CallRecordings />
                </Guard>
              }
            />
            <Route
              path="call-package-sales"
              element={
                <Guard any={['call_sales.view']}>
                  <CallPackageSales />
                </Guard>
              }
            />
            <Route
              path="campaigns"
              element={
                <Guard any={['campaigns.view']}>
                  <Campaigns />
                </Guard>
              }
            />
            <Route
              path="live-calls"
              element={
                <Guard any={['calls.view']}>
                  <LiveCalls />
                </Guard>
              }
            />
            <Route
              path="chats"
              element={
                <Guard any={['chats.view']}>
                  <ChatAudit />
                </Guard>
              }
            />
            <Route
              path="platform-invites"
              element={
                <Guard any={['chats.view']}>
                  <PlatformInvites />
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
              path="takedowns"
              element={
                <Guard any={['reports.view']}>
                  <Takedowns />
                </Guard>
              }
            />
            <Route
              path="support"
              element={
                <Guard any={['support.view', 'official_messages.view']}>
                  <SupportMoved />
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
              path="features"
              element={
                <Guard any={['settings.view']}>
                  <Features />
                </Guard>
              }
            />
            <Route
              path="designer"
              element={
                <Guard any={['layout.view']}>
                  <Designer />
                </Guard>
              }
            />
            <Route
              path="system-center"
              element={
                <Guard
                  any={[
                    'settings.view',
                    'settings.manage',
                    'localization.view',
                    'localization.manage',
                    'invite.view',
                    'invite.manage',
                    'agencies.view',
                    'agencies.settings',
                    'agencies.manage',
                    'finance.view',
                    'finance.settings',
                  ]}
                >
                  <SystemCenter />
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
