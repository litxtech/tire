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
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber } from '../lib/format';

interface CountryRow {
  code: string;
  alpha3: string;
  name_en: string;
  name_tr: string;
  dial_code: string;
  currency_code: string;
  suggested_language: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
  user_count: number;
}

interface LanguageRow {
  code: string;
  english_name: string;
  native_name: string;
  rtl: boolean;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  is_default: boolean;
  user_count: number;
}

interface CountryForm {
  editing: boolean;
  code: string;
  alpha3: string;
  name_en: string;
  name_tr: string;
  dial_code: string;
  currency_code: string;
  suggested_language: string;
  active: boolean;
  reason: string;
}

interface LanguageForm {
  code: string;
  english_name: string;
  native_name: string;
  rtl: boolean;
  active: boolean;
  sort_order: string;
  reason: string;
}

export function Localization() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('localization.manage');
  const [tab, setTab] = useTabParam<'countries' | 'languages'>(
    ['countries', 'languages'],
    'countries',
  );

  return (
    <>
      <PageHeader
        title="Ülke ve Dil Yönetimi"
        subtitle="FAZ 7 yerelleştirme verisi. Varsayılan dil İngilizcedir; mevcut kullanıcı tercihleri korunur."
      />

      <InfoBanner tone="info">
        Ülke ve dil listeleri mobil uygulamanın yerelleştirme altyapısıyla uyumludur. Süper Admin ve
        yetkili yöneticiler değişiklik yapabilir; her değişiklik gerekçesiyle denetim kaydına yazılır.
      </InfoBanner>

      <Tabs
        tabs={[
          { id: 'countries', label: 'Ülkeler (249)' },
          { id: 'languages', label: 'Diller (17)' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'countries' ? <CountriesTab canManage={canManage} /> : <LanguagesTab canManage={canManage} />}
    </>
  );
}

function CountriesTab({ canManage }: { canManage: boolean }) {
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<{ total: number; rows: CountryRow[] }>(
    () =>
      rpc('admin_list_countries', {
        p_search: debounced || null,
        p_active: active === '' ? null : active === 'true',
      }),
    [debounced, active],
  );
  const [form, setForm] = useState<CountryForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<CountryRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startEdit(row?: CountryRow) {
    setActionError(null);
    setForm(
      row
        ? {
            editing: true,
            code: row.code,
            alpha3: row.alpha3,
            name_en: row.name_en,
            name_tr: row.name_tr,
            dial_code: row.dial_code,
            currency_code: row.currency_code,
            suggested_language: row.suggested_language ?? '',
            active: row.active,
            reason: '',
          }
        : {
            editing: false,
            code: '',
            alpha3: '',
            name_en: '',
            name_tr: '',
            dial_code: '+',
            currency_code: 'USD',
            suggested_language: 'en',
            active: true,
            reason: '',
          },
    );
  }

  async function save() {
    if (!form) return;
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_country', {
        p_code: form.code.trim().toUpperCase(),
        p_alpha3: form.alpha3.trim().toUpperCase(),
        p_name_en: form.name_en.trim(),
        p_name_tr: form.name_tr.trim(),
        p_dial_code: form.dial_code.trim(),
        p_currency_code: form.currency_code.trim().toUpperCase(),
        p_suggested_language: form.suggested_language || null,
        p_active: form.active,
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Ülke kaydedildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(reason: string) {
    if (!toggleTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_country_active', {
        p_code: toggleTarget.code,
        p_active: !toggleTarget.active,
        p_reason: reason,
      });
      setToggleTarget(null);
      setNotice(toggleTarget.active ? 'Ülke pasife alındı.' : 'Ülke aktifleştirildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Ülke adı, kod veya telefon kodu…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select className="input" value={active} onChange={(event) => setActive(event.target.value)}>
            <option value="">Tüm durumlar</option>
            <option value="true">Aktif</option>
            <option value="false">Pasif</option>
          </select>
          {canManage && (
            <button className="btn primary" onClick={() => startEdit()}>
              Yeni ülke
            </button>
          )}
          {data && <span className="muted small">{formatNumber(data.total)} kayıt</span>}
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kod</th>
                  <th>Ülke (EN)</th>
                  <th>Ülke (TR)</th>
                  <th>Telefon</th>
                  <th>Para birimi</th>
                  <th>Önerilen dil</th>
                  <th>Kullanıcı</th>
                  <th>Durum</th>
                  <th>Güncelleme</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.code}>
                    <td>
                      <strong>{row.code}</strong>
                      <small className="block muted">{row.alpha3}</small>
                    </td>
                    <td>{row.name_en}</td>
                    <td>{row.name_tr}</td>
                    <td className="mono">{row.dial_code}</td>
                    <td>{row.currency_code}</td>
                    <td>{row.suggested_language ?? '—'}</td>
                    <td>{formatNumber(row.user_count)}</td>
                    <td>
                      <Badge tone={row.active ? 'green' : 'gray'}>{row.active ? 'Aktif' : 'Pasif'}</Badge>
                    </td>
                    <td>{formatDateTime(row.updated_at)}</td>
                    {canManage && (
                      <td className="right">
                        <div className="row gap end">
                          <button className="btn tiny" onClick={() => startEdit(row)}>
                            Düzenle
                          </button>
                          <button
                            className={`btn tiny ${row.active ? 'danger' : ''}`}
                            onClick={() => {
                              setActionError(null);
                              setToggleTarget(row);
                            }}
                          >
                            {row.active ? 'Pasife al' : 'Aktifleştir'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 && <Empty title="Ülke bulunamadı" />}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(form)}
        wide
        title={form?.code ? `Ülkeyi düzenle · ${form.code}` : 'Yeni ülke'}
        subtitle="Ülke kodu ve ISO alfa-3 değerleri tekil olmalıdır."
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
              <Field label="Ülke kodu" required hint="2 haneli, örn. TR">
                <input
                  maxLength={2}
                  value={form.code}
                  disabled={form.editing}
                  onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
                />
              </Field>
              <Field label="ISO alfa-3" required hint="3 haneli, örn. TUR">
                <input
                  maxLength={3}
                  value={form.alpha3}
                  onChange={(event) => setForm({ ...form, alpha3: event.target.value.toUpperCase() })}
                />
              </Field>
              <Field label="İngilizce ad" required>
                <input value={form.name_en} onChange={(event) => setForm({ ...form, name_en: event.target.value })} />
              </Field>
              <Field label="Türkçe ad" required>
                <input value={form.name_tr} onChange={(event) => setForm({ ...form, name_tr: event.target.value })} />
              </Field>
              <Field label="Telefon kodu" required hint="+ ile başlar, örn. +90">
                <input value={form.dial_code} onChange={(event) => setForm({ ...form, dial_code: event.target.value })} />
              </Field>
              <Field label="Para birimi" required hint="ISO 4217, örn. TRY">
                <input
                  maxLength={3}
                  value={form.currency_code}
                  onChange={(event) => setForm({ ...form, currency_code: event.target.value.toUpperCase() })}
                />
              </Field>
              <Field label="Önerilen dil" hint="FAZ 7 dil kodlarından biri.">
                <input
                  value={form.suggested_language}
                  onChange={(event) => setForm({ ...form, suggested_language: event.target.value })}
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                  />
                  <span>Aktif</span>
                </label>
              </div>
            </div>
            <Field label="Gerekçe" required>
              <textarea
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.active ? 'Ülkeyi pasife al' : 'Ülkeyi aktifleştir'}
        description={toggleTarget ? `${toggleTarget.name_tr} (${toggleTarget.code})` : undefined}
        confirmLabel={toggleTarget?.active ? 'Pasife al' : 'Aktifleştir'}
        danger={Boolean(toggleTarget?.active)}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleTarget(null)}
        onConfirm={toggle}
      />
    </>
  );
}

