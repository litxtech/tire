import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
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
  ReasonModal,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import { formatDateTime } from '../lib/format';
import {
  STORY_STATUSES,
  STORY_STATUS_LABELS,
  fetchStorySettings,
  formatBytes,
  listStories,
  removeStory,
  updateStorySettings,
  type StoryRow,
  type StorySettings,
} from '../lib/stories';

const PAGE_LIMIT = 30;

/**
 * Hikâye yönetim ekranı. Yalnızca RPC sözleşmesiyle konuşur: liste keyset
 * imleçle ilerler, kaldırma kararı `story.manage` ister ve denetim kaydına
 * yazılır. Medya adresleri Worker'ın genel /media/stories/ öncüğünden gelir.
 */
export function Stories() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('story.manage');

  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);

  const [rows, setRows] = useState<StoryRow[]>([]);
  const [cursor, setCursor] = useState<{ created_at: string; id: string } | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [moreBusy, setMoreBusy] = useState(false);
  const [listError, setListError] = useState<unknown>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [detail, setDetail] = useState<StoryRow | null>(null);
  const [removing, setRemoving] = useState<StoryRow | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadPage = useCallback(
    async (append: boolean, nextCursor: { created_at: string; id: string } | null) => {
      if (append) setMoreBusy(true);
      else setLoading(true);
      setListError(null);
      try {
        const page = await listStories({
          status,
          search: debounced,
          cursor: append ? nextCursor : null,
          limit: PAGE_LIMIT,
        });
        setRows((prev) => (append ? [...prev, ...page.items] : page.items));
        setCursor(page.next_cursor);
        setHasMore(Boolean(page.next_cursor));
      } catch (caught) {
        setListError(caught);
      } finally {
        setLoading(false);
        setMoreBusy(false);
      }
    },
    [status, debounced]
  );

  useEffect(() => {
    void loadPage(false, null);
  }, [loadPage, reloadNonce]);

  async function confirmRemove(reason: string) {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await removeStory(removing.id, reason);
      setRemoving(null);
      setDetail(null);
      setNotice(`@${removing.username ?? 'kullanıcı'} hikâyesi kaldırıldı; medya temizleme kuyruğuna alındı.`);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setRemoveError(friendlyError(err));
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Hikâyeler"
        subtitle="24 saat yaşayan geçici içerikler. Kaldırma kararı medya temizleme kuyruğunu çalıştırır ve denetim kaydına işlenir."
        actions={
          <div className="row gap">
            <button className="btn subtle" onClick={() => setSettingsOpen(true)}>
              Hikâye ayarları
            </button>
            <Link className="btn subtle" to="/audit">
              Denetim kaydı
            </Link>
          </div>
        }
      />

      <InfoBanner tone="info" title="Süre ve otomatik temizlik">
        Süresi dolan hikâyeler cron ile 'deleted' durumuna alınır ve 7 gün içinde kayıtları temizlenir. Kaldırma
        işlemi kullanıcıyı bildirmez; içerik politikası kararlarını şikâyet kuyruğuyla birlikte yürütün.
      </InfoBanner>

      {notice ? (
        <InfoBanner tone="info" title="İşlem tamam">
          {notice}{' '}
          <button className="btn tiny subtle" onClick={() => setNotice(null)}>
            kapat
          </button>
        </InfoBanner>
      ) : null}

      <Card padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">Tüm durumlar</option>
            {STORY_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STORY_STATUS_LABELS[value]?.label ?? value}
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
            <ErrorBox error={listError} onRetry={() => setReloadNonce((n) => n + 1)} />
          </div>
        ) : null}
        {loading && rows.length === 0 ? <Loading /> : null}

        {!loading && rows.length === 0 && !listError ? (
          <Empty title="Hikâye bulunamadı" hint="Filtreleri temizleyip yeniden deneyin." />
        ) : null}

        {rows.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medya</th>
                  <th>Kullanıcı</th>
                  <th>İçerik</th>
                  <th>Sayılar</th>
                  <th>Durum</th>
                  <th>Yayın / bitiş</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const meta =
                    STORY_STATUS_LABELS[row.expired && row.status === 'visible' ? 'expired' : row.status] ?? {
                      label: row.status,
                      tone: 'gray' as const,
                    };
                  const first = row.media[0] ?? null;
                  return (
                    <tr key={row.id}>
                      <td>
                        {first?.thumb_url || first?.url ? (
                          <img
                            src={first.thumb_url ?? first.url ?? ''}
                            alt=""
                            style={{ width: 42, height: 62, objectFit: 'cover', borderRadius: 8 }}
                          />
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <Link to={`/users/${row.user_id}`}>@{row.username ?? '—'}</Link>
                        {row.location_label ? (
                          <div className="muted small">{row.location_label}</div>
                        ) : null}
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div className="small">{row.caption || <span className="muted">açıklama yok</span>}</div>
                        <div className="muted small">
                          {row.media_count} segment ·{' '}
                          {row.media.some((m) => m.kind === 'video') ? 'video var' : 'sadece foto'}
                        </div>
                      </td>
                      <td className="small">
                        {row.view_count} izlenme
                        <div className="muted small">
                          {row.like_count} beğeni · {row.reply_count} yanıt
                        </div>
                        {row.report_count > 0 ? (
                          <div>
                            <Badge tone="red">{row.report_count} şikâyet</Badge>
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {row.review_safe === false ? (
                          <div className="muted small">güvensiz işaretli</div>
                        ) : null}
                      </td>
                      <td className="small">
                        {formatDateTime(row.created_at)}
                        <div className="muted small">→ {formatDateTime(row.expires_at)}</div>
                      </td>
                      <td className="right">
                        <div className="row gap end">
                          <button className="btn tiny" onClick={() => setDetail(row)}>
                            İncele
                          </button>
                          {canManage && row.status !== 'removed' && row.status !== 'deleted' ? (
                            <button
                              className="btn tiny danger"
                              onClick={() => {
                                setRemoveError(null);
                                setRemoving(row);
                              }}
                            >
                              Kaldır
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <div className="pad row gap">
          {hasMore ? (
            <button className="btn subtle" disabled={moreBusy} onClick={() => void loadPage(true, cursor)}>
              {moreBusy ? 'Yükleniyor…' : 'Daha fazla'}
            </button>
          ) : (
            <span className="muted small">Son sayfa</span>
          )}
          <span className="muted small">{rows.length} kayıt listelendi</span>
        </div>
      </Card>

      {detail ? (
        <StoryDetail
          row={detail}
          canManage={canManage}
          onClose={() => setDetail(null)}
          onRemove={() => {
            setRemoveError(null);
            setRemoving(detail);
          }}
        />
      ) : null}

      <ReasonModal
        open={Boolean(removing)}
        title="Hikâyeyi kaldır"
        description="Hikâye tüm izleyicilerden gizlenir, medya temizleme kuyruğuna alınır ve işlem denetim kaydına yazılır."
        confirmLabel="Kaldır"
        danger
        busy={removeBusy}
        error={removeError}
        onCancel={() => setRemoving(null)}
        onConfirm={(reason) => void confirmRemove(reason)}
      />

      {settingsOpen ? (
        <StorySettingsModal
          onClose={() => setSettingsOpen(false)}
          onSaved={() => {
            setSettingsOpen(false);
            setNotice('Hikâye ayarları güncellendi.');
            setReloadNonce((n) => n + 1);
          }}
        />
      ) : null}
    </>
  );
}

function StoryDetail({
  row,
  canManage,
  onClose,
  onRemove,
}: {
  row: StoryRow;
  canManage: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  return (
    <Modal
      open
      wide
      title={`Hikâye · ${row.id.slice(0, 8)}`}
      subtitle={`@${row.username ?? '—'} · ${row.media.length} segment`}
      onClose={onClose}
    >
      <div style={{ display: 'grid', gap: 14 }}>
        <div className="row gap" style={{ flexWrap: 'wrap' }}>
          {row.media.map((item, index) => (
            <div key={`${item.url}-${index}`} style={{ width: 132 }}>
              {item.kind === 'video' ? (
                <video
                  src={item.url}
                  poster={item.thumb_url ?? undefined}
                  controls
                  muted
                  style={{ width: '100%', borderRadius: 10, background: '#000' }}
                />
              ) : (
                <img
                  src={item.thumb_url ?? item.url}
                  alt=""
                  style={{ width: '100%', borderRadius: 10, objectFit: 'cover' }}
                />
              )}
              <div className="muted small">
                #{index + 1} {item.kind}
                {item.duration_ms ? ` · ${(item.duration_ms / 1000).toFixed(1)} sn` : ''}
              </div>
            </div>
          ))}
          {row.media.length === 0 ? <span className="muted">Medya kaydı yok.</span> : null}
        </div>

        <KeyValue
          rows={[
            [
              'Kullanıcı',
              <Link to={`/users/${row.user_id}`} onClick={onClose}>
                @{row.username ?? '—'}
              </Link>,
            ],
            ['Açıklama', row.caption || '—'],
            ['Durum', STORY_STATUS_LABELS[row.status]?.label ?? row.status],
            ['Yayın', formatDateTime(row.created_at)],
            ['Bitiş', `${formatDateTime(row.expires_at)}${row.expired ? ' (doldu)' : ''}`],
            ['Konum', row.location_label ? `${row.location_label} (${row.country_code ?? '—'})` : '—'],
            ['Sayılar', `${row.view_count} izlenme · ${row.like_count} beğeni · ${row.reply_count} yanıt`],
            ['Şikâyet', String(row.report_count)],
            ['Kaldırma', row.removed_at ? `${formatDateTime(row.removed_at)} · ${row.removal_reason ?? '—'}` : '—'],
          ]}
        />

        <div className="row gap">
          <Link className="btn subtle" to="/reports" onClick={onClose}>
            Şikâyet kuyruğu
          </Link>
          <a className="btn subtle" href={row.media[0]?.url ?? '#'} target="_blank" rel="noopener noreferrer">
            Medyayı aç
          </a>
          {canManage && row.status !== 'removed' && row.status !== 'deleted' ? (
            <button className="btn danger" onClick={onRemove}>
              Hikâyeyi kaldır
            </button>
          ) : null}
        </div>
        {!canManage ? (
          <InfoBanner tone="warning">Kaldırma için story.manage yetkisi gerekir.</InfoBanner>
        ) : null}
      </div>
    </Modal>
  );
}

interface Draft {
  enabled: boolean;
  max_segments: string;
  image_ms: string;
  max_video_seconds: string;
  max_image_mb: string;
  max_video_mb: string;
  daily_limit: string;
  link_allowed: boolean;
  location_allowed: boolean;
  ttl_hours: string;
}

function draftFrom(settings: StorySettings): Draft {
  return {
    enabled: settings.enabled,
    max_segments: String(settings.max_segments),
    image_ms: String(settings.image_ms),
    max_video_seconds: String(settings.max_video_seconds),
    max_image_mb: (settings.max_image_bytes / 1024 / 1024).toFixed(1),
    max_video_mb: (settings.max_video_bytes / 1024 / 1024).toFixed(1),
    daily_limit: String(settings.daily_limit),
    link_allowed: settings.link_allowed,
    location_allowed: settings.location_allowed,
    ttl_hours: String(settings.ttl_hours),
  };
}

function StorySettingsModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const loaded = useAsync<StorySettings>(() => fetchStorySettings(), []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loaded.data && !draft) setDraft(draftFrom(loaded.data));
  }, [loaded.data, draft]);

  if (loaded.error) {
    return (
      <Modal open title="Hikâye ayarları" onClose={onClose}>
        <ErrorBox error={loaded.error} onRetry={loaded.reload} />
      </Modal>
    );
  }
  if (!draft) {
    return (
      <Modal open title="Hikâye ayarları" onClose={onClose}>
        <Loading />
      </Modal>
    );
  }

  const set = (patch: Partial<Draft>) => setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await updateStorySettings({
        enabled: draft.enabled,
        max_segments: Number(draft.max_segments),
        image_ms: Number(draft.image_ms),
        max_video_seconds: Number(draft.max_video_seconds),
        max_image_bytes: Math.round(Number(draft.max_image_mb) * 1024 * 1024),
        max_video_bytes: Math.round(Number(draft.max_video_mb) * 1024 * 1024),
        daily_limit: Number(draft.daily_limit),
        link_allowed: draft.link_allowed,
        location_allowed: draft.location_allowed,
        ttl_hours: Number(draft.ttl_hours),
      });
      onSaved();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Hikâye ayarları"
      subtitle="Tüm kullanıcılar için geçerli global limitler; değişiklik denetim kaydına yazılır."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 10 }}>
        <label className="inline-field">
          <span>Özellik açık</span>
          <input type="checkbox" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        </label>
        <label className="inline-field">
          <span>Segment sayısı</span>
          <input className="input" value={draft.max_segments} onChange={(e) => set({ max_segments: e.target.value })} />
        </label>
        <label className="inline-field">
          <span>Foto süresi (ms)</span>
          <input className="input" value={draft.image_ms} onChange={(e) => set({ image_ms: e.target.value })} />
        </label>
        <label className="inline-field">
          <span>Maks. video (sn)</span>
          <input
            className="input"
            value={draft.max_video_seconds}
            onChange={(e) => set({ max_video_seconds: e.target.value })}
          />
        </label>
        <label className="inline-field">
          <span>Maks. foto (MB)</span>
          <input className="input" value={draft.max_image_mb} onChange={(e) => set({ max_image_mb: e.target.value })} />
        </label>
        <label className="inline-field">
          <span>Maks. video (MB)</span>
          <input className="input" value={draft.max_video_mb} onChange={(e) => set({ max_video_mb: e.target.value })} />
        </label>
        <label className="inline-field">
          <span>Günlük paylaşım limiti</span>
          <input className="input" value={draft.daily_limit} onChange={(e) => set({ daily_limit: e.target.value })} />
        </label>
        <label className="inline-field">
          <span>Bağlantı eklemek açık</span>
          <input
            type="checkbox"
            checked={draft.link_allowed}
            onChange={(e) => set({ link_allowed: e.target.checked })}
          />
        </label>
        <label className="inline-field">
          <span>Konum eklemek açık</span>
          <input
            type="checkbox"
            checked={draft.location_allowed}
            onChange={(e) => set({ location_allowed: e.target.checked })}
          />
        </label>
        <label className="inline-field">
          <span>Yayın süresi (saat)</span>
          <input className="input" value={draft.ttl_hours} onChange={(e) => set({ ttl_hours: e.target.value })} />
        </label>
        {loaded.data ? (
          <div className="muted small">
            Mevcut: foto {loaded.data.image_ms / 1000} sn · video {loaded.data.max_video_seconds} sn ·{' '}
            {formatBytes(loaded.data.max_image_bytes)} / {formatBytes(loaded.data.max_video_bytes)} ·{' '}
            {loaded.data.daily_limit}/gün · {loaded.data.ttl_hours} saat
          </div>
        ) : null}
        {error ? <div className="alert error">{error}</div> : null}
      </div>
    </Modal>
  );
}
