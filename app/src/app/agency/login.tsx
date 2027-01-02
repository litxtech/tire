import { FeatureGuard } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useAuth } from '@/contexts/AuthContext';
import { signInWithEmail, signOutLocal } from '@/features/auth/api';
import { accountModeOf } from '@/features/identitySwitch/mode';
import { accountDisplayEmail } from '@/features/identitySwitch/personalAccount';
import { supabase } from '@/services/supabase';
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

const AGENCY_HERO = require('../../../assets/images/auth-hero.jpg');

/**
 * Ajans Girişi: e-posta + şifre ile Sigo hesabına girer ve ajans paneline
 * yönlendirir. E-postası henüz doğrulanmamış hesaplar 6 haneli OTP ekranına
 * (`/verify-email`) gönderilir. Panelin kendisi her RPC'de üyelik ve rolü
 * sunucuda doğrular; bu ekran yalnızca oturum açar.
 */
export default function AgencyLoginScreen() {
  return (
    <FeatureGuard feature="agency.login" fallback="/agency">
      <AgencyLoginScreenInner />
    </FeatureGuard>
  );
}

function AgencyLoginScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<TranslationKey | null>(null);
  const [passwordError, setPasswordError] = useState<TranslationKey | null>(null);
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState(false);

  async function handleSubmit() {
    setFormError(null);
    const cleanEmail = email.trim().toLowerCase();
    const nextEmailError = !cleanEmail
      ? ('validation.required' as const)
      : !isValidEmail(cleanEmail)
        ? ('validation.email' as const)
        : null;
    const nextPasswordError = !password ? ('validation.required' as const) : null;
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    try {
      await signInWithEmail(cleanEmail, password);
      const { data } = await supabase.auth.getSession();
      // Ajans hesabı panele, ajans e-postasıyla açılan bağlı bireysel hesap
      // temiz kişisel kabuğa gider.
      router.replace(accountModeOf(data.session?.user ?? null) === 'agency' ? '/agency' : '/');
    } catch (error) {
      const authError = error instanceof AuthError ? error : null;
      if (authError?.messageKey === 'errors.emailNotConfirmed') {
        router.push({ pathname: '/verify-email', params: { email: cleanEmail } });
        return;
      }
      setFormError(authError?.messageKey ?? 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchAccount() {
    if (switching) return;
    setSwitching(true);
    try {
      await signOutLocal();
    } catch {
      // Yerel çıkış başarısız olsa da formu göster; oturum açma yeni hesabı zorlar.
    } finally {
      setSwitching(false);
      setPassword('');
      setFormError(null);
    }
  }

  return (
    <AuthHeroLobby
      showBack
      onBack={() => router.replace('/login')}
      showLegalNote={false}
      image={AGENCY_HERO}
      showMembers={false}
      showFaces={false}
      badgeLabel={t('agency.login.heroBadge')}
      badgeIcon="shield-checkmark"
      headline={t('agency.login.heroHeadline')}
      features={[
        { icon: 'pulse-outline', label: t('agency.login.heroFeatureLive') },
        { icon: 'cash-outline', label: t('agency.login.heroFeaturePayout') },
        { icon: 'lock-closed-outline', label: t('agency.login.heroFeatureSecure') },
      ]}
    >
      {!authLoading && user ? (
        <>
          <AuthGlassNotice
            tone="success"
            message={t('agency.login.signedInBody', { email: accountDisplayEmail(user) ?? '' })}
          />
          <AuthSubmitButton
            label={t(
              accountModeOf(user) === 'agency'
                ? 'agency.login.openPanel'
                : 'agency.personal.switch'
            )}
            icon="shield-checkmark"
            onPress={() =>
              router.replace(accountModeOf(user) === 'agency' ? '/agency' : '/')
            }
          />
          <AuthGlassLink
            label={t('agency.login.switchAccount')}
            onPress={() => void handleSwitchAccount()}
            disabled={switching}
          />
          <AuthGlassLink
            label={t('agency.login.backToLogin')}
            onPress={() => router.replace('/login')}
          />
        </>
      ) : (
        <>
          {formError ? <AuthGlassNotice tone="error" message={t(formError)} /> : null}

          <GlassField
            icon="mail-outline"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (emailError) setEmailError(null);
            }}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder={t('agency.login.emailPlaceholder')}
            error={emailError ? t(emailError) : undefined}
            returnKeyType="next"
          />
          <GlassField
            icon="lock-closed-outline"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (passwordError) setPasswordError(null);
            }}
            secureToggle
            autoComplete="password"
            textContentType="password"
            placeholder={t('agency.login.password')}
            error={passwordError ? t(passwordError) : undefined}
            returnKeyType="go"
            onSubmitEditing={() => void handleSubmit()}
            blurOnSubmit={false}
          />

          <View style={{ alignItems: 'flex-end', marginTop: -8 }}>
            <AuthGlassLink
              label={t('auth.login.forgot')}
              align="flex-end"
              onPress={() => router.push('/forgot-password')}
            />
          </View>

          <AuthSubmitButton
            label={t('agency.login.submit')}
            icon="shield-checkmark"
            loading={submitting}
            onPress={() => void handleSubmit()}
          />

          <AppText variant="caption" color="rgba(255,255,255,0.62)" style={{ textAlign: 'center' }}>
            {t('agency.login.hint')}
          </AppText>

          <AuthGlassLink
            label={t('agency.login.applyPrompt')}
            onPress={() => router.push('/agency')}
          />
          <AuthGlassLink
            label={t('agency.login.backToLogin')}
            onPress={() => router.replace('/login')}
          />
        </>
      )}
    </AuthHeroLobby>
  );
}
