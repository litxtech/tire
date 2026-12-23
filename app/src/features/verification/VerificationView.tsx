import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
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
import { pickKycImage, uploadKycDocument, type KycFile, type KycImageSource } from '@/features/earnings/kycDocuments';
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

    setUploadingKind(kind);
    try {
      await uploadKycDocument(kind, file);
      setDocuments(await fetchKycDocuments());
    } catch (err) {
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
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
        </View>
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
              return (
                <View
                  key={kind}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    backgroundColor: colors.surface,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  }}
                >
                  <Ionicons
                    name={doc ? 'checkmark-circle' : 'ellipse-outline'}
                    size={18}
                    color={doc ? colors.success : colors.muted}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="caption">{t(DOC_LABEL_KEYS[kind])}</AppText>
                    {doc ? (
                      <AppText variant="small" color={colors.muted}>
                        {t('earnings.kyc.uploadedAt')} ·{' '}
                        {formatDateTime(doc.uploadedAt, locale)}
                      </AppText>
                    ) : null}
                  </View>
                  {canEditDocs ? (
                    busy ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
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
                    )
                  ) : null}
                </View>
              );
            })}

            {uploadingKind ? (
              <AppText variant="small" color={colors.muted}>
                {t('earnings.kyc.uploading')}
              </AppText>
            ) : null}

            {canSubmit && !allDocsUploaded ? (
              <Notice tone="info" message={t('earnings.kyc.documentsRequired')} />
            ) : null}
          </View>
        ) : null}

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
    </Screen>
  );
}
