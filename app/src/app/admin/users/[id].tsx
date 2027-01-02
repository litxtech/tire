import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminAuthAction,
  adminErrorMessage,
  adminRpc,
  newIdempotencyKey,
  type AdminFrameRow,
  type AdminUserFrameRow,
  type AdminUserLevelInfo,
  type CallRow,
  type FriendshipRow,
  type LedgerRow,
  type Paged,
  type PaymentRow,
  type UserDetailData,
  type WithdrawalRow,
} from '@/features/admin/api';
import {
  fmtCoins,
  fmtDateTime,
  fmtDuration,
  fmtMoney,
  fmtNumber,
  fmtRelative,
  shortId,
} from '@/features/admin/format';
import { cryptoNetworkLabel } from '@/features/earnings/crypto';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  accountStatus,
  adminRole,
  ageStatus,
  callStatus,
  coinEntry,
  friendshipStatus,
  kycStatus,
  paymentStatus,
  withdrawalStatus,
} from '@/features/admin/labels';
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
  SectionTitle,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';
import {
  UserRestrictionsSheet,
  restrictionSummary,
  type UserRestrictionsState,
} from '@/features/admin/UserRestrictionsSheet';
import { InfoRequestsPanel } from '@/features/admin/InfoRequestsPanel';
import { InfoRequestQuickActions } from '@/features/admin/InfoRequestQuickActions';
import { PayoutMethodForm, type PayoutMethodDraft } from '@/features/admin/PayoutMethodForm';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import { isStrongPassword } from '@/features/auth/validation';

const TABS = [
  { key: 'overview', label: 'Genel Bakış' },
  { key: 'levels', label: 'Seviye ve Çerçeve' },
  { key: 'finance', label: 'Finans' },
  { key: 'transactions', label: 'İşlemler' },
  { key: 'calls', label: 'Görüşmeler' },
  { key: 'posts', label: 'Gönderiler' },
  { key: 'friends', label: 'Arkadaşlar' },
  { key: 'security', label: 'Güvenlik' },
  { key: 'audit', label: 'Admin Geçmişi' },
];

interface StatusAction {
  status: 'active' | 'restricted' | 'suspended';
  title: string;
  description: string;
  requiresReason: boolean;
}

const STATUS_ACTIONS: Record<string, StatusAction> = {
  ban: {
    status: 'suspended',
    title: 'Hesabı banla',
    description:
      'Hesap yasaklanır ve tüm oturumları kapatılır; süre ve gerekçe kullanıcıya bildirilir. Bu işlem denetim kaydına yazılır.',
    requiresReason: true,
  },
  disable: {
    status: 'restricted',
    title: 'Hesabı devre dışı bırak',
    description: 'Profil keşiften kaldırılır ve yeni görüşme başlatamaz; mevcut veriler korunur.',
    requiresReason: true,
  },
  unban: {
    status: 'active',
    title: 'Banı kaldır',
    description: 'Hesap yeniden aktif duruma alınır.',
    requiresReason: false,
  },
  activate: {
    status: 'active',
    title: 'Hesabı etkinleştir',
    description: 'Hesap yeniden aktif duruma alınır.',
    requiresReason: false,
  },
};

type BanMode = 'timed' | 'permanent';

const BAN_PRESETS = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

type AuthSheetKind = 'email' | 'password' | 'recovery';

