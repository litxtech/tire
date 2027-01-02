/**
 * Toplu bilgi / kripto ödeme adresi talebi gönderimi.
 *
 * Kadınlara, erkeklere, tüm uygun hesaplara veya tek tek seçilen kullanıcılara
 * aynı talep tek seferde açılır. Kripto talebinde varlık + ağ seçilir; yalnızca
 * `crypto_address` alanı istenir. Bekleyen talebi olan hesaplar sunucuda atlanır.
 */
import { useEffect, useMemo, useState } from 'react';
import { Icon } from './icons';
import {
  Badge,
  Chip,
  ErrorBox,
  Field,
  KeyValue,
  Loading,
  Modal,
  Note,
  Segmented,
} from './ui';
import { QUICK_FIELDS } from './InfoRequests';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import { initials } from '../lib/format';
import {
  CRYPTO_ASSET_OPTIONS,
  CRYPTO_NETWORK_OPTIONS,
  GROUP_LABELS,
  KIND_LABELS,
  SENSITIVE_KEYS,
  createInfoRequestBulk,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  fetchCatalog,
  fetchInfoRequestAudience,
  fieldLabel,
  searchInfoRequestTargets,
  type CryptoAssetKey,
  type CryptoNetworkKey,
  type InfoAudience,
  type InfoAudienceCounts,
  type InfoBulkCreateResult,
  type InfoCatalog,
  type InfoField,
  type InfoKind,
  type InfoTargetRow,
} from '../lib/infoRequests';

const MESSAGE_LIMIT = 600;
const DUE_PRESETS = [3, 7, 14, 30];

function forcedFieldFor(kind: InfoKind): string | null {
  if (kind === 'crypto') return 'crypto_address';
  if (kind === 'whatsapp') return 'whatsapp_number';
  return null;
}

function defaultsFor(kind: InfoKind, catalog: InfoCatalog | null): string[] {
  const forced = forcedFieldFor(kind);
  if (forced) return [forced];
  const list = catalog?.[kind] ?? [];
  const wanted = new Set([
    ...(QUICK_FIELDS[kind] ?? []),
    ...list.filter((field) => field.required).map((field) => field.key),
  ]);
  return list.filter((field) => wanted.has(field.key)).map((field) => field.key);
}

function fullNameOf(row: InfoTargetRow): string {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
}

function genderText(row: InfoTargetRow): string {
  if (row.gender_group === 'female') return 'Kadın';
  if (row.gender_group === 'male') return 'Erkek';
  return 'Cinsiyet belirtilmedi';
}

