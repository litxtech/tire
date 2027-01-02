import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/constants/theme';
import { isUsernameAvailable, signUpWithEmail } from '@/features/auth/api';
import { BirthDateField } from '@/features/auth/components/BirthDateField';
import {
  AuthGlassCheckbox,
  AuthGlassDivider,
  AuthGlassNotice,
  AuthSectionLabel,
  AuthSubmitButton,
  GlassField,
  GlassSurface,
} from '@/features/auth/components/AuthGlass';
import { AuthHeroLobby } from '@/features/auth/components/AuthHeroLobby';
import { AuthWhatsAppSupport } from '@/features/auth/components/AuthWhatsAppSupport';
import { LegalLinks } from '@/features/auth/components/LegalLinks';
import { SocialAuthButtons } from '@/features/auth/components/SocialAuthButtons';
import { AuthError, toAuthError } from '@/features/auth/errors';
import {
  isAtLeast18,
  isStrongPassword,
  isValidEmail,
  isValidUsername,
  normalizeUsername,
} from '@/features/auth/validation';
import { useBirthDateFields } from '@/features/auth/useBirthDateFields';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, detectDeviceCountry, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  savePreferredCountryCode,
  usePreferredCountryCode,
} from '@/features/localization/countryPreference';
import { fetchReferralPublicConfig } from '@/features/referrals/api';
import { savePendingInvite, applyPendingInvite } from '@/features/referrals/pendingInvite';
import { readAcquisition, savePendingAgencyCode } from '@/features/attribution/capture';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
import { reportSignupDevice } from '@/features/deviceIntegrity/signupDevice';
import { markPendingNewAccountCharacter } from '@/features/avatarBuilder/autoCharacter';
import type { Gender } from '@/features/profile/types';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type Field =
  | 'email'
  | 'password'
  | 'confirm'
  | 'username'
  | 'birthDate'
  | 'country'
  | 'inviteCode'
  | 'agencyCode'
  | 'legal'
  | 'age';
type Availability = 'idle' | 'checking' | 'available' | 'taken';

const REGISTER_HERO = require('../../../assets/images/auth-register-hero.jpg');
const PERSONAL_INVITE_RE = /^[A-Z0-9]{6,12}$/;
const AGENCY_CODE_RE = /^[A-Z0-9]{6,16}$/;

