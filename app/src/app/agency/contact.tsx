import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Badge, Button, Card, Input, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyContactRequests, submitAgencyContactRequest } from '@/features/agency/api';
import { dateTimeLabel } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  CONTACT_CATEGORY_KEYS,
  CONTACT_STATUS_KEYS,
  CONTACT_STATUS_TONES,
} from '@/features/agency/labels';
import type { AgencyContactCategory } from '@/features/agency/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
} from '@/features/agency/ui';

const CATEGORIES: AgencyContactCategory[] = ['general', 'bank', 'payout', 'verification', 'technical'];

/**
 * Liste kapsamı. Sunucu tek RPC'yi iki farklı sözleşmeyle çalıştırır:
 * `p_agency_id` doluysa **ajans kuyruğu** (üyelik şart, başkalarının talepleri),
 * boşsa **kişinin kendi talepleri**. Panel hep ajans kimliğiyle açıldığı için
 * eskiden her zaman dolu gidirdi; ekip dışında kalan biri "Taleplerim"
 * bölümünde `forbidden` görüyordu. Varsayılan artık kişisel kapsam.
 */
type RequestScope = 'mine' | 'agency';

/**
 * Ajans iletişim ekranı: banka bilgileri, ödeme, doğrulama veya teknik konularda
 * ekibe talep gönderir ve taleplerin durumunu listeler. Talepler sunucuda
 * (`agency_contact_requests`) saklanır; ekip yanıtı e-posta ve panel
 * bildirimleriyle iletilir. Banka bilgileri bu formda istenmez.
 */
export default function AgencyContactScreen() {
  return (
    <FeatureGuard feature="agency.contact" fallback="/agency">
      <AgencyContactScreenInner />
    </FeatureGuard>
  );
}

function AgencyContactScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  // Panel dashboard'dan parametresiz açılır; ajans diğer ekranlar gibi aktif üyelikten gelir, yoksa talep ajansa yazılmaz ve kuyruk boş kalır.
  const { agencyId } = useAgencyContext(params.agencyId ?? null);
  const { user, loading: authLoading } = useAuth();

  const [scope, setScope] = useState<RequestScope>('mine');
  const loader = useCallback(
    () =>
      user
        ? fetchAgencyContactRequests(scope === 'agency' ? agencyId : null)
        : Promise.resolve({ rows: [], total: 0 }),
    [agencyId, scope, user]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [category, setCategory] = useState<AgencyContactCategory>('general');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [subjectError, setSubjectError] = useState<TranslationKey | null>(null);
  const [messageError, setMessageError] = useState<TranslationKey | null>(null);
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setFormError(null);
    setNotice(null);
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    const nextSubjectError =
      cleanSubject.length < 3 || cleanSubject.length > 120
        ? ('agency.contact.errors.subject' as const)
        : null;
    const nextMessageError =
      cleanMessage.length < 10 || cleanMessage.length > 2000
        ? ('agency.contact.errors.message' as const)
        : null;
    setSubjectError(nextSubjectError);
    setMessageError(nextMessageError);
    if (nextSubjectError || nextMessageError || busy || !user) return;

    setBusy(true);
    try {
      await submitAgencyContactRequest({
        agencyId,
        category,
        subject: cleanSubject,
        message: cleanMessage,
        source: 'app',
      });
      setSubject('');
      setMessage('');
      setNotice(t('agency.contact.submitted'));
      await reload();
    } catch (err) {
      setFormError(
        (err as { messageKey?: TranslationKey }).messageKey ?? 'agency.contact.errors.generic'
      );
    } finally {
      setBusy(false);
    }
  };

  const rows = data?.rows ?? [];

  return (
    <Screen scroll>
      <BackHeader title={t('agency.contact.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.contact.subtitle')}
        </AppText>

        {!authLoading && !user ? (
          <View style={{ gap: spacing.md }}>
            <Notice tone="info" message={t('agency.contact.loginRequired')} />
            <Button
              label={t('agency.contact.loginAction')}
              onPress={() => router.push('/agency/login')}
            />
          </View>
        ) : null}

        {user ? (
          <>
            <Card style={{ gap: spacing.md }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.contact.categoryLabel')}
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {CATEGORIES.map((item) => (
                  <ChoiceChip
                    key={item}
                    label={t(CONTACT_CATEGORY_KEYS[item])}
                    active={category === item}
                    onPress={() => setCategory(item)}
                    disabled={busy}
                  />
                ))}
              </View>

              <Input
                label={t('agency.contact.subjectLabel')}
                value={subject}
                onChangeText={(value) => {
                  setSubject(value);
                  if (subjectError) setSubjectError(null);
                }}
                placeholder={t('agency.contact.subjectPlaceholder')}
                maxLength={120}
                error={subjectError ? t(subjectError) : undefined}
              />

              <Input
                label={t('agency.contact.messageLabel')}
                value={message}
                onChangeText={(value) => {
                  setMessage(value);
                  if (messageError) setMessageError(null);
                }}
                placeholder={t('agency.contact.messagePlaceholder')}
                maxLength={2000}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                style={{ height: 132, paddingTop: spacing.md, paddingBottom: spacing.md }}
                error={messageError ? t(messageError) : undefined}
              />

              <Notice tone="info" message={t('agency.contact.bankWarning')} />
              {formError ? <Notice tone="error" message={t(formError)} /> : null}
              {notice ? <Notice tone="success" message={notice} /> : null}

              <Button
                label={t('agency.contact.submit')}
                onPress={() => void submit()}
                loading={busy}
                disabled={busy || !subject.trim() || !message.trim()}
              />

              <AppText variant="caption" color={colors.muted}>
                {t('agency.contact.replyNote')}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {t('agency.contact.rateNote')}
              </AppText>
            </Card>

            <SectionHeader
              icon="chatbubbles-outline"
              title={t(scope === 'agency' ? 'agency.contact.scopeAgency' : 'agency.contact.myRequests')}
            />
            {agencyId ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ChoiceChip
                  label={t('agency.contact.myRequests')}
                  active={scope === 'mine'}
                  onPress={() => setScope('mine')}
                />
                <ChoiceChip
                  label={t('agency.contact.scopeAgency')}
                  active={scope === 'agency'}
                  onPress={() => setScope('agency')}
                />
              </View>
            ) : null}
            {error ? (
              <ErrorBlock
                message={t(
                  scope === 'agency' && error === 'agency.errors.forbidden'
                    ? 'agency.contact.notMember'
                    : error
                )}
                onRetry={() => void reload()}
              />
            ) : null}
            {loading && !data ? <LoadingBlock /> : null}
            {data && rows.length === 0 && !loading ? (
              <EmptyState
                icon="chatbubble-ellipses-outline"
                title={t('agency.contact.empty')}
                body={t('agency.contact.emptyBody')}
              />
            ) : null}

            {rows.map((row) => (
              <Card key={row.id} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={2}>
                    {row.subject}
                  </AppText>
                  <Badge
                    label={t(CONTACT_STATUS_KEYS[row.status] ?? 'agency.contact.status.new')}
                    tone={CONTACT_STATUS_TONES[row.status] ?? 'neutral'}
                  />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <Badge
                    label={t(CONTACT_CATEGORY_KEYS[row.category] ?? 'agency.contact.category.general')}
                    tone="neutral"
                  />
                  {row.agency_name ? <Badge label={row.agency_name} tone="neutral" /> : null}
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {row.message}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {`${t('agency.contact.sentAt')}: ${dateTimeLabel(row.created_at, locale)}`}
                  {row.resolved_at
                    ? ` · ${t('agency.contact.resolvedAt')}: ${dateTimeLabel(row.resolved_at, locale)}`
                    : ''}
                </AppText>
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
