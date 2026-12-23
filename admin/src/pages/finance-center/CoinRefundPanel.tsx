import { useCallback, useEffect, useState } from 'react';
import { friendlyError, rpc } from '../../lib/rpc';
import { useAuth } from '../../auth/AuthProvider';
import { Card, ErrorBox, KeyValue, Loading, Note } from '../../components/ui';
import { logFinanceAction, money, num } from './shared';
import type { Rec } from './shared';

interface CoinRefundPanelProps {
  payment: Rec;
  /** İade başarıyla uygulandığında listeyi tazelemek için çağrılır. */
  onDone: () => void;
}

export function CoinRefundPanel({ payment, onDone }: CoinRefundPanelProps) {
  const { hasPermission } = useAuth();
  const canRefund = hasPermission('finance.adjust');
  const paymentId = String(payment.payment_id ?? '');
  const status = String(payment.payment_status ?? '');
  const currency = String(payment.currency ?? 'USD');
  const isPaid = status === 'paid';
  const isRefunded = status === 'refunded';

  const [preview, setPreview] = useState<Rec | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [clawbacks, setClawbacks] = useState<Rec[] | null>(null);
  const [clawbackError, setClawbackError] = useState<string | null>(null);
  const [providerRef, setProviderRef] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Rec | null>(null);

  const loadPreview = useCallback(async () => {
    if (!paymentId) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      setPreview(await rpc<Rec>('admin_preview_coin_refund', { p_payment_id: paymentId }));
    } catch (err) {
      setPreviewError(friendlyError(err));
    } finally {
      setPreviewBusy(false);
    }
  }, [paymentId]);

  const loadClawbacks = useCallback(async () => {
    if (!paymentId) return;
    setClawbackError(null);
    try {
      const data = await rpc<Rec>('admin_payment_refund_clawbacks', { p_payment_id: paymentId });
      setClawbacks((data?.rows ?? []) as Rec[]);
    } catch (err) {
      setClawbackError(friendlyError(err));
    }
  }, [paymentId]);

  useEffect(() => {
    if (!canRefund) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (isPaid) void loadPreview();
      else if (isRefunded) void loadClawbacks();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canRefund, isPaid, isRefunded, loadPreview, loadClawbacks]);

  const submit = async () => {
    const ref = providerRef.trim();
    if (!ref) {
      setError('Sağlayıcı iade kimliği zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await rpc<Rec>('admin_refund_coin_payment', {
        p_payment_id: paymentId,
        p_provider_refund_id: ref,
        p_reason: reason.trim() || null,
      });
      setResult(data);
      setPreview(null);
      setClawbacks(null);
      logFinanceAction('coin_payment_refund', 'payment', paymentId, {
        provider_refund_id: ref,
        wallet_deducted: data?.wallet_deducted ?? null,
        unspent_deducted: data?.unspent_deducted ?? null,
        buyer_debt_coins: data?.buyer_debt_coins ?? null,
        balance_after: data?.balance_after ?? null,
        clawed_coins: data?.clawed_coins ?? 0,
        clawed_minor: data?.clawed_minor ?? 0,
        buyer_absorbed_minor: data?.buyer_absorbed_minor ?? 0,
        receivable_minor: data?.receivable_minor ?? 0,
      });
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!canRefund) {
    return (
      <Note tone="warning" icon="lock" title="İade yetkisi gerekli">
        Coin iadesi başlatmak için finance.adjust yetkisi gerekir.
      </Note>
    );
  }

  if (result) {
    const deducted = (result.wallet_deducted ?? {}) as Rec;
    const unspent = (result.unspent_deducted ?? {}) as Rec;
    const debt = (result.buyer_debt_coins ?? {}) as Rec;
    const after = (result.balance_after ?? {}) as Rec;
    const earners = (result.earners ?? []) as Rec[];
    return (
      <Card title="İade uygulandı" padded>
        <div style={{ display: 'grid', gap: 10 }}>
          {result.already_refunded && (
            <div className="alert">
              Bu iade daha önce işlenmişti (iade kaydı: {String(result.refund_id ?? '—')}).
            </div>
          )}
          <KeyValue
            rows={[
              ['Cüzdandan düşülen', `${num(deducted.purchased)} temel + ${num(deducted.bonus)} bonus coin`],
              ['Harcanmamış kısım', `${num(unspent.purchased)} temel + ${num(unspent.bonus)} bonus coin`],
              ['İade borcu (alıcıya yazılan)', `${num(debt.purchased)} temel + ${num(debt.bonus)} bonus coin`],
              ['Kullanıcı bakiyesi (sonra)', `${num(after.purchased)} temel + ${num(after.bonus)} bonus coin`],
              ['Kazandan geri alınan', `${num(result.clawed_coins)} coin · ${money(result.clawed_minor, currency)}`],
              ['Kazandan tahsil edilemeyen', money(result.buyer_absorbed_minor, currency)],
            ]}
          />
          {earners.length === 0 && (
            <div className="muted" style={{ fontSize: 11.5 }}>
              Bu paketten kazanca dönüşmüş harcanmış coin olmadığı için kazanç geri alımı yapılmadı.
            </div>
          )}
          {earners.map((e, i) => (
            <Note key={`${String(e.earner_id)}-${i}`} tone="info" icon="info">
              Kazanan {String(e.earner_id).slice(0, 8)}… · kazandan {num(e.coins)} coin · {money(e.minor, currency)} geri alındı
              (bekleyen {money(e.pending, currency)}, çekilebilir {money(e.available, currency)}, borç {money(e.receivable, currency)})
              {Number(e.buyer_absorbed_minor ?? 0) > 0
                ? ` · ${money(e.buyer_absorbed_minor, currency)} tahsil edilemedi, alıcıya yazıldı`
                : ''}
            </Note>
          ))}
        </div>
      </Card>
    );
  }

  if (isRefunded) {
    return (
      <Card title="İade ve kazanç geri alma kayıtları" padded>
        <div style={{ display: 'grid', gap: 10 }}>
          {clawbackError && <ErrorBox error={clawbackError} onRetry={() => void loadClawbacks()} />}
          {clawbacks === null && !clawbackError && <Loading label="Kayıtlar yükleniyor…" />}
          {clawbacks !== null && clawbacks.length === 0 && (
            <div className="muted" style={{ fontSize: 11.5 }}>
              Bu iade sırasında kazanandan geri alma yapılmadı.
            </div>
          )}
          {(clawbacks ?? []).map((c, i) => (
            <Note key={`${String(c.earner_id)}-${i}`} tone="info" icon="info">
              @{String(c.username ?? '—')} · kazandan {num(c.recovered_coins)} coin · {money(c.minor_clawed, currency)} geri alındı
              (bekleyen {money(c.applied_pending, currency)}, çekilebilir {money(c.applied_available, currency)}, borç {money(c.applied_receivable, currency)})
              {' · '}alıcıya yazılan {num(c.buyer_absorbed_coins)} coin
              {Number(c.applied_buyer_minor ?? 0) > 0
                ? ` (${money(c.applied_buyer_minor, currency)} tahsil edilemedi)`
                : ''}
            </Note>
          ))}
        </div>
      </Card>
    );
  }

  if (!isPaid) return null;

  const earners = (preview?.earners ?? []) as Rec[];

  return (
    <Card title="Coin iadesi (tam iade)" padded>
      <div style={{ display: 'grid', gap: 12 }}>
        <Note tone="warning" icon="info" title="İade geri alınamaz">
          Paketin harcanmamış coinleri cüzdandan düşülür. Paketten harcanmış coinler için önce kazananın bekleyen/çekilebilir
          kazancı geri alınır; kazandan tahsil edilemeyen kısım ve komisyon payı alıcının bakiyesinden düşülür. Bakiye yetmezse
          alıcının bakiyesi negatife düşer; kullanıcı sonradan coin yüklediğinde borç otomatik mahsup edilir. Gerçek para
          iadesini önce sağlayıcı panelinden (App Store Connect / Play Console) yapın, ardından sağlayıcının iade kimliğini
          buraya girin.
        </Note>

        {previewBusy && <Loading label="İade önizlemesi hazırlanıyor…" />}
        {previewError && <ErrorBox error={previewError} onRetry={() => void loadPreview()} />}
        {preview && (
          <KeyValue
            rows={[
              ['Ödeme tutarı', money(preview.amount_minor, String(preview.currency ?? currency))],
              ['Cüzdandan düşülecek', `${num(preview.recoverable_purchased_coins)} temel + ${num(preview.recoverable_bonus_coins)} bonus coin`],
              ['Harcanmamış kısım', `${num(preview.unspent_purchased_coins)} temel + ${num(preview.unspent_bonus_coins)} bonus coin`],
              ['Alıcıya borç yazılacak', `${num(preview.buyer_debt_purchased_coins)} temel + ${num(preview.buyer_debt_bonus_coins)} bonus coin`],
              ['Tahmini bakiye (sonra)', `${num(preview.balance_after_purchased_coins)} temel + ${num(preview.balance_after_bonus_coins)} bonus coin`],
              ['Kazandan geri alınacak', `${num(preview.clawed_coins_estimate)} coin · ${money(preview.clawed_minor_estimate, String(preview.currency ?? currency))}`],
              ['Kazandan tahsil edilemeyen', money(preview.buyer_absorbed_minor, String(preview.currency ?? currency))],
              ['Etkilenen kazanan', num(earners.length)],
            ]}
          />
        )}
        {preview && earners.length === 0 && (
          <div className="muted" style={{ fontSize: 11.5 }}>
            Bu paketten çağrılarda harcanıp kazanca dönüşen coin yok; yalnızca kalan coinler cüzdandan düşülecek.
          </div>
        )}
        {preview && earners.map((e, i) => (
          <Note key={`${String(e.earner_id)}-${i}`} tone="info" icon="info">
            Kazanan {String(e.earner_id).slice(0, 8)}… · {num(e.coins_spent)} coin harcandı · kazandan {num(e.recovered_coins)} coin ·{' '}
            {money(Number(e.applied_pending ?? 0) + Number(e.applied_available ?? 0), currency)} geri alınacak · komisyon{' '}
            {money(e.commission_absorbed, currency)} platformda kalır
            {Number(e.applied_buyer_minor ?? 0) > 0
              ? ` · ${money(e.applied_buyer_minor, currency)} tahsil edilemedi, alıcıya yazılacak`
              : ''}
            {e.any_released ? ' · kazanç çekilebilir durumda' : ''}
          </Note>
        ))}

        <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
          <label className="inline-field" style={{ flex: 1, minWidth: 240 }}>
            <span>Sağlayıcı iade kimliği (zorunlu)</span>
            <input
              value={providerRef}
              onChange={(e) => setProviderRef(e.target.value)}
              placeholder="App Store / Play iade işlem kimliği"
              maxLength={200}
              disabled={busy}
            />
          </label>
          <label className="inline-field" style={{ flex: 1, minWidth: 220 }}>
            <span>Gerekçe (opsiyonel)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="İade nedeni…" maxLength={500} disabled={busy} />
          </label>
          <button
            className="btn small primary"
            disabled={busy || previewBusy || !preview || providerRef.trim().length === 0}
            onClick={() => void submit()}
          >
            {busy ? 'İade işleniyor…' : 'İadeyi onayla ve uygula'}
          </button>
        </div>
        {error && <div className="alert danger">{error}</div>}
        <div className="muted" style={{ fontSize: 11 }}>
          Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.
        </div>
      </div>
    </Card>
  );
}