export default function RegisterScreen() {
  const { t, language } = useI18n();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [username, setUsername] = useState('');
  const birth = useBirthDateFields();
  const [countryCode, setCountryCode] = useState<string | null>(() => detectDeviceCountry()?.code ?? null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [agencyCode, setAgencyCode] = useState('');
  const countryTouchedRef = useRef(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [acceptAge, setAcceptAge] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [availabilityResult, setAvailabilityResult] = useState<{
    username: string;
    state: Exclude<Availability, 'idle' | 'checking'> | 'error';
  } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, TranslationKey>>>({});
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [socialError, setSocialError] = useState<TranslationKey | null>(null);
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

  // Ajans bağlantısıyla gelindiyse kod alanı önceden doldurulur; bağlama
  // oturum açıldıktan sonra sunucuda yapılır (features/agency/bindReferral).
  useEffect(() => {
    let active = true;
    void readAcquisition().then((snapshot) => {
      if (active && snapshot.agency_code) setAgencyCode(snapshot.agency_code);
    });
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

    if (!birthISO) next.birthDate = 'validation.required';
    else if (!isAtLeast18(birthISO)) next.birthDate = 'validation.underage';

    if (!countryCode) next.country = 'validation.country';

    // Davet alanına ajans kodu da yazılabiliyor: 6-12 karakter kişisel davet,
    // 6-16 karakter ajans kodu olabilir; 13-16 karakterli kod ajans alanına taşınır.
    const invite = inviteCode.trim().toUpperCase();
    const agency = agencyCode.trim().toUpperCase();
    if (invite) {
      if (PERSONAL_INVITE_RE.test(invite)) {
        // Kişisel davet veya 6-12 karakterli ajans kodu olabilir.
      } else if (AGENCY_CODE_RE.test(invite)) {
        if (agency && agency !== invite) next.inviteCode = 'referral.error.invalidCode';
      } else {
        next.inviteCode = 'referral.error.invalidCode';
      }
    }
    if (agency && !AGENCY_CODE_RE.test(agency)) next.agencyCode = 'auth.register.agencyCodeError';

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

      let invite = inviteCode.trim().toUpperCase();
      let agency = agencyCode.trim().toUpperCase();
      // 13-16 karakterli kod kişisel davet olamaz; ajans alanına taşınır.
      if (invite.length > 12 && AGENCY_CODE_RE.test(invite) && (!agency || agency === invite)) {
        agency = invite;
        invite = '';
        setInviteCode('');
        setAgencyCode(agency);
      }
      if (invite) {
        try {
          const config = await fetchReferralPublicConfig(invite);
          // Kampanya etkin olduğu hâlde kişisel davet bulunamadıysa bu bir ajans
          // kodu olabilir: ajans alanı boşsa oraya taşı, kaydı engelleme.
          if (config.campaign && !config.valid) {
            if (!agency && AGENCY_CODE_RE.test(invite)) {
              agency = invite;
              invite = '';
              setInviteCode('');
              setAgencyCode(agency);
            } else {
              setErrors((prev) => ({ ...prev, inviteCode: 'referral.error.invalidCode' }));
              return;
            }
          }
        } catch {
          // Doğrulama isteği başarısızsa kayıt engellenmez; kod kayıt sonrası tekrar denenir.
        }
      }

      // Ajans kodu imzadan Önce snapshot'a yazılır: signUp metadata'sı
      // user_acquisition'a, oturum açınca agency_apply_code ile komisyon atfına gider.
      if (agency) {
        await savePendingAgencyCode(agency, 'code');
      }

      const result = await signUpWithEmail({
        email,
        password,
        username: normalized,
        birthDate: birthISO as string,
        countryCode: countryCode as string,
        gender,
        language,
      });

      // Yeni hesabın karakteri ilk açılışta atlet/şort temel görünümüyle
      // oluşturulsun diye işaretlenir (e-posta doğrulaması beklemede olsa da).
      await markPendingNewAccountCharacter(result.userId);

      // Kayıt cihazı imzası: hesap yeni oluştu. Oturum hemen açıldıysa satır
      // bu anda yazılır; doğrulama gerekiyorsa AttributionGate aynı imzayı
      // doğrulama sonrası taşır (kalıcı hash değişmez).
      void reportSignupDevice();

      // Kod, hesap oluştuktan sonra saklanır; AttributionGate oturum açılınca
      // sunucuya uygular. E-posta doğrulaması beklemede olsa da kayıt korunur.
      if (invite) {
        await savePendingInvite({ code: invite, token: null }, 'manual');
        // Oturum hemen açıldıysa AttributionGate'in yarışına girmeden uygula.
        if (!result.needsEmailVerification) {
          await applyPendingInvite({ force: true });
        }
      }

      // Ajans kodu: komisyon atfı sunucuda oturumla yapılır (agency_apply_code).
      let agencyBindFailed = false;
      if (agency) {
        await savePendingAgencyCode(agency, 'code');
        if (!result.needsEmailVerification) {
          const bind = await bindPendingAgencyCode({ force: true });
          agencyBindFailed = bind.outcome === 'invalid';
        }
      }

      if (result.needsEmailVerification) {
        router.replace({
          pathname: '/verify-email',
          params: { email: email.trim().toLowerCase() },
        });
      } else if (agencyBindFailed && agency) {
        // Kodun neden uygulanamadığını (ülke uyuşmazlığı, kendi kodu, süresi
        // dolmuş kod…) Ajans Merkezi'ndeki kod alanında açıkça göster.
        router.replace({ pathname: '/agency', params: { ag: agency } });
      } else {
        router.replace('/');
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

  // Sosyal girişle kayıt (Apple/Google/X/Twitch) e-posta formunu atladığı için
  // girilen ajans kodu burada bekleyen koda yazılır; oturum açılınca
  // AttributionGate `agency_apply_code` ile bağlar.
  async function saveAgencyForSocial(): Promise<boolean> {
    const rawInvite = inviteCode.trim().toUpperCase();
    let agency = agencyCode.trim().toUpperCase();
    if (rawInvite.length > 12 && AGENCY_CODE_RE.test(rawInvite)) {
      if (!agency) {
        agency = rawInvite;
      } else if (agency !== rawInvite) {
        setErrors((prev) => ({ ...prev, inviteCode: 'referral.error.invalidCode' }));
        return false;
      }
    } else if (rawInvite) {
      if (!PERSONAL_INVITE_RE.test(rawInvite) && !AGENCY_CODE_RE.test(rawInvite)) {
        setErrors((prev) => ({ ...prev, inviteCode: 'referral.error.invalidCode' }));
        return false;
      }
      // 6-12 karakterli ajans kodları da olabilir; AttributionGate kişisel
      // davet başarısız olursa kodu ajans atfına yönlendirir.
      await savePendingInvite({ code: rawInvite, token: null }, 'manual');
    }
    if (agency) {
      if (!AGENCY_CODE_RE.test(agency)) {
        setErrors((prev) => ({ ...prev, agencyCode: 'auth.register.agencyCodeError' }));
        return false;
      }
      await savePendingAgencyCode(agency, 'code');
    }
    return true;
  }

  const usernameHint =
    availability === 'checking'
      ? t('validation.usernameChecking')
      : availability === 'available'
        ? t('validation.usernameAvailable')
        : availability === 'taken'
          ? t('validation.usernameTaken')
          : null;

  const usernameHintColor =
    availability === 'taken'
      ? '#FCA5A5'
      : availability === 'available'
        ? '#4ADE80'
        : 'rgba(255,255,255,0.55)';

  return (
    <AuthHeroLobby
      showBack
      onBack={() => router.replace('/login')}
      showLegalNote={false}
      image={REGISTER_HERO}
      showMembers={false}
      showFaces={false}
      badgeLabel={t('auth.register.heroBadge')}
      badgeIcon="lock-closed"
      headline={t('auth.register.heroHeadline')}
      features={[
        { icon: 'flash', label: t('auth.register.heroFeatureFast') },
        { icon: 'person-circle', label: t('auth.register.heroFeatureProfile') },
        { icon: 'mail-unread', label: t('auth.register.heroFeatureVerify') },
      ]}
    >
      {formError ? <AuthGlassNotice tone="error" message={t(formError)} /> : null}

      <SocialAuthButtons
        variant="hero"
        disabled={submitting}
        onError={setSocialError}
        onBeforeContinue={saveAgencyForSocial}
      />
      {socialError ? <AuthGlassNotice tone="error" message={t(socialError)} /> : null}

      <AuthGlassDivider label={t('auth.social.emailDivider')} />

      <AuthSectionLabel label={t('auth.register.sectionAccount')} />

      <GlassField
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder={t('auth.register.email')}
        error={errors.email ? t(errors.email) : undefined}
      />
      <GlassField
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        secureToggle
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder={t('auth.register.password')}
        error={errors.password ? t(errors.password) : undefined}
      />
      <GlassField
        icon="shield-checkmark-outline"
        value={confirm}
        onChangeText={setConfirm}
        secureToggle
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder={t('auth.register.passwordConfirm')}
        error={errors.confirm ? t(errors.confirm) : undefined}
      />

      <AuthSectionLabel label={t('auth.register.sectionProfile')} />

      <View style={{ gap: 4 }}>
        <GlassField
          icon="at-outline"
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
          <AppText variant="caption" color={usernameHintColor} style={{ marginLeft: 4 }}>
            {usernameHint}
          </AppText>
        ) : !errors.username ? (
          <AppText variant="caption" color="rgba(255,255,255,0.55)" style={{ marginLeft: 4 }}>
            {t('auth.register.usernameHint')}
          </AppText>
        ) : null}
      </View>

      <BirthDateField
        valueISO={birthISO}
        onChange={(iso) => birth.setISO(iso)}
        error={errors.birthDate ? t(errors.birthDate) : undefined}
      />

      <View style={{ gap: 6 }}>
        <AppText variant="caption" color="rgba(255,255,255,0.62)">
          {t('auth.register.country')}
        </AppText>
        <GlassSurface
          onPress={() => setPickerOpen(true)}
          accessibilityLabel={t('auth.register.country')}
          error={Boolean(errors.country)}
        >
          {country ? (
            <>
              <AppText style={{ fontSize: 20 }}>{flagEmoji(country.code)}</AppText>
              <AppText variant="body" color="#FFFFFF" style={{ flex: 1 }}>
                {countryName(country, language)}
              </AppText>
            </>
          ) : (
            <AppText variant="body" color="rgba(255,255,255,0.4)" style={{ flex: 1 }}>
              {t('country.notSelected')}
            </AppText>
          )}
          <Ionicons name="chevron-down" size={18} color="rgba(255,255,255,0.55)" />
        </GlassSurface>
        {errors.country ? (
          <AppText variant="caption" color="#FCA5A5" style={{ marginLeft: 4 }}>
            {t(errors.country)}
          </AppText>
        ) : null}
      </View>

      <GenderSelector value={gender} onChange={setGender} variant="glass" />

      <View style={{ gap: 4 }}>
        <AppText variant="caption" color="rgba(255,255,255,0.62)">
          {t('auth.register.inviteCode')}
        </AppText>
        <GlassField
          icon="gift-outline"
          value={inviteCode}
          onChangeText={(value) =>
            setInviteCode(
              value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 16)
            )
          }
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={t('auth.register.inviteCodePlaceholder')}
          maxLength={16}
          error={errors.inviteCode ? t(errors.inviteCode) : undefined}
        />
        {!errors.inviteCode ? (
          <AppText variant="caption" color="rgba(255,255,255,0.55)" style={{ marginLeft: 4 }}>
            {t('auth.register.inviteCodeHint')}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: 4 }}>
        <AppText variant="caption" color="rgba(255,255,255,0.62)">
          {t('auth.register.agencyCode')}
        </AppText>
        <GlassField
          icon="briefcase-outline"
          value={agencyCode}
          onChangeText={(value) =>
            setAgencyCode(
              value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 16)
            )
          }
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={t('auth.register.agencyCodePlaceholder')}
          maxLength={16}
          error={errors.agencyCode ? t(errors.agencyCode) : undefined}
        />
        {!errors.agencyCode ? (
          <AppText variant="caption" color="rgba(255,255,255,0.55)" style={{ marginLeft: 4 }}>
            {t('auth.register.agencyCodeHint')}
          </AppText>
        ) : null}
      </View>

      <AuthSectionLabel label={t('auth.register.sectionSafety')} />

      <AuthGlassNotice tone="info" message={t('auth.register.ageNotice')} />

      <View style={{ gap: spacing.sm }}>
        <AuthGlassCheckbox
          checked={acceptAge}
          onToggle={() => setAcceptAge((value) => !value)}
          label={t('auth.register.ageConfirm')}
          error={errors.age ? t(errors.age) : undefined}
        />
        <AuthGlassCheckbox
          checked={acceptLegal}
          onToggle={() => setAcceptLegal((value) => !value)}
          label={t('auth.register.legalText')}
          error={errors.legal ? t(errors.legal) : undefined}
        />
        <View style={{ paddingStart: 30 }}>
          <LegalLinks tone="dark" />
        </View>
      </View>

      <AuthSubmitButton
        label={t('auth.register.submit')}
        loading={submitting}
        onPress={() => void handleSubmit()}
      />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 }}>
        <AppText variant="caption" color="rgba(255,255,255,0.62)">
          {t('auth.register.haveAccount')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.replace('/login')}>
          <AppText variant="caption" color="#67E8F9" style={{ fontWeight: '700' }}>
            {t('auth.register.login')}
          </AppText>
        </Pressable>
      </View>

      <AuthWhatsAppSupport />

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
    </AuthHeroLobby>
  );
}
