import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { RestrictionsModal } from '../components/RestrictionsModal';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Loading,
  PageHeader,
  Pager,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatNumber } from '../lib/format';
import { accountStatus } from '../lib/labels';

type Metric = 'messages' | 'calls' | 'posts';

interface LeaderRow {
  user_id: string;
  username: string;
  first_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string;
  message_daily_limit: number | null;
  post_daily_limit: number | null;
  posts_blocked: boolean;
  messages_sent: number;
  calls_started: number;
  posts_created: number;
  metric_value: number;
}

interface LeadersPayload {
  metric: Metric;
  days: number;
  limit: number;
  offset: number;
  total: number;
  items: LeaderRow[];
}

const LIMIT = 25;

const METRIC_LABELS: Record<Metric, { label: string; column: string }> = {
  messages: { label: 'Mesaj', column: 'Gönderilen mesaj' },
  calls: { label: 'Arama', column: 'Başlatılan arama' },
  posts: { label: 'Gönderi', column: 'Paylaşılan gönderi' },
};

const DAY_OPTIONS = [1, 7, 30, 90];

export function Leaders() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('users.manage');
  const [metric, setMetric] = useState<Metric>('messages');
  const [days, setDays] = useState(7);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<LeaderRow | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<LeadersPayload>(
    () =>
      rpc<LeadersPayload>('admin_activity_leaders', {
        p_metric: metric,
        p_days: days,
        p_search: debouncedSearch.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [metric, days, debouncedSearch, offset],
  );

  const rows = data?.items ?? [];
  const meta = METRIC_LABELS[metric];

  return (
    <>
      <PageHeader
        title="Aktivite Liderleri"
        subtitle="Seçilen dönemde en çok mesaj atan, en çok arama başlatan ve en çok gönderi paylaşan hesaplar. Kısıtlamalar buradan veya kullanıcı detayından uygulanır."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
        }
      />

      <div className="row gap wrap" style={{ marginBottom: 12 }}>
        <Tabs<Metric>
          tabs={(Object.keys(METRIC_LABELS) as Metric[]).map((id) => ({
            id,
            label: METRIC_LABELS[id].label,
          }))}
          active={metric}
          onChange={(next) => {
            setMetric(next);
            setOffset(0);
          }}
        />
        <select
          className="input narrow"
          value={days}
          onChange={(event) => {
            setDays(Number(event.target.value));
            setOffset(0);
          }}
          aria-label="Dönem"
        >
          {DAY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              Son {value} gün
            </option>
          ))}
        </select>
        <label className="search-box">
          <Icon name="search" size={17} />
          <input
            placeholder="Kullanıcı adı, isim veya ID ara…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
        </label>
      </div>

      {loading && !data ? (
        <Loading label="Sıralama yükleniyor…" />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : rows.length === 0 ? (
        <Empty
          title="Kayıt bulunamadı"
          hint="Bu dönemde seçilen ölçüte göre etkinlik yok veya arama eşleşmiyor."
        />
      ) : (
        <Card padded={false}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Kullanıcı</th>
                  <th>{meta.column}</th>
                  <th>Mesaj</th>
                  <th>Arama</th>
                  <th>Gönderi</th>
                  <th>Hesap</th>
                  <th>Kısıtlama</th>
                  {canManage && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const status = accountStatus(row.account_status);
                  const restricted =
                    row.message_daily_limit != null ||
                    row.post_daily_limit != null ||
                    row.posts_blocked;
                  return (
                    <tr key={row.user_id}>
                      <td className="muted">{offset + index + 1}</td>
                      <td>
                        <Link to={`/users/${row.user_id}`}>
                          <strong>@{row.username}</strong>
                        </Link>
                        {row.first_name && <div className="small muted">{row.first_name}</div>}
                      </td>
                      <td>
                        <strong>{formatNumber(row.metric_value)}</strong>
                      </td>
                      <td>{formatNumber(row.messages_sent)}</td>
                      <td>{formatNumber(row.calls_started)}</td>
                      <td>{formatNumber(row.posts_created)}</td>
                      <td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td>
                        {!restricted ? (
                          <span className="muted small">Yok</span>
                        ) : (
                          <div className="row gap wrap">
                            {row.message_daily_limit != null && (
                              <Badge tone="amber">Mesaj: günde {row.message_daily_limit}</Badge>
                            )}
                            {row.posts_blocked && <Badge tone="red">Gönderi kapalı</Badge>}
                            {!row.posts_blocked && row.post_daily_limit != null && (
                              <Badge tone="amber">Gönderi: günde {row.post_daily_limit}</Badge>
                            )}
                          </div>
                        )}
                      </td>
                      {canManage && (
                        <td>
                          <button
                            className="btn small"
                            onClick={() => setTarget(row)}
                          >
                            Kısıtla
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <Pager
              total={data?.total ?? 0}
              limit={LIMIT}
              offset={offset}
              onChange={setOffset}
            />
          </div>
        </Card>
      )}

      {target && (
        <RestrictionsModal
          open={!!target}
          userId={target.user_id}
          username={target.username}
          onClose={() => setTarget(null)}
          onSaved={() => {
            setTarget(null);
            reload();
          }}
        />
      )}
    </>
  );
}
