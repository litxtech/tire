import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Card,
  CopyText,
  DateRange,
  Empty,
  ErrorBox,
  InfoBanner,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Stat,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import {
  PAYMENT_STATUS_OPTIONS,
  callStatus,
  packageLabel,
  paymentProviderLabel,
  paymentStatus,
} from '../lib/labels';
import type { Paged } from '../lib/types';

/**
 * Görüşme sırasında satın alınan coin paketleri (call_package_sales).
 * Kaynak `admin_call_package_sales_list` RPC'sidir; özet yalnızca canlı
 * ortamda ödenmiş satışları sayar, durum filtresinden bağımsızdır.
 */
interface CallPackageSaleRow {
  id: string;
  payment_id: string;
  call_id: string;
  status: string;
  environment: string;
  provider: string | null;
  provider_payment_id: string | null;
  payment_method: string | null;
  package_id: string | null;
  package_code: string;
  package_name: string | null;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  amount_minor: number;
  currency: string;
  buyer_id: string;
  buyer_username: string | null;
  buyer_country: string | null;
  buyer_avatar_url: string | null;
  host_id: string;
  host_username: string | null;
  host_country: string | null;
  host_avatar_url: string | null;
  host_agency_name: string | null;
  call_price_per_minute: number | null;
  call_status: string | null;
  call_answered_at: string | null;
  call_ended_at: string | null;
  call_duration_seconds: number | null;
  created_at: string;
  paid_at: string | null;
}

interface CallPackageSalesSummary {
  paid_count: number;
  paid_amount_minor: number;
  paid_coins: number;
  currency: string;
}

interface CallPackageSalesPage extends Paged<CallPackageSaleRow> {
  summary: CallPackageSalesSummary;
}

const LIMIT = 25;

