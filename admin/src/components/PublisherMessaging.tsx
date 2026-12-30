import { useEffect, useRef, useState } from 'react';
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
import type { Paged } from '../lib/types';

/**
 * Yayıncılara özel mesaj (20270230500000).
 *
 * Mesajlar @sigo resmî hesabından normal sohbet balonu olarak gider; yayıncı
 * yanıtladığında sohbet Destek gelen kutusuna düşer. Kitle yalnızca onaylı
 * Sigo yayıncılarıdır (official_broadcast_audience 'publishers'). Gönderim
 * OfficialBroadcast ile aynı kampanya kuyruğundan parti parti boşaltılır.
 */

type Mode = 'all' | 'selected';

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
  audience: string;
  filters: Record<string, unknown> | null;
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

interface PublisherPick {
  user_id: string;
  username: string;
  display_name: string | null;
  country_code: string | null;
  status: string;
}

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

function isPublisherCampaign(campaign: Campaign): boolean {
  return (
    campaign.audience === 'publishers' ||
    (campaign.audience === 'selected' && campaign.filters?.publisher_scope === true)
  );
}

function pickName(row: PublisherPick): string {
  return row.display_name?.trim() || row.username || '—';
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

function RecipientModal({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const rows = useAsync<Recipient[]>(
    () =>
      rpc<Recipient[]>('admin_official_broadcast_recipients', {
        p_broadcast_id: campaign.id,
        p_status: status || null,
        p_limit: limit,
        p_offset: offset,
      }),
    [campaign.id, status, offset],
  );
  const data = rows.data ?? [];
  const total = data[0]?.total ?? 0;

  useEffect(() => {
    setOffset(0);
  }, [status]);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={campaign.label || 'Yayıncı mesajı hedefleri'}
      subtitle={`${formatNumber(campaign.sent)} gönderildi · ${formatNumber(campaign.skipped)} atlandı · ${formatNumber(campaign.failed)} hatalı`}
    >
      <div className="row gap" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        {[
          { value: '', label: 'Tümü' },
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
      {rows.loading && data.length === 0 && <Loading label="Hedefler yükleniyor…" />}
      {rows.error && <ErrorBox error={rows.error} onRetry={rows.reload} />}
      {!rows.loading && !rows.error && data.length === 0 && (
        <Empty title="Bu görünümde kayıt yok" />
      )}
      {data.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Yayıncı</th>
                <th>Ülke</th>
                <th>Durum</th>
                <th>Gerekçe</th>
                <th>Gönderim</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.user_id}>
                  <td>
                    <strong>@{row.username ?? '—'}</strong>
                    <div className="muted">
                      {[row.first_name, row.last_name].filter(Boolean).join(' ') || '—'}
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
        </div>
      )}
    </Modal>
  );
}

export function PublisherMessaging() {
  const { hasPermission } = useAuth();
  const canSend = hasPermission('official_messages.send');

  const [mode, setMode] = useState<Mode>('all');
  const [picked, setPicked] = useState<PublisherPick[]>([]);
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

  const [detail, setDetail] = useState<Campaign | null>(null);

  const history = useAsync<Campaign[]>(
    () => rpc<Campaign[]>('admin_official_broadcasts', { p_limit: 20 }),
    [],
  );
  const candidates = useAsync<Paged<PublisherPick>>(
    () =>
      searchDebounced.length >= 2
        ? rpc<Paged<PublisherPick>>('admin_publishers', {
            p_status: 'approved',
            p_search: searchDebounced,
            p_limit: 20,
            p_offset: 0,
          })
        : Promise.resolve({ rows: [], total: 0, limit: 20, offset: 0 } as unknown as Paged<PublisherPick>),
    [searchDebounced],
  );

  const campaigns = (history.data ?? []).filter(isPublisherCampaign);
  const running = campaigns.find((item) => item.id === activeId) ?? null;

  const selectedIds = picked.map((item) => item.user_id);
  const filters = mode === 'selected' ? { publisher_scope: true } : {};
  const estimateReady = mode !== 'selected' || picked.length > 0;

  const estimate = useAsync<Estimate | null>(
    () =>
      estimateReady
        ? rpc<Estimate>('admin_official_broadcast_estimate', {
            p_audience: mode === 'all' ? 'publishers' : 'selected',
            p_user_ids: mode === 'selected' ? selectedIds : null,
            p_filters: filters,
          })
        : Promise.resolve(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, picked.length, JSON.stringify(selectedIds)],
  );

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
      history.reload();
      estimate.reload();
    }
  };

  const start = async () => {
    const text = body.trim();
    if (!text || draining) return;
    if (mode === 'selected' && picked.length === 0) return;
    setError(null);
    setNotice(null);
    try {
      const created = await rpc<CreateResult>('admin_official_broadcast_create', {
        p_body: text,
        p_audience: mode === 'all' ? 'publishers' : 'selected',
        p_user_ids: mode === 'selected' ? selectedIds : null,
        p_filters: filters,
        p_label: label.trim() || null,
        p_max: max ? Number(max) : null,
      });
      setNotice(
        `Yayıncı mesajı başlatıldı: ${formatNumber(created.pending)} hedef, ${formatNumber(created.skipped)} atlandı.`,
      );
      setBody('');
      setLabel('');
      history.reload();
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
      setNotice('Yayıncı mesajı iptal edildi; bekleyen hedeflere mesaj gitmeyecek.');
      history.reload();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  useEffect(() => {
    const unfinished = campaigns.find(
      (item) => item.status === 'draft' || item.status === 'running',
    );
    if (unfinished && !activeId) setActiveId(unfinished.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.data]);

  useEffect(
    () => () => {
      abortRef.current = true;
    },
    [],
  );

  const est = estimate.data;
  const reasons = Object.entries(est?.reasons ?? {});
  const cap = max ? Number(max) : 0;
  const planned = est ? (cap > 0 ? Math.min(cap, est.eligible) : est.eligible) : null;
  const doneCount =
    (running?.sent ?? progress?.sent ?? 0) +
    (running?.skipped ?? progress?.skipped ?? 0) +
    (running?.failed ?? progress?.failed ?? 0);
  const totalCount = running?.total ?? progress?.processed ?? 0;

  return (
    <>
      <Card
        title="Yayıncılara özel mesaj"
        subtitle="@sigo hesabından yalnızca onaylı Sigo yayıncılarına; yanıtlar uygulamadaki Mesajlar > Destek kutusuna düşer."
      >
        {!canSend ? (
          <InfoBanner title="Salt okunur" tone="info">
            Yayıncılara toplu mesaj göndermek için <code>official_messages.send</code> yetkisi
            gerekir. Tekil yayıncıya mesaj için başvuru detayındaki mesaj kutusunu kullanabilirsin.
          </InfoBanner>
        ) : (
          <>
            <Tabs<Mode>
              tabs={[
                { id: 'all', label: 'Tüm yayıncılar' },
                { id: 'selected', label: 'Seçili yayıncılar', count: picked.length },
              ]}
              active={mode}
              onChange={setMode}
            />

            {mode === 'selected' && (
              <div style={{ marginTop: 12 }}>
                <Field
                  label="Onaylı yayıncı ara"
                  hint="En az 2 karakter; yalnızca onaylı yayıncılar listelenir."
                >
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="@kullanıcıadı veya ad"
                  />
                </Field>
                {searchDebounced.length >= 2 && (
                  <div className="table-wrap" style={{ marginTop: 6 }}>
                    {candidates.loading ? (
                      <Loading label="Aranıyor…" />
                    ) : candidates.error ? (
                      <ErrorBox error={candidates.error} onRetry={candidates.reload} />
                    ) : (candidates.data?.rows.length ?? 0) === 0 ? (
                      <Empty
                        title="Onaylı yayıncı bulunamadı"
                        hint="Yalnızca başvurusu onaylanmış yayıncılara mesaj gönderilebilir."
                      />
                    ) : (
                      <table>
                        <thead>
                          <tr>
                            <th>Yayıncı</th>
                            <th>Ülke</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {candidates.data!.rows.map((candidate) => {
                            const added = picked.some((item) => item.user_id === candidate.user_id);
                            return (
                              <tr key={candidate.user_id}>
                                <td>
                                  <strong>{pickName(candidate)}</strong>{' '}
                                  <span className="muted">@{candidate.username}</span>
                                </td>
                                <td className="muted">{(candidate.country_code ?? '—').toUpperCase()}</td>
                                <td>
                                  <button
                                    className="btn small"
                                    type="button"
                                    disabled={added}
                                    onClick={() => {
                                      setPicked((current) => [
                                        ...current,
                                        {
                                          user_id: candidate.user_id,
                                          username: candidate.username,
                                          display_name: candidate.display_name,
                                          country_code: candidate.country_code,
                                          status: candidate.status,
                                        },
                                      ]);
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
                hint="Son aktifliğe sıralanır; boş bırakılırsa tüm uygun yayıncılara gider."
              >
                <input
                  type="number"
                  min={1}
                  value={max}
                  onChange={(event) => setMax(event.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="örn. 50"
                />
              </Field>
              <Field label="Kampanya adı" hint="Panel geçmişinde görünür, yayıncı görmez.">
                <input
                  value={label}
                  maxLength={80}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="örn. yayinci-duyurusu"
                />
              </Field>
            </div>

            <Field
              label="Mesaj"
              required
              hint="1–4000 karakter. Her yayıncıya @sigo hesabından normal bir balon olarak gider."
            >
              <textarea
                rows={5}
                maxLength={4000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Yayıncılara gönderilecek özel mesajı yazın…"
              />
            </Field>

            {estimate.error ? (
              <ErrorBox error={estimate.error} onRetry={estimate.reload} />
            ) : estimateReady ? (
              <div className="stats-grid" style={{ marginTop: 4 }}>
                <Stat label="Yayıncı havuzu" value={formatNumber(est?.total ?? 0)} hint="onaylı kayıt" />
                <Stat
                  label="Gönderilecek"
                  value={formatNumber(planned ?? 0)}
                  hint={
                    cap > 0 ? `${formatNumber(est?.eligible ?? 0)} uygun, limit ${cap}` : 'uygun yayıncı'
                  }
                  tone="accent"
                />
                <Stat
                  label="Atlanacak"
                  value={formatNumber(est?.skipped ?? 0)}
                  hint={
                    reasons.map(([key, value]) => `${REASON_LABEL[key] ?? key} ${value}`).join(' · ') ||
                    '—'
                  }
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
                Tahmin için en az bir yayıncı seç.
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
                disabled={
                  !body.trim() ||
                  draining ||
                  planned === 0 ||
                  (mode === 'selected' && picked.length === 0)
                }
                onClick={() => void start()}
              >
                {draining ? 'Gönderim sürüyor…' : 'Mesajı gönder'}
              </button>
            </div>
          </>
        )}
      </Card>

      {running && (running.status === 'draft' || running.status === 'running' || progress) && (
        <Card
          title="Sürmekte olan yayıncı mesajı"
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
              <button
                className="btn small danger"
                type="button"
                onClick={() => void cancel(running.id)}
              >
                İptal et
              </button>
            </div>
          }
        >
          <div className="stats-grid">
            <Stat
              label="Durum"
              value={<Badge tone={STATUS_TONE[running.status] ?? 'gray'}>{running.status}</Badge>}
            />
            <Stat label="Gönderilen" value={formatNumber(running.sent)} tone="positive" />
            <Stat label="Atlanan" value={formatNumber(running.skipped)} tone="warning" />
            <Stat label="Hatalı" value={formatNumber(running.failed)} tone="danger" />
            <Stat label="Bekleyen" value={formatNumber(running.pending)} />
          </div>
          <div style={{ marginTop: 10 }}>
            <Progress done={doneCount} total={Math.max(totalCount, doneCount)} />
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {formatNumber(doneCount)} / {formatNumber(Math.max(totalCount, doneCount))} işlendi
              {progress ? ` · son parti ${progress.processed}` : ''} ·{' '}
              {draining
                ? 'tarayıcı sekmesi açık kalmalı; yarıda kesersen “devam et” ile sürer.'
                : 'duraklatıldı.'}
            </div>
          </div>
        </Card>
      )}

      <Card
        title="Yayıncı mesaj geçmişi"
        subtitle="Yalnızca yayıncılara gönderilen kampanyalar."
        padded={false}
        actions={
          <button className="btn small" type="button" onClick={history.reload}>
            Yenile
          </button>
        }
      >
        <div style={{ padding: '0 16px 16px' }}>
          {history.loading && !history.data && <Loading label="Geçmiş yükleniyor…" />}
          {history.error && <ErrorBox error={history.error} onRetry={history.reload} />}
          {campaigns.length === 0 && !history.loading && !history.error ? (
            <Empty
              title="Henüz yayıncı mesajı yok"
              hint="Yukarıdan ilk yayıncı mesajını oluştur."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kampanya</th>
                    <th>Kitle</th>
                    <th>Durum</th>
                    <th>Gönderim</th>
                    <th>Oluşturan</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.label || '—'}</strong>
                        <div className="muted" style={{ maxWidth: 260 }}>
                          {row.body.length > 60 ? `${row.body.slice(0, 60)}…` : row.body}
                        </div>
                      </td>
                      <td className="muted">
                        {row.audience === 'publishers' ? 'tüm yayıncılar' : 'seçili yayıncılar'}
                      </td>
                      <td>
                        <Badge tone={STATUS_TONE[row.status] ?? 'gray'}>{row.status}</Badge>
                      </td>
                      <td className="muted">
                        {formatNumber(row.sent)}/{formatNumber(row.total)}
                        {row.failed > 0 ? ` · ${row.failed} hata` : ''}
                        {row.pending > 0 ? ` · ${row.pending} bekliyor` : ''}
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
                            onClick={() => setDetail(row)}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {detail && <RecipientModal campaign={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
