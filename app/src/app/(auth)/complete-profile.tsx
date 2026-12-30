import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { isUsernameAvailable } from '@/features/auth/api';
import { AuthLobby } from '@/features/auth/components/AuthLobby';
import { BirthDateField } from '@/features/auth/components/BirthDateField';
import { LegalConsent } from '@/features/auth/components/LegalConsent';
import { providerNameParts } from '@/features/auth/providerName';
import {
  isAtLeast18,
  isValidUsername,
  normalizeUsername,
} from '@/features/auth/validation';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { useBirthDateFields } from '@/features/auth/useBirthDateFields';
import { countryName, detectDeviceCountry, flagEmoji, getCountry } from '@/features/countries/helpers';
import { uploadMedia } from '@/features/media/upload';
import { keepCharacterPhoto } from '@/features/avatarBuilder/autoCharacter';
import { updateAvatar } from '@/features/profile/api';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import type { Gender } from '@/features/profile/types';
import {
  savePreferredCountryCode,
  usePreferredCountryCode,
} from '@/features/localization/countryPreference';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type Field = 'name' | 'username' | 'birthDate' | 'country' | 'age' | 'legal';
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
  const { t, language, isRTL } = useI18n();
  const router = useRouter();
  const { signOut, refreshOnboarding, user } = useAuth();

  // Kullanıcı elle yazmadığı sürece (`null`), sağlayıcının gönderdiği ad/soyad
  // gösterilir. Böylece oturum gecikmeli gelse bile ön doldurma efekt gerektirmez.
  const [firstEdit, setFirstEdit] = useState<string | null>(null);
  const [lastEdit, setLastEdit] = useState<string | null>(null);
  const namePrefill = useMemo(() => providerNameParts(user?.user_metadata), [user]);
  const firstName = firstEdit ?? namePrefill.first;
  const lastName = lastEdit ?? namePrefill.last;
  const [username, setUsername] = useState('');
  const birth = useBirthDateFields();
  const [countryCode, setCountryCode] = useState<string | null>(
    () => detectDeviceCountry()?.code ?? null
  );
  const [gender, setGender] = useState<Gender | null>(null);
  const countryTouchedRef = useRef(false);
  const [acceptAge, setAcceptAge] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Avatar isteğe bağlıdır: seçilen fotoğraf anında yüklenir, başarısız olursa
  // kayıt akışını asla durdurmaz (kullanıcı yine de tamamlayabilir).
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<{
    tone: 'error' | 'ok';
    key: TranslationKey;
  } | null>(null);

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

  const birthISO = birth.iso;
  const country = getCountry(countryCode);
  const preferredCountryCode = usePreferredCountryCode();

  // Tercih deposundan (veya konum algılamasından) gelen ülke kullanıcı elle
  // seçim yapana kadar formu otomatik doldurur; manuel seçim korunur.
  useEffect(() => {
    if (preferredCountryCode && !countryTouchedRef.current) {
      setCountryCode(preferredCountryCode);
    }
  }, [preferredCountryCode]);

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

  /** Galeriyi açar, seçilen kareyi 512 px JPEG'e indirger ve hemen kaydeder. */
  async function handlePickAvatar() {
    if (!user || avatarBusy) return;
    setAvatarMessage(null);
    setAvatarBusy(true);
    try {
      const picked = await pickAvatar();
      if (picked.status === 'cancelled') return;
      // Yerel dosya hemen görünür; yükleme bitince sunucu adresine geçilir.
      setAvatarUri(picked.file.uri);
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      // Varsa karakter, fotoğraf yüklenmeden önce korumaya alınır.
      await keepCharacterPhoto(user.id);
      await updateAvatar(user.id, uploaded.url, uploaded.key);
      setAvatarUri(uploaded.url);
      setAvatarMessage({ tone: 'ok', key: 'profile.avatar.uploaded' });
    } catch (err) {
      setAvatarMessage({
        tone: 'error',
        key:
          err instanceof AvatarPickError
            ? err.code === 'permission'
              ? 'profile.avatar.permission'
              : err.code === 'size'
                ? 'errors.fileTooLarge'
                : 'errors.fileType'
            : 'errors.uploadFailed',
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  function validate(): boolean {
    const next: Partial<Record<Field, TranslationKey>> = {};

    if (!firstName.trim()) next.name = 'validation.required';

    const normalized = normalizeUsername(username);
    if (!normalized) next.username = 'validation.required';
    else if (!isValidUsername(normalized)) next.username = 'validation.username';
    else if (availability === 'taken') next.username = 'validation.usernameTaken';

    if (!birthISO) next.birthDate = 'validation.required';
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

      // Ad, soyad ve cinsiyet `profiles` tablosuna doğrudan yazılır; kayıt
      // RPC'sinden önce yapılır ki yazma başarısız olursa akış yeniden denenebilir.
      if (user) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            first_name: firstName.trim() || null,
            last_name: lastName.trim() || null,
            ...(gender ? { gender } : null),
          })
          .eq('id', user.id);
        if (profileError) throw profileError;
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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('profile.avatar.ctaButton')}
        onPress={handlePickAvatar}
        disabled={avatarBusy}
        style={({ pressed }) => [
          {
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: avatarMessage?.tone === 'error' ? colors.danger : colors.border,
            // Kart zaten `colors.surface` panelin içinde; alanı girinti gibi
            // göstermek için `Input` ile aynı zemine (`colors.background`) geçiyoruz.
            backgroundColor: colors.background,
            padding: spacing.md,
          },
          pressed ? { opacity: 0.85 } : null,
        ]}
      >
        <View>
          <Avatar uri={avatarUri} name={firstName || username} size={64} />
          {avatarBusy ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.45)',
              }}
            >
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : null}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: -3,
              bottom: -3,
              width: 24,
              height: 24,
              borderRadius: radius.full,
              borderWidth: 2,
              borderColor: colors.background,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="camera" size={13} color="#FFFFFF" />
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
            {`${avatarUri ? t('profile.avatar.change') : t('profile.avatar.ctaButton')} · ${t('common.optional')}`}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {avatarBusy ? t('earnings.kyc.uploading') : t('profile.avatar.privacyHint')}
          </AppText>
          {avatarMessage ? (
            <AppText
              variant="caption"
              color={avatarMessage.tone === 'error' ? colors.danger : colors.success}
            >
              {t(avatarMessage.key)}
            </AppText>
          ) : null}
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Input
            label={t('profile.edit.firstName')}
            value={firstName}
            onChangeText={setFirstEdit}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={50}
            error={errors.name ? t(errors.name) : undefined}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Input
            label={`${t('profile.edit.lastName')} · ${t('common.optional')}`}
            value={lastName}
            onChangeText={setLastEdit}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            maxLength={50}
          />
        </View>
      </View>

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

      <BirthDateField
        variant="plain"
        valueISO={birthISO}
        onChange={(iso) => birth.setISO(iso)}
        error={errors.birthDate ? t(errors.birthDate) : undefined}
      />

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
