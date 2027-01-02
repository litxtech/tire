import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminReportPeople,
  adminRpc,
  adminSendOfficialMessage,
  reportCourtOpen,
  type KycRow,
  type Paged,
  type ReportDetail,
  type ReportPerson,
  type ReportRow,
  type UserRow,
} from '@/features/admin/api';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { ManualKycSheet } from '@/features/admin/ManualKycSheet';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  ReportPersonAvatar,
  ReportPersonCard,
  ReportPersonChip,
  fallbackReportPerson,
  personDisplayName,
} from '@/features/admin/ReportPeople';
import { ReportSnapshotView } from '@/features/admin/ReportSnapshotView';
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

/** Şikâyet detayından uygulanabilen hesap işlemleri. */
type ReportAccountAction = 'ban' | 'delete';

const REPORT_BAN_PRESETS = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

function kycGenderLabel(value: string | null | undefined): string {
  if (value === 'female') return 'Kadın';
  if (value === 'male') return 'Erkek';
  if (value === 'other') return 'Diğer';
  return '—';
}

function reportPriorityLabel(value: string | null | undefined): string {
  switch (value) {
    case 'critical':
      return 'Kritik';
    case 'high':
      return 'Yüksek';
    case 'normal':
      return 'Normal';
    case 'low':
      return 'Düşük';
    default:
      return value || '—';
  }
}

/** Kişi kartlarını tek RPC ile çeker; RPC henüz yoksa sessizce boş harita döner. */
function useReportPeople(ids: string[]) {
  const key = ids.join(',');
  const load = useCallback(async () => {
    if (!key) return {};
    try {
      return await adminReportPeople(key.split(','));
    } catch {
      return {};
    }
  }, [key]);
  const query = useAdminQuery(load, key.length > 0);
  return { people: query.data ?? {}, reload: query.reload };
}

export default function AdminModerationScreen() {
  const params = useLocalSearchParams<{ report_id?: string; tab?: string }>();
  const initialReportId =
    typeof params.report_id === 'string' && params.report_id ? params.report_id : null;
  const [rawTab, setTab] = useState(params.tab === 'kyc' ? 'kyc' : 'reports');
  const canTab = useAdminTabGate('moderation');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader title="Moderasyon" subtitle="Şikâyetler ve kimlik doğrulama" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'reports' ? <Reports initialReportId={initialReportId} /> : <Kyc />}
      </View>
    </AdminPage>
  );
}

