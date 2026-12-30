import '@/features/livekit/register';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Dimensions, LogBox, Platform, View } from 'react-native';
import { LaunchSplashHost } from '@/components/ui/LaunchSplash';
import { colors, isDarkTheme, type ThemeMode } from '@/constants/theme';
import { ActivityTracker } from '@/features/activity/ActivityTracker';
import { AppLaunchProvider } from '@/features/appLaunch';
import { AppLayoutProvider } from '@/features/appLayout';
import { LaunchUpdateGate } from '@/features/appUpdate/LaunchUpdateGate';
import { AppLaunchGate } from '@/features/appLaunch/LaunchGate';
import { AuthProvider } from '@/contexts/AuthContext';
import { OnboardingGate } from '@/features/auth/OnboardingGate';
import { SessionGuard } from '@/features/auth/SessionGuard';
import { CampaignMediaHost, CampaignWebHost } from '@/features/campaigns';
import { CallProvider } from '@/features/calls/CallContext';
import { CallStageProvider } from '@/features/calls/CallStage';
import { CallTones } from '@/features/calls/CallTones';
import { OfflineCallCard } from '@/features/calls/components/OfflineCallCard';
import { CallPreferencesProvider } from '@/features/calls/preferences';
import { WelcomeBonusCelebration } from '@/features/coins/components/WelcomeBonusCelebration';
import { FeatureControlsProvider } from '@/features/featureControls';
import { UploadBanner } from '@/features/feed/UploadBanner';
import { FramesSync } from '@/features/frames/FramesSync';
import { GiftBroadcastHost } from '@/features/gifts/GiftBroadcastHost';
import { AgencyShellGate } from '@/features/identitySwitch/AgencyShellGate';
import { ImpersonationBanner } from '@/features/impersonation/ImpersonationBanner';
import { PolicyConsentGate } from '@/features/legal/PolicyConsentGate';
import { CountryAutoFill } from '@/features/localization/CountryAutoFill';
import { LanguageSync } from '@/features/localization/LanguageSync';
import { configureNotificationHandler } from '@/features/notifications/push';
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider';
import { PushBridge } from '@/features/notifications/PushBridge';
import { BadgeInfoProvider } from '@/features/nameBadges/BadgeInfoProvider';
import { CoinBillingProvider } from '@/features/payments/useCoinBilling';
import { PresenceHeartbeat } from '@/features/presence/PresenceHeartbeat';
import { UserPreviewProvider } from '@/features/profile/UserPreviewProvider';
import { ScreenshotAttemptMonitor } from '@/features/security/ScreenshotAttemptMonitor';
import { StoryUploadBanner } from '@/features/stories/components/StoryUploadBanner';
import { SupportChannelsProvider } from '@/features/support/SupportChannelsProvider';
import { AttributionGate } from '@/features/referrals/AttributionGate';
import { ThemeProvider, useTheme } from '@/features/theme/ThemeProvider';
import { VipSync } from '@/features/vip/VipSync';
import { StartupWarmup } from '@/features/warmup';
import { I18nProvider, useI18n } from '@/i18n';

// Geliştirmede Play ürün sorgusu başarısız olduğunda LogBox bildirimi ekranın
// altına yapışıp çağrı içi mesaj/hediye düğmelerini örtüyor. Hata zaten
// useCoinBilling içinde yutulduğu için yalnızca bu geliştirme gürültüsü gizlenir.
if (__DEV__) {
  LogBox.ignoreLogs(['[Expo-IAP]']);
}

// Android geliştirme istemcisinde modül/LogBox hataları ekranı kapatıyor.
// Mağaza build'i gönderilene kadar yalnızca Android __DEV__ içinde sessize
// alınır; iOS ve üretim build'leri etkilenmez.
if (__DEV__ && Platform.OS === 'android') {
  LogBox.ignoreAllLogs(true);
}

/**
 * Yatay mod yalnızca Android tabletlerde açılır (en küçük kenar >= 600dp,
 * Android'in sw600dp tablet eşiği). Telefonlar portrede kalır; iPad desteği
 * kapatıldığı için iOS'ta çalışma zamanı kilit ayarı uygulanmaz.
 * `react-native-screens` bu değeri Android'de Activity.requestedOrientation'a
 * çevirir; 'all' tam sensör, 'portrait_up' sabit portre demektir.
 */
const ANDROID_TABLET_MIN_SIDE = 600;
const androidOrientation: 'all' | 'portrait_up' | undefined =
  Platform.OS === 'android'
    ? Math.min(Dimensions.get('screen').width, Dimensions.get('screen').height) >=
      ANDROID_TABLET_MIN_SIDE
      ? 'all'
      : 'portrait_up'
    : undefined;

/**
 * Navigator kendi temasını varsayılan olarak açık tutar; sahneler, geçiş
 * zeminleri ve sekmeler bu temayı kullanır. Uygulama paletini buraya da
 * bağlamazsak koyu modda beyaz yüzeyler kalır.
 */
function navigationTheme(mode: ThemeMode) {
  const base = isDarkTheme(mode) ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}

