import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminRpc,
  type CursorPage,
  type FeedOverview,
  type FeedPost,
  type FeedPostDetail,
  type FeedReport,
} from '@/features/admin/api';
import { fmtBytes, fmtDateTime, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { FEED_POST_STATUS_OPTIONS, REPORT_STATUS_OPTIONS, feedPostStatus, reportReason, reportStatus } from '@/features/admin/labels';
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
  ReasonSheet,
  SearchField,
  SectionCard,
  SectionTitle,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

type Cursor = { created_at: string; id: string } | null;

const TABS = [
  { key: 'overview', label: 'Genel' },
  { key: 'posts', label: 'Gönderiler' },
  { key: 'reports', label: 'Şikâyetler' },
];

export default function AdminFeedScreen() {
  const [rawTab, setTab] = useState('overview');
  const canTab = useAdminTabGate('feed');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader title="Keşfet ve Gönderiler" subtitle="Akış ayarları, gönderi moderasyonu" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>{tab === 'overview' ? <Overview /> : tab === 'posts' ? <Posts /> : <Reports />}</View>
    </AdminPage>
  );
}

function Overview() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<FeedOverview>('admin_feed_overview'), []));
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{
    enabled: boolean;
    max_photos: string;
    max_image_bytes: string;
    max_video_bytes: string;
    max_video_seconds: string;
    max_caption_length: string;
    max_comment_length: string;
    preview_seconds: string;
  } | null>(null);

  const data = query.data;
  const canManage = has('feed.manage');

  const openEditor = () => {
    if (!data) return;
    setError(null);
    setReason('');
    setForm({
      enabled: data.settings.enabled,
      max_photos: String(data.settings.max_photos),
      max_image_bytes: String(data.settings.max_image_bytes),
      max_video_bytes: String(data.settings.max_video_bytes),
      max_video_seconds: String(data.settings.max_video_seconds),
      max_caption_length: String(data.settings.max_caption_length),
      max_comment_length: String(data.settings.max_comment_length),
      preview_seconds: String(data.settings.preview_seconds),
    });
    setEditing(true);
  };

  const save = async () => {
    if (!form) return;
    const nums = {
      p_max_photos: Number.parseInt(form.max_photos, 10),
      p_max_image_bytes: Number.parseInt(form.max_image_bytes, 10),
      p_max_video_bytes: Number.parseInt(form.max_video_bytes, 10),
      p_max_video_seconds: Number.parseInt(form.max_video_seconds, 10),
      p_max_caption_length: Number.parseInt(form.max_caption_length, 10),
      p_max_comment_length: Number.parseInt(form.max_comment_length, 10),
      p_preview_seconds: Number.parseInt(form.preview_seconds, 10),
    };
    if (Object.values(nums).some((value) => Number.isNaN(value))) {
      setError('Tüm alanlar sayı olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_feed_settings', { ...nums, p_enabled: form.enabled, p_reason: reason.trim() });
      setBusy(false);
      setEditing(false);
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('feed.view')) return <InfoBanner>Keşfet verileri için yetki gerekir.</InfoBanner>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {data ? (
        <>
          <StatGrid>
            <StatTile label="Yayında" value={fmtNumber(data.counts.visible)} tone="success" />
            <StatTile label="İncelemede" value={fmtNumber(data.counts.under_review)} tone={data.counts.under_review > 0 ? 'danger' : 'default'} />
            <StatTile label="Kaldırılan" value={fmtNumber(data.counts.removed)} />
            <StatTile label="Son 7 gün" value={fmtNumber(data.counts.posts_7d)} />
            <StatTile label="Açık şikâyet" value={fmtNumber(data.counts.reports_open)} tone={data.counts.reports_open > 0 ? 'danger' : 'default'} />
            <StatTile label="Bekleyen istek" value={fmtNumber(data.counts.pending_friend_requests)} />
          </StatGrid>

          <SectionTitle right={canManage ? <ActionPill label="Ayarları düzenle" icon="create" onPress={openEditor} /> : null}>
            Akış ayarları
          </SectionTitle>
          <SectionCard>
            <KeyValueList
              rows={[
                { label: 'Akış', value: <StatusBadge label={data.settings.enabled ? 'Açık' : 'Kapalı'} tone={data.settings.enabled ? 'success' : 'danger'} /> },
                { label: 'Maks. fotoğraf', value: fmtNumber(data.settings.max_photos) },
                { label: 'Maks. görsel boyutu', value: fmtBytes(data.settings.max_image_bytes) },
                { label: 'Maks. video boyutu', value: fmtBytes(data.settings.max_video_bytes) },
                { label: 'Maks. video süresi', value: `${data.settings.max_video_seconds} sn` },
                { label: 'Maks. açıklama', value: `${data.settings.max_caption_length} karakter` },
                { label: 'Maks. yorum', value: `${data.settings.max_comment_length} karakter` },
                { label: 'Önizleme', value: `${data.settings.preview_seconds} sn` },
                { label: 'Son güncelleme', value: data.settings.updated_at ? fmtRelative(data.settings.updated_at) : '—' },
              ]}
            />
          </SectionCard>
        </>
      ) : null}

      <ReasonSheet
        visible={editing}
        title="Akış ayarlarını güncelle"
        description="Boyutlar bayt cinsindendir. Değişiklikler tüm istemcilerde geçerli olur."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setEditing(false);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {form ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill label={form.enabled ? 'Akış açık ✓' : 'Akışı aç'} onPress={() => setForm({ ...form, enabled: true })} />
              <ActionPill label={form.enabled ? 'Akışı kapat' : 'Akış kapalı ✓'} tone="danger" onPress={() => setForm({ ...form, enabled: false })} />
            </View>
            {(
              [
                ['max_photos', 'Maks. fotoğraf'],
                ['max_image_bytes', 'Maks. görsel boyutu (bayt)'],
                ['max_video_bytes', 'Maks. video boyutu (bayt)'],
                ['max_video_seconds', 'Maks. video süresi (sn)'],
                ['max_caption_length', 'Maks. açıklama (karakter)'],
                ['max_comment_length', 'Maks. yorum (karakter)'],
                ['preview_seconds', 'Önizleme (sn)'],
              ] as const
            ).map(([key, label]) => (
              <View key={key} style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {label}
                </AppText>
                <TextInput
                  value={form[key]}
                  onChangeText={(value) => setForm({ ...form, [key]: value })}
                  keyboardType="number-pad"
                  style={styles.field}
                  placeholderTextColor={colors.muted}
                />
              </View>
            ))}
          </>
        ) : null}
      </ReasonSheet>
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));