function Reports({ initialReportId }: { initialReportId?: string | null }) {
  const { has } = useAdmin();
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(initialReportId ?? null);
  const [notice, setNotice] = useState<string | null>(null);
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
  const peopleIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of query.data?.rows ?? []) {
      if (row.reporter_id) ids.add(row.reporter_id);
      if (row.reported_user_id) ids.add(row.reported_user_id);
    }
    return Array.from(ids).sort();
  }, [query.data]);
  const { people } = useReportPeople(peopleIds);
  const openPerson = useCallback(
    (userId: string) => {
      router.push(`/admin/person/${userId}` as Href);
    },
    [router]
  );

  if (!has('reports.view')) return <InfoBanner>Şikâyetler için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      {notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bildirimi kapat"
          onPress={() => setNotice(null)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: colors.accentSoft,
            borderRadius: radius.md,
            padding: spacing.md,
          }}
        >
          <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
          <AppText variant="caption" color={colors.accent} style={{ flex: 1 }}>
            {notice}
          </AppText>
          <Ionicons name="close" size={16} color={colors.accent} />
        </Pressable>
      ) : null}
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
        {query.data?.rows.map((row) => {
          const reasonMeta = reportReason(row.reason);
          const statusMeta = reportStatus(row.status);
          const reporter = people[row.reporter_id] ?? fallbackReportPerson(row.reporter_id, row.reporter_username);
          const reported = people[row.reported_user_id] ?? fallbackReportPerson(row.reported_user_id, row.reported_username);
          return (
            <SectionCard
              key={row.id}
              title={`${reasonMeta.label} · ${personDisplayName(reported)}`}
              subtitle={fmtDateTime(row.created_at)}
              right={<StatusBadge label={statusMeta.label} tone={statusMeta.tone} />}
            >
              <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: spacing.xs }}>
                <ReportPersonChip person={reporter} role="Şikayet eden" onPress={openPerson} />
                <ReportPersonChip person={reported} role="Şikayet edilen" tone="reported" onPress={openPerson} />
              </View>
              {row.content_preview ? (
                <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                  İçerik: {row.content_preview}
                </AppText>
              ) : null}
              {row.details ? <AppText variant="caption" color={colors.textSecondary}>{row.details}</AppText> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
                <ActionPill label="Detayı aç" icon="chevron-forward" onPress={() => setSelected(row.id)} />
                <AppText variant="caption" color={colors.muted}>
                  {row.has_snapshot === false ? 'Anlık görüntü yok' : 'Anlık görüntü kayıtlı'}
                </AppText>
              </View>
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
      {selected ? (
        <ReportDetailSheet
          reportId={selected}
          onClose={() => setSelected(null)}
          onChanged={query.reload}
          onAccountDeleted={(message) => {
            // Hesap imhası şikâyet satırını da kaldırır; detayı kapatıp listede bilgi ver.
            setSelected(null);
            setNotice(message);
            query.reload();
          }}
        />
      ) : null}
    </View>
  );
}

function ReportDetailSheet({
  reportId,
  onClose,
  onChanged,
  onAccountDeleted,
}: {
  reportId: string;
  onClose: () => void;
  onChanged: () => void;
  onAccountDeleted?: (message: string) => void;
}) {
  const { me, has, isSuper } = useAdmin();
  const router = useRouter();
  const load = useCallback(() => adminRpc<ReportDetail>('admin_get_report', { p_report_id: reportId }), [reportId]);
  const query = useAdminQuery(load);
  const [next, setNext] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [courtBusy, setCourtBusy] = useState(false);
  // Taraflara @sigo resmî hesabından mesaj: şikâyetin durumunu anlamak için
  // şikâyetçi ya da şikâyet edilenle doğrudan yazışma.
  const canMessage = has('official_messages.send');
  const canViewChats = has('chats.view');
  const [messageTarget, setMessageTarget] = useState<{ person: ReportPerson; role: string } | null>(null);
  const [messageText, setMessageText] = useState('');
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messageSent, setMessageSent] = useState<{ conversationId: string; name: string } | null>(null);
  // Hesap işlemleri: önce taraf seçilir, sonra ban/silme gerekçe sheet'i açılır.
  const [accountAction, setAccountAction] = useState<ReportAccountAction | null>(null);
  const [accountTarget, setAccountTarget] = useState<{ action: ReportAccountAction; person: ReportPerson } | null>(null);
  const [accountReason, setAccountReason] = useState('');
  const [banMode, setBanMode] = useState<'timed' | 'permanent'>('timed');
  const [banHours, setBanHours] = useState(24);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const report = query.data;
  const peopleIds = useMemo(() => {
    if (!report) return [] as string[];
    const ids = new Set<string>();
    if (report.reporter_id) ids.add(report.reporter_id);
    if (report.reported_user_id) ids.add(report.reported_user_id);
    const subjectId = report.content_snapshot?.subject?.user_id;
    if (subjectId) ids.add(subjectId);
    return Array.from(ids).sort();
  }, [report]);
  const { people, reload: reloadPeople } = useReportPeople(peopleIds);
  const openPerson = useCallback(
    (userId: string) => {
      if (!userId) return;
      // Kişi dosyası tam ekran açılır; alttaki şikâyet sayfası geri dönüşte
      // aynı filtre ve sayfa konumunda kalır.
      onClose();
      router.push(`/admin/person/${userId}` as Href);
    },
    [onClose, router]
  );

  // Hesap seçim listesi: şikayet eden, şikayet edilen ve (varsa) içerik sahibi.
  const accountCandidates = useMemo(() => {
    const result: { person: ReportPerson; role: string }[] = [];
    if (!report) return result;
    const seen = new Set<string>();
    const add = (userId: string | null | undefined, role: string, username?: string | null) => {
      if (!userId || seen.has(userId)) return;
      seen.add(userId);
      result.push({ person: people[userId] ?? fallbackReportPerson(userId, username), role });
    };
    add(report.reporter_id, 'Şikayet eden', report.reporter_username);
    add(report.reported_user_id, 'Şikayet edilen', report.reported_username);
    const subject = report.content_snapshot?.subject;
    add(subject?.user_id, 'İçerik sahibi', subject?.username);
    return result;
  }, [report, people]);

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

  const openCourt = async () => {
    if (courtBusy) return;
    setCourtBusy(true);
    setError(null);
    try {
      // Aynı şikayet edilen için açık mahkeme varsa sunucu o odayı döndürür.
      const court = await reportCourtOpen(reportId);
      setCourtBusy(false);
      onChanged();
      onClose();
      router.push(`/admin/court/${court.conversation_id}` as Href);
    } catch (caught) {
      setCourtBusy(false);
      setError(caught instanceof Error ? caught.message : 'Mahkeme açılamadı.');
    }
  };

  const openMessage = (person: ReportPerson, role: string) => {
    setMessageError(null);
    setMessageText('');
    setMessageTarget({ person, role });
  };

  const closeMessage = () => {
    if (messageBusy) return;
    setMessageTarget(null);
    setMessageText('');
    setMessageError(null);
  };

  // Şikâyet tarafının tüm sohbetlerini salt okunur denetim ekranında aç.
  const openUserChats = (person: ReportPerson) => {
    if (!person.user_id) return;
    onClose();
    router.push(
      `/admin/chats?user=${encodeURIComponent(person.user_id)}&name=${encodeURIComponent(
        personDisplayName(person)
      )}` as Href
    );
  };

  const sendMessage = async () => {
    if (!messageTarget || messageBusy) return;
    const body = messageText.trim();
    if (!body) {
      setMessageError('Mesaj metni girin.');
      return;
    }
    if (body.length > 4000) {
      setMessageError('Mesaj en fazla 4000 karakter olabilir.');
      return;
    }
    const person = messageTarget.person;
    setMessageBusy(true);
    setMessageError(null);
    try {
      const result = await adminSendOfficialMessage(person.user_id, body);
      setMessageBusy(false);
      setMessageTarget(null);
      setMessageText('');
      setMessageSent({
        conversationId: result?.conversation_id ?? '',
        name: personDisplayName(person),
      });
    } catch (caught) {
      setMessageBusy(false);
      setMessageError(caught instanceof Error ? caught.message : 'Mesaj gönderilemedi.');
    }
  };

  const closeAccountSheets = () => {
    if (accountBusy) return;
    setAccountAction(null);
    setAccountTarget(null);
    setAccountReason('');
    setAccountError(null);
  };

  const pickAccount = (person: ReportPerson) => {
    if (!accountAction) return;
    const action = accountAction;
    setAccountError(null);
    setAccountReason('');
    setBanMode('timed');
    setBanHours(24);
    setAccountAction(null);
    setAccountTarget({ action, person });
  };

  const runAccountAction = async () => {
    if (!accountTarget || accountBusy) return;
    const { action, person } = accountTarget;
    const display = personDisplayName(person);
    const note = accountReason.trim();
    if (action === 'delete' && note.length < 10) {
      setAccountError('Silme gerekçesi en az 10 karakter olmalıdır.');
      return;
    }
    if (action === 'ban' && note.length < 3) {
      setAccountError('Ban gerekçesi en az 3 karakter olmalıdır.');
      return;
    }
    setAccountBusy(true);
    setAccountError(null);
    try {
      if (action === 'ban') {
        await adminRpc('admin_ban_user', {
          p_user_id: person.user_id,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: note,
        });
        setAccountBusy(false);
        setAccountTarget(null);
        setAccountReason('');
        setNotice(
          `${display} hesabı ${banMode === 'timed' ? `${banHours} saat süreyle` : 'kalıcı olarak'} yasaklandı; kullanıcıya bildirim gönderildi. Şikâyetçiler de sonuç bilgisini alır.`
        );
        query.reload();
        reloadPeople();
        onChanged();
      } else {
        await adminRpc('admin_hard_delete_user', {
          p_user_id: person.user_id,
          p_reason: note,
        });
        setAccountBusy(false);
        setAccountTarget(null);
        setAccountReason('');
        const reporterNotified = person.user_id === report?.reported_user_id;
        onAccountDeleted?.(
          `${display} hesabı kalıcı olarak silindi ve kurtarma arşivine taşındı${reporterNotified ? '; şikâyetçilere hesap silindi bildirimi gönderildi' : ''}.`
        );
      }
    } catch (caught) {
      setAccountBusy(false);
      setAccountError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const reporter = report
    ? people[report.reporter_id] ?? fallbackReportPerson(report.reporter_id, report.reporter_username)
    : null;
  const reported = report
    ? people[report.reported_user_id] ?? fallbackReportPerson(report.reported_user_id, report.reported_username)
    : null;
  const statusMeta = report ? reportStatus(report.status) : null;
  const rows: { label: string; value: ReactNode }[] = report
    ? [
        {
          label: 'Durum',
          value: statusMeta ? <StatusBadge label={statusMeta.label} tone={statusMeta.tone} /> : '—',
        },
        ...(report.priority ? [{ label: 'Öncelik', value: reportPriorityLabel(report.priority) }] : []),
        { label: 'Detay', value: report.details ?? '—' },
        { label: 'Yönetici notu', value: report.admin_note ?? '—' },
        { label: 'Çözüm', value: report.resolution ?? '—' },
        { label: 'İşleyen', value: report.handled_by_username ? `@${report.handled_by_username}` : '—' },
        { label: 'Sonuçlanma', value: report.resolved_at ? fmtDateTime(report.resolved_at) : '—' },
      ]
    : [];

  return (
    <Sheet visible title="Şikâyet detayı" onClose={onClose}>
      {query.loading && !report ? <LoadingBlock /> : null}
      {query.error && !report ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {report ? (
        <>
          <SectionCard title={`${reportReason(report.reason).label}`} subtitle={fmtDateTime(report.created_at)}>
            <KeyValueList rows={rows} />
          </SectionCard>

          <SectionCard
            title="Taraflar"
            subtitle={
              canMessage
                ? 'Karta dokununca kişi dosyası açılır; Mesaj ile doğrudan yazışabilirsiniz'
                : 'Karta dokununca kişi dosyası açılır'
            }
          >
            {reporter ? (
              <View style={{ gap: spacing.xs }}>
                <ReportPersonCard person={reporter} role="Şikayet eden" onPress={openPerson} />
                {canMessage || canViewChats ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {canMessage ? (
                      <ActionPill
                        label={`Mesaj gönder · ${personDisplayName(reporter)}`}
                        icon="chatbubble-ellipses-outline"
                        tone="neutral"
                        onPress={() => openMessage(reporter, 'Şikayet eden')}
                      />
                    ) : null}
                    {canViewChats ? (
                      <ActionPill
                        label={`Sohbetleri gör · ${personDisplayName(reporter)}`}
                        icon="chatbubbles-outline"
                        tone="neutral"
                        onPress={() => openUserChats(reporter)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
            {reported ? (
              <View style={{ gap: spacing.xs }}>
                <ReportPersonCard person={reported} role="Şikayet edilen" onPress={openPerson} />
                {canMessage || canViewChats ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {canMessage ? (
                      <ActionPill
                        label={`Mesaj gönder · ${personDisplayName(reported)}`}
                        icon="chatbubble-ellipses-outline"
                        tone="neutral"
                        onPress={() => openMessage(reported, 'Şikayet edilen')}
                      />
                    ) : null}
                    {canViewChats ? (
                      <ActionPill
                        label={`Sohbetleri gör · ${personDisplayName(reported)}`}
                        icon="chatbubbles-outline"
                        tone="neutral"
                        onPress={() => openUserChats(reported)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
            {messageSent ? (
              <View style={{ gap: spacing.xs }}>
                <InfoBanner>
                  {messageSent.name} kullanıcısına mesaj gönderildi; yanıtı uygulamadaki Destek
                  kutusuna düşer.
                </InfoBanner>
                {messageSent.conversationId ? (
                  <ActionPill
                    label="Sohbeti aç"
                    icon="open-outline"
                    tone="neutral"
                    onPress={() => {
                      const conversationId = messageSent.conversationId;
                      onClose();
                      router.push(
                        `/destek/official?conversation=${encodeURIComponent(conversationId)}` as Href
                      );
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </SectionCard>

          {report.content_snapshot ? (
            <ReportSnapshotView snapshot={report.content_snapshot} onOpenPerson={openPerson} />
          ) : (
            <InfoBanner tone="warning">
              Bu şikâyet için içerik anlık görüntüsü kaydedilmemiş (eski kayıt ya da manuel bildirim). Yalnızca
              yukarıdaki şikâyet bilgileri ve taraflar görüntülenebilir.
            </InfoBanner>
          )}

          {has('users.manage') ? (
            <SectionCard
              title="Hesap işlemleri"
              subtitle="Taraflardan birini seçip banlayın veya hesabı kalıcı silin"
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Banla"
                  icon="ban-outline"
                  tone="danger"
                  onPress={() => {
                    setNotice(null);
                    setAccountError(null);
                    setAccountAction('ban');
                  }}
                />
                {isSuper ? (
                  <ActionPill
                    label="Hesabı sil"
                    icon="trash-outline"
                    tone="danger"
                    onPress={() => {
                      setNotice(null);
                      setAccountError(null);
                      setAccountAction('delete');
                    }}
                  />
                ) : null}
              </View>
              {accountAction ? (
                <View style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                      {accountAction === 'delete' ? 'Silinecek hesabı seçin' : 'Banlanacak hesabı seçin'}
                    </AppText>
                    <ActionPill label="Vazgeç" tone="neutral" onPress={closeAccountSheets} />
                  </View>
                  {accountCandidates.map(({ person, role }) => {
                    const isSelf = me?.user_id === person.user_id;
                    const closed = person.account_status === 'closed';
                    const blocked = isSelf || person.deleted || (accountAction === 'ban' && closed);
                    const blockedLabel = isSelf
                      ? 'Kendi hesabın'
                      : person.deleted
                        ? 'Hesap silinmiş'
                        : accountAction === 'ban' && closed
                          ? 'Hesap kapalı'
                          : null;
                    return (
                      <Pressable
                        key={person.user_id}
                        accessibilityRole="button"
                        accessibilityLabel={`${role}: ${personDisplayName(person)}`}
                        accessibilityState={{ disabled: blocked }}
                        disabled={blocked}
                        onPress={() => pickAccount(person)}
                        style={({ pressed }) => [
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                            borderRadius: radius.md,
                            backgroundColor: colors.surface,
                            padding: spacing.sm,
                            opacity: blocked ? 0.5 : 1,
                          },
                          pressed ? { opacity: 0.75 } : null,
                        ]}
                      >
                        <ReportPersonAvatar person={person} size={44} />
                        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                          <AppText variant="caption" color={colors.textSecondary}>
                            {role}
                          </AppText>
                          <AppText style={{ fontWeight: '700' }} numberOfLines={1}>
                            {personDisplayName(person)}
                          </AppText>
                          {person.username ? (
                            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                              @{person.username}
                            </AppText>
                          ) : null}
                        </View>
                        {blockedLabel ? (
                          <AppText variant="caption" color={colors.muted}>
                            {blockedLabel}
                          </AppText>
                        ) : (
                          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                        )}
                      </Pressable>
                    );
                  })}
                  {accountCandidates.length === 0 ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      Bu şikâyette işlem uygulanabilecek canlı hesap görünmüyor.
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.textSecondary}>
                    {accountAction === 'delete'
                      ? 'Silme işlemi hesabı canlı sistemden kaldırır, kurtarma arşivine taşır ve şikâyet kaydını kapatır.'
                      : 'Ban sonrası kullanıcının oturumları kapanır; kullanıcı ve açık şikâyetlerin sahipleri bilgilendirilir.'}
                  </AppText>
                </View>
              ) : null}
              {notice ? <InfoBanner>{notice}</InfoBanner> : null}
              <AppText variant="caption" color={colors.textSecondary}>
                Ban süreli ya da kalıcı uygulanır, kullanıcının oturumları kapatılır. Hesap silme yalnızca süper
                yöneticiye açıktır ve kurtarma arşivine taşır.
              </AppText>
            </SectionCard>
          ) : null}

          {has('reports.manage') ? (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {(report.status === 'open' || report.status === 'reviewing') ? (
                  <>
                    <ActionPill label="İncele" tone="neutral" onPress={() => { setError(null); setReason(''); setNext('reviewing'); }} />
                    <ActionPill label="Çözüldü" onPress={() => { setError(null); setReason(''); setNext('resolved'); }} />
                    <ActionPill label="Reddet" tone="danger" onPress={() => { setError(null); setReason(''); setNext('dismissed'); }} />
                  </>
                ) : null}
                {report.status !== 'dismissed' ? (
                  <ActionPill
                    label={courtBusy ? 'Mahkeme açılıyor…' : 'Mahkeme kur'}
                    icon="scale-outline"
                    tone="neutral"
                    disabled={courtBusy}
                    onPress={() => void openCourt()}
                  />
                ) : null}
              </View>
              {error && next === null ? (
                <AppText variant="caption" color={colors.danger}>
                  {error}
                </AppText>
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

      <ReasonSheet
        visible={accountTarget?.action === 'ban'}
        title={accountTarget ? `Hesabı banla · ${personDisplayName(accountTarget.person)}` : ''}
        description="Hesap yasaklanır ve tüm oturumları kapatılır; süre ve gerekçe kullanıcıya bildirilir. Bu işlem denetim kaydına yazılır."
        reason={accountReason}
        onChangeReason={setAccountReason}
        confirmLabel={banMode === 'timed' ? `${banHours} saat banla` : 'Kalıcı banla'}
        danger
        busy={accountBusy}
        error={accountError}
        confirmDisabled={accountReason.trim().length < 3}
        onCancel={closeAccountSheets}
        onConfirm={() => void runAccountAction()}
      >
        <View style={{ gap: spacing.sm }}>
          <ChipBar
            options={[
              { value: 'timed', label: 'Süreli' },
              { value: 'permanent', label: 'Kalıcı' },
            ]}
            value={banMode}
            onChange={(value) => setBanMode(value === 'permanent' ? 'permanent' : 'timed')}
            scroll={false}
          />
          {banMode === 'timed' ? (
            <ChipBar
              options={REPORT_BAN_PRESETS.map((preset) => ({
                value: String(preset.hours),
                label: preset.label,
              }))}
              value={String(banHours)}
              onChange={(value) => setBanHours(Number(value))}
              scroll={false}
            />
          ) : (
            <AppText variant="caption" color={colors.warning}>
              Kalıcı ban bir yönetici kaldırana kadar sürer; kullanıcının tüm oturumları kapatılır.
            </AppText>
          )}
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={accountTarget?.action === 'delete'}
        title={accountTarget ? `Hesabı kalıcı olarak sil · ${personDisplayName(accountTarget.person)}` : ''}
        description="Kullanıcı canlı sistemden kalıcı olarak silinir. Yalnızca süper yönetici yapabilir; kurtarma arşivi Silinen Kullanıcılar ekranında tutulur."
        reason={accountReason}
        onChangeReason={setAccountReason}
        confirmLabel="Kalıcı olarak sil"
        reasonLabel="Silme gerekçesi (en az 10 karakter)"
        reasonPlaceholder="En az 10 karakterlik silme gerekçesini yazın…"
        danger
        busy={accountBusy}
        error={accountError}
        confirmDisabled={accountReason.trim().length < 10}
        onCancel={closeAccountSheets}
        onConfirm={() => void runAccountAction()}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Kullanıcının profili, içeriği, cihazları ve ekran görüntüsü deneme kayıtları silinir.
          Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Bu işlem geri alınamaz.
        </AppText>
      </ReasonSheet>

      <ReasonSheet
        visible={messageTarget !== null}
        title={messageTarget ? `Mesaj gönder · ${messageTarget.role}` : ''}
        description={
          messageTarget
            ? `${personDisplayName(messageTarget.person)}${
                messageTarget.person.username ? ` (@${messageTarget.person.username})` : ''
              }`
            : undefined
        }
        reason={messageText}
        onChangeReason={setMessageText}
        confirmLabel={messageBusy ? 'Gönderiliyor…' : 'Mesajı gönder'}
        busy={messageBusy}
        error={messageError}
        confirmDisabled={messageText.trim().length === 0}
        reasonLabel="Mesajınız"
        reasonPlaceholder="Kullanıcıya sormak istediğiniz durumu yazın…"
        maxReasonLength={4000}
        infoText="Mesaj @sigo resmî hesabından iletilir; kullanıcı bildirim alır. Yanıtı Destek > @sigo gelen kutusunda görünür."
        onCancel={closeMessage}
        onConfirm={() => void sendMessage()}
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
  const [notice, setNotice] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualUser, setManualUser] = useState<UserRow | null>(null);
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const canSearchUsers = has('users.view');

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
  const userSearch = useAdminQuery(
    useCallback(
      () =>
        term.length < 2 || !canSearchUsers
          ? Promise.resolve({
              rows: [] as UserRow[],
              total: 0,
              limit: 8,
              offset: 0,
            })
          : adminRpc<Paged<UserRow>>('admin_list_users', {
              p_search: term,
              p_limit: 8,
              p_offset: 0,
            }),
      [term, canSearchUsers]
    ),
    canSearchUsers
  );
  const openManual = (user: UserRow | null = null) => {
    setNotice(null);
    setManualUser(user);
    setManualOpen(true);
  };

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
      <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı adı, ad, e-posta, hesap no veya ID ara" />
      <ChipBar
        options={KYC_STATUS_OPTIONS}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {term.length >= 2 && canSearchUsers ? (
          <SectionCard title="Kullanıcı arama" subtitle={`“${term}” için eşleşen hesaplar`}>
            {userSearch.loading && !userSearch.data ? (
              <LoadingBlock label="Kullanıcılar aranıyor…" />
            ) : null}
            {userSearch.error ? (
              <ErrorBlock message={userSearch.error} onRetry={userSearch.reload} />
            ) : null}
            {userSearch.data?.rows.length === 0 && !userSearch.loading ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Kullanıcı bulunamadı.
              </AppText>
            ) : null}
            {userSearch.data?.rows.map((row) => {
              const meta = kycStatus(row.kyc_status);
              return (
                <View key={row.id} style={{ gap: spacing.xs, paddingVertical: spacing.xs }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: spacing.xs,
                    }}
                  >
                    <AppText variant="body" style={{ fontWeight: '600' }}>
                      @{row.username}
                    </AppText>
                    {row.full_name ? (
                      <AppText variant="small" color={colors.textSecondary}>
                        {row.full_name}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {[
                      row.public_id ? `Hesap no ${row.public_id}` : shortId(row.id),
                      row.email ?? 'E-posta gizli',
                    ].join(' · ')}
                  </AppText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: spacing.xs,
                    }}
                  >
                    {row.kyc_status ? <StatusBadge label={meta.label} tone={meta.tone} /> : null}
                    {row.kyc_status === 'verified' ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="shield-checkmark" size={16} color={colors.success} />
                        <AppText variant="caption" color={colors.success}>
                          Kimlik doğrulandı
                        </AppText>
                      </View>
                    ) : has('kyc.review') ? (
                      <ActionPill
                        label="Manuel doğrula"
                        icon="shield-checkmark-outline"
                        onPress={() => openManual(row)}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </SectionCard>
        ) : null}
        {has('kyc.review') && canSearchUsers ? (
          <SectionCard
            title="Manuel kimlik doğrulama"
            subtitle="Belge veya kullanıcı bilgisi olmadan kullanıcıyı doğrula."
          >
            <ActionPill
              label="Kullanıcı seç ve doğrula"
              icon="shield-checkmark-outline"
              onPress={() => openManual()}
            />
          </SectionCard>
        ) : null}
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="KYC kaydı yok" /> : null}
        {query.data?.rows.map((row, index) => {
          const meta = kycStatus(row.status);
          return (
            <SectionCard
              key={`${row.user_id}-${index}`}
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
        reasonLabel={
          target?.next === 'verified' ? 'Karar notu (isteğe bağlı)' : 'İşlem nedeni (zorunlu)'
        }
        busy={busy}
        error={error}
        confirmDisabled={target?.next !== 'verified' && reason.trim().length < 3}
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
      {manualOpen ? (
        <ManualKycSheet
          key={manualUser?.id ?? 'manual'}
          visible
          initialUser={manualUser}
          onClose={() => {
            setManualOpen(false);
            setManualUser(null);
          }}
          onDone={(message) => {
            setNotice(message);
            query.reload();
            userSearch.reload();
          }}
        />
      ) : null}
    </View>
  );
}
