import { useCallback, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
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
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

type ContestStatus = 'draft' | 'active' | 'paused' | 'finalized' | 'cancelled';

interface StarContest {
  id: string;
  title: string;
  status: ContestStatus;
  starts_at: string;
  ends_at: string;
  timezone: string;
  minimum_ratings: number;
  winners_count: number;
  gold_coins: number;
  silver_coins: number;
  bronze_coins: number;
  first_place_credit_mode?: 'auto' | 'manual';
  results_count: number;
  pending_rewards: number;
  distributed_coins: number;
}

interface StarOverview {
  settings: {
    enabled: boolean;
    bayesian_m: number;
    platform_average_fallback: number;
    weekly_gold_coins: number;
    weekly_silver_coins: number;
    weekly_bronze_coins: number;
    weekly_winners_count: number;
    first_place_credit_mode: 'auto' | 'manual';
  };
  totals: {
    ratings_total: number;
    ratings_valid: number;
    ratings_invalid: number;
    ratings_24h: number;
    winners_total: number;
    pending_rewards: number;
    pending_coins: number;
    distributed_coins: number;
    active_featured: number;
    open_moderation: number;
  };
  active_contest: StarContest | null;
  top_posts: {
    post_id: string;
    username: string;
    average: number | null;
    rating_count: number;
    weighted: number | null;
  }[];
}

interface ContestPage {
  total: number;
  items: StarContest[];
}

interface ModerationRow {
  id: string;
  event_type: string;
  severity: 'info' | 'warn' | 'critical';
  reason: string | null;
  post_id: string | null;
  rating_id: string | null;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  post: { id: string; username: string; caption: string | null } | null;
}

interface ModerationPage {
  total: number;
  items: ModerationRow[];
}

const STATUS_LABELS: Record<ContestStatus, string> = {
  draft: 'Taslak',
  active: 'Aktif',
  paused: 'Duraklatıldı',
  finalized: 'Sonuçlandı',
  cancelled: 'İptal',
};

const STATUS_TONES: Record<ContestStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'accent'> = {
  draft: 'neutral',
  active: 'success',
  paused: 'warning',
  finalized: 'accent',
  cancelled: 'danger',
};

const TABS = [
  { key: 'overview', label: 'Genel' },
  { key: 'contests', label: 'Yarışmalar' },
  { key: 'moderation', label: 'Bütünlük' },
];

export default function AdminStarScreen() {
  const [rawTab, setTab] = useState('overview');
  const canTab = useAdminTabGate('star');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader
        title="SIGO STAR"
        subtitle="Haftalık yarışma, ödül dağıtımı ve bütünlük"
        fallbackHref="/admin"
      />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'overview' ? <Overview /> : tab === 'contests' ? <Contests /> : <Moderation />}
      </View>
    </AdminPage>
  );
}

