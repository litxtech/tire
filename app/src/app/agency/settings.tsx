import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ApiError } from '@/services/errors';
import { AppText, BackHeader, Button, Card, Checkbox, Input, Notice, Screen } from '@/features/agency/shell';
import { colors, radius, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencySettings, updateAgencySettings } from '@/features/agency/api';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_STATUS_KEYS, AGENCY_STATUS_TONES, VERIFICATION_STATUS_KEYS, VERIFICATION_STATUS_TONES } from '@/features/agency/labels';
import { EmptyState, ErrorBlock, LoadingBlock, PillButton, SectionHeader, StatusBadge } from '@/features/agency/ui';
import { AvatarPickError, pickAvatar, pickCover } from '@/features/profile/avatar';
import { deleteAvatarObject } from '@/features/profile/api';
import { uploadMedia } from '@/features/media/upload';
import { DataError } from '@/services/dataErrors';
import { useAuth } from '@/contexts/AuthContext';

const MAX_HIGHLIGHTS = 8;
const HIGHLIGHT_LABEL = 40;
const HIGHLIGHT_VALUE = 120;
const PUBLIC_BIO_MAX = 300;

interface HighlightDraft {
  label: string;
  value: string;
}

const VISIBILITY_FLAGS = [
  'listing_enabled',
  'applications_open',
  'show_team',
  'show_rates',
  'show_volume',
] as const;
type VisibilityFlag = (typeof VISIBILITY_FLAGS)[number];

const VISIBILITY_KEYS: Record<VisibilityFlag, TranslationKey> = {
  listing_enabled: 'agencyJoin.visibilityListing',
  applications_open: 'agencyJoin.visibilityApplications',
  show_team: 'agencyJoin.visibilityTeam',
  show_rates: 'agencyJoin.visibilityRates',
  show_volume: 'agencyJoin.visibilityVolume',
};

function imageErrorKey(err: unknown): TranslationKey {
  if (err instanceof AvatarPickError) {
    return err.code === 'permission'
      ? 'profile.avatar.permission'
      : err.code === 'size'
        ? 'errors.fileTooLarge'
        : 'errors.fileType';
  }
  if (err instanceof DataError) return err.messageKey;
  if (err instanceof ApiError) return 'errors.uploadFailed';
  return 'agency.errors.generic';
}

export default function AgencySettingsScreen() {
  return (
    <FeatureGuard feature="agency.settings">
      <AgencySettingsScreenInner />
    </FeatureGuard>
  );
}

function AgencySettingsScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencySettings(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [description, setDescription] = useState('');
  const [publicBio, setPublicBio] = useState('');
  const [website, setWebsite] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [logo, setLogo] = useState('');
  const [cover, setCover] = useState('');
  // R2 nesne anahtarları sunucudan gelir; görsel değişince eski nesne silinir.
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [coverKey, setCoverKey] = useState<string | null>(null);
  const [countries, setCountries] = useState('');
  const [language, setLanguage] = useState('');
  const [highlights, setHighlights] = useState<HighlightDraft[]>([]);
  const [flags, setFlags] = useState<Record<VisibilityFlag, boolean>>({
    listing_enabled: true,
    applications_open: true,
    show_team: true,
    show_rates: true,
    show_volume: true,
  });
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState<'logo' | 'cover' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    const agency = data.agency;
    const timer = setTimeout(() => {
      setName(agency.name ?? '');
      setLegalName(agency.legal_name ?? '');
      setDescription(agency.description ?? '');
      setPublicBio(agency.public_bio ?? '');
      setWebsite(agency.website_url ?? '');
      setEmail(agency.contact_email ?? '');
      setPhone(agency.contact_phone ?? '');
      setLogo(agency.logo_url ?? '');
      setCover(agency.cover_url ?? '');
      setLogoKey(agency.logo_key ?? null);
      setCoverKey(agency.cover_key ?? null);
      setCountries((agency.operating_countries ?? []).join(', '));
      setLanguage(agency.primary_language ?? '');
      setHighlights((agency.highlights ?? []).slice(0, MAX_HIGHLIGHTS).map((item) => ({
        label: item.label ?? '',
        value: item.value ?? '',
      })));
      setFlags({
        listing_enabled: agency.listing_enabled !== false,
        applications_open: agency.applications_open !== false,
        show_team: agency.show_team !== false,
        show_rates: agency.show_rates !== false,
        show_volume: agency.show_volume !== false,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [data]);

  const save = async () => {
    if (!agencyId) return;
    if (name.trim().length < 2 || name.trim().length > 120) {
      setFormError(t('agency.errors.invalidName'));
      return;
    }
    const codes = countries
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);
    if (codes.some((code) => !/^[A-Z]{2}$/.test(code))) {
      setFormError(t('agency.errors.invalidCountry'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await updateAgencySettings(agencyId, {
        name: name.trim(),
        legal_name: legalName.trim(),
        description: description.trim(),
        public_bio: publicBio.trim(),
        website_url: website.trim(),
        contact_email: email.trim(),
        contact_phone: phone.trim(),
        operating_countries: codes.length > 0 ? codes : [data?.agency.country_code ?? 'US'],
        primary_language: language.trim(),
        highlights: highlights
          .map((item) => ({
            label: item.label.trim().slice(0, HIGHLIGHT_LABEL),
            value: item.value.trim().slice(0, HIGHLIGHT_VALUE),
          }))
          .filter((item) => item.label && item.value),
        ...flags,
      });
      setNotice(t('agency.settings.saved'));
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Kapak/logo seçimi anında kaydedilir: yüklenen nesnenin adresi ajans
   * satırına yazılır, eski R2 nesnesi silinir. Böylece yarım kalan metin
   * taslağı bile görseli kaybetmez.
   */
  const pickImage = async (kind: 'logo' | 'cover') => {
    if (!agencyId || !user) return;
    setImageBusy(kind);
    setFormError(null);
    setNotice(null);
    const previousKey = kind === 'logo' ? logoKey : coverKey;
    let uploadedKey: string | null = null;
    try {
      const picked = kind === 'logo' ? await pickAvatar() : await pickCover();
      if (picked.status === 'cancelled') return;
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      uploadedKey = uploaded.key;
      await updateAgencySettings(agencyId, {
        [`${kind}_url`]: uploaded.url,
        [`${kind}_key`]: uploaded.key,
      });
      if (kind === 'logo') {
        setLogo(uploaded.url);
        setLogoKey(uploaded.key);
      } else {
        setCover(uploaded.url);
        setCoverKey(uploaded.key);
      }
      uploadedKey = null;
      if (previousKey) deleteAvatarObject(previousKey).catch(() => undefined);
      setNotice(t(kind === 'logo' ? 'agencyJoin.logoUploaded' : 'agencyJoin.coverUploaded'));
      await reload();
    } catch (err) {
      // Yazım başarısız olduysa yetim kalmasın: yeni nesneyi geri al.
      if (uploadedKey) deleteAvatarObject(uploadedKey).catch(() => undefined);
      setFormError(t(imageErrorKey(err)));
    } finally {
      setImageBusy(null);
    }
  };

  const clearImage = async (kind: 'logo' | 'cover') => {
    if (!agencyId) return;
    setImageBusy(kind);
    setFormError(null);
    const staleKey = kind === 'logo' ? logoKey : coverKey;
    try {
      await updateAgencySettings(agencyId, { [`${kind}_url`]: '', [`${kind}_key`]: '' });
      if (staleKey) deleteAvatarObject(staleKey).catch(() => undefined);
      if (kind === 'logo') {
        setLogo('');
        setLogoKey(null);
      } else {
        setCover('');
        setCoverKey(null);
      }
      setNotice(t('agencyJoin.imageRemoved'));
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setImageBusy(null);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewSettings) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  const editable = capabilities.manageSettings;
  const identityUsername = data?.agency.identity_username ?? null;
  const identityUserId = data?.agency.agency_user_id ?? null;

  return (
    <Screen scroll>
      <BackHeader title={t('agency.settings.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.settings.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {formError ? <Notice tone="error" message={formError} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
              <StatusBadge status={data.agency.status} keys={AGENCY_STATUS_KEYS} tones={AGENCY_STATUS_TONES} />
              <StatusBadge
                status={data.agency.verification_status}
                keys={VERIFICATION_STATUS_KEYS}
                tones={VERIFICATION_STATUS_TONES}
              />
            </View>
            {!editable ? <Notice tone="info" message={t('agency.settings.onlyOwners')} /> : null}

            {identityUsername ? (
              <Card style={{ gap: spacing.sm }}>
                <AppText variant="caption" color={colors.muted}>
                  {t('agencyJoin.publicProfileTitle')}
                </AppText>
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  @{identityUsername}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agencyJoin.publicProfileBody')}
                </AppText>
                <PillButton
                  label={t('agencyJoin.viewPublicProfile')}
                  icon="open-outline"
                  onPress={() =>
                    router.push({
                      pathname: '/u/[username]',
                      params: { username: identityUsername, id: identityUserId ?? undefined },
                    })
                  }
                />
              </Card>
            ) : null}

            <SectionHeader icon="image-outline" title={t('agencyJoin.imagesTitle')} />
            <AppText variant="caption" color={colors.muted}>
              {t('agencyJoin.imagesHint')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap', rowGap: spacing.md }}>
              <ImagePicker
                label={t('agencyJoin.logo')}
                uri={logo}
                fallback="business-outline"
                round
                busy={imageBusy === 'logo'}
                editable={editable}
                onPick={() => void pickImage('logo')}
                onClear={logo ? () => void clearImage('logo') : undefined}
              />
              <ImagePicker
                label={t('agencyJoin.cover')}
                uri={cover}
                fallback="image-outline"
                busy={imageBusy === 'cover'}
                editable={editable}
                onPick={() => void pickImage('cover')}
                onClear={cover ? () => void clearImage('cover') : undefined}
              />
            </View>

            <Input label={t('agency.settings.name')} value={name} onChangeText={setName} editable={editable} />
            <Input label={t('agency.settings.legalName')} value={legalName} onChangeText={setLegalName} editable={editable} />
            <Input
              label={t('agency.settings.description')}
              value={description}
              onChangeText={setDescription}
              editable={editable}
              multiline
              style={{ height: 96, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
            <Input
              label={t('agencyJoin.publicBio')}
              value={publicBio}
              onChangeText={setPublicBio}
              editable={editable}
              multiline
              maxLength={PUBLIC_BIO_MAX}
              style={{ height: 84, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
            <AppText variant="caption" color={colors.muted}>
              {t('agencyJoin.publicBioHint', { max: PUBLIC_BIO_MAX, left: PUBLIC_BIO_MAX - publicBio.length })}
            </AppText>
            <Input
              label={t('agency.settings.website')}
              value={website}
              onChangeText={setWebsite}
              autoCapitalize="none"
              keyboardType="url"
              editable={editable}
            />
            <Input
              label={t('agency.settings.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              editable={editable}
            />
            <Input
              label={t('agency.settings.phone')}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              editable={editable}
            />
            <Input
              label={t('agency.settings.countries')}
              value={countries}
              onChangeText={setCountries}
              autoCapitalize="characters"
              placeholder="US, TR, DE"
              editable={editable}
            />
            <Input
              label={t('agency.settings.language')}
              value={language}
              onChangeText={setLanguage}
              autoCapitalize="none"
              maxLength={8}
              editable={editable}
            />

            <SectionHeader icon="sparkles-outline" title={t('agencyJoin.highlights')} />
            <AppText variant="caption" color={colors.muted}>
              {t('agencyJoin.highlightsHint', { max: MAX_HIGHLIGHTS })}
            </AppText>
            {highlights.map((item, index) => (
              <View key={`highlight-${index}`} style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Input
                      label={t('agencyJoin.highlightLabel')}
                      value={item.label}
                      onChangeText={(value) =>
                        setHighlights((prev) => prev.map((row, i) => (i === index ? { ...row, label: value } : row)))
                      }
                      editable={editable}
                      maxLength={HIGHLIGHT_LABEL}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Input
                      label={t('agencyJoin.highlightValue')}
                      value={item.value}
                      onChangeText={(value) =>
                        setHighlights((prev) => prev.map((row, i) => (i === index ? { ...row, value } : row)))
                      }
                      editable={editable}
                      maxLength={HIGHLIGHT_VALUE}
                    />
                  </View>
                  {editable ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('agencyJoin.highlightRemove')}
                      hitSlop={8}
                      onPress={() => setHighlights((prev) => prev.filter((_, i) => i !== index))}
                      style={({ pressed }) => ({
                        width: 34,
                        height: 34,
                        marginTop: 22,
                        borderRadius: radius.sm,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: pressed ? colors.surfaceStrong : 'transparent',
                      })}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
            {editable && highlights.length < MAX_HIGHLIGHTS ? (
              <PillButton
                label={t('agencyJoin.highlightAdd')}
                icon="add"
                onPress={() => setHighlights((prev) => [...prev, { label: '', value: '' }])}
                style={{ alignSelf: 'flex-start' }}
              />
            ) : null}

            <SectionHeader icon="eye-outline" title={t('agencyJoin.visibilityTitle')} />
            <Card style={{ gap: spacing.md }}>
              {VISIBILITY_FLAGS.map((flag) => (
                <Checkbox
                  key={flag}
                  checked={flags[flag]}
                  disabled={!editable}
                  onToggle={() => setFlags((prev) => ({ ...prev, [flag]: !prev[flag] }))}
                  label={t(VISIBILITY_KEYS[flag])}
                />
              ))}
              <AppText variant="caption" color={colors.muted}>
                {t('agencyJoin.visibilityHint')}
              </AppText>
            </Card>

            {editable ? (
              <Button
                label={t('agency.settings.save')}
                onPress={() => void save()}
                loading={busy}
                disabled={busy || imageBusy !== null}
              />
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

/** Ajans logosu/kapağı için dokunulabilir görsel kutusu. */
function ImagePicker({
  label,
  uri,
  fallback,
  round,
  busy,
  editable,
  onPick,
  onClear,
}: {
  label: string;
  uri: string;
  fallback: keyof typeof Ionicons.glyphMap;
  round?: boolean;
  busy: boolean;
  editable: boolean;
  onPick: () => void;
  onClear?: () => void;
}) {
  const { t } = useI18n();
  const box = round ? { width: 92, height: 92, borderRadius: radius.full } : { width: 196, height: 110, borderRadius: radius.md };
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!editable || busy}
        onPress={onPick}
        style={({ pressed }) => [
          box,
          {
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceStrong,
            opacity: !editable || busy ? 0.6 : pressed ? 0.85 : 1,
          },
        ]}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={140}
          />
        ) : (
          <Ionicons name={fallback} size={22} color={colors.muted} />
        )}
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            paddingVertical: 4,
            alignItems: 'center',
            backgroundColor: 'rgba(0,0,0,0.42)',
          }}
        >
          {busy ? (
            <AppText variant="small" color="#FFFFFF">
              {t('common.loading')}
            </AppText>
          ) : (
            <Ionicons name={uri ? 'pencil' : 'add'} size={14} color="#FFFFFF" />
          )}
        </View>
      </Pressable>
      {onClear && !busy ? (
        <PillButton
          label={t('agencyJoin.imageRemove')}
          icon="close-outline"
          tone="danger"
          onPress={onClear}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
    </View>
  );
}