export default function AdminUserDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const userId = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { me, has, isSuper } = useAdmin();
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();
  const [rawTab, setTab] = useState('overview');
  const canTab = useAdminTabGate('user_detail');
  const [notice, setNotice] = useState<string | null>(null);

  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);
  const [authSheet, setAuthSheet] = useState<AuthSheetKind | null>(null);
  const [deleteSheet, setDeleteSheet] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sessionsSheet, setSessionsSheet] = useState(false);
  const [reason, setReason] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordConfirmDraft, setPasswordConfirmDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [coinSheet, setCoinSheet] = useState(false);
  const [kycSheet, setKycSheet] = useState(false);
  const [discoverSheet, setDiscoverSheet] = useState<'hide' | 'show' | null>(null);
  const [restrictionsOpen, setRestrictionsOpen] = useState(false);
  const [restrictionsReloadKey, setRestrictionsReloadKey] = useState(0);
  const [purchasedDelta, setPurchasedDelta] = useState('');
  const [bonusDelta, setBonusDelta] = useState('');
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);

  const load = useCallback(() => adminRpc<UserDetailData>('admin_get_user', { p_user_id: userId }), [userId]);
  const query = useAdminQuery(load);
  const user = query.data;

  const closeActionSheet = () => {
    if (busy) return;
    setStatusAction(null);
    setAuthSheet(null);
    setDeleteSheet(false);
    setDeleteReason('');
    setDeleteError(null);
    setSessionsSheet(false);
    setCoinSheet(false);
    setKycSheet(false);
    setDiscoverSheet(null);
    setRestrictionsOpen(false);
    setReason('');
    setActionError(null);
    setEmailDraft('');
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setPurchasedDelta('');
    setBonusDelta('');
  };

  const openStatus = (key: keyof typeof STATUS_ACTIONS) => {
    setActionError(null);
    setReason('');
    setBanMode('timed');
    setBanHours(24);
    setStatusAction(STATUS_ACTIONS[key]);
  };

  const openAuth = (kind: AuthSheetKind) => {
    setActionError(null);
    setReason('');
    setEmailDraft(kind === 'email' ? (user?.email ?? '') : '');
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setAuthSheet(kind);
  };

  const runStatus = async () => {
    if (!statusAction || !user) return;
    setBusy(true);
    setActionError(null);
    const banning = statusAction.status === 'suspended';
    try {
      if (banning) {
        // Yasak admin_ban_user ile uygulanır: süre, oturum iptali ve kullanıcıya bildirim.
        await adminRpc('admin_ban_user', {
          p_user_id: user.user_id,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: reason.trim(),
        });
      } else {
        await adminRpc('admin_set_user_status', {
          p_user_id: user.user_id,
          p_status: statusAction.status,
          p_reason: reason.trim() || null,
        });
      }
      setBusy(false);
      setStatusAction(null);
      setNotice(
        banning
          ? `Hesap ${banMode === 'timed' ? `${banHours} saat süreyle` : 'kalıcı olarak'} yasaklandı; kullanıcıya bildirim gönderildi.`
          : `Hesap durumu güncellendi: ${accountStatus(statusAction.status).label}.`
      );
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const runAuth = async () => {
    if (!authSheet || !user || busy) return;
    if (authSheet === 'password') {
      if (!isStrongPassword(passwordDraft) || passwordDraft.length > 72) {
        setActionError('Şifre 8-72 karakter olmalı ve en az bir harf ile bir rakam içermelidir.');
        return;
      }
      if (passwordDraft !== passwordConfirmDraft) {
        setActionError('Şifreler eşleşmiyor.');
        return;
      }
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminAuthAction(
        authSheet,
        user.user_id,
        reason.trim(),
        authSheet === 'email' ? emailDraft.trim() : undefined,
        authSheet === 'password' ? passwordDraft : undefined
      );
      setBusy(false);
      setAuthSheet(null);
      setPasswordDraft('');
      setPasswordConfirmDraft('');
      setNotice(
        authSheet === 'email'
          ? 'E-posta adresi güncellendi.'
          : authSheet === 'password'
            ? 'Kullanıcının şifresi değiştirildi; yeni şifreyle giriş yapabilir.'
            : 'Şifre sıfırlama e-postası gönderildi.'
      );
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const openDelete = () => {
    setDeleteError(null);
    setDeleteReason('');
    setDeleteSheet(true);
  };

  const runDelete = async () => {
    if (!deleteSheet || !user || busy) return;
    const message = deleteReason.trim();
    if (message.length < 10) {
      setDeleteError('En az 10 karakter girin.');
      return;
    }
    setBusy(true);
    setDeleteError(null);
    try {
      await adminRpc('admin_hard_delete_user', {
        p_user_id: user.user_id,
        p_reason: message,
      });
      setBusy(false);
      setDeleteSheet(false);
      setDeleteReason('');
      router.replace('/admin/users');
    } catch (caught) {
      setBusy(false);
      setDeleteError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const runTerminateSessions = async () => {
    if (!user) return;
    setBusy(true);
    setActionError(null);
    try {
      await adminRpc<{ sessions: number; refresh_tokens: number }>('admin_terminate_user_sessions', {
        p_user_id: user.user_id,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setAuthSheet(null);
      setSessionsSheet(false);
      setNotice('Kullanıcının tüm oturumları sonlandırıldı.');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const runCoinAdjust = async () => {
    if (!user) return;
    const purchased = Number.parseInt(purchasedDelta || '0', 10);
    const bonus = Number.parseInt(bonusDelta || '0', 10);
    if (Number.isNaN(purchased) || Number.isNaN(bonus) || (purchased === 0 && bonus === 0)) {
      setActionError('En az bir alanda sıfırdan farklı bir coin değeri girin.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminRpc('admin_adjust_coin_wallet', {
        p_user_id: user.user_id,
        p_purchased_delta: purchased,
        p_bonus_delta: bonus,
        p_reason: reason.trim(),
        p_idempotency_key: newIdempotencyKey(),
      });
      setBusy(false);
      setCoinSheet(false);
      setPurchasedDelta('');
      setBonusDelta('');
      setReason('');
      setNotice('Coin bakiyesi güncellendi.');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const runDiscoverVisibility = async () => {
    if (!discoverSheet || !user) return;
    const makeVisible = discoverSheet === 'show';
    const trimmed = reason.trim();
    if (!makeVisible && trimmed.length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await adminRpc('admin_set_user_discoverable', {
        p_user_id: user.user_id,
        p_discoverable: makeVisible,
        p_reason: trimmed || null,
      });
      setBusy(false);
      setDiscoverSheet(null);
      setReason('');
      setNotice(
        makeVisible
          ? 'Profil keşfette herkese yeniden görünür yapıldı.'
          : 'Profil keşfette herkesten gizlendi.'
      );
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const runManualKyc = async () => {
    if (!user || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await adminRpc('admin_review_kyc_verification', {
        p_user_id: user.user_id,
        p_status: 'verified',
        p_reason: reason.trim() || 'Manuel doğrulama',
        p_provider_reference: null,
      });
      setBusy(false);
      setKycSheet(false);
      setReason('');
      setNotice(
        'Kimlik doğrulaması manuel olarak onaylandı; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.'
      );
      query.reload();
    } catch (caught) {
      setBusy(false);
      setActionError(adminErrorMessage(caught));
    }
  };

  if (!userId) {
    return (
      <AdminPage>
        <AdminHeader title="Kullanıcı" />
        <EmptyBlock title="Kullanıcı bulunamadı" hint="Listeden bir kullanıcı seçin." />
      </AdminPage>
    );
  }

  if (query.loading && !user) {
    return (
      <AdminPage>
        <AdminHeader title="Kullanıcı" />
        <LoadingBlock />
      </AdminPage>
    );
  }

  if (query.error && !user) {
    return (
      <AdminPage>
        <AdminHeader title="Kullanıcı" fallbackHref="/admin/users" />
        <ErrorBlock message={query.error} onRetry={query.reload} />
      </AdminPage>
    );
  }

  if (!user) return null;

  const canManage = has('users.manage');
  const canAdjust = has('finance.adjust');
  const isSelf = user.user_id === me?.user_id;
  const canToggleDiscover =
    canManage && !isSelf && (!user.admin_member || isSuper);
  // Başka bir yönetici hesabına geçiş yalnızca süper yöneticiye açıktır (sunucu da aynı kuralı uygular).
  const canImpersonate = has('users.impersonate') && !isSelf && (!user.admin_member || isSuper);
  const openDiscoverSheet = (kind: 'hide' | 'show') => {
    setActionError(null);
    setReason('');
    setDiscoverSheet(kind);
  };
  const status = user.status;
  const statusMeta = accountStatus(status);
  const sheetTitle = authSheet ? authTitle(authSheet) : statusAction?.title ?? '';
  const canWalletCoins = has('users.view') && has('finance.view');
  const detailTabsAll = has('users.info_requests.view')
    ? [...TABS.slice(0, 4), { key: 'info', label: 'Bilgi Talepleri' }, ...TABS.slice(4)]
    : TABS;
  const detailTabs = detailTabsAll.filter((item) => canTab(item.key));
  const tab = canTab(rawTab) ? rawTab : detailTabs[0]?.key ?? rawTab;

  return (
    <AdminPage>
      <AdminHeader
        title={`@${user.username}`}
        subtitle={`${statusMeta.label}${user.admin_member ? ' · Yönetici hesabı' : ''}`}
        fallbackHref="/admin/users"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            hitSlop={10}
            onPress={query.reload}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="refresh" size={20} color={colors.text} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        <TabsBar tabs={detailTabs} value={tab} onChange={setTab} />

        {tab === 'overview' ? (
          <OverviewTab
            user={user}
            canManage={canManage}
            onAction={openStatus}
            onOpenProfile={() =>
              router.push({
                pathname: '/u/[username]',
                params: { username: user.username, id: user.user_id },
              })
            }
            onImpersonate={
              canImpersonate
                ? () =>
                    confirmImpersonation({
                      adminUserId: me?.user_id ?? '',
                      adminEmail: me?.email ?? null,
                      targetUserId: user.user_id,
                      targetUsername: user.username,
                    })
                : undefined
            }
            onCoinAdjust={canAdjust ? () => setCoinSheet(true) : undefined}
            onDiscoverToggle={
              canToggleDiscover ? () => openDiscoverSheet(user.discoverable ? 'hide' : 'show') : undefined
            }
            restrictionsReloadKey={restrictionsReloadKey}
            onWalletCoins={
              canWalletCoins
                ? () =>
                    router.push({
                      pathname: '/admin/wallet-coins/[user_id]',
                      params: { user_id: user.user_id },
                    })
                : undefined
            }
            onOpenRestrictions={
              canManage && !isSelf && (!user.admin_member || isSuper)
                ? () => {
                    setNotice(null);
                    setRestrictionsOpen(true);
                  }
                : undefined
            }
            onNotice={(message) => setNotice(message)}
            canRequestInfo={has('users.info_requests.manage')}
            canReviewKyc={has('kyc.review')}
            onManualKyc={() => {
              setActionError(null);
              setReason('');
              setKycSheet(true);
            }}
          />
        ) : null}
        {tab === 'levels' ? <LevelTab userId={user.user_id} /> : null}
        {tab === 'finance' ? (
          <FinanceTab
            user={user}
            canAdjust={canAdjust}
            onCoinAdjust={() => setCoinSheet(true)}
            onNotice={(message) => setNotice(message)}
            onPayoutChanged={query.reload}
          />
        ) : null}
        {tab === 'transactions' ? <TransactionsTab userId={user.user_id} /> : null}
        {tab === 'info' && has('users.info_requests.view') ? (
          <InfoRequestsPanel userId={user.user_id} canManage={has('users.info_requests.manage')} />
        ) : null}
        {tab === 'calls' ? <CallsTab userId={user.user_id} /> : null}
        {tab === 'posts' ? <PostsTab userId={user.user_id} /> : null}
        {tab === 'friends' ? <FriendsTab userId={user.user_id} canManage={canManage} /> : null}
        {tab === 'security' ? (
          <SecurityTab
            user={user}
            canManage={canManage}
            canDelete={canManage && isSuper && !isSelf}
            onAuth={openAuth}
            onDelete={openDelete}
            onTerminate={() => {
              setActionError(null);
              setReason('');
              setSessionsSheet(true);
            }}
          />
        ) : null}
        {tab === 'audit' ? <AuditTab userId={user.user_id} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={statusAction !== null}
        title={sheetTitle}
        description={statusAction?.description}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={
          statusAction?.status === 'suspended'
            ? banMode === 'timed'
              ? `${banHours} saat banla`
              : 'Kalıcı banla'
            : 'Onayla'
        }
        danger={statusAction?.status !== 'active'}
        busy={busy}
        error={actionError}
        confirmDisabled={Boolean(statusAction?.requiresReason) && reason.trim().length < 3}
        onCancel={closeActionSheet}
        onConfirm={runStatus}
      >
        {statusAction?.status === 'suspended' ? (
          <View style={{ gap: spacing.sm }}>
            <ChipBar
              options={[
                { value: 'timed', label: 'Süreli' },
                { value: 'permanent', label: 'Kalıcı' },
              ]}
              value={banMode}
              onChange={(value) => setBanMode(value === 'permanent' ? 'permanent' : 'timed')}
              scroll={false}
            />
            {banMode === 'timed' ? (
              <ChipBar
                options={BAN_PRESETS.map((preset) => ({
                  value: String(preset.hours),
                  label: preset.label,
                }))}
                value={String(banHours)}
                onChange={(value) => setBanHours(Number(value))}
                scroll={false}
              />
            ) : (
              <AppText variant="caption" color={colors.warning}>
                Kalıcı ban bir yönetici kaldırana kadar sürer; kullanıcının tüm oturumları kapatılır.
              </AppText>
            )}
          </View>
        ) : null}
      </ReasonSheet>

      <ReasonSheet
        visible={authSheet === 'email'}
        title="E-posta değiştir"
        description="Yeni e-posta adresi anında doğrulanmış olarak kaydedilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="E-postayı güncelle"
        busy={busy}
        error={actionError}
        confirmDisabled={reason.trim().length < 3 || emailDraft.trim().length < 5}
        onCancel={closeActionSheet}
        onConfirm={runAuth}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Yeni e-posta adresi
        </AppText>
        <TextInput
          value={emailDraft}
          onChangeText={setEmailDraft}
          placeholder="ornek@eposta.com"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          style={styles.input}
        />
      </ReasonSheet>

      <ReasonSheet
        visible={authSheet === 'password'}
        title="Şifre değiştir"
        description="Kullanıcının hesabına yeni bir şifre doğrudan kaydedilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Şifreyi güncelle"
        busy={busy}
        error={actionError}
        confirmDisabled={
          reason.trim().length < 3 ||
          !isStrongPassword(passwordDraft) ||
          passwordDraft.length > 72 ||
          passwordDraft !== passwordConfirmDraft
        }
        infoText="Şifre Supabase Auth üzerinde doğrudan güncellenir ve denetim kaydına yazılır; şifrenin kendisi kaydedilmez. Kullanıcının açık oturumları kapanmaz; gerekirse ayrıca Oturumları sonlandır işlemini uygulayın."
        onCancel={closeActionSheet}
        onConfirm={runAuth}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Yeni şifre
        </AppText>
        <TextInput
          value={passwordDraft}
          onChangeText={setPasswordDraft}
          placeholder="En az 8 karakter, harf ve rakam"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          textContentType="newPassword"
          style={styles.input}
        />
        <AppText variant="caption" color={colors.textSecondary}>
          Yeni şifre (tekrar)
        </AppText>
        <TextInput
          value={passwordConfirmDraft}
          onChangeText={setPasswordConfirmDraft}
          placeholder="Yeni şifreyi tekrar yazın"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          textContentType="newPassword"
          style={styles.input}
        />
      </ReasonSheet>

      <ReasonSheet
        visible={authSheet === 'recovery'}
        title="Şifre sıfırlama bağlantısı gönder"
        description="Kullanıcının kayıtlı e-posta adresine sıfırlama bağlantısı gönderilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Sıfırlama e-postası gönder"
        busy={busy}
        error={actionError}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeActionSheet}
        onConfirm={runAuth}
      />

      <ReasonSheet
        visible={deleteSheet}
        title="Hesabı kalıcı olarak sil"
        description="Kullanıcı canlı sistemden kalıcı olarak silinir. Yalnızca süper yönetici yapabilir; kurtarma arşivi Silinen Kullanıcılar ekranında tutulur."
        reason={deleteReason}
        onChangeReason={setDeleteReason}
        confirmLabel="Kalıcı olarak sil"
        reasonLabel="Silme gerekçesi (en az 10 karakter)"
        reasonPlaceholder="En az 10 karakterlik silme gerekçesini yazın…"
        danger
        busy={busy}
        error={deleteError}
        confirmDisabled={deleteReason.trim().length < 10}
        onCancel={closeActionSheet}
        onConfirm={runDelete}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Kullanıcının profili, içeriği, cihazları ve ekran görüntüsü deneme kayıtları silinir.
          Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Bu işlem geri alınamaz.
        </AppText>
      </ReasonSheet>

      <ReasonSheet
        visible={sessionsSheet}
        title="Oturumları sonlandır"
        description="Kullanıcının tüm cihazlardaki oturumları kapatılır; yeniden giriş yapması gerekir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Oturumları kapat"
        busy={busy}
        error={actionError}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeActionSheet}
        onConfirm={runTerminateSessions}
      />

      <ReasonSheet
        visible={discoverSheet !== null}
        title={discoverSheet === 'show' ? 'Keşfette herkese göster' : 'Keşfetten herkesten gizle'}
        description={
          discoverSheet === 'show'
            ? 'Profil yeniden keşfet listelerinde herkese görünür olur.'
            : 'Profil tüm kullanıcıların keşfet listelerinden kaldırılır. Hesap durumu değişmez; yalnızca keşfette görünmez.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={discoverSheet === 'show' ? 'Herkese göster' : 'Herkesten gizle'}
        danger={discoverSheet === 'hide'}
        busy={busy}
        error={actionError}
        confirmDisabled={discoverSheet === 'hide' && reason.trim().length < 3}
        onCancel={closeActionSheet}
        onConfirm={runDiscoverVisibility}
      />

      <ReasonSheet
        visible={kycSheet}
        title="Manuel kimlik doğrulama"
        description={user ? `@${user.username} belge veya bilgi olmadan doğrulanır.` : undefined}
        reason={reason}
        onChangeReason={setReason}
        reasonLabel="Doğrulama notu (isteğe bağlı)"
        reasonPlaceholder="Örn. Görüşme veya ek kontrol ile doğrulandı…"
        confirmLabel="Kimliği doğrula"
        busy={busy}
        error={actionError}
        infoText="Belge veya kullanıcı bilgisi gerekmez. Kullanıcıya doğrulama bildirimi gider ve işlem denetim kaydına yazılır."
        onCancel={closeActionSheet}
        onConfirm={runManualKyc}
      >
        <InfoBanner>
          Doğrulama profildeki kimlik tikini açar. Cinsiyet, varsa KYC kaydından yoksa profil
          cinsiyetinden alınır.
        </InfoBanner>
      </ReasonSheet>

      <ReasonSheet
        visible={coinSheet}
        title="Coin bakiyesi düzenle"
        description="Pozitif değer ekler, negatif değer düşer. İşlem karar defterine yazılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Bakiyeyi güncelle"
        danger
        busy={busy}
        error={actionError}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeActionSheet}
        onConfirm={runCoinAdjust}
      >
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Satın alınan coin (±)
            </AppText>
            <TextInput
              value={purchasedDelta}
              onChangeText={setPurchasedDelta}
              placeholder="0"
              placeholderTextColor={colors.muted}
              keyboardType="numbers-and-punctuation"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Bonus coin (±)
            </AppText>
            <TextInput
              value={bonusDelta}
              onChangeText={setBonusDelta}
              placeholder="0"
              placeholderTextColor={colors.muted}
              keyboardType="numbers-and-punctuation"
              style={styles.input}
            />
          </View>
        </View>
      </ReasonSheet>

      <UserRestrictionsSheet
        visible={restrictionsOpen}
        userId={user.user_id}
        username={user.username}
        onClose={() => setRestrictionsOpen(false)}
        onSaved={(message) => {
          setRestrictionsOpen(false);
          setRestrictionsReloadKey((value) => value + 1);
          setNotice(message);
          query.reload();
        }}
      />
    </AdminPage>
  );
}

const styles = themedStyles(() => ({
  input: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
  },
}));

function authTitle(kind: AuthSheetKind): string {
  if (kind === 'email') return 'E-posta değiştir';
  if (kind === 'password') return 'Şifre değiştir';
  return 'Şifre sıfırlama bağlantısı gönder';
}

function OverviewTab({
  user,
  canManage,
  onAction,
  onOpenProfile,
  onImpersonate,
  onCoinAdjust,
  onDiscoverToggle,
  restrictionsReloadKey,
  onOpenRestrictions,
  onWalletCoins,
  onNotice,
  canRequestInfo,
  canReviewKyc,
  onManualKyc,
}: {
  user: UserDetailData;
  canManage: boolean;
  onAction: (key: keyof typeof STATUS_ACTIONS) => void;
  onOpenProfile: () => void;
  onImpersonate?: () => void;
  onCoinAdjust?: () => void;
  onDiscoverToggle?: () => void;
  restrictionsReloadKey: number;
  onOpenRestrictions?: () => void;
  onWalletCoins?: () => void;
  onNotice: (message: string) => void;
  canRequestInfo: boolean;
  canReviewKyc: boolean;
  onManualKyc: () => void;
}) {
  const status = user.status;
  const email = user.email;
  const kyc = kycStatus(user.kyc?.status);
  return (
    <View style={{ gap: spacing.md }}>
      <SectionCard>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <Avatar uri={user.avatar_url} name={user.username} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="title">
              {[user.first_name, user.last_name].filter(Boolean).join(' ') || `@${user.username}`}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              @{user.username} · {shortId(user.user_id)}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', paddingTop: 2 }}>
              <StatusBadge label={accountStatus(status).label} tone={accountStatus(status).tone} />
              {user.admin_member ? (
                <StatusBadge label={adminRole(user.admin_member.role).label} tone={adminRole(user.admin_member.role).tone} />
              ) : null}
              {user.online ? <StatusBadge label="Çevrimiçi" tone="success" /> : null}
            </View>
          </View>
        </View>
        {user.bio ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {user.bio}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <ActionPill label="Profile git" icon="person-circle-outline" tone="neutral" onPress={onOpenProfile} />
          {onImpersonate ? (
            <ActionPill label="Hesabına gir" icon="log-in-outline" tone="accent" onPress={onImpersonate} />
          ) : null}
          {onWalletCoins ? (
            <ActionPill label="Cüzdan coin kaynağı" icon="wallet-outline" tone="neutral" onPress={onWalletCoins} />
          ) : null}
        </View>
      </SectionCard>

      <StatGrid>
        <StatTile label="Görüşmeler" value={fmtNumber(user.counts.calls_total)} />
        <StatTile label="Hakkında şikâyet" value={fmtNumber(user.counts.reports_against)} hint={`${fmtNumber(user.counts.open_reports_against)} açık`} tone={user.counts.open_reports_against > 0 ? 'danger' : 'default'} />
        <StatTile label="Çekim talepleri" value={fmtNumber(user.counts.withdrawals_total)} hint={`${fmtNumber(user.counts.pending_withdrawals)} bekleyen`} />
        <StatTile label="Destek talepleri" value={fmtNumber(user.counts.support_tickets_open)} hint="açık" />
      </StatGrid>

      <SectionCard title="Hesap bilgileri">
        <KeyValueList
          rows={[
            { label: 'E-posta', value: email ?? 'Gizli (yetki yok)' },
            { label: 'E-posta doğrulama', value: user.email_confirmed_at ? fmtDateTime(user.email_confirmed_at) : 'Doğrulanmadı' },
            { label: 'Ülke', value: user.country_code ?? '—' },
            { label: 'Dil', value: user.language.toUpperCase() },
            { label: 'Doğum tarihi', value: user.birth_date },
            { label: 'Yaş doğrulama', value: <StatusBadge label={ageStatus(user.age_verification?.status).label} tone={ageStatus(user.age_verification?.status).tone} /> },
            { label: 'KYC', value: <StatusBadge label={kyc.label} tone={kyc.tone} /> },
            { label: 'Dakika ücreti', value: `${fmtCoins(user.price_per_minute)} coin` },
            { label: 'Keşfedilebilir', value: user.discoverable ? 'Evet' : 'Hayır' },
            { label: 'Son görülme', value: user.last_seen_at ? fmtRelative(user.last_seen_at) : '—' },
            { label: 'Kayıt', value: fmtDateTime(user.created_at) },
          ]}
        />
      </SectionCard>

      {canReviewKyc ? (
        <SectionCard
          title="Kimlik doğrulama"
          subtitle="Belge veya kullanıcı bilgisi olmadan manuel doğrulama"
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: spacing.sm,
            }}
          >
            <StatusBadge label={kyc.label} tone={kyc.tone} />
            {user.kyc?.status === 'verified' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="shield-checkmark" size={16} color={colors.success} />
                <AppText variant="caption" color={colors.success}>
                  Kimlik doğrulandı
                </AppText>
              </View>
            ) : (
              <ActionPill
                label="Kimliği doğrula"
                icon="shield-checkmark-outline"
                onPress={onManualKyc}
              />
            )}
          </View>
          <AppText variant="small" color={colors.textSecondary}>
            Kullanıcının belge veya bilgi göndermesi gerekmez. Doğrulama profildeki kimlik tikini
            açar, kullanıcıya bildirim gönderir ve denetim kaydına yazılır.
          </AppText>
        </SectionCard>
      ) : null}

      {canRequestInfo ? (
        <SectionCard
          title="Bilgi talebi aç"
          subtitle="Eksik kimlik doğrulaması veya ödeme bilgisi için kullanıcıya bildirimle giden kısa form aç."
        >
          <InfoRequestQuickActions userId={user.user_id} username={user.username} onCreated={onNotice} />
        </SectionCard>
      ) : null}

      {canManage ? (
        <>
          <SectionTitle>Hesap işlemleri</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <ActionPill label="Banla" icon="ban" tone="danger" disabled={status === 'suspended'} onPress={() => onAction('ban')} />
            <ActionPill label="Banı kaldır" icon="checkmark-circle" disabled={status !== 'suspended'} onPress={() => onAction('unban')} />
            <ActionPill label="Devre dışı bırak" icon="pause-circle" tone="danger" disabled={status === 'restricted'} onPress={() => onAction('disable')} />
            <ActionPill label="Etkinleştir" icon="play-circle" disabled={status === 'active'} onPress={() => onAction('activate')} />
            {onDiscoverToggle ? (
              <ActionPill
                label={user.discoverable ? 'Keşfetten herkesten gizle' : 'Keşfette herkese göster'}
                icon={user.discoverable ? 'eye-off' : 'eye'}
                tone={user.discoverable ? 'danger' : 'neutral'}
                onPress={onDiscoverToggle}
              />
            ) : null}
            {onCoinAdjust ? <ActionPill label="Coin bakiyesi düzenle" icon="wallet" tone="neutral" onPress={onCoinAdjust} /> : null}
          </View>
        </>
      ) : null}

      <RestrictionsSummaryCard
        key={restrictionsReloadKey}
        userId={user.user_id}
        onEdit={onOpenRestrictions}
      />
    </View>
  );
}

function RestrictionsSummaryCard({
  userId,
  onEdit,
}: {
  userId: string;
  onEdit?: () => void;
}) {
  const load = useCallback(
    () => adminRpc<UserRestrictionsState>('admin_get_user_restrictions', { p_user_id: userId }),
    [userId]
  );
  const query = useAdminQuery(load);
  const summary = restrictionSummary(query.data);
  return (
    <SectionCard
      title="Mesaj ve gönderi kısıtları"
      subtitle="Günlük kota ve gönderi kısıtı Europe/Istanbul gününe göre sıfırlanır"
      right={onEdit ? <ActionPill label="Düzenle" icon="create" onPress={onEdit} /> : undefined}
    >
      {query.loading && !query.data ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Kısıtlamalar yükleniyor…
        </AppText>
      ) : query.error && !query.data ? (
        <ErrorBlock message={query.error} onRetry={query.reload} />
      ) : (
        <KeyValueList
          rows={[
            { label: 'Mesaj kotası', value: summary.message },
            { label: 'Gönderi kısıtı', value: summary.post },
            {
              label: 'Bugün kullanım',
              value: query.data
                ? `${fmtNumber(query.data.messages_today)} mesaj · ${fmtNumber(query.data.posts_today)} gönderi`
                : '—',
            },
            {
              label: 'Son kısıt güncellemesi',
              value: query.data?.restrictions_updated_at
                ? fmtDateTime(query.data.restrictions_updated_at)
                : 'Henüz kısıt uygulanmamış',
            },
          ]}
        />
      )}
      {!onEdit ? (
        <AppText variant="caption" color={colors.muted}>
          Kısıtlama düzenlemek için kullanıcı yönetimi yetkisi gerekir; kendi hesabınıza ve yönetici
          hesaplarına yalnızca yetkili roller kısıt uygulayabilir.
        </AppText>
      ) : null}
    </SectionCard>
  );
}

const FRAME_SOURCE_LABELS: Record<string, string> = {
  level: 'Seviye ödülü',
  purchase: 'Satın alındı',
  free: 'Ücretsiz',
  grant: 'Hediye',
  campaign: 'Kampanya',
};

function LevelTab({ userId }: { userId: string }) {
  const { has } = useAdmin();
  const [grantOpen, setGrantOpen] = useState(false);
  const [frameId, setFrameId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const levelQuery = useAdminQuery(
    useCallback(() => adminRpc<AdminUserLevelInfo>('admin_user_level', { p_user_id: userId }), [userId])
  );
  const framesQuery = useAdminQuery(
    useCallback(
      () => adminRpc<{ rows: AdminUserFrameRow[] }>('admin_list_user_avatar_frames', { p_user_id: userId }),
      [userId]
    )
  );
  const catalog = useAdminQuery(
    useCallback(
      () => (has('frames.view') ? adminRpc<{ frames: AdminFrameRow[] }>('admin_list_avatar_frames') : Promise.resolve(null)),
      [has]
    )
  );

  const canManage = has('frames.manage');
  const info = levelQuery.data;

  if (!has('frames.view')) return <InfoBanner>Seviye ve çerçeve bilgisi için yetki gerekir.</InfoBanner>;

  const reload = () => {
    levelQuery.reload();
    framesQuery.reload();
  };

  const grant = async () => {
    if (!frameId) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_grant_avatar_frame', {
        p_user_id: userId,
        p_frame_id: frameId,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setGrantOpen(false);
      setFrameId('');
      setReason('');
      setNotice('Çerçeve kullanıcının koleksiyonuna eklendi.');
      reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}

      {levelQuery.loading && !info ? <LoadingBlock /> : null}
      {levelQuery.error && !info ? <ErrorBlock message={levelQuery.error} onRetry={levelQuery.reload} /> : null}
      {info ? (
        <>
          <StatGrid>
            <StatTile label="Satın alınan coin" value={fmtCoins(info.total_purchased_coins)} tone="accent" />
            <StatTile label="Seviye" value={info.level ? info.level.name?.tr ?? info.level.code : 'Seviyesiz'} />
            <StatTile
              label="Sonraki seviye"
              value={info.next_level ? info.next_level.name?.tr ?? info.next_level.code : 'En yüksek'}
              hint={info.coins_to_next !== null ? `${fmtCoins(info.coins_to_next)} coin kaldı` : undefined}
            />
            <StatTile label="Kazanılan çerçeve" value={fmtNumber(info.frames.earned_count)} hint={`${fmtNumber(info.frames.level_count)} seviye ödülü`} />
          </StatGrid>

          <SectionCard title="Seviye kuralı" subtitle="Yalnızca gerçek coin satın alımları sayılır; iadeler düşülür.">
            <KeyValueList
              rows={[
                { label: 'Mevcut seviye', value: info.level ? `${info.level.name?.tr ?? info.level.code} (${fmtCoins(info.level.min_total_coins)} coin)` : '—' },
                { label: 'Sonraki seviye', value: info.next_level ? `${info.next_level.name?.tr ?? info.next_level.code} (${fmtCoins(info.next_level.min_total_coins)} coin)` : '—' },
                { label: 'Satın alınan çerçeve', value: fmtNumber(info.frames.purchase_count) },
                { label: 'Hediye çerçeve', value: fmtNumber(info.frames.grant_count) },
              ]}
            />
          </SectionCard>
        </>
      ) : null}

      <SectionTitle
        right={
          canManage ? (
            <ActionPill
              label="Çerçeve ver"
              icon="gift"
              onPress={() => {
                setError(null);
                setReason('');
                setFrameId('');
                setGrantOpen(true);
              }}
            />
          ) : null
        }
      >
        Çerçeve koleksiyonu
      </SectionTitle>

      {framesQuery.loading && !framesQuery.data ? <LoadingBlock /> : null}
      {framesQuery.error && !framesQuery.data ? <ErrorBlock message={framesQuery.error} onRetry={framesQuery.reload} /> : null}
      {framesQuery.data?.rows.map((row) => (
        <SectionCard
          key={row.frame_id}
          title={row.name?.tr ?? row.code}
          subtitle={`${row.code} · ${FRAME_SOURCE_LABELS[row.source] ?? row.source}`}
          right={<StatusBadge label={row.rarity} tone="neutral" />}
        >
          <AppText variant="small" color={colors.textSecondary}>
            {fmtDateTime(row.granted_at)}
            {row.price_paid_coins !== null ? ` · ${fmtCoins(row.price_paid_coins)} coin ödendi` : ''}
          </AppText>
        </SectionCard>
      ))}
      {framesQuery.data && framesQuery.data.rows.length === 0 ? <EmptyBlock title="Henüz çerçeve yok" /> : null}

      <ReasonSheet
        visible={grantOpen}
        title="Çerçeve hediye et"
        description="Seçilen çerçeve kullanıcının koleksiyonuna hediye olarak eklenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Çerçeveyi ver"
        busy={busy}
        error={error}
        confirmDisabled={!frameId || reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setGrantOpen(false);
            setReason('');
            setFrameId('');
          }
        }}
        onConfirm={grant}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Çerçeve seç
        </AppText>
        <ChipBar
          options={(catalog.data?.frames ?? []).map((frame) => ({
            value: frame.id,
            label: frame.name?.tr ?? frame.code,
          }))}
          value={frameId}
          onChange={setFrameId}
          scroll={false}
        />
        {catalog.loading && !catalog.data ? <LoadingBlock label="Çerçeveler yükleniyor…" /> : null}
      </ReasonSheet>
    </View>
  );
}

function FinanceTab({
  user,
  canAdjust,
  onCoinAdjust,
  onNotice,
  onPayoutChanged,
}: {
  user: UserDetailData;
  canAdjust: boolean;
  onCoinAdjust: () => void;
  onNotice: (message: string) => void;
  onPayoutChanged: () => void;
}) {
  const [withdrawOffset, setWithdrawOffset] = useState(0);
  const { has } = useAdmin();
  const canFinance = has('finance.view');
  const canWithdrawals = has('withdrawals.view');
  // Yönetici ödeme bilgisi ekleme/düzenleme (admin_upsert_payout_method).
  const canManagePayout = has('withdrawals.manage');
  const [payoutForm, setPayoutForm] = useState<{ existing: PayoutMethodDraft | null } | null>(null);
  const coin = user.coin_wallet;
  const earn = user.earnings_wallet;
  return (
    <View style={{ gap: spacing.md }}>
      <SectionTitle right={canAdjust ? <ActionPill label="Düzenle" icon="create" onPress={onCoinAdjust} /> : null}>
        Coin cüzdanı
      </SectionTitle>
      <StatGrid>
        <StatTile label="Toplam bakiye" value={fmtCoins(coin.total_coins)} tone="accent" />
        <StatTile label="Satın alınan" value={fmtCoins(coin.purchased_coins)} />
        <StatTile label="Bonus" value={fmtCoins(coin.bonus_coins)} />
        <StatTile label="Harcanan" value={fmtCoins(coin.spent_coins)} />
      </StatGrid>

      <SectionTitle>Kazanç cüzdanı</SectionTitle>
      <StatGrid>
        <StatTile label="Anlık kazanç (bekleyen)" value={fmtMoney(earn.pending_minor)} hint="Onay bekliyor" />
        <StatTile label="Toplam kazanç (kullanılabilir)" value={fmtMoney(earn.available_minor)} tone="success" />
        <StatTile label="İşlemde" value={fmtMoney(earn.in_transaction_minor)} />
        <StatTile label="Çekilen" value={fmtMoney(earn.withdrawn_minor)} />
      </StatGrid>

      <SectionCard
        title="Banka bilgileri"
        subtitle={
          canManagePayout
            ? 'Kullanıcının hesapları; yönetici olarak ekleyebilir veya düzeltebilirsiniz.'
            : 'Kullanıcının kendi eklediği hesaplardır.'
        }
        right={
          canManagePayout && !payoutForm ? (
            <ActionPill
              label="Ödeme bilgisi ekle"
              icon="add-circle-outline"
              tone="neutral"
              onPress={() => setPayoutForm({ existing: null })}
            />
          ) : null
        }
      >
        {!canFinance ? (
          <InfoBanner tone="warning">
            Kayıtlı banka hesaplarını görüntüleme yetkiniz yok (finance.view gerekir). Bilgi talebi
            açıp maskeyli beyanları izlemek için Bilgi Talepleri sekasını kullanabilirsiniz.
          </InfoBanner>
        ) : user.payout_methods.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary}>
            Bu kullanıcının kaydettiği banka hesabı yok. Banka bilgilerini kullanıcıdan talep etmek
            için aşağıdaki kısayolu kullanın
            {canManagePayout ? ' ya da yönetici olarak ödeme bilgisi ekleyin.' : '.'}
          </AppText>
        ) : (
          user.payout_methods.map((method) => (
            <View
              key={method.id}
              style={{
                gap: 2,
                paddingVertical: spacing.sm,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons
                  name={
                    method.method === 'crypto'
                      ? 'cash-outline'
                      : method.method === 'custom'
                        ? 'document-text-outline'
                        : 'business-outline'
                  }
                  size={18}
                  color={colors.muted}
                />
                <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }}>
                  {method.method === 'crypto'
                    ? `${(method.asset ?? 'usdt').toUpperCase()} · ${cryptoNetworkLabel(method.network)}`
                    : method.bank_name ||
                      (method.method === 'custom' ? 'Serbest ödeme bilgisi' : '—')}
                </AppText>
                {method.is_default ? <Badge label="Varsayılan" tone="success" /> : null}
                {!method.active ? <Badge label="Pasif" tone="neutral" /> : null}
                {canManagePayout && !payoutForm ? (
                  <ActionPill
                    label="Düzenle"
                    icon="create-outline"
                    tone="neutral"
                    onPress={() =>
                      setPayoutForm({
                        existing: {
                          id: method.id,
                          method: method.method,
                          account_holder: method.account_holder ?? '',
                          bank_name: method.bank_name,
                          iban: method.iban,
                          account_number: method.account_number,
                          bank_country: method.bank_country ?? '',
                          bank_address: method.bank_address,
                          payout_details: method.payout_details ?? null,
                          note: null,
                          is_default: method.is_default,
                          asset: method.asset ?? null,
                          network: method.network ?? null,
                          address: method.address ?? null,
                        },
                      })
                    }
                  />
                ) : null}
              </View>
              {method.method === 'custom' ? (
                <AppText selectable variant="caption">
                  Ödeme bilgileri: {method.payout_details ?? '—'}
                </AppText>
              ) : (
                <AppText variant="caption" style={{ fontFamily: 'monospace' }}>
                  {method.method === 'crypto'
                    ? `Kripto adresi: ${method.address ?? '—'}`
                    : `${method.method === 'iban' ? 'IBAN' : 'Hesap no'}: ${method.iban ?? method.account_number ?? '—'}`}
                </AppText>
              )}
              <AppText variant="small" color={colors.textSecondary}>
                Hesap sahibi: {method.account_holder ?? '—'} ·{' '}
                {method.method === 'crypto'
                  ? `Adres sonu ${method.crypto_last4 ?? '—'}`
                  : method.method === 'custom'
                    ? `Serbest ödeme · ${method.bank_country ?? '—'}`
                    : method.bank_country ?? '—'}
              </AppText>
              {method.bank_address ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Adres: {method.bank_address}
                </AppText>
              ) : null}
              {method.created_at ? (
                <AppText variant="small" color={colors.muted}>
                  Eklendi: {fmtDateTime(method.created_at)}
                </AppText>
              ) : null}
            </View>
          ))
        )}
        <View style={{ paddingTop: spacing.sm, gap: spacing.xs }}>
          {has('users.info_requests.manage') ? (
            <>
              <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                Bilgiler eksikse kullanıcıdan talep et
              </AppText>
              <InfoRequestQuickActions
                userId={user.user_id}
                username={user.username}
                kinds={['whatsapp', 'crypto', 'bank', 'identity']}
                onCreated={onNotice}
              />
            </>
          ) : null}
        </View>
      </SectionCard>

      {canManagePayout && payoutForm ? (
        <PayoutMethodForm
          key={payoutForm.existing?.id ?? 'new'}
          userId={user.user_id}
          existing={payoutForm.existing}
          defaultCountry={user.country_code}
          onSaved={(result) => {
            setPayoutForm(null);
            onNotice(result.created ? 'Ödeme bilgisi eklendi.' : 'Ödeme bilgisi güncellendi.');
            onPayoutChanged();
          }}
          onCancel={() => setPayoutForm(null)}
        />
      ) : null}

      <SectionTitle>Çekim geçmişi</SectionTitle>
      {canWithdrawals ? (
        <WithdrawalsList userId={user.user_id} offset={withdrawOffset} onOffset={setWithdrawOffset} />
      ) : (
        <InfoBanner>Çekim geçmişi için çekim görüntüleme yetkisi gerekir.</InfoBanner>
      )}

      <SectionTitle>Satın almalar</SectionTitle>
      {canFinance ? <PaymentsList userId={user.user_id} /> : <InfoBanner>Ödeme geçmişi için finans yetkisi gerekir.</InfoBanner>}
    </View>
  );
}

function WithdrawalsList({ userId, offset, onOffset }: { userId: string; offset: number; onOffset: (value: number) => void }) {
  const load = useCallback(
    () =>
      adminRpc<Paged<WithdrawalRow>>('admin_list_withdrawals', {
        p_user_id: userId,
        p_limit: 10,
        p_offset: offset,
      }),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Çekim kaydı yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const meta = withdrawalStatus(row.status);
        return (
          <SectionCard key={row.id} title={fmtMoney(row.amount_minor, row.currency)} subtitle={fmtDateTime(row.requested_at)} right={<StatusBadge label={meta.label} tone={meta.tone} />}>
            <AppText variant="small" color={colors.textSecondary}>
              {shortId(row.id)}
            </AppText>
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={onOffset} />
    </View>
  );
}

function PaymentsList({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () =>
      adminRpc<Paged<PaymentRow>>('admin_list_payments', {
        p_user_id: userId,
        p_limit: 10,
        p_offset: offset,
      }),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Satın alma kaydı yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const meta = paymentStatus(row.status);
        return (
          <SectionCard
            key={row.id}
            title={`${fmtMoney(row.amount_minor, row.currency)} · ${row.total_coins} coin`}
            subtitle={fmtDateTime(row.created_at)}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              {row.provider} · {row.package_code ?? '—'} · {shortId(row.id)}
            </AppText>
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
    </View>
  );
}

function TransactionsTab({ userId }: { userId: string }) {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () => adminRpc<Paged<LedgerRow>>('admin_list_coin_ledger', { p_user_id: userId, p_limit: 25, p_offset: offset }),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (!has('finance.view')) return <InfoBanner>Coin işlemleri için finans yetkisi gerekir.</InfoBanner>;
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Coin işlemi yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const meta = coinEntry(row.entry_type);
        const positive = row.delta > 0;
        return (
          <SectionCard
            key={row.id}
            title={meta.label}
            subtitle={fmtDateTime(row.created_at)}
            right={
              <AppText variant="title" color={positive ? colors.success : colors.danger}>
                {positive ? '+' : ''}
                {fmtCoins(row.delta)}
              </AppText>
            }
          >
            <KeyValueList
              rows={[
                { label: 'Tür', value: row.coin_kind === 'bonus' ? 'Bonus' : 'Satın alınan' },
                { label: 'Bakiye', value: `${fmtNumber(row.balance_before)} → ${fmtNumber(row.balance_after)}` },
                { label: 'Durum', value: row.status },
              ]}
            />
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
    </View>
  );
}

function CallsTab({ userId }: { userId: string }) {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () => adminRpc<Paged<CallRow>>('admin_list_calls', { p_user_id: userId, p_limit: 25, p_offset: offset }),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (!has('calls.view')) return <InfoBanner>Görüşme kayıtları için yetki gerekir.</InfoBanner>;
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Görüşme kaydı yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const meta = callStatus(row.status);
        return (
          <SectionCard
            key={row.id}
            title={`@${row.caller_username} → @${row.callee_username}`}
            subtitle={fmtDateTime(row.created_at)}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
          >
            <KeyValueList
              rows={[
                { label: 'Süre', value: fmtDuration(row.duration_seconds) },
                { label: 'Dakika ücreti', value: `${fmtCoins(row.price_per_minute)} coin` },
                { label: 'Tahsil edilen', value: `${fmtCoins(row.charged_coins ?? 0)} coin` },
                { label: 'Komisyon', value: `${fmtCoins(row.commission_coins ?? 0)} coin` },
                { label: 'Faturalama', value: row.billing_status },
              ]}
            />
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
    </View>
  );
}

function PostsTab({ userId }: { userId: string }) {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () =>
      adminRpc<Paged<{ id: string; caption: string | null; status: string; created_at: string; report_count: number; like_count: number; comment_count: number; media_count: number }>>(
        'admin_list_user_posts',
        { p_user_id: userId, p_limit: 20, p_offset: offset }
      ),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (!has('feed.view')) return <InfoBanner>Gönderiler için keşfet yetkisi gerekir.</InfoBanner>;
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Gönderi yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const meta = postStatusMeta(row.status);
        return (
          <SectionCard
            key={row.id}
            title={row.caption?.trim() || '(Başlıksız gönderi)'}
            subtitle={fmtDateTime(row.created_at)}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
          >
            <AppText variant="small" color={colors.textSecondary}>
              {row.media_count} medya · {row.like_count} beğeni · {row.comment_count} yorum · {row.report_count} şikâyet
            </AppText>
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
    </View>
  );
}

function postStatusMeta(status: string) {
  if (status === 'visible') return { label: 'Yayında', tone: 'success' as const };
  if (status === 'under_review') return { label: 'İncelemede', tone: 'warning' as const };
  if (status === 'removed') return { label: 'Kaldırıldı', tone: 'danger' as const };
  return { label: 'Silindi', tone: 'neutral' as const };
}

function FriendsTab({ userId, canManage }: { userId: string; canManage: boolean }) {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<FriendshipRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () => adminRpc<Paged<FriendshipRow>>('admin_list_user_friendships', { p_user_id: userId, p_limit: 25, p_offset: offset }),
    [userId, offset]
  );
  const query = useAdminQuery(load);

  const remove = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_remove_friendship', { p_friendship_id: target.id, p_reason: reason.trim() });
      setBusy(false);
      setTarget(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('friends.view')) return <InfoBanner>Arkadaşlık kayıtları için yetki gerekir.</InfoBanner>;
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Arkadaşlık kaydı yok" />;

  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => {
        const other = row.requester_id === userId ? row.addressee_username : row.requester_username;
        const outgoing = row.requester_id === userId;
        const meta = friendshipStatus(row.status);
        return (
          <SectionCard
            key={row.id}
            title={`@${other}`}
            subtitle={`${outgoing ? 'Giden istek' : 'Gelen istek'} · ${fmtDateTime(row.created_at)}`}
            right={<StatusBadge label={meta.label} tone={meta.tone} />}
          >
            {canManage && (row.status === 'pending' || row.status === 'accepted') ? (
              <ActionPill label="Arkadaşlığı kaldır" icon="person-remove" tone="danger" onPress={() => { setError(null); setReason(''); setTarget(row); }} />
            ) : null}
          </SectionCard>
        );
      })}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
      <ReasonSheet
        visible={target !== null}
        title="Arkadaşlığı kaldır"
        description="Bu arkadaşlık kaydı sonlandırılır ve iki tarafın listesinden kalkar."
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
    </View>
  );
}

