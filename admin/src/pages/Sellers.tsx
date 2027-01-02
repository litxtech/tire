import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Chip,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
  Stat,
  Tabs,
} from '../components/ui';
import { OfferPreview, SellerThreadModal } from '../components/SellerThread';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { formatDateTime, formatNumber } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import type { AdminRole } from '../lib/types';
import {
  BANK_DETAIL_FIELDS,
  PAYMENT_LINK_FIELD,
  SELLER_AUDIENCE_LABEL,
  SELLER_BADGE_OPTIONS,
  SELLER_GENDER_LABEL,
  SELLER_METHOD_OPTIONS,
  canonicalDetailKey,
  detailLabel,
  findPaymentLink,
  isPaymentLinkDetailKey,
  methodLabel,
  orderStatusMeta,
  sellerDisplayName,
  usdMinor,
  type SellerAudienceCounts,
  type SellerCampaignAudience,
  type SellerCampaignGender,
  type SellerCampaignRow,
  type SellerCampaignTarget,
  type SellerDetail,
  type SellerInboxRow,
  type SellerInboxStats,
  type SellerMethodRow,
  type SellerOfferPayload,
  type SellerOrderRow,
  type SellerPackageRow,
  type SellerRow,
} from '../lib/sellers';

const INBOX_LIMIT = 25;
const ORDERS_LIMIT = 20;

type ScopeFilter = 'inbox' | 'unread' | 'waiting' | 'orders' | 'all';

const SCOPES: { id: ScopeFilter; label: string }[] = [
  { id: 'inbox', label: 'Gelen kutusu' },
  { id: 'unread', label: 'Okunmamış' },
  { id: 'waiting', label: 'Yanıt bekleyen' },
  { id: 'orders', label: 'Siparişli' },
  { id: 'all', label: 'Tümü' },
];

const TAB_IDS = ['inbox', 'orders', 'packages', 'methods', 'promo', 'settings'] as const;
type TabId = (typeof TAB_IDS)[number];

interface AdminMemberOption {
  user_id: string;
  username: string;
  role: AdminRole;
  active: boolean;
  display_name: string | null;
}

interface CoinPackageOption {
  code: string;
  name: string;
  price_minor: number;
  total_coins: number;
  active: boolean;
}

function Avatar({
  url,
  name,
  size = 30,
}: {
  url: string | null | undefined;
  name: string;
  size?: number;
}) {
  return url ? (
    <img
      src={url}
      alt=""
      style={{ width: size, height: size, borderRadius: size / 2, objectFit: 'cover', flexShrink: 0 }}
    />
  ) : (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.max(11, size / 2.5) }}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

/* ============================================================ sayfa kabuğu */

export function Sellers() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sellers.manage');
  const canReply = hasPermission('sellers.reply') || canManage;
  const canOrder = hasPermission('sellers.orders') || canManage;

  const [params, setParams] = useSearchParams();
  const sellerParam = params.get('seller');
  const list = useAsync<SellerRow[]>(() => rpc<SellerRow[]>('admin_list_sellers'), []);
  const [creating, setCreating] = useState(false);
  const sellers = list.data ?? [];
  const selectedId = sellerParam ?? sellers[0]?.id ?? null;

  const selectSeller = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('seller', id);
    next.delete('conversation');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Yetkili Satıcılar"
        subtitle="Fastcoin gibi yetkili satıcı hesapları: gelen kutusu, sipariş onayı (coin yükleme), paketler, ödeme yöntemleri, tanıtım mesajları ve ekip."
        actions={
          <>
            {sellers.length > 0 && (
              <select
                className="input"
                value={selectedId ?? ''}
                onChange={(event) => selectSeller(event.target.value)}
                aria-label="Satıcı seç"
                style={{ minWidth: 180 }}
              >
                {sellers.map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.display_name} (@{seller.username ?? seller.slug})
                  </option>
                ))}
              </select>
            )}
            {canManage && (
              <button className="btn primary" type="button" onClick={() => setCreating(true)}>
                Yeni satıcı
              </button>
            )}
          </>
        }
      />

      {list.loading && !list.data && !sellerParam && <Loading label="Satıcılar yükleniyor…" />}
      {list.error && !sellerParam && <ErrorBox error={list.error} onRetry={list.reload} />}
      {list.error && sellerParam && (
        <InfoBanner tone="warning" title="Satıcı listesi yüklenemedi">
          {friendlyError(list.error)} Seçili satıcı bağlantısı yine de açılmayı deniyor.
        </InfoBanner>
      )}

      {!list.loading && !list.error && sellers.length === 0 && !sellerParam && (
        <Empty
          title="Henüz yetkili satıcı yok"
          hint="Yeni satıcı hesabı oluşturduğunuzda burada listelenir."
        />
      )}

      {selectedId && (
        <SellerWorkspace
          key={selectedId}
          sellerId={selectedId}
          canManage={canManage}
          canReply={canReply}
          canOrder={canOrder}
          onListChanged={list.reload}
        />
      )}

      {creating && (
        <CreateSellerModal
          onClose={() => setCreating(false)}
          onCreated={(sellerId) => {
            setCreating(false);
            list.reload();
            selectSeller(sellerId);
          }}
        />
      )}
    </>
  );
}

/* ============================================================ çalışma alanı */

function SellerWorkspace({
  sellerId,
  canManage,
  canReply,
  canOrder,
  onListChanged,
}: {
  sellerId: string;
  canManage: boolean;
  canReply: boolean;
  canOrder: boolean;
  onListChanged: () => void;
}) {
  const [tab, setTab] = useTabParam<TabId>(TAB_IDS, 'inbox');
  const [params, setParams] = useSearchParams();
  const conversation = params.get('conversation');

  const detail = useAsync<SellerDetail>(() => rpc<SellerDetail>('admin_seller_detail', { p_seller_id: sellerId }), [
    sellerId,
  ]);
  const stats = useAsync<SellerInboxStats>(
    () => rpc<SellerInboxStats>('admin_seller_inbox_stats', { p_seller_id: sellerId }),
    [sellerId],
  );

  const refresh = () => {
    detail.reload();
    stats.reload();
    onListChanged();
  };

  const setConversation = (next: string | null) => {
    const paramsNext = new URLSearchParams(params);
    if (next) paramsNext.set('conversation', next);
    else paramsNext.delete('conversation');
    setParams(paramsNext, { replace: true });
  };

  if (detail.error) return <ErrorBox error={detail.error} onRetry={detail.reload} />;
  if (detail.loading && !detail.data) return <Loading label="Satıcı yükleniyor…" />;
  if (!detail.data) return null;

  const seller = detail.data.seller;
  const unread = stats.data?.unread_total ?? 0;
  const openOrders = stats.data?.open_orders ?? detail.data.stats.orders_open;
  const promoPending = stats.data?.queue_pending ?? detail.data.stats.queue_pending;

  return (
    <>
      <Card>
        <div className="row gap wrap" style={{ alignItems: 'center', gap: 14 }}>
          <Avatar url={seller.avatar_url} name={seller.display_name} size={52} />
          <div style={{ minWidth: 0 }}>
            <div className="row gap wrap" style={{ alignItems: 'center' }}>
              <strong style={{ fontSize: 18 }}>{seller.display_name}</strong>
              <Badge tone="amber">{seller.title_label}</Badge>
              {seller.active ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Pasif</Badge>}
              {seller.promo_enabled ? (
                <Badge tone="blue">Tanıtım açık</Badge>
              ) : (
                <Badge tone="slate">Tanıtım kapalı</Badge>
              )}
            </div>
            <div className="muted">
              @{seller.username ?? '—'} · hesap: <code>{seller.user_id}</code> · kimlik doğrulama:{' '}
              {seller.identity_verified ? 'açık' : 'kapalı'}
            </div>
          </div>
        </div>
        <div className="stats-grid" style={{ marginTop: 14 }}>
          <Stat label="Okunmamış mesaj" value={formatNumber(unread)} hint="gelen kutusu" tone={unread > 0 ? 'warning' : 'default'} />
          <Stat label="Açık sipariş" value={formatNumber(openOrders)} hint="onay bekliyor" tone={openOrders > 0 ? 'accent' : 'default'} />
          <Stat
            label="Tamamlanan sipariş"
            value={formatNumber(stats.data?.completed_orders ?? detail.data.stats.orders_completed)}
            hint={`${formatNumber(detail.data.stats.orders_cancelled)} iptal`}
            tone="positive"
          />
          <Stat
            label="Tanıtım gönderimi"
            value={formatNumber(stats.data?.promo_sent ?? detail.data.stats.welcome_sent + detail.data.stats.broadcast_sent)}
            hint={`${formatNumber(promoPending)} kuyrukta`}
          />
          <Stat label="Ekip üyesi" value={formatNumber(stats.data?.members ?? detail.data.members.length)} hint="yetkili kişi" />
          <Stat
            label="Sipariş geliri"
            value={usdMinor(detail.data.stats.revenue_usd_minor)}
            hint="tamamlanan siparişler"
          />
        </div>
      </Card>

      <Tabs<TabId>
        tabs={[
          { id: 'inbox', label: 'Gelen Kutusu', count: unread },
          { id: 'orders', label: 'Siparişler', count: openOrders },
          { id: 'packages', label: 'Paketler' },
          { id: 'methods', label: 'Ödeme Yöntemleri' },
          { id: 'promo', label: 'Kampanya' },
          { id: 'settings', label: 'Ayarlar & Ekip' },
        ]}
        active={tab}
        onChange={(next) => {
          setTab(next);
          if (next !== 'inbox') setConversation(null);
        }}
      />

      {tab === 'inbox' && (
        <InboxTab
          sellerId={sellerId}
          conversation={conversation}
          setConversation={setConversation}
          canReply={canReply}
          canOrder={canOrder}
          onChanged={refresh}
        />
      )}

      {conversation && (
        <SellerThreadModal
          sellerId={sellerId}
          sellerName={seller.display_name}
          conversationId={conversation}
          canReply={canReply}
          canOrder={canOrder}
          onClose={() => setConversation(null)}
          onChanged={refresh}
        />
      )}

      {tab === 'orders' && (
        <OrdersTab
          sellerId={sellerId}
          canOrder={canOrder}
          onChanged={refresh}
          onOpenConversation={(cid) => {
            setTab('inbox');
            setConversation(cid);
          }}
        />
      )}

      {tab === 'packages' && (
        <PackagesTab sellerId={sellerId} detail={detail.data} canManage={canManage} onChanged={refresh} />
      )}

      {tab === 'methods' && (
        <MethodsTab sellerId={sellerId} detail={detail.data} canManage={canManage} onChanged={refresh} />
      )}

      {tab === 'promo' && (
        <PromoTab
          key={sellerId}
          sellerId={sellerId}
          sellerName={seller.display_name}
          detail={detail.data}
          canManage={canManage}
          canReply={canReply}
          onChanged={refresh}
        />
      )}

      {tab === 'settings' && (
        <SettingsTab sellerId={sellerId} detail={detail.data} canManage={canManage} onChanged={refresh} />
      )}
    </>
  );
}

/* ============================================================ gelen kutusu */

