import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import { DeletedAvatar } from '../components/DeletedAccount';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  JsonBlock,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatMoneyMinor, formatNumber, relativeTime, shortId } from '../lib/format';

interface ArchiveRow {
  id: string;
  user_id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  reason: string;
  deleted_by: string;
  deleted_by_username: string | null;
  media_status: 'pending' | 'ready' | 'failed';
  media_error: string | null;
  restore_status: 'none' | 'restoring' | 'restore_failed';
  purging_at: string | null;
  created_at: string;
  row_counts: Record<string, number>;
}

interface ArchiveDetail extends ArchiveRow {
  profile: {
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    bio: string | null;
    country_code: string | null;
    avatar_url: string | null;
    created_at: string | null;
    discoverable: boolean | null;
  };
  coin_wallet: {
    purchased_coins: number;
    bonus_coins: number;
    spent_coins: number;
  } | null;
  earnings_wallet: {
    pending_minor: number;
    available_minor: number;
    withdrawn_minor: number;
  } | null;
  payout_methods_count: number;
}

type ActionKind = 'restore' | 'purge';

const LIMIT = 25;

function mediaBadge(row: ArchiveRow) {
  if (row.restore_status === 'restoring') return <Badge tone="violet">Geri yükleniyor</Badge>;
  if (row.purging_at) return <Badge tone="amber">Temizleniyor</Badge>;
  if (row.media_status === 'ready') return <Badge tone="green">Arşiv hazır</Badge>;
  if (row.media_status === 'failed') return <Badge tone="red">Medya hatası</Badge>;
  return <Badge tone="amber">Medya arşivleniyor</Badge>;
}

