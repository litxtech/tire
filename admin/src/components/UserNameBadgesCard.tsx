import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, Loading } from './ui';
import {
  BadgePreview,
  badgeDescription,
  badgeLabel,
  kindLabel,
  type NameBadgeRow,
} from './NameBadgePreview';
import { useAsync } from '../lib/hooks';
import { formatDateTime } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';

type SurfaceKey = 'visible_profile' | 'visible_feed' | 'visible_message' | 'visible_list';

interface UserBadgeRow extends NameBadgeRow {
  assigned: boolean;
  assigned_at: string | null;
  visible_profile: boolean;
  visible_feed: boolean;
  visible_message: boolean;
  visible_list: boolean;
}

/** Atama başına yüzey bayrakları; sıralama uygulamadaki UserName yüzeyleriyle aynıdır. */
const SURFACES: { key: SurfaceKey; label: string; hint: string }[] = [
  { key: 'visible_profile', label: 'Profil', hint: 'Profil sayfası ve profil önizleme kartı' },
  { key: 'visible_feed', label: 'Akış', hint: 'Keşfet akışı ve gönderi ekranı' },
  { key: 'visible_message', label: 'Mesaj', hint: 'Sohbet başlığı, sohbet listesi ve kişiler' },
  { key: 'visible_list', label: 'Liste', hint: 'Keşfet kartları, öneriler ve arama' },
];

/**
 * Kullanıcı detay sayfasındaki "Unvan ve Tikler" kartı. Bir kullanıcıya birden
 * fazla unvan/tik atanabilir; yönetici her rozet için Profil / Akış / Mesaj /
 * Liste yüzeylerinden hangilerinde görüneceğini buradan ayrı ayrı seçer.
 * Gizlenen rozet o yüzeyde hiç çizilmez, diğer yüzeylerde görünmeye devam eder.
 *
 * Not: yayıncı unvanı yayıncılık onayıyla otomatik atanır; yüzey seçimi onun
 * için de buradan yapılabilir.
 */
export function UserNameBadgesCard({ userId }: { userId: string }) {
  const { hasPermission } = useAuth();
  if (!hasPermission('name_badges.view')) return null;
  return <UserNameBadgesCardInner userId={userId} />;
}