function SecurityTab({
  user,
  canManage,
  canDelete,
  onAuth,
  onDelete,
  onTerminate,
}: {
  user: UserDetailData;
  canManage: boolean;
  canDelete: boolean;
  onAuth: (kind: AuthSheetKind) => void;
  onDelete: () => void;
  onTerminate: () => void;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      <SectionCard title="Güvenlik durumu">
        <KeyValueList
          rows={[
            { label: 'E-posta', value: user.email ?? 'Gizli (yetki yok)' },
            { label: 'E-posta doğrulandı', value: user.email_confirmed_at ? fmtDateTime(user.email_confirmed_at) : 'Hayır' },
            { label: 'Hesap durumu', value: <StatusBadge label={accountStatus(user.status).label} tone={accountStatus(user.status).tone} /> },
            { label: 'KYC', value: <StatusBadge label={kycStatus(user.kyc?.status).label} tone={kycStatus(user.kyc?.status).tone} /> },
            { label: 'KYC kararı', value: user.kyc?.decision_reason ?? '—' },
            { label: 'Yaş doğrulama', value: <StatusBadge label={ageStatus(user.age_verification?.status).label} tone={ageStatus(user.age_verification?.status).tone} /> },
            { label: 'Son görülmeyi göster', value: user.show_last_seen ? 'Evet' : 'Hayır' },
            { label: 'Engellediği hesap', value: fmtNumber(user.counts.blocks_made) },
          ]}
        />
      </SectionCard>

      {user.admin_member ? (
        <SectionCard title="Yönetici üyeliği">
          <KeyValueList
            rows={[
              { label: 'Rol', value: adminRole(user.admin_member.role).label },
              { label: 'Durum', value: user.admin_member.active ? 'Aktif' : 'Pasif' },
              { label: 'Atanma', value: fmtDateTime(user.admin_member.created_at) },
            ]}
          />
        </SectionCard>
      ) : null}

      {canManage ? (
        <>
          <SectionTitle>Kimlik ve oturum işlemleri</SectionTitle>
          <View style={{ gap: spacing.sm }}>
            <ActionPill label="E-posta değiştir" icon="mail" onPress={() => onAuth('email')} />
            <ActionPill label="Şifre değiştir" icon="key" onPress={() => onAuth('password')} />
            <ActionPill
              label="Şifre sıfırlama bağlantısı gönder"
              icon="mail-outline"
              onPress={() => onAuth('recovery')}
            />
            <ActionPill label="Oturumları sonlandır" icon="log-out" tone="neutral" onPress={onTerminate} />
            {canDelete ? (
              <ActionPill label="Hesabı sil" icon="trash" tone="danger" onPress={onDelete} />
            ) : null}
          </View>
          <InfoBanner tone="warning">
            E-posta değiştirme, doğrudan şifre belirleme ve şifre sıfırlama bağlantısı Supabase Auth
            üzerinde çalışır; her işlem gerekçesiyle denetim kaydına yazılır. Hesap silme yalnızca
            süper yönetici tarafından yapılabilir; geri alınamaz, kurtarma arşivi tutulur ve bekleyen
            çekim talebi olan hesaplar silinemez.
          </InfoBanner>
        </>
      ) : null}
    </View>
  );
}

