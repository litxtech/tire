/**
 * Yöneticiden kullanıcıya kimlik / banka bilgisi talebi arayüzü.
 *
 * Kaynak: supabase/migrations/20270228561000_admin_info_requests.sql
 * - Liste RPC'si değerleri maskeler (users.info_requests.view).
 * - Tekil RPC ham değerleri döner ve denetim kaydına yazar (users.info_requests.manage).
 *
 * Bu yüzden ham değeri gösteren, kopyalayan ve PDF üreten tüm yollar manage
 * yetkisinin arkasında durur; yetkisiz yönetici yalnız maskeli listeyi görür.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Chip,
  CopyText,
  Empty,
  ErrorBox,
  Field,
  KeyValue,
  Loading,
  Modal,
  Note,
  ReasonModal,
  Segmented,
} from './ui';
import { Icon } from './icons';
import { useAuth } from '../auth/AuthProvider';
import { useAsync } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import { formatDateTime, initials, relativeTime, shortId } from '../lib/format';
import {
  CRYPTO_ASSET_OPTIONS,
  CRYPTO_NETWORK_OPTIONS,
  GROUP_LABELS,
  INFO_DOC_BUCKET,
  KIND_LABELS,
  KYC_DOC_BUCKET,
  SENSITIVE_KEYS,
  STATUS_LABELS,
  cancelInfoRequest,
  collectDocumentPaths,
  createInfoRequest,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  cryptoPairLabel,
  docFileName,
  fetchCatalog,
  fieldLabel,
  fieldTypeName,
  getInfoRequest,
  groupLabel,
  imagePaths,
  infoDocUrls,
  infoRequestPdfDoc,
  listInfoRequests,
  reopenInfoRequest,
  reviewInfoRequest,
  valueText,
  type CryptoAssetKey,
  type CryptoNetworkKey,
  type InfoCatalog,
  type InfoDetail,
  type InfoField,
  type InfoKind,
  type InfoRequestRow,
} from '../lib/infoRequests';
import { buildFinancePdfBlob, reportFilename } from '../pages/finance-center/financeCenterPdf';
import { downloadBlob, logFinanceAction } from '../pages/finance-center/shared';

const MESSAGE_LIMIT = 600;
const DUE_PRESETS = [3, 7, 14, 30];

function labelOf(fields: InfoField[], key: string): string {
  const found = fields.find((field) => field.key === key);
  return found ? fieldLabel(found) : key;
}

export function InfoStatusBadge({ row }: { row: InfoRequestRow }) {
  const meta = STATUS_LABELS[row.status];
  return (
    <>
      <Badge tone={meta?.tone ?? 'gray'}>{meta?.label ?? row.status}</Badge>
      {row.overdue && <Badge tone="red">süre doldu</Badge>}
      {(row.submission_count ?? 0) > 1 && (
        <Badge tone="violet">rev. {row.revision ?? row.submission_count}</Badge>
      )}
    </>
  );
}

/**
 * Yüklenen belge küçükt resmi. Bağlantı imzalı ve kısa ömürlüdür; süresi
 * geçtiğinde yenilemek için talebi yeniden açmak yeterlidir. Yeni sekmede
 * açılır ki modalın içindeki beyan kaybolmasın.
 */
function DocThumb({ path, url, caption }: { path: string; url?: string; caption?: string }) {
  return (
    <a
      className="info-doc-thumb"
      href={url ?? undefined}
      target={url ? '_blank' : undefined}
      rel="noreferrer"
      title={`${path}${url ? '' : ' · bağlantı alınamadı'}`}
    >
      {url ? (
        <img src={url} alt="" loading="lazy" />
      ) : (
        <span className="missing">
          <Icon name="image" size={18} />
          bağlantı yok
        </span>
      )}
      {caption ? <small className="mono">{caption}</small> : <small className="mono">{docFileName(path)}</small>}
    </a>
  );
}

/* ---------------------------------------------------- talep açma formu */

export const QUICK_FIELDS: Record<InfoKind, string[]> = {
  bank: ['account_holder', 'bank_name', 'iban', 'bank_country', 'swift_bic'],
  identity: ['full_name', 'national_id'],
  crypto: ['crypto_address'],
  whatsapp: ['whatsapp_number'],
};

