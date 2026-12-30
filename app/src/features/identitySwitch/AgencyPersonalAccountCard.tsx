import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { BirthDateField } from '@/features/auth/components/BirthDateField';
import { isAtLeast18, isStrongPassword } from '@/features/auth/validation';
import { uploadMedia } from '@/features/media/upload';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import type { Gender } from '@/features/profile/types';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { AGENCY, colors, radius, spacing } from '@/features/agency/palette';
import { AppText, Badge, Button, Card } from '@/features/agency/shell';
import { accountModeOf } from './mode';
import {
  createAgencyPersonalAccount,
  fetchAgencyPersonalStatus,
  switchAgencyPersonalAccount,
  type AgencyPersonalStatus,
  type PersonalSession,
} from './personalAccount';
import { setSwitchBackMark } from './switchBackStore';

type Field = 'name' | 'birth' | 'gender' | 'password';

interface PersonalFieldProps extends ComponentProps<typeof TextInput> {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  secureToggle?: boolean;
}

function PersonalField({
  label,
  icon,
  error,
  secureToggle,
  style,
  onFocus,
  onBlur,
  ...rest
}: PersonalFieldProps) {
  const { t, isRTL } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <View
        style={{
          minHeight: 50,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: error ? colors.danger : focused ? colors.accent : AGENCY.hairlineStrong,
          backgroundColor: focused ? 'rgba(255,255,255,0.085)' : 'rgba(255,255,255,0.05)',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
        }}
      >
        <Ionicons
          name={icon}
          size={18}
          color={focused ? colors.accent : colors.muted}
        />
        <TextInput
          placeholderTextColor="rgba(255,255,255,0.36)"
          {...rest}
          secureTextEntry={secureToggle ? hidden : rest.secureTextEntry}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            {
              flex: 1,
              minHeight: 48,
              paddingVertical: 0,
              fontSize: 15,
              color: colors.text,
              textAlign: isRTL ? 'right' : 'left',
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
            style,
          ]}
        />
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('auth.login.showPassword')}
            hitSlop={8}
            onPress={() => setHidden((value) => !value)}
          >
            <Ionicons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={19}
              color={colors.muted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color={colors.danger} style={{ marginLeft: 2 }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

function imageErrorKey(error: unknown): TranslationKey {
  if (error instanceof AvatarPickError) {
    if (error.code === 'permission') return 'profile.avatar.permission';
    if (error.code === 'size') return 'errors.fileTooLarge';
    return 'errors.fileType';
  }
  if (error instanceof DataError) return error.messageKey;
  return 'errors.uploadFailed';
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Ajans panelindeki bireysel hesap kartı.
 *
 * Ajans girişiyle oturum açan kullanıcıya bağlı bireysel hesabını gösterir ya
 * da henüz yoksa modern bir cam kartla ad, fotoğraf, doğum tarihi, cinsiyet ve
 * şifre ister. Bireysel hesap normal bir Sigo kullanıcısıdır; ajans bilgisi
 * yalnızca burada ve yönetici listesinde görünür.
 */
export function AgencyPersonalAccountCard() {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [status, setStatus] = useState<AgencyPersonalStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarKey, setAvatarKey] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<TranslationKey | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, TranslationKey>>>({});
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isAgencyMode = accountModeOf(user) === 'agency';
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    try {
      const next = await fetchAgencyPersonalStatus();
      setStatus(next);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof DataError ? error.messageKey : 'agency.personal.errLoad');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!userId || !isAgencyMode) return;
      void load();
    }, [isAgencyMode, load, userId])
  );

  if (!userId || !isAgencyMode) return null;

  const agencyName = status?.agency?.name ?? status?.agency?.slug ?? t('identitySwitch.fallbackName');

  async function handlePickAvatar() {
    if (!user?.id || avatarBusy) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const picked = await pickAvatar();
      if (picked.status === 'cancelled') return;
      setAvatarUrl(picked.file.uri);
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      setAvatarUrl(uploaded.url);
      setAvatarKey(uploaded.key);
    } catch (error) {
      setAvatarUrl(avatarKey ? avatarUrl : null);
      setAvatarError(imageErrorKey(error));
    } finally {
      setAvatarBusy(false);
    }
  }

  function applySession(session: PersonalSession) {
    return supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
  }

  async function enterPersonalAccount(nextStatus: AgencyPersonalStatus, session: PersonalSession) {
    const { error } = await applySession(session);
    if (error) throw error;
    await setSwitchBackMark({
      personUserId: nextStatus.personal?.user_id ?? session.user_id ?? '',
      personLabel: nextStatus.login_email ?? status?.login_email ?? null,
      agencyUserId: user?.id ?? '',
      agencyName: nextStatus.agency?.name ?? status?.agency?.name ?? null,
      at: new Date().toISOString(),
    });
    router.replace('/(tabs)/profile');
  }

  async function handleSwitchToPersonal() {
    if (switching) return;
    setSwitching(true);
    setFormError(null);
    try {
      const result = await switchAgencyPersonalAccount('personal');
      await enterPersonalAccount(result.status, result.session);
    } catch (error) {
      setFormError(error instanceof DataError ? error.messageKey : 'agency.personal.errSession');
    } finally {
      setSwitching(false);
    }
  }

  function validate(): boolean {
    const next: Partial<Record<Field, TranslationKey>> = {};
    const name = fullName.trim();
    if (!name) next.name = 'validation.required';
    else if (name.length < 2 || name.length > 80) next.name = 'agency.personal.errInvalid';

    if (!birthDate) next.birth = 'validation.required';
    else if (!isAtLeast18(birthDate)) next.birth = 'validation.underage';

    if (!gender) next.gender = 'validation.required';

    if (!password) next.password = 'validation.required';
    else if (!isStrongPassword(password) || password.length > 72) next.password = 'validation.password';

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleCreate() {
    if (submitting || !gender) return;
    setFormError(null);
    if (!validate() || !birthDate || !gender) return;
    setSubmitting(true);
    try {
      const result = await createAgencyPersonalAccount({
        full_name: fullName.trim(),
        birth_date: birthDate,
        gender,
        password,
        avatar_url: avatarUrl && avatarKey ? avatarUrl : null,
        avatar_key: avatarUrl && avatarKey ? avatarKey : null,
      });
      setStatus(result.status);
      setPassword('');
      if (result.session) {
        await enterPersonalAccount(result.status, result.session);
      }
    } catch (error) {
      setFormError(error instanceof DataError ? error.messageKey : 'agency.personal.errCreateFailed');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !status) return null;

  if (!status) {
    return (
      <Card style={{ gap: spacing.md }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t(loadError ?? 'agency.personal.errLoad')}
        </AppText>
        <Button
          label={t('common.retry')}
          variant="secondary"
          onPress={() => {
            setLoading(true);
            void load();
          }}
        />
      </Card>
    );
  }

  if (!status.linked && !status.can_create) return null;

  const linked = status.linked && status.personal;
  const fallbackName = [status.personal?.first_name, status.personal?.last_name]
    .filter(Boolean)
    .join(' ');
  const personalName = status.personal?.full_name
    || fallbackName
    || status.personal?.username
    || t('agency.personal.title');

  return (
    <View
      style={{
        borderRadius: radius.xl,
        padding: 1,
        backgroundColor: 'rgba(255,79,168,0.34)',
      }}
    >
      <LinearGradient
        colors={['#281046', '#180B2E', '#120820']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: radius.xl - 1, padding: spacing.lg, gap: spacing.md }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <LinearGradient
            colors={['#FF2D9F', '#7C3AED']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="person" size={21} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="heading">
              {t(linked ? 'agency.personal.linkedTitle' : 'agency.personal.title')}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {t(linked ? 'agency.personal.linkedBody' : 'agency.personal.subtitle')}
            </AppText>
          </View>
        </View>

        {linked && status.personal ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: AGENCY.glass,
                borderWidth: 1,
                borderColor: AGENCY.hairline,
              }}
            >
              {status.personal.avatar_url ? (
                <Image
                  source={{ uri: status.personal.avatar_url }}
                  style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.surfaceStrong }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <LinearGradient
                  colors={['#FF2D9F', '#7C3AED']}
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: 31,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText style={{ fontSize: 20, fontWeight: '800' }} color="#FFFFFF">
                    {initialsOf(personalName)}
                  </AppText>
                </LinearGradient>
              )}
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <AppText style={{ fontSize: 16, fontWeight: '800' }} numberOfLines={1}>
                  {personalName}
                </AppText>
                {status.personal.username ? (
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    @{status.personal.username}
                  </AppText>
                ) : null}
                <Badge label={agencyName} tone="accent" />
              </View>
            </View>

            {status.login_email ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.md,
                  backgroundColor: AGENCY.glass,
                  borderWidth: 1,
                  borderColor: AGENCY.hairline,
                }}
              >
                <Ionicons name="mail-outline" size={16} color={colors.accent} />
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <AppText variant="small" color={colors.muted}>
                    {t('agency.personal.loginEmail')}
                  </AppText>
                  <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {status.login_email}
                  </AppText>
                </View>
              </View>
            ) : null}

            <AppText variant="small" color={colors.textSecondary}>
              {t('agency.personal.loginNote')}
            </AppText>

            {formError ? (
              <AppText variant="caption" color={colors.danger}>
                {t(formError)}
              </AppText>
            ) : null}

            <Button
              label={t('agency.personal.switch')}
              onPress={() => void handleSwitchToPersonal()}
              loading={switching}
              disabled={switching}
            />
          </>
        ) : (
          <>
            <View style={{ alignItems: 'center', gap: spacing.sm }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(avatarUrl ? 'profile.avatar.change' : 'profile.avatar.ctaButton')}
                disabled={avatarBusy}
                onPress={() => void handlePickAvatar()}
                style={({ pressed }) => ({ opacity: pressed || avatarBusy ? 0.8 : 1 })}
              >
                <LinearGradient
                  colors={['#FF2D9F', '#7C3AED']}
                  style={{ width: 96, height: 96, borderRadius: 48, padding: 2 }}
                >
                  <View
                    style={{
                      flex: 1,
                      borderRadius: 46,
                      overflow: 'hidden',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#1B0E31',
                    }}
                  >
                    {avatarUrl ? (
                      <Image
                        source={{ uri: avatarUrl }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons name="person-outline" size={38} color="rgba(255,255,255,0.6)" />
                    )}
                    {avatarBusy ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: 'rgba(11,6,22,0.55)',
                        }}
                      >
                        <ActivityIndicator color="#FFFFFF" />
                      </View>
                    ) : null}
                  </View>
                </LinearGradient>
                <View
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    right: isRTL ? undefined : -2,
                    left: isRTL ? -2 : undefined,
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.primary,
                    borderWidth: 2,
                    borderColor: '#1B0E31',
                  }}
                >
                  <Ionicons name="camera" size={15} color="#FFFFFF" />
                </View>
              </Pressable>
              <AppText variant="caption" color={colors.text}>
                {t(avatarUrl ? 'profile.avatar.change' : 'profile.avatar.ctaButton')}
              </AppText>
              {avatarError ? (
                <AppText variant="small" color={colors.danger}>
                  {t(avatarError)}
                </AppText>
              ) : (
                <AppText variant="small" color={colors.muted}>
                  {t('profile.avatar.hint')}
                </AppText>
              )}
            </View>

            <PersonalField
              label={t('agency.personal.nameLabel')}
              icon="person-outline"
              value={fullName}
              onChangeText={(value) => {
                setFullName(value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder={t('agency.personal.namePlaceholder')}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              maxLength={80}
              error={errors.name ? t(errors.name) : undefined}
            />

            <BirthDateField
              variant="glass"
              valueISO={birthDate}
              onChange={(iso) => {
                setBirthDate(iso);
                if (errors.birth) setErrors((prev) => ({ ...prev, birth: undefined }));
              }}
              error={errors.birth ? t(errors.birth) : undefined}
            />

            <View style={{ gap: 4 }}>
              <GenderSelector
                variant="glass"
                required
                showEncouragement={false}
                value={gender}
                onChange={(value) => {
                  setGender(value);
                  if (errors.gender) setErrors((prev) => ({ ...prev, gender: undefined }));
                }}
              />
              {errors.gender ? (
                <AppText variant="caption" color={colors.danger} style={{ marginLeft: 2 }}>
                  {t(errors.gender)}
                </AppText>
              ) : null}
            </View>

            <PersonalField
              label={t('auth.register.password')}
              icon="lock-closed-outline"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder={t('agency.login.password')}
              secureToggle
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              maxLength={72}
              error={errors.password ? t(errors.password) : undefined}
            />
            {!errors.password ? (
              <AppText variant="small" color={colors.muted} style={{ marginTop: -6 }}>
                {t('validation.password')}
              </AppText>
            ) : null}

            {formError ? (
              <AppText variant="caption" color={colors.danger}>
                {t(formError)}
              </AppText>
            ) : null}

            <Button
              label={t('agency.personal.submit')}
              onPress={() => void handleCreate()}
              loading={submitting}
              disabled={submitting || avatarBusy}
              pill
            />
          </>
        )}
      </LinearGradient>
    </View>
  );
}