function AuditTab({ userId }: { userId: string }) {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const load = useCallback(
    () =>
      adminRpc<Paged<{ id: number; action: string; actor_username: string | null; actor_role: string | null; reason: string | null; created_at: string }>>(
        'admin_list_audit',
        { p_entity_id: userId, p_limit: 25, p_offset: offset }
      ),
    [userId, offset]
  );
  const query = useAdminQuery(load);
  if (!has('audit.view')) return <InfoBanner>Denetim kaydı için yetki gerekir.</InfoBanner>;
  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error && !query.data) return <ErrorBlock message={query.error} onRetry={query.reload} />;
  const data = query.data;
  if (!data || data.rows.length === 0) return <EmptyBlock title="Yönetici işlemi yok" />;
  return (
    <View style={{ gap: spacing.sm }}>
      {data.rows.map((row) => (
        <SectionCard
          key={row.id}
          title={row.action}
          subtitle={`${row.actor_username ? `@${row.actor_username}` : 'Sistem'} · ${fmtDateTime(row.created_at)}`}
          right={row.actor_role ? <Badge label={adminRole(row.actor_role).label} tone={adminRole(row.actor_role).tone} /> : undefined}
        >
          {row.reason ? (
            <AppText variant="small" color={colors.textSecondary}>
              Gerekçe: {row.reason}
            </AppText>
          ) : null}
        </SectionCard>
      ))}
      <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
    </View>
  );
}
