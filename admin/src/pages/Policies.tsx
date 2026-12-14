import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  ReasonModal,
  Tabs,
  Empty,
  type BadgeTone,
} from '../components/ui';
import { formatDateTime } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';

interface TranslationMeta {
  locale: string;
  title: string;
  updated_at: string;
}

interface PolicyRow {
  id: string;
  slug: string;
  status: 'draft' | 'published';
  sort_order: number;
  created_at: string;
  updated_at: string;
  translations: TranslationMeta[];
}

interface Translation {
  locale: string;
  title: string;
  body_md: string;
  updated_at: string;
}

interface PolicyDetail extends Omit<PolicyRow, 'translations'> {
  translations: Translation[];
}

type PendingAction =
  | { kind: 'meta' }
  | { kind: 'delete-policy' }
  | { kind: 'save-translation' }
  | { kind: 'delete-translation' }
  | null;

const LOCALES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'ru', label: 'Русский' },
  { code: 'ar', label: 'العربية' },
  { code: 'fa', label: 'فارسی' },
  { code: 'fil', label: 'Filipino' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'zh', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'th', label: 'ไทย' },
  { code: 'ms', label: 'Bahasa Melayu' },
];

const LOCALE_LABEL = new Map(LOCALES.map((locale) => [locale.code, locale.label]));

function statusBadge(status: PolicyRow['status']) {
  const tone: BadgeTone = status === 'published' ? 'green' : 'amber';
  return <Badge tone={tone}>{status === 'published' ? 'Yayında' : 'Taslak'}</Badge>;
}

