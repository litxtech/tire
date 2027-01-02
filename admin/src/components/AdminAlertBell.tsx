import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { rpc } from '../lib/rpc';
import { Icon } from './icons';

interface RawNotification {
  id: string;
  kind: string;
  created_at: string;
  read_at: string | null;
  actor_id: string | null;
  actor_username: string | null;
  actor_avatar_url: string | null;
  data: Record<string, unknown> | null;
}

interface AdminAlertItem {
  id: string;
  event: string;
  title: string;
  body: string;
  deepLink: string | null;
  readAt: string | null;
  createdAt: string;
  avatarUrl: string | null;
  username: string | null;
  updateStatus: string | null;
}

const EVENT_LABELS: Record<string, string> = {
  registered: 'Kayıt',
  deleted: 'Hesap silindi',
  coin_purchase_paid: 'Satın alma',
  official_inbox_message: 'Sigo mesajı',
  official_inbox_reply: 'Sigo yanıtı',
  publisher_application: 'Yayıncı başvurusu',
  application_submitted: 'Ajans başvurusu',
  payout_requested: 'Ajans ödemesi',
  payout_profile_review: 'Ödeme profili',
  agency_document_uploaded: 'Ajans belgesi',
  agency_verification_review: 'Ajans doğrulama',
  agency_verification_completed: 'Ajans doğrulandı',
  agency_contact_request: 'Ajans iletişim',
  succession_opened: 'Ajans liderliği boşta',
  leader_candidate: 'Ajans liderliği adayı',
  device_multi_account_auto_ban: 'Otomatik ban',
  call_pattern_auto_ban: 'Otomatik ban',
  info_request_identity_submitted: 'Kimlik bilgisi geldi',
  info_request_bank_submitted: 'Banka bilgisi geldi',
  info_request_crypto_submitted: 'Ödeme adresi geldi',
  info_request_whatsapp_submitted: 'WhatsApp numarası geldi',
};

