import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
} from '../components/ui';
import { LiveCallWatchModal, type LiveCallTarget } from '../components/LiveCallWatchModal';
import { useAuth } from '../auth/AuthProvider';
import { useAsync } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatCoins, formatDateTime, shortId } from '../lib/format';
import type { Paged } from '../lib/types';

interface LiveCallRow {
  id: string;
  room_name: string;
  status: string;
  price_per_minute: number;
  created_at: string;
  answered_at: string | null;
  caller_id: string;
  caller_username: string;
  caller_country: string | null;
  callee_id: string;
  callee_username: string;
  callee_country: string | null;
}

const LIVE_LIMIT = 50;
const POLL_MS = 5000;

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function LiveCalls() {
  const { me, hasPermission } = useAuth();
  const canMonitor =
    hasPermission('calls.view') &&
    Boolean(me && ['super_admin', 'admin', 'moderator'].includes(me.role));
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<LiveCallTarget | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const { data, loading, error, reload } = useAsync<Paged<LiveCallRow>>(
    () =>
      rpc('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: null,
        p_limit: LIVE_LIMIT,
        p_offset: 0,
      }),
    [],
  );

  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const latestDataRef = useRef(data);
  latestDataRef.current = data;

  useEffect(() => {
    if (data) setLastUpdated(Date.now());
  }, [data]);

  // Yalnızca sayfa görünürken ve izleme penceresi açık değilken yenilenir.
  useEffect(() => {
    if (!canMonitor) return undefined;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (selectedRef.current) return;
      reloadRef.current();
    };
    const timer = window.setInterval(tick, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [canMonitor]);

  // Süre sayacı yalnızca yerel olarak işler; ek ağ isteği üretmez.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const rows = useMemo(() => {
    const list = data?.rows ?? [];
    const query = search.trim().toLowerCase().replace(/^@/, '');
    if (!query) return list;
    return list.filter((row) =>
      [row.caller_username, row.callee_username, row.room_name, row.id]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query)),
    );
  }, [data, search]);

  const openWatch = useCallback((row: LiveCallRow) => {
    setSelected({
      id: row.id,
      room_name: row.room_name,
      caller_id: row.caller_id,
      caller_username: row.caller_username,
      callee_id: row.callee_id,
      callee_username: row.callee_username,
      answered_at: row.answered_at,
    });
  }, []);

  if (!canMonitor) {
    return (
      <>
        <PageHeader title="Görüntülü Görüşenler" subtitle="Canlı görüşme denetimi" />
        <InfoBanner tone="danger" title="Yetki gerekli">
          Canlı görüşme izleme yalnızca süper admin, admin ve moderatör rolleri için açıktır.
        </InfoBanner>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Görüntülü Görüşenler"
        subtitle="Şu anda görüntülü görüşen kullanıcılar; bir görüşmeyi seçip canlı izleyin."
        actions={
          <button className="btn subtle" onClick={() => reload()} disabled={loading}>
            Yenile
          </button>
        }
      />

      <InfoBanner tone="warning" title="Denetim bildirimi">
        İzlemeye başladığınızda görüşme taraflarının ekranında herhangi bir uyarı veya rozet
        görünmez; izleme sessizce yapılır. İzleme başlangıcı denetim kaydına yazılır; canlı izleme
        sırasında görüntü veya ses kaydı alınmaz. Kayıtlar yalnızca “Görüşme Kayıtları” ekranında
        seçilen kullanıcılar için ayrıca alınır. Liste yalnızca sayfa açık ve görünürken 5 saniyede
        bir yenilenir.
      </InfoBanner>

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı, oda veya görüşme ID ara…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <Badge tone="green">
            <span className="live-dot" /> {rows.length} canlı görüşme
          </Badge>
          {lastUpdated && (
            <span className="muted live-updated">Son güncelleme: {new Date(lastUpdated).toLocaleTimeString('tr-TR')}</span>
          )}
        </div>

        {error && !data && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            {error && (
              <div className="pad">
                <ErrorBox error={error} onRetry={reload} />
              </div>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Görüşme</th>
                    <th>Arayan</th>
                    <th>Cevaplayan</th>
                    <th>Başlangıç</th>
                    <th>Süre</th>
                    <th>Ücret/dk</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td title={row.id}>
                        <span className="mono">{shortId(row.id)}</span>
                        <small className="block muted mono">{row.room_name}</small>
                      </td>
                      <td>
                        <Link to={`/users/${row.caller_id}`}>@{row.caller_username}</Link>
                        <small className="block muted">{row.caller_country ?? '—'}</small>
                      </td>
                      <td>
                        <Link to={`/users/${row.callee_id}`}>@{row.callee_username}</Link>
                        <small className="block muted">{row.callee_country ?? '—'}</small>
                      </td>
                      <td>{formatDateTime(row.answered_at ?? row.created_at)}</td>
                      <td>
                        <span className="live-elapsed">{formatElapsed(row.answered_at, now)}</span>
                      </td>
                      <td>{formatCoins(row.price_per_minute)}</td>
                      <td className="right">
                        <button className="btn small primary" onClick={() => openWatch(row)}>
                          <span className="live-dot" /> İzle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <Empty
                title="Aktif görüntülü görüşme yok"
                hint={
                  search.trim()
                    ? 'Aramayla eşleşen görüşme bulunamadı.'
                    : 'Kullanıcılar görüntülü görüşmeye başladığında burada anında listelenir.'
                }
              />
            ) : null}
          </>
        )}
      </Card>

      <LiveCallWatchModal call={selected} onClose={() => setSelected(null)} />
    </>
  );
}
