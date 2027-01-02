import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  Note,
  PageHeader,
  Pager,
  ReasonModal,
  Spinner,
  Stat,
  Tabs,
} from '../components/ui';
import { PublisherMessaging } from '../components/PublisherMessaging';
import { suggestUsers, type SuggestRow } from '../lib/command';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDate, formatDateTime, formatMoneyMinor, shortId } from '../lib/format';
import {
  PUBLISHER_PAYOUT_STATUS_OPTIONS,
  PUBLISHER_STATUS_OPTIONS,
  accountStatus,
  countryLabel,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  kycStatus,
  publisherPayoutStatus,
  publisherStatus,
} from '../lib/labels';
import { supabase } from '../lib/supabase';
import type { Paged } from '../lib/types';

const LIMIT = 25;
const PHOTO_BUCKET = 'publisher-photos';

interface PublisherRow {
  application_id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  status: string;
  country_code: string | null;
  contact_email: string | null;
  payout_asset: string | null;
  payout_network: string | null;
  payout_address_masked: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
  photo_count: number;
  available_minor: number;
  pending_minor: number;
  withdrawn_minor: number;
  awaiting_confirm: number;
  disputed: number;
  lifetime_paid_minor: number;
}

interface PublisherPayout {
  id: string;
  user_id?: string;
  username?: string;
  display_name?: string;
  amount_minor: number;
  currency: string | null;
  asset: string | null;
  network: string | null;
  address_masked: string | null;
  reference: string | null;
  status: string;
  note: string | null;
  sent_at: string | null;
  acknowledged_at: string | null;
  disputed_at: string | null;
  dispute_reason: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  withdrawal_id: string | null;
}

interface PublisherDetail {
  user_id: string;
  profile: Record<string, unknown> | null;
  account: {
    status: string | null;
    role: string | null;
    language: string | null;
    created_at: string | null;
  } | null;
  kyc: { status: string | null; reviewed_at: string | null } | null;
  agencies: { agency_id: string; agency_name: string; creator_status: string }[];
  wallet: {
    currency?: string;
    pending_minor?: number;
    available_minor?: number;
    withdrawn_minor?: number;
    updated_at?: string;
  } | null;
  stats: {
    minutes_30d?: number;
    calls_30d?: number;
    coins_30d?: number;
    answered_30d?: number;
    answer_rate_30d?: number;
  } | null;
  application: {
    id: string;
    status: string;
    country_code: string | null;
    contact_email: string | null;
    payout_asset: string | null;
    payout_network: string | null;
    payout_address: string | null;
    payout_address_masked: string | null;
    about: string | null;
    condition_version: string | null;
    accepted_conditions: string[] | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    decision_note: string | null;
  };
  conditions: { code: string; text_tr: string | null; text_en: string | null; required: boolean }[];
  photos: {
    id: string;
    storage_path: string;
    mime_type: string | null;
    size_bytes: number | null;
    ordinal: number;
    review_status: string;
    review_note: string | null;
  }[];
  payouts: PublisherPayout[];
}

interface PublisherSettings {
  applications_open: boolean;
  required_photos: number;
  condition_version: string | null;
  condition_count: number;
  updated_at: string | null;
}

/** Sunucudan düz jsonb gelen profil kayıtlarında güvenli metin okuma. */
function text(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key];
  if (value === null || value === undefined || value === '') return null;
  return String(value);
}

function newKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `pub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Sunucudan dönen oda durum etiketleri (`publisher_status_refresh` -> 'room'). */
const ROOM_STATE_LABELS: Record<string, string> = {
  added: 'gruba eklendi',
  revived: 'üyelik yeniden açıldı',
  existing: 'zaten gruptaydı',
  promoted: 'yetkisi yükseltildi',
  left: 'grupdan ayrıldı',
  not_member: 'grup üyeliği yoktu',
  skipped: 'değişiklik gerekmedi',
  banned: 'üyelik yasaklı',
  overflow: 'üye sınırına takıldı',
  room_unavailable: 'oda açılamadı',
  gender_blocked: 'erkek hesap — gruba eklenmedi',
};

const TABS = [
  { id: 'queue' as const, label: 'Başvurular' },
  { id: 'manual' as const, label: 'Elle Yayıncılık' },
  { id: 'payouts' as const, label: 'Ödeme Makbuzları' },
  { id: 'message' as const, label: 'Yayıncıya Mesaj' },
  { id: 'settings' as const, label: 'Program Ayarları' },
];

export function Publishers() {
  const [tab, setTab] = useTabParam(
    ['queue', 'manual', 'payouts', 'message', 'settings'] as const,
    'queue',
  );
  const [params, setParams] = useSearchParams();
  const userIdParam = params.get('user_id');
  const [selected, setSelected] = useState<string | null>(userIdParam);

  // Yönetici zilinden gelen bağlantı /publishers?user_id=… doğrudan başvuru
  // detayını açar; kapatınca sorgu parametresi temizlenir.
  useEffect(() => {
    if (userIdParam) setSelected(userIdParam);
  }, [userIdParam]);

  const closeDetail = () => {
    setSelected(null);
    if (params.get('user_id')) {
      const next = new URLSearchParams(params);
      next.delete('user_id');
      setParams(next, { replace: true });
    }
  };

  return (
    <>
      <PageHeader
        title="Sigo Yayıncıları"
        subtitle="Başvuruları inceleyin, onaylayın ve kazançlarını kripto cüzdana ödeyin."
      />

      <InfoBanner title="Gizlilik" tone="info">
        Yayıncı fotoğrafları ve cüzdan adresleri özel kovada durur; fotoğraflar yalnız 60 saniyelik
        imzalı bağlantıyla açılır. Ödeme, kullanıcının kazanç cüzdanındaki çekilebilir bakiyeden
        düşülür ve makbuza "geldi, gördüm" onayı ya da itiraz alınabilir.
      </InfoBanner>

      <PublishersRoomPanel />

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'queue' && <PublisherQueue onOpen={setSelected} />}
      {tab === 'manual' && <ManualPublisher onOpen={setSelected} />}
      {tab === 'payouts' && <PayoutLedger onOpen={setSelected} />}
      {tab === 'message' && <PublisherMessaging />}
      {tab === 'settings' && <ProgramSettings />}

      {selected && <PublisherModal userId={selected} onClose={closeDetail} />}
    </>
  );
}

/* ------------------------------------------------------------------ group */

interface PublishersRoom {
  conversation_id: string | null;
  title: string | null;
  avatar_url: string | null;
  member_count: number;
  admin_count: number;
  publisher_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  joined: boolean;
}

/**
 * "Sigo Yayıncılar" grubunun durumu. Oda sunucuda tek seferde kurulur ve her
 * yayıncılık kararında kendisini onarır (başlık, resim, ayarlar, sabitleme);
 * panel yalnız özeti gösterir, yazmak için sohbet inceleme ekranına bağlanır.
 */
function PublishersRoomPanel() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('publishers.manage');
  const { data, loading, error, reload } = useAsync<PublishersRoom>(
    () => rpc('admin_publishers_room'),
    [],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [addModerator, setAddModerator] = useState(false);

  if (loading && !data) return <Loading label="Yayıncı grubu yükleniyor…" />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data?.conversation_id) {
    return (
      <InfoBanner tone="info">
        Yayıncı grubu henüz kurulmamış; ilk onanan veya elle atanan yayıncıda “Sigo Yayıncılar” odası
        otomatik oluşur.
      </InfoBanner>
    );
  }

  return (
    <Card
      title={data.title ?? 'Sigo Yayıncılar'}
      subtitle="Onaylı ve elle atanan her yayıncı otomatik eklenir. Oda kullanıcının mesaj listesinde üstte sabit durur; bildirimleri sessiz kanaldan ve kısa bir çalmayla gelir."
      actions={
        <>
          {canManage && (
            <button
              className="btn small primary"
              onClick={() => {
                setNotice(null);
                setAddModerator(true);
              }}
            >
              Yetkili moderatör ekle
            </button>
          )}
          <Link className="btn small" to={`/chats?conversation=${data.conversation_id}`}>
            Sohbeti incele
          </Link>
          <button className="btn small subtle" onClick={reload}>
            Yenile
          </button>
        </>
      }
    >
      {notice && <div className="alert success">{notice}</div>}
      <KeyValue
        rows={[
          ['Üye', `${data.member_count ?? 0} kişi`],
          ['Yönetici/lider', `${data.admin_count ?? 0} kişi`],
          ['Yayıncı bayraklı hesap', `${data.publisher_count ?? 0} hesap`],
          [
            'Son mesaj',
            data.last_message_at
              ? `${formatDateTime(data.last_message_at)} · ${data.last_message_preview ?? ''}`.slice(0, 120)
              : 'Henüz mesaj yok',
          ],
          ['Üyeliğin', data.joined ? 'Bu gruptasın' : 'Yönetici kadrosuna ekleneceksin'],
          ['Oda kimliği', <CopyText value={data.conversation_id} />],
        ]}
      />
      {addModerator && (
        <PublishersModeratorModal
          onClose={() => setAddModerator(false)}
          onDone={(message) => {
            setAddModerator(false);
            setNotice(message);
            reload();
          }}
        />
      )}
    </Card>
  );
}

/**
 * Dışarıdan yetkili (moderatör) ekleme: yayıncı olmayan bir hesap aranır,
 * oda rolü 'admin' yapılır ve gruba tanıtım mesajı yazılır. Sunucu tarafı
 * `admin_publishers_room_add_moderator` hem üyeliği hem mesajı tek çağrıda
 * atomik olarak kaydeder; dışarıdan seçilen erkek hesap da oda içinde etkin
 * moderatör olduğu için grup kurallarından muaftır.
 */
function PublishersModeratorModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const { data, loading } = useAsync<{ rows: SuggestRow[] }>(
    () => (term.length < 2 ? Promise.resolve({ rows: [] }) : suggestUsers(term, 15)),
    [term],
  );
  const [selected, setSelected] = useState<SuggestRow | null>(null);
  const [intro, setIntro] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  function pick(user: SuggestRow) {
    setSelected(user);
    setActionError(null);
    setIntro((prev) => {
      if (prev.trim()) return prev;
      const handle = user.username ? `@${user.username}` : `@${shortId(user.user_id)}`;
      return `${handle} — Sigo Yayıncılar grubunun yeni yetkili moderatörü. Soru, öneri ve taleplerinizi kendisine iletebilirsiniz.`;
    });
  }

  async function submit() {
    if (!selected) {
      setActionError('Önce moderatör yapılacak hesabı seçin.');
      return;
    }
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const result = await rpc<{
        state?: string;
        intro_sent?: boolean;
        username?: string | null;
      }>('admin_publishers_room_add_moderator', {
        p_user_id: selected.user_id,
        p_reason: reason.trim(),
        p_intro: intro.trim() || null,
      });
      const handle = result?.username
        ? `@${result.username}`
        : `@${selected.username ?? shortId(selected.user_id)}`;
      const introSent = result?.intro_sent === true;
      onDone(
        result?.state === 'existing'
          ? `${handle} zaten “Sigo Yayıncılar” grubunun moderatörüydü${
              introSent ? '; tanıtım mesajı gruba gönderildi.' : '.'
            }`
          : `${handle} “Sigo Yayıncılar” grubuna yetkili moderatör olarak eklendi${
              introSent ? ' ve tanıtım mesajı gruba gönderildi.' : '.'
            }`,
      );
    } catch (caught) {
      setActionError(friendlyError(caught));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Yetkili moderatör ekle"
      subtitle="Dışarıdan bir hesabı “Sigo Yayıncılar” grubuna moderatör (yetkili) olarak ekle ve gruba tanıt."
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
            disabled={busy || !selected || reason.trim().length < 3}
            onClick={() => void submit()}
          >
            {busy ? 'Ekleniyor…' : 'Moderatör yap ve tanıt'}
          </button>
        </div>
      }
    >
      {actionError && <div className="alert error">{actionError}</div>}
      {selected ? (
        <div className="row gap">
          <div style={{ flex: 1 }}>
            <strong>{selected.name ?? selected.username ?? 'Adsız hesap'}</strong>
            <div className="muted">
              @{selected.username ?? shortId(selected.user_id)}
              {selected.country ? ` · ${selected.country}` : ''}
            </div>
          </div>
          <button
            className="btn small subtle"
            disabled={busy}
            onClick={() => {
              setSelected(null);
              setSearch('');
              setActionError(null);
            }}
          >
            Değiştir
          </button>
        </div>
      ) : (
        <>
          <Field label="Hesap ara" hint="Yayıncı olmayan bir hesabı da arayabilirsin; en az 2 karakter.">
            <input
              className="input"
              placeholder="Kullanıcı adı, ad veya hesap numarası"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setActionError(null);
              }}
            />
          </Field>
          {term.length >= 2 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Hesap</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {loading && (data?.rows ?? []).length === 0 && (
                    <tr>
                      <td colSpan={3} className="muted">
                        Kullanıcılar aranıyor…
                      </td>
                    </tr>
                  )}
                  {!loading && (data?.rows ?? []).length === 0 && (
                    <tr>
                      <td colSpan={3} className="muted">
                        Eşleşen kullanıcı bulunamadı.
                      </td>
                    </tr>
                  )}
                  {(data?.rows ?? []).map((user) => (
                    <tr key={user.user_id}>
                      <td>
                        <strong>{user.name ?? '—'}</strong>
                        <small className="block muted">
                          @{user.username ?? shortId(user.user_id)}
                        </small>
                      </td>
                      <td>
                        <Badge tone={user.account_status === 'active' ? 'green' : 'amber'}>
                          {user.status_label ?? user.account_status ?? '—'}
                        </Badge>
                      </td>
                      <td>
                        <button className="btn small primary" onClick={() => pick(user)}>
                          Seç
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Field label="Gruba tanıtım mesajı" hint="Boş bırakırsan mesaj gönderilmez.">
        <textarea
          rows={4}
          maxLength={4000}
          placeholder="Ör. @kullanici — Sigo Yayıncılar grubunun yeni yetkili moderatörü."
          value={intro}
          onChange={(event) => setIntro(event.target.value)}
        />
      </Field>
      <Field label="Gerekçe" required hint="En az 3 karakter; yönetici işlem geçmişine yazılır.">
        <input
          className="input"
          maxLength={500}
          placeholder="Ör. Grup düzeni ve yayıncı soruları için yetkili atandı"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <InfoBanner tone="info">
        Kişi gruba “Moderatör” rolüyle eklenir; mesajları silebilir, üye susturabilir ve gerektiğinde
        çıkarabilir. Dışarıdan seçilen hesap oda içinde etkin moderatör olduğu için grup kuralları ona
        açılır.
      </InfoBanner>
    </Modal>
  );
}

/* ------------------------------------------------------- elle yayıncılık */

/**
 * Başvurudan bağımsız yayıncılık kararı. `admin_set_publisher` unvanı, rozeti,
 * "Sigo Yayıncılar" grubuna katılımı ve kullanıcı bildirimini tek çağrıda
 * senkronlar; geri almada onaylı başvuru gerekçesiyle reddedilir.
 */
function ManualPublisher({ onOpen }: { onOpen: (userId: string) => void }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('publishers.manage');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const { data, loading } = useAsync<{ rows: SuggestRow[] }>(
    () => (term.length < 2 ? Promise.resolve({ rows: [] }) : suggestUsers(term, 15)),
    [term],
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [decisions, setDecisions] = useState<Record<string, 'grant' | 'revoke'>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function decide(user: SuggestRow) {
    const enabled = (decisions[user.user_id] ?? 'grant') === 'grant';
    const note = (notes[user.user_id] ?? '').trim();
    if (!enabled && note.length < 3) {
      setError('Unvanı geri almak için en az 3 karakterlik bir gerekçe yazın.');
      return;
    }
    setBusy(user.user_id);
    setError(null);
    setNotice(null);
    try {
      const result = await rpc<{ is_publisher?: boolean; room?: string }>('admin_set_publisher', {
        p_user_id: user.user_id,
        p_enabled: enabled,
        p_note: note || null,
      });
      setNotes((prev) => ({ ...prev, [user.user_id]: '' }));
      const handle = `@${user.username ?? shortId(user.user_id)}`;
      const room = ROOM_STATE_LABELS[result?.room ?? ''] ?? result?.room ?? null;
      setNotice(
        enabled
          ? result?.room === 'gender_blocked'
            ? `${handle} yayıncı oldu; “Yayıncı” unvanı ve rozeti verildi, erkek hesap olduğu için “Sigo Yayıncılar” grubuna eklenmedi ve kullanıcıya bildirim gönderildi.`
            : `${handle} yayıncı oldu; “Yayıncı” unvanı ve rozeti verildi${
                room ? `, grup durumu: ${room}` : ''
              } ve kullanıcıya bildirim gönderildi.`
          : `${handle} yayıncılık unvanını kaybetti${
              room ? `; grup durumu: ${room}` : ''
            }. Onaylı başvurusu varsa gerekçesiyle reddedilmiş duruma çekildi.`,
      );
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card
      title="Elle yayıncı ata veya kaldır"
      subtitle="Başvuru beklenmez. Karar; “Yayıncı” unvanını, rozetini, grup üyeliğini ve kullanıcı bildirimini birlikte getirir. Her işlem denetim kaydına yazılır."
    >
      {notice && <div className="alert success">{notice}</div>}
      {error && <div className="alert error">{error}</div>}
      {!canManage && (
        <InfoBanner tone="warning">
          Elle atama için yayıncı yönetme yetkisi gerekir; aşağıdaki liste yalnız bilgilendirme amaçlıdır.
        </InfoBanner>
      )}
      <div className="toolbar">
        <label className="search-box">
          <input
            placeholder="Kullanıcı adı, ad veya e-posta… (en az 2 karakter)"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {loading && term.length >= 2 && <Spinner />}
      </div>
      {term.length < 2 ? (
        <Empty
          title="Sonuç yok"
          hint="Aramaya en az iki karakter yaz; kullanıcı adı, ad, hesap numarası, e-posta veya hesap kimliğiyle arayabilirsin. Silinmiş arşivler de listelenir."
        />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kullanıcı</th>
                <th>Hesap</th>
                <th>Karar</th>
                <th>Not / gerekçe</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((user) => {
                const decision = decisions[user.user_id] ?? 'grant';
                return (
                  <tr key={user.user_id}>
                    <td>
                      <button className="link" onClick={() => onOpen(user.user_id)}>
                        @{user.username ?? shortId(user.user_id)}
                      </button>
                      <small className="block muted">
                        {user.name ?? '—'} · {countryLabel(user.country_code) ?? '—'}
                        {user.deleted ? ' · silinmiş arşiv' : ''}
                      </small>
                    </td>
                    <td>
                      <Badge tone={user.account_status === 'active' ? 'green' : 'amber'}>
                        {user.status_label ?? user.account_status ?? '—'}
                      </Badge>
                      <small className="block muted">
                        {user.registered_at ? formatDateTime(user.registered_at) : '—'}
                      </small>
                    </td>
                    <td>
                      <select
                        className="input"
                        value={decision}
                        onChange={(event) =>
                          setDecisions((prev) => ({
                            ...prev,
                            [user.user_id]:
                              event.target.value === 'revoke' ? 'revoke' : 'grant',
                          }))
                        }
                      >
                        <option value="grant">Sigo yayıncısı yap</option>
                        <option value="revoke">Unvanı geri al</option>
                      </select>
                    </td>
                    <td>
                      <input
                        className="input"
                        maxLength={500}
                        placeholder={
                          decision === 'revoke'
                            ? 'Gerekçe (zorunlu)'
                            : 'İsteğe bağlı not'
                        }
                        value={notes[user.user_id] ?? ''}
                        onChange={(event) =>
                          setNotes((prev) => ({ ...prev, [user.user_id]: event.target.value }))
                        }
                      />
                    </td>
                    <td>
                      <div className="btn-row">
                        {canManage && (
                          <button
                            className={`btn small ${decision === 'revoke' ? 'danger' : 'primary'}`}
                            disabled={busy !== null}
                            onClick={() => void decide(user)}
                          >
                            {busy === user.user_id ? 'İşleniyor…' : 'Uygula'}
                          </button>
                        )}
                        <Link className="btn small subtle" to={`/users/${user.user_id}`}>
                          Hesap
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {(data?.rows ?? []).length > 0 && (
        <p className="muted small">
          Unvanı geri almak onaylı başvuruyu da reddedilmiş duruma çeker; böylece yayıncılığın tek bir
          kaynağı kalır. Kişi gruba yeniden ancak yayıncılığı tekrar onaylanınca katılabilir.
        </p>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ queue */

function PublisherQueue({ onOpen }: { onOpen: (userId: string) => void }) {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<PublisherRow>>(
    () =>
      rpc('admin_publishers', {
        p_status: status || null,
        p_search: debounced || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar">
        <label className="search-box">
          <input
            placeholder="Kullanıcı adı, ad veya e-posta…"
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
          {PUBLISHER_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button className="btn small subtle" onClick={reload}>
          Yenile
        </button>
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
                  <th>Yayıncı</th>
                  <th>Ülke</th>
                  <th>Foto</th>
                  <th>Cüzdan</th>
                  <th>Durum</th>
                  <th>Ödeme</th>
                  <th>Çekilebilir</th>
                  <th>Gönderim</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = publisherStatus(row.status);
                  return (
                    <tr key={row.application_id}>
                      <td>
                        <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                        <small className="block muted">
                          {row.display_name ?? '—'} · {shortId(row.user_id)}
                        </small>
                      </td>
                      <td>
                        {row.country_code ?? '—'}
                        <small className="block muted">{countryLabel(row.country_code)}</small>
                      </td>
                      <td>{row.photo_count}</td>
                      <td>
                        {row.payout_asset ? cryptoAssetLabel(row.payout_asset) : '—'}
                        <small className="block muted">
                          {row.payout_network ? cryptoNetworkLabel(row.payout_network) : '—'}
                          {row.payout_address_masked ? ` · ${row.payout_address_masked}` : ''}
                        </small>
                      </td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {row.decision_note && (
                          <small className="block muted">{row.decision_note}</small>
                        )}
                      </td>
                      <td>
                        {row.awaiting_confirm > 0 ? (
                          <Badge tone="amber">{row.awaiting_confirm} onay bekliyor</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                        {row.disputed > 0 && (
                          <small className="block">
                            <Badge tone="red">{row.disputed} itiraz</Badge>
                          </small>
                        )}
                      </td>
                      <td>
                        {formatMoneyMinor(row.available_minor)}
                        <small className="block muted">
                          toplam {formatMoneyMinor(row.lifetime_paid_minor)}
                        </small>
                      </td>
                      <td>{formatDateTime(row.submitted_at)}</td>
                      <td className="right">
                        <button className="btn tiny" onClick={() => onOpen(row.user_id)}>
                          Aç
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <Empty
              title="Başvuru yok"
              hint="Seçilen durumda yayıncı başvurusu bulunamadı. Filtreyi değiştirip tekrar deneyin."
            />
          ) : (
            <Pager
              total={data.total}
              limit={data.limit}
              offset={data.offset}
              onChange={setOffset}
            />
          )}
        </>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------------- payouts */

function PayoutLedger({ onOpen }: { onOpen: (userId: string) => void }) {
  const { hasPermission } = useAuth();
  const canFinance = hasPermission('publishers.finance');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [resolving, setResolving] = useState<PublisherPayout | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync<Paged<PublisherPayout>>(
    () =>
      rpc('admin_publisher_payouts', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset],
  );

  async function resolve(note: string) {
    if (!resolving) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_resolve_publisher_payout', {
        p_payout_id: resolving.id,
        p_action: 'resolved',
        p_note: note,
      });
      setResolving(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card padded={false}>
        <div className="toolbar">
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm makbuzlar</option>
            {PUBLISHER_PAYOUT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button className="btn small subtle" onClick={reload}>
            Yenile
          </button>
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
                    <th>Yayıncı</th>
                    <th>Tutar</th>
                    <th>Varlık / Ağ</th>
                    <th>Adres</th>
                    <th>Referans</th>
                    <th>Durum</th>
                    <th>Gönderim</th>
                    <th>Onay / İtiraz</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = publisherPayoutStatus(row.status);
                    return (
                      <tr key={row.id}>
                        <td>
                          <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                          <small className="block muted">{row.display_name ?? '—'}</small>
                        </td>
                        <td>{formatMoneyMinor(row.amount_minor, row.currency ?? 'USD')}</td>
                        <td>
                          {cryptoAssetLabel(row.asset)}
                          <small className="block muted">{cryptoNetworkLabel(row.network)}</small>
                        </td>
                        <td className="mono small">{row.address_masked ?? '—'}</td>
                        <td className="mono small">{row.reference ?? '—'}</td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>{formatDateTime(row.sent_at)}</td>
                        <td>
                          {row.acknowledged_at ? (
                            <small className="muted">{formatDateTime(row.acknowledged_at)}</small>
                          ) : row.disputed_at ? (
                            <small>
                              <Badge tone="red">İtiraz {formatDate(row.disputed_at)}</Badge>
                            </small>
                          ) : (
                            <span className="muted">kullanıcı onayı bekleniyor</span>
                          )}
                          {row.dispute_reason && (
                            <small className="block muted">{row.dispute_reason}</small>
                          )}
                          {row.resolution_note && (
                            <small className="block muted">Sonuç: {row.resolution_note}</small>
                          )}
                        </td>
                        <td className="right">
                          <div className="row-actions">
                            {row.user_id && (
                              <button className="btn tiny subtle" onClick={() => onOpen(row.user_id!)}>
                                Yayıncı
                              </button>
                            )}
                            {canFinance && row.status === 'disputed' && (
                              <button
                                className="btn tiny"
                                onClick={() => {
                                  setActionError(null);
                                  setResolving(row);
                                }}
                              >
                                Sonuçlandır
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty
                title="Makbuz yok"
                hint="Onaylı bir yayıncıya ödeme yaptığında burada makbuz olarak listelenir."
              />
            ) : (
              <Pager
                total={data.total}
                limit={data.limit}
                offset={data.offset}
                onChange={setOffset}
              />
            )}
          </>
        )}
      </Card>

      <ReasonModal
        open={resolving !== null}
        title="İtirazı sonuçlandır"
        description="Makbuz kapatılır ve kullanıcıya sonucun bildirimi gider. Tutar iade edilmez; cüzdan hareketi Finance ekranından izlenir."
        confirmLabel="Sonuçlandır"
        busy={busy}
        error={actionError}
        reasonLabel="Sonuç notu"
        reasonPlaceholder="Örneğin: transfer sağlayıcı kaydına göre ulaşmış, kullanıcı adresi yanlış hatırlıyor."
        onCancel={() => setResolving(null)}
        onConfirm={(reason) => void resolve(reason)}
      />
    </>
  );
}

/* --------------------------------------------------------------- settings */

function ProgramSettings() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('publishers.manage');
  const { data, loading, error, reload } = useAsync<PublisherSettings>(
    () => rpc('admin_get_publisher_settings'),
    [],
  );
  const [open, setOpen] = useState<boolean | null>(null);
  const [photos, setPhotos] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const currentOpen = open ?? data?.applications_open ?? true;
  const currentPhotos = photos ?? data?.required_photos ?? 5;

  async function save() {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_set_publisher_settings', {
        p_applications_open: currentOpen,
        p_required_photos: currentPhotos,
        p_reason: reason.trim() || null,
      });
      setNotice('Yayıncılık ayarları kaydedildi ve denetim kaydına yazıldı.');
      setOpen(null);
      setPhotos(null);
      setReason('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="stack">
      <Card title="Başvuru programı" subtitle={`Şart sürümü: ${data.condition_version ?? '—'}`}>
        <div className="stack">
          <div className="stats-grid tight">
            <Stat
              label="Başvurular"
              value={data.applications_open ? 'Açık' : 'Kapalı'}
              tone={data.applications_open ? 'positive' : 'warning'}
              hint="Kapalıyken uygulamada yeni başvuru açılamaz."
            />
            <Stat label="İstenen fotoğraf" value={data.required_photos} hint="Başvuru için zorunlu sayı." />
            <Stat label="Yayınlanan şart" value={data.condition_count} hint="Bu sürümdeki madde sayısı." />
            <Stat
              label="Son değişiklik"
              value={formatDateTime(data.updated_at)}
              hint="Ayarlar tek kayıtta tutulur."
            />
          </div>

          {canManage ? (
            <>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={currentOpen}
                  onChange={(event) => setOpen(event.target.checked)}
                />
                <span>Yayıncı başvuruları açık olsun</span>
              </label>
              <div className="form-grid two">
                <Field label="İstenen fotoğraf sayısı" hint="1 ile 10 arasında; başvuru ekranındaki ızgarayı belirler.">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={currentPhotos}
                    onChange={(event) => setPhotos(Number(event.target.value))}
                  />
                </Field>
                <Field label="Değişiklik gerekçesi" hint="Denetim kaydına yazılır.">
                  <input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Örneğin: başvuru dalgası kapatıldı."
                  />
                </Field>
              </div>
              {notice && <div className="alert success">{notice}</div>}
              {actionError && <div className="alert error">{actionError}</div>}
              <div className="btn-row">
                <button className="btn primary" onClick={save} disabled={busy}>
                  {busy ? 'Kaydediliyor…' : 'Ayarları kaydet'}
                </button>
              </div>
            </>
          ) : (
            <InfoBanner tone="info">Bu ayarları değiştirmek için "publishers.manage" yetkisi gerekir.</InfoBanner>
          )}

          <Note tone="info" title="Çalışma şartları">
            Şart metinleri veritabanındaki <code>publisher_conditions</code> tablosunda sürümle
            tutulur (günde 8 saat, gelen çağrıları yanıtlama, kullanıcılarına saygı, yalnızca kendi
            fotoğrafı, 18+ ve içerik kuralları). Yeni sürüm açıldığında eski başvurular kendi
            sürümlerindeki metinle görünür; kullanıcı kabul ettiklerini aşırı yazamaz.
          </Note>
        </div>
      </Card>
    </div>
  );
}

/* ----------------------------------------------------------------- detail */

function PublisherModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('publishers.manage');
  const canFinance = hasPermission('publishers.finance');
  const canMessage = canManage || hasPermission('official_messages.send');
  const { data, loading, error, reload } = useAsync<PublisherDetail>(
    () => rpc('admin_publisher_detail', { p_user_id: userId }),
    [userId],
  );
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [amountUsd, setAmountUsd] = useState('');
  const [fullBalance, setFullBalance] = useState(true);
  const [reference, setReference] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [idempotency] = useState(newKey);
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [messageBody, setMessageBody] = useState('');
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageNotice, setMessageNotice] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [manualNote, setManualNote] = useState('');
  const [manualBusy, setManualBusy] = useState<string | null>(null);
  const [manualNotice, setManualNotice] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);

  /**
   * Başvurudan bağımsız yayıncılık kararı (`admin_set_publisher`): unvan, rozet,
   * "Sigo Yayıncılar" grubu ve kullanıcı bildirimi tek çağrıda senkronlanır.
   */
  async function setPublisher(enabled: boolean) {
    setManualBusy(enabled ? 'grant' : 'revoke');
    setManualError(null);
    setManualNotice(null);
    try {
      const result = await rpc<{ is_publisher?: boolean; room?: string }>('admin_set_publisher', {
        p_user_id: userId,
        p_enabled: enabled,
        p_note: manualNote.trim() || null,
      });
      const room = ROOM_STATE_LABELS[result?.room ?? ''] ?? result?.room ?? null;
      setManualNotice(
        enabled
          ? result?.room === 'gender_blocked'
            ? 'Yayıncı unvanı verildi; rozet eklendi, erkek hesap olduğu için “Sigo Yayıncılar” grubuna eklenmedi, kullanıcıya bildirim gönderildi.'
            : `Yayıncı unvanı verildi; rozet ve grup üyeliği eklendi${
                room ? ` (${room})` : ''
              }, kullanıcıya bildirim gönderildi.`
          : `Yayıncı unvanı geri alındı${room ? ` (${room})` : ''}; onaylı başvuru da gerekçesiyle reddedildi.`,
      );
      setManualNote('');
      reload();
    } catch (caught) {
      setManualError(friendlyError(caught));
    } finally {
      setManualBusy(null);
    }
  }

  async function review(action: string) {
    setBusy(action);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_review_publisher', {
        p_user_id: userId,
        p_action: action,
        p_note: note.trim() || null,
      });
      setNotice('Karar kaydedildi, yayıncıya bildirim gönderildi.');
      setNote('');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function pay() {
    const available = data?.wallet?.available_minor ?? 0;
    const minor = fullBalance ? null : Math.round(Number(amountUsd.replace(',', '.')) * 100);
    if (!fullBalance && (!Number.isFinite(Number(minor)) || Number(minor) <= 0)) {
      setActionError('Tutar girin veya "tüm bakiyeyi öde" seçeneğini bırakın.');
      return;
    }
    if (minor !== null && minor > available) {
      setActionError('Girilen tutar çekilebilir bakiyeden büyük.');
      return;
    }
    if (reference.trim().length < 3) {
      setActionError('Sağlayıcı işlem referansı zorunludur (en az 3 karakter).');
      return;
    }
    setBusy('pay');
    setActionError(null);
    setNotice(null);
    try {
      const result = await rpc<{ payout_id: string; deduplicated?: boolean }>(
        'admin_publisher_pay',
        {
          p_user_id: userId,
          p_amount_minor: minor,
          p_reference: reference.trim(),
          p_note: payoutNote.trim() || null,
          p_idempotency_key: idempotency,
        },
      );
      setNotice(
        result.deduplicated
          ? 'Bu istek anahtarıyle daha önce ödeme gönderilmiş; yeni makbuz oluşturulmadı.'
          : 'Ödeme gönderildi, cüzdan sıfırlandı ve kullanıcıya onay bildirimi gitti.',
      );
      setReference('');
      setPayoutNote('');
      setAmountUsd('');
      setFullBalance(true);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function sendMessage() {
    const text = messageBody.trim();
    if (!text) return;
    setMessageBusy(true);
    setMessageError(null);
    setMessageNotice(null);
    try {
      await rpc('admin_publisher_message', { p_user_id: userId, p_body: text });
      setMessageBody('');
      setMessageNotice(
        'Mesaj @sigo resmî hesabından yayıncıya gönderildi. Yayıncının yanıtı Destek gelen kutusuna düşer.',
      );
    } catch (caught) {
      setMessageError(friendlyError(caught));
    } finally {
      setMessageBusy(false);
    }
  }

  async function openPhoto(path: string) {
    setPhotoError(null);
    const { data: result, error: signError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(path, 60);
    if (signError || !result) {
      setPhotoError(signError?.message ?? 'İmzalı bağlantı oluşturulamadı.');
      return;
    }
    setSigned((prev) => ({ ...prev, [path]: result.signedUrl }));
    window.open(result.signedUrl, '_blank', 'noopener,noreferrer');
  }

  const accepted = new Set(data?.application.accepted_conditions ?? []);
  const available = data?.wallet?.available_minor ?? 0;
  const decidable =
    data?.application.status === 'submitted' || data?.application.status === 'under_review';

  return (
    <Modal
      open
      wide
      title={data ? `Yayıncı · @${text(data.profile, 'username') ?? shortId(userId)}` : 'Yayıncı başvurusu'}
      subtitle="Başvuru, şart onayları, fotoğraflar, cüzdan bilgisi ve ödeme makbuzları."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <Link className="btn subtle" to={`/users/${userId}`}>
            Kullanıcı dosyası
          </Link>
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          {actionError && <div className="alert error">{actionError}</div>}

          <div className="stats-grid tight">
            <Stat
              label="Çekilebilir"
              value={formatMoneyMinor(available)}
              tone="accent"
              hint="Ödeme yapıldığında bu bakiye sıfırlanır."
            />
            <Stat
              label="Bekleyen kazanç"
              value={formatMoneyMinor(data.wallet?.pending_minor)}
              hint="Henüz çekilebilir olmayan tutar."
            />
            <Stat
              label="30 günde dakika"
              value={String(data.stats?.minutes_30d ?? 0)}
              hint={`${data.stats?.answered_30d ?? 0} yanıtlanan çağrı · %${data.stats?.answer_rate_30d ?? 0} yanıt`}
            />
            <Stat
              label="Toplam ödenen"
              value={formatMoneyMinor(
                data.payouts.reduce((sum, payout) => sum + Number(payout.amount_minor ?? 0), 0),
              )}
              hint={`${data.payouts.length} makbuz`}
            />
          </div>

          <div className="sub-block bordered">
            <h3>Başvuru</h3>
            <KeyValue
              rows={[
                [
                  'Durum',
                  <Badge tone={publisherStatus(data.application.status).tone}>
                    {publisherStatus(data.application.status).label}
                  </Badge>,
                ],
                [
                  'Hesap',
                  <Link to={`/users/${userId}`}>@{text(data.profile, 'username')}</Link>,
                ],
                [
                  'Hesap durumu',
                  <Badge tone={accountStatus(data.account?.status).tone}>
                    {accountStatus(data.account?.status).label}
                  </Badge>,
                ],
                ['Rol', data.account?.role ?? '—'],
                ['Dil', data.account?.language ?? '—'],
                [
                  'KYC',
                  data.kyc
                    ? <Badge tone={kycStatus(data.kyc.status).tone}>{kycStatus(data.kyc.status).label}</Badge>
                    : <span className="muted">kayıt yok</span>,
                ],
                ['Kayıt', formatDate(data.account?.created_at)],
                [
                  'Ülke',
                  `${data.application.country_code ?? '—'} · ${countryLabel(data.application.country_code)}`,
                ],
                ['İletişim e-postası', data.application.contact_email ?? '—'],
                ['Görünen ad', text(data.profile, 'first_name') ?? '—'],
                [
                  'Profil fotoğrafı',
                  text(data.profile, 'avatar_url') ? (
                    <img className="admin-thumb" src={text(data.profile, 'avatar_url')!} alt="" />
                  ) : (
                    <span className="muted">yok</span>
                  ),
                ],
                ['Biyografi', text(data.profile, 'bio') ?? <span className="muted">—</span>],
                [
                  'Ajans üyelikleri',
                  data.agencies.length
                    ? data.agencies
                        .map((row) => `${row.agency_name} (${row.creator_status})`)
                        .join(', ')
                    : <span className="muted">yok</span>,
                ],
                ['Varlık', cryptoAssetLabel(data.application.payout_asset)],
                ['Ağ', cryptoNetworkLabel(data.application.payout_network)],
                [
                  'Cüzdan adresi',
                  <CopyText value={data.application.payout_address ?? data.application.payout_address_masked} />,
                ],
                ['Şart sürümü', data.application.condition_version ?? '—'],
                ['Gönderim', formatDateTime(data.application.submitted_at)],
                ['İnceleme', formatDateTime(data.application.reviewed_at)],
                ['Karar notu', data.application.decision_note ?? <span className="muted">—</span>],
                [
                  'Kendinden bahset',
                  data.application.about ?? <span className="muted">—</span>,
                ],
              ]}
            />
          </div>

          <div className="sub-block bordered">
            <h3>Kabul edilen şartlar</h3>
            {data.conditions.length === 0 ? (
              <p className="muted">Bu sürüm için şart kaydı bulunamadı.</p>
            ) : (
              <ul className="plain-list">
                {data.conditions.map((condition) => {
                  const isAccepted = accepted.has(condition.code);
                  return (
                    <li key={condition.code}>
                      <div className="row gap">
                        <Badge tone={isAccepted ? 'green' : condition.required ? 'red' : 'gray'}>
                          {isAccepted ? 'Kabul edildi' : condition.required ? 'Eksik' : 'İsteğe bağlı'}
                        </Badge>
                        {condition.required && <span className="muted small">zorunlu</span>}
                      </div>
                      <div>{condition.text_tr ?? condition.text_en ?? condition.code}</div>
                      <div className="mono small muted">{condition.code}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="sub-block bordered">
            <h3>Fotoğraflar ({data.photos.length})</h3>
            {photoError && <div className="alert error">{photoError}</div>}
            {data.photos.length === 0 ? (
              <p className="muted">Yayıncı henüz fotoğraf yüklememiş.</p>
            ) : (
              <div className="row gap" style={{ flexWrap: 'wrap' }}>
                {data.photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="thumb-button"
                    onClick={() => void openPhoto(photo.storage_path)}
                    title={`${photo.ordinal}. fotoğraf · ${(Number(photo.size_bytes) / 1024).toFixed(0)} KB`}
                  >
                    {signed[photo.storage_path] ? (
                      <img
                        className="admin-thumb"
                        style={{ width: 96, height: 96 }}
                        src={signed[photo.storage_path]}
                        alt={`${photo.ordinal}. yayıncı fotoğrafı`}
                      />
                    ) : (
                      <span
                        className="admin-thumb"
                        style={{
                          width: 96,
                          height: 96,
                          display: 'grid',
                          placeItems: 'center',
                          color: 'var(--muted, #888)',
                        }}
                      >
                        {photo.ordinal}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <p className="muted small">
              Dokunulan fotoğraf 60 saniyelik imzalı bağlantıyla yeni sekmede açılır; herkese açık
              adres üretilmez.
            </p>
          </div>

          <div className="sub-block bordered">
            <h3>Ödeme makbuzları</h3>
            {data.payouts.length === 0 ? (
              <p className="muted">Henüz ödeme gönderilmemiş.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tutar</th>
                      <th>Durum</th>
                      <th>Gönderim</th>
                      <th>Referans</th>
                      <th>Kullanıcı onayı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payouts.map((payout) => {
                      const meta = publisherPayoutStatus(payout.status);
                      return (
                        <tr key={payout.id}>
                          <td>{formatMoneyMinor(payout.amount_minor, payout.currency ?? 'USD')}</td>
                          <td>
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                          </td>
                          <td>{formatDateTime(payout.sent_at)}</td>
                          <td className="mono small">{payout.reference ?? '—'}</td>
                          <td>
                            {payout.acknowledged_at
                              ? formatDateTime(payout.acknowledged_at)
                              : payout.dispute_reason
                                ? `İtiraz: ${payout.dispute_reason}`
                                : <span className="muted">bekliyor</span>}
                            {payout.resolution_note && (
                              <small className="block muted">{payout.resolution_note}</small>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {canManage && (
            <div className="sub-block bordered">
              <h3>Başvuru kararı</h3>
              <p className="muted small">
                Onay, cüzdan adresini ödeme kanalına işler ve kullanıcıya bildirim gönderir. Ret ve
                yayıncılığı sonlandırma için gerekçe zorunludur; kararlar denetim kaydına yazılır.
              </p>
              <Field label="Karar notu (yayıncıya gösterilir)">
                <textarea
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Örneğin: fotoğraf kalitesi uygun, yayına başladın."
                />
              </Field>
              <div className="btn-row">
                {decidable && (
                  <>
                    <button
                      className="btn"
                      disabled={busy !== null}
                      onClick={() => void review('under_review')}
                    >
                      {busy === 'under_review' ? 'İşleniyor…' : 'İncelemeye Al'}
                    </button>
                    <button
                      className="btn primary"
                      disabled={busy !== null}
                      onClick={() => void review('approve')}
                    >
                      {busy === 'approve' ? 'İşleniyor…' : 'Onayla'}
                    </button>
                    <button
                      className="btn danger"
                      disabled={busy !== null || note.trim().length < 3}
                      onClick={() => void review('reject')}
                    >
                      {busy === 'reject' ? 'İşleniyor…' : 'Reddet'}
                    </button>
                  </>
                )}
                {data.application.status === 'approved' && (
                  <button
                    className="btn danger"
                    disabled={busy !== null || note.trim().length < 3}
                    onClick={() => void review('revoke')}
                  >
                    {busy === 'revoke' ? 'İşleniyor…' : 'Yayıncılığı Sonlandır'}
                  </button>
                )}
                {data.application.status === 'draft' && (
                  <span className="muted">
                    Kullanıcı henüz başvurusunu göndermedi; kararı gönderdiğinde verebilirsin.
                  </span>
                )}
                {(data.application.status === 'rejected' ||
                  data.application.status === 'withdrawn') && (
                  <span className="muted">
                    Bu başvuru sonuçlanmış; kullanıcı yeniden başvurabilir.
                  </span>
                )}
              </div>
            </div>
          )}

          {canManage && (
            <div className="sub-block bordered">
              <h3>Başvurudan bağımsız yayıncılık</h3>
              <p className="muted small">
                Başvurusu reddedilmiş veya yarım kalmış hesabı da doğrudan yayıncı yapabilirsin. Karar;
                “Yayıncı” unvanını, rozetini, “Sigo Yayıncılar” grubuna katılımı ve kullanıcı bildirimini
                birlikte getirir. Unvanı geri almak onaylı başvuruyu da gerekçesiyle reddedilmiş duruma
                çeker; böylece yayıncılığın tek bir kaynağı kalır.
              </p>
              {manualNotice && <div className="alert success">{manualNotice}</div>}
              {manualError && <div className="alert error">{manualError}</div>}
              <Field label="Not / gerekçe (işlem geçmişine ve kullanıcıya yazılır)">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={manualNote}
                  onChange={(event) => setManualNote(event.target.value)}
                  placeholder="Örneğin: davetli içerik üreticisi ya da yanıltıcı yayın gerekçesiyle geri alma"
                />
              </Field>
              <div className="btn-row">
                <button
                  className="btn primary"
                  disabled={manualBusy !== null}
                  onClick={() => void setPublisher(true)}
                >
                  {manualBusy === 'grant' ? 'İşleniyor…' : 'Sigo yayıncısı yap'}
                </button>
                <button
                  className="btn danger"
                  disabled={manualBusy !== null || manualNote.trim().length < 3}
                  onClick={() => void setPublisher(false)}
                >
                  {manualBusy === 'revoke' ? 'İşleniyor…' : 'Unvanı geri al'}
                </button>
              </div>
            </div>
          )}

          {data.application.status === 'approved' && canMessage && (
            <div className="sub-block bordered">
              <h3>Yayıncıya özel mesaj</h3>
              <p className="muted small">
                Mesaj @sigo resmî hesabından normal sohbet balonu olarak gider; yayıncının yanıtı
                Destek gelen kutusuna düşer. Toplu gönderim için "Yayıncıya Mesaj" sekmesini
                kullanabilirsin.
              </p>
              {messageNotice && <div className="alert success">{messageNotice}</div>}
              {messageError && <div className="alert error">{messageError}</div>}
              <Field label="Mesaj" required hint="1–4000 karakter.">
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={messageBody}
                  onChange={(event) => setMessageBody(event.target.value)}
                  placeholder="Yayıncıya gönderilecek özel mesajı yazın…"
                />
              </Field>
              <div className="btn-row">
                <button
                  className="btn primary"
                  disabled={messageBusy || messageBody.trim().length === 0}
                  onClick={() => void sendMessage()}
                >
                  {messageBusy ? 'Gönderiliyor…' : 'Mesajı gönder'}
                </button>
              </div>
            </div>
          )}

          {canFinance && (
            <div className="sub-block bordered">
              <h3>Ödeme gönder</h3>
              {data.application.status !== 'approved' ? (
                <InfoBanner tone="warning">
                  Yalnızca onaylı yayıncıya ödeme gönderilebilir. Başvuru durumu:{' '}
                  {publisherStatus(data.application.status).label}.
                </InfoBanner>
              ) : available <= 0 ? (
                <InfoBanner tone="info">
                  Çekilebilir bakiye yok; kazançlar bekleyen hesapta olduğunda ödeme yapabilirsin.
                </InfoBanner>
              ) : (
                <>
                  <div className="form-grid two">
                    <Field label="Tutar (USD)" hint={fullBalance ? 'Tüm bakiye ödenir.' : 'Kullanıcıya bildirilecek tutar.'}>
                      <input
                        value={fullBalance ? '' : amountUsd}
                        disabled={fullBalance}
                        inputMode="decimal"
                        onChange={(event) => setAmountUsd(event.target.value)}
                        placeholder={formatMoneyMinor(available)}
                      />
                    </Field>
                    <Field label="Sağlayıcı referansı" required hint="Cüzdan/tx kimliği; boş gönderilemez.">
                      <input
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        placeholder="TX hash veya havale no"
                      />
                    </Field>
                  </div>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={fullBalance}
                      onChange={(event) => setFullBalance(event.target.checked)}
                    />
                    <span>
                      Tüm çekilebilir bakiyeyi öde ({formatMoneyMinor(available)}) — hesap sıfırlansın
                    </span>
                  </label>
                  <Field label="Makbuz notu" hint="Kullanıcıya makbuzda gösterilir.">
                    <textarea
                      rows={2}
                      value={payoutNote}
                      onChange={(event) => setPayoutNote(event.target.value)}
                      placeholder="Örneğin: aralık dönemi kazanç ödemesi."
                    />
                  </Field>
                  <p className="muted small">
                    İstek anahtarı <code>{idempotency}</code> — aynı sekmede butona iki kez basmak
                    ikinci makbuzu üretmez.
                  </p>
                  <div className="btn-row">
                    <button
                      className="btn primary"
                      disabled={busy !== null}
                      onClick={() => void pay()}
                    >
                      {busy === 'pay' ? 'Gönderiliyor…' : 'Ödemeyi gönder'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
