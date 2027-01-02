import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { signInWithEmail } from '@/features/auth/api';
import { AuthGlassLink, AuthGlassNotice, AuthSubmitButton, GlassField } from '@/features/auth/components/AuthGlass';
import { AuthHeroLobby } from '@/features/auth/components/AuthHeroLobby';
import { AuthWhatsAppSupport } from '@/features/auth/components/AuthWhatsAppSupport';
import { SavedAccountsLobby } from '@/features/auth/components/SavedAccountsLobby';
import { SocialAuthButtons } from '@/features/auth/components/SocialAuthButtons';
import { AuthError } from '@/features/auth/errors';
import {
  loadSavedAccounts,
  removeSavedAccount,
  restoreSavedAccount,
  type SavedAccount,
} from '@/features/auth/savedAccounts';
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
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [savedError, setSavedError] = useState<TranslationKey | null>(null);
  const [restoringUserId, setRestoringUserId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSavedAccounts().then((accounts) => {
        if (active) setSavedAccounts(accounts);
      });
      return () => {
        active = false;
      };
    }, [])
  );

  useEffect(() => {
    if (!loading && session?.user?.email_confirmed_at) {
      router.replace('/');
    }
  }, [loading, session, router]);

  async function handleUseSaved(account: SavedAccount) {
    if (restoringUserId) return;
    setSavedError(null);
    setRestoringUserId(account.userId);
    try {
      const restored = await restoreSavedAccount(account);
      if (!restored) {
        setEmail(account.email ?? '');
        setSavedError('auth.saved.expired');
        setSavedAccounts(await loadSavedAccounts());
      }
    } catch {
      setEmail(account.email ?? '');
      setSavedError('auth.saved.expired');
    } finally {
      setRestoringUserId(null);
    }
  }

  function handleRemoveSaved(account: SavedAccount) {
    Alert.alert(t('auth.saved.removeTitle'), t('auth.saved.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.saved.removeAction'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await removeSavedAccount(account.userId);
            setSavedAccounts(await loadSavedAccounts());
          })();
        },
      },
    ]);
  }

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
      router.replace('/');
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
    <AuthHeroLobby showMembers={false}>
      {savedAccounts.length > 0 ? (
        <>
          <SavedAccountsLobby
            accounts={savedAccounts}
            restoringUserId={restoringUserId}
            onUse={(account) => void handleUseSaved(account)}
            onRemove={handleRemoveSaved}
          />
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.12)' }} />
        </>
      ) : null}

      {savedError ? <AuthGlassNotice tone="error" message={t(savedError)} /> : null}
      {formError ? <AuthGlassNotice tone="error" message={t(formError)} /> : null}

      <GlassField
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t('auth.login.emailPlaceholder')}
        error={emailError ? t(emailError) : undefined}
        returnKeyType="next"
      />
      <GlassField
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        secureToggle
        autoComplete="password"
        textContentType="password"
        placeholder={t('auth.login.password')}
        error={passwordError ? t(passwordError) : undefined}
        returnKeyType="go"
        onSubmitEditing={() => void handleSubmit()}
        blurOnSubmit={false}
      />

      <View style={{ alignItems: 'flex-end', marginTop: -spacing.xs }}>
        <AuthGlassLink
          label={t('auth.login.forgot')}
          align="flex-end"
          onPress={() => router.push('/forgot-password')}
        />
      </View>

      <AuthSubmitButton
        label={t('auth.login.submit')}
        loading={submitting}
        onPress={() => void handleSubmit()}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={styles.dividerLine} />
        <AppText variant="caption" color="rgba(255,255,255,0.6)">
          {t('auth.social.divider')}
        </AppText>
        <View style={styles.dividerLine} />
      </View>

      <SocialAuthButtons variant="hero" disabled={submitting} onError={setSocialError} />
      {socialError ? <AuthGlassNotice tone="error" message={t(socialError)} /> : null}

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 5,
          marginTop: 0,
        }}
      >
        <AppText variant="caption" color="rgba(255,255,255,0.62)">
          {t('auth.login.noAccount')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.replace('/register')}>
          <AppText variant="caption" color="#67E8F9" style={{ fontWeight: '700' }}>
            {t('auth.login.register')}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.supportDivider} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('auth.login.agencyLogin')}
        hitSlop={8}
        onPress={() => router.push('/agency/login')}
        style={({ pressed }) => [styles.agencyLink, pressed ? { opacity: 0.7 } : null]}
      >
        <Ionicons name="shield-checkmark-outline" size={16} color="rgba(255,255,255,0.82)" />
        <AppText variant="caption" color="rgba(255,255,255,0.82)" style={{ fontWeight: '700' }}>
          {t('auth.login.agencyLogin')}
        </AppText>
      </Pressable>

      <AuthWhatsAppSupport />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('auth.login.support')}
        hitSlop={8}
        onPress={() => router.push('/help')}
        style={({ pressed }) => [styles.supportButton, pressed ? { opacity: 0.7 } : null]}
      >
        <Ionicons name="help-buoy-outline" size={17} color="rgba(255,255,255,0.72)" />
        <AppText variant="caption" color="rgba(255,255,255,0.72)" style={{ fontWeight: '600' }}>
          {t('auth.login.support')}
        </AppText>
      </Pressable>
    </AuthHeroLobby>
  );
}

const styles = StyleSheet.create({
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  supportDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.09)',
    marginTop: 0,
  },
  agencyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  supportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
});
