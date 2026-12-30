import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, shortId } from '../lib/format';
import type { Paged } from '../lib/types';
import {
  loadPrivatePhotoOriginal,
  PRIVATE_PHOTO_STATUS_OPTIONS,
  privatePhotoStatusLabel,
  privatePhotoStatusTone,
  type AdminPrivatePhotoDetail,
  type AdminPrivatePhotoRow,
} from '../lib/privatePhotos';

const LIMIT = 20;

type ActionKind = 'delete' | 'feed_hide' | 'feed_show';

type PhotoLike = AdminPrivatePhotoRow | AdminPrivatePhotoDetail;

interface PhotoAction {
  kind: ActionKind;
  photoId: string;
  username: string | null;
  caption: string | null;
}

export function PrivatePhotos() {
  const { hasPermission } = useAuth();
  const canModerate = hasPermission('feed.moderate');
  const canDelete = hasPermission('private_photos.delete');

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const list = useAsync<Paged<AdminPrivatePhotoRow>>(
    () =>
      rpc('admin_list_private_photos', {
        p_status: status || null,
        p_query: debounced.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, offset],
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailNonce, setDetailNonce] = useState(0);
  const detail = useAsync<AdminPrivatePhotoDetail | null>(
    () =>
      detailId
        ? rpc('admin_get_private_photo', { p_photo_id: detailId })
        : Promise.resolve(null),
    [detailId, detailNonce],
  );
  const photo = detail.data && detail.data.id === detailId ? detail.data : null;

  const [original, setOriginal] = useState<{ id: string; url: string } | null>(null);
  const [originalLoading, setOriginalLoading] = useState(false);
  const [originalError, setOriginalError] = useState<string | null>(null);
  const originalUrlRef = useRef<string | null>(null);
  const originalSeqRef = useRef(0);
  const originalUri = original && original.id === detailId ? original.url : null;

  const [action, setAction] = useState<PhotoAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function clearOriginal() {
    originalSeqRef.current += 1;
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = null;
    }
    setOriginal(null);
    setOriginalLoading(false);
    setOriginalError(null);
  }

  useEffect(
    () => () => {
      if (originalUrlRef.current) {
        URL.revokeObjectURL(originalUrlRef.current);
        originalUrlRef.current = null;
      }
    },
    [],
  );

  function openDetail(photoId: string) {
    clearOriginal();
    setDetailId(photoId);
  }

  function closeDetail() {
    if (actionBusy) return;
    if (action) {
      setAction(null);
      return;
    }
    clearOriginal();
    setDetailId(null);
  }

  async function openOriginal() {
    if (!detailId || originalLoading) return;
    const id = detailId;
    const seq = originalSeqRef.current + 1;
    originalSeqRef.current = seq;
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = null;
    }
    setOriginal(null);
    setOriginalError(null);
    setOriginalLoading(true);
    try {
      const url = await loadPrivatePhotoOriginal(id);
      if (seq !== originalSeqRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      originalUrlRef.current = url;
      setOriginal({ id, url });
    } catch (caught) {
      if (seq === originalSeqRef.current) setOriginalError(friendlyError(caught));
    } finally {
      if (seq === originalSeqRef.current) setOriginalLoading(false);
    }
  }

  function startAction(kind: ActionKind, row: PhotoLike) {
    setActionError(null);
    setAction({
      kind,
      photoId: row.id,
      username: 'seller_username' in row ? row.seller_username : row.seller.username,
      caption: row.caption,
    });
  }

  async function applyAction(reason: string) {
    if (!action || actionBusy) return;
    setActionBusy(true);
    setActionError(null);
    try {
      if (action.kind === 'delete') {
        await rpc('admin_delete_private_photo', {
          p_photo_id: action.photoId,
          p_reason: reason,
        });
        setNotice(
          `@${action.username ?? shortId(action.photoId)} ilanı silindi; satıcı, alıcı ve diğer kullanıcılar için erişim kapatıldı. İlan alıcı koleksiyonundan ve satıcı satış listesinden düştü; orijinal arşivde kaldı, açık şikâyetler kapatıldı.`,
        );
      } else {
        const hiding = action.kind === 'feed_hide';
        await rpc('admin_set_private_photo_feed_hidden', {
          p_photo_id: action.photoId,
          p_hidden: hiding,
          p_reason: reason,
        });
        setNotice(
          hiding
            ? 'İlan diğer kullanıcıların Keşfet akışından ve listeden gizlendi; satıcıya bildirim gitmedi, ilan satıcının ekranlarında görünmeye devam ediyor.'
            : 'İlan Keşfet akışında ve listelerde yeniden görünür; satıcıya bildirim gitmedi.',
        );
      }
      const changedId = action.photoId;
      setAction(null);
      list.reload();
      if (detailId === changedId) setDetailNonce((value) => value + 1);
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setActionBusy(false);
    }
  }

  const rows = list.data?.rows ?? [];

  return (
    <>
      <PageHeader
        title="Özel Fotoğraflar"
        subtitle="Özel Koleksiyon ilanlarını ve içeriklerini inceleyin; akış görünürlüğü ve silme kararlarını verin."
        actions={
          <div className="row gap">
            <Link className="btn subtle" to="/reports">
              Şikâyetler
            </Link>
            <Link className="btn subtle" to="/audit">
              Denetim kaydı
            </Link>
          </div>
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="İnceleme ve silme" tone="warning">
        Orijinal içerik yalnızca bu ekrandan, yöneticinin oturum jetonuyla görüntülenir; indirme veya
        paylaşım bağlantısı üretilmez ve içeriği açmak denetim kaydına işlenir. “Akıştan gizle”
        ilanı yalnızca diğer kullanıcıların Keşfet akışından ve özel fotoğraf listesinden düşürür;
        satıcıya bildirim gitmez, ilan satıcıda görünmeye devam eder. “İlanı sil” ise ilanı satıcı,
        alıcı ve diğer tüm kullanıcılar için erişime kapatır (status: kaldırıldı); ilan alıcının
        koleksiyonundan ve satıcının satış listesinden düşer, davet bağlantıları çalışmaz, ilana ait
        açık şikâyetleri kapatır; orijinal dosya arşivde kalır ve satıcıya bildirim gönderilmez. Silme
        için ayrı <code>private_photos.delete</code> izni gerekir; izin, Ayarlar → Yöneticiler
        bölümünden yöneticilere ayrıca verilebilir veya kaldırılabilir. Tüm kararlar gerekçesiyle
        birlikte <Link to="/audit">denetim kaydına</Link> yazılır.
      </InfoBanner>

      <Card title="Özel Koleksiyon ilanları">
        <div className="inline-filters" style={{ marginBottom: 12 }}>
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            {PRIVATE_PHOTO_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Satıcı, alıcı, başlık veya ilan ID ara…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
        </div>

        {list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : null}
        {list.loading && !list.data && <Loading />}
        {!list.loading && list.data && rows.length === 0 && !list.error && (
          <Empty
            title="Özel fotoğraf ilanı yok"
            hint={
              search.trim() || status
                ? 'Arama veya filtreyle eşleşen ilan bulunamadı.'
                : 'Kullanıcılar özel fotoğraf ilanı açtığında burada listelenir.'
            }
          />
        )}

        {rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Önizleme</th>
                    <th>İlan</th>
                    <th>Satıcı</th>
                    <th>Alıcı</th>
                    <th>Durum</th>
                    <th>Fiyat</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <button
                          type="button"
                          className="thumb-button private-photo-thumb"
                          title="İlanı incele"
                          aria-label={`@${row.seller_username ?? row.seller_id} ilanını incele`}
                          onClick={() => openDetail(row.id)}
                        >
                          {row.preview_url ? (
                            <>
                              <img src={row.preview_url} alt="" />
                              <span className="lock" aria-hidden="true">
                                <Icon name="lock" size={11} />
                              </span>
                            </>
                          ) : (
                            <span className="no-preview">—</span>
                          )}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="link-btn mono"
                          onClick={() => openDetail(row.id)}
                        >
                          {shortId(row.id)}
                        </button>
                        <div className="muted small clamp">{row.caption?.trim() || 'Başlık yok'}</div>
                      </td>
                      <td>
                        <Link to={`/users/${row.seller_id}`}>
                          @{row.seller_username ?? shortId(row.seller_id)}
                        </Link>
                        {row.seller_verified ? (
                          <div className="small">
                            <Badge tone="blue">Doğrulanmış</Badge>
                          </div>
                        ) : null}
                      </td>
                      <td>
                        {row.buyer_id ? (
                          <Link to={`/users/${row.buyer_id}`}>
                            @{row.buyer_username ?? shortId(row.buyer_id)}
                          </Link>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <div className="row gap">
                          <Badge tone={privatePhotoStatusTone(row.status)}>
                            {privatePhotoStatusLabel(row.status)}
                          </Badge>
                          {row.open_reports > 0 ? (
                            <Badge tone="red">{row.open_reports} açık şikâyet</Badge>
                          ) : row.report_count > 0 ? (
                            <Badge tone="amber">{row.report_count} şikâyet</Badge>
                          ) : null}
                          {row.feed_hidden ? <Badge tone="amber">Akışta gizli</Badge> : null}
                          {row.screenshot_attempts > 0 ? (
                            <Badge tone="slate">{row.screenshot_attempts} görüntü denemesi</Badge>
                          ) : null}
                          {!row.has_original ? <Badge tone="gray">Orijinal yok</Badge> : null}
                        </div>
                      </td>
                      <td>{formatNumber(row.price_coins)} coin</td>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td className="right">
                        <div className="row gap end">
                          <button
                            type="button"
                            className="btn tiny"
                            onClick={() => openDetail(row.id)}
                          >
                            İncele
                          </button>
                          {canDelete && row.status !== 'removed' ? (
                            <button
                              type="button"
                              className="btn tiny danger"
                              onClick={() => startAction('delete', row)}
                            >
                              İlanı sil
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager
              total={list.data?.total ?? 0}
              limit={list.data?.limit ?? LIMIT}
              offset={list.data?.offset ?? offset}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(detailId)}
        title={photo ? `Özel Fotoğraf İlanı ${shortId(photo.id)}` : 'Özel Fotoğraf İlanı'}
        subtitle={
          photo
            ? `@${photo.seller.username ?? shortId(photo.seller_id)} · ${formatDateTime(photo.created_at)}`
            : undefined
        }
        onClose={closeDetail}
        wide
        footer={
          photo ? (
            <div className="row gap end">
              {canModerate &&
                (photo.feed_hidden ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startAction('feed_show', photo)}
                  >
                    Akışta göster
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startAction('feed_hide', photo)}
                  >
                    Akıştan gizle
                  </button>
                ))}
              {canDelete && photo.status !== 'removed' ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => startAction('delete', photo)}
                >
                  İlanı sil
                </button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {(detail.loading || Boolean(detailId)) && !photo && !detail.error && (
          <Loading label="İlan detayı yükleniyor…" />
        )}
        {detail.error && !photo ? (
          <ErrorBox
            error={detail.error}
            onRetry={() => setDetailNonce((value) => value + 1)}
          />
        ) : null}
        {photo ? (
          <>
            <KeyValue
              rows={[
                [
                  'Satıcı',
                  <Link to={`/users/${photo.seller_id}`}>
                    @{photo.seller.username ?? shortId(photo.seller_id)}
                  </Link>,
                ],
                ['Satıcı durumu', photo.seller.account_status ?? '—'],
                [
                  'Alıcı',
                  photo.buyer_id ? (
                    <Link to={`/users/${photo.buyer_id}`}>
                      @{photo.buyer_username ?? shortId(photo.buyer_id)}
                    </Link>
                  ) : (
                    '—'
                  ),
                ],
                [
                  'İlan durumu',
                  <Badge tone={privatePhotoStatusTone(photo.status)}>
                    {privatePhotoStatusLabel(photo.status)}
                  </Badge>,
                ],
                ['Fiyat', `${formatNumber(photo.price_coins)} coin`],
                [
                  'Satış payı',
                  photo.purchase
                    ? `${formatNumber(photo.purchase.seller_coins)} satıcı / ${formatNumber(
                        photo.purchase.commission_coins,
                      )} komisyon`
                    : 'Satış kaydı yok',
                ],
                ['Oluşturulma', formatDateTime(photo.created_at)],
                ['Satıldığı tarih', formatDateTime(photo.sold_at)],
                ['Kaldırılma', formatDateTime(photo.removed_at)],
                ['Kaldırma gerekçesi', photo.removal_reason ?? '—'],
                [
                  'Akış görünürlüğü',
                  photo.feed_hidden
                    ? `${photo.feed_hidden_at ? formatDateTime(photo.feed_hidden_at) : '—'} · ${
                        photo.feed_hidden_reason ?? '—'
                      }`
                    : 'Akışta görünür',
                ],
                [
                  'Şikâyetler',
                  `${photo.report_count} toplam · ${
                    photo.reports.filter(
                      (item) => item.status === 'open' || item.status === 'reviewing',
                    ).length
                  } açık`,
                ],
                ['Orijinal', photo.has_original ? photo.content_type : 'Arşivde yok'],
              ]}
            />

            <h4>Başlık</h4>
            <p className="pre-wrap">{photo.caption?.trim() || 'Başlık yazılmamış.'}</p>

            <h4>Orijinal içerik</h4>
            {photo.has_original ? (
              <>
                <div className="row gap" style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={originalLoading}
                    onClick={() => void openOriginal()}
                  >
                    {originalLoading
                      ? 'Yükleniyor…'
                      : originalUri
                        ? 'Orijinali yenile'
                        : 'Orijinali görüntüle'}
                  </button>
                  <span className="muted small">
                    Yalnızca yetkili görüntüleme; indirme, paylaşım ve ekran görüntüsü yasaktır.
                    İçerik yalnızca ekran üzerinde gösterilir.
                  </span>
                </div>
                {originalError ? <div className="alert error">{originalError}</div> : null}
                {originalUri ? (
                  <div
                    className="private-photo-original"
                    onContextMenu={(event) => event.preventDefault()}
                  >
                    <img
                      src={originalUri}
                      alt="Özel fotoğraf orijinali"
                      draggable={false}
                      onContextMenu={(event) => event.preventDefault()}
                      onDragStart={(event) => event.preventDefault()}
                    />
                    <span className="private-photo-original-watermark" aria-hidden="true">
                      SİGO · yetkili inceleme · ekran görüntüsü yasaktır
                    </span>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="muted">Bu ilanın orijinali arşivde bulunmuyor.</p>
            )}

            <h4>Şikâyetler ({photo.reports.length})</h4>
            {photo.reports.length === 0 ? (
              <p className="muted">Bu ilana ait şikâyet kaydı yok.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Durum</th>
                      <th>Neden</th>
                      <th>Bildiren</th>
                      <th>Detay</th>
                      <th>Sonuç</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {photo.reports.map((report) => (
                      <tr key={report.id}>
                        <td>{report.status}</td>
                        <td>{report.reason ?? '—'}</td>
                        <td>@{report.reporter_username ?? '—'}</td>
                        <td className="clamp">{report.details ?? '—'}</td>
                        <td className="clamp">{report.resolution ?? '—'}</td>
                        <td>{formatDateTime(report.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h4>Ekran görüntüsü denemeleri ({photo.screenshot_attempts.length})</h4>
            {photo.screenshot_attempts.length === 0 ? (
              <p className="muted">Bu ilanın içeriği görüntülemeye çalışılmamış.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kullanıcı</th>
                      <th>Hedef</th>
                      <th>Yüzey</th>
                      <th>Platform</th>
                      <th>Koruma</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {photo.screenshot_attempts.map((attempt) => (
                      <tr key={attempt.id}>
                        <td>@{attempt.username ?? '—'}</td>
                        <td>@{attempt.target_username ?? '—'}</td>
                        <td>{attempt.surface}</td>
                        <td>{attempt.platform}</td>
                        <td>{attempt.protection_state}</td>
                        <td>{formatDateTime(attempt.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </Modal>

      <ReasonModal
        open={Boolean(action)}
        title={
          action?.kind === 'delete'
            ? 'Özel fotoğraf ilanını sil'
            : action?.kind === 'feed_hide'
              ? 'İlanı akıştan ve listeden gizle'
              : 'İlanı akışta göster'
        }
        description={
          action
            ? `${
                action.username
                  ? `@${action.username} · ${shortId(action.photoId)} · `
                  : `${shortId(action.photoId)} · `
              }${
                action.kind === 'delete'
                  ? 'İlan satıcı, alıcı ve diğer tüm kullanıcılar için erişime kapanır; ilan alıcı koleksiyonundan ve satıcı satış listesinden düşer, açık şikâyetler “İçerik kaldırıldı” sonucuyla kapatılır. Orijinal dosya arşivde kalır, satıcıya bildirim gitmez.'
                  : action.kind === 'feed_hide'
                    ? 'İlan diğer kullanıcıların Keşfet akışından ve özel fotoğraf listesinden düşer; satıcıya bildirim gitmez, ilan satıcıda görünmeye devam eder.'
                    : 'İlan Keşfet akışında ve listelerde yeniden görünür; satıcıya bildirim gitmez.'
              }`
            : undefined
        }
        confirmLabel={action?.kind === 'delete' ? 'İlanı sil' : 'Uygula'}
        danger={action?.kind === 'delete'}
        busy={actionBusy}
        error={actionError}
        reasonPlaceholder={
          action?.kind === 'delete'
            ? 'Silme nedenini yazın (ör. kural ihlali, şikâyet kararı)…'
            : 'İşlemin nedenini yazın…'
        }
        onCancel={() => {
          if (!actionBusy) setAction(null);
        }}
        onConfirm={(reason) => void applyAction(reason)}
      />
    </>
  );
}
