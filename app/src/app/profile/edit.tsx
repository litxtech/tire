import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { isUsernameAvailable, signInWithEmail, updatePassword } from '@/features/auth/api';
import { resolvePasswordAccess } from '@/features/auth/passwordAccess';
import { AuthError } from '@/features/auth/errors';
import { isStrongPassword, isValidUsername, normalizeUsername } from '@/features/auth/validation';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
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
import { AvatarPickError, pickAvatar, pickCover } from '@/features/profile/avatar';
import {
  AVATAR_REWARD_FEATURE,
  FIRST_AVATAR_REWARD_COINS,
  claimFirstAvatarBonus,
  refreshWalletAfterReward,
} from '@/features/profile/avatarReward';
import { clearMyVipCover, setMyVipCover } from '@/features/vip/api';
import { loadVipStatus, refreshVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { fetchKycVerification } from '@/features/earnings/api';
import type { KycStatus } from '@/features/earnings/types';
import {
  deleteAvatarObject,
  fetchMyProfile,
  updateAvatar,
  updateMyProfile,
  updatePrivacy,
} from '@/features/profile/api';
import type { AccountStatus, AgeVerificationStatus, Gender, MyProfile } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { clearDiscoverCache } from '@/features/discover/cache';
import { markDiscoverDirty } from '@/features/discover/refreshFlag';
import { clearFeedPaneCache } from '@/features/feed/components/DiscoverFeedPane';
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

function SectionCard({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const dark = isDarkTheme(mode);
  const surfaceGradient: [string, string] =
    mode === 'pink'
      ? ['#FFFFFF', '#FFF0F7']
      : dark
        ? ['#1A1A1A', '#101010']
        : ['#FFFFFF', '#F2F5FA'];
  const borderColor = mode === 'pink' ? '#F8D7E7' : dark ? '#242424' : '#E4E9F1';

  return (
    <View
      style={{
        marginTop: spacing.md + 2,
        borderRadius: radius.lg,
        shadowColor: dark ? '#000000' : '#231A3D',
        shadowOpacity: dark ? 0.4 : 0.06,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 2,
      }}
    >
      <LinearGradient
        colors={surfaceGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor,
          padding: spacing.md + 2,
          gap: 10,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -46,
            end: -36,
            width: 124,
            height: 124,
            borderRadius: 62,
            backgroundColor: dark ? 'rgba(255,22,133,0.09)' : 'rgba(255,22,133,0.05)',
          }}
        />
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
              shadowColor: '#FF1685',
              shadowOpacity: 0.22,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <Ionicons name={icon} size={15} color="#FFFFFF" />
          </LinearGradient>
          <AppText style={{ fontSize: 15, fontWeight: '800', flex: 1 }} numberOfLines={1}>
            {title}
          </AppText>
        </View>
        {children}
      </LinearGradient>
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
  const verificationOn = useFeature('profile_edit.verification');
  const avatarRewardOn = useFeature(AVATAR_REWARD_FEATURE);
  const { user, loading: authLoading } = useAuth();
  const passwordAccess = resolvePasswordAccess(user);
  const { snapshot: vipSnapshot } = useVipStatusState();
  const isVip = Boolean(vipSnapshot?.isVip);
  const coverEnabled = isVip && Boolean(vipSnapshot?.entitlements.includes('vip_themes'));
  const coverUrl = vipSnapshot?.coverUrl ?? null;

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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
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
  const [coverBusy, setCoverBusy] = useState(false);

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
      void loadVipStatus();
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
    if (price < MIN_PRICE_PER_MINUTE || price > MAX_PRICE_PER_MINUTE) {
      setError('validation.price');
      return;
    }
    setFieldError(null);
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
      setProfile({
        ...profile,
        username: normalized,
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
        bio: bio.trim() || null,
        countryCode: countryCode.toUpperCase(),
        gender,
        pricePerMinute: price,
        discoverable,
        showLastSeen,
      });
      markProfileDirty();
      if (genderChanged) {
        clearDiscoverCache();
        markDiscoverDirty();
        clearFeedPaneCache();
        markFeedDirty();
      }
      setNotice('profile.edit.saved');
    } catch (err) {
      const next = err instanceof DataError ? err.messageKey : 'errors.saveFailed';
      if (next === 'errors.usernameTaken') setFieldError('validation.usernameTaken');
      else setError(next);
    } finally {
      setSaving(false);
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
      await updateAvatar(user.id, uploaded.url, uploaded.key);
      if (profile.avatarKey) {
        deleteAvatarObject(profile.avatarKey).catch(() => undefined);
      }
      setProfile({ ...profile, avatarUrl: uploaded.url, avatarKey: uploaded.key });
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

  function coverErrorKey(err: unknown): TranslationKey {
    if (err instanceof AvatarPickError) {
      return err.code === 'permission'
        ? 'profile.avatar.permission'
        : err.code === 'size'
          ? 'errors.fileTooLarge'
          : 'errors.fileType';
    }
    if (err instanceof DataError) return err.messageKey;
    if (err instanceof ApiError) return 'errors.uploadFailed';
    return 'vip.error.coverSave';
  }

  async function handleChangeCover() {
    if (!user || coverBusy || !coverEnabled) return;
    setError(null);
    setNotice(null);
    setCoverBusy(true);
    let uploadedKey: string | null = null;
    try {
      const picked = await pickCover();
      if (picked.status === 'cancelled') return;
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      uploadedKey = uploaded.key;
      const result = await setMyVipCover(uploaded.url, uploaded.key);
      if (result.previousCoverKey && result.previousCoverKey !== result.coverKey) {
        deleteAvatarObject(result.previousCoverKey).catch(() => undefined);
      }
      uploadedKey = null;
      await refreshVipStatus();
      markProfileDirty();
      setNotice('vip.cover.uploaded');
    } catch (err) {
      if (uploadedKey) deleteAvatarObject(uploadedKey).catch(() => undefined);
      setError(coverErrorKey(err));
    } finally {
      setCoverBusy(false);
    }
  }

  async function handleRemoveCover() {
    if (!user || coverBusy || !coverUrl) return;
    setError(null);
    setNotice(null);
    setCoverBusy(true);
    try {
      const removedKey = await clearMyVipCover();
      if (removedKey) deleteAvatarObject(removedKey).catch(() => undefined);
      await refreshVipStatus();
      markProfileDirty();
      setNotice('vip.cover.removed');
    } catch (err) {
      setError(coverErrorKey(err));
    } finally {
      setCoverBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user || !profile || !profile.avatarKey) return;
    setError(null);
    setNotice(null);
    setAvatarBusy(true);
    try {
      await updateAvatar(user.id, null, null);
      deleteAvatarObject(profile.avatarKey).catch(() => undefined);
      setProfile({ ...profile, avatarUrl: null, avatarKey: null });
      markProfileDirty();
      setNotice('profile.avatar.removed');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.uploadFailed');
    } finally {
      setAvatarBusy(false);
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
    <Screen scroll>
      <BackHeader
        title={t('profile.edit.title')}
        right={
          <TextButton
            label={saving ? t('common.saving') : t('common.save')}
            onPress={() => void handleSave()}
            disabled={saving || avatarBusy || coverBusy}
          />
        }
      />

      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {rewardNotice ? <Notice tone="success" message={rewardNotice} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {isVip ? (
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="image-outline" size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" style={{ fontSize: 16 }}>
                {t('vip.cover.title')}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {t('vip.cover.subtitle')}
              </AppText>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('vip.cover.view')}
            disabled={!coverUrl}
            onPress={() => {
              if (coverUrl) setCoverOpen(true);
            }}
            style={{
              width: '100%',
              aspectRatio: 16 / 9,
              borderRadius: radius.lg,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {coverUrl ? (
              <Image
                source={{ uri: coverUrl }}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                contentFit="cover"
                contentPosition="center"
                cachePolicy="memory-disk"
                transition={180}
              />
            ) : (
              <View style={{ alignItems: 'center', gap: 6, padding: spacing.md }}>
                <Ionicons name="images-outline" size={28} color={colors.muted} />
                <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
                  {t('vip.cover.empty')}
                </AppText>
              </View>
            )}
          </Pressable>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={coverUrl ? t('vip.cover.change') : t('vip.cover.upload')}
              onPress={handleChangeCover}
              loading={coverBusy}
              disabled={!coverEnabled}
              variant="secondary"
              style={{ flex: 1, height: 42 }}
            />
            {coverUrl ? (
              <Button
                label={t('vip.cover.remove')}
                onPress={handleRemoveCover}
                disabled={coverBusy}
                variant="danger"
                style={{ height: 42, paddingHorizontal: spacing.lg }}
              />
            ) : null}
          </View>

          {!coverEnabled ? (
            <AppText variant="small" color={colors.muted}>
              {t('vip.cover.disabled')}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <Card style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.avatar.change')}
          disabled={avatarBusy}
          onPress={handleChangeAvatar}
        >
          <Avatar
            uri={profile.avatarUrl}
            name={profile.firstName ?? profile.username}
            size={104}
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

        <View style={{ alignItems: 'center', gap: 2 }}>
          <AppText variant="heading" numberOfLines={1}>
            {displayNameValue}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            @{username}
          </AppText>
        </View>

        <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              flex: 1,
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
          <AppText variant="small" color={colors.textSecondary}>
            {t('profile.edit.completion')} · {completion}%
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={t('profile.avatar.change')}
            onPress={handleChangeAvatar}
            loading={avatarBusy}
            variant="secondary"
            style={{ height: 38, paddingHorizontal: spacing.lg }}
          />
          {profile.avatarUrl ? (
            <Button
              label={t('profile.avatar.remove')}
              onPress={handleRemoveAvatar}
              disabled={avatarBusy}
              variant="danger"
              style={{ height: 38, paddingHorizontal: spacing.lg }}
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
            <AppText variant="caption" color={colors.coin} style={{ flex: 1 }}>
              {t('profile.avatar.rewardHint', { count: String(FIRST_AVATAR_REWARD_COINS) })}
            </AppText>
          </View>
        ) : null}
      </Card>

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
              height: 42,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.background,
              paddingHorizontal: spacing.md,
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

        <InfoRow
          label={t('profile.edit.birthDate')}
          right={<AppText variant="body">{profile.birthDate.split('-').reverse().join('.')}</AppText>}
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

      <FullscreenImageModal
        visible={coverOpen}
        uri={coverUrl}
        onClose={() => setCoverOpen(false)}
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