function AppShell() {
  const { isRTL } = useI18n();
  const { mode } = useTheme();
  // Tema değişmedikçe navigasyon teması aynı nesne kalır; dil değişimi gibi
  // yeniden çizimlerde navigatör boşuna yeniden bağlanmaz.
  const navTheme = useMemo(() => navigationTheme(mode), [mode]);

  useEffect(() => {
    void configureNotificationHandler();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, direction: isRTL ? 'rtl' : 'ltr' }}>
      {/* İkon yazı tiplerini açılış kaplaması sırasında önden yükler. */}
      <StartupWarmup />
      <FeatureControlsProvider>
      <AppLayoutProvider>
      <SupportChannelsProvider>
      <AppLaunchProvider>
      <AuthProvider>
        <ScreenshotAttemptMonitor />
        <CoinBillingProvider>
          <NotificationsProvider>
          <CallPreferencesProvider>
          <OnboardingGate>
            <LanguageSync />
            <CountryAutoFill />
            <SessionGuard />
            <PushBridge />
            <ActivityTracker />
            <AttributionGate />
            <PolicyConsentGate />
            <AppLaunchGate />
            <CallProvider>
              <CallTones />
              <CallStageProvider>
                <PresenceHeartbeat />
                <FramesSync />
                <VipSync />
                <StatusBar style={isDarkTheme(mode) ? 'light' : 'dark'} />
                <NavigationThemeProvider value={navTheme}>
                  <BadgeInfoProvider>
                  <UserPreviewProvider>
                    <Stack
                      key={mode}
                      screenOptions={{
                        headerShown: false,
                        orientation: androidOrientation,
                        contentStyle: { backgroundColor: colors.background },
                        animation: isRTL ? 'slide_from_left' : 'slide_from_right',
                      }}
                    >
                      <Stack.Screen name="(tabs)" />
                      <Stack.Screen name="(auth)" />
                      <Stack.Screen name="admin" />
                      <Stack.Screen name="agency" />
                      <Stack.Screen name="destek" />
                      {/*
                        Çağrı ekranı modal olarak SUNULMAZ: iOS'ta fullScreenModal
                        (UIModalPresentationStyleFullScreen) açıkken kök görünüm
                        hiyerarşisi pencereden çıkarılır; CallStageProvider'ın kök
                        portalındaki canlı görüşme katmanı (video + kontroller)
                        görünmez olur ve ekran boş/kararır. Normal yığın ekranı
                        olarak itildiğinde portal üstte kalır.
                      */}
                      <Stack.Screen
                        name="call/[id]"
                        options={{ animation: 'fade', gestureEnabled: false }}
                      />
                      {/*
                        Canlı yayın sahnesi de çağrı gibi opak yığın ekranıdır:
                        hızlı girer, hızlı çıkar. Kaydırma ile yarıda kapanmasın
                        diye jest kapalı, geçiş kısayol fade'dir.
                      */}
                      <Stack.Screen
                        name="live/[id]"
                        options={{ animation: 'fade', animationDuration: 140, gestureEnabled: false }}
                      />
                      {/*
                        Yayın açma ekranı aşağıdan yükselir: kullanıcıya
                        "yayına geçiyorum" hissini verir. Android'de kayan
                        boşluk kalmasın diye içerik zemini de koyudur.
                      */}
                      <Stack.Screen
                        name="live/go"
                        options={{
                          animation: 'slide_from_bottom',
                          animationDuration: 200,
                          gestureEnabled: Platform.OS === 'ios',
                          contentStyle: { backgroundColor: '#080A0D' },
                        }}
                      />
                      {/* Akıştaki video/foto'ya dokununca tam ekran izleyici
                          yumuşak kaydırma yerine hızlı bir geçişle açılır. */}
                      <Stack.Screen
                        name="post/[id]"
                        options={{ animation: 'fade', animationDuration: 150 }}
                      />
                      {/*
                        Hikâye izleyicisi SAYDAM sunulur: altında Keşfet ekranı
                        (ve içindeki şerit) durmaya devam eder, böylece kapanışta
                        hikâye ölçülü biçimde kartın avatarının içine toplanabilir.
                        Kapanma hareketi izleyicinin kendi animasyonudur; yığın
                        geçişi üstüne binmesin diye fade kullanılır.
                      */}
                      <Stack.Screen
                        name="story/[id]"
                        options={{
                          presentation: 'transparentModal',
                          animation: 'fade',
                          animationDuration: 1,
                          gestureEnabled: false,
                          contentStyle: { backgroundColor: 'transparent' },
                        }}
                      />
                      <Stack.Screen
                        name="story/composer"
                        options={{ animation: 'fade', animationDuration: 180, gestureEnabled: false }}
                      />
                      {/* İzleyen/yanıt veren listesi opak bir sayfadır: arkadaki
                          saydam izleyiciyi kapatır, geri dönünce izleme kaldığı
                          yerden devam eder. */}
                      <Stack.Screen
                        name="story/viewers/[id]"
                        options={{ animation: 'default', gestureEnabled: true }}
                      />
                    </Stack>
                  </UserPreviewProvider>
                  </BadgeInfoProvider>
                  <AgencyShellGate />
                  {/* Yönetici hesap takası şeridi: hedef hesaptayken en üstte
                      durur ve "Yönetici hesabına dön" çıkışını sunar. */}
                  <ImpersonationBanner />
                  <UploadBanner />
                  {/* Hikâye paylaşımı da ekrandan bağımsız sürer; şerit besleme
                      şeridinin üstüne biner, ikisi birden varsa alt alta durur. */}
                  <StoryUploadBanner />
                  <GiftBroadcastHost />
                  <OfflineCallCard />
                  <WelcomeBonusCelebration />
                  {/* Kampanya bannerının web hedefi uygulama içinde açılır; bağlantısız
                      pencerenin görseli/videosu tam ekran açılır. */}
                  <CampaignWebHost />
                  <CampaignMediaHost />
                </NavigationThemeProvider>
              </CallStageProvider>
            </CallProvider>
          </OnboardingGate>
        </CallPreferencesProvider>
        </NotificationsProvider>
        </CoinBillingProvider>
      </AuthProvider>
      <LaunchUpdateGate />
      </AppLaunchProvider>
      </SupportChannelsProvider>
      </AppLayoutProvider>
      </FeatureControlsProvider>
      <LaunchSplashHost />
    </View>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </I18nProvider>
  );
}
