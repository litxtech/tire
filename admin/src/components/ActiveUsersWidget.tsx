import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  formatCoins,
  formatDate,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  relativeTime,
} from '../lib/format';
import { subscribeAdminLiveActivity } from '../lib/liveActivitySignal';
import { rpc } from '../lib/rpc';

const ACTIVE_SECONDS = 120;
const POLL_MS = 15_000;
const LIST_POLL_MS = 5_000;
const SIGNAL_DEBOUNCE_MS = 300;
const LIST_LIMIT = 100;

interface ActivePurchaseRow {
  id: string;
  package_name: string;
  package_code: string | null;
  provider: string | null;
  platform: string | null;
  amount_minor: number;
  currency: string | null;
  total_coins: number;
  paid_at: string | null;
}

interface ActiveUserRow {
  user_id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
  country_name: string | null;
  city: string | null;
  platform: string | null;
  platform_label: string | null;
  current_page: string | null;
  page_label: string | null;
  registered_at: string | null;
  last_seen_at: string | null;
  last_action: string | null;
  last_action_label: string | null;
  last_action_at: string | null;
  has_paid: boolean;
  paid_count: number;
  total_paid_minor: number;
  total_paid_coins: number;
  currency: string | null;
  purchases: ActivePurchaseRow[];
}

interface ActiveCountResponse {
  count: number;
  generated_at: string;
}

interface ActiveListResponse {
  total: number;
  rows: ActiveUserRow[];
  generated_at: string;
}

function pageLabel(row: ActiveUserRow): string {
  const raw = row.page_label?.trim();
  if (raw && raw !== row.current_page) return raw;
  if (row.current_page) {
    const clean = row.current_page.split('?')[0] ?? row.current_page;
    const first = clean.split('/').filter(Boolean)[0];
    if (!first) return 'Ana sayfa';
    return first.charAt(0).toUpperCase() + first.slice(1).replace(/-/g, ' ');
  }
  return 'Bilinmeyen sayfa';
}