function Posts() {
  const { has } = useAdmin();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState<Cursor>(null);
  const [stack, setStack] = useState<Cursor[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<CursorPage<FeedPost>>('admin_list_feed_posts', {
        p_status: status || null,
        p_search: debounced || null,
        p_cursor: cursor?.created_at ?? null,
        p_cursor_id: cursor?.id ?? null,
        p_limit: 20,
      }),
    [status, debounced, cursor]
  );
  const query = useAdminQuery(load);

  if (!has('feed.view')) return <InfoBanner>Gönderiler için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField value={search} onChangeText={(value) => { setSearch(value); setCursor(null); setStack([]); }} placeholder="Kullanıcı adı veya açıklama" />
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...FEED_POST_STATUS_OPTIONS]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setCursor(null);
          setStack([]);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.items.length === 0 ? <EmptyBlock title="Gönderi bulunamadı" /> : null}
        {query.data?.items.map((post) => {
          const meta = feedPostStatus(post.status);
          return (
            <Pressable key={post.id} accessibilityRole="button" onPress={() => setSelected(post.id)}>
              <SectionCard
                title={`@${post.username}`}
                subtitle={`${fmtRelative(post.created_at)}${post.caption ? ` · ${post.caption.slice(0, 60)}` : ''}`}
                right={<StatusBadge label={meta.label} tone={meta.tone} />}
              >
                <AppText variant="small" color={colors.textSecondary}>
                  {post.media_count} medya · {post.like_count} beğeni · {post.comment_count} yorum · {post.report_count} şikâyet
                  {post.review_safe ? ' · İnceleme güvenli' : ''}
                  {post.feed_hidden ? ' · Akış ve listeden gizli' : ''}
                </AppText>
              </SectionCard>
            </Pressable>
          );
        })}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {stack.length > 0 ? (
            <ActionPill label="Önceki sayfa" icon="chevron-back" tone="neutral" onPress={() => {
              const previous = stack[stack.length - 1];
              setStack(stack.slice(0, -1));
              setCursor(previous);
            }} />
          ) : null}
          {query.data?.next_cursor ? (
            <ActionPill label="Sonraki sayfa" icon="chevron-forward" onPress={() => {
              setStack([...stack, cursor]);
              setCursor(query.data?.next_cursor ?? null);
            }} />
          ) : null}
        </View>
      </ScrollView>
      {selected ? <PostDetailSheet postId={selected} onClose={() => setSelected(null)} onChanged={query.reload} /> : null}
    </View>
  );
}