function durationLabel(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${formatNumber(minutes)} dk ${String(rest).padStart(2, '0')} sn`;
}

export function CallPackageSales() {
  const [params, setParams] = useSearchParams();
  const userId = params.get('user') ?? '';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [environment, setEnvironment] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<CallPackageSalesPage>(
    () =>
      rpc('admin_call_package_sales_list', {
        p_search: debounced || null,
        p_status: status || null,
        p_environment: environment || null,
        p_user_id: userId || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, environment, userId, from, to, offset],
  );
  const [selected, setSelected] = useState<CallPackageSaleRow | null>(null);

  const clearUserFilter = () => {
    const next = new URLSearchParams(params);
    next.delete('user');
    setParams(next);
    setOffset(0);
  };

  return (
    <>
      <PageHeader
        title="Görüşme İçi Paket Satışları"
        subtitle="1:1 görüntülü görüşme sırasında satın alınan coin paketleri: ödemeyi yapan alıcı ve satışı yaptıran görüşme tarafı."
        actions={
          <div className="row gap">
            <DateRange
              from={from}
              to={to}
              onFrom={(value) => {
                setFrom(value);
                setOffset(0);
              }}
              onTo={(value) => {
                setTo(value);
                setOffset(0);
              }}
            />
            {userId && (
              <button className="btn subtle" onClick={clearUserFilter}>
                Kullanıcı filtresini kaldır
              </button>
            )}
          </div>
        }
      />

      <InfoBanner tone="info">
        Bir paket yalnızca kullanıcı görüşme sırasında satın aldığında ve ödeme görüşmeye
        bağlandığında burada listelenir. Özet kartları yalnızca canlı ortamda ödenmiş satışları
        sayar; durum filtresi özeti değiştirmez. Kayıtlar finansal kayıt gibi değiştirilemez;
        iade veya düzeltme yeni kayıtla yapılır.
      </InfoBanner>

      {data && (
        <div className="stats-grid compact" style={{ marginBottom: 14 }}>
          <Stat
            compact
            label="Ödenmiş paket"
            value={formatNumber(data.summary.paid_count)}
            tone="accent"
          />
          <Stat
            compact
            label="Toplam tutar"
            value={formatMoneyMinor(data.summary.paid_amount_minor, data.summary.currency)}
            tone="positive"
          />
          <Stat compact label="Satılan coin" value={formatCoins(data.summary.paid_coins)} />
        </div>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Alıcı, satıcı, paket, ödeme veya görüşme ID…"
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
            {PAYMENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={environment}
            onChange={(event) => {
              setEnvironment(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm ortamlar</option>
            <option value="live">Live</option>
            <option value="test">Test</option>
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
                    <th>Tarih</th>
                    <th>Alıcı</th>
                    <th>Satışı yaptıran</th>
                    <th>Paket</th>
                    <th>Coin</th>
                    <th>Tutar</th>
                    <th>Durum</th>
                    <th>Ortam</th>
                    <th>Sağlayıcı</th>
                    <th>Görüşme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = paymentStatus(row.status);
                    return (
                      <tr key={row.id}>
                        <td>
                          {formatDateTime(row.paid_at ?? row.created_at)}
                          {row.paid_at && (
                            <small className="block muted">
                              Oluşturma: {formatDateTime(row.created_at)}
                            </small>
                          )}
                        </td>
                        <td>
                          <Link to={`/users/${row.buyer_id}`}>
                            @{row.buyer_username ?? shortId(row.buyer_id)}
                          </Link>
                          <small className="block muted">{row.buyer_country ?? '—'}</small>
                        </td>
                        <td>
                          <Link to={`/users/${row.host_id}`}>
                            @{row.host_username ?? shortId(row.host_id)}
                          </Link>
                          <small className="block muted">{row.host_country ?? '—'}</small>
                          <small className="block muted">
                            {row.host_agency_name ? row.host_agency_name : 'Ajans yok'}
                          </small>
                        </td>
                        <td>
                          {packageLabel(row.package_code, row.package_name)}
                          <small className="block muted mono">{row.package_code}</small>
                        </td>
                        <td>
                          {formatCoins(row.total_coins)}
                          <small className="block muted">
                            {formatNumber(row.base_coins)} + {formatNumber(row.bonus_coins)} bonus
                          </small>
                        </td>
                        <td>{formatMoneyMinor(row.amount_minor, row.currency)}</td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={row.environment === 'test' ? 'amber' : 'gray'}>
                            {row.environment === 'test' ? 'TEST' : 'LIVE'}
                          </Badge>
                        </td>
                        <td>
                          {paymentProviderLabel(row.provider)}
                          <small className="block muted">{row.payment_method ?? '—'}</small>
                        </td>
                        <td>
                          {row.call_price_per_minute != null
                            ? `${formatCoins(row.call_price_per_minute)}/dk`
                            : '—'}
                          <small className="block muted">
                            {durationLabel(row.call_duration_seconds)}
                          </small>
                        </td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setSelected(row)}>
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
              <Empty
                title="Görüşme içi paket satışı bulunamadı"
                hint="Bu filtrelerle eşleşen satış yok. Ortam, tarih veya arama filtresini genişletin."
              />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {selected && <SaleModal row={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function SaleModal({ row, onClose }: { row: CallPackageSaleRow; onClose: () => void }) {
  const meta = paymentStatus(row.status);
  const callMeta = callStatus(row.call_status);
  return (
    <Modal
      open
      wide
      title={`Görüşme içi satış · ${shortId(row.id)}`}
      subtitle="Ödeme, alıcı, satışı yaptıran görüşme tarafı ve paket bilgileri."
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      <div className="stack">
        <KeyValue
          rows={[
            ['Satış ID', <CopyText value={row.id} label="Satış ID" />],
            ['Ödeme ID', <CopyText value={row.payment_id} label="Ödeme ID" />],
            ['İşlem no', row.provider_payment_id ? <CopyText value={row.provider_payment_id} label="İşlem no" /> : '—'],
            ['Durum', <Badge tone={meta.tone}>{meta.label}</Badge>],
            [
              'Ortam',
              <Badge tone={row.environment === 'test' ? 'amber' : 'gray'}>
                {row.environment === 'test' ? 'TEST' : 'LIVE'}
              </Badge>,
            ],
            ['Sağlayıcı', paymentProviderLabel(row.provider)],
            ['Ödeme yöntemi', row.payment_method ?? '—'],
            ['Oluşturma', formatDateTime(row.created_at)],
            ['Ödeme tarihi', formatDateTime(row.paid_at)],
          ]}
        />
        <KeyValue
          rows={[
            [
              'Alıcı',
              <>
                <Link to={`/users/${row.buyer_id}`} onClick={onClose}>
                  @{row.buyer_username ?? shortId(row.buyer_id)}
                </Link>{' '}
                <span className="muted">({row.buyer_country ?? '—'})</span>
              </>,
            ],
            [
              'Satışı yaptıran taraf',
              <>
                <Link to={`/users/${row.host_id}`} onClick={onClose}>
                  @{row.host_username ?? shortId(row.host_id)}
                </Link>{' '}
                <span className="muted">({row.host_country ?? '—'})</span>
              </>,
            ],
            ['Ajans', row.host_agency_name ?? 'Ajans yok'],
            ['Paket', `${packageLabel(row.package_code, row.package_name)} · ${row.package_code}`],
            ['Temel coin', formatCoins(row.base_coins)],
            ['Bonus coin', formatCoins(row.bonus_coins)],
            ['Toplam coin', formatCoins(row.total_coins)],
            ['Tutar', formatMoneyMinor(row.amount_minor, row.currency)],
            ['Para birimi', row.currency],
          ]}
        />
        <KeyValue
          rows={[
            ['Görüşme ID', <CopyText value={row.call_id} label="Görüşme ID" />],
            ['Görüşme durumu', <Badge tone={callMeta.tone}>{callMeta.label}</Badge>],
            [
              'Dakika ücreti',
              row.call_price_per_minute != null ? formatCoins(row.call_price_per_minute) : '—',
            ],
            ['Görüşme süresi', durationLabel(row.call_duration_seconds)],
            ['Cevaplanma', formatDateTime(row.call_answered_at)],
            ['Bitiş', formatDateTime(row.call_ended_at)],
          ]}
        />
        <p className="muted small">
          Satış kaydı ödeme olayından kopyalanır; sonradan düzenlenemez. Bu ekran yalnızca okuma
          amaçlıdır.
        </p>
      </div>
    </Modal>
  );
}
