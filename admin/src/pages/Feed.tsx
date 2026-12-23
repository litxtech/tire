import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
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
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, shortId } from '../lib/format';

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

interface FeedSettings {
  enabled: boolean;
  max_photos: number;
  max_image_bytes: number;
  max_video_bytes: number;
  max_video_seconds: number;
  max_caption_length: number;
  max_comment_length: number;
  preview_seconds: number;
  updated_at: string | null;
  updated_by: string | null;
}

interface Overview {
  settings: FeedSettings;
  counts: {
    visible: number;
    under_review: number;
    removed: number;
    posts_7d: number;
    reports_open: number;
    reports_total: number;
    pending_friend_requests: number;
  };
}

interface MediaItem {
  kind: string;
  url: string;
  thumb_url: string | null;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
}

interface PostRow {
  id: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  caption: string | null;
  status: string;
  review_safe: boolean;
  report_count: number;
  created_at: string;
  removed_at: string | null;
  removal_reason: string | null;
  feed_hidden: boolean;
  feed_hidden_at: string | null;
  feed_hidden_reason: string | null;
  like_count: number;
  comment_count: number;
  media_count: number;
  media: MediaItem[];
}

interface PostReport {
  id: string;
  reporter_id: string;
  reporter_username: string | null;
  reason: string;
  details: string | null;
  status: string;
  content_type: string;
  created_at: string;
}

interface PostDetail extends PostRow {
  account_status: string | null;
  reports: PostReport[];
}

interface PostPage {
  items: PostRow[];
  next_cursor: { created_at: string; id: string } | null;
}

interface SettingsDraft {
  enabled: boolean;
  maxPhotos: string;
  maxImageMb: string;
  maxVideoMb: string;
  maxVideoSeconds: string;
  maxCaptionLength: string;
  maxCommentLength: string;
  previewSeconds: string;
}

const STATUS_OPTIONS = [
  { value: '', label: 'Tüm durumlar' },
  { value: 'visible', label: 'Yayında' },
  { value: 'under_review', label: 'İncelemede' },
  { value: 'removed', label: 'Gizlendi' },
  { value: 'feed_hidden', label: 'Akışta gizli' },
  { value: 'deleted', label: 'Silindi' },
];

const STATUS_META: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' }> = {
  visible: { label: 'Yayında', tone: 'green' },
  under_review: { label: 'İncelemede', tone: 'amber' },
  removed: { label: 'Gizlendi', tone: 'red' },
  deleted: { label: 'Silindi', tone: 'gray' },
};

function draftFrom(settings: FeedSettings): SettingsDraft {
  return {
    enabled: settings.enabled,
    maxPhotos: String(settings.max_photos),
    maxImageMb: String(Math.round(settings.max_image_bytes / (1024 * 1024))),
    maxVideoMb: String(Math.round(settings.max_video_bytes / (1024 * 1024))),
    maxVideoSeconds: String(settings.max_video_seconds),
    maxCaptionLength: String(settings.max_caption_length),
    maxCommentLength: String(settings.max_comment_length),
    previewSeconds: String(settings.preview_seconds),
  };
}

