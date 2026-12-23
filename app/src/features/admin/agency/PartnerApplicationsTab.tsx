import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime } from '../format';
import type { Tone } from '../labels';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  Pager,
  SectionCard,
  Sheet,
  StatusBadge,
} from '../ui';
import { RowCard, TextBox } from './common';

const LIMIT = 20;

const PROGRAM_LABELS: Record<string, string> = {
  agency: 'Ajans',
  acquisition_agency: 'Kullanıcı Kazanım',
  creator_agency: 'İçerik Üretici Ajansı',
  creator: 'İçerik Üretici',
  country_manager: 'Ülke Müdürü',
  investor: 'Yatırımcı / Stratejik Ortak',
};

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tümü' },
  { value: 'submitted', label: 'Gönderildi' },
  { value: 'under_review', label: 'İnceleniyor' },
  { value: 'info_requested', label: 'Bilgi İstendi' },
  { value: 'approved', label: 'Onaylandı' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'withdrawn', label: 'Geri Çekildi' },
];

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  submitted: { label: 'Gönderildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'accent' },
  info_requested: { label: 'Bilgi İstendi', tone: 'neutral' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  withdrawn: { label: 'Geri Çekildi', tone: 'neutral' },
};

function statusMeta(value: string) {
  return STATUS_META[value] ?? { label: value, tone: 'neutral' as Tone };
}

interface PartnerApplicationRow {
  id: string;
  reference: string;
  program: string;
  status: string;
  full_name: string;
  email: string;
  country_code: string;
  city: string;
  company_name: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface PartnerApplicationDetail extends PartnerApplicationRow {
  agency_model: string | null;
  phone: string;
  preferred_language: string;
  address_line: string | null;
  legal_name: string | null;
  business_type: string | null;
  registration_number: string | null;
  tax_id: string | null;
  website_url: string | null;
  social_links: Record<string, unknown> | null;
  experience: string | null;
  creator_count: number | null;
  audience_size: string | null;
  operating_countries: string[] | null;
  payout_method: string | null;
  payout_country: string | null;
  bank_name: string | null;
  motivation: string | null;
  documents: unknown[];
  consent_terms: boolean;
  terms_accepted_at: string | null;
  consent_privacy: boolean;
  privacy_accepted_at: string | null;
  consent_marketing: boolean;
  source_page: string | null;
  review_note: string | null;
  events: { id: string; event_type: string; actor_email: string | null; note: string | null; created_at: string }[];
  emails: { id: string; kind: string; recipient: string; subject: string; status: string; created_at: string }[];
}

interface Paged<T> {
  items: T[];
  total: number;
}

export function PartnerApplicationsTab({
  onOpenApplication,
}: {
  onOpenApplication: (id: string) => void;
}) {
  const [status, setStatus] = useState('all');
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () =>
      adminRpc<Paged<PartnerApplicationRow>>('admin_partner_applications', {
        // The RPC filters on status::text, so the "Tümü" chip must be sent as null.
        p_status: status === 'all' ? null : status,
        p_program: null,
        p_search: null,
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
      {query.data && query.data.items.length === 0 ? (
        <EmptyBlock title="Başvuru yok" hint="Bu filtrelerle eşleşen web başvurusu bulunmuyor." />
      ) : null}
      {query.data?.items.map((row) => {
        const meta = statusMeta(row.status);
        return (
          <RowCard
            key={row.id}
            title={row.full_name}
            subtitle={`${PROGRAM_LABELS[row.program] || row.program} · ${row.country_code} · ${fmtDateTime(row.created_at)}`}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
            footer={
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {row.reference} · {row.email}
                </AppText>
              </View>
            }
            onPress={() => onOpenApplication(row.id)}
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

export function PartnerApplicationSheet({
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
    () => adminRpc<PartnerApplicationDetail>('admin_partner_application_detail', { p_id: id }),
    [id]
  );
  const query = useAdminQuery(load);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const data = query.data;
  const pending =
    data?.status === 'submitted' || data?.status === 'under_review' || data?.status === 'info_requested';

  const doAction = async (actionType: string) => {
    setBusy(actionType);
    setError(null);
    try {
      await adminRpc('admin_partner_application_action', {
        p_id: id,
        p_action: actionType,
        p_note: note.trim() || null,
        p_email_subject: null,
        p_email_body: null,
      });
      setNotice(
        actionType === 'approve'
          ? 'Başvuru onaylandı.'
          : actionType === 'reject'
            ? 'Başvuru reddedildi.'
            : actionType === 'request_info'
              ? 'Bilgi talebi gönderildi.'
              : 'İşlem kaydedildi.'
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
      title="Web başvurusu"
      subtitle={data ? `${data.reference} · ${data.full_name}` : undefined}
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
                { label: 'Referans', value: data.reference },
                {
                  label: 'Program',
                  value: PROGRAM_LABELS[data.program] || data.program,
                },
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={statusMeta(data.status).label}
                      tone={statusMeta(data.status).tone}
                    />
                  ),
                },
                { label: 'İsim', value: data.full_name },
                { label: 'Email', value: data.email },
                { label: 'Telefon', value: data.phone },
                { label: 'Dil', value: data.preferred_language },
                { label: 'Ülke', value: data.country_code },
                { label: 'Şehir', value: data.city },
                { label: 'Şirket', value: data.company_name || '—' },
                { label: 'Ticari unvan', value: data.legal_name || '—' },
                { label: 'İş tipi', value: data.business_type || '—' },
                { label: 'Website', value: data.website_url || '—' },
                { label: 'Ajans modeli', value: data.agency_model || '—' },
                { label: 'Deneyim', value: data.experience || '—' },
                { label: 'Motivasyon', value: data.motivation || '—' },
                {
                  label: 'Faaliyet ülkeleri',
                  value: data.operating_countries?.join(', ') || '—',
                },
                { label: 'Ödeme yöntemi', value: data.payout_method || '—' },
                { label: 'Kaynak sayfa', value: data.source_page || '—' },
                { label: 'Gönderim', value: fmtDateTime(data.created_at) },
                { label: 'İnceleme notu', value: data.review_note || '—' },
              ]}
            />
          </SectionCard>

          {data.events.length > 0 ? (
            <SectionCard title="Olay geçmişi">
              {data.events.map((ev) => (
                <View key={ev.id} style={{ marginBottom: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {ev.event_type} — {ev.actor_email || 'Sistem'} — {fmtDateTime(ev.created_at)}
                  </AppText>
                  {ev.note ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {'  '}{ev.note}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </SectionCard>
          ) : null}

          {data.emails.length > 0 ? (
            <SectionCard title="Email geçmişi">
              {data.emails.map((em) => (
                <View key={em.id} style={{ marginBottom: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {em.kind} — {em.recipient} — {em.status} — {fmtDateTime(em.created_at)}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Konu: {em.subject}
                  </AppText>
                </View>
              ))}
            </SectionCard>
          ) : null}

          {pending && canReview ? (
            <SectionCard
              title="Başvuru kararı"
              subtitle="Karar denetim kaydına yazılır."
            >
              <AppText variant="caption" color={colors.textSecondary}>
                Not / gerekçe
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
                  label="İncelemeye al"
                  icon="eye-outline"
                  tone="neutral"
                  disabled={busy !== null}
                  onPress={() => void doAction('start_review')}
                />
                <ActionPill
                  label="Bilgi iste"
                  icon="help-circle-outline"
                  tone="neutral"
                  disabled={busy !== null}
                  onPress={() => void doAction('request_info')}
                />
                <ActionPill
                  label="Reddet"
                  icon="close-circle"
                  tone="danger"
                  disabled={busy !== null}
                  onPress={() => void doAction('reject')}
                />
                <ActionPill
                  label="Onayla"
                  icon="checkmark-circle"
                  disabled={busy !== null}
                  onPress={() => void doAction('approve')}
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
