import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { colors } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';

/**
 * Admin alanı koruması. İstemci tarafı kontrolü yalnızca UX içindir;
 * sunucu tarafı yetki (RLS) FAZ 2'de uygulanacak. Bu korumayı kaldırma.
 */
export default function AdminLayout() {
  const { loading, isAdmin } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.text} />
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen centered>
        <Ionicons name="lock-closed-outline" size={32} color={colors.muted} />
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {t('admin.unauthorized')}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {t('admin.unauthorizedBody')}
        </AppText>
      </Screen>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
