import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchKycDocuments,
  fetchKycVerification,
  submitKycRequest,
} from '@/features/earnings/api';
import { formatDateTime } from '@/features/earnings/format';
import {
  createKycPreviewUrl,
  pickKycImage,
  uploadKycDocument,
  type KycFile,
  type KycImageSource,
} from '@/features/earnings/kycDocuments';
import type {
  KycDocument,
  KycDocumentKind,
  KycStatus,
  KycVerification,
} from '@/features/earnings/types';
import { KycStatusBadge } from '@/features/earnings/ui';
import { GenderSelector } from '@/features/profile/components/GenderSelector';
import { fetchProfileGender } from '@/features/profile/api';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const REQUIRED_KINDS: KycDocumentKind[] = ['id_front', 'id_back', 'selfie'];

const DOC_LABEL_KEYS: Record<KycDocumentKind, TranslationKey> = {
  id_front: 'earnings.kyc.doc.idFront',
  id_back: 'earnings.kyc.doc.idBack',
  selfie: 'earnings.kyc.doc.selfie',
};

type GenderChoice = 'female' | 'male';

const PROFILE_BODY_KEYS: Partial<Record<KycStatus, TranslationKey>> = {
  required: 'verification.profile.requiredBody',
  pending: 'verification.profile.pendingBody',
  verified: 'verification.profile.verifiedBody',
};

function bodyKeyFor(status: KycStatus, scope: 'profile' | 'earnings'): TranslationKey {
  if (scope === 'profile' && PROFILE_BODY_KEYS[status]) {
    return PROFILE_BODY_KEYS[status] as TranslationKey;
  }
  switch (status) {
    case 'verified':
      return 'earnings.kyc.verifiedBody';
    case 'pending':
      return 'earnings.kyc.pendingBody';
    case 'rejected':
      return 'earnings.kyc.rejectedBody';
    case 'resubmission_required':
      return 'earnings.kyc.resubmissionBody';
    default:
      return 'earnings.kyc.requiredBody';
  }
}

interface VerificationViewProps {
  /** Giriş noktası: profil düzenleme veya cüzdan/çekim akışı. */
  scope: 'profile' | 'earnings';
}

/**
 * Kimlik doğrulama akışı: belge yükleme, zorunlu cinsiyet seçimi ve
 * yönetici incelemesi. Cinsiyet onaylanınca profil tikinin rengi belirlenir
 * ve ilk doğrulamada 100 coin ödülü sunucuda hesaba eklenir.
 */
function SourceButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'camera-outline' | 'images-outline';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: colors.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={colors.accent} />
    </Pressable>
  );
}

