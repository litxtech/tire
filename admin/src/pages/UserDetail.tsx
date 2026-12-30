import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { CharacterAvatar, parseAvatarCharacter } from '../components/CharacterAvatar';
import { EarningsAdjustModal } from '../components/EarningsAdjustModal';
import { UserNameBadgesCard } from '../components/UserNameBadgesCard';
import {
  RestrictionsModal,
  restrictionSummary,
  type UserRestrictionsState,
} from '../components/RestrictionsModal';
import {
  Badge,
  Card,
  CopyText,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  ReasonModal,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { CreateInfoRequestModal, UserInfoRequests } from '../components/InfoRequests';
import { UserInfoDeclarationsCard } from '../components/UserInfoDeclarationsCard';
import { UserWalletDocumentsCard } from '../components/UserWalletDocumentsCard';
import {
  DeletedAccountNotice,
  DeletedAvatar,
  isDeletedAccount,
  type DeletedAccountInfo,
} from '../components/DeletedAccount';
import type { InfoKind } from '../lib/infoRequests';
import { friendlyError, rpc } from '../lib/rpc';
import {
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  formatDate,
  maskCryptoAddress,
} from '../lib/format';
import {
  ageStatus,
  kycStatus,
  accountStatus,
  countryLabel,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  languageLabel,
  roleLabel,
} from '../lib/labels';

interface UserDetailData {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  /** Yeni karakter avatarı yapılandırması (v1: gender + outfit). */
  avatar_character?: unknown;
  country_code: string | null;
  created_at: string;
  updated_at: string;
  price_per_minute: number;
  discoverable: boolean;
  email: string | null;
  email_confirmed_at: string | null;
  birth_date: string;
  language: string;
  status: string;
  legacy_role: string;
  /**
   * Silinmiş hesaplarda 20270230300000_deleted_user_identity_lookup.sql
   * arşiv kimliğini yukarıdaki alanların üstüne yazar (e-posta, doğum tarihi,
   * kayıt tarihi, fotoğraf) ve aşağıdaki bloğu ekler.
   */
  deletion?: DeletedAccountInfo | null;
  has_archived_avatar?: boolean;
  avatar_archive_status?: string | null;
  display_name?: string | null;
  registered_at?: string | null;
  /** Yeni sunucu sürümü döndürür; eski sürümde alan yoktur. */
  suspended_until?: string | null;
  suspension_reason?: string | null;
  show_last_seen: boolean;
  age_verification: { status: string; provider: string | null; reviewed_at: string | null } | null;
  kyc: {
    status: string;
    provider: string | null;
    provider_reference: string | null;
    decision_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
  } | null;
  admin_member: {
    role: string;
    active: boolean;
    mfa_required: boolean;
    display_name: string | null;
    created_at: string;
  } | null;
  last_seen_at: string | null;
  online: boolean;
  coin_wallet: { purchased_coins: number; bonus_coins: number; spent_coins: number; total_coins: number };
  earnings_wallet: {
    pending_minor: number;
    available_minor: number;
    in_transaction_minor: number;
    withdrawn_minor: number;
  };
  payout_methods: {
    id: string;
    method: string;
    account_holder: string | null;
    bank_name: string | null;
    bank_country: string | null;
    iban: string | null;
    account_number: string | null;
    bank_address: string | null;
    iban_last4: string | null;
    account_last4: string | null;
    /**
     * Kripto ödeme rayı (20270228860000_crypto_payout_rail.sql). Kripto
     * varışlarında bank_name null olur; yeni alanlar migration öncesinde
     * hiç gelmediği için opsiyonel okunur.
     */
    asset?: string | null;
    network?: string | null;
    address?: string | null;
    /** Serbest ödeme türünde kullanıcının yazdığı bilgiler. */
    payout_details?: string | null;
    crypto_last4?: string | null;
    crypto_confirmed_at?: string | null;
    is_default: boolean;
    active: boolean;
    created_at: string | null;
  }[];
  counts: {
    calls_total: number;
    reports_against: number;
    open_reports_against: number;
    blocks_made: number;
    withdrawals_total: number;
    pending_withdrawals: number;
    support_tickets_open: number;
  };
}

const STATUS_ACTIONS: { value: string; label: string; danger?: boolean }[] = [
  { value: 'active', label: 'Aktifleştir' },
  { value: 'suspended', label: 'Yasakla (süreli / kalıcı)', danger: true },
  { value: 'restricted', label: 'Kalıcı kısıtla', danger: true },
  { value: 'closed', label: 'Hesabı kapat', danger: true },
];

type BanMode = 'timed' | 'permanent';

const BAN_PRESETS: Array<{ label: string; hours: number }> = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

function banDurationLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) return `${hours / 24} gün`;
  return `${hours} saat`;
}

