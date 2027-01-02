import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { AdminProvider, useAdmin } from './AdminContext';
import { AdminVerifyGate } from './AdminMfaGate';
import { LiveVisitorsProvider } from './liveVisitors/LiveVisitorsProvider';

/**
 * Admin alanı koruması: bu ekran yalnızca UX kilididir,
 * gerçek yetki her RPC'de admin_require + RLS ile sunucuda doğrulanır.
 */
function AdminGate() {
  const { me, loading, error, reload } = useAdmin();
  const { t } = useI18n();
  const router = useRouter();
  const [verifiedFor, setVerifiedFor] = useState<string | null>(null);

  if (loading && !me) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary}>
          Yönetici oturumu doğrulanıyor…
        </AppText>
      </Screen>
    );
  }

  if (!me) {
    return (
      <Screen centered>
        <Ionicons name="lock-closed-outline" size={32} color={colors.muted} />
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {t('admin.unauthorized')}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {error ?? t('admin.unauthorizedBody')}
        </AppText>
        <View style={{ gap: spacing.sm, alignSelf: 'stretch', paddingTop: spacing.md }}>
          <Button label="Tekrar dene" variant="secondary" onPress={reload} />
          <Button
            label="Profile dön"
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          />
        </View>
      </Screen>
    );
  }

  if (verifiedFor !== me.user_id) {
    return (
      <AdminVerifyGate
        userId={me.user_id}
        onVerified={() => setVerifiedFor(me.user_id)}
      />
    );
  }

  return (
    <LiveVisitorsProvider>
      <Stack
        screenOptions={({ route }) => {
          const isMapRoute = route.name === 'user-map' || route.name.endsWith('/user-map');
          return {
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            ...(isMapRoute
              ? {
                  gestureEnabled: false,
                  fullScreenGestureEnabled: false,
                  animation: 'fade' as const,
                }
              : null),
          };
        }}
      />
    </LiveVisitorsProvider>
  );
}

/**
 * Yönetim araçlarının ortak kabuğu: oturum + admin_me + doğrulama kapısı.
 * /admin alanı ve uygulama içi Mesajlar > Destek (/destek) aynı kabuğu kullanır.
 */
export function AdminAreaLayout() {
  const { loading, user } = useAuth();

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen centered>
        <Ionicons name="lock-closed-outline" size={32} color={colors.muted} />
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          Yönetici alanı için giriş yapmalısınız.
        </AppText>
      </Screen>
    );
  }

  return (
    <AdminProvider>
      <AdminGate />
    </AdminProvider>
  );
}
