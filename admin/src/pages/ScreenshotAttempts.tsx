import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  Pager,
  ReasonModal,
} from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, relativeTime, shortId } from '../lib/format';
import type { Paged } from '../lib/types';

interface ScreenshotAttemptRow {
  id: string;
  created_at: string;
  user_id: string;
  username: string | null;
  target_user_id: string | null;
  target_username: string | null;
  surface: string;
  entity_type: string | null;
  entity_id: string | null;
  platform: string;
  protection_state: string;
  live_call: boolean;
  app_version: string | null;
}

type ActionKind = 'warn' | 'ban' | 'delete';
type BanMode = 'timed' | 'permanent';

const LIMIT = 25;

const SURFACES: Record<string, string> = {
  call: 'Canlı görüntülü görüşme',
  chat: 'Sohbet ekranı',
  messages_inbox: 'Mesajlar',
  messages_compose: 'Mesaj yazma',
  notifications: 'Bildirimler',
  private_photo_collection: 'Özel fotoğraf koleksiyonu',
  private_photo_detail: 'Özel fotoğraf detayı',
  private_photo_viewer: 'Özel fotoğraf görüntüleyici',
  app: 'Uygulama (diğer)',
};

const SURFACE_FILTERS = [
  { value: '', label: 'Tüm ekranlar' },
  { value: 'call', label: 'Canlı görüntülü görüşme' },
  { value: 'chat', label: 'Sohbet' },
  { value: 'messages_inbox', label: 'Mesajlar' },
  { value: 'notifications', label: 'Bildirimler' },
  { value: 'private_photo_detail', label: 'Özel fotoğraflar' },
];

const ENTITY_LABELS: Record<string, string> = {
  call: 'Görüşme',
  conversation: 'Sohbet',
  private_photo: 'Özel fotoğraf',
};

const BAN_PRESETS = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

function protectionMeta(state: string): { label: string; tone: 'green' | 'amber' | 'red' | 'gray' } {
  if (state === 'protected') return { label: 'Korumalı', tone: 'green' };
  if (state === 'suspended_ios_call') return { label: 'iOS görüşmede askıda', tone: 'amber' };
  if (state === 'unprotected') return { label: 'Korumasız', tone: 'red' };
  return { label: 'Bilinmiyor', tone: 'gray' };
}

function platformLabel(platform: string): string {
  if (platform === 'ios') return 'iOS';
  if (platform === 'android') return 'Android';
  if (platform === 'web') return 'Web';
  return 'Bilinmiyor';
}

