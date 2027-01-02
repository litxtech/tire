/**
 * Bilgi talebi alan/bölüm kataloğunu canlı yönetme.
 *
 * Kaynak: supabase/migrations/20270228780000_info_requests_live_catalog.sql
 * Sunucuda iki katman var: sürümle gelen değişmez built-in katalog ve
 * info_request_field_defs / info_request_field_groups tabloları. Bu ekran
 * canlı katmanı yönetir; kullanıcı tarafı form ve yeni talepler birleşik
 * kataloğu görür. Böylece sürüm yayınlamadan yeni alan ve yeni sekme
 * (bölüm) açılabilir.
 *
 * Yetki: users.info_requests.fields (salt okuma için view yeterlidir, sunucu
 * yazma yollarında fields ister).
 *
 * Pencere tek Modal içinde kalır: alan formu, bölüm formu ve silme onayı
 * iç görünüm olarak açılır. Üst üste modal, Escape ile ikisinin birden
 * kapanmasına yol açtığı için bilinçli olarak kullanılmadı.
 */
import { useMemo, useState } from 'react';
import {
  Badge,
  Chip,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  Note,
  Segmented,
} from './ui';
import { Icon } from './icons';
import { useAsync } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import { formatDateTime } from '../lib/format';
import {
  FIELD_TYPE_LABELS,
  GROUP_LABELS,
  KIND_LABELS,
  deleteInfoField,
  fetchFieldCatalog,
  fieldTypeName,
  groupLabel,
  setInfoFieldEnabled,
  upsertInfoField,
  upsertInfoGroup,
  type InfoFieldRow,
  type InfoKind,
} from '../lib/infoRequests';

type View = 'list' | 'field' | 'group' | 'confirm';

const GROUP_KEYS = ['identity', 'contact', 'account', 'tax', 'documents', 'custom', 'crypto', 'whatsapp'];
const FIELD_TYPES = Object.keys(FIELD_TYPE_LABELS);

/** Alan tipinin kullanıcı tarafında ne anlama geldiği. */
const TYPE_HELP: Record<string, string> = {
  text: 'Tek satır metin. Kalıp (regex) ve uzunluk zorunlu tutulabilir.',
  multiline: 'Birden fazla satır; adres ve açıklama için rahat editör.',
  date: 'YYYY-AA-GG takvim seçici.',
  country: 'Ülke çekmecesi; iki harfli ISO kodu saklanır.',
  bank: 'Önce ülke seçilir, o ülkenin bankaları çekmeceye gelir. Listede yoksa “Diğer” ile serbest yazılır.',
  select: 'Aşağıdaki seçenek listesinden tek seçim. En az bir seçenek zorunlu.',
  image: 'Kamera/galeri ile görsel yükleme. Azami görsel sayısı “azami uzunluk”tan okunur (1–6).',
};

interface Draft {
  key: string;
  labelTr: string;
  labelEn: string;
  groupKey: string;
  fieldType: string;
  required: boolean;
  maxLength: string;
  pattern: string;
  uppercase: boolean;
  options: string;
  hintTr: string;
  hintEn: string;
  sortOrder: string;
  enabled: boolean;
  builtin: boolean;
}

function emptyDraft(kind: InfoKind): Draft {
  return {
    key: '',
    labelTr: '',
    labelEn: '',
    groupKey:
      kind === 'bank'
        ? 'account'
        : kind === 'crypto'
          ? 'crypto'
          : kind === 'whatsapp'
            ? 'whatsapp'
            : 'identity',
    fieldType: 'text',
    required: false,
    maxLength: '',
    pattern: '',
    uppercase: false,
    options: '',
    hintTr: '',
    hintEn: '',
    sortOrder: '',
    enabled: true,
    builtin: false,
  };
}

function draftFromRow(row: InfoFieldRow): Draft {
  return {
    key: row.key,
    labelTr: row.label_tr ?? '',
    labelEn: row.label_en ?? '',
    groupKey: row.group ?? 'custom',
    fieldType: row.field_type ?? 'text',
    required: Boolean(row.required),
    maxLength: row.max_length ? String(row.max_length) : '',
    pattern: row.pattern ?? '',
    uppercase: Boolean(row.uppercase),
    options: Array.isArray(row.options) ? row.options.join('\n') : '',
    hintTr: row.hint_tr ?? '',
    hintEn: row.hint_en ?? '',
    sortOrder: '',
    enabled: row.enabled !== false,
    builtin: row.origin === 'builtin',
  };
}

