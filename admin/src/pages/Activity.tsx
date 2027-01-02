import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Card,
  Chip,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Stat,
  type BadgeTone,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  formatDateTime,
  formatNumber,
  formatTime,
  relativeTime,
  shortId,
} from '../lib/format';
import {
  CHANNEL_FILTER_ORDER,
  channelLabel,
  channelTone,
  subChannelLabel,
} from '../lib/traffic';

interface TodayChannel {
  channel: string;
  visitors: number;
}

interface Overview {
  generated_at: string;
  active_now: number;
  active_app: number;
  active_web: number;
  today_unique: number;
  today_app_unique: number;
  today_web_unique: number;
  today_web_human: number;
  today_ai_visitors: number;
  today_channels: TodayChannel[];
  unclassified_sessions: number;
  today_sessions: number;
  total_app_unique: number;
  total_web_unique: number;
  total_sessions: number;
  new_members_today: number;
}

interface SessionRow {
  id: string;
  source: 'app' | 'web';
  user_id: string | null;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  visitor_key: string;
  country: string | null;
  city: string | null;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  entry_page: string | null;
  current_page: string | null;
  referrer: string | null;
  referrer_host: string | null;
  source_query: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  channel: string | null;
  sub_channel: string | null;
  is_bot: boolean;
  user_agent: string | null;
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  is_active: boolean;
  visit_count: number;
}

interface SessionsResult {
  total: number;
  rows: SessionRow[];
}

interface TimelineEvent {
  id: number;
  type: 'page_view' | 'page_leave' | 'action';
  name: string;
  page: string | null;
  duration_ms: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface RecentSession {
  id: string;
  started_at: string;
  last_seen_at: string;
  ended_at: string | null;
  current_page: string | null;
  country: string | null;
  channel: string | null;
}

interface AcquisitionRow {
  channel: string | null;
  sub_channel: string | null;
  utm_source: string | null;
  agency_code: string | null;
  created_at: string;
}

interface TimelineResult {
  session: SessionRow & { acquisition?: AcquisitionRow[] };
  events: TimelineEvent[];
  recent_sessions: RecentSession[];
}

const LIMIT = 50;
const REFRESH_MS = 15_000;

const ACTION_LABELS: Record<string, string> = {
  post_created: 'Gönderi paylaştı',
  message_sent: 'Mesaj gönderdi',
  call_started: 'Arama başlattı',
  gift_sent: 'Hediye gönderdi',
  purchase_completed: 'Coin satın aldı',
  campaign_tapped: 'Kampanyaya tıkladı',
  campaign_shown: 'Kampanya gösterildi',
};

const META_LABELS: Record<string, string> = {
  kind: 'Tür',
  mediaCount: 'Medya',
  hasCaption: 'Açıklama',
  attachments: 'Ek',
  surface: 'Yer',
  quantity: 'Adet',
  coins: 'Coin',
  packageCode: 'Paket',
  referrer: 'Geldiği yer',
  query: 'Giriş linki parametresi',
  bannerCode: 'Kampanya kodu',
  campaignCode: 'Kampanya kodu',
  template: 'Kampanya şablonu',
  targetKey: 'Kampanya hedefi',
  slot: 'Kampanya yeri',
};

function sourceMeta(source: string): { label: string; tone: BadgeTone } {
  return source === 'app'
    ? { label: 'Uygulama', tone: 'violet' }
    : { label: 'Site', tone: 'blue' };
}

function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '—';
  const seconds = Math.max(0, Math.round(Number(ms) / 1000));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (minutes < 60) return rem ? `${minutes} dk ${rem} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours} sa ${restMinutes} dk` : `${hours} sa`;
}

