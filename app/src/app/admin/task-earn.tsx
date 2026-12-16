import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import type { Tone } from '@/features/admin/labels';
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
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import { taskEvidenceUrl } from '@/features/taskEarn/upload';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Onay bekleyen' },
  { value: 'in_review', label: 'İncelemede' },
  { value: 'evidence_needed', label: 'Kanıt bekleniyor' },
  { value: 'appealed', label: 'İtiraz' },
  { value: 'approved', label: 'Onaylanan' },
  { value: 'rewarded', label: 'Ödenen' },
  { value: 'rejected', label: 'Reddedilen' },
  { value: 'expired', label: 'Süresi dolan' },
  { value: '', label: 'Tümü' },
];

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Onay bekliyor', tone: 'warning' },
  in_review: { label: 'İncelemede', tone: 'accent' },
  evidence_needed: { label: 'Kanıt bekleniyor', tone: 'warning' },
  appealed: { label: 'İtiraz', tone: 'danger' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rewarded: { label: 'Ödendi', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
  cancelled: { label: 'İptal edildi', tone: 'neutral' },
};

const FORM_LABELS: Record<string, string> = {
  favorite_feature: 'En sevdiği özellik',
  improve: 'Geliştirilmesi gereken',
  issues: 'Yaşadığı sorunlar',
  ideas: 'Öneriler',
  rating: 'Puan',
  screen: 'Ekran',
  device: 'Cihaz',
  severity: 'Önem',
  platform: 'Platform',
};

interface EarnSubmissionRow {
  id: string;
  status: string;
  submitted_at: string;
  review_eligible_at: string;
  decided_at: string | null;
  coins_awarded: number;
  suspicious: boolean;
  risk_score: number;
  attempt_no: number;
  task_id: string;
  task_code: string;
  task_title: Record<string, string> | null;
  category: string | null;
  reward_coins: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  evidence_count: number;
}

interface EarnEvidence {
  id: string;
  kind: string;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  note: string | null;
  content_hash: string;
  created_at: string;
}

interface EarnDetail {
  submission: {
    id: string;
    status: string;
    title: string | null;
    body: string | null;
    form: Record<string, unknown> | null;
    submitted_at: string;
    review_eligible_at: string;
    decided_at: string | null;
    decision_reason: string | null;
    coins_awarded: number;
    risk_score: number;
    suspicious: boolean;
    attempt_no: number;
    review_round: number;
  };
  task: {
    id: string;
    code: string;
    title: Record<string, string> | null;
    reward_coins: number;
    category: string | null;
    requires_evidence: boolean;
    ends_at: string | null;
  };
  user: {
    id: string;
    username: string;
    avatar_url: string | null;
    country_code: string | null;
    created_at: string;
  } | null;
  evidence: EarnEvidence[];
  reviews: {
    id: string;
    action: string;
    previous_status: string | null;
    new_status: string;
    reason: string | null;
    coins_delta: number;
    reviewer: string | null;
    created_at: string;
  }[];
  appeal: {
    id: string;
    status: string;
    reason: string;
    resolution: string | null;
    created_at: string;
    resolved_at: string | null;
  } | null;
  flags: {
    id: string;
    flag_type: string;
    severity: number;
    status: string;
    details: unknown;
    created_at: string;
  }[];
  reward: {
    id: string;
    status: string;
    coins: number;
    credited_at: string | null;
    created_at: string;
  } | null;
  signedUrls: Record<string, string>;
}

function statusMeta(status: string): { label: string; tone: Tone } {
  return STATUS_META[status] ?? { label: status, tone: 'neutral' };
}

function localizedTitle(title: Record<string, string> | null | undefined, fallback: string): string {
  if (!title) return fallback;
  return title.tr || title.en || Object.values(title).find(Boolean) || fallback;
}

function formatFormValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export default function AdminTaskEarnScreen() {
  const params = useLocalSearchParams<{ submission_id?: string; status?: string }>();
  const initialSubmissionId =
    typeof params.submission_id === 'string' && params.submission_id ? params.submission_id : null;
  const initialStatus =
    typeof params.status === 'string' &&
    (params.status === '' || STATUS_OPTIONS.some((option) => option.value === params.status))
      ? params.status
      : 'pending';
  const { has } = useAdmin();
  const canView = has('tasks.view');

  const [status, setStatus] = useState(initialStatus);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(initialSubmissionId);

  const load = useCallback(
    () =>
      adminRpc<Paged<EarnSubmissionRow>>('admin_list_task_earn_submissions', {
        p_status: status || null,
        p_category: null,
        p_task_id: null,
        p_search: null,
        p_from: null,
        p_to: null,
        p_suspicious: null,
        p_limit: 25,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load, canView);

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Görev Onayları" subtitle="Task & Earn inceleme kuyruğu" />
        <InfoBanner tone="warning">Görev gönderimlerini görmek için tasks.view yetkisi gerekir.</InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader
        title="Görev Onayları"
        subtitle="Kullanıcı görev kanıtlarını incele; onaylayınca coin anında yüklenir"
      />
      <InfoBanner>
        Tüm kanıtlı görev ödemeleri yönetici onayına tabidir. Onayladığınızda coin kullanıcının
        cüzdanına yüklenir; işlem denetim kaydına yazılır.
      </InfoBanner>
      <View style={{ marginTop: spacing.sm }}>
        <ChipBar
          options={STATUS_OPTIONS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock title="Bu filtrede görev gönderimi yok" />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = statusMeta(row.status);
          return (
            <SectionCard
              key={row.id}
              title={`@${row.username} · ${localizedTitle(row.task_title, row.task_code)}`}
              subtitle={`${fmtDateTime(row.submitted_at)} · ${row.evidence_count} kanıt · +${fmtCoins(row.reward_coins)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {row.suspicious ? <StatusBadge label={`Risk ${row.risk_score}`} tone="danger" /> : null}
                {row.attempt_no > 1 ? <StatusBadge label={`Deneme #${row.attempt_no}`} tone="neutral" /> : null}
                {row.coins_awarded > 0 ? (
                  <StatusBadge label={`Ödenen ${fmtCoins(row.coins_awarded)}`} tone="success" />
                ) : null}
              </View>
              <ActionPill label="İncele" icon="eye-outline" onPress={() => setSelected(row.id)} />
            </SectionCard>
          );
        })}
        {query.data ? (
          <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} />
        ) : null}
      </ScrollView>
      {selected ? (
        <SubmissionDetailSheet
          key={selected}
          submissionId={selected}
          onClose={() => setSelected(null)}
          onChanged={query.reload}
        />
      ) : null}
    </AdminPage>
  );
}

