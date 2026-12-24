import { useState } from 'react';
import { Badge, Empty, ErrorBox, Field, Loading, Modal } from './ui';
import { Icon } from './icons';
import { formatDateTime, formatMoneyMinor } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';

/**
 * Yöneticinin tek bir kullanıcının çekilebilir kazanç (USD) bakiyesini
 * mutlak değere ayarlaması. Sunucu tarafı admin_adjust_earnings:
 * gerekçe zorunlu, düzeltme admin_earnings_adjustments tablosuna append-only
 * yazılır, finans ve yönetici denetim kayıtları oluşur ve kullanıcıya hesabının
 * dilinde bildirim gider. Buradaki önizleme o bildirimin Türkçe metnidir.
 */

export interface EarningsWallet {
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
}

interface AdjustmentRow {
  id: string;
  username: string | null;
  actor_username: string | null;
  before_minor: number;
  after_minor: number;
  delta_minor: number;
  reason: string;
  created_at: string;
}

interface AdjustmentPage {
  total: number;
  rows: AdjustmentRow[];
}

const MIN_REASON = 3;
const MAX_REASON = 500;

/** "90", "90,5", "$90.50" → 9050; geçersizse null. */
function parseUsdToMinor(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(/\$/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  const minor = Math.round(value * 100);
  return Number.isSafeInteger(minor) ? minor : null;
}

function previewMessage(before: number, after: number, reason: string): string {
  return (
    `Platform çekilebilir kazancını ${formatMoneyMinor(before)} → ${formatMoneyMinor(after)} olarak ` +
    `güncelledi. Gerekçe: ${reason.trim()}.`
  );
}

export function EarningsAdjustModal({
  userId,
  username,
  wallet,
  onClose,
  onAdjusted,
}: {
  userId: string;
  username: string;
  wallet: EarningsWallet;
  onClose: () => void;
  /** Başarılı düzeltme sonrası çağıran taraf listesini/detayını tazeler. */
  onAdjusted: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const history = useAsync<AdjustmentPage>(
    () => rpc('admin_list_earnings_adjustments', { p_user_id: userId, p_limit: 5, p_offset: 0 }),
    [userId],
  );

  const target = parseUsdToMinor(amount);
  const trimmedReason = reason.trim();
  const belowInTransaction = target !== null && target < wallet.in_transaction_minor;
  /** Geçerli ve gerçekten farklı bir hedef varsa önizleme için {hedef, değişim} ikilisi. */
  const change =
    target === null || target === wallet.available_minor
      ? null
      : { target, delta: target - wallet.available_minor };
  const canSubmit =
    !busy &&
    change !== null &&
    !belowInTransaction &&
    trimmedReason.length >= MIN_REASON &&
    trimmedReason.length <= MAX_REASON;

  async function submit() {
    if (target === null) {
      setActionError('Sıfır veya daha büyük bir USD tutarı girin (örn. 90 veya 90,50).');
      return;
    }
    if (!change) {
      setActionError('Yeni bakiye mevcut bakiyeyle aynı.');
      return;
    }
    if (belowInTransaction) {
      setActionError(
        `Çekimde ${formatMoneyMinor(wallet.in_transaction_minor)} var; bakiye bunun altına düşürülemez.`,
      );
      return;
    }
    if (trimmedReason.length < MIN_REASON) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_adjust_earnings', {
        p_user_id: userId,
        p_new_available_minor: target,
        p_reason: trimmedReason,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      onAdjusted();
      onClose();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Kazanç bakiyesini düzenle"
      subtitle={`@${username} · Mevcut çekilebilir: ${formatMoneyMinor(wallet.available_minor)}`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void submit()} disabled={!canSubmit}>
            {busy ? 'Uygulanıyor…' : 'Düzeltmeyi uygula'}
          </button>
        </div>
      }
    >
      <div className="stack">
        <div className="mini-stats">
          <div>
            <span>Çekilebilir</span>
            <strong>{formatMoneyMinor(wallet.available_minor)}</strong>
          </div>
          <div>
            <span>Bekleyen</span>
            <strong>{formatMoneyMinor(wallet.pending_minor)}</strong>
          </div>
          <div>
            <span>Çekimde</span>
            <strong>{formatMoneyMinor(wallet.in_transaction_minor)}</strong>
          </div>
          <div>
            <span>Çekilen</span>
            <strong>{formatMoneyMinor(wallet.withdrawn_minor)}</strong>
          </div>
        </div>

        <Field
          label="Yeni çekilebilir bakiye (USD)"
          required
          hint={`Sıfır veya daha büyük olmalı. Şu an: ${formatMoneyMinor(wallet.available_minor)}.`}
        >
          <input
            autoFocus
            inputMode="decimal"
            placeholder={String(wallet.available_minor / 100)}
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setActionError(null);
            }}
          />
        </Field>

        {change && (
          <div className="row gap wrap">
            <Badge tone={change.delta > 0 ? 'green' : 'amber'}>
              {formatMoneyMinor(wallet.available_minor)} → {formatMoneyMinor(change.target)}
            </Badge>
            <span className="muted small">
              Değişim: {change.delta > 0 ? '+' : '−'}
              {formatMoneyMinor(Math.abs(change.delta))}
            </span>
          </div>
        )}
        {belowInTransaction && (
          <div className="alert error">
            Bu hesapta {formatMoneyMinor(wallet.in_transaction_minor)} tutarında çekim talebi işlemde;
            bakiye bunun altına düşürülemez.
          </div>
        )}

        <Field
          label="Gerekçe"
          required
          hint={`${MIN_REASON}-${MAX_REASON} karakter. Kullanıcıya giden bildirimin içine yazılır, bu yüzden net ve kısa tutun.`}
        >
          <textarea
            rows={2}
            maxLength={MAX_REASON}
            placeholder="Örn. düzenleme — eksik hesaplanan görüşme kazancı"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>

        {target !== null && !change && (
          <div className="muted small">Yeni bakiye mevcut bakiyeyle aynı; bir değişiklik yapılması gerekir.</div>
        )}

        {change && trimmedReason.length >= MIN_REASON && (
          <div className="info-banner info">
            <Icon name="bell" size={16} />
            <div>
              <div>Kullanıcıya gidecek bildirim (hesabının dilinde):</div>
              <div className="small">
                {previewMessage(wallet.available_minor, change.target, trimmedReason)}
              </div>
              <div className="muted small">
                İngilizce hesaplar aynı içeriğin İngilizce sürümünü alır; bildirim kazanç geçmişi
                ekranına yönlendirir.
              </div>
            </div>
          </div>
        )}

        {actionError && <div className="alert error">{actionError}</div>}

        <div>
          <h3>Son düzeltmeler</h3>
          {history.loading && !history.data && <Loading />}
          {history.error && <ErrorBox error={history.error} onRetry={history.reload} />}
          {history.data && history.data.rows.length === 0 && (
            <Empty title="Bu hesap için kazanç düzeltmesi kaydı yok." />
          )}
          {history.data && history.data.rows.length > 0 && (
            <ul className="timeline">
              {history.data.rows.map((row) => (
                <li key={row.id}>
                  <span className="dot" />
                  <div>
                    <strong>
                      {formatMoneyMinor(row.before_minor)} → {formatMoneyMinor(row.after_minor)}
                    </strong>
                    <div className="muted small">
                      {formatDateTime(row.created_at)}
                      {row.actor_username && ` · @${row.actor_username}`}
                    </div>
                    <div className="small">{row.reason}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="info-banner warning">
          <Icon name="shield" size={16} />
          <div>
            Defter satırları değiştirilemez; bu işlem kazanç defterini yeniden yazmaz. Yalnızca
            cüzdanın çekilebilir alanı yeni değere ayarlanır ve düzeltme önce/sonra tutarıyla finans
            denetim kaydına işlenir.
          </div>
        </div>
      </div>
    </Modal>
  );
}