export function VerificationView({ scope }: VerificationViewProps) {
  const { t, locale } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [verification, setVerification] = useState<KycVerification | null>(null);
  const [documents, setDocuments] = useState<KycDocument[]>([]);
  const [gender, setGender] = useState<GenderChoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<KycDocumentKind | null>(null);
  /** Seçilen belgenin anında yerel önizlemesi (yükleme sürerken de görünür). */
  const [localPreviews, setLocalPreviews] = useState<Partial<Record<KycDocumentKind, string>>>({});
  /** Yüklenmiş belgelerin imzalı önizleme bağlantıları (storage_path → url). */
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const signedPathsRef = useRef<Set<string>>(new Set());
  /** Açık önizlemenin adresi; tam ekran yakınlaştırılabilir görüntüleyicide gösterilir. */
  const [previewOpen, setPreviewOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [verificationRow, docs, profileGender] = await Promise.all([
        fetchKycVerification(),
        fetchKycDocuments(),
        fetchProfileGender(user.id).catch(() => null),
      ]);
      setVerification(verificationRow);
      setDocuments(docs);
      setGender(
        verificationRow?.gender ??
          (profileGender === 'female' || profileGender === 'male' ? profileGender : null)
      );
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
    }, [user, load])
  );

  const latestDocs = useMemo(() => {
    const map: Partial<Record<KycDocumentKind, KycDocument>> = {};
    for (const doc of documents) {
      if (!map[doc.kind]) map[doc.kind] = doc;
    }
    return map;
  }, [documents]);

  // Yüklenmiş her zorunlu belge için kısa ömürlü imzalı önizleme bağlantısı.
  // Aynı yol için ikinci kez bağlantı istenmez; ekrandan çıkınca durur.
  useEffect(() => {
    const pending: KycDocument[] = [];
    for (const kind of REQUIRED_KINDS) {
      const doc = latestDocs[kind];
      if (doc?.storagePath && !signedPathsRef.current.has(doc.storagePath)) {
        pending.push(doc);
      }
    }
    if (pending.length === 0) return undefined;
    for (const doc of pending) signedPathsRef.current.add(doc.storagePath);
    let cancelled = false;
    void (async () => {
      const results = await Promise.all(
        pending.map(async (doc) => ({
          path: doc.storagePath,
          url: await createKycPreviewUrl(doc.storagePath, 3600),
        }))
      );
      if (cancelled) {
        for (const doc of pending) signedPathsRef.current.delete(doc.storagePath);
        return;
      }
      // Bağlantı üretilemeyen yol tekrar denenebilsin diye kümeden çıkarılır.
      for (const result of results) {
        if (!result.url) signedPathsRef.current.delete(result.path);
      }
      setPreviewUrls((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const result of results) {
          if (result.url && next[result.path] !== result.url) {
            next[result.path] = result.url;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [latestDocs]);

  async function handlePick(kind: KycDocumentKind, source: KycImageSource) {
    if (uploadingKind || submitting) return;
    setError(null);
    setNotice(null);

    let file: KycFile | null = null;
    try {
      file = await pickKycImage(kind, source);
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'earnings.kyc.uploadFailed');
      return;
    }
    if (!file) return;

    // Seçilen görsel beklemeden satırda görünür; yükleme sürerken kullanıcı
    // doğru belgeyi seçtiğini görür.
    setLocalPreviews((prev) => ({ ...prev, [kind]: file.uri }));
    setUploadingKind(kind);
    try {
      await uploadKycDocument(kind, file);
      setDocuments(await fetchKycDocuments());
    } catch (err) {
      // Yükleme başarısız olduysa yeni seçimin önizlemesi geri çekilir
      // (varsa eski yüklenmiş belge önizlemesi yerinde kalır).
      setLocalPreviews((prev) => {
        if (!prev[kind]) return prev;
        const next = { ...prev };
        delete next[kind];
        return next;
      });
      setError(err instanceof DataError ? err.messageKey : 'earnings.kyc.uploadFailed');
    } finally {
      setUploadingKind(null);
    }
  }

  async function handleSubmit() {
    if (!allDocsUploaded) {
      setError('earnings.kyc.documentsRequired');
      return;
    }
    if (!gender) {
      setError('verification.genderRequiredError');
      return;
    }
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await submitKycRequest(gender);
      setVerification(result);
      markProfileDirty();
      setNotice('earnings.kyc.submitted');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader
          title={t('earnings.kyc.title')}
          fallbackHref={scope === 'earnings' ? '/wallet' : '/profile/edit'}
        />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const status: KycStatus = verification?.status ?? 'required';
  const canSubmit = status === 'required' || status === 'rejected' || status === 'resubmission_required';

  const latestByKind: Partial<Record<KycDocumentKind, KycDocument>> = {};
  for (const doc of documents) {
    if (!latestByKind[doc.kind]) latestByKind[doc.kind] = doc;
  }
  const allDocsUploaded = REQUIRED_KINDS.every((kind) => Boolean(latestByKind[kind]));
  const canEditDocs = status !== 'verified';
  const showDocs = documents.length > 0 || status !== 'verified';

  const titleKey: TranslationKey =
    status === 'verified'
      ? 'earnings.kyc.verifiedTitle'
      : status === 'pending'
        ? 'earnings.kyc.pendingTitle'
        : status === 'rejected'
          ? 'earnings.kyc.rejectedTitle'
          : status === 'resubmission_required'
            ? 'earnings.kyc.resubmissionTitle'
            : 'earnings.kyc.requiredTitle';

  const bodyKey = bodyKeyFor(status, scope);

  const icon =
    status === 'verified'
      ? 'shield-checkmark'
      : status === 'rejected' || status === 'resubmission_required'
        ? 'alert-circle'
        : status === 'pending'
          ? 'time'
          : 'shield-outline';

  return (
    <Screen scroll>
      <BackHeader
        title={t('earnings.kyc.title')}
        fallbackHref={scope === 'earnings' ? '/wallet' : '/profile/edit'}
      />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={load}
            style={{ marginTop: spacing.md }}
          />
        </>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
        {scope === 'profile' ? t('verification.profile.subtitle') : t('earnings.kyc.subtitle')}
      </AppText>

      {scope !== 'profile' ? (
        <View
          style={{
            marginTop: spacing.sm,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            padding: spacing.md,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={15}
            color={colors.accent}
            style={{ marginTop: 1 }}
          />
          <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
            {t('earnings.kyc.withdrawPolicy')}
          </AppText>
        </View>
      ) : null}

      <View
        style={{
          marginTop: spacing.md,
          flexDirection: 'row',
          gap: spacing.md,
          alignItems: 'flex-start',
          backgroundColor: colors.accentSoft,
          borderRadius: radius.lg,
          padding: spacing.md,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={status === 'verified' ? 'ribbon' : 'ribbon-outline'}
            size={19}
            color={colors.accent}
          />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="heading" style={{ fontSize: 15 }}>
            {t('verification.rewardTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {status === 'verified'
              ? t('verification.rewardGranted')
              : t('verification.rewardBody')}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {t('verification.tickNote')}
          </AppText>
        </View>
      </View>

      <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('earnings.kyc.statusLabel')}
          </AppText>
          <KycStatusBadge status={status} />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor:
                status === 'verified'
                  ? colors.successSoft
                  : status === 'rejected' || status === 'resubmission_required'
                    ? colors.dangerSoft
                    : colors.warningSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={icon}
              size={20}
              color={
                status === 'verified'
                  ? colors.success
                  : status === 'rejected' || status === 'resubmission_required'
                    ? colors.danger
                    : colors.warning
              }
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="heading">{t(titleKey)}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t(bodyKey)}
            </AppText>
          </View>
        </View>

        {verification?.decisionReason &&
        (status === 'rejected' || status === 'resubmission_required') ? (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: spacing.md,
              gap: spacing.xs,
            }}
          >
            <AppText variant="small" color={colors.muted}>
              {t('earnings.kyc.reason')}
            </AppText>
            <AppText variant="caption">{verification.decisionReason}</AppText>
          </View>
        ) : null}

        {verification?.submittedAt ? (
          <AppText variant="small" color={colors.muted}>
            {t('earnings.withdrawal.requested')}:{' '}
            {formatDateTime(verification.submittedAt, locale)}
          </AppText>
        ) : null}

        {canSubmit ? (
          <View
            style={{
              gap: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              paddingTop: spacing.md,
            }}
          >
            <GenderSelector
              value={gender}
              onChange={(value) =>
                setGender(value === 'female' || value === 'male' ? value : null)
              }
              options={['female', 'male']}
              required
            />
            <AppText variant="small" color={colors.muted}>
              {t('verification.genderHint')}
            </AppText>
          </View>
        ) : null}

        {showDocs ? (
          <View
            style={{
              gap: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              paddingTop: spacing.md,
            }}
          >
            <AppText variant="caption" color={colors.textSecondary}>
              {t('earnings.kyc.documents')}
            </AppText>
            {canSubmit ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: spacing.xs,
                  backgroundColor: colors.accentSoft,
                  borderRadius: radius.md,
                  padding: spacing.sm,
                }}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={15}
                  color={colors.accent}
                  style={{ marginTop: 1 }}
                />
                <AppText variant="small" color={colors.accent} style={{ flex: 1 }}>
                  {t('verification.validDocsNote')}
                </AppText>
              </View>
            ) : null}
            {canSubmit ? (
              <AppText variant="small" color={colors.muted}>
                {t('earnings.kyc.documentsHint')}
              </AppText>
            ) : null}

            {REQUIRED_KINDS.map((kind) => {
              const doc = latestByKind[kind];
              const busy = uploadingKind === kind;
              const label = t(DOC_LABEL_KEYS[kind]);
              const placeholderIcon = kind === 'selfie' ? 'camera-outline' : 'images-outline';
              // Önizleme: taze seçim yerel dosyadan, yüklenmiş belge imzalı
              // bağlantıdan gösterilir; ikisi de yoksa simgeli yer tutucu çizilir.
              const previewUri = localPreviews[kind] ?? (doc ? previewUrls[doc.storagePath] : null) ?? null;
              return (
                <View
                  key={kind}
                  style={{
                    borderRadius: radius.lg,
                    overflow: 'hidden',
                    backgroundColor: colors.background,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Pressable
                    accessibilityRole={previewUri ? 'imagebutton' : undefined}
                    accessibilityLabel={previewUri ? label : undefined}
                    disabled={!previewUri || busy}
                    onPress={() => {
                      if (previewUri) setPreviewOpen(previewUri);
                    }}
                    style={{ height: previewUri ? 150 : 92, backgroundColor: colors.background }}
                  >
                    {previewUri ? (
                      <>
                        <Image
                          source={{ uri: previewUri }}
                          style={{ width: '100%', height: '100%' }}
                          contentFit="cover"
                          transition={140}
                        />
                        {/* Rozetler koyu daire üzerinde: her temada okunur kalır. */}
                        <View
                          style={{
                            position: 'absolute',
                            top: 10,
                            right: 10,
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: 'rgba(0,0,0,0.5)',
                          }}
                        >
                          <Ionicons
                            name={doc ? 'checkmark-circle' : 'ellipse-outline'}
                            size={17}
                            color={doc ? '#6EE7A0' : '#FFFFFF'}
                          />
                        </View>
                        {!busy ? (
                          <View
                            style={{
                              position: 'absolute',
                              bottom: 10,
                              right: 10,
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: 'rgba(0,0,0,0.55)',
                            }}
                          >
                            <Ionicons name="expand-outline" size={16} color="#FFFFFF" />
                          </View>
                        ) : null}
                        {busy ? (
                          <View
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              right: 0,
                              bottom: 0,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: 'rgba(0,0,0,0.45)',
                            }}
                          >
                            <ActivityIndicator color="#FFFFFF" />
                          </View>
                        ) : null}
                      </>
                    ) : (
                      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <View
                          style={{
                            width: 46,
                            height: 46,
                            borderRadius: 23,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: busy
                              ? colors.accentSoft
                              : doc
                                ? colors.successSoft
                                : colors.surface,
                          }}
                        >
                          {busy ? (
                            <ActivityIndicator size="small" color={colors.accent} />
                          ) : (
                            <Ionicons
                              name={doc ? 'checkmark-circle' : placeholderIcon}
                              size={22}
                              color={doc ? colors.success : colors.accent}
                            />
                          )}
                        </View>
                      </View>
                    )}
                  </Pressable>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 10,
                      backgroundColor: colors.surface,
                    }}
                  >
                    <View style={{ flex: 1, gap: 1 }}>
                      <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                        {label}
                      </AppText>
                      {busy ? (
                        <AppText variant="small" color={colors.muted}>
                          {t('earnings.kyc.uploading')}
                        </AppText>
                      ) : doc ? (
                        <AppText variant="small" color={colors.muted} numberOfLines={1}>
                          {t('earnings.kyc.uploadedAt')} · {formatDateTime(doc.uploadedAt, locale)}
                        </AppText>
                      ) : null}
                    </View>
                    {canEditDocs && !busy ? (
                      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                        {kind !== 'selfie' ? (
                          <SourceButton
                            icon="images-outline"
                            label={t('verification.sourceGallery')}
                            disabled={submitting || uploadingKind !== null}
                            onPress={() => void handlePick(kind, 'library')}
                          />
                        ) : null}
                        <SourceButton
                          icon="camera-outline"
                          label={t('verification.sourceCamera')}
                          disabled={submitting || uploadingKind !== null}
                          onPress={() => void handlePick(kind, 'camera')}
                        />
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}

            {canSubmit && !allDocsUploaded ? (
              <Notice tone="info" message={t('earnings.kyc.documentsRequired')} />
            ) : null}
          </View>
        ) : null}

        {notice ? <Notice tone="success" message={t(notice)} /> : null}
        {error ? <Notice tone="error" message={t(error)} /> : null}

        {canSubmit ? (
          <Button
            label={status === 'required' ? t('earnings.kyc.submit') : t('earnings.kyc.resubmit')}
            onPress={handleSubmit}
            loading={submitting}
            disabled={!allDocsUploaded || !gender || uploadingKind !== null}
          />
        ) : null}

        {scope === 'earnings' && status === 'verified' ? (
          <Button
            label={t('earnings.actions.withdraw')}
            variant="secondary"
            onPress={() => router.push('/earnings/withdraw')}
          />
        ) : null}
      </Card>

      <View
        style={{
          flexDirection: 'row',
          gap: spacing.sm,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          padding: spacing.md,
          marginTop: spacing.lg,
          marginBottom: spacing.xxl,
        }}
      >
        <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} style={{ marginTop: 1 }} />
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
          {t('earnings.kyc.providerNote')}
        </AppText>
      </View>

      {/* Belge önizlemesi: tam ekranda iki parmakla yakınlaştırılıp kaydırılabilir. */}
      <FullscreenImageModal
        visible={previewOpen !== null}
        uri={previewOpen}
        onClose={() => setPreviewOpen(null)}
      />
    </Screen>
  );
}
