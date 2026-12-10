import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { colors, spacing } from '@/constants/theme';
import {
  createSessionFromTokens,
  updatePassword,
  verifyRecoveryCode,
} from '@/features/auth/api';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AuthError } from '@/features/auth/errors';
import { parseAuthRedirect } from '@/features/auth/redirect';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import { isStrongPassword } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type LinkState = 'ready' | 'checking' | 'invalid';

export default function ResetPasswordScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const incomingUrl = useIncomingUrl();

  const [email, setEmail] = useState((emailParam ?? '').trim().toLowerCase());
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [verified, setVerified] = useState(false);
  const [linkState, setLinkState] = useState<LinkState>('ready');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [fieldError, setFieldError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const processedUrl = useRef(false);

  useEffect(() => {
    if (!incomingUrl || processedUrl.current) return;
    const parsed = parseAuthRedirect(incomingUrl);
    if (!parsed.accessToken && !parsed.refreshToken && !parsed.error) return;
    processedUrl.current = true;

    if (parsed.error || !parsed.accessToken || !parsed.refreshToken) {
      setLinkState('invalid');
      return;
    }
    setLinkState('checking');
    createSessionFromTokens(parsed.accessToken, parsed.refreshToken)
      .then(() => setVerified(true))
      .catch(() => setLinkState('invalid'))
      .finally(() => setLinkState((state) => (state === 'invalid' ? 'invalid' : 'ready')));
  }, [incomingUrl]);

  async function handleVerifyCode() {
    setError(null);
    if (!email.trim() || !code.trim()) {
      setFieldError('validation.required');
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await verifyRecoveryCode(email, code);
      setVerified(true);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'auth.verify.invalidCode');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate() {
    setError(null);
    if (!isStrongPassword(password)) {
      setFieldError('validation.password');
      return;
    }
    if (password !== confirm) {
      setFieldError('validation.passwordMismatch');
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await updatePassword(password);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <AuthScaffold title={t('auth.reset.title')} showBack={false}>
        <Notice tone="success" message={t('auth.reset.success')} />
        <Button label={t('common.continue')} onPress={() => router.replace('/(tabs)/profile')} />
      </AuthScaffold>
    );
  }

  if (linkState === 'invalid') {
    return (
      <AuthScaffold title={t('auth.reset.invalidTitle')}>
        <Notice tone="error" message={t('auth.reset.invalidBody')} />
        <Button label={t('auth.reset.requestNew')} onPress={() => router.replace('/forgot-password')} />
      </AuthScaffold>
    );
  }

  if (verified) {
    return (
      <AuthScaffold title={t('auth.reset.title')}>
        {error ? <Notice tone="error" message={t(error)} /> : null}
        <Input
          label={t('auth.reset.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="••••••••"
        />
        <Input
          label={t('auth.reset.confirm')}
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="••••••••"
          error={fieldError ? t(fieldError) : undefined}
        />
        <Button label={t('auth.reset.submit')} onPress={handleUpdate} loading={submitting} />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('auth.reset.title')} subtitle={t('auth.reset.codeHint')}>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <Input
        label={t('auth.reset.emailLabel')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        placeholder={t('auth.emailPlaceholder')}
      />
      <Input
        label={t('auth.reset.codeLabel')}
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        placeholder={t('auth.verify.codePlaceholder')}
        error={fieldError ? t(fieldError) : undefined}
      />
      <Button
        label={t('auth.reset.verifyCode')}
        onPress={handleVerifyCode}
        loading={submitting}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: spacing.sm }}>
        <TextButton label={t('auth.reset.requestNew')} onPress={() => router.replace('/forgot-password')} />
      </View>
      <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
        {t('auth.reset.codeHint')}
      </AppText>
    </AuthScaffold>
  );
}
