import { FeatureGuard, useFeature } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CountryPicker } from '@/features/countries/CountryPicker';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import {
  CRYPTO_ASSETS,
  CRYPTO_ASSET_KEYS,
  CRYPTO_NETWORKS,
  CRYPTO_NETWORK_KEYS,
  isCryptoAddressPlausible,
  normalizeCryptoAddress,
} from '@/features/earnings/crypto';
import type { CryptoAsset, CryptoNetwork } from '@/features/earnings/types';
import { useKeyboardReveal } from '@/features/forms/useKeyboardReveal';
import {
  deletePublisherPhoto,
  fetchPublisherState,
  submitPublisherApplication,
  withdrawPublisherApplication,
} from '@/features/publisher/api';
import { conditionText, PUBLISHER_STATUS_KEYS, PUBLISHER_STATUS_TONES, statusExplanation } from '@/features/publisher/labels';
import {
  pickPublisherPhoto,
  publisherPhotoUrl,
  removePublisherPhotoObject,
  uploadPublisherPhoto,
} from '@/features/publisher/photos';
import type { PublisherPhoto, PublisherState } from '@/features/publisher/types';
import { DataError } from '@/services/dataErrors';
import { useI18n, type TranslationKey } from '@/i18n';

type IconName = keyof typeof Ionicons.glyphMap;

const CONDITION_ICONS: Record<string, IconName> = {
  availability: 'time-outline',
  respect: 'heart-outline',
  own_photos: 'person-circle-outline',
  accurate_payout: 'wallet-outline',
  no_off_platform: 'shield-checkmark-outline',
  schedule_notice: 'calendar-outline',
};

function conditionIcon(code: string): IconName {
  return CONDITION_ICONS[code] ?? 'checkmark-circle-outline';
}

export default function PublisherScreen() {
  return (
    <FeatureGuard feature="publisher.screen" fallback="/settings">
      <PublisherScreenInner />
    </FeatureGuard>
  );
}

