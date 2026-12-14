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
import { useAuth } from '@/contexts/AuthContext';
import { isUsernameAvailable } from '@/features/auth/api';
import { AuthLobby } from '@/features/auth/components/AuthLobby';
import { LegalConsent } from '@/features/auth/components/LegalConsent';
import {
  birthDateToISO,
  isAtLeast18,
  isValidUsername,
  normalizeUsername,
} from '@/features/auth/validation';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, detectDeviceCountry, flagEmoji, getCountry } from '@/features/countries/helpers';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import type { Gender } from '@/features/profile/types';
import {
  readPreferredCountryCode,
  savePreferredCountryCode,
} from '@/features/localization/countryPreference';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type Field = 'username' | 'birthDate' | 'country' | 'age' | 'legal';
type Availability = 'idle' | 'checking' | 'available' | 'taken';

function onboardingErrorKey(error: unknown): TranslationKey {
  const message = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  if (message.includes('username_taken') || message.includes('duplicate key') || message.includes('profiles_username')) {
    return 'validation.usernameTaken';
  }
  if (message.includes('underage')) return 'validation.underage';
  if (message.includes('invalid_country')) return 'validation.country';
  if (message.includes('invalid_username')) return 'validation.username';
  if (message.includes('birth_date')) return 'validation.birthDate';
  if (message.includes('not_authenticated')) return 'errors.sessionRequired';
  return 'errors.unknown';
}

export default function CompleteProfileScreen() {
  const { t, language } = useI18n();
  const router = useRouter();
  const { signOut, refreshOnboarding, user } = useAuth();

  const [username, setUsername] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(
    () => detectDeviceCountry()?.code ?? null
  );
  const [gender, setGender] = useState<Gender | null>(null);
  const countryTouchedRef = useRef(false);
  const [acceptAge, setAcceptAge] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [availabilityResult, setAvailabilityResult] = useState<{
    username: string;
    state: Exclude<Availability, 'idle' | 'checking'> | 'error';
  } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, TranslationKey>>>({});
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedUsername = normalizeUsername(username);
  const availability: Availability = !isValidUsername(normalizedUsername)
    ? 'idle'
    : availabilityResult?.username !== normalizedUsername
      ? 'checking'
      : availabilityResult.state === 'error'
        ? 'idle'
        : availabilityResult.state;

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
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isValidUsername(normalizedUsername)) return;
    let active = true;
    const timer = setTimeout(() => {
      isUsernameAvailable(normalizedUsername)
        .then((available) => {
          if (active) {
            setAvailabilityResult({
              username: normalizedUsername,
              state: available ? 'available' : 'taken',
            });
          }
        })
        .catch(() => {
          if (active) {
            setAvailabilityResult({ username: normalizedUsername, state: 'error' });
          }
        });
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [normalizedUsername]);

  function validate(): boolean {
    const next: Partial<Record<Field, TranslationKey>> = {};

    const normalized = normalizeUsername(username);
    if (!normalized) next.username = 'validation.required';
    else if (!isValidUsername(normalized)) next.username = 'validation.username';
    else if (availability === 'taken') next.username = 'validation.usernameTaken';

    if (!day.trim() || !month.trim() || !year.trim()) next.birthDate = 'validation.required';
    else if (!birthISO) next.birthDate = 'validation.birthDate';
    else if (!isAtLeast18(birthISO)) next.birthDate = 'validation.underage';

    if (!countryCode) next.country = 'validation.country';
    if (!acceptAge) next.age = 'validation.ageConfirm';
    if (!acceptLegal) next.legal = 'validation.legalConfirm';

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

      if (gender && user) {
        const { error: genderError } = await supabase
          .from('profiles')
          .update({ gender })
          .eq('id', user.id);
        if (genderError) throw genderError;
      }

      const { error } = await supabase.rpc('complete_onboarding', {
        p_username: normalized,
        p_birth_date: birthISO,
        p_country_code: countryCode,
        p_language: language,
      });
      if (error) throw error;

      await refreshOnboarding();
      router.replace('/');
    } catch (caught) {
      setFormError(onboardingErrorKey(caught));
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
    <AuthLobby
      title={t('auth.completeProfile.title')}
      subtitle={t('auth.completeProfile.subtitle')}
      showLegalNote={false}
    >
      {formError ? <Notice tone="error" message={t(formError)} /> : null}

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
            color={
              availability === 'taken'
                ? colors.danger
                : availability === 'available'
                  ? colors.success
                  : colors.muted
            }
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

      <GenderSelector value={gender} onChange={setGender} />

      <Notice tone="info" message={t('auth.register.ageNotice')} />

      <View style={{ gap: spacing.sm }}>
        <Checkbox
          checked={acceptAge}
          onToggle={() => setAcceptAge((value) => !value)}
          label={t('auth.register.ageConfirm')}
        />
        {errors.age ? (
          <AppText variant="caption" color={colors.danger}>
            {t(errors.age)}
          </AppText>
        ) : null}

        <LegalConsent
          checked={acceptLegal}
          onToggle={() => setAcceptLegal((value) => !value)}
          error={errors.legal ? t(errors.legal) : undefined}
        />
      </View>

      <Button
        label={t('auth.completeProfile.submit')}
        onPress={handleSubmit}
        loading={submitting}
      />

      <View style={{ alignItems: 'center' }}>
        <TextButton
          label={t('auth.verify.logout')}
          onPress={() => {
            void signOut().then(() => router.replace('/login'));
          }}
        />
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
    </AuthLobby>
  );
}
