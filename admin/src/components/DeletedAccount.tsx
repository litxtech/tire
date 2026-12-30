import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from './icons';
import { InfoBanner } from './ui';
import { rpc } from '../lib/rpc';
import { formatDateTime } from '../lib/format';

/**
 * Silinmiş hesap göstergeleri.
 *
 * Hesap silindiğinde `profiles` satırı tombstone'a döner (kullanıcı adı
 * `deleted_<uid>`), `profiles_private` silinir ve auth kaydı
 * `deleted+<uid>@deleted.invalid` olarak anonimleştirilir. Gerçek kimlik iki
 * arşivde durur: `self_deleted_users` (kendi silen) ve `admin_deleted_users`
 * (yönetici sildi). 20270230300000_deleted_user_identity_lookup.sql bu
 * arşivleri `admin_get_user` / `admin_user_report` çıktısına geri yazar; bu
 * modül de panel tarafında o bloğu gösterir.
 *
 * Profil fotoğrafı ayrıca R2'den temizlendiği için kalıcı değildir; Worker
 * fotoğrafı `deleted_user_media` tablosuna indirir ve
 * `admin_get_deleted_user_avatar` base64 olarak döndürür.
 */

export interface DeletedAccountInfo {
  deleted?: boolean;
  origin?: string | null;
  archive_id?: string | null;
  snapshot_id?: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  reason?: string | null;
  actor?: string | null;
  phase?: string | null;
  requested_at?: string | null;
  personal_erased_at?: string | null;
  purge_at?: string | null;
  financial_erased_at?: string | null;
  provider?: string | null;
  restore_status?: string | null;
  media_status?: string | null;
  identity_erased?: boolean | string | null;
  avatar_archive_status?: string | null;
  has_archived_avatar?: boolean;
}

/** Sunucu `identity_erased`i bazen metin olarak taşıyor (snapshot->>'...'). */
export function truthyFlag(value: unknown): boolean {
  return value === true || value === 'true';
}

export function isDeletedAccount(info: DeletedAccountInfo | null | undefined): boolean {
  if (!info) return false;
  return Boolean(info.deleted || info.deleted_at || info.origin || info.archive_id);
}

export function deletedOrigin(
  info: DeletedAccountInfo | null | undefined,
): 'self' | 'admin' {
  return info?.origin === 'admin' ? 'admin' : 'self';
}

/** Kullanıcı kimliğiyle silinmiş hesabın tam kaydına giden bağlantı. */
export function deletedRecordPath(userId: string, info: DeletedAccountInfo | null | undefined) {
  return deletedOrigin(info) === 'admin'
    ? `/deleted-users?u=${userId}`
    : `/self-deleted-users?u=${userId}`;
}

interface AvatarPayload {
  status: string;
  content_type?: string | null;
  bytes_len?: number | null;
  archived_at?: string | null;
  data_url?: string | null;
  error?: string | null;
}

export interface ArchivedAvatar {
  loading: boolean;
  status: string | null;
  src: string | null;
  bytesLen: number | null;
  archivedAt: string | null;
}

/**
 * Arşivlenmiş fotoğrafı sorgular. Yalnızca silinmiş hesaplarda çağrılmalı;
 * canlı hesaplarda sunucu `{status:'none'}` döndürür.
 */
