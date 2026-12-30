import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  ReasonModal,
} from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { useAsync, useDebouncedValue } from '../../lib/hooks';
import { friendlyError, rpc } from '../../lib/rpc';
import {
  CONTENT_CATALOG,
  CONTENT_LANGUAGES,
  defaultTextFor,
  localeLabel,
  MODULE_LABELS,
  type CatalogEntry,
  type ContentModule,
  type OverrideRow,
} from './shared';

interface TextFormState {
  key: string;
  locale: string;
  text: string;
  active: boolean;
  reason: string;
  existing: boolean;
}

const PAGE_SIZE = 40;

export function TextsTab({
  module,
  canView,
  canManage,
}: {
  module: ContentModule;
  canView: boolean;
  canManage: boolean;
}) {
  const { data, loading, error, reload } = useAsync<{ items: OverrideRow[] }>(
    () => (canView ? rpc('admin_content_texts_list') : Promise.resolve({ items: [] })),
    [canView],
  );
  const [locale, setLocale] = useState('tr');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [onlyOverridden, setOnlyOverridden] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [form, setForm] = useState<TextFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ key: string; locale: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [debounced, locale, onlyOverridden, module]);

  const overrides = data?.items ?? [];

  const overrideMap = useMemo(() => {
    const map = new Map<string, OverrideRow>();
    for (const row of overrides) map.set(`${row.key}|${row.locale}`, row);
    return map;
  }, [overrides]);

  const moduleOverrides = useMemo(
    () =>
      overrides.filter((row) => {
        if (row.module !== module) return false;
        if (locale === 'all') return true;
        return row.locale === locale;
      }),
    [overrides, module, locale],
  );

  const entries = useMemo<CatalogEntry[]>(() => {
    const base = CONTENT_CATALOG.filter((entry) => entry.module === module);
    const known = new Set(base.map((entry) => entry.key));
    const extras: CatalogEntry[] = [];
    for (const row of overrides) {
      if (row.module !== module || known.has(row.key)) continue;
      known.add(row.key);
      extras.push({ key: row.key, module, defaults: {} });
    }
    return [...base, ...extras];
  }, [module, overrides]);

  const filtered = useMemo(() => {
    const query = debounced.trim().toLowerCase();
    return entries.filter((entry) => {
      const override = locale === 'all' ? undefined : overrideMap.get(`${entry.key}|${locale}`);
      if (onlyOverridden) {
        if (locale === 'all') {
          const any = overrides.some((row) => row.key === entry.key);
          if (!any) return false;
        } else if (!override) {
          return false;
        }
      }
      if (!query) return true;
      if (entry.key.toLowerCase().includes(query)) return true;
      if (defaultTextFor(entry, locale === 'all' ? 'tr' : locale).toLowerCase().includes(query)) {
        return true;
      }
      return overrides.some(
        (row) => row.key === entry.key && row.override_text.toLowerCase().includes(query),
      );
    });
  }, [entries, onlyOverridden, overrides, debounced, locale, overrideMap]);

  function startEdit(entry: CatalogEntry) {
    if (locale === 'all') return;
    const existing = overrideMap.get(`${entry.key}|${locale}`);
    setActionError(null);
    setForm({
      key: entry.key,
      locale,
      text: existing?.override_text ?? '',
      active: existing?.active ?? true,
      reason: '',
      existing: Boolean(existing),
    });
  }

  function startCreate(entry: CatalogEntry) {
    if (locale === 'all') return;
    setActionError(null);
    setForm({
      key: entry.key,
      locale,
      text: defaultTextFor(entry, locale),
      active: true,
      reason: '',
      existing: false,
    });
  }

  async function submitForm() {
    if (!form) return;
    if (form.text.trim().length === 0) {
      setActionError('Özel metin boş olamaz. Metni tamamen kaldırmak için silin.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_content_text_save', {
        p_key: form.key,
        p_locale: form.locale,
        p_override_text: form.text.trim(),
        p_active: form.active,
        p_reason: form.reason.trim(),
      });
      setNotice(
        `${form.key} (${form.locale.toUpperCase()}) canlı metni kaydedildi. Uygulama metni en geç bir sonraki öne gelişte alır.`,
      );
      setForm(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(reason: string) {
    if (!deleteTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_content_text_delete', {
        p_key: deleteTarget.key,
        p_locale: deleteTarget.locale,
        p_reason: reason,
      });
      setNotice('Özel metin kaldırıldı; uygulama yerleşik metne dönecek.');
      setDeleteTarget(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) {
    return (
      <InfoBanner title="Görüntüleme yetkisi yok" tone="warning">
        Canlı metinleri görmek için yerelleştirme görüntüleme (localization.view) yetkisi gerekir.
      </InfoBanner>
    );
  }

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !form && !deleteTarget && <div className="alert error">{actionError}</div>}

      <InfoBanner title="Canlı metinler" tone="info">
        Uygulamadaki {MODULE_LABELS[module]} metinlerini yeni sürüm yüklemeden değiştirin. Yazdığınız
        metin yalnızca seçtiğiniz dildeki kullanıcılara gösterilir; boş bırakılan diller yerleşik metni
        kullanmaya devam eder. Metin içindeki {'{isim}'} gibi süslü parantezli yer tutucuları koruyun.
      </InfoBanner>

      <Card>
        <div className="form-grid two">
          <Field label="Aranan metin" hint="Anahtar, varsayılan veya özel metin içinde arar.">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Örn. wallet.title veya çekim"
            />
          </Field>
          <Field label="Dil">
            <select value={locale} onChange={(event) => setLocale(event.target.value)}>
              <option value="all">Tüm diller (yalnızca listeleme)</option>
              {CONTENT_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {localeLabel(language.code)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="field checks">
          <label className="check-row">
            <input
              type="checkbox"
              checked={onlyOverridden}
              onChange={(event) => setOnlyOverridden(event.target.checked)}
            />
            <span>Yalnızca özel metin yazılmış olanlar</span>
          </label>
        </div>
        <div className="row wrap gap muted" style={{ fontSize: 12 }}>
          <span>{filtered.length} metin gösteriliyor</span>
          <span>·</span>
          <span>
            Bu modülde {locale === 'all' ? 'tüm dillerde' : `${locale.toUpperCase()} dilinde`}{' '}
            {moduleOverrides.length} özel metin var
          </span>
          <button className="btn subtle small" onClick={() => reload()}>
            Yenile
          </button>
        </div>
      </Card>

      {locale === 'all' && (
        <InfoBanner tone="info">
          Düzenleme yapmak için yukarıdan tek bir dil seçin. "Tüm diller" yalnızca hangi metinlerin
          değiştirildiğini görmek içindir.
        </InfoBanner>
      )}

      {!canManage && (
        <InfoBanner title="Salt görüntüleme" tone="warning">
          Canlı metin yazmak için yerelleştirme yönetimi (localization.manage) yetkisi gerekir.
        </InfoBanner>
      )}

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <Empty
          title="Eşleşen metin yok"
          hint="Arama kelimesini değiştirin veya dili 'Tüm diller' yapın."
        />
      ) : (
        <div className="stack">
          {filtered.slice(0, visible).map((entry) => {
            const direct = locale === 'all' ? undefined : overrideMap.get(`${entry.key}|${locale}`);
            const anyOverrides =
              locale === 'all'
                ? overrides.filter((row) => row.key === entry.key)
                : direct
                  ? [direct]
                  : [];
            const fallback = defaultTextFor(entry, locale === 'all' ? 'tr' : locale);
            return (
              <Card key={entry.key}>
                <div className="row between wrap gap" style={{ marginBottom: 6 }}>
                  <span className="muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>
                    {entry.key}
                  </span>
                  <div className="row wrap gap">
                    {anyOverrides.map((row) => (
                      <Badge key={row.locale} tone={row.active ? 'green' : 'gray'}>
                        {row.locale.toUpperCase()} {row.active ? 'canlı' : 'pasif'}
                      </Badge>
                    ))}
                  </div>
                </div>

                {locale !== 'all' &&
                  (direct ? (
                    <>
                      <div
                        style={{
                          background: 'var(--soft, rgba(0,0,0,0.04))',
                          borderRadius: 8,
                          padding: '8px 10px',
                          marginBottom: 6,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {direct.override_text}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        Yerleşik metin: {fallback || '— (bu dilde yok)'} · Güncellendi:{' '}
                        {formatDateTime(direct.updated_at)}
                      </div>
                    </>
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap' }}>
                      {fallback || '— Bu dilde yerleşik metin yok (uygulama İngilizce/Türkçe gösterir).'}
                    </div>
                  ))}

                {locale === 'all' &&
                  anyOverrides.map((row) => (
                    <div
                      key={row.locale}
                      style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}
                    >
                      <strong style={{ fontSize: 12 }}>{row.locale.toUpperCase()}:</strong>{' '}
                      {row.override_text}
                    </div>
                  ))}

                {canManage && locale !== 'all' && (
                  <div className="row wrap gap" style={{ marginTop: 10 }}>
                    {direct ? (
                      <>
                        <button className="btn small" onClick={() => startEdit(entry)}>
                          Düzenle
                        </button>
                        <button
                          className="btn small danger"
                          onClick={() => {
                            setActionError(null);
                            setDeleteTarget({ key: entry.key, locale });
                          }}
                        >
                          Sil (yerleşik metne dön)
                        </button>
                      </>
                    ) : (
                      <button className="btn small primary" onClick={() => startCreate(entry)}>
                        Özel metin yaz
                      </button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
          {filtered.length > visible && (
            <button
              className="btn subtle"
              onClick={() => setVisible((value) => value + PAGE_SIZE)}
            >
              Daha fazla göster ({filtered.length - visible} kaldı)
            </button>
          )}
        </div>
      )}

      <Modal
        open={form !== null}
        title="Canlı metin düzenle"
        subtitle={
          form
            ? `${MODULE_LABELS[module]} · ${form.locale.toUpperCase()} · ${form.key}`
            : undefined
        }
        wide
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" disabled={busy} onClick={() => setForm(null)}>
              Vazgeç
            </button>
            <button className="btn primary" disabled={busy} onClick={() => void submitForm()}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && (
          <>
            <Field label="Anahtar">
              <input type="text" value={form.key} readOnly disabled />
            </Field>
            <Field label={`Özel metin (${form.locale.toUpperCase()})`} required hint="En fazla 2000 karakter.">
              <textarea
                rows={4}
                maxLength={2000}
                value={form.text}
                onChange={(event) => setForm({ ...form, text: event.target.value })}
              />
            </Field>
            <div className="field checks">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(event) => setForm({ ...form, active: event.target.checked })}
                />
                <span>Yayında (aktif)</span>
              </label>
            </div>
            <Field label="Gerekçe" required hint="Denetim kaydına yazılır; en az 3 karakter.">
              <textarea
                rows={2}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
                placeholder="Neden değiştiriyorsunuz?"
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={deleteTarget !== null}
        title="Özel metni kaldır"
        description={
          deleteTarget
            ? `${deleteTarget.key} (${deleteTarget.locale.toUpperCase()}) için yazılan özel metin silinir; uygulama yerleşik metne döner.`
            : undefined
        }
        confirmLabel="Sil"
        danger
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) setDeleteTarget(null);
        }}
        onConfirm={(reason) => void confirmDelete(reason)}
      />
    </div>
  );
}
