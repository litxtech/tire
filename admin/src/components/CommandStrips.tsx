import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { CopyText, KeyValue, Modal } from './ui';
import { LiveCallWatchModal, type LiveCallTarget } from './LiveCallWatchModal';
import { suggestUsers } from '../lib/command';
import { useAsync } from '../lib/hooks';
import { fullNameOf, loadPersonIdentity, type PersonIdentity } from '../lib/personIdentity';
import {
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  initials,
  relativeTime,
} from '../lib/format';
import { rpc } from '../lib/rpc';
import type { Paged } from '../lib/types';

/**
 * Komuta Merkezi'nin en üstündeki iki canlı şerit:
 *
 * 1. "Şu anda görüşme yapılıyor": aktif görüntülü görüşmelerin tarafları
 *    avatarlarıyla ve aradaki okla gösterilir; karta tıklayınca tam ekran cam
 *    izleme katmanı açılır.
 * 2. "Yeni harcama yapanlar": son 7 günün başarılı coin satın almaları
 *    kullanıcı başına en yeni işlemle özetlenir; paket önizlemesi ve tutar
 *    görünür, karta tıklayınca satın alma detayı açılır.
 */

const POLL_MS = 5000;
const CALL_LIMIT = 12;
const MONITOR_ROLES = ['super_admin', 'admin', 'moderator'];

const PURCHASE_WINDOW_DAYS = 6;
const PURCHASE_MAX_CARDS = 12;
const PURCHASE_PULL_LIMIT = 60;

type Rec = Record<string, unknown>;

interface LiveCallRow extends LiveCallTarget {
  status: string;
  price_per_minute: number;
  created_at: string;
  caller_country: string | null;
  callee_country: string | null;
}

interface PurchaseListResponse {
  rows: Rec[];
  total_count?: number;
}

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

const PROVIDER_LABELS: Record<string, string> = {
  apple_app_store: 'App Store',
  apple: 'App Store',
  google_play: 'Google Play',
  google: 'Google Play',
  stripe: 'Kart (Stripe)',
  paytr: 'PayTR',
  web: 'Web',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Ödendi',
  pending: 'Bekliyor',
  requires_action: 'Doğrulama bekliyor',
  failed: 'Başarısız',
  cancelled: 'İptal edildi',
  canceled: 'İptal edildi',
  refunded: 'İade edildi',
};

function text(value: unknown): string {
  if (value === null || value === undefined) return '—';
  const raw = String(value).trim();
  return raw ? raw : '—';
}

function platformLabel(value: unknown): string {
  const raw = text(value).toLowerCase();
  if (raw === '—') return '—';
  return PLATFORM_LABELS[raw] ?? text(value);
}

function providerLabel(value: unknown): string {
  const raw = text(value).toLowerCase();
  if (raw === '—') return '—';
  return PROVIDER_LABELS[raw] ?? text(value);
}