export function Feed() {
  const { hasPermission } = useAuth();
  const canModerate = hasPermission('feed.moderate');
  const canManage = hasPermission('feed.manage');
  const canManageUsers = hasPermission('users.manage');

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);

  const [rows, setRows] = useState<PostRow[]>([]);
  const [cursor, setCursor] = useState<{ created_at: string; id: string } | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [listMore, setListMore] = useState(false);
  const [listError, setListError] = useState<unknown>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown>(null);

  const [action, setAction] = useState<{
    kind: 'remove' | 'restore' | 'review' | 'safe' | 'unsafe' | 'feed_hide' | 'feed_show';
    post: PostRow;
  } | null>(null);
  const [userAction, setUserAction] = useState<{
    kind: 'restrict' | 'suspend';
    userId: string;
    username: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<SettingsDraft | null>(null);

  const overview = useAsync<Overview>(() => rpc('admin_feed_overview'), [reloadNonce]);
  const settings = overview.data?.settings ?? null;

  useEffect(() => {
    if (settings && !draft) setDraft(draftFrom(settings));
  }, [settings, draft]);

  const loadPage = useCallback(
    async (append: boolean, nextCursor: { created_at: string; id: string } | null) => {
      if (append) setListMore(true);
      else setListLoading(true);
      setListError(null);
      try {
        const page = (await rpc('admin_list_feed_posts', {
          p_status: status || null,
          p_search: debounced || null,
          p_cursor: append ? (nextCursor?.created_at ?? null) : null,
          p_cursor_id: append ? (nextCursor?.id ?? null) : null,
          p_limit: 30,
        })) as PostPage;
        setRows((prev) => (append ? [...prev, ...page.items] : page.items));
        setCursor(page.next_cursor);
        setHasMore(Boolean(page.next_cursor));
      } catch (caught) {
        setListError(caught);
      } finally {
        setListLoading(false);
        setListMore(false);
      }
    },
    [status, debounced]
  );

  useEffect(() => {
    void loadPage(false, null);
  }, [loadPage, reloadNonce]);

  async function openDetail(id: string) {
    setDetailId(id);
    setDetail(null);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = (await rpc('admin_feed_post_detail', { p_post_id: id })) as PostDetail;
      setDetail(data);
    } catch (caught) {
      setDetailError(caught);
    } finally {
      setDetailLoading(false);
    }
  }

  function refreshAll() {
    setReloadNonce((value) => value + 1);
    if (detailId) void openDetail(detailId);
  }

  async function applyStatus(reason: string) {
    if (!action) return;
    setBusy(true);
    setActionError(null);
    try {
      if (action.kind === 'feed_hide' || action.kind === 'feed_show') {
        await rpc('admin_set_feed_post_feed_hidden', {
          p_post_id: action.post.id,
          p_hidden: action.kind === 'feed_hide',
          p_reason: reason || null,
        });
        setNotice(
          action.kind === 'feed_hide'
            ? 'Gönderi akıştan ve listelerden gizlendi; kullanıcıya bildirim gönderilmedi, profilden kalkmadı.'
            : 'Gönderi akışta ve listelerde yeniden görünür.'
        );
      } else if (action.kind === 'safe' || action.kind === 'unsafe') {
        await rpc('admin_set_feed_post_review_safe', {
          p_post_id: action.post.id,
          p_review_safe: action.kind === 'safe',
          p_reason: reason || null,
        });
        setNotice(
          action.kind === 'safe'
            ? 'Gönderi inceleme güvenli işaretlendi; güvenli hesapta görünür.'
            : 'Gönderinin inceleme güvenli işareti kaldırıldı.'
        );
      } else {
        await rpc('admin_set_feed_post_status', {
          p_post_id: action.post.id,
          p_action: action.kind,
          p_reason: reason || null,
        });
        setNotice(
          action.kind === 'remove'
            ? 'Gönderi herkesten gizlendi; kullanıcıya bildirim gönderilmedi.'
            : action.kind === 'restore'
              ? 'Gönderi yeniden yayına alındı.'
              : 'Gönderi incelemeye alındı.'
        );
      }
      setAction(null);
      refreshAll();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function applyUserStatus(reason: string) {
    if (!userAction) return;
    setBusy(true);
    setActionError(null);
    const banning = userAction.kind === 'suspend';
    try {
      if (banning) {
        // Yasak admin_ban_user ile uygulanır: süre, oturum iptali ve kullanıcıya bildirim.
        await rpc('admin_ban_user', {
          p_user_id: userAction.userId,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: reason,
        });
      } else {
        await rpc('admin_set_user_status', {
          p_user_id: userAction.userId,
          p_status: 'restricted',
          p_reason: reason,
        });
      }
      setNotice(
        banning
          ? `@${userAction.username} hesabı ${banMode === 'timed' ? `${banDurationLabel(banHours)} süreyle` : 'kalıcı olarak'} yasaklandı; kullanıcıya bildirim gönderildi.`
          : `@${userAction.username} hesabı geçici olarak kısıtlandı.`
      );
      setUserAction(null);
      refreshAll();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  function saveSettings(reason: string) {
    if (!draft) return;
    const payload = {
      p_enabled: draft.enabled,
      p_max_photos: Number(draft.maxPhotos),
      p_max_image_bytes: Math.round(Number(draft.maxImageMb) * 1024 * 1024),
      p_max_video_bytes: Math.round(Number(draft.maxVideoMb) * 1024 * 1024),
      p_max_video_seconds: Number(draft.maxVideoSeconds),
      p_max_caption_length: Number(draft.maxCaptionLength),
      p_max_comment_length: Number(draft.maxCommentLength),
      p_preview_seconds: Number(draft.previewSeconds),
      p_reason: reason,
    };
    setBusy(true);
    setActionError(null);
    rpc('admin_update_feed_settings', payload)
      .then(() => {
        setSettingsOpen(false);
        setNotice('Keşfet ayarları güncellendi ve denetim kaydına yazıldı.');
        setDraft(null);
        overview.reload();
      })
      .catch((caught) => setActionError(friendlyError(caught)))
      .finally(() => setBusy(false));
  }

  return (
    <>
      <PageHeader
        title="Keşfet ve Gönderiler"
        subtitle="18+ paylaşım akışı, medya limitleri, içerik şikâyetleri ve moderasyon işlemleri."
        actions={
          <div className="row gap">
            <Link className="btn subtle" to="/reports">
              İçerik şikâyetleri
            </Link>
            <Link className="btn subtle" to="/audit">
              Moderasyon geçmişi
            </Link>
          </div>
        }
      />

      {notice && <div className="alert success">{notice}</div>}
      {overview.error && <ErrorBox error={overview.error} onRetry={overview.reload} />}
      {overview.loading && !overview.data && <Loading />}

      {overview.data && (
        <div className="stats-grid">
          <Stat label="Yayında" value={overview.data.counts.visible} tone="positive" />
          <Stat label="İncelemede" value={overview.data.counts.under_review} tone="warning" />
          <Stat label="Kaldırılan" value={overview.data.counts.removed} tone="danger" />
          <Stat label="Son 7 gün" value={overview.data.counts.posts_7d} />
          <Stat
            label="Açık içerik şikâyeti"
            value={overview.data.counts.reports_open}
            tone="warning"
            hint={`Toplam ${overview.data.counts.reports_total}`}
          />
          <Stat label="Bekleyen arkadaşlık" value={overview.data.counts.pending_friend_requests} />
        </div>
      )}

      <InfoBanner title="Moderasyon akışı" tone="info">
        Şikâyetler gönderiyi otomatik olarak gizlemez. İçerik yalnızca yönetici kararıyla
        herkesten gizlenir; gizleme ve geri yükleme işlemleri gerekçesiyle birlikte{' '}
        <Link to="/audit">denetim kaydına</Link> yazılır, kullanıcıya bildirim gönderilmez.
        “Akış ve listeden gizle” işlemi gönderiyi yalnızca akış ve listelerden düşürür; kullanıcıya
        bildirim gitmez, gönderi profilden kalkmaz. “Herkesten gizle” ise gönderiyi herkesten
        (sahibi dahil) gizler. Şikâyet kararları{' '}
        <Link to="/reports">Şikâyetler</Link> sayfasındaki içerik kartından verilir. Açık cinsel içerik
        dağıtımı mağaza politikaları gereği ürün kapsamı dışındadır; bu tür içerik incelendikten
        sonra kaldırılır.
      </InfoBanner>

      {settings && draft && (
        <Card
          title="Akış ayarları"
          actions={
            canManage ? (
              <div className="row gap">
                <button
                  className="btn subtle"
                  onClick={() => setDraft(draftFrom(settings))}
                  disabled={busy}
                >
                  Sıfırla
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    setActionError(null);
                    setSettingsOpen(true);
                  }}
                  disabled={busy}
                >
                  Kaydet
                </button>
              </div>
            ) : undefined
          }
        >
          <div className="form-grid">
            <Field label="Paylaşım açık">
              <label className="row gap">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  disabled={!canManage}
                  onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
                />
                <span>{draft.enabled ? 'Açık' : 'Kapalı'}</span>
              </label>
            </Field>
            <Field label="Maks. fotoğraf">
              <input
                className="input"
                type="number"
                min={1}
                max={20}
                value={draft.maxPhotos}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxPhotos: event.target.value })}
              />
            </Field>
            <Field label="Maks. fotoğraf boyutu (MB)">
              <input
                className="input"
                type="number"
                min={1}
                max={20}
                value={draft.maxImageMb}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxImageMb: event.target.value })}
              />
            </Field>
            <Field label="Maks. video boyutu (MB)">
              <input
                className="input"
                type="number"
                min={1}
                max={200}
                value={draft.maxVideoMb}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxVideoMb: event.target.value })}
              />
            </Field>
            <Field label="Maks. video süresi (sn)">
              <input
                className="input"
                type="number"
                min={5}
                max={600}
                value={draft.maxVideoSeconds}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxVideoSeconds: event.target.value })}
              />
            </Field>
            <Field label="Maks. açıklama (karakter)">
              <input
                className="input"
                type="number"
                min={10}
                max={4000}
                value={draft.maxCaptionLength}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxCaptionLength: event.target.value })}
              />
            </Field>
            <Field label="Maks. yorum (karakter)">
              <input
                className="input"
                type="number"
                min={1}
                max={2000}
                value={draft.maxCommentLength}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, maxCommentLength: event.target.value })}
              />
            </Field>
            <Field label="Profil önizleme (sn)">
              <input
                className="input"
                type="number"
                min={1}
                max={10}
                value={draft.previewSeconds}
                disabled={!canManage}
                onChange={(event) => setDraft({ ...draft, previewSeconds: event.target.value })}
              />
            </Field>
          </div>
          <p className="muted small">
            Son güncelleme: {settings.updated_at ? formatDateTime(settings.updated_at) : '—'}
          </p>
        </Card>
      )}

      <Card title="Gönderiler">
        <div className="filters">
          <select
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Kullanıcı adı veya açıklama ara…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {listError ? (
          <div className="pad">
            <ErrorBox error={listError} onRetry={() => void loadPage(false, null)} />
          </div>
        ) : null}
        {listLoading && rows.length === 0 && <Loading />}
        {!listLoading && rows.length === 0 && !listError && (
          <Empty title="Gönderi bulunamadı" />
        )}
        {rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Medya</th>
                    <th>Gönderi</th>
                    <th>Kullanıcı</th>
                    <th>Durum</th>
                    <th>Beğeni / Yorum</th>
                    <th>Şikâyet</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const meta = STATUS_META[row.status] ?? { label: row.status, tone: 'gray' as const };
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="row gap">
                            {row.media.slice(0, 3).map((media, index) => (
                              <button
                                key={index}
                                className="thumb-button"
                                onClick={() => void openDetail(row.id)}
                                title={media.kind === 'video' ? 'Video' : 'Fotoğraf'}
                              >
                                {media.thumb_url ? (
                                  <img src={media.thumb_url} alt="" className="admin-thumb" />
                                ) : media.kind === 'video' ? (
                                  <span className="admin-thumb video">▶</span>
                                ) : (
                                  <img src={media.url} alt="" className="admin-thumb" />
                                )}
                              </button>
                            ))}
                            {row.media_count > 3 && (
                              <span className="muted small">+{row.media_count - 3}</span>
                            )}
                          </div>
                        </td>
                        <td className="mono">{shortId(row.id)}</td>
                        <td>
                          <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                          <div className="muted small clamp">
                            {row.caption ?? '—'}
                          </div>
                        </td>
                        <td>
                          <div className="row gap">
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            {row.review_safe ? <Badge tone="green">İnceleme güvenli</Badge> : null}
                            {row.feed_hidden ? <Badge tone="amber">Akışta gizli</Badge> : null}
                          </div>
                        </td>
                        <td>
                          {row.like_count} / {row.comment_count}
                        </td>
                        <td>
                          {row.report_count > 0 ? (
                            <Badge tone="amber">{row.report_count}</Badge>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td className="right">
                          <div className="row gap end">
                            <button className="btn tiny" onClick={() => void openDetail(row.id)}>
                              İncele
                            </button>
                            {canModerate && row.status !== 'removed' && row.status !== 'deleted' && (
                              <button
                                className="btn tiny danger"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ kind: 'remove', post: row });
                                }}
                              >
                                Herkesten gizle
                              </button>
                            )}
                            {canModerate && row.status === 'removed' && (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ kind: 'restore', post: row });
                                }}
                              >
                                Geri yükle
                              </button>
                            )}
                            {canModerate && row.status !== 'deleted' && !row.feed_hidden && (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ kind: 'feed_hide', post: row });
                                }}
                              >
                                Akış ve listeden gizle
                              </button>
                            )}
                            {canModerate && row.feed_hidden && (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setActionError(null);
                                  setAction({ kind: 'feed_show', post: row });
                                }}
                              >
                                Akışta göster
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">{rows.length} kayıt gösteriliyor</span>
              {hasMore && (
                <button
                  className="btn"
                  disabled={listMore}
                  onClick={() => void loadPage(true, cursor)}
                >
                  {listMore ? 'Yükleniyor…' : 'Daha fazla'}
                </button>
              )}
            </div>
          </>
        )}
      </Card>

      <Modal
        open={Boolean(detailId)}
        title={detail ? `Gönderi ${shortId(detail.id)}` : 'Gönderi'}
        subtitle={detail ? `@${detail.username} · ${formatDateTime(detail.created_at)}` : undefined}
        onClose={() => setDetailId(null)}
        wide
        footer={
          detail ? (
            <div className="row gap end">
              {canModerate && detail.status !== 'removed' && detail.status !== 'deleted' && (
                <button
                  className="btn danger"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: 'remove', post: detail });
                  }}
                >
                  Herkesten gizle
                </button>
              )}
              {canModerate && detail.status === 'removed' && (
                <button
                  className="btn"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: 'restore', post: detail });
                  }}
                >
                  Geri yükle
                </button>
              )}
              {canModerate && detail.status !== 'deleted' && !detail.feed_hidden && (
                <button
                  className="btn"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: 'feed_hide', post: detail });
                  }}
                >
                  Akış ve listeden gizle
                </button>
              )}
              {canModerate && detail.feed_hidden && (
                <button
                  className="btn"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: 'feed_show', post: detail });
                  }}
                >
                  Akışta göster
                </button>
              )}
              {canModerate && detail.status === 'visible' && (
                <button
                  className="btn subtle"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: 'review', post: detail });
                  }}
                >
                  İncelemeye al
                </button>
              )}
              {canModerate && detail.status !== 'deleted' && (
                <button
                  className="btn subtle"
                  onClick={() => {
                    setActionError(null);
                    setAction({ kind: detail.review_safe ? 'unsafe' : 'safe', post: detail });
                  }}
                >
                  {detail.review_safe ? 'Güvenli işaretini kaldır' : 'İnceleme güvenli işaretle'}
                </button>
              )}
              {canManageUsers && (
                <>
                  <button
                    className="btn subtle"
                    onClick={() => {
                      setActionError(null);
                      setUserAction({ kind: 'restrict', userId: detail.user_id, username: detail.username });
                    }}
                  >
                    Geçici kısıtla
                  </button>
                  <button
                    className="btn danger"
                    onClick={() => {
                      setActionError(null);
                      setBanMode('timed');
                      setBanHours(24);
                      setUserAction({ kind: 'suspend', userId: detail.user_id, username: detail.username });
                    }}
                  >
                    Hesabı yasakla
                  </button>
                </>
              )}
            </div>
          ) : undefined
        }
      >
        {detailLoading && <Loading />}
        {detailError ? <ErrorBox error={detailError} onRetry={() => detailId && void openDetail(detailId)} /> : null}
        {detail && (
          <>
            <KeyValue
              rows={[
                ['Durum', <Badge tone={(STATUS_META[detail.status] ?? { tone: 'gray' as const }).tone}>{STATUS_META[detail.status]?.label ?? detail.status}</Badge>],
                [
                  'İnceleme güvenli',
                  detail.review_safe ? (
                    <Badge tone="green">Güvenli</Badge>
                  ) : (
                    <Badge tone="gray">Değil</Badge>
                  ),
                ],
                ['Hesap durumu', detail.account_status ?? '—'],
                ['Beğeni / Yorum', `${detail.like_count} / ${detail.comment_count}`],
                ['Şikâyet', String(detail.report_count)],
                ['Kaldırılma', detail.removed_at ? `${formatDateTime(detail.removed_at)} · ${detail.removal_reason ?? '—'}` : '—'],
                [
                  'Akışta gizli',
                  detail.feed_hidden
                    ? `${formatDateTime(detail.feed_hidden_at)} · ${detail.feed_hidden_reason ?? '—'}`
                    : 'Hayır',
                ],
              ]}
            />
            {detail.caption ? <p className="pre-wrap">{detail.caption}</p> : null}
            <div className="media-grid">
              {detail.media.map((media, index) =>
                media.kind === 'video' ? (
                  <video key={index} controls src={media.url} poster={media.thumb_url ?? undefined} />
                ) : (
                  <a key={index} href={media.url} target="_blank" rel="noreferrer">
                    <img src={media.url} alt="" />
                  </a>
                )
              )}
            </div>
            <h4>Şikâyetler</h4>
            {detail.reports.length === 0 ? (
              <p className="muted">Bu gönderi için şikâyet yok.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Neden</th>
                      <th>Bildiren</th>
                      <th>Detay</th>
                      <th>Durum</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.reports.map((report) => (
                      <tr key={report.id}>
                        <td>{report.reason}</td>
                        <td>@{report.reporter_username ?? '—'}</td>
                        <td className="clamp">{report.details ?? '—'}</td>
                        <td>{report.status}</td>
                        <td>{formatDateTime(report.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(action)}
        title={
          action?.kind === 'remove'
            ? 'Gönderiyi herkesten gizle'
            : action?.kind === 'restore'
              ? 'Gönderiyi geri yükle'
              : action?.kind === 'feed_hide'
                ? 'Gönderiyi akış ve listeden gizle'
                : action?.kind === 'feed_show'
                  ? 'Gönderiyi akışta göster'
                  : action?.kind === 'safe'
                ? 'İnceleme güvenli işaretle'
                : action?.kind === 'unsafe'
                  ? 'Güvenli işaretini kaldır'
                  : 'İncelemeye al'
        }
        description={
          action?.kind === 'feed_hide' || action?.kind === 'feed_show'
            ? `${action.post ? `@${action.post.username} · ${shortId(action.post.id)} · ` : ''}${
                action.kind === 'feed_hide'
                  ? 'Gönderi akıştan ve tüm listelerden gizlenir; kullanıcıya bildirim gitmez, gönderi profilden kalkmaz ve profil kartında görünmeye devam eder.'
                  : 'Gönderi akışta ve listelerde yeniden görünür; kullanıcıya bildirim gitmez.'
              }`
            : action?.kind === 'safe' || action?.kind === 'unsafe'
              ? `${action.post ? `@${action.post.username} · ${shortId(action.post.id)} · ` : ''}${
                  action.kind === 'safe'
                    ? 'İçerik çıplaklık açısından incelendiyse işaretleyin; güvenli hesapta yalnızca bu pencereler gösterilir.'
                    : 'Bu pencere güvenli hesaptan gizlenir.'
                }`
              : action?.post
                ? `@${action.post.username} · ${shortId(action.post.id)} ${
                    action.kind === 'remove'
                      ? '· Akıştan ve listelerden herkese gizlenir; kullanıcıya bildirim gönderilmez.'
                      : ''
                  }`.trim()
                : undefined
        }
        confirmLabel="Uygula"
        danger={action?.kind === 'remove'}
        reasonRequired={
          action?.kind === 'remove' ||
          action?.kind === 'safe' ||
          action?.kind === 'unsafe' ||
          action?.kind === 'feed_hide' ||
          action?.kind === 'feed_show'
        }
        busy={busy}
        error={actionError}
        onCancel={() => setAction(null)}
        onConfirm={(reason) => void applyStatus(reason)}
      />

      <ReasonModal
        open={Boolean(userAction)}
        title={userAction?.kind === 'suspend' ? 'Hesabı yasakla' : 'Hesabı geçici kısıtla'}
        description={
          userAction
            ? userAction.kind === 'suspend'
              ? `@${userAction.username}. Yasaklanan hesap giriş yapamaz; süre ve gerekçe kullanıcıya bildirilir.`
              : `@${userAction.username}. Kısıtlı hesap içerik paylaşamaz.`
            : undefined
        }
        confirmLabel={
          userAction?.kind === 'suspend'
            ? banMode === 'timed'
              ? 'Süreli yasakla'
              : 'Kalıcı yasakla'
            : 'Uygula'
        }
        danger={userAction?.kind === 'suspend'}
        busy={busy}
        error={actionError}
        onCancel={() => setUserAction(null)}
        onConfirm={(reason) => void applyUserStatus(reason)}
      >
        {userAction?.kind === 'suspend' ? (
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
          </div>
        ) : null}
      </ReasonModal>

      <ReasonModal
        open={settingsOpen}
        title="Keşfet ayarlarını kaydet"
        description="Yeni limitler bir sonraki paylaşım ve yüklemede geçerli olur."
        confirmLabel="Kaydet"
        busy={busy}
        error={actionError}
        onCancel={() => setSettingsOpen(false)}
        onConfirm={saveSettings}
      />
    </>
  );
}
