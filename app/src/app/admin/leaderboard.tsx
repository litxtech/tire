import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type WealthEntry, type WealthOverview } from '@/features/admin/api';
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_WEEKLY_COINS = 1_000_000_000_000;

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export default function AdminLeaderboardScreen() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<WealthOverview>('admin_wealth_overview'), []));
  const [sheet, setSheet] = useState<'toggle' | 'run' | 'edit' | 'reset' | null>(null);
  const [target, setTarget] = useState<{ weekStart: string; userId: string; username: string } | null>(null);
  const [coinsText, setCoinsText] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = query.data;

  const resetSheetState = () => {
    setSheet(null);
    setReason('');
    setTarget(null);
    setCoinsText('');
  };

  const run = async () => {
    if (!sheet) return;
    let coins: number | null = null;
    if (sheet === 'edit') {
      const raw = coinsText.trim();
      const parsed = /^\d+$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_WEEKLY_COINS) {
        setError('Haftalık coin 0 ile 1.000.000.000.000 arasında tam sayı olmalıdır.');
        return;
      }
      coins = parsed;
    }
    if (sheet !== 'toggle' && sheet !== 'run' && !target) return;
    setBusy(true);
    setError(null);
    try {
      if (sheet === 'toggle') {
        await adminRpc('admin_set_wealth_enabled', { p_enabled: !data?.settings.enabled, p_reason: reason.trim() });
      } else if (sheet === 'run') {
        await adminRpc('admin_run_wealth_jobs', { p_reason: reason.trim() });
      } else if (sheet === 'edit' && target) {
        await adminRpc('admin_set_wealth_entry_coins', {
          p_week: target.weekStart,
          p_user_id: target.userId,
          p_coins: coins,
          p_reason: reason.trim(),
        });
      } else if (sheet === 'reset' && target) {
        await adminRpc('admin_clear_wealth_entry_coins', {
          p_week: target.weekStart,
          p_user_id: target.userId,
          p_reason: reason.trim(),
        });
      }
      setBusy(false);
      resetSheetState();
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
  const canManage = has('wealth.manage');
  const overrides = data.overrides ?? [];
  const boardWeek = board.week_start.slice(0, 10);
  const overrideFor = (userId: string) =>
    overrides.find((o) => o.week_start.slice(0, 10) === boardWeek && o.user_id === userId);

  const openEdit = (entry: WealthEntry) => {
    if (!isUuid(entry.user_id)) return;
    setError(null);
    setReason('');
    setCoinsText(String(entry.coins));
    setTarget({ weekStart: boardWeek, userId: entry.user_id, username: entry.username });
    setSheet('edit');
  };

  const openReset = (weekStart: string, userId: string, username: string | null) => {
    setError(null);
    setReason('');
    setTarget({ weekStart: weekStart.slice(0, 10), userId, username: username ?? userId.slice(0, 8) });
    setSheet('reset');
  };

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

        {canManage ? (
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
          board.entries.map((entry, index) => {
            const overridden = overrideFor(entry.user_id);
            const editable = canManage && isUuid(entry.user_id);
            return (
              <SectionCard
                key={`${entry.user_id ?? `${entry.rank}-${entry.username}`}-${index}`}
                title={`${entry.rank}. @${entry.username}`}
                subtitle={entry.level_name?.tr ?? entry.level_code ?? '—'}
                right={<AppText variant="title" color={colors.accent}>{fmtCoins(entry.coins)}</AppText>}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Avatar uri={entry.avatar_url} name={entry.username} size={36} />
                  <AppText variant="small" color={colors.textSecondary}>
                    sıra {entry.rank}
                  </AppText>
                  {overridden ? <StatusBadge label="Manuel" tone="accent" /> : null}
                  {editable ? (
                    <>
                      <ActionPill label="Coin düzenle" icon="create-outline" tone="neutral" onPress={() => openEdit(entry)} />
                      {overridden ? (
                        <ActionPill
                          label="Sıfırla"
                          icon="refresh"
                          tone="danger"
                          onPress={() => openReset(boardWeek, entry.user_id, entry.username)}
                        />
                      ) : null}
                    </>
                  ) : null}
                </View>
              </SectionCard>
            );
          })
        )}

        {overrides.length > 0 ? (
          <>
            <SectionTitle>Manuel coin düzenlemeleri</SectionTitle>
            {overrides.map((row) => (
              <SectionCard
                key={`${row.week_start}:${row.user_id}`}
                title={`@${row.username ?? row.user_id.slice(0, 8)} · ${fmtCoins(row.coins)} coin`}
                subtitle={`${row.week_start.slice(0, 10)} · ${row.reason}`}
                right={
                  canManage ? (
                    <ActionPill
                      label="Sıfırla"
                      icon="refresh"
                      tone="danger"
                      onPress={() => openReset(row.week_start, row.user_id, row.username)}
                    />
                  ) : undefined
                }
              />
            ))}
          </>
        ) : null}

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
        title={
          sheet === 'toggle'
            ? data.settings.enabled
              ? 'Liderliği kapat'
              : 'Liderliği aç'
            : sheet === 'run'
              ? 'İşleri çalıştır'
              : sheet === 'edit'
                ? `@${target?.username ?? ''} · Coin düzenle`
                : `@${target?.username ?? ''} · Manuel değeri sıfırla`
        }
        description={
          sheet === 'toggle'
            ? 'Kapatıldığında kullanıcılar tabloyu görmez.'
            : sheet === 'run'
              ? 'Bekleyen haftalık hesaplama ve senkron işleri tetiklenir.'
              : sheet === 'edit'
                ? 'Görünen haftalık coin değeri değiştirilir; ledger ve bakiyeler değişmez. 0 girilirse kullanıcı listeden çıkar.'
                : 'Elle girilen değer kaldırılır ve ledger değeri geri yüklenir.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={sheet === 'edit' ? 'Kaydet' : sheet === 'reset' ? 'Sıfırla' : 'Uygula'}
        danger={sheet === 'reset'}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3 || (sheet === 'edit' && coinsText.trim().length === 0)}
        onCancel={() => {
          if (!busy) resetSheetState();
        }}
        onConfirm={run}
      >
        {sheet === 'edit' ? (
          <Input
            label="Haftalık coin"
            value={coinsText}
            onChangeText={setCoinsText}
            keyboardType="number-pad"
            placeholder="Örn. 25000"
          />
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}