function InboxTab({
  sellerId,
  conversation,
  setConversation,
  canReply,
  canOrder,
  onChanged,
}: {
  sellerId: string;
  conversation: string | null;
  setConversation: (next: string | null) => void;
  canReply: boolean;
  canOrder: boolean;
  onChanged: () => void;
}) {
  const [scope, setScope] = useState<ScopeFilter>('inbox');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search.trim());

  useEffect(() => {
    setOffset(0);
  }, [scope, debounced]);

  const list = useAsync<SellerInboxRow[]>(
    () =>
      rpc<SellerInboxRow[]>('admin_seller_inbox', {
        p_seller_id: sellerId,
        p_scope: scope,
        p_search: debounced || null,
        p_limit: INBOX_LIMIT,
        p_offset: offset,
      }),
    [sellerId, scope, debounced, offset],
  );
  const rows = list.data ?? [];
  const total = rows[0]?.total ?? 0;

  return (
    <>
      <div className="toolbar">
        <div className="row gap wrap" style={{ alignItems: 'center' }}>
          {SCOPES.map((item) => (
            <Chip key={item.id} active={scope === item.id} onClick={() => setScope(item.id)}>
              {item.label}
            </Chip>
          ))}
        </div>
        <label className="search-box">
          <input
            placeholder="Kullanıcı adı, ad veya soyad ara…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {list.loading && rows.length === 0 && <Loading label="Gelen kutusu yükleniyor…" />}
      {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
      {!list.loading && !list.error && rows.length === 0 && (
        <Empty
          title="Bu görünümde sohbet yok"
          hint="Kullanıcı satıcı hesabına yazdığında veya sipariş oluşturduğunda sohbet burada görünür."
        />
      )}

      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kullanıcı</th>
                <th>Son mesaj</th>
                <th>Okunmamış</th>
                <th>Sipariş</th>
                <th>Durum</th>
                <th>Son mesaj zamanı</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const name = sellerDisplayName(row);
                const active = row.conversation_id === conversation;
                return (
                  <tr
                    key={row.conversation_id}
                    style={active ? { background: 'var(--accent-soft)' } : undefined}
                  >
                    <td>
                      <div className="row gap">
                        <Avatar url={row.avatar_url} name={name} />
                        <div>
                          <strong>{name}</strong>
                          <div className="muted">
                            @{row.username ?? '—'}
                            {row.is_online ? ' · çevrimiçi' : ''}
                            {row.country_code ? ` · ${row.country_code}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="wrap-cell" style={{ maxWidth: 340 }}>
                      {row.last_preview || <span className="muted">—</span>}
                    </td>
                    <td>
                      {row.unread_count > 0 ? (
                        <Badge tone="red">{formatNumber(row.unread_count)}</Badge>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {row.open_orders > 0 ? (
                        <Badge tone="blue">{formatNumber(row.open_orders)} açık</Badge>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {row.waiting ? (
                        <Badge tone="amber">yanıt bekliyor</Badge>
                      ) : (
                        <span className="muted">—</span>
                      )}
                      {row.account_status && row.account_status !== 'active' ? (
                        <>
                          {' '}
                          <Badge tone={row.account_status === 'suspended' ? 'red' : 'gray'}>
                            {row.account_status === 'suspended'
                              ? 'askıda'
                              : row.account_status === 'restricted'
                                ? 'kısıtlı'
                                : row.account_status}
                          </Badge>
                        </>
                      ) : null}
                    </td>
                    <td className="muted">
                      {formatDateTime(row.last_inbound_at ?? row.last_reply_at ?? row.last_message_at)}
                    </td>
                    <td>
                      <button className="btn small" type="button" onClick={() => setConversation(row.conversation_id)}>
                        Aç
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pager total={total} limit={INBOX_LIMIT} offset={offset} onChange={setOffset} />
          <div className="muted" style={{ padding: '0 16px 12px', fontSize: 11.5 }}>
            En son mesajlaşan kullanıcılar en üstte listelenir. Sohbeti açtığınızda gelen mesajlar okundu
            işaretlenir; yanıtlar satıcı hesabı adına gider.{' '}
            {canReply ? '' : 'Yanıt yazmak için sellers.reply yetkisi gerekir.'}
            {canOrder ? '' : ' Sipariş onaylamak için sellers.orders yetkisi gerekir.'}
          </div>
        </div>
      )}
    </>
  );
}

/* ============================================================ siparişler */

function OrdersTab({
  sellerId,
  canOrder,
  onChanged,
  onOpenConversation,
}: {
  sellerId: string;
  canOrder: boolean;
  onChanged: () => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search.trim());
  const [action, setAction] = useState<{ order: SellerOrderRow; kind: 'complete' | 'cancel' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setOffset(0);
  }, [status, debounced]);

  const list = useAsync<SellerOrderRow[]>(
    () =>
      rpc<SellerOrderRow[]>('admin_seller_orders', {
        p_seller_id: sellerId,
        p_status: status || null,
        p_search: debounced || null,
        p_limit: ORDERS_LIMIT,
        p_offset: offset,
      }),
    [sellerId, status, debounced, offset],
  );
  const rows = list.data ?? [];
  const total = rows[0]?.total ?? 0;

  async function runAction(reason: string) {
    if (!action || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await rpc<{ status?: string; coins?: number; already?: boolean; order_no?: number }>(
        'admin_seller_order_action',
        {
          p_order_id: action.order.order_id,
          p_action: action.kind,
          p_reason: reason.trim() || null,
        },
      );
      if (action.kind === 'complete') {
        setNotice(
          result.already
            ? `#FC-${action.order.order_no} zaten tamamlanmıştı.`
            : `#FC-${action.order.order_no} onaylandı; ${formatNumber(result.coins ?? action.order.coins)} coin kullanıcının cüzdanına yüklendi.`,
        );
      } else {
        setNotice(
          result.already
            ? `#FC-${action.order.order_no} zaten iptal edilmişti.`
            : `#FC-${action.order.order_no} iptal edildi; kullanıcıya bilgi mesajı gönderildi.`,
        );
      }
      setAction(null);
      list.reload();
      onChanged();
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <select
          className="input"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Sipariş durumu"
        >
          <option value="">Tüm siparişler</option>
          <option value="open">Açık (onay bekleyen)</option>
          <option value="awaiting_payment">Ödeme bekliyor</option>
          <option value="receipt_sent">Dekont gönderildi</option>
          <option value="completed">Tamamlandı</option>
          <option value="cancelled">İptal edildi</option>
        </select>
        <label className="search-box">
          <input
            placeholder="Kullanıcı adı, ad veya #FC-1001 ara…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {notice && <div className="alert success">{notice}</div>}
      {list.loading && rows.length === 0 && <Loading label="Siparişler yükleniyor…" />}
      {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
      {!list.loading && !list.error && rows.length === 0 && (
        <Empty
          title="Sipariş bulunamadı"
          hint="Kullanıcı sohbetteki teklif kartından paket ve ödeme yöntemi seçtiğinde sipariş buraya düşer."
        />
      )}

      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sipariş</th>
                <th>Alıcı</th>
                <th>Paket</th>
                <th>Tutar / Ödeme</th>
                <th>Durum</th>
                <th>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = orderStatusMeta(row.status);
                const open = row.status === 'awaiting_payment' || row.status === 'receipt_sent';
                const name = sellerDisplayName({
                  first_name: row.buyer_first_name,
                  last_name: row.buyer_last_name,
                  username: row.buyer_username,
                });
                return (
                  <tr key={row.order_id}>
                    <td>
                      <strong>#FC-{row.order_no}</strong>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {formatDateTime(row.created_at)}
                      </div>
                    </td>
                    <td>
                      <div className="row gap">
                        <Avatar url={row.buyer_avatar_url} name={name} />
                        <div>
                          <strong>{name}</strong>
                          <div className="muted">@{row.buyer_username ?? '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {row.package_name}
                      <div className="muted">{formatNumber(row.coins)} coin</div>
                    </td>
                    <td>
                      <strong>{usdMinor(row.price_minor)}</strong>
                      <div className="muted">{row.payment_title || methodLabel(row.payment_method)}</div>
                    </td>
                    <td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      {row.status === 'completed' && row.completed_at ? (
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          {formatDateTime(row.completed_at)}
                          {row.completed_by_username ? ` · @${row.completed_by_username}` : ''}
                        </div>
                      ) : null}
                      {row.status === 'cancelled' && row.cancel_reason ? (
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          {row.cancel_reason}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div className="row gap wrap" style={{ gap: 6 }}>
                        <button className="btn small" type="button" onClick={() => onOpenConversation(row.conversation_id)}>
                          Sohbet
                        </button>
                        {canOrder && open && (
                          <>
                            <button
                              className="btn small primary"
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setAction({ order: row, kind: 'complete' });
                              }}
                            >
                              Onayla
                            </button>
                            <button
                              className="btn small danger"
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setAction({ order: row, kind: 'cancel' });
                              }}
                            >
                              İptal
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pager total={total} limit={ORDERS_LIMIT} offset={offset} onChange={setOffset} />
          <div className="muted" style={{ padding: '0 16px 12px', fontSize: 11.5 }}>
            Dekont sohbette görsel/dosya olarak geldiğinde banka havalesi siparişi otomatik olarak
            “Dekont gönderildi” durumuna geçer. Kart/kripto siparişlerinde ödeme bağlantısı sohbette
            otomatik oluşturulur; ödeme onaylanınca sipariş kendiliğinden tamamlanır ve coinler
            yüklenir. Onayladığınızda coinler kullanıcının cüzdanına yüklenir, iptal ettiğinizde
            kullanıcıya neden bilgi mesajı olarak gider.
          </div>
        </div>
      )}

      <ReasonModal
        open={action !== null}
        title={
          action?.kind === 'complete'
            ? `Siparişi onayla · #FC-${action.order.order_no}`
            : `Siparişi iptal et · #FC-${action?.order.order_no ?? ''}`
        }
        description={
          action
            ? `${action.order.package_name} · ${formatNumber(action.order.coins)} coin · ${usdMinor(
                action.order.price_minor,
              )} · ${action.order.payment_title || methodLabel(action.order.payment_method)} · @${
                action.order.buyer_username ?? '—'
              }`
            : undefined
        }
        confirmLabel={action?.kind === 'complete' ? 'Onayla ve coin yükle' : 'Siparişi iptal et'}
        danger={action?.kind === 'cancel'}
        reasonRequired={action?.kind === 'cancel'}
        minReasonLength={3}
        reasonLabel={action?.kind === 'complete' ? 'Not (isteğe bağlı)' : 'İptal nedeni'}
        reasonPlaceholder={
          action?.kind === 'complete'
            ? action.order.payment_method === 'bank_transfer'
              ? 'Dekont kontrolüne dair kısa not…'
              : 'Ödeme kontrolüne dair kısa not…'
            : 'Ör. Dekontta tutar/hesap eşleşmiyor…'
        }
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void runAction(reason)}
      >
        {action?.kind === 'complete' && (
          <InfoBanner title="Coin yükleme onayı" tone="warning">
            Bu işlem geri alınamaz: <strong>{formatNumber(action.order.coins)} coin</strong> kullanıcının
            cüzdanına yüklenir, finans kaydı oluşturulur ve kullanıcıya mesaj + bildirim gider.
          </InfoBanner>
        )}
        {action?.kind === 'cancel' && (
          <InfoBanner tone="warning">
            Sipariş iptal edilir ve yazdığınız neden kullanıcıya sohbette bilgi mesajı olarak iletilir.
          </InfoBanner>
        )}
      </ReasonModal>
    </>
  );
}

/* ============================================================ paketler */

interface PackageFormState {
  id: string | null;
  code: string;
  name: string;
  coins: string;
  price: string;
  compareStoreCode: string;
  comparePrice: string;
  badge: string;
  active: boolean;
  sortOrder: string;
  reason: string;
}

const EMPTY_PACKAGE: PackageFormState = {
  id: null,
  code: '',
  name: '',
  coins: '',
  price: '',
  compareStoreCode: '',
  comparePrice: '',
  badge: '',
  active: true,
  sortOrder: '',
  reason: '',
};

