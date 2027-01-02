import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { isUsernameAvailable, signInWithEmail, updatePassword } from '@/features/auth/api';
import { resolvePasswordAccess } from '@/features/auth/passwordAccess';
import { AuthError } from '@/features/auth/errors';
import { isStrongPassword, isValidUsername, normalizeUsername, isAtLeast18 } from '@/features/auth/validation';
import { BirthDateField } from '@/features/auth/components/BirthDateField';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import { CharacterLiveStage } from '@/features/avatarBuilder/components/CharacterLiveStage';
import { CHARACTER_LIVE_BACKDROP } from '@/features/avatarBuilder/catalog';
import { saveAvatarCharacter } from '@/features/avatarBuilder/api';
import { ensureMyCharacterProfile, keepCharacterPhoto } from '@/features/avatarBuilder/autoCharacter';
import { restoreCharacterPortrait } from '@/features/avatarBuilder/save';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';
import { useScrollPresence } from '@/features/avatarBuilder/useScrollPresence';
import { profileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { savePreferredCountryCode } from '@/features/localization/countryPreference';
import { uploadMedia } from '@/features/media/upload';
import { PriceStepper } from '@/features/discover/components/PriceStepper';
import {
  DEFAULT_PRICE_PER_MINUTE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import {
  AVATAR_REWARD_FEATURE,
  FIRST_AVATAR_REWARD_COINS,
  claimFirstAvatarBonus,
  refreshWalletAfterReward,
} from '@/features/profile/avatarReward';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import { publishMyCharacter } from '@/features/profile/avatarStore';
import { fetchKycVerification } from '@/features/earnings/api';
import type { KycStatus } from '@/features/earnings/types';
import {
  deleteAvatarObject,
  fetchMyProfile,
  setCoverCompanionHidden,
  updateAvatar,
  updateMyBirthDate,
  updateMyProfile,
  updatePrivacy,
} from '@/features/profile/api';
import { patchMyProfileCache } from '@/features/profile/myProfileCache';
import { patchPublicProfileCache } from '@/features/profile/publicProfileCache';
import { clearAgencyProfileCache } from '@/features/agencies/api';
import type { AccountStatus, AgeVerificationStatus, Gender, MyProfile } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { clearDiscoverCache } from '@/features/discover/cache';
import { markDiscoverDirty } from '@/features/discover/refreshFlag';
import { clearFeedPaneCache } from '@/features/feed/paneCache';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import { ApiError } from '@/services/errors';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];

const STATUS_TONE: Record<AccountStatus, 'success' | 'warning' | 'danger'> = {
  active: 'success',
  restricted: 'warning',
  suspended: 'danger',
};

const VERIFICATION_TONE: Record<AgeVerificationStatus, 'neutral' | 'accent' | 'success' | 'warning' | 'danger'> = {
  declared: 'neutral',
  pending: 'warning',
  verified: 'success',
  failed: 'danger',
  restricted: 'danger',
};

const KYC_TONE: Record<KycStatus, 'neutral' | 'accent' | 'success' | 'warning' | 'danger'> = {
  required: 'neutral',
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
  resubmission_required: 'warning',
};

const KYC_LABEL: Record<KycStatus, TranslationKey> = {
  required: 'earnings.kyc.status.required',
  pending: 'earnings.kyc.status.pending',
  verified: 'earnings.kyc.status.verified',
  rejected: 'earnings.kyc.status.rejected',
  resubmission_required: 'earnings.kyc.status.resubmission',
};

/** Daire avatarın uygulamanın ürettiği karakter portresi olduğunu işaretler. */
function withCharacterPortrait(config: AvatarCharacterConfig): AvatarCharacterConfig {
  const { keepPhoto: _kept, ...rest } = config;
  return { ...rest, characterPortrait: true };
}

function SectionCard({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  const { mode } = useTheme();
  const visual = profileVisuals(mode);

  return (
    <View
      style={{
        marginTop: spacing.md,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        padding: spacing.md + 2,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <LinearGradient
          colors={visual.brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={15} color="#FFFFFF" />
        </LinearGradient>
        <AppText style={{ fontSize: 15, fontWeight: '800', flex: 1 }} numberOfLines={1}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

function ToggleRow({
  title,
  hint,
  value,
  onChange,
  disabled,
}: {
  title: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body">{title}</AppText>
        <AppText variant="caption" color={colors.muted}>
          {hint}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
        thumbColor={colors.background}
        ios_backgroundColor={colors.surfaceStrong}
      />
    </View>
  );
}

function InfoRow({ label, right }: { label: string; right: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {right}
    </View>
  );
}

export default function EditProfileScreen() {
  return (
    <FeatureGuard feature="profile_edit.screen">
      <EditProfileScreenInner />
    </FeatureGuard>
  );
}

function EditProfileScreenInner() {
  const { t, language, locale } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const verificationOn = useFeature('profile_edit.verification');
  const avatarRewardOn = useFeature(AVATAR_REWARD_FEATURE);
  // Küçük önizleme kartı kaydırınca ekrandan çıkınca canlı video duraklatılır.
  const previewPresence = useScrollPresence(360);
  const { user, loading: authLoading } = useAuth();
  const passwordAccess = resolvePasswordAccess(user);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);

  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [bio, setBio] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [birthDate, setBirthDate] = useState('');
  const [birthError, setBirthError] = useState<TranslationKey | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [price, setPrice] = useState(DEFAULT_PRICE_PER_MINUTE);
  const [discoverable, setDiscoverable] = useState(true);
  const [showLastSeen, setShowLastSeen] = useState(true);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: TranslationKey;
    next?: TranslationKey;
    confirm?: TranslationKey;
  }>({});
  const [passwordError, setPasswordError] = useState<TranslationKey | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<TranslationKey | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [fieldError, setFieldError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [rewardNotice, setRewardNotice] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [companionBusy, setCompanionBusy] = useState(false);

  // Kapakta yanında duran karakteri (sevgili/dost/arkadaşın kendi karakteri)
  // gösterir/gizler. İlişki türü ve dostluk değişmez; değer sunucudaki
  // cover_companion_hidden bayrağından okunur ve seçim anında kaydedilir.
  const toggleCoverCompanion = async (visible: boolean) => {
    if (!user || companionBusy) return;
    setCompanionBusy(true);
    setError(null);
    try {
      const hidden = await setCoverCompanionHidden(!visible);
      setProfile((prev) => (prev ? { ...prev, coverCompanionHidden: hidden } : prev));
      patchMyProfileCache(user.id, { coverCompanionHidden: hidden });
      patchPublicProfileCache(user.id, { coverCompanionHidden: hidden });
      markProfileDirty();
      setNotice(hidden ? 'profile.companion.hiddenNotice' : 'profile.companion.shownNotice');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setCompanionBusy(false);
    }
  };

  const load = useCallback(async (userId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchMyProfile(userId);
      setProfile(data);
      setUsername(data.username);
      setFirstName(data.firstName ?? '');
      setLastName(data.lastName ?? '');
      setBio(data.bio ?? '');
      setCountryCode(data.countryCode);
      setGender(data.gender);
      setBirthDate(data.birthDate);
      setBirthError(null);
      setPrice(data.pricePerMinute);
      setDiscoverable(data.discoverable);
      setShowLastSeen(data.showLastSeen);
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      router.replace('/login');
      return;
    }
    const timer = setTimeout(() => void load(userId), 0);
    return () => clearTimeout(timer);
  }, [authLoading, userId, load, router]);

  // Kimlik doğrulama ekranından dönünce rozet durumu tazelenir.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      fetchKycVerification()
        .then((row) => {
          if (active) setKycStatus(row?.status ?? null);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [userId])
  );

  useEffect(() => {
    const normalized = normalizeUsername(username);
    const skipCheck = !profile || normalized === profile.username || !isValidUsername(normalized);
    let active = true;
    const timer = setTimeout(
      () => {
        if (skipCheck) {
          setAvailability('idle');
          return;
        }
        setAvailability('checking');
        isUsernameAvailable(normalized)
          .then((ok) => active && setAvailability(ok ? 'available' : 'taken'))
          .catch(() => active && setAvailability('idle'));
      },
      skipCheck ? 0 : 450
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, profile]);

  async function handleSave() {
    setError(null);
    setNotice(null);
    if (!user || !profile) return;

    const normalized = normalizeUsername(username);
    if (!isValidUsername(normalized)) {
      setFieldError('validation.username');
      return;
    }
    if (!countryCode) {
      setError('validation.country');
      return;
    }
    if (!birthDate || !isAtLeast18(birthDate)) {
      setBirthError(birthDate ? 'validation.underage' : 'validation.birthDate');
      return;
    }
    if (price < MIN_PRICE_PER_MINUTE || price > MAX_PRICE_PER_MINUTE) {
      setError('validation.price');
      return;
    }
    setFieldError(null);
    setBirthError(null);
    setSaving(true);
    try {
      if (normalized !== profile.username) {
        const available = await isUsernameAvailable(normalized);
        if (!available) {
          setFieldError('validation.usernameTaken');
          return;
        }
      }
      const genderChanged = gender !== profile.gender;
      const birthChanged = birthDate !== profile.birthDate;
      const usernameChanged = normalized !== profile.username;
      if (birthChanged) await updateMyBirthDate(birthDate);
      await updateMyProfile(user.id, {
        username: normalized,
        firstName,
        lastName,
        bio,
        countryCode,
        gender,
        pricePerMinute: price,
        discoverable,
      });
      await updatePrivacy(user.id, showLastSeen);
      const nextFirstName = firstName.trim() || null;
      const nextLastName = lastName.trim() || null;
      const nextBio = bio.trim() || null;
      const nextCountryCode = countryCode.toUpperCase();
      setProfile({
        ...profile,
        username: normalized,
        firstName: nextFirstName,
        lastName: nextLastName,
        bio: nextBio,
        countryCode: nextCountryCode,
        gender,
        birthDate,
        pricePerMinute: price,
        discoverable,
        showLastSeen,
      });
      // Profil anlık görüntüleri yeni adı hemen taşısın; ajans vitrini/paneli
      // 60 sn'lik modül önbelleğini bırakmasın diye ajans önbelleği temizlenir.
      patchMyProfileCache(user.id, {
        username: normalized,
        firstName: nextFirstName,
        lastName: nextLastName,
        bio: nextBio,
        countryCode: nextCountryCode,
        gender,
        pricePerMinute: price,
        discoverable,
      });
      patchPublicProfileCache(user.id, {
        username: normalized,
        firstName: nextFirstName,
        lastName: nextLastName,
        bio: nextBio,
        countryCode: nextCountryCode,
        gender,
        pricePerMinute: price,
      });
      clearAgencyProfileCache();
      markProfileDirty();
      if (usernameChanged || genderChanged || birthChanged) {
        clearDiscoverCache();
        markDiscoverDirty();
        clearFeedPaneCache();
        markFeedDirty();
      }
      setNotice('profile.edit.saved');
    } catch (err) {
      const next = err instanceof DataError ? err.messageKey : 'errors.saveFailed';
      if (next === 'errors.usernameTaken') setFieldError('validation.usernameTaken');
      else if (next === 'validation.underage' || next === 'validation.birthDate') setBirthError(next);
      else setError(next);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeAvatar() {
    if (!user || !profile) return;
    setError(null);
    setNotice(null);
    setRewardNotice(null);
    setAvatarBusy(true);
    try {
      const picked = await pickAvatar();
      if (picked.status === 'cancelled') return;
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      // Kullanıcı kendi fotoğrafını yüklüyor: mevcut karakter varsa fotoğraf
      // avatarına yazılmadan ÖNCE korumaya alınır; sonraki karakter
      // düzenlemeleri veya otomatik portre yenilemeleri fotoğrafı ezmez.
      let nextCharacter: AvatarCharacterConfig | null = profile.avatarCharacter ?? null;
      if (nextCharacter) {
        const protectedCharacter = await keepCharacterPhoto(user.id);
        if (protectedCharacter) {
          nextCharacter = protectedCharacter;
        } else {
          const flagged = { ...nextCharacter, keepPhoto: true };
          delete flagged.characterPortrait;
          nextCharacter = flagged;
          try {
            await saveAvatarCharacter(user.id, flagged);
            publishMyCharacter(user.id, flagged);
          } catch {
            // Kayıt yazılamadı; avatar anahtarı fotoğraf olduğu için otomatik
            // eşitleme bir sonraki profil açılışında yine fotoğrafı korur.
          }
        }
      }
      await updateAvatar(user.id, uploaded.url, uploaded.key);
      if (profile.avatarKey) {
        deleteAvatarObject(profile.avatarKey).catch(() => undefined);
      }
      setProfile({
        ...profile,
        avatarUrl: uploaded.url,
        avatarKey: uploaded.key,
        avatarCharacter: nextCharacter,
      });
      markProfileDirty();
      setNotice('profile.avatar.uploaded');
      if (avatarRewardOn) {
        try {
          const reward = await claimFirstAvatarBonus();
          if (reward.claimed && reward.amount > 0) {
            setRewardNotice(t('profile.avatar.rewardEarned', { amount: String(reward.amount) }));
            void refreshWalletAfterReward();
          }
        } catch {
          // ödül talebi başarısız olsa da fotoğraf yüklemesi tamamlanmıştır
        }
      }
    } catch (err) {
      if (err instanceof AvatarPickError) {
        setError(
          err.code === 'permission'
            ? 'profile.avatar.permission'
            : err.code === 'size'
              ? 'errors.fileTooLarge'
              : 'errors.fileType'
        );
      } else if (err instanceof DataError) {
        setError(err.messageKey);
      } else if (err instanceof ApiError) {
        setError('errors.uploadFailed');
      } else {
        setError('errors.uploadFailed');
      }
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user || !profile || (!profile.avatarKey && !profile.avatarUrl)) return;
    setError(null);
    setNotice(null);
    setRewardNotice(null);
    setAvatarBusy(true);
    try {
      await updateAvatar(user.id, null, null);
      if (profile.avatarKey) deleteAvatarObject(profile.avatarKey).catch(() => undefined);
      // Karakteri olan hesapta fotoğraf kaldırılınca daire avatarlar boş
      // kalmasın: karakterin kendi portresi yeniden yazılır. Karakteri
      // olmayan hesap içinse otomatik karakter + portresi oluşturulur.
      let nextAvatarUrl: string | null = null;
      let nextAvatarKey: string | null = null;
      let nextCharacter: AvatarCharacterConfig | null = profile.avatarCharacter ?? null;
      if (nextCharacter) {
        nextCharacter = withCharacterPortrait(nextCharacter);
        try {
          await saveAvatarCharacter(user.id, nextCharacter);
        } catch {
          // karakter kaydı korunur; sonraki karakter kaydında güncellenir
        }
        try {
          const restored = await restoreCharacterPortrait(user.id, nextCharacter, null);
          if (restored) {
            nextAvatarUrl = restored.url;
            nextAvatarKey = restored.key;
          }
        } catch {
          // portre üretilemedi; karakter yine de korunur
        }
        publishMyCharacter(user.id, nextCharacter);
      } else {
        const auto = await ensureMyCharacterProfile(user.id);
        if (auto) {
          nextCharacter = auto.character;
          nextAvatarUrl = auto.avatarUrl;
          nextAvatarKey = auto.avatarKey;
        }
      }
      setProfile({
        ...profile,
        avatarUrl: nextAvatarUrl,
        avatarKey: nextAvatarKey,
        avatarCharacter: nextCharacter,
      });
      markProfileDirty();
      setNotice('profile.avatar.removed');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.uploadFailed');
    } finally {
      setAvatarBusy(false);
    }
  }

  function resetPasswordForm() {
    setPasswordOpen(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordErrors({});
    setPasswordError(null);
  }

  async function handleChangePassword() {
    setPasswordError(null);
    setPasswordNotice(null);
    if (!user?.email) {
      setPasswordError('errors.sessionRequired');
      return;
    }

    const nextErrors: typeof passwordErrors = {};
    if (passwordAccess.requiresCurrentPassword && !currentPassword) {
      nextErrors.current = 'validation.required';
    }
    if (!isStrongPassword(newPassword)) nextErrors.next = 'validation.password';
    if (newPassword !== confirmPassword) nextErrors.confirm = 'validation.passwordMismatch';
    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors);
      return;
    }

    setPasswordErrors({});
    setPasswordSaving(true);
    try {
      // Apple/Google ile giren hesaplarda eski şifre yoktur; aktif sosyal
      // oturum doğrulamasıyla yeni şifre doğrudan belirlenir. E-posta/şifre
      // hesabında ise mevcut şifre önce doğrulanır.
      if (passwordAccess.requiresCurrentPassword) {
        await signInWithEmail(user.email, currentPassword);
      }
      await updatePassword(newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
      setPasswordNotice('profile.edit.passwordUpdated');
    } catch (err) {
      if (
        passwordAccess.requiresCurrentPassword &&
        err instanceof AuthError &&
        err.messageKey === 'errors.invalidCredentials'
      ) {
        setPasswordErrors({ current: 'profile.edit.wrongPassword' });
      } else {
        setPasswordError(err instanceof AuthError ? err.messageKey : 'errors.unknown');
      }
    } finally {
      setPasswordSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <Screen scroll>
        <BackHeader title={t('profile.edit.title')} />
        <Card style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.surfaceStrong }} />
          <View style={{ width: 130, height: 12, borderRadius: 6, backgroundColor: colors.surfaceStrong }} />
          <View style={{ width: 90, height: 8, borderRadius: 4, backgroundColor: colors.surfaceStrong }} />
        </Card>
        {[0, 1].map((slot) => (
          <Card key={slot} style={{ marginTop: spacing.lg, gap: spacing.md }}>
            <View style={{ width: 110, height: 12, borderRadius: 6, backgroundColor: colors.surfaceStrong }} />
            {[0, 1, 2].map((row) => (
              <View key={row} style={{ gap: spacing.xs }}>
                <View style={{ width: 70, height: 9, borderRadius: 5, backgroundColor: colors.surfaceStrong }} />
                <View style={{ height: 46, borderRadius: radius.md, backgroundColor: colors.surfaceStrong }} />
              </View>
            ))}
          </Card>
        ))}
      </Screen>
    );
  }

  if (loadError || !profile) {
    return (
      <Screen>
        <BackHeader title={t('profile.edit.title')} />
        <Notice tone="error" message={t(loadError ?? 'errors.loadFailed')} />
        <Button
          label={t('common.retry')}
          variant="secondary"
          onPress={() => {
            if (user) void load(user.id);
          }}
          style={{ marginTop: spacing.lg }}
        />
      </Screen>
    );
  }

  const country = getCountry(countryCode);
  const completion = profileCompletion({
    username,
    firstName,
    lastName,
    bio,
    avatarUrl: profile.avatarUrl,
    countryCode,
  });
  const displayNameValue =
    [firstName, lastName].map((part) => part.trim()).filter(Boolean).join(' ') || profile.username;
  const canChangePassword = passwordAccess.canChangePassword;
  const requiresCurrentPassword = passwordAccess.requiresCurrentPassword;

  return (
    <Screen scroll onScroll={previewPresence.onScroll} scrollEventThrottle={64}>
      <BackHeader
        title={t('profile.edit.title')}
        right={
          <TextButton
            label={saving ? t('common.saving') : t('common.save')}
            onPress={() => void handleSave()}
            disabled={saving || avatarBusy}
          />
        }
      />

      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {rewardNotice ? <Notice tone="success" message={rewardNotice} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {/* Karakter kartı: solda canlı önizleme, sağda kimlik ve tamamlanma;
          tek bakışta durum görünür, form çok aşağı itilmez. */}
      <Card
        style={{
          marginTop: spacing.sm,
          gap: spacing.md,
          padding: spacing.md + 2,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <LinearGradient
            colors={['#FF3DC8', '#A855F7']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="shirt" size={16} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText style={{ fontSize: 15.5, fontWeight: '800' }}>
              {t('character.editCardTitle')}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={2}>
              {t('character.editCardBody')}
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: spacing.md }}>
          {/* Önizleme: profil kapağındaki temiz dikey geçişin küçük hali.
              Açık/pembe temada canlı klip zeminiyle aynı gradyan kullanılır. */}
          <LinearGradient
            colors={
              mode === 'dark'
                ? [visual.brandSoft, colors.surface]
                : [CHARACTER_LIVE_BACKDROP[0], CHARACTER_LIVE_BACKDROP[1]]
            }
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={{
              width: 118,
              height: 154,
              borderRadius: radius.lg + 2,
              borderWidth: 1,
              borderColor: visual.brandBorder,
              overflow: 'hidden',
            }}
          >
            {profile.avatarCharacter ? (
              <CharacterLiveStage
                config={profile.avatarCharacter}
                height={154}
                animate
                active={previewPresence.present}
                accessibilityLabel={t('character.preview')}
              />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Avatar
                  uri={profile.avatarUrl}
                  name={profile.firstName ?? profile.username}
                  size={64}
                  userId={profile.id}
                />
              </View>
            )}
          </LinearGradient>

          <View style={{ flex: 1, justifyContent: 'center', gap: 3 }}>
            <AppText style={{ fontSize: 17, fontWeight: '800', letterSpacing: -0.2 }} numberOfLines={1}>
              {displayNameValue}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              @{username}
            </AppText>

            <View style={{ marginTop: 10, gap: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                  {t('profile.edit.completion')}
                </AppText>
                <AppText
                  variant="small"
                  style={{
                    fontWeight: '800',
                    color: completion === 100 ? colors.success : colors.accent,
                  }}
                >
                  {completion}%
                </AppText>
              </View>
              <View
                style={{
                  height: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.surfaceStrong,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${completion}%`,
                    height: 6,
                    borderRadius: radius.full,
                    backgroundColor: completion === 100 ? colors.success : colors.accent,
                  }}
                />
              </View>
            </View>

            {!profile.avatarCharacter ? (
              <AppText
                variant="small"
                color={colors.muted}
                numberOfLines={2}
                style={{ marginTop: 4, lineHeight: 14 }}
              >
                {t('character.editCardEmpty')}
              </AppText>
            ) : null}
          </View>
        </View>

        <Button
          pill
          label={profile.avatarCharacter ? t('character.editCardButton') : t('character.ctaButton')}
          onPress={() => router.push('/profile/avatar-builder')}
        />

        {/* Kapakta yanında duran karakter anahtarı: yalnız karakteri olan
            hesapta görünür. Kapatınca kapağında yalnız kendi karakterin kalır;
            dostluk/sevgililik ilişkisi ve "Dostlar" listesi değişmez. */}
        {profile.avatarCharacter ? (
          <ToggleRow
            title={t('profile.companion.toggleTitle')}
            hint={t('profile.companion.toggleHint')}
            value={!profile.coverCompanionHidden}
            onChange={(value) => void toggleCoverCompanion(value)}
            disabled={companionBusy}
          />
        ) : null}

        {!profile.avatarCharacter && avatarRewardOn ? (
          <View
            style={{
              alignSelf: 'stretch',
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 1,
              borderRadius: radius.md,
              backgroundColor: colors.coinSoft,
            }}
          >
            <Ionicons name="logo-bitcoin" size={15} color={colors.coin} />
            <AppText variant="small" color={colors.coin} style={{ flex: 1 }}>
              {t('character.ctaBodyReward', { count: String(FIRST_AVATAR_REWARD_COINS) })}
            </AppText>
          </View>
        ) : null}
      </Card>

      {/* Profil fotoğrafı: kullanıcının kendi yüklediği daire avatar. Karakter
          varsa da değiştirilebilir; sonraki karakter kayıtları fotoğrafı ezmez. */}
      <SectionCard icon="image-outline" title={t('profile.edit.sectionPhoto')}>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              profile.avatarUrl ? 'profile.avatar.change' : 'profile.avatar.ctaButton'
            )}
            disabled={avatarBusy}
            onPress={() => void handleChangeAvatar()}
          >
            <Avatar
              uri={profile.avatarUrl}
              name={profile.firstName ?? profile.username}
              size={96}
              userId={profile.id}
            />
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 32,
                height: 32,
                borderRadius: 16,
                borderWidth: 3,
                borderColor: colors.surface,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {avatarBusy ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Ionicons name="camera" size={15} color={colors.onPrimary} />
              )}
            </View>
          </Pressable>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={t(
                profile.avatarUrl ? 'profile.avatar.change' : 'profile.avatar.ctaButton'
              )}
              onPress={() => void handleChangeAvatar()}
              loading={avatarBusy}
              variant="secondary"
              style={{ height: 40, paddingHorizontal: spacing.lg }}
            />
            {profile.avatarUrl ? (
              <Button
                label={t('profile.avatar.remove')}
                onPress={() => void handleRemoveAvatar()}
                disabled={avatarBusy}
                variant="danger"
                style={{ height: 40, paddingHorizontal: spacing.lg }}
              />
            ) : null}
          </View>

          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('profile.avatar.hint')}
          </AppText>
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('profile.avatar.privacyHint')}
          </AppText>

          {!profile.avatarUrl && avatarRewardOn ? (
            <View
              style={{
                alignSelf: 'stretch',
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: radius.md,
                backgroundColor: colors.coinSoft,
              }}
            >
              <Ionicons name="logo-bitcoin" size={16} color={colors.coin} />
              <AppText variant="small" color={colors.coin} style={{ flex: 1 }}>
                {t('profile.avatar.rewardHint', { count: String(FIRST_AVATAR_REWARD_COINS) })}
              </AppText>
            </View>
          ) : null}
        </View>
      </SectionCard>

      <SectionCard icon="person-outline" title={t('profile.edit.sectionBasics')}>
        <Input
          label={t('profile.edit.username')}
          value={username}
          onChangeText={(value) => setUsername(normalizeUsername(value))}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          error={fieldError ? t(fieldError) : undefined}
        />
        {!fieldError && availability !== 'idle' ? (
          <AppText
            variant="caption"
            color={
              availability === 'taken'
                ? colors.danger
                : availability === 'available'
                  ? colors.success
                  : colors.muted
            }
          >
            {availability === 'checking'
              ? t('validation.usernameChecking')
              : availability === 'available'
                ? t('validation.usernameAvailable')
                : t('validation.usernameTaken')}
          </AppText>
        ) : null}

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Input
              label={t('profile.edit.firstName')}
              value={firstName}
              onChangeText={setFirstName}
              autoCapitalize="words"
              maxLength={50}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={t('profile.edit.lastName')}
              value={lastName}
              onChangeText={setLastName}
              autoCapitalize="words"
              maxLength={50}
            />
          </View>
        </View>

        <Input
          label={t('profile.edit.bio')}
          value={bio}
          onChangeText={setBio}
          placeholder={t('profile.edit.bioPlaceholder')}
          multiline
          maxLength={300}
          style={{ height: 84, paddingTop: spacing.sm + 4, textAlignVertical: 'top' }}
        />

        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('profile.edit.country')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPickerOpen(true)}
            style={{
              height: 48,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.background,
              paddingHorizontal: spacing.lg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
            }}
          >
            {country ? (
              <>
                <AppText style={{ fontSize: 18 }}>{flagEmoji(country.code)}</AppText>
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
        </View>

        <GenderSelector value={gender} onChange={setGender} />

        <BirthDateField
          valueISO={birthDate || null}
          onChange={(iso) => {
            setBirthDate(iso);
            setBirthError(null);
          }}
          error={birthError ? t(birthError) : undefined}
          variant="plain"
        />
        <AppText variant="small" color={colors.muted}>
          {t('profile.edit.birthDateNote')}
        </AppText>
      </SectionCard>

      <SectionCard icon="cash-outline" title={t('profile.edit.sectionPricing')}>
        <PriceStepper
          label={t('profile.edit.price')}
          value={price}
          min={MIN_PRICE_PER_MINUTE}
          max={MAX_PRICE_PER_MINUTE}
          onChange={setPrice}
        />
        <AppText variant="small" color={colors.muted}>
          {t('profile.edit.priceHint')}
        </AppText>
      </SectionCard>

      <SectionCard icon="eye-outline" title={t('profile.edit.sectionVisibility')}>
        <ToggleRow
          title={t('profile.edit.discoverable')}
          hint={t('profile.edit.discoverableHint')}
          value={discoverable}
          onChange={setDiscoverable}
        />
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <ToggleRow
          title={t('profile.edit.showLastSeen')}
          hint={t('profile.edit.showLastSeenHint')}
          value={showLastSeen}
          onChange={setShowLastSeen}
        />
      </SectionCard>

      <SectionCard icon="lock-closed-outline" title={t('profile.edit.sectionPassword')}>
        {!canChangePassword ? (
          <AppText variant="small" color={colors.muted}>
            {t('profile.edit.passwordUnavailable')}
          </AppText>
        ) : (
          <>
            {passwordNotice ? <Notice tone="success" message={t(passwordNotice)} /> : null}
            {passwordError ? <Notice tone="error" message={t(passwordError)} /> : null}
            {passwordOpen ? (
              <>
                {!requiresCurrentPassword ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('profile.edit.socialPasswordHint')}
                  </AppText>
                ) : null}
                {requiresCurrentPassword ? (
                  <Input
                    label={t('profile.edit.currentPassword')}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete="current-password"
                    textContentType="password"
                    placeholder="••••••••"
                    error={passwordErrors.current ? t(passwordErrors.current) : undefined}
                  />
                ) : null}
                <Input
                  label={t('profile.edit.newPassword')}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  placeholder="••••••••"
                  error={passwordErrors.next ? t(passwordErrors.next) : undefined}
                />
                <Input
                  label={t('profile.edit.confirmPassword')}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  placeholder="••••••••"
                  error={passwordErrors.confirm ? t(passwordErrors.confirm) : undefined}
                />
                <AppText variant="small" color={colors.muted}>
                  {t('profile.edit.passwordHint')}
                </AppText>
                <Button
                  label={t('profile.edit.changePassword')}
                  onPress={handleChangePassword}
                  loading={passwordSaving}
                />
                <Button
                  label={t('common.cancel')}
                  onPress={resetPasswordForm}
                  variant="ghost"
                  disabled={passwordSaving}
                  style={{ height: 40 }}
                />
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setPasswordNotice(null);
                  setPasswordOpen(true);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: colors.surfaceStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="key-outline" size={18} color={colors.accent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body">{t('profile.edit.changePassword')}</AppText>
                  <AppText variant="small" color={colors.muted}>
                    {requiresCurrentPassword
                      ? t('profile.edit.passwordHint')
                      : t('profile.edit.socialPasswordHint')}
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            )}
          </>
        )}
      </SectionCard>

      <SectionCard icon="information-circle-outline" title={t('profile.edit.sectionAccount')}>
        <InfoRow
          label={t('profile.edit.statusLabel')}
          right={<Badge label={t(`account.${profile.status}`)} tone={STATUS_TONE[profile.status]} />}
        />
        <InfoRow
          label={t('profile.edit.verificationLabel')}
          right={
            <Badge
              label={t(`verification.${profile.verificationStatus}`)}
              tone={VERIFICATION_TONE[profile.verificationStatus]}
            />
          }
        />
        <AppText variant="small" color={colors.muted}>
          {t('verification.note')}
        </AppText>

        {verificationOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.edit.identityVerification')}
          onPress={() => router.push('/profile/verification')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.xs,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body">{t('profile.edit.identityVerification')}</AppText>
            <AppText variant="small" color={colors.muted}>
              {t('profile.edit.identityHint')}
            </AppText>
          </View>
          <Badge
            label={t(KYC_LABEL[kycStatus ?? 'required'])}
            tone={KYC_TONE[kycStatus ?? 'required']}
          />
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
        ) : null}

        <AppText variant="small" color={colors.muted}>
          {t('profile.memberSince', { date: formatDate(profile.createdAt, locale) })}
        </AppText>
      </SectionCard>

      <Button
        label={t('profile.edit.save')}
        onPress={handleSave}
        loading={saving}
        style={{ marginTop: spacing.lg, marginBottom: spacing.xxl }}
      />


      <CountryPicker
        visible={pickerOpen}
        selectedCode={countryCode}
        onSelect={(selected) => {
          setCountryCode(selected.code);
          void savePreferredCountryCode(selected.code);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}
