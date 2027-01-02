import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  AppState,
  BackHandler,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { AdminLiveWatch } from '@/features/admin/AdminLiveWatch';
import { AdminProvider, useAdmin } from '@/features/admin/AdminContext';
import {
  adminAuthAction,
  adminErrorMessage,
  adminRpc,
  type AdminAuthAction,
  type AdminMe,
  type CallRow,
  type Paged,
  type UserDetailData,
} from '@/features/admin/api';
import {
  AGENCY_ROLE,
  AGENCY_STATUS,
  VERIFICATION,
  statusMeta,
} from '@/features/admin/agency/labels';
import type { AgencyDetail } from '@/features/admin/agency/types';
import type { AgencyRow, PersonView } from '@/features/admin/command/types';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  INFO_CRYPTO_ASSET_OPTIONS,
  INFO_CRYPTO_NETWORK_OPTIONS,
  createInfoRequest,
  fetchInfoRequestCatalog,
  infoCryptoAssetLabel,
  infoCryptoNetworkLabel,
  infoFieldLabel,
  infoGroupLabel,
  type InfoCryptoAsset,
  type InfoCryptoNetwork,
  type InfoFieldDef,
} from '@/features/admin/infoRequests';
import { accountStatus, adminRole, kycStatus } from '@/features/admin/labels';
import { CoinSendSheet } from '@/features/admin/quick/CoinSendCard';
import type { CoinSendTarget } from '@/features/admin/quick/coinSend';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
  SegmentedControl,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import { UserRestrictionsSheet } from '@/features/admin/UserRestrictionsSheet';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import { isStrongPassword } from '@/features/auth/validation';

type IconName = ComponentProps<typeof Ionicons>['name'];

const ICON_TONES = {
  accent: { bg: colors.accentSoft, fg: colors.accent },
  neutral: { bg: colors.surfaceStrong, fg: colors.text },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
} as const;
type IconTone = keyof typeof ICON_TONES;

const POLL_MS = 5000;
const MONITOR_ROLES = ['super_admin', 'admin', 'moderator'];
const MAX_INFO_MESSAGE = 600;

const BAN_PRESETS = [
  { hours: 1, label: '1 saat' },
  { hours: 6, label: '6 saat' },
  { hours: 24, label: '24 saat' },
  { hours: 168, label: '7 gün' },
  { hours: 720, label: '30 gün' },
] as const;

const KYC_OPTIONS = [
  { value: 'verified', label: 'Doğrula' },
  { value: 'rejected', label: 'Reddet' },
  { value: 'resubmission_required', label: 'Yeniden gönderim' },
];

const AUTH_OPTIONS = [
  { value: 'email', label: 'E-posta değiştir' },
  { value: 'password', label: 'Şifre değiştir' },
  { value: 'recovery', label: 'Sıfırlama gönder' },
];

const INFO_KIND_OPTIONS = [
  { value: 'bank', label: 'Banka hesabı' },
  { value: 'identity', label: 'Kimlik bilgileri' },
  { value: 'crypto', label: 'Kripto adresi' },
  { value: 'whatsapp', label: 'WhatsApp numarası' },
];

const INFO_CRYPTO_ASSET_OPTIONS_FLAT = INFO_CRYPTO_ASSET_OPTIONS.map((option) => ({
  value: option.key,
  label: option.label,
}));

const INFO_CRYPTO_NETWORK_OPTIONS_FLAT = INFO_CRYPTO_NETWORK_OPTIONS.map((option) => ({
  value: option.key,
  label: `${option.label} (${option.standard})`,
}));

const DUE_OPTIONS = [
  { value: '7', label: '7 gün' },
  { value: '14', label: '14 gün' },
  { value: '30', label: '30 gün' },
  { value: '', label: 'Süre yok' },
];

type InfoKind = 'bank' | 'identity' | 'crypto' | 'whatsapp';

/** Hızlı talep ön ayarları — InfoRequestQuickActions ile aynı standart alanlar. */
const QUICK_INFO_FIELDS: Record<InfoKind, string[]> = {
  bank: ['account_holder', 'bank_name', 'iban', 'bank_country', 'swift_bic'],
  identity: ['full_name', 'national_id'],
  crypto: ['crypto_address'],
  whatsapp: ['whatsapp_number'],
};
type AgencyVerifyTarget = 'verified' | 'rejected' | 'pending' | 'unverified';

interface AgencyVerifyActionMeta {
  pill: string;
  icon: IconName;
  tone: 'accent' | 'danger' | 'neutral';
  confirmLabel: string;
  notice: string;
  description: string;
}

const AGENCY_VERIFY_META: Record<AgencyVerifyTarget, AgencyVerifyActionMeta> = {
  verified: {
    pill: 'Doğrula',
    icon: 'shield-checkmark-outline',
    tone: 'accent',
    confirmLabel: 'Ajansı doğrula',
    notice: 'Ajans doğrulandı.',
    description:
      'Ajans doğrulanmış olarak işaretlenir; ajans sahibine bildirim gider ve işlem denetim kaydına yazılır.',
  },
  rejected: {
    pill: 'Reddet',
    icon: 'close-circle-outline',
    tone: 'danger',
    confirmLabel: 'Doğrulamayı reddet',
    notice: 'Ajans doğrulaması reddedildi.',
    description:
      'Ajans doğrulaması reddedilir; ret gerekçesi ajans sahibine iletilir ve denetim kaydına yazılır.',
  },
  pending: {
    pill: 'İncelemeye al',
    icon: 'time-outline',
    tone: 'neutral',
    confirmLabel: 'İncelemeye al',
    notice: 'Ajans doğrulaması incelemeye alındı.',
    description:
      'Ajans doğrulaması beklemede/incelemede durumuna alınır; ajans sahibine bilgi verilir.',
  },
  unverified: {
    pill: 'Doğrulamayı kaldır',
    icon: 'remove-circle-outline',
    tone: 'neutral',
    confirmLabel: 'Doğrulamayı kaldır',
    notice: 'Ajans doğrulaması kaldırıldı.',
    description:
      'Ajansın doğrulama işareti kaldırılır; ajans sahibine bildirim gider ve işlem denetim kaydına yazılır.',
  },
};

const AGENCY_VERIFY_ORDER: AgencyVerifyTarget[] = ['verified', 'pending', 'rejected', 'unverified'];

type PanelView =
  | 'main'
  | 'ban'
  | 'status'
  | 'sessions'
  | 'discover'
  | 'kyc'
  | 'agency'
  | 'agencyAction'
  | 'auth'
  | 'delete'
  | 'restrictions'
  | 'coin'
  | 'info'
  | 'recording';

/** `admin_list_user_call_recordings` yanıtının bu panelde kullanılan kısmı. */
interface UserRecordingStateResponse {
  user: { recording_enabled: boolean; recording_updated_at: string | null } | null;
}

interface LinkedAgenciesResult {
  rows: AgencyRow[];
  details: Record<string, AgencyDetail>;
}

export interface AdminProfileTarget {
  id: string;
  username: string | null;
  name?: string | null;
  avatarUrl?: string | null;
}

interface AdminProfilePanelProps {
  me: AdminMe;
  target: AdminProfileTarget;
  visible: boolean;
  onClose: () => void;
  onChanged?: () => void;
  onDeleted?: (userId: string) => void;
  /** Panelden yönetici ekranına veya hesaba geçilirken kullanıcı penceresini kapatmak için. */
  onLeaveHost?: () => void;
}

const PROFILE_ME_TTL_MS = 5 * 60_000;
const profileMeCache = new Map<string, { at: number; me: AdminMe | null }>();
const profileMeInflight = new Map<string, Promise<AdminMe | null>>();

function loadProfileAdminMe(userId: string): Promise<AdminMe | null> {
  const cached = profileMeCache.get(userId);
  if (cached && Date.now() - cached.at < PROFILE_ME_TTL_MS) return Promise.resolve(cached.me);
  const existing = profileMeInflight.get(userId);
  if (existing) return existing;
  const request = adminRpc<AdminMe>('admin_me')
    .then((me) => {
      const valid = me && me.user_id === userId && me.active !== false ? me : null;
      profileMeCache.set(userId, { at: Date.now(), me: valid });
      return valid;
    })
    .catch(() => {
      profileMeCache.set(userId, { at: Date.now(), me: null });
      return null;
    })
    .finally(() => {
      profileMeInflight.delete(userId);
    });
  profileMeInflight.set(userId, request);
  return request;
}

/**
 * Kullanıcı penceresi ve herkese açık profil gibi yönetici paneli dışındaki
 * ekranlarda "yönetici işlemleri" kısayolunu göstermek için oturumdaki
 * yönetici kimliğini yükler. Sonuç kısa süre önbelleğe alınır; normal
 * kullanıcılar için null döner ve hata fırlatmaz.
 */