function deviceText(row: SessionRow): string {
  if (row.source === 'web') {
    const parts = [
      [row.os_name, row.os_version].filter(Boolean).join(' '),
      row.browser,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : '—';
  }
  const parts = [
    row.device_model,
    [row.os_name, row.os_version].filter(Boolean).join(' '),
    row.app_version ? `v${row.app_version}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

function visitorName(row: SessionRow): string {
  if (row.username) return `@${row.username}`;
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  if (full) return full;
  return row.source === 'web' ? 'Anonim ziyaretçi' : 'Kullanıcı';
}

function locationText(row: SessionRow): string {
  const parts = [row.country, row.city].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Bilinmiyor';
}

function eventTitle(event: TimelineEvent): string {
  if (event.type === 'page_view') return 'Sayfa açıldı';
  if (event.type === 'page_leave') return 'Sayfadan ayrıldı';
  return ACTION_LABELS[event.name] ?? `Aksiyon: ${event.name}`;
}

function metaLine(metadata: Record<string, unknown> | null): string {
  if (!metadata) return '';
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${META_LABELS[key] ?? key}: ${String(value)}`)
    .join(' · ');
}

export function Activity() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [source, setSource] = useState(params.get('source') ?? '');
  const [channel, setChannel] = useState(params.get('channel') ?? '');
  const [bots, setBots] = useState(params.get('bots') === '1');
  const [active, setActive] = useState('');
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const debouncedSearch = useDebouncedValue(search, 350);

  // Trafik Kaynağı sayfasından gelen ?channel= / ?search= bağlantılarını
  // adres çubuğunda tutuyoruz ki paylaşılabilir ve geri düğümüyle bozulmasın.
  useEffect(() => {
    const next = new URLSearchParams();
    if (channel) next.set('channel', channel);
    if (source) next.set('source', source);
    if (bots) next.set('bots', '1');
    if (debouncedSearch.trim()) next.set('search', debouncedSearch.trim());
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, source, bots, debouncedSearch]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const overview = useAsync<Overview>(
    () => rpc('admin_activity_overview'),
    [tick],
  );
  const sessions = useAsync<SessionsResult>(
    () =>
      rpc('admin_activity_sessions', {
        p_source: source || null,
        p_search: debouncedSearch.trim() || null,
        p_active: active === '' ? null : active === 'active',
        p_channel: channel || null,
        p_include_bots: bots,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [tick, source, active, channel, bots, debouncedSearch, offset],
  );

  const stats = overview.data;

  return (
    <>
      <PageHeader
        title="Ziyaretçiler"
        subtitle="Sigo uygulaması ve sigochat.com için canlı ziyaretçi oturumları, sayfa süreleri ve önemli aksiyonlar. Liste 15 saniyede bir yenilenir."
        actions={
          <div className="row gap">
            <Link className="btn small" to="/traffic">
              Trafik Kaynağı
            </Link>
            <button
              className="btn small"
              onClick={() => {
                overview.reload();
                sessions.reload();
              }}
            >
              Yenile
            </button>
          </div>
        }
      />

      {overview.error && !stats && <ErrorBox error={overview.error} onRetry={overview.reload} />}

      {stats && (
        <div className="stats-grid">
          <Stat
            label="Şu anda aktif"
            value={formatNumber(stats.active_now)}
            hint={`Uygulama ${formatNumber(stats.active_app)} · Site ${formatNumber(stats.active_web)}`}
            tone="accent"
          />
          <Stat
            label="Bugün tekil ziyaretçi"
            value={formatNumber(stats.today_unique)}
            hint={`Uygulama ${formatNumber(stats.today_app_unique)} · Site ${formatNumber(stats.today_web_unique)}`}
          />
          <Stat
            label="Bugün siteden (bot hariç)"
            value={formatNumber(stats.today_web_human)}
            hint={`Yapay zekâdan ${formatNumber(stats.today_ai_visitors)}`}
          />
          <Stat
            label="Bugün oturum"
            value={formatNumber(stats.today_sessions)}
            hint={`Bugün yeni üye: ${formatNumber(stats.new_members_today)}`}
          />
          <Stat
            label="Toplam tekil"
            value={formatNumber(stats.total_app_unique + stats.total_web_unique)}
            hint={`Uygulama ${formatNumber(stats.total_app_unique)} · Site ${formatNumber(stats.total_web_unique)}`}
          />
          <Stat
            label="Toplam oturum"
            value={formatNumber(stats.total_sessions)}
            hint={`Son güncelleme: ${relativeTime(stats.generated_at)}`}
          />
        </div>
      )}

      {stats && (stats.today_channels ?? []).length > 0 && (
        <Card
          title="Bugünün kanal kırılımı"
          subtitle="Sitedeki tekil ziyaretçiler; botlar hariç. Bir kanala tıklayarak o kanalın oturumlarını görebilirsiniz."
        >
          <div className="row gap wrap">
            {stats.today_channels.map((row) => (
              <Chip
                key={row.channel}
                active={channel === row.channel}
                count={formatNumber(row.visitors)}
                onClick={() => {
                  setChannel(channel === row.channel ? '' : row.channel);
                  setOffset(0);
                }}
              >
                {channelLabel(row.channel)}
              </Chip>
            ))}
            {stats.unclassified_sessions > 0 && (
              <span className="muted">
                Sınıflandırılmamış oturum: {formatNumber(stats.unclassified_sessions)}
              </span>
            )}
          </div>
        </Card>
      )}

      <InfoBanner tone="info">
        Telegram bildirimi yeni üye kaydında, kullanıcının günün ilk uygulama girişinde ve o günün
        ilk oturumunun çıkışında; sigochat.com'da ise her ziyaretçinin günün ilk site girişinde
        gönderilir. Aynı gün tekrar giren kullanıcılar ve site ziyaretçileri sessizce sayılır.
      </InfoBanner>

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı, ülke, sayfa, cihaz, referrer, utm…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm kaynaklar</option>
            <option value="app">Uygulama</option>
            <option value="web">Site</option>
          </select>
          <select
            className="input"
            value={channel}
            onChange={(event) => {
              setChannel(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm trafik kanalları</option>
            {CHANNEL_FILTER_ORDER.map((id) => (
              <option key={id} value={id}>
                {channelLabel(id)}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={active}
            onChange={(event) => {
              setActive(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            <option value="active">Şu anda aktif</option>
            <option value="inactive">Aktif değil</option>
          </select>
          <Chip
            active={bots}
            title="Bot tarayıcılarıyla gelen oturumları da listeler"
            onClick={() => {
              setBots((value) => !value);
              setOffset(0);
            }}
          >
            Botları göster
          </Chip>
          {(channel || bots) && (
            <button
              className="btn tiny"
              onClick={() => {
                setChannel('');
                setBots(false);
                setOffset(0);
              }}
            >
              Süzgeçleri temizle
            </button>
          )}
        </div>

        {sessions.error && (
          <div className="pad">
            <ErrorBox error={sessions.error} onRetry={sessions.reload} />
          </div>
        )}
        {sessions.loading && !sessions.data && <Loading label="Ziyaretçi oturumları yükleniyor…" />}

        {sessions.data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ziyaretçi</th>
                    <th>Kaynak</th>
                    <th>Nereden</th>
                    <th>Konum</th>
                    <th>Cihaz / İşletim sistemi</th>
                    <th>Sayfa</th>
                    <th>Başlangıç</th>
                    <th>Son görülme</th>
                    <th>Giriş</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sessions.data.rows.map((row) => {
                    const meta = sourceMeta(row.source);
                    return (
                      <tr key={row.id}>
                        <td>
                          {row.user_id ? (
                            <Link to={`/users/${row.user_id}`}>{visitorName(row)}</Link>
                          ) : (
                            <strong>{visitorName(row)}</strong>
                          )}
                          <small className="block muted mono">
                            {row.user_id ? shortId(row.user_id) : shortId(row.visitor_key)}
                          </small>
                        </td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={channelTone(row.channel)}>
                            {channelLabel(row.channel)}
                          </Badge>
                          <small className="block muted">
                            {row.sub_channel
                              ? subChannelLabel(row.channel, row.sub_channel)
                              : row.referrer_host ?? (row.utm_source ? `utm:${row.utm_source}` : '—')}
                            {row.is_bot ? ' · bot' : ''}
                          </small>
                        </td>
                        <td>{locationText(row)}</td>
                        <td>
                          {deviceText(row)}
                          <small className="block muted">{row.platform ?? '—'}</small>
                        </td>
                        <td>
                          <span className="mono">{row.current_page ?? '—'}</span>
                          {row.entry_page && row.entry_page !== row.current_page && (
                            <small className="block muted mono">Giriş: {row.entry_page}</small>
                          )}
                        </td>
                        <td>
                          {formatDateTime(row.started_at)}
                          <small className="block muted">{formatTime(row.started_at)}</small>
                        </td>
                        <td>
                          {row.is_active ? (
                            <Badge tone="green">Aktif</Badge>
                          ) : row.ended_at ? (
                            <Badge tone="gray">Kapandı</Badge>
                          ) : (
                            <Badge tone="slate">Hareketsiz</Badge>
                          )}
                          <small className="block muted">{relativeTime(row.last_seen_at)}</small>
                        </td>
                        <td>{formatNumber(row.visit_count)}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelectedId(row.id)}>
                            Detay
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {sessions.data.rows.length === 0 ? (
              <Empty title="Ziyaretçi oturumu bulunamadı" />
            ) : (
              <Pager
                total={sessions.data.total}
                limit={LIMIT}
                offset={offset}
                onChange={setOffset}
              />
            )}
          </>
        )}
      </Card>

      {selectedId && (
        <SessionModal sessionId={selectedId} onClose={() => setSelectedId(null)} />
      )}
    </>
  );
}

function SessionModal({
  sessionId,
  onClose,
}: {
  sessionId: string;
  onClose: () => void;
}) {
  const { data, loading, error, reload } = useAsync<TimelineResult>(
    () => rpc('admin_activity_timeline', { p_session_id: sessionId }),
    [sessionId],
  );

  const session = data?.session;
  const meta = session ? sourceMeta(session.source) : null;

  return (
    <Modal
      open
      wide
      title={session ? `Ziyaretçi · ${visitorName(session)}` : 'Ziyaretçi oturumu'}
      subtitle={
        session
          ? `${meta?.label ?? session.source} · ${formatDateTime(session.started_at)}`
          : 'Oturum zaman çizelgesi'
      }
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn small" onClick={reload}>
            Yenile
          </button>
          <button className="btn small primary" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading label="Oturum ayrıntıları yükleniyor…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && session && (
        <div className="stack">
          <KeyValue
            rows={[
              [
                'Ziyaretçi',
                session.user_id ? (
                  <Link to={`/users/${session.user_id}`}>{visitorName(session)}</Link>
                ) : (
                  visitorName(session)
                ),
              ],
              ['Kaynak', meta ? `${meta.label} (${session.source})` : session.source],
              [
                'Nereden geldi',
                <span className="row gap">
                  <Badge tone={channelTone(session.channel)}>{channelLabel(session.channel)}</Badge>
                  {session.sub_channel && (
                    <span className="muted">{subChannelLabel(session.channel, session.sub_channel)}</span>
                  )}
                  {session.is_bot && <Badge tone="red">Bot tarayıcısı</Badge>}
                </span>,
              ],
              [
                'Referrer',
                session.referrer ? (
                  <span className="mono break-any">{session.referrer}</span>
                ) : (
                  <span className="muted">Referrer başlığı yok (direkt veya etiketsiz giriş)</span>
                ),
              ],
              [
                'Kampanya etiketleri',
                session.utm_source || session.utm_medium || session.utm_campaign
                  ? [
                      session.utm_source && `utm_source=${session.utm_source}`,
                      session.utm_medium && `utm_medium=${session.utm_medium}`,
                      session.utm_campaign && `utm_campaign=${session.utm_campaign}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : '—',
              ],
              ['Ziyaretçi anahtarı', <span className="mono">{session.visitor_key}</span>],
              ['Konum', locationText(session)],
              ['Cihaz', deviceText(session)],
              [
                'Platform',
                [session.platform, session.os_name, session.os_version]
                  .filter(Boolean)
                  .join(' · ') || '—',
              ],
              [
                'Uygulama sürümü',
                session.app_version ? `v${session.app_version}` : '—',
              ],
              ['Giriş sayfası', <span className="mono">{session.entry_page ?? '—'}</span>],
              ['Son sayfa', <span className="mono">{session.current_page ?? '—'}</span>],
              ['Başlangıç', formatDateTime(session.started_at)],
              ['Son görülme', `${formatDateTime(session.last_seen_at)} (${relativeTime(session.last_seen_at)})`],
              ['Çıkış', session.ended_at ? formatDateTime(session.ended_at) : session.is_active ? 'Aktif oturum' : 'Kapanmadı / hareketsiz'],
              ['Toplam giriş', `${formatNumber(session.visit_count)} oturum`],
              ['Tarayıcı / UA', <small className="muted">{session.user_agent ?? '—'}</small>],
            ]}
          />

          {(data.session.acquisition ?? []).length > 0 && (
            <Card
              title="Hesabın kayıt kaynağı"
              subtitle="user_acquisition: kişinin hesap açarken taşındığı ilk temas. Ziyaret kanalından bağımsız ölçümdür."
            >
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kayıt kanalı</th>
                      <th>Alt kanal</th>
                      <th>utm_source</th>
                      <th>Ajans</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.session.acquisition ?? []).map((row, index) => (
                      <tr key={`${row.channel}-${index}`}>
                        <td>
                          <Badge tone={channelTone(row.channel)}>{channelLabel(row.channel)}</Badge>
                        </td>
                        <td>{row.sub_channel ? subChannelLabel(row.channel, row.sub_channel) : '—'}</td>
                        <td className="mono">{row.utm_source ?? '—'}</td>
                        <td className="mono">{row.agency_code ?? '—'}</td>
                        <td>{formatDateTime(row.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="Sayfa ve aksiyon zaman çizelgesi" padded>
            {data.events.length === 0 ? (
              <Empty title="Olay kaydı yok" hint="Bu oturumda henüz sayfa veya aksiyon olayı yok." />
            ) : (
              <ul className="timeline">
                {data.events.map((event) => {
                  const extra = metaLine(event.metadata);
                  return (
                    <li key={event.id}>
                      <span className="dot" />
                      <div>
                        <div>
                          <strong>{eventTitle(event)}</strong>
                          <span className="mono">{event.page ?? event.name}</span>
                          {event.type === 'page_leave' && event.duration_ms !== null && (
                            <Badge tone="amber">{formatDuration(event.duration_ms)}</Badge>
                          )}
                        </div>
                        {event.type === 'action' && extra && (
                          <small className="block muted">{extra}</small>
                        )}
                        {event.type === 'page_view' && extra && (
                          <small className="block muted">{extra}</small>
                        )}
                        <small className="block muted">{formatDateTime(event.created_at)}</small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Aynı ziyaretçinin son oturumları" padded={false}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Başlangıç</th>
                    <th>Son görülme</th>
                    <th>Bitiş</th>
                    <th>Son sayfa</th>
                    <th>Ülke</th>
                    <th>Nereden</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_sessions.map((item) => (
                    <tr key={item.id}>
                      <td>{formatDateTime(item.started_at)}</td>
                      <td>{formatDateTime(item.last_seen_at)}</td>
                      <td>{item.ended_at ? formatDateTime(item.ended_at) : '—'}</td>
                      <td className="mono">{item.current_page ?? '—'}</td>
                      <td>{item.country ?? '—'}</td>
                      <td>
                        {item.channel ? (
                          <Badge tone={channelTone(item.channel)}>{channelLabel(item.channel)}</Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </Modal>
  );
}