export function CreateInfoRequestModal({
  userId,
  username,
  defaultKind = 'identity',
  defaultFields = QUICK_FIELDS[defaultKind],
  onClose,
  onCreated,
}: {
  userId: string;
  username: string;
  defaultKind?: InfoKind;
  /** Hızlı kısayollardan açılırken önceli seçili gelen alanlar. */
  defaultFields?: string[];
  onClose: () => void;
  onCreated: (row: InfoRequestRow) => void;
}) {
  const catalog = useAsync<InfoCatalog>(() => fetchCatalog(), []);
  const [kind, setKind] = useState<InfoKind>(defaultKind);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [requireDocuments, setRequireDocuments] = useState(false);
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAssetKey>('usdt');
  const [cryptoNetwork, setCryptoNetwork] = useState<CryptoNetworkKey>('tron');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fields = catalog.data?.[kind] ?? [];

  // Katalog geç gelebilir; açılış türünün ön seçimini veri gelince yap.
  useEffect(() => {
    if (!catalog.data) return;
    const list = catalog.data[defaultKind] ?? [];
    const wanted = new Set([
      ...defaultFields.filter((key) => list.some((field) => field.key === key)),
      ...list.filter((field) => field.required).map((field) => field.key),
    ]);
    setSelected(list.filter((field) => wanted.has(field.key)).map((field) => field.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.data, defaultKind]);
  const groups = useMemo(() => {
    const map = new Map<string, InfoField[]>();
    for (const field of fields) {
      const list = map.get(field.group) ?? [];
      list.push(field);
      map.set(field.group, list);
    }
    return Array.from(map.entries());
  }, [fields]);

  const forcedField =
    kind === 'crypto' ? 'crypto_address' : kind === 'whatsapp' ? 'whatsapp_number' : null;
  const effectiveSelected = forcedField ? [forcedField] : selected;
  const requiredMissing = forcedField
    ? []
    : fields.filter((field) => field.required && !selected.includes(field.key));

  function toggle(key: string) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  function switchKind(next: InfoKind) {
    if (next === kind) return;
    setKind(next);
    const list = catalog.data?.[next] ?? [];
    const wanted = new Set([
      ...QUICK_FIELDS[next],
      ...list.filter((field) => field.required).map((field) => field.key),
    ]);
    setSelected(list.filter((field) => wanted.has(field.key)).map((field) => field.key));
    setError(null);
    if (next === 'bank' || next === 'crypto' || next === 'whatsapp') setRequireDocuments(false);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const row = await createInfoRequest({
        userId,
        kind,
        fields: effectiveSelected,
        message: message.trim() || null,
        dueDays: dueDays ? Number(dueDays) : null,
        requireDocuments: kind === 'bank' || kind === 'crypto' || kind === 'whatsapp' ? false : requireDocuments,
        cryptoAsset: kind === 'crypto' ? cryptoAsset : null,
        cryptoNetwork: kind === 'crypto' ? cryptoNetwork : null,
      });
      onCreated(row);
      onClose();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      title={`Bilgi talebi aç · @${username}`}
      subtitle="Seçtiğin alanlar kullanıcıya tek form olarak düşer; gönderince ham değerler burada birikir."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <span className="muted">
            {effectiveSelected.length} alan seçili
            {requiredMissing.length
              ? ` · zorunlu eksik: ${requiredMissing.map((field) => fieldLabel(field)).join(', ')}`
              : ''}
          </span>
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            onClick={() => void submit()}
            disabled={
              busy ||
              !effectiveSelected.length ||
              requiredMissing.length > 0 ||
              (!forcedField && catalog.loading)
            }
          >
            {busy ? 'Gönderiliyor…' : 'Talebi gönder'}
          </button>
        </div>
      }
    >
      {catalog.error && <ErrorBox error={catalog.error} onRetry={catalog.reload} />}
      {catalog.loading && !catalog.data && <Loading label="Alan kataloğu yükleniyor…" />}

      <div className="row gap wrap" style={{ marginBottom: 12 }}>
        <Segmented<InfoKind>
          ariaLabel="Talep türü"
          value={kind}
          onChange={switchKind}
          options={(Object.keys(KIND_LABELS) as InfoKind[]).map((option) => ({
            id: option,
            label: KIND_LABELS[option],
          }))}
        />
      </div>

      {kind === 'crypto' ? (
        <div style={{ marginBottom: 14 }}>
          <Field label="Kripto varlık" hint="Kullanıcının göndereceği adres bu varlığa ait olmalı.">
            <div className="row gap wrap">
              {CRYPTO_ASSET_OPTIONS.map((option) => (
                <Chip
                  key={option.key}
                  active={cryptoAsset === option.key}
                  onClick={() => setCryptoAsset(option.key)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </Field>
          <Field
            label="Ağ"
            hint="Adres yalnızca seçilen ağa göre doğrulanır; farklı ağdaki adres kullanıcı tarafında reddedilir."
          >
            <div className="row gap wrap">
              {CRYPTO_NETWORK_OPTIONS.map((option) => (
                <Chip
                  key={option.key}
                  active={cryptoNetwork === option.key}
                  onClick={() => setCryptoNetwork(option.key)}
                >
                  {option.label} ({option.standard})
                </Chip>
              ))}
            </div>
          </Field>
          <Note tone="info" title="Kullanıcı ne görecek">
            Talep açılır açılmaz kullanıcının ekranına <strong>{cryptoAssetLabel(cryptoAsset)} ·{' '}
            {cryptoNetworkLabel(cryptoNetwork)}</strong> ödeme adresi kartı düşer. Kullanıcı “Sonra”
            derse kart o oturumda gizlenir; bildirime dokunduğunda talep formu kendiliğinden açılır.
            Yalnızca <code>crypto_address</code> alanı istenir; adres biçimi ve ağ uyumu sunucuda
            yeniden doğrulanır. Kullanıcı gönderince ödeme adresi yönetici rehberinde birikir.
          </Note>
        </div>
      ) : kind === 'whatsapp' ? (
        <div style={{ marginBottom: 14 }}>
          <Note tone="info" title="Kullanıcı ne görecek">
            Talep açılır açılmaz kullanıcının ekranına <strong>WhatsApp numarası</strong> kartı
            düşer ve bildirim gider. Kullanıcı “Sonra” derse kart o oturumda gizlenir; bildirime
            tekrar dokunduğunda talep formu kendiliğinden açılır. Yalnızca{' '}
            <code>whatsapp_number</code> alanı istenir; numara ülke koduyla, 8–15 rakam olarak
            sunucuda doğrulanır ve bilgi defterine kaydedilmez. Gönderilen numaralar yönetici
            rehberinde toplanır; karta tıklayınca WhatsApp açılır, değer kopyalanabilir.
          </Note>
        </div>
      ) : (
        <>
          <div className="row gap wrap" style={{ marginBottom: 12 }}>
            <Chip onClick={() => setSelected(fields.map((field) => field.key))}>Tümünü seç</Chip>
            <Chip
              onClick={() =>
                setSelected(fields.filter((field) => field.required).map((field) => field.key))
              }
            >
              Zorunlular
            </Chip>
            <Chip onClick={() => setSelected([])}>Temizle</Chip>
          </div>

          {groups.map(([group, list]) => (
            <section key={group} style={{ marginBottom: 14 }}>
              <h4 style={{ margin: '0 0 6px' }}>{GROUP_LABELS[group] ?? group}</h4>
              <div className="info-field-grid">
                {list.map((field) => (
                  <label key={field.key} className="check-row">
                    <input type="checkbox" checked={selected.includes(field.key)} onChange={() => toggle(field.key)} />
                    <span>
                      {fieldLabel(field)}
                      {field.required && <em className="req"> *</em>}
                      {SENSITIVE_KEYS.has(field.key) && <Badge tone="slate">hassas</Badge>}
                      <small className="mono"> {field.key}</small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      <Field
        label="Kullanıcıya not"
        hint={`${message.length}/${MESSAGE_LIMIT} karakter · uygulama bildiriminin içinde de görünür`}
      >
        <textarea
          rows={3}
          maxLength={MESSAGE_LIMIT}
          value={message}
          placeholder={
            kind === 'crypto'
              ? 'Örn: Ödemeni gönderebilmemiz için USDT TRON adresini iletmen gerekiyor.'
              : kind === 'whatsapp'
                ? 'Örn: Seninle WhatsApp üzerinden iletişime geçebilmemiz için numaranı paylaşır mısın?'
                : 'Örn: Ödemenin tamamlanması için banka bilgilerini iletmen gerekiyor.'
          }
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>

      <Field label="Son gün" hint="Boş bırakılırsa süre verilmez; sunucu 1–365 arası kabul eder.">
        <div className="row gap wrap">
          <input
            className="input narrow"
            type="number"
            min={1}
            max={365}
            value={dueDays}
            onChange={(event) => setDueDays(event.target.value)}
            placeholder="örn. 7"
          />
          {DUE_PRESETS.map((days) => (
            <Chip key={days} active={dueDays === String(days)} onClick={() => setDueDays(String(days))}>
              {days} gün
            </Chip>
          ))}
        </div>
      </Field>

      {kind === 'identity' && (
        <label className="check-row" style={{ marginTop: 10 }}>
          <input
            type="checkbox"
            checked={requireDocuments}
            onChange={(event) => setRequireDocuments(event.target.checked)}
          />
          <span>Kimlik belgesi de yükleme istensin (kullanıcı mevcut KYC akışına yönlendirilir)</span>
        </label>
      )}

      {kind === 'bank' && (
        <Note tone="info" title="Kullanıcı ne görecek">
          Banka talebini açtığın anda kullanıcı formun üstünde <strong>Sigo’nun çalıştığı
          bankalar</strong> kartlarını görür: kapak görseli, kayıt bağlantısı, Sigo kodu ve açıksa
          tek dokunuşla kopyaladığı davet mesajı. Böylece bilgileri göndermeden önce hesabı açmaya
          yönlendirilir; ödemeler sıraya girmez. Bankaları, kapakları ve mesajı Ayarlar → “Sigo’nun
          çalıştığı bankalar” bölümünden yönet — değişiklik anında yansır, sürüm gerekmez.
        </Note>
      )}

      <Note tone="warning" title="Veri güvenliği">
        {kind === 'crypto'
          ? 'Kripto talebinde yalnızca ödeme adresi istenir; adres bilgi defterine kaydedilmez.'
          : kind === 'whatsapp'
            ? 'WhatsApp talebinde yalnızca ülke kodlu numara istenir; numara bilgi defterine kaydedilmez.'
            : kind === 'bank'
              ? 'Banka bilgisi talebinde belge istenmez.'
              : 'Kimlik talebinde belge isteği isteğe bağlıdır.'}{' '}
        Gönderilen değerler değiştirilemez kayıt olarak
        durur; panelde yalnızca <code>users.info_requests.manage</code> yetkisi olan yönetici ham
        değeri görür ve her açılış denetim kaydına yazılır.
      </Note>

      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}

/* ---------------------------------------------------- tekil görüntüleme */

export function InfoRequestDetailModal({
  requestId,
  onClose,
  onChanged,
}: {
  requestId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { me, hasPermission } = useAuth();
  const canManage = hasPermission('users.info_requests.manage');
  /**
   * Beyan görselleri ve KYC belgeleri tek yüklemede imzalanır: modal açılırken
   * iki ayrı aşamaya gerek kalmaz, PDF de aynı bağlantıları kullanır.
   */
  const query = useAsync<{ detail: InfoDetail; urls: Record<string, string> }>(async () => {
    const loaded = await getInfoRequest(requestId);
    const [infoUrls, kycUrls] = await Promise.all([
      infoDocUrls(collectDocumentPaths(loaded), INFO_DOC_BUCKET),
      infoDocUrls(
        loaded.kyc.documents.map((doc) => doc.storage_path),
        KYC_DOC_BUCKET,
      ),
    ]);
    return { detail: loaded, urls: { ...infoUrls, ...kycUrls } };
  }, [requestId]);
  const [action, setAction] = useState<'accept' | 'reject' | 'cancel' | 'reopen' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const detail = query.data?.detail;
  const urls = query.data?.urls ?? {};
  const fields = detail?.request.field_catalog ?? [];
  const labels = detail?.group_labels;
  const values = detail?.submission?.values ?? {};
  const documents = detail?.documents ?? [];
  const revisions = detail?.revisions ?? [];
  const reviewable = detail?.request.status === 'submitted';
  const cancellable = detail?.request.status === 'pending' || reviewable;
  /** İptal edilmemiş her talep eksik bilgi için yeniden açılabilir. */
  const reopenable = Boolean(canManage && detail && detail.request.status !== 'cancelled');

  function run(fn: () => Promise<unknown>, after: () => void) {
    setBusy(true);
    setError(null);
    void fn()
      .then(after)
      .catch((err) => setError(friendlyError(err)))
      .finally(() => setBusy(false));
  }

  function copyAll() {
    if (!detail) return;
    const keys = new Set(fields.map((field) => field.key));
    const shown = (key: string) => {
      const value = values[key];
      const paths = imagePaths(value);
      if (paths.length) return `${valueText(value)} · ${paths.map((path) => docFileName(path)).join(', ')}`;
      return valueText(value);
    };
    const text = [
      ...fields.map((field) => `${fieldLabel(field)}: ${shown(field.key)}`),
      ...Object.keys(values)
        .filter((key) => !keys.has(key))
        .map((key) => `${key}: ${shown(key)}`),
    ].join('\n');
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  }

  function exportPdf() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    const doc = infoRequestPdfDoc(detail, me?.username ?? '—', urls);
    void buildFinancePdfBlob(doc)
      .then((blob) => {
        downloadBlob(blob, reportFilename(doc, 'pdf'));
        logFinanceAction('download_report', 'admin_info_requests', detail.request.id, {
          username: detail.user?.username ?? null,
          kind: detail.request.kind,
          images: documents.length,
        });
      })
      .catch((err) => setError(friendlyError(err)))
      .finally(() => setBusy(false));
  }

  const decisionFooter = (
    <div className="row gap end">
      {detail?.user && (
        <Link className="btn subtle" to={`/users/${detail.user.user_id}`} onClick={onClose}>
          <Icon name="users" size={15} /> Kullanıcı
        </Link>
      )}
      <button className="btn subtle" onClick={copyAll} disabled={!detail?.submission || busy}>
        {copied ? 'Kopyalandı' : 'Hepsini kopyala'}
      </button>
      <button className="btn subtle" onClick={exportPdf} disabled={!detail || busy}>
        <Icon name="print" size={15} /> PDF
      </button>
      {reopenable && (
        <button className="btn subtle" onClick={() => setAction('reopen')} disabled={busy}>
          <Icon name="refresh" size={15} /> Eksik bilgi iste
        </button>
      )}
      {canManage && cancellable && (
        <button className="btn subtle" onClick={() => setAction('cancel')} disabled={busy}>
          İptal et
        </button>
      )}
      {canManage && reviewable && (
        <>
          <button className="btn danger" onClick={() => setAction('reject')} disabled={busy}>
            Reddet
          </button>
          <button className="btn primary" onClick={() => setAction('accept')} disabled={busy}>
            Kabul et
          </button>
        </>
      )}
    </div>
  );

  return (
    <Modal
      open
      wide
      title={
        detail
          ? `${KIND_LABELS[detail.request.kind]} talebi · @${detail.user?.username ?? '—'}`
          : 'Bilgi talebi'
      }
      subtitle={
        detail ? (
          <span>
            {formatDateTime(detail.request.created_at)} · <InfoStatusBadge row={detail.request} />
          </span>
        ) : undefined
      }
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={decisionFooter}
    >
      {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
      {query.loading && !detail && <Loading label="Talep yükleniyor…" />}

      {detail && (
        <>
          {!canManage && (
            <Note tone="info" title="Maskeli görünüm">
              Ham değerleri açmak ve incelemek için <code>users.info_requests.manage</code> yetkisi
              gerekir.
            </Note>
          )}
          <KeyValue
            rows={[
              ['Tür', KIND_LABELS[detail.request.kind]],
              ...(detail.request.kind === 'crypto'
                ? ([
                    ['Varlık', cryptoAssetLabel(detail.request.crypto_asset)],
                    ['Ağ', cryptoNetworkLabel(detail.request.crypto_network)],
                  ] as [string, string][])
                : []),
              ['Durum', <InfoStatusBadge row={detail.request} />],
              ['Son tarih', detail.request.due_at
                ? `${formatDateTime(detail.request.due_at)}${detail.request.overdue ? ' · süre doldu' : ''}`
                : 'süre yok'],
              ['Kullanıcıya not', detail.request.message ?? '—'],
              ['Belge isteniyor', detail.request.require_documents ? 'Evet' : 'Hayır'],
              ['Gönderim', detail.request.submitted_at ? formatDateTime(detail.request.submitted_at) : '—'],
              [
                'Gönderim geçmişi',
                `${detail.request.submission_count ?? (detail.submission ? 1 : 0)} gönderim · son revizyon ${
                  detail.request.revision ?? 1
                }${
                  detail.request.last_reopened_at
                    ? ` · yeniden açılma ${formatDateTime(detail.request.last_reopened_at)}`
                    : ''
                }`,
              ],
              ['Yüklenen görsel', String(documents.length)],
              ['İnceleme', detail.request.reviewed_at ? formatDateTime(detail.request.reviewed_at) : '—'],
              ['İnceleme notu', detail.request.review_note ?? '—'],
              ['İptal gerekçesi', detail.request.cancel_reason ?? '—'],
              ['Beyan ID', detail.submission ? <CopyText value={detail.submission.id} /> : '—'],
              ['Kullanıcı ID', <CopyText value={detail.request.user_id} />],
              [
                'KYC',
                `${detail.kyc.status ?? 'kayıt yok'} · ${detail.kyc.documents.length} belge${
                  detail.submission?.document_kinds.length
                    ? ` · beyanda: ${detail.submission.document_kinds.join(', ')}`
                    : ''
                }`,
              ],
            ]}
          />

          <h4 style={{ margin: '18px 0 6px' }}>Beyan edilen bilgiler</h4>
          {!detail.submission && (
            <Empty
              title="Kullanıcı henüz göndermedi"
              hint="Talep iletildi; form kullanıcının bildirimlerinde bekliyor."
            />
          )}
          {detail.submission && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Alan</th>
                    <th>Değer</th>
                    <th className="right">İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((field) => {
                    const value = values[field.key];
                    const paths = imagePaths(value);
                    const text = typeof value === 'string' ? value : '';
                    const isHidden = Boolean(hidden[field.key]);
                    return (
                      <tr key={field.key}>
                        <td>
                          {fieldLabel(field)}
                          <small className="mono"> {field.key}</small>
                          <small className="muted">
                            {' '}
                            · {groupLabel(field.group, labels)} · {fieldTypeName(field.field_type)}
                          </small>
                        </td>
                        <td className="mono">
                          {paths.length ? (
                            <div className="info-doc-row">
                              {paths.map((path) => (
                                <DocThumb key={path} path={path} url={urls[path]} />
                              ))}
                            </div>
                          ) : value === undefined || value === null || value === '' ? (
                            '—'
                          ) : isHidden ? (
                            '••••••••'
                          ) : (
                            text
                          )}
                        </td>
                        <td className="right">
                          <div className="row gap tiny-row">
                            {text && SENSITIVE_KEYS.has(field.key) && (
                              <button
                                className="link-button"
                                onClick={() =>
                                  setHidden((prev) => ({ ...prev, [field.key]: !prev[field.key] }))
                                }
                              >
                                <Icon name={isHidden ? 'eye' : 'eyeOff'} size={14} />
                                {isHidden ? 'Göster' : 'Gizle'}
                              </button>
                            )}
                            {text && <CopyText value={text} />}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {documents.length > 0 && (
            <>
              <h4 style={{ margin: '18px 0 6px' }}>Beyanda yüklenen görseller ({documents.length})</h4>
              <div className="info-doc-row">
                {documents.map((doc) => (
                  <DocThumb
                    key={doc.id}
                    path={doc.storage_path}
                    url={urls[doc.storage_path]}
                    caption={`${labelOf(fields, doc.field_key)} · rev. ${doc.revision ?? '—'}`}
                  />
                ))}
              </div>
            </>
          )}

          {revisions.length > 1 && (
            <>
              <h4 style={{ margin: '18px 0 6px' }}>Gönderim (revizyon) geçmişi</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Rev.</th>
                      <th>Tarih</th>
                      <th>Alan</th>
                      <th>Gönderilen değerler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revisions.map((revision) => (
                      <tr key={revision.id}>
                        <td className="mono">{revision.revision}</td>
                        <td>{formatDateTime(revision.submitted_at)}</td>
                        <td className="mono">{revision.field_count}</td>
                        <td>
                          <div className="info-tag-row">
                            {Object.entries(revision.values ?? {}).map(([key, value]) => {
                              const paths = imagePaths(value);
                              const shown = paths.length
                                ? `${valueText(value)} (${paths.map((path) => docFileName(path)).join(', ')})`
                                : valueText(value);
                              return (
                                <span key={key} className="info-tag">
                                  {labelOf(fields, key)}: {shown}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">
                Eksik bilgi istediğinde aynı talep yeniden açılır; bu kayıtlar korunur ve
                kullanıcı formu dolu açar.
              </p>
            </>
          )}

          {detail.kyc.documents.length > 0 && (
            <>
              <h4 style={{ margin: '18px 0 6px' }}>KYC belgeleri</h4>
              {detail.kyc.documents.some((doc) => doc.storage_path) && (
                <div className="info-doc-row">
                  {detail.kyc.documents
                    .filter((doc) => doc.storage_path)
                    .map((doc) => (
                      <DocThumb
                        key={`${doc.kind}-${doc.uploaded_at}`}
                        path={doc.storage_path as string}
                        url={urls[doc.storage_path as string]}
                        caption={`KYC · ${doc.kind}`}
                      />
                    ))}
                </div>
              )}
              <div className="info-tag-row">
                {detail.kyc.documents.map((doc) => (
                  <span key={`${doc.kind}-${doc.uploaded_at}`} className="info-tag mono">
                    {doc.kind} · {doc.mime_type} · {formatDateTime(doc.uploaded_at)}
                  </span>
                ))}
              </div>
              <p className="muted">
                Belgelerin tam listesi ve kararı KYC sayfasından yönetilir:{' '}
                <Link to="/kyc">KYC kuyruğu</Link>.
              </p>
            </>
          )}

          <h4 style={{ margin: '18px 0 6px' }}>İşlem geçmişi</h4>
          {detail.admin_note_history.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Yetkili</th>
                    <th>İşlem</th>
                    <th>Not</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.admin_note_history.map((row, index) => (
                    <tr key={`${row.created_at}-${index}`}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.actor_username ? `@${row.actor_username}` : '—'}</td>
                      <td className="mono">{row.action}</td>
                      <td>{row.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Henüz yönetici işlemi yok.</p>
          )}

          {error && <div className="alert error">{error}</div>}
        </>
      )}

      <ReasonModal
        open={action === 'accept'}
        title="Talebi kabul et"
        description="Kullanıcıya bilgilerin onaylandığı bildirilir. Kısa bir not ekleyebilirsin."
        confirmLabel="Kabul et"
        reasonRequired={false}
        reasonLabel="Onay notu (isteğe bağlı)"
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={(reason) =>
          run(
            () => reviewInfoRequest(requestId, 'accepted', reason || null),
            () => {
              setAction(null);
              query.reload();
              onChanged();
            },
          )
        }
      />
      <ReasonModal
        open={action === 'reject'}
        title="Talebi reddet"
        description="Gerekçe kullanıcıya bildirilir ve talep red olarak kapanır; bilgileri yeniden göndermesi için yeni bir talep açman gerekir. Eski beyan kayıt olarak durur."
        confirmLabel="Reddet"
        danger
        reasonLabel="Red gerekçesi"
        reasonPlaceholder="Örn: IBAN ile hesap sahibi adı uyuşmuyor."
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={(reason) =>
          run(
            () => reviewInfoRequest(requestId, 'rejected', reason),
            () => {
              setAction(null);
              query.reload();
              onChanged();
            },
          )
        }
      />
      <ReasonModal
        open={action === 'cancel'}
        title="Talebi iptal et"
        description="Kullanıcıya iptal bildirimi gider; gönderilmiş beyan defterde durur."
        confirmLabel="İptal et"
        danger
        reasonRequired={false}
        reasonLabel="Gerekçe (isteğe bağlı)"
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={(reason) =>
          run(
            () => cancelInfoRequest(requestId, reason || null),
            () => {
              setAction(null);
              query.reload();
              onChanged();
            },
          )
        }
      />
      {action === 'reopen' && detail && (
        <ReopenRequestModal
          detail={detail}
          busy={busy}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            query.reload();
            onChanged();
          }}
        />
      )}
    </Modal>
  );
}

/* ---------------------------------------------------- eksik bilgi isteme */

const REOPEN_DUE_PRESETS = ['7', '14', '30', ''];
const REOPEN_NOTE_LIMIT = 600;

/**
 * Eksik bilgi için aynı talebi yeniden açma.
 *
 * Talep silinmez: gönderilen değerler defterde durur, kullanıcı formu dolu
 * açar ve yalnız eksik/yeni alanları yollar. Bu yüzden burada hangi alanın
 * istenmeye devam edeceği, hangisinin düşeceği ve katalogdan hangi yeni
 * alanın ekleneği seçilir.
 */
export function ReopenRequestModal({
  detail,
  busy,
  onClose,
  onDone,
}: {
  detail: InfoDetail;
  busy: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const request = detail.request;
  const catalog = useAsync<InfoCatalog>(() => fetchCatalog(), []);
  const current = request.requested_fields ?? [];
  const [keep, setKeep] = useState<string[]>(current);
  const [add, setAdd] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const locked = new Set(
    (request.field_catalog ?? []).filter((field) => field.required).map((field) => field.key),
  );
  const fields = catalog.data?.[request.kind] ?? [];
  const candidates = fields.filter((field) => !current.includes(field.key));
  const removing = current.filter((key) => !keep.includes(key) && !locked.has(key));
  const labels = detail.group_labels;

  function toggle(list: string[], setList: (next: string[]) => void, key: string) {
    setList(list.includes(key) ? list.filter((item) => item !== key) : [...list, key]);
  }

  function groupsOf(list: InfoField[]): [string, InfoField[]][] {
    const map = new Map<string, InfoField[]>();
    for (const field of list) {
      const bucket = map.get(field.group) ?? [];
      bucket.push(field);
      map.set(field.group, bucket);
    }
    return Array.from(map.entries());
  }

  async function submit() {
    if (note.trim().length < 3) {
      setError('Kullanıcıya gidecek not en az 3 karakter olmalı.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      await reopenInfoRequest({
        requestId: request.id,
        note: note.trim(),
        addFields: add,
        removeFields: removing,
        dueDays: dueDays ? Number(dueDays) : null,
      });
      onDone();
    } catch (err) {
      setError(friendlyError(err));
      setSending(false);
    }
  }

  const working = busy || sending;

  return (
    <Modal
      open
      wide
      title={`Eksik bilgi iste · ${KIND_LABELS[request.kind]}`}
      subtitle="Gönderilen bilgiler korunur; kullanıcı formu dolu açar ve yalnız istenen yenilerini yollar."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <span className="muted">
            {keep.length} alan isteniyor
            {removing.length ? ` · ${removing.length} alan kaldırılıyor` : ''}
            {add.length ? ` · ${add.length} yeni alan` : ''}
          </span>
          <button className="btn subtle" onClick={onClose} disabled={working}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            onClick={() => void submit()}
            disabled={working || note.trim().length < 3}
          >
            {working ? 'Gönderiliyor…' : 'Talebi yeniden aç'}
          </button>
        </div>
      }
    >
      <Field
        label="Kullanıcıya not"
        hint={`${note.length}/${REOPEN_NOTE_LIMIT} karakter · bildirimde ve formun üstünde görünür`}
      >
        <textarea
          rows={3}
          maxLength={REOPEN_NOTE_LIMIT}
          value={note}
          placeholder="Örn: IBAN okunmuyor, tekrar yazar mısın? Adres bilgisi de eksik."
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>

      <Field label="Son gün" hint="Boş bırakılırsa süre verilmez.">
        <div className="row gap wrap">
          <input
            className="input narrow"
            type="number"
            min={1}
            max={365}
            value={dueDays}
            onChange={(event) => setDueDays(event.target.value)}
            placeholder="örn. 7"
          />
          {REOPEN_DUE_PRESETS.map((preset) => (
            <Chip key={preset || 'none'} active={dueDays === preset} onClick={() => setDueDays(preset)}>
              {preset ? `${preset} gün` : 'Süre yok'}
            </Chip>
          ))}
        </div>
      </Field>

      <h4 style={{ margin: '14px 0 6px' }}>İstenmeye devam eden alanlar</h4>
      <div className="info-field-grid">
        {(request.field_catalog ?? []).map((field) => (
          <label key={field.key} className="check-row">
            <input
              type="checkbox"
              checked={keep.includes(field.key) || locked.has(field.key)}
              disabled={locked.has(field.key)}
              onChange={() => toggle(keep, setKeep, field.key)}
            />
            <span>
              {fieldLabel(field)}
              {locked.has(field.key) && <em className="req"> (zorunlu)</em>}
              <small className="muted"> · {groupLabel(field.group, labels)}</small>
              <small className="mono"> {field.key}</small>
            </span>
          </label>
        ))}
      </div>

      {groupsOf(candidates).length > 0 && (
        <>
          <h4 style={{ margin: '16px 0 6px' }}>Katalogdan yeni alan ekle</h4>
          {catalog.loading && <Loading label="Katalog yükleniyor…" />}
          {catalog.error && <ErrorBox error={catalog.error} onRetry={catalog.reload} />}
          {groupsOf(candidates).map(([group, list]) => (
            <section key={group} style={{ marginBottom: 10 }}>
              <h5 style={{ margin: '0 0 4px' }}>{groupLabel(group, labels)}</h5>
              <div className="info-field-grid">
                {list.map((field) => (
                  <label key={field.key} className="check-row">
                    <input
                      type="checkbox"
                      checked={add.includes(field.key)}
                      onChange={() => toggle(add, setAdd, field.key)}
                    />
                    <span>
                      {fieldLabel(field)}
                      <Badge tone="slate">{fieldTypeName(field.field_type)}</Badge>
                      <small className="mono"> {field.key}</small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      <Note tone="info" title="Ne olur?">
        Talep “bekliyor” durumuna döner ve yeni bir revizyon sırası açılır. Kullanıcının
        gönderdiği eski değerler silinmez; eksik bırakılan veya yeni istenen alanlar dışında
        form olduğu gibi dolu gelir. Kabul/red kararından sonra da yeniden açılabilir, iptal
        edilmiş talep açılmaz.
      </Note>

      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}


/* ------------------------------------- yalnız görüntüleme (maskeli) penceresi */

/**
 * users.info_requests.manage olmayan yönetici tekil RPC'yi çağıramaz (sunucu
 * reddeder). Bu pencere liste satırındaki maskeli veriyi kullanır.
 */
export function InfoRequestMaskedModal({ row, onClose }: { row: InfoRequestRow; onClose: () => void }) {
  const fields = row.field_catalog;
  const values = row.submission?.values ?? {};

  return (
    <Modal
      open
      wide
      title={`${KIND_LABELS[row.kind]} talebi · @${row.username ?? shortId(row.user_id)}`}
      subtitle={
        <span>
          {formatDateTime(row.created_at)} · <InfoStatusBadge row={row} />
        </span>
      }
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      <Note tone="info" title="Maskeli görünüm">
        Ham değerleri açmak, kopyalamak ve talebi kabul/red ile sonuçlandırmak için{' '}
        <code>users.info_requests.manage</code> yetkisi gerekir.
      </Note>
      <KeyValue
        rows={[
          ['Tür', KIND_LABELS[row.kind]],
          ...(row.kind === 'crypto'
            ? ([
                ['Varlık', cryptoAssetLabel(row.crypto_asset)],
                ['Ağ', cryptoNetworkLabel(row.crypto_network)],
              ] as [string, string][])
            : []),
          ['Durum', STATUS_LABELS[row.status]?.label ?? row.status],
          ['Son tarih', row.due_at ? `${formatDateTime(row.due_at)}${row.overdue ? ' · süre doldu' : ''}` : 'süre yok'],
          ['Kullanıcıya not', row.message ?? '—'],
          ['Belge isteniyor', row.require_documents ? 'Evet' : 'Hayır'],
          ['Açan yönetici', row.requested_by_username ? `@${row.requested_by_username}` : '—'],
          ['Gönderim', row.submitted_at ? formatDateTime(row.submitted_at) : 'yanıt yok'],
          ['İnceleme notu', row.review_note ?? '—'],
          ['İptal gerekçesi', row.cancel_reason ?? '—'],
        ]}
      />
      <h4 style={{ margin: '18px 0 6px' }}>Beyan edilen bilgiler</h4>
      {!row.submission && (
        <Empty title="Kullanıcı henüz göndermedi" hint="Talep kullanıcının bildirimlerinde duruyor." />
      )}
      {row.submission && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Alan</th>
                <th>Değer (maskeli)</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field) => (
                <tr key={field.key}>
                  <td>
                    {fieldLabel(field)}
                    <small className="mono"> {field.key}</small>
                  </td>
                  <td className="mono">{valueText(row.submission?.values[field.key])}</td>
                </tr>
              ))}
              {Object.entries(values)
                .filter(([key]) => !fields.some((field) => field.key === key))
                .map(([key, value]) => (
                  <tr key={key}>
                    <td className="mono">{key}</td>
                    <td className="mono">{valueText(value)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

/* ---------------------------------------------------- satır listesi */

export function InfoRequestTable({
  rows,
  onOpen,
  showUser = false,
  emptyHint,
}: {
  rows: InfoRequestRow[];
  onOpen: (row: InfoRequestRow) => void;
  showUser?: boolean;
  emptyHint?: string;
}) {
  if (!rows.length) {
    return <Empty title="Kayıt bulunamadı" hint={emptyHint ?? 'Bu filtrelerle eşleşen talep yok.'} />;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {showUser && <th>Kullanıcı</th>}
            <th>Tür</th>
            <th>Durum</th>
            <th>Alanlar</th>
            <th>Beyan</th>
            <th>Açan</th>
            <th>Oluşturma</th>
            <th className="right">İşlem</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {showUser && (
                <td>
                  <div className="user-cell">
                    {row.avatar_url ? (
                      <img src={row.avatar_url} alt="" className="avatar small" loading="lazy" />
                    ) : (
                      <span className="avatar small placeholder">
                        {initials(row.username ?? row.display_name)}
                      </span>
                    )}
                    <div>
                      <Link className="strong-link" to={`/users/${row.user_id}`}>
                        @{row.username ?? '—'}
                      </Link>
                      <span className="cell-sub">{row.display_name ?? row.country_code ?? '—'}</span>
                    </div>
                  </div>
                </td>
              )}
              <td>
                {KIND_LABELS[row.kind]}
                {row.kind === 'crypto' && (
                  <span className="cell-sub">{cryptoPairLabel(row.crypto_asset, row.crypto_network)}</span>
                )}
              </td>
              <td>
                <InfoStatusBadge row={row} />
              </td>
              <td>
                <div className="info-tag-row">
                  {row.requested_fields.slice(0, 4).map((key) => (
                    <span key={key} className="info-tag">
                      {labelOf(row.field_catalog, key)}
                    </span>
                  ))}
                  {row.requested_fields.length > 4 && (
                    <span className="info-tag muted">+{row.requested_fields.length - 4}</span>
                  )}
                </div>
              </td>
              <td>
                {row.submission ? (
                  <span className="muted">
                    {formatDateTime(row.submission.submitted_at)}
                    {(row.submission_count ?? 0) > 1 ? ` · ${row.submission_count} gönderim` : ''}
                  </span>
                ) : (
                  <span className="muted">bekliyor</span>
                )}
                {row.document_count ? (
                  <small className="muted"> · {row.document_count} görsel</small>
                ) : null}
              </td>
              <td>{row.requested_by_username ? `@${row.requested_by_username}` : '—'}</td>
              <td>
                <span title={formatDateTime(row.created_at)}>{relativeTime(row.created_at)}</span>
                {row.due_at && (
                  <small className="muted">
                    {' '}
                    · son {formatDateTime(row.due_at)}
                  </small>
                )}
              </td>
              <td className="right">
                <button className="btn tiny" onClick={() => onOpen(row)}>
                  {row.submission ? 'Beyanı aç' : 'Talebi aç'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------- kullanıcı detayı kartı (modal bağlantılı) */

export function UserInfoRequests({
  userId,
  username,
  refreshKey = 0,
}: {
  userId: string;
  username: string;
  /** Başka bir karttan talep açıldığında listeyi tazelemek için sayacı arttır. */
  refreshKey?: number;
}) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('users.info_requests.manage');
  const query = useAsync(() => listInfoRequests({ userId, limit: 50 }), [userId, refreshKey]);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [maskedRow, setMaskedRow] = useState<InfoRequestRow | null>(null);

  return (
    <div>
      <div className="row gap wrap" style={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <span className="muted">
          {query.data ? `${query.data.total_count} talep` : ''}
          {query.data?.pending_count ? ` · ${query.data.pending_count} bekleyen` : ''}
        </span>
        <button className="btn tiny subtle" onClick={query.reload} disabled={query.loading}>
          Yenile
        </button>
        {canManage && (
          <button className="btn tiny primary" onClick={() => setCreating(true)}>
            <Icon name="plus" size={14} /> Yeni talep
          </button>
        )}
      </div>

      {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
      {query.loading && !query.data && <Loading label="Talepler yükleniyor…" />}
      {query.data && (
        <InfoRequestTable
          rows={query.data.rows}
          onOpen={(row) => (canManage ? setOpenId(row.id) : setMaskedRow(row))}
          emptyHint="Bu kullanıcıya açılmış kimlik veya banka talebi yok."
        />
      )}

      {creating && (
        <CreateInfoRequestModal
          userId={userId}
          username={username}
          onClose={() => setCreating(false)}
          onCreated={() => query.reload()}
        />
      )}
      {openId && (
        <InfoRequestDetailModal
          requestId={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => query.reload()}
        />
      )}
      {maskedRow && (
        <InfoRequestMaskedModal row={maskedRow} onClose={() => setMaskedRow(null)} />
      )}
    </div>
  );
}