export function InfoRequestCampaignModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (result: InfoBulkCreateResult) => void;
}) {
  const [kind, setKind] = useState<InfoKind>('crypto');
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAssetKey>('usdt');
  const [cryptoNetwork, setCryptoNetwork] = useState<CryptoNetworkKey>('tron');
  const [selected, setSelected] = useState<string[]>([]);
  const [audience, setAudience] = useState<InfoAudience>('all');
  const [search, setSearch] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<InfoTargetRow[]>([]);
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [requireDocuments, setRequireDocuments] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InfoBulkCreateResult | null>(null);

  const catalog = useAsync<InfoCatalog>(() => fetchCatalog(), []);
  const countsQuery = useAsync<InfoAudienceCounts>(() => fetchInfoRequestAudience(), []);
  const counts = countsQuery.data;

  const debouncedSearch = useDebouncedValue(search, 300);
  const trimmedSearch = debouncedSearch.trim();
  const targetsQuery = useAsync<InfoTargetRow[]>(
    () =>
      trimmedSearch.length >= 2
        ? searchInfoRequestTargets(trimmedSearch, 10, kind)
        : Promise.resolve([]),
    [trimmedSearch, kind],
  );

  const fields = useMemo(() => catalog.data?.[kind] ?? [], [catalog.data, kind]);
  const forcedField = forcedFieldFor(kind);

  // Katalog gecikmeli gelirse açılış türünün varsayılan alanlarını tamamla.
  useEffect(() => {
    if (!catalog.data || forcedField) return;
    setSelected((prev) => (prev.length ? prev : defaultsFor(kind, catalog.data)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.data, kind]);

  const groups = useMemo(() => {
    const map = new Map<string, InfoField[]>();
    for (const field of fields) {
      const list = map.get(field.group) ?? [];
      list.push(field);
      map.set(field.group, list);
    }
    return Array.from(map.entries());
  }, [fields]);

  const selectedKeys = useMemo(() => new Set(selected), [selected]);
  const selectedIds = useMemo(
    () => new Set(selectedUsers.map((user) => user.user_id)),
    [selectedUsers],
  );

  function countFor(choice: InfoAudience): number | null {
    if (choice === 'selected') return selectedUsers.length;
    if (!counts) return null;
    if (choice === 'all') return counts.total;
    return counts[choice];
  }

  function audienceLabel(choice: InfoAudience): string {
    switch (choice) {
      case 'female':
        return 'Kadınlar';
      case 'male':
        return 'Erkekler';
      case 'selected':
        return 'Seçilen kullanıcılar';
      default:
        return 'Tüm uygun hesaplar';
    }
  }

  function targetSummary(choice: InfoAudience = audience): string {
    const total = countFor(choice);
    const suffix = total === null ? '' : ` (${total} kişi)`;
    return `${audienceLabel(choice)}${suffix}`;
  }

  function switchKind(next: InfoKind) {
    if (next === kind) return;
    setKind(next);
    setSelected(defaultsFor(next, catalog.data));
    setSelectedUsers([]);
    setRequireDocuments(false);
    setError(null);
    setConfirming(false);
  }

  function toggleField(key: string) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  function addTarget(row: InfoTargetRow) {
    if (row.pending || selectedIds.has(row.user_id)) return;
    setSelectedUsers((prev) => [...prev, row]);
    setError(null);
  }

  function removeTarget(userId: string) {
    setSelectedUsers((prev) => prev.filter((user) => user.user_id !== userId));
  }

  const requiredMissing = fields.filter(
    (field) => field.required && !selectedKeys.has(field.key),
  );
  const dueNumber = dueDays.trim() ? Number(dueDays) : null;
  const dueValid =
    dueNumber === null || (Number.isInteger(dueNumber) && dueNumber >= 1 && dueNumber <= 365);
  const fieldsReady = forcedField
    ? true
    : !catalog.loading && selected.length > 0 && requiredMissing.length === 0;
  const cryptoReady = kind !== 'crypto' || Boolean(cryptoAsset && cryptoNetwork);
  const targetCount = countFor(audience);
  const targetsReady =
    audience === 'selected' ? selectedUsers.length > 0 : targetCount === null || targetCount > 0;
  const canSubmit = !busy && fieldsReady && cryptoReady && targetsReady && dueValid;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const created = await createInfoRequestBulk({
        kind,
        fields: forcedField ? [forcedField] : selected,
        message: message.trim() || null,
        dueDays: dueNumber,
        requireDocuments: kind === 'identity' ? requireDocuments : false,
        cryptoAsset: kind === 'crypto' ? cryptoAsset : null,
        cryptoNetwork: kind === 'crypto' ? cryptoNetwork : null,
        audience: audience === 'selected' ? 'selected' : 'all',
        gender: audience === 'female' || audience === 'male' ? audience : 'all',
        userIds: audience === 'selected' ? selectedUsers.map((user) => user.user_id) : undefined,
      });
      setResult(created);
      setConfirming(false);
      onCreated(created);
    } catch (err) {
      setError(friendlyError(err));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  function resetForAnother() {
    setResult(null);
    setMessage('');
    setSelectedUsers([]);
    setSearch('');
    setConfirming(false);
    setError(null);
  }

  const cryptoPair =
    kind === 'crypto'
      ? `${cryptoAssetLabel(cryptoAsset)} · ${cryptoNetworkLabel(cryptoNetwork)}`
      : '';

  const footer = result ? (
    <div className="row gap end">
      <button className="btn subtle" onClick={onClose} disabled={busy}>
        Kapat
      </button>
      <button className="btn primary" onClick={resetForAnother} disabled={busy}>
        Yeni talep gönder
      </button>
    </div>
  ) : confirming ? (
    <div className="row gap end">
      <span className="muted">
        <strong>{targetSummary()}</strong> hedefine {KIND_LABELS[kind].toLocaleLowerCase('tr')}{' '}
        talebi gönderilecek. Onaylıyor musun?
      </span>
      <button className="btn subtle" onClick={() => setConfirming(false)} disabled={busy}>
        Vazgeç
      </button>
      <button className="btn primary" onClick={() => void submit()} disabled={busy || !canSubmit}>
        {busy ? 'Gönderiliyor…' : 'Evet, gönder'}
      </button>
    </div>
  ) : (
    <div className="row gap end">
      <span className="muted">
        Hedef: {targetSummary()}
        {kind === 'crypto'
          ? ` · ${cryptoPair}`
          : kind === 'whatsapp'
            ? ' · WhatsApp numarası'
            : ''}
      </span>
      <button className="btn subtle" onClick={onClose} disabled={busy}>
        Vazgeç
      </button>
      <button
        className="btn primary"
        onClick={() => setConfirming(true)}
        disabled={!canSubmit}
      >
        Talebi gönder
      </button>
    </div>
  );

  return (
    <Modal
      open
      wide
      title="Toplu talep gönder"
      subtitle="Kadınlara, erkeklere, tüm uygun hesaplara veya tek tek seçtiğin kullanıcılara aynı talebi tek seferde aç."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={footer}
    >
      {result ? (
        <>
          <Note
            tone={result.created > 0 ? 'info' : 'warning'}
            title={result.created > 0 ? 'Talepler oluşturuldu' : 'Yeni talep oluşturulmadı'}
          >
            {result.created > 0
              ? `${result.created} kullanıcıya ${KIND_LABELS[kind].toLocaleLowerCase('tr')} talebi gönderildi. Uygulama içi kart ve bildirim anında düşer.`
              : 'Hedef kitledeki kullanıcılarda bu tür için bekleyen talep zaten var. Yeni talep açılmadı.'}
          </Note>
          <KeyValue
            rows={[
              ['Talep türü', KIND_LABELS[kind]],
              ...(kind === 'crypto'
                ? ([
                    ['Varlık', cryptoAssetLabel(cryptoAsset)],
                    ['Ağ', cryptoNetworkLabel(cryptoNetwork)],
                  ] as [string, string][])
                : []),
              ['Hedef kitle', audienceLabel(audience)],
              ['Yeni talep', String(result.created)],
              ['Zaten bekleyen', String(result.skipped_pending)],
              ['Hesap bulunamadı', String(result.skipped_missing)],
              ['Ulaşılan kayıt', String(result.total)],
            ]}
          />
          {result.skipped_pending > 0 && (
            <Note tone="info">
              {result.skipped_pending} kullanıcının aynı türde bekleyen talebi olduğu için atlandı.
              Onlara yeni talep açmak için önce mevcut talebi iptal et veya liste ekranından takip et.
            </Note>
          )}
        </>
      ) : (
        <>
          <div className="row gap wrap" style={{ marginBottom: 12 }}>
            <div>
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
          </div>

          {kind === 'crypto' ? (
            <div style={{ marginBottom: 14 }}>
              <Field
                label="Kripto varlık"
                hint="Kullanıcının göndereceği adres bu varlığa ait olmalı."
              >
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
                Her hedefin ekranına <strong>{cryptoPair}</strong> ödeme adresi kartı düşer ve
                bildirim gönderilir. Kullanıcı “Sonra” derse kart o oturumda gizlenir; bildirime
                tekrar dokunduğunda talep formu kendiliğinden açılır. Yalnızca ödeme adresi
                istenir; adres biçimi ve ağ uyumu sunucuda yeniden doğrulanır. Gönderilen adresler
                yönetici rehberinde toplanır.
              </Note>
            </div>
          ) : kind === 'whatsapp' ? (
            <div style={{ marginBottom: 14 }}>
              <Note tone="info" title="Kullanıcı ne görecek">
                Her hedefin ekranına <strong>WhatsApp numarası</strong> kartı düşer ve bildirim
                gönderilir. Kullanıcı “Sonra” derse kart o oturumda gizlenir; bildirime tekrar
                dokunduğunda talep formu kendiliğinden açılır. Yalnızca <code>whatsapp_number</code>{' '}
                alanı istenir; numara ülke koduyla 8–15 rakam olarak sunucuda doğrulanır ve bilgi
                defterine kaydedilmez. Gönderilen numaralar yönetici rehberinde toplanır.
              </Note>
            </div>
          ) : (
            <div style={{ marginBottom: 14 }}>
              {catalog.error && (
                <ErrorBox error={catalog.error} onRetry={catalog.reload} />
              )}
              {catalog.loading && !catalog.data && (
                <Loading label="Alan kataloğu yükleniyor…" />
              )}
              {catalog.data && (
                <>
                  <div className="row gap wrap" style={{ marginBottom: 12 }}>
                    <Chip onClick={() => setSelected(fields.map((field) => field.key))}>
                      Tümünü seç
                    </Chip>
                    <Chip
                      onClick={() =>
                        setSelected(
                          fields.filter((field) => field.required).map((field) => field.key),
                        )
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
                            <input
                              type="checkbox"
                              checked={selectedKeys.has(field.key)}
                              onChange={() => toggleField(field.key)}
                            />
                            <span>
                              {fieldLabel(field)}
                              {field.required && <em className="req"> *</em>}
                              {SENSITIVE_KEYS.has(field.key) && (
                                <Badge tone="slate">hassas</Badge>
                              )}
                            </span>
                          </label>
                        ))}
                      </div>
                    </section>
                  ))}
                </>
              )}
            </div>
          )}

          <Field
            label="Kime gönderilsin?"
            hint="Yalnızca aktif, satıcı veya resmî hesap olmayan uygun hesaplar sayılır. Kadın/erkek grupları profil cinsiyetine göre belirlenir."
          >
            {countsQuery.error && (
              <ErrorBox error={countsQuery.error} onRetry={countsQuery.reload} />
            )}
            <div className="row gap wrap">
              <Chip
                active={audience === 'all'}
                count={countFor('all') ?? '…'}
                onClick={() => setAudience('all')}
              >
                Tüm uygun hesaplar
              </Chip>
              <Chip
                active={audience === 'female'}
                count={countFor('female') ?? '…'}
                onClick={() => setAudience('female')}
              >
                Kadınlar
              </Chip>
              <Chip
                active={audience === 'male'}
                count={countFor('male') ?? '…'}
                onClick={() => setAudience('male')}
              >
                Erkekler
              </Chip>
              <Chip
                active={audience === 'selected'}
                count={selectedUsers.length || undefined}
                onClick={() => setAudience('selected')}
              >
                Tek tek seç
              </Chip>
            </div>
          </Field>

          {audience !== 'selected' && targetCount === 0 && (
            <Note tone="warning">
              Bu kitlede şu an uygun hesap yok. Farklı bir hedef seç veya tek tek kullanıcı ara.
            </Note>
          )}

          {audience === 'selected' && (
            <div style={{ marginBottom: 14 }}>
              <Field
                label="Kullanıcı ara"
                hint="Kullanıcı adı, ad veya soyad ile ara (en az 2 karakter)."
              >
                <label className="search-box">
                  <Icon name="search" size={16} />
                  <input
                    autoFocus
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="örn. ayse veya @aysef"
                  />
                  {search && (
                    <button
                      type="button"
                      className="icon-btn sm"
                      aria-label="Aramayı temizle"
                      onClick={() => setSearch('')}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </label>
              </Field>

              {trimmedSearch.length < 2 && (
                <p className="muted" style={{ margin: '8px 0 0' }}>
                  Seçmek istediğin kişiyi bulmak için en az 2 karakter yaz.
                </p>
              )}
              {targetsQuery.error && (
                <ErrorBox error={targetsQuery.error} onRetry={targetsQuery.reload} />
              )}
              {trimmedSearch.length >= 2 && targetsQuery.loading && !targetsQuery.data && (
                <Loading label="Kullanıcılar aranıyor…" />
              )}
              {trimmedSearch.length >= 2 &&
                targetsQuery.data &&
                !targetsQuery.data.length &&
                !targetsQuery.loading && (
                  <p className="muted" style={{ margin: '8px 0 0' }}>
                    Eşleşen uygun kullanıcı yok. Satıcı, resmî hesap ve pasif hesaplar listelenmez.
                  </p>
                )}

              {trimmedSearch.length >= 2 && targetsQuery.data && targetsQuery.data.length > 0 && (
                <div className="picker-list">
                  {targetsQuery.data.map((row) => {
                    const added = selectedIds.has(row.user_id);
                    const name = fullNameOf(row);
                    const blocked = row.pending || added;
                    return (
                      <button
                        key={row.user_id}
                        type="button"
                        className="picker-row"
                        disabled={blocked}
                        style={blocked ? { opacity: row.pending ? 0.78 : 0.6, cursor: 'default' } : undefined}
                        onClick={() => addTarget(row)}
                      >
                        {row.avatar_url ? (
                          <img
                            src={row.avatar_url}
                            alt=""
                            className="avatar small"
                            loading="lazy"
                          />
                        ) : (
                          <span className="avatar small placeholder">
                            {initials(row.username)}
                          </span>
                        )}
                        <span>
                          <strong>@{row.username}</strong>
                          <small className="muted">
                            {name ? `${name} · ` : ''}
                            {row.country_code ?? '—'} · {genderText(row)}
                          </small>
                        </span>
                        <span
                          style={{
                            marginLeft: 'auto',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {row.pending ? (
                            <Badge tone="amber">
                              {kind === 'whatsapp'
                                ? 'bekleyen WhatsApp talebi var'
                                : kind === 'crypto'
                                  ? 'bekleyen kripto talebi var'
                                  : `bekleyen ${KIND_LABELS[kind].toLocaleLowerCase('tr')} talebi var`}
                            </Badge>
                          ) : added ? (
                            <Badge tone="green">seçildi</Badge>
                          ) : (
                            <Icon name="plus" size={16} />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedUsers.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <Field
                    label={`Seçilen kullanıcılar (${selectedUsers.length})`}
                    hint="Kaldırmak için isme dokun. Tek tek seçimde bekleyen talebi olanlar sunucuda atlanır."
                  >
                    <div className="row gap wrap">
                      {selectedUsers.map((user) => (
                        <Chip
                          key={user.user_id}
                          active
                          title="Listeden kaldır"
                          onClick={() => removeTarget(user.user_id)}
                        >
                          @{user.username} ×
                        </Chip>
                      ))}
                    </div>
                  </Field>
                </div>
              )}

              {selectedUsers.length === 0 && (
                <Note tone="warning">
                  Tek tek gönderim için en az bir kullanıcı seçmelisin.
                </Note>
              )}
            </div>
          )}

          <Field
            label="Kullanıcıya not"
            hint={`${message.length}/${MESSAGE_LIMIT} karakter · uygulama bildiriminin içinde ve kartta görünür`}
          >
            <textarea
              rows={3}
              maxLength={MESSAGE_LIMIT}
              value={message}
              placeholder={
                kind === 'whatsapp'
                  ? 'Örn: Seninle WhatsApp üzerinden iletişime geçebilmemiz için numaranı paylaşır mısın?'
                  : 'Örn: Ödemeni gönderebilmemiz için USDT TRON adresini iletmen gerekiyor.'
              }
              onChange={(event) => setMessage(event.target.value)}
            />
          </Field>

          <Field
            label="Son gün"
            hint={
              dueValid
                ? 'Boş bırakılırsa süre verilmez; sunucu 1–365 gün kabul eder.'
                : 'Son gün 1 ile 365 arasında bir tam sayı olmalıdır.'
            }
          >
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
                <Chip
                  key={days}
                  active={dueDays === String(days)}
                  onClick={() => setDueDays(String(days))}
                >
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
              <span>
                Kimlik belgesi de yükleme istensin (kullanıcı mevcut KYC akışına yönlendirilir)
              </span>
            </label>
          )}

          <Note tone="warning" title="Veri güvenliği">
            {kind === 'crypto'
              ? 'Kripto talebinde yalnızca ödeme adresi istenir; adres bilgi defterine kaydedilmez.'
              : kind === 'whatsapp'
                ? 'WhatsApp talebinde yalnızca ülke kodlu numara istenir; numara bilgi defterine kaydedilmez.'
                : kind === 'bank'
                  ? 'Banka bilgisi talebinde belge istenmez.'
                  : 'Kimlik talebinde belge isteği isteğe bağlıdır.'}{' '}
            Beyanlar değiştirilemez kayıt olarak durur. Toplu gönderimde aynı türde bekleyen
            talebi olan kullanıcılar atlanır; işlem denetim kaydına yazılır.
          </Note>

          {!fieldsReady && !forcedField && catalog.data && (
            <Note tone="warning">
              {selected.length === 0
                ? 'Göndermek için en az bir alan seçmelisin.'
                : `Zorunlu alanlar eksik: ${requiredMissing
                    .map((field) => fieldLabel(field))
                    .join(', ')}`}
            </Note>
          )}

          {error && <div className="alert error">{error}</div>}
        </>
      )}
    </Modal>
  );
}
