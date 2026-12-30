import { useState } from 'react';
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
import { useAsync } from '../../lib/hooks';
import { friendlyError, rpc } from '../../lib/rpc';
import {
  CONTENT_LANGUAGES,
  filledLanguages,
  fromLocalInput,
  localeLabel,
  MODULE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_TONES,
  STATE_LABELS,
  STATE_TONES,
  toLocalInput,
  type ContentModule,
  type NoteRow,
  type NoteSeverity,
} from './shared';

interface NoteFormState {
  id: string | null;
  severity: NoteSeverity;
  active: boolean;
  startsAt: string;
  endsAt: string;
  sortOrder: string;
  title: Record<string, string>;
  body: Record<string, string>;
  reason: string;
}

function emptyForm(): NoteFormState {
  return {
    id: null,
    severity: 'info',
    active: true,
    startsAt: '',
    endsAt: '',
    sortOrder: '0',
    title: {},
    body: {},
    reason: '',
  };
}

function noteToForm(note: NoteRow): NoteFormState {
  return {
    id: note.id,
    severity: note.severity,
    active: note.active,
    startsAt: toLocalInput(note.starts_at),
    endsAt: toLocalInput(note.ends_at),
    sortOrder: String(note.sort_order ?? 0),
    title: { ...(note.title || {}) },
    body: { ...(note.body || {}) },
    reason: '',
  };
}

function cleanMap(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [code, value] of Object.entries(map)) {
    const trimmed = (value || '').trim();
    if (trimmed) out[code] = trimmed;
  }
  return out;
}

