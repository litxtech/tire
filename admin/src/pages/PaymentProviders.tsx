import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Pager,
  ReasonModal,
  Tabs,
} from '../components/ui';
import { useAsync, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { AI_API_URL } from '../lib/ai';
import { formatDateTime, formatMoneyMinor, formatNumber } from '../lib/format';
import { supabase } from '../lib/supabase';

interface ProviderRoute {
  id: string;
  method: string;
  priority: number;
  active: boolean;
}

interface PaymentProvider {
  id: string;
  code: string;
  name: string;
  logo_url: string | null;
  website_url: string | null;
  docs_url: string | null;
  api_base_url: string | null;
  webhook_path: string | null;
  secret_reference: string | null;
  active: boolean;
  mode: 'test' | 'live';
  live_approved: boolean;
  live_approved_at: string | null;
  supported_methods: string[];
  currencies: string[];
  commission_bps: number | null;
  min_amount_minor: number;
  sort_order: number;
  connection_status: 'unknown' | 'ok' | 'error';
  connection_checked_at: string | null;
  connection_latency_ms: number | null;
  connection_error: string | null;
  success_count: number;
  failed_count: number;
  test_success_count: number;
  refunded_count: number;
  last_success_at: string | null;
  total_collected_minor: number;
  test_collected_minor: number;
  routes: ProviderRoute[];
  updated_at: string;
}

interface CentralPayment {
  id: string;
  order_no: string;
  user_id: string;
  username: string | null;
  email: string | null;
  provider: string;
  payment_method: string | null;
  amount_minor: number;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  provider_payment_id: string | null;
  status: string;
  environment: 'test' | 'live';
  failure_code: string | null;
  paid_at: string | null;
  created_at: string;
  credited_at: string | null;
  credit_mode: 'real' | 'test_simulated' | null;
  test_credited_coins: number;
  package_code: string;
  package_name: string;
  coin_credit_status: 'test_simulated' | 'credited' | 'not_credited' | 'pending';
  refund_status: 'refunded' | 'none';
}

type TabId = 'providers' | 'routing' | 'history';

interface ProviderForm {
  code: string;
  name: string;
  logo_url: string;
  website_url: string;
  docs_url: string;
  api_base_url: string;
  methods: string;
  currencies: string;
  commission: string;
  min_amount: string;
  sort_order: string;
  reason: string;
}

interface RouteForm {
  id: string | null;
  method: string;
  provider_code: string;
  priority: string;
  active: boolean;
  reason: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Bekliyor',
  requires_action: 'Ödeme bekleniyor',
  paid: 'Ödendi',
  failed: 'Başarısız',
  cancelled: 'İptal',
  refunded: 'İade',
};

const CREDIT_LABELS: Record<CentralPayment['coin_credit_status'], string> = {
  credited: 'Yüklendi',
  test_simulated: 'TEST (simüle)',
  not_credited: 'Yüklenmedi',
  pending: 'Bekliyor',
};

function providerInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function toForm(provider: PaymentProvider): ProviderForm {
  return {
    code: provider.code,
    name: provider.name,
    logo_url: provider.logo_url ?? '',
    website_url: provider.website_url ?? '',
    docs_url: provider.docs_url ?? '',
    api_base_url: provider.api_base_url ?? '',
    methods: provider.supported_methods.join(', '),
    currencies: provider.currencies.join(', '),
    commission:
      provider.commission_bps === null ? '' : String(provider.commission_bps / 100),
    min_amount: String(provider.min_amount_minor / 100),
    sort_order: String(provider.sort_order),
    reason: '',
  };
}

export function PaymentProviders() {
  const { hasPermission, me } = useAuth();
  const canManage = hasPermission('payment_providers.manage');
  const isSuperAdmin = me?.role === 'super_admin';
  const [tab, setTab] = useTabParam<TabId>(['providers', 'routing', 'history'], 'providers');

  const { data, loading, error, reload } = useAsync<{ rows: PaymentProvider[] }>(
    () => rpc('admin_list_payment_providers'),
    [],
  );
  const providers = data?.rows ?? [];

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);

  const [form, setForm] = useState<ProviderForm | null>(null);
  const [stateTarget, setStateTarget] = useState<PaymentProvider | null>(null);
  const [stateMode, setStateMode] = useState<'test' | 'live'>('test');
  const [stateActive, setStateActive] = useState(true);
  const [liveTarget, setLiveTarget] = useState<PaymentProvider | null>(null);
  const [routeForm, setRouteForm] = useState<RouteForm | null>(null);
  const [routeDelete, setRouteDelete] = useState<ProviderRoute | null>(null);

  const [historyStatus, setHistoryStatus] = useState('');
  const [historyProvider, setHistoryProvider] = useState('');
  const [historyEnvironment, setHistoryEnvironment] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyOffset, setHistoryOffset] = useState(0);
  const historyLimit = 25;

  const history = useAsync<{ rows: CentralPayment[]; total: number }>(
    () =>
      rpc('admin_list_central_payments', {
        p_status: historyStatus || null,
        p_provider: historyProvider || null,
        p_environment: historyEnvironment || null,
        p_query: historyQuery.trim() || null,
        p_limit: historyLimit,
        p_offset: historyOffset,
      }),
    [historyStatus, historyProvider, historyEnvironment, historyQuery, historyOffset],
  );

  const routes = useMemo(
    () =>
      providers
        .flatMap((provider) =>
          provider.routes.map((route) => ({
            ...route,
            provider_code: provider.code,
            provider_name: provider.name,
            provider_active: provider.active,
            mode: provider.mode,
          })),
        )
        .sort((a, b) =>
          a.method === b.method ? a.priority - b.priority : a.method.localeCompare(b.method),
        ),
    [providers],
  );

  function startEdit(provider: PaymentProvider) {
    setActionError(null);
    setForm(toForm(provider));
  }

  async function saveProvider() {
    if (!form) return;
    const commission = form.commission.trim() === '' ? null : Math.round(Number(form.commission) * 100);
    const minAmount = Math.round(Number(form.min_amount) * 100);
    if (!form.name.trim()) return setActionError('Sağlayıcı adı zorunludur.');
    if (commission !== null && (!Number.isInteger(commission) || commission < 0 || commission > 10000)) {
      return setActionError('Komisyon %0 ile %100 arasında olmalıdır.');
    }
    if (!Number.isInteger(minAmount) || minAmount <= 0) {
      return setActionError('Minimum tutar sıfırdan büyük olmalıdır.');
    }
    if (form.reason.trim().length < 3) return setActionError('Gerekçe en az 3 karakter olmalıdır.');

    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_payment_provider', {
        p_code: form.code,
        p_name: form.name.trim(),
        p_logo_url: form.logo_url.trim() || null,
        p_website_url: form.website_url.trim() || null,
        p_docs_url: form.docs_url.trim() || null,
        p_api_base_url: form.api_base_url.trim() || null,
        p_supported_methods: form.methods
          .split(',')
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean),
        p_currencies: form.currencies
          .split(',')
          .map((value) => value.trim().toUpperCase())
          .filter(Boolean),
        p_commission_bps: commission,
        p_min_amount_minor: minAmount,
        p_sort_order: Number(form.sort_order || 100),
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Sağlayıcı ayarları kaydedildi; denetim kaydına yazıldı.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveState(reason: string) {
    if (!stateTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_payment_provider_state', {
        p_code: stateTarget.code,
        p_active: stateActive,
        p_mode: stateMode,
        p_reason: reason,
      });
      setStateTarget(null);
      setNotice(
        stateActive
          ? `${stateTarget?.name ?? 'Sağlayıcı'} aktifleştirildi (${stateMode}).`
          : `${stateTarget?.name ?? 'Sağlayıcı'} pasife alındı.`,
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveLiveApproval(reason: string) {
    if (!liveTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_payment_provider_live_approval', {
        p_code: liveTarget.code,
        p_approved: !liveTarget.live_approved,
        p_reason: reason,
      });
      setNotice(
        liveTarget.live_approved
          ? 'Canlı yetki kaldırıldı; sağlayıcı test moduna alındı.'
          : 'Canlı yetki verildi. Canlı anahtar yalnızca sunucu ortamında tanımlıysa çalışır.',
      );
      setLiveTarget(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(provider: PaymentProvider) {
    setTesting(provider.code);
    setActionError(null);
    setNotice(null);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Oturum bulunamadı.');
      const response = await fetch(`${AI_API_URL}/admin/payment-providers/test`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: provider.code }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; latencyMs?: number | null; mode?: string | null; error?: string | null }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? `HTTP ${response.status}`);
      }
      if (payload?.ok) {
        setNotice(
          `${provider.name} bağlantısı başarılı (${payload.mode ?? provider.mode}, ${payload.latencyMs ?? 0} ms).`,
        );
      } else {
        setActionError(
          `${provider.name} bağlantısı başarısız: ${payload?.error ?? 'bilinmeyen hata'}`,
        );
      }
      reload();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Bağlantı testi başarısız.');
    } finally {
      setTesting(null);
    }
  }

  async function saveRoute() {
    if (!routeForm) return;
    const priority = Number(routeForm.priority);
    if (!routeForm.method.trim()) return setActionError('Kanal adı zorunludur.');
    if (!Number.isInteger(priority) || priority < 1 || priority > 999) {
      return setActionError('Öncelik 1 ile 999 arasında olmalıdır.');
    }
    if (routeForm.reason.trim().length < 3) return setActionError('Gerekçe en az 3 karakter olmalıdır.');
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_save_payment_route', {
        p_id: routeForm.id,
        p_method: routeForm.method.trim().toLowerCase(),
        p_provider_code: routeForm.provider_code,
        p_priority: priority,
        p_active: routeForm.active,
        p_reason: routeForm.reason.trim(),
      });
      setRouteForm(null);
      setNotice('Yönlendirme kaydedildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function deleteRoute(reason: string) {
    if (!routeDelete) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_delete_payment_route', {
        p_id: routeDelete.id,
        p_reason: reason,
      });
      setRouteDelete(null);
      setNotice('Yönlendirme silindi.');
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
        title="Ödeme Kuruluşları"
        subtitle="Merkezi sağlayıcı yönetimi: mod, öncelik, bağlantı durumu, işlem geçmişi. Canlı tahsilat yalnızca ayrıca onaylanan sağlayıcılarda açılır."
      />

      {notice && <div className="alert success">{notice}</div>}
      {actionError && <div className="alert error">{actionError}</div>}

      <InfoBanner title="TEST modu güvenliği" tone="info">
        <p>
          UTOPAY test anahtarıyla oluşturulan işlemler <Badge tone="amber">TEST</Badge> olarak
          işaretlenir. Test ödemesi gerçek coin bakiyesine, kazançlara veya ödeme geçmişine
          yazılmaz; yalnızca simüle edildi olarak gösterilir. Canlı anahtar (utopay_sk_live_…)
          yalnızca sunucu ortamında tanımlıysa ve sağlayıcı canlı onaylıysa kullanılabilir.
        </p>
      </InfoBanner>

      <Tabs
        tabs={[
          { id: 'providers', label: 'Sağlayıcılar', count: providers.length },
          { id: 'routing', label: 'Yönlendirme', count: routes.length },
          { id: 'history', label: 'İşlem Geçmişi', count: history.data?.total },
        ]}
        active={tab}
        onChange={(next) => {
          setTab(next);
          setActionError(null);
        }}
      />

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {tab === 'providers' && data && (
        <div className="provider-grid">
          {providers.map((provider) => (
            <Card key={provider.id} className={provider.active ? 'provider-card' : 'provider-card inactive'}>
              <div className="provider-head">
                <div className="provider-identity">
                  {provider.logo_url ? (
                    <img className="provider-logo" src={provider.logo_url} alt={`${provider.name} logosu`} />
                  ) : (
                    <span className="provider-logo fallback">{providerInitials(provider.name)}</span>
                  )}
                  <div>
                    <div className="row gap">
                      <h3>{provider.name}</h3>
                      <Badge tone={provider.mode === 'live' ? 'green' : 'amber'}>
                        {provider.mode === 'live' ? 'LIVE' : 'TEST'}
                      </Badge>
                      <Badge tone={provider.active ? 'green' : 'gray'}>
                        {provider.active ? 'Aktif' : 'Pasif'}
                      </Badge>
                      {provider.mode === 'live' && (
                        <Badge tone={provider.live_approved ? 'green' : 'red'}>
                          {provider.live_approved ? 'canlı onaylı' : 'onaysız'}
                        </Badge>
                      )}
                    </div>
                    <code>{provider.code}</code>
                  </div>
                </div>
                {canManage && (
                  <div className="provider-switch">
                    <button
                      className={`btn small ${provider.active ? 'danger' : 'primary'}`}
                      onClick={() => {
                        setActionError(null);
                        setStateTarget(provider);
                        setStateMode(provider.mode);
                        setStateActive(!provider.active);
                      }}
                    >
                      {provider.active ? 'Pasife al' : 'Aktifleştir'}
                    </button>
                  </div>
                )}
              </div>

              <div className="provider-stats">
                <div>
                  <span>Başarılı</span>
                  <strong>{formatNumber(provider.success_count)}</strong>
                  {provider.test_success_count > 0 && (
                    <small>{formatNumber(provider.test_success_count)} test</small>
                  )}
                </div>
                <div>
                  <span>Başarısız</span>
                  <strong>{formatNumber(provider.failed_count)}</strong>
                  {provider.refunded_count > 0 && <small>{formatNumber(provider.refunded_count)} iade</small>}
                </div>
                <div>
                  <span>Toplam tahsilat</span>
                  <strong>{formatMoneyMinor(provider.total_collected_minor, 'USD')}</strong>
                  {provider.test_collected_minor > 0 && (
                    <small>+ {formatMoneyMinor(provider.test_collected_minor, 'USD')} test</small>
                  )}
                </div>
                <div>
                  <span>Son başarılı</span>
                  <strong className="muted-value">{formatDateTime(provider.last_success_at)}</strong>
                </div>
              </div>

              <dl className="kv compact">
                <div>
                  <dt>Yöntemler</dt>
                  <dd>{provider.supported_methods.join(', ')}</dd>
                </div>
                <div>
                  <dt>Para birimleri</dt>
                  <dd>{provider.currencies.join(', ')}</dd>
                </div>
                <div>
                  <dt>Komisyon</dt>
                  <dd>
                    {provider.commission_bps === null
                      ? '—'
                      : `%${(provider.commission_bps / 100).toFixed(2)}`}
                  </dd>
                </div>
                <div>
                  <dt>Minimum</dt>
                  <dd>{formatMoneyMinor(provider.min_amount_minor, 'USD')}</dd>
                </div>
                <div>
                  <dt>API bağlantısı</dt>
                  <dd>
                    <Badge
                      tone={
                        provider.connection_status === 'ok'
                          ? 'green'
                          : provider.connection_status === 'error'
                            ? 'red'
                            : 'gray'
                      }
                    >
                      {provider.connection_status === 'ok'
                        ? 'bağlı'
                        : provider.connection_status === 'error'
                          ? 'hata'
                          : 'bilinmiyor'}
                    </Badge>
                    {provider.connection_latency_ms !== null && (
                      <span className="muted"> {provider.connection_latency_ms} ms</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Son kontrol</dt>
                  <dd>{formatDateTime(provider.connection_checked_at)}</dd>
                </div>
              </dl>

              {provider.connection_error && (
                <p className="provider-error">Son hata: {provider.connection_error}</p>
              )}

              <div className="provider-foot">
                <span className="muted">
                  {provider.secret_reference
                    ? `Sunucu sırrı: ${provider.secret_reference} (gizli)`
                    : 'Sunucu sırrı tanımlı değil'}
                </span>
                <div className="row gap">
                  {canManage && (
                    <button
                      className="btn xs"
                      onClick={() => void testConnection(provider)}
                      disabled={testing !== null}
                    >
                      {testing === provider.code ? 'Test ediliyor…' : 'Bağlantıyı test et'}
                    </button>
                  )}
                  {canManage && (
                    <button className="btn xs primary" onClick={() => startEdit(provider)}>
                      Ayarları düzenle
                    </button>
                  )}
                </div>
              </div>
              {isSuperAdmin && (
                <div className="provider-foot secondary">
                  <span className="muted">Canlı yetki ayrı verilir; test anahtarıyla karışmaz.</span>
                  <button className="btn xs subtle" onClick={() => setLiveTarget(provider)}>
                    {provider.live_approved ? 'Canlı yetkiyi kaldır' : 'Canlı yetki ver'}
                  </button>
                </div>
              )}
            </Card>
          ))}
          {providers.length === 0 && <Empty title="Sağlayıcı yok" />}
        </div>
      )}

      {tab === 'routing' && data && (
        <>
          <Card>
            <div className="row gap between">
              <div>
                <h3>Ödeme yönlendirmesi</h3>
                <p className="muted">
                  Aynı kanalda birden fazla sağlayıcı varsa küçük öncelik değeri önce denenir.
                  Otomatik geçiş yalnızca sağlayıcı kesin olarak sipariş oluşturmadıysa yapılır;
                  belirsiz sonuçta aynı sipariş ikinci kez tahsil edilmez.
                </p>
              </div>
              {canManage && (
                <button
                  className="btn primary"
                  onClick={() =>
                    setRouteForm({
                      id: null,
                      method: 'card',
                      provider_code: providers[0]?.code ?? '',
                      priority: String((routes.at(-1)?.priority ?? 10) + 10),
                      active: true,
                      reason: '',
                    })
                  }
                >
                  Yönlendirme ekle
                </button>
              )}
            </div>
          </Card>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kanal</th>
                  <th>Öncelik</th>
                  <th>Sağlayıcı</th>
                  <th>Mod</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {routes.map((route) => (
                  <tr key={route.id}>
                    <td>
                      <code>{route.method}</code>
                    </td>
                    <td>{route.priority}</td>
                    <td>
                      {route.provider_name} <code>{route.provider_code}</code>
                    </td>
                    <td>
                      <Badge tone={route.mode === 'live' ? 'green' : 'amber'}>
                        {route.mode === 'live' ? 'LIVE' : 'TEST'}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={route.active && route.provider_active ? 'green' : 'gray'}>
                        {route.active ? (route.provider_active ? 'Etkin' : 'Sağlayıcı pasif') : 'Pasif'}
                      </Badge>
                    </td>
                    <td>
                      {canManage && (
                        <div className="row-actions">
                          <IconButton
                            icon="edit"
                            label="Yönlendirmeyi düzenle"
                            size="sm"
                            tone="outline"
                            onClick={() =>
                              setRouteForm({
                                id: route.id,
                                method: route.method,
                                provider_code: route.provider_code,
                                priority: String(route.priority),
                                active: route.active,
                                reason: '',
                              })
                            }
                          />
                          <IconButton
                            icon="trash"
                            label="Yönlendirmeyi sil"
                            size="sm"
                            tone="danger"
                            onClick={() => setRouteDelete(route)}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {routes.length === 0 && <p className="padded muted">Henüz yönlendirme yok.</p>}
          </div>
        </>
      )}

      {tab === 'history' && (
        <>
          <Card>
            <div className="filter-row">
              <Field label="Durum">
                <select
                  value={historyStatus}
                  onChange={(event) => {
                    setHistoryStatus(event.target.value);
                    setHistoryOffset(0);
                  }}
                >
                  <option value="">Tümü</option>
                  {Object.entries(STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Sağlayıcı">
                <select
                  value={historyProvider}
                  onChange={(event) => {
                    setHistoryProvider(event.target.value);
                    setHistoryOffset(0);
                  }}
                >
                  <option value="">Tümü</option>
                  {providers.map((provider) => (
                    <option key={provider.code} value={provider.code}>
                      {provider.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ortam">
                <select
                  value={historyEnvironment}
                  onChange={(event) => {
                    setHistoryEnvironment(event.target.value);
                    setHistoryOffset(0);
                  }}
                >
                  <option value="">Tümü</option>
                  <option value="test">Test</option>
                  <option value="live">Live</option>
                </select>
              </Field>
              <Field label="Ara">
                <input
                  value={historyQuery}
                  onChange={(event) => {
                    setHistoryQuery(event.target.value);
                    setHistoryOffset(0);
                  }}
                  placeholder="Sipariş, kullanıcı, e-posta, işlem no"
                />
              </Field>
            </div>
          </Card>

          {history.error && (
            <ErrorBox error={history.error} onRetry={() => history.reload()} />
          )}
          {history.loading && !history.data && <Loading />}

          {history.data && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Sipariş</th>
                    <th>Kullanıcı</th>
                    <th>Sağlayıcı</th>
                    <th>Yöntem</th>
                    <th>Tutar</th>
                    <th>İşlem no</th>
                    <th>Durum</th>
                    <th>Coin</th>
                    <th>Ortam</th>
                    <th>İade</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.rows.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDateTime(payment.created_at)}</td>
                      <td>
                        <code title={payment.id}>{payment.order_no}</code>
                        {payment.package_name && (
                          <div className="muted small-text">{payment.package_name}</div>
                        )}
                      </td>
                      <td>
                        <div>{payment.username ?? '—'}</div>
                        <div className="muted small-text">{payment.email ?? '—'}</div>
                      </td>
                      <td>
                        <code>{payment.provider}</code>
                      </td>
                      <td>{payment.payment_method ?? '—'}</td>
                      <td>
                        {formatMoneyMinor(payment.amount_minor, payment.currency)}
                        <div className="muted small-text">
                          {formatNumber(payment.total_coins)} coin
                        </div>
                      </td>
                      <td>
                        <code className="small-text">{payment.provider_payment_id ?? '—'}</code>
                        {payment.failure_code && (
                          <div className="muted small-text">{payment.failure_code}</div>
                        )}
                      </td>
                      <td>
                        <Badge
                          tone={
                            payment.status === 'paid'
                              ? 'green'
                              : payment.status === 'failed'
                                ? 'red'
                                : payment.status === 'refunded'
                                  ? 'violet'
                                  : 'gray'
                          }
                        >
                          {STATUS_LABELS[payment.status] ?? payment.status}
                        </Badge>
                      </td>
                      <td>
                        <Badge
                          tone={
                            payment.coin_credit_status === 'credited'
                              ? 'green'
                              : payment.coin_credit_status === 'test_simulated'
                                ? 'amber'
                                : payment.coin_credit_status === 'not_credited'
                                  ? 'red'
                                  : 'gray'
                          }
                        >
                          {CREDIT_LABELS[payment.coin_credit_status]}
                        </Badge>
                        {payment.coin_credit_status === 'test_simulated' && (
                          <div className="muted small-text">
                            {formatNumber(payment.test_credited_coins)} coin simüle
                          </div>
                        )}
                      </td>
                      <td>
                        <Badge tone={payment.environment === 'test' ? 'amber' : 'gray'}>
                          {payment.environment === 'test' ? 'TEST' : 'LIVE'}
                        </Badge>
                      </td>
                      <td>
                        {payment.refund_status === 'refunded' ? (
                          <Badge tone="violet">iade</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {history.data.rows.length === 0 && <p className="padded muted">Kayıt bulunamadı.</p>}
            </div>
          )}
          {history.data && (
            <Pager
              total={history.data.total}
              limit={historyLimit}
              offset={historyOffset}
              onChange={setHistoryOffset}
            />
          )}
        </>
      )}

      <Modal
        open={form !== null}
        title={`${form?.name ?? ''} ayarları`}
        subtitle="Sunucu sırları burada tutulmaz; yalnızca ortam değişkeni adı görünür."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        wide
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void saveProvider()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <Field label="Sağlayıcı adı" required>
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Logo URL" hint="https:// ile başlayan genel görsel adresi.">
              <input
                value={form.logo_url}
                onChange={(event) => setForm({ ...form, logo_url: event.target.value })}
              />
            </Field>
            <Field label="Web sitesi">
              <input
                value={form.website_url}
                onChange={(event) => setForm({ ...form, website_url: event.target.value })}
              />
            </Field>
            <Field label="Dokümantasyon">
              <input
                value={form.docs_url}
                onChange={(event) => setForm({ ...form, docs_url: event.target.value })}
              />
            </Field>
            <Field label="API kök adresi">
              <input
                value={form.api_base_url}
                onChange={(event) => setForm({ ...form, api_base_url: event.target.value })}
              />
            </Field>
            <Field label="Desteklenen yöntemler" hint="Virgülle ayırın: card, crypto">
              <input
                value={form.methods}
                onChange={(event) => setForm({ ...form, methods: event.target.value })}
              />
            </Field>
            <Field label="Para birimleri" hint="Virgülle ayırın: USD, EUR">
              <input
                value={form.currencies}
                onChange={(event) => setForm({ ...form, currencies: event.target.value })}
              />
            </Field>
            <Field label="Komisyon (%)" hint="Boş bırakılırsa bilinmiyor olarak gösterilir.">
              <input
                value={form.commission}
                onChange={(event) => setForm({ ...form, commission: event.target.value })}
              />
            </Field>
            <Field label="Minimum tutar (USD)" required>
              <input
                value={form.min_amount}
                onChange={(event) => setForm({ ...form, min_amount: event.target.value })}
              />
            </Field>
            <Field label="Sıra">
              <input
                value={form.sort_order}
                onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
              />
            </Field>
            <Field label="Gerekçe" required hint="Denetim kaydına yazılır.">
              <textarea
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
          </>
        )}
      </Modal>

      <ReasonModal
        open={stateTarget !== null}
        title={`${stateTarget?.name ?? ''} durumu`}
        description="Pasife alınan sağlayıcı yeni ödeme oluşturmaz; mevcut işlemler ve webhook'lar korunur."
        confirmLabel={stateActive ? 'Aktifleştir' : 'Pasife al'}
        danger={!stateActive}
        busy={busy}
        error={actionError}
        onCancel={() => setStateTarget(null)}
        onConfirm={(reason) => void saveState(reason)}
      >
        <div className="row gap">
          <label className="row gap">
            <input
              type="radio"
              checked={stateMode === 'test'}
              onChange={() => setStateMode('test')}
            />
            Test
          </label>
          <label className="row gap">
            <input
              type="radio"
              checked={stateMode === 'live'}
              onChange={() => setStateMode('live')}
            />
            Live (yalnızca onaylıysa)
          </label>
        </div>
      </ReasonModal>

      <ReasonModal
        open={liveTarget !== null}
        title={liveTarget?.live_approved ? 'Canlı yetkiyi kaldır' : 'Canlı yetki ver'}
        description="Canlı ödeme yalnızca Süper Admin onayıyla açılır. Anahtarın kendisi bu ekranda tutulmaz."
        confirmLabel={liveTarget?.live_approved ? 'Yetkiyi kaldır' : 'Canlı yetki ver'}
        danger={liveTarget?.live_approved === true}
        minReasonLength={10}
        busy={busy}
        error={actionError}
        onCancel={() => setLiveTarget(null)}
        onConfirm={(reason) => void saveLiveApproval(reason)}
      />

      <Modal
        open={routeForm !== null}
        title={routeForm?.id ? 'Yönlendirmeyi düzenle' : 'Yönlendirme ekle'}
        onClose={() => {
          if (!busy) setRouteForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setRouteForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void saveRoute()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {routeForm && (
          <>
            <Field label="Kanal" required hint="Örn. card, crypto">
              <input
                value={routeForm.method}
                onChange={(event) => setRouteForm({ ...routeForm, method: event.target.value })}
              />
            </Field>
            <Field label="Sağlayıcı" required>
              <select
                value={routeForm.provider_code}
                onChange={(event) =>
                  setRouteForm({ ...routeForm, provider_code: event.target.value })
                }
              >
                {providers.map((provider) => (
                  <option key={provider.code} value={provider.code}>
                    {provider.name} ({provider.mode})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Öncelik" required hint="Küçük değer önce denenir (1-999).">
              <input
                value={routeForm.priority}
                onChange={(event) => setRouteForm({ ...routeForm, priority: event.target.value })}
              />
            </Field>
            <label className="row gap">
              <input
                type="checkbox"
                checked={routeForm.active}
                onChange={(event) => setRouteForm({ ...routeForm, active: event.target.checked })}
              />
              Etkin
            </label>
            <Field label="Gerekçe" required>
              <textarea
                rows={2}
                value={routeForm.reason}
                onChange={(event) => setRouteForm({ ...routeForm, reason: event.target.value })}
              />
            </Field>
          </>
        )}
      </Modal>

      <ReasonModal
        open={routeDelete !== null}
        title="Yönlendirmeyi sil"
        description="Silinen yönlendirme yeni ödemelerde kullanılmaz; geçmiş işlemler korunur."
        confirmLabel="Sil"
        danger
        busy={busy}
        error={actionError}
        onCancel={() => setRouteDelete(null)}
        onConfirm={(reason) => void deleteRoute(reason)}
      />
    </>
  );
}