export function useArchivedAvatar(userId: string | null | undefined, enabled = true): ArchivedAvatar {
  const [payload, setPayload] = useState<AvatarPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(userId) && enabled);

  useEffect(() => {
    let alive = true;
    if (!userId || !enabled) {
      setLoading(false);
      setPayload(null);
      return undefined;
    }
    setLoading(true);
    rpc<AvatarPayload>('admin_get_deleted_user_avatar', { p_user_id: userId })
      .then((result) => {
        if (alive) setPayload(result ?? null);
      })
      .catch(() => {
        if (alive) setPayload(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [userId, enabled]);

  return {
    loading,
    status: payload?.status ?? null,
    src: payload?.status === 'done' ? payload.data_url ?? null : null,
    bytesLen: payload?.bytes_len ?? null,
    archivedAt: payload?.archived_at ?? null,
  };
}

/**
 * Silinmiş hesabın fotoğrafı. Önce veritabanındaki kalıcı yedek denenir;
 * yoksa ve URL hâlâ yayındaysa (arşiv daha işlenmemiş) canlı adres kullanılır,
 * 404 verirse baş harf kutusuna düşer.
 */
export function DeletedAvatar({
  userId,
  avatarUrl,
  name,
  size = 'large',
  deleted = true,
}: {
  userId: string | null | undefined;
  avatarUrl: string | null | undefined;
  name: string | null | undefined;
  size?: 'small' | 'default' | 'large';
  deleted?: boolean;
}) {
  const archived = useArchivedAvatar(userId, deleted && Boolean(userId));
  const [broken, setBroken] = useState(false);

  const initials = (name || '?').replace(/^@/, '').slice(0, 2).toUpperCase();
  const cls = `avatar ${size === 'default' ? '' : size}`.trim();
  const liveUrl = avatarUrl && !broken ? avatarUrl : null;
  const src = archived.src ?? liveUrl;

  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={cls}
        title={
          archived.src
            ? `Arşivlenmiş fotoğraf (${Math.round((archived.bytesLen ?? 0) / 1024)} KB)`
            : 'Fotoğrafın canlı adresi (yedek henüz alınmadı)'
        }
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <span
      className={`${cls} placeholder`}
      title={
        deleted && !archived.loading
          ? 'Bu hesaba ait fotoğraf arşivde bulunamadı'
          : undefined
      }
    >
      {initials}
    </span>
  );
}

/** Arşiv satırının durumu için yöneticiye tek cümlelik açıklama. */
export function avatarArchiveNote(
  hasArchivedAvatar: boolean | undefined,
  status: string | null | undefined,
): string {
  if (hasArchivedAvatar) return 'Profil fotoğrafı arşivden gösteriliyor.';
  switch (status) {
    case 'missing':
      return 'Profil fotoğrafı R2’den zaten silinmişti; kurtarılamadı.';
    case 'skipped':
      return 'Fotoğraf yedeklenmedi: biçim veya boyut desteklenen aralığın dışında.';
    case 'failed':
      return 'Fotoğraf yedeği alınırken hata oldu; Worker yeniden deneyecek.';
    case 'pending':
    case 'processing':
      return 'Fotoğraf yedeği henüz alınmadı; Worker kuyruğu dolduğunda görünecek.';
    default:
      return 'Bu hesap için fotoğraf yedeği tutulmuyor.';
  }
}

/** Kullanıcı sayfasının üstündeki "hesap silinmiş" şeridi. */
export function DeletedAccountNotice({
  userId,
  deletion,
}: {
  userId: string;
  deletion: DeletedAccountInfo;
}) {
  const admin = deletedOrigin(deletion) === 'admin';
  const erased = truthyFlag(deletion.identity_erased);
  const { hasPermission } = useAuth();
  // Yönetici silme listesi süper admin ister (admin_list_deleted_users);
  // yetkisi olmayan yöneticiye ölü bağlantı göstermeyiz.
  const canOpenRecord = admin ? hasPermission('users.manage') : hasPermission('self_deleted.view');
  const avatarNote = avatarArchiveNote(
    deletion.has_archived_avatar,
    deletion.avatar_archive_status,
  );

  return (
    <InfoBanner
      tone={admin ? 'danger' : 'warning'}
      title={admin ? 'Bu hesabı bir yönetici sildi' : 'Kullanıcı hesabını kendisi sildi'}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <p className="muted" style={{ margin: 0 }}>
          {formatDateTime(deletion.deleted_at ?? deletion.requested_at)} tarihinde silindi
          {admin && deletion.deleted_by ? ` · silen: ${deletion.deleted_by}` : ''}
          {deletion.reason ? ` · Gerekçe: ${deletion.reason}` : ''}
          {deletion.provider ? ` · Giriş: ${deletion.provider}` : ''}
        </p>
        <p className="muted" style={{ margin: 0 }}>
          Aşağıdaki kimlik bilgileri arşiv kaydından geldiği için tombstone
          (`deleted_…`) değerleri yerine gerçek ad, e-posta, doğum tarihi ve
          kayıt tarihini gösterir. {avatarNote}
          {deletion.purge_at
            ? ` Mali kayıtların silinmesi: ${formatDateTime(deletion.purge_at)}.`
            : ''}
        </p>
        {erased && (
          <p className="muted" style={{ margin: 0 }}>
            Uyarı: bu kayıt fotoğraf/kimlik arşivi öncesinde silinmiş; yalnızca
            e-posta ve ad kurtarılabilmiş, doğum tarihi gibi alanlar boş kalır.
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canOpenRecord && (
            <Link className="btn subtle" to={deletedRecordPath(userId, deletion)}>
              <Icon name="history" size={14} /> Tam silme kaydını aç
            </Link>
          )}
          {hasPermission('finance.view') && (
            <Link className="btn subtle" to={`/users/${userId}/coins`}>
              <Icon name="finance" size={14} /> Mali rapor
            </Link>
          )}
        </div>
      </div>
    </InfoBanner>
  );
}