export function NotesTab({
  module,
  canView,
  canManage,
}: {
  module: ContentModule;
  canView: boolean;
  canManage: boolean;
}) {
  const { data, loading, error, reload } = useAsync<{ items: NoteRow[] }>(
    () => (canView ? rpc('admin_content_notes_list') : Promise.resolve({ items: [] })),
    [canView],
  );
  const [form, setForm] = useState<NoteFormState | null>(null);
  const [editLang, setEditLang] = useState('tr');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NoteRow | null>(null);
  const [toggleTarget, setToggleTarget] = useState<NoteRow | null>(null);

  const notes = (data?.items ?? []).filter((note) => note.module === module);

  function startCreate() {
    setActionError(null);
    setEditLang('tr');
    setForm(emptyForm());
  }

  function startEdit(note: NoteRow) {
    setActionError(null);
    setEditLang(note.title?.tr || note.body?.tr ? 'tr' : 'en');
    setForm(noteToForm(note));
  }

  async function submitForm() {
    if (!form) return;
    const title = cleanMap(form.title);
    const body = cleanMap(form.body);
    if (Object.keys(body).length === 0) {
      setActionError('En az bir dilde not metni yazılmalıdır.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    if (form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) {
      setActionError('Bitiş zamanı başlangıçtan sonra olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_content_note_save', {
        p_id: form.id,
        p_module: module,
        p_severity: form.severity,
        p_title: title,
        p_body: body,
        p_active: form.active,
        p_starts_at: fromLocalInput(form.startsAt),
        p_ends_at: fromLocalInput(form.endsAt),
        p_sort_order: Number(form.sortOrder) || 0,
        p_reason: form.reason.trim(),
      });
      setNotice(form.id ? 'Not güncellendi.' : 'Not eklendi.');
      setForm(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmToggle(reason: string) {
    if (!toggleTarget) return;
    const note = toggleTarget;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_content_note_save', {
        p_id: note.id,
        p_module: note.module,
        p_severity: note.severity,
        p_title: note.title || {},
        p_body: note.body || {},
        p_active: !note.active,
        p_starts_at: note.starts_at,
        p_ends_at: note.ends_at,
        p_sort_order: note.sort_order ?? 0,
        p_reason: reason,
      });
      setNotice(note.active ? 'Not duraklatıldı.' : 'Not yayına alındı.');
      setToggleTarget(null);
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
      await rpc('admin_content_note_delete', { p_id: deleteTarget.id, p_reason: reason });
      setNotice('Not silindi.');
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
        {MODULE_LABELS[module]} notlarını görmek için ayar görüntüleme (settings.view) yetkisi gerekir.
      </InfoBanner>
    );
  }

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      {actionError && !form && !deleteTarget && !toggleTarget && (
        <div className="alert error">{actionError}</div>
      )}

      <InfoBanner title="Modül notları" tone="info">
        {MODULE_LABELS[module]} modülünün ekranlarının üstünde görünen duyurular. Başlangıç/bitiş zamanı
        boş bırakılırsa not hemen yayına girer ve süresiz kalır. Bir dil boşsa kullanıcıya sırasıyla o
        dil, İngilizce, Türkçe veya dolu ilk dil gösterilir.
      </InfoBanner>

      {canManage ? (
        <div className="row wrap gap">
          <button className="btn primary" onClick={startCreate}>
            Yeni not ekle
          </button>
          <button className="btn subtle" onClick={() => reload()}>
            Yenile
          </button>
        </div>
      ) : (
        <InfoBanner title="Salt görüntüleme" tone="warning">
          Not eklemek/düzenlemek için ayar yönetimi (settings.manage) yetkisi gerekir.
        </InfoBanner>
      )}

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : notes.length === 0 ? (
        <Empty
          title="Henüz not yok"
          hint={`${MODULE_LABELS[module]} modülü için eklenmiş not bulunmuyor. Yeni not eklediğinizde uygulamada ekranın üstünde görünür.`}
        />
      ) : (
        <div className="stack">
          {notes.map((note) => {
            const trTitle = note.title?.tr || note.title?.en || '';
            const trBody = note.body?.tr || note.body?.en || '';
            const langs = Array.from(
              new Set([...filledLanguages(note.title), ...filledLanguages(note.body)]),
            );
            return (
              <Card key={note.id}>
                <div className="row wrap gap" style={{ marginBottom: 8 }}>
                  <Badge tone={STATE_TONES[note.state]}>{STATE_LABELS[note.state]}</Badge>
                  <Badge tone={SEVERITY_TONES[note.severity]}>
                    {SEVERITY_LABELS[note.severity]}
                  </Badge>
                  <Badge tone="gray">Diller: {langs.length ? langs.join(', ').toUpperCase() : '—'}</Badge>
                  <span className="muted">Sıra: {note.sort_order}</span>
                </div>
                {trTitle && <strong>{trTitle}</strong>}
                <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{trBody}</p>
                <div className="muted" style={{ fontSize: 12 }}>
                  Güncellendi: {formatDateTime(note.updated_at)}
                  {note.starts_at ? ` · Başlangıç: ${formatDateTime(note.starts_at)}` : ''}
                  {note.ends_at ? ` · Bitiş: ${formatDateTime(note.ends_at)}` : ''}
                </div>
                {canManage && (
                  <div className="row wrap gap" style={{ marginTop: 12 }}>
                    <button className="btn small" onClick={() => startEdit(note)}>
                      Düzenle
                    </button>
                    <button
                      className="btn small subtle"
                      onClick={() => {
                        setActionError(null);
                        setToggleTarget(note);
                      }}
                    >
                      {note.active ? 'Duraklat' : 'Yayına al'}
                    </button>
                    <button
                      className="btn small danger"
                      onClick={() => {
                        setActionError(null);
                        setDeleteTarget(note);
                      }}
                    >
                      Sil
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={form !== null}
        title={form?.id ? 'Notu düzenle' : 'Yeni not'}
        subtitle={`${MODULE_LABELS[module]} ekranlarının üstünde gösterilir.`}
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
            <div className="form-grid two">
              <Field label="Önem düzeyi">
                <select
                  value={form.severity}
                  onChange={(event) =>
                    setForm({ ...form, severity: event.target.value as NoteSeverity })
                  }
                >
                  <option value="info">Bilgi (mavi)</option>
                  <option value="warning">Uyarı (turuncu)</option>
                  <option value="critical">Acil (kırmızı)</option>
                </select>
              </Field>
              <Field label="Sıra" hint="Küçük sayı üstte görünür.">
                <input
                  type="number"
                  inputMode="numeric"
                  value={form.sortOrder}
                  onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                />
              </Field>
            </div>

            <Field
              label="Düzenlenen dil"
              hint="Notu hangi dilde yazacağınızı seçin. Diğer diller için tekrar seçip yazabilirsiniz."
            >
              <select value={editLang} onChange={(event) => setEditLang(event.target.value)}>
                {CONTENT_LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {localeLabel(language.code)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={`Başlık (${editLang.toUpperCase()})`} hint="İsteğe bağlı, en fazla 200 karakter.">
              <input
                type="text"
                maxLength={200}
                value={form.title[editLang] ?? ''}
                onChange={(event) =>
                  setForm({
                    ...form,
                    title: { ...form.title, [editLang]: event.target.value },
                  })
                }
              />
            </Field>

            <Field
              label={`Not metni (${editLang.toUpperCase()})`}
              required
              hint="En az bir dilde dolu olmalı; en fazla 2000 karakter."
            >
              <textarea
                rows={4}
                maxLength={2000}
                value={form.body[editLang] ?? ''}
                onChange={(event) =>
                  setForm({
                    ...form,
                    body: { ...form.body, [editLang]: event.target.value },
                  })
                }
              />
            </Field>

            <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
              Dolu diller — başlık:{' '}
              {filledLanguages(form.title).length
                ? filledLanguages(form.title).join(', ').toUpperCase()
                : '—'}
              {' · '}metin:{' '}
              {filledLanguages(form.body).length
                ? filledLanguages(form.body).join(', ').toUpperCase()
                : '—'}
            </div>

            <div className="form-grid two">
              <Field label="Başlangıç" hint="Boşsa hemen yayına girer.">
                <input
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
                />
              </Field>
              <Field label="Bitiş" hint="Boşsa süresiz yayında kalır.">
                <input
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
                />
              </Field>
            </div>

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
        open={toggleTarget !== null}
        title={toggleTarget?.active ? 'Notu duraklat' : 'Notu yayına al'}
        description={
          toggleTarget?.active
            ? 'Not uygulamada gösterilmeyecek; kayıt silinmez.'
            : 'Not uygun zaman aralığındaysa hemen gösterilmeye başlar.'
        }
        confirmLabel={toggleTarget?.active ? 'Duraklat' : 'Yayına al'}
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) setToggleTarget(null);
        }}
        onConfirm={(reason) => void confirmToggle(reason)}
      />

      <ReasonModal
        open={deleteTarget !== null}
        title="Notu sil"
        description="Not kalıcı olarak silinir. Devam etmek istiyor musunuz?"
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