function Overview() {
  const { has } = useAdmin();
  const query = useAdminQuery(useCallback(() => adminRpc<StarOverview>('admin_star_overview'), []));
  const data = query.data;
  const canManage = has('star.manage');
  const [toggling, setToggling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rewardDraft, setRewardDraft] = useState<{
    gold: string;
    silver: string;
    bronze: string;
    mode: 'auto' | 'manual';
  } | null>(null);
  const [savingRewards, setSavingRewards] = useState(false);

  const rewardDraftValues =
    rewardDraft ??
    {
      gold: String(data?.settings.weekly_gold_coins ?? 0),
      silver: String(data?.settings.weekly_silver_coins ?? 0),
      bronze: String(data?.settings.weekly_bronze_coins ?? 0),
      mode: data?.settings.first_place_credit_mode === 'manual' ? ('manual' as const) : ('auto' as const),
    };

  const saveRewards = async () => {
    if (savingRewards || !data) return;
    const g = Number(rewardDraftValues.gold.trim());
    const s = Number(rewardDraftValues.silver.trim());
    const b = Number(rewardDraftValues.bronze.trim());
    if (
      rewardDraftValues.gold.trim() === '' ||
      rewardDraftValues.silver.trim() === '' ||
      rewardDraftValues.bronze.trim() === '' ||
      ![g, s, b].every((value) => Number.isInteger(value) && value >= 0 && value <= 10000000)
    ) {
      setNotice(null);
      setActionError('Coin ödülleri 0 ile 10.000.000 arasında tam sayı olmalıdır.');
      return;
    }
    setSavingRewards(true);
    setNotice(null);
    setActionError(null);
    try {
      await adminRpc('admin_update_star_settings', {
        p_patch: {
          weekly_gold_coins: g,
          weekly_silver_coins: s,
          weekly_bronze_coins: b,
          first_place_credit_mode: rewardDraftValues.mode,
        },
      });
      setRewardDraft(null);
      setNotice(
        'Ödül coinleri kaydedildi; bu hafta otomatik açılan aktif yarışmanın 1./2./3. sıra ödülleri de güncellendi.'
      );
      query.reload();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setSavingRewards(false);
    }
  };

  const toggleEnabled = async () => {
    if (!data || toggling) return;
    const next = !data.settings.enabled;
    setToggling(true);
    setNotice(null);
    setActionError(null);
    try {
      await adminRpc('admin_update_star_settings', { p_patch: { enabled: next } });
      setNotice(
        next
          ? 'SIGO STAR açıldı; tüm STAR giriş noktaları yeniden görünür.'
          : 'SIGO STAR gizlendi; uygulamadaki tüm STAR butonları ve ekranı kapatıldı.'
      );
      query.reload();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setToggling(false);
    }
  };

  if (!has('star.view')) return <InfoBanner>STAR verileri için yetki gerekir.</InfoBanner>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
      {actionError ? <ErrorBlock message={actionError} onRetry={() => setActionError(null)} /> : null}
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {data ? (
        <>
          <StatGrid>
            <StatTile
              label="Geçerli puan"
              value={fmtNumber(data.totals.ratings_valid)}
              hint={`${fmtNumber(data.totals.ratings_24h)} son 24 saat`}
              tone="success"
            />
            <StatTile
              label="Geçersiz puan"
              value={fmtNumber(data.totals.ratings_invalid)}
              tone={data.totals.ratings_invalid > 0 ? 'danger' : 'default'}
            />
            <StatTile label="Kazanan" value={fmtNumber(data.totals.winners_total)} />
            <StatTile
              label="Bekleyen ödül"
              value={fmtNumber(data.totals.pending_rewards)}
              hint={`${fmtNumber(data.totals.pending_coins)} coin`}
              tone={data.totals.pending_rewards > 0 ? 'accent' : 'default'}
            />
            <StatTile label="Dağıtılan coin" value={fmtNumber(data.totals.distributed_coins)} />
            <StatTile
              label="Açık bütünlük"
              value={fmtNumber(data.totals.open_moderation)}
              tone={data.totals.open_moderation > 0 ? 'danger' : 'default'}
            />
          </StatGrid>

          <SectionCard title="Aktif yarışma">
            {data.active_contest ? (
              <KeyValueList
                rows={[
                  { label: 'Başlık', value: data.active_contest.title },
                  {
                    label: 'Dönem',
                    value: `${fmtDateTime(data.active_contest.starts_at)} → ${fmtDateTime(data.active_contest.ends_at)}`,
                  },
                  { label: 'Saat dilimi', value: data.active_contest.timezone },
                  {
                    label: 'Ödül (1/2/3)',
                    value: `${fmtNumber(data.active_contest.gold_coins)} / ${fmtNumber(
                      data.active_contest.silver_coins
                    )} / ${fmtNumber(data.active_contest.bronze_coins)}`,
                  },
                  { label: 'Sonuç', value: fmtNumber(data.active_contest.results_count) },
                  { label: 'Bekleyen ödül', value: fmtNumber(data.active_contest.pending_rewards) },
                ]}
              />
            ) : (
              <EmptyBlock title="Aktif yarışma yok" hint="Yarışmalar sekmesinden taslağı başlatın." />
            )}
          </SectionCard>

          <SectionCard
            title="Haftalık ödül coinleri"
            subtitle="Değiştirdiğinizde bu hafta otomatik açılan aktif yarışmanın 1./2./3. sıra coin ödülleri de anında güncellenir; finalde kazananlara bu tutarlar yüklenir."
          >
            <RewardField
              label="1. sıra (altın) coin"
              value={rewardDraftValues.gold}
              onChangeText={(value) => setRewardDraft({ ...rewardDraftValues, gold: value })}
              editable={canManage && !savingRewards}
            />
            <RewardField
              label="2. sıra (gümüş) coin"
              value={rewardDraftValues.silver}
              onChangeText={(value) => setRewardDraft({ ...rewardDraftValues, silver: value })}
              editable={canManage && !savingRewards}
            />
            <RewardField
              label="3. sıra (bronz) coin"
              value={rewardDraftValues.bronze}
              onChangeText={(value) => setRewardDraft({ ...rewardDraftValues, bronze: value })}
              editable={canManage && !savingRewards}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <ActionPill
                label={rewardDraftValues.mode === 'auto' ? '1. sıra: Otomatik yükleme ✓' : '1. sıra: Otomatik yükleme'}
                icon="flash"
                tone={rewardDraftValues.mode === 'auto' ? 'accent' : 'neutral'}
                disabled={!canManage || savingRewards}
                onPress={() => setRewardDraft({ ...rewardDraftValues, mode: 'auto' })}
              />
              <ActionPill
                label={rewardDraftValues.mode === 'manual' ? '1. sıra: Manuel dağıtım ✓' : '1. sıra: Manuel dağıtım'}
                icon="hand-left"
                tone={rewardDraftValues.mode === 'manual' ? 'accent' : 'neutral'}
                disabled={!canManage || savingRewards}
                onPress={() => setRewardDraft({ ...rewardDraftValues, mode: 'manual' })}
              />
            </View>
            {canManage ? (
              <View style={{ flexDirection: 'row' }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={savingRewards ? 'Kaydediliyor…' : 'Ödül coinlerini kaydet'}
                    variant="primary"
                    loading={savingRewards}
                    disabled={savingRewards}
                    onPress={() => void saveRewards()}
                  />
                </View>
              </View>
            ) : null}
          </SectionCard>

          <SectionCard title="Puanlama ayarları">
            <KeyValueList
              rows={[
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={data.settings.enabled ? 'Açık' : 'Kapalı'}
                      tone={data.settings.enabled ? 'success' : 'danger'}
                    />
                  ),
                },
                { label: 'Bayesian m', value: fmtNumber(data.settings.bayesian_m) },
                {
                  label: 'Platform ortalaması',
                  value: Number(data.settings.platform_average_fallback).toFixed(2),
                },
                {
                  label: 'Haftalık coin (1/2/3)',
                  value: `${fmtNumber(data.settings.weekly_gold_coins ?? 0)} / ${fmtNumber(
                    data.settings.weekly_silver_coins ?? 0
                  )} / ${fmtNumber(data.settings.weekly_bronze_coins ?? 0)}`,
                },
                {
                  label: 'Kazanan sayısı',
                  value: fmtNumber(data.settings.weekly_winners_count ?? 3),
                },
                {
                  label: '1. sıra ödülü',
                  value:
                    data.settings.first_place_credit_mode === 'manual'
                      ? 'Manuel dağıtım'
                      : 'Otomatik yükleme',
                },
                { label: 'Yayındaki yerleşim', value: fmtNumber(data.totals.active_featured) },
              ]}
            />
            {canManage ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ActionPill
                  label={data.settings.enabled ? 'STAR’ı gizle' : 'STAR’ı aç'}
                  icon={data.settings.enabled ? 'eye-off' : 'eye'}
                  tone={data.settings.enabled ? 'danger' : 'accent'}
                  disabled={toggling}
                  onPress={() => void toggleEnabled()}
                />
              </View>
            ) : null}
            <InfoBanner>
              STAR gizliyken uygulamadaki tüm STAR butonları, profil bölümü ve STAR ekranı görünmez.
              Açtığınızda hepsi geri gelir. Haftalık coin ödülleri ve 1. sıra dağıtım modu yukarıdaki
              alandan değiştirilir; kaydettiğinizde bu haftanın aktif yarışması ve sonraki otomatik
              haftalar aynı tutarları kullanır.
            </InfoBanner>
          </SectionCard>

          <SectionCard title="En yüksek ağırlıklı puan" subtitle="Görüntüleme sayısı sıralamaya etki etmez.">
            {data.top_posts.length === 0 ? (
              <EmptyBlock title="Henüz puanlanmış gönderi yok" />
            ) : (
              data.top_posts.map((row, index) => (
                <View
                  key={row.post_id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingVertical: spacing.sm,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                      {index + 1}
                    </AppText>
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" numberOfLines={1}>
                      @{row.username}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {row.average === null ? '—' : Number(row.average).toFixed(2)} ortalama ·{' '}
                      {fmtNumber(row.rating_count)} puan
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {row.weighted === null ? '—' : Number(row.weighted).toFixed(3)}
                  </AppText>
                </View>
              ))
            )}
          </SectionCard>
        </>
      ) : null}
    </ScrollView>
  );
}

