import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
  Pager,
  Stat,
  Tabs,
} from './ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatDateTime, formatNumber, relativeTime } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';

/**
 * Resmî Sigo hesabından toplu mesaj.
 *
 * Kampanya tabloya yazılır, sonra parti parti boşaltılır; böylece 600+ kişilik
 * bir gönderim HTTP timeout'una takılmaz ve yarıda kesilirse kaldığı yerden
 * devam edebilir. Kullanıcı yanıt yazarsa sohbet normal şekilde ortak gelen
 * kutusuna düşer (backend: 20270228680000_official_broadcast.sql).
 */

type Audience = 'all' | 'segment' | 'selected' | 'publishers';

interface Estimate {
  total: number;
  eligible: number;
  skipped: number;
  reasons: Record<string, number>;
}

interface CreateResult {
  broadcast_id: string;
  total: number;
  pending: number;
  skipped: number;
}

interface RunResult {
  broadcast_id: string;
  status: string;
  processed: number;
  batch_sent: number;
  batch_skipped: number;
  batch_failed: number;
  sent: number;
  skipped: number;
  failed: number;
  pending: number;
}

interface Campaign {
  id: string;
  label: string | null;
  body: string;
  audience: Audience;
  filters: Record<string, string | number> | null;
  status: 'draft' | 'running' | 'done' | 'cancelled' | 'failed';
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  pending: number;
  creator_username: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

interface Recipient {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  status: string;
  reason: string | null;
  sent_at: string | null;
  conversation_id: string | null;
  total: number;
}

interface Reader {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  read_at: string;
  sent_at: string | null;
  message_id: string | null;
  conversation_id: string | null;
  total: number;
}

interface ReadStat {
  broadcast_id: string;
  sent_count: number;
  read_count: number;
  unread_count: number;
}

interface Target {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  status: string;
  language: string | null;
}

interface Filters {
  country_code: string;
  language: string;
  gender: string;
  active_days: string;
}

const EMPTY_FILTERS: Filters = { country_code: '', language: '', gender: '', active_days: '' };

const REASON_LABEL: Record<string, string> = {
  inactive_account: 'etkin olmayan hesap',
  admin_role: 'yönetici rolü',
  admin_member: 'yetkili hesabı',
  blocked: 'resmî hesabı engellemiş',
  over_cap: 'limit dışında kaldı',
  cancelled: 'iptal edildi',
  not_delivered: 'iletilmedi',
};

const STATUS_TONE: Record<string, 'gray' | 'green' | 'amber' | 'blue' | 'red'> = {
  draft: 'gray',
  running: 'amber',
  done: 'green',
  cancelled: 'blue',
  failed: 'red',
  sent: 'green',
  skipped: 'gray',
  pending: 'amber',
};

const GENDERS = [
  { value: '', label: 'Fark etmez' },
  { value: 'female', label: 'Kadın' },
  { value: 'male', label: 'Erkek' },
];

const ACTIVE_WINDOWS = [
  { value: '', label: 'Tüm zamanlar' },
  { value: '7', label: 'Son 7 gün' },
  { value: '30', label: 'Son 30 gün' },
  { value: '90', label: 'Son 90 gün' },
];

function filterPayload(audience: Audience, filters: Filters) {
  if (audience !== 'segment') return {};
  const out: Record<string, string | number> = {};
  if (filters.country_code.trim()) out.country_code = filters.country_code.trim();
  if (filters.language.trim()) out.language = filters.language.trim();
  if (filters.gender) out.gender = filters.gender;
  if (filters.active_days) out.active_days = Number(filters.active_days);
  return out;
}

function nameOf(row: { first_name: string | null; last_name: string | null; username: string | null }) {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—';
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div
      style={{
        height: 8,
        borderRadius: 6,
        background: 'var(--surface-2, #eef0f3)',
        overflow: 'hidden',
        border: '1px solid var(--border, #e5e7eb)',
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          background: 'var(--accent, #e11d48)',
          transition: 'width .25s ease',
        }}
      />
    </div>
  );
}