function UserRestrictionsCard({
  userId,
  username,
  canEdit,
  editBlockedReason,
}: {
  userId: string;
  username: string;
  canEdit: boolean;
  editBlockedReason: string | null;
}) {
  const { data, loading, error, reload } = useAsync<UserRestrictionsState>(
    () => rpc<UserRestrictionsState>('admin_get_user_restrictions', { p_user_id: userId }),
    [userId],
  );
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const summary = restrictionSummary(data);
  const editable = canEdit && !editBlockedReason;

  return (
    <Card
      title="Mesaj ve gönderi kısıtları"
      subtitle="Günlük mesaj kotası ve gönderi kısıtı Europe/Istanbul gününe göre sıfırlanır."
      actions={
        editable ? (
          <button
            className="btn"
            onClick={() => {
              setSaved(null);
              setOpen(true);
            }}
          >
            Kısıtlamayı düzenle
          </button>
        ) : undefined
      }
    >
      {saved && <div className="alert success">{saved}</div>}
      {loading && !data ? (
        <p className="muted">Kısıtlamalar yükleniyor…</p>
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : (
        <KeyValue
          rows={[
            ['Mesaj kotası', summary.message],
            ['Gönderi kısıtı', summary.post],
            [
              'Bugün kullanım',
              data
                ? `${formatNumber(data.messages_today)} mesaj · ${formatNumber(data.posts_today)} gönderi`
                : '—',
            ],
            [
              'Son kısıt güncellemesi',
              data?.restrictions_updated_at
                ? formatDateTime(data.restrictions_updated_at)
                : 'Henüz kısıt uygulanmamış',
            ],
          ]}
        />
      )}
      {canEdit && editBlockedReason && <p className="muted small">{editBlockedReason}</p>}
      {!canEdit && (
        <p className="muted small">Kısıtlama düzenlemek için kullanıcı yönetimi yetkisi gerekir.</p>
      )}
      {open && (
        <RestrictionsModal
          open={open}
          userId={userId}
          username={username}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setSaved('Kısıtlamalar güncellendi ve denetim kaydına yazıldı.');
            reload();
          }}
        />
      )}
    </Card>
  );
}