function PostDetailSheet({ postId, onClose, onChanged }: { postId: string; onClose: () => void; onChanged: () => void }) {
  const { has } = useAdmin();
  const load = useCallback(() => adminRpc<FeedPostDetail>('admin_feed_post_detail', { p_post_id: postId }), [postId]);
  const query = useAdminQuery(load);
  const [action, setAction] = useState<'remove' | 'restore' | 'review' | 'delete' | 'safe' | 'unsafe' | 'feed_hide' | 'feed_show' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const detail = query.data;

  const run = async () => {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      if (action === 'feed_hide' || action === 'feed_show') {
        await adminRpc('admin_set_feed_post_feed_hidden', {
          p_post_id: postId,
          p_hidden: action === 'feed_hide',
          p_reason: reason.trim() || null,
        });
      } else if (action === 'safe' || action === 'unsafe') {
        await adminRpc('admin_set_feed_post_review_safe', {
          p_post_id: postId,
          p_review_safe: action === 'safe',
          p_reason: reason.trim() || null,
        });
      } else {
        await adminRpc('admin_set_feed_post_status', {
          p_post_id: postId,
          p_action: action,
          p_reason: reason.trim() || null,
        });
      }
      setBusy(false);
      setAction(null);
      setReason('');
      query.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <Sheet visible title="Gönderi detayı" onClose={onClose}>
      {query.loading && !detail ? <LoadingBlock /> : null}
      {query.error && !detail ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {detail ? (
        <>
          {detail.media[0]?.thumb_url || detail.media[0]?.url ? (
            <Image
              source={{ uri: detail.media[0].thumb_url ?? detail.media[0].url }}
              style={{ width: '100%', height: 200, borderRadius: radius.md, backgroundColor: colors.surfaceStrong }}
              resizeMode="cover"
            />
          ) : null}
          <SectionCard title={`@${detail.username}`} subtitle={fmtDateTime(detail.created_at)}>
            {detail.caption ? <AppText variant="body">{detail.caption}</AppText> : null}
            <KeyValueList
              rows={[
                { label: 'Durum', value: <StatusBadge label={feedPostStatus(detail.status).label} tone={feedPostStatus(detail.status).tone} /> },
                { label: 'İnceleme güvenli', value: detail.review_safe ? 'Evet' : 'Hayır' },
                { label: 'Hesap durumu', value: detail.account_status },
                { label: 'Beğeni / yorum', value: `${detail.like_count} / ${detail.comment_count}` },
                { label: 'Şikâyet', value: fmtNumber(detail.report_count) },
                { label: 'Medya', value: `${detail.media.length} öğe` },
                { label: 'Kaldırılma', value: detail.removed_at ? fmtDateTime(detail.removed_at) : '—' },
                { label: 'Kaldırma nedeni', value: detail.removal_reason ?? '—' },
                {
                  label: 'Akışta gizli',
                  value: detail.feed_hidden
                    ? `${detail.feed_hidden_at ? fmtDateTime(detail.feed_hidden_at) : '—'} · ${detail.feed_hidden_reason ?? '—'}`
                    : 'Hayır',
                },
              ]}
            />
          </SectionCard>
          {detail.reports.length > 0 ? (
            <SectionCard title="Şikâyetler">
              {detail.reports.map((report) => (
                <View key={report.id} style={{ paddingVertical: spacing.xs }}>
                  <AppText variant="caption">
                    {reportReason(report.reason).label} · @{report.reporter_username ?? '—'} · {reportStatus(report.status).label}
                  </AppText>
                </View>
              ))}
            </SectionCard>
          ) : null}
          {has('feed.moderate') && detail.status !== 'deleted' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {detail.status !== 'removed' ? (
                <ActionPill label="Herkesten gizle" icon="trash" tone="danger" onPress={() => { setError(null); setReason(''); setAction('remove'); }} />
              ) : (
                <ActionPill label="Geri yükle" icon="refresh" onPress={() => { setError(null); setReason(''); setAction('restore'); }} />
              )}
              {detail.feed_hidden ? (
                <ActionPill label="Akışta göster" icon="eye" onPress={() => { setError(null); setReason(''); setAction('feed_show'); }} />
              ) : (
                <ActionPill label="Akış ve listeden gizle" icon="eye-off" tone="neutral" onPress={() => { setError(null); setReason(''); setAction('feed_hide'); }} />
              )}
              {detail.status !== 'under_review' ? (
                <ActionPill label="İncelemeye al" icon="eye" tone="neutral" onPress={() => { setError(null); setReason(''); setAction('review'); }} />
              ) : null}
              <ActionPill
                label={detail.review_safe ? 'Güvenli işaretini kaldır' : 'Güvenli işaretle'}
                icon="shield-checkmark"
                tone="neutral"
                onPress={() => { setError(null); setReason(''); setAction(detail.review_safe ? 'unsafe' : 'safe'); }}
              />
              <ActionPill label="Sil" icon="close-circle" tone="danger" onPress={() => { setError(null); setReason(''); setAction('delete'); }} />
            </View>
          ) : null}
        </>
      ) : null}

      <ReasonSheet
        visible={action !== null}
        title={
          action === 'remove'
            ? 'Gönderiyi herkesten gizle'
            : action === 'restore'
              ? 'Gönderiyi geri yükle'
              : action === 'feed_hide'
                ? 'Gönderiyi akış ve listeden gizle'
                : action === 'feed_show'
                  ? 'Gönderiyi akışta göster'
                  : action === 'delete'
                    ? 'Gönderiyi sil'
                    : action === 'safe'
                      ? 'İnceleme güvenli işaretle'
                      : action === 'unsafe'
                        ? 'Güvenli işaretini kaldır'
                        : 'İncelemeye al'
        }
        description={
          action === 'feed_hide'
            ? 'Gönderi akıştan ve tüm listelerden gizlenir; kullanıcıya bildirim gitmez, gönderi profilden kalkmaz ve profil kartında görünmeye devam eder.'
            : action === 'feed_show'
              ? 'Gönderi akışta ve listelerde yeniden görünür; kullanıcıya bildirim gitmez.'
              : action === 'remove'
            ? 'Gönderi akıştan ve listelerden herkesten gizlenir; kullanıcıya bildirim gönderilmez.'
            : action === 'delete'
              ? 'Gönderi kalıcı olarak silinir ve geri alınamaz. İşlem denetim kaydına yazılır.'
              : action === 'safe'
                ? 'İçerik çıplaklık açısından incelendiyse işaretleyin; güvenli hesapta yalnızca bu pencereler gösterilir.'
                : action === 'unsafe'
                  ? 'Bu pencere güvenli hesaptan gizlenir.'
                  : undefined
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={action === 'remove' || action === 'delete'}
        busy={busy}
        error={error}
        confirmDisabled={
          (action === 'remove' ||
            action === 'delete' ||
            action === 'safe' ||
            action === 'unsafe' ||
            action === 'feed_hide' ||
            action === 'feed_show') &&
          reason.trim().length < 3
        }
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setReason('');
          }
        }}
        onConfirm={run}
      />
    </Sheet>
  );
}