export function ScreenshotAttempts() {
  const { me, hasPermission } = useAuth();
  const navigate = useNavigate();
  const canManage = hasPermission('users.manage');
  const canWarn = hasPermission('users.warn');
  const isSuperAdmin = me?.role === 'super_admin';

  const [search, setSearch] = useState('');
  const [surface, setSurface] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<Paged<ScreenshotAttemptRow>>(
    () =>
      rpc('admin_list_screenshot_attempts', {
        p_search: debounced.trim() || null,
        p_surface: surface || null,
        p_user_id: null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, surface, offset],
  );

  const [action, setAction] = useState<{ kind: ActionKind; row: ScreenshotAttemptRow } | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function openAction(kind: ActionKind, row: ScreenshotAttemptRow) {
    setActionError(null);
    setNotice(null);
    setBanMode('timed');
    setBanHours(24);
    setAction({ kind, row });
  }

  async function submit(reason: string) {
    if (!action) return;
    setBusy(true);
    setActionError(null);
    try {
      if (action.kind === 'warn') {
        const result = await rpc<{ pushed?: boolean }>('admin_warn_user', {
          p_user_id: action.row.user_id,
          p_message: reason,
        });
        setNotice(
          `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısına yönetici uyarısı gönderildi${
            result?.pushed ? ' ve push kuyruğuna eklendi' : ''
          }.`,
        );
        setAction(null);
        reload();
      } else if (action.kind === 'ban') {
        await rpc('admin_ban_user', {
          p_user_id: action.row.user_id,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: reason,
        });
        setNotice(
          banMode === 'timed'
            ? `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısı ${banHours} saat süreyle banlandı.`
            : `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısı kalıcı olarak banlandı.`,
        );
        setAction(null);
        reload();
      } else {
        await rpc('admin_hard_delete_user', {
          p_user_id: action.row.user_id,
          p_reason: reason,
        });
        setAction(null);
        navigate('/deleted-users');
      }
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const modal =
    action?.kind === 'warn'
      ? {
          title: 'Kullanıcıyı uyar',
          description: `@${action.row.username ?? shortId(action.row.user_id)} hesabına uygulama içi bildirim ve mümkünse push ile yönetici uyarısı gönderilir.`,
          confirmLabel: 'Uyarı gönder',
          danger: false,
          minReasonLength: 3,
          reasonLabel: 'Uyarı mesajı',
          reasonPlaceholder: 'Kullanıcıya gösterilecek uyarı metnini yazın…',
        }
      : action?.kind === 'ban'
        ? {
            title: 'Kullanıcıyı banla',
            description: `@${action.row.username ?? shortId(action.row.user_id)} hesabı askıya alınır ve tüm oturumları kapatılır.`,
            confirmLabel: banMode === 'timed' ? `${banHours} saat banla` : 'Kalıcı banla',
            danger: true,
            minReasonLength: 3,
            reasonLabel: 'Ban gerekçesi',
            reasonPlaceholder: 'Ban nedenini yazın…',
          }
        : action?.kind === 'delete'
          ? {
              title: 'Kullanıcıyı kalıcı olarak sil',
              description: `@${action.row.username ?? shortId(action.row.user_id)} canlı sistemden kalıcı olarak silinecek. İşlem yalnızca süper admin tarafından yapılabilir; kurtarma arşivi Silinen Kullanıcılar ekranında tutulur.`,
              confirmLabel: 'Kalıcı olarak sil',
              danger: true,
              minReasonLength: 10,
              reasonLabel: 'Silme gerekçesi',
              reasonPlaceholder: 'En az 10 karakterlik silme gerekçesini yazın…',
            }
          : null;

  return (
    <>
      <PageHeader
        title="Ekran Görüntüsü Denemeleri"
        subtitle="Görüşme, sohbet, mesaj ve özel fotoğraf ekranlarında ekran görüntüsü almaya çalışan hesaplar."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
        }
      />

      <InfoBanner tone="warning" title="Algılama sınırlamaları">
        Kayıt en iyi çaba (best-effort) ile çalışır. Android 14+ cihazlarda FLAG_SECURE açık
        ekranlarda işletim sistemi görüntüyü engellerken ekran görüntüsü olayı bildirilmez; bu yüzden
        engellenen bazı denemeler listede görünmeyebilir. iOS'ta korumalı ekranlarda görüntü boş
        çıkar ama deneme yine kaydedilir. Canlı görüntülü görüşmede iOS koruma kilidi native videoyu
        karartmamak için askıya alınır; bu sırada alınan görüntüler başarılı olur ve hedefiyle
        birlikte burada görünür.
      </InfoBanner>

      {notice && <div className="alert success">{notice}</div>}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı, hedef, görüşme/sohbet ID veya ID ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={surface}
            onChange={(event) => {
              setSurface(event.target.value);
              setOffset(0);
            }}
            aria-label="Ekran filtresi"
          >
            {SURFACE_FILTERS.map((option) => (
              <option key={option.value || 'all'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="muted small">{total} deneme kaydı</span>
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
                    <th>Zaman</th>
                    <th>Denemeyi yapan</th>
                    <th>Hedef</th>
                    <th>Ekran / Bağlam</th>
                    <th>Platform / Koruma</th>
                    <th>Uygulama</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const protection = protectionMeta(row.protection_state);
                    const own = row.user_id === me?.user_id;
                    return (
                      <tr key={row.id}>
                        <td>
                          {formatDateTime(row.created_at)}
                          <small className="block muted">{relativeTime(row.created_at)}</small>
                        </td>
                        <td>
                          <Link to={`/users/${row.user_id}`}>
                            @{row.username ?? shortId(row.user_id)}
                          </Link>
                          <small className="block muted mono" title={row.user_id}>
                            {shortId(row.user_id)}
                          </small>
                        </td>
                        <td>
                          {row.target_user_id ? (
                            <Link to={`/users/${row.target_user_id}`}>
                              @{row.target_username ?? shortId(row.target_user_id)}
                            </Link>
                          ) : row.target_username ? (
                            <span>@{row.target_username}</span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                          {row.entity_type || row.entity_id ? (
                            <small className="block muted">
                              {row.entity_type
                                ? ENTITY_LABELS[row.entity_type] ?? row.entity_type
                                : 'Bağlam'}
                              {row.entity_id ? ` · ${shortId(row.entity_id)}` : ''}
                            </small>
                          ) : null}
                        </td>
                        <td>
                          <span>{SURFACES[row.surface] ?? row.surface}</span>
                          {row.live_call ? (
                            <small className="block">
                              <Badge tone="red">Canlı görüşme</Badge>
                            </small>
                          ) : null}
                        </td>
                        <td>
                          <Badge tone={protection.tone}>{protection.label}</Badge>
                          <small className="block muted" style={{ marginTop: 4 }}>
                            {platformLabel(row.platform)}
                          </small>
                        </td>
                        <td>{row.app_version ? `v${row.app_version}` : '—'}</td>
                        <td className="right">
                          {(canManage || canWarn) && !own ? (
                            <div className="row gap end" style={{ flexWrap: 'wrap' }}>
                              {canWarn && (
                                <button
                                  className="btn small subtle"
                                  onClick={() => openAction('warn', row)}
                                >
                                  Uyar
                                </button>
                              )}
                              {canManage && (
                                <button
                                  className="btn small danger"
                                  onClick={() => openAction('ban', row)}
                                >
                                  Banla
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  className="btn small danger"
                                  onClick={() => openAction('delete', row)}
                                >
                                  Hesabı sil
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="muted small">{own ? 'Kendi hesabınız' : '—'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <Empty
                title="Ekran görüntüsü denemesi yok"
                hint={
                  search.trim() || surface
                    ? 'Arama veya filtreyle eşleşen kayıt bulunamadı.'
                    : 'Kullanıcılar korumalı ekranlarda ekran görüntüsü almaya çalıştığında burada listelenir.'
                }
              />
            ) : (
              <div className="pad">
                <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
              </div>
            )}
          </>
        )}
      </Card>

      <ReasonModal
        open={Boolean(action && modal)}
        title={modal?.title ?? ''}
        description={modal?.description}
        confirmLabel={modal?.confirmLabel ?? 'Onayla'}
        danger={modal?.danger}
        minReasonLength={modal?.minReasonLength ?? 3}
        busy={busy}
        error={actionError}
        reasonLabel={modal?.reasonLabel}
        reasonPlaceholder={modal?.reasonPlaceholder}
        onCancel={() => {
          if (!busy) setAction(null);
        }}
        onConfirm={(reason) => void submit(reason)}
      >
        {action?.kind === 'ban' ? (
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
                Kalıcı ban, bir yönetici kaldırana kadar devam eder. Kullanıcının tüm oturumları
                kapatılır.
              </div>
            )}
          </div>
        ) : null}
        {action?.kind === 'delete' ? (
          <div className="alert warn" style={{ marginBottom: 12 }}>
            Kullanıcının profili, içeriği, cihazları ve ekran görüntüsü deneme kayıtları silinir.
            Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Bu işlem geri alınamaz;
            kurtarma arşivi Silinen Kullanıcılar ekranında tutulur.
          </div>
        ) : null}
      </ReasonModal>
    </>
  );
}