function SubmissionDetailSheet({
  submissionId,
  onClose,
  onChanged,
}: {
  submissionId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const canManage = has('tasks.manage');

  const load = useCallback(async (): Promise<EarnDetail> => {
    const detail = await adminRpc<Omit<EarnDetail, 'signedUrls'>>('admin_get_task_earn_submission', {
      p_submission_id: submissionId,
    });
    const entries = await Promise.all(
      detail.evidence.map(async (item) => {
        const url = await taskEvidenceUrl(item.storage_path).catch(() => null);
        return [item.storage_path, url] as const;
      })
    );
    const signedUrls: Record<string, string> = {};
    for (const [path, url] of entries) {
      if (path && url) signedUrls[path] = url;
    }
    return { ...detail, signedUrls };
  }, [submissionId]);

  const query = useAdminQuery(load);
  const detail = query.data;

  const [reasonMode, setReasonMode] = useState<'reject' | 'request_evidence' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const runAction = async (action: 'approve' | 'reject' | 'request_evidence', actionReason: string | null) => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = await adminRpc<{ ok?: boolean; already_rewarded?: boolean; reward?: { coins?: number } | null }>(
        'admin_review_task_earn_submission',
        {
          p_submission_id: submissionId,
          p_action: action,
          p_reason: actionReason,
          p_coins: null,
        }
      );
      setBusy(false);
      setReasonMode(null);
      setReason('');
      setNotice(
        action === 'approve'
          ? result?.already_rewarded
            ? 'Bu gönderim zaten ödüllendirilmişti.'
            : `Görev onaylandı; ${fmtCoins(result?.reward?.coins ?? detail?.task.reward_coins)} coin yüklendi.`
          : action === 'reject'
            ? 'Gönderim reddedildi ve kullanıcıya bildirildi.'
            : 'Kullanıcıdan yeniden kanıt istendi.'
      );
      query.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      const message = caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.';
      if (reasonMode) setActionError(message);
      else setActionError(message);
    }
  };

  const confirmApprove = () => {
    if (!detail || busy) return;
    const coins = detail.task.reward_coins;
    const username = detail.user?.username ?? 'kullanıcı';
    const message = `@${username} kullanıcısının gönderimi onaylanacak ve ${coins} coin cüzdanına yüklenecek. Onaylıyor musunuz?`;
    setActionError(null);
    if (Platform.OS === 'web') {
      const ok = typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(message) : true;
      if (ok) void runAction('approve', null);
      return;
    }
    Alert.alert('Görevi onayla', message, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Onayla ve coin yükle', onPress: () => void runAction('approve', null) },
    ]);
  };

  const submission = detail?.submission;
  const task = detail?.task;
  const meta = submission ? statusMeta(submission.status) : null;
  const formEntries = Object.entries(submission?.form ?? {});
  const canApprove = Boolean(canManage && submission && submission.status !== 'rewarded');
  const canReasonAction = Boolean(canManage && submission && submission.status !== 'rewarded');

  return (
    <>
      <Sheet
        visible
        title="Görev gönderimi"
        subtitle={task ? localizedTitle(task.title, task.code) : 'Yükleniyor…'}
        onClose={() => {
          if (!busy) onClose();
        }}
      >
        {query.loading && !detail ? <LoadingBlock /> : null}
        {query.error && !detail ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
        {actionError && !reasonMode ? <InfoBanner tone="danger">{actionError}</InfoBanner> : null}
        {detail && submission && task ? (
          <>
            <SectionCard
              title={detail.user ? `@${detail.user.username}` : 'Kullanıcı'}
              subtitle={detail.user ? `Ülke: ${detail.user.country_code ?? '—'} · Kayıt: ${fmtDateTime(detail.user.created_at)}` : undefined}
              right={<StatusBadge label={meta?.label ?? submission.status} tone={meta?.tone ?? 'neutral'} />}
            >
              <KeyValueList
                rows={[
                  { label: 'Görev ödülü', value: `+${fmtCoins(task.reward_coins)} coin` },
                  { label: 'Gönderim', value: fmtDateTime(submission.submitted_at) },
                  { label: 'Deneme', value: `#${submission.attempt_no} (tur ${submission.review_round + 1})` },
                  { label: 'Risk puanı', value: fmtNumber(submission.risk_score) },
                  ...(submission.decided_at ? [{ label: 'Karar zamanı', value: fmtDateTime(submission.decided_at) }] : []),
                  ...(submission.decision_reason ? [{ label: 'Karar notu', value: submission.decision_reason }] : []),
                  ...(submission.coins_awarded > 0
                    ? [{ label: 'Yüklenen coin', value: fmtCoins(submission.coins_awarded) }]
                    : []),
                ]}
              />
            </SectionCard>

            {submission.suspicious || detail.flags.length > 0 ? (
              <InfoBanner tone="warning">
                {detail.flags.length > 0
                  ? detail.flags
                      .map((flag) => `${flag.flag_type} (${flag.severity}) · ${flag.status}`)
                      .join('\n')
                  : `Bu gönderim riskli işaretlendi (puan ${submission.risk_score}).`}
              </InfoBanner>
            ) : null}

            {submission.title || submission.body || formEntries.length > 0 ? (
              <SectionCard title="Kullanıcı açıklaması">
                {submission.title ? (
                  <View style={{ gap: 2 }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Başlık
                    </AppText>
                    <AppText variant="body">{submission.title}</AppText>
                  </View>
                ) : null}
                {submission.body ? (
                  <View style={{ gap: 2 }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Açıklama
                    </AppText>
                    <AppText variant="body">{submission.body}</AppText>
                  </View>
                ) : null}
                {formEntries.length > 0 ? (
                  <KeyValueList
                    rows={formEntries.map(([key, value]) => ({
                      label: FORM_LABELS[key] ?? key.replace(/_/g, ' '),
                      value: formatFormValue(value),
                    }))}
                  />
                ) : null}
              </SectionCard>
            ) : null}

            <SectionCard title={`Kanıtlar (${detail.evidence.length})`}>
              {detail.evidence.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Bu gönderimde kanıt dosyası yok.
                </AppText>
              ) : null}
              {detail.evidence.map((item) => {
                const url = item.storage_path ? detail.signedUrls[item.storage_path] : null;
                return (
                  <View key={item.id} style={{ gap: spacing.sm, backgroundColor: colors.surfaceStrong, borderRadius: radius.md, padding: spacing.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Ionicons
                        name={item.kind === 'image' ? 'image-outline' : item.kind === 'video' ? 'videocam-outline' : 'document-outline'}
                        size={18}
                        color={colors.accent}
                      />
                      <View style={{ flex: 1 }}>
                        <AppText variant="caption" style={{ fontWeight: '600' }}>
                          {item.kind === 'image' ? 'Görsel' : item.kind === 'video' ? 'Video' : item.kind} · {item.mime_type ?? '—'}
                        </AppText>
                        <AppText variant="small" color={colors.muted}>
                          {item.size_bytes ? `${(item.size_bytes / (1024 * 1024)).toFixed(2)} MB` : '—'}
                          {item.duration_seconds ? ` · ${item.duration_seconds} sn` : ''}
                        </AppText>
                      </View>
                    </View>
                    {item.note ? (
                      <AppText variant="caption" color={colors.textSecondary}>
                        Not: {item.note}
                      </AppText>
                    ) : null}
                    {url && item.kind === 'image' ? (
                      <Image
                        source={{ uri: url }}
                        style={{ width: '100%', height: 200, borderRadius: radius.md, backgroundColor: colors.surface }}
                        contentFit="contain"
                      />
                    ) : null}
                    {url ? (
                      <ActionPill
                        label={item.kind === 'image' ? 'Görseli tam ekran aç' : 'Kanıtı aç'}
                        icon="open-outline"
                        tone="neutral"
                        onPress={() => void Linking.openURL(url).catch(() => undefined)}
                      />
                    ) : (
                      <AppText variant="small" color={colors.muted}>
                        Kanıt bağlantısı oluşturulamadı.
                      </AppText>
                    )}
                  </View>
                );
              })}
            </SectionCard>

            {detail.appeal ? (
              <SectionCard title="İtiraz" right={<StatusBadge label={detail.appeal.status} tone={detail.appeal.status === 'pending' ? 'warning' : 'neutral'} />}>
                <KeyValueList
                  rows={[
                    { label: 'İtiraz gerekçesi', value: detail.appeal.reason },
                    ...(detail.appeal.resolution ? [{ label: 'Çözüm', value: detail.appeal.resolution }] : []),
                    { label: 'Tarih', value: fmtDateTime(detail.appeal.created_at) },
                  ]}
                />
              </SectionCard>
            ) : null}

            {detail.reward ? (
              <SectionCard title="Ödül kaydı">
                <KeyValueList
                  rows={[
                    {
                      label: 'Durum',
                      value: (
                        <StatusBadge
                          label={detail.reward.status}
                          tone={detail.reward.status === 'credited' ? 'success' : detail.reward.status === 'held' ? 'warning' : 'neutral'}
                        />
                      ),
                    },
                    { label: 'Coin', value: fmtCoins(detail.reward.coins) },
                    ...(detail.reward.credited_at
                      ? [{ label: 'Yüklendiği zaman', value: fmtDateTime(detail.reward.credited_at) }]
                      : []),
                  ]}
                />
              </SectionCard>
            ) : null}

            {detail.reviews.length > 0 ? (
              <SectionCard title="İnceleme geçmişi">
                {detail.reviews.map((review) => (
                  <View key={review.id} style={{ gap: 2 }}>
                    <AppText variant="caption" style={{ fontWeight: '600' }}>
                      {review.action} · {review.previous_status ?? '—'} → {review.new_status}
                      {review.coins_delta > 0 ? ` (+${review.coins_delta} coin)` : ''}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary}>
                      {review.reviewer ? `@${review.reviewer} · ` : ''}
                      {fmtDateTime(review.created_at)}
                      {review.reason ? ` · ${review.reason}` : ''}
                    </AppText>
                  </View>
                ))}
              </SectionCard>
            ) : null}

            {canApprove || canReasonAction ? (
              <View style={{ gap: spacing.sm }}>
                <InfoBanner tone="info">
                  Onayladığınızda {fmtCoins(task.reward_coins)} coin kullanıcı cüzdanına yüklenir ve
                  gönderim Ödendi durumuna geçer.
                </InfoBanner>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {canApprove ? (
                    <ActionPill
                      label={busy ? 'İşleniyor…' : `Onayla ve +${fmtCoins(task.reward_coins)} coin yükle`}
                      icon="checkmark-circle-outline"
                      disabled={busy}
                      onPress={confirmApprove}
                    />
                  ) : null}
                  {canReasonAction ? (
                    <>
                      <ActionPill
                        label="Kanıt iste"
                        icon="attach-outline"
                        tone="neutral"
                        disabled={busy}
                        onPress={() => {
                          setActionError(null);
                          setReason('');
                          setReasonMode('request_evidence');
                        }}
                      />
                      <ActionPill
                        label="Reddet"
                        icon="close-circle-outline"
                        tone="danger"
                        disabled={busy}
                        onPress={() => {
                          setActionError(null);
                          setReason('');
                          setReasonMode('reject');
                        }}
                      />
                    </>
                  ) : null}
                </View>
              </View>
            ) : !canManage ? (
              <InfoBanner tone="warning">
                Karar vermek için tasks.manage yetkisi gerekir; görüntüleme yetkiniz var.
              </InfoBanner>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <ReasonSheet
        visible={Boolean(reasonMode)}
        title={reasonMode === 'reject' ? 'Gönderimi reddet' : 'Kanıt iste'}
        description={
          reasonMode === 'reject'
            ? 'Kullanıcı gerekçeyi görecek ve itiraz süresi başlayacak.'
            : 'Kullanıcıdan eksiği tamamlayıp yeniden kanıt yüklemesi istenir.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={reasonMode === 'reject' ? 'Reddet' : 'Kanıt iste'}
        danger={reasonMode === 'reject'}
        busy={busy}
        error={actionError}
        confirmDisabled={busy || reason.trim().length < 3}
        onCancel={() => {
          if (busy) return;
          setReasonMode(null);
          setActionError(null);
        }}
        onConfirm={() => {
          if (!reasonMode) return;
          void runAction(reasonMode, reason.trim());
        }}
      />
    </>
  );
}
