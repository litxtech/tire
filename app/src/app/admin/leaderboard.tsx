import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type WealthOverview } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

export default function AdminLeaderboardScreen() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<WealthOverview>('admin_wealth_overview'), []));
  const [sheet, setSheet] = useState<'toggle' | 'run' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = query.data;

  const run = async () => {
    if (!sheet) return;
    setBusy(true);
    setError(null);
    try {
      if (sheet === 'toggle') {
        await adminRpc('admin_set_wealth_enabled', { p_enabled: !data?.settings.enabled, p_reason: reason.trim() });
      } else {
        await adminRpc('admin_run_wealth_jobs', { p_reason: reason.trim() });
      }
      setBusy(false);
      setSheet(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('wealth.view')) return <InfoBanner>Liderlik tablosu için yetki gerekir.</InfoBanner>;
  if (query.loading && !data) return <LoadingBlock />;
  if (query.error && !data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  if (!data) return null;

  const board = data.current;

  return (
    <AdminPage>
      <AdminHeader title="Haftalık Liderlik Tablosu" subtitle={`${board.week_start.slice(0, 10)} → ${board.week_end.slice(0, 10)}`} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
        <StatGrid>
          <StatTile label="Durum" value={data.settings.enabled ? 'Açık' : 'Kapalı'} tone={data.settings.enabled ? 'success' : 'danger'} />
          <StatTile label="Katılımcı" value={fmtNumber(board.participant_count)} />
          <StatTile label="Toplam coin" value={fmtCoins(board.total_coins)} tone="accent" />
          <StatTile label="Finalize" value={board.is_finalized ? 'Evet' : 'Hayır'} hint={board.is_current ? 'güncel hafta' : ''} />
        </StatGrid>

        {has('wealth.manage') ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <ActionPill
              label={data.settings.enabled ? 'Liderliği kapat' : 'Liderliği aç'}
              icon="trophy"
              tone={data.settings.enabled ? 'danger' : 'accent'}
              onPress={() => { setError(null); setReason(''); setSheet('toggle'); }}
            />
            <ActionPill label="Hesaplama işlerini çalıştır" icon="play" tone="neutral" onPress={() => { setError(null); setReason(''); setSheet('run'); }} />
          </View>
        ) : null}

        <SectionTitle>Sıralama</SectionTitle>
        {board.entries.length === 0 ? (
          <EmptyBlock title="Bu hafta katılımcı yok" />
        ) : (
          board.entries.map((entry) => (
            <SectionCard
              key={entry.user_id}
              title={`${entry.rank}. @${entry.username}`}
              subtitle={entry.level_name?.tr ?? entry.level_code ?? '—'}
              right={<AppText variant="title" color={colors.accent}>{fmtCoins(entry.coins)}</AppText>}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Avatar uri={entry.avatar_url} name={entry.username} size={36} />
                <AppText variant="small" color={colors.textSecondary}>
                  sıra {entry.rank}
                </AppText>
              </View>
            </SectionCard>
          ))
        )}

        <SectionCard title="Ayarlar ve işler">
          <KeyValueList
            rows={[
              { label: 'Son hesaplama', value: data.settings.last_run_at ? fmtDateTime(data.settings.last_run_at) : '—' },
              { label: 'Son senkron', value: data.settings.last_sync_at ? fmtDateTime(data.settings.last_sync_at) : '—' },
              { label: 'Kuyruk', value: Object.entries(data.queue.counts).map(([key, value]) => `${key}: ${value}`).join(', ') || 'boş' },
              { label: 'En eski iş', value: data.queue.oldest_due_at ? fmtDateTime(data.queue.oldest_due_at) : '—' },
            ]}
          />
        </SectionCard>

        <SectionTitle>Hafta geçmişi</SectionTitle>
        {data.weeks.weeks.map((week) => (
          <SectionCard
            key={week.week_start}
            title={week.week_start.slice(0, 10)}
            subtitle={`${fmtNumber(week.participant_count)} katılımcı · ${fmtCoins(week.total_coins)} coin`}
            right={<StatusBadge label={week.is_current ? 'Güncel' : week.finalized ? 'Final' : 'Açık'} tone={week.is_current ? 'accent' : week.finalized ? 'success' : 'neutral'} />}
          />
        ))}

        {data.suspicious.length > 0 ? (
          <>
            <SectionTitle>Şüpheli satın almalar</SectionTitle>
            {data.suspicious.map((item) => (
              <SectionCard
                key={item.id}
                title={`@${item.username ?? item.user_id.slice(0, 8)} · ${item.flag}`}
                subtitle={`${item.provider} · ${item.status} · ${fmtDateTime(item.paid_at ?? item.refunded_at)}`}
              />
            ))}
          </>
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={sheet !== null}
        title={sheet === 'toggle' ? (data.settings.enabled ? 'Liderliği kapat' : 'Liderliği aç') : 'İşleri çalıştır'}
        description={sheet === 'toggle' ? 'Kapatıldığında kullanıcılar tabloyu görmez.' : 'Bekleyen haftalık hesaplama ve senkron işleri tetiklenir.'}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setSheet(null);
            setReason('');
          }
        }}
        onConfirm={run}
      />
    </AdminPage>
  );
}
