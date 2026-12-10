import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Card,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  PageHeader,
  ReasonModal,
  Stat,
  KeyValue,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber } from '../lib/format';

interface PlatformSettings {
  platform: {
    default_language: string;
    min_call_price: number;
    max_call_price: number;
    support_email: string | null;
    maintenance_mode: boolean;
    updated_at: string;
  };
  finance: {
    commission_rate_bps: number | null;
    usd_per_coin_micros: number | null;
    bonus_spend_first: boolean;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    earnings_hold_hours: number | null;
    payout_provider: string | null;
    distribution_ready: boolean;
  };
}

export function Pricing() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings.manage');
  const { data, loading, error, reload } = useAsync<PlatformSettings>(
    () => rpc('admin_get_platform_settings'),
    [],
  );
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (data) {
      setMin(String(data.platform.min_call_price));
      setMax(String(data.platform.max_call_price));
    }
  }, [data]);

  async function save(reason: string) {
    const minValue = Number(min);
    const maxValue = Number(max);
    if (!Number.isInteger(minValue) || !Number.isInteger(maxValue)) {
      setActionError('Fiyatlar tam sayı olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_price_limits', {
        p_min_call_price: minValue,
        p_max_call_price: maxValue,
        p_reason: reason,
      });
      setModalOpen(false);
      setNotice('Dakika ücreti aralığı güncellendi. Mevcut görüşmelere geriye dönük uygulanmaz.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Dakika Ücreti Aralığı"
        subtitle="Kullanıcıların belirleyebileceği dakika başı coin aralığı."
      />

      {notice && <div className="alert success">{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <div className="detail-grid">
          <Card title="Mevcut aralık" subtitle={`Son güncelleme: ${formatDateTime(data.platform.updated_at)}`}>
            <div className="stats-grid tight">
              <Stat label="Minimum" value={`${formatNumber(data.platform.min_call_price)} coin/dk`} />
              <Stat label="Maksimum" value={`${formatNumber(data.platform.max_call_price)} coin/dk`} />
            </div>
            <KeyValue
              rows={[
                ['Varsayılan dil', data.platform.default_language],
                ['Destek e-postası', data.platform.support_email ?? '—'],
                ['Bakım modu', data.platform.maintenance_mode ? 'Açık' : 'Kapalı'],
              ]}
            />
          </Card>

          <Card
            title="Aralığı güncelle"
            subtitle="Ürün kuralı: 20-70 coin/dk. Değişiklik yalnızca yeni görüşmelere uygulanır."
          >
            {!canManage ? (
              <p className="muted">Fiyat aralığı değiştirme yetkiniz yok.</p>
            ) : (
              <>
                <div className="form-grid two">
                  <Field label="Minimum (coin/dk)" required>
                    <input
                      type="number"
                      min={20}
                      max={70}
                      step={1}
                      value={min}
                      onChange={(event) => setMin(event.target.value)}
                    />
                  </Field>
                  <Field label="Maksimum (coin/dk)" required>
                    <input
                      type="number"
                      min={20}
                      max={70}
                      step={1}
                      value={max}
                      onChange={(event) => setMax(event.target.value)}
                    />
                  </Field>
                </div>
                <InfoBanner tone="warning">
                  Değişiklik gerekçesiyle birlikte denetim kaydına yazılır. Aralık sunucuda da
                  doğrulanır; mevcut kayıtlar geriye dönük değiştirilmez.
                </InfoBanner>
                {actionError && <div className="alert error">{actionError}</div>}
                <button
                  className="btn primary"
                  onClick={() => {
                    setActionError(null);
                    setModalOpen(true);
                  }}
                >
                  Aralığı kaydet
                </button>
              </>
            )}
          </Card>
        </div>
      )}

      <ReasonModal
        open={modalOpen}
        title="Dakika ücreti aralığını güncelle"
        description={`Yeni aralık: ${min}–${max} coin/dk. Bu işlem denetim kaydına yazılır.`}
        confirmLabel="Güncelle"
        busy={busy}
        error={actionError}
        onCancel={() => setModalOpen(false)}
        onConfirm={save}
      />
    </>
  );
}
