import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  buildPrefill,
  fetchMyInfoRequests,
  fieldLabel,
  fieldValueText,
  groupLabel,
  submitInfoRequestResponse,
  validateAnswer,
  validateImages,
  type FieldIssue,
  type InfoRequestField,
  type MyInfoRequest,
} from '@/features/infoRequests/api';
import { invalidateMyInfoRequests } from '@/features/infoRequests/InfoRequestBanner';
import {
  cryptoRequestMeta,
  isCryptoAnswerPlausible,
  normalizeCryptoAnswer,
} from '@/features/infoRequests/crypto';
import { FieldControl } from '@/features/infoRequests/FieldControl';
import { normalizeWhatsappNumber } from '@/features/infoRequests/whatsapp';
import { declaredImages, type InfoImageItem } from '@/features/infoRequests/documents';
import { useKeyboardReveal } from '@/features/forms/useKeyboardReveal';
import { PartnerBankCards } from '@/features/partnerBanks/PartnerBankCards';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';

const STATUS_KEYS: Record<string, TranslationKey> = {
  pending: 'infoRequests.status.pending',
  submitted: 'infoRequests.status.submitted',
  accepted: 'infoRequests.status.accepted',
  rejected: 'infoRequests.status.rejected',
  cancelled: 'infoRequests.status.cancelled',
};

const KYC_KEYS: Record<string, TranslationKey> = {  required: 'infoRequests.kyc.required',
  pending: 'infoRequests.kyc.pending',
  verified: 'infoRequests.kyc.verified',
  rejected: 'infoRequests.kyc.rejected',
  resubmission_required: 'infoRequests.kyc.resubmission',
};

const ISSUE_KEYS: Record<Exclude<FieldIssue, null>, TranslationKey> = {
  missing: 'validation.required',
  invalidDate: 'infoRequests.invalidDate',
  invalidFormat: 'infoRequests.invalidFormat',
  invalidOption: 'infoRequests.invalidOption',
  invalidCrypto: 'infoRequests.invalidCryptoAddress',
  invalidWhatsapp: 'infoRequests.invalidWhatsappNumber',
};

function statusTone(status: string): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'submitted':
      return 'accent';
    case 'accepted':
      return 'success';
    case 'rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

function kindIcon(kind: string): keyof typeof Ionicons.glyphMap {
  if (kind === 'bank') return 'business-outline';
  if (kind === 'crypto') return 'logo-bitcoin';
  if (kind === 'whatsapp') return 'logo-whatsapp';
  return 'id-card-outline';
}

function kindKeyFor(kind: string): TranslationKey {
  if (kind === 'bank') return 'infoRequests.kind.bank';
  if (kind === 'crypto') return 'infoRequests.kind.crypto';
  if (kind === 'whatsapp') return 'infoRequests.kind.whatsapp';
  return 'infoRequests.kind.identity';
}

/** Banka çekmecesi hangi ülkenin listesini gösterecek: talepteki ülke alanı. */
function countryKeyFor(field: InfoRequestField, fields: InfoRequestField[]): string | null {
  if ((field.field_type ?? 'text') !== 'bank') return null;
  const preferred = fields.find(
    (entry) => (entry.field_type ?? 'text') === 'country' && entry.key !== 'country'
  );
  const any = fields.find((entry) => (entry.field_type ?? 'text') === 'country');
  return preferred?.key ?? any?.key ?? null;
}

