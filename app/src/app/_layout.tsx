import '@/features/livekit/register';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { AuthProvider } from '@/contexts/AuthContext';
import { OnboardingGate } from '@/features/auth/OnboardingGate';
import { CallProvider } from '@/features/calls/CallContext';
import { LanguageSync } from '@/features/localization/LanguageSync';
import { PresenceHeartbeat } from '@/features/presence/PresenceHeartbeat';
import { I18nProvider, useI18n } from '@/i18n';

function AppShell() {
  const { isRTL } = useI18n();
  return (
    <View style={{ flex: 1, direction: isRTL ? 'rtl' : 'ltr' }}>
      <AuthProvider>
        <OnboardingGate>
          <LanguageSync />
          <CallProvider>
            <PresenceHeartbeat />
            <StatusBar style="dark" />
            <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: isRTL ? 'slide_from_left' : 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="admin" />
            <Stack.Screen
              name="call/[id]"
              options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
            />
            </Stack>
          </CallProvider>
        </OnboardingGate>
      </AuthProvider>
    </View>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
