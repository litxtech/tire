import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  resendVerificationEmail,
  signOutLocal,
  verifyEmailCode,
} from '@/features/auth/api';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AuthError } from '@/features/auth/errors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const RESEND_SECONDS = 60;

export default function VerifyEmailScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const { user } = useAuth();

  const email = (emailParam ?? user?.email ?? '').trim().toLowerCase();
  const [code, setCode] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (user?.email_confirmed_at) router.replace('/(tabs)/profile');
  }, [user?.email_confirmed_at, router]);

  useEffect(() => {
    if (cooldown <= 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
      return;
    }
    timerRef.current = setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [cooldown]);

  async function handleResend() {
    if (cooldown > 0 || !email) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      await resendVerificationEmail(email);
      setInfo(t('auth.verify.resent'));
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
    } finally {
      setResending(false);
    }
  }

  async function handleVerify() {
    setError(null);
    setInfo(null);
    if (!code.trim()) {
      setError('validation.required');
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmailCode(email, code);
      router.replace('/(tabs)/profile');
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'auth.verify.invalidCode');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await signOutLocal();
    router.replace('/login');
  }

  if (!email) {
    return (
      <AuthScaffold title={t('auth.verify.title')}>
        <Notice tone="error" message={t('errors.sessionRequired')} />
        <Button label={t('auth.verify.logout')} onPress={handleLogout} variant="secondary" />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('auth.verify.title')} subtitle={t('auth.verify.body', { email })}>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      {info ? <Notice tone="success" message={info} /> : null}

      <Input
        label={t('auth.verify.codeLabel')}
        value={code}
        onChangeText={setCode}
        placeholder={t('auth.verify.codePlaceholder')}
        keyboardType="number-pad"
        maxLength={6}
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
      />

      <Button label={t('auth.verify.verifyButton')} onPress={handleVerify} loading={submitting} />

      {cooldown > 0 ? (
        <View style={{ alignItems: 'center' }}>
          <AppText variant="caption" color={colors.muted}>
            {t('auth.verify.resendIn', { seconds: cooldown })}
          </AppText>
        </View>
      ) : (
        <Button
          label={t('auth.verify.resend')}
          onPress={handleResend}
          loading={resending}
          variant="secondary"
        />
      )}

      <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {t('auth.verify.linkHint')}
      </AppText>

      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: spacing.sm }}>
        <TextButton label={t('auth.verify.logout')} onPress={handleLogout} />
      </View>
    </AuthScaffold>
  );
}
