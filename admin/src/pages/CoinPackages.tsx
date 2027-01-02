import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  ReasonModal,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatMoneyMinor, formatNumber } from '../lib/format';

interface CoinPackage {
  id: string;
  code: string;
  name: string;
  price_minor: number;
  android_price_minor?: number | null;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  active: boolean;
  sort_order: number;
  highlighted: boolean;
  store_product_id: string | null;
  android_visible: boolean;
  ios_visible: boolean;
  created_at: string;
  updated_at: string;
  paid_purchase_count: number;
}

interface FormState {
  id: string | null;
  code: string;
  name: string;
  price_minor: string;
  base_coins: string;
  bonus_coins: string;
  active: boolean;
  sort_order: string;
  highlighted: boolean;
  store_product_id: string;
  android_visible: boolean;
  ios_visible: boolean;
  reason: string;
}

const EMPTY: FormState = {
  id: null,
  code: '',
  name: '',
  price_minor: '',
  base_coins: '',
  bonus_coins: '0',
  active: true,
  sort_order: '100',
  highlighted: false,
  store_product_id: '',
  android_visible: true,
  ios_visible: true,
  reason: '',
};

export function CoinPackages() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('coin_packages.manage');
  const { data, loading, error, reload } = useAsync<{ rows: CoinPackage[] }>(
    () => rpc('admin_list_coin_packages'),
    [],
  );
  const [form, setForm] = useState<FormState | null>(null);
  const [toggleTarget, setToggleTarget] = useState<CoinPackage | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startCreate() {
    setActionError(null);
    setForm({ ...EMPTY });
  }

  function startEdit(pkg: CoinPackage) {
    setActionError(null);
    setForm({
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      price_minor: String(pkg.price_minor / 100),
      base_coins: String(pkg.base_coins),
      bonus_coins: String(pkg.bonus_coins),
      active: pkg.active,
      sort_order: String(pkg.sort_order),
      highlighted: pkg.highlighted,
      store_product_id: pkg.store_product_id ?? '',
      android_visible: pkg.android_visible !== false,
      ios_visible: pkg.ios_visible !== false,
      reason: '',
    });
  }

  async function save() {
    if (!form) return;
    const price = Math.round(Number(form.price_minor) * 100);
    const base = Number(form.base_coins);
    const bonus = Number(form.bonus_coins || 0);
    if (!form.code.trim() || !form.name.trim()) {
      setActionError('Kod ve ad zorunludur.');
      return;
    }
    if (!Number.isInteger(price) || price <= 0) {
      setActionError('Fiyat sıfırdan büyük olmalıdır.');
      return;
    }
    if (!Number.isInteger(base) || base <= 0) {
      setActionError('Coin miktarı sıfırdan büyük tam sayı olmalıdır.');
      return;
    }
    if (!Number.isInteger(bonus) || bonus < 0) {
      setActionError('Bonus coin negatif olamaz.');
      return;
    }
    // Mağaza kutusu işaretli ama SKU boşsa paket vitrinde alınamaz durur;
    // bunu engellemek için SKU zorunlu.
    if (form.active && (form.android_visible || form.ios_visible) && !form.store_product_id.trim()) {
      setActionError('Mağazada görünecek paket için mağaza ürün ID gerekir.');
      return;
    }
    if (!form.android_visible && !form.ios_visible && form.store_product_id.trim()) {
      setActionError('Paket hiçbir mağazada görünmeyecek; en az bir mağazayı işaretleyin veya ürün ID boş bırakın.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_coin_package', {
        p_id: form.id,
        p_code: form.code.trim(),
        p_name: form.name.trim(),
        p_price_minor: price,
        p_base_coins: base,
        p_bonus_coins: bonus,
        p_active: form.active,
        p_sort_order: Number(form.sort_order || 0),
        p_highlighted: form.highlighted,
        p_store_product_id: form.store_product_id.trim() || null,
        p_android_visible: form.android_visible,
        p_ios_visible: form.ios_visible,
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Paket kaydedildi; değişiklik denetim kaydına yazıldı.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(reason: string) {
    if (!toggleTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_coin_package', {
        p_id: toggleTarget.id,
        p_code: toggleTarget.code,
        p_name: toggleTarget.name,
        p_price_minor: toggleTarget.price_minor,
        p_base_coins: toggleTarget.base_coins,
        p_bonus_coins: toggleTarget.bonus_coins,
        p_active: !toggleTarget.active,
        p_sort_order: toggleTarget.sort_order,
        p_highlighted: toggleTarget.highlighted,
        p_store_product_id: toggleTarget.store_product_id,
        p_android_visible: toggleTarget.android_visible !== false,
        p_ios_visible: toggleTarget.ios_visible !== false,
        p_reason: reason,
      });
      setToggleTarget(null);
      setNotice(toggleTarget.active ? 'Paket pasife alındı.' : 'Paket aktifleştirildi.');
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
        title="Coin Paketleri"
        subtitle="Aktif/pasif durum, fiyat, coin ve bonus yönetimi. Geçmiş satın alımlar etkilenmez."
        actions={
          canManage && (
            <button className="btn primary" onClick={startCreate}>
              Yeni paket
            </button>
          )
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="Geçmişe dönük değişiklik yok" tone="info">
        Paket fiyatı veya coin miktarı değişse bile geçmiş ödemeler satın alma anındaki değerlerle
        saklanır. Kritik değişiklikler gerekçesiyle denetim kaydına yazılır. Android'de tahsil
        edilen fiyat Google Play Console'daki tek seferlik ürün fiyatıdır; buradaki Android fiyatı
        ödeme kaydıyla uyumlu tutulmalıdır.
      </InfoBanner>

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <div className="package-grid">
          {data.rows.map((pkg) => (
            <Card key={pkg.id} className={pkg.active ? 'package-card' : 'package-card inactive'}>
              <div className="package-head">
                <div>
                  <div className="row gap">
                    <h3>{pkg.name}</h3>
                    {pkg.highlighted && <Badge tone="violet">öne çıkan</Badge>}
                    <Badge tone={pkg.active ? 'green' : 'gray'}>
                      {pkg.active ? 'Aktif' : 'Pasif'}
                    </Badge>
                  </div>
                  <code>{pkg.code}</code>
                </div>
                <div className="package-price">{formatMoneyMinor(pkg.price_minor, pkg.currency)}</div>
              </div>
              <div className="package-coins">
                <strong>{formatNumber(pkg.total_coins)} coin</strong>
                <span className="muted">
                  {formatNumber(pkg.base_coins)} + {formatNumber(pkg.bonus_coins)} bonus
                </span>
              </div>
              <dl className="kv compact">
                <div>
                  <dt>Android fiyatı</dt>
                  <dd>
                    {pkg.android_price_minor != null
                      ? formatMoneyMinor(pkg.android_price_minor, pkg.currency)
                      : <span className="muted">taban fiyat kullanılıyor</span>}
                  </dd>
                </div>
                <div>
                  <dt>Sıra</dt>
                  <dd>{pkg.sort_order}</dd>
                </div>
                <div>
                  <dt>Ödenen satın alma</dt>
                  <dd>{formatNumber(pkg.paid_purchase_count)}</dd>
                </div>
                <div>
                  <dt>Mağaza ürün ID</dt>
                  <dd>{pkg.store_product_id ?? <span className="muted">atanmadı</span>}</dd>
                </div>
                <div>
                  <dt>Mağazalar</dt>
                  <dd className="row gap">
                    <Badge tone={pkg.android_visible ? 'green' : 'gray'}>Play</Badge>
                    <Badge tone={pkg.ios_visible ? 'green' : 'gray'}>App Store</Badge>
                  </dd>
                </div>
                <div>
                  <dt>Güncellendi</dt>
                  <dd>{formatDateTime(pkg.updated_at)}</dd>
                </div>
              </dl>
              {canManage && (
                <div className="row gap">
                  <button className="btn small" onClick={() => startEdit(pkg)}>
                    Düzenle
                  </button>
                  <button
                    className={`btn small ${pkg.active ? 'danger' : ''}`}
                    onClick={() => {
                      setActionError(null);
                      setToggleTarget(pkg);
                    }}
                  >
                    {pkg.active ? 'Pasife al' : 'Aktifleştir'}
                  </button>
                </div>
              )}
            </Card>
          ))}
          {data.rows.length === 0 && <Empty title="Paket tanımlı değil" hint="Yeni paket ekleyin." />}
        </div>
      )}

      <Modal
        open={Boolean(form)}
        wide
        title={form?.id ? 'Paketi düzenle' : 'Yeni coin paketi'}
        subtitle="Fiyat ve coin değişiklikleri gerekçe ister. Pasif paketler yeni satın alıma kapalıdır."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required hint="3-24 karakter; küçük harf, rakam, alt çizgi.">
                <input
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="starter_pack"
                />
              </Field>
              <Field label="Ad" required>
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Başlangıç Paketi"
                />
              </Field>
              <Field
                label="Fiyat (USD)"
                required
                hint="Web ve iOS taban fiyatı. Örn. 4.99. Android fiyatı Play Console ürün fiyatıyla eşleşmelidir; bu form Android fiyatını değiştirmez."
              >
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price_minor}
                  onChange={(event) => setForm({ ...form, price_minor: event.target.value })}
                />
              </Field>
              <Field label="Temel coin" required>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.base_coins}
                  onChange={(event) => setForm({ ...form, base_coins: event.target.value })}
                />
              </Field>
              <Field label="Bonus coin">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.bonus_coins}
                  onChange={(event) => setForm({ ...form, bonus_coins: event.target.value })}
                />
              </Field>
              <Field label="Sıra">
                <input
                  type="number"
                  step="1"
                  value={form.sort_order}
                  onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
                />
              </Field>
              <Field label="Mağaza ürün ID" hint="Sağlayıcı seçilene kadar boş bırakılabilir.">
                <input
                  value={form.store_product_id}
                  onChange={(event) => setForm({ ...form, store_product_id: event.target.value })}
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                  />
                  <span>Aktif (satın alınabilir)</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.highlighted}
                    onChange={(event) => setForm({ ...form, highlighted: event.target.checked })}
                  />
                  <span>Öne çıkan paket</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.android_visible}
                    onChange={(event) => setForm({ ...form, android_visible: event.target.checked })}
                  />
                  <span>Google Play vitrininde göster</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.ios_visible}
                    onChange={(event) => setForm({ ...form, ios_visible: event.target.checked })}
                  />
                  <span>App Store vitrininde göster</span>
                </label>
                <small>
                  Yeni paket için derleme gerekmez: mağazada (Play Console / App Store Connect)
                  tüketilebilir ürünü oluşturup Etkin yapın, yukarıdaki Mağaza ürün ID alanına yazın
                  ve paketin satıldığı mağazaları işaretleyin. Uygulama 1.2.2 ve üstü sürümlerde
                  katalogu ve ürün kimliklerini sunucudan okur; işaretlemediğiniz mağazada paket
                  listelenmez.
                </small>
              </div>
            </div>
            <Field label="Gerekçe" required hint="Fiyat/coin değişikliği için zorunlu; denetim kaydına yazılır.">
              <textarea
                rows={3}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Değişikliğin nedenini yazın…"
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.active ? 'Paketi pasife al' : 'Paketi aktifleştir'}
        description={
          toggleTarget
            ? `${toggleTarget.name} (${toggleTarget.code}) — geçmiş satın alımlar korunur.`
            : undefined
        }
        danger={Boolean(toggleTarget?.active)}
        confirmLabel={toggleTarget?.active ? 'Pasife al' : 'Aktifleştir'}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleTarget(null)}
        onConfirm={toggleActive}
      />
    </>
  );
}