function Contests() {
  const { has } = useAdmin();
  const canManage = has('star.manage');
  const query = useAdminQuery(
    useCallback(() => adminRpc<ContestPage>('admin_list_star_contests', { p_limit: 20, p_offset: 0 }), [])
  );
  const [action, setAction] = useState<{ kind: 'finalize' | 'cancel'; contest: StarContest } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [coinEdit, setCoinEdit] = useState<{
    contest: StarContest;
    gold: string;
    silver: string;
    bronze: string;
    mode: 'auto' | 'manual';
  } | null>(null);
  const [coinSaving, setCoinSaving] = useState(false);
  const [coinError, setCoinError] = useState<string | null>(null);

  const saveContestCoins = async () => {
    if (!coinEdit || coinSaving) return;
    const g = Number(coinEdit.gold.trim());
    const s = Number(coinEdit.silver.trim());
    const b = Number(coinEdit.bronze.trim());
    if (
      coinEdit.gold.trim() === '' ||
      coinEdit.silver.trim() === '' ||
      coinEdit.bronze.trim() === '' ||
      ![g, s, b].every((value) => Number.isInteger(value) && value >= 0 && value <= 10000000)
    ) {
      setCoinError('Coin ödülleri 0 ile 10.000.000 arasında tam sayı olmalıdır.');
      return;
    }
    setCoinSaving(true);
    setCoinError(null);
    setNotice(null);
    try {
      await adminRpc('admin_update_star_contest', {
        p_contest_id: coinEdit.contest.id,
        p_patch: {
          gold_coins: g,
          silver_coins: s,
          bronze_coins: b,
          first_place_credit_mode: coinEdit.mode,
        },
      });
      setNotice('Yarışma coin ödülleri güncellendi; finalde kazananlara yeni tutarlar yüklenir.');
      setCoinEdit(null);
      query.reload();
    } catch (caught) {
      setCoinError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setCoinSaving(false);
    }
  };

  const runStatus = async (contest: StarContest, kind: 'start' | 'resume' | 'pause' | 'distribute') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (kind === 'distribute') {
        await adminRpc('admin_distribute_star_rewards', {
          p_contest_id: contest.id,
          p_reward_ids: null,
        });
        setNotice('Bekleyen ödüller dağıtıldı.');
      } else {
        await adminRpc('admin_set_star_contest_status', {
          p_contest_id: contest.id,
          p_action: kind,
          p_reason: null,
        });
        setNotice(
          kind === 'pause' ? 'Yarışma duraklatıldı.' : kind === 'resume' ? 'Yarışma devam ediyor.' : 'Yarışma başlatıldı.'
        );
      }
      query.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = async () => {
    if (!action) return;
    if (reason.trim().length < 3) {
      setError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_star_contest_status', {
        p_contest_id: action.contest.id,
        p_action: action.kind,
        p_reason: reason.trim(),
      });
      setNotice(action.kind === 'finalize' ? 'Yarışma sonuçlandırıldı.' : 'Yarışma iptal edildi.');
      setAction(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  if (!has('star.view')) return <InfoBanner>STAR verileri için yetki gerekir.</InfoBanner>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
      {error && !action ? <ErrorBlock message={error} onRetry={() => setError(null)} /> : null}
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {query.data?.items.map((contest) => (
        <SectionCard
          key={contest.id}
          title={contest.title}
          right={<StatusBadge label={STATUS_LABELS[contest.status]} tone={STATUS_TONES[contest.status]} />}
        >
          <KeyValueList
            rows={[
              {
                label: 'Dönem',
                value: `${fmtDateTime(contest.starts_at)} → ${fmtDateTime(contest.ends_at)}`,
              },
              { label: 'Saat dilimi', value: contest.timezone },
              { label: 'Minimum puan', value: fmtNumber(contest.minimum_ratings) },
              { label: 'Kazanan', value: fmtNumber(contest.winners_count) },
              {
                label: 'Ödül (A/G/B)',
                value: `${fmtNumber(contest.gold_coins)} / ${fmtNumber(contest.silver_coins)} / ${fmtNumber(
                  contest.bronze_coins
                )}`,
              },
              {
                label: '1. sıra ödülü',
                value:
                  contest.first_place_credit_mode === 'manual'
                    ? 'Manuel dağıtım'
                    : 'Otomatik yükleme',
              },
              { label: 'Sonuç', value: fmtNumber(contest.results_count) },
              {
                label: 'Ödül durumu',
                value: `${fmtNumber(contest.pending_rewards)} bekliyor · ${fmtNumber(contest.distributed_coins)} dağıtıldı`,
              },
            ]}
          />
          {canManage ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {contest.status === 'active' || contest.status === 'draft' || contest.status === 'paused' ? (
                <ActionPill
                  label="Ödülleri düzenle"
                  icon="cash"
                  tone="neutral"
                  disabled={busy}
                  onPress={() => {
                    setCoinError(null);
                    setNotice(null);
                    setCoinEdit({
                      contest,
                      gold: String(contest.gold_coins),
                      silver: String(contest.silver_coins),
                      bronze: String(contest.bronze_coins),
                      mode: contest.first_place_credit_mode === 'manual' ? 'manual' : 'auto',
                    });
                  }}
                />
              ) : null}
              {contest.status === 'draft' ? (
                <ActionPill label="Başlat" icon="play" disabled={busy} onPress={() => void runStatus(contest, 'start')} />
              ) : null}
              {contest.status === 'paused' ? (
                <ActionPill label="Devam" icon="play" disabled={busy} onPress={() => void runStatus(contest, 'resume')} />
              ) : null}
              {contest.status === 'active' ? (
                <ActionPill
                  label="Duraklat"
                  icon="pause"
                  tone="neutral"
                  disabled={busy}
                  onPress={() => void runStatus(contest, 'pause')}
                />
              ) : null}
              {contest.status === 'active' || contest.status === 'paused' ? (
                <ActionPill
                  label="Sonuçlandır"
                  icon="checkmark-done"
                  disabled={busy}
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setAction({ kind: 'finalize', contest });
                  }}
                />
              ) : null}
              {contest.status !== 'finalized' && contest.status !== 'cancelled' ? (
                <ActionPill
                  label="İptal"
                  icon="close"
                  tone="danger"
                  disabled={busy}
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setAction({ kind: 'cancel', contest });
                  }}
                />
              ) : null}
              {contest.pending_rewards > 0 ? (
                <ActionPill
                  label="Ödülleri dağıt"
                  icon="cash"
                  disabled={busy}
                  onPress={() => void runStatus(contest, 'distribute')}
                />
              ) : null}
            </View>
          ) : null}
        </SectionCard>
      ))}

      {query.data && query.data.items.length === 0 ? <EmptyBlock title="Henüz yarışma yok" /> : null}

      <InfoBanner>
        Yeni yarışma oluşturma ve diğer alanların düzenlenmesi web yönetim panelindeki SIGO STAR
        sayfasındadır. Aktif yarışmada buradan 1./2./3. sıra coin ödülleri ve 1. sıra ödül modu
        değiştirilebilir.
      </InfoBanner>

      <Sheet
        visible={Boolean(coinEdit)}
        title="Yarışma coin ödüllerini düzenle"
        subtitle={coinEdit ? coinEdit.contest.title : undefined}
        onClose={() => {
          if (!coinSaving) {
            setCoinEdit(null);
            setCoinError(null);
          }
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {coinError ? (
              <AppText variant="caption" color={colors.danger}>
                {coinError}
              </AppText>
            ) : null}
            <Button
              label={coinSaving ? 'Kaydediliyor…' : 'Kaydet'}
              variant="primary"
              loading={coinSaving}
              disabled={coinSaving}
              onPress={() => void saveContestCoins()}
            />
            <Button
              label="Vazgeç"
              variant="secondary"
              disabled={coinSaving}
              onPress={() => {
                setCoinEdit(null);
                setCoinError(null);
              }}
            />
          </View>
        }
      >
        {coinEdit ? (
          <>
            <RewardField
              label="1. sıra (altın) coin"
              value={coinEdit.gold}
              onChangeText={(value) => setCoinEdit({ ...coinEdit, gold: value })}
              editable={!coinSaving}
            />
            <RewardField
              label="2. sıra (gümüş) coin"
              value={coinEdit.silver}
              onChangeText={(value) => setCoinEdit({ ...coinEdit, silver: value })}
              editable={!coinSaving}
            />
            <RewardField
              label="3. sıra (bronz) coin"
              value={coinEdit.bronze}
              onChangeText={(value) => setCoinEdit({ ...coinEdit, bronze: value })}
              editable={!coinSaving}
            />
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                1. sıra ödülü nasıl yüklensin?
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ActionPill
                  label={coinEdit.mode === 'auto' ? 'Otomatik yükleme ✓' : 'Otomatik yükleme'}
                  icon="flash"
                  tone={coinEdit.mode === 'auto' ? 'accent' : 'neutral'}
                  disabled={coinSaving}
                  onPress={() => setCoinEdit({ ...coinEdit, mode: 'auto' })}
                />
                <ActionPill
                  label={coinEdit.mode === 'manual' ? 'Manuel dağıtım ✓' : 'Manuel dağıtım'}
                  icon="hand-left"
                  tone={coinEdit.mode === 'manual' ? 'accent' : 'neutral'}
                  disabled={coinSaving}
                  onPress={() => setCoinEdit({ ...coinEdit, mode: 'manual' })}
                />
              </View>
            </View>
            <InfoBanner>
              Değişiklikler yarışma finalinde kazananlara bu tutarlarla yüklenir; henüz sonuçlanmamış
              her durumda (aktif, duraklatılmış, taslak) geçerlidir. Manuel modda 1. sıra ödülü elle
              dağıtılana kadar bekler.
            </InfoBanner>
          </>
        ) : null}
      </Sheet>

      <ReasonSheet
        visible={Boolean(action)}
        title={action?.kind === 'finalize' ? 'Yarışmayı sonuçlandır' : 'Yarışmayı iptal et'}
        description={
          action?.kind === 'finalize'
            ? action.contest.first_place_credit_mode === 'manual'
              ? 'Kazananlar, rozetler ve öne çıkarma kayıtları oluşturulur; 1. sıra coin ödülü manuel dağıtım için bekler, diğer coin ödülleri otomatik yüklenir.'
              : 'Kazananlar, rozetler ve öne çıkarma kayıtları oluşturulur; coin ödülleri otomatik yüklenir ve kullanıcıya bildirim gider.'
            : 'Yarışma iptal edilir; sonuçlanmış yarışma iptal edilemez.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={action?.kind === 'finalize' ? 'Sonuçlandır' : 'İptal et'}
        danger={action?.kind === 'cancel'}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setReason('');
            setError(null);
          }
        }}
        onConfirm={() => void confirmAction()}
      />
    </ScrollView>
  );
}