export default function InfoRequestsScreen() {
  const { t, language, formatDateTime } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  /** Bildirimden / ekran üstü karttan gelindiyse açılacak talep kimliği. */
  const { request: requestParam } = useLocalSearchParams<{ request?: string }>();
  const autoOpenedRef = useRef<string | null>(null);
  /** Klavye açılınca odakta kalan alanı üste çeker; yazılan asla klavyede kaybolmaz. */
  const keyboard = useKeyboardReveal();

  const [requests, setRequests] = useState<MyInfoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [images, setImages] = useState<Record<string, InfoImageItem[]>>({});
  const [fieldIssues, setFieldIssues] = useState<Record<string, FieldIssue>>({});
  const [submitting, setSubmitting] = useState(false);

  /** Formu açar ve son beyandan (varsa) önceden doldurur. */
  const openForm = useCallback((request: MyInfoRequest) => {
    // Eksik bilgi için yeniden açılan talep, gönderilen değerlerle dolu açılır.
    const prefill = buildPrefill(request);
    const docs = request.documents ?? [];
    const nextImages: Record<string, InfoImageItem[]> = {};
    for (const field of request.fields) {
      if ((field.field_type ?? 'text') !== 'image') continue;
      const paths = prefill.images[field.key] ?? [];
      nextImages[field.key] = declaredImages(paths, docs, field.key);
    }
    setAnswers(prefill.answers);
    setImages(nextImages);
    setFieldIssues({});
    setError(null);
    setNotice(null);
    setOpenId(request.id);
  }, []);

  /**
   * Talepleri tazeler. Bildirimden / ekran üstü karttan `?request=<id>` ile
   * gelindiyse ilgili talebin formu listeden bulunur bulunmaz kendiliğinden
   * açılır. Aynı parametreyle ikinci kez açılmaz; kullanıcı formu kapatırsa
   * kapatma kararına saygı duyulur.
   */
  const load = useCallback(async (requestId?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await fetchMyInfoRequests();
      setRequests(next);
      // Cüzdan/ayar girişlerindeki şerit aynı listeyi kullanır; tazeleyelim.
      invalidateMyInfoRequests();
      if (requestId && autoOpenedRef.current !== requestId) {
        const target = next.find((request) => request.id === requestId);
        if (target) {
          autoOpenedRef.current = requestId;
          if (target.status === 'pending' && !target.overdue) openForm(target);
        }
      }
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [openForm]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load(requestParam);
    }, [user, load, requestParam])
  );

  const documentsByRequest = useMemo(() => {
    const map = new Map<string, MyInfoRequest['documents']>();
    for (const request of requests) map.set(request.id, request.documents ?? []);
    return map;
  }, [requests]);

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
        <BackHeader title={t('infoRequests.title')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  function startForm(request: MyInfoRequest) {
    if (openId === request.id) {
      setOpenId(null);
      return;
    }
    openForm(request);
  }

  function setAnswer(field: InfoRequestField, raw: string) {
    const value = field.uppercase && (field.field_type ?? 'text') !== 'country'
      ? raw.toUpperCase()
      : raw;
    setAnswers((prev) => ({ ...prev, [field.key]: value }));
    setFieldIssues((prev) => ({ ...prev, [field.key]: null }));
  }

  function issueMessage(issue: FieldIssue): string {
    if (!issue) return '';
    return t(ISSUE_KEYS[issue]);
  }

  async function handleSubmit(request: MyInfoRequest) {
    setError(null);
    const cryptoMeta = cryptoRequestMeta(request, t);
    const issues: Record<string, FieldIssue> = {};
    let hasIssue = false;
    let filledCount = 0;
    for (const field of request.fields) {
      const type = field.field_type ?? 'text';
      if (type === 'image') {
        const paths = (images[field.key] ?? []).map((item) => item.path);
        const issue = validateImages(field, paths);
        issues[field.key] = issue;
        if (issue) hasIssue = true;
        if (paths.length) filledCount += 1;
        continue;
      }
      const isCryptoAddress = request.kind === 'crypto' && field.key === 'crypto_address';
      const isWhatsappNumber = request.kind === 'whatsapp' && field.key === 'whatsapp_number';
      const raw = answers[field.key] ?? '';
      const normalized = isCryptoAddress
        ? normalizeCryptoAnswer(raw)
        : isWhatsappNumber
          ? normalizeWhatsappNumber(raw) ?? raw.trim()
          : raw;
      let issue = validateAnswer(field, normalized);
      if (
        !issue &&
        isCryptoAddress &&
        normalized &&
        (!cryptoMeta || !isCryptoAnswerPlausible(cryptoMeta.asset, cryptoMeta.network, normalized))
      ) {
        issue = 'invalidCrypto';
      }
      if (!issue && isWhatsappNumber && raw.trim() && !normalizeWhatsappNumber(raw)) {
        issue = 'invalidWhatsapp';
      }
      issues[field.key] = issue;
      if (issue) hasIssue = true;
      if (raw.trim()) filledCount += 1;
    }
    setFieldIssues(issues);
    if (hasIssue) {
      setError('infoRequests.invalidFormat');
      return;
    }
    if (filledCount === 0) {
      setError('infoRequests.error.emptyAnswers');
      return;
    }
    const payload: Record<string, string | string[]> = {};
    for (const field of request.fields) {
      const type = field.field_type ?? 'text';
      if (type === 'image') {
        const paths = (images[field.key] ?? []).map((item) => item.path);
        if (paths.length) payload[field.key] = paths;
        continue;
      }
      const raw = answers[field.key] ?? '';
      if (raw.trim()) {
        if (request.kind === 'crypto' && field.key === 'crypto_address') {
          payload[field.key] = normalizeCryptoAnswer(raw);
        } else if (request.kind === 'whatsapp' && field.key === 'whatsapp_number') {
          payload[field.key] = normalizeWhatsappNumber(raw) ?? raw.trim();
        } else {
          payload[field.key] = raw;
        }
      }
    }
    setSubmitting(true);
    try {
      await submitInfoRequestResponse(request.id, payload);
      setOpenId(null);
      setAnswers({});
      setImages({});
      setNotice('infoRequests.submittedNotice');
      await load();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'infoRequests.error.submit');
    } finally {
      setSubmitting(false);
    }
  }

  function renderForm(request: MyInfoRequest) {
    const groups = new Map<string, InfoRequestField[]>();
    for (const field of request.fields) {
      const list = groups.get(field.group) ?? [];
      list.push(field);
      groups.set(field.group, list);
    }
    /** Banka önerisi kartı hangi ülkenin bankalarını gösterecek. */
    const bankField = request.fields.find((field) => (field.field_type ?? 'text') === 'bank');
    const countryKey = bankField ? countryKeyFor(bankField, request.fields) : null;
    const countryField = countryKey
      ? request.fields.find((field) => field.key === countryKey)
      : request.fields.find((field) => (field.field_type ?? 'text') === 'country');
    const cryptoMeta = cryptoRequestMeta(request, t);
    const hasDefaults = request.fields.some(
      (field) =>
        field.key !== 'crypto_address' &&
        field.key !== 'whatsapp_number' &&
        typeof request.defaults?.[field.key] === 'string' &&
        Boolean(request.defaults?.[field.key])
    );
    return (
      <View style={{ gap: spacing.md, marginTop: spacing.xs }}>
        {request.kind === 'bank' ? (
          <PartnerBankCards
            variant="request"
            countryCode={countryField ? answers[countryField.key] ?? '' : ''}
          />
        ) : null}
        {cryptoMeta ? <Notice tone="info" message={cryptoMeta.hint} /> : null}
        {request.kind === 'whatsapp' ? (
          <Notice tone="info" message={t('infoRequests.whatsappHint')} />
        ) : null}
        <AppText variant="caption" color={colors.textSecondary}>
          {t('infoRequests.asteriskNote')}
        </AppText>
        {request.submission || hasDefaults
          ? (
            <Notice tone="info" message={t('infoRequests.prefilledNote')} />
          )
          : null}
        {Array.from(groups.entries()).map(([group, fields]) => (
          <View key={group} style={{ gap: spacing.md }}>
            <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
              {groupLabel(request, group, language, t)}
            </AppText>
            {fields.map((field) => {
              const countryKey = countryKeyFor(field, request.fields);
              return (
                <FieldControl
                  key={field.key}
                  requestId={request.id}
                  field={field}
                  value={answers[field.key] ?? ''}
                  images={images[field.key] ?? []}
                  issue={fieldIssues[field.key] ?? null}
                  issueText={fieldIssues[field.key] ? issueMessage(fieldIssues[field.key]) : ''}
                  countryCode={countryKey ? answers[countryKey] ?? '' : undefined}
                  reveal={keyboard.reveal}
                  onChange={(raw) => setAnswer(field, raw)}
                  onImagesChange={(next) =>
                    setImages((prev) => ({ ...prev, [field.key]: next }))
                  }
                />
              );
            })}
          </View>
        ))}
        {request.require_documents && request.kind === 'identity' ? (
          <View style={{ gap: spacing.sm }}>
            <Notice tone="info" message={t('infoRequests.documentsBody')} />
            <Button
              label={t('infoRequests.openKyc')}
              variant="secondary"
              onPress={() => router.push('/earnings/kyc')}
            />
          </View>
        ) : null}
        <Button
          label={t('infoRequests.submit')}
          onPress={() => handleSubmit(request)}
          loading={submitting}
        />
      </View>
    );
  }

  function renderRequest(request: MyInfoRequest) {
    const kindKey = kindKeyFor(request.kind);
    const cryptoMeta = cryptoRequestMeta(request, t);
    const statusKey = STATUS_KEYS[request.status] ?? 'infoRequests.status.pending';
    // Süresi geçmiş talepte sunucu gönderimi reddeder; form hiç açılmaz.
    const canAnswer = request.status === 'pending' && !request.overdue;
    const reopened = Boolean(request.last_reopened_at) && request.status === 'pending';
    const docs = documentsByRequest.get(request.id) ?? [];
    const imageCount = docs.length;
    return (
      <Card key={request.id} style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons
            name={kindIcon(request.kind)}
            size={22}
            color={colors.accent}
            style={{ width: 26, textAlign: 'center' }}
          />
          <AppText variant="heading" style={{ flex: 1 }}>
            {t(kindKey)}
          </AppText>
          <Badge label={t(statusKey)} tone={statusTone(request.status)} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {request.due_at ? (
            <AppText variant="caption" color={colors.textSecondary}>
              {t('infoRequests.dueDate', { date: formatDateTime(request.due_at) })}
            </AppText>
          ) : null}
          {request.overdue ? (
            <Badge label={t('infoRequests.overdue')} tone="danger" />
          ) : null}
          {(request.submission_count ?? 0) > 0 ? (
            <Badge
              label={t('infoRequests.revisionBadge', { revision: request.submission_count ?? 1 })}
              tone="neutral"
            />
          ) : null}
        </View>
        {cryptoMeta ? (
          <View style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <Badge label={cryptoMeta.assetLabel} tone="accent" />
              <Badge label={`${cryptoMeta.networkLabel} (${cryptoMeta.standard})`} tone="neutral" />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {cryptoMeta.hint}
            </AppText>
          </View>
        ) : request.kind === 'whatsapp' ? (
          <View style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <Badge label={t('infoRequests.kind.whatsapp')} tone="accent" />
              <Badge label="WhatsApp" tone="success" />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('infoRequests.whatsappHint')}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('infoRequests.fieldsCount', { count: request.fields.length })}
          </AppText>
        )}
        {request.message ? (
          <View style={{ gap: 2 }}>
            <AppText variant="caption" color={colors.muted}>
              {t('infoRequests.messageLabel')}
            </AppText>
            <AppText variant="body">{request.message}</AppText>
          </View>
        ) : null}
        {reopened ? (
          <Notice tone="info" message={t('infoRequests.reopenedNotice')} />
        ) : null}
        {request.submission ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.muted}>
              {t('infoRequests.declaredValues')} ·{' '}
              {request.submission.submitted_at ? t('infoRequests.declaredAt', { date: formatDateTime(request.submission.submitted_at) }) : ''}
            </AppText>
            {request.fields.map((field) => {
              const value = request.submission?.values?.[field.key];
              const text = fieldValueText(value);
              if (!text) return null;
              return (
                <AppText key={field.key} variant="caption" color={colors.textSecondary}>
                  {fieldLabel(field, language)}:
                  {(field.field_type ?? 'text') === 'image'
                    ? ` ${t('infoRequests.imageCount', { count: Array.isArray(value) ? value.length : 1, max: field.max_length ?? 3 })}`
                    : ` ${text}`}
                </AppText>
              );
            })}
          </View>
        ) : null}
        {request.review_note ? (
          <View style={{ gap: 2 }}>
            <AppText variant="caption" color={colors.muted}>
              {t('infoRequests.adminNote')}
            </AppText>
            <AppText variant="body">{request.review_note}</AppText>
          </View>
        ) : null}
        {imageCount > 0 ? (
          <AppText variant="caption" color={colors.muted}>
            {t('infoRequests.documentsUploaded', { count: imageCount })}
          </AppText>
        ) : null}
        {request.status === 'pending' && request.overdue ? (
          <Notice tone="info" message={t('infoRequests.expiredNotice')} />
        ) : null}
        {canAnswer ? (
          <View style={{ gap: spacing.xs }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => startForm(request)}
              style={({ pressed }) => [
                {
                  minHeight: 44,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: openId === request.id ? colors.border : colors.accent,
                  backgroundColor: openId === request.id ? colors.surface : colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: spacing.lg,
                },
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <AppText style={{ color: colors.accent, fontWeight: '600' }}>
                {openId === request.id
                  ? t('infoRequests.closeForm')
                  : request.submission
                    ? t('infoRequests.editForm')
                    : t('infoRequests.openForm')}
              </AppText>
            </Pressable>
            {openId === request.id ? renderForm(request) : null}
          </View>
        ) : null}
        {(request.require_documents || request.kyc.status) && openId === request.id ? (
          <AppText variant="caption" color={colors.muted}>
            {t('infoRequests.kycLabel')}:{' '}
            {request.kyc.status && KYC_KEYS[request.kyc.status]
              ? t(KYC_KEYS[request.kyc.status])
              : t('infoRequests.kyc.required')}
          </AppText>
        ) : null}
      </Card>
    );
  }

  if (loading) {
    return (
      <Screen scroll>
        <BackHeader title={t('infoRequests.title')} fallbackHref="/wallet" />
        <View style={{ paddingTop: spacing.sm, gap: spacing.md }}>
          <View style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 96, borderRadius: radius.lg, backgroundColor: colors.surface }} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      scrollRef={keyboard.scrollRef}
      onScroll={keyboard.onScroll}
      style={keyboard.contentStyle}
      keyboardDismissMode="none"
    >
      <BackHeader title={t('infoRequests.title')} fallbackHref="/wallet" />

      <AppText variant="caption" color={colors.textSecondary}>
        {t('infoRequests.subtitle')}
      </AppText>

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => {
              void load(requestParam);
            }}
          />
        </>
      ) : null}
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {requests.length === 0 ? (
        <Card style={{ marginTop: spacing.md, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl }}>
          <Ionicons name="shield-checkmark-outline" size={26} color={colors.muted} />
          <AppText variant="heading">{t('infoRequests.emptyTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('infoRequests.emptyBody')}
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: spacing.md, marginTop: spacing.xs }}>
          {requests.map(renderRequest)}
        </View>
      )}

      <InfoDetailsLink />

      <Notice tone="info" message={t('infoRequests.securityNote')} />
    </Screen>
  );
}

function InfoDetailsLink() {
  const { t } = useI18n();
  const router = useRouter();
  const infoDetailsOn = useFeature('settings.info_details');
  if (!infoDetailsOn) return null;
  return (
    <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
      <AppText variant="caption" color={colors.muted}>
        {t('infoRequests.myInfo.body')}
      </AppText>
      <Button
        label={t('infoRequests.myInfo.title')}
        variant="secondary"
        onPress={() => router.push('/settings/info-details')}
      />
    </View>
  );
}
