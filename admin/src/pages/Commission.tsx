import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  PageHeader,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatPercentBps } from '../lib/format';

interface FinanceOverview {
  settings: {
    commission_rate_bps: number | null;
    configured: boolean;
    usd_per_coin_micros: number | null;
    payout_provider: string | null;
  };
  commission: { accrued_minor_in_range?: number };
}

interface HistoryRow {
  id: string;
  rate_bps: number;
  effective_from: string;
  reason: string | null;
  created_by: string | null;
  created_by_username: string | null;
  created_at: string;
}

function defaultEffective(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

export function Commission() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('commission.manage');
  const { data, loading, error, reload } = useAsync<[FinanceOverview, { rows: HistoryRow[]; total: number }]>(
    () =>
      Promise.all([
        rpc<FinanceOverview>('admin_finance_overview', {}),
        rpc<{ rows: HistoryRow[]; total: number }>('admin_list_commission_history', { p_limit: 50 }),
      ]),
    [],
  );
  const [percent, setPercent] = useState('');
  const [effective, setEffective] = useState(defaultEffective());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const upcoming = useMemo(() => {
    if (!data) return null;
    const now = Date.now();
    return (
      data[1].rows
        .filter((row) => new Date(row.effective_from).getTime() > now)
        .sort((a, b) => new Date(a.effective_from).getTime() - new Date(b.effective_from).getTime())[0] ?? null
    );
  }, [data]);

  async function schedule() {
    const value = Number(percent.replace(',', '.'));
    if (Number.isNaN(value) || value < 0 || value > 100) {
      setActionError('Oran %0 ile %100 arasında olmalıdır.');
      return;
    }
    const when = new Date(effective);
    if (Number.isNaN(when.getTime())) {
      setActionError('Geçerli bir yürürlük tarihi girin.');
      return;
    }
    if (when.getTime() <= Date.now()) {
      setActionError('Yürürlük tarihi gelecekte olmalıdır.');
      return;
    }
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_schedule_commission', {
        p_rate_bps: Math.round(value * 100),
        p_effective_from: when.toISOString(),
        p_reason: reason.trim(),
      });
      setPercent('');
      setReason('');
      setEffective(defaultEffective());
      setNotice('Komisyon oranı zamanlandı. Yürürlük tarihinden sonra başlayan görüşmelere uygulanır.');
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
        title="Komisyon Yönetimi"
        subtitle="Oran değişiklikleri yalnızca yeni görüşmelere uygulanır; geçmiş hesaplamalar korunur."
      />

      {notice && <div className="alert success">{notice}</div>}
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <div className="detail-grid">
          <div className="stack">
            <Card title="Mevcut oran">
              <div className="stats-grid tight">
                <Stat
                  label="Aktif komisyon"
                  value={formatPercentBps(data[0].settings.commission_rate_bps)}
                  hint="Şu anda başlayan görüşmeler için"
                  tone="accent"
                />
                <Stat
                  label="Dağıtım durumu"
                  value={data[0].settings.configured ? 'Hazır' : 'Bekliyor'}
                  hint={
                    data[0].settings.configured
                      ? 'Oran ve USD/coin tanımlı'
                      : 'Oran ve USD/coin tamamlanmadan kazanç dağıtılmaz'
                  }
                  tone={data[0].settings.configured ? 'positive' : 'warning'}
                />
              </div>
              {upcoming && (
                <InfoBanner title="Planlanmış değişiklik" tone="info">
                  {formatPercentBps(upcoming.rate_bps)} oranı{' '}
                  {formatDateTime(upcoming.effective_from)} itibarıyla yürürlüğe girecek.
                </InfoBanner>
              )}
              <p className="muted small">
                Hesaplama görüşmenin cevaplanma anındaki oranla kilitlenir. Sonradan yapılan oran
                değişiklikleri tamamlanmış görüşmeleri etkilemez.
              </p>
            </Card>

            {canManage ? (
              <Card title="Yeni oran planla" subtitle="Yalnızca Süper Admin veya açık yetki verilmiş finans yöneticisi.">
                <div className="form-grid two">
                  <Field label="Oran (%)" required hint="Örn. 20 = %20">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={percent}
                      onChange={(event) => setPercent(event.target.value)}
                      placeholder={data[0].settings.commission_rate_bps != null
                        ? String(data[0].settings.commission_rate_bps / 100)
                        : '20'}
                    />
                  </Field>
                  <Field label="Yürürlük tarihi" required hint="Gelecekte olmalıdır.">
                    <input
                      type="datetime-local"
                      value={effective}
                      onChange={(event) => setEffective(event.target.value)}
                    />
                  </Field>
                </div>
                <Field label="Gerekçe" required>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Oran değişikliğinin nedenini yazın…"
                  />
                </Field>
                {actionError && <div className="alert error">{actionError}</div>}
                <button className="btn primary" onClick={schedule} disabled={busy}>
                  {busy ? 'Planlanıyor…' : 'Oranı planla'}
                </button>
              </Card>
            ) : (
              <InfoBanner title="Salt okunur" tone="info">
                Komisyon oranı planlama yetkiniz yok. Değişiklik için Süper Admin ile iletişime geçin.
              </InfoBanner>
            )}
          </div>

          <Card title="Oran geçmişi" padded={false}>
            {data[1].rows.length === 0 ? (
              <Empty title="Geçmiş kayıt yok" hint="Henüz planlanmış bir oran bulunmuyor." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Oran</th>
                      <th>Yürürlük</th>
                      <th>Gerekçe</th>
                      <th>Oluşturan</th>
                      <th>Kayıt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data[1].rows.map((row) => {
                      const future = new Date(row.effective_from).getTime() > Date.now();
                      return (
                        <tr key={row.id}>
                          <td>
                            <strong>{formatPercentBps(row.rate_bps)}</strong>{' '}
                            {future ? <Badge tone="amber">planlı</Badge> : <Badge tone="gray">geçmiş</Badge>}
                          </td>
                          <td>{formatDateTime(row.effective_from)}</td>
                          <td className="wrap-cell">{row.reason ?? '—'}</td>
                          <td>{row.created_by_username ?? 'sistem'}</td>
                          <td>{formatDateTime(row.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
