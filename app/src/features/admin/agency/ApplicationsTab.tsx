import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SectionCard,
  Sheet,
  StatusBadge,
} from '../ui';
import { APP_STATUS, statusMeta } from './labels';
import { RowCard, TextBox } from './common';
import { DocumentList, flattenApplicationDocuments } from './VerificationSection';
import type { AgencyApplicationDetail, AgencyApplicationRow, Paged } from './types';

const LIMIT = 20;

const STATUS_OPTIONS = [
  { value: 'open', label: 'Açık' },
  { value: 'all', label: 'Tümü' },
  { value: 'submitted', label: 'Gönderildi' },
  { value: 'under_review', label: 'İnceleniyor' },
  { value: 'approved', label: 'Onaylandı' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'withdrawn', label: 'Geri çekildi' },
];

export function ApplicationsTab({
  onChanged,
  onOpenApplication,
}: {
  onChanged: () => void;
  onOpenApplication: (id: string) => void;
}) {
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyApplicationRow>>('admin_agency_applications', {
        p_status: status,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      <ChipBar
        options={STATUS_OPTIONS}
        value={status}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? (
        <EmptyBlock title="Başvuru yok" hint="Bu durumda başvuru bulunmuyor." />
      ) : null}
      {query.data?.rows.map((row) => {
        const meta = statusMeta(APP_STATUS, row.status);
        return (
          <RowCard
            key={row.id}
            title={row.agency_name}
            subtitle={`${row.applicant_username ? `@${row.applicant_username} · ` : ''}${row.country_code} · ${fmtDateTime(
              row.submitted_at ?? row.created_at
            )}`}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
            footer={
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill label="İncele" icon="eye-outline" onPress={() => onOpenApplication(row.id)} />
              </View>
            }
          />
        );
      })}
      {query.data ? (
        <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
      ) : null}
      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
    </ScrollView>
  );
}

export function ApplicationSheet({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const canReview = has('agencies.applications.review');
  const load = useCallback(
    () => adminRpc<AgencyApplicationDetail>('admin_agency_application_detail', { p_id: id }),
    [id]
  );
  const query = useAdminQuery(load);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const data = query.data;
  const pending = data?.status === 'submitted' || data?.status === 'under_review';
  const appDocuments = flattenApplicationDocuments(data?.business_documents);
  const otherDocumentFields = (() => {
    // Başvurunun elle doldurulmuş eski belgeleri (dosya yolu taşımayanlar).
    const raw = data?.business_documents as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== 'object') return null;
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) if (key !== 'documents' && value) rest[key] = value;
    return Object.keys(rest).length ? JSON.stringify(rest) : null;
  })();

  const review = async (action: 'approve' | 'reject' | 'request_info') => {
    if (action === 'reject' && note.trim().length < 3) {
      setError('Reddetmek için en az 3 karakterlik bir gerekçe girin.');
      return;
    }
    setBusy(action);
    setError(null);
    try {
      await adminRpc('admin_review_application', {
        p_application_id: id,
        p_action: action,
        p_note: note.trim() || null,
      });
      setNotice(
        action === 'approve'
          ? 'Başvuru onaylandı ve ajans oluşturuldu.'
          : action === 'reject'
            ? 'Başvuru reddedildi; başvuru sahibine bildirim gönderildi.'
            : 'Bilgi talebi kaydedildi; başvuru sahibine bildirim gönderildi.'
      );
      setNote('');
      query.reload();
      onChanged();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      visible
      title="Ajans başvurusu"
      subtitle={data ? `${data.agency_name} · ${data.country_code}` : undefined}
      onClose={onClose}
    >
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {notice ? (
        <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="small" color={colors.success}>
            {notice}
          </AppText>
        </View>
      ) : null}
      {data ? (
        <>
          <SectionCard title="Başvuru bilgileri">
            <KeyValueList
              rows={[
                { label: 'Ajans adı', value: data.agency_name },
                { label: 'Ticari unvan', value: data.legal_name || '—' },
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={statusMeta(APP_STATUS, data.status).label}
                      tone={statusMeta(APP_STATUS, data.status).tone}
                    />
                  ),
                },
                { label: 'Ülke', value: data.country_code },
                { label: 'Faaliyet ülkeleri', value: data.operating_countries?.join(', ') || '—' },
                { label: 'İşletme türü', value: data.business_type || '—' },
                { label: 'Başvuran', value: data.applicant?.username ? `@${data.applicant.username}` : '—' },
                { label: 'Kullanıcı ID', value: data.applicant?.user_id ?? '—' },
                { label: 'Web sitesi', value: data.website_url || '—' },
                {
                  label: 'İletişim',
                  value: data.contact_details ? JSON.stringify(data.contact_details) : '—',
                },
                { label: 'Sosyal bağlantılar', value: data.social_links ? JSON.stringify(data.social_links) : '—' },
                {
                  label: 'Belgeler',
                  value: appDocuments.length
                    ? `${appDocuments.length} yüklü dosya`
                    : otherDocumentFields
                      ? 'Eski kayıt'
                      : '—',
                },
                { label: 'Şartlar kabul', value: fmtDateTime(data.terms_accepted_at) },
                { label: 'Gönderim', value: fmtDateTime(data.submitted_at) },
                { label: 'İnceleme notu', value: data.review_note || '—' },
                { label: 'Ajans kaydı', value: data.agency_id || '—' },
              ]}
            />
          </SectionCard>

          {(appDocuments.length > 0 || otherDocumentFields) ? (
            <SectionCard
              title="Başvuru belgeleri"
              subtitle="Dosyalar özel kovadadır; bağlantı 10 dakika geçerli imzalı olarak üretilir."
            >
              <DocumentList documents={appDocuments} emptyHint="Kayıtlı dosya yok." />
              {otherDocumentFields ? (
                <AppText variant="small" color={colors.muted}>
                  Ek alanlar: {otherDocumentFields}
                </AppText>
              ) : null}
              {appDocuments.length > 0 ? (
                <InfoBanner>
                  Belgeler onay sonrası ajansa devrolur; kabul/ret kararı Ajanslar sekmesindeki
                  doğrulama kartından verilir.
                </InfoBanner>
              ) : null}
            </SectionCard>
          ) : null}

          {pending && canReview ? (
            <SectionCard
              title="Başvuru kararı"
              subtitle="Karar sunucuda yetki kontrolünden geçer ve denetim kaydına yazılır."
            >
              <AppText variant="caption" color={colors.textSecondary}>
                Not / gerekçe (reddetme için zorunlu)
              </AppText>
              <TextBox
                value={note}
                onChangeText={setNote}
                placeholder="Başvuru sahibine iletilecek not…"
                multiline
                maxLength={500}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Bilgi iste"
                  icon="help-circle-outline"
                  tone="neutral"
                  disabled={busy !== null}
                  onPress={() => void review('request_info')}
                />
                <ActionPill
                  label="Reddet"
                  icon="close-circle"
                  tone="danger"
                  disabled={busy !== null}
                  onPress={() => void review('reject')}
                />
                <ActionPill
                  label="Onayla ve ajans oluştur"
                  icon="checkmark-circle"
                  disabled={busy !== null}
                  onPress={() => void review('approve')}
                />
              </View>
              {error ? (
                <AppText variant="caption" color={colors.danger}>
                  {error}
                </AppText>
              ) : null}
            </SectionCard>
          ) : pending ? (
            <SectionCard title="Başvuru kararı">
              <AppText variant="caption" color={colors.textSecondary}>
                Başvuru kararı için agencies.applications.review yetkisi gerekir.
              </AppText>
            </SectionCard>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