function UserNameBadgesCardInner({ userId }: { userId: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('name_badges.manage');
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync<{ user_id: string; badges: UserBadgeRow[] }>(
    () => rpc('admin_get_user_name_badges', { p_user_id: userId }),
    [userId],
  );
  const [badgeId, setBadgeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rows = data?.badges ?? [];
  const assigned = rows.filter((row) => row.assigned);
  const assignable = rows.filter((row) => !row.assigned && row.is_active);

  async function assign() {
    if (!badgeId) {
      setActionError('Atanacak rozeti seçin.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_assign_name_badge', { p_user_id: userId, p_badge_id: badgeId });
      setBadgeId('');
      setNotice('Rozet atandı. Aşağıdan hangi yüzeylerde görüneceğini seçebilirsiniz.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_unassign_name_badge', { p_user_id: userId, p_badge_id: id });
      setNotice('Rozet kullanıcıdan kaldırıldı.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleSurface(row: UserBadgeRow, key: SurfaceKey) {
    if (!canManage) return;
    const next = !row[key];
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_set_name_badge_visibility', {
        p_user_id: userId,
        p_badge_id: row.id,
        p_visible_profile: key === 'visible_profile' ? next : row.visible_profile,
        p_visible_feed: key === 'visible_feed' ? next : row.visible_feed,
        p_visible_message: key === 'visible_message' ? next : row.visible_message,
        p_visible_list: key === 'visible_list' ? next : row.visible_list,
      });
      const name = badgeLabel(row) || kindLabel(row.kind);
      const surface = SURFACES.find((entry) => entry.key === key)?.label ?? '';
      setNotice(`${name}: ${surface} yüzeyinde ${next ? 'görünür' : 'gizli'}.`);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Unvan ve Tikler"
      subtitle="Atanan rozetlerin görüneceği yüzeyleri rozet başına seçin: Profil, Akış (keşfet + gönderi), Mesaj (sohbet başlığı, sohbet listesi, kişiler) ve Liste (keşfet kartları, öneriler, arama). Gizlenen rozet o yüzeyde çizilmez; uygulamada rozete dokununca bilgi kartı açılır."
    >
      {notice && <div className="alert success">{notice}</div>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <div className="stack" style={{ gap: 10 }}>
          {assigned.length === 0 ? (
            <div className="muted small">Bu kullanıcıya henüz özel bir unvan veya tik atanmadı.</div>
          ) : (
            assigned.map((row) => {
              const anyVisible =
                row.visible_profile || row.visible_feed || row.visible_message || row.visible_list;
              return (
                <div
                  key={row.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'rgba(127,127,127,0.08)',
                  }}
                >
                  <div
                    className="row gap"
                    style={{ alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div className="row gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                        <BadgePreview badge={row} boxHeight={24} />
                        <strong style={{ fontSize: 14 }}>
                          {badgeLabel(row) || kindLabel(row.kind)}
                        </strong>
                      </div>
                      <div className="row gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                        <Badge tone={row.kind === 'title' ? 'violet' : 'blue'}>
                          {kindLabel(row.kind)}
                        </Badge>
                        <code>{row.code}</code>
                        {!row.is_active && <Badge tone="gray">Pasif (görünmez)</Badge>}
                        {row.is_active && !anyVisible && (
                          <Badge tone="red">Hiçbir yüzeyde görünmüyor</Badge>
                        )}
                        {row.assigned_at && (
                          <span className="muted small">{formatDateTime(row.assigned_at)}</span>
                        )}
                      </div>
                      {badgeDescription(row) && (
                        <span className="muted small">
                          Dokunma açıklaması: {badgeDescription(row)}
                        </span>
                      )}
                    </div>
                    {canManage && (
                      <button
                        className="btn tiny danger"
                        onClick={() => void remove(row.id)}
                        disabled={busy}
                      >
                        Kaldır
                      </button>
                    )}
                  </div>

                  <div
                    className="row gap"
                    style={{ flexWrap: 'wrap', alignItems: 'center', gap: 6 }}
                  >
                    <span className="muted small" style={{ fontWeight: 600 }}>
                      Görüneceği yüzeyler:
                    </span>
                    {SURFACES.map((entry) => {
                      const on = row[entry.key];
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          className={`btn tiny ${on ? 'primary' : 'subtle'}`}
                          aria-pressed={on}
                          title={`${entry.label}: ${entry.hint}. Tıklayarak ${on ? 'gizle' : 'göster'}.`}
                          disabled={busy || !canManage}
                          onClick={() => void toggleSurface(row, entry.key)}
                        >
                          {on ? '✓ ' : ''}
                          {entry.label}
                        </button>
                      );
                    })}
                    <span className="muted small">
                      {canManage
                        ? 'Dolu düğmeler rozetin göründüğü yüzeylerdir; tıklayınca anında gizlenir ya da açılır.'
                        : 'Dolu düğmeler rozetin göründüğü yüzeylerdir.'}
                    </span>
                  </div>
                </div>
              );
            })
          )}

          {canManage && rows.length > 0 && (
            <div className="row gap" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={badgeId}
                onChange={(event) => setBadgeId(event.target.value)}
                style={{ flex: 1, minWidth: 180 }}
                disabled={busy || assignable.length === 0}
              >
                <option value="">
                  {assignable.length === 0 ? 'Atanabilir aktif rozet kalmadı' : 'Rozet seçin…'}
                </option>
                {assignable.map((row) => (
                  <option key={row.id} value={row.id}>
                    {badgeLabel(row) || kindLabel(row.kind)} — {kindLabel(row.kind)} ({row.code})
                  </option>
                ))}
              </select>
              <button
                className="btn primary"
                onClick={() => void assign()}
                disabled={busy || !badgeId}
              >
                {busy ? 'İşleniyor…' : 'Ata'}
              </button>
            </div>
          )}

          {rows.length === 0 && (
            <Empty
              title="Henüz rozet tanımlı değil"
              hint="Yönetimdeki Unvan ve Tikler sayfasından ilk rozeti oluşturup yayınlayın."
            />
          )}

          {rows.length > 0 && assignable.length === 0 && assigned.length === 0 && (
            <div className="muted small">
              Atanabilir aktif rozet yok. Taslak rozetleri Unvan ve Tikler sayfasından yayınlayın.
            </div>
          )}

          <button
            className="btn tiny subtle"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => navigate('/name-badges')}
          >
            Unvan ve Tikler yönetimi
          </button>
        </div>
      )}

      {actionError && <div className="alert error">{actionError}</div>}
    </Card>
  );
}
