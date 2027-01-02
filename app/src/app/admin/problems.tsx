import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import {
  dismissRiskCase,
  loadCommandRails,
  loadProblemAccounts,
  loadRiskCases,
  reviewProblemAccount,
} from '@/features/admin/command/api';
import type { ProblemAccountsPage, SignupRiskCaseRow } from '@/features/admin/command/types';
import { fmtDate, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  StatGrid,
  StatTile,
  TabsBar,
} from '@/features/admin/ui';

/**
 * SORUNLU HESAPLAR
 *
 * Kayıt sırasında üretilen cihaz/e-posta sinyallerinin düştüğü tek liste.
 * Burada yalnızca "izlemeye al / sorun değil" kararı verilir; erişim engeli
 * kişi dosyasından ve gerekçeyle uygulanır. Böylece tek tıklamayla kimse
 * cezalandırılmış olmaz.
 */

const TABS = [
  { key: 'open', label: 'Bekleyen' },
  { key: 'reviewing', label: 'İzlenen' },
  { key: 'cases', label: 'Şüpheli kümeler' },
  { key: 'deleted', label: 'Hesabını silenler' },
  { key: 'all', label: 'Tümü' },
];

const PAGE = 60;

function scoreTone(score: number | null | undefined): 'danger' | 'warning' | 'success' {
  const value = Number(score ?? 0);
  if (value >= 60) return 'danger';
  if (value >= 30) return 'warning';
  return 'success';
}

function ScoreRing({ score }: { score: number | null | undefined }) {
  const tone = scoreTone(score);
  const color = tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.success;
  return (
    <View
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone === 'danger' ? colors.dangerSoft : tone === 'warning' ? colors.warningSoft : colors.successSoft,
      }}
    >
      <AppText variant="caption" color={color} style={{ fontWeight: '800' }}>
        {score ?? 0}
      </AppText>
    </View>
  );
}

/** Tek satır gerekçe etiketi; ham slug gelmez, sunucu Türkçe çevirir. */
function ReasonChips({ items }: { items: string[] | null | undefined }) {
  const list = (items ?? []).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {list.map((reason, index) => (
        <View
          key={`${reason}-${index}`}
          style={{ borderRadius: radius.full, backgroundColor: colors.surfaceStrong, paddingHorizontal: 9, paddingVertical: 4 }}
        >
          <AppText variant="small">{reason}</AppText>
        </View>
      ))}
    </View>
  );
}