function PackagesTab({
  sellerId,
  detail,
  canManage,
  onChanged,
}: {
  sellerId: string;
  detail: SellerDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [form, setForm] = useState<PackageFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const storePackages = useAsync<{ rows: CoinPackageOption[] } | null>(
    () => (canManage ? rpc<{ rows: CoinPackageOption[] }>('admin_list_coin_packages').catch(() => null) : Promise.resolve(null)),
    [canManage],
  );
  const storeRows = useMemo(
    () => (storePackages.data?.rows ?? []).filter((pkg) => pkg.active !== false),
    [storePackages.data],
  );

  function startCreate() {
    setFormError(null);
    const nextSort = detail.packages.reduce((max, pkg) => Math.max(max, pkg.sort_order), 0) + 1;
    setForm({ ...EMPTY_PACKAGE, sortOrder: String(nextSort) });
  }

  function startEdit(pkg: SellerPackageRow) {
    setFormError(null);
    setForm({
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      coins: String(pkg.coins),
      price: (pkg.price_minor / 100).toFixed(2),
      compareStoreCode: pkg.compare_store_code ?? '',
      comparePrice: pkg.compare_price_minor !== null ? (pkg.compare_price_minor / 100).toFixed(2) : '',
      badge: pkg.badge ?? '',
      active: pkg.active,
      sortOrder: String(pkg.sort_order),
      reason: '',
    });
  }

  async function save() {
    if (!form || busy) return;
    const coins = Math.round(Number(form.coins));
    const priceMinor = Math.round(Number(form.price) * 100);
    const compareMinor = form.comparePrice.trim() === '' ? null : Math.round(Number(form.comparePrice) * 100);
    if (!form.id && !/^[a-z0-9_]{3,24}$/.test(form.code.trim().toLowerCase())) {
      setFormError('Paket kodu 3-24 karakter olmalı; küçük harf, rakam ve alt çizgi içermelidir.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Paket adı zorunludur.');
      return;
    }
    if (!Number.isFinite(coins) || coins <= 0) {
      setFormError('Coin miktarı sıfırdan büyük bir tam sayı olmalıdır.');
      return;
    }
    if (!Number.isFinite(priceMinor) || priceMinor <= 0) {
      setFormError('Fiyat sıfırdan büyük olmalıdır (USD).');
      return;
    }
    if (compareMinor !== null && (!Number.isFinite(compareMinor) || compareMinor <= 0)) {
      setFormError('Mağaza karşılaştırma fiyatı sıfırdan büyük olmalıdır veya boş bırakılmalıdır.');
      return;
    }
    const sortOrder = form.sortOrder.trim() === '' ? null : Math.round(Number(form.sortOrder));
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_seller_package_upsert', {
        p_seller_id: sellerId,
        p_package_id: form.id,
        p_code: form.id ? null : form.code.trim().toLowerCase(),
        p_name: form.name.trim(),
        p_coins: coins,
        p_price_minor: priceMinor,
        p_compare_store_code: form.compareStoreCode || null,
        p_compare_price_minor: compareMinor,
        p_badge: form.badge || null,
        p_active: form.active,
        p_sort_order: sortOrder,
        p_reason: form.reason.trim() || null,
      });
      setNotice(form.id ? 'Paket güncellendi.' : 'Yeni paket eklendi.');
      setForm(null);
      onChanged();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const statusOptions = useMemo(() => {
    if (!form?.compareStoreCode) return [];
    if (storeRows.some((pkg) => pkg.code === form.compareStoreCode)) return [];
    return [form.compareStoreCode];
  }, [form?.compareStoreCode, storeRows]);

  // Formdaki anlık değerlerden kullanıcıya gösterilecek paket özeti.
  const previewCoins = form ? Math.max(0, Math.round(Number(form.coins) || 0)) : 0;
  const previewPriceMinor = form ? Math.round(Number(form.price) * 100) : NaN;
  const previewPriceValid = Number.isFinite(previewPriceMinor) && previewPriceMinor > 0;
  const previewPickedStore = form
    ? storeRows.find((pkg) => pkg.code === form.compareStoreCode)
    : undefined;
  const previewStoreMinor = form
    ? form.comparePrice.trim() !== ''
      ? Math.round(Number(form.comparePrice) * 100)
      : previewPickedStore?.price_minor ?? null
    : null;
  const previewDiscount =
    previewPriceValid &&
    previewStoreMinor !== null &&
    Number.isFinite(previewStoreMinor) &&
    previewStoreMinor > previewPriceMinor
      ? Math.round((1 - previewPriceMinor / previewStoreMinor) * 100)
      : null;
  const previewBadgeLabel = form
    ? SELLER_BADGE_OPTIONS.find((option) => option.value === form.badge)?.label
    : undefined;

  return (
    <>
      <InfoBanner title="Paket tasarımı nasıl görünür?">
        Kullanıcı teklif kartında paket adını, coin adedini, rozetini (Popüler / En avantajlı /
        Premium), satış fiyatını ve seçili mağaza paketinin üstü çizili fiyatıyla indirim oranını
        görür. Sıra küçükten büyüğe dizilir; pasif paketler yeni satın alımlarda görünmez.
      </InfoBanner>
      <Card
        title="Paketler"
        subtitle="Kullanıcıların teklif kartında gördüğü coin paketleri. Ad, coin adedi, fiyat, mağaza karşılaştırması, rozet ve sıra buradan yönetilir; fiyatlar USD saklanır ve uygulama her ülkenin para birimine çevirir."
        actions={
          canManage ? (
            <button className="btn primary small" type="button" onClick={startCreate}>
              Yeni paket
            </button>
          ) : undefined
        }
      >
        {notice && <div className="alert success">{notice}</div>}
        {detail.packages.length === 0 ? (
          <Empty title="Henüz paket yok" hint="Yeni paket ekleyerek teklif kartını hazırlayın." />
        ) : (
          <div className="package-grid">
            {detail.packages.map((pkg) => {
              const storePrice = pkg.compare_price_minor ?? pkg.store_price_minor;
              const savings =
                storePrice && storePrice > pkg.price_minor
                  ? Math.round((1 - pkg.price_minor / storePrice) * 100)
                  : null;
              const perThousand =
                pkg.coins > 0 ? pkg.price_minor / 100 / pkg.coins * 1000 : null;
              const badgeLabel = SELLER_BADGE_OPTIONS.find((option) => option.value === pkg.badge)?.label;
              return (
                <Card key={pkg.id} className={pkg.active ? 'package-card' : 'package-card inactive'}>
                  <div className="package-head">
                    <div>
                      <div className="row gap wrap" style={{ alignItems: 'center' }}>
                        <h3>{pkg.name}</h3>
                        {pkg.badge && badgeLabel ? <Badge tone="violet">{badgeLabel}</Badge> : null}
                        <Badge tone={pkg.active ? 'green' : 'gray'}>
                          {pkg.active ? 'Aktif' : 'Pasif'}
                        </Badge>
                      </div>
                      <code>{pkg.code}</code>
                    </div>
                    <div className="package-price">{usdMinor(pkg.price_minor)}</div>
                  </div>
                  <div className="package-coins">
                    <strong>{formatNumber(pkg.coins)} coin</strong>
                    <span className="muted">
                      {perThousand !== null ? `1.000 coin ≈ $${perThousand.toFixed(2)}` : '—'}
                    </span>
                  </div>
                  <dl className="kv compact">
                    <div>
                      <dt>Mağaza karşılaştırması</dt>
                      <dd>
                        {pkg.compare_store_code || storePrice ? (
                          <>
                            <div>
                              {pkg.store_name ?? pkg.compare_store_code ?? 'Mağaza paketi'}
                              {pkg.store_coins ? ` · ${formatNumber(pkg.store_coins)} coin` : ''}
                            </div>
                            <div className="muted">
                              {storePrice ? usdMinor(storePrice) : 'fiyat yok'}
                              {savings !== null ? ` · %${savings} indirim` : ''}
                            </div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Sıra</dt>
                      <dd>{pkg.sort_order}</dd>
                    </div>
                  </dl>
                  {canManage && (
                    <div className="row gap">
                      <button className="btn small" type="button" onClick={() => startEdit(pkg)}>
                        Düzenle
                      </button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={form !== null}
        title={form?.id ? 'Paketi düzenle' : 'Yeni paket'}
        subtitle="Fiyatları USD olarak girin (ör. 7.49 = $7.49)."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" type="button" disabled={busy} onClick={() => setForm(null)}>
              Vazgeç
            </button>
            <button className="btn primary" type="button" disabled={busy} onClick={() => void save()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div className="package-coins" style={{ marginTop: 0 }}>
              <strong>
                {form.name.trim() || 'Paket adı'} · {formatNumber(previewCoins)} coin ·{' '}
                {previewPriceValid ? usdMinor(previewPriceMinor) : 'fiyat girilmedi'}
              </strong>
              <span className="muted">
                {form.badge && previewBadgeLabel ? `Rozet: ${previewBadgeLabel} · ` : 'Rozet yok · '}
                {previewStoreMinor !== null &&
                Number.isFinite(previewStoreMinor) &&
                previewStoreMinor > 0
                  ? `Mağaza ${usdMinor(previewStoreMinor)}${
                      previewDiscount !== null ? ` · %${previewDiscount} indirim` : ''
                    }`
                  : 'Mağaza karşılaştırması yok'}
              </span>
            </div>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <Field label="Paket kodu" required hint={form.id ? 'Kod sonradan değiştirilemez.' : '3-24 karakter; küçük harf, rakam, alt çizgi.'}>
                <input
                  value={form.code}
                  disabled={form.id !== null}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="fc_2500"
                />
              </Field>
              <Field label="Paket adı" required hint="Kullanıcının kartta gördüğü ad (en fazla 60 karakter).">
                <input
                  value={form.name}
                  maxLength={60}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="2,500 Coins"
                />
              </Field>
              <Field label="Coin adedi (miktar)" required>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.coins}
                  onChange={(event) => setForm({ ...form, coins: event.target.value })}
                  placeholder="2500"
                />
              </Field>
              <Field label="Fastcoin satış fiyatı (USD)" required hint="Ör. 13.99 = $13.99. Kullanıcı kendi para biriminde görür.">
                <input
                  inputMode="decimal"
                  value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                  placeholder="13.99"
                />
              </Field>
              <Field label="Mağaza paketi (karşılaştırma)" hint="Kartta üstü çizili mağaza fiyatı bu paketten gelir.">
                {storeRows.length > 0 ? (
                  <select
                    value={form.compareStoreCode}
                    onChange={(event) => {
                      const code = event.target.value;
                      const picked = storeRows.find((pkg) => pkg.code === code);
                      setForm({
                        ...form,
                        compareStoreCode: code,
                        comparePrice: code ? '' : form.comparePrice,
                        ...(picked && !form.name.trim()
                          ? { coins: String(picked.total_coins), name: `${picked.total_coins.toLocaleString('tr-TR')} Coins` }
                          : {}),
                      });
                    }}
                  >
                    <option value="">Karşılaştırma yok</option>
                    {statusOptions.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                    {storeRows.map((pkg) => (
                      <option key={pkg.code} value={pkg.code}>
                        {pkg.name} · {formatNumber(pkg.total_coins)} coin · {usdMinor(pkg.price_minor)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.compareStoreCode}
                    onChange={(event) => setForm({ ...form, compareStoreCode: event.target.value })}
                    placeholder="Mağaza paket kodu (ör. pc_2000)"
                  />
                )}
              </Field>
              <Field label="Mağaza fiyatı (USD, isteğe bağlı)" hint="Boş bırakılırsa seçilen mağaza paketinin fiyatı kullanılır.">
                <input
                  inputMode="decimal"
                  value={form.comparePrice}
                  onChange={(event) => setForm({ ...form, comparePrice: event.target.value })}
                  placeholder="19.99"
                />
              </Field>
              <Field label="Rozet (paket tasarımı)">
                <select value={form.badge} onChange={(event) => setForm({ ...form, badge: event.target.value })}>
                  {SELLER_BADGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Sıra" hint="Küçük sayı önce gösterilir.">
                <input
                  type="number"
                  inputMode="numeric"
                  value={form.sortOrder}
                  onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                  placeholder="1"
                />
              </Field>
            </div>
            <div className="row gap wrap" style={{ marginTop: 10, alignItems: 'center' }}>
              <label className="check-row inline">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(event) => setForm({ ...form, active: event.target.checked })}
                />
                <span>Aktif (teklif kartında görünür)</span>
              </label>
            </div>
            <Field label="Denetim notu (isteğe bağlı)">
              <input
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Ör. kampanya fiyatı güncellendi"
              />
            </Field>
            {formError && <div className="alert error">{formError}</div>}
          </>
        )}
      </Modal>
    </>
  );
}

/* ============================================================ ödeme yöntemleri */

interface MethodFormState {
  id: string | null;
  method: string;
  title: string;
  instructions: string;
  details: string;
  active: boolean;
  sortOrder: string;
  reason: string;
}

function MethodsTab({
  sellerId,
  detail,
  canManage,
  onChanged,
}: {
  sellerId: string;
  detail: SellerDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [form, setForm] = useState<MethodFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<SellerMethodRow | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const used = useMemo(() => new Set(detail.methods.map((m) => m.method)), [detail.methods]);
  const availableMethods = SELLER_METHOD_OPTIONS.filter((method) => !used.has(method));

  // Banka alanları ile JSON kutusu aynı veriyi görür: JSON bozuksa alanlar
  // boş kalır ve kullanıcıya düzeltmesi gereken yer söylenir.
  const parsedDetails = useMemo(() => {
    if (!form) return null;
    const raw = form.details.trim();
    if (!raw || raw === '{}') return {};
    try {
      const parsed: unknown = JSON.parse(form.details.trim() || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }, [form?.details]);

  function detailValue(key: string): string {
    if (!parsedDetails) return '';
    const direct = parsedDetails[key];
    if (typeof direct === 'string') return direct;
    if (direct !== null && direct !== undefined && typeof direct !== 'object') return String(direct);
    // Eski kayıtlar serbest başlıkla gelmiş olabilir ("ACH Routing Number").
    const alias = Object.keys(parsedDetails).find((name) => canonicalDetailKey(name) === key);
    return alias ? String(parsedDetails[alias] ?? '') : '';
  }

  function setDetailField(key: string, value: string) {
    if (!form || !parsedDetails) return;
    const next: Record<string, unknown> = { ...parsedDetails };
    for (const name of Object.keys(next)) {
      if (name !== key && canonicalDetailKey(name) === key) delete next[name];
    }
    if (value.trim()) next[key] = value;
    else delete next[key];
    setForm({ ...form, details: JSON.stringify(next, null, 2) });
  }

  /** Kart/kripto yöntemindeki sabit ödeme bağlantısı (kanonik anahtar + eski takma adlar). */
  function linkValue(): string {
    if (!parsedDetails) return '';
    for (const [name, value] of Object.entries(parsedDetails)) {
      if (!isPaymentLinkDetailKey(name)) continue;
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (typeof value === 'number') return String(value);
    }
    return '';
  }

  function setLinkField(value: string) {
    if (!form || !parsedDetails) return;
    const next: Record<string, unknown> = { ...parsedDetails };
    for (const name of Object.keys(next)) {
      if (isPaymentLinkDetailKey(name)) delete next[name];
    }
    if (value.trim()) next[PAYMENT_LINK_FIELD.key] = value.trim();
    setForm({ ...form, details: JSON.stringify(next, null, 2) });
  }

  const currentLink = form && parsedDetails ? linkValue() : '';
  const currentLinkValid = /^https?:\/\/\S+$/i.test(currentLink);

  function startCreate() {
    setFormError(null);
    const nextSort = detail.methods.reduce((max, m) => Math.max(max, m.sort_order), 0) + 1;
    const method = availableMethods[0] ?? 'card';
    setForm({
      id: null,
      method,
      title: methodLabel(method),
      instructions: '',
      details: '{}',
      active: true,
      sortOrder: String(nextSort),
      reason: '',
    });
  }

  function startEdit(method: SellerMethodRow) {
    setFormError(null);
    setForm({
      id: method.id,
      method: method.method,
      title: method.title,
      instructions: method.instructions ?? '',
      details: JSON.stringify(method.details ?? {}, null, 2),
      active: method.active,
      sortOrder: String(method.sort_order),
      reason: '',
    });
  }

  async function save() {
    if (!form || busy) return;
    if (!form.title.trim()) {
      setFormError('Yöntem başlığı zorunludur.');
      return;
    }
    let details: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(form.details.trim() || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('not-object');
      }
      details = parsed as Record<string, unknown>;
    } catch {
      setFormError('Ek bilgiler geçerli bir JSON nesnesi olmalıdır (ör. {"iban": "TR…"} veya boş bırakın).');
      return;
    }
    if (form.method === 'card' || form.method === 'crypto') {
      const linkKeys = Object.keys(details).filter((key) => isPaymentLinkDetailKey(key));
      if (linkKeys.length > 0) {
        const pickedKey = linkKeys.find((key) => details[key] !== null && String(details[key]).trim() !== '');
        const raw = pickedKey ? String(details[pickedKey]).trim() : '';
        for (const key of linkKeys) delete details[key];
        if (raw) {
          let valid = false;
          try {
            const url = new URL(raw);
            valid = url.protocol === 'http:' || url.protocol === 'https:';
          } catch {
            valid = false;
          }
          if (!valid) {
            setFormError(
              'Ödeme bağlantısı http:// veya https:// ile başlayan geçerli bir adres olmalıdır.'
            );
            return;
          }
          details[PAYMENT_LINK_FIELD.key] = raw;
        }
      }
    }
    const sortOrder = form.sortOrder.trim() === '' ? null : Math.round(Number(form.sortOrder));
    setBusy(true);
    setFormError(null);
    try {
      await rpc('admin_seller_payment_method_upsert', {
        p_seller_id: sellerId,
        p_method_id: form.id,
        p_method: form.id ? null : form.method,
        p_title: form.title.trim(),
        p_instructions: form.instructions.trim() || null,
        p_details: details,
        p_active: form.active,
        p_sort_order: sortOrder,
        p_reason: form.reason.trim() || null,
      });
      setNotice(form.id ? 'Ödeme yöntemi güncellendi.' : 'Yeni ödeme yöntemi eklendi.');
      setForm(null);
      onChanged();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(method: SellerMethodRow, reason: string) {
    if (toggleBusy) return;
    setToggleBusy(true);
    setToggleError(null);
    try {
      await rpc('admin_seller_payment_method_upsert', {
        p_seller_id: sellerId,
        p_method_id: method.id,
        p_method: null,
        p_title: method.title,
        p_instructions: method.instructions ?? null,
        p_details: method.details ?? {},
        p_active: !method.active,
        p_sort_order: method.sort_order,
        p_reason: reason.trim() || null,
      });
      setNotice(
        method.active
          ? `${methodLabel(method.method)} kapatıldı; kullanıcıya gösterilmiyor.`
          : `${methodLabel(method.method)} açıldı; kullanıcı seçebilir.`
      );
      setToggleTarget(null);
      onChanged();
    } catch (err) {
      setToggleError(friendlyError(err));
    } finally {
      setToggleBusy(false);
    }
  }

  return (
    <>
      <Card
        title="Ödeme yöntemleri"
        subtitle="Kullanıcının teklif kartında seçebileceği yöntemler. Kart ve kripto yöntemine ödeme bağlantısı (link) eklersen paket satın alımları doğrudan o adrese bağlanır ve uygulamanın içinde açılır; banka transferi için IBAN ve hesap bilgileri sipariş kartında gösterilir."
        actions={
          canManage && availableMethods.length > 0 ? (
            <button className="btn primary small" type="button" onClick={startCreate}>
              Yeni yöntem
            </button>
          ) : undefined
        }
        padded={false}
      >
        {notice && (
          <div style={{ padding: '10px 16px 0' }}>
            <div className="alert success">{notice}</div>
          </div>
        )}
        {detail.methods.length === 0 ? (
          <Empty title="Henüz ödeme yöntemi yok" hint="Kart, kripto veya banka transferi ekleyin." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Yöntem</th>
                  <th>Talimatlar</th>
                  <th>Ek bilgiler</th>
                  <th>Durum</th>
                  <th>Sıra</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {detail.methods.map((method) => {
                  const detailEntries = Object.entries(method.details ?? {});
                  const paymentLink = findPaymentLink(method.details ?? {});
                  const otherEntries = detailEntries.filter(([key]) => !isPaymentLinkDetailKey(key));
                  return (
                    <tr key={method.id}>
                      <td>
                        <strong>{method.title}</strong>
                        <div className="muted">{methodLabel(method.method)}</div>
                      </td>
                      <td className="wrap-cell" style={{ maxWidth: 360 }}>
                        {method.instructions ? (
                          <div style={{ whiteSpace: 'pre-wrap' }}>{method.instructions}</div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {paymentLink ? (
                          <div style={{ fontSize: 12, marginBottom: otherEntries.length > 0 ? 6 : 0 }}>
                            <Badge tone="green">Ödeme bağlantısı bağlı</Badge>
                            <div className="muted" style={{ wordBreak: 'break-all', marginTop: 2 }}>
                              {paymentLink}
                            </div>
                          </div>
                        ) : null}
                        {otherEntries.length > 0 ? (
                          <div className="muted" style={{ fontSize: 12 }}>
                            {otherEntries.map(([key, value]) => (
                              <div key={key}>
                                <code>{detailLabel(key)}</code>: {String(value)}
                              </div>
                            ))}
                          </div>
                        ) : !paymentLink ? (
                          method.method === 'bank_transfer' ? (
                            <Badge tone={method.active ? 'amber' : 'gray'}>
                              Banka bilgisi girilmemiş — kullanıcı IBAN göremez
                            </Badge>
                          ) : method.method === 'card' || method.method === 'crypto' ? (
                            <Badge tone="slate">Otomatik ödeme sayfası (sağlayıcı)</Badge>
                          ) : (
                            <span className="muted">—</span>
                          )
                        ) : null}
                      </td>
                      <td>{method.active ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Pasif</Badge>}</td>
                      <td className="muted">{method.sort_order}</td>
                      {canManage && (
                        <td>
                          <div className="row gap">
                            <button
                              className="btn small"
                              type="button"
                              onClick={() => {
                                setToggleError(null);
                                setToggleTarget(method);
                              }}
                            >
                              {method.active ? 'Kapat' : 'Aç'}
                            </button>
                            <button className="btn small" type="button" onClick={() => startEdit(method)}>
                              Düzenle
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={form !== null}
        title={form?.id ? 'Ödeme yöntemini düzenle' : 'Yeni ödeme yöntemi'}
        subtitle="Talimatlar sipariş anında kullanıcıya gösterilir; her ödemede güncel talimatı yazın."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" type="button" disabled={busy} onClick={() => setForm(null)}>
              Vazgeç
            </button>
            <button className="btn primary" type="button" disabled={busy} onClick={() => void save()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <Field label="Ödeme türü" required hint={form.id ? 'Tür sonradan değiştirilemez.' : undefined}>
                <select
                  value={form.method}
                  disabled={form.id !== null}
                  onChange={(event) => {
                    const method = event.target.value;
                    setForm({
                      ...form,
                      method,
                      title: form.title === methodLabel(form.method) || !form.title.trim() ? methodLabel(method) : form.title,
                    });
                  }}
                >
                  {(form.id ? [form.method] : availableMethods).map((method) => (
                    <option key={method} value={method}>
                      {methodLabel(method)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Başlık" required hint="Kartta görünen ad (ör. Card, Crypto, Bank Transfer).">
                <input
                  value={form.title}
                  maxLength={60}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="Card"
                />
              </Field>
              <Field label="Sıra" hint="Küçük sayı önce gösterilir.">
                <input
                  type="number"
                  inputMode="numeric"
                  value={form.sortOrder}
                  onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                  placeholder="1"
                />
              </Field>
            </div>
            <Field
              label="Talimatlar (İngilizce)"
              hint="Sipariş mesajına eklenir. Ör. IBAN, hesap adı veya kart linkinin nasıl gönderileceği."
            >
              <textarea
                rows={5}
                maxLength={2000}
                value={form.instructions}
                onChange={(event) => setForm({ ...form, instructions: event.target.value })}
                placeholder="Pay by bank transfer. Our team will share the account details (IBAN) in this chat…"
              />
            </Field>
            {form.method === 'card' || form.method === 'crypto' ? (
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div>
                  <strong>Ödeme bağlantısı (link)</strong>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    Buraya bir ödeme sayfası adresi koyarsan paket satın alımına doğrudan bağlanır:
                    kullanıcı {methodLabel(form.method)} ile ödemeyi seçtiğinde sipariş açılır ve bu
                    sayfa uygulamanın içindeki tarayıcıda açılır. Boş bırakırsan sistem kendi ödeme
                    sayfasını üretir ve ödeme onaylanınca coinler otomatik yüklenir. Bağlantıyla gelen
                    siparişlerin onayı Siparişler sekmesinden elle verilir.
                  </div>
                </div>
                <Field
                  label="Ödeme sayfası adresi"
                  hint="http:// veya https:// ile başlamalı. Bağlantı sipariş anında karta kopyalanır; sonraki değişiklikler yeni siparişleri etkiler."
                >
                  <input
                    value={currentLink}
                    disabled={parsedDetails === null}
                    onChange={(event) => setLinkField(event.target.value)}
                    placeholder={PAYMENT_LINK_FIELD.placeholder}
                  />
                </Field>
                {parsedDetails === null ? (
                  <div className="alert error">
                    Aşağıdaki JSON geçerli bir nesne değil; alan boş görünüyor. Önce JSON kutusunu
                    düzelt ya da içini {'{}'} bırak.
                  </div>
                ) : currentLink ? (
                  currentLinkValid ? (
                    <div className="row gap wrap" style={{ alignItems: 'center', gap: 8 }}>
                      <Badge tone="green">Bağlantı bağlı</Badge>
                      <a
                        href={currentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: 12.5, wordBreak: 'break-all' }}
                      >
                        {currentLink}
                      </a>
                    </div>
                  ) : (
                    <div className="alert error">
                      Adres http:// veya https:// ile başlamalı; kaydetmeden önce düzelt.
                    </div>
                  )
                ) : (
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    Boş: sağlayıcı üzerinden otomatik ödeme sayfası kullanılır.
                  </div>
                )}
              </div>
            ) : null}
            {form.method === 'bank_transfer' ? (
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  display: 'grid',
                  gap: 10,
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>Banka bilgileri</strong>
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    Bu alanlar sipariş kartında kullanıcının dilinde etiketlenir ve her satırın
                    yanındaki düğmeyle tek dokunuşta kopyalanır. Sigo ID kullanıcıda otomatik
                    görünür; buraya yazmana gerek yok.
                  </div>
                </div>
                {BANK_DETAIL_FIELDS.map((field) => (
                  <Field key={field.key} label={field.label}>
                    <input
                      value={detailValue(field.key)}
                      maxLength={200}
                      onChange={(event) => setDetailField(field.key, event.target.value)}
                      placeholder={field.placeholder}
                    />
                  </Field>
                ))}
                {parsedDetails === null ? (
                  <div className="alert error" style={{ gridColumn: '1 / -1' }}>
                    Aşağıdaki JSON geçerli bir nesne değil; alanlar boş görünüyor. Önce JSON
                    kutusunu düzelt ya da içini {'{}'} bırak.
                  </div>
                ) : Object.keys(parsedDetails).length === 0 ? (
                  <div
                    className="alert"
                    style={{
                      gridColumn: '1 / -1',
                      background: 'rgba(245, 158, 11, 0.14)',
                      borderColor: 'rgba(245, 158, 11, 0.5)',
                    }}
                  >
                    Banka bilgileri boş. Bu şekilde kaydedersen kullanıcı IBAN göremez; sipariş
                    kartında yalnızca bilgilerin sohbette paylaşılacağı yazar. Kullanıcının
                    havale yapabilmesi için en az IBAN ve hesap sahibi adını doldur.
                  </div>
                ) : null}
              </div>
            ) : null}
            <Field
              label="Gelişmiş: ek bilgiler (JSON)"
              hint='İsteğe bağlı; banka bilgileri ve ödeme bağlantısı yukarıdaki alanlardan buraya yazılır. Satır satır "anahtar: değer" olarak sipariş mesajına da eklenir.'
            >
              <textarea
                rows={4}
                value={form.details}
                onChange={(event) => setForm({ ...form, details: event.target.value })}
                style={{ fontFamily: 'monospace', fontSize: 12.5 }}
              />
            </Field>
            <div className="row gap wrap" style={{ marginTop: 4, alignItems: 'center' }}>
              <label className="check-row inline">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(event) => setForm({ ...form, active: event.target.checked })}
                />
                <span>Aktif (kullanıcı seçebilir)</span>
              </label>
            </div>
            <Field label="Denetim notu (isteğe bağlı)">
              <input
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Ör. IBAN güncellendi"
              />
            </Field>
            {formError && <div className="alert error">{formError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={toggleTarget !== null}
        title={
          toggleTarget
            ? `${methodLabel(toggleTarget.method)} yöntemini ${toggleTarget.active ? 'kapat' : 'aç'}`
            : 'Ödeme yöntemi'
        }
        description={
          toggleTarget
            ? toggleTarget.active
              ? 'Kapatınca kullanıcı bu yöntemi cüzdanda ve teklif kartında göremez, yeni siparişte seçemez. Açık siparişlerin ödeme bağlantısı etkilenmez.'
              : 'Açınca kullanıcı bu yöntemi tekrar görebilir ve yeni siparişte seçebilir.'
            : undefined
        }
        confirmLabel={toggleTarget?.active ? 'Kapat' : 'Aç'}
        danger={Boolean(toggleTarget?.active)}
        busy={toggleBusy}
        error={toggleError}
        onCancel={() => {
          if (!toggleBusy) {
            setToggleTarget(null);
            setToggleError(null);
          }
        }}
        onConfirm={(reason) => {
          if (toggleTarget) void toggleActive(toggleTarget, reason);
        }}
      />
    </>
  );
}

/* ============================================================ kampanya */

const CAMPAIGN_AUDIENCE_OPTIONS: { id: SellerCampaignAudience; label: string; hint: string }[] = [
  {
    id: 'all',
    label: 'Tüm kayıtlı hesaplar',
    hint: 'Uygun tüm aktif hesaplar; daha önce mesaj almış olsalar da gider.',
  },
  {
    id: 'new',
    label: 'Yeni hesaplar',
    hint: 'Bu satıcıdan hiç tanıtım ya da kampanya almamış hesaplar.',
  },
  {
    id: 'selected',
    label: 'Seçili hesaplar',
    hint: 'Aşağıdan arayıp tek tek seçtiğin hesaplar.',
  },
];

const CAMPAIGN_GENDER_OPTIONS: { id: SellerCampaignGender; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'female', label: 'Kadın' },
  { id: 'male', label: 'Erkek' },
];

const CAMPAIGN_GENDER_HINT: Record<SellerCampaignGender, string> = {
  all: 'Cinsiyet fark etmez; herkese gider.',
  female: 'Yalnızca kadın hesaplara gider.',
  male: 'Yalnızca erkek hesaplara gider.',
};

interface PackageCampaignState {
  included: boolean;
  price: string;
}

function parsePriceMinor(value: string): number | null {
  const clean = value.trim().replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(clean)) return null;
  const minor = Math.round(Number(clean) * 100);
  return minor >= 1 && minor <= 100000000 ? minor : null;
}

function campaignStatus(c: SellerCampaignRow): {
  label: string;
  tone: 'gray' | 'green' | 'amber' | 'blue' | 'red';
} {
  if (c.cancelled) return { label: 'İptal edildi', tone: 'gray' };
  if (c.pending > 0) {
    return { label: c.sent + c.skipped + c.failed > 0 ? 'Sürüyor' : 'Kuyrukta', tone: 'amber' };
  }
  if (c.sent === 0 && c.failed > 0) return { label: 'Hatalı', tone: 'red' };
  if (c.sent === 0 && c.skipped > 0) return { label: 'Atlandı', tone: 'gray' };
  return { label: 'Tamamlandı', tone: 'green' };
}

function PromoTab({
  sellerId,
  sellerName,
  detail,
  canManage,
  canReply,
  onChanged,
}: {
  sellerId: string;
  sellerName: string;
  detail: SellerDetail;
  canManage: boolean;
  canReply: boolean;
  onChanged: () => void;
}) {
  const stats = detail.stats;
  const seller = detail.seller;

  const activePackages = useMemo(
    () =>
      detail.packages
        .filter((pkg) => pkg.active)
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.coins - b.coins),
    [detail.packages],
  );
  const activeMethods = useMemo(
    () => detail.methods.filter((method) => method.active),
    [detail.methods],
  );

  const [body, setBody] = useState(seller.welcome_body ?? '');
  const [pkgState, setPkgState] = useState<Record<string, PackageCampaignState>>(() => {
    const init: Record<string, PackageCampaignState> = {};
    for (const pkg of detail.packages) {
      if (!pkg.active) continue;
      init[pkg.id] = { included: true, price: (pkg.price_minor / 100).toFixed(2) };
    }
    return init;
  });
  const [audience, setAudience] = useState<SellerCampaignAudience>(canManage ? 'all' : 'selected');
  const [gender, setGender] = useState<SellerCampaignGender>('all');
  const [picked, setPicked] = useState<SellerCampaignTarget[]>([]);
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search.trim());

  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState<SellerCampaignRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const counts = useAsync<SellerAudienceCounts>(
    () => rpc<SellerAudienceCounts>('admin_seller_audience_counts', { p_seller_id: sellerId }),
    [sellerId],
  );
  const history = useAsync<SellerCampaignRow[]>(
    () => rpc<SellerCampaignRow[]>('admin_seller_campaign_list', { p_seller_id: sellerId, p_limit: 20 }),
    [sellerId],
  );
  const targets = useAsync<SellerCampaignTarget[]>(
    () =>
      searchDebounced.length >= 2
        ? rpc<SellerCampaignTarget[]>('admin_seller_target_search', {
            p_seller_id: sellerId,
            p_search: searchDebounced,
            p_limit: 10,
          })
        : Promise.resolve([]),
    [sellerId, searchDebounced],
  );

  const selectedPkgs = activePackages
    .map((pkg) => {
      const state = pkgState[pkg.id];
      if (!state?.included) return null;
      const minor = parsePriceMinor(state.price);
      return { pkg, minor: minor ?? pkg.price_minor, valid: minor !== null };
    })
    .filter((item): item is { pkg: SellerPackageRow; minor: number; valid: boolean } => item !== null);
  const invalidPricePkgs = selectedPkgs.filter((item) => !item.valid);
  const hasPackages = selectedPkgs.length > 0;
  const noMethods = activeMethods.length === 0;

  const previewOffer: SellerOfferPayload = useMemo(
    () => ({
      type: 'offer',
      seller_id: seller.id,
      seller_name: seller.display_name,
      seller_title: seller.title_label,
      seller_username: seller.username,
      seller_avatar_url: seller.avatar_url,
      packages: activePackages
        .filter((pkg) => pkgState[pkg.id]?.included)
        .map((pkg) => {
          const state = pkgState[pkg.id];
          const minor = state ? parsePriceMinor(state.price) : null;
          return {
            id: pkg.id,
            code: pkg.code,
            name: pkg.name,
            coins: pkg.coins,
            price_usd_minor: minor ?? pkg.price_minor,
            store_usd_minor: pkg.compare_price_minor ?? pkg.store_price_minor,
            store_coins: pkg.store_coins,
            badge: pkg.badge,
          };
        }),
      methods: activeMethods.map((method) => ({ method: method.method, title: method.title })),
    }),
    [activePackages, activeMethods, pkgState, seller],
  );

  const countFor = (aud: 'all' | 'new', g: SellerCampaignGender): number => {
    const entry = counts.data?.[aud];
    if (!entry) return 0;
    return g === 'all' ? entry.total : entry[g];
  };
  const pickedInGender = picked.filter((item) => gender === 'all' || item.gender === gender);
  const estimated =
    audience === 'selected' ? pickedInGender.length : counts.data ? countFor(audience, gender) : null;

  const canBulk = canManage;
  const canSelected = canReply || canManage;
  const audienceAllowed = audience === 'selected' ? canSelected : canBulk;

  let formIssue: string | null = null;
  if (!seller.active) formIssue = 'Satıcı pasif durumda; kampanya gönderilemez.';
  else if (!seller.promo_enabled)
    formIssue = 'Satıcının otomatik tanıtım gönderimi kapalı; kampanya gönderilemez. Yeniden açmak için Ayarlar sekmesinden tanıtımı aç.';
  else if (!audienceAllowed)
    formIssue = 'Toplu gönderim için sellers.manage yetkisi gerekir; seçili hesaplara tek tek gönderebilirsin.';
  else if (!body.trim()) formIssue = 'Mesaj metni boş olamaz.';
  else if (body.length > 4000) formIssue = 'Mesaj en fazla 4000 karakter olabilir.';
  else if (!hasPackages) formIssue = 'Kampanya kartı için en az bir paket seçmelisin.';
  else if (invalidPricePkgs.length > 0)
    formIssue = 'Paket fiyatı geçersiz (0,01 $ ile 1.000.000 $ arasında, en fazla 2 ondalık).';
  else if (noMethods) formIssue = 'Satıcının aktif ödeme yöntemi yok; teklif kartı gönderilemez.';
  else if (audience === 'selected' && picked.length === 0) formIssue = 'En az bir hesap seçmelisin.';
  else if (audience === 'selected' && pickedInGender.length === 0)
    formIssue = 'Seçilen hesapların hiçbiri cinsiyet süzgecine uymuyor.';
  else if (estimated === 0) formIssue = 'Bu kitle ve cinsiyet seçiminde alıcı yok.';

  async function runQueue() {
    if (running || busy) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const result = await rpc<{ sent?: number; skipped?: number; failed?: number }>(
        'admin_seller_broadcast_run',
        { p_seller_id: sellerId },
      );
      setNotice(
        `Kuyruk işlendi: ${formatNumber(result.sent ?? 0)} gönderildi, ${formatNumber(
          result.skipped ?? 0,
        )} atlandı, ${formatNumber(result.failed ?? 0)} başarısız.`,
      );
      onChanged();
      history.reload();
      counts.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setRunning(false);
    }
  }

  async function sendCampaign(reason: string) {
    if (busy || formIssue) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await rpc<{ campaign_id?: string; queued?: number }>('admin_seller_campaign_send', {
        p_seller_id: sellerId,
        p_body: body.trim(),
        p_offer: {
          packages: selectedPkgs.map((item) => ({ id: item.pkg.id, price_usd_minor: item.minor })),
        },
        p_audience: audience,
        p_gender: gender,
        p_user_ids: audience === 'selected' ? pickedInGender.map((item) => item.user_id) : null,
        p_reason: reason.trim() || null,
      });
      const queued = result.queued ?? 0;
      let text = `${formatNumber(queued)} hesap kampanya kuyruğuna alındı.`;
      if (queued > 0 && queued <= 500) {
        const run = await rpc<{ sent?: number; skipped?: number; failed?: number }>(
          'admin_seller_broadcast_run',
          { p_seller_id: sellerId },
        );
        text += ` ${formatNumber(run.sent ?? 0)} mesaj hemen gönderildi`;
        const skipped = run.skipped ?? 0;
        const failed = run.failed ?? 0;
        if (skipped > 0 || failed > 0) {
          text += ` (${formatNumber(skipped)} atlandı, ${formatNumber(failed)} başarısız)`;
        }
        text += '.';
      } else if (queued > 500) {
        text +=
          ' Kuyruk dakikada 500 kişilik partiler halinde gönderilir; hemen tamamlamak için “Kuyruğu şimdi işle”ye basın.';
      }
      setNotice(text);
      if (audience === 'selected') setPicked([]);
      setConfirming(false);
      onChanged();
      history.reload();
      counts.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancelCampaign(reason: string) {
    if (!cancelling || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await rpc('admin_seller_campaign_cancel', {
        p_seller_id: sellerId,
        p_campaign_id: cancelling.campaign_id,
        p_reason: reason.trim() || null,
      });
      setNotice('Kampanya iptal edildi; kuyrukta bekleyen alıcılara mesaj gitmeyecek.');
      setCancelling(null);
      onChanged();
      history.reload();
      counts.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <InfoBanner title="Kampanya nasıl çalışır?">
        Fastcoin adına kayıtlı hesaplara tek tek ya da toplu mesaj gönder: metni yaz, teklif kartındaki
        paketleri ve kampanya fiyatlarını belirle (indirim ya da zam), hedef kitleyi (tüm kayıtlı / yeni /
        seçili hesaplar) ve cinsiyeti (tümü / kadın / erkek) seç. Mesajlar satıcı hesabından kullanıcıların
        bireysel sohbetlerine düşer; kullanıcı karta tıklayıp sipariş açtığında sipariş kartta yazan
        kampanya fiyatından oluşur. Ayrıca uygulamaya yeni kayıt olan herkes bu satıcıdan otomatik karşılama
        mesajı + güncel teklif kartı alır (satıcı aktif ve tanıtım açık olduğu sürece, kişi başı bir kez).
        Metinler İngilizce yazılır, kullanıcı uygulamada kendi dilinde görür.
      </InfoBanner>

      {!seller.promo_enabled && (
        <InfoBanner tone="warning" title="Otomatik gönderim duraklatıldı">
          Tanıtım kapalı olduğu için yeni üyelere karşılama mesajı gönderilmiyor ve kampanya kuyruğa alınamaz. Manuel yanıtlar ve sipariş sistemi çalışmaya devam eder. Yeniden açmak için Ayarlar sekmesindeki tanıtım anahtarını aç.
        </InfoBanner>
      )}

      <div className="stats-grid">
        <Stat
          label="Gönderilen"
          value={formatNumber(stats.welcome_sent + stats.broadcast_sent)}
          hint={`${formatNumber(stats.welcome_sent)} otomatik karşılama · ${formatNumber(stats.broadcast_sent)} kampanya`}
          tone="accent"
        />
        <Stat label="Kuyrukta bekleyen" value={formatNumber(stats.queue_pending)} hint="dakikalık cron işler" tone={stats.queue_pending > 0 ? 'warning' : 'default'} />
        <Stat label="Kuyruk sonucu" value={formatNumber(stats.queue_sent)} hint={`${formatNumber(stats.queue_skipped)} atlandı · ${formatNumber(stats.queue_failed)} başarısız`} tone="positive" />
        <Stat label="Toplam gönderim" value={formatNumber(stats.total_sent)} hint="karşılama + kampanya + yanıt + sistem" />
      </div>

      {notice && <div className="alert success">{notice}</div>}
      {error && !confirming && cancelling === null && <div className="alert error">{error}</div>}

      <div className="split-grid">
        <Card
          title="Kampanya mesajı"
          subtitle="Aynı mesaj + kampanya fiyatlı teklif kartı seçilen kitleye gider."
        >
          <Field
            label="Mesaj"
            required
            hint={`${body.length} / 4000 · {name} alıcının adıyla, {seller} satıcı adıyla değiştirilir. İngilizce yazarsan kullanıcı uygulamada kendi dilinde görür.`}
          >
            <textarea
              rows={7}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Hello {name}, ..."
            />
          </Field>
          {seller.welcome_body && body !== seller.welcome_body && (
            <div style={{ marginTop: -6, marginBottom: 10 }}>
              <button className="btn tiny" type="button" onClick={() => setBody(seller.welcome_body ?? '')}>
                Varsayılan tanıtım metnine dön
              </button>
            </div>
          )}

          <div style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Kampanya paketleri ve fiyatları</div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
              Kartta yalnızca işaretli paketler görünür. Fiyatı değiştirerek indirim ya da zam yapabilirsin;
              tutarlar USD&apos;dir, kullanıcı kendi para biriminde görür.
            </div>
            {activePackages.length === 0 ? (
              <Empty title="Aktif paket yok" hint="Önce Paketler sekmesinden en az bir aktif paket ekleyin." />
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {activePackages.map((pkg) => {
                  const state = pkgState[pkg.id] ?? { included: false, price: '' };
                  const minor = parsePriceMinor(state.price);
                  const store = pkg.compare_price_minor ?? pkg.store_price_minor;
                  const diff = minor === null ? null : Math.round((1 - minor / pkg.price_minor) * 100);
                  return (
                    <div
                      key={pkg.id}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 10,
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        background: state.included ? 'var(--surface)' : 'var(--surface-soft)',
                        opacity: state.included ? 1 : 0.72,
                      }}
                    >
                      <label className="check-row inline" style={{ flex: '1 1 190px', marginBottom: 0 }}>
                        <input
                          type="checkbox"
                          checked={state.included}
                          onChange={(event) =>
                            setPkgState((current) => ({
                              ...current,
                              [pkg.id]: { ...state, included: event.target.checked },
                            }))
                          }
                        />
                        <span>
                          <strong>{pkg.name}</strong>
                          <span className="muted">
                            {' '}
                            · {pkg.coins.toLocaleString('tr-TR')} coin · normal {usdMinor(pkg.price_minor)}
                            {store !== null ? ` · mağaza ${usdMinor(store)}` : ''}
                          </span>
                        </span>
                      </label>
                      <div className="row gap" style={{ alignItems: 'center' }}>
                        <span className="muted">$</span>
                        <input
                          aria-label={`${pkg.name} kampanya fiyatı`}
                          inputMode="decimal"
                          style={{ width: 96 }}
                          disabled={!state.included}
                          value={state.price}
                          onChange={(event) =>
                            setPkgState((current) => ({
                              ...current,
                              [pkg.id]: { ...state, price: event.target.value },
                            }))
                          }
                          placeholder={(pkg.price_minor / 100).toFixed(2)}
                        />
                        {!state.included ? (
                          <span className="muted" style={{ fontSize: 12 }}>
                            kartta yok
                          </span>
                        ) : diff === null ? (
                          <Badge tone="red">geçersiz</Badge>
                        ) : diff === 0 ? (
                          <span className="muted" style={{ fontSize: 12 }}>
                            normal fiyat
                          </span>
                        ) : diff > 0 ? (
                          <Badge tone="green">%{diff} indirim</Badge>
                        ) : (
                          <Badge tone="amber">%{Math.abs(diff)} zam</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Hedef kitle</div>
            <div className="row gap wrap">
              {CAMPAIGN_AUDIENCE_OPTIONS.map((option) => {
                const disabled = option.id === 'selected' ? !canSelected : !canBulk;
                const count =
                  option.id === 'selected'
                    ? picked.length
                    : counts.data
                      ? countFor(option.id, 'all')
                      : undefined;
                return (
                  <Chip
                    key={option.id}
                    active={audience === option.id}
                    disabled={disabled}
                    count={count}
                    onClick={() => {
                      setAudience(option.id);
                      setError(null);
                    }}
                  >
                    {option.label}
                  </Chip>
                );
              })}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {CAMPAIGN_AUDIENCE_OPTIONS.find((option) => option.id === audience)?.hint}
              {audience !== 'selected' && !canBulk
                ? ' Toplu gönderim için sellers.manage yetkisi gerekir.'
                : ''}
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Cinsiyet</div>
            <div className="row gap wrap">
              {CAMPAIGN_GENDER_OPTIONS.map((option) => {
                const count =
                  audience === 'selected'
                    ? option.id === 'all'
                      ? picked.length
                      : picked.filter((item) => item.gender === option.id).length
                    : counts.data
                      ? countFor(audience, option.id)
                      : undefined;
                return (
                  <Chip
                    key={option.id}
                    active={gender === option.id}
                    count={count}
                    onClick={() => setGender(option.id)}
                  >
                    {option.label}
                  </Chip>
                );
              })}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {CAMPAIGN_GENDER_HINT[gender]}
            </div>
          </div>

          {audience === 'selected' && (
            <div style={{ marginTop: 12 }}>
              <Field
                label="Hesap ara"
                hint="En az 2 karakter; @kullanıcıadı, ad veya soyad. Listeden seçtiklerin eklenir."
              >
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="@kullanıcıadı, ad veya soyad"
                />
              </Field>
              {searchDebounced.length >= 2 && (
                <div className="table-wrap" style={{ marginTop: 6 }}>
                  {targets.loading ? (
                    <Loading label="Aranıyor…" />
                  ) : targets.error ? (
                    <ErrorBox error={targets.error} onRetry={targets.reload} />
                  ) : (targets.data?.length ?? 0) === 0 ? (
                    <Empty title="Uygun hesap bulunamadı" hint="Farklı bir kullanıcı adı ya da ad dene." />
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Hesap</th>
                          <th>Cinsiyet</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {(targets.data ?? []).map((target) => {
                          const added = picked.some((item) => item.user_id === target.user_id);
                          return (
                            <tr key={target.user_id}>
                              <td>
                                <strong>{sellerDisplayName(target)}</strong>{' '}
                                <span className="muted">@{target.username ?? '—'}</span>
                                {target.has_chat && (
                                  <>
                                    {' '}
                                    <Badge tone="blue">sohbet var</Badge>
                                  </>
                                )}
                              </td>
                              <td>
                                {target.gender === 'female'
                                  ? 'Kadın'
                                  : target.gender === 'male'
                                    ? 'Erkek'
                                    : '—'}
                              </td>
                              <td>
                                <button
                                  className="btn small"
                                  type="button"
                                  disabled={added}
                                  onClick={() => {
                                    setPicked((current) => [...current, target]);
                                    setSearch('');
                                  }}
                                >
                                  {added ? 'Seçildi' : 'Ekle'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
              {picked.length > 0 && (
                <div className="row gap wrap" style={{ marginTop: 10 }}>
                  {picked.map((item) => (
                    <button
                      key={item.user_id}
                      type="button"
                      className="chip active"
                      title="Kaldırmak için tıkla"
                      onClick={() =>
                        setPicked((current) => current.filter((x) => x.user_id !== item.user_id))
                      }
                    >
                      @{item.username ?? sellerDisplayName(item)} ✕
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="stats-grid" style={{ marginTop: 14 }}>
            <Stat
              label="Alıcı"
              value={estimated === null ? '…' : formatNumber(estimated)}
              hint={SELLER_AUDIENCE_LABEL[audience]}
              tone="accent"
            />
            <Stat label="Cinsiyet" value={SELLER_GENDER_LABEL[gender]} hint="hedef süzgeci" />
            <Stat
              label="Kampanya paketi"
              value={formatNumber(selectedPkgs.length)}
              hint="kartta görünecek"
            />
          </div>

          {formIssue && (
            <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
              {formIssue}
            </div>
          )}

          <div
            className="row gap wrap"
            style={{ marginTop: 12, alignItems: 'center', justifyContent: 'space-between' }}
          >
            <span className="muted" style={{ fontSize: 12 }}>
              {body.length} / 4000 karakter
            </span>
            <div className="row gap wrap">
              <button
                className="btn"
                type="button"
                disabled={running || busy || !seller.promo_enabled || stats.queue_pending === 0}
                onClick={() => void runQueue()}
              >
                {running
                  ? 'Kuyruk işleniyor…'
                  : `Kuyruğu şimdi işle${stats.queue_pending > 0 ? ` (${formatNumber(stats.queue_pending)})` : ''}`}
              </button>
              <button
                className={`btn ${audience === 'all' && gender === 'all' ? 'danger' : 'primary'}`}
                type="button"
                disabled={busy || running || formIssue !== null}
                onClick={() => {
                  setError(null);
                  setConfirming(true);
                }}
              >
                {audience === 'selected' ? 'Seçili hesaplara gönder' : 'Kampanyayı kuyruğa al'}
              </button>
            </div>
          </div>
        </Card>

        <Card
          title="Kullanıcının gördüğü kart"
          subtitle="İşaretli paketler ve kampanya fiyatlarıyla canlı önizleme."
        >
          <OfferPreview offer={previewOffer} />
          {previewOffer.packages.length === 0 && (
            <InfoBanner tone="warning">
              Kartta paket yok; en az bir paket işaretlemelisin.
            </InfoBanner>
          )}
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            Uygulamada bu kart İngilizce mesajla birlikte gönderilir; fiyatlar kullanıcının kendi para
            birimine çevrilir. Kullanıcı karttan bir paket seçip siparişi gönderdiğinde sipariş, kartta yazan
            kampanya fiyatından açılır.
          </div>
        </Card>
      </div>

      <Card
        title="Kampanya geçmişi"
        subtitle="Son 20 kampanya; kime gittiği, durumu ve karttaki kampanya fiyatları."
        padded={false}
        actions={
          <button className="btn small" type="button" onClick={() => history.reload()} disabled={history.loading}>
            Yenile
          </button>
        }
      >
        {history.loading && !history.data ? (
          <Loading label="Kampanyalar yükleniyor…" />
        ) : history.error ? (
          <ErrorBox error={history.error} onRetry={history.reload} />
        ) : (history.data?.length ?? 0) === 0 ? (
          <Empty
            title="Henüz kampanya gönderilmedi"
            hint="İlk kampanyayı yukarıdaki formdan oluşturup gönder."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kitle</th>
                  <th>Mesaj ve kampanya paketleri</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(history.data ?? []).map((c) => {
                  const status = campaignStatus(c);
                  const pkgText = c.packages
                    .map(
                      (p) =>
                        `${p.name ?? 'Paket'}${
                          p.price_usd_minor !== null ? ` ${usdMinor(p.price_usd_minor)}` : ''
                        }`,
                    )
                    .join(' · ');
                  return (
                    <tr key={c.campaign_id}>
                      <td>
                        <div>{formatDateTime(c.created_at)}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {c.creator_username ? `@${c.creator_username}` : 'Sistem'}
                        </div>
                      </td>
                      <td>
                        <div>{SELLER_AUDIENCE_LABEL[c.audience] ?? c.audience}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {SELLER_GENDER_LABEL[c.gender] ?? c.gender}
                        </div>
                      </td>
                      <td style={{ maxWidth: 420 }}>
                        <div title={c.body}>
                          {c.body.length > 110 ? `${c.body.slice(0, 110)}…` : c.body}
                        </div>
                        {pkgText && (
                          <div className="muted" style={{ fontSize: 12 }}>
                            Kart: {pkgText}
                          </div>
                        )}
                      </td>
                      <td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                          {formatNumber(c.sent)}/{formatNumber(c.recipient_count)} gönderildi
                          {c.pending > 0 ? ` · ${formatNumber(c.pending)} bekliyor` : ''}
                          {c.failed > 0 ? ` · ${formatNumber(c.failed)} hatalı` : ''}
                          {c.skipped > 0 ? ` · ${formatNumber(c.skipped)} atlandı` : ''}
                        </div>
                      </td>
                      <td>
                        {canManage && !c.cancelled && c.pending > 0 && (
                          <button
                            className="btn small danger"
                            type="button"
                            disabled={busy || running}
                            onClick={() => {
                              setError(null);
                              setCancelling(c);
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
        )}
      </Card>

      <ReasonModal
        open={confirming}
        title={
          audience === 'selected'
            ? `Seçili hesaplara gönder (${formatNumber(estimated ?? 0)})`
            : `${SELLER_AUDIENCE_LABEL[audience]} · ${SELLER_GENDER_LABEL[gender]}`
        }
        description={`${sellerName} adına mesaj + kampanya fiyatlı teklif kartı kuyruğa alınır.`}
        confirmLabel={audience === 'selected' ? 'Gönder' : 'Kuyruğa al'}
        danger={audience === 'all' && gender === 'all'}
        reasonRequired={false}
        reasonLabel="Denetim notu (isteğe bağlı)"
        busy={busy}
        error={error}
        onCancel={() => {
          if (!busy) {
            setConfirming(false);
            setError(null);
          }
        }}
        onConfirm={(reason) => void sendCampaign(reason)}
      >
        <InfoBanner tone={audience === 'all' ? 'warning' : 'info'}>
          <div>
            <strong>{formatNumber(estimated ?? 0)} hesap</strong> · {SELLER_AUDIENCE_LABEL[audience]} ·{' '}
            {SELLER_GENDER_LABEL[gender]}
          </div>
          <div style={{ marginTop: 4 }}>
            Kart: {selectedPkgs.map((item) => `${item.pkg.name} ${usdMinor(item.minor)}`).join(' · ')}
          </div>
          {audience === 'all' && (
            <div style={{ marginTop: 4 }}>
              Bu gönderim daha önce mesaj almış hesaplara da gider.
            </div>
          )}
        </InfoBanner>
      </ReasonModal>

      <ReasonModal
        open={cancelling !== null}
        title="Kampanyayı iptal et"
        description={
          cancelling
            ? `${formatNumber(cancelling.pending)} bekleyen alıcıya mesaj gitmeyecek.`
            : undefined
        }
        confirmLabel="Kampanyayı iptal et"
        danger
        reasonRequired={false}
        reasonLabel="İptal notu (isteğe bağlı)"
        busy={busy}
        error={error}
        onCancel={() => {
          if (!busy) {
            setCancelling(null);
            setError(null);
          }
        }}
        onConfirm={(reason) => void cancelCampaign(reason)}
      >
        <InfoBanner tone="warning">
          Gönderilmiş mesajlar geri alınmaz; yalnızca kuyrukta bekleyen alıcılar atlanır.
        </InfoBanner>
      </ReasonModal>
    </>
  );
}

/* ============================================================ ayarlar & ekip */

function SettingsTab({
  sellerId,
  detail,
  canManage,
  onChanged,
}: {
  sellerId: string;
  detail: SellerDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const seller = detail.seller;
  const [displayName, setDisplayName] = useState(seller.display_name);
  const [titleLabel, setTitleLabel] = useState(seller.title_label);
  const [active, setActive] = useState(seller.active);
  const [promoEnabled, setPromoEnabled] = useState(seller.promo_enabled);
  const [welcomeBody, setWelcomeBody] = useState(seller.welcome_body ?? '');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [addUserId, setAddUserId] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);

  const admins = useAsync<{ rows: AdminMemberOption[] } | null>(
    () => (canManage ? rpc<{ rows: AdminMemberOption[] }>('admin_list_members', { p_limit: 100 }).catch(() => null) : Promise.resolve(null)),
    [canManage],
  );
  const memberIds = useMemo(() => new Set(detail.members.map((m) => m.user_id)), [detail.members]);
  const candidates = useMemo(
    () => (admins.data?.rows ?? []).filter((row) => row.active && !memberIds.has(row.user_id)),
    [admins.data, memberIds],
  );

  async function save() {
    if (saving) return;
    if (!displayName.trim()) {
      setSaveError('Satıcı adı zorunludur.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setNotice(null);
    try {
      await rpc('admin_seller_update', {
        p_seller_id: sellerId,
        p_display_name: displayName.trim(),
        p_title_label: titleLabel.trim() || null,
        p_active: active,
        p_promo_enabled: promoEnabled,
        p_welcome_body: welcomeBody,
        p_reason: reason.trim() || null,
      });
      setNotice('Satıcı ayarları kaydedildi.');
      setReason('');
      onChanged();
    } catch (err) {
      setSaveError(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  async function addMember() {
    if (!addUserId || memberBusy) return;
    setMemberBusy(true);
    setMemberError(null);
    setNotice(null);
    try {
      await rpc('admin_seller_add_member', { p_seller_id: sellerId, p_user_id: addUserId, p_reason: null });
      setAddUserId('');
      setNotice('Ekip üyesi eklendi; satıcı gelen kutusu ve sipariş yetkileri verildi.');
      onChanged();
    } catch (err) {
      setMemberError(friendlyError(err));
    } finally {
      setMemberBusy(false);
    }
  }

  async function removeMember(userId: string) {
    if (memberBusy) return;
    setMemberBusy(true);
    setMemberError(null);
    setNotice(null);
    try {
      await rpc('admin_seller_remove_member', { p_seller_id: sellerId, p_user_id: userId, p_reason: null });
      setRemoveTarget(null);
      setNotice('Ekip üyesi çıkarıldı.');
      onChanged();
    } catch (err) {
      setMemberError(friendlyError(err));
    } finally {
      setMemberBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      {!canManage && (
        <InfoBanner tone="warning" title="Salt okunur">
          Satıcı ayarlarını ve ekibi değiştirmek için <code>sellers.manage</code> yetkisi gerekir.
        </InfoBanner>
      )}

      <div className="split-grid">
        <Card title="Satıcı ayarları" subtitle="Uygulamada satıcı hesabının görünen adı, unvanı, açık/kapalı durumu ve tanıtım metni. Değişiklikler kaydedildiği anda yeni teklif ve karşılama mesajlarında geçerli olur.">
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Field
              label="Satıcı adı"
              required
              hint={`Hesap adı ve marka adı · ${displayName.length} / 60`}
            >
              <input
                value={displayName}
                maxLength={60}
                disabled={!canManage}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Fastcoin"
              />
            </Field>
            <Field
              label="Unvan"
              hint={`Kullanıcıların gördüğü yetkili satıcı unvanı · ${titleLabel.length} / 40`}
            >
              <input
                value={titleLabel}
                maxLength={40}
                disabled={!canManage}
                onChange={(event) => setTitleLabel(event.target.value)}
                placeholder="Yetkili Satıcı"
              />
            </Field>
          </div>
          <div className="row gap wrap" style={{ margin: '4px 0 10px', alignItems: 'center' }}>
            <label className="check-row inline">
              <input
                type="checkbox"
                checked={active}
                disabled={!canManage}
                onChange={(event) => setActive(event.target.checked)}
              />
              <span>Satıcı aktif (kullanıcılar mesaj atabilir, sipariş oluşturabilir)</span>
            </label>
            <label className="check-row inline">
              <input
                type="checkbox"
                checked={promoEnabled}
                disabled={!canManage}
                onChange={(event) => setPromoEnabled(event.target.checked)}
              />
              <span>Otomatik tanıtım açık (yeni üyelere karşılama + teklif kartı)</span>
            </label>
          </div>
          <Field
            label="Tanıtım / karşılama metni"
            hint="İngilizce yazın; kullanıcı uygulamada kendi dilinde görür. {name} kullanıcının adı, {seller} satıcı adı ile değiştirilir. En fazla 4000 karakter."
          >
            <textarea
              rows={10}
              maxLength={4000}
              value={welcomeBody}
              disabled={!canManage}
              onChange={(event) => setWelcomeBody(event.target.value)}
            />
          </Field>
          <div
            style={{
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 12,
              background: 'var(--surface-soft)',
              display: 'grid',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <div className="row gap wrap" style={{ alignItems: 'center' }}>
              <Avatar url={seller.avatar_url} name={displayName || seller.display_name} size={40} />
              <div>
                <div className="row gap wrap" style={{ alignItems: 'center' }}>
                  <strong style={{ fontSize: 15 }}>{displayName.trim() || seller.display_name}</strong>
                  <Badge tone="amber">{titleLabel.trim() || 'Yetkili Satıcı'}</Badge>
                </div>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  Kullanıcının gördüğü önizleme · {'{name}'} ve {'{seller}'} doldurulur
                </div>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12.5, whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>
              {(welcomeBody || 'Tanıtım metni girilmedi.')
                .replace(/\{name\}/g, 'Alex')
                .replace(/\{seller\}/g, displayName.trim() || seller.display_name)}
            </div>
          </div>
          <Field label="Denetim notu (isteğe bağlı)">
            <input
              value={reason}
              disabled={!canManage}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ör. tanıtım metni güncellendi"
            />
          </Field>
          <div className="row gap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted">{welcomeBody.length} / 4000</span>
            {canManage && (
              <button className="btn primary" type="button" disabled={saving} onClick={() => void save()}>
                {saving ? 'Kaydediliyor…' : 'Ayarları kaydet'}
              </button>
            )}
          </div>
          {saveError && <div className="alert error">{saveError}</div>}
        </Card>

        <Card
          title="Yetkili ekip"
          subtitle="Bu satıcı adına mesaj yanıtlayan ve sipariş onaylayan yöneticiler."
          padded={false}
        >
          {memberError && (
            <div style={{ padding: '10px 16px 0' }}>
              <div className="alert error">{memberError}</div>
            </div>
          )}
          {canManage && (
            <div className="row gap wrap" style={{ padding: '12px 16px 4px', alignItems: 'center' }}>
              <select
                className="input"
                value={addUserId}
                onChange={(event) => setAddUserId(event.target.value)}
                aria-label="Eklenecek yönetici"
                style={{ flex: 1, minWidth: 180 }}
              >
                <option value="">Yönetici seçin…</option>
                {candidates.map((person) => (
                  <option key={person.user_id} value={person.user_id}>
                    @{person.username}
                    {person.display_name ? ` · ${person.display_name}` : ''} ({person.role})
                  </option>
                ))}
              </select>
              <button
                className="btn primary small"
                type="button"
                disabled={!addUserId || memberBusy}
                onClick={() => void addMember()}
              >
                {memberBusy ? 'Ekleniyor…' : 'Üye ekle'}
              </button>
            </div>
          )}
          <div className="muted" style={{ padding: '6px 16px 10px', fontSize: 11.5 }}>
            Üye eklenince kişiye <code>sellers.view</code>, <code>sellers.reply</code> ve{' '}
            <code>sellers.orders</code> yetkileri verilir; satıcı adına yanıt yazabilir ve gelen dekontları
            onaylayabilir. Satıcı oluşturma, paket/ödeme ve tanıtım ayarları <code>sellers.manage</code>{' '}
            yetkisinde kalır.
          </div>
          {detail.members.length === 0 ? (
            <Empty title="Ekip üyesi yok" hint="Yukarıdan bir yönetici ekleyin." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Yönetici</th>
                    <th>Rol</th>
                    <th>Eklenme</th>
                    {canManage && <th />}
                  </tr>
                </thead>
                <tbody>
                  {detail.members.map((member) => {
                    const name = sellerDisplayName(member);
                    return (
                      <tr key={member.user_id}>
                        <td>
                          <div className="row gap">
                            <Avatar url={member.avatar_url} name={name} />
                            <div>
                              <strong>{name}</strong>
                              <div className="muted">@{member.username}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Badge tone="violet">{member.role ?? '—'}</Badge>{' '}
                          {member.active === false ? <Badge tone="gray">pasif</Badge> : null}
                        </td>
                        <td className="muted">{formatDateTime(member.added_at)}</td>
                        {canManage && (
                          <td>
                            {removeTarget === member.user_id ? (
                              <div className="row gap wrap" style={{ gap: 6 }}>
                                <button
                                  className="btn small danger"
                                  type="button"
                                  disabled={memberBusy}
                                  onClick={() => void removeMember(member.user_id)}
                                >
                                  {memberBusy ? 'Çıkarılıyor…' : 'Evet, çıkar'}
                                </button>
                                <button
                                  className="btn small subtle"
                                  type="button"
                                  disabled={memberBusy}
                                  onClick={() => setRemoveTarget(null)}
                                >
                                  Vazgeç
                                </button>
                              </div>
                            ) : (
                              <button
                                className="btn small"
                                type="button"
                                onClick={() => {
                                  setMemberError(null);
                                  setRemoveTarget(member.user_id);
                                }}
                              >
                                Çıkar
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

/* ============================================================ yeni satıcı */

function CreateSellerModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (sellerId: string) => void;
}) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [titleLabel, setTitleLabel] = useState('Yetkili Satıcı');
  const [welcomeBody, setWelcomeBody] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const admins = useAsync<{ rows: AdminMemberOption[] }>(
    () => rpc<{ rows: AdminMemberOption[] }>('admin_list_members', { p_limit: 100 }),
    [],
  );
  const activeAdmins = useMemo(
    () => (admins.data?.rows ?? []).filter((row) => row.active),
    [admins.data],
  );

  function toggleMember(userId: string) {
    setMemberIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  async function create() {
    if (busy) return;
    const name = displayName.trim();
    const uname = username.trim().toLowerCase();
    if (!name) {
      setError('Satıcı adı zorunludur.');
      return;
    }
    if (!/^[a-z_][a-z0-9_]{2,23}$/.test(uname)) {
      setError('Kullanıcı adı 3-24 karakter olmalı; küçük harf, rakam ve alt çizgi içermeli, harf veya alt çizgiyle başlamalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await rpc<{ seller_id?: string }>('admin_seller_create', {
        p_display_name: name,
        p_username: uname,
        p_title_label: titleLabel.trim() || null,
        p_welcome_body: welcomeBody.trim() || null,
        p_member_ids: memberIds.length > 0 ? memberIds : null,
        p_reason: reason.trim() || null,
      });
      if (result?.seller_id) {
        onCreated(result.seller_id);
      } else {
        setError('Satıcı oluşturuldu ancak kimliği okunamadı; listeden seçin.');
        onClose();
      }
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
      title="Yeni yetkili satıcı"
      subtitle="Satıcı hesabı açılır; uygulamada yetkili satıcı unvanı, 3 hazır paket ve 3 ödeme yöntemi ile gelir."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" type="button" disabled={busy} onClick={onClose}>
            Vazgeç
          </button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void create()}>
            {busy ? 'Oluşturuluyor…' : 'Satıcı oluştur'}
          </button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <Field label="Satıcı adı" required hint="Uygulamada görünen ad (ör. Fastcoin).">
          <input
            value={displayName}
            maxLength={60}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Fastcoin"
          />
        </Field>
        <Field
          label="Kullanıcı adı"
          required
          hint="Hesabın @kullanıcıadı; 3-24 karakter, küçük harf/rakam/alt çizgi. Sonradan değiştirilemez."
        >
          <input
            value={username}
            maxLength={24}
            onChange={(event) => setUsername(event.target.value.toLowerCase())}
            placeholder="fastcoin"
          />
        </Field>
        <Field label="Unvan" hint="En fazla 40 karakter.">
          <input
            value={titleLabel}
            maxLength={40}
            onChange={(event) => setTitleLabel(event.target.value)}
          />
        </Field>
      </div>
      <Field
        label="Tanıtım / karşılama metni (İngilizce, isteğe bağlı)"
        hint="Yeni üyelere ve toplu tanıtımda gönderilir. {name} kullanıcının adıyla değiştirilir. Sonradan Ayarlar'dan düzenlenebilir; boş bırakılırsa otomatik tanıtım yapılmaz."
      >
        <textarea
          rows={6}
          maxLength={4000}
          value={welcomeBody}
          onChange={(event) => setWelcomeBody(event.target.value)}
          placeholder="Hello {name}! I'm ..."
        />
      </Field>
      <Field label="Yetkili üyeler" hint="Seçilen yöneticiler bu satıcı adına yanıt yazabilir ve sipariş onaylayabilir.">
        {admins.loading ? (
          <Loading label="Yöneticiler yükleniyor…" />
        ) : admins.error ? (
          <div className="alert error">{friendlyError(admins.error)}</div>
        ) : activeAdmins.length === 0 ? (
          <span className="muted">Aktif yönetici bulunamadı.</span>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {activeAdmins.map((person) => (
              <label key={person.user_id} className="check-row inline">
                <input
                  type="checkbox"
                  checked={memberIds.includes(person.user_id)}
                  onChange={() => toggleMember(person.user_id)}
                />
                <span>
                  @{person.username}
                  {person.display_name ? ` · ${person.display_name}` : ''} ({person.role})
                </span>
              </label>
            ))}
          </div>
        )}
      </Field>
      <Field label="Denetim notu (isteğe bağlı)">
        <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ör. yeni yetkili satıcı" />
      </Field>
      <InfoBanner tone="info">
        Yeni satıcıya otomatik toplu tanıtım gönderilmez. Kampanya sekmesindeki formdan “Tüm kayıtlı hesaplar”
        kitlesini seçip kuyruğa alabilirsiniz. Paketler ve ödeme yöntemleri oluşturulduktan sonra Paketler /
        Ödeme Yöntemleri sekmelerinden düzenlenir.
      </InfoBanner>
      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}