function PublisherScreenInner() {
  const { t, language, formatDateTime } = useI18n();
  const payoutsOn = useFeature('publisher.payouts');
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const keyboard = useKeyboardReveal();

  const [state, setState] = useState<PublisherState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState<'idle' | 'draft' | 'submit'>('idle');
  const [uploading, setUploading] = useState(false);

  // Form alanları
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [countryOpen, setCountryOpen] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [asset, setAsset] = useState<CryptoAsset>('usdt');
  const [network, setNetwork] = useState<CryptoNetwork>('tron');
  const [address, setAddress] = useState('');
  const [about, setAbout] = useState('');
  const [accepted, setAccepted] = useState<string[]>([]);
  const [terms, setTerms] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [prefilled, setPrefilled] = useState(false);

  const applyState = useCallback((next: PublisherState) => {
    setState(next);
    const assets = next.payoutOptions.assets;
    const networks = next.payoutOptions.networks;
    if (assets.length && !assets.includes(asset)) setAsset(assets[0]);
    if (networks.length && !networks.includes(network)) setNetwork(networks[0]);
    const app = next.application;
    if (app && !prefilled) {
      setPrefilled(true);
      if (app.countryCode) setCountryCode(app.countryCode);
      if (app.contactEmail) setContactEmail(app.contactEmail);
      if (app.payoutAsset) setAsset(app.payoutAsset);
      if (app.payoutNetwork) setNetwork(app.payoutNetwork);
      if (app.about) setAbout(app.about);
      setAccepted(app.acceptedConditions ?? []);
      setTerms(Boolean(app.submittedAt));
    }
  }, [asset, network, prefilled]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await fetchPublisherState();
      applyState(next);
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [applyState]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, load])
  );

  // İmzalı bağlantılar kısa ömürlüdür; liste yenilendiğinde tazeledik.
  useEffect(() => {
    const paths = (state?.photos ?? []).map((photo) => photo.path);
    if (!paths.length) return;
    let cancelled = false;
    void Promise.all(paths.map(async (path) => [path, await publisherPhotoUrl(path)] as const))
      .then((entries) => {
        if (cancelled) return;
        setPhotoUrls((prev) => {
          const next = { ...prev };
          for (const [path, url] of entries) if (url) next[path] = url;
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [state?.photos]);

  const requiredCodes = useMemo(
    () => (state?.conditions ?? []).filter((condition) => condition.required).map((condition) => condition.code),
    [state?.conditions]
  );

  const photos = state?.photos ?? [];
  const requiredPhotos = state?.requiredPhotos ?? 5;
  const application = state?.application ?? null;
  const status = application?.status ?? null;
  const editable =
    !status || status === 'draft' || status === 'rejected' || status === 'withdrawn';
  const missingConditions = requiredCodes.filter((code) => !accepted.includes(code));
  const addressPlausible = address.trim()
    ? isCryptoAddressPlausible(asset, network, normalizeCryptoAddress(address))
    : false;
  const canSubmit =
    Boolean(countryCode) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail.trim()) &&
    addressPlausible &&
    missingConditions.length === 0 &&
    terms &&
    photos.length >= requiredPhotos;

  async function refresh() {
    try {
      applyState(await fetchPublisherState());
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    }
  }

  async function addPhoto() {
    if (!editable) return;
    setError(null);
    setUploading(true);
    try {
      const picked = await pickPublisherPhoto('library');
      if (!picked) return;
      await uploadPublisherPhoto(picked);
      await refresh();
      setNotice('publisher.photoAdded');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.photoUpload');
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto(photo: PublisherPhoto) {
    setError(null);
    setUploading(true);
    try {
      await deletePublisherPhoto(photo.id);
      await removePublisherPhotoObject(photo.path);
      await refresh();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.photoDelete');
    } finally {
      setUploading(false);
    }
  }

  async function send(submit: boolean) {
    setError(null);
    setNotice(null);
    if (submit && !canSubmit) {
      setError(
        photos.length < requiredPhotos
          ? 'publisher.error.photosRequired'
          : missingConditions.length
            ? 'publisher.error.conditionsRequired'
            : !terms
              ? 'publisher.error.termsRequired'
              : !addressPlausible
                ? 'publisher.error.walletAddress'
                : 'publisher.error.country'
      );
      return;
    }
    setBusy(submit ? 'submit' : 'draft');
    try {
      await submitPublisherApplication({
        countryCode,
        contactEmail,
        payoutAsset: asset,
        payoutNetwork: network,
        payoutAddress: address,
        about,
        acceptedConditions: accepted,
        termsAccepted: terms,
        submit,
      });
      setNotice(submit ? 'publisher.submitted' : 'publisher.draftSaved');
      await refresh();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.submit');
    } finally {
      setBusy('idle');
    }
  }

  async function withdraw() {
    setError(null);
    try {
      await withdrawPublisherApplication();
      setNotice('publisher.withdrawn');
      await refresh();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.withdraw');
    }
  }

  if (authLoading || loading) {
    return (
      <Screen scroll>
        <BackHeader title={t('publisher.title')} fallbackHref="/settings" />
        <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
          {[112, 176, 144].map((height) => (
            <View key={height} style={{ height, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          ))}
        </View>
      </Screen>
    );
  }

  if (!state) {
    return (
      <Screen scroll>
        <BackHeader title={t('publisher.title')} fallbackHref="/settings" />
        <Notice tone="error" message={t(loadError ?? 'errors.loadFailed')} />
        <Button label={t('common.retry')} variant="secondary" onPress={load} style={{ marginTop: spacing.md }} />
      </Screen>
    );
  }

  const statusKey = status ? PUBLISHER_STATUS_KEYS[status] : null;
  const helpKey = status ? statusExplanation(status, photos.length, requiredPhotos) : null;
  const walletMinor = state.wallet.availableMinor;
  const selectedCountry = countryCode ? getCountry(countryCode) : null;

  return (
    <Screen
      scroll
      scrollRef={keyboard.scrollRef}
      onScroll={keyboard.onScroll}
      style={keyboard.contentStyle}
      keyboardDismissMode="none"
    >
      <BackHeader title={t('publisher.title')} subtitle={t('publisher.subtitle')} fallbackHref="/settings" />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button label={t('common.retry')} variant="secondary" onPress={load} />
        </>
      ) : null}
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {!state.applicationsOpen && editable ? (
        <Notice tone="info" message={t('publisher.closedNotice')} />
      ) : null}

      {statusKey ? (
        <Card style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="heading">{t('publisher.myApplication')}</AppText>
            <Badge label={t(statusKey)} tone={status ? PUBLISHER_STATUS_TONES[status] : 'neutral'} />
          </View>
          {helpKey ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {t(helpKey)}
            </AppText>
          ) : null}
          {application?.submittedAt ? (
            <AppText variant="caption" color={colors.muted}>
              {t('publisher.submittedAt', { date: formatDateTime(application.submittedAt) })}
            </AppText>
          ) : null}
          {application?.decisionNote ? (
            <View style={{ gap: 2 }}>
              <AppText variant="caption" color={colors.muted}>
                {t('publisher.decisionNote')}
              </AppText>
              <AppText variant="body">{application.decisionNote}</AppText>
            </View>
          ) : null}
          {status === 'approved' && payoutsOn ? (
            <Button
              label={t('publisher.openPayouts')}
              variant="secondary"
              onPress={() => router.push('/publisher/payouts')}
              style={{ marginTop: spacing.xs }}
            />
          ) : null}
          {(status === 'submitted' || status === 'under_review') ? (
            <Button
              label={t('publisher.withdraw')}
              variant="danger"
              onPress={withdraw}
              style={{ marginTop: spacing.xs }}
            />
          ) : null}
        </Card>
      ) : null}

      {walletMinor > 0 ? (
        <Card style={{ gap: 2 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('publisher.walletLabel')}
          </AppText>
          <AppText variant="title">{`$${(walletMinor / 100).toFixed(2)}`}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('publisher.walletHint')}
          </AppText>
        </Card>
      ) : null}

      {/* 1) Çalışma şartları */}
      <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="document-text-outline" size={18} color={colors.accent} />
          <AppText variant="heading">{t('publisher.conditionsTitle')}</AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('publisher.conditionsIntro')}
        </AppText>
        <View style={{ gap: spacing.sm }}>
          {state.conditions.map((condition) => {
            const checked = accepted.includes(condition.code);
            return (
              <Pressable
                key={condition.code}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() =>
                  setAccepted((prev) =>
                    prev.includes(condition.code)
                      ? prev.filter((code) => code !== condition.code)
                      : [...prev, condition.code]
                  )
                }
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    gap: spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: checked ? colors.accent : colors.border,
                    backgroundColor: checked ? colors.accentSoft : colors.surface,
                    alignItems: 'flex-start',
                  },
                  pressed ? { opacity: 0.85 } : null,
                ]}
              >
                <Ionicons
                  name={conditionIcon(condition.code)}
                  size={18}
                  color={colors.accent}
                  style={{ marginTop: 2, width: 22, textAlign: 'center' }}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body">{conditionText(condition, language)}</AppText>
                  {condition.required ? (
                    <AppText variant="caption" color={colors.muted}>
                      {t('publisher.requiredCondition')}
                    </AppText>
                  ) : null}
                </View>
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={checked ? colors.accent : colors.muted}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 2) Fotoğraflar */}
      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="images-outline" size={18} color={colors.accent} />
          <AppText variant="heading">{t('publisher.photosTitle')}</AppText>
          <View style={{ flex: 1 }} />
          <AppText variant="caption" color={photos.length >= requiredPhotos ? colors.success : colors.textSecondary}>
            {t('publisher.photoCounter', { count: photos.length, total: requiredPhotos })}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('publisher.photosHint')}
        </AppText>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
          }}
        >
          {Array.from({ length: Math.max(requiredPhotos, photos.length) }).map((_, index) => {
            const photo = photos[index];
            const slot = (
              <View
                key={photo?.id ?? `slot-${index}`}
                style={{
                  width: 96,
                  height: 120,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderStyle: photo ? 'solid' : 'dashed',
                  borderColor: photo ? colors.border : colors.muted,
                  backgroundColor: colors.surface,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {photo ? (
                  <>
                    {photoUrls[photo.path] ? (
                      <Image
                        source={{ uri: photoUrls[photo.path] }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={150}
                      />
                    ) : (
                      <ActivityIndicator color={colors.accent} />
                    )}
                    <View
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        backgroundColor: colors.background,
                        borderRadius: radius.full,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                      }}
                    >
                      <AppText variant="caption" color={colors.textSecondary}>
                        {index + 1}
                      </AppText>
                    </View>
                  </>
                ) : (
                  <Ionicons name="add" size={24} color={colors.muted} />
                )}
              </View>
            );
            if (photo) {
              return editable ? (
                <Pressable
                  key={photo.id}
                  accessibilityRole="button"
                  onPress={() => removePhoto(photo)}
                  style={{ width: 96, height: 120 }}
                >
                  {slot}
                </Pressable>
              ) : (
                slot
              );
            }
            return editable ? (
              <Pressable
                key={`slot-${index}`}
                accessibilityRole="button"
                onPress={addPhoto}
                disabled={uploading || !state.applicationsOpen}
                style={{ width: 96, height: 120, opacity: uploading ? 0.5 : 1 }}
              >
                {slot}
              </Pressable>
            ) : null;
          })}
        </View>
        {uploading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <ActivityIndicator color={colors.accent} />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('publisher.photoUploading')}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* 3) Kripto ödeme bilgileri */}
      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Ionicons name="logo-bitcoin" size={18} color={colors.accent} />
          <AppText variant="heading">{t('publisher.payoutTitle')}</AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('publisher.payoutHint')}
        </AppText>

        <Pressable
          accessibilityRole="button"
          onPress={() => editable && setCountryOpen(true)}
          style={({ pressed }) => [
            {
              minHeight: 56,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              paddingHorizontal: spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
            },
            pressed ? { opacity: 0.8 } : null,
          ]}
        >
          <AppText variant="body" style={{ flex: 1 }}>
            {countryCode
              ? `${flagEmoji(countryCode)} ${selectedCountry ? countryName(selectedCountry, language) : countryCode}`
              : t('publisher.countryPlaceholder')}
          </AppText>
          <Ionicons name="chevron-down" size={16} color={colors.muted} />
        </Pressable>

        <Input
          label={t('publisher.emailLabel')}
          value={contactEmail}
          onChangeText={setContactEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder={t('publisher.emailPlaceholder')}
          editable={editable}
        />

        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('publisher.assetLabel')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {(state.payoutOptions.assets.length ? state.payoutOptions.assets : CRYPTO_ASSETS).map((option) => {
              const active = asset === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  onPress={() => editable && setAsset(option)}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? colors.accentSoft : colors.background,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="caption" color={active ? colors.accent : colors.textSecondary}>
                    {t(CRYPTO_ASSET_KEYS[option])}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('publisher.networkLabel')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {(state.payoutOptions.networks.length ? state.payoutOptions.networks : CRYPTO_NETWORKS).map(
              (option) => {
                const active = network === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    onPress={() => editable && setNetwork(option)}
                    style={{
                      flex: 1,
                      height: 44,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.background,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText numberOfLines={1} variant="caption" color={active ? colors.accent : colors.textSecondary}>
                      {t(CRYPTO_NETWORK_KEYS[option])}
                    </AppText>
                  </Pressable>
                );
              }
            )}
          </View>
        </View>

        <Input
          label={t('publisher.addressLabel')}
          value={address}
          onChangeText={setAddress}
          autoCapitalize="characters"
          autoCorrect={false}
          multiline={false}
          placeholder={t('publisher.addressPlaceholder')}
          editable={editable}
        />
        {address.trim() && !addressPlausible ? (
          <AppText variant="caption" color={colors.danger}>
            {t('publisher.addressFormat')}
          </AppText>
        ) : null}
        {!address.trim() && application?.payoutAddressMasked ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('publisher.savedAddress', { address: application.payoutAddressMasked })}
          </AppText>
        ) : null}

        <Input
          label={t('publisher.aboutLabel')}
          value={about}
          onChangeText={setAbout}
          multiline
          numberOfLines={4}
          placeholder={t('publisher.aboutPlaceholder')}
          editable={editable}
          style={{ height: 104, textAlignVertical: 'top' }}
        />
      </View>

      {/* 4) Onay ve gönderim */}
      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <Checkbox
          checked={terms}
          disabled={!editable}
          onToggle={() => setTerms((prev) => !prev)}
          label={t('publisher.termsNote')}
        />

        <Button
          label={t('publisher.submit')}
          onPress={() => send(true)}
          loading={busy === 'submit'}
          disabled={busy !== 'idle' || !state.applicationsOpen || !editable}
        />
        <Button
          label={t('publisher.saveDraft')}
          variant="secondary"
          onPress={() => send(false)}
          loading={busy === 'draft'}
          disabled={busy !== 'idle' || !editable}
        />
        {!editable ? (
          <AppText variant="caption" color={colors.muted}>
            {t('publisher.readOnlyNotice')}
          </AppText>
        ) : null}
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <Notice tone="info" message={t('publisher.privacyNote')} />
      </View>
      <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.sm }}>
        {t('publisher.conditionVersion', { version: state.conditionVersion })}
      </AppText>

      <CountryPicker
        visible={countryOpen}
        selectedCode={countryCode}
        onClose={() => setCountryOpen(false)}
        onSelect={(country) => {
          setCountryCode(country.code);
          setCountryOpen(false);
        }}
      />
    </Screen>
  );
}
