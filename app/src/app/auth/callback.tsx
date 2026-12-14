import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { createSessionFromTokens } from '@/features/auth/api';
import { parseAuthRedirect } from '@/features/auth/redirect';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';

export default function AuthCallbackScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const incomingUrl = useIncomingUrl();
  const { session } = useAuth();
  const [failed, setFailed] = useState(false);
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    if (!incomingUrl) {
      if (session?.user?.email_confirmed_at) {
        processed.current = true;
        router.replace('/');
      }
      return;
    }

    const parsed = parseAuthRedirect(incomingUrl);
    if (!parsed.accessToken && !parsed.refreshToken && !parsed.error) return;

    processed.current = true;
    if (parsed.error || !parsed.accessToken || !parsed.refreshToken) {
      Promise.resolve().then(() => setFailed(true));
      return;
    }

    createSessionFromTokens(parsed.accessToken, parsed.refreshToken)
      .then(() => router.replace('/'))
      .catch(() => setFailed(true));
  }, [incomingUrl, session, router]);

  if (failed) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl }}>
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {t('auth.callback.failed')}
        </AppText>
        <Button label={t('auth.forgot.backToLogin')} onPress={() => router.replace('/login')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
      <ActivityIndicator color={colors.accent} />
      <AppText variant="body" color={colors.textSecondary}>
        {t('auth.callback.processing')}
      </AppText>
    </View>
  );
}