function dataString(data: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = data?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Yöneticilere yazılan eski ajans bildirimleri `source: admin_alert`
 * taşımaz; `agency_kind` üzerinden panelin ajans ekranına bağlanır.
 * Ajans ekibine giden olaylar (onay, davet vb.) bu listede yer almaz.
 */
interface AgencyAdminTabSpec {
  tab: string;
  idKey?: string;
  idParam?: string;
}

const AGENCY_ADMIN_TABS: Record<string, AgencyAdminTabSpec> = {
  application_submitted: { tab: 'applications', idKey: 'application_id', idParam: 'applicationId' },
  payout_profile_review: { tab: 'profiles', idKey: 'payout_profile_id', idParam: 'profileId' },
  agency_document_uploaded: { tab: 'agencies', idKey: 'agency_id', idParam: 'agencyId' },
  agency_verification_review: { tab: 'agencies', idKey: 'agency_id', idParam: 'agencyId' },
  agency_verification_completed: { tab: 'agencies', idKey: 'agency_id', idParam: 'agencyId' },
  agency_contact_request: { tab: 'overview', idKey: 'agency_id', idParam: 'agencyId' },
  succession_opened: { tab: 'succession', idKey: 'case_id', idParam: 'caseId' },
  leader_candidate: { tab: 'succession', idKey: 'case_id', idParam: 'caseId' },
};

function agencyAdminLink(data: Record<string, unknown> | null | undefined): string | null {
  if (!data || data.agency !== true) return null;
  const kind = dataString(data, 'agency_kind');
  if (!kind) return null;
  const spec =
    dataString(data, 'source') === 'admin_alert'
      ? kind === 'payout_requested'
        ? { tab: 'payouts', idKey: 'payout_id', idParam: 'payoutId' }
        : AGENCY_ADMIN_TABS[kind]
      : AGENCY_ADMIN_TABS[kind];
  if (!spec) return null;
  const params = new URLSearchParams();
  params.set('tab', spec.tab);
  if (spec.idKey && spec.idParam) {
    const id = dataString(data, spec.idKey);
    if (id) params.set(spec.idParam, id);
  }
  return `/admin/agencies?${params.toString()}`;
}

/** Admin deep link -> web admin SPA route. */
function webPath(link: string | null): string | null {
  if (!link) return null;
  if (link.startsWith('/admin/finance-center')) {
    const qs = link.split('?')[1] ?? '';
    const params = new URLSearchParams(qs);
    const paymentId = params.get('payment_id');
    const section = params.get('section');
    if (section === 'purchases' || paymentId) {
      const next = new URLSearchParams();
      if (paymentId) next.set('payment_id', paymentId);
      const query = next.toString();
      return `/purchases${query ? `?${query}` : ''}`;
    }
    return `/finance-center${qs ? `?${qs}` : ''}`;
  }
  if (link.startsWith('/admin/official')) {
    // @sigo gelen kutusu artık birleşik Destek ekranında (20270228710000).
    const qs = link.slice('/admin/official'.length);
    return `/support${qs.startsWith('?') ? qs : ''}`;
  }
  if (link.startsWith('/support/') && link.length > '/support/'.length) {
    // Destek talebi bildirimleri "/support/<id>" üretir; panelde tek gelen
    // kutusu olduğu için sorgu parametresine çevrilir.
    return `/support?ticket=${encodeURIComponent(link.slice('/support/'.length).split('?')[0])}`;
  }
  if (link.startsWith('/admin/')) return `/${link.slice('/admin/'.length)}`;
  if (link.startsWith('/')) return link;
  return null;
}

function relativeTime(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  if (!Number.isFinite(diff)) return '';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'az önce';
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function AdminAlertBell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<AdminAlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    rpc<{ items?: RawNotification[] }>('notifications_list', { p_limit: 40, p_before: null })
      .then((res) => {
        const items = (res.items ?? [])
          .filter(
            (item) =>
              item.kind === 'system' &&
              (dataString(item.data, 'source') === 'admin_alert' || agencyAdminLink(item.data) !== null)
          )
          .slice(0, 20)
          .map((item) => ({
            id: item.id,
            event:
              dataString(item.data, 'event') ??
              dataString(item.data, 'agency_kind') ??
              'update',
            title: dataString(item.data, 'title') ?? 'Yönetim bildirimi',
            body: dataString(item.data, 'body') ?? '',
            deepLink: dataString(item.data, 'deep_link') ?? agencyAdminLink(item.data),
            readAt: item.read_at,
            createdAt: item.created_at,
            avatarUrl: item.actor_avatar_url ?? null,
            username: item.actor_username ?? null,
            updateStatus: dataString(item.data, 'update_status'),
          }));
        setAlerts(items);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  useEffect(() => {
    load();
  }, [location.pathname, load]);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const unread = alerts.filter((item) => !item.readAt).length;

  const markRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    const stamp = new Date().toISOString();
    setAlerts((prev) => prev.map((item) => (ids.includes(item.id) ? { ...item, readAt: item.readAt ?? stamp } : item)));
    try {
      await rpc('notifications_mark_read', { p_ids: ids });
    } catch {
      load();
    }
  };

  const openAlert = async (alert: AdminAlertItem) => {
    setOpen(false);
    if (!alert.readAt) {
      setBusyId(alert.id);
      await markRead([alert.id]);
      setBusyId(null);
    }
    const path = webPath(alert.deepLink);
    if (path) navigate(path);
  };

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <button
        className="icon-btn"
        aria-label={unread > 0 ? `${unread} okunmamış yönetim bildirimi` : 'Yönetim bildirimleri'}
        title="Yönetim bildirimleri"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        style={{ position: 'relative' }}
      >
        <Icon name="bell" size={19} />
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              minWidth: 16,
              height: 16,
              padding: '0 4px',
              borderRadius: 999,
              background: '#e11d48',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              lineHeight: '16px',
              textAlign: 'center',
            }}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 360,
            maxWidth: '86vw',
            maxHeight: 460,
            overflowY: 'auto',
            background: 'var(--surface, #fff)',
            border: '1px solid var(--border, #e5e7eb)',
            borderRadius: 14,
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.18)',
            zIndex: 60,
            padding: 10,
          }}
        >
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px 8px' }}>
            <strong style={{ fontSize: 13 }}>Yönetim bildirimleri</strong>
            <button
              className="btn tiny"
              disabled={unread === 0}
              onClick={() => void markRead(alerts.filter((item) => !item.readAt).map((item) => item.id))}
            >
              Tümünü okundu say
            </button>
          </div>
          {loading && alerts.length === 0 && <div className="muted" style={{ padding: 12, fontSize: 12 }}>Yükleniyor…</div>}
          {!loading && alerts.length === 0 && (
            <div className="muted" style={{ padding: 12, fontSize: 12 }}>Henüz yönetim bildirimi yok.</div>
          )}
          {alerts.map((alert) => {
            const updated = alert.updateStatus === 'updated';
            const pending = alert.updateStatus === 'pending';
            return (
              <button
                key={alert.id}
                onClick={() => void openAlert(alert)}
                disabled={busyId === alert.id}
                style={{
                  display: 'flex',
                  gap: 10,
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 8px',
                  borderRadius: 10,
                  border: updated ? '1px solid rgba(21, 128, 61, 0.35)' : 'none',
                  cursor: 'pointer',
                  background: updated
                    ? 'rgba(21, 128, 61, 0.10)'
                    : alert.readAt
                      ? 'transparent'
                      : 'rgba(225, 29, 72, 0.07)',
                  alignItems: 'flex-start',
                }}
              >
                {alert.avatarUrl ? (
                  <img
                    src={alert.avatarUrl}
                    alt=""
                    className="avatar small"
                    style={updated ? { boxShadow: '0 0 0 2px #15803d' } : undefined}
                  />
                ) : (
                  <span
                    className="avatar small placeholder"
                    style={updated ? { background: 'rgba(21, 128, 61, 0.16)', color: '#15803d' } : undefined}
                  >
                    {(alert.username ?? '?').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 12.5 }}>
                      {EVENT_LABELS[alert.event] ? `${alert.title} · ${EVENT_LABELS[alert.event]}` : alert.title}
                    </strong>
                    <span className="muted" style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>{relativeTime(alert.createdAt)}</span>
                  </span>
                  {updated && (
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#15803d', marginTop: 2 }}>
                      ✓ Güncellendi
                    </span>
                  )}
                  {pending && (
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#b45309', marginTop: 2 }}>
                      ↑ Güncelleme bekliyor
                    </span>
                  )}
                  <span
                    className="muted"
                    style={{
                      display: 'block',
                      fontSize: 11.5,
                      marginTop: 2,
                      wordBreak: 'break-word',
                      whiteSpace: 'pre-line',
                      color: updated ? '#15803d' : undefined,
                    }}
                  >
                    {alert.body}
                  </span>
                </span>
                {!alert.readAt && (
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: updated ? '#15803d' : '#e11d48',
                      marginTop: 5,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
