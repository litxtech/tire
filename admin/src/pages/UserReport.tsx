import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import {
  DeletedAccountNotice,
  DeletedAvatar,
  isDeletedAccount,
} from '../components/DeletedAccount';
import { friendlyError } from '../lib/rpc';
import {
  callStatusText,
  describeLedgerEntry,
  directionLabel,
  downloadUserReportPdf,
  durationText,
  earningsEntryLabel,
  earningsStatusText,
  entryLabel,
  fetchUserReport,
  giftName,
  type PdfLang,
  type UserReport,
} from '../lib/userReport';
import {
  formatCoins,
  formatDate,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import {
  accountStatus,
  callStatus,
  coinEntry,
  coinKindLabel,
  coinStatusLabel,
  earningsStatus,
  giftRarityLabel,
  countryLabel,
  languageLabel,
  roleLabel,
} from '../lib/labels';

function peerText(name: string | null, username: string | null): string {
  if (!username) return '—';
  return name && name !== username ? `${name} (@${username})` : `@${username}`;
}

export function UserReport() {
  const { id } = useParams<{ id: string }>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [limit, setLimit] = useState(300);
  const [pdfLang, setPdfLang] = useState<PdfLang>('tr');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync<UserReport>(
    () => fetchUserReport(id ?? '', toIsoStart(from), toIsoEnd(to), limit),
    [id, from, to, limit],
  );

  async function exportPdf() {
    if (!data) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      await downloadUserReportPdf(data, pdfLang);
    } catch (caught) {
      setPdfError(friendlyError(caught));
    } finally {
      setPdfBusy(false);
    }
  }

  if (!id) return <ErrorBox error="Kullanıcı kimliği bulunamadı." />;
  if (loading && !data) return <Loading label="Kullanıcı raporu hazırlanıyor…" />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <ErrorBox error={error ?? 'Rapor alınamadı.'} onRetry={reload} />;

  const identity = data.identity;
  const name =
    [identity.first_name, identity.last_name].filter(Boolean).join(' ') ||
    identity.display_name ||
    'İsim girilmemiş';
  const status = accountStatus(identity.status);
  const deleted = isDeletedAccount(identity.deletion);
  const hasFilters = Boolean(from || to);
  const rangeText = hasFilters
    ? `${from ? formatDate(toIsoStart(from)) : 'Başlangıç'} – ${
        to ? formatDate(toIsoEnd(to)) : 'Bugün'
      }`
    : 'Tüm zamanlar';
  const wallet = data.wallet;
  const ew = data.earnings_wallet;
  const currency = ew.currency || 'USD';
  const calls = data.summary.calls;
  const earnings = data.summary.earnings;
  const gifts = data.summary.gifts;
  const ledger = data.summary.ledger;
  const latestLedger = data.ledger[0]?.created_at ?? null;
  const typeEntries = Object.entries(ledger.by_type).sort((a, b) => b[1].count - a[1].count);
  const maxMagnitude = Math.max(1, ...typeEntries.map(([, value]) => value.in + value.out));

  return (
    <>
      <PageHeader
        title={`@${identity.username} · Kullanıcı raporu`}
        subtitle={
          <span className="row gap wrap">
            <span>{name}</span>
            <span className="muted">{identity.email ?? 'e-posta görüntüleme yetkisi yok'}</span>
            <Badge tone={status.tone}>{status.label}</Badge>
            {deleted && <Badge tone="red">Silinmiş hesap</Badge>}
            {identity.online && <Badge tone="green">Çevrimiçi</Badge>}
            <Badge tone="gray">{roleLabel(identity.role)}</Badge>
          </span>
        }
        actions={
          <>
            <Link className="btn subtle" to={`/users/${id}`}>
              Kullanıcıya dön
            </Link>
            <label className="inline-field">
              <span>PDF dili</span>
              <select
                className="input"
                value={pdfLang}
                onChange={(event) => setPdfLang(event.target.value as PdfLang)}
              >
                <option value="tr">Türkçe</option>
                <option value="en">English</option>
              </select>
            </label>
            <button
              className="btn primary"
              onClick={exportPdf}
              disabled={pdfBusy || loading}
              title={
                pdfLang === 'tr'
                  ? 'Raporu Türkçe PDF olarak indir'
                  : 'Download the report as an English PDF'
              }
            >
              {pdfBusy ? 'PDF hazırlanıyor…' : `PDF indir (${pdfLang === 'tr' ? 'TR' : 'EN'})`}
            </button>
          </>
        }
      />

      {pdfError && <div className="alert error">{pdfError}</div>}

      <div className="stack">
        <Card className="coin-report-identity-card">
          <div className="coin-report-identity">
            <div className="coin-report-avatar">
              <DeletedAvatar
                userId={identity.user_id}
                avatarUrl={identity.avatar_url}
                name={identity.display_name || identity.username}
                deleted={deleted}
              />
            </div>
            <div className="coin-report-identity-main">
              <div className="coin-report-identity-name">
                <strong>{name}</strong>
                <Badge tone={status.tone}>{status.label}</Badge>
                {identity.online && <Badge tone="green">Çevrimiçi</Badge>}
              </div>
              <div className="coin-report-identity-sub">
                @{identity.username}
                <span>·</span>
                <span>{identity.email ?? 'e-posta görüntüleme yetkisi yok'}</span>
              </div>
              <div className="coin-report-identity-tags">
                <span>Ülke: {countryLabel(identity.country_code)}</span>
                <span>Dil: {languageLabel(identity.language)}</span>
                <span>Rol: {roleLabel(identity.role)}</span>
                <span>Kayıt: {formatDateTime(identity.created_at)}</span>
                <span>
                  Son görülme: {identity.online ? 'şimdi' : formatDateTime(identity.last_seen_at)}
                </span>
                <span>
                  E-posta doğrulama:{' '}
                  {identity.email_confirmed_at
                    ? formatDateTime(identity.email_confirmed_at)
                    : 'Doğrulanmadı'}
                </span>
              </div>
            </div>
            <div className="coin-report-identity-id">
              <span>Kullanıcı ID</span>
              <code>{identity.user_id}</code>
              <span>Rapor: {formatDateTime(data.generated_at)}</span>
              <span>Dönem: {rangeText}</span>
            </div>
          </div>
        </Card>

        {deleted && identity.deletion && (
          <DeletedAccountNotice userId={identity.user_id} deletion={identity.deletion} />
        )}

        <Card title="Rapor dönemi" subtitle="Tarih aralığı tüm bölümleri, özetleri ve PDF çıktısını birlikte filtreler.">
          <div className="coin-report-filters">
            <DateRange
              from={from}
              to={to}
              onFrom={setFrom}
              onTo={setTo}
            />
            <label className="inline-field">
              <span>Kayıt sınırı</span>
              <select
                className="input"
                value={limit}
                onChange={(event) => setLimit(Number(event.target.value))}
              >
                <option value={100}>Son 100 kayıt</option>
                <option value={300}>Son 300 kayıt</option>
                <option value={500}>Son 500 kayıt</option>
              </select>
            </label>
            {hasFilters && (
              <button
                className="btn small subtle"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
              >
                Filtreleri temizle
              </button>
            )}
            <button className="btn small" onClick={reload} disabled={loading}>
              {loading ? 'Yenileniyor…' : 'Yenile'}
            </button>
            <span className="muted small">
              {hasFilters
                ? `Seçili dönem: ${rangeText}`
                : 'Varsayılan: tüm zamanlar'}
            </span>
          </div>
          {error && <ErrorBox error={error} onRetry={reload} />}
        </Card>

        <div className="stats-grid coin-report-stats">
          <Stat
            label="Satın alınan coin"
            value={formatNumber(wallet.purchased_coins)}
            hint={`Cüzdan güncellemesi: ${formatDateTime(wallet.updated_at)}`}
          />
          <Stat
            label="Bonus coin"
            value={formatNumber(wallet.bonus_coins)}
            hint="Kampanya ve ödüllerden gelen bakiye"
          />
          <Stat
            label="Kullanılabilir toplam"
            value={formatCoins(wallet.total_coins)}
            hint="Satın alınan + bonus"
            tone="accent"
          />
          <Stat
            label="Toplam harcanan"
            value={formatNumber(wallet.spent_coins)}
            hint="Görüşme, hediye ve çerçeve harcamaları"
          />
        </div>

        <div className="stats-grid coin-report-stats">
          <Stat
            label="Bekleyen kazanç"
            value={formatMoneyMinor(ew.pending_minor, currency)}
            hint="Hak edildi, çekilebilir duruma geçmedi"
            tone={ew.pending_minor > 0 ? 'warning' : 'default'}
          />
          <Stat
            label="Çekilebilir kazanç"
            value={formatMoneyMinor(ew.available_minor, currency)}
            hint="Şu anda talep edilebilir"
            tone="positive"
          />
          <Stat
            label="İşlemdeki kazanç"
            value={formatMoneyMinor(ew.in_transaction_minor, currency)}
            hint="Devam eden çekim sürecinde"
          />
          <Stat
            label="Çekilen toplam"
            value={formatMoneyMinor(ew.withdrawn_minor, currency)}
            hint={`Kazanç cüzdanı güncellemesi: ${formatDateTime(ew.updated_at)}`}
          />
        </div>

        <div className="stats-grid coin-report-stats">
          <Stat
            label="Toplam coin girişi"
            value={formatCoins(ledger.total_in)}
            hint={`${formatNumber(ledger.ledger_count)} hareket`}
            tone="positive"
          />
          <Stat
            label="Toplam coin çıkışı"
            value={formatCoins(ledger.total_out)}
            hint="Harcama, iade ve düzeltmeler"
            tone="danger"
          />
          <Stat
            label="Net coin akışı"
            value={formatCoins(ledger.net)}
            hint={hasFilters ? 'Seçili dönem' : 'Tüm zamanlar'}
            tone={ledger.net >= 0 ? 'positive' : 'danger'}
          />
          <Stat
            label="Son coin hareketi"
            value={latestLedger ? formatDateTime(latestLedger) : '—'}
            hint={hasFilters ? 'Filtreye uyan en yeni kayıt' : 'Defterdeki en yeni kayıt'}
          />
        </div>

        {data.permissions.calls ? (
          <Card
            title="Görüşmeler"
            subtitle="Kullanıcının yaptığı ve aldığı görüşmeler; süre, harcanan coin ve kazanç payıyla birlikte."
            actions={<Badge tone="blue">{formatNumber(calls?.total ?? 0)} görüşme</Badge>}
          >
            <div className="stats-grid coin-report-stats">
              <Stat
                label="Giden görüşme"
                value={formatNumber(calls?.outgoing ?? 0)}
                hint={`${formatNumber(calls?.completed ?? 0)} tamamlanan`}
              />
              <Stat
                label="Gelen görüşme"
                value={formatNumber(calls?.incoming ?? 0)}
                hint="Kullanıcıyı arayanlar"
              />
              <Stat
                label="Toplam süre"
                value={durationText(calls?.seconds ?? 0)}
                hint="Tüm görüşmelerin toplamı"
              />
              <Stat
                label="Görüşmeye harcanan"
                value={formatCoins(calls?.coins_spent ?? 0)}
                hint={
                  (calls?.coins_shortfall ?? 0) > 0
                    ? `${formatNumber(calls?.coins_shortfall)} coin eksik kaldı`
                    : 'Eksik bakiye yaşanmadı'
                }
                tone="accent"
              />
            </div>

            {data.calls.length === 0 ? (
              <Empty
                title="Görüşme bulunamadı"
                hint="Seçili dönemde yapılan veya alınan görüşme yok."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Yön</th>
                      <th>Karşı taraf</th>
                      <th>Durum</th>
                      <th>Süre</th>
                      <th>Faturalanan</th>
                      <th>Harcanan coin</th>
                      <th>Kazanç payı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.calls.map((row) => {
                      const state = callStatus(row.status);
                      return (
                        <tr key={row.id}>
                          <td>{formatDateTime(row.created_at)}</td>
                          <td>
                            <Badge tone={row.direction === 'outgoing' ? 'violet' : 'blue'}>
                              {directionLabel(row.direction, 'tr')}
                            </Badge>
                          </td>
                          <td>{peerText(row.peer_name, row.peer_username)}</td>
                          <td>
                            <Badge tone={state.tone}>{state.label}</Badge>
                          </td>
                          <td>{durationText(row.duration_seconds)}</td>
                          <td>{row.billed_seconds === null ? '—' : `${formatNumber(row.billed_seconds)} sn`}</td>
                          <td>{row.charged_coins === null ? '—' : formatNumber(row.charged_coins)}</td>
                          <td>
                            {row.direction === 'incoming' && row.earnings_status ? (
                              earningsStatusText(row.earnings_status)
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {calls !== null && data.calls.length >= data.limit && calls.total > data.calls.length && (
              <p className="muted small">
                En yeni {formatNumber(data.calls.length)} görüşme gösteriliyor (toplam{' '}
                {formatNumber(calls.total)}).
              </p>
            )}
          </Card>
        ) : (
          <InfoBanner tone="warning" title="Görüşme kayıtları gizli">
            Bu kullanıcının görüşmelerini görüntülemek için çağrı görüntüleme yetkisi gerekir.
          </InfoBanner>
        )}

        <Card
          title="Hediyeler"
          subtitle="Gönderilen ve alınan hediyeler; adet, toplam coin ve gönderim bağlamıyla birlikte."
          actions={
            <Badge tone="violet">
              {formatNumber(gifts.sent_count + gifts.received_count)} hediye
            </Badge>
          }
        >
          <div className="stats-grid coin-report-stats">
            <Stat
              label="Gönderilen hediye"
              value={formatNumber(gifts.sent_count)}
              hint={`${formatCoins(gifts.sent_coins)} harcandı`}
              tone="danger"
            />
            <Stat
              label="Alınan hediye"
              value={formatNumber(gifts.received_count)}
              hint={`${formatCoins(gifts.received_coins)} değerinde`}
              tone="positive"
            />
            <Stat
              label="Hediye bakiyesi"
              value={formatCoins(gifts.received_coins - gifts.sent_coins)}
              hint="Alınan eksi gönderilen"
              tone={gifts.received_coins - gifts.sent_coins >= 0 ? 'positive' : 'danger'}
            />
            <Stat
              label="Hediye kaydı"
              value={formatNumber(gifts.sent_count + gifts.received_count)}
              hint={
                data.gifts.length >= data.limit
                  ? `Son ${formatNumber(data.gifts.length)} kayıt gösteriliyor`
                  : 'Dönemdeki tüm kayıtlar'
              }
            />
          </div>

          {data.gifts.length === 0 ? (
            <Empty
              title="Hediye bulunamadı"
              hint="Seçili dönemde gönderilen veya alınan hediye yok."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Yön</th>
                    <th>Hediye</th>
                    <th>Adet</th>
                    <th>Birim coin</th>
                    <th>Toplam coin</th>
                    <th>Karşı taraf</th>
                    <th>Bağlam</th>
                  </tr>
                </thead>
                <tbody>
                  {data.gifts.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>
                        <Badge tone={row.direction === 'sent' ? 'violet' : 'green'}>
                          {directionLabel(row.direction, 'tr')}
                        </Badge>
                      </td>
                      <td>
                        <div className="row gap wrap">
                          <strong>{giftName(row, 'tr')}</strong>
                          <span className="muted small">{giftRarityLabel(row.rarity)}</span>
                        </div>
                      </td>
                      <td>{formatNumber(row.quantity)}</td>
                      <td>{formatNumber(row.unit_price)}</td>
                      <td>
                        <strong>{formatNumber(row.total_coins)}</strong>
                      </td>
                      <td>{peerText(row.peer_name, row.peer_username)}</td>
                      <td>
                        {row.call_id
                          ? 'Görüşme içinde'
                          : row.post_id
                            ? 'Gönderiye gönderildi'
                            : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {data.permissions.earnings ? (
          <Card
            title="Kazanç hareketleri"
            subtitle="Görüşmelerden elde edilen kazançlar; brüt tutar, komisyon ve net kazanç."
            actions={<Badge tone="green">{formatNumber(earnings?.count ?? 0)} kayıt</Badge>}
          >
            <div className="stats-grid coin-report-stats">
              <Stat
                label="Brüt kazanç"
                value={formatMoneyMinor(earnings?.gross_minor ?? 0, currency)}
                hint={`${formatNumber(earnings?.gross_coins ?? 0)} coin`}
              />
              <Stat
                label="Platform komisyonu"
                value={formatMoneyMinor(earnings?.commission_minor ?? 0, currency)}
                hint={`${formatNumber(
                  (earnings?.gross_coins ?? 0) - (earnings?.net_coins ?? 0),
                )} coin`}
              />
              <Stat
                label="Net kazanç"
                value={formatMoneyMinor(earnings?.net_minor ?? 0, currency)}
                hint={`${formatNumber(earnings?.net_coins ?? 0)} coin`}
                tone="positive"
              />
              <Stat
                label="E-posta doğrulama"
                value={identity.email_confirmed_at ? 'Doğrulandı' : 'Doğrulanmadı'}
                hint={
                  identity.birth_date
                    ? `Doğum tarihi: ${formatDate(identity.birth_date)}`
                    : 'KYC ve yaş bilgisi profilde'
                }
              />
            </div>

            {data.earnings.length === 0 ? (
              <Empty
                title="Kazanç kaydı bulunamadı"
                hint="Seçili dönemde hesaplanmış görüşme kazancı yok."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Tür</th>
                      <th>Brüt</th>
                      <th>Komisyon</th>
                      <th>Net</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.earnings.map((row) => {
                      const state = earningsStatus(row.status);
                      return (
                        <tr key={row.id}>
                          <td>{formatDateTime(row.created_at)}</td>
                          <td>{earningsEntryLabel(row.entry_type)}</td>
                          <td>{formatMoneyMinor(row.gross_minor, currency)}</td>
                          <td>{formatMoneyMinor(row.commission_minor, currency)}</td>
                          <td>
                            <strong>{formatMoneyMinor(row.net_minor, currency)}</strong>
                          </td>
                          <td>
                            <Badge tone={state.tone}>{state.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {earnings !== null &&
              data.earnings.length >= data.limit &&
              earnings.count > data.earnings.length && (
                <p className="muted small">
                  En yeni {formatNumber(data.earnings.length)} kayıt gösteriliyor (toplam{' '}
                  {formatNumber(earnings.count)}).
                </p>
              )}
          </Card>
        ) : (
          <InfoBanner tone="warning" title="Kazanç kayıtları gizli">
            Bu kullanıcının kazançlarını görüntülemek için kazanç görüntüleme yetkisi gerekir.
          </InfoBanner>
        )}

        <Card
          title="Coin hareketleri"
          subtitle="Coin defterinin tamamı; her satır kaynak kaydı, bakiye öncesi/sonrası ve karşı taraf bilgisiyle gösterilir."
          actions={<Badge tone="gray">{formatNumber(ledger.ledger_count)} hareket</Badge>}
        >
          <div className="coin-report-split">
            <div>
              <h3 className="small strong">Hareket dağılımı</h3>
              {typeEntries.length === 0 ? (
                <Empty title="Hareket yok" hint="Seçili dönemde coin hareketi bulunmuyor." />
              ) : (
                <ul className="flow-list">
                  {typeEntries.map(([type, value]) => {
                    const meta = coinEntry(type);
                    const total = value.in + value.out;
                    const inWidth = total > 0 ? (value.in / maxMagnitude) * 100 : 0;
                    const outWidth = total > 0 ? (value.out / maxMagnitude) * 100 : 0;
                    const net = value.in - value.out;
                    return (
                      <li key={type} className="flow-item">
                        <div className="flow-head">
                          <div className="row gap">
                            <Badge tone={meta.tone}>{entryLabel(type)}</Badge>
                            <span className="muted small">{formatNumber(value.count)} hareket</span>
                          </div>
                          <strong className={net >= 0 ? 'positive-text' : 'negative-text'}>
                            {net > 0 ? '+' : ''}
                            {formatNumber(net)}
                          </strong>
                        </div>
                        <div className="flow-track" aria-hidden="true">
                          <span className="flow-in" style={{ width: `${inWidth}%` }} />
                          <span className="flow-out" style={{ width: `${outWidth}%` }} />
                        </div>
                        <div className="flow-foot">
                          <span className="positive-text">Giriş +{formatNumber(value.in)}</span>
                          <span className="negative-text">Çıkış −{formatNumber(value.out)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="coin-report-facts-block">
              <h3 className="small strong">Rapor kapsamı</h3>
              <dl className="coin-report-facts">
                <div>
                  <dt>Dönem</dt>
                  <dd>{rangeText}</dd>
                </div>
                <div>
                  <dt>Görüşme kaydı</dt>
                  <dd>{calls ? formatNumber(calls.total) : 'Yetki yok'}</dd>
                </div>
                <div>
                  <dt>Hediye kaydı</dt>
                  <dd>{formatNumber(gifts.sent_count + gifts.received_count)}</dd>
                </div>
                <div>
                  <dt>Kazanç kaydı</dt>
                  <dd>{earnings ? formatNumber(earnings.count) : 'Yetki yok'}</dd>
                </div>
                <div>
                  <dt>PDF dili</dt>
                  <dd>{pdfLang === 'tr' ? 'Türkçe' : 'English'}</dd>
                </div>
              </dl>
              <div className="info-banner">
                <div>
                  PDF; kimlik bilgileri, coin ve kazanç cüzdanları, görüşme ve hediye özetleri,
                  kazanç hareketleri ile filtrelenmiş coin defterini seçtiğiniz dilde içerir.
                </div>
              </div>
              <button className="btn block" onClick={exportPdf} disabled={pdfBusy}>
                {pdfBusy
                  ? 'PDF hazırlanıyor…'
                  : `PDF indir (${pdfLang === 'tr' ? 'Türkçe' : 'English'})`}
              </button>
            </div>
          </div>

          {data.ledger.length === 0 ? (
            <Empty
              title="Coin hareketi bulunamadı"
              hint="Tarih aralığını değiştirerek tekrar deneyin."
            />
          ) : (
            <ul className="timeline coin-timeline">
              {data.ledger.map((row) => {
                const detail = describeLedgerEntry(row);
                const entry = {
                  label: entryLabel(row.entry_type),
                  tone: coinEntry(row.entry_type).tone,
                };
                return (
                  <li key={row.id}>
                    <span className={`dot ${entry.tone}`} />
                    <div className="coin-timeline-entry">
                      <div className="coin-timeline-head">
                        <div className="coin-timeline-title">
                          <Badge tone={entry.tone}>{entry.label}</Badge>
                          <strong>{detail.title}</strong>
                        </div>
                        <span
                          className={
                            row.delta >= 0
                              ? 'coin-delta positive-text'
                              : 'coin-delta negative-text'
                          }
                        >
                          {row.delta > 0 ? '+' : ''}
                          {formatNumber(row.delta)}
                        </span>
                      </div>
                      <div className="coin-timeline-meta">
                        <span>{formatDateTime(row.created_at)}</span>
                        <span>Coin türü: {coinKindLabel(row.coin_kind)}</span>
                        <span>
                          Bakiye: {formatNumber(row.balance_before)} →{' '}
                          {formatNumber(row.balance_after)}
                        </span>
                        {row.status !== 'completed' && (
                          <Badge tone="red">{coinStatusLabel(row.status)}</Badge>
                        )}
                      </div>
                      {detail.meta.length > 0 && (
                        <div className="coin-timeline-detail">
                          {detail.meta.map((line, index) => (
                            <span key={index}>{line}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {data.ledger.length >= data.limit && ledger.ledger_count > data.ledger.length && (
            <p className="muted small">
              En yeni {formatNumber(data.ledger.length)} hareket gösteriliyor (toplam{' '}
              {formatNumber(ledger.ledger_count)}). Tüm kayıtlar için kayıt sınırını artırın.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