export function useAdminProfileMe(userId: string | null | undefined): AdminMe | null {
  const id = userId ?? null;
  const cached = id ? profileMeCache.get(id)?.me ?? null : null;
  const [state, setState] = useState<{ userId: string | null; me: AdminMe | null }>({
    userId: id,
    me: cached,
  });
  const currentMe = state.userId === id ? state.me : cached;

  useEffect(() => {
    if (!id) return;
    let active = true;
    void loadProfileAdminMe(id).then((me) => {
      if (active) setState({ userId: id, me });
    });
    return () => {
      active = false;
    };
  }, [id]);

  return useMemo(
    () => (id && currentMe && currentMe.user_id === id && currentMe.active !== false ? currentMe : null),
    [id, currentMe]
  );
}

/**
 * Kullanıcı penceresinde sol üstte ve herkese açık profilde başlıkta duran
 * yönetici işlemleri kısayolu.
 */
export function AdminProfileTriggerButton({
  variant = 'overlay',
  onPress,
  style,
}: {
  variant?: 'overlay' | 'header';
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const isHeader = variant === 'header';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Yönetici işlemleri"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        isHeader ? styles.triggerHeader : styles.triggerOverlay,
        style,
        pressed ? { opacity: 0.72 } : null,
      ]}
    >
      <Ionicons
        name="shield-half-outline"
        size={isHeader ? 18 : 20}
        color={isHeader ? colors.accent : '#FFFFFF'}
      />
    </Pressable>
  );
}

/**
 * Yönetici panel minesine gitmeden, kullanıcı penceresinden veya herkese açık
 * profilden tüm yönetici hesap işlemlerini tek panelde toplar: ban, silme,
 * canlı görüntülü görüşme izleme, coin işlemleri, KYC ve ajans doğrulaması,
 * kısıtlamalar, bilgi talebi, oturum sonlandırma, keşfet görünürlüğü ve
 * hesabına girme. Her işlem mevcut yönetici RPC'lerini ve yetki kapılarını
 * kullanır; işlem sonuçları denetim kaydına yazılır.
 */
export function AdminProfilePanel({ visible, ...props }: AdminProfilePanelProps) {
  // Kapanınca iç bileşen sökülür; bir sonraki açılışta tüm form durumu sıfırlanır.
  if (!visible) return null;
  return (
    <AdminProvider me={props.me}>
      <AdminProfilePanelInner {...props} />
    </AdminProvider>
  );
}