function LanguagesTab({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<{ total: number; rows: LanguageRow[] }>(
    () => rpc('admin_list_supported_languages'),
    [],
  );
  const [form, setForm] = useState<LanguageForm | null>(null);
  const [defaultTarget, setDefaultTarget] = useState<LanguageRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startEdit(row: LanguageRow) {
    setActionError(null);
    setForm({
      code: row.code,
      english_name: row.english_name,
      native_name: row.native_name,
      rtl: row.rtl,
      active: row.active,
      sort_order: String(row.sort_order),
      reason: '',
    });
  }

  async function save() {
    if (!form) return;
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_update_language', {
        p_code: form.code,
        p_active: form.active,
        p_rtl: form.rtl,
        p_english_name: form.english_name.trim(),
        p_native_name: form.native_name.trim(),
        p_sort_order: Number(form.sort_order),
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice('Dil ayarları güncellendi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function setDefault(reason: string) {
    if (!defaultTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_default_language', {
        p_code: defaultTarget.code,
        p_reason: reason,
      });
      setDefaultTarget(null);
      setNotice(`${defaultTarget.native_name} varsayılan dil yapıldı.`);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <div className="alert success">{notice}</div>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <Card padded={false}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kod</th>
                  <th>Dil</th>
                  <th>Yerel ad</th>
                  <th>Yön</th>
                  <th>Sıra</th>
                  <th>Kullanıcı</th>
                  <th>Durum</th>
                  <th>Güncelleme</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.code}>
                    <td>
                      <strong>{row.code}</strong>
                    </td>
                    <td>
                      {row.english_name}
                      {row.is_default && <Badge tone="violet">varsayılan</Badge>}
                    </td>
                    <td>{row.native_name}</td>
                    <td>{row.rtl ? 'RTL' : 'LTR'}</td>
                    <td>{row.sort_order}</td>
                    <td>{formatNumber(row.user_count)}</td>
                    <td>
                      <Badge tone={row.active ? 'green' : 'gray'}>{row.active ? 'Aktif' : 'Pasif'}</Badge>
                    </td>
                    <td>{formatDateTime(row.updated_at)}</td>
                    {canManage && (
                      <td className="right">
                        <div className="row gap end">
                          <button className="btn tiny" onClick={() => startEdit(row)}>
                            Düzenle
                          </button>
                          {!row.is_default && row.active && (
                            <button
                              className="btn tiny subtle"
                              onClick={() => {
                                setActionError(null);
                                setDefaultTarget(row);
                              }}
                            >
                              Varsayılan yap
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(form)}
        title={form ? `Dil ayarları · ${form.code}` : 'Dil ayarları'}
        subtitle="İngilizce kapatılamaz; varsayılan dil pasife alınamaz."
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
              <Field label="İngilizce ad" required>
                <input
                  value={form.english_name}
                  onChange={(event) => setForm({ ...form, english_name: event.target.value })}
                />
              </Field>
              <Field label="Yerel ad" required>
                <input
                  value={form.native_name}
                  onChange={(event) => setForm({ ...form, native_name: event.target.value })}
                />
              </Field>
              <Field label="Sıra" required hint="1-1000">
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={form.sort_order}
                  onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
                />
              </Field>
              <div className="field checks">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.rtl}
                    onChange={(event) => setForm({ ...form, rtl: event.target.checked })}
                  />
                  <span>Sağdan sola (RTL)</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                  />
                  <span>Aktif</span>
                </label>
              </div>
            </div>
            <Field label="Gerekçe" required>
              <textarea
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(defaultTarget)}
        title="Varsayılan dili değiştir"
        description={
          defaultTarget
            ? `${defaultTarget.native_name} (${defaultTarget.code}) yeni hesaplar için varsayılan olacak. Mevcut kullanıcı tercihleri değişmez.`
            : undefined
        }
        confirmLabel="Varsayılan yap"
        busy={busy}
        error={actionError}
        onCancel={() => setDefaultTarget(null)}
        onConfirm={setDefault}
      />
    </>
  );
}