export function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission, me } = useAuth();
  const { data, loading, error, reload } = useAsync<UserDetailData>(
    () => rpc('admin_get_user', { p_user_id: id }),
    [id],
  );

  const [statusTarget, setStatusTarget] = useState<{ value: string; label: string; danger?: boolean } | null>(
    null,
  );
  const [walletOpen, setWalletOpen] = useState(false);
  const [earningsOpen, setEarningsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [purchasedDelta, setPurchasedDelta] = useState('');
  const [bonusDelta, setBonusDelta] = useState('');
  const [walletReason, setWalletReason] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [discoverTarget, setDiscoverTarget] = useState<'hide' | 'show' | null>(null);
  const [kycVerifyOpen, setKycVerifyOpen] = useState(false);
  const [kycRef, setKycRef] = useState('');
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  /** Banka/kimlik kartındaki tek dokunuş kısayolları talep formunu ön seçili açar. */
  const [quickInfoKind, setQuickInfoKind] = useState<InfoKind | null>(null);
  const [infoRefreshKey, setInfoRefreshKey] = useState(0);
  /** Kripto varış adresleri varsayılan olarak maskeli durur; tek tek açılır. */
  const [revealedAddresses, setRevealedAddresses] = useState<Record<string, boolean>>({});

  const canManage = hasPermission('users.manage');
  const isSuperAdmin = me?.role === 'super_admin';
  const canAdjust = hasPermission('finance.adjust');

  async function changeStatus(reason: string) {
    if (!statusTarget || !id) return;
    setBusy(true);
    setActionError(null);
    const banning = statusTarget.value === 'suspended';
    try {
      if (banning) {
        // Yasak her zaman admin_ban_user ile uygulanır: süre, oturum iptali ve
        // kullanıcıya bildirim tek yerde toplanır (admin_set_user_status kalıcı ban atar).
        await rpc('admin_ban_user', {
          p_user_id: id,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: reason,
        });
      } else {
        await rpc('admin_set_user_status', {
          p_user_id: id,
          p_status: statusTarget.value,
          p_reason: reason,
        });
      }
      setStatusTarget(null);
      setNotice(
        banning
          ? `Hesap ${banMode === 'timed' ? `${banDurationLabel(banHours)} süreyle` : 'kalıcı olarak'} yasaklandı; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.`
          : 'Hesap durumu güncellendi ve denetim kaydına yazıldı.',
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function changeDiscoverVisibility(reason: string) {
    if (!discoverTarget || !id) return;
    const makeVisible = discoverTarget === 'show';
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_user_discoverable', {
        p_user_id: id,
        p_discoverable: makeVisible,
        p_reason: reason.trim() || null,
      });
      setDiscoverTarget(null);
      setNotice(
        makeVisible
          ? 'Profil keşfette herkese yeniden görünür yapıldı.'
          : 'Profil keşfette herkesten gizlendi; denetim kaydına yazıldı.',
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function verifyKycManually(reason: string) {
    if (!id) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_review_kyc_verification', {
        p_user_id: id,
        p_status: 'verified',
        p_reason: reason.trim() || 'Manuel doğrulama',
        p_provider_reference: kycRef.trim() || null,
      });
      setKycVerifyOpen(false);
      setKycRef('');
      setNotice(
        'Kimlik doğrulaması manuel olarak onaylandı; kullanıcıya bildirim gönderildi ve denetim kaydına yazıldı.',
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(reason: string) {
    if (!id) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await rpc('admin_hard_delete_user', {
        p_user_id: id,
        p_reason: reason,
      });
      setDeleteOpen(false);
      navigate('/deleted-users');
    } catch (caught) {
      setDeleteError(friendlyError(caught));
    } finally {
      setDeleting(false);
    }
  }

  async function adjustWallet() {
    if (!id) return;
    const purchased = Number(purchasedDelta || 0);
    const bonus = Number(bonusDelta || 0);
    if (!Number.isInteger(purchased) || !Number.isInteger(bonus) || (purchased === 0 && bonus === 0)) {
      setActionError('En az bir alan için sıfırdan farklı tam sayı girin.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_adjust_coin_wallet', {
        p_user_id: id,
        p_purchased_delta: purchased,
        p_bonus_delta: bonus,
        p_reason: walletReason,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setWalletOpen(false);
      setPurchasedDelta('');
      setBonusDelta('');
      setNotice('Coin bakiyesi düzeltildi; önce/sonra değerleri denetim kaydına işlendi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <Loading label="Kullanıcı yükleniyor…" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  const acc = accountStatus(data.status);
  const age = ageStatus(data.age_verification?.status);
  const kyc = kycStatus(data.kyc?.status);
  const deleted = isDeletedAccount(data.deletion);
  const characterConfig = deleted ? null : parseAvatarCharacter(data.avatar_character);

  return (
    <>
      <PageHeader
        title={`@${data.username}`}
        subtitle={
          <span className="row gap wrap">
            {deleted && <Badge tone="red">Silinmiş hesap</Badge>}
            <Badge tone={acc.tone}>{acc.label}</Badge>
            <Badge tone={age.tone}>Yaş: {age.label}</Badge>
            <Badge tone={kyc.tone}>KYC: {kyc.label}</Badge>
            <span className={`presence-text ${data.online ? 'online' : ''}`}>
              {data.online ? 'Çevrimiçi' : `Son görülme: ${formatDateTime(data.last_seen_at)}`}
            </span>
          </span>
        }
        actions={
          <>
            {hasPermission('users.view') && hasPermission('finance.view') && (
              <Link
                className="btn subtle"
                to={`/wallet-coins?user_id=${data.user_id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon name="wallet" size={15} /> Güncel Cüzdan Coin
              </Link>
            )}
            {hasPermission('finance.view') && (
              <Link className="btn primary" to={`/users/${data.user_id}/coins`}>
                Kullanıcı raporu
              </Link>
            )}
            <Link className="btn subtle" to={`/calls?user=${data.user_id}`}>
              Görüşmeler
            </Link>
            {hasPermission('calls.recordings.manage') && (
              <Link className="btn subtle" to={`/call-recordings?user=${data.user_id}`}>
                Görüşme Kayıtları
              </Link>
            )}
            {hasPermission('call_sales.view') && (
              <Link className="btn subtle" to={`/call-package-sales?user=${data.user_id}`}>
                Görüşme içi satışlar
              </Link>
            )}
            {hasPermission('audit.view') && (
              <Link className="btn subtle" to={`/audit?entity_id=${data.user_id}`}>
                Denetim geçmişi
              </Link>
            )}
            <Link className="btn subtle" to="/kyc">
              KYC kuyruğu
            </Link>
          </>
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      {deleted && data.deletion && (
        <DeletedAccountNotice userId={data.user_id} deletion={data.deletion} />
      )}

      <div className="detail-grid">
        <div className="stack">
          <Card title="Profil">
            <div className="profile-head">
              {characterConfig ? (
                <CharacterAvatar config={characterConfig} size={64} />
              ) : (
                <DeletedAvatar
                  userId={data.user_id}
                  avatarUrl={data.avatar_url}
                  name={data.display_name || data.username}
                  deleted={deleted}
                />
              )}
              <div>
                <strong>
                  {[data.first_name, data.last_name].filter(Boolean).join(' ') || 'İsim girilmemiş'}
                </strong>
                <p className="muted">{data.bio || 'Biyografi yok'}</p>
              </div>
            </div>
            <KeyValue
              rows={[
                ['Kullanıcı ID', <span className="mono">{data.user_id}</span>],
                ['E-posta', data.email ?? <span className="muted">görüntüleme yetkisi yok</span>],
                [
                  'E-posta doğrulama',
                  data.email_confirmed_at ? formatDateTime(data.email_confirmed_at) : 'Doğrulanmadı',
                ],
                ['Ülke', countryLabel(data.country_code)],
                ['Dil', languageLabel(data.language)],
                ['Doğum tarihi', formatDate(data.birth_date)],
                ['Kayıt', formatDateTime(data.created_at)],
                ['Görünürlük', data.discoverable ? 'Keşfedilebilir' : 'Gizli'],
                ['Dakika ücreti', formatCoins(data.price_per_minute)],
                ['Son görülme görünürlüğü', data.show_last_seen ? 'Açık' : 'Kapalı'],
                ['Eski rol', roleLabel(data.legacy_role)],
              ]}
            />
          </Card>

          <Card title="Cüzdanlar">
            <div className="stats-grid tight">
              <Stat
                label="Satın alınmış coin"
                value={formatNumber(data.coin_wallet.purchased_coins)}
                hint={`Toplam ${formatNumber(data.coin_wallet.total_coins)} coin`}
              />
              <Stat
                label="Bonus coin"
                value={formatNumber(data.coin_wallet.bonus_coins)}
                hint="Harcanabilir bonus"
              />
              <Stat
                label="Harcanan coin"
                value={formatNumber(data.coin_wallet.spent_coins)}
                hint="Toplam görüşme harcaması"
              />
              <Stat
                label="Bekleyen kazanç"
                value={formatMoneyMinor(data.earnings_wallet.pending_minor)}
                hint="Hesaba geçmeyi bekliyor"
              />
              <Stat
                label="Çekilebilir"
                value={formatMoneyMinor(data.earnings_wallet.available_minor)}
                hint={`İşlemde: ${formatMoneyMinor(data.earnings_wallet.in_transaction_minor)}`}
              />
              <Stat
                label="Çekilen"
                value={formatMoneyMinor(data.earnings_wallet.withdrawn_minor)}
                hint="Tamamlanan toplam"
              />
            </div>
            {hasPermission('finance.view') && (
              <div className="sub-block">
                <Link className="btn" to={`/users/${data.user_id}/coins`}>
                  Kullanıcı raporunu ve PDF çıktısını aç
                </Link>
              </div>
            )}
          </Card>

          {!isDeletedAccount(data) && <UserWalletDocumentsCard userId={data.user_id} />}

          <Card
            title="Hesap işlemleri"
            subtitle="Tüm işlemler gerekçe ve denetim kaydı ile sunucuda doğrulanır."
          >
            {data.suspended_until ? (
              <div className="alert warn" style={{ marginBottom: 10 }}>
                Bu hesap {formatDateTime(data.suspended_until)} tarihine kadar yasaklı.
                {data.suspension_reason ? ` Gerekçe: ${data.suspension_reason}` : ''}
              </div>
            ) : null}
            {!canManage ? (
              <p className="muted">Hesap durumu değiştirme yetkiniz yok.</p>
            ) : (
              <div className="row gap wrap">
                {STATUS_ACTIONS.filter((action) => action.value !== data.status).map((action) => (
                  <button
                    key={action.value}
                    className={`btn ${action.danger ? 'danger' : ''}`}
                    onClick={() => {
                      setActionError(null);
                      setBanMode('timed');
                      setBanHours(24);
                      setStatusTarget(action);
                    }}
                  >
                    {action.label}
                  </button>
                ))}
                {data.counts.pending_withdrawals > 0 && (
                  <span className="muted small">
                    {data.counts.pending_withdrawals} bekleyen çekim nedeniyle kapatma engellenir.
                  </span>
                )}
                {data.user_id !== me?.user_id && (!data.admin_member || isSuperAdmin) && (
                  <button
                    className={`btn ${data.discoverable ? 'danger' : ''}`}
                    onClick={() => {
                      setActionError(null);
                      setDiscoverTarget(data.discoverable ? 'hide' : 'show');
                    }}
                  >
                    {data.discoverable ? 'Keşfetten herkesten gizle' : 'Keşfette herkese göster'}
                  </button>
                )}
              </div>
            )}
            {canManage && isSuperAdmin && data.user_id !== me?.user_id && (
              <div className="sub-block">
                <h3>Kalıcı silme</h3>
                <p className="muted small">
                  Kullanıcı Supabase dahil canlı sistemden kaldırılır: e-posta, profil, içerik,
                  cihazlar, KYC ve medya. Yalnızca süper admin kurtarma arşivinden geri yükleyebilir.
                </p>
                <button
                  className="btn danger"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteOpen(true);
                  }}
                >
                  Kullanıcıyı sil
                </button>
              </div>
            )}
            {canAdjust && (
              <div className="sub-block">
                <h3>Coin düzeltmesi</h3>
                <p className="muted small">
                  Bakiye düzeltmeleri denetlenebilir kayıt oluşturur; doğrudan tablo düzenlemesi yoktur.
                </p>
                <button
                  className="btn"
                  onClick={() => {
                    setActionError(null);
                    setWalletOpen(true);
                  }}
                >
                  Bakiye düzelt
                </button>
              </div>
            )}
            {canAdjust && (
              <div className="sub-block">
                <h3>Kazanç düzeltmesi</h3>
                <p className="muted small">
                  Çekilebilir USD bakiyesi mutlak değere ayarlanır; kazanç defteri satırları
                  değiştirilmez. Kullanıcıya hesabının dilinde bildirim gider.
                </p>
                <button
                  className="btn"
                  onClick={() => {
                    setActionError(null);
                    setEarningsOpen(true);
                  }}
                >
                  Kazanç bakiyesini düzenle
                </button>
              </div>
            )}
          </Card>

          <UserRestrictionsCard
            userId={data.user_id}
            username={data.username}
            canEdit={canManage}
            editBlockedReason={
              data.user_id === me?.user_id
                ? 'Kendi hesabınıza kısıt uygulayamazsınız.'
                : data.admin_member && !isSuperAdmin
                  ? 'Yönetici hesaplarına yalnızca süper admin kısıt uygulayabilir.'
                  : null
            }
          />
        </div>

        <div className="stack">
          <UserNameBadgesCard userId={data.user_id} />

          <Card
            title="KYC ve yaş doğrulama"
            actions={
              hasPermission('kyc.review') && data.kyc?.status !== 'verified' ? (
                <button
                  className="btn small"
                  onClick={() => {
                    setActionError(null);
                    setKycRef('');
                    setKycVerifyOpen(true);
                  }}
                >
                  <Icon name="kyc" size={15} /> Manuel doğrula
                </button>
              ) : undefined
            }
          >
            <KeyValue
              rows={[
                ['Yaş durumu', <Badge tone={age.tone}>{age.label}</Badge>],
                ['Yaş sağlayıcı', data.age_verification?.provider ?? '—'],
                ['Yaş incelendi', formatDateTime(data.age_verification?.reviewed_at)],
                ['KYC durumu', <Badge tone={kyc.tone}>{kyc.label}</Badge>],
                ['KYC sağlayıcı', data.kyc?.provider ?? '—'],
                ['KYC referans', data.kyc?.provider_reference ?? '—'],
                ['KYC notu', data.kyc?.decision_reason ?? '—'],
                ['Gönderildi', formatDateTime(data.kyc?.submitted_at)],
                ['İncelendi', formatDateTime(data.kyc?.reviewed_at)],
              ]}
            />
            {hasPermission('kyc.review') && data.kyc?.status !== 'verified' && (
              <p className="muted small" style={{ marginTop: 10 }}>
                Belge veya kullanıcı bilgisi olmadan manuel doğrulama yapabilirsin. Doğrulama profil
                tikini açar, kullanıcıya bildirim gönderir ve denetim kaydına yazılır.
              </p>
            )}
          </Card>

          <Card title="Sayaçlar">
            <div className="mini-stats">
              <div>
                <span>Toplam görüşme</span>
                <strong>{formatNumber(data.counts.calls_total)}</strong>
              </div>
              <div>
                <span>Aleyhine şikayet</span>
                <strong>{formatNumber(data.counts.reports_against)}</strong>
              </div>
              <div>
                <span>Açık şikayet</span>
                <strong>{formatNumber(data.counts.open_reports_against)}</strong>
              </div>
              <div>
                <span>Çekim talebi</span>
                <strong>{formatNumber(data.counts.withdrawals_total)}</strong>
              </div>
              <div>
                <span>Açık destek talebi</span>
                <strong>{formatNumber(data.counts.support_tickets_open)}</strong>
              </div>
              <div>
                <span>Engelleme</span>
                <strong>{formatNumber(data.counts.blocks_made)}</strong>
              </div>
            </div>
          </Card>

          <Card
            title="Banka bilgileri"
            subtitle={
              hasPermission('finance.view')
                ? 'Kullanıcının kendisinin eklediği çekim hesapları.'
                : 'Hesap numaraları yalnızca finans görüntüleme yetkisiyle açılır.'
            }
          >
            {!hasPermission('finance.view') ? (
              <p className="muted">
                Kayıtlı hesapları görmek için <code>finance.view</code> yetkin olmalı. Aşağıdaki
                kısayollarla banka bilgilerini kullanıcıdan talep edebilir, beyan gelince maskeyli
                değerleri Kimlik / Banka talepleri kartından izleyebilirsin.
              </p>
            ) : data.payout_methods.length === 0 ? (
              <p className="muted">
                Bu kullanıcının kaydettiği banka hesabı yok. “Banka bilgisi iste” ile kullanıcının
                uygulamasından beyan etmesini sağlayabilirsin.
              </p>
            ) : (
              <ul className="plain-list">
                {data.payout_methods.map((method) => {
                  const isCrypto = method.method === 'crypto';
                  const isCustom = method.method === 'custom';
                  // Silme akışında adres 'REDACTED' olur; açılacak bir hedef yoktur.
                  const cryptoAddress =
                    method.address && method.address !== 'REDACTED' ? method.address : null;
                  const customDetails =
                    method.payout_details && method.payout_details !== 'REDACTED'
                      ? method.payout_details
                      : null;
                  const revealed = Boolean(revealedAddresses[method.id]);
                  return (
                    <li key={method.id}>
                      <div>
                        <strong>
                          {isCrypto
                            ? `${cryptoAssetLabel(method.asset)} · ${cryptoNetworkLabel(method.network)}`
                            : method.bank_name || (isCustom ? 'Serbest ödeme bilgisi' : '—')}
                        </strong>
                        {method.is_default && <Badge tone="blue">varsayılan</Badge>}
                        {!method.active && <Badge tone="gray">pasif</Badge>}
                        <div className="muted small">
                          {isCrypto
                            ? 'Kripto ödeme adresi'
                            : method.method === 'iban'
                              ? 'IBAN'
                              : isCustom
                                ? 'Serbest ödeme bilgisi'
                                : 'Yerel hesap'}{' · '}
                          {method.bank_country ?? '—'}
                          {method.created_at ? ` · ${formatDateTime(method.created_at)}` : ''}
                        </div>
                        <div className="small">Hesap sahibi: {method.account_holder ?? '—'}</div>
                        {method.bank_address && <div className="small">Banka adresi: {method.bank_address}</div>}
                        {isCrypto && method.crypto_confirmed_at && (
                          <div className="muted small">
                            Adres {formatDateTime(method.crypto_confirmed_at)} kullanıcının kendisi tarafından
                            teyit edildi
                          </div>
                        )}
                      </div>
                      {isCustom ? (
                        <span className="small">
                          {customDetails ? (
                            <CopyText value={customDetails} />
                          ) : (
                            <span className="muted">{method.payout_details ?? '—'}</span>
                          )}
                        </span>
                      ) : isCrypto ? (
                        <span className="mono">
                          {cryptoAddress && revealed ? (
                            <CopyText value={cryptoAddress} />
                          ) : (
                            <>
                              {method.address
                                ? maskCryptoAddress(method.address)
                                : method.crypto_last4
                                  ? `••••${method.crypto_last4}`
                                  : '—'}
                              {cryptoAddress && (
                                <button
                                  className="link-button"
                                  onClick={() =>
                                    setRevealedAddresses((previous) => ({
                                      ...previous,
                                      [method.id]: !previous[method.id],
                                    }))
                                  }
                                >
                                  {revealed ? 'Gizle' : 'Adresi göster'}
                                </button>
                              )}
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="mono">
                          {method.iban
                            ? method.iban
                            : method.account_number
                              ? method.account_number
                              : method.iban_last4
                                ? `IBAN ••••${method.iban_last4}`
                                : method.account_last4
                                  ? `Hesap ••••${method.account_last4}`
                                  : '—'}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {hasPermission('users.info_requests.manage') && (
              <div className="row gap wrap" style={{ marginTop: 10 }}>
                <button className="btn tiny subtle" onClick={() => setQuickInfoKind('bank')}>
                  <Icon name="wallet" size={14} /> Banka bilgisi iste
                </button>
                <button className="btn tiny subtle" onClick={() => setQuickInfoKind('identity')}>
                  <Icon name="kyc" size={14} /> Kimlik doğrulama iste
                </button>
                <span className="muted small">
                  Talep kullanıcıya bildirimle gider; beyanını uygulamasındaki Bilgi Talepleri
                  ekranından gönderir.
                </span>
              </div>
            )}
          </Card>

          {quickInfoKind && (
            <CreateInfoRequestModal
              userId={data.user_id}
              username={data.username}
              defaultKind={quickInfoKind}
              onClose={() => setQuickInfoKind(null)}
              onCreated={() => {
                setQuickInfoKind(null);
                setInfoRefreshKey((key) => key + 1);
                setNotice('Bilgi talebi gönderildi; kullanıcıya bildirim iletildi.');
              }}
            />
          )}

          {hasPermission('users.info_requests.view') ? (
            <UserInfoDeclarationsCard userId={data.user_id} />
          ) : null}

          {hasPermission('users.info_requests.view') && (
            <Card
              title="Kimlik / Banka talepleri"
              subtitle={
                hasPermission('users.info_requests.manage')
                  ? 'Talep aç, kullanıcıya bildirimle gider; beyan gelince ham değeri aç, kopyala veya PDF al.'
                  : 'Görüntüleme yetkisi: beyan değerleri maskeli açılır.'
              }
              actions={
                <Link className="btn tiny subtle" to="/info-requests">
                  Tüm kuyruk
                </Link>
              }
            >
              <UserInfoRequests
                userId={data.user_id}
                username={data.username}
                refreshKey={infoRefreshKey}
              />
            </Card>
          )}

          {data.admin_member && (
            <Card title="Yönetici kaydı">
              <KeyValue
                rows={[
                  ['Rol', roleLabel(data.admin_member.role)],
                  ['Aktif', data.admin_member.active ? 'Evet' : 'Hayır'],
                  ['Görünen ad', data.admin_member.display_name ?? '—'],
                  ['Atanma', formatDateTime(data.admin_member.created_at)],
                  ['Kendi hesabınız', data.user_id === me?.user_id ? 'Evet' : 'Hayır'],
                ]}
              />
            </Card>
          )}
        </div>
      </div>

      <ReasonModal
        open={Boolean(statusTarget)}
        title={statusTarget?.label ?? ''}
        description={`@${data.username} hesabı için yeni durum: ${statusTarget?.label}. Gerekçe denetim kaydına yazılır.`}
        danger={statusTarget?.danger}
        confirmLabel={statusTarget?.value === 'suspended' ? (banMode === 'timed' ? 'Süreli yasakla' : 'Kalıcı yasakla') : 'Durumu uygula'}
        busy={busy}
        error={actionError}
        onCancel={() => setStatusTarget(null)}
        onConfirm={changeStatus}
      >
        {statusTarget?.value === 'suspended' ? (
          <div className="stack" style={{ gap: 10, marginBottom: 12 }}>
            <div className="row gap">
              <button
                type="button"
                className={`btn tiny ${banMode === 'timed' ? 'primary' : ''}`}
                onClick={() => setBanMode('timed')}
              >
                Süreli
              </button>
              <button
                type="button"
                className={`btn tiny ${banMode === 'permanent' ? 'primary' : ''}`}
                onClick={() => setBanMode('permanent')}
              >
                Kalıcı
              </button>
            </div>
            {banMode === 'timed' ? (
              <div className="row gap" style={{ flexWrap: 'wrap' }}>
                {BAN_PRESETS.map((preset) => (
                  <button
                    key={preset.hours}
                    type="button"
                    className={`btn tiny ${banHours === preset.hours ? 'primary' : ''}`}
                    onClick={() => setBanHours(preset.hours)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="alert warn">
                Kalıcı yasak, bir yönetici kaldırana kadar devam eder.
              </div>
            )}
            <p className="muted small">
              Kullanıcının oturumları kapatılır, uygulamadan düşer ve girdiğiniz süre ile gerekçe
              kendi dilinde bildirim olarak gönderilir.
            </p>
          </div>
        ) : null}
      </ReasonModal>

      <ReasonModal
        open={kycVerifyOpen}
        title="Manuel kimlik doğrulama"
        description={`@${data.username} belge veya kullanıcı bilgisi olmadan doğrulanacak.`}
        confirmLabel="Kimliği doğrula"
        reasonRequired={false}
        reasonLabel="Doğrulama notu (isteğe bağlı)"
        reasonPlaceholder="Örn. Görüşme veya ek kontrol ile doğrulandı…"
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) setKycVerifyOpen(false);
        }}
        onConfirm={(reason) => void verifyKycManually(reason)}
      >
        <InfoBanner title="Belge gerekmez" tone="info">
          Belge veya kullanıcı bilgisi olmadan doğrulama yapılır. Doğrulama profildeki kimlik tikini
          açar, kullanıcıya doğrulama bildirimi gönderir ve denetim kaydına yazılır. Boş not
          bırakılırsa denetim kaydına “Manuel doğrulama” yazılır.
        </InfoBanner>
        <Field label="Sağlayıcı / kaynak referansı" hint="İsteğe bağlı.">
          <input
            value={kycRef}
            onChange={(event) => setKycRef(event.target.value)}
            placeholder="Örn. MANUEL-2026-001"
          />
        </Field>
      </ReasonModal>

      <ReasonModal
        open={Boolean(discoverTarget)}
        title={
          discoverTarget === 'show' ? 'Keşfette herkese göster' : 'Keşfetten herkesten gizle'
        }
        description={
          discoverTarget === 'show'
            ? `@${data.username} yeniden tüm keşfet listelerinde görünür olur.`
            : `@${data.username} tüm kullanıcıların keşfet listelerinden kaldırılır. Hesap durumu değişmez; yalnızca keşfette görünmez.`
        }
        danger={discoverTarget === 'hide'}
        reasonRequired={discoverTarget === 'hide'}
        confirmLabel={discoverTarget === 'show' ? 'Herkese göster' : 'Herkesten gizle'}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) setDiscoverTarget(null);
        }}
        onConfirm={(reason) => void changeDiscoverVisibility(reason)}
      />

      <ReasonModal
        open={deleteOpen}
        title="Kullanıcıyı kalıcı olarak sil"
        description={`@${data.username} (${data.email ?? 'e-posta yok'}) canlı sistemden silinecek. E-posta, profil, içerik, cihazlar, KYC belgeleri ve medya kaldırılır; yalnızca süper admin arşivi kalır. Bu ekran üzerinden geri yüklenebilir.`}
        confirmLabel="Kalıcı olarak sil"
        danger
        minReasonLength={10}
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false);
        }}
        onConfirm={(reason) => void deleteUser(reason)}
      >
        <div className="alert warn">
          Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Kullanıcı anında uygulamadan
          düşer ve aynı e-posta ile yeni hesap açılabilir.
        </div>
      </ReasonModal>

      <Modal
        open={walletOpen}
        title="Coin bakiyesi düzelt"
        subtitle={`@${data.username} · Mevcut: ${formatNumber(
          data.coin_wallet.purchased_coins,
        )} satın alınmış + ${formatNumber(data.coin_wallet.bonus_coins)} bonus`}
        onClose={() => {
          if (!busy) setWalletOpen(false);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setWalletOpen(false)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={adjustWallet} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Düzeltmeyi uygula'}
            </button>
          </div>
        }
      >
        <div className="form-grid two">
          <Field label="Satın alınmış coin değişimi" hint="Negatif değer düşer.">
            <input
              type="number"
              step="1"
              value={purchasedDelta}
              onChange={(event) => setPurchasedDelta(event.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label="Bonus coin değişimi" hint="Negatif değer düşer.">
            <input
              type="number"
              step="1"
              value={bonusDelta}
              onChange={(event) => setBonusDelta(event.target.value)}
              placeholder="0"
            />
          </Field>
        </div>
        <Field label="Gerekçe" required>
          <textarea
            rows={3}
            value={walletReason}
            onChange={(event) => setWalletReason(event.target.value)}
            placeholder="Düzeltmenin nedenini yazın…"
          />
        </Field>
        {actionError && <div className="alert error">{actionError}</div>}
        <div className="info-banner warning">
          <Icon name="shield" size={16} />
          <div>Bu işlem finans denetim kaydına önce/sonra bakiyeleriyle birlikte yazılır.</div>
        </div>
      </Modal>

      {earningsOpen && (
        <EarningsAdjustModal
          userId={data.user_id}
          username={data.username}
          wallet={data.earnings_wallet}
          onClose={() => setEarningsOpen(false)}
          onAdjusted={() => {
            reload();
            setNotice('Kazanç bakiyesi düzeltildi; kullanıcıya bildirim gönderildi.');
          }}
        />
      )}
    </>
  );
}
