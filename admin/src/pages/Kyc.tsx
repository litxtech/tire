import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDate, formatDateTime, shortId } from '../lib/format';
import { KYC_STATUS_OPTIONS, ageStatus, documentKind, kycStatus } from '../lib/labels';
import { supabase } from '../lib/supabase';
import type { Paged } from '../lib/types';

interface KycRow {
  user_id: string;
  username: string;
  country_code: string | null;
  status: string;
  gender: string | null;
  profile_gender: string | null;
  identity_verified: boolean | null;
  provider: string | null;
  provider_reference: string | null;
  decision_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  document_count: number;
}

interface KycDetail {
  review: {
    user_id: string;
    username: string;
    country_code: string | null;
    created_at: string;
    status: string | null;
    gender: string | null;
    profile_gender: string | null;
    identity_verified: boolean | null;
    provider: string | null;
    provider_reference: string | null;
    decision_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    age_status: string | null;
    email: string | null;
  };
  documents: {
    id: string;
    kind: string;
    storage_path: string;
    mime_type: string;
    size_bytes: number;
    uploaded_at: string;
  }[];
}

interface AdminUserPick {
  id: string;
  username: string;
  public_id?: string | number | null;
  full_name?: string | null;
  email?: string | null;
  kyc_status?: string | null;
}

const LIMIT = 25;

function genderLabel(value: string | null | undefined): string {
  if (value === 'female') return 'Kadın';
  if (value === 'male') return 'Erkek';
  if (value === 'other') return 'Diğer';
  return '—';
}

