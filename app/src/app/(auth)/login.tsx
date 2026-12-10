import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { signInWithEmail } from '@/features/auth/api';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { SocialAuthButtons } from '@/features/auth/components/SocialAuthButtons';
import { AuthError } from '@/features/auth/errors';
import { isValidEmail } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function LoginScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { session, loading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<TranslationKey | null>(null);
  const [passwordError, setPasswordError] = useState<TranslationKey | null>(null);
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [socialError, setSocialError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && session?.user?.email_confirmed_at) {
      router.replace('/(tabs)/profile');
    }
  }, [loading, session, router]);

  async function handleSubmit() {
    setFormError(null);
    const nextEmailError = !email.trim()
      ? ('validation.required' as const)
      : !isValidEmail(email)
        ? ('validation.email' as const)
        : null;
    const nextPasswordError = !password ? ('validation.required' as const) : null;
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      router.replace('/(tabs)/profile');
    } catch (error) {
      const authError = error instanceof AuthError ? error : null;
      if (authError?.messageKey === 'errors.emailNotConfirmed') {
        router.push({ pathname: '/verify-email', params: { email: email.trim().toLowerCase() } });
        return;
      }
      setFormError(authError?.messageKey ?? 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScaffold title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
      {formError ? <Notice tone="error" message={t(formError)} /> : null}

      <SocialAuthButtons disabled={submitting} onError={setSocialError} />
      {socialError ? <Notice tone="error" message={t(socialError)} /> : null}

      <Input
        label={t('auth.login.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t('auth.emailPlaceholder')}
        error={emailError ? t(emailError) : undefined}
      />
      <Input
        label={t('auth.login.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        placeholder="••••••••"
        error={passwordError ? t(passwordError) : undefined}
      />

      <View style={{ alignItems: 'flex-end' }}>
        <TextButton label={t('auth.login.forgot')} onPress={() => router.push('/forgot-password')} />
      </View>

      <Button label={t('auth.login.submit')} onPress={handleSubmit} loading={submitting} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('auth.login.noAccount')}
        </AppText>
        <TextButton label={t('auth.login.register')} onPress={() => router.replace('/register')} />
      </View>
    </AuthScaffold>
  );
}
