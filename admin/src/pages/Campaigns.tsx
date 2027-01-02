import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  Chip,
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
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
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
import { packageLabel, paymentProviderLabel } from '../lib/labels';
import type { Paged } from '../lib/types';

type Tab = 'clicks' | 'buyers';

interface CampaignSummaryRow {
  code: string;
  clicks: number;
  unique_clickers: number;
  buyers: number;
  revenue_minor: number;
  coins: number;
  last_click_at: string | null;
  last_purchase_at: string | null;
}

interface CampaignOverview {
  totals: {
    clicks: number;
    unique_clickers: number;
    buyers: number;
    revenue_minor: number;
    coins: number;
    currency: string | null;
  };
  campaigns: CampaignSummaryRow[];
}

interface CampaignClickRow {
  event_id: number | string;
  created_at: string;
  user_id: string | null;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  country_code: string | null;
  source: string | null;
  banner_code: string;
  template: string | null;
  target_key: string | null;
  slot: string | null;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  country: string | null;
  city: string | null;
  visitor_key: string | null;
  session_id: string | null;
}

interface CampaignBuyerRow {
  payment_id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  country_code: string | null;
  package_id: string | null;
  package_code: string;
  package_name: string | null;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  amount_minor: number;
  currency: string;
  provider: string | null;
  platform: string | null;
  environment: string;
  app_version: string | null;
  payment_method: string | null;
  provider_payment_id: string | null;
  campaign_code: string;
  paid_at: string | null;
  created_at: string;
}

interface BuyerSummary {
  count: number;
  amount_minor: number;
  coins: number;
  currency: string | null;
}

interface BuyersPage extends Paged<CampaignBuyerRow> {
  summary: BuyerSummary;
}

type CampaignList =
  | { kind: 'clicks'; page: Paged<CampaignClickRow> }
  | { kind: 'buyers'; page: BuyersPage };

type SelectedRow =
  | { kind: 'click'; row: CampaignClickRow }
  | { kind: 'buyer'; row: CampaignBuyerRow }
  | null;

const LIMIT = 25;

