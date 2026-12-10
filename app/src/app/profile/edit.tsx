import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { isUsernameAvailable } from '@/features/auth/api';
import { isValidUsername, normalizeUsername } from '@/features/auth/validation';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { savePreferredCountryCode } from '@/features/localization/countryPreference';
import { uploadMedia } from '@/features/media/upload';
import { clearMyLocation, fetchMyLocation, setMyLocation } from '@/features/maps/api';
import {
  LocationPickerModal,
  type LocationPickerResult,
} from '@/features/maps/components/LocationPickerModal';
import type { MyLocation } from '@/features/maps/types';
import { PriceStepper } from '@/features/discover/components/PriceStepper';
import {
  DEFAULT_PRICE_PER_MINUTE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import {
  deleteAvatarObject,
  fetchMyProfile,
  updateAvatar,
  updateMyProfile,
  updatePrivacy,
} from '@/features/profile/api';
import type { AccountStatus, AgeVerificationStatus, MyProfile } from '@/features/profile/types';
import { formatDate, profileCompletion } from '@/features/profile/utils';
import { ApiError } from '@/services/errors';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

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

export default function EditProfileScreen() {
  const { t, language, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);

  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [bio, setBio] = useState('');
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [price, setPrice] = useState(DEFAULT_PRICE_PER_MINUTE);
  const [discoverable, setDiscoverable] = useState(true);
  const [showLastSeen, setShowLastSeen] = useState(true);
  const [location, setLocation] = useState<MyLocation>({
    point: null,
    label: null,
    share: false,
    updatedAt: null,
  });
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);

  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [fieldError, setFieldError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchMyProfile();
      setProfile(data);
      setUsername(data.username);
      setFirstName(data.firstName ?? '');
      setLastName(data.lastName ?? '');
      setBio(data.bio ?? '');
      setCountryCode(data.countryCode);
      setPrice(data.pricePerMinute);
      setDiscoverable(data.discoverable);
      setShowLastSeen(data.showLastSeen);

      try {
        setLocation(await fetchMyLocation());
      } catch {
        setLocation({ point: null, label: null, share: false, updatedAt: null });
      }
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) load();
  }, [authLoading, user, load, router]);

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!profile || normalized === profile.username) {
      setAvailability('idle');
      return;
    }
    if (!isValidUsername(normalized)) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    let active = true;
    const timer = setTimeout(() => {
      isUsernameAvailable(normalized)
        .then((ok) => active && setAvailability(ok ? 'available' : 'taken'))
        .catch(() => active && setAvailability('idle'));
    }, 450);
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
      await updateMyProfile(user.id, {
        username: normalized,
        firstName,
        lastName,
        bio,
        countryCode,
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
        pricePerMinute: price,
        discoverable,
        showLastSeen,
      });
      setNotice('profile.edit.saved');
    } catch (err) {
      const next = err instanceof DataError ? err.messageKey : 'errors.saveFailed';
      if (next === 'errors.usernameTaken') setFieldError('validation.usernameTaken');
      else setError(next);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeAvatar() {
    if (!user || !profile) return;
    setError(null);
    setNotice(null);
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
      setNotice('profile.avatar.uploaded');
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
    if (!user || !profile || !profile.avatarKey) return;
    setError(null);
    setNotice(null);
    setAvatarBusy(true);
    try {
      await updateAvatar(user.id, null, null);
      deleteAvatarObject(profile.avatarKey).catch(() => undefined);
      setProfile({ ...profile, avatarUrl: null, avatarKey: null });
      setNotice('profile.avatar.removed');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.uploadFailed');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handlePickLocation(result: LocationPickerResult) {
    setError(null);
    setNotice(null);
    setLocationBusy(true);
    try {
      await setMyLocation(result.point, result.label, result.share);
      setLocation({
        point: result.point,
        label: result.label,
        share: result.share,
        updatedAt: new Date().toISOString(),
      });
      setNotice('profile.location.saved');
    } finally {
      setLocationBusy(false);
    }
  }

  async function handleLocationShare(next: boolean) {
    if (!location.point || locationBusy) return;
    const previous = location;
    setError(null);
    setNotice(null);
    setLocation({ ...location, share: next });
    setLocationBusy(true);
    try {
      await setMyLocation(location.point, location.label, next);
      setNotice('profile.location.saved');
    } catch (err) {
      setLocation(previous);
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setLocationBusy(false);
    }
  }

  async function removeLocation() {
    setError(null);
    setNotice(null);
    setLocationBusy(true);
    try {
      await clearMyLocation();
      setLocation({ point: null, label: null, share: false, updatedAt: null });
      setNotice('profile.location.removed');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setLocationBusy(false);
    }
  }

  function confirmRemoveLocation() {
    Alert.alert(t('maps.removeTitle'), t('maps.removeHint'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('maps.remove'), style: 'destructive', onPress: () => void removeLocation() },
    ]);
  }

  if (authLoading || loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </Screen>
    );
  }

  if (loadError || !profile) {
    return (
      <Screen>
        <BackHeader title={t('profile.edit.title')} />
        <Notice tone="error" message={t(loadError ?? 'errors.loadFailed')} />
        <Button label={t('common.retry')} onPress={load} variant="secondary" style={{ marginTop: spacing.lg }} />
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

  return (
    <Screen scroll>
      <BackHeader title={t('profile.edit.title')} />

      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      <View style={{ alignItems: 'center', gap: spacing.md, marginTop: spacing.sm }}>
        <Avatar uri={profile.avatarUrl} name={profile.firstName ?? profile.username} size={96} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={t('profile.avatar.change')}
            onPress={handleChangeAvatar}
            loading={avatarBusy}
            variant="secondary"
            style={{ height: 40, paddingHorizontal: spacing.lg }}
          />
          {profile.avatarUrl ? (
            <Button
              label={t('profile.avatar.remove')}
              onPress={handleRemoveAvatar}
              disabled={avatarBusy}
              variant="danger"
              style={{ height: 40, paddingHorizontal: spacing.lg }}
            />
          ) : null}
        </View>
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('profile.avatar.hint')}
        </AppText>
      </View>

      <Card style={{ marginTop: spacing.xl, gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('profile.edit.completion')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {completion}%
            </AppText>
          </View>
          <View style={{ height: 6, borderRadius: radius.full, backgroundColor: colors.surfaceStrong }}>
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

        <Input
          label={t('profile.edit.firstName')}
          value={firstName}
          onChangeText={setFirstName}
          autoCapitalize="words"
          maxLength={50}
        />
        <Input
          label={t('profile.edit.lastName')}
          value={lastName}
          onChangeText={setLastName}
          autoCapitalize="words"
          maxLength={50}
        />
        <Input
          label={t('profile.edit.bio')}
          value={bio}
          onChangeText={setBio}
          placeholder={t('profile.edit.bioPlaceholder')}
          multiline
          maxLength={300}
          style={{ height: 96, paddingTop: spacing.md, textAlignVertical: 'top' }}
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
        </View>

        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('profile.edit.birthDate')}
          </AppText>
          <AppText variant="body">{profile.birthDate.split('-').reverse().join('.')}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('profile.edit.birthDateNote')}
          </AppText>
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <AppText variant="heading">{t('profile.edit.privacy')}</AppText>

        <View style={{ gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setLocationPickerOpen(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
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
              {locationBusy ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name="location-outline" size={18} color={colors.accent} />
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('maps.myLocation')}
              </AppText>
              <AppText variant="body" numberOfLines={1}>
                {location.point
                  ? location.label ||
                    `${location.point.latitude.toFixed(4)}, ${location.point.longitude.toFixed(4)}`
                  : t('maps.locationUnset')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {location.point ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body">{t('maps.shareNearby')}</AppText>
                  <AppText variant="caption" color={colors.muted}>
                    {t('maps.shareNearbyHint')}
                  </AppText>
                </View>
                <Switch
                  value={location.share}
                  onValueChange={(next) => void handleLocationShare(next)}
                  disabled={locationBusy}
                  trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                  thumbColor={colors.background}
                  ios_backgroundColor={colors.surfaceStrong}
                />
              </View>
              <Button
                label={t('maps.remove')}
                onPress={confirmRemoveLocation}
                variant="ghost"
                disabled={locationBusy}
                style={{ height: 40, alignSelf: 'flex-start', paddingHorizontal: 0 }}
              />
            </>
          ) : null}
          <AppText variant="caption" color={colors.muted}>
            {t('maps.profileHint')}
          </AppText>
        </View>

        <View>
          <PriceStepper
            label={t('profile.edit.price')}
            value={price}
            min={MIN_PRICE_PER_MINUTE}
            max={MAX_PRICE_PER_MINUTE}
            onChange={setPrice}
          />
          <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.xs }}>
            {t('profile.edit.priceHint')}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body">{t('profile.edit.discoverable')}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('profile.edit.discoverableHint')}
            </AppText>
          </View>
          <Switch
            value={discoverable}
            onValueChange={setDiscoverable}
            trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
            thumbColor={colors.background}
            ios_backgroundColor={colors.surfaceStrong}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body">{t('profile.edit.showLastSeen')}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('profile.edit.showLastSeenHint')}
            </AppText>
          </View>
          <Switch
            value={showLastSeen}
            onValueChange={setShowLastSeen}
            trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
            thumbColor={colors.background}
            ios_backgroundColor={colors.surfaceStrong}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('profile.edit.statusLabel')}
          </AppText>
          <Badge label={t(`account.${profile.status}`)} tone={STATUS_TONE[profile.status]} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('profile.edit.verificationLabel')}
          </AppText>
          <Badge
            label={t(`verification.${profile.verificationStatus}`)}
            tone={VERIFICATION_TONE[profile.verificationStatus]}
          />
        </View>
        <AppText variant="caption" color={colors.muted}>
          {t('verification.note')}
        </AppText>

        <AppText variant="caption" color={colors.muted}>
          {t('profile.memberSince', { date: formatDate(profile.createdAt, locale) })}
        </AppText>
      </Card>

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

      <LocationPickerModal
        visible={locationPickerOpen}
        initialPoint={location.point}
        initialLabel={location.label}
        initialShare={location.share}
        showShareToggle
        mode="profile"
        onClose={() => setLocationPickerOpen(false)}
        onConfirm={handlePickLocation}
      />
    </Screen>
  );
}