function AdminProfilePanelInner({
  me,
  target,
  onClose,
  onChanged,
  onDeleted,
  onLeaveHost,
}: Omit<AdminProfilePanelProps, 'visible'>) {
  const router = useRouter();
  const { has, isSuper } = useAdmin();
  const { busy: impersonating, confirmAndEnter: confirmImpersonation } = useImpersonationStart();

  const isSelf = me.user_id === target.id;
  const canView = has('users.view');
  const canManage = has('users.manage');
  const canAdjust = has('finance.adjust');
  const canKyc = has('kyc.review');
  const canAgencyView = has('agencies.view');
  const canAgencyManage = has('agencies.manage');
  const canImpersonate = has('users.impersonate');
  const canInfo = has('users.info_requests.manage');
  const canWatch = has('calls.view') && MONITOR_ROLES.includes(me.role);
  const canWalletCoins = has('users.view') && has('finance.view');
  // Görüşme kaydı hedefi açma/kapama: admin panelindeki Görüşme Kayıtları
  // ekranıyla aynı RPC ve yetki; moderatör kullanıcı profiline girince yapar.
  const canRecording = has('calls.recordings.manage') && !isSelf;

  const [view, setView] = useState<PanelView>('main');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [banMode, setBanMode] = useState<'timed' | 'permanent'>('timed');
  const [banHours, setBanHours] = useState(24);
  const [statusNext, setStatusNext] = useState<'active' | 'restricted'>('active');
  const [discoverNext, setDiscoverNext] = useState(true);
  const [kycNext, setKycNext] = useState<'verified' | 'rejected' | 'resubmission_required'>('verified');
  const [authAction, setAuthAction] = useState<AdminAuthAction>('email');
  const [emailDraft, setEmailDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordConfirmDraft, setPasswordConfirmDraft] = useState('');
  const [selectedCall, setSelectedCall] = useState<CallRow | null>(null);
  const [infoKind, setInfoKind] = useState<InfoKind>('bank');
  const [infoDropped, setInfoDropped] = useState<string[]>([]);
  const [infoExtra, setInfoExtra] = useState<string[]>([]);
  const [infoMessage, setInfoMessage] = useState('');
  const [infoDueDays, setInfoDueDays] = useState('7');
  const [infoRequireDocs, setInfoRequireDocs] = useState(false);
  const [infoCryptoAsset, setInfoCryptoAsset] = useState<InfoCryptoAsset>('usdt');
  const [infoCryptoNetwork, setInfoCryptoNetwork] = useState<InfoCryptoNetwork>('tron');
  const [agencyAction, setAgencyAction] = useState<{
    agencyId: string;
    agencyName: string;
    target: AgencyVerifyTarget;
  } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadDetail = useCallback(
    () => adminRpc<UserDetailData>('admin_get_user', { p_user_id: target.id }),
    [target.id]
  );
  const detailQuery = useAdminQuery(loadDetail, canView);
  const detail = detailQuery.data;
  const reloadDetail = detailQuery.reload;

  const loadCalls = useCallback(
    () =>
      adminRpc<Paged<CallRow>>('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: target.id,
        p_limit: 5,
        p_offset: 0,
      }),
    [target.id]
  );
  const callsQuery = useAdminQuery(loadCalls, canWatch && !isSelf);
  const reloadCalls = callsQuery.reload;

  const loadRecordingState = useCallback(
    () =>
      adminRpc<UserRecordingStateResponse>('admin_list_user_call_recordings', {
        p_user_id: target.id,
        p_limit: 1,
        p_offset: 0,
      }),
    [target.id]
  );
  const recordingQuery = useAdminQuery(loadRecordingState, canRecording);
  const reloadRecording = recordingQuery.reload;
  const recordingEnabled = Boolean(recordingQuery.data?.user?.recording_enabled);

  // Panel açıkken ve canlı izleme kapalıyken aktif görüşmeler 5 saniyede bir
  // tazelenir; uygulama arka plana geçince istek atılmaz.
  useEffect(() => {
    if (!canWatch || isSelf) return undefined;
    const tick = () => {
      if (AppState.currentState !== 'active') return;
      if (selectedCall) return;
      reloadCalls();
    };
    const timer = setInterval(tick, POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (selectedCall) return;
      reloadCalls();
    });
    const secondTimer = setInterval(() => {
      if (AppState.currentState === 'active') setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
      clearInterval(secondTimer);
      subscription.remove();
    };
  }, [canWatch, isSelf, selectedCall, reloadCalls]);

  const loadAgencies = useCallback(async (): Promise<LinkedAgenciesResult> => {
    const person = await adminRpc<PersonView>('admin_person_view', { p_user_id: target.id });
    const rows = person.agency ?? [];
    const details: Record<string, AgencyDetail> = {};
    await Promise.all(
      rows.map(async (row) => {
        if (!row.agency_id) return;
        try {
          details[row.agency_id] = await adminRpc<AgencyDetail>('admin_agency_detail', {
            p_agency_id: row.agency_id,
          });
        } catch {
          // Tek ajansın ayrıntısı yüklenemezse bağlı ajans listesi yine gösterilir.
        }
      })
    );
    return { rows, details };
  }, [target.id]);
  const agenciesQuery = useAdminQuery(
    loadAgencies,
    canView && canAgencyView && view === 'agency'
  );
  const reloadAgencies = agenciesQuery.reload;

  const loadCatalog = useCallback(() => fetchInfoRequestCatalog(), []);
  const catalogQuery = useAdminQuery(loadCatalog, canInfo && view === 'info');
  const reloadCatalog = catalogQuery.reload;

  const infoFields = useMemo<InfoFieldDef[]>(
    () =>
      infoKind === 'crypto' || infoKind === 'whatsapp'
        ? []
        : catalogQuery.data?.[infoKind] ?? [],
    [catalogQuery.data, infoKind]
  );
  const infoSelectedKeys = useMemo(() => {
    if (infoKind === 'crypto') return ['crypto_address'];
    if (infoKind === 'whatsapp') return ['whatsapp_number'];
    const wanted = new Set<string>([
      ...QUICK_INFO_FIELDS[infoKind],
      ...infoFields.filter((field) => field.required).map((field) => field.key),
      ...infoExtra,
    ]);
    for (const key of infoDropped) {
      if (!infoFields.some((field) => field.key === key && field.required)) wanted.delete(key);
    }
    return infoFields.filter((field) => wanted.has(field.key)).map((field) => field.key);
  }, [infoKind, infoFields, infoExtra, infoDropped]);
  const infoMissingRequired =
    infoKind === 'crypto' || infoKind === 'whatsapp'
      ? []
      : infoFields.filter((field) => field.required && !infoSelectedKeys.includes(field.key));

  const detailName = detail
    ? [detail.first_name, detail.last_name].filter(Boolean).join(' ').trim()
    : '';
  const targetHandle = target.username ?? detail?.username ?? target.id;
  const targetName =
    target.name?.trim() || detailName || target.username || detail?.username || 'Adsız hesap';
  const targetAvatar = target.avatarUrl ?? detail?.avatar_url ?? null;

  // Başka bir yöneticinin hesabına yalnızca süper yönetici müdahale edebilir.
  const canAct = canManage && !isSelf && Boolean(detail) && (!detail?.admin_member || isSuper);
  const canDelete = canManage && isSuper && !isSelf;
  const canImpersonateNow =
    canImpersonate && !isSelf && Boolean(detail) && (!detail?.admin_member || isSuper);

  const coinTarget: CoinSendTarget = {
    user_id: target.id,
    name: targetName,
    username: targetHandle,
    avatar: targetAvatar,
    public_id: null,
    coins: detail?.coin_wallet.total_coins ?? null,
  };

  const goMain = useCallback(() => {
    if (busy) return;
    setView('main');
    setError(null);
    setReason('');
    setEmailDraft('');
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setAgencyAction(null);
  }, [busy]);

  /** Yeni bir alt işlem açılırken önceki başarı bildirimi temizlenir. */
  const openView = useCallback((next: PanelView) => {
    setNotice(null);
    setError(null);
    setView(next);
  }, []);

  const handleSheetClose = () => {
    if (view === 'main') {
      if (!busy) onClose();
      return;
    }
    goMain();
  };

  const handleWatchClose = useCallback(() => {
    setSelectedCall(null);
    reloadDetail();
    reloadCalls();
    onChanged?.();
  }, [reloadDetail, reloadCalls, onChanged]);

  const handleTargetDeleted = useCallback(
    (deletedId?: string) => {
      if (deletedId && deletedId !== target.id) return;
      setBusy(false);
      setSelectedCall(null);
      if (onDeleted) {
        onDeleted(target.id);
        return;
      }
      setNotice(`@${target.username ?? target.id} hesabı silindi; kurtarma arşivine taşındı.`);
      setView('main');
    },
    [onDeleted, target.id, target.username]
  );

  // Android donanım geri tuşu iç katmanı kapatır, en dışta pencereyi kapatır.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedCall) {
        handleWatchClose();
        return true;
      }
      if (busy) return true;
      if (view === 'main') {
        onClose();
        return true;
      }
      goMain();
      return true;
    });
    return () => subscription.remove();
  }, [selectedCall, busy, view, onClose, goMain, handleWatchClose]);

  const goAdmin = (href: string) => {
    if (busy) return;
    onClose();
    onLeaveHost?.();
    router.push(href as Href);
  };

  const handleImpersonate = () => {
    if (impersonating) return;
    confirmImpersonation(
      {
        adminUserId: me.user_id,
        adminEmail: me.email ?? null,
        targetUserId: target.id,
        targetUsername: target.username ?? detail?.username ?? null,
      },
      () => {
        onClose();
        onLeaveHost?.();
      }
    );
  };

  const notifyChanged = () => {
    reloadDetail();
    onChanged?.();
  };

  const submitBan = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('Ban gerekçesi en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_ban_user', {
        p_user_id: target.id,
        p_duration_hours: banMode === 'timed' ? banHours : null,
        p_reason: trimmed,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice(
        banMode === 'timed'
          ? `Hesap ${banDurationLabel(banHours)} süreyle yasaklandı; kullanıcıya bildirim gönderildi.`
          : 'Hesap kalıcı olarak yasaklandı; kullanıcıya bildirim gönderildi.'
      );
      notifyChanged();
      reloadCalls();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitStatus = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (statusNext === 'restricted' && trimmed.length < 3) {
      setError('Kısıtlama gerekçesi en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_set_user_status', {
        p_user_id: target.id,
        p_status: statusNext,
        p_reason: trimmed || null,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice(`Hesap durumu güncellendi: ${accountStatus(statusNext).label}.`);
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitSessions = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('İşlem nedeni en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_terminate_user_sessions', {
        p_user_id: target.id,
        p_reason: trimmed,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice('Kullanıcının tüm oturumları sonlandırıldı.');
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitDiscover = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    const makeVisible = discoverNext;
    if (!makeVisible && trimmed.length < 3) {
      setError('Gizleme gerekçesi en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_set_user_discoverable', {
        p_user_id: target.id,
        p_discoverable: makeVisible,
        p_reason: trimmed || null,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice(
        makeVisible
          ? 'Profil keşfette herkese yeniden görünür yapıldı.'
          : 'Profil keşfette herkesten gizlendi.'
      );
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitKyc = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (kycNext !== 'verified' && trimmed.length < 3) {
      setError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_review_kyc_verification', {
        p_user_id: target.id,
        p_status: kycNext,
        p_reason: trimmed || (kycNext === 'verified' ? 'Manuel doğrulama' : null),
        p_provider_reference: null,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice(
        kycNext === 'verified'
          ? 'Kimlik doğrulaması manuel olarak onaylandı; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.'
          : kycNext === 'rejected'
            ? 'Kimlik doğrulaması reddedildi; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.'
            : 'Kimlik doğrulaması için yeniden gönderim istendi; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.'
      );
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitAuth = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    const email = emailDraft.trim();
    if (trimmed.length < 3) {
      setError('İşlem nedeni en az 3 karakter olmalı.');
      return;
    }
    if (authAction === 'email' && email.length < 5) {
      setError('Geçerli bir e-posta adresi girin.');
      return;
    }
    if (authAction === 'password') {
      if (!isStrongPassword(passwordDraft) || passwordDraft.length > 72) {
        setError('Şifre 8-72 karakter olmalı ve en az bir harf ile bir rakam içermelidir.');
        return;
      }
      if (passwordDraft !== passwordConfirmDraft) {
        setError('Şifreler eşleşmiyor.');
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      await adminAuthAction(
        authAction,
        target.id,
        trimmed,
        authAction === 'email' ? email : undefined,
        authAction === 'password' ? passwordDraft : undefined
      );
      setBusy(false);
      setView('main');
      setReason('');
      setEmailDraft('');
      setPasswordDraft('');
      setPasswordConfirmDraft('');
      setNotice(
        authAction === 'email'
          ? 'E-posta adresi güncellendi.'
          : authAction === 'password'
            ? 'Kullanıcının şifresi değiştirildi; yeni şifreyle giriş yapabilir.'
            : 'Şifre sıfırlama e-postası gönderildi.'
      );
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitDelete = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setError('En az 10 karakter girin.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_hard_delete_user', {
        p_user_id: target.id,
        p_reason: trimmed,
      });
      handleTargetDeleted(target.id);
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitInfo = async () => {
    const infoForced = infoKind === 'crypto' || infoKind === 'whatsapp';
    if (busy || (!infoForced && !catalogQuery.data)) return;
    if (infoSelectedKeys.length === 0) {
      setError('En az bir alan seçmelisin.');
      return;
    }
    if (infoMissingRequired.length > 0) {
      setError('Zorunlu alanları kaldıramazsın.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createInfoRequest({
        userId: target.id,
        kind: infoKind,
        fields:
          infoKind === 'crypto'
            ? ['crypto_address']
            : infoKind === 'whatsapp'
              ? ['whatsapp_number']
              : infoSelectedKeys,
        message: infoMessage.trim() || null,
        dueDays: infoDueDays ? Number(infoDueDays) : null,
        requireDocuments: infoKind === 'identity' ? infoRequireDocs : false,
        cryptoAsset: infoKind === 'crypto' ? infoCryptoAsset : null,
        cryptoNetwork: infoKind === 'crypto' ? infoCryptoNetwork : null,
      });
      setBusy(false);
      setView('main');
      setNotice(
        infoKind === 'bank'
          ? 'Banka bilgisi talebi gönderildi; kullanıcıya bildirim iletildi.'
          : infoKind === 'crypto'
            ? 'Kripto ödeme adresi talebi gönderildi; kullanıcının ekranına kart düştü ve bildirim iletildi.'
            : infoKind === 'whatsapp'
              ? 'WhatsApp numarası talebi gönderildi; kullanıcının ekranına kart düştü ve bildirim iletildi.'
              : 'Kimlik bilgisi talebi gönderildi; kullanıcıya bildirim iletildi.'
      );
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitAgency = async () => {
    if (busy || !agencyAction) return;
    const trimmed = reason.trim();
    if (agencyAction.target === 'rejected' && trimmed.length < 3) {
      setError('Ret gerekçesi en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    const patch: Record<string, unknown> = { verification_status: agencyAction.target };
    if (trimmed) patch.reason = trimmed;
    try {
      await adminRpc<unknown>('admin_update_agency', {
        p_agency_id: agencyAction.agencyId,
        p_patch: patch,
      });
      const meta = AGENCY_VERIFY_META[agencyAction.target];
      const name = agencyAction.agencyName;
      setBusy(false);
      setAgencyAction(null);
      setReason('');
      setView('agency');
      setNotice(`${name}: ${meta.notice}`);
      reloadDetail();
      onChanged?.();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const submitRecording = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    const nextEnabled = !recordingEnabled;
    setBusy(true);
    setError(null);
    try {
      await adminRpc<unknown>('admin_toggle_call_recording_user', {
        p_user_id: target.id,
        p_enabled: nextEnabled,
        p_reason: trimmed,
      });
      setBusy(false);
      setView('main');
      setReason('');
      setNotice(
        nextEnabled
          ? `@${targetHandle} için görüşme kaydı açıldı; bu kullanıcının görüşmeleri kaydedilecek.`
          : `@${targetHandle} için görüşme kaydı kapatıldı; yeni görüşmeler kaydedilmeyecek.`
      );
      reloadRecording();
      notifyChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const toggleInfoField = (key: string) => {
    const field = infoFields.find((entry) => entry.key === key);
    if (!field || field.required) return;
    if (infoSelectedKeys.includes(key)) {
      setInfoDropped((prev) => (prev.includes(key) ? prev : [...prev, key]));
      setInfoExtra((prev) => prev.filter((entry) => entry !== key));
    } else {
      setInfoExtra((prev) => (prev.includes(key) ? prev : [...prev, key]));
      setInfoDropped((prev) => prev.filter((entry) => entry !== key));
    }
  };

  const overlay = selectedCall ? (
    <AdminLiveWatch
      key={selectedCall.id}
      inline
      call={selectedCall}
      onClose={handleWatchClose}
      onUserDeleted={(userId) => {
        if (userId === target.id) {
          handleTargetDeleted(userId);
          return;
        }
        reloadDetail();
        reloadCalls();
      }}
    />
  ) : null;

  if (view === 'coin') {
    return (
      <>
        <CoinSendSheet
          key={target.id}
          visible
          inline
          lockTarget
          initial={coinTarget}
          onClose={() => {
            setView('main');
            notifyChanged();
          }}
          onDone={(wallet, delta, kind) => {
            setNotice(
              `Coin ${delta > 0 ? '+' : '−'}${fmtNumber(Math.abs(delta))} ${
                kind === 'bonus' ? 'bonus' : 'satın alınan'
              } olarak işlendi; yeni toplam ${fmtNumber(wallet.total_coins)}.`
            );
            notifyChanged();
          }}
        />
        {overlay}
      </>
    );
  }

  if (view === 'restrictions') {
    return (
      <>
        <UserRestrictionsSheet
          visible
          inline
          userId={target.id}
          username={targetHandle}
          onClose={() => setView('main')}
          onSaved={(message) => {
            setNotice(message);
            setView('main');
            notifyChanged();
          }}
        />
        {overlay}
      </>
    );
  }

  const formFooter = (
    confirmLabel: string,
    onConfirm: () => void,
    canConfirm: boolean,
    danger = false
  ): ReactNode => (
    <View style={{ gap: spacing.sm }}>
      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
      <Button
        label={busy ? 'İşleniyor…' : confirmLabel}
        variant={danger ? 'danger' : 'primary'}
        loading={busy}
        disabled={busy || !canConfirm}
        onPress={onConfirm}
      />
      <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={goMain} />
    </View>
  );

  const reasonField = (
    label: string,
    placeholder: string,
    required: boolean,
    maxLength = 500
  ) => (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={maxLength}
        style={styles.reasonInput}
      />
      {required ? (
        <AppText variant="small" color={colors.muted}>
          Gerekçe denetim kaydına ve kullanıcı bildirimine yansır.
        </AppText>
      ) : null}
    </View>
  );

  const reasonTrimmed = reason.trim();

  const renderMain = () => {
    const calls = callsQuery.data?.rows ?? [];
    const anyPermission =
      canView ||
      canManage ||
      canAdjust ||
      canKyc ||
      canAgencyView ||
      canAgencyManage ||
      canImpersonate ||
      canInfo ||
      canWatch ||
      canWalletCoins ||
      canRecording;

    return (
      <View style={{ gap: spacing.md }}>
        {canView && detailQuery.loading && !detail ? (
          <LoadingBlock label="Kullanıcı bilgileri yükleniyor…" />
        ) : null}
        {canView && detailQuery.error && !detail ? (
          <ErrorBlock message={detailQuery.error} onRetry={reloadDetail} />
        ) : null}
        {!canView ? (
          <InfoBanner>Ayrıntılı kullanıcı bilgileri için users.view yetkisi gerekir.</InfoBanner>
        ) : null}

        {canView && detail ? (
          <SectionCard>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar uri={targetAvatar} name={targetName} userId={target.id} size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading" numberOfLines={1}>
                  {targetName}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  @{detail.username}
                  {detail.country_code ? ` · ${detail.country_code}` : ''}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: 4 }}>
                  <StatusBadge {...accountStatus(detail.status)} />
                  <StatusBadge {...kycStatus(detail.kyc?.status)} />
                  {detail.admin_member ? (
                    <StatusBadge {...adminRole(detail.admin_member.role)} />
                  ) : null}
                  {detail.online ? <StatusBadge label="Çevrimiçi" tone="success" /> : null}
                </View>
              </View>
            </View>
            <KeyValueList
              rows={[
                { label: 'E-posta', value: detail.email ?? 'Gizli (yetki yok)' },
                {
                  label: 'Coin toplam',
                  value: `${fmtNumber(detail.coin_wallet.total_coins)} (${fmtNumber(
                    detail.coin_wallet.bonus_coins
                  )} bonus · ${fmtNumber(detail.coin_wallet.purchased_coins)} satın alınan)`,
                },
                { label: 'Keşfedilebilir', value: detail.discoverable ? 'Evet' : 'Hayır' },
                {
                  label: 'Son görülme',
                  value: detail.last_seen_at ? fmtDateTime(detail.last_seen_at) : '—',
                },
              ]}
            />
          </SectionCard>
        ) : null}

        {canWatch && !isSelf ? (
          <SectionCard
            title="Canlı görüntülü görüşme"
            subtitle="Bu kullanıcının devam eden görüşmesini şimdi izleyin."
          >
            {callsQuery.loading && !callsQuery.data ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Aktif görüşmeler kontrol ediliyor…
              </AppText>
            ) : null}
            {callsQuery.error && !callsQuery.data ? (
              <ErrorBlock message={callsQuery.error} onRetry={reloadCalls} />
            ) : null}
            {callsQuery.data ? (
              calls.length > 0 ? (
                <View style={{ gap: spacing.sm }}>
                  {calls.map((call) => {
                    const other =
                      call.caller_id === target.id ? call.callee_username : call.caller_username;
                    return (
                      <Pressable
                        key={call.id}
                        accessibilityRole="button"
                        accessibilityLabel="Canlı görüşmeyi izle"
                        onPress={() => setSelectedCall(call)}
                        style={({ pressed }) => [
                          styles.liveRow,
                          pressed ? { opacity: 0.75 } : null,
                        ]}
                      >
                        <View style={styles.livePulse}>
                          <Ionicons name="videocam" size={18} color="#FFFFFF" />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                            @{call.caller_username} ↔ @{call.callee_username}
                          </AppText>
                          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                            Canlı · {formatElapsed(call.answered_at, now)} · @{other} ile
                          </AppText>
                        </View>
                        <Ionicons name="play-circle" size={28} color={colors.danger} />
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <AppText variant="caption" color={colors.textSecondary}>
                  Şu anda bu kullanıcının aktif görüntülü görüşmesi yok.
                </AppText>
              )
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <ActionPill label="Yenile" icon="refresh" tone="neutral" onPress={reloadCalls} />
              <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
                5 saniyede bir otomatik yenilenir.
              </AppText>
            </View>
          </SectionCard>
        ) : null}

        {!anyPermission ? (
          <InfoBanner tone="warning">
            Bu hesap için kullanabileceğiniz bir yönetici işlemi yok.
          </InfoBanner>
        ) : null}

        {canAct || canImpersonateNow || canInfo || canWalletCoins || canRecording ? (
          <SectionCard title="Hesap yönetimi">
            <View style={{ gap: spacing.sm }}>
              {canAct && detail && detail.status === 'active' ? (
                <AdminActionRow
                  icon="pause-circle"
                  tone="warning"
                  label="Hesabı kısıtla (devre dışı bırak)"
                  hint="Profil keşiften kaldırılır; yeni görüşme başlatamaz."
                  onPress={() => {
                    setStatusNext('restricted');
                    setReason('');
                    openView('status');
                  }}
                />
              ) : null}
              {canAct && detail && detail.status !== 'active' ? (
                <AdminActionRow
                  icon="checkmark-circle"
                  tone="success"
                  label={detail.status === 'suspended' ? 'Banı kaldır' : 'Hesabı etkinleştir'}
                  hint="Hesap yeniden aktif duruma alınır."
                  onPress={() => {
                    setStatusNext('active');
                    setReason('');
                    openView('status');
                  }}
                />
              ) : null}
              {canAct && detail ? (
                <AdminActionRow
                  icon="ban"
                  tone="danger"
                  label="Hesabı banla"
                  hint="Süreli veya kalıcı yasaklama; oturumlar kapatılır."
                  onPress={() => {
                    setBanMode('timed');
                    setBanHours(24);
                    setReason('');
                    openView('ban');
                  }}
                />
              ) : null}
              {canAct && detail ? (
                <AdminActionRow
                  icon={detail.discoverable ? 'eye-off' : 'eye'}
                  tone="warning"
                  label={detail.discoverable ? 'Keşfetten gizle' : 'Keşfette göster'}
                  hint="Hesap durumu değişmez; yalnızca keşfet görünürlüğü."
                  onPress={() => {
                    setDiscoverNext(!detail.discoverable);
                    setReason('');
                    openView('discover');
                  }}
                />
              ) : null}
              {canAct ? (
                <AdminActionRow
                  icon="phone-portrait"
                  tone="neutral"
                  label="Oturumları sonlandır"
                  hint="Tüm cihazlardaki oturumlar kapanır."
                  onPress={() => {
                    setReason('');
                    openView('sessions');
                  }}
                />
              ) : null}
              {canAct ? (
                <AdminActionRow
                  icon="options"
                  tone="neutral"
                  label="Mesaj / gönderi kısıtlaması"
                  hint="Günlük kota, gönderi engeli ve süreli kısıtlar."
                  onPress={() => {
                    openView('restrictions');
                  }}
                />
              ) : null}
              {canAct ? (
                <AdminActionRow
                  icon="mail"
                  tone="neutral"
                  label="E-posta / şifre değiştir"
                  hint="Giriş e-postasını veya şifreyi doğrudan güncelleyin ya da sıfırlama gönderin."
                  onPress={() => {
                    setAuthAction('email');
                    setEmailDraft(detail?.email ?? '');
                    setPasswordDraft('');
                    setPasswordConfirmDraft('');
                    setReason('');
                    openView('auth');
                  }}
                />
              ) : null}
              {canRecording ? (
                <AdminActionRow
                  icon={recordingEnabled ? 'videocam-off' : 'videocam'}
                  tone={recordingEnabled ? 'danger' : 'warning'}
                  label={recordingEnabled ? 'Görüşme kaydını kapat' : 'Görüşme kaydını aç'}
                  hint={
                    recordingQuery.loading && !recordingQuery.data
                      ? 'Kayıt durumu kontrol ediliyor…'
                      : recordingQuery.error && !recordingQuery.data
                        ? 'Kayıt durumu okunamadı — dokununca tekrar denenir.'
                        : recordingEnabled
                          ? 'Bu kullanıcının katıldığı görüşmeler sunucuda kaydediliyor.'
                          : 'Bu kullanıcının görüşmeleri şu an kaydedilmiyor.'
                  }
                  onPress={() => {
                    if (!recordingQuery.data) {
                      reloadRecording();
                      return;
                    }
                    setReason('');
                    openView('recording');
                  }}
                />
              ) : null}
              {canImpersonateNow ? (
                <AdminActionRow
                  icon="log-in"
                  tone="accent"
                  label="Hesabına gir"
                  hint="Onaydan sonra hedef hesaba yönetici olarak geçilir."
                  onPress={handleImpersonate}
                />
              ) : null}
              {canInfo ? (
                <AdminActionRow
                  icon="document-text"
                  tone="neutral"
                  label="Bilgi talebi gönder"
                  hint="Banka veya kimlik bilgisi isteyin."
                  onPress={() => {
                    setInfoKind('bank');
                    setInfoDropped([]);
                    setInfoExtra([]);
                    setInfoMessage('');
                    setInfoDueDays('7');
                    setInfoRequireDocs(false);
                    openView('info');
                  }}
                />
              ) : null}
              {canWalletCoins ? (
                <AdminActionRow
                  icon="wallet"
                  tone="neutral"
                  label="Cüzdan coin kaynağını aç"
                  hint="Coin yükleme/harcama dökümü ve kaynak dağılımı."
                  onPress={() => goAdmin(`/admin/wallet-coins/${target.id}`)}
                />
              ) : null}
            </View>
          </SectionCard>
        ) : null}

        {canAdjust ? (
          <SectionCard
            title="Finans"
            subtitle="Coin ekleme/geri alma silinemez kayıt olarak işlenir."
          >
            <AdminActionRow
              icon="cash"
              tone="accent"
              label="Coin gönder / düzenle"
              hint={
                detail
                  ? `Mevcut bakiye: ${fmtNumber(detail.coin_wallet.total_coins)} coin`
                  : 'Bonus veya satın alınan coin işleyin.'
              }
              onPress={() => {
                openView('coin');
              }}
            />
          </SectionCard>
        ) : null}

        {canKyc || (canAgencyView && canView) ? (
          <SectionCard title="Doğrulama" subtitle="Kimlik ve ajans doğrulama durumları.">
            <View style={{ gap: spacing.sm }}>
              {canKyc ? (
                <AdminActionRow
                  icon="id-card"
                  tone="accent"
                  label="Kimlik doğrulama (KYC)"
                  hint={
                    detail
                      ? `Mevcut durum: ${kycStatus(detail.kyc?.status).label}`
                      : 'Manuel doğrula, reddet veya yeniden gönderim iste.'
                  }
                  onPress={() => {
                    setKycNext('verified');
                    setReason('');
                    openView('kyc');
                  }}
                />
              ) : null}
              {canAgencyView && canView ? (
                <AdminActionRow
                  icon="business"
                  tone="accent"
                  label="Ajans bağlantıları / doğrulama"
                  hint="Bağlı ajansları görün ve doğrulama durumunu yönetin."
                  onPress={() => {
                    openView('agency');
                  }}
                />
              ) : null}
            </View>
          </SectionCard>
        ) : null}

        {canDelete ? (
          <SectionCard
            title="Tehlikeli işlem"
            subtitle="Yalnızca süper yönetici; hesap kurtarma arşivine taşınır."
          >
            <AdminActionRow
              icon="trash"
              tone="danger"
              label="Hesabı kalıcı olarak sil"
              hint="Profil, içerik ve cihaz kayıtları silinir; geri alınamaz."
              onPress={() => {
                setReason('');
                openView('delete');
              }}
            />
          </SectionCard>
        ) : null}

        {canView ? (
          <SectionCard title="Diğer işlemler">
            <View style={{ gap: spacing.sm }}>
              <AdminActionRow
                icon="open"
                tone="accent"
                label="Tam kişi dosyasını aç"
                hint="Tüm geçmiş, cihazlar, çağrılar, şikâyetler ve denetim kaydı."
                onPress={() => goAdmin(`/admin/person/${target.id}`)}
              />
              <AdminActionRow
                icon="person-circle"
                tone="neutral"
                label="Kullanıcı yönetim kaydını aç"
                hint="Finans, seviye, güvenlik ve denetim sekmeleri."
                onPress={() => goAdmin(`/admin/users/${target.id}`)}
              />
            </View>
          </SectionCard>
        ) : null}
      </View>
    );
  };

  const renderBan = () => (
    <>
      <InfoBanner tone="warning">
        Hesap askıya alınır ve tüm oturumları kapatılır; süre ve gerekçe kullanıcıya bildirilir,
        işlem denetim kaydına yazılır.
      </InfoBanner>
      {detail ? (
        <InfoBanner>Mevcut durum: {accountStatus(detail.status).label}</InfoBanner>
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Ban süresi
        </AppText>
        <ChipBar
          options={[
            { value: 'timed', label: 'Süreli' },
            { value: 'permanent', label: 'Kalıcı' },
          ]}
          value={banMode}
          onChange={(value) => setBanMode(value === 'permanent' ? 'permanent' : 'timed')}
          scroll={false}
        />
      </View>
      {banMode === 'timed' ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Süre
          </AppText>
          <ChipBar
            options={BAN_PRESETS.map((preset) => ({
              value: String(preset.hours),
              label: preset.label,
            }))}
            value={String(banHours)}
            onChange={(value) => setBanHours(Number(value))}
          />
        </View>
      ) : (
        <AppText variant="small" color={colors.warning}>
          Kalıcı ban bir yönetici kaldırana kadar sürer; kullanıcının tüm oturumları kapatılır.
        </AppText>
      )}
      {reasonField(
        'İşlem nedeni (zorunlu, en az 3 karakter)',
        'Örn. tekrarlanan kural ihlali…',
        true
      )}
    </>
  );

  const renderStatus = () => {
    const activating = statusNext === 'active';
    return (
      <>
        <InfoBanner tone={activating ? 'info' : 'warning'}>
          {activating
            ? 'Hesap yeniden aktif duruma alınır; kısıtlamalar kaldırılır.'
            : 'Profil keşiften kaldırılır ve yeni görüşme başlatamaz; mevcut veriler korunur.'}
        </InfoBanner>
        {reasonField(
          activating ? 'İşlem nedeni (isteğe bağlı)' : 'İşlem nedeni (zorunlu, en az 3 karakter)',
          activating ? 'Örn. itiraz incelemesi sonucu…' : 'Örn. ödeme kurallarını ihlal…',
          !activating
        )}
      </>
    );
  };

  const renderSessions = () => (
    <>
      <InfoBanner>
        Kullanıcının tüm cihazlardaki oturumları kapatılır; yeniden giriş yapması gerekir.
      </InfoBanner>
      {reasonField('İşlem nedeni (zorunlu, en az 3 karakter)', 'Örn. hesap ele geçirme şüphesi…', true)}
    </>
  );

  const renderDiscover = () => (
    <>
      <InfoBanner tone={discoverNext ? 'info' : 'warning'}>
        {discoverNext
          ? 'Profil keşfet listesinde yeniden herkese görünür olur.'
          : 'Profil keşfet listesinde herkesten gizlenir; hesap ve içerikleri silinmez.'}
      </InfoBanner>
      {reasonField(
        discoverNext
          ? 'İşlem nedeni (isteğe bağlı)'
          : 'Gerekçe (zorunlu, en az 3 karakter)',
        discoverNext
          ? 'Örn. yanlış gizleme geri alındı…'
          : 'Örn. topluluk kurallarına aykırı profil…',
        !discoverNext
      )}
    </>
  );

  const renderKyc = () => (
    <>
      <InfoBanner>
        Kimlik doğrulama durumunu manuel güncelleyin. Belge gerekmez; kullanıcıya bildirim gider ve
        işlem denetim kaydına yazılır.
      </InfoBanner>
      {detail ? (
        <InfoBanner>
          Mevcut KYC durumu: {kycStatus(detail.kyc?.status).label}
          {detail.kyc?.decision_reason ? ` · ${detail.kyc.decision_reason}` : ''}
        </InfoBanner>
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Yeni durum
        </AppText>
        <ChipBar
          options={KYC_OPTIONS}
          value={kycNext}
          onChange={(value) =>
            setKycNext(
              value === 'rejected'
                ? 'rejected'
                : value === 'resubmission_required'
                  ? 'resubmission_required'
                  : 'verified'
            )
          }
          scroll={false}
        />
      </View>
      {reasonField(
        kycNext === 'verified'
          ? 'Doğrulama notu (isteğe bağlı)'
          : 'Gerekçe (zorunlu, en az 3 karakter)',
        kycNext === 'verified'
          ? 'Örn. görüşme veya ek kontrol ile doğrulandı…'
          : 'Kullanıcıya iletilecek gerekçeyi yazın…',
        kycNext !== 'verified'
      )}
    </>
  );

  const renderAuth = () => (
    <>
      <InfoBanner>
        E-posta ve doğrudan şifre değişikliği kullanıcı hesabını anında günceller; sıfırlama
        seçeneği kullanıcıya e-posta gönderir.
      </InfoBanner>
      <SegmentedControl
        options={AUTH_OPTIONS}
        value={authAction}
        onChange={(value) =>
          setAuthAction(value === 'recovery' ? 'recovery' : value === 'password' ? 'password' : 'email')
        }
      />
      {authAction === 'email' ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Yeni e-posta adresi
          </AppText>
          <TextInput
            value={emailDraft}
            onChangeText={setEmailDraft}
            placeholder="yeni@ornek.com"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            style={styles.textInput}
          />
        </View>
      ) : null}
      {authAction === 'password' ? (
        <View style={{ gap: spacing.xs }}>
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
            style={styles.textInput}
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
            style={styles.textInput}
          />
          <AppText variant="small" color={colors.muted}>
            Şifre doğrudan kaydedilir; açık oturumlar kapanmaz. Gerekirse Oturumları sonlandır
            işlemini ayrıca uygulayın.
          </AppText>
        </View>
      ) : null}
      {reasonField('İşlem nedeni (zorunlu, en az 3 karakter)', 'Örn. kullanıcı talebiyle…', true)}
    </>
  );

  const renderDelete = () => (
    <>
      <InfoBanner tone="danger">
        Bu işlem kalıcıdır: kullanıcının profili, içeriği, cihazları ve ekran görüntüsü deneme
        kayıtları silinir. Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Kurtarma
        arşivi Silinen Kullanıcılar ekranında tutulur.
      </InfoBanner>
      {reasonField(
        'Silme gerekçesi (zorunlu, en az 10 karakter)',
        'Silme nedenini ayrıntılı yazın…',
        true,
        500
      )}
    </>
  );

  const renderInfo = () => {
    if (!canInfo) {
      return <InfoBanner tone="warning">Bilgi talebi göndermek için yetkiniz yok.</InfoBanner>;
    }
    const groups = groupInfoFields(infoFields);
    const intro =
      infoKind === 'bank'
        ? 'Seçtiğin alanlar kullanıcının uygulamasındaki "Bilgi Talepleri" ekranında tek forma düşer ve bildirim gider. Kullanıcı IBAN gibi alanları kendi doldurur; sen banka kartında ham değeri görürsün.'
        : infoKind === 'crypto'
          ? 'Seçtiğin varlık ve ağ için kullanıcıdan ödeme adresi istenir. Talep açılır açılmaz kullanıcının ekranına kart düşer ve bildirim gider; kullanıcı “Sonra” derse bildirime tekrar dokunduğunda form kendiliğinden açılır.'
          : infoKind === 'whatsapp'
            ? 'Kullanıcıdan ülke koduyla WhatsApp numarası istenir. Talep açılır açılmaz ekranına bilgi kartı düşer ve bildirim gider; kullanıcı “Sonra” derse bildirime tekrar dokunduğunda form kendiliğinden açılır.'
            : 'Kimlik alanları kullanıcıdan beyan olarak istenir. İstersen KYC belge yüklemesini de zorunlu tut; kullanıcı doğrudan kimlik doğrulama akışına yönlendirilir.';
    return (
      <>
        <SegmentedControl
          options={INFO_KIND_OPTIONS}
          value={infoKind}
          onChange={(value) => {
            setInfoKind(
              value === 'identity'
                ? 'identity'
                : value === 'crypto'
                  ? 'crypto'
                  : value === 'whatsapp'
                    ? 'whatsapp'
                    : 'bank'
            );
            setInfoDropped([]);
            setInfoExtra([]);
          }}
        />
        <InfoBanner>{intro}</InfoBanner>
        {infoKind === 'crypto' ? (
          <>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Kripto varlık
              </AppText>
              <ChipBar
                options={INFO_CRYPTO_ASSET_OPTIONS_FLAT}
                value={infoCryptoAsset}
                onChange={(value) => setInfoCryptoAsset(value === 'usdc' ? 'usdc' : 'usdt')}
                scroll={false}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Ağ
              </AppText>
              <ChipBar
                options={INFO_CRYPTO_NETWORK_OPTIONS_FLAT}
                value={infoCryptoNetwork}
                onChange={(value) =>
                  setInfoCryptoNetwork(
                    value === 'ethereum' ? 'ethereum' : value === 'polygon' ? 'polygon' : 'tron'
                  )
                }
                scroll={false}
              />
            </View>
            <InfoBanner>
              Kullanıcıya {infoCryptoAssetLabel(infoCryptoAsset)} ·{' '}
              {infoCryptoNetworkLabel(infoCryptoNetwork)} ödeme adresi sorulur. Yalnızca ödeme
              adresi istenir; farklı ağdaki adres reddedilir.
            </InfoBanner>
          </>
        ) : null}
        {infoKind === 'whatsapp' ? (
          <InfoBanner>
            Kullanıcıdan ülke koduyla geçerli bir WhatsApp numarası istenir (8–15 rakam). Numara bu
            talebin beyanında saklanır, bilgi defterine kaydedilmez; gönderildiğinde yöneticilere
            bildirim gider ve Rehber sekmesinde toplanır.
          </InfoBanner>
        ) : null}
        {infoKind !== 'crypto' && infoKind !== 'whatsapp' && !catalogQuery.data && !catalogQuery.error ? (
          <LoadingBlock label="Alan kataloğu yükleniyor…" />
        ) : null}
        {infoKind !== 'crypto' && infoKind !== 'whatsapp' && catalogQuery.error && !catalogQuery.data ? (
          <ErrorBlock message={catalogQuery.error} onRetry={reloadCatalog} />
        ) : null}
        {infoKind !== 'crypto' && infoKind !== 'whatsapp' && catalogQuery.data ? (
          <>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                İstenecek bilgiler (*) zorunlu alanlardır
              </AppText>
              {groups.length === 0 ? (
                <AppText variant="small" color={colors.muted}>
                  Bu tür için tanımlı alan yok.
                </AppText>
              ) : (
                <View style={{ gap: spacing.md }}>
                  {groups.map(([group, list]) => (
                    <View key={group} style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {infoGroupLabel(group)}
                      </AppText>
                      {list.map((field) => {
                        const checked = infoSelectedKeys.includes(field.key);
                        return (
                          <Pressable
                            key={field.key}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked }}
                            onPress={() => toggleInfoField(field.key)}
                            style={({ pressed }) => [
                              styles.checkRow,
                              pressed ? { opacity: 0.7 } : null,
                            ]}
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={20}
                              color={checked ? colors.accent : colors.muted}
                            />
                            <AppText variant="body" style={{ flex: 1 }}>
                              {infoFieldLabel(field)}
                              {field.required ? ' *' : ''}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )}
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Kullanıcıya not (opsiyonel, en fazla {MAX_INFO_MESSAGE} karakter)
              </AppText>
              <TextInput
                value={infoMessage}
                onChangeText={setInfoMessage}
                multiline
                maxLength={MAX_INFO_MESSAGE}
                placeholder="Bu bilgiler neden isteniyor? Kullanıcı talebin içinde de görür."
                placeholderTextColor={colors.muted}
                style={styles.infoMessageInput}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Yanıt için süre
              </AppText>
              <ChipBar
                options={DUE_OPTIONS}
                value={infoDueDays}
                onChange={setInfoDueDays}
                scroll={false}
              />
            </View>
            {infoKind === 'identity' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Switch
                  value={infoRequireDocs}
                  onValueChange={setInfoRequireDocs}
                  trackColor={{ true: colors.accent }}
                />
                <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  KYC belgesi de yükleme zorunluluğu getir
                </AppText>
              </View>
            ) : null}
            <AppText variant="small" color={colors.muted}>
              {infoSelectedKeys.length} alan seçildi · aynı türde bekleyen bir talep varsa sunucu yeni
              talep açmaz.
            </AppText>
          </>
        ) : null}
        {infoKind === 'crypto' || infoKind === 'whatsapp' ? (
          <>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Kullanıcıya not (opsiyonel, en fazla {MAX_INFO_MESSAGE} karakter)
              </AppText>
              <TextInput
                value={infoMessage}
                onChangeText={setInfoMessage}
                multiline
                maxLength={MAX_INFO_MESSAGE}
                placeholder={
                  infoKind === 'crypto'
                    ? 'Örn: Ödemeni gönderebilmemiz için adresini iletmen gerekiyor.'
                    : 'Örn: Görüşme planlaması için WhatsApp numaranı iletmen gerekiyor.'
                }
                placeholderTextColor={colors.muted}
                style={styles.infoMessageInput}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                Yanıt için süre
              </AppText>
              <ChipBar
                options={DUE_OPTIONS}
                value={infoDueDays}
                onChange={setInfoDueDays}
                scroll={false}
              />
            </View>
          </>
        ) : null}
      </>
    );
  };

  const renderAgency = () => {
    if (!canAgencyView || !canView) {
      return (
        <InfoBanner tone="warning">
          Ajans bilgileri için agencies.view ve users.view yetkisi gerekir.
        </InfoBanner>
      );
    }
    return (
      <>
        {!agenciesQuery.data && !agenciesQuery.error ? (
          <LoadingBlock label="Bağlı ajanslar yükleniyor…" />
        ) : null}
        {agenciesQuery.error && !agenciesQuery.data ? (
          <ErrorBlock message={agenciesQuery.error} onRetry={reloadAgencies} />
        ) : null}
        {agenciesQuery.data ? (
          agenciesQuery.data.rows.length === 0 ? (
            <EmptyBlock title="Bağlı ajans yok" hint="Bu kullanıcı herhangi bir ajansa bağlı değil." />
          ) : (
            <View style={{ gap: spacing.md }}>
              {agenciesQuery.data.rows.map((row, index) => {
                const agencyId = row.agency_id ?? null;
                const detailData = agencyId ? agenciesQuery.data?.details[agencyId] ?? null : null;
                const agency = detailData?.agency ?? null;
                const currentVerification = agency?.verification_status ?? null;
                const roleLabel = row.role ? AGENCY_ROLE[row.role] ?? row.role : '—';
                const statusValue = agency?.status ?? row.status ?? null;
                const actions = AGENCY_VERIFY_ORDER.filter(
                  (action) => action !== currentVerification
                );
                return (
                  <View key={`${agencyId ?? 'row'}-${index}`} style={styles.agencyCard}>
                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="heading" numberOfLines={1}>
                        {agency?.name ?? row.name ?? 'Ajans'}
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                        {statusValue ? <StatusBadge {...statusMeta(AGENCY_STATUS, statusValue)} /> : null}
                        {currentVerification ? (
                          <StatusBadge {...statusMeta(VERIFICATION, currentVerification)} />
                        ) : agencyId && !detailData ? (
                          <StatusBadge label="Doğrulama bilgisi yüklenemedi" tone="neutral" />
                        ) : null}
                        <StatusBadge label={`Rol: ${roleLabel}`} tone="neutral" />
                      </View>
                      {row.since ? (
                        <AppText variant="small" color={colors.muted}>
                          Üyelik: {fmtDateTime(row.since)}
                        </AppText>
                      ) : null}
                    </View>
                    {canAgencyManage && agencyId ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          gap: spacing.xs,
                          marginTop: spacing.sm,
                        }}
                      >
                        {actions.map((action) => {
                          const meta = AGENCY_VERIFY_META[action];
                          return (
                            <ActionPill
                              key={action}
                              label={meta.pill}
                              icon={meta.icon}
                              tone={meta.tone}
                              onPress={() => {
                                setAgencyAction({
                                  agencyId,
                                  agencyName: agency?.name ?? row.name ?? 'Ajans',
                                  target: action,
                                });
                                setReason('');
                                openView('agencyAction');
                              }}
                            />
                          );
                        })}
                      </View>
                    ) : !canAgencyManage ? (
                      <AppText variant="small" color={colors.muted}>
                        Doğrulama değiştirmek için agencies.manage yetkisi gerekir.
                      </AppText>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )
        ) : null}
        <ActionPill label="Yenile" icon="refresh" tone="neutral" onPress={reloadAgencies} />
      </>
    );
  };

  const renderAgencyAction = () => {
    if (!agencyAction) {
      return <InfoBanner tone="warning">Ajans seçilmedi.</InfoBanner>;
    }
    const meta = AGENCY_VERIFY_META[agencyAction.target];
    return (
      <>
        <InfoBanner tone={agencyAction.target === 'rejected' ? 'danger' : 'info'}>
          {meta.description}
        </InfoBanner>
        {reasonField(
          agencyAction.target === 'rejected'
            ? 'Ret gerekçesi (zorunlu, en az 3 karakter)'
            : 'Not (isteğe bağlı)',
          agencyAction.target === 'rejected'
            ? 'Ajans sahibine iletilecek gerekçeyi yazın…'
            : 'İşlem notu denetim kaydına yazılır…',
          agencyAction.target === 'rejected'
        )}
      </>
    );
  };

  const renderRecording = () => (
    <>
      <InfoBanner tone={recordingEnabled ? 'danger' : 'warning'}>
        {recordingEnabled
          ? 'Kayıt kapatılınca bu kullanıcının katıldığı yeni görüşmeler kaydedilmez; mevcut kayıtlar silinmez.'
          : 'Kayıt açılınca bu kullanıcının katıldığı tüm görüntülü görüşmeler sunucuda kaydedilmeye başlar. Kayıt başladığında kullanıcıya ekranda uyarı gösterilmez; yalnızca gerekli durumlarda ve yasal yükümlülüklere uygun şekilde kullanın.'}
      </InfoBanner>
      <InfoBanner>
        Mevcut durum: {recordingEnabled ? 'Kayıt açık' : 'Kayıt kapalı'}
        {recordingEnabled && recordingQuery.data?.user?.recording_updated_at
          ? ` · Son değişiklik: ${fmtDateTime(recordingQuery.data.user.recording_updated_at)}`
          : ''}
      </InfoBanner>
      {reasonField(
        recordingEnabled
          ? 'Kapatma gerekçesi (zorunlu, en az 3 karakter)'
          : 'Açma gerekçesi (zorunlu, en az 3 karakter)',
        recordingEnabled
          ? 'Örn. inceleme tamamlandı, kayıt kapatıldı…'
          : 'Örn. inceleme kapsamında görüşmeleri kaydedilecek…',
        true
      )}
      <AppText variant="small" color={colors.textSecondary}>
        İşlem gerekçesiyle birlikte denetim kaydına yazılır. Kayıtları izlemek ve indirmek için
        yönetici ekranlarındaki Görüşme Kayıtları sayfası kullanılır.
      </AppText>
    </>
  );

  const renderForm = () => {
    switch (view) {
      case 'ban':
        return renderBan();
      case 'status':
        return renderStatus();
      case 'sessions':
        return renderSessions();
      case 'discover':
        return renderDiscover();
      case 'kyc':
        return renderKyc();
      case 'auth':
        return renderAuth();
      case 'delete':
        return renderDelete();
      case 'info':
        return renderInfo();
      case 'agency':
        return renderAgency();
      case 'agencyAction':
        return renderAgencyAction();
      case 'recording':
        return renderRecording();
      default:
        return null;
    }
  };

  let sheetTitle = 'Yönetici işlemleri';
  let sheetSubtitle: string | undefined = `@${targetHandle}`;
  switch (view) {
    case 'ban':
      sheetTitle = 'Hesabı banla';
      break;
    case 'status':
      sheetTitle =
        statusNext === 'active'
          ? detail?.status === 'suspended'
            ? 'Banı kaldır'
            : 'Hesabı etkinleştir'
          : 'Hesabı kısıtla (devre dışı bırak)';
      break;
    case 'sessions':
      sheetTitle = 'Oturumları sonlandır';
      break;
    case 'discover':
      sheetTitle = discoverNext ? 'Keşfette herkese göster' : 'Keşfetten herkesten gizle';
      break;
    case 'kyc':
      sheetTitle = 'Kimlik doğrulama (KYC)';
      break;
    case 'agency':
      sheetTitle = 'Ajans bağlantıları';
      break;
    case 'agencyAction':
      sheetTitle = 'Ajans doğrulama';
      sheetSubtitle = agencyAction
        ? `${agencyAction.agencyName} · Hedef: ${
            VERIFICATION[agencyAction.target]?.label ?? agencyAction.target
          }`
        : `@${targetHandle}`;
      break;
    case 'auth':
      sheetTitle = 'E-posta / şifre işlemleri';
      break;
    case 'delete':
      sheetTitle = 'Hesabı kalıcı olarak sil';
      break;
    case 'info':
      sheetTitle = 'Bilgi talebi gönder';
      break;
    case 'recording':
      sheetTitle = recordingEnabled ? 'Görüşme kaydını kapat' : 'Görüşme kaydını aç';
      break;
    default:
      break;
  }

  let sheetFooter: ReactNode = null;
  switch (view) {
    case 'ban':
      sheetFooter = formFooter(
        banMode === 'timed' ? `${banDurationLabel(banHours)} banla` : 'Kalıcı banla',
        () => void submitBan(),
        reasonTrimmed.length >= 3,
        true
      );
      break;
    case 'status':
      sheetFooter = formFooter(
        statusNext === 'active' ? 'Onayla' : 'Kısıtla',
        () => void submitStatus(),
        statusNext === 'active' || reasonTrimmed.length >= 3,
        statusNext !== 'active'
      );
      break;
    case 'sessions':
      sheetFooter = formFooter(
        'Oturumları kapat',
        () => void submitSessions(),
        reasonTrimmed.length >= 3,
        true
      );
      break;
    case 'discover':
      sheetFooter = formFooter(
        discoverNext ? 'Herkese göster' : 'Herkesten gizle',
        () => void submitDiscover(),
        discoverNext || reasonTrimmed.length >= 3,
        !discoverNext
      );
      break;
    case 'kyc':
      sheetFooter = formFooter(
        kycNext === 'verified'
          ? 'Kimliği doğrula'
          : kycNext === 'rejected'
            ? 'Kimlik doğrulamasını reddet'
            : 'Yeniden gönderim iste',
        () => void submitKyc(),
        kycNext === 'verified' || reasonTrimmed.length >= 3,
        kycNext !== 'verified'
      );
      break;
    case 'auth':
      sheetFooter = formFooter(
        authAction === 'email'
          ? 'E-postayı güncelle'
          : authAction === 'password'
            ? 'Şifreyi güncelle'
            : 'Sıfırlama e-postası gönder',
        () => void submitAuth(),
        reasonTrimmed.length >= 3 &&
          (authAction !== 'email' || emailDraft.trim().length >= 5) &&
          (authAction !== 'password' ||
            (isStrongPassword(passwordDraft) &&
              passwordDraft.length <= 72 &&
              passwordDraft === passwordConfirmDraft))
      );
      break;
    case 'delete':
      sheetFooter = formFooter(
        'Kalıcı olarak sil',
        () => void submitDelete(),
        reasonTrimmed.length >= 10,
        true
      );
      break;
    case 'info':
      sheetFooter = formFooter(
        'Talebi gönder',
        () => void submitInfo(),
        (infoKind === 'crypto' || infoKind === 'whatsapp' || Boolean(catalogQuery.data)) &&
          infoSelectedKeys.length > 0 &&
          infoMissingRequired.length === 0
      );
      break;
    case 'agency':
      sheetFooter = null;
      break;
    case 'agencyAction':
      sheetFooter = agencyAction
        ? formFooter(
            AGENCY_VERIFY_META[agencyAction.target].confirmLabel,
            () => void submitAgency(),
            agencyAction.target !== 'rejected' || reasonTrimmed.length >= 3,
            agencyAction.target === 'rejected'
          )
        : null;
      break;
    case 'recording':
      sheetFooter = formFooter(
        recordingEnabled ? 'Kaydı kapat' : 'Kaydı aç',
        () => void submitRecording(),
        reasonTrimmed.length >= 3,
        recordingEnabled
      );
      break;
    default:
      break;
  }

  const sheetLead =
    view === 'main' ? (
      <Avatar uri={targetAvatar} name={targetName} userId={target.id} size={40} />
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        disabled={busy}
        hitSlop={8}
        onPress={goMain}
        style={styles.backButton}
      >
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </Pressable>
    );

  return (
    <>
      <Sheet
        visible
        inline
        title={sheetTitle}
        subtitle={sheetSubtitle}
        lead={sheetLead}
        onClose={handleSheetClose}
        footer={sheetFooter}
      >
        {notice ? <SuccessBanner message={notice} /> : null}
        {view === 'main' ? renderMain() : renderForm()}
      </Sheet>
      {overlay}
    </>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <View style={styles.successBanner}>
      <Ionicons name="checkmark-circle" size={18} color={colors.success} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={colors.success} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

function AdminActionRow({
  icon,
  tone = 'accent',
  label,
  hint,
  onPress,
}: {
  icon: IconName;
  tone?: IconTone;
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const palette = ICON_TONES[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.actionRow, pressed ? { opacity: 0.75 } : null]}
    >
      <View style={[styles.actionIcon, { backgroundColor: palette.bg }]}>
        <Ionicons name={icon} size={19} color={palette.fg} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={2}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

function banDurationLabel(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) return `${hours / 24} gün`;
  return `${hours} saat`;
}

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function groupInfoFields(fields: InfoFieldDef[]): [string, InfoFieldDef[]][] {
  const groups = new Map<string, InfoFieldDef[]>();
  for (const field of fields) {
    const list = groups.get(field.group) ?? [];
    list.push(field);
    groups.set(field.group, list);
  }
  return Array.from(groups.entries());
}

const styles = StyleSheet.create({
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  triggerHeader: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  triggerOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  livePulse: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  reasonInput: {
    minHeight: 84,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  textInput: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
  },
  infoMessageInput: {
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  agencyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
