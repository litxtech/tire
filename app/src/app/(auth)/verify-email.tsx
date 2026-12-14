import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useAuth } from '@/contexts/AuthContext';
import {
  resendVerificationEmail,
  signOutLocal,
  verifyEmailCode,
} from '@/features/auth/api';
import {
  AuthGlassLink,
  AuthGlassNotice,
  AuthSecondaryButton,
  AuthSubmitButton,
} from '@/features/auth/components/AuthGlass';
import { AuthHeroLobby } from '@/features/auth/components/AuthHeroLobby';
import { OtpCodeField } from '@/features/auth/components/OtpCodeField';
import { AuthError } from '@/features/auth/errors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const RESEND_SECONDS = 60;
const VERIFY_HERO = require('../../../assets/images/auth-verify-hero.jpg');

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
  const submittingRef = useRef(false);

  useEffect(() => {
    if (user?.email_confirmed_at) router.replace('/');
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
      setCode('');
      setInfo(t('auth.verify.resent'));
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
    } finally {
      setResending(false);
    }
  }

  async function handleVerify(tokenOverride?: string) {
    const token = (tokenOverride ?? code).trim();
    if (token.length !== 6) {
      setError('auth.verify.invalidCode');
      return;
    }
    if (submittingRef.current) return;

    submittingRef.current = true;
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await verifyEmailCode(email, token);
      router.replace('/');
    } catch (err) {
      setError(err instanceof AuthError ? err.messageKey : 'auth.verify.invalidCode');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleCodeChange(next: string) {
    setError(null);
    setCode(next);
    // Kod tamamlanınca ayrıca butona basmaya gerek kalmadan doğrula.
    if (next.length === 6) void handleVerify(next);
  }

  async function handleLogout() {
    await signOutLocal();
    router.replace('/login');
  }

  return (
    <AuthHeroLobby
      showBack
      onBack={() => void handleLogout()}
      showLegalNote={false}
      image={VERIFY_HERO}
      showMembers={false}
      showFaces={false}
      badgeLabel={t('auth.verify.heroBadge')}
      badgeIcon="mail"
      headline={t('auth.verify.heroHeadline')}
      features={[
        { icon: 'keypad', label: t('auth.verify.heroFeatureCode') },
        { icon: 'refresh', label: t('auth.verify.heroFeatureResend') },
        { icon: 'checkmark-circle', label: t('auth.verify.heroFeatureReady') },
      ]}
    >
      {!email ? (
        <>
          <AuthGlassNotice tone="error" message={t('errors.sessionRequired')} />
          <AuthSecondaryButton
            label={t('auth.verify.logout')}
            icon="people-outline"
            onPress={() => void handleLogout()}
          />
        </>
      ) : (
        <>
          {error ? <AuthGlassNotice tone="error" message={t(error)} /> : null}
          {info ? <AuthGlassNotice tone="success" message={info} /> : null}

          <AppText variant="caption" color="rgba(255,255,255,0.66)">
            {t('auth.verify.body', { email })}
          </AppText>

          <AppText variant="caption" color="rgba(255,255,255,0.62)">
            {t('auth.verify.codeLabel')}
          </AppText>

          <OtpCodeField
            value={code}
            onChange={handleCodeChange}
            editable={!submitting}
          />

          <AuthSubmitButton
            label={t('auth.verify.verifyButton')}
            icon="checkmark"
            loading={submitting}
            onPress={() => void handleVerify()}
          />

          {cooldown > 0 ? (
            <View style={{ alignItems: 'center' }}>
              <AppText variant="caption" color="rgba(255,255,255,0.55)">
                {t('auth.verify.resendIn', { seconds: cooldown })}
              </AppText>
            </View>
          ) : (
            <AuthSecondaryButton
              label={t('auth.verify.resend')}
              icon="refresh"
              loading={resending}
              onPress={() => void handleResend()}
            />
          )}

          <AuthGlassLink label={t('auth.verify.logout')} onPress={() => void handleLogout()} />
        </>
      )}
    </AuthHeroLobby>
  );
}
