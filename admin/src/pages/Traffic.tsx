import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  Chip,
  DateRange,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  Segmented,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatNumber, relativeTime } from '../lib/format';
import { AI_LABELS, STORE_LABELS, channelLabel, channelTone } from '../lib/traffic';

interface ChannelRow {
  channel: string;
  visitors: number;
  sessions: number;
  views: number;
  store_clicks: number;
  one_page_sessions: number;
  avg_seconds: number | null;
  share: number | null;
}

interface Traffic {
  generated_at: string;
  from: string;
  to: string;
  days: number;
  source: string;
  include_bots: boolean;
  totals: { sessions: number; visitors: number; bots: number };
  channels: ChannelRow[];
  ai: {
    visitors: number;
    sessions: number;
    assistants: { assistant: string; visitors: number; sessions: number }[];
  } | null;
  hosts: { host: string; visitors: number; sessions: number }[];
  campaigns: {
    utm_source: string;
    utm_medium: string | null;
    utm_campaign: string | null;
    channel: string;
    sessions: number;
  }[];
  trend: { day: string; channel: string; visitors: number }[];
  pages: { channel: string; page: string; sessions: number }[];
  store_clicks: { store: string; clicks: number; sessions: number }[];
  signups: { channel: string; users: number }[];
  signup_total: number;
}

const TREND_COLORS = ['#5b45e0', '#2563a8', '#0f8f6c', '#a56a06', '#7a3fb0', '#c23b3b', '#8a8794'];

function dayLabel(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}`;
}

function duration(seconds: number | null): string {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '—';
  const total = Math.round(Number(seconds));
  if (total < 60) return `${total} sn`;
  const minutes = Math.floor(total / 60);
  return minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
}

function isoDay(offsetDays: number): string {
  const now = new Date();
  const value = new Date(now.getTime() - offsetDays * 86_400_000);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
    value.getDate(),
  ).padStart(2, '0')}`;
}

