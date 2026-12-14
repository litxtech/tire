import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type FriendshipRow, type Paged } from '@/features/admin/api';
import { fmtDateTime, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { FRIENDSHIP_STATUS_OPTIONS, friendshipStatus } from '@/features/admin/labels';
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
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

interface FriendsOverview {
  counts: {
    total: number;
    accepted: number;
    pending: number;
    declined: number;
    cancelled: number;
    removed: number;
    pending_7d: number;
    blocks_total: number;
  };
}

export default function AdminFriendsScreen() {
  const { has } = useAdmin();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<FriendshipRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const overview = useAdminQuery(
    useCallback(() => adminRpc<FriendsOverview>('admin_friendships_overview'), [])
  );
  const list = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<FriendshipRow>>('admin_list_friendships', {
          p_status: status || null,
          p_search: debounced || null,
          p_limit: 25,
          p_offset: offset,
        }),
      [status, debounced, offset]
    )
  );
  const canManage = has('friends.manage');

  const remove = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_remove_friendship', { p_friendship_id: target.id, p_reason: reason.trim() });
      setBusy(false);
      setTarget(null);
      setReason('');
      list.reload();
      overview.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('friends.view')) return <InfoBanner>Arkadaşlık yönetimi için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Arkadaşlık Yönetimi" subtitle="İstekler, kabul ve engel özeti" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        {overview.data ? (
          <StatGrid>
            <StatTile label="Toplam kayıt" value={fmtNumber(overview.data.counts.total)} />
            <StatTile label="Arkadaş" value={fmtNumber(overview.data.counts.accepted)} tone="success" />
            <StatTile label="Bekleyen" value={fmtNumber(overview.data.counts.pending)} hint={`son 7 gün ${fmtNumber(overview.data.counts.pending_7d)}`} />
            <StatTile label="Engel" value={fmtNumber(overview.data.counts.blocks_total)} tone={overview.data.counts.blocks_total > 0 ? 'danger' : 'default'} />
          </StatGrid>
        ) : overview.loading ? (
          <LoadingBlock />
        ) : null}

        <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı adı veya kayıt no" />
        <ChipBar
          options={[{ value: '', label: 'Tümü' }, ...FRIENDSHIP_STATUS_OPTIONS]}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />

        {list.loading && !list.data ? <LoadingBlock /> : null}
        {list.error && !list.data ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}
        {list.data && list.data.rows.length === 0 ? <EmptyBlock title="Arkadaşlık kaydı yok" /> : null}
        {list.data?.rows.map((row) => {
          const meta = friendshipStatus(row.status);
          return (
            <SectionCard
              key={row.id}
              title={`@${row.requester_username} → @${row.addressee_username}`}
              subtitle={`${fmtDateTime(row.created_at)} · güncellendi ${fmtRelative(row.updated_at)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              <AppText variant="small" color={colors.textSecondary}>
                {row.responded_at ? `Yanıt: ${fmtDateTime(row.responded_at)}` : 'Henüz yanıtlanmadı'}
              </AppText>
              {canManage && (row.status === 'pending' || row.status === 'accepted') ? (
                <ActionPill
                  label="Arkadaşlığı kaldır"
                  icon="person-remove"
                  tone="danger"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setTarget(row);
                  }}
                />
              ) : null}
            </SectionCard>
          );
        })}
        {list.data ? <Pager total={list.data.total} limit={list.data.limit} offset={list.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title="Arkadaşlığı kaldır"
        description={target ? `@${target.requester_username} ve @${target.addressee_username} arasındaki kayıt sonlandırılır.` : undefined}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaldır"
        danger
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
          }
        }}
        onConfirm={remove}
      />
    </AdminPage>
  );
}
