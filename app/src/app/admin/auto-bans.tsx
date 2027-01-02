import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import type { Tone } from '@/features/admin/labels';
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
  TabsBar,
} from '@/features/admin/ui';

/**
 * OTOMATİK BANLANANLAR
 *
 * Sunucunun güvenlik kurallarıyla kendiliğinden askıya aldığı hesaplar tek
 * ekranda: "Yayıncı banları" (yeni hesap aynı yayıncıyı 3 kez aradı) ve
 * "Cihaz banları" (aynı cihazda 3+ hesap). Her hesap satırındaki "Aktif Et"
 * düğmesi hesabın askı ve oturum banını kaldırır; işlem denetim kaydına yazılır.
 * Web panelindeki "Aynı Cihazdaki Hesaplar > Arama Kalıbı / Otomatik Banlananlar"
 * sekmelerinin mobil karşılığıdır (admin_list_* + admin_release_* RPC'leri).
 */

const LIMIT = 20;

type AutoBanTab = 'call' | 'device';

const TABS = [
  { key: 'call', label: 'Yayıncı banları', icon: 'call-outline' as const },
  { key: 'device', label: 'Cihaz banları', icon: 'phone-portrait-outline' as const },
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Aktif banlar' },
  { value: 'released', label: 'Aktif edilenler' },
  { value: '', label: 'Tümü' },
];

const STATUS_LABELS: Record<string, string> = {
  active: 'Aktif',
  restricted: 'Kısıtlı',
  suspended: 'Askıda',
  closed: 'Kapatıldı',
};

interface AutoBanAccount {
  id: string;
  user_id: string;
  username: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  status: string | null;
  status_before?: string | null;
  /** Arama kalıbında caller/callee; cihaz banında profil rolü. */
  role?: string | null;
  admin_role?: string | null;
  banned_at: string;
  released_at: string | null;
  released_by_username?: string | null;
  release_reason?: string | null;
}

interface CaseUser {
  user_id: string;
  username: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  status?: string | null;
}

interface CallPatternAutoBanCase {
  id: string;
  caller_id: string;
  callee_id: string;
  call_count: number;
  caller_age_minutes: number | null;
  first_call_at: string | null;
  last_call_at: string | null;
  reason: string | null;
  status: string;
  created_at: string;
  released_at: string | null;
  release_reason: string | null;
  released_by_username: string | null;
  caller: CaseUser | null;
  callee: CaseUser | null;
  accounts: AutoBanAccount[];
}

interface DeviceAutoBanCase {
  id: string;
  device_hash: string;
  account_count: number;
  reason: string | null;
  status: string;
  created_at: string;
  released_at: string | null;
  release_reason: string | null;
  released_by_username: string | null;
  accounts: AutoBanAccount[];
}

type AnyAutoBanCase = CallPatternAutoBanCase | DeviceAutoBanCase;

interface AutoBanList {
  total: number;
  active_cases: number;
  active_accounts: number;
  released_accounts: number;
  limit: number;
  offset: number;
  rows: AnyAutoBanCase[];
}

interface ReleaseResult {
  restored?: boolean;
  case_released?: boolean;
  already_released?: boolean;
}

function isCallPattern(row: AnyAutoBanCase): row is CallPatternAutoBanCase {
  return 'caller_id' in row;
}

function accountName(account: AutoBanAccount): string {
  return `@${account.username ?? shortId(account.user_id)}`;
}

/** Hesap satırındaki durum rozeti: aktif edilen hesap her zaman yeşil görünür. */
function accountBadge(account: AutoBanAccount): { label: string; tone: Tone } {
  if (account.released_at) return { label: 'Aktif edildi', tone: 'success' };
  if (account.status === 'suspended') return { label: 'Banlı', tone: 'danger' };
  if (account.status === 'active' || account.status === 'restricted') {
    return { label: STATUS_LABELS[account.status], tone: 'neutral' };
  }
  if (account.status === 'closed') return { label: 'Kapatıldı', tone: 'neutral' };
  return { label: account.status ?? 'Bilinmiyor', tone: 'neutral' };
}

function caseBadge(status: string): { label: string; tone: Tone } {
  return status === 'active'
    ? { label: 'Aktif vaka', tone: 'danger' }
    : { label: 'Kapatıldı', tone: 'success' };
}

