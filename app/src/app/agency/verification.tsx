import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  fetchAgencyVerificationOverview,
  submitAgencyVerification,
} from '@/features/agency/api';
import {
  agencyDocumentSignedUrls,
  pickAgencyDocument,
  removeAgencyDocument,
  uploadAgencyDocument,
  type AgencyDocSource,
} from '@/features/agency/documents';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  AGENCY_STATUS_KEYS,
  AGENCY_STATUS_TONES,
  VERIFICATION_STATUS_KEYS,
} from '@/features/agency/labels';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';
import type {
  AgencyDocumentKind,
  AgencyDocumentRow,
  AgencyVerificationOverview,
} from '@/features/agency/types';
import { DataError } from '@/services/dataErrors';
import { useI18n, type TranslationKey } from '@/i18n';

/** Sunucu sözlüğüyle birebir; zorunlu türler listede önce gösterilir. */
const ALL_KINDS: AgencyDocumentKind[] = [
  'business_registration',
  'tax_document',
  'id_document',
  'proof_of_address',
  'website_screenshot',
  'contract',
  'other',
];

const KIND_LABEL_KEYS: Record<AgencyDocumentKind, TranslationKey> = {
  business_registration: 'agency.verification.docKind.business_registration',
  tax_document: 'agency.verification.docKind.tax_document',
  id_document: 'agency.verification.docKind.id_document',
  proof_of_address: 'agency.verification.docKind.proof_of_address',
  website_screenshot: 'agency.verification.docKind.website_screenshot',
  contract: 'agency.verification.docKind.contract',
  other: 'agency.verification.docKind.other',
};

const DOC_STATUS_KEYS: Record<string, TranslationKey> = {
  submitted: 'agency.verification.docStatus.submitted',
  accepted: 'agency.verification.docStatus.accepted',
  rejected: 'agency.verification.docStatus.rejected',
};

const CHECK_KEYS: Record<string, TranslationKey> = {
  documents: 'agency.verification.check.documents',
  payout_profile: 'agency.verification.check.payout_profile',
  agreement: 'agency.verification.check.agreement',
  contact: 'agency.verification.check.contact',
};

const BODY_KEYS: Record<string, TranslationKey> = {
  unverified: 'agency.verification.body.unverified',
  pending: 'agency.verification.body.pending',
  verified: 'agency.verification.body.verified',
  rejected: 'agency.verification.body.rejected',
  expired: 'agency.verification.body.expired',
};

const HERO_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  unverified: 'documents-outline',
  pending: 'time-outline',
  verified: 'shield-checkmark',
  rejected: 'alert-circle',
  expired: 'alert-circle-outline',
};

const DECLARATION_FIELDS: { key: string; label: TranslationKey }[] = [
  { key: 'registration_number', label: 'agency.verification.declaration.registration_number' },
  { key: 'tax_id', label: 'agency.verification.declaration.tax_id' },
  { key: 'entity_type', label: 'agency.verification.declaration.entity_type' },
  { key: 'representative_name', label: 'agency.verification.declaration.representative_name' },
  { key: 'address', label: 'agency.verification.declaration.address' },
];

function toneFor(status: string): { bg: string; fg: string } {
  if (status === 'verified') return { bg: colors.successSoft, fg: colors.success };
  if (status === 'rejected' || status === 'expired') return { bg: colors.dangerSoft, fg: colors.danger };
  if (status === 'pending') return { bg: colors.warningSoft, fg: colors.warning };
  return { bg: colors.accentSoft, fg: colors.accent };
}

function sizeLabel(bytes: number, t: (key: TranslationKey) => string): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * Ajans kurumsal doğrulama paneli: belge yükleme/geri çekme, tamamlılık
 * kontrol listesi ve incelemeye gönderme. Sunucu tarafı kurallar
 * (agency_verification_overview / agency_submit_verification) ile aynı kapıları
 * kullanır; panel yalnızca durumu yansıtır.
 */
