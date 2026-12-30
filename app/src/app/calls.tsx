import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { BackHeader } from '@/components/ui/BackHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CallHistoryPanel } from '@/features/calls/components/CallHistoryPanel';
import { WelcomeCallBanner } from '@/features/calls/components/WelcomeCallBanner';
import { useI18n } from '@/i18n';

export default function CallsScreen() {
  return (
    <FeatureGuard feature="calls.screen">
      <CallsScreenInner />
    </FeatureGuard>
  );
}

function CallsScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, paddingHorizontal: spacing.xl }}>
          <BackHeader title={t('calls.title')} subtitle={t('calls.subtitle')} fallbackHref="/messages" />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="videocam-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('calls.signInTitle')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
              {t('calls.signInBody')}
            </AppText>
            <Button label={t('calls.signIn')} onPress={() => router.push('/login')} style={{ marginTop: spacing.sm }} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader title={t('calls.title')} subtitle={t('calls.subtitle')} fallbackHref="/messages" />
        <WelcomeCallBanner withCta style={{ marginTop: spacing.md }} />
      </View>
      <CallHistoryPanel />
    </SafeAreaView>
  );
}