function Reports() {
  const { has } = useAdmin();
  const [status, setStatus] = useState('');
  const [cursor, setCursor] = useState<Cursor>(null);
  const [stack, setStack] = useState<Cursor[]>([]);
  const [target, setTarget] = useState<{ row: FeedReport; next: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<CursorPage<FeedReport>>('admin_list_feed_reports', {
        p_status: status || null,
        p_cursor: cursor?.created_at ?? null,
        p_cursor_id: cursor?.id ?? null,
        p_limit: 20,
      }),
    [status, cursor]
  );
  const query = useAdminQuery(load);
  const canManage = has('reports.manage');

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_report', {
        p_report_id: target.row.id,
        p_status: target.next,
        p_admin_note: reason.trim(),
        p_resolution: target.next === 'resolved' || target.next === 'dismissed' ? reason.trim() : null,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('feed.view')) return <InfoBanner>Şikâyetler için keşfet yetkisi gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...REPORT_STATUS_OPTIONS]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setCursor(null);
          setStack([]);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.items.length === 0 ? <EmptyBlock title="Şikâyet yok" /> : null}
        {query.data?.items.map((report) => (
          <SectionCard
            key={report.id}
            title={`${reportReason(report.reason).label} · ${report.content_type}`}
            subtitle={`@${report.reporter_username ?? '—'} → @${report.reported_username ?? '—'} · ${fmtDateTime(report.created_at)}`}
            right={<StatusBadge label={reportStatus(report.status).label} tone={reportStatus(report.status).tone} />}
          >
            {report.details ? <AppText variant="caption" color={colors.textSecondary}>{report.details}</AppText> : null}
            {report.content_text ? <AppText variant="small" color={colors.muted}>İçerik: {report.content_text.slice(0, 120)}</AppText> : null}
            {canManage && (report.status === 'open' || report.status === 'reviewing') ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill label="İncele" tone="neutral" onPress={() => { setError(null); setReason(''); setTarget({ row: report, next: 'reviewing' }); }} />
                <ActionPill label="Çözüldü" onPress={() => { setError(null); setReason(''); setTarget({ row: report, next: 'resolved' }); }} />
                <ActionPill label="Reddet" tone="danger" onPress={() => { setError(null); setReason(''); setTarget({ row: report, next: 'dismissed' }); }} />
              </View>
            ) : null}
          </SectionCard>
        ))}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {stack.length > 0 ? (
            <ActionPill label="Önceki sayfa" icon="chevron-back" tone="neutral" onPress={() => {
              const previous = stack[stack.length - 1];
              setStack(stack.slice(0, -1));
              setCursor(previous);
            }} />
          ) : null}
          {query.data?.next_cursor ? (
            <ActionPill label="Sonraki sayfa" icon="chevron-forward" onPress={() => {
              setStack([...stack, cursor]);
              setCursor(query.data?.next_cursor ?? null);
            }} />
          ) : null}
        </View>
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={target ? `Şikâyet: ${reportStatus(target.next).label}` : ''}
        description="İşlem şikâyet kaydına ve denetim günlüğüne yazılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={target?.next === 'dismissed'}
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
      />
    </View>
  );
}