export default function AgencyVerificationScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyVerificationOverview(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [urls, setUrls] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<AgencyDocumentRow | null>(null);
  const [pickerKind, setPickerKind] = useState<AgencyDocumentKind | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyDoc, setBusyDoc] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<AgencyDocumentRow | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [declaration, setDeclaration] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');

  const overview = data as AgencyVerificationOverview | null;
  const documents = useMemo(() => overview?.documents ?? [], [overview]);
  const canManage = Boolean(capabilities.manageSettings);
  const readOnly = overview?.verification_status === 'verified';

  // useAgencyResource odaklanınca zaten yeniden çekiyor; burada yalnızca
  // eksik önizleme bağlantıları üretilir (gereksiz istek yok).
  useEffect(() => {
    const missing = documents.filter((row) => row.mime_type !== 'application/pdf' && !urls[row.id]);
    if (missing.length === 0) return;
    let cancelled = false;
    void agencyDocumentSignedUrls(missing)
      .then((next) => {
        if (!cancelled) setUrls((prev) => ({ ...prev, ...next }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [documents, urls]);

  const reloadAll = useCallback(async () => {
    await reload();
  }, [reload]);

  const messageFor = (err: unknown, fallback: TranslationKey): string =>
    t(err instanceof DataError ? err.messageKey : fallback);

  const openPicker = () => {
    setPickerKind(null);
    setPickerOpen(true);
    setNotice(null);
    setFormError(null);
  };

  const runUpload = async (kind: AgencyDocumentKind, source: AgencyDocSource) => {
    if (!agencyId) return;
    setPickerOpen(false);
    setUploading(true);
    setFormError(null);
    setNotice(null);
    try {
      const file = await pickAgencyDocument(source);
      if (!file) return;
      await uploadAgencyDocument(kind, file, { agencyId });
      setNotice('agency.verification.uploaded');
      await reloadAll();
    } catch (err) {
      setFormError(messageFor(err, 'agency.verification.uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const runRemove = async (row: AgencyDocumentRow) => {
    setConfirmRemove(null);
    setBusyDoc(row.id);
    setFormError(null);
    try {
      await removeAgencyDocument(row.id);
      setNotice('agency.verification.removed');
      await reloadAll();
    } catch (err) {
      setFormError(messageFor(err, 'agency.verification.removeFailed'));
    } finally {
      setBusyDoc(null);
    }
  };

  const runSubmit = async () => {
    if (!agencyId) return;
    setConfirmSubmit(false);
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      const clean: Record<string, string> = {};
      for (const field of DECLARATION_FIELDS) {
        const value = (declaration[field.key] ?? '').trim();
        if (value) clean[field.key] = value.slice(0, 200);
      }
      await submitAgencyVerification(agencyId, clean, note);
      setNotice('agency.verification.submitted');
      setNote('');
      await reloadAll();
    } catch (err) {
      setFormError(messageFor(err, 'agency.errors.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.verification.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.verification.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.verification.title')} fallbackHref="/agency" />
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

  const status = overview?.verification_status ?? 'unverified';
  const tone = toneFor(status);
  const missing = overview?.missing_kinds ?? [];
  const profiles = overview?.payout_profiles ?? [];
  const verifiedProfile = profiles.find((p) => p.verification_status === 'verified' && p.active);

  return (
    <Screen scroll>
      <BackHeader title={t('agency.verification.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.verification.subtitle')}
        </AppText>

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reloadAll()} /> : null}
        {loading && !overview ? <LoadingBlock /> : null}
        {notice ? <Notice tone="success" message={t(notice)} /> : null}
        {formError ? <Notice tone="error" message={formError} /> : null}

        {overview ? (
          <>
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                padding: spacing.lg,
                gap: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: tone.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={HERO_ICON[status] ?? 'documents-outline'} size={20} color={tone.fg} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                    <AppText variant="heading">
                      {t(VERIFICATION_STATUS_KEYS[status] ?? 'agency.verification.unverified')}
                    </AppText>
                    <StatusBadge status={overview.agency_status} keys={AGENCY_STATUS_KEYS} tones={AGENCY_STATUS_TONES} />
                  </View>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t(BODY_KEYS[status] ?? 'agency.verification.body.unverified')}
                  </AppText>
                </View>
              </View>

              <View style={{ gap: spacing.xs }}>
                {overview.checklist.map((item) => (
                  <View
                    key={item.key}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                  >
                    <Ionicons
                      name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                      size={17}
                      color={item.done ? colors.success : colors.muted}
                    />
                    <AppText variant="caption" color={item.done ? colors.textSecondary : colors.text}>
                      {t(CHECK_KEYS[item.key] ?? 'agency.verification.checklistTitle')}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>

            <SectionHeader
              title={t('agency.verification.docsTitle')}
              actionLabel={canManage && !readOnly ? t('agency.verification.addDoc') : undefined}
              onAction={canManage && !readOnly ? openPicker : undefined}
            />

            {missing.length > 0 ? (
              <View
                style={{
                  backgroundColor: colors.warningSoft,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.xs,
                }}
              >
                <AppText variant="small" color={colors.warning} style={{ fontWeight: '600' }}>
                  {t('agency.verification.missingKinds')}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {missing.map((kind) => (
                    <AppText key={kind} variant="small" color={colors.warning}>
                      • {t(KIND_LABEL_KEYS[kind])}
                    </AppText>
                  ))}
                </View>
              </View>
            ) : null}

            {documents.length === 0 ? (
              <AppText variant="caption" color={colors.muted}>
                {t('agency.verification.noDocs')}
              </AppText>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {documents.map((doc) => {
                  const rejected = doc.document_status === 'rejected';
                  const busy = busyDoc === doc.id;
                  return (
                    <View
                      key={doc.id}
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
                        name={rejected ? 'close-circle' : doc.document_status === 'accepted' ? 'checkmark-circle' : 'document-text-outline'}
                        size={18}
                        color={rejected ? colors.danger : doc.document_status === 'accepted' ? colors.success : colors.muted}
                      />
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="caption">{t(KIND_LABEL_KEYS[doc.kind] ?? 'agency.verification.docKind.other')}</AppText>
                        <AppText variant="small" color={colors.muted}>
                          {t(DOC_STATUS_KEYS[doc.document_status] ?? 'agency.verification.docStatus.submitted')}
                          {' · '}
                          {sizeLabel(Number(doc.size_bytes ?? 0), t)}
                        </AppText>
                        {doc.review_note ? (
                          <AppText variant="small" color={colors.danger}>
                            {doc.review_note}
                          </AppText>
                        ) : null}
                      </View>
                      {urls[doc.id] && doc.mime_type !== 'application/pdf' ? (
                        <Pressable
                          accessibilityRole="button"
                          hitSlop={8}
                          onPress={() => setPreview(doc)}
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 19,
                            overflow: 'hidden',
                            backgroundColor: colors.background,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Image
                            source={{ uri: urls[doc.id] }}
                            style={{ width: 38, height: 38 }}
                            resizeMode="cover"
                          />
                        </Pressable>
                      ) : null}
                      {canManage && !readOnly && doc.document_status === 'submitted' ? (
                        busy ? (
                          <ActivityIndicator color={colors.accent} />
                        ) : (
                          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setConfirmRemove(doc)}>
                            <Ionicons name="trash-outline" size={18} color={colors.muted} />
                          </Pressable>
                        )
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
            {canManage && !readOnly ? (
              <AppText variant="small" color={colors.muted}>
                {t('agency.verification.uploadHint')}
              </AppText>
            ) : null}

            <SectionHeader
              title={t('agency.verification.payoutTitle')}
              actionLabel={t('agency.verification.managePayout')}
              onAction={() => router.push(agencyId ? `/agency/payouts?agencyId=${agencyId}` : '/agency/payouts')}
            />
            {verifiedProfile ? (
              <Notice
                tone="success"
                message={`${verifiedProfile.account_holder_name} · ${verifiedProfile.payout_method} · ${verifiedProfile.provider_reference_masked ?? ''}`}
              />
            ) : profiles.length === 0 ? (
              <Notice tone="info" message={t('agency.verification.payoutNone')} />
            ) : (
              <View style={{ gap: spacing.xs }}>
                {profiles.map((profile) => (
                  <View key={profile.id}>
                    <AppText variant="caption">
                      {profile.account_holder_name} · {profile.payout_method} ·{' '}
                      {profile.provider_reference_masked ?? ''}
                    </AppText>
                    {profile.review_note ? (
                      <AppText variant="small" color={colors.danger}>
                        {profile.review_note}
                      </AppText>
                    ) : null}
                  </View>
                ))}
                <AppText variant="small" color={colors.muted}>
                  {t('agency.verification.payoutPending')}
                </AppText>
              </View>
            )}

            {overview.can_submit ? (
              <View style={{ gap: spacing.md }}>
                <SectionHeader title={t('agency.verification.declarationTitle')} />
                <AppText variant="small" color={colors.muted}>
                  {t('agency.verification.declarationHint')}
                </AppText>
                {DECLARATION_FIELDS.map((field) => (
                  <Input
                    key={field.key}
                    label={t(field.label)}
                    value={declaration[field.key] ?? ''}
                    onChangeText={(value) => setDeclaration((prev) => ({ ...prev, [field.key]: value }))}
                    maxLength={200}
                  />
                ))}
                <Input
                  label={t('agency.verification.noteLabel')}
                  value={note}
                  onChangeText={setNote}
                  placeholder={t('agency.verification.notePlaceholder')}
                  multiline
                  maxLength={600}
                  style={{ height: 88, paddingTop: spacing.md, textAlignVertical: 'top' }}
                />
                <Button
                  label={t('agency.verification.submit')}
                  onPress={() => setConfirmSubmit(true)}
                  loading={submitting}
                  disabled={submitting || uploading}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable
          onPress={() => setPickerOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}
        >
          <Pressable
            onPress={() => undefined}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <AppText variant="heading">{t('agency.verification.pickKind')}</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {ALL_KINDS.map((kind) => (
                <ChoiceChip
                  key={kind}
                  label={t(KIND_LABEL_KEYS[kind])}
                  active={pickerKind === kind}
                  onPress={() => setPickerKind(kind)}
                />
              ))}
            </View>
            {pickerKind ? (
              <View style={{ gap: spacing.sm }}>
                <Button
                  label={t('agency.verification.takePhoto')}
                  variant="secondary"
                  onPress={() => void runUpload(pickerKind, 'camera')}
                />
                <Button
                  label={t('agency.verification.fromGallery')}
                  onPress={() => void runUpload(pickerKind, 'library')}
                />
              </View>
            ) : null}
            {uploading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <ActivityIndicator color={colors.accent} />
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.verification.uploadHint')}
                </AppText>
              </View>
            ) : null}
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setPickerOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={Boolean(confirmRemove)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmRemove(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.xl,
          }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: spacing.lg,
              gap: spacing.md,
              width: '100%',
              maxWidth: 420,
            }}
          >
            <AppText variant="heading">{t('agency.verification.removeConfirmTitle')}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.verification.removeConfirmBody')}
            </AppText>
            <Button
              label={t('agency.verification.removeDoc')}
              variant="danger"
              onPress={() => confirmRemove && void runRemove(confirmRemove)}
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setConfirmRemove(null)} />
          </View>
        </View>
      </Modal>

      <Modal visible={confirmSubmit} transparent animationType="fade" onRequestClose={() => setConfirmSubmit(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing.xl,
          }}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: spacing.lg,
              gap: spacing.md,
              width: '100%',
              maxWidth: 420,
            }}
          >
            <AppText variant="heading">{t('agency.verification.submitConfirmTitle')}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.verification.submitConfirmBody')}
            </AppText>
            <Button label={t('agency.verification.submit')} onPress={() => void runSubmit()} />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setConfirmSubmit(false)} />
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(preview)} animationType="fade" onRequestClose={() => setPreview(null)}>
        <View style={{ flex: 1, backgroundColor: '#000', padding: spacing.md, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText variant="caption" color="#fff" style={{ flex: 1 }} numberOfLines={1}>
              {preview ? t(KIND_LABEL_KEYS[preview.kind]) : ''}
            </AppText>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setPreview(null)}>
              <Ionicons name="close-circle" size={26} color="#fff" />
            </Pressable>
          </View>
          {preview && urls[preview.id] ? (
            <Image
              source={{ uri: urls[preview.id] }}
              style={{ flex: 1, width: '100%', borderRadius: radius.md }}
              resizeMode="contain"
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <AppText variant="caption" color="#fff">
                {t('agency.verification.previewFailed')}
              </AppText>
            </View>
          )}
        </View>
      </Modal>
    </Screen>
  );
}