function RecipientModal({
  campaign,
  initialView = 'all',
  onClose,
}: {
  campaign: Campaign;
  initialView?: 'all' | 'read';
  onClose: () => void;
}) {
  const [status, setStatus] = useState<string>(initialView === 'read' ? 'read' : '');
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search);
  const limit = 50;
  const isReadView = status === 'read';
  const stats = useAsync<ReadStat[]>(
    () =>
      rpc<ReadStat[]>('admin_official_broadcast_read_stats', {
        p_broadcast_id: campaign.id,
      }),
    [campaign.id],
  );
  const readCount = stats.data?.[0]?.read_count ?? 0;
  const rows = useAsync<Recipient[] | Reader[]>(
    () =>
      isReadView
        ? rpc<Reader[]>('admin_official_broadcast_readers', {
            p_broadcast_id: campaign.id,
            p_search: searchDebounced.trim() || null,
            p_limit: limit,
            p_offset: offset,
          })
        : rpc<Recipient[]>('admin_official_broadcast_recipients', {
            p_broadcast_id: campaign.id,
            p_status: status || null,
            p_limit: limit,
            p_offset: offset,
          }),
    [campaign.id, status, offset, isReadView, searchDebounced],
  );
  const data = rows.data ?? [];
  const viewData = data as (Recipient | Reader)[];
  const total = data[0]?.total ?? 0;

  useEffect(() => {
    setOffset(0);
  }, [status, searchDebounced]);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={campaign.label || 'Kampanya hedefleri'}
      subtitle={`${formatNumber(campaign.sent)} gönderildi · ${stats.data ? `${formatNumber(readCount)} okudu` : 'okuma yükleniyor'} · ${formatNumber(campaign.skipped)} atlandı · ${formatNumber(campaign.failed)} hatalı`}
    >
      <div className="row gap" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        {[
          { value: '', label: 'Tümü' },
          {
            value: 'read',
            label: stats.data ? `Okuyanlar (${formatNumber(readCount)})` : 'Okuyanlar',
          },
          { value: 'pending', label: 'Bekleyen' },
          { value: 'sent', label: 'Gönderilen' },
          { value: 'skipped', label: 'Atlanan' },
          { value: 'failed', label: 'Hatalı' },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            className={`btn small ${status === option.value ? 'primary' : ''}`}
            onClick={() => setStatus(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {isReadView && (
        <div className="toolbar" style={{ marginBottom: 10 }}>
          <input
            className="input"
            style={{ maxWidth: 340 }}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
            placeholder="Hesap adı, ad soyad veya kullanıcı ID ara…"
            aria-label="Okuyan hesaplarda ara"
          />
          {search && (
            <button
              className="btn tiny subtle"
              type="button"
              onClick={() => {
                setSearch('');
                setOffset(0);
              }}
            >
              Temizle
            </button>
          )}
        </div>
      )}
      {rows.loading && data.length === 0 && (
        <Loading label={isReadView ? 'Okuyan hesaplar yükleniyor…' : 'Hedefler yükleniyor…'} />
      )}
      {rows.error && <ErrorBox error={rows.error} onRetry={rows.reload} />}
      {!rows.loading && !rows.error && data.length === 0 && (
        <Empty
          title={isReadView ? 'Bu mesajı henüz okuyan yok' : 'Bu görünümde kayıt yok'}
          hint={
            isReadView && searchDebounced.trim()
              ? 'Aramayla eşleşen okuyan hesap bulunamadı.'
              : isReadView
                ? 'Mesajı açan hesaplar burada okuma zamanıyla listelenir.'
                : undefined
          }
        />
      )}
      {data.length > 0 && (
        <div className="table-wrap">
          {isReadView ? (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Hesap</th>
                    <th>Ülke</th>
                    <th>Okuma</th>
                    <th>Gönderim</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(viewData as Reader[]).map((row) => (
                    <tr key={row.user_id}>
                      <td>
                        <div className="row gap">
                          {row.avatar_url ? (
                            <img
                              src={row.avatar_url}
                              alt=""
                              style={{ width: 28, height: 28, borderRadius: 14, objectFit: 'cover' }}
                            />
                          ) : (
                            <span className="avatar" style={{ width: 28, height: 28, fontSize: 12 }}>
                              {nameOf(row).slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div>
                            <Link className="strong-link" to={`/users/${row.user_id}`}>
                              {nameOf(row)}
                            </Link>
                            <div className="muted">@{row.username ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="muted">{(row.country_code ?? '—').toUpperCase()}</td>
                      <td>
                        {formatDateTime(row.read_at)}
                        <div className="muted small">{relativeTime(row.read_at)}</div>
                      </td>
                      <td className="muted">{row.sent_at ? formatDateTime(row.sent_at) : '—'}</td>
                      <td>
                        {row.conversation_id ? (
                          <span className="muted">uygulamada</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager total={total} limit={limit} offset={offset} onChange={setOffset} />
            </>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Ülke</th>
                    <th>Durum</th>
                    <th>Gerekçe</th>
                    <th>Gönderim</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(viewData as Recipient[]).map((row) => (
                    <tr key={row.user_id}>
                      <td>
                        <div className="row gap">
                          {row.avatar_url ? (
                            <img
                              src={row.avatar_url}
                              alt=""
                              style={{ width: 28, height: 28, borderRadius: 14, objectFit: 'cover' }}
                            />
                          ) : (
                            <span className="avatar" style={{ width: 28, height: 28, fontSize: 12 }}>
                              {nameOf(row).slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <div>
                            <strong>{nameOf(row)}</strong>
                            <div className="muted">@{row.username ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="muted">{(row.country_code ?? '—').toUpperCase()}</td>
                      <td>
                        <Badge tone={STATUS_TONE[row.status] ?? 'gray'}>{row.status}</Badge>
                      </td>
                      <td className="muted">{row.reason ? REASON_LABEL[row.reason] ?? row.reason : '—'}</td>
                      <td className="muted">{row.sent_at ? formatDateTime(row.sent_at) : '—'}</td>
                      <td>
                        {row.conversation_id ? (
                          <span className="muted">uygulamada</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager total={total} limit={limit} offset={offset} onChange={setOffset} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export function OfficialBroadcast() {
  const { hasPermission } = useAuth();
  const canSend = hasPermission('official_messages.send');

  const [audience, setAudience] = useState<Audience>('all');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [picked, setPicked] = useState<Target[]>([]);
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search.trim());
  const [max, setMax] = useState('');
  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [progress, setProgress] = useState<RunResult | null>(null);
  const [draining, setDraining] = useState(false);
  const abortRef = useRef(false);

  const [detail, setDetail] = useState<{ campaign: Campaign; initialView?: 'all' | 'read' } | null>(null);

  const history = useAsync<Campaign[]>(
    () => rpc<Campaign[]>('admin_official_broadcasts', { p_limit: 10 }),
    [],
  );
  const readStats = useAsync<ReadStat[]>(
    () => rpc<ReadStat[]>('admin_official_broadcast_read_stats', { p_broadcast_id: null }),
    [],
  );
  const statsById = new Map((readStats.data ?? []).map((item) => [item.broadcast_id, item]));
  const reloadHistory = () => {
    history.reload();
    readStats.reload();
  };
  const targets = useAsync<Target[]>(
    () =>
      searchDebounced.length >= 2
        ? rpc<Target[]>('admin_official_targets', { p_search: searchDebounced, p_limit: 10 })
        : Promise.resolve([]),
    [searchDebounced],
  );

  const payload = filterPayload(audience, filters);
  const estimateArgs = {
    p_audience: audience,
    p_user_ids: audience === 'selected' ? picked.map((item) => item.user_id) : null,
    p_filters: payload,
  };
  const estimateReady =
    audience !== 'selected' || picked.length > 0;

  const estimate = useAsync<Estimate | null>(
    () =>
      estimateReady
        ? rpc<Estimate>('admin_official_broadcast_estimate', estimateArgs)
        : Promise.resolve(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [audience, JSON.stringify(payload), picked.length, estimateReady],
  );

  const running = history.data?.find((item) => item.id === activeId) ?? null;

  const stopDrain = () => {
    abortRef.current = true;
  };

  const drain = async (id: string) => {
    abortRef.current = false;
    setActiveId(id);
    setDraining(true);
    setProgress(null);
    try {
      for (;;) {
        const result = await rpc<RunResult>('admin_official_broadcast_run', {
          p_broadcast_id: id,
          p_batch: 25,
        });
        setProgress(result);
        const finished =
          result.pending === 0 ||
          result.status === 'cancelled' ||
          result.status === 'done' ||
          result.processed === 0;
        if (abortRef.current || finished) break;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setDraining(false);
      abortRef.current = false;
      reloadHistory();
      estimate.reload();
    }
  };

  const start = async () => {
    const text = body.trim();
    if (!text || draining) return;
    setError(null);
    setNotice(null);
    try {
      const created = await rpc<CreateResult>('admin_official_broadcast_create', {
        p_body: text,
        p_audience: audience,
        p_user_ids: audience === 'selected' ? picked.map((item) => item.user_id) : null,
        p_filters: payload,
        p_label: label.trim() || null,
        p_max: max ? Number(max) : null,
      });
      setNotice(
        `Kampanya oluşturuldu: ${formatNumber(created.pending)} hedef, ${formatNumber(created.skipped)} atlandı.`,
      );
      setBody('');
      setLabel('');
      reloadHistory();
      await drain(created.broadcast_id);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const cancel = async (id: string) => {
    setError(null);
    try {
      await rpc('admin_official_broadcast_cancel', { p_broadcast_id: id });
      abortRef.current = true;
      setNotice('Kampanya iptal edildi; bekleyen hedeflere mesaj gitmeyecek.');
      reloadHistory();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  useEffect(() => {
    const unfinished = history.data?.find(
      (item) => item.status === 'draft' || item.status === 'running',
    );
    if (unfinished && !activeId) setActiveId(unfinished.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.data]);

  useEffect(() => () => {
    abortRef.current = true;
  }, []);

  const est = estimate.data;
  const reasons = Object.entries(est?.reasons ?? {});
  const cap = max ? Number(max) : 0;
  const planned = est ? (cap > 0 ? Math.min(cap, est.eligible) : est.eligible) : null;
  const doneCount = (running?.sent ?? progress?.sent ?? 0) +
    (running?.skipped ?? progress?.skipped ?? 0) +
    (running?.failed ?? progress?.failed ?? 0);
  const totalCount = running?.total ?? progress?.processed ?? 0;

  return (
    <>
      <Card
        title="Toplu mesaj"
        subtitle="@sigo hesabından birden çok kullanıcıya; yanıtlar gelen kutusuna düşer."
      >
        {!canSend ? (
          <InfoBanner title="Salt okunur" tone="info">
            Toplu mesaj göndermek için <code>official_messages.send</code> yetkisi gerekir.
          </InfoBanner>
        ) : (
          <>
            <Tabs<Audience>
              tabs={[
                { id: 'all', label: 'Tüm kullanıcılar' },
                { id: 'publishers', label: 'Yayıncılar' },
                { id: 'segment', label: 'Filtreli kitle' },
                { id: 'selected', label: 'Seçili kullanıcılar', count: picked.length },
              ]}
              active={audience}
              onChange={setAudience}
            />

            {audience === 'publishers' && (
              <InfoBanner tone="info">
                Yalnızca başvurusu onaylanmış Sigo yayıncılarına gider. Yayıncının yanıtı Destek
                gelen kutusuna düşer. Yalnızca tek bir yayıncıya mesaj göndermek için Sigo
                Yayıncıları sayfasındaki başvuru detayını kullanabilirsin.
              </InfoBanner>
            )}

            {audience === 'segment' && (
              <div
                style={{
                  display: 'grid',
                  gap: 12,
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  marginTop: 12,
                }}
              >
                <Field label="Ülke kodu" hint="Örn. TR (iso 3166-1 alpha-2).">
                  <input
                    value={filters.country_code}
                    maxLength={2}
                    placeholder="TR"
                    onChange={(event) =>
                      setFilters({ ...filters, country_code: event.target.value.toUpperCase() })
                    }
                  />
                </Field>
                <Field label="Hesap dili" hint="Örn. tr, en, de.">
                  <input
                    value={filters.language}
                    maxLength={5}
                    placeholder="tr"
                    onChange={(event) =>
                      setFilters({ ...filters, language: event.target.value.toLowerCase() })
                    }
                  />
                </Field>
                <Field label="Cinsiyet">
                  <select
                    value={filters.gender}
                    onChange={(event) => setFilters({ ...filters, gender: event.target.value })}
                  >
                    {GENDERS.map((option) => (
                      <option key={option.label} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Son aktivite" hint="user_presence.last_seen_at.">
                  <select
                    value={filters.active_days}
                    onChange={(event) =>
                      setFilters({ ...filters, active_days: event.target.value })
                    }
                  >
                    {ACTIVE_WINDOWS.map((option) => (
                      <option key={option.label} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}

            {audience === 'selected' && (
              <div style={{ marginTop: 12 }}>
                <Field label="Kullanıcı ara" hint="En az 2 karakter; listeden seçtiklerin eklenir.">
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="@kullanıcıadı, ad veya soyad"
                  />
                </Field>
                {searchDebounced.length >= 2 && (
                  <div className="table-wrap" style={{ marginTop: 6 }}>
                    {targets.loading ? (
                      <Loading label="Aranıyor…" />
                    ) : targets.error ? (
                      <ErrorBox error={targets.error} onRetry={targets.reload} />
                    ) : (targets.data?.length ?? 0) === 0 ? (
                      <Empty title="Kullanıcı bulunamadı" />
                    ) : (
                      <table>
                        <thead>
                          <tr>
                            <th>Kullanıcı</th>
                            <th>Durum</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {targets.data!.map((target) => {
                            const added = picked.some((item) => item.user_id === target.user_id);
                            return (
                              <tr key={target.user_id}>
                                <td>
                                  <strong>{nameOf(target)}</strong>{' '}
                                  <span className="muted">@{target.username}</span>
                                </td>
                                <td>{target.status}</td>
                                <td>
                                  <button
                                    className="btn small"
                                    type="button"
                                    disabled={added}
                                    onClick={() => {
                                      setPicked((current) => [...current, target]);
                                      setSearch('');
                                    }}
                                  >
                                    {added ? 'Seçildi' : 'Ekle'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
                {picked.length > 0 && (
                  <div className="row gap" style={{ flexWrap: 'wrap', marginTop: 10 }}>
                    {picked.map((item) => (
                      <button
                        key={item.user_id}
                        type="button"
                        className="chip active"
                        title="Kaldırmak için tıkla"
                        onClick={() =>
                          setPicked((current) => current.filter((x) => x.user_id !== item.user_id))
                        }
                      >
                        @{item.username} ✕
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gap: 12,
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                marginTop: 14,
              }}
            >
              <Field
                label="Gönderim sınırı"
                hint="Son aktifliğe sıralanır; boş bırakılırsa herkese gider."
              >
                <input
                  type="number"
                  min={1}
                  value={max}
                  onChange={(event) => setMax(event.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="örn. 100"
                />
              </Field>
              <Field label="Kampanya adı" hint="Panel geçmişinde görünür, kullanıcı görmez.">
                <input
                  value={label}
                  maxLength={80}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="örn. yilbasi-dukurleri"
                />
              </Field>
            </div>

            <Field
              label="Mesaj"
              required
              hint="1–4000 karakter. Her hedefe @sigo hesabından normal bir balon olarak gider."
            >
              <textarea
                rows={5}
                maxLength={4000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Kullanıcılara gönderilecek toplu mesajı yazın…"
              />
            </Field>

            {estimate.error ? (
              <ErrorBox error={estimate.error} onRetry={estimate.reload} />
            ) : estimateReady ? (
              <div className="stats-grid" style={{ marginTop: 4 }}>
                <Stat label="Havuz" value={formatNumber(est?.total ?? 0)} hint="aday kayıt" />
                <Stat
                  label="Gönderilecek"
                  value={formatNumber(planned ?? 0)}
                  hint={cap > 0 ? `${formatNumber(est?.eligible ?? 0)} uygun, limit ${cap}` : 'uygun kullanıcı'}
                  tone="accent"
                />
                <Stat
                  label="Atlanacak"
                  value={formatNumber(est?.skipped ?? 0)}
                  hint={reasons.map(([key, value]) => `${REASON_LABEL[key] ?? key} ${value}`).join(' · ') || '—'}
                  tone="warning"
                />
                <Stat
                  label="Tahmini süre"
                  value={planned ? `${Math.max(1, Math.ceil(planned / 25))} parti` : '—'}
                  hint="parti başına 25 mesaj"
                />
              </div>
            ) : (
              <div className="muted" style={{ marginTop: 8 }}>
                Tahmin için en az bir kullanıcı seç.
              </div>
            )}

            {error && <div className="alert error">{error}</div>}
            {notice && <div className="alert success">{notice}</div>}

            <div
              className="row gap"
              style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}
            >
              <span className="muted">{body.length} / 4000</span>
              <button
                className="btn primary"
                type="button"
                disabled={!body.trim() || draining || planned === 0 || (audience === 'selected' && picked.length === 0)}
                onClick={() => void start()}
              >
                {draining ? 'Gönderim sürüyor…' : 'Kampanyayı başlat'}
              </button>
            </div>
          </>
        )}
      </Card>

      {running && (running.status === 'draft' || running.status === 'running' || progress) && (
        <Card
          title="Sürmekte olan kampanya"
          subtitle={running.label || running.body.slice(0, 60)}
          actions={
            <div className="row gap">
              {draining ? (
                <button className="btn small" type="button" onClick={stopDrain}>
                  Bu sekmede durdur
                </button>
              ) : (
                <button className="btn small" type="button" onClick={() => void drain(running.id)}>
                  Gönderime devam et
                </button>
              )}
              <button className="btn small danger" type="button" onClick={() => void cancel(running.id)}>
                Kampanyayı iptal et
              </button>
            </div>
          }
        >
          <div className="stats-grid">
            <Stat label="Durum" value={<Badge tone={STATUS_TONE[running.status] ?? 'gray'}>{running.status}</Badge>} />
            <Stat label="Gönderilen" value={formatNumber(running.sent)} tone="positive" />
            <Stat label="Atlanan" value={formatNumber(running.skipped)} tone="warning" />
            <Stat label="Hatalı" value={formatNumber(running.failed)} tone="danger" />
            <Stat label="Bekleyen" value={formatNumber(running.pending)} />
            <Stat
              label="Okuyan"
              value={formatNumber(statsById.get(running.id)?.read_count ?? 0)}
              hint="Mesajı açan hesap"
              tone="positive"
            />
          </div>
          <div style={{ marginTop: 10 }}>
            <Progress done={doneCount} total={Math.max(totalCount, doneCount)} />
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {formatNumber(doneCount)} / {formatNumber(Math.max(totalCount, doneCount))} işlendi
              {progress ? ` · son parti ${progress.processed}` : ''} ·{' '}
              {draining ? 'tarayıcı sekmeleri canlı tutmalı; yarıda kesersen “devam et” ile sürer.' : 'duraklatıldı.'}
            </div>
          </div>
        </Card>
      )}

      <Card
        title="Kampanya geçmişi"
        subtitle="Son 10 kampanya; okuyan hesapları ve hedef dökümünü görebilirsin."
        padded={false}
        actions={
          <button className="btn small" type="button" onClick={reloadHistory}>
            Yenile
          </button>
        }
      >
        <div style={{ padding: '0 16px 16px' }}>
          {history.loading && !history.data && <Loading label="Geçmiş yükleniyor…" />}
          {history.error && <ErrorBox error={history.error} onRetry={reloadHistory} />}
          {readStats.error && <ErrorBox error={readStats.error} onRetry={readStats.reload} />}
          {(history.data?.length ?? 0) === 0 && !history.loading && !history.error ? (
            <Empty title="Henüz kampanya yok" hint="Yukarıdan ilk toplu mesajını oluştur." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kampanya</th>
                    <th>Kitle</th>
                    <th>Durum</th>
                    <th>Gönderim</th>
                    <th>Okuma</th>
                    <th>Oluşturan</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(history.data ?? []).map((row) => {
                    const stat = statsById.get(row.id);
                    const readCount = stat?.read_count ?? 0;
                    const sentForRate = stat?.sent_count ?? row.sent;
                    const readPct = sentForRate > 0 ? Math.round((readCount / sentForRate) * 100) : 0;
                    return (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.label || '—'}</strong>
                        <div className="muted" style={{ maxWidth: 260 }}>
                          {row.body.length > 60 ? `${row.body.slice(0, 60)}…` : row.body}
                        </div>
                      </td>
                      <td className="muted">
                        {row.audience === 'selected'
                          ? 'seçili'
                          : row.audience === 'segment'
                            ? `filtreli ${Object.keys(row.filters ?? {}).length ? '' : '(boş)'}`
                            : row.audience === 'publishers'
                              ? 'yayıncılar'
                              : 'tümü'}
                        {row.audience === 'segment' && Object.keys(row.filters ?? {}).length > 0 && (
                          <div style={{ fontSize: 11 }}>
                            {Object.entries(row.filters ?? {})
                              .map(([key, value]) => `${key}=${value}`)
                              .join(', ')}
                          </div>
                        )}
                      </td>
                      <td>
                        <Badge tone={STATUS_TONE[row.status] ?? 'gray'}>{row.status}</Badge>
                      </td>
                      <td className="muted">
                        {formatNumber(row.sent)}/{formatNumber(row.total)}
                        {row.failed > 0 ? ` · ${row.failed} hata` : ''}
                        {row.pending > 0 ? ` · ${row.pending} bekliyor` : ''}
                      </td>
                      <td>
                        <button
                          className="btn tiny"
                          type="button"
                          title="Bu mesajı okuyan hesapları listele"
                          disabled={row.sent <= 0}
                          onClick={() => setDetail({ campaign: row, initialView: 'read' })}
                        >
                          <strong>{readStats.data ? formatNumber(readCount) : '…'}</strong> okudu
                        </button>
                        <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                          {formatNumber(sentForRate)} gönderim · %{readPct}
                        </div>
                      </td>
                      <td className="muted">@{row.creator_username ?? '—'}</td>
                      <td className="muted" title={formatDateTime(row.created_at)}>
                        {relativeTime(row.created_at)}
                      </td>
                      <td>
                        <div className="row gap">
                          <button
                            className="btn small"
                            type="button"
                            onClick={() => setDetail({ campaign: row })}
                          >
                            Detay
                          </button>
                          {row.pending > 0 && row.status !== 'cancelled' && canSend ? (
                            <button
                              className="btn small danger"
                              type="button"
                              onClick={() => void cancel(row.id)}
                            >
                              İptal
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {detail && (
        <RecipientModal
          key={`${detail.campaign.id}:${detail.initialView ?? 'all'}`}
          campaign={detail.campaign}
          initialView={detail.initialView}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  );
}