export default function AdminAutoBansScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; case?: string }>();
  const { has } = useAdmin();
  const canView = has('users.view');
  const canManage = has('users.manage');

  const linkedCaseId = typeof params.case === 'string' && params.case.trim() ? params.case : null;
  const [rawTab, setTab] = useState<AutoBanTab>(params.tab === 'device' ? 'device' : 'call');
  const canTab = useAdminTabGate('auto_bans');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab) as AutoBanTab;
  // Bildirimden gelen vaka hangi durumda olursa olsun listede görünsün diye
  // bağlantılı vaka varsa "Tümü" ile başlanır.
  const [status, setStatus] = useState(linkedCaseId ? '' : 'active');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(() => {
    const args = {
      p_status: status || null,
      p_search: debounced.trim() || null,
      p_limit: LIMIT,
      p_offset: offset,
    };
    const fn = tab === 'device' ? 'admin_list_device_auto_bans' : 'admin_list_call_pattern_auto_bans';
    return adminRpc<AutoBanList>(fn, args);
  }, [tab, status, debounced, offset]);
  const query = useAdminQuery(load, canView);

  const [target, setTarget] = useState<{
    account: AutoBanAccount;
    tab: AutoBanTab;
    roleText: string;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openRelease = (account: AutoBanAccount, caseTab: AutoBanTab, roleText: string) => {
    setActionError(null);
    setNotice(null);
    setReason('');
    setTarget({ account, tab: caseTab, roleText });
  };

  const closeRelease = () => {
    if (busy) return;
    setTarget(null);
    setReason('');
    setActionError(null);
  };

  const submit = async () => {
    if (!target || busy) return;
    const current = target;
    const name = accountName(current.account);
    setBusy(true);
    setActionError(null);
    try {
      const fn =
        current.tab === 'device'
          ? 'admin_release_device_auto_ban'
          : 'admin_release_call_pattern_auto_ban';
      const result = await adminRpc<ReleaseResult>(fn, {
        p_account_id: current.account.id,
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      if (result?.already_released) {
        setNotice(`${name} için otomatik ban kaydı zaten kapatılmıştı.`);
      } else if (result?.restored) {
        setNotice(
          `${name} aktif edildi; askı ve oturum banı kaldırıldı, işlem denetim kaydına yazıldı.` +
            (result.case_released ? ' Vakadaki tüm hesaplar açıldığı için vaka kapatıldı.' : '')
        );
      } else {
        setNotice(
          `${name} için otomatik ban kaydı kapatıldı. Hesap şu anda farklı bir durumda olduğu için mevcut durumuna dokunulmadı; işlem denetim kaydına yazıldı.`
        );
      }
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Otomatik Banlananlar" />
        <InfoBanner tone="danger">
          Otomatik banlanan hesapları görmek için kullanıcı görüntüleme yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = query.data?.rows ?? [];
  // Bildirimden gelindiyse bağlantılı vaka listenin en başına alınır.
  const orderedRows = linkedCaseId
    ? [...rows].sort(
        (a, b) => Number(b.id === linkedCaseId) - Number(a.id === linkedCaseId)
      )
    : rows;
  const total = query.data?.total ?? 0;
  const suspendedTarget = target?.account.status === 'suspended';
  const targetName = target ? accountName(target.account) : '';

  return (
    <AdminPage>
      <AdminHeader
        title="Otomatik Banlananlar"
        subtitle="Otomatik banlanan yayıncı ve hesapları incele, tek dokunuşla aktif et"
        fallbackHref="/admin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => query.reload()}
            disabled={query.loading}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <InfoBanner tone="warning">
          Otomatik banlar güvenlik kurallarıyla uygulanır: yeni bir hesap hiçbir etkinlik yapmadan
          aynı yayıncıyı 3 kez aradığında (arayan her zaman, yayıncı 3 farklı yeni arayanla
          birlikte) ve aynı cihazda 3 veya daha fazla hesap açıldığında. Aktif Et hesabın askı ve
          oturum banını kaldırır; hesap yeniden kullanıma açılır. Yönetici, resmi ve kurucu hesaplar
          korunur.
        </InfoBanner>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {!canManage ? (
          <InfoBanner>Aktif etmek için kullanıcı yönetme yetkisi gerekir.</InfoBanner>
        ) : null}

        <TabsBar
          tabs={visibleTabs}
          value={tab}
          onChange={(key) => {
            setTab(key === 'device' ? 'device' : 'call');
            setOffset(0);
            setNotice(null);
          }}
        />

        {query.data ? (
          <StatGrid>
            <StatTile label="Aktif vaka" value={String(query.data.active_cases)} tone="danger" />
            <StatTile
              label="Askıdaki hesap"
              value={String(query.data.active_accounts)}
              tone="warning"
            />
            <StatTile
              label="Aktif edilen"
              value={String(query.data.released_accounts)}
              tone="success"
            />
          </StatGrid>
        ) : null}

        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder={
            tab === 'device'
              ? 'Kullanıcı adı, cihaz özeti, vaka ID ara…'
              : 'Yayıncı, arayan, vaka ID ara…'
          }
        />
        <ChipBar
          options={STATUS_OPTIONS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />

        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && query.error ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Otomatik ban kaydı yok"
            hint={
              search.trim() || status
                ? 'Arama veya filtreyle eşleşen otomatik ban kaydı bulunamadı.'
                : tab === 'device'
                  ? 'Aynı cihazda 3 veya daha fazla hesap açıldığında otomatik ban vakası burada görünür.'
                  : 'Yeni bir hesap aynı yayıncıyı 3 kez aradığında otomatik ban vakası burada görünür.'
            }
          />
        ) : null}

        {orderedRows.map((row) => {
          const linked = row.id === linkedCaseId;
          const call = isCallPattern(row) ? row : null;
          const device = call ? null : (row as DeviceAutoBanCase);
          const badge = caseBadge(row.status);
          const title = call
            ? `@${call.caller?.username ?? shortId(call.caller_id)} → @${call.callee?.username ?? shortId(call.callee_id)}`
            : `Aynı cihaz · ${device ? device.accounts.length || device.account_count : 0} hesap`;
          const subtitle = call
            ? `${fmtDateTime(call.created_at)} · ${call.call_count} arama${
                call.caller_age_minutes !== null ? ` · yeni hesap ${call.caller_age_minutes} dk` : ''
              }`
            : `${fmtDateTime(row.created_at)} · Cihaz ${shortId(device?.device_hash ?? row.id)}`;
          return (
            <SectionCard
              key={row.id}
              title={title}
              subtitle={subtitle}
              right={<Badge label={linked ? 'Bildirimdeki vaka' : badge.label} tone={badge.tone} />}
            >
              <View style={{ gap: 4 }}>
                {call && call.first_call_at && call.last_call_at ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Aramalar: {fmtDateTime(call.first_call_at)} – {fmtDateTime(call.last_call_at)}
                  </AppText>
                ) : null}
                {device ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Cihaz özeti: {shortId(device.device_hash)} · Vaka {shortId(device.id)}
                  </AppText>
                ) : null}
                {row.reason ? (
                  <AppText variant="small" color={colors.muted}>
                    {row.reason}
                  </AppText>
                ) : null}
                {row.status !== 'active' && row.released_at ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Kapatıldı: {fmtDateTime(row.released_at)}
                    {row.released_by_username ? ` · @${row.released_by_username}` : ''}
                    {row.release_reason ? ` · ${row.release_reason}` : ''}
                  </AppText>
                ) : null}
              </View>

              {row.accounts.map((account) => {
                const state = accountBadge(account);
                const name = accountName(account);
                const roleLabel = !call
                  ? null
                  : account.role === 'callee'
                    ? 'Yayıncı'
                    : 'Arayan';
                const roleTone: Tone = account.role === 'callee' ? 'accent' : 'warning';
                const roleText = !call
                  ? 'Aynı cihazdaki hesap.'
                  : `${account.role === 'callee' ? 'Aranan yayıncı' : 'Arayan yeni hesap'} · ${call.call_count} arama.`;
                return (
                  <View
                    key={account.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingTop: spacing.sm,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    }}
                  >
                    <Avatar
                      uri={account.avatar_url ?? null}
                      name={account.username ?? '?'}
                      userId={account.user_id}
                      size={38}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${name} kullanıcısını aç`}
                        onPress={() => router.push(`/admin/users/${account.user_id}`)}
                      >
                        <AppText variant="body" color={colors.accent} numberOfLines={1}>
                          {name}
                        </AppText>
                      </Pressable>
                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          gap: 6,
                          alignItems: 'center',
                        }}
                      >
                        {roleLabel ? <Badge label={roleLabel} tone={roleTone} /> : null}
                        <Badge label={state.label} tone={state.tone} />
                        {account.admin_role ? <Badge label="Yönetici" tone="warning" /> : null}
                      </View>
                      <AppText variant="small" color={colors.muted}>
                        Ban: {fmtDateTime(account.banned_at)}
                        {account.released_at
                          ? ` · Açıldı: ${fmtDateTime(account.released_at)}${
                              account.released_by_username
                                ? ` (@${account.released_by_username})`
                                : ''
                            }`
                          : ''}
                      </AppText>
                      {account.release_reason ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          Not: {account.release_reason}
                        </AppText>
                      ) : null}
                    </View>
                    {!account.released_at && canManage ? (
                      account.status === 'suspended' ? (
                        <ActionPill
                          label="Aktif Et"
                          icon="checkmark-circle-outline"
                          tone="accent"
                          onPress={() => openRelease(account, tab, roleText)}
                        />
                      ) : (
                        <ActionPill
                          label="Kaydı kapat"
                          icon="close-circle-outline"
                          tone="neutral"
                          onPress={() => openRelease(account, tab, roleText)}
                        />
                      )
                    ) : null}
                  </View>
                );
              })}
            </SectionCard>
          );
        })}

        {query.data && rows.length > 0 ? (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={suspendedTarget ? 'Hesabı aktif et' : 'Otomatik ban kaydını kapat'}
        description={
          target
            ? `${targetName} hesabı için karar veriyorsun. ${target.roleText} ${
                suspendedTarget
                  ? 'Hesap aktif hale getirilecek; otomatik askı ve oturum banı kaldırılacak.'
                  : 'Hesap şu anda askıda değil; bu işlem yalnızca otomatik ban kaydını kapatır ve mevcut hesap durumuna dokunmaz.'
              }`
            : ''
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={suspendedTarget ? 'Aktif Et' : 'Kaydı kapat'}
        reasonLabel="Not (isteğe bağlı)"
        reasonPlaceholder="Örn. Yanlışlıkla 3 kez aramış, sorun yok."
        infoText="Hesap yeniden kullanıma açılır; işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır."
        busy={busy}
        error={actionError}
        onCancel={closeRelease}
        onConfirm={() => void submit()}
      />
    </AdminPage>
  );
}
