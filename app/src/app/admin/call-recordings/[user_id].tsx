import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import {
  adminAiErrorMessage,
  analyzeCallRecording,
  type RecordingTranscript,
} from '@/features/admin/aiAssistant';
import {
  downloadRecordingLink,
  openRecordingLink,
  recordingFailureText,
  recordingFileName,
  requestRecordingLink,
  type RecordingUserRow,
  type UserCallRow,
  type UserCallsResponse,
} from '@/features/admin/callRecordings';
import { fmtBytes, fmtDateTime, fmtDuration, shortId } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { accountStatus, callStatus, recordingStatus } from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

const LIMIT = 20;

function userSubtitle(user: RecordingUserRow): string {
  const parts = [
    user.full_name,
    user.public_id ? `#${user.public_id}` : null,
    user.country_code,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : shortId(user.user_id);
}

export default function AdminUserCallRecordingsScreen() {
  const params = useLocalSearchParams<{ user_id?: string | string[] }>();
  const rawId = params.user_id;
  const userId = (Array.isArray(rawId) ? rawId[0] : rawId) ?? '';
  const { has } = useAdmin();
  const canManage = has('calls.recordings.manage');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [toggleOpen, setToggleOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [analysisRow, setAnalysisRow] = useState<UserCallRow | null>(null);
  const [transcript, setTranscript] = useState<RecordingTranscript | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<UserCallsResponse>('admin_list_user_call_recordings', {
        p_user_id: userId,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [userId, offset]
  );
  const query = useAdminQuery(load, canManage && Boolean(userId));
  const user = query.data?.user ?? null;

  // Kullanıcının görüşmeleri bu ekranda açıldığında "görüldü" işaretlenir;
  // listedeki yeni kayıt uyarısı ve rozeti böylece kalkar. İşaretleme
  // başarısız olsa da ekran normal çalışır.
  const markedSeenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!query.data || markedSeenRef.current === userId) return;
    markedSeenRef.current = userId;
    void adminRpc('admin_mark_call_recordings_seen', { p_user_id: userId }).catch(() => {});
  }, [query.data, userId]);

  const openRecording = async (row: UserCallRow, download: boolean) => {
    if (!row.recording_id) return;
    const key = `${row.call_id}:${download ? 'download' : 'view'}`;
    setWorking(key);
    setActionError(null);
    try {
      const link = await requestRecordingLink(row.recording_id, download);
      if (download) {
        await downloadRecordingLink(link, recordingFileName(row.call_id));
        query.reload();
      } else {
        query.reload();
        setWorking(null);
        await openRecordingLink(link);
      }
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setWorking((current) => (current === key ? null : current));
    }
  };

  const analyzeRecording = async (row: UserCallRow, refresh = false) => {
    if (!row.recording_id || analysisLoading) return;
    setAnalysisRow(row);
    setTranscript(null);
    setAnalysisError(null);
    setAnalysisLoading(true);
    try {
      const result = await analyzeCallRecording(row.recording_id, refresh);
      setTranscript(result);
    } catch (caught) {
      setAnalysisError(adminAiErrorMessage(caught));
    } finally {
      setAnalysisLoading(false);
    }
  };

  const closeAnalysis = () => {
    if (analysisLoading) return;
    setAnalysisRow(null);
    setTranscript(null);
    setAnalysisError(null);
  };

  const confirmToggle = async () => {
    if (!user) return;
    const nextEnabled = !user.recording_enabled;
    setBusy(true);
    setToggleError(null);
    try {
      await adminRpc('admin_toggle_call_recording_user', {
        p_user_id: user.user_id,
        p_enabled: nextEnabled,
        p_reason: reason.trim(),
      });
      setNotice(`@${user.username} için görüşme kaydı ${nextEnabled ? 'açıldı' : 'kapatıldı'}.`);
      setToggleOpen(false);
      setReason('');
      query.reload();
    } catch (caught) {
      setToggleError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!canManage) {
    return (
      <AdminPage>
        <AdminHeader
          title="Kullanıcı Görüşmeleri"
          subtitle="Görüşme kayıtları"
          fallbackHref="/admin/call-recordings"
        />
        <InfoBanner tone="danger">
          Görüşme kaydı yönetimi için calls.recordings.manage yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  if (!userId) {
    return (
      <AdminPage>
        <AdminHeader
          title="Kullanıcı Görüşmeleri"
          subtitle="Kullanıcı seçilmedi"
          fallbackHref="/admin/call-recordings"
        />
        <InfoBanner tone="danger">Kullanıcı kimliği geçersiz.</InfoBanner>
      </AdminPage>
    );
  }

  const enabled = Boolean(user?.recording_enabled);

  return (
    <AdminPage>
      <AdminHeader
        title={user ? `@${user.username}` : 'Kullanıcı Görüşmeleri'}
        subtitle={user ? userSubtitle(user) : 'Tüm görüşmeler ve kayıt durumları'}
        fallbackHref="/admin/call-recordings"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => {
              setActionError(null);
              query.reload();
            }}
            disabled={query.loading}
            style={styles.refreshButton}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

        {user && query.data ? (
          <SectionCard>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Avatar
                uri={user.avatar_url}
                name={user.full_name || user.username}
                userId={user.user_id}
                size={46}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="heading" numberOfLines={1}>
                  @{user.username}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {userSubtitle(user)}
                </AppText>
              </View>
              <StatusBadge
                label={enabled ? 'Kayıt açık' : 'Kayıt kapalı'}
                tone={enabled ? 'success' : 'neutral'}
              />
            </View>
            <KeyValueList
              rows={[
                { label: 'Kayıt durumu', value: enabled ? 'Açık' : 'Kapalı' },
                {
                  label: 'Hesap durumu',
                  value: (
                    <StatusBadge
                      label={accountStatus(user.status).label}
                      tone={accountStatus(user.status).tone}
                    />
                  ),
                },
                {
                  label: 'Son değişiklik',
                  value: user.recording_updated_at ? fmtDateTime(user.recording_updated_at) : '—',
                },
                { label: 'Toplam görüşme', value: `${query.data.total}` },
              ]}
            />
            <InfoBanner tone={enabled ? 'warning' : 'info'}>
              {enabled
                ? 'Kayıt açık: Bu kullanıcının katıldığı tüm görüntülü görüşmeler sunucuya kaydedilir. İzleme ve indirme işlemleri denetim kaydına yazılır.'
                : 'Kayıt kapalı: Bu kullanıcının yeni görüşmeleri kaydedilmez; önceden alınmış kayıtlar burada görünmeye devam eder.'}
            </InfoBanner>
            <View style={styles.actionsRow}>
              <ActionPill
                label={enabled ? 'Kaydı Kapat' : 'Kaydı Aç'}
                icon={enabled ? 'videocam-off-outline' : 'videocam-outline'}
                tone={enabled ? 'danger' : 'accent'}
                onPress={() => {
                  setToggleError(null);
                  setReason('');
                  setToggleOpen(true);
                }}
              />
            </View>
          </SectionCard>
        ) : null}

        {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
        {actionError ? <InfoBanner tone="danger">{actionError}</InfoBanner> : null}

        {query.data ? (
          <>
            <SectionTitle>Görüşmeler</SectionTitle>
            <AppText variant="small" color={colors.textSecondary}>
              Bir kaydı açmak veya indirmek için görüşmenin altındaki düğmeleri kullanın. Hazır
              olmayan kayıtlar için sunucu anlık işlemeyi dener.
            </AppText>
            {query.data.rows.length === 0 ? (
              <EmptyBlock
                title="Görüşme bulunamadı"
                hint="Bu kullanıcının henüz görüntülü görüşmesi yok."
              />
            ) : null}
            {query.data.rows.map((row) => {
              const meta = callStatus(row.status);
              const rec = recordingStatus(row.recording_status);
              const failure =
                row.recording_status === 'failed'
                  ? recordingFailureText(row.recording_error)
                  : null;
              const roleLabel = row.user_role === 'caller' ? 'Arayan' : 'Cevaplayan';
              const otherUsername =
                row.user_role === 'caller' ? row.callee_username : row.caller_username;
              const canOpen = Boolean(
                row.recording_id &&
                  row.recording_status &&
                  row.recording_status !== 'failed'
              );
              const viewKey = `${row.call_id}:view`;
              const downloadKey = `${row.call_id}:download`;
              const rows: Array<{ label: string; value: ReactNode }> = [
                {
                  label: 'Görüşme durumu',
                  value: <StatusBadge label={meta.label} tone={meta.tone} />,
                },
                { label: 'Taraf', value: roleLabel },
                { label: 'Diğer kişi', value: `@${otherUsername}` },
                { label: 'Süre', value: fmtDuration(row.duration_seconds) },
                {
                  label: 'Kayıt',
                  value: (
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <StatusBadge label={rec.label} tone={rec.tone} />
                      {failure ? (
                        <AppText
                          variant="small"
                          color={colors.danger}
                          style={{ textAlign: 'right' }}
                        >
                          {failure}
                        </AppText>
                      ) : null}
                    </View>
                  ),
                },
              ];
              if (row.recording_status === 'ready') {
                rows.push({
                  label: 'Dosya',
                  value: `${fmtBytes(row.recording_file_size_bytes)} · ${fmtDuration(
                    row.recording_duration_seconds
                  )}`,
                });
              }
              return (
                <SectionCard
                  key={row.call_id}
                  title={`${roleLabel} · @${otherUsername}`}
                  subtitle={`${fmtDateTime(row.created_at)} · ${shortId(row.call_id)}`}
                  right={<StatusBadge label={rec.label} tone={rec.tone} />}
                >
                  <KeyValueList rows={rows} />
                  {canOpen ? (
                    <View style={styles.actionsRow}>
                      <ActionPill
                        label={working === viewKey ? 'Hazırlanıyor…' : 'İzle'}
                        icon="play-outline"
                        disabled={Boolean(working)}
                        onPress={() => void openRecording(row, false)}
                      />
                      <ActionPill
                        label={working === downloadKey ? 'İndiriliyor…' : 'İndir'}
                        icon="download-outline"
                        tone="neutral"
                        disabled={Boolean(working)}
                        onPress={() => void openRecording(row, true)}
                      />
                      {row.recording_status === 'ready' ? (
                        <ActionPill
                          label="AI analiz"
                          icon="sparkles-outline"
                          tone="neutral"
                          disabled={analysisLoading}
                          onPress={() => void analyzeRecording(row)}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </SectionCard>
              );
            })}
            <Pager
              total={query.data.total}
              limit={query.data.limit}
              offset={query.data.offset}
              onChange={setOffset}
            />
          </>
        ) : null}
      </ScrollView>

      <Sheet
        visible={Boolean(analysisRow)}
        title="AI görüşme analizi"
        subtitle={
          analysisRow
            ? `${fmtDateTime(analysisRow.created_at)} · ${fmtDuration(
                analysisRow.recording_duration_seconds ?? analysisRow.duration_seconds
              )}`
            : undefined
        }
        onClose={closeAnalysis}
        footer={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <ActionPill
                label={analysisLoading ? 'Analiz ediliyor…' : 'Yeniden analiz et'}
                icon="refresh-outline"
                tone="neutral"
                disabled={analysisLoading || !analysisRow}
                onPress={() => {
                  if (analysisRow) void analyzeRecording(analysisRow, true);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionPill
                label="Kapat"
                icon="close-outline"
                tone="accent"
                disabled={analysisLoading}
                onPress={closeAnalysis}
              />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {analysisLoading ? (
            <>
              <LoadingBlock label="Kayıt deşifre ediliyor ve çift dilli analiz hazırlanıyor…" />
              <AppText variant="small" color={colors.textSecondary}>
                Bu işlem kaydın uzunluğuna göre birkaç dakika sürebilir. Sonuç sunucuda önbelleğe
                alınır; aynı kayıt tekrar açıldığında hazır gelir.
              </AppText>
            </>
          ) : null}

          {!analysisLoading && analysisError ? (
            <>
              <InfoBanner tone="danger">{analysisError}</InfoBanner>
              <ActionPill
                label="Tekrar dene"
                icon="refresh-outline"
                onPress={() => {
                  if (analysisRow) void analyzeRecording(analysisRow, false);
                }}
              />
            </>
          ) : null}

          {!analysisLoading && transcript ? (
            <>
              <KeyValueList
                rows={[
                  {
                    label: 'Algılanan dil',
                    value: transcript.detected_language || '—',
                  },
                  {
                    label: 'Analiz',
                    value: [transcript.transcription_model, fmtDateTime(transcript.generated_at)]
                      .filter(Boolean)
                      .join(' · ') || '—',
                  },
                ]}
              />

              {transcript.risk_flags.length > 0 ? (
                <InfoBanner tone="warning">
                  Risk işaretleri: {transcript.risk_flags.join(' · ')}
                </InfoBanner>
              ) : null}

              <SectionCard title="Türkçe özet">
                <AppText variant="body">{transcript.summary_tr || '—'}</AppText>
              </SectionCard>

              <SectionCard title="English summary">
                <AppText variant="body">{transcript.summary_en || '—'}</AppText>
              </SectionCard>

              {transcript.advice_tr ? (
                <InfoBanner tone="info">{transcript.advice_tr}</InfoBanner>
              ) : null}

              {transcript.turns.length > 0 ? (
                <SectionCard title="Konuşma · Orijinal / English / Türkçe">
                  <View style={{ gap: spacing.sm }}>
                    {transcript.turns.map((turn, index) => (
                      <View
                        key={index}
                        style={{
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                          padding: spacing.sm,
                          gap: 4,
                        }}
                      >
                        <AppText variant="small" color={colors.textSecondary}>
                          Orijinal: {turn.original}
                        </AppText>
                        <AppText variant="body">English: {turn.english}</AppText>
                        <AppText variant="body">Türkçe: {turn.turkish}</AppText>
                        {turn.note_tr ? (
                          <AppText variant="small" color={colors.muted}>
                            Not: {turn.note_tr}
                          </AppText>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </SectionCard>
              ) : null}

              {transcript.transcript ? (
                <SectionCard title="Ham deşifre metni">
                  <AppText variant="small" color={colors.textSecondary}>
                    {transcript.transcript}
                  </AppText>
                </SectionCard>
              ) : null}

              <AppText variant="small" color={colors.muted}>
                Konuşmacı ayrımı otomatik yapılmaz; model konuşmacı uydurmaz. Analiz, kayıt erişimi
                denetlenerek önbelleğe alınmıştır.
              </AppText>
            </>
          ) : null}
        </View>
      </Sheet>

      <ReasonSheet
        visible={toggleOpen}
        title={user ? `@${user.username} · Kaydı ${enabled ? 'kapat' : 'aç'}` : 'Kayıt ayarı'}
        description={
          enabled
            ? 'Bu kullanıcının katıldığı yeni görüşmeler kaydedilmez; mevcut kayıtlar silinmez.'
            : 'Bu kullanıcının katıldığı tüm görüntülü görüşmeler kaydedilmeye başlar.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={enabled ? 'Kaydı Kapat' : 'Kaydı Aç'}
        danger={enabled}
        busy={busy}
        error={toggleError}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (busy) return;
          setToggleOpen(false);
          setReason('');
          setToggleError(null);
        }}
        onConfirm={() => void confirmToggle()}
      >
        {!enabled ? (
          <InfoBanner tone="warning">
            Kayıt başladığında kullanıcıya ekranda uyarı gösterilmez. Yalnızca gerekli durumlarda ve
            yasal yükümlülüklere uygun şekilde kullanın.
          </InfoBanner>
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