export function Policies() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('legal.manage');

  const list = useAsync(() => rpc<PolicyRow[]>('admin_list_legal_policies'), []);

  const [notice, setNotice] = useState<string | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PolicyDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [locale, setLocale] = useState('en');
  const [editor, setEditor] = useState({ title: '', body: '' });

  const [pending, setPending] = useState<PendingAction>(null);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [pendingError, setPendingError] = useState<string | null>(null);

  const [meta, setMeta] = useState({ slug: '', status: 'draft', sort: '100' });

  const [createOpen, setCreateOpen] = useState(false);
  const [createSlug, setCreateSlug] = useState('');
  const [createSort, setCreateSort] = useState('100');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await rpc<PolicyDetail>('admin_get_legal_policy', { p_id: id });
      setDetail(data);
    } catch (error) {
      setDetailError(friendlyError(error));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!detail) {
      setEditor({ title: '', body: '' });
      return;
    }
    const translation = detail.translations.find((item) => item.locale === locale);
    setEditor(
      translation ? { title: translation.title, body: translation.body_md } : { title: '', body: '' }
    );
  }, [detail, locale]);

  const openDetail = useCallback(
    (id: string) => {
      setDetailId(id);
      setDetail(null);
      setLocale('en');
      void loadDetail(id);
    },
    [loadDetail]
  );

  const closeDetail = () => {
    setDetailId(null);
    setDetail(null);
    setDetailError(null);
  };

  const refresh = useCallback(
    (message?: string) => {
      list.reload();
      if (message) {
        setNotice(message);
        window.setTimeout(() => setNotice(null), 4000);
      }
    },
    [list]
  );

  const currentTranslation = detail?.translations.find((item) => item.locale === locale) ?? null;

  const startAction = (action: PendingAction) => {
    setPendingError(null);
    if (action?.kind === 'meta' && detail) {
      setMeta({ slug: detail.slug, status: detail.status, sort: String(detail.sort_order) });
    }
    setPending(action);
  };

  const runPending = async (reason: string) => {
    if (!pending) return;
    setPendingBusy(true);
    setPendingError(null);
    try {
      if (pending.kind === 'meta' && detail) {
        const sortValue = Number(meta.sort);
        if (!meta.slug.trim() || !Number.isFinite(sortValue)) {
          setPendingError('Adres ve sıra zorunludur.');
          return;
        }
        await rpc('admin_update_legal_policy', {
          p_id: detail.id,
          p_slug: meta.slug.trim(),
          p_status: meta.status,
          p_sort_order: Number(meta.sort),
          p_reason: reason,
        });
        await loadDetail(detail.id);
        refresh('Politika bilgileri güncellendi.');
      } else if (pending.kind === 'delete-policy' && detail) {
        await rpc('admin_delete_legal_policy', { p_id: detail.id, p_reason: reason });
        closeDetail();
        refresh('Politika silindi.');
      } else if (pending.kind === 'save-translation' && detail) {
        if (!editor.title.trim() || !editor.body.trim()) {
          setPendingError('Başlık ve metin zorunludur.');
          return;
        }
        await rpc('admin_upsert_legal_translation', {
          p_policy_id: detail.id,
          p_locale: locale,
          p_title: editor.title.trim(),
          p_body_md: editor.body,
          p_reason: reason,
        });
        await loadDetail(detail.id);
        refresh(`${LOCALE_LABEL.get(locale) ?? locale} çevirisi kaydedildi.`);
      } else if (pending.kind === 'delete-translation' && detail) {
        await rpc('admin_delete_legal_translation', {
          p_policy_id: detail.id,
          p_locale: locale,
          p_reason: reason,
        });
        await loadDetail(detail.id);
        refresh(`${LOCALE_LABEL.get(locale) ?? locale} çevirisi silindi.`);
      }
      setPending(null);
    } catch (error) {
      setPendingError(friendlyError(error));
    } finally {
      setPendingBusy(false);
    }
  };

  const createPolicy = async () => {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const created = await rpc<{ id: string; slug: string }>('admin_create_legal_policy', {
        p_slug: createSlug.trim(),
        p_sort_order: Number(createSort),
      });
      setCreateOpen(false);
      setCreateSlug('');
      setCreateSort('100');
      refresh('Politika taslak olarak oluşturuldu. Metin ekleyip yayına alabilirsiniz.');
      openDetail(created.id);
    } catch (error) {
      setCreateError(friendlyError(error));
    } finally {
      setCreateBusy(false);
    }
  };

  const rows = list.data ?? [];
  const published = rows.filter((row) => row.status === 'published').length;

  return (
    <>
      <PageHeader
        title="Politikalar"
        subtitle="Gizlilik, kullanım şartları, çocuk güvenliği ve diğer yasal metinler. Yayındaki metinler litxtech.com üzerinde seçilen dilde gösterilir; çeviri yoksa İngilizceye düşer."
        actions={
          canManage ? (
            <button
              className="btn primary"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              Yeni politika
            </button>
          ) : undefined
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="Yayın akışı" tone="info">
        Taslak politikalar sitede görünmez. Politikayı yayına almak için en az bir dilde başlık ve
        metin gerekir. Tüm oluşturma, düzenleme ve silme işlemleri gerekçesiyle denetim kaydına
        yazılır. Metin Markdown destekler: <code>## Başlık</code>, <code>**kalın**</code>,{' '}
        <code>- madde</code>, <code>[bağlantı](https://…)</code>.
      </InfoBanner>

      <Card
        title="Politika listesi"
        actions={
          <span className="muted small">
            {published} yayında · {rows.length} toplam
          </span>
        }
      >
        {list.error ? <ErrorBox error={list.error} onRetry={list.reload} /> : null}
        {list.loading && !list.data ? <Loading /> : null}
        {!list.loading && rows.length === 0 && !list.error ? (
          <Empty title="Politika yok" hint="Yeni politika oluşturarak başlayın." />
        ) : null}
        {rows.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Adres</th>
                  <th>Durum</th>
                  <th>Sıra</th>
                  <th>Diller</th>
                  <th>Güncelleme</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="mono">/{row.slug}</td>
                    <td>{statusBadge(row.status)}</td>
                    <td>{row.sort_order}</td>
                    <td>
                      {row.translations.length === 0 ? (
                        <span className="muted">Metin yok</span>
                      ) : (
                        <div className="row gap">
                          <Badge tone="blue">{row.translations.length}</Badge>
                          <span className="muted small">
                            {row.translations
                              .map((translation) => translation.locale)
                              .join(', ')}
                          </span>
                        </div>
                      )}
                    </td>
                    <td>{formatDateTime(row.updated_at)}</td>
                    <td className="right">
                      <button className="btn tiny" onClick={() => openDetail(row.id)}>
                        Aç
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      <Modal
        open={Boolean(detailId)}
        title={detail ? `/${detail.slug}` : 'Politika'}
        subtitle={detail ? `Güncelleme: ${formatDateTime(detail.updated_at)}` : undefined}
        onClose={closeDetail}
        wide
        footer={
          detail && canManage ? (
            <div className="row gap end">
              <button className="btn subtle" onClick={() => startAction({ kind: 'meta' })}>
                Bilgileri düzenle
              </button>
              <button className="btn danger" onClick={() => startAction({ kind: 'delete-policy' })}>
                Politikayı sil
              </button>
            </div>
          ) : undefined
        }
      >
        {detailLoading && <Loading />}
        {detailError ? <ErrorBox error={new Error(detailError)} onRetry={() => detailId && void loadDetail(detailId)} /> : null}
        {detail ? (
          <>
            <KeyValue
              rows={[
                ['Durum', statusBadge(detail.status)],
                ['Sıra', String(detail.sort_order)],
                ['Diller', detail.translations.length ? String(detail.translations.length) : 'Metin yok'],
                ['Oluşturma', formatDateTime(detail.created_at)],
              ]}
            />

            <h4>Dil çevirileri</h4>
            <Tabs
              tabs={LOCALES.map((item) => ({
                id: item.code,
                label: detail.translations.some((translation) => translation.locale === item.code)
                  ? `${item.label} ✓`
                  : item.label,
              }))}
              active={locale}
              onChange={(code) => setLocale(code)}
            />

            <div className="form-grid">
              <Field label="Başlık" required>
                <input
                  className="input"
                  value={editor.title}
                  maxLength={200}
                  disabled={!canManage}
                  placeholder={`${LOCALE_LABEL.get(locale) ?? locale} başlığı`}
                  onChange={(event) => setEditor({ ...editor, title: event.target.value })}
                />
              </Field>
            </div>
            <Field
              label="Metin (Markdown)"
              required
              hint={
                currentTranslation
                  ? `Bu dilde metin var. Son güncelleme: ${formatDateTime(currentTranslation.updated_at)}`
                  : 'Bu dilde çeviri yok — metni girip kaydedin. Okurlar için İngilizceye geri dönüş otomatiktir.'
              }
            >
              <textarea
                rows={16}
                value={editor.body}
                disabled={!canManage}
                placeholder="## Başlık&#10;&#10;Paragraf metni…"
                onChange={(event) => setEditor({ ...editor, body: event.target.value })}
              />
            </Field>

            {canManage && (
              <div className="row gap end">
                {currentTranslation && (
                  <button
                    className="btn danger"
                    onClick={() => startAction({ kind: 'delete-translation' })}
                  >
                    {LOCALE_LABEL.get(locale) ?? locale} çevirisini sil
                  </button>
                )}
                <button
                  className="btn primary"
                  disabled={editor.title.trim().length === 0 || editor.body.trim().length === 0}
                  onClick={() => startAction({ kind: 'save-translation' })}
                >
                  {currentTranslation ? 'Çeviriyi kaydet' : 'Çeviri ekle'}
                </button>
              </div>
            )}
          </>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        title="Yeni politika"
        subtitle="Politika taslak olarak oluşturulur; metin ekleyip yayına alın."
        onClose={() => {
          if (!createBusy) setCreateOpen(false);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setCreateOpen(false)} disabled={createBusy}>
              Vazgeç
            </button>
            <button
              className="btn primary"
              onClick={() => void createPolicy()}
              disabled={
                createBusy ||
                !/^[a-z0-9][a-z0-9-]{1,63}$/.test(createSlug.trim()) ||
                createSort.trim() === ''
              }
            >
              {createBusy ? 'Oluşturuluyor…' : 'Oluştur'}
            </button>
          </div>
        }
      >
        {createError && <div className="alert error">{createError}</div>}
        <div className="form-grid">
          <Field label="Adres (slug)" required hint="Örn: refund-policy · yalnızca küçük harf, rakam, tire">
            <input
              className="input"
              value={createSlug}
              onChange={(event) => setCreateSlug(event.target.value)}
              placeholder="refund-policy"
            />
          </Field>
          <Field label="Sıra" required hint="0-1000 arası; listede küçük değer önce gelir.">
            <input
              className="input"
              type="number"
              min={0}
              max={1000}
              value={createSort}
              onChange={(event) => setCreateSort(event.target.value)}
            />
          </Field>
        </div>
      </Modal>

      <ReasonModal
        open={pending !== null}
        title={
          pending?.kind === 'meta'
            ? 'Politika bilgilerini düzenle'
            : pending?.kind === 'delete-policy'
              ? 'Politikayı sil'
              : pending?.kind === 'delete-translation'
                ? 'Çeviriyi sil'
                : 'Çeviriyi kaydet'
        }
        description={
          pending?.kind === 'delete-policy' && detail
            ? `/${detail.slug} ve tüm dil çevirileri kalıcı olarak silinir.`
            : pending?.kind === 'delete-translation'
              ? `${LOCALE_LABEL.get(locale) ?? locale} · /${detail?.slug ?? ''}`
              : pending?.kind === 'save-translation'
                ? `${LOCALE_LABEL.get(locale) ?? locale} · /${detail?.slug ?? ''}`
                : pending?.kind === 'meta' && detail
                  ? `/${detail.slug}`
                  : undefined
        }
        confirmLabel={pending?.kind === 'meta' ? 'Kaydet' : pending?.kind === 'save-translation' ? 'Kaydet' : 'Sil'}
        danger={pending?.kind === 'delete-policy' || pending?.kind === 'delete-translation'}
        reasonRequired
        busy={pendingBusy}
        error={pendingError}
        onCancel={() => {
          if (!pendingBusy) setPending(null);
        }}
        onConfirm={(reason) => void runPending(reason)}
      >
        {pending?.kind === 'meta' ? (
          <div className="form-grid">
            <Field label="Adres (slug)" required>
              <input
                className="input"
                value={meta.slug}
                onChange={(event) => setMeta({ ...meta, slug: event.target.value })}
              />
            </Field>
            <Field label="Durum" required hint="Yayına almak için en az bir dilde metin gerekir.">
              <select
                className="input"
                value={meta.status}
                onChange={(event) => setMeta({ ...meta, status: event.target.value })}
              >
                <option value="draft">Taslak</option>
                <option value="published">Yayında</option>
              </select>
            </Field>
            <Field label="Sıra" required>
              <input
                className="input"
                type="number"
                min={0}
                max={1000}
                value={meta.sort}
                onChange={(event) => setMeta({ ...meta, sort: event.target.value })}
              />
            </Field>
          </div>
        ) : null}
      </ReasonModal>
    </>
  );
}