export function InfoFieldCatalogModal({ onClose }: { onClose: () => void }) {
  const query = useAsync(() => fetchFieldCatalog(), []);
  const [kind, setKind] = useState<InfoKind>('identity');
  const [view, setView] = useState<View>('list');
  const [draft, setDraft] = useState<Draft>(emptyDraft('identity'));
  const [groupDraft, setGroupDraft] = useState({ key: '', labelTr: '', labelEn: '', sortOrder: '' });
  const [target, setTarget] = useState<InfoFieldRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rows = useMemo(
    () => (query.data?.rows ?? []).filter((row) => row.kind === kind),
    [query.data, kind],
  );
  const groups = query.data?.groups ?? {};
  const grouped = useMemo(() => {
    const map = new Map<string, InfoFieldRow[]>();
    for (const row of rows) {
      const list = map.get(row.group) ?? [];
      list.push(row);
      map.set(row.group, list);
    }
    return Array.from(map.entries());
  }, [rows]);

  function run(fn: () => Promise<unknown>, done: () => void) {
    setBusy(true);
    setError(null);
    void fn()
      .then(done)
      .catch((err) => setError(friendlyError(err)))
      .finally(() => setBusy(false));
  }

  function openNew() {
    setDraft(emptyDraft(kind));
    setNotice(null);
    setView('field');
  }

  function openEdit(row: InfoFieldRow) {
    setDraft(draftFromRow(row));
    setNotice(
      row.origin === 'builtin'
        ? 'Bu alan yerleşik katalogdan geliyor; kaydettiğinde değeri senin kataloğuna kopyalanır (built-in değişmez).'
        : null,
    );
    setView('field');
  }

  function saveField() {
    const labelTr = draft.labelTr.trim();
    const labelEn = draft.labelEn.trim();
    if (!labelTr || !labelEn) {
      setError('Türkçe ve İngilizce etiket zorunlu.');
      return;
    }
    if (draft.fieldType === 'select' && !draft.options.trim()) {
      setError('Seçim alanı için en az bir seçenek yaz.');
      return;
    }
    run(
      () =>
        upsertInfoField({
          kind,
          key: draft.key.trim().toLowerCase(),
          labelTr,
          labelEn,
          groupKey: draft.groupKey,
          fieldType: draft.fieldType,
          required: draft.required,
          maxLength: draft.maxLength ? Number(draft.maxLength) : null,
          pattern: draft.pattern || null,
          uppercase: draft.uppercase,
          options: draft.options
            .split('\n')
            .map((option) => option.trim())
            .filter(Boolean),
          hintTr: draft.hintTr || null,
          hintEn: draft.hintEn || null,
          sortOrder: draft.sortOrder ? Number(draft.sortOrder) : null,
          enabled: draft.enabled,
        }),
      () => {
        setView('list');
        setNotice(null);
        setError(null);
        query.reload();
      },
    );
  }

  function toggleEnabled(row: InfoFieldRow) {
    run(
      () => setInfoFieldEnabled(kind, row.key, row.enabled === false),
      () => query.reload(),
    );
  }

  function removeField() {
    if (!target) return;
    run(
      () => deleteInfoField(kind, target.key),
      () => {
        setTarget(null);
        setView('list');
        query.reload();
      },
    );
  }

  function saveGroup() {
    const key = groupDraft.key.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,47}$/.test(key)) {
      setError('Bölüm anahtarı küçük harf, rakam ve alt çizgiyle en az 2 karakter olmalı.');
      return;
    }
    if (!groupDraft.labelTr.trim() || !groupDraft.labelEn.trim()) {
      setError('Bölümün Türkçe ve İngilizce adı zorunlu.');
      return;
    }
    run(
      () =>
        upsertInfoGroup({
          groupKey: key,
          labelTr: groupDraft.labelTr.trim(),
          labelEn: groupDraft.labelEn.trim(),
          sortOrder: groupDraft.sortOrder ? Number(groupDraft.sortOrder) : null,
        }),
      () => {
        setView('list');
        setError(null);
        query.reload();
      },
    );
  }

  const footer =
    view === 'field' ? (
      <div className="row gap end">
        <button className="btn subtle" onClick={() => setView('list')} disabled={busy}>
          Vazgeç
        </button>
        <button className="btn primary" onClick={saveField} disabled={busy}>
          {busy ? 'Kaydediliyor…' : 'Alanı kaydet'}
        </button>
      </div>
    ) : view === 'group' ? (
      <div className="row gap end">
        <button className="btn subtle" onClick={() => setView('list')} disabled={busy}>
          Vazgeç
        </button>
        <button className="btn primary" onClick={saveGroup} disabled={busy}>
          {busy ? 'Kaydediliyor…' : 'Bölümü kaydet'}
        </button>
      </div>
    ) : view === 'confirm' ? (
      <div className="row gap end">
        <button className="btn subtle" onClick={() => setView('list')} disabled={busy}>
          Vazgeç
        </button>
        <button className="btn danger" onClick={removeField} disabled={busy}>
          {busy ? 'Siliniyor…' : 'Kalıcı sil'}
        </button>
      </div>
    ) : (
      <div className="row gap end">
        <button className="btn subtle" onClick={onClose}>
          Kapat
        </button>
      </div>
    );

  return (
    <Modal
      open
      wide
      title={
        view === 'field'
          ? draft.key
            ? `Alanı düzenle · ${draft.key}`
            : 'Yeni alan'
          : view === 'group'
            ? 'Bölüm (sekme) ekle veya düzenle'
            : view === 'confirm'
              ? 'Alanı sil'
              : 'Bilgi Talebi Alan Kataloğu'
      }
      subtitle={
        view === 'list'
          ? 'Yeni alan ve bölüm burada açılır; sürüm yayınlamadan kullanıcı formuna düşer.'
          : undefined
      }
      onClose={() => {
        if (busy) return;
        if (view === 'list') onClose();
        else setView('list');
      }}
      footer={footer}
    >
      {view === 'list' && (
        <>
          <div className="row gap wrap" style={{ marginBottom: 12 }}>
            <Segmented<InfoKind>
              ariaLabel="Talep türü"
              value={kind}
              onChange={setKind}
              options={(Object.keys(KIND_LABELS) as InfoKind[]).map((option) => ({
                id: option,
                label: KIND_LABELS[option],
              }))}
            />
            <Chip onClick={openNew}>
              <Icon name="plus" size={13} /> Yeni alan
            </Chip>
            <Chip
              onClick={() => {
                setGroupDraft({ key: '', labelTr: '', labelEn: '', sortOrder: '' });
                setError(null);
                setView('group');
              }}
            >
              <Icon name="list" size={13} /> Bölüm ekle
            </Chip>
            <button className="link-button" onClick={query.reload} disabled={query.loading}>
              Yenile
            </button>
          </div>

          {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
          {query.loading && !query.data && <Loading label="Katalog yükleniyor…" />}
          {notice && <Note tone="info">{notice}</Note>}

          {query.data && !rows.length && (
            <Empty title="Bu türde alan yok" hint="“Yeni alan” ile ilk tanımlayı açabilirsin." />
          )}

          {grouped.map(([group, list]) => (
            <section key={group} style={{ marginBottom: 16 }}>
              <h4 style={{ margin: '0 0 6px' }}>
                {groupLabel(group, groups)}
                <small className="muted"> {group}</small>{' '}
                <button
                  className="link-button"
                  onClick={() => {
                    setGroupDraft({
                      key: group,
                      labelTr: groups[group]?.tr ?? GROUP_LABELS[group] ?? '',
                      labelEn: groups[group]?.en ?? '',
                      sortOrder: groups[group]?.sort ? String(groups[group]?.sort) : '',
                    });
                    setError(null);
                    setView('group');
                  }}
                >
                  <Icon name="edit" size={13} /> Adı düzenle
                </button>
              </h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Alan</th>
                      <th>Tip</th>
                      <th>Kaynak</th>
                      <th className="right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((row) => (
                      <tr key={`${row.kind}-${row.key}`}>
                        <td>
                          {row.label_tr || row.key}
                          {row.required && <em className="req"> *</em>}
                          <small className="mono"> {row.key}</small>
                          {row.hint_tr && <small className="muted"> · {row.hint_tr}</small>}
                        </td>
                        <td>
                          <Badge tone="slate">{fieldTypeName(row.field_type)}</Badge>
                          {row.field_type === 'image' && row.max_length ? (
                            <small className="muted"> en fazla {row.max_length}</small>
                          ) : null}
                        </td>
                        <td>
                          {row.origin === 'builtin' ? (
                            <Badge tone="gray">yerleşik</Badge>
                          ) : (
                            <Badge tone="violet">canlı</Badge>
                          )}
                          {row.overrides_builtin && <Badge tone="amber">built-in aşımı</Badge>}
                          {!row.enabled && <Badge tone="red">kapalı</Badge>}
                          {row.updated_at && (
                            <small className="muted"> {formatDateTime(row.updated_at)}</small>
                          )}
                        </td>
                        <td className="right">
                          <div className="row gap tiny-row">
                            <button className="link-button" onClick={() => toggleEnabled(row)}>
                              <Icon name={row.enabled ? 'eyeOff' : 'eye'} size={14} />
                              {row.enabled ? 'Kapat' : 'Aç'}
                            </button>
                            <button className="link-button" onClick={() => openEdit(row)}>
                              <Icon name="edit" size={14} /> Düzenle
                            </button>
                            {row.origin === 'live' && (
                              <button
                                className="link-button"
                                onClick={() => {
                                  setTarget(row);
                                  setError(null);
                                  setView('confirm');
                                }}
                              >
                                <Icon name="trash" size={14} /> Sil
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          <Note tone="warning" title="Dikkat">
            Alanı kapatmak eski taleplerdeki beyanları bozmaz; talep açılırken dondurulan
            katalog kopyası korunur. Silme yalnızca canlı katalogdaki, hiçbir aktif talepte
            kullanılmayan alan için mümkündür. Anahtarı değiştirme — anahtar, kullanıcının
            gönderdiği değerin eşleştiği tek şeydir.
          </Note>
        </>
      )}

      {view === 'field' && (
        <>
          <div className="form-grid two">
            <Field label="Anahtar" hint="Küçük harf, rakam, alt çizgi; kaydedince değiştirme.">
              <input
                className="input"
                value={draft.key}
                placeholder="örn. whatsapp_number"
                onChange={(event) => setDraft({ ...draft, key: event.target.value })}
              />
            </Field>
            <Field label="Alan tipi" hint={TYPE_HELP[draft.fieldType]}>
              <select
                className="input"
                value={draft.fieldType}
                onChange={(event) => setDraft({ ...draft, fieldType: event.target.value })}
              >
                {FIELD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {FIELD_TYPE_LABELS[type]} ({type})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Türkçe etiket">
              <input
                className="input"
                value={draft.labelTr}
                maxLength={90}
                onChange={(event) => setDraft({ ...draft, labelTr: event.target.value })}
              />
            </Field>
            <Field label="İngilizce etiket">
              <input
                className="input"
                value={draft.labelEn}
                maxLength={90}
                onChange={(event) => setDraft({ ...draft, labelEn: event.target.value })}
              />
            </Field>
            <Field label="Bölüm (sekme)" hint="Yeni sekme açmak için önce “Bölüm ekle”yi kullan.">
              <select
                className="input"
                value={draft.groupKey}
                onChange={(event) => setDraft({ ...draft, groupKey: event.target.value })}
              >
                {Array.from(
                  new Set([...GROUP_KEYS, ...Object.keys(groups), draft.groupKey]),
                ).map((group) => (
                  <option key={group} value={group}>
                    {groupLabel(group, groups)} ({group})
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Azami uzunluk"
              hint={
                draft.fieldType === 'image'
                  ? 'Görsel alanı: yüklenebilecek en fazla görsel sayısı (1–6).'
                  : 'Boş bırakılırsa metin için 300, çok satır için 400 karakter.'
              }
            >
              <input
                className="input"
                type="number"
                min={1}
                max={draft.fieldType === 'image' ? 6 : 4000}
                value={draft.maxLength}
                onChange={(event) => setDraft({ ...draft, maxLength: event.target.value })}
              />
            </Field>
            <Field label="İpucu (Türkçe)" hint="Kullanıcı forma alanın altında görür.">
              <input
                className="input"
                value={draft.hintTr}
                onChange={(event) => setDraft({ ...draft, hintTr: event.target.value })}
              />
            </Field>
            <Field label="İpucu (İngilizce)">
              <input
                className="input"
                value={draft.hintEn}
                onChange={(event) => setDraft({ ...draft, hintEn: event.target.value })}
              />
            </Field>
            {draft.fieldType !== 'select' &&
              draft.fieldType !== 'country' &&
              draft.fieldType !== 'image' && (
                <Field label="Kalıp (regex)" hint="Örn IBAN için ^[A-Z]{2}[0-9A-Z]{10,30}$">
                  <input
                    className="input mono"
                    value={draft.pattern}
                    onChange={(event) => setDraft({ ...draft, pattern: event.target.value })}
                  />
                </Field>
              )}
            {draft.fieldType === 'select' && (
              <Field label="Seçenekler" hint="Her satıra bir seçenek (en fazla 40).">
                <textarea
                  rows={5}
                  value={draft.options}
                  onChange={(event) => setDraft({ ...draft, options: event.target.value })}
                />
              </Field>
            )}
            <Field label="Sıralama" hint="Bölüm içindeki sıra; boş bırakılırsa sona eklenir.">
              <input
                className="input"
                type="number"
                value={draft.sortOrder}
                onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })}
              />
            </Field>
          </div>

          <label className="check-row inline">
            <input
              type="checkbox"
              checked={draft.required}
              onChange={(event) => setDraft({ ...draft, required: event.target.checked })}
            />
            <span>Zorunlu alan</span>
          </label>
          <label className="check-row inline">
            <input
              type="checkbox"
              checked={draft.uppercase}
              onChange={(event) => setDraft({ ...draft, uppercase: event.target.checked })}
            />
            <span>Büyük harfe çevir ve boşlukları at (IBAN, kimlik no)</span>
          </label>
          <label className="check-row inline">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
            />
            <span>Kataloğa açık (kapatırsan yeni taleplerde seçilemez)</span>
          </label>

          {draft.builtin && (
            <Note tone="info">
              Yerleşik bir alanı düzenliyorsun. Kaydettiğinde tanım canlı kataloğa kopyalanır ve
              bundan sonra senin değerlerin geçerli olur; built-in tanım değişmez.
            </Note>
          )}
        </>
      )}

      {view === 'group' && (
        <>
          <div className="form-grid two">
            <Field label="Bölüm anahtarı" hint="Küçük harf, rakam, alt çizgi; en az 2 karakter.">
              <input
                className="input"
                value={groupDraft.key}
                placeholder="örn. delivery"
                onChange={(event) => setGroupDraft({ ...groupDraft, key: event.target.value })}
              />
            </Field>
            <Field label="Sıralama" hint="Form sekmelerindeki sıra.">
              <input
                className="input"
                type="number"
                value={groupDraft.sortOrder}
                onChange={(event) => setGroupDraft({ ...groupDraft, sortOrder: event.target.value })}
              />
            </Field>
            <Field label="Türkçe ad">
              <input
                className="input"
                value={groupDraft.labelTr}
                maxLength={90}
                onChange={(event) => setGroupDraft({ ...groupDraft, labelTr: event.target.value })}
              />
            </Field>
            <Field label="İngilizce ad">
              <input
                className="input"
                value={groupDraft.labelEn}
                maxLength={90}
                onChange={(event) => setGroupDraft({ ...groupDraft, labelEn: event.target.value })}
              />
            </Field>
          </div>
          <Note tone="info">
            Bölüm, kullanıcının formunda sekme olarak görünür. Var bir anahtarı kaydedersen adı
            değişir; yeni bir anahtar yazarsan sekme açılmış olur.
          </Note>
        </>
      )}

      {view === 'confirm' && target && (
        <Note tone="danger" title={`${target.label_tr || target.key} silinsin mi?`}>
          <p>
            Yalnızca canlı katalogdaki ve aktif hiçbir talepte kullanılmayan alan silinir. Eski
            beyanlar ve denetim kayıtları korunur; alan silindikten sonra o anahtarla yeni talep
            açılamaz.
          </p>
        </Note>
      )}

      {error && view !== 'list' && <div className="alert error">{error}</div>}
    </Modal>
  );
}
