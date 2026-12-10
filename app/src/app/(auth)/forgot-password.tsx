import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { spacing } from '@/constants/theme';
import { sendPasswordReset } from '@/features/auth/api';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AuthError } from '@/features/auth/errors';
import { isValidEmail } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function ForgotPasswordScreen() {
  const { t } = useI18n();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [fieldError, setFieldError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit() {
    setError(null);
    if (!email.trim()) {
      setFieldError('validation.required');
      return;
    }
    if (!isValidEmail(email)) {
      setFieldError('validation.email');
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <AuthScaffold title={t('auth.forgot.sentTitle')}>
        <Notice tone="success" message={t('auth.forgot.sentBody', { email: email.trim().toLowerCase() })} />
        <Button
          label={t('auth.forgot.haveCode')}
          onPress={() =>
            router.push({ pathname: '/reset-password', params: { email: email.trim().toLowerCase() } })
          }
        />
        <View style={{ alignItems: 'center' }}>
          <TextButton label={t('auth.forgot.backToLogin')} onPress={() => router.replace('/login')} />
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('auth.forgot.title')} subtitle={t('auth.forgot.body')}>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <Input
        label={t('auth.forgot.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t('auth.emailPlaceholder')}
        error={fieldError ? t(fieldError) : undefined}
      />
      <Button label={t('auth.forgot.submit')} onPress={handleSubmit} loading={submitting} />
      <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
        <TextButton label={t('auth.forgot.backToLogin')} onPress={() => router.replace('/login')} />
      </View>
    </AuthScaffold>
  );
}