export function Kyc() {
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualUser, setManualUser] = useState<AdminUserPick | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const canSearchUsers = hasPermission('users.view');
  const canReview = hasPermission('kyc.review');
  const { data, loading, error, reload } = useAsync<Paged<KycRow>>(
    () =>
      rpc('admin_list_kyc', {
        p_status: status || null,
        p_search: debounced || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, offset],
  );
  const userSearch = useAsync<Paged<AdminUserPick>>(
    () =>
      term.length < 2 || !canSearchUsers
        ? Promise.resolve({ rows: [], total: 0, limit: 8, offset: 0 })
        : rpc<Paged<AdminUserPick>>('admin_list_users', {
            p_search: term,
            p_limit: 8,
            p_offset: 0,
          }),
    [term, canSearchUsers],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const canManual = canReview && canSearchUsers;
  const openManual = (user: AdminUserPick | null = null) => {
    setNotice(null);
    setManualUser(user);
    setManualOpen(true);
  };

  return (
    <>
      <PageHeader
        title="KYC Yönetimi"
        subtitle="Kimlik belgeleri özel depoda tutulur; yalnızca 60 saniyelik imzalı bağlantıyla görüntülenir."
        actions={
          canManual ? (
            <button className="btn primary" onClick={() => openManual()}>
              Manuel doğrulama
            </button>
          ) : undefined
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="Gizlilik" tone="info">
        Belgeler herkese açık URL ile paylaşılmaz. Bağlantılar kısa sürelidir ve görüntüleme işlemi
        denetim kaydına yazılır. Görüşme sesi/görüntüsü bu panelde yoktur.
      </InfoBanner>

      {term.length >= 2 && canSearchUsers && (
        <Card padded={false}>
          <div className="pad">
            <h3>Kullanıcı arama</h3>
            <p className="muted small">“{term}” için eşleşen hesaplar</p>
          </div>
          {userSearch.error && (
            <div className="pad">
              <ErrorBox error={userSearch.error} onRetry={userSearch.reload} />
            </div>
          )}
          {userSearch.loading && !userSearch.data && <Loading label="Kullanıcılar aranıyor…" />}
          {userSearch.data && userSearch.data.rows.length === 0 && !userSearch.loading && (
            <Empty title="Kullanıcı bulunamadı" hint="Farklı bir ad, kullanıcı adı, e-posta veya hesap no deneyin." />
          )}
          {userSearch.data && userSearch.data.rows.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Hesap no</th>
                    <th>KYC durumu</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {userSearch.data.rows.map((row) => {
                    const meta = kycStatus(row.kyc_status);
                    return (
                      <tr key={row.id}>
                        <td>
                          <Link to={`/users/${row.id}`}>@{row.username}</Link>
                          {row.full_name && <small className="block muted">{row.full_name}</small>}
                          {row.email && <small className="block muted">{row.email}</small>}
                        </td>
                        <td className="mono">
                          {row.public_id ? String(row.public_id) : shortId(row.id)}
                        </td>
                        <td>
                          {row.kyc_status ? (
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                          ) : (
                            <span className="muted">KYC kaydı yok</span>
                          )}
                        </td>
                        <td className="right">
                          {row.kyc_status === 'verified' ? (
                            <Badge tone="green">Kimlik doğrulandı</Badge>
                          ) : (
                            <div className="row gap end">
                              {row.kyc_status && hasPermission('kyc.view') && (
                                <button className="btn tiny" onClick={() => setSelected(row.id)}>
                                  Belgeleri incele
                                </button>
                              )}
                              {canReview && (
                                <button className="btn tiny primary" onClick={() => openManual(row)}>
                                  Manuel doğrula
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı, ad, e-posta, hesap no veya ID…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            {KYC_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Ülke</th>
                    <th>Durum</th>
                    <th>Cinsiyet</th>
                    <th>Belge</th>
                    <th>Sağlayıcı</th>
                    <th>Gönderim</th>
                    <th>İnceleme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = kycStatus(row.status);
                    return (
                      <tr key={row.user_id}>
                        <td>
                          <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                          <small className="block mono muted">{shortId(row.user_id)}</small>
                        </td>
                        <td>{row.country_code ?? '—'}</td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>{genderLabel(row.gender ?? row.profile_gender)}</td>
                        <td>{row.document_count}</td>
                        <td>{row.provider ?? '—'}</td>
                        <td>{formatDateTime(row.submitted_at)}</td>
                        <td>{formatDateTime(row.reviewed_at)}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelected(row.user_id)}>
                            İncele
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="KYC başvurusu yok" hint="Seçilen durumda kayıt bulunamadı." />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && (
        <KycModal
          userId={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            reload();
            userSearch.reload();
          }}
        />
      )}

      {manualOpen && (
        <ManualKycModal
          key={manualUser?.id ?? 'manual'}
          initialUser={manualUser}
          onClose={() => {
            setManualOpen(false);
            setManualUser(null);
          }}
          onDone={(message) => {
            setManualOpen(false);
            setManualUser(null);
            setNotice(message);
            reload();
            userSearch.reload();
          }}
        />
      )}
    </>
  );
}

function ManualKycModal({
  initialUser = null,
  onClose,
  onDone,
}: {
  initialUser?: AdminUserPick | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminUserPick | null>(initialUser);
  const [reason, setReason] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const users = useAsync<Paged<AdminUserPick>>(
    () =>
      term.length < 2
        ? Promise.resolve({ rows: [], total: 0, limit: 8, offset: 0 })
        : rpc<Paged<AdminUserPick>>('admin_list_users', {
            p_search: term,
            p_limit: 8,
            p_offset: 0,
          }),
    [term],
  );

  async function submit() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_review_kyc_verification', {
        p_user_id: selected.id,
        p_status: 'verified',
        p_reason: reason.trim() || 'Manuel doğrulama',
        p_provider_reference: providerRef.trim() || null,
      });
      onDone(`@${selected.username} kimliği manuel olarak doğrulandı.`);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Manuel kimlik doğrulama"
      subtitle="Belge veya kullanıcı bilgisi olmadan kullanıcıyı doğrula."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button
            className="btn primary"
            onClick={() => void submit()}
            disabled={!selected || busy}
          >
            {busy ? 'Doğrulanıyor…' : 'Kimliği doğrula'}
          </button>
        </div>
      }
    >
      <div className="stack">
        <InfoBanner title="Belge gerekmez" tone="info">
          Belge veya kullanıcı bilgisi olmadan doğrulama yapılır. Doğrulama profildeki kimlik tikini
          açar, kullanıcıya doğrulama bildirimi gönderir ve denetim kaydına yazılır. Boş not
          bırakılırsa denetim kaydına “Manuel doğrulama” yazılır.
        </InfoBanner>

        {selected ? (
          <>
            <KeyValue
              rows={[
                ['Kullanıcı', `@${selected.username}`],
                ['Ad soyad', selected.full_name ?? '—'],
                ['E-posta', selected.email ?? 'Gizli (yetki yok)'],
                [
                  'Hesap no',
                  <span className="mono">
                    {selected.public_id ? String(selected.public_id) : shortId(selected.id)}
                  </span>,
                ],
                ['Hesap ID', <span className="mono">{shortId(selected.id)}</span>],
                [
                  'KYC durumu',
                  <Badge tone={kycStatus(selected.kyc_status).tone}>
                    {kycStatus(selected.kyc_status).label}
                  </Badge>,
                ],
              ]}
            />
            <div>
              <button
                className="btn small subtle"
                disabled={busy}
                onClick={() => {
                  setSelected(null);
                  setError(null);
                }}
              >
                Kullanıcıyı değiştir
              </button>
            </div>
            <p className="muted small">
              Cinsiyet, varsa KYC kaydından yoksa profil cinsiyetinden alınır.
            </p>
            <Field
              label="Doğrulama notu (isteğe bağlı)"
              hint="Denetim kaydına yazılır."
            >
              <textarea
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Örn. Görüşme veya ek kontrol ile doğrulandı…"
              />
            </Field>
            <Field label="Sağlayıcı / kaynak referansı" hint="İsteğe bağlı.">
              <input
                value={providerRef}
                onChange={(event) => setProviderRef(event.target.value)}
                placeholder="Örn. MANUEL-2026-001"
              />
            </Field>
          </>
        ) : (
          <>
            <Field
              label="Kullanıcı ara"
              required
              hint="En az 2 karakter: kullanıcı adı, ad, e-posta veya hesap no."
            >
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Kullanıcı adı, ad, e-posta veya hesap no…"
                autoFocus
              />
            </Field>
            {search.trim().length > 0 && search.trim().length < 2 && (
              <p className="muted small">Aramak için en az 2 karakter yazın.</p>
            )}
            {users.loading && !users.data && <Loading label="Kullanıcılar aranıyor…" />}
            {users.error && (
              <div className="alert error">{friendlyError(users.error)}</div>
            )}
            {users.data && users.data.rows.length > 0 && (
              <div className="stack" style={{ gap: 8 }}>
                {users.data.rows.map((row) => {
                  const meta = kycStatus(row.kyc_status);
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className="btn subtle"
                      style={{ justifyContent: 'space-between' }}
                      disabled={row.kyc_status === 'verified'}
                      onClick={() => {
                        setSelected(row);
                        setError(null);
                      }}
                    >
                      <span>
                        @{row.username}
                        {row.public_id ? ` · No ${row.public_id}` : ''}
                        {row.full_name ? ` · ${row.full_name}` : ''}
                        {row.email ? ` · ${row.email}` : ''}
                      </span>
                      <Badge tone={meta.tone}>KYC: {meta.label}</Badge>
                    </button>
                  );
                })}
              </div>
            )}
            {term.length >= 2 && users.data && !users.loading && users.data.rows.length === 0 && (
              <p className="muted">Kullanıcı bulunamadı.</p>
            )}
          </>
        )}

        {error && <div className="alert error">{error}</div>}
      </div>
    </Modal>
  );
}

function KycModal({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const canReview = hasPermission('kyc.review');
  const { data, loading, error, reload } = useAsync<KycDetail>(
    () => rpc('admin_get_kyc', { p_user_id: userId }),
    [userId],
  );
  const [signed, setSigned] = useState<Record<string, { url: string; expiresAt: number }>>({});
  const [urlError, setUrlError] = useState<string | null>(null);
  const [decision, setDecision] = useState('');
  const [reason, setReason] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function openDocument(path: string) {
    setUrlError(null);
    const { data: result, error: signError } = await supabase.storage
      .from('kyc-documents')
      .createSignedUrl(path, 60);
    if (signError || !result) {
      setUrlError(signError?.message ?? 'İmzalı bağlantı oluşturulamadı.');
      return;
    }
    setSigned((prev) => ({ ...prev, [path]: { url: result.signedUrl, expiresAt: Date.now() + 60_000 } }));
    window.open(result.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function review() {
    if (!decision) {
      setActionError('Karar seçin.');
      return;
    }
    if (decision !== 'verified' && reason.trim().length < 3) {
      setActionError('Doğrulama dışındaki kararlar için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_review_kyc_verification', {
        p_user_id: userId,
        p_status: decision,
        p_reason: reason.trim() || null,
        p_provider_reference: providerRef.trim() || null,
      });
      setNotice('KYC kararı kaydedildi ve denetim kaydına yazıldı.');
      setDecision('');
      setReason('');
      setProviderRef('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      wide
      title={data ? `KYC · @${data.review.username}` : 'KYC incelemesi'}
      subtitle="Belgeler yalnızca talep üzerine, 60 saniyelik bağlantıyla açılır."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Kullanıcı', <Link to={`/users/${data.review.user_id}`} onClick={onClose}>@{data.review.username}</Link>],
              ['E-posta', data.review.email ?? <span className="muted">görüntüleme yetkisi yok</span>],
              ['Ülke', data.review.country_code ?? '—'],
              ['Hesap oluşturma', formatDate(data.review.created_at)],
              [
                'KYC durumu',
                <Badge tone={kycStatus(data.review.status).tone}>{kycStatus(data.review.status).label}</Badge>,
              ],
              ['Cinsiyet', genderLabel(data.review.gender ?? data.review.profile_gender)],
              [
                'Kimlik tiki',
                data.review.identity_verified ? (
                  <Badge tone="green">Doğrulanmış</Badge>
                ) : (
                  <span className="muted">yok</span>
                ),
              ],
              [
                'Yaş durumu',
                <Badge tone={ageStatus(data.review.age_status).tone}>{ageStatus(data.review.age_status).label}</Badge>,
              ],
              ['Sağlayıcı', data.review.provider ?? '—'],
              ['Sağlayıcı referansı', data.review.provider_reference ?? '—'],
              ['Mevcut not', data.review.decision_reason ?? '—'],
              ['Gönderim', formatDateTime(data.review.submitted_at)],
              ['İnceleme', formatDateTime(data.review.reviewed_at)],
            ]}
          />

          <div>
            <h3>Belgeler</h3>
            {urlError && <div className="alert error">{urlError}</div>}
            {data.documents.length === 0 ? (
              <p className="muted">Yüklenmiş belge yok.</p>
            ) : (
              <ul className="doc-list">
                {data.documents.map((doc) => {
                  const meta = documentKind(doc.kind);
                  const signedUrl = signed[doc.storage_path];
                  const valid = signedUrl && signedUrl.expiresAt > Date.now();
                  return (
                    <li key={doc.id}>
                      <div>
                        <strong>{meta.label}</strong>
                        <div className="muted small">
                          {doc.mime_type} · {(doc.size_bytes / 1024).toFixed(0)} KB ·{' '}
                          {formatDateTime(doc.uploaded_at)}
                        </div>
                        <div className="mono small muted">{doc.storage_path}</div>
                      </div>
                      <div className="row gap">
                        <button className="btn small" onClick={() => void openDocument(doc.storage_path)}>
                          Bağlantı oluştur & aç
                        </button>
                        {valid && (
                          <a className="btn tiny subtle" href={signedUrl.url} target="_blank" rel="noreferrer">
                            Açık bağlantı
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {canReview ? (
            <div className="sub-block bordered">
              <h3>Karar</h3>
              <p className="muted small">
                Karar gerekçesiyle birlikte denetim kaydına yazılır. Belgeleri yalnızca yetkiniz
                çerçevesinde inceleyin.
              </p>
              <div className="form-grid two">
                <Field label="Yeni durum" required>
                  <select value={decision} onChange={(event) => setDecision(event.target.value)}>
                    <option value="">Seçin…</option>
                    {KYC_STATUS_OPTIONS.filter((option) => option.value !== 'required').map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Sağlayıcı referansı" hint="Varsa sağlayıcı karar referansı.">
                  <input value={providerRef} onChange={(event) => setProviderRef(event.target.value)} />
                </Field>
              </div>
              <Field label="Gerekçe / not" hint="Doğrulama dışındaki kararlar için zorunlu.">
                <textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <button className="btn primary" onClick={review} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'Kararı kaydet'}
              </button>
            </div>
          ) : (
            <InfoBanner tone="info">KYC kararı verme yetkiniz yok.</InfoBanner>
          )}
        </div>
      )}
    </Modal>
  );
}