function metaLine(row: ActiveUserRow): string {
  const location = [row.city, row.country_name].filter(Boolean).join(', ');
  return [
    row.username ? `@${row.username}` : null,
    location || null,
    row.platform_label || row.platform,
  ]
    .filter(Boolean)
    .join(' · ');
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Yönetim üst çubuğundaki canlı aktif kullanıcı sayacı.
 *
 * Sayaç ve açık liste sunucudan gelen `admin-live-activity` Realtime Broadcast
 * sinyaliyle anında tazelenir. Yedek olarak sayaç ~15 sn'de bir, açık liste ~5
 * sn'de bir hafifçe yenilenir; panel kapalıyken ağır liste RPC'si çağrılmaz.
 */
export function ActiveUsersWidget() {
  const { hasPermission, me } = useAuth();
  const navigate = useNavigate();
  const canView = hasPermission('users.view');

  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ActiveUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const countReq = useRef(0);
  const listReq = useRef(0);
  const openRef = useRef(false);
  const signalTimer = useRef<number | null>(null);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const loadCount = useCallback(() => {
    if (!canView) return;
    const id = ++countReq.current;
    rpc<ActiveCountResponse>('admin_active_user_count', { p_active_seconds: ACTIVE_SECONDS })
      .then((res) => {
        if (id !== countReq.current) return;
        setCount(Math.max(0, Number(res?.count) || 0));
      })
      .catch(() => {
        // Sayaç yardımcı bilgi; geçici hatada önceki değer korunur.
      });
  }, [canView]);

  const loadList = useCallback((silent = false) => {
    if (!canView) return;
    const id = ++listReq.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    rpc<ActiveListResponse>('admin_active_users_list', {
      p_active_seconds: ACTIVE_SECONDS,
      p_limit: LIST_LIMIT,
    })
      .then((res) => {
        if (id !== listReq.current) return;
        const nextRows = Array.isArray(res?.rows) ? res.rows : [];
        const nextTotal = Math.max(0, Number(res?.total) || nextRows.length);
        setRows(nextRows);
        setTotal(nextTotal);
        setCount(nextTotal);
        setGeneratedAt(res?.generated_at ?? new Date().toISOString());
        setError(null);
        setLoading(false);
      })
      .catch((caught) => {
        if (id !== listReq.current) return;
        setError(caught instanceof Error ? caught.message : 'Aktif kullanıcılar yüklenemedi.');
        setLoading(false);
      });
  }, [canView]);

  useEffect(() => {
    if (!canView) {
      countReq.current += 1;
      listReq.current += 1;
      setCount(null);
      setOpen(false);
      setRows([]);
      setTotal(0);
      setError(null);
      setLoading(false);
      return;
    }

    const load = () => {
      if (document.visibilityState === 'visible') loadCount();
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [canView, loadCount, me?.user_id]);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  // Realtime sinyali: panel kapalıysa sayacı, açıksa listeyi anında tazeler.
  useEffect(() => {
    if (!canView) return;
    const unsubscribe = subscribeAdminLiveActivity(() => {
      if (signalTimer.current !== null) window.clearTimeout(signalTimer.current);
      signalTimer.current = window.setTimeout(() => {
        signalTimer.current = null;
        if (document.visibilityState !== 'visible') return;
        if (openRef.current) loadList(true);
        else loadCount();
      }, SIGNAL_DEBOUNCE_MS);
    });
    return () => {
      unsubscribe();
      if (signalTimer.current !== null) {
        window.clearTimeout(signalTimer.current);
        signalTimer.current = null;
      }
    };
  }, [canView, loadCount, loadList]);

  // Açık panel için yedek yoklama (Realtime gecikirse/kesilirse).
  useEffect(() => {
    if (!canView || !open) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadList(true);
    }, LIST_POLL_MS);
    return () => window.clearInterval(timer);
  }, [canView, open, loadList]);

  if (!canView) return null;

  const toggle = () => {
    const next = !open;
    openRef.current = next;
    setOpen(next);
    if (next) loadList();
  };

  const refresh = () => {
    loadList();
    loadCount();
  };

  const openPerson = (row: ActiveUserRow) => {
    setOpen(false);
    navigate(`/users/${row.user_id}`);
  };

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <button
        className="icon-btn"
        aria-label={count === null ? 'Aktif kullanıcılar yükleniyor' : `${count} aktif kullanıcı`}
        title="Şu anda aktif kullanıcılar"
        onClick={toggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          width: 'auto',
          padding: '0 11px',
          borderRadius: 999,
          border: '1px solid var(--border, #e5e7eb)',
          background: open ? 'var(--surface-strong, #eff1f4)' : 'var(--surface, #fff)',
          color: 'var(--text, #111418)',
          fontSize: 12,
          fontWeight: 700,
          height: 36,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: count && count > 0 ? '#15803d' : '#939caa',
          }}
        />
        <span>{count === null ? '—' : formatNumber(count)}</span>
        <span style={{ color: 'var(--muted, #939caa)', fontWeight: 500 }}>aktif</span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 430,
            maxWidth: '92vw',
            maxHeight: 560,
            overflowY: 'auto',
            background: 'var(--surface, #fff)',
            border: '1px solid var(--border, #e5e7eb)',
            borderRadius: 14,
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.18)',
            zIndex: 60,
            padding: 10,
          }}
        >
          <div
            className="row"
            style={{
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '4px 6px 8px',
              gap: 10,
            }}
          >
            <div>
              <strong style={{ fontSize: 13 }}>Aktif kullanıcılar</strong>
              <div className="muted" style={{ fontSize: 11, marginTop: 1 }}>
                Son {ACTIVE_SECONDS / 60} dakikada uygulamada görülenler · {formatNumber(total)} kişi
              </div>
            </div>
            <button className="btn tiny" disabled={loading} onClick={refresh}>
              {loading ? 'Yükleniyor…' : 'Yenile'}
            </button>
          </div>

          <div
            className="muted"
            style={{
              fontSize: 10.5,
              padding: '0 6px 6px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: '#15803d',
                flexShrink: 0,
              }}
            />
            Anlık güncelleniyor · Güncellendi: {generatedAt ? formatDateTime(generatedAt) : '—'}
          </div>

          {error && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                background: '#fdecea',
                color: '#b42318',
                fontSize: 11.5,
                marginBottom: 8,
              }}
            >
              {error}
            </div>
          )}

          {loading && rows.length === 0 && (
            <div className="muted" style={{ padding: 12, fontSize: 12 }}>
              Aktif kullanıcılar yükleniyor…
            </div>
          )}

          {!loading && !error && rows.length === 0 && (
            <div className="muted" style={{ padding: 12, fontSize: 12 }}>
              Şu anda aktif kullanıcı yok.
            </div>
          )}

          {rows.map((row) => {
            const currency = row.currency ?? 'USD';
            const meta = metaLine(row);
            const page = pageLabel(row);
            return (
              <button
                key={row.user_id}
                onClick={() => openPerson(row)}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 8px',
                  marginBottom: 6,
                  borderRadius: 12,
                  border: '1px solid var(--border, #e5e7eb)',
                  cursor: 'pointer',
                  background: 'var(--surface, #fff)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {row.avatar_url ? (
                    <img
                      src={row.avatar_url}
                      alt=""
                      className="avatar small"
                      style={{ flexShrink: 0 }}
                    />
                  ) : (
                    <span className="avatar small placeholder" style={{ flexShrink: 0 }}>
                      {initialsOf(row.name)}
                    </span>
                  )}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.name}
                      </strong>
                      <span style={{ color: '#15803d', fontSize: 10.5, whiteSpace: 'nowrap' }}>
                        {relativeTime(row.last_seen_at)}
                      </span>
                    </span>
                    {meta && (
                      <span
                        className="muted"
                        style={{
                          display: 'block',
                          fontSize: 11,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {meta}
                      </span>
                    )}
                  </span>
                </span>

                <span
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 5,
                    marginTop: 7,
                  }}
                >
                  <span className="badge blue">{page}</span>
                  <span className={`badge ${row.has_paid ? 'green' : 'gray'}`}>
                    {row.has_paid ? 'Ödeme yaptı' : 'Ödeme yok'}
                  </span>
                </span>

                {row.last_action_label && (
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 6,
                      fontSize: 11.5,
                      color: '#15803d',
                      fontWeight: 600,
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        background: '#15803d',
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Son hareket: {row.last_action_label}
                    </span>
                    {row.last_action_at && (
                      <span style={{ color: '#6b7280', fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {relativeTime(row.last_action_at)}
                      </span>
                    )}
                  </span>
                )}

                <span
                  className="muted"
                  style={{ display: 'block', fontSize: 11, marginTop: 6 }}
                >
                  Katıldı: {formatDateTime(row.registered_at)}
                </span>

                {row.has_paid ? (
                  <>
                    <span
                      className="muted"
                      style={{ display: 'block', fontSize: 11, marginTop: 3 }}
                    >
                      Toplam ödeme: {formatMoneyMinor(row.total_paid_minor, currency)} ·{' '}
                      {formatCoins(row.total_paid_coins)} ({formatNumber(row.paid_count)} alım)
                    </span>
                    {row.purchases.length > 0 && (
                      <span style={{ display: 'block', marginTop: 5 }}>
                        <span
                          className="muted"
                          style={{ display: 'block', fontSize: 10.5, fontWeight: 700 }}
                        >
                          Son alımlar
                        </span>
                        {row.purchases.map((purchase) => (
                          <span
                            key={purchase.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8,
                              fontSize: 11,
                              color: 'var(--muted, #5a6472)',
                              marginTop: 2,
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {purchase.package_name}
                              {purchase.paid_at ? ` · ${formatDate(purchase.paid_at)}` : ''}
                            </span>
                            <span style={{ whiteSpace: 'nowrap' }}>
                              {formatMoneyMinor(purchase.amount_minor, purchase.currency ?? currency)} ·{' '}
                              {formatCoins(purchase.total_coins)}
                            </span>
                          </span>
                        ))}
                        {row.paid_count > row.purchases.length && (
                          <span className="muted" style={{ display: 'block', fontSize: 10.5, marginTop: 2 }}>
                            +{formatNumber(row.paid_count - row.purchases.length)} eski alım
                          </span>
                        )}
                      </span>
                    )}
                  </>
                ) : (
                  <span
                    className="muted"
                    style={{ display: 'block', fontSize: 11, marginTop: 3 }}
                  >
                    Henüz ödeme yapmadı
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
