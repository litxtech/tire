import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { isUsernameAvailable, signUpWithEmail } from '@/features/auth/api';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { SocialAuthButtons } from '@/features/auth/components/SocialAuthButtons';
import { AuthError, toAuthError } from '@/features/auth/errors';
import {
  birthDateToISO,
  isAtLeast18,
  isStrongPassword,
  isValidEmail,
  isValidUsername,
  normalizeUsername,
} from '@/features/auth/validation';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, detectDeviceCountry, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  readPreferredCountryCode,
  savePreferredCountryCode,
} from '@/features/localization/countryPreference';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type Field = 'email' | 'password' | 'confirm' | 'username' | 'birthDate' | 'country' | 'terms' | 'age';
type Availability = 'idle' | 'checking' | 'available' | 'taken';

export default function RegisterScreen() {
  const { t, language } = useI18n();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [username, setUsername] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(() => detectDeviceCountry()?.code ?? null);
  const countryTouchedRef = useRef(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptAge, setAcceptAge] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [availability, setAvailability] = useState<Availability>('idle');
  const [errors, setErrors] = useState<Partial<Record<Field, TranslationKey>>>({});
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [socialError, setSocialError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const birthISO = useMemo(() => birthDateToISO(day, month, year), [day, month, year]);
  const country = getCountry(countryCode);

  useEffect(() => {
    let active = true;
    readPreferredCountryCode()
      .then((preferred) => {
        if (active && preferred && !countryTouchedRef.current) {
          setCountryCode(preferred);
        }
      })
      .catch(() => {
        // Cihaz bölgesi varsayılanı korunur.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!isValidUsername(normalized)) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    let active = true;
    const timer = setTimeout(() => {
      isUsernameAvailable(normalized)
        .then((available) => {
          if (active) setAvailability(available ? 'available' : 'taken');
        })
        .catch(() => {
          if (active) setAvailability('idle');
        });
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username]);

  function validate(): boolean {
    const next: Partial<Record<Field, TranslationKey>> = {};
    if (!email.trim()) next.email = 'validation.required';
    else if (!isValidEmail(email)) next.email = 'validation.email';

    if (!password) next.password = 'validation.required';
    else if (!isStrongPassword(password)) next.password = 'validation.password';

    if (!confirm) next.confirm = 'validation.required';
    else if (confirm !== password) next.confirm = 'validation.passwordMismatch';

    const normalized = normalizeUsername(username);
    if (!normalized) next.username = 'validation.required';
    else if (!isValidUsername(normalized)) next.username = 'validation.username';
    else if (availability === 'taken') next.username = 'validation.usernameTaken';

    if (!day.trim() || !month.trim() || !year.trim()) next.birthDate = 'validation.required';
    else if (!birthISO) next.birthDate = 'validation.birthDate';
    else if (!isAtLeast18(birthISO)) next.birthDate = 'validation.underage';

    if (!countryCode) next.country = 'validation.country';
    if (!acceptAge) next.age = 'validation.ageConfirm';
    if (!acceptTerms) next.terms = 'validation.termsConfirm';

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit() {
    setFormError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const normalized = normalizeUsername(username);
      const available = await isUsernameAvailable(normalized);
      if (!available) {
        setErrors((prev) => ({ ...prev, username: 'validation.usernameTaken' }));
        return;
      }

      const result = await signUpWithEmail({
        email,
        password,
        username: normalized,
        birthDate: birthISO as string,
        countryCode: countryCode as string,
        language,
      });

      if (result.needsEmailVerification) {
        router.replace({
          pathname: '/verify-email',
          params: { email: email.trim().toLowerCase() },
        });
      } else {
        router.replace('/(tabs)/profile');
      }
    } catch (error) {
      const authError = error instanceof AuthError ? error : toAuthError(error);
      if (authError.messageKey === 'errors.usernameTaken') {
        setErrors((prev) => ({ ...prev, username: 'validation.usernameTaken' }));
      } else if (authError.messageKey === 'errors.underage') {
        setErrors((prev) => ({ ...prev, birthDate: 'validation.underage' }));
      } else {
        setFormError(authError.messageKey);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const usernameHint =
    availability === 'checking'
      ? t('validation.usernameChecking')
      : availability === 'available'
        ? t('validation.usernameAvailable')
        : availability === 'taken'
          ? t('validation.usernameTaken')
          : null;

  return (
    <AuthScaffold title={t('auth.register.title')} subtitle={t('auth.register.subtitle')}>
      {formError ? <Notice tone="error" message={t(formError)} /> : null}

      <SocialAuthButtons disabled={submitting} onError={setSocialError} />
      {socialError ? <Notice tone="error" message={t(socialError)} /> : null}

      <Input
        label={t('auth.register.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t('auth.emailPlaceholder')}
        error={errors.email ? t(errors.email) : undefined}
      />
      <Input
        label={t('auth.register.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="••••••••"
        error={errors.password ? t(errors.password) : undefined}
      />
      <Input
        label={t('auth.register.passwordConfirm')}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="••••••••"
        error={errors.confirm ? t(errors.confirm) : undefined}
      />
      <View>
        <Input
          label={t('auth.register.username')}
          value={username}
          onChangeText={(value) => setUsername(normalizeUsername(value))}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username-new"
          textContentType="username"
          placeholder={t('auth.register.usernamePlaceholder')}
          maxLength={20}
          error={errors.username ? t(errors.username) : undefined}
        />
        {!errors.username && usernameHint ? (
          <AppText
            variant="caption"
            color={availability === 'taken' ? colors.danger : availability === 'available' ? colors.success : colors.muted}
            style={{ marginTop: spacing.xs }}
          >
            {usernameHint}
          </AppText>
        ) : !errors.username ? (
          <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.xs }}>
            {t('auth.register.usernameHint')}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('auth.register.birthDate')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Input
            value={day}
            onChangeText={setDay}
            placeholder={t('auth.register.day')}
            keyboardType="number-pad"
            maxLength={2}
            style={{ flex: 1 }}
          />
          <Input
            value={month}
            onChangeText={setMonth}
            placeholder={t('auth.register.month')}
            keyboardType="number-pad"
            maxLength={2}
            style={{ flex: 1 }}
          />
          <Input
            value={year}
            onChangeText={setYear}
            placeholder={t('auth.register.year')}
            keyboardType="number-pad"
            maxLength={4}
            style={{ flex: 1.4 }}
          />
        </View>
        {errors.birthDate ? (
          <AppText variant="caption" color={colors.danger}>
            {t(errors.birthDate)}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('auth.register.country')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerOpen(true)}
          style={{
            height: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: errors.country ? colors.danger : colors.border,
            paddingHorizontal: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
          }}
        >
          {country ? (
            <>
              <AppText style={{ fontSize: 20 }}>{flagEmoji(country.code)}</AppText>
              <AppText variant="body" style={{ flex: 1 }}>
                {countryName(country, language)}
              </AppText>
            </>
          ) : (
            <AppText variant="body" color={colors.muted} style={{ flex: 1 }}>
              {t('country.notSelected')}
            </AppText>
          )}
          <Ionicons name="chevron-down" size={18} color={colors.muted} />
        </Pressable>
        {errors.country ? (
          <AppText variant="caption" color={colors.danger}>
            {t(errors.country)}
          </AppText>
        ) : null}
      </View>

      <Notice tone="info" message={t('auth.register.ageNotice')} />

      <View style={{ gap: spacing.sm }}>
        <Checkbox checked={acceptAge} onToggle={() => setAcceptAge((value) => !value)} label={t('auth.register.ageConfirm')} />
        {errors.age ? (
          <AppText variant="caption" color={colors.danger}>
            {t(errors.age)}
          </AppText>
        ) : null}

        <Checkbox
          checked={acceptTerms}
          onToggle={() => setAcceptTerms((value) => !value)}
          label={
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('auth.register.termsText')}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <TextButton label={t('auth.register.termsLink')} onPress={() => router.push('/legal/terms')} />
                <TextButton label={t('auth.register.privacyLink')} onPress={() => router.push('/legal/privacy')} />
              </View>
            </View>
          }
        />
        {errors.terms ? (
          <AppText variant="caption" color={colors.danger}>
            {t(errors.terms)}
          </AppText>
        ) : null}
      </View>

      <Button label={t('auth.register.submit')} onPress={handleSubmit} loading={submitting} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('auth.register.haveAccount')}
        </AppText>
        <TextButton label={t('auth.register.login')} onPress={() => router.replace('/login')} />
      </View>

      <CountryPicker
        visible={pickerOpen}
        selectedCode={countryCode}
        onSelect={(selected) => {
          countryTouchedRef.current = true;
          setCountryCode(selected.code);
          setPickerOpen(false);
          void savePreferredCountryCode(selected.code);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </AuthScaffold>
  );
}