function Moderation() {
  const { has } = useAdmin();
  const canManage = has('star.manage');
  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<ModerationPage>('admin_list_star_moderation', {
          p_resolved: false,
          p_limit: 20,
          p_offset: 0,
        }),
      []
    )
  );
  const [action, setAction] = useState<{ event: ModerationRow; kind: 'dismiss' | 'disqualify_post' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resolve = async () => {
    if (!action) return;
    if (action.kind === 'disqualify_post' && reason.trim().length < 3) {
      setError('Diskalifiye için gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_resolve_star_moderation', {
        p_event_id: action.event.id,
        p_action: action.kind,
        p_note: reason.trim() || null,
        p_rating_id: action.event.rating_id,
        p_invalidate_ratings: action.kind === 'disqualify_post',
      });
      setNotice(action.kind === 'dismiss' ? 'Olay kapatıldı.' : 'Gönderi diskalifiye edildi.');
      setAction(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };

  if (!has('star.view')) return <InfoBanner>STAR verileri için yetki gerekir.</InfoBanner>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
      {error && !action ? <ErrorBlock message={error} onRetry={() => setError(null)} /> : null}
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {query.data?.items.map((event) => (
        <SectionCard
          key={event.id}
          title={event.event_type}
          subtitle={fmtDateTime(event.created_at)}
          right={
            <StatusBadge
              label={event.severity === 'critical' ? 'Kritik' : event.severity === 'warn' ? 'Uyarı' : 'Bilgi'}
              tone={event.severity === 'critical' ? 'danger' : event.severity === 'warn' ? 'warning' : 'neutral'}
            />
          }
        >
          <KeyValueList
            rows={[
              { label: 'Gönderi', value: event.post ? `@${event.post.username}` : event.post_id ?? '—' },
              { label: 'Neden', value: event.reason ?? '—' },
              { label: 'Durum', value: event.resolved_at ? 'Kapatıldı' : 'Açık' },
            ]}
          />
          {canManage && !event.resolved_at ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <ActionPill
                label="Yoksay"
                icon="eye-off"
                tone="neutral"
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setReason('');
                  setAction({ event, kind: 'dismiss' });
                }}
              />
              {event.post_id ? (
                <ActionPill
                  label="Diskalifiye"
                  icon="ban"
                  tone="danger"
                  disabled={busy}
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setAction({ event, kind: 'disqualify_post' });
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </SectionCard>
      ))}

      {query.data && query.data.items.length === 0 ? (
        <EmptyBlock title="Açık bütünlük olayı yok" hint="Hız, küme ve yaş kontrolleri burada görünür." />
      ) : null}

      <ReasonSheet
        visible={Boolean(action)}
        title={action?.kind === 'dismiss' ? 'Olayı yoksay' : 'Gönderiyi diskalifiye et'}
        description={
          action?.kind === 'dismiss'
            ? 'Olay kapatılır; puanlar etkilenmez.'
            : 'Gönderi kazananlardan ve öne çıkarmalardan çıkarılır; bekleyen ödüller iptal edilir.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={action?.kind === 'dismiss' ? 'Yoksay' : 'Diskalifiye et'}
        danger={action?.kind === 'disqualify_post'}
        busy={busy}
        error={error}
        confirmDisabled={action?.kind === 'disqualify_post' && reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setReason('');
            setError(null);
          }
        }}
        onConfirm={() => void resolve()}
      />
    </ScrollView>
  );
}

function RewardField({
  label,
  value,
  onChangeText,
  editable,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  editable: boolean;
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        keyboardType="number-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        style={[styles.field, editable ? null : { opacity: 0.6 }]}
      />
    </View>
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