export function Traffic() {
  const [from, setFrom] = useState(isoDay(6));
  const [to, setTo] = useState(isoDay(0));
  const [source, setSource] = useState<'web' | 'app' | 'all'>('web');
  const [bots, setBots] = useState(false);

  const { data, loading, error, reload } = useAsync<Traffic>(
    () =>
      rpc<Traffic>('admin_traffic_sources', {
        p_from: from,
        p_to: to,
        p_source: source === 'all' ? null : source,
        p_include_bots: bots,
      }),
    [from, to, source, bots],
  );

  const totals = data?.totals ?? { sessions: 0, visitors: 0, bots: 0 };
  const channels = data?.channels ?? [];
  const ai = data?.ai ?? null;
  const organic = channels.find((c) => c.channel === 'organic_search');
  const direct = channels.find((c) => c.channel === 'direct');
  const storeClicks = (data?.store_clicks ?? []).reduce((sum, s) => sum + Number(s.clicks), 0);
  const maxVisitors = channels.reduce((max, c) => Math.max(max, Number(c.visitors)), 0);
  const signups = data?.signups ?? [];
  const signupRows = signups.reduce((sum, s) => sum + Number(s.users), 0);

  const trend = useMemo(() => {
    const rows = data?.trend ?? [];
    const top = channels.slice(0, 6).map((c) => c.channel);
    const byDay = new Map<string, Record<string, number>>();
    for (const row of rows) {
      const bucket = byDay.get(row.day) ?? {};
      const key = top.includes(row.channel) ? row.channel : 'other';
      bucket[key] = (bucket[key] ?? 0) + Number(row.visitors);
      byDay.set(row.day, bucket);
    }
    const keys = [...top, 'other'].filter((key) =>
      [...byDay.values()].some((bucket) => (bucket[key] ?? 0) > 0),
    );
    const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const max = days.reduce(
      (best, [, bucket]) =>
        Math.max(best, keys.reduce((sum, key) => sum + (bucket[key] ?? 0), 0)),
      0,
    );
    return { days, keys, max, labels: keys.map((k) => (k === 'other' ? 'Diğer' : channelLabel(k))) };
  }, [data, channels]);

  return (
    <>
      <PageHeader
        title="Trafik Kaynağı"
        subtitle="Ziyaretçinin siteye nereden geldiği: yapay zekâ asistanları, arama motorları, mağazalar, sosyal kanallar ve direkt giriş. Kaynak, her oturumun ilk girişindeki referrer ve utm etiketinden türetilir."
        actions={
          <button className="btn small" onClick={reload}>
            Yenile
          </button>
        }
      />

      <Card padded={false}>
        <div className="toolbar traffic-controls">
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          <Segmented
            ariaLabel="Ölçülen yüzey"
            value={source}
            onChange={setSource}
            options={[
              { id: 'web', label: 'Site' },
              { id: 'app', label: 'Uygulama' },
              { id: 'all', label: 'Tümü' },
            ]}
          />
          <Chip active={bots} onClick={() => setBots((value) => !value)} title="Bot tarayıcılarını da sayar">
            Botları dahil et
          </Chip>
        </div>
      </Card>

      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading label="Trafik kaynakları yükleniyor…" />}

      {data && (
        <>
          <div className="stats-grid">
            <Stat
              label="Tekil ziyaretçi"
              value={formatNumber(totals.visitors)}
              hint={`${formatNumber(totals.sessions)} oturum · ${data.days} gün`}
              tone="accent"
            />
            <Stat
              label="Yapay zekâdan gelen"
              value={formatNumber(ai?.visitors ?? 0)}
              hint={
                ai?.assistants?.length
                  ? ai.assistants
                      .slice(0, 3)
                      .map((a) => `${AI_LABELS[a.assistant] ?? a.assistant} ${formatNumber(a.visitors)}`)
                      .join(' · ')
                  : 'Henüz yapay zekâ kaynağı ölçülmedi'
              }
            />
            <Stat
              label="Arama motorundan"
              value={formatNumber(organic?.visitors ?? 0)}
              hint={`Mağazadan ${formatNumber(channels.find((c) => c.channel === 'app_store')?.visitors ?? 0)}`}
            />
            <Stat
              label="Direkt giriş"
              value={formatNumber(direct?.visitors ?? 0)}
              hint="Referrer ve utm etiketi olmayan"
            />
            <Stat
              label="Mağaza tıklaması"
              value={formatNumber(storeClicks)}
              hint={`${formatNumber(data.signup_total)} yeni kayıt`}
            />
            {!bots && totals.bots > 0 && (
              <Stat
                label="Hariç tutulan bot"
                value={formatNumber(totals.bots)}
                hint="Botları dahil et ile görünür"
              />
            )}
          </div>

          <Card
            title="Kanallar"
            subtitle="Ziyaretçi = tekil ziyaretçi anahtarı. Mağaza tıklama ve kayıt aynı aralıktaki toplam sayılardır; kanal bazında eşleştirme ziyaretçi kimliği taşınana kadar yaklaşık kabul edilmelidir."
            padded={false}
          >
            {channels.length === 0 ? (
              <Empty title="Bu aralıkta ziyaretçi yok" hint="Tarih aralığını genişletin veya botları dahil edin." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kaynak</th>
                      <th>Ziyaretçi</th>
                      <th>Oturum</th>
                      <th>Görüntüleme</th>
                      <th>Mağaza tıklama</th>
                      <th>Tek sayfa</th>
                      <th>Ort. süre</th>
                      <th>Pay</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {channels.map((row) => (
                      <tr key={row.channel}>
                        <td>
                          <Badge tone={channelTone(row.channel)}>{channelLabel(row.channel)}</Badge>
                        </td>
                        <td>
                          <strong>{formatNumber(row.visitors)}</strong>
                          <span className="tsrc-bar">
                            <i style={{ width: `${Math.round((Number(row.visitors) / maxVisitors) * 100)}%` }} />
                          </span>
                        </td>
                        <td>{formatNumber(row.sessions)}</td>
                        <td>{formatNumber(row.views)}</td>
                        <td>{formatNumber(row.store_clicks)}</td>
                        <td>
                          {Math.round(
                            (Number(row.one_page_sessions) / Math.max(1, Number(row.sessions))) * 100,
                          )}{' '}
                          %
                        </td>
                        <td>{duration(row.avg_seconds)}</td>
                        <td>{row.share === null ? '—' : `${row.share} %`}</td>
                        <td className="right">
                          <Link className="btn tiny" to={`/activity?channel=${encodeURIComponent(row.channel)}`}>
                            Oturumlar
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="traffic-columns">
            <Card title="Günlük akış" subtitle="Gün bazında tekil ziyaretçi, kanal kırılımı">
              {trend.days.length === 0 ? (
                <Empty title="Günlük veri yok" />
              ) : (
                <div className="tsrc-trend">
                  {trend.days.map(([day, bucket]) => {
                    const total = trend.keys.reduce((sum, key) => sum + (bucket[key] ?? 0), 0);
                    return (
                      <div className="tsrc-trend-row" key={day}>
                        <span className="tsrc-trend-day">{dayLabel(day)}</span>
                        <span className="tsrc-trend-track">
                          {trend.keys.map((key, index) => {
                            const value = bucket[key] ?? 0;
                            if (!value) return null;
                            return (
                              <i
                                key={key}
                                title={`${trend.labels[index]}: ${value}`}
                                style={{
                                  background: TREND_COLORS[index % TREND_COLORS.length],
                                  width: `${(value / Math.max(1, trend.max)) * 100}%`,
                                }}
                              />
                            );
                          })}
                        </span>
                        <span className="tsrc-trend-total">{formatNumber(total)}</span>
                      </div>
                    );
                  })}
                  <div className="tsrc-legend">
                    {trend.keys.map((key, index) => (
                      <span key={key}>
                        <i style={{ background: TREND_COLORS[index % TREND_COLORS.length] }} />
                        {trend.labels[index]}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            <Card
              title="Yapay zekâ asistanları"
              subtitle="ChatGPT ve diğer asistanların cevabından tıklanan bağlantılar"
            >
              {!ai || (ai.assistants ?? []).length === 0 ? (
                <Empty title="Bu aralıkta yapay zekâ kaynağı yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Asistan</th>
                        <th>Ziyaretçi</th>
                        <th>Oturum</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {ai.assistants.map((row) => (
                        <tr key={row.assistant}>
                          <td>
                            <Badge tone="violet">{AI_LABELS[row.assistant] ?? row.assistant}</Badge>
                          </td>
                          <td>{formatNumber(row.visitors)}</td>
                          <td>{formatNumber(row.sessions)}</td>
                          <td className="right">
                            <Link className="btn tiny" to={`/activity?search=${encodeURIComponent(row.assistant)}`}>
                              Oturumlar
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div className="traffic-columns">
            <Card title="Yönlendiren siteler" subtitle="Referrer başlığına göre en çok gelen adresler">
              {(data.hosts ?? []).length === 0 ? (
                <Empty title="Referrer kaydı yok" />
              ) : (
                <ul className="tsrc-list">
                  {(data.hosts ?? []).map((row) => (
                    <li key={row.host}>
                      <Link to={`/activity?search=${encodeURIComponent(row.host)}`} className="mono">
                        {row.host}
                      </Link>
                      <span>
                        {formatNumber(row.visitors)} ziyaretçi · {formatNumber(row.sessions)} oturum
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Kampanya etiketleri" subtitle="Bağlantıda taşınan utm_source / utm_campaign">
              {(data.campaigns ?? []).length === 0 ? (
                <Empty title="Utm etiketi taşıyan ziyaret yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Kaynak</th>
                        <th>Ortam</th>
                        <th>Kampanya</th>
                        <th>Kanal</th>
                        <th>Oturum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.campaigns ?? []).map((row, index) => (
                        <tr key={`${row.utm_source}-${index}`}>
                          <td className="mono">{row.utm_source}</td>
                          <td className="mono">{row.utm_medium ?? '—'}</td>
                          <td className="mono">{row.utm_campaign ?? '—'}</td>
                          <td>
                            <Badge tone={channelTone(row.channel)}>{channelLabel(row.channel)}</Badge>
                          </td>
                          <td>{formatNumber(row.sessions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div className="traffic-columns">
            <Card
              title="Açılış sayfaları"
              subtitle="Her kanaldan gelenin ilk girdiği sayfa (en çok 5)"
              padded={false}
            >
              {(data.pages ?? []).length === 0 ? (
                <Empty title="Sayfa kaydı yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Kaynak</th>
                        <th>Açılış sayfası</th>
                        <th>Oturum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.pages ?? []).map((row, index) => (
                        <tr key={`${row.channel}-${row.page}-${index}`}>
                          <td>
                            <Badge tone={channelTone(row.channel)}>{channelLabel(row.channel)}</Badge>
                          </td>
                          <td className="mono">{row.page}</td>
                          <td>{formatNumber(row.sessions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Mağazaya yönelme" subtitle="Siteden Play / App Store bağlantısına tıklama">
              {(data.store_clicks ?? []).length === 0 ? (
                <Empty title="Bu aralıkta mağaza tıklaması yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Mağaza</th>
                        <th>Tıklama</th>
                        <th>Oturum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.store_clicks.map((row) => (
                        <tr key={row.store ?? 'unknown'}>
                          <td>{row.store ? (STORE_LABELS[row.store] ?? row.store) : 'Etiketsiz'}</td>
                          <td>{formatNumber(row.clicks)}</td>
                          <td>{formatNumber(row.sessions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card
              title="Kayıt kanalları"
              subtitle="user_acquisition: kişinin uygulamaya/web'e kayıt olurken taşındığı ilk temas"
            >
              {(data.signups ?? []).length === 0 ? (
                <Empty title="Bu aralıkta kayıt yok" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Kayıt kanalı</th>
                        <th>Kullanıcı</th>
                        <th>Pay</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.signups.map((row) => (
                        <tr key={row.channel}>
                          <td>
                            <Badge tone={channelTone(row.channel)}>{channelLabel(row.channel)}</Badge>
                          </td>
                          <td>{formatNumber(row.users)}</td>
                          <td>
                            {Math.round((Number(row.users) / Math.max(1, data.signup_total)) * 100)} %
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="pad">
                <small className="muted">
                  Aralıktaki toplam kayıt {formatNumber(data.signup_total)} · kaynak kaydı
                  taşımış {formatNumber(signupRows)} · son güncelleme{' '}
                  {relativeTime(data.generated_at)}
                </small>
              </div>
            </Card>
          </div>

          {(data.channels ?? []).some((c) => c.channel === 'unknown') && (
            <InfoBanner tone="warning">
              Bazı oturumlar hâlâ "Sınıflandırılmamış" görünüyor. Bunlar geçmişe dönük doldurma
              çalıştıktan sonra kalan veya referrer/utm bilgisi hiç olmayan oturumlardır.
            </InfoBanner>
          )}

          <InfoBanner tone="info">
            İki ayrı ölçüm katmanı vardır: <strong>ziyaret kanalı</strong> (sigochat.com oturumları)
            ve <strong>kayıt kanalı</strong> (hesap açan kişinin ilk teması). Web oturumları henüz
            ziyaretçi kimliğini hesaba bağlamadığı için kanal bazında dönüşme oranı hesaplanmaz;
            sayılar paralel okunmalıdır.
          </InfoBanner>
        </>
      )}
    </>
  );
}
