import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { AdminProvider, useAdmin } from '@/features/admin/AdminContext';
import { AdminVerifyGate } from '@/features/admin/AdminMfaGate';
import { useI18n } from '@/i18n';

/**
 * Admin alanı koruması: bu ekran yalnızca UX kilididir,
 * gerçek yetki her RPC'de admin_require + RLS ile sunucuda doğrulanır.
 */
function AdminGate() {
  const { me, loading, error, reload } = useAdmin();
  const { t } = useI18n();
  const router = useRouter();
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    setVerified(false);
  }, [me?.user_id]);

  if (loading && !me && !error) {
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

  if (!verified) {
    return (
      <AdminVerifyGate
        userId={me.user_id}
        onVerified={() => setVerified(true)}
      />
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}

export default function AdminLayout() {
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