function statusLabel(value: unknown): string {
  const raw = text(value).toLowerCase();
  return PAYMENT_STATUS_LABELS[raw] ?? text(value);
}

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** İstanbul saatine göre YYYY-MM-DD (finans RPC'leri tarih aralığını gün bazında alır). */
function dateInIstanbul(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function rowTime(row: Rec): number {
  const raw = row.paid_at ?? row.created_at;
  if (typeof raw !== 'string') return 0;
  const value = new Date(raw).getTime();
  return Number.isFinite(value) ? value : 0;
}

function PersonAvatar({
  uri,
  name,
  size = 'small',
}: {
  uri: string | null;
  name: string;
  size?: 'small' | 'large';
}) {
  if (uri) {
    return <img className={`avatar ${size}`} src={uri} alt="" loading="lazy" />;
  }
  return <span className={`avatar ${size} placeholder`}>{initials(name)}</span>;
}

export function ActiveCallsStrip() {
  const { me, hasPermission } = useAuth();
  const canMonitor =
    hasPermission('calls.view') &&
    Boolean(me && MONITOR_ROLES.includes(me.role));
  const canResolveAvatars = hasPermission('users.view');
  const [selected, setSelected] = useState<LiveCallTarget | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const { data, loading, error, reload } = useAsync<Paged<LiveCallRow>>(
    () =>
      rpc('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: null,
        p_limit: CALL_LIMIT,
        p_offset: 0,
      }),
    [canMonitor],
  );
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!canMonitor) return undefined;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (selectedRef.current) return;
      reloadRef.current();
    };
    const timer = window.setInterval(tick, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !selectedRef.current) reloadRef.current();
    };
    const secondTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    }, 1000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(secondTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [canMonitor]);

  const calls = useMemo(() => (canMonitor ? data?.rows ?? [] : []), [canMonitor, data]);

  const idsKey = useMemo(
    () =>
      Array.from(new Set(calls.flatMap((row) => [row.caller_id, row.callee_id])))
        .sort()
        .join(','),
    [calls],
  );
  const avatars = useAsync<Record<string, string | null>>(
    () => {
      if (!idsKey) return Promise.resolve({});
      const ids = idsKey.split(',');
      return Promise.all(
        ids.map(async (id) => {
          try {
            const res = await suggestUsers(id, 1);
            const hit = res.rows.find((row) => row.user_id === id) ?? res.rows[0];
            return [id, hit?.avatar ?? null] as const;
          } catch {
            return [id, null] as const;
          }
        }),
      ).then((entries) => Object.fromEntries(entries) as Record<string, string | null>);
    },
    [idsKey, canResolveAvatars],
  );
  const avatarMap = avatars.data ?? {};

  if (!canMonitor) return null;

  return (
    <section className="rail-strip command-live-strip">
      <div className="rail-head">
        <h2>
          <span
            className="live-dot"
            style={{ opacity: calls.length > 0 ? 1 : 0.35 }}
          />
          Şu anda görüşme yapılıyor
          {calls.length > 0 ? <span className="rail-count">{calls.length}</span> : null}
        </h2>
        <Link className="rail-see-all" to="/live-calls">
          Tümü
        </Link>
      </div>

      {loading && !data ? (
        <p className="command-strip-empty">Aktif görüşmeler kontrol ediliyor…</p>
      ) : error && !data ? (
        <button
          type="button"
          className="command-strip-empty"
          style={{ cursor: 'pointer', textAlign: 'left', border: 'none' }}
          onClick={() => reload()}
        >
          Aktif görüşmeler alınamadı — dokununca tekrar denenir.
        </button>
      ) : calls.length === 0 ? (
        <p className="command-strip-empty">
          Şu anda görüntülü görüşme yok. Biri görüşme başlattığında avatarları burada belirir.
        </p>
      ) : (
        <div className="command-strip-cards">
          {calls.map((row) => (
            <button
              key={row.id}
              type="button"
              className="command-strip-card"
              aria-label={`@${row.caller_username} ve @${row.callee_username} görüşmesini izle`}
              onClick={() =>
                setSelected({
                  id: row.id,
                  room_name: row.room_name,
                  caller_id: row.caller_id,
                  caller_username: row.caller_username,
                  callee_id: row.callee_id,
                  callee_username: row.callee_username,
                  answered_at: row.answered_at,
                })
              }
            >
              <span className="command-strip-avatars">
                <PersonAvatar
                  uri={avatarMap[row.caller_id] ?? null}
                  name={row.caller_username}
                  size="large"
                />
                <span className="command-strip-arrow" aria-hidden="true">
                  →
                </span>
                <PersonAvatar
                  uri={avatarMap[row.callee_id] ?? null}
                  name={row.callee_username}
                  size="large"
                />
              </span>
              <span className="command-strip-name">
                @{row.caller_username} → @{row.callee_username}
              </span>
              <span className="command-strip-live">
                <span
                  className="live-dot"
                  style={{ marginRight: 0 }}
                />
                Canlı · {formatElapsed(row.answered_at, now)}
              </span>
            </button>
          ))}
        </div>
      )}

      <LiveCallWatchModal call={selected} onClose={() => setSelected(null)} />
    </section>
  );
}

