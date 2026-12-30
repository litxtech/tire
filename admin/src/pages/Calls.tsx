import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  shortId,
} from '../lib/format';
import { CALL_STATUS_OPTIONS, callStatus } from '../lib/labels';
import type { Paged } from '../lib/types';

interface CallRow {
  id: string;
  room_name: string;
  status: string;
  price_per_minute: number;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: string | null;
  billing_status: string;
  billed_seconds: number | null;
  charged_coins: number | null;
  caller_id: string;
  caller_username: string;
  caller_country: string | null;
  callee_id: string;
  callee_username: string;
  callee_country: string | null;
  computed_coins: number | null;
  shortfall_coins: number | null;
  bonus_coins_spent: number | null;
  purchased_coins_spent: number | null;
  earnings_net_minor: number | null;
  earnings_net_coins: number | null;
  commission_minor: number | null;
  commission_coins: number | null;
}

interface CallDetail extends Omit<CallRow, 'earnings_net_minor' | 'earnings_net_coins'> {
  billing_started_at: string | null;
  billing_last_verified_at: string | null;
  call_charge_id: string | null;
  commission_rate_bps: number | null;
  usd_per_coin_micros: number | null;
  gross_coins: number | null;
  gross_minor: number | null;
  net_minor: number | null;
  earnings_status: string | null;
}

const LIMIT = 25;

export function Calls() {
  const [params, setParams] = useSearchParams();
  const userId = params.get('user') ?? '';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<CallRow>>(
    () =>
      rpc('admin_list_calls', {
        p_search: debounced || null,
        p_status: status || null,
        p_user_id: userId || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, userId, offset],
  );
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Görüşmeler"
        subtitle="Çağrı metaverisi, süre ve faturalama kayıtları. Canlı izleme Görüntülü Görüşenler, seçili kullanıcıların görüşme kayıtları Görüşme Kayıtları ekranındadır."
        actions={
          userId && (
            <button
              className="btn subtle"
              onClick={() => {
                const next = new URLSearchParams(params);
                next.delete('user');
                setParams(next);
                setOffset(0);
              }}
            >
              Kullanıcı filtresini kaldır
            </button>
          )
        }
      />

      <InfoBanner tone="info">
        Bu modül çağrı kayıtlarını (taraf, süre, ücret, kazanç, komisyon) gösterir. Kaydedilen
        ses/görüntü dosyaları yalnızca seçili kullanıcılar için “Görüşme Kayıtları” ekranında izlenir
        ve indirilir; canlı görüşmeleri denetlemek için “Görüntülü Görüşenler” ekranını kullanın.
      </InfoBanner>

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Görüşme ID, oda adı, kullanıcı adı…"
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
            {CALL_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {userId && <Badge tone="blue">Kullanıcı filtresi: {shortId(userId)}</Badge>}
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
                    <th>Görüşme</th>
                    <th>Arayan</th>
                    <th>Cevaplayan</th>
                    <th>Durum</th>
                    <th>Süre</th>
                    <th>Ücret/dk</th>
                    <th>Tahsilat</th>
                    <th>Komisyon</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = callStatus(row.status);
                    return (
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
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>{row.duration_seconds != null ? `${formatNumber(row.duration_seconds)} sn` : '—'}</td>
                        <td>{formatNumber(row.price_per_minute)}</td>
                        <td>{formatCoins(row.charged_coins ?? 0)}</td>
                        <td>{formatMoneyMinor(row.commission_minor)}</td>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelected(row.id)}>
                            Detay
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Görüşme bulunamadı" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && <CallModal callId={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function CallModal({ callId, onClose }: { callId: string; onClose: () => void }) {
  const { data, loading, error, reload } = useAsync<CallDetail>(
    () => rpc('admin_get_call', { p_call_id: callId }),
    [callId],
  );

  return (
    <Modal
      open
      wide
      title={data ? `Görüşme · ${shortId(data.id)}` : 'Görüşme'}
      subtitle="Metaveri ve faturalama kayıtları; kayıtlı medya dosyaları Görüşme Kayıtları ekranındadır."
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
          <KeyValue
            rows={[
              ['Görüşme ID', <span className="mono">{data.id}</span>],
              ['Oda', <span className="mono">{data.room_name}</span>],
              ['Durum', <Badge tone={callStatus(data.status).tone}>{callStatus(data.status).label}</Badge>],
              ['Arayan', <Link to={`/users/${data.caller_id}`} onClick={onClose}>@{data.caller_username}</Link>],
              ['Cevaplayan', <Link to={`/users/${data.callee_id}`} onClick={onClose}>@{data.callee_username}</Link>],
              ['Dakika ücreti', formatCoins(data.price_per_minute)],
              ['Oluşturma', formatDateTime(data.created_at)],
              ['Cevaplanma', formatDateTime(data.answered_at)],
              ['Bitiş', formatDateTime(data.ended_at)],
              ['Süre', data.duration_seconds != null ? `${formatNumber(data.duration_seconds)} sn` : '—'],
              ['Bitiş nedeni', data.end_reason ?? '—'],
            ]}
          />
          <KeyValue
            rows={[
              ['Faturalama durumu', data.billing_status],
              ['Faturalama başlangıcı', formatDateTime(data.billing_started_at)],
              ['Son doğrulama', formatDateTime(data.billing_last_verified_at)],
              ['Faturalanan süre', data.billed_seconds != null ? `${formatNumber(data.billed_seconds)} sn` : '—'],
              ['Tahsil edilen coin', formatCoins(data.charged_coins)],
              ['Hesaplanan coin', formatCoins(data.computed_coins)],
              ['Yetersiz bakiye', formatCoins(data.shortfall_coins)],
              [
                'Harcanan coin',
                `${formatNumber(data.purchased_coins_spent ?? 0)} satın alınmış + ${formatNumber(
                  data.bonus_coins_spent ?? 0,
                )} bonus`,
              ],
            ]}
          />
          <KeyValue
            rows={[
              ['Komisyon oranı (kilitli)', data.commission_rate_bps != null ? `%${data.commission_rate_bps / 100}` : '—'],
              ['USD/coin (kilitli)', data.usd_per_coin_micros != null ? (data.usd_per_coin_micros / 1_000_000).toFixed(6) : '—'],
              ['Brüt kazanç', formatMoneyMinor(data.gross_minor)],
              ['Net kazanç', formatMoneyMinor(data.net_minor)],
              ['Komisyon', formatMoneyMinor(data.commission_minor)],
              ['Kazanç durumu', data.earnings_status ?? '—'],
            ]}
          />
          <p className="muted small">
            Kazanç ve komisyon değerleri görüşme anında kilitlenen oran ve kur ile hesaplanmıştır.
            Sonraki ayar değişiklikleri bu kaydı değiştirmez.
          </p>
        </div>
      )}
    </Modal>
  );
}