/** Bekleyen / izlenen hesap satırları. */
function AccountRows({
  rows,
  busyId,
  onDecide,
  onOpen,
  onOpenDevices,
}: {
  rows: ProblemAccountsPage['rows'];
  busyId: string | null;
  onDecide: (userId: string, action: 'clear' | 'watch') => void;
  onOpen: (userId: string) => void;
  onOpenDevices: (userId: string) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      {rows.map((row, index) => (
        <View key={`${row.user_id}-${index}`} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: spacing.xs }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(row.user_id)}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
              pressed ? { opacity: 0.75 } : null,
            ]}
          >
            <Avatar uri={row.avatar_url} name={row.display_name ?? row.username} userId={row.user_id} size={42} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
                {row.display_name ?? row.username ?? 'Adsız hesap'}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {[
                  row.username ? `@${row.username}` : null,
                  row.country_name ?? row.country,
                  row.city,
                  row.device_model,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={2}>
                {[
                  row.registered_at ? `Kayıt ${fmtDate(row.registered_at)}` : null,
                  row.last_seen_at ? `Son ${fmtRelative(row.last_seen_at)}` : null,
                  row.account_status_label && row.account_status_label !== 'Normal' ? row.account_status_label : null,
                  row.banned_until ? `Engel ${fmtDate(row.banned_until)}'e kadar` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
            <ScoreRing score={row.score} />
          </Pressable>

          <ReasonChips items={row.reasons_tr?.length ? row.reasons_tr : row.reasons} />

          {row.is_official || row.is_admin ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {row.is_official ? <Badge label="Resmi hesabımız" tone="success" /> : null}
              {row.is_admin ? <Badge label="Yönetici hesabımız" tone="warning" /> : null}
            </View>
          ) : null}

          {(row.cases ?? []).length > 0 ? (
            <AppText variant="small" color={colors.textSecondary}>
              {(row.cases ?? [])
                .slice(0, 2)
                .map((item) => item.title ?? 'Şüpheli küme')
                .join(' · ')}
            </AppText>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              disabled={busyId === row.user_id}
              onPress={() => onOpen(row.user_id)}
              style={({ pressed }) => [
                { borderRadius: radius.full, backgroundColor: colors.accentSoft, paddingHorizontal: 12, paddingVertical: 8 },
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                Dosyayı aç
              </AppText>
            </Pressable>
            {row.stable_hash ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenDevices(row.user_id)}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons name="phone-portrait-outline" size={13} color={colors.textSecondary} />
                <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                  {`Cihazdaki hesaplar${row.device_account_count ? ` (${fmtNumber(row.device_account_count)})` : ''}`}
                </AppText>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={busyId === row.user_id}
              onPress={() => onDecide(row.user_id, 'watch')}
              style={({ pressed }) => [
                { borderRadius: radius.full, backgroundColor: colors.warningSoft, paddingHorizontal: 12, paddingVertical: 8 },
                busyId === row.user_id || pressed ? { opacity: 0.6 } : null,
              ]}
            >
              <AppText variant="small" color={colors.warning} style={{ fontWeight: '700' }}>
                İzlemeye al
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busyId === row.user_id}
              onPress={() => onDecide(row.user_id, 'clear')}
              style={({ pressed }) => [
                { borderRadius: radius.full, backgroundColor: colors.successSoft, paddingHorizontal: 12, paddingVertical: 8 },
                busyId === row.user_id || pressed ? { opacity: 0.6 } : null,
              ]}
            >
              <AppText variant="small" color={colors.success} style={{ fontWeight: '700' }}>
                Sorun değil
              </AppText>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function AdminProblemsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab = TABS.some((tab) => tab.key === params.tab) ? (params.tab as string) : 'open';
  const [rawTab, setTab] = useState(initialTab);
  const canTab = useAdminTabGate('problems');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab;

  const [offset, setOffset] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissTarget, setDismissTarget] = useState<SignupRiskCaseRow | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissBusy, setDismissBusy] = useState(false);
  const [dismissError, setDismissError] = useState<string | null>(null);

  const isAccounts = tab === 'open' || tab === 'reviewing' || tab === 'all';

  const accountLoader = useCallback(() => loadProblemAccounts({ scope: tab, limit: PAGE, offset }), [tab, offset]);
  const caseLoader = useCallback(() => loadRiskCases({ status: 'open', limit: 30 }), []);
  const railsLoader = useCallback(() => loadCommandRails(30), []);

  const accounts = useAdminQuery<ProblemAccountsPage>(accountLoader, isAccounts);
  const cases = useAdminQuery<{ total: number; rows: SignupRiskCaseRow[] }>(caseLoader, tab === 'cases');
  const rails = useAdminQuery(railsLoader, tab === 'deleted');

  const deletedRail = (rails.data?.rails ?? []).find((rail) => rail.key === 'deleted');

  const decide = useCallback(
    async (userId: string, action: 'clear' | 'watch') => {
      setBusyId(userId);
      setNotice(null);
      try {
        await reviewProblemAccount(
          userId,
          action,
          action === 'clear' ? 'Yönetici listeden inceledi, sorun görmedi' : 'Yönetici izlemeye aldı'
        );
        setNotice(action === 'clear' ? 'Temizlandı: hesap sorunlu listesinden çıkar.' : 'İzlemeye alındı; hesap kullanmaya devam eder.');
        if (isAccounts) accounts.reload();
        else cases.reload();
      } catch {
        setNotice('Karar kaydedilemedi. Bağlantıyı kontrol edip tekrar deneyin.');
      } finally {
        setBusyId(null);
      }
    },
    [accounts, cases, isAccounts]
  );

  const confirmDismiss = useCallback(async () => {
    if (!dismissTarget || !dismissReason.trim()) return;
    setDismissBusy(true);
    setDismissError(null);
    try {
      await dismissRiskCase(dismissTarget.id, dismissReason.trim());
      setDismissTarget(null);
      setDismissReason('');
      setNotice('Küme kapatıldı; içindeki hesaplar tek tek etkilenmez.');
      cases.reload();
    } catch {
      setDismissError('Küme kapatılamadı, tekrar deneyin.');
    } finally {
      setDismissBusy(false);
    }
  }, [dismissTarget, dismissReason, cases]);

  const summary = accounts.data?.summary;

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AdminHeader
          title="Sorunlu hesaplar"
          subtitle="Kayıt sinyalleri: geçici e-posta, aynı cihazda çok hesap, emulatör, toplu dalga."
        />

        <TabsBar
          tabs={visibleTabs}
          value={tab}
          onChange={(key) => {
            setTab(key);
            setOffset(0);
            setNotice(null);
          }}
        />

        {notice ? (
          <InfoBanner tone="info">{notice}</InfoBanner>
        ) : null}

        {isAccounts ? (
          <View style={{ gap: spacing.md }}>
            <StatGrid>
              <StatTile label="Karar bekleyen" value={fmtNumber(tab === 'open' ? accounts.data?.total : summary?.open_cases)} hint={`${fmtNumber(summary?.flagged_accounts)} işaretli hesap`} tone="danger" />
              <StatTile label="İşaretli hesap" value={fmtNumber(summary?.flagged_accounts)} hint="Tüm durumlar" />
              <StatTile label="Yüksek risk" value={fmtNumber(summary?.high_risk)} hint="60 puan ve üzeri" tone="danger" />
            </StatGrid>

            <SectionCard title={tab === 'reviewing' ? 'İzlenen hesaplar' : tab === 'all' ? 'Tüm kayıtlar' : 'Karar bekleyenler'}>
              {accounts.loading && !accounts.data ? <LoadingBlock /> : null}
              {accounts.error && !accounts.data ? <ErrorBlock message={accounts.error} onRetry={accounts.reload} /> : null}
              {accounts.data && accounts.data.rows.length === 0 ? (
                <EmptyBlock
                  title="Liste boş"
                  hint={tab === 'open' ? 'Karar bekleyen şüpheli hesap yok. Yeni kayıtlar otomatik izlenir.' : 'Bu durumda kayıt yok.'}
                />
              ) : null}
              {accounts.data && accounts.data.rows.length > 0 ? (
                <AccountRows
                  rows={accounts.data.rows}
                  busyId={busyId}
                  onDecide={(userId, action) => void decide(userId, action)}
                  onOpen={(userId) => router.push(`/admin/person/${userId}` as Href)}
                  onOpenDevices={(userId) =>
                    router.push(`/admin/device-accounts?user=${userId}` as Href)
                  }
                />
              ) : null}
            </SectionCard>
          </View>
        ) : null}

        {tab === 'cases' ? (
          <SectionCard title="Şüpheli kümeler" subtitle="Aynı dalga, cihaz veya e-posta kümesindeki hesaplar birlikte değerlendirilir.">
            {cases.loading && !cases.data ? <LoadingBlock /> : null}
            {cases.error && !cases.data ? <ErrorBlock message={cases.error} onRetry={cases.reload} /> : null}
            {cases.data && cases.data.rows.length === 0 ? (
              <EmptyBlock title="Açık küme yok" hint="Toplu kayıt sinyali üretilmemiş." />
            ) : null}

            <View style={{ gap: spacing.md }}>
              {(cases.data?.rows ?? []).map((row) => (
                <View key={row.id} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                    <ScoreRing score={row.score} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="caption" style={{ fontWeight: '700' }}>
                        {row.title ?? 'Şüpheli küme'}
                      </AppText>
                      {row.advice ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          {row.advice}
                        </AppText>
                      ) : null}
                      <AppText variant="small" color={colors.muted}>
                        {[
                          `${row.account_count ?? (row.accounts ?? []).length} hesap`,
                          row.flagged_count ? `${row.flagged_count} işaretli` : null,
                          row.country_name ?? row.country,
                          row.city,
                          row.window_start ? `${fmtDate(row.window_start)} – ${fmtDate(row.window_end)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </AppText>
                    </View>
                  </View>

                  <ReasonChips items={row.reasons_tr?.length ? row.reasons_tr : row.reasons} />

                  <View style={{ gap: 4, marginTop: 2 }}>
                    {(row.accounts ?? []).slice(0, 8).map((account, index) => {
                      const name = account.display_name ?? account.username ?? 'Adsız hesap';
                      return (
                        <Pressable
                          key={`${account.user_id}-${index}`}
                          accessibilityRole="button"
                          onPress={() => router.push(`/admin/person/${account.user_id}` as Href)}
                          style={({ pressed }) => [
                            { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.xs },
                            pressed ? { opacity: 0.75 } : null,
                          ]}
                        >
                          <Avatar uri={account.avatar_url} name={name} userId={account.user_id} size={30} />
                          <AppText variant="small" style={{ flex: 1 }} numberOfLines={1}>
                            {name}
                          </AppText>
                          <AppText variant="small" color={scoreTone(account.score) === 'danger' ? colors.danger : colors.muted}>
                            {account.score ?? 0}
                          </AppText>
                          {account.account_status_label && account.account_status_label !== 'Normal' ? (
                            <Badge label={account.account_status_label} tone="warning" />
                          ) : null}
                          <Ionicons name="chevron-forward" size={14} color={colors.muted} />
                        </Pressable>
                      );
                    })}
                    {(row.accounts ?? []).length > 8 ? (
                      <AppText variant="small" color={colors.muted}>
                        {`ve ${(row.accounts ?? []).length - 8} hesap daha`}
                      </AppText>
                    ) : null}
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setDismissTarget(row);
                      setDismissReason('');
                      setDismissError(null);
                    }}
                    style={({ pressed }) => [
                      { borderRadius: radius.full, backgroundColor: colors.surfaceStrong, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
                      pressed ? { opacity: 0.7 } : null,
                    ]}
                  >
                    <AppText variant="small" style={{ fontWeight: '700' }}>
                      Kümeyi kapat
                    </AppText>
                  </Pressable>
                </View>
              ))}
            </View>
          </SectionCard>
        ) : null}

        {tab === 'deleted' ? (
          <SectionCard
            title="Hesabını silenler"
            subtitle="Son silinen hesaplar; dokununca kayıt tarihi, e-posta ve aktifken paylaştığı görseller açılır."
          >
            {rails.loading && !rails.data ? <LoadingBlock /> : null}
            {rails.error && !rails.data ? <ErrorBlock message={rails.error} onRetry={rails.reload} /> : null}
            {deletedRail && deletedRail.items.length === 0 ? (
              <EmptyBlock title="Silinmiş hesap yok" hint="Arşivde kayıt görünmüyor." />
            ) : null}
            <View style={{ gap: 6 }}>
              {(deletedRail?.items ?? []).map((item, index) => {
                const name = item.name ?? item.username ?? 'Adsız hesap';
                return (
                  <Pressable
                    key={`${item.user_id}-${index}`}
                    accessibilityRole="button"
                    onPress={() => router.push(`/admin/person/${item.user_id}${'?focus=archive'}` as Href)}
                    style={({ pressed }) => [
                      { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.sm },
                      pressed ? { opacity: 0.75 } : null,
                    ]}
                  >
                    <Avatar uri={item.avatar} name={name} userId={item.user_id} size={40} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
                        {name}
                      </AppText>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                        {[
                          item.email,
                          item.registered_at ? `Kayıt ${fmtDate(item.registered_at)}` : item.label,
                          item.media_count ? `${item.media_count} görsel yedeği` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </AppText>
                      <AppText variant="small" color={colors.muted}>
                        {`${item.sub ?? ''}${item.ts ? (item.sub ? ` · ${fmtRelative(item.ts)}` : `Silinme ${fmtRelative(item.ts)}`) : ''}`}
                      </AppText>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                );
              })}
            </View>
          </SectionCard>
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={Boolean(dismissTarget)}
        title="Kümeyi kapat"
        description={dismissTarget ? (dismissTarget.title ?? 'Şüpheli küme') : undefined}
        reason={dismissReason}
        onChangeReason={setDismissReason}
        confirmLabel="Kümeyi kapat"
        busy={dismissBusy}
        error={dismissError}
        confirmDisabled={!dismissReason.trim()}
        onCancel={() => {
          if (dismissBusy) return;
          setDismissTarget(null);
          setDismissReason('');
        }}
        onConfirm={() => void confirmDismiss()}
      />
    </AdminPage>
  );
}
