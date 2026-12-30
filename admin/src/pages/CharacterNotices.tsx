/**
 * Karakter Bildirimleri — yöneticinin kullanıcının profil karakterine
 * gönderdiği haber / duyuru / istek kartları.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270303000000_character_banner_and_notices.sql
 *   admin_list_character_notices(p_user_id, p_status, p_search, p_limit, p_offset)  → users.view
 *   admin_send_character_notice(p_user_id, p_kind, p_title, p_body, p_target_route, p_expires_days) → users.manage
 *   admin_cancel_character_notice(p_id)                                              → users.manage
 *
 * Uygulama tarafı: kullanıcı kendi profiline girdiğinde karakter cebinden
 * kartı çıkarıp “Burada bir şey var!” diye gösterir; kullanıcı karta dokununca
 * hedef sayfa açılır ve kart bir daha gösterilmez.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  Note,
  PageHeader,
  Pager,
  Segmented,
  type BadgeTone,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, initials, shortId } from '../lib/format';
import type { Paged } from '../lib/types';

type NoticeKind = 'news' | 'announcement' | 'request';
type NoticeStatus = 'active' | 'dismissed' | 'cancelled' | 'expired';
type StatusFilter = '' | NoticeStatus;

interface NoticeRow {
  id: string;
  user_id: string;
  username: string | null;
  kind: NoticeKind;
  title: string;
  body: string | null;
  target_route: string | null;
  status: NoticeStatus;
  created_by: string | null;
  created_at: string;
  expires_at: string;
  dismissed_at: string | null;
  cancelled_at: string | null;
}

interface PickRow {
  id: string;
  username: string;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  status: string;
  kyc_status: string | null;
}

const LIMIT = 25;

const KIND_META: Record<NoticeKind, { label: string; tone: BadgeTone; icon: string }> = {
  news: { label: 'Haber', tone: 'blue', icon: 'announcement' },
  announcement: { label: 'Duyuru', tone: 'violet', icon: 'bell' },
  request: { label: 'İstek', tone: 'amber', icon: 'support' },
};

const STATUS_META: Record<NoticeStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Aktif (gösteriliyor)', tone: 'green' },
  dismissed: { label: 'Kullanıcı açtı', tone: 'blue' },
  cancelled: { label: 'İptal edildi', tone: 'gray' },
  expired: { label: 'Süresi doldu', tone: 'amber' },
};

/** Uygulamadaki hazır sayfalar. “Özel sayfa yolu” seçilirse elle yazılır. */
const TARGET_PRESETS: { route: string; label: string }[] = [
  { route: '/notifications', label: 'Bildirimler (/notifications)' },
  { route: '/tasks', label: 'Görevler (/tasks)' },
  { route: '/invite', label: 'Davet (/invite)' },
  { route: '/wallet', label: 'Cüzdan (/wallet)' },
  { route: '/vip', label: 'VIP (/vip)' },
  { route: '/profile/edit', label: 'Profili düzenle (/profile/edit)' },
  { route: '/profile/avatar-builder', label: 'Karakterini düzenle (/profile/avatar-builder)' },
  { route: '/profile/verification', label: 'Doğrulama (/profile/verification)' },
  { route: '/friends', label: 'Arkadaşlar (/friends)' },
  { route: '/info-requests', label: 'Bilgi talepleri (/info-requests)' },
  { route: '/earnings/dashboard', label: 'Kazançlar (/earnings/dashboard)' },
  { route: '/help', label: 'Yardım (/help)' },
  { route: '/star', label: 'SIGO STAR (/star)' },
  { route: '/publisher', label: 'Yayıncı (/publisher)' },
  { route: '/wealth', label: 'Haftalık Zenginler (/wealth)' },
  { route: '/frames', label: 'Çerçeveler (/frames)' },
  { route: '/settings', label: 'Ayarlar (/settings)' },
  { route: '/sessions', label: 'Oturumlar (/sessions)' },
  { route: '/notification-settings', label: 'Bildirim ayarları (/notification-settings)' },
];

const CUSTOM_ROUTE = '__custom__';
const ROUTE_PATTERN = /^\/[^\[\]\s]{0,199}$/;

