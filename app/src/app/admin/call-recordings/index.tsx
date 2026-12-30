import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import {
  type RecordingTrackingSummary,
  type RecordingUserRow,
  type RecordingUsersResponse,
} from '@/features/admin/callRecordings';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { accountStatus } from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  StatusBadge,
} from '@/features/admin/ui';

const LIMIT = 25;

const FILTER_OPTIONS = [
  { value: '', label: 'Tümü' },
  { value: 'enabled', label: 'Takipte olanlar' },
  { value: 'disabled', label: 'Kaydı kapalı' },
];

function userSubtitle(row: RecordingUserRow): string {
  const parts = [
    row.full_name,
    row.public_id ? `#${row.public_id}` : null,
    row.country_code,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : shortId(row.user_id);
}

export default function AdminCallRecordingUsersScreen() {
  const router = useRouter();
  const { has } = useAdmin();
  const canManage = has('calls.recordings.manage');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<{
    user: RecordingUserRow;
    enabled: boolean;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<RecordingUsersResponse>('admin_list_call_recording_users', {
        p_search: debounced || null,
        p_filter: filter || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, filter, offset]
  );
  const query = useAdminQuery(load, canManage);

  // "Takipte olanlar" rozeti ve yeni kayıt uyarısı için özet.
  const loadSummary = useCallback(
    () => adminRpc<RecordingTrackingSummary>('admin_call_recording_tracking_summary'),
    []
  );
  const summaryQuery = useAdminQuery(loadSummary, canManage);
  const newVideoCount = summaryQuery.data?.new_video_count ?? 0;
  const filterOptions = FILTER_OPTIONS.map((option) =>
    option.value === 'enabled' && newVideoCount > 0
      ? { ...option, badge: String(newVideoCount) }
      : option
  );

  // Kullanıcının görüşmeleri ekranından dönünce "yeni" uyarıları temizlenmiş
  // olsun diye liste odaklanınca yenilenir (ilk açılışta sorgu kendi yükler).
  const listReloadRef = useRef(query.reload);
  const summaryReloadRef = useRef(summaryQuery.reload);
  useEffect(() => {
    listReloadRef.current = query.reload;
    summaryReloadRef.current = summaryQuery.reload;
  }, [query.reload, summaryQuery.reload]);
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      listReloadRef.current();
      summaryReloadRef.current();
    }, [])
  );

  const openToggle = (user: RecordingUserRow, enabled: boolean) => {
    setToggleError(null);
    setReason('');
    setToggleTarget({ user, enabled });
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    setToggleError(null);
    try {
      await adminRpc('admin_toggle_call_recording_user', {
        p_user_id: toggleTarget.user.user_id,
        p_enabled: toggleTarget.enabled,
        p_reason: reason.trim(),
      });
      setNotice(
        `@${toggleTarget.user.username} için görüşme kaydı ${
          toggleTarget.enabled ? 'açıldı' : 'kapatıldı'
        }.`
      );
      setToggleTarget(null);
      setReason('');
      query.reload();
      summaryQuery.reload();
    } catch (caught) {
      setToggleError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!canManage) {
    return (
      <AdminPage>
        <AdminHeader title="Görüşme Kayıtları" subtitle="Seçili kullanıcıların görüşme kayıtları" />
        <InfoBanner tone="danger">
          Görüşme kaydı yönetimi için calls.recordings.manage yetkisi gerekir. Bu yetki yalnızca süper
          yöneticiye veya ayrıca yetkilendirilen yöneticilere verilir.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader
        title="Görüşme Kayıtları"
        subtitle="Kayıt alınacak kullanıcıları seçin; görüşmeleri izleyin ve indirin"
      />

      <View style={{ gap: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adı, ad soyad veya kullanıcı no ara…"
        />
        <ChipBar
          options={filterOptions}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setOffset(0);
          }}
        />
        {newVideoCount > 0 ? (
          <InfoBanner tone="danger">
            {`Takipte olan kullanıcıların ${newVideoCount} yeni görüşme kaydı var. Uyarının kalkması için kullanıcının "Görüşmeleri" ekranını açıp kayıtları inceleyin.`}
          </InfoBanner>
        ) : null}
        <InfoBanner tone="warning">
          Kaydı açık kullanıcıların katıldığı görüntülü görüşmeler sunucuda kaydedilir. Kayıt
          başlatma, izleme ve indirme işlemleri denetim kaydına yazılır; kayıtlar yalnızca bu ekrandaki
          kısa süreli imzalı bağlantılarla açılır.
        </InfoBanner>
        {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock
            title="Kullanıcı bulunamadı"
            hint={
              search.trim()
                ? 'Aramayla eşleşen kullanıcı yok.'
                : 'Kullanıcı adıyla arayarak kaydını açmak istediğiniz kişiyi seçin.'
            }
          />
        ) : null}
        {query.data?.rows.map((row) => {
          const status = accountStatus(row.status);
          const videoCount = row.video_count ?? 0;
          const newCount = row.new_video_count ?? 0;
          const hasNew = newCount > 0;
          return (
            <SectionCard key={row.user_id}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                }}
              >
                <View style={styles.avatarWrap}>
                  <Avatar
                    uri={row.avatar_url}
                    name={row.full_name || row.username}
                    userId={row.user_id}
                    size={46}
                  />
                  {videoCount > 0 ? (
                    <View
                      style={[
                        styles.videoBadge,
                        { backgroundColor: hasNew ? colors.danger : colors.text },
                      ]}
                    >
                      <AppText
                        style={[
                          styles.videoBadgeText,
                          { color: hasNew ? '#FFFFFF' : colors.background },
                        ]}
                      >
                        {videoCount > 99 ? '99+' : String(videoCount)}
                      </AppText>
                    </View>
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    @{row.username}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {userSubtitle(row)}
                  </AppText>
                </View>
                <StatusBadge
                  label={row.recording_enabled ? 'Kayıt açık' : 'Kayıt kapalı'}
                  tone={row.recording_enabled ? 'success' : 'neutral'}
                />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: spacing.sm,
                }}
              >
                <StatusBadge label={status.label} tone={status.tone} />
                {hasNew ? (
                  <StatusBadge label={`${newCount} yeni kayıt`} tone="danger" />
                ) : null}
                <AppText
                  variant="small"
                  color={hasNew ? colors.danger : colors.textSecondary}
                  style={{ flex: 1, minWidth: 140 }}
                >
                  {row.recording_enabled
                    ? row.last_video_at
                      ? `Son kayıt: ${fmtDateTime(row.last_video_at)}`
                      : `Son değişiklik: ${fmtDateTime(row.recording_updated_at)}`
                    : videoCount > 0
                      ? `Kayıt kapalı · ${videoCount} eski kayıt`
                      : 'Bu kullanıcı için kayıt alınmıyor'}
                </AppText>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: spacing.sm,
                  marginTop: spacing.xs,
                }}
              >
                <ActionPill
                  label={hasNew ? `Görüşmeleri (${newCount} yeni)` : 'Görüşmeleri'}
                  icon="list-outline"
                  tone={hasNew ? 'danger' : 'accent'}
                  onPress={() =>
                    router.push(`/admin/call-recordings/${encodeURIComponent(row.user_id)}` as Href)
                  }
                />
                <ActionPill
                  label={row.recording_enabled ? 'Kaydı Kapat' : 'Kaydı Aç'}
                  icon={row.recording_enabled ? 'videocam-off-outline' : 'videocam-outline'}
                  tone={row.recording_enabled ? 'danger' : 'accent'}
                  onPress={() => openToggle(row, !row.recording_enabled)}
                />
              </View>
            </SectionCard>
          );
        })}
        {query.data ? (
          <Pager
            total={query.data.total}
            limit={query.data.limit}
            offset={query.data.offset}
            onChange={setOffset}
          />
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={Boolean(toggleTarget)}
        title={
          toggleTarget
            ? `@${toggleTarget.user.username} · Kaydı ${toggleTarget.enabled ? 'aç' : 'kapat'}`
            : ''
        }
        description={
          toggleTarget?.enabled
            ? 'Bu kullanıcının katıldığı tüm görüntülü görüşmeler kaydedilmeye başlar.'
            : 'Bu kullanıcının katıldığı yeni görüşmeler kaydedilmez; mevcut kayıtlar silinmez.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={toggleTarget?.enabled ? 'Kaydı Aç' : 'Kaydı Kapat'}
        danger={Boolean(toggleTarget && !toggleTarget.enabled)}
        busy={busy}
        error={toggleError}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (busy) return;
          setToggleTarget(null);
          setReason('');
          setToggleError(null);
        }}
        onConfirm={() => void confirmToggle()}
      >
        {toggleTarget?.enabled ? (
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
  avatarWrap: {
    position: 'relative',
  },
  videoBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
});
