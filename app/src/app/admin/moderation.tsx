import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type KycRow, type Paged, type ReportDetail, type ReportRow } from '@/features/admin/api';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  REPORT_REASON_OPTIONS,
  REPORT_STATUS_OPTIONS,
  kycStatus,
  reportReason,
  reportStatus,
} from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'reports', label: 'Şikâyetler' },
  { key: 'kyc', label: 'KYC' },
];

const KYC_STATUS_OPTIONS = [
  { value: '', label: 'Tümü' },
  { value: 'pending', label: 'Bekliyor' },
  { value: 'verified', label: 'Doğrulandı' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'resubmission_required', label: 'Yeniden gönderim' },
];

function kycGenderLabel(value: string | null | undefined): string {
  if (value === 'female') return 'Kadın';
  if (value === 'male') return 'Erkek';
  if (value === 'other') return 'Diğer';
  return '—';
}

export default function AdminModerationScreen() {
  const params = useLocalSearchParams<{ report_id?: string; tab?: string }>();
  const initialReportId =
    typeof params.report_id === 'string' && params.report_id ? params.report_id : null;
  const [tab, setTab] = useState(params.tab === 'kyc' ? 'kyc' : 'reports');
  return (
    <AdminPage>
      <AdminHeader title="Moderasyon" subtitle="Şikâyetler ve kimlik doğrulama" />
      <TabsBar tabs={TABS} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'reports' ? <Reports initialReportId={initialReportId} /> : <Kyc />}
      </View>
    </AdminPage>
  );
}