function UserPickerModal({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (user: PickRow) => void;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const query = useAsync<Paged<PickRow>>(
    () =>
      rpc<Paged<PickRow>>('admin_list_users', {
        p_search: debounced.trim() || null,
        p_country: null,
        p_status: null,
        p_age_status: null,
        p_email_verified: null,
        p_from: null,
        p_to: null,
        p_limit: 20,
        p_offset: 0,
      }),
    [debounced],
  );

  return (
    <Modal
      open
      title="Kullanıcı seç"
      subtitle="Karakterine haber, duyuru veya istek göndereceğin kullanıcıyı bul."
      onClose={onClose}
    >
      <Field label="Arama" hint="Kullanıcı adı, ad soyad veya e-posta.">
        <input
          className="input"
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="örn. caren"
        />
      </Field>

      {query.error && (
        <ErrorBox error={new Error(friendlyError(query.error))} onRetry={query.reload} />
      )}
      {query.loading && !query.data && <Loading label="Kullanıcılar aranıyor…" />}
      {query.data && !query.data.rows.length && <Empty title="Eşleşen kullanıcı yok" />}

      <div className="picker-list">
        {query.data?.rows.map((row) => (
          <button key={row.id} className="picker-row" onClick={() => onPick(row)}>
            {row.avatar_url ? (
              <img src={row.avatar_url} alt="" className="avatar small" loading="lazy" />
            ) : (
              <span className="avatar small placeholder">{initials(row.username)}</span>
            )}
            <span>
              <strong>@{row.username}</strong>
              <small className="muted">
                {row.country_code ?? '—'} · {row.kyc_status ?? 'kyc yok'} ·{' '}
                <span className="mono">{shortId(row.id)}</span>
              </small>
            </span>
            <Icon name="chevronRight" size={16} />
          </button>
        ))}
      </div>
    </Modal>
  );
}

function SendNoticeModal({
  user,
  onClose,
  onSent,
}: {
  user: PickRow;
  onClose: () => void;
  onSent: (summary: string) => void;
}) {
  const [kind, setKind] = useState<NoticeKind>('news');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [target, setTarget] = useState(TARGET_PRESETS[0].route);
  const [customRoute, setCustomRoute] = useState('');
  const [daysText, setDaysText] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  const cleanBody = body.trim();
  const route = target === CUSTOM_ROUTE ? customRoute.trim() : target;

  async function submit() {
    setError(null);
    if (cleanTitle.length < 1 || cleanTitle.length > 60) {
      setError('Başlık 1-60 karakter arasında olmalıdır.');
      return;
    }
    if (cleanBody.length > 240) {
      setError('Açıklama en fazla 240 karakter olabilir.');
      return;
    }
    if (!ROUTE_PATTERN.test(route)) {
      setError('Hedef sayfa adresi "/" ile başlamalı; boşluk ve köşeli parantez içermemelidir.');
      return;
    }
    const days = Number(daysText);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setError('Geçerlilik süresi 1-90 gün arasında tam sayı olmalıdır.');
      return;
    }
    setBusy(true);
    try {
      await rpc<{ id: string }>('admin_send_character_notice', {
        p_user_id: user.id,
        p_kind: kind,
        p_title: cleanTitle,
        p_body: cleanBody || null,
        p_target_route: route,
        p_expires_days: days,
      });
      onSent(
        `@${user.username} kullanıcısına “${cleanTitle}” ${KIND_META[kind].label.toLowerCase()} bildirimi gönderildi. Kullanıcı profiline girdiğinde karakteri kartı cebinden çıkarıp gösterecek.`,
      );
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      title={`Karaktere bildirim gönder`}
      subtitle={`@${user.username} · kullanıcı profiline girdiğinde karakter kartı gösterir, dokununca hedef sayfa açılır.`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void submit()} disabled={busy}>
            {busy ? 'Gönderiliyor…' : 'Gönder'}
          </button>
        </div>
      }
    >
      <Field label="Tür" required>
        <Segmented<NoticeKind>
          ariaLabel="Bildirim türü"
          value={kind}
          onChange={setKind}
          options={[
            { id: 'news', label: 'Haber' },
            { id: 'announcement', label: 'Duyuru' },
            { id: 'request', label: 'İstek' },
          ]}
        />
      </Field>

      <Field
        label="Başlık"
        required
        hint={`Karakterin yanındaki kartta kalın yazıyla görünür. ${cleanTitle.length}/60`}
      >
        <input
          className="input"
          value={title}
          maxLength={60}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="örn. Yeni sezon ödülleri başladı"
          autoFocus
        />
      </Field>

      <Field
        label="Açıklama"
        hint={`İsteğe bağlı; kartta başlığın altında küçük görünür. ${body.length}/240`}
      >
        <textarea
          rows={3}
          value={body}
          maxLength={240}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Kullanıcıya kısa bir açıklama yaz…"
        />
      </Field>

      <Field label="Tıklayınca açılacak sayfa" required>
        <select
          className="input"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
        >
          {TARGET_PRESETS.map((item) => (
            <option key={item.route} value={item.route}>
              {item.label}
            </option>
          ))}
          <option value={CUSTOM_ROUTE}>Özel sayfa yolu…</option>
        </select>
      </Field>

      {target === CUSTOM_ROUTE && (
        <Field
          label="Özel sayfa yolu"
          required
          hint={'Uygulama içi mutlak yol olmalı, örn. /notifications veya /u/kullaniciadi'}
        >
          <input
            className="input mono"
            value={customRoute}
            maxLength={200}
            onChange={(event) => setCustomRoute(event.target.value)}
            placeholder="/sayfa/yolu"
          />
        </Field>
      )}

      <Field label="Kaç gün geçerli olsun?" required hint="1-90 gün. Süre dolunca kart kendiliğinden kaybolur.">
        <input
          className="input narrow"
          type="number"
          min={1}
          max={90}
          value={daysText}
          onChange={(event) => setDaysText(event.target.value)}
        />
      </Field>

      <Note tone="info" icon="info">
        Tıklanınca hedef sayfa açılır ve kart bir daha gösterilmez. Kullanıcının aynı anda en fazla 5
        açık bildirimi olabilir; en eskisi önce gösterilir.
      </Note>

      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}

export function CharacterNotices() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('users.manage');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [offset, setOffset] = useState(0);
  const [picking, setPicking] = useState(false);
  const [sendingFor, setSendingFor] = useState<PickRow | null>(null);
  const [cancelling, setCancelling] = useState<NoticeRow | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const query = useAsync<Paged<NoticeRow>>(
    () =>
      rpc<Paged<NoticeRow>>('admin_list_character_notices', {
        p_user_id: null,
        p_status: status || null,
        p_search: debouncedSearch.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debouncedSearch, offset],
  );

  const rows = query.data?.rows ?? [];

  async function confirmCancel() {
    if (!cancelling) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await rpc<{ id: string }>('admin_cancel_character_notice', { p_id: cancelling.id });
      setFeedback(
        `@${cancelling.username ?? shortId(cancelling.user_id)} kullanıcısının “${cancelling.title}” bildirimi iptal edildi; karakter artık göstermez.`,
      );
      setCancelling(null);
      query.reload();
    } catch (err) {
      setCancelError(friendlyError(err));
    } finally {
      setCancelBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Karakter Bildirimleri"
        subtitle="Kullanıcının profil karakterine haber, duyuru veya istek gönderin. Karakter kartı cebinden çıkarıp “Burada bir şey var!” diye gösterir; kullanıcı tıklayınca hedef sayfa açılır ve kart bir daha gösterilmez."
        actions={
          <div className="row gap wrap">
            <button className="btn subtle" onClick={query.reload} disabled={query.loading}>
              <Icon name="refresh" size={15} /> Yenile
            </button>
            {canManage && (
              <button className="btn primary" onClick={() => setPicking(true)}>
                <Icon name="plus" size={15} /> Yeni bildirim gönder
              </button>
            )}
          </div>
        }
      />

      <InfoBanner title="Nasıl çalışır?">
        Kullanıcı kendi profilini açtığında karakter elini cebine atar ve bir kart çıkarır. Kartta
        türü (Haber / Duyuru / İstek), başlığı ve varsa açıklaması yazar. Kullanıcı karta dokununca
        seçtiğiniz sayfa açılır ve kart o kullanıcı için bir daha gösterilmez. Kart <strong>1-90 gün</strong>{' '}
        geçerlidir; süre dolunca kendiliğinden kaybolur. Kullanıcının aynı anda en fazla{' '}
        <strong>5 açık bildirimi</strong> olabilir, en eskisi önce gösterilir.
      </InfoBanner>

      {feedback && (
        <Note tone="info" icon="bell">
          <span className="row gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span>{feedback}</span>
            <button className="link-button" onClick={() => setFeedback(null)}>
              Kapat
            </button>
          </span>
        </Note>
      )}

      {!canManage && (
        <Note tone="warning" icon="lock">
          Görüntüleme yetkisiyle çalışıyorsun: bildirim listesini görebilirsin, yeni bildirim
          gönderemez veya iptal edemezsin (users.manage gerekir).
        </Note>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder="Kullanıcı adına göre ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
            {search && (
              <button
                className="icon-btn sm"
                aria-label="Aramayı temizle"
                onClick={() => {
                  setSearch('');
                  setOffset(0);
                }}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <Segmented<StatusFilter>
            ariaLabel="Durum"
            value={status}
            onChange={(next) => {
              setStatus(next);
              setOffset(0);
            }}
            options={[
              { id: '', label: 'Tümü' },
              { id: 'active', label: 'Aktif' },
              { id: 'dismissed', label: 'Kullanıcı açtı' },
              { id: 'expired', label: 'Süresi doldu' },
              { id: 'cancelled', label: 'İptal' },
            ]}
          />
          <span className="muted small">
            {query.data ? `${query.data.total} bildirim` : ''}
          </span>
        </div>

        {query.error && (
          <div className="pad">
            <ErrorBox error={new Error(friendlyError(query.error))} onRetry={query.reload} />
          </div>
        )}
        {query.loading && !query.data && <Loading label="Bildirimler yükleniyor…" />}
        {query.data && rows.length === 0 && (
          <Empty
            title="Bildirim bulunamadı"
            hint={
              status || debouncedSearch.trim()
                ? 'Bu filtrelerle eşleşen bildirim yok.'
                : 'Henüz karaktere bildirim gönderilmemiş. “Yeni bildirim gönder” ile başlayın.'
            }
          />
        )}

        {query.data && rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Tür</th>
                    <th>Başlık / Açıklama</th>
                    <th>Hedef sayfa</th>
                    <th>Durum</th>
                    <th>Gönderim / Bitiş</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const kind = KIND_META[row.kind] ?? { label: row.kind, tone: 'gray' as BadgeTone, icon: 'info' };
                    const st = STATUS_META[row.status] ?? { label: row.status, tone: 'gray' as BadgeTone };
                    return (
                      <tr key={row.id}>
                        <td>
                          <Link className="strong-link" to={`/users/${row.user_id}`}>
                            @{row.username ?? shortId(row.user_id)}
                          </Link>
                          <small className="block muted mono" title={row.user_id}>
                            {shortId(row.user_id)}
                          </small>
                        </td>
                        <td>
                          <Badge tone={kind.tone}>{kind.label}</Badge>
                        </td>
                        <td className="wrap-cell">
                          <strong>{row.title}</strong>
                          {row.body && <small className="block muted">{row.body}</small>}
                        </td>
                        <td className="wrap-cell">
                          {row.target_route ? (
                            <code className="mono small">{row.target_route}</code>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {row.status === 'dismissed' && row.dismissed_at && (
                            <small className="block muted">{formatDateTime(row.dismissed_at)}</small>
                          )}
                          {row.status === 'cancelled' && row.cancelled_at && (
                            <small className="block muted">{formatDateTime(row.cancelled_at)}</small>
                          )}
                        </td>
                        <td>
                          {formatDateTime(row.created_at)}
                          <small className="block muted">Bitiş: {formatDateTime(row.expires_at)}</small>
                        </td>
                        <td className="right">
                          {canManage && row.status === 'active' && (
                            <button
                              className="btn tiny danger"
                              onClick={() => {
                                setCancelError(null);
                                setCancelling(row);
                              }}
                            >
                              İptal et
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager
              total={query.data.total}
              limit={query.data.limit || LIMIT}
              offset={query.data.offset ?? offset}
              onChange={(next) => setOffset(next)}
            />
          </>
        )}
      </Card>

      {picking && (
        <UserPickerModal
          onClose={() => setPicking(false)}
          onPick={(user) => {
            setPicking(false);
            setSendingFor(user);
          }}
        />
      )}

      {sendingFor && (
        <SendNoticeModal
          user={sendingFor}
          onClose={() => setSendingFor(null)}
          onSent={(summary) => {
            setSendingFor(null);
            setFeedback(summary);
            setOffset(0);
            query.reload();
          }}
        />
      )}

      <Modal
        open={Boolean(cancelling)}
        title="Bildirimi iptal et"
        subtitle={
          cancelling
            ? `@${cancelling.username ?? shortId(cancelling.user_id)} · “${cancelling.title}”`
            : undefined
        }
        onClose={() => {
          if (!cancelBusy) setCancelling(null);
        }}
        footer={
          <div className="row gap end">
            <button
              className="btn subtle"
              onClick={() => setCancelling(null)}
              disabled={cancelBusy}
            >
              Vazgeç
            </button>
            <button
              className="btn danger"
              onClick={() => void confirmCancel()}
              disabled={cancelBusy}
            >
              {cancelBusy ? 'İptal ediliyor…' : 'İptal et'}
            </button>
          </div>
        }
      >
        <p className="muted">
          İptal edilen bildirim karakterde bir daha gösterilmez. Kullanıcı kartı henüz açmadıysa
          görmeyecektir. Bu işlem geri alınamaz; gerekirse yeni bir bildirim gönderin.
        </p>
        {cancelError && <div className="alert error">{cancelError}</div>}
      </Modal>
    </>
  );
}