export function RecentPurchasesStrip() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const canView = hasPermission('finance.center.view');
  const canViewUsers = hasPermission('users.view');
  const [detail, setDetail] = useState<Rec | null>(null);
  const detailUserId = detail ? String(detail.user_id ?? '') : '';

  // Şerit satırında ad soyad yok; detay açılınca kişi kimliği tamamlanır.
  const person = useAsync<PersonIdentity | null>(
    () => (canViewUsers && detailUserId ? loadPersonIdentity(detailUserId) : Promise.resolve(null)),
    [detailUserId, canViewUsers],
  );

  const load = useCallback(async (): Promise<PurchaseListResponse> => {
    const res = await rpc<PurchaseListResponse>('finance_coin_purchases', {
      p_from: dateInIstanbul(-PURCHASE_WINDOW_DAYS),
      p_to: dateInIstanbul(0),
      p_timezone: 'Europe/Istanbul',
      p_hour_from: null,
      p_hour_to: null,
      p_filters: { status: 'paid' },
      p_limit: PURCHASE_PULL_LIMIT,
      p_offset: 0,
    });
    const rows = (res.rows ?? [])
      .filter((row) => String(row.payment_status ?? '') === 'paid')
      .sort((a, b) => rowTime(b) - rowTime(a));
    return { rows, total_count: res.total_count ?? rows.length };
  }, []);
  const query = useAsync(load, [canView]);

  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: Rec[] = [];
    for (const row of query.data?.rows ?? []) {
      const userId = String(row.user_id ?? '');
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      list.push(row);
      if (list.length >= PURCHASE_MAX_CARDS) break;
    }
    return list;
  }, [query.data]);

  if (!canView) return null;

  return (
    <section className="rail-strip command-live-strip">
      <div className="rail-head">
        <h2>
          Yeni harcama yapanlar
          {recent.length > 0 ? <span className="rail-count">{recent.length}</span> : null}
        </h2>
        <Link className="rail-see-all" to="/finance-center?section=purchases">
          Tümü
        </Link>
      </div>

      {query.loading && !query.data ? (
        <p className="command-strip-empty">Son satın almalar yükleniyor…</p>
      ) : query.error && !query.data ? (
        <button
          type="button"
          className="command-strip-empty"
          style={{ cursor: 'pointer', textAlign: 'left', border: 'none' }}
          onClick={() => query.reload()}
        >
          Satın almalar alınamadı — dokununca tekrar denenir.
        </button>
      ) : recent.length === 0 ? (
        <p className="command-strip-empty">
          Son 7 günde satın alma yok. Biri paket aldığında avatarı ve paket önizlemesi burada
          belirir.
        </p>
      ) : (
        <div className="command-strip-cards">
          {recent.map((row) => {
            const currency = text(row.currency ?? 'USD');
            const when = relativeTime(
              typeof (row.paid_at ?? row.created_at) === 'string'
                ? String(row.paid_at ?? row.created_at)
                : null,
            );
            return (
              <button
                key={String(row.payment_id ?? `${row.user_id}-${row.created_at}`)}
                type="button"
                className="command-strip-card purchase"
                aria-label={`@${text(row.username)} satın alımı: ${text(
                  row.package_name ?? row.package_code,
                )}`}
                onClick={() => setDetail(row)}
              >
                <PersonAvatar
                  uri={row.avatar_url ? String(row.avatar_url) : null}
                  name={text(row.username)}
                />
                <span className="command-strip-name">@{text(row.username)}</span>
                <span className="command-strip-package">
                  {text(row.package_name ?? row.package_code)}
                </span>
                <span className="command-strip-amount">
                  {formatMoneyMinor(Number(row.amount_minor ?? 0), currency)}
                  <span className="muted" style={{ fontWeight: 500 }}>
                    {' '}
                    · {formatNumber(Number(row.total_coins ?? 0))} coin
                  </span>
                </span>
                <span className="command-strip-meta">
                  {platformLabel(row.platform)} · {when || '—'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Modal
        open={detail !== null}
        title="Satın alma detayı"
        subtitle={
          detail ? (
            <span className="person-line">
              <PersonAvatar
                uri={
                  person.data?.avatar_url ??
                  (detail.avatar_url ? String(detail.avatar_url) : null)
                }
                name={fullNameOf(person.data) || text(detail.username)}
              />
              <span>
                {fullNameOf(person.data) ? (
                  <strong>{fullNameOf(person.data)}</strong>
                ) : null}{' '}
                @{text(detail.username)}
              </span>
            </span>
          ) : undefined
        }
        onClose={() => setDetail(null)}
      >
        {detail
          ? (() => {
              const currency = text(detail.currency ?? 'USD');
              const refunds = Number(detail.refunds_minor ?? 0);
              const status = String(detail.payment_status ?? '');
              const userId = String(detail.user_id ?? '');
              const handle = text(detail.username);
              const copyable = (value: unknown): string | null => {
                const raw = text(value);
                return raw === '—' ? null : raw;
              };
              const paidAt =
                typeof detail.paid_at === 'string'
                  ? detail.paid_at
                  : typeof detail.created_at === 'string'
                    ? detail.created_at
                    : null;
              const createdAt =
                typeof detail.created_at === 'string' ? detail.created_at : null;
              return (
                <>
                  {status !== 'paid' ? (
                    <p className="muted small">
                      Bu işlemin durumu: {statusLabel(status)}. Yalnızca ödenmiş işlemler harcama
                      sayılır.
                    </p>
                  ) : null}
                  <KeyValue
                    rows={[
                      [
                        'Kullanıcı',
                        <CopyText value={handle === '—' ? null : `@${handle}`} copy={handle} label="Kullanıcı adı" />,
                      ],
                      ['Kimlik', <CopyText value={copyable(detail.public_id)} label="Kimlik numarası" />],
                      ['Ülke', text(detail.country_code)],
                      ['Kullanıcı ID', <CopyText value={userId || null} />],
                      [
                        'Paket',
                        `${text(detail.package_name ?? detail.package_code)} (${text(
                          detail.package_code,
                        )})`,
                      ],
                      [
                        'Coin',
                        `${formatNumber(Number(detail.base_coins ?? 0))} temel + ${formatNumber(
                          Number(detail.bonus_coins ?? 0),
                        )} bonus = ${formatNumber(Number(detail.total_coins ?? 0))}`,
                      ],
                      [
                        'Yüklenen coin',
                        formatNumber(Number(detail.coin_credited_coins ?? 0)),
                      ],
                      ['Tutar', formatMoneyMinor(Number(detail.amount_minor ?? 0), currency)],
                      ['Durum', statusLabel(status)],
                      [
                        'İade',
                        refunds > 0 || status === 'refunded'
                          ? `${formatMoneyMinor(refunds, currency)} · ${text(
                              detail.refund_status,
                            )}`
                          : 'Yok',
                      ],
                      ['Satın alma zamanı', formatDateTime(paidAt)],
                      ['İşlem oluşturma', formatDateTime(createdAt)],
                      ['İşletim sistemi', platformLabel(detail.platform)],
                      ['Sağlayıcı', providerLabel(detail.provider)],
                      ['Ödeme ID', <CopyText value={copyable(detail.payment_id)} />],
                      [
                        'Sağlayıcı işlem kimliği',
                        <CopyText value={copyable(detail.provider_payment_id)} />,
                      ],
                    ]}
                  />
                  {userId ? (
                    <div style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setDetail(null);
                          navigate(`/users/${userId}`);
                        }}
                      >
                        Kişi dosyasını aç
                      </button>
                    </div>
                  ) : null}
                </>
              );
            })()
          : null}
      </Modal>
    </section>
  );
}