export function DeletedUsers() {
  const [params] = useSearchParams();
  /** Kullanıcı sayfasından `?u=<kullanıcı id>` ile doğrudan kayda gelinebilir. */
  const [search, setSearch] = useState(() => params.get('u') ?? params.get('q') ?? '');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<{ rows: ArchiveRow[]; total: number }>(
    () =>
      rpc('admin_list_deleted_users', {
        p_search: debounced || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, offset],
  );

  const [detail, setDetail] = useState<ArchiveDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);

  const [action, setAction] = useState<{ kind: ActionKind; row: ArchiveRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);

  async function openDetail(row: ArchiveRow) {
    setDetailBusy(true);
    setDetailError(null);
    setDetail({
      ...row,
      profile: {
        username: row.username,
        first_name: null,
        last_name: null,
        bio: null,
        country_code: null,
        avatar_url: row.avatar_url,
        created_at: null,
        discoverable: null,
      },
      coin_wallet: null,
      earnings_wallet: null,
      payout_methods_count: 0,
    });
    try {
      const full = await rpc<ArchiveDetail>('admin_get_deleted_user', {
        p_archive_id: row.id,
      });
      setDetail(full);
    } catch (caught) {
      setDetailError(friendlyError(caught));
    } finally {
      setDetailBusy(false);
    }
  }

  /**
   * `?u=` derin bağlantısı: liste kullanıcının tam kimliğiyle (user_id)
   * arandığında tek sonuç döner; kaydı kendiliğinden açar.
   */
  const [deepLinkDone, setDeepLinkDone] = useState(false);
  useEffect(() => {
    const wanted = params.get('u');
    if (!wanted || deepLinkDone || detail) return;
    const hit = (data?.rows ?? []).find((row) => row.user_id === wanted);
    if (hit) {
      setDeepLinkDone(true);
      void openDetail(hit);
    }
  }, [params, data, detail, deepLinkDone]);

  async function runAction(reason: string) {    if (!action) return;
    setBusy(true);
    setActionError(null);
    try {
      if (action.kind === 'restore') {
        await rpc('admin_restore_deleted_user', {
          p_archive_id: action.row.id,
          p_reason: reason,
        });
        setNotice(
          'Kullanıcı geri yüklendi. E-posta, profil, içerik ve bakiyeler geri getirildi; medya arşivden kopyalanıyor.',
        );
      } else {
        await rpc('admin_purge_deleted_user', {
          p_archive_id: action.row.id,
          p_reason: reason,
        });
        setNotice(
          'Kalıcı temizlik başlatıldı. Arşivdeki tüm kişisel veri ve medya silinecek; işlem geri alınamaz.',
        );
      }
      setAction(null);
      setDetail(null);
      setOffset(0);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function retryMedia(row: ArchiveRow) {
    setRetrying(row.id);
    setNotice(null);
    try {
      await rpc('admin_retry_media_job', { p_archive_id: row.id });
      setNotice('Medya işi yeniden kuyruğa alındı.');
      reload();
    } catch (caught) {
      setNotice(friendlyError(caught));
    } finally {
      setRetrying(null);
    }
  }

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;

  return (
    <>
      <PageHeader
        title="Silinen Kullanıcılar"
        subtitle="Yalnızca süper admin erişir. Canlı sistemde kimlik kalmaz; kurtarma arşivi burada tutulur."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
        }
      />

      <div className="alert info">
        Silme işlemi kullanıcının e-postasını, profilini, içeriğini, cihazlarını, KYC belgelerini ve
        medyasını canlı sistemden kaldırır. Karşı tarafın sohbet/çağrı kayıtları anonim kabukla korunur.
        Arşiv, siz kalıcı olarak temizleyene kadar yalnızca bu ekranda görünür.
      </div>

      {notice && <div className="alert success">{notice}</div>}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder="E-posta, kullanıcı adı, ad veya ID ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <span className="muted small">{total} arşiv kaydı</span>
        </div>

        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}

        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>E-posta</th>
                    <th>Silme nedeni</th>
                    <th>Silen</th>
                    <th>Medya</th>
                    <th>Silinme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const ready = row.media_status === 'ready';
                    const actionBusy = row.restore_status === 'restoring' || !!row.purging_at;
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="user-cell">
                            <DeletedAvatar
                              size="small"
                              userId={row.user_id}
                              avatarUrl={row.avatar_url}
                              name={row.display_name || row.username || row.user_id}
                              deleted={false}
                            />
                            <div>
                              <strong>{row.display_name || row.username || 'Silinmiş kullanıcı'}</strong>
                              <small className="mono">{shortId(row.user_id)}</small>
                              <small className="block">
                                <Link
                                  className="muted"
                                  to={`/users/${row.user_id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  kullanıcı sayfası
                                </Link>
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>{row.email || <span className="muted">—</span>}</td>
                        <td className="clip" title={row.reason}>
                          {row.reason}
                        </td>
                        <td>
                          @{row.deleted_by_username || shortId(row.deleted_by)}
                          <br />
                          <small className="muted">{formatDateTime(row.created_at)}</small>
                        </td>
                        <td>
                          {mediaBadge(row)}
                          {row.media_error && (
                            <div className="muted small" title={row.media_error}>
                              {row.media_error.slice(0, 60)}
                            </div>
                          )}
                        </td>
                        <td title={formatDateTime(row.created_at)}>{relativeTime(row.created_at)}</td>
                        <td className="right">
                          <div className="row gap tiny-actions">
                            <button className="btn tiny subtle" onClick={() => void openDetail(row)}>
                              Detay
                            </button>
                            {row.media_status === 'failed' && (
                              <button
                                className="btn tiny"
                                disabled={retrying === row.id}
                                onClick={() => void retryMedia(row)}
                              >
                                {retrying === row.id ? '…' : 'Yeniden dene'}
                              </button>
                            )}
                            <button
                              className="btn tiny primary"
                              disabled={!ready || actionBusy}
                              onClick={() => {
                                setActionError(null);
                                setAction({ kind: 'restore', row });
                              }}
                            >
                              Geri yükle
                            </button>
                            <button
                              className="btn tiny danger"
                              disabled={!ready || actionBusy}
                              onClick={() => {
                                setActionError(null);
                                setAction({ kind: 'purge', row });
                              }}
                            >
                              Kalıcı sil
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <Empty
                title="Silinmiş kullanıcı yok"
                hint="Süper admin bir kullanıcıyı sildiğinde arşiv kaydı burada görünür."
              />
            ) : (
              <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      <Modal
        open={!!detail}
        title="Kurtarma arşivi"
        subtitle={detail ? `${detail.display_name || detail.username || 'Kullanıcı'} · ${detail.email || 'e-posta yok'}` : ''}
        onClose={() => setDetail(null)}
        wide
        footer={
          <div className="row gap end">
            {detail && (
              <Link
                className="btn subtle"
                to={`/users/${detail.user_id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Kullanıcı sayfası
              </Link>
            )}
            <button className="btn subtle" onClick={() => setDetail(null)}>
              Kapat
            </button>
            {detail && detail.media_status === 'failed' && (
              <button className="btn" onClick={() => void retryMedia(detail)}>
                Medyayı yeniden dene
              </button>
            )}
            {detail && (
              <button
                className="btn primary"
                disabled={detail.media_status !== 'ready' || !!detail.purging_at || detail.restore_status === 'restoring'}
                onClick={() => {
                  setActionError(null);
                  setAction({ kind: 'restore', row: detail });
                }}
              >
                Geri yükle
              </button>
            )}
            {detail && (
              <button
                className="btn danger"
                disabled={detail.media_status !== 'ready' || !!detail.purging_at || detail.restore_status === 'restoring'}
                onClick={() => {
                  setActionError(null);
                  setAction({ kind: 'purge', row: detail });
                }}
              >
                Kalıcı sil
              </button>
            )}
          </div>
        }
      >
        {detailBusy && <Loading label="Arşiv yükleniyor…" />}
        {detailError && <div className="alert error">{detailError}</div>}
        {detail && (
          <div className="stack">
            <div className="profile-head">
              <DeletedAvatar
                userId={detail.user_id}
                avatarUrl={detail.profile.avatar_url ?? detail.avatar_url}
                name={detail.display_name || detail.username || detail.user_id}
                deleted
              />
              <div>
                <strong>{detail.display_name || detail.username || 'Silinmiş kullanıcı'}</strong>
                <p className="muted" style={{ margin: 0 }}>
                  {detail.email || 'e-posta yok'}
                  {detail.profile.username ? ` · @${detail.profile.username}` : ''}
                  {detail.profile.created_at
                    ? ` · Kayıt: ${formatDateTime(detail.profile.created_at)}`
                    : ''}
                </p>
              </div>
            </div>
            <KeyValue
              rows={[
                ['Kullanıcı ID', <span className="mono">{detail.user_id}</span>],
                ['Kullanıcı adı', detail.profile.username || '—'],
                ['Ad soyad', [detail.profile.first_name, detail.profile.last_name].filter(Boolean).join(' ') || '—'],
                ['E-posta', detail.email || '—'],
                ['Ülke', detail.profile.country_code || '—'],
                ['Kayıt', formatDateTime(detail.profile.created_at)],
                ['Silinme', formatDateTime(detail.created_at)],
                ['Silen', `@${detail.deleted_by_username || shortId(detail.deleted_by)}`],
                ['Gerekçe', detail.reason],
                ['Medya', mediaBadge(detail)],
                ['Geri yükleme', detail.restore_status === 'restore_failed' ? 'Kısmi hata' : detail.restore_status === 'restoring' ? 'Sürüyor' : 'Yok'],
              ]}
            />

            <div className="stats-grid tight">
              <div className="stat">
                <span className="stat-label">Coin bakiyesi</span>
                <strong>{formatNumber((detail.coin_wallet?.purchased_coins ?? 0) + (detail.coin_wallet?.bonus_coins ?? 0))}</strong>
                <small className="muted">
                  Satın alınmış {formatNumber(detail.coin_wallet?.purchased_coins ?? 0)} · Bonus{' '}
                  {formatNumber(detail.coin_wallet?.bonus_coins ?? 0)}
                </small>
              </div>
              <div className="stat">
                <span className="stat-label">Çekilebilir kazanç</span>
                <strong>{formatMoneyMinor(detail.earnings_wallet?.available_minor ?? 0)}</strong>
                <small className="muted">
                  Bekleyen {formatMoneyMinor(detail.earnings_wallet?.pending_minor ?? 0)}
                </small>
              </div>
              <div className="stat">
                <span className="stat-label">Ödeme yöntemi</span>
                <strong>{detail.payout_methods_count}</strong>
                <small className="muted">Arşivde saklanır</small>
              </div>
            </div>

            {detail.profile.bio && <p className="muted">{detail.profile.bio}</p>}

            <div>
              <h3>Arşiv satırları</h3>
              <JsonBlock value={detail.row_counts} />
            </div>

            <div className="alert warn">
              Geri yükleme kimliği, e-postayı, profili, içerikleri, cihazları ve cüzdan bakiyelerini
              geri getirir. Finansal defter geçmişi canlı sistemde yeniden oluşturulmaz; ham arşiv
              kaydı kalıcı silmeye kadar burada saklanır.
            </div>
          </div>
        )}
      </Modal>

      <ReasonModal
        open={!!action}
        title={action?.kind === 'restore' ? 'Kullanıcıyı geri yükle' : 'Arşivi kalıcı sil'}
        description={
          action?.kind === 'restore'
            ? `${action.row.email || action.row.username || 'Kullanıcı'} yeniden aktif edilecek. Aynı e-posta başka hesapta kullanılıyorsa işlem reddedilir.`
            : `${action?.row.email || action?.row.username || 'Kullanıcı'} için saklanan profil, e-posta, medya ve tüm arşiv kalıcı olarak silinecek. Bu işlem geri alınamaz.`
        }
        confirmLabel={action?.kind === 'restore' ? 'Geri yükle' : 'Kalıcı olarak sil'}
        danger={action?.kind === 'purge'}
        reasonRequired
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) setAction(null);
        }}
        onConfirm={(reason) => void runAction(reason)}
      />
    </>
  );
}
