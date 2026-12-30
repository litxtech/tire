import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import {
  methodLabel,
  orderStatusMeta,
  usdMinor,
  type SellerConversationOrder,
  type SellerOffer,
  type SellerThreadMessage,
} from '../lib/sellers';
import { Badge, Empty, ErrorBox, Loading, Modal } from './ui';
import { Icon } from './icons';

const KIND_LABEL: Record<string, string> = {
  image: 'görsel',
  video: 'video',
  audio: 'sesli mesaj',
  voice: 'sesli mesaj',
  file: 'dosya',
  location: 'konum',
  gift: 'hediye',
  system: 'sistem',
};

/** Sohbet içindeki teklif kartının panel özeti (kullanıcıya giden kartın aynısı değil). */
export function OfferPreview({ offer }: { offer: SellerOffer }) {
  if (offer.type === 'offer') {
    return (
      <div className="seller-mini-card">
        <div className="seller-mini-head">
          <Icon name="official" size={14} />
          <strong>
            {offer.seller_name} · {offer.seller_title}
          </strong>
        </div>
        <div className="seller-mini-rows">
          {offer.packages.map((pkg) => (
            <div key={pkg.id} className="seller-mini-row">
              <span>
                <strong>{pkg.name}</strong>
                <span className="muted"> · {pkg.coins.toLocaleString('tr-TR')} coin</span>
              </span>
              <span>
                <strong>{usdMinor(pkg.price_usd_minor)}</strong>
                {pkg.store_usd_minor !== null && (
                  <span className="muted" style={{ textDecoration: 'line-through', marginLeft: 6 }}>
                    {usdMinor(pkg.store_usd_minor)}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="seller-mini-methods">
          {offer.methods.map((m) => (
            <span key={m.method} className="seller-mini-chip">
              {m.title || methodLabel(m.method)}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const status = orderStatusMeta(offer.status);
  return (
    <div className="seller-mini-card order">
      <div className="seller-mini-head">
        <Icon name="cart" size={14} />
        <strong>Sipariş #FC-{offer.order_no}</strong>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <div className="seller-mini-row">
        <span>
          {offer.package.name} · {offer.package.coins.toLocaleString('tr-TR')} coin
        </span>
        <strong>{usdMinor(offer.package.price_usd_minor)}</strong>
      </div>
      <div className="muted" style={{ fontSize: 12 }}>
        Ödeme: {offer.method_title || methodLabel(offer.method)}
        {offer.cancel_reason ? ` · İptal nedeni: ${offer.cancel_reason}` : ''}
      </div>
    </div>
  );
}

/**
 * Sohbetteki sipariş kartı: güncel durum sipariş kaydından okunur, yetkili
 * kişi kartın üzerinden doğrudan onaylayabilir veya iptal edebilir.
 */
function ThreadOrderCard({
  orderNo,
  orderId,
  current,
  canOrder,
  onDone,
}: {
  orderNo: number;
  orderId: string;
  current: SellerConversationOrder | null;
  canOrder: boolean;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'complete' | 'cancel' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const status = current?.status ?? null;
  const open = status === 'awaiting_payment' || status === 'receipt_sent';
  const meta = orderStatusMeta(status);

  async function run(action: 'complete' | 'cancel') {
    if (busy) return;
    if (action === 'cancel' && note.trim().length < 3) {
      setError('İptal nedeni en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await rpc<{ status?: string; coins?: number; already?: boolean }>(
        'admin_seller_order_action',
        {
          p_order_id: orderId,
          p_action: action,
          p_reason: note.trim() || null,
        },
      );
      setMode(null);
      setNote('');
      setNotice(
        action === 'complete'
          ? result.already
            ? 'Sipariş zaten tamamlanmıştı.'
            : `Sipariş onaylandı; ${result.coins ?? ''} coin yüklendi.`
          : result.already
            ? 'Sipariş zaten iptal edilmişti.'
            : 'Sipariş iptal edildi.',
      );
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="seller-order-actions">
      <div className="row gap wrap" style={{ alignItems: 'center', gap: 6 }}>
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <span className="muted" style={{ fontSize: 12 }}>
          #FC-{orderNo}
          {current ? ` · ${usdMinor(current.price_minor)} · ${methodLabel(current.payment_method)}` : ''}
        </span>
        {canOrder && open && mode === null && (
          <>
            <button className="btn tiny primary" type="button" disabled={busy} onClick={() => setMode('complete')}>
              Onayla
            </button>
            <button className="btn tiny danger" type="button" disabled={busy} onClick={() => setMode('cancel')}>
              İptal
            </button>
          </>
        )}
      </div>
      {current?.status === 'completed' && current.completed_at ? (
        <div className="muted" style={{ fontSize: 11.5 }}>
          Tamamlanma: {formatDateTime(current.completed_at)}
          {current.completed_by_username ? ` · @${current.completed_by_username}` : ''}
        </div>
      ) : null}
      {mode && (
        <div className="seller-order-confirm">
          {mode === 'complete' ? (
            <span style={{ fontSize: 12.5 }}>
              {current?.payment_method === 'bank_transfer'
                ? 'Dekont kontrol edildi mi?'
                : 'Ödeme kontrol edildi mi? (Kart/kripto ödemesi açıkken sipariş otomatik onaylanır.)'}{' '}
              Onaylarsanız <strong>{current?.coins ?? ''} coin</strong> kullanıcının cüzdanına yüklenir
              ve kullanıcıya bilgi mesajı gider.
            </span>
          ) : (
            <span style={{ fontSize: 12.5 }}>İptal nedeni kullanıcıya mesaj olarak iletilir.</span>
          )}
          <div className="row gap wrap" style={{ alignItems: 'center' }}>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={mode === 'complete' ? 'Not (isteğe bağlı)' : 'İptal nedeni (zorunlu)'}
              style={{ flex: 1, minWidth: 160 }}
            />
            <button
              className={`btn tiny ${mode === 'complete' ? 'primary' : 'danger'}`}
              type="button"
              disabled={busy}
              onClick={() => void run(mode)}
            >
              {busy ? 'İşleniyor…' : mode === 'complete' ? 'Evet, onayla ve coin yükle' : 'Evet, iptal et'}
            </button>
            <button
              className="btn tiny subtle"
              type="button"
              disabled={busy}
              onClick={() => {
                setMode(null);
                setNote('');
                setError(null);
              }}
            >
              Vazgeç
            </button>
          </div>
          {error && <div className="alert error">{error}</div>}
        </div>
      )}
      {notice && <div className="alert success">{notice}</div>}
    </div>
  );
}

/** Yetkili satıcı sohbeti: yanıtlar satıcı hesabı adına normal mesaj olarak gider. */
export function SellerThreadModal({
  sellerId,
  sellerName,
  conversationId,
  canReply,
  canOrder,
  onClose,
  onChanged,
}: {
  sellerId: string;
  sellerName: string;
  conversationId: string;
  canReply: boolean;
  canOrder: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const thread = useAsync<SellerThreadMessage[]>(
    () =>
      rpc<SellerThreadMessage[]>('admin_seller_thread', {
        p_seller_id: sellerId,
        p_conversation_id: conversationId,
        p_limit: 200,
      }),
    [sellerId, conversationId],
  );
  const orders = useAsync<SellerConversationOrder[]>(
    () =>
      rpc<SellerConversationOrder[]>('admin_seller_conversation_orders', {
        p_seller_id: sellerId,
        p_conversation_id: conversationId,
      }),
    [sellerId, conversationId],
  );
  const [body, setBody] = useState('');
  const [attachOffer, setAttachOffer] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const rows = thread.data ?? [];
  const peer = rows[rows.length - 1];

  const reloadAll = () => {
    thread.reload();
    orders.reload();
    onChanged();
  };

  useEffect(() => {
    if (!thread.data?.length) return;
    bottomRef.current?.scrollIntoView({ block: 'end' });
    void rpc('admin_seller_mark_read', { p_seller_id: sellerId, p_conversation_id: conversationId })
      .then(onChanged)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data, sellerId, conversationId]);

  const send = async () => {
    const text = body.trim();
    if (sending) return;
    if (!text && !attachOffer) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      await rpc('admin_seller_reply', {
        p_seller_id: sellerId,
        p_conversation_id: conversationId,
        p_body: text || null,
        p_attach_offer: attachOffer,
        p_reason: null,
      });
      setBody('');
      setAttachOffer(false);
      setNotice(`${sellerName} hesabı adına gönderildi.`);
      reloadAll();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSending(false);
    }
  };

  const name = peer
    ? [peer.peer_first_name, peer.peer_last_name].filter(Boolean).join(' ').trim() ||
      peer.peer_username ||
      '—'
    : 'Sohbet';

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="row gap" style={{ alignItems: 'center' }}>
          {peer?.peer_avatar_url ? (
            <img
              src={peer.peer_avatar_url}
              alt=""
              style={{ width: 30, height: 30, borderRadius: 15, objectFit: 'cover' }}
            />
          ) : (
            <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>
              {name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span>{name}</span>
          {peer?.peer_is_online ? <Badge tone="green">çevrimiçi</Badge> : null}
          <Badge tone="amber">{sellerName}</Badge>
        </span>
      }
      subtitle={
        peer?.peer_user_id ? (
          <span className="row gap" style={{ alignItems: 'center' }}>
            @{peer.peer_username ?? '—'}
            <Link to={`/users/${peer.peer_user_id}`} className="muted">
              profil
            </Link>
          </span>
        ) : null
      }
      footer={
        canReply ? (
          <div style={{ width: '100%' }}>
            {error && <div className="alert error">{error}</div>}
            {notice && <div className="alert success">{notice}</div>}
            <div className="row gap" style={{ alignItems: 'flex-end' }}>
              <textarea
                rows={2}
                maxLength={4000}
                value={body}
                placeholder={`${sellerName} hesabı adına yanıt yaz…`}
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send();
                }}
                style={{ flex: 1 }}
              />
              <button
                className="btn primary"
                type="button"
                disabled={(!body.trim() && !attachOffer) || sending}
                onClick={() => void send()}
              >
                {sending ? 'Gönderiliyor…' : 'Yanıtla'}
              </button>
            </div>
            <div className="row gap wrap" style={{ marginTop: 6, alignItems: 'center' }}>
              <label className="check-row inline">
                <input
                  type="checkbox"
                  checked={attachOffer}
                  onChange={(event) => setAttachOffer(event.target.checked)}
                />
                <span>Paket teklif kartını ekle</span>
              </label>
              <span className="muted" style={{ fontSize: 11 }}>
                {attachOffer
                  ? 'Mesajın altına güncel paketler ve ödeme yöntemleri kart olarak eklenir.'
                  : 'Kullanıcıya güncel paketleri ve ödeme seçeneklerini kart olarak göndermek için işaretleyin.'}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              Yanıt, {sellerName} hesabından normal bir mesaj olarak gider; diğer yetkili üyeler
              bilgilendirilir.
            </div>
          </div>
        ) : (
          <span className="muted">
            Yanıt göndermek için <code>sellers.reply</code> yetkisi gerekir.
          </span>
        )
      }
    >
      {thread.loading && !thread.data && <Loading label="Sohbet yükleniyor…" />}
      {thread.error && <ErrorBox error={thread.error} onRetry={thread.reload} />}
      {thread.data && thread.data.length === 0 && (
        <Empty title="Bu sohbette mesaj yok" hint="Karşı taraf henüz yazmamış olabilir." />
      )}
      {rows.length > 0 && (
        <div className="sup-thread">
          {rows.map((row) => {
            const media = (row.attachments ?? []).slice(0, 4);
            const isOrder = row.seller_offer?.type === 'order';
            return (
              <div
                key={row.message_id}
                className={`sup-bubble-row ${row.is_from_seller ? 'mine' : 'peer'}`}
              >
                <div className="sup-bubble-wrap">
                  {row.reply_to_body && <div className="sup-reply-ref">{row.reply_to_body}</div>}
                  <div className={`sup-bubble ${row.is_from_seller ? 'mine' : 'peer'}`}>
                    {row.deleted_for_all ? (
                      <span className="muted">silinmiş mesaj</span>
                    ) : (
                      <>
                        {row.body ? (
                          row.body
                        ) : media.length > 0 ? (
                          <span className="muted">ek</span>
                        ) : row.seller_offer ? null : (
                          <span className="muted">[{KIND_LABEL[row.kind] ?? row.kind}]</span>
                        )}
                        {row.seller_offer && !row.deleted_for_all && (
                          <div style={{ marginTop: row.body ? 8 : 0 }}>
                            <OfferPreview offer={row.seller_offer} />
                            {isOrder && (
                              <ThreadOrderCard
                                orderNo={row.seller_offer.type === 'order' ? row.seller_offer.order_no : 0}
                                orderId={row.seller_offer.type === 'order' ? row.seller_offer.order_id : ''}
                                current={
                                  orders.data?.find(
                                    (o) =>
                                      row.seller_offer?.type === 'order' &&
                                      o.order_id === row.seller_offer.order_id,
                                  ) ?? null
                                }
                                canOrder={canOrder}
                                onDone={reloadAll}
                              />
                            )}
                          </div>
                        )}
                        {media.length > 0 && (
                          <div className="row gap" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                            {media.map((item, index) =>
                              item.kind === 'image' ? (
                                <a key={index} href={item.url} target="_blank" rel="noreferrer">
                                  <img
                                    src={item.url}
                                    alt=""
                                    loading="lazy"
                                    style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 10 }}
                                  />
                                </a>
                              ) : (
                                <a
                                  key={index}
                                  className="btn tiny"
                                  href={item.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ textDecoration: 'none' }}
                                >
                                  <Icon name={item.kind === 'video' ? 'video' : 'external'} size={13} />
                                  {KIND_LABEL[item.kind] ?? item.kind}
                                </a>
                              ),
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <div className="sup-bubble-meta">
                    <span>{formatDateTime(row.created_at)}</span>
                    {row.is_from_seller ? <span>· {sellerName}</span> : null}
                    {row.is_from_seller && row.is_read && !row.deleted_for_all ? <span>· okundu</span> : null}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      )}
    </Modal>
  );
}