function displayName(row: {
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  if (row.username) return `@${row.username}`;
  return full || 'İsimsiz kullanıcı';
}

function deviceLine(row: {
  platform?: string | null;
  os_name?: string | null;
  os_version?: string | null;
  device_model?: string | null;
  app_version?: string | null;
}): string {
  const os = [row.os_name, row.os_version].filter(Boolean).join(' ');
  const parts = [
    row.platform,
    row.device_model,
    os || null,
    row.app_version ? `v${row.app_version}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

function locationLine(country?: string | null, city?: string | null): string {
  const parts = [city, country].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
}

function campaignTone(code: string): 'violet' | 'blue' | 'amber' | 'green' | 'gray' {
  if (code.startsWith('coin')) return 'amber';
  if (code.includes('vip')) return 'violet';
  if (code.includes('gift')) return 'green';
  return 'blue';
}

function sourceLabel(source: string | null | undefined): string {
  if (source === 'app') return 'Uygulama';
  if (source === 'web') return 'Site';
  return source || '—';
}

/**
 * Kampanya tıklamaları (visitor_events campaign_tapped) ve kampanya kodu
 * bağlı canlı coin satın alımları. Kaynak `admin_campaign_*` RPC'leridir.
 */
export function Campaigns() {
  const [tab, setTab] = useTabParam<Tab>(['clicks', 'buyers'], 'clicks');
  const [campaign, setCampaign] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<SelectedRow>(null);
  const debounced = useDebouncedValue(search);

  const overview = useAsync<CampaignOverview>(
    () =>
      rpc<CampaignOverview>('admin_campaign_overview', {
        p_campaign: campaign || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
      }),
    [campaign, from, to],
  );

  const list = useAsync<CampaignList>(() => {
    const common = {
      p_campaign: campaign || null,
      p_search: debounced || null,
      p_from: toIsoStart(from) ?? null,
      p_to: toIsoEnd(to) ?? null,
      p_limit: LIMIT,
      p_offset: offset,
    };
    if (tab === 'clicks') {
      return rpc<Paged<CampaignClickRow>>('admin_campaign_clicks', common).then((page) => ({
        kind: 'clicks' as const,
        page,
      }));
    }
    return rpc<BuyersPage>('admin_campaign_buyers', common).then((page) => ({
      kind: 'buyers' as const,
      page,
    }));
  }, [tab, campaign, debounced, from, to, offset]);

  const overviewData = overview.data;
  const totals = overviewData?.totals;
  const campaigns = overviewData?.campaigns ?? [];
  const selectedCampaign = campaign ? campaigns.find((row) => row.code === campaign) : null;
  const totalCurrency = totals?.currency ?? 'USD';

  const selectCampaign = (code: string) => {
    setCampaign(code);
    setOffset(0);
  };

  const resetFilters = () => {
    setSearch('');
    setFrom('');
    setTo('');
    setCampaign('');
    setOffset(0);
  };

  const hasFilters = Boolean(search || from || to || campaign);
  const listData = list.data;

  return (
    <>
      <PageHeader
        title="Kampanyalar"
        subtitle="Uygulamadaki kampanya pencerelerine yapılan tıklamalar ve bu kampanyalar üzerinden satın alınan coin paketleri."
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
            <button
              className="btn subtle"
              onClick={() => {
                overview.reload();
                list.reload();
              }}
            >
              Yenile
            </button>
            {hasFilters && (
              <button className="btn subtle" onClick={resetFilters}>
                Filtreleri temizle
              </button>
            )}
          </div>
        }
      />

      <InfoBanner tone="info">
        Tıklamalar uygulamadaki kampanya penceresi/banner düğmesine dokunulduğunda kaydedilir.
        "Kampanyadan Alanlar" yalnızca kampanya penceresine dokunduktan sonra (45 dakika içinde)
        satın alınan ve canlı ortamda ödenmiş paketleri gösterir. Bu özellikten önceki geçmiş
        satın almalarda kampanya kodu boştur ve burada listelenmez.
      </InfoBanner>

      {overview.error && <ErrorBox error={overview.error} onRetry={overview.reload} />}
      {overview.loading && !overviewData && <Loading />}

      {overviewData && (
        <div className="stats-grid compact" style={{ marginBottom: 14 }}>
          <Stat
            compact
            label="Kampanya tıklaması"
            value={formatNumber(totals?.clicks ?? 0)}
            tone="accent"
          />
          <Stat
            compact
            label="Tekil tıklayan"
            value={formatNumber(totals?.unique_clickers ?? 0)}
          />
          <Stat
            compact
            label="Kampanyadan satın alan"
            value={formatNumber(totals?.buyers ?? 0)}
            tone="positive"
          />
          <Stat
            compact
            label="Kampanya satış tutarı"
            value={formatMoneyMinor(totals?.revenue_minor ?? 0, totalCurrency)}
            hint={totals?.currency === null ? 'Karışık para birimi' : undefined}
            tone="positive"
          />
          <Stat compact label="Satılan coin" value={formatCoins(totals?.coins ?? 0)} />
        </div>
      )}

      <Card
        title="Kampanya dağılımı"
        subtitle="Bir kampanya kodu seçerek tıklama ve satın alma listesini o kampa göre filtreleyin."
      >
        <div className="row gap wrap" style={{ marginBottom: 12 }}>
          <Chip active={!campaign} onClick={() => selectCampaign('')} count={campaigns.length}>
            Tüm kampanyalar
          </Chip>
          {campaigns.map((row) => (
            <Chip
              key={row.code}
              active={campaign === row.code}
              onClick={() => selectCampaign(row.code)}
              count={row.clicks + row.buyers}
              title={`${formatNumber(row.clicks)} tıklama · ${formatNumber(row.buyers)} satın alma`}
            >
              {row.code}
            </Chip>
          ))}
          {campaign && !selectedCampaign && (
            <Chip active onClick={() => selectCampaign('')}>
              {campaign} (bu tarih aralığında kayıt yok)
            </Chip>
          )}
        </div>
        {campaigns.length === 0 ? (
          <Empty
            title="Bu aralıkta kampanya kaydı yok"
            hint="Tarih filtresini genişletin veya uygulamada kampanya penceresine dokunulduktan sonra tekrar bakın."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kampanya</th>
                  <th>Tıklama</th>
                  <th>Tekil tıklayan</th>
                  <th>Satın alan</th>
                  <th>Ciro</th>
                  <th>Coin</th>
                  <th>Son tıklama</th>
                  <th>Son satın alma</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((row) => (
                  <tr key={row.code}>
                    <td>
                      <button
                        className={`btn tiny ${campaign === row.code ? 'primary' : ''}`}
                        onClick={() => selectCampaign(campaign === row.code ? '' : row.code)}
                      >
                        {row.code}
                      </button>
                    </td>
                    <td>{formatNumber(row.clicks)}</td>
                    <td>{formatNumber(row.unique_clickers)}</td>
                    <td>{formatNumber(row.buyers)}</td>
                    <td>{formatMoneyMinor(row.revenue_minor, totalCurrency)}</td>
                    <td>{formatCoins(row.coins)}</td>
                    <td>{formatDateTime(row.last_click_at)}</td>
                    <td>{formatDateTime(row.last_purchase_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div style={{ marginTop: 14 }}>
        <Tabs
          tabs={[
            { id: 'clicks', label: 'Tıklamalar', count: totals?.clicks },
            { id: 'buyers', label: 'Kampanyadan Alanlar', count: totals?.buyers },
          ]}
          active={tab}
          onChange={(next) => {
            setTab(next);
            setOffset(0);
          }}
        />
      </div>

      {tab === 'buyers' && listData?.kind === 'buyers' && (
        <div className="stats-grid compact" style={{ margin: '14px 0' }}>
          <Stat
            compact
            label="Listelenen satın alma"
            value={formatNumber(listData.page.summary.count)}
            tone="accent"
          />
          <Stat
            compact
            label="Listelenen tutar"
            value={formatMoneyMinor(
              listData.page.summary.amount_minor,
              listData.page.summary.currency ?? 'USD',
            )}
            hint={listData.page.summary.currency === null ? 'Karışık para birimi' : undefined}
            tone="positive"
          />
          <Stat
            compact
            label="Listelenen coin"
            value={formatCoins(listData.page.summary.coins)}
          />
        </div>
      )}

      <Card padded={false} className={tab === 'buyers' && listData?.kind === 'buyers' ? '' : undefined}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder={
                tab === 'clicks'
                  ? 'Kullanıcı, kampanya, cihaz, ülke veya oturum ID…'
                  : 'Alıcı, kampanya, paket, ödeme veya işlem no…'
              }
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          {campaign && <Badge tone={campaignTone(campaign)}>Kampanya: {campaign}</Badge>}
          {from || to ? (
            <Badge tone="blue">
              Tarih: {from || 'başlangıç'} – {to || 'bugün'}
            </Badge>
          ) : null}
        </div>

        {list.error && (
          <div className="pad">
            <ErrorBox error={list.error} onRetry={list.reload} />
          </div>
        )}
        {list.loading && !listData && <Loading />}

        {listData && listData.kind === 'clicks' && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Kullanıcı</th>
                    <th>Kampanya</th>
                    <th>Hedef</th>
                    <th>Kaynak</th>
                    <th>Cihaz</th>
                    <th>Konum</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {listData.page.rows.map((row) => (
                    <tr key={String(row.event_id)}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>
                        {row.user_id ? (
                          <Link to={`/users/${row.user_id}`}>{displayName(row)}</Link>
                        ) : (
                          <span className="muted">Oturumsuz ziyaretçi</span>
                        )}
                        <small className="block muted">
                          {row.user_id ? shortId(row.user_id) : shortId(row.visitor_key)}
                        </small>
                      </td>
                      <td>
                        <Badge tone={campaignTone(row.banner_code)}>{row.banner_code}</Badge>
                        <small className="block muted">
                          {[row.template, row.slot].filter(Boolean).join(' · ') || '—'}
                        </small>
                      </td>
                      <td>
                        {row.target_key ?? '—'}
                        <small className="block muted">{row.slot ?? '—'}</small>
                      </td>
                      <td>
                        <Badge tone={row.source === 'app' ? 'violet' : 'blue'}>
                          {sourceLabel(row.source)}
                        </Badge>
                      </td>
                      <td>
                        {deviceLine(row)}
                      </td>
                      <td>{locationLine(row.country, row.city)}</td>
                      <td className="right">
                        <button
                          className="btn tiny"
                          onClick={() => setSelected({ kind: 'click', row })}
                        >
                          Detay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {listData.page.rows.length === 0 ? (
              <Empty
                title="Kampanya tıklaması bulunamadı"
                hint="Bu filtrelerle eşleşen tıklama yok. Tarih aralığını veya kampanya filtresini değiştirin."
              />
            ) : (
              <Pager
                total={listData.page.total}
                limit={listData.page.limit ?? LIMIT}
                offset={listData.page.offset ?? offset}
                onChange={setOffset}
              />
            )}
          </>
        )}

        {listData && listData.kind === 'buyers' && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Alıcı</th>
                    <th>Kampanya</th>
                    <th>Paket</th>
                    <th>Coin</th>
                    <th>Tutar</th>
                    <th>Ödeme</th>
                    <th>Cihaz</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {listData.page.rows.map((row) => (
                    <tr key={row.payment_id}>
                      <td>
                        {formatDateTime(row.paid_at ?? row.created_at)}
                        {row.paid_at && (
                          <small className="block muted">
                            Oluşturma: {formatDateTime(row.created_at)}
                          </small>
                        )}
                      </td>
                      <td>
                        <Link to={`/users/${row.user_id}`}>{displayName(row)}</Link>
                        <small className="block muted">
                          {row.country_code ?? '—'} · {shortId(row.user_id)}
                        </small>
                      </td>
                      <td>
                        <Badge tone={campaignTone(row.campaign_code)}>{row.campaign_code}</Badge>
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
                        {paymentProviderLabel(row.provider)}
                        <small className="block muted">
                          {[row.platform, row.payment_method].filter(Boolean).join(' · ') || '—'}
                        </small>
                      </td>
                      <td>
                        {deviceLine(row)}
                        <small className="block muted">{shortId(row.payment_id)}</small>
                      </td>
                      <td className="right">
                        <button
                          className="btn tiny"
                          onClick={() => setSelected({ kind: 'buyer', row })}
                        >
                          Detay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {listData.page.rows.length === 0 ? (
              <Empty
                title="Kampanyadan satın alan bulunamadı"
                hint="Bu filtrelerle eşleşen kampanya atıflı ödeme yok. Uygulama kampanya penceresi üzerinden yeni bir satın alma yapıldığında burada görünür."
              />
            ) : (
              <Pager
                total={listData.page.total}
                limit={listData.page.limit ?? LIMIT}
                offset={listData.page.offset ?? offset}
                onChange={setOffset}
              />
            )}
          </>
        )}
      </Card>

      {selected?.kind === 'click' && (
        <Modal
          open
          wide
          title={`Kampanya tıklaması · ${shortId(String(selected.row.event_id))}`}
          subtitle="Tıklayan kullanıcı/ziyaretçi, kampanya ve cihaz bilgileri."
          onClose={() => setSelected(null)}
          footer={
            <div className="row gap end">
              <button className="btn subtle" onClick={() => setSelected(null)}>
                Kapat
              </button>
            </div>
          }
        >
          <div className="stack">
            <KeyValue
              rows={[
                ['Tıklama zamanı', formatDateTime(selected.row.created_at)],
                [
                  'Kampanya',
                  <Badge tone={campaignTone(selected.row.banner_code)}>
                    {selected.row.banner_code}
                  </Badge>,
                ],
                ['Şablon', selected.row.template ?? '—'],
                ['Hedef', selected.row.target_key ?? '—'],
                ['Yerleşim', selected.row.slot ?? '—'],
                ['Kaynak', sourceLabel(selected.row.source)],
                [
                  'Kullanıcı',
                  selected.row.user_id ? (
                    <Link to={`/users/${selected.row.user_id}`} onClick={() => setSelected(null)}>
                      {displayName(selected.row)} ({shortId(selected.row.user_id)})
                    </Link>
                  ) : (
                    'Oturumsuz ziyaretçi'
                  ),
                ],
                ['Ülke kodu', selected.row.country_code ?? '—'],
              ]}
            />
            <KeyValue
              rows={[
                ['Platform', selected.row.platform ?? '—'],
                [
                  'İşletim sistemi',
                  [selected.row.os_name, selected.row.os_version].filter(Boolean).join(' ') || '—',
                ],
                ['Cihaz modeli', selected.row.device_model ?? '—'],
                ['Uygulama sürümü', selected.row.app_version ?? '—'],
                ['Konum', locationLine(selected.row.country, selected.row.city)],
                [
                  'Visitor key',
                  selected.row.visitor_key ? (
                    <CopyText value={selected.row.visitor_key} label="Visitor key" />
                  ) : (
                    '—'
                  ),
                ],
                [
                  'Oturum ID',
                  selected.row.session_id ? (
                    <CopyText value={selected.row.session_id} label="Oturum ID" />
                  ) : (
                    '—'
                  ),
                ],
                ['Olay ID', <CopyText value={String(selected.row.event_id)} label="Olay ID" />],
              ]}
            />
          </div>
        </Modal>
      )}

      {selected?.kind === 'buyer' && (
        <Modal
          open
          wide
          title={`Kampanya satın alımı · ${shortId(selected.row.payment_id)}`}
          subtitle="Kampanya kodu bağlı ödeme, alıcı ve paket bilgileri."
          onClose={() => setSelected(null)}
          footer={
            <div className="row gap end">
              <button className="btn subtle" onClick={() => setSelected(null)}>
                Kapat
              </button>
            </div>
          }
        >
          <div className="stack">
            <KeyValue
              rows={[
                ['Ödeme ID', <CopyText value={selected.row.payment_id} label="Ödeme ID" />],
                [
                  'İşlem no',
                  selected.row.provider_payment_id ? (
                    <CopyText
                      value={selected.row.provider_payment_id}
                      label="Sağlayıcı işlem no"
                    />
                  ) : (
                    '—'
                  ),
                ],
                [
                  'Kampanya',
                  <Badge tone={campaignTone(selected.row.campaign_code)}>
                    {selected.row.campaign_code}
                  </Badge>,
                ],
                ['Ödeme tarihi', formatDateTime(selected.row.paid_at)],
                ['Oluşturma', formatDateTime(selected.row.created_at)],
                ['Ortam', selected.row.environment === 'test' ? 'TEST' : 'LIVE'],
              ]}
            />
            <KeyValue
              rows={[
                [
                  'Alıcı',
                  <>
                    <Link to={`/users/${selected.row.user_id}`} onClick={() => setSelected(null)}>
                      {displayName(selected.row)}
                    </Link>{' '}
                    <span className="muted">
                      ({selected.row.country_code ?? '—'} · {shortId(selected.row.user_id)})
                    </span>
                  </>,
                ],
                ['Paket', `${packageLabel(selected.row.package_code, selected.row.package_name)} · ${selected.row.package_code}`],
                ['Temel coin', formatCoins(selected.row.base_coins)],
                ['Bonus coin', formatCoins(selected.row.bonus_coins)],
                ['Toplam coin', formatCoins(selected.row.total_coins)],
                ['Tutar', formatMoneyMinor(selected.row.amount_minor, selected.row.currency)],
                ['Para birimi', selected.row.currency],
              ]}
            />
            <KeyValue
              rows={[
                ['Sağlayıcı', paymentProviderLabel(selected.row.provider)],
                ['Platform', selected.row.platform ?? '—'],
                ['Ödeme yöntemi', selected.row.payment_method ?? '—'],
                ['Uygulama sürümü', selected.row.app_version ?? '—'],
              ]}
            />
            <p className="muted small">
              Kampanya kodu, kullanıcının kampanya penceresine dokunduktan sonra başlattığı satın
              alma doğrulandığında ödeme kaydına bağlanır. Ödeme kaydı sonradan düzenlenemez.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
