import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import {
  completePasswordResetWithCode,
  createSessionFromTokens,
  updatePassword,
  verifyLinkedRecoveryCode,
} from '@/features/auth/api';
import {
  AuthGlassLink,
  AuthGlassNotice,
  AuthSubmitButton,
  GlassField,
} from '@/features/auth/components/AuthGlass';
import { AuthHeroLobby } from '@/features/auth/components/AuthHeroLobby';
import { AuthError } from '@/features/auth/errors';
import { parseAuthRedirect } from '@/features/auth/redirect';
import { useIncomingUrl } from '@/features/auth/useIncomingUrl';
import { isStrongPassword } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type LinkState = 'ready' | 'checking' | 'invalid';

const RESET_HERO = require('../../../assets/images/auth-reset-hero.jpg');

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
  const [verifiedByCode, setVerifiedByCode] = useState(false);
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

    // Durum güncellemeleri mikro görevde yapılır; efekt gövdesinde senkron setState yok.
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      if (parsed.error || !parsed.accessToken || !parsed.refreshToken) {
        setLinkState('invalid');
        return;
      }
      setLinkState('checking');
      try {
        await createSessionFromTokens(parsed.accessToken, parsed.refreshToken);
        if (active) setVerified(true);
      } catch {
        if (active) setLinkState('invalid');
      } finally {
        if (active) setLinkState((state) => (state === 'invalid' ? 'invalid' : 'ready'));
      }
    });
    return () => {
      active = false;
    };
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
      await verifyLinkedRecoveryCode(email, code);
      setVerifiedByCode(true);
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
      if (verifiedByCode) {
        await completePasswordResetWithCode(email, code, password);
      } else {
        await updatePassword(password);
      }
      setSuccess(true);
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
      image={RESET_HERO}
      showMembers={false}
      showFaces={false}
      badgeLabel={t('auth.reset.heroBadge')}
      badgeIcon="key"
      headline={t('auth.reset.heroHeadline')}
      features={[
        { icon: 'keypad', label: t('auth.reset.heroFeatureCode') },
        { icon: 'shield-checkmark', label: t('auth.reset.heroFeatureStrong') },
        { icon: 'flash', label: t('auth.reset.heroFeatureInstant') },
      ]}
    >
      {success ? (
        <>
          <AuthGlassNotice tone="success" message={t('auth.reset.success')} />
          <AuthSubmitButton label={t('common.continue')} onPress={() => router.replace('/')} />
        </>
      ) : linkState === 'invalid' ? (
        <>
          <AuthGlassNotice tone="error" message={t('auth.reset.invalidBody')} />
          <AuthSubmitButton
            label={t('auth.reset.requestNew')}
            onPress={() => router.replace('/forgot-password')}
          />
        </>
      ) : verified ? (
        <>
          {error ? <AuthGlassNotice tone="error" message={t(error)} /> : null}
          <GlassField
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureToggle
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder={t('auth.reset.password')}
            error={fieldError === 'validation.password' ? t(fieldError) : undefined}
          />
          <GlassField
            icon="shield-checkmark-outline"
            value={confirm}
            onChangeText={setConfirm}
            secureToggle
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder={t('auth.reset.confirm')}
            error={fieldError === 'validation.passwordMismatch' ? t(fieldError) : undefined}
          />
          <AuthSubmitButton
            label={t('auth.reset.submit')}
            icon="checkmark"
            loading={submitting}
            onPress={() => void handleUpdate()}
          />
        </>
      ) : (
        <>
          {linkState === 'checking' ? (
            <AuthGlassNotice tone="info" message={t('auth.callback.processing')} />
          ) : null}
          {error ? <AuthGlassNotice tone="error" message={t(error)} /> : null}

          <GlassField
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            placeholder={t('auth.emailPlaceholder')}
          />
          <GlassField
            icon="key-outline"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            placeholder={t('auth.reset.codeLabel')}
            style={{ fontSize: 20, letterSpacing: 6, textAlign: 'center' }}
            returnKeyType="go"
            onSubmitEditing={() => void handleVerifyCode()}
          />
          {fieldError ? (
            <AppText variant="caption" color="#FCA5A5" style={{ marginLeft: 4 }}>
              {t(fieldError)}
            </AppText>
          ) : null}
          <AuthSubmitButton
            label={t('auth.reset.verifyCode')}
            loading={submitting}
            onPress={() => void handleVerifyCode()}
          />
          <AuthGlassLink
            label={t('auth.reset.requestNew')}
            onPress={() => router.replace('/forgot-password')}
          />
          <AppText
            variant="caption"
            color="rgba(255,255,255,0.5)"
            style={{ textAlign: 'center' }}
          >
            {t('auth.reset.codeHint')}
          </AppText>
        </>
      )}
    </AuthHeroLobby>
  );
}