function Reports({ initialReportId }: { initialReportId?: string | null }) {
  const { has } = useAdmin();
  const [status, setStatus] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(initialReportId ?? null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<Paged<ReportRow>>('admin_list_reports', {
        p_status: status || null,
        p_reason: reasonFilter || null,
        p_search: debounced || null,
        p_limit: 25,
        p_offset: offset,
      }),
    [status, reasonFilter, debounced, offset]
  );
  const query = useAdminQuery(load);

  if (!has('reports.view')) return <InfoBanner>Şikâyetler için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı adı veya şikâyet no" />
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...REPORT_STATUS_OPTIONS]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ChipBar
        options={[{ value: '', label: 'Tüm nedenler' }, ...REPORT_REASON_OPTIONS]}
        value={reasonFilter}
        onChange={(value) => {
          setReasonFilter(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Şikâyet bulunamadı" /> : null}
        {query.data?.rows.map((row) => (
          <SectionCard
            key={row.id}
            title={`${reportReason(row.reason).label} · @${row.reported_username}`}
            subtitle={`@${row.reporter_username} tarafından · ${fmtDateTime(row.created_at)}`}
            right={<StatusBadge label={reportStatus(row.status).label} tone={reportStatus(row.status).tone} />}
          >
            {row.details ? <AppText variant="caption" color={colors.textSecondary}>{row.details}</AppText> : null}
            <ActionPill label="Detayı aç" icon="chevron-forward" onPress={() => setSelected(row.id)} />
          </SectionCard>
        ))}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
      {selected ? <ReportDetailSheet reportId={selected} onClose={() => setSelected(null)} onChanged={query.reload} /> : null}
    </View>
  );
}

function ReportDetailSheet({ reportId, onClose, onChanged }: { reportId: string; onClose: () => void; onChanged: () => void }) {
  const { has } = useAdmin();
  const load = useCallback(() => adminRpc<ReportDetail>('admin_get_report', { p_report_id: reportId }), [reportId]);
  const query = useAdminQuery(load);
  const [next, setNext] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const report = query.data;

  const run = async () => {
    if (!next) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_report', {
        p_report_id: reportId,
        p_status: next,
        p_admin_note: reason.trim(),
        p_resolution: next === 'resolved' || next === 'dismissed' ? reason.trim() : null,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setNext(null);
      setReason('');
      query.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <Sheet visible title="Şikâyet detayı" onClose={onClose}>
      {query.loading && !report ? <LoadingBlock /> : null}
      {query.error && !report ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {report ? (
        <>
          <SectionCard title={`${reportReason(report.reason).label}`} subtitle={fmtDateTime(report.created_at)}>
            <KeyValueList
              rows={[
                { label: 'Durum', value: <StatusBadge label={reportStatus(report.status).label} tone={reportStatus(report.status).tone} /> },
                { label: 'Şikâyet eden', value: `@${report.reporter_username}` },
                { label: 'Şikâyet edilen', value: `@${report.reported_username}` },
                { label: 'Detay', value: report.details ?? '—' },
                { label: 'Yönetici notu', value: report.admin_note ?? '—' },
                { label: 'Çözüm', value: report.resolution ?? '—' },
                { label: 'İşleyen', value: report.handled_by_username ? `@${report.handled_by_username}` : '—' },
                { label: 'Sonuçlanma', value: report.resolved_at ? fmtDateTime(report.resolved_at) : '—' },
              ]}
            />
          </SectionCard>
          {has('reports.manage') ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {(report.status === 'open' || report.status === 'reviewing') ? (
                <>
                  <ActionPill label="İncele" tone="neutral" onPress={() => { setError(null); setReason(''); setNext('reviewing'); }} />
                  <ActionPill label="Çözüldü" onPress={() => { setError(null); setReason(''); setNext('resolved'); }} />
                  <ActionPill label="Reddet" tone="danger" onPress={() => { setError(null); setReason(''); setNext('dismissed'); }} />
                </>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}

      <ReasonSheet
        visible={next !== null}
        title={next ? `Şikâyet: ${reportStatus(next).label}` : ''}
        description="Not ve gerekçe şikâyet kaydına işlenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={next === 'dismissed'}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setNext(null);
            setReason('');
          }
        }}
        onConfirm={run}
      />
    </Sheet>
  );
}

function Kyc() {
  const { has } = useAdmin();
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<{ row: KycRow; next: string } | null>(null);
  const [reason, setReason] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<Paged<KycRow>>('admin_list_kyc', {
        p_status: status || null,
        p_search: debounced || null,
        p_limit: 25,
        p_offset: offset,
      }),
    [status, debounced, offset]
  );
  const query = useAdminQuery(load);

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_kyc_verification', {
        p_user_id: target.row.user_id,
        p_status: target.next,
        p_reason: reason.trim(),
        p_provider_reference: providerRef.trim() || null,
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      setProviderRef('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('kyc.view')) return <InfoBanner>KYC kayıtları için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı adı" />
      <ChipBar
        options={KYC_STATUS_OPTIONS}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="KYC kaydı yok" /> : null}
        {query.data?.rows.map((row) => {
          const meta = kycStatus(row.status);
          return (
            <SectionCard
              key={row.user_id}
              title={`@${row.username}`}
              subtitle={`${row.country_code ?? '—'} · ${kycGenderLabel(row.gender ?? row.profile_gender)} · ${row.document_count} belge · ${fmtDateTime(row.submitted_at)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              {row.decision_reason ? <AppText variant="small" color={colors.textSecondary}>{row.decision_reason}</AppText> : null}
              {has('kyc.review') && (row.status === 'pending' || row.status === 'resubmission_required') ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <ActionPill label="Onayla" icon="checkmark-circle" onPress={() => { setError(null); setReason(''); setProviderRef(''); setTarget({ row, next: 'verified' }); }} />
                  <ActionPill label="Reddet" icon="close-circle" tone="danger" onPress={() => { setError(null); setReason(''); setProviderRef(''); setTarget({ row, next: 'rejected' }); }} />
                  <ActionPill label="Yeniden gönderim" icon="refresh" tone="neutral" onPress={() => { setError(null); setReason(''); setProviderRef(''); setTarget({ row, next: 'resubmission_required' }); }} />
                </View>
              ) : null}
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={target ? `KYC: ${kycStatus(target.next).label}` : ''}
        description="Karar kullanıcıya yansıtılır ve denetim günlüğüne yazılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kararı kaydet"
        danger={target?.next === 'rejected'}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
          }
        }}
        onConfirm={run}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Sağlayıcı referansı (isteğe bağlı)
        </AppText>
        <TextInput
          value={providerRef}
          onChangeText={setProviderRef}
          placeholder="Örn. KYC-123456"
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          style={{
            height: 46,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.md,
            color: colors.text,
            fontSize: 15,
          }}
        />
      </ReasonSheet>
    </View>
  );
}
