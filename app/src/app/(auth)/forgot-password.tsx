import { useRouter } from 'expo-router';
import { useState } from 'react';
import { sendPasswordReset } from '@/features/auth/api';
import {
  AuthGlassLink,
  AuthGlassNotice,
  AuthSubmitButton,
  GlassField,
} from '@/features/auth/components/AuthGlass';
import { AuthHeroLobby } from '@/features/auth/components/AuthHeroLobby';
import { AuthError } from '@/features/auth/errors';
import { isValidEmail } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const FORGOT_HERO = require('../../../assets/images/auth-forgot-hero.jpg');

export default function ForgotPasswordScreen() {
  const { t, language } = useI18n();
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
      await sendPasswordReset(email, language);
      setSent(true);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthHeroLobby
      showBack
      onBack={() => router.replace('/login')}
      showLegalNote={false}
      image={FORGOT_HERO}
      showMembers={false}
      showFaces={false}
      badgeLabel={t('auth.forgot.heroBadge')}
      badgeIcon="shield-checkmark"
      headline={t('auth.forgot.heroHeadline')}
      features={[
        { icon: 'mail-unread', label: t('auth.forgot.heroFeatureEmail') },
        { icon: 'key', label: t('auth.forgot.heroFeatureCode') },
        { icon: 'time', label: t('auth.forgot.heroFeatureBack') },
      ]}
    >
      {error ? <AuthGlassNotice tone="error" message={t(error)} /> : null}

      {sent ? (
        <>
          <AuthGlassNotice
            tone="success"
            message={t('auth.forgot.sentBody', { email: email.trim().toLowerCase() })}
          />
          <AuthSubmitButton
            label={t('auth.forgot.haveCode')}
            icon="key"
            onPress={() =>
              router.push({
                pathname: '/reset-password',
                params: { email: email.trim().toLowerCase() },
              })
            }
          />
          <AuthGlassLink label={t('auth.forgot.backToLogin')} onPress={() => router.replace('/login')} />
        </>
      ) : (
        <>
          <GlassField
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder={t('auth.emailPlaceholder')}
            error={fieldError ? t(fieldError) : undefined}
            returnKeyType="go"
            onSubmitEditing={() => void handleSubmit()}
          />
          <AuthSubmitButton
            label={t('auth.forgot.submit')}
            loading={submitting}
            onPress={() => void handleSubmit()}
          />
          <AuthGlassLink label={t('auth.forgot.backToLogin')} onPress={() => router.replace('/login')} />
        </>
      )}
    </AuthHeroLobby>
  );
}
