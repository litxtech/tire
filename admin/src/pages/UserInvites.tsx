import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, InfoBanner, KeyValue, Loading, Modal, PageHeader, Pager, Stat } from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatCoins, formatDateTime, formatMoneyMinor, formatNumber, initials, relativeTime, shortId } from '../lib/format';
import { countryLabel } from '../lib/labels';
import { friendlyError, rpc } from '../lib/rpc';
import {
  ACCOUNT_STATE_TONES,
  DEFAULT_PDF_COLUMNS,
  INVITE_PDF_COLUMNS,
  SOURCE_LABELS,
  SOURCE_OPTIONS,
  accountStateLabel,
  callsText,
  channelLabel,
  clickText,
  coinsText,
  deletedText,
  formatRewardValue,
  identityText,
  inviteStatusLabel,
  inviteeName,
  inviterName,
  lastActiveText,
  minutesText,
  paidBrief,
  platformLabel,
  registeredText,
  shareWhereText,
  signupText,
  sourceLabel,
  type InviteColumnKey,
  type UserInvitesReport,
  type UserInviteRow,
} from './userInvitesShared';
import {
  buildUserInvitesPdf,
  downloadUserInvitesPdf,
  type UserInvitesPdfPayload,
} from './userInvitesPdf';
import { canSharePdfFile, sharePdfFile } from './userMailsPdf';

const PAGE_SIZE = 25;
const PDF_LIMIT = 1000;
const TIMEZONE = 'Europe/Istanbul';

function PersonCell({
  name,
  username,
  avatarUrl,
  sub,
}: {
  name: string;
  username: string | null;
  avatarUrl: string | null;
  sub?: string;
}) {
  return (
    <span className="person-line">
      {avatarUrl ? (
        <img className="avatar" src={avatarUrl} alt="" loading="lazy" />
      ) : (
        <span className="avatar" aria-hidden="true">
          {initials(name)}
        </span>
      )}
      <span>
        <strong>{name}</strong>
        <small className="block muted">{username ? `@${username}` : sub ?? '—'}</small>
        {username && sub ? <small className="block muted">{sub}</small> : null}
      </span>
    </span>
  );
}

export function UserInvites() {
  const { me } = useAuth();
  const adminName = me?.display_name || me?.username || 'Admin';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [stateFilter, setStateFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [detailRow, setDetailRow] = useState<UserInviteRow | null>(null);

  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState<InviteColumnKey[]>(DEFAULT_PDF_COLUMNS);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeInviters, setIncludeInviters] = useState(true);
  const [includeAvatars, setIncludeAvatars] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfPayload, setPdfPayload] = useState<UserInvitesPdfPayload | null>(null);

  const filters = useMemo(
    () => ({
      p_search: debouncedSearch.trim() || null,
      p_state: stateFilter || null,
      p_source: sourceFilter || null,
      p_from: fromDate || null,
      p_to: toDate || null,
    }),
    [debouncedSearch, stateFilter, sourceFilter, fromDate, toDate],
  );

  const report = useAsync<UserInvitesReport>(
    () => rpc<UserInvitesReport>('admin_user_invites_report', { ...filters, p_limit: PAGE_SIZE, p_offset: offset }),
    [filters, offset],
  );

  const data = report.data;
  const totals = data?.totals;
  const rows = data?.rows ?? [];
  const hasFilters = Boolean(search.trim() || stateFilter || sourceFilter || fromDate || toDate);

  const filtersSummary = useMemo(() => {
    const parts: string[] = [];
    if (debouncedSearch.trim()) parts.push(`Arama: "${debouncedSearch.trim()}"`);
    if (stateFilter) parts.push(`Hesap durumu: ${accountStateLabel(stateFilter === 'suspended' ? 'suspended' : stateFilter)}`);
    if (sourceFilter) parts.push(`Geliş kaynağı: ${SOURCE_LABELS[sourceFilter] ?? sourceFilter}`);
    if (fromDate || toDate) {
      parts.push(`Davet tarihi: ${fromDate ? formatDateTimeLocal(fromDate) : 'başlangıç'} – ${toDate ? formatDateTimeLocal(toDate) : 'bugün'}`);
    }
    parts.push(`Saat dilimi: ${TIMEZONE}`);
    return parts.join('   ·   ');
  }, [debouncedSearch, stateFilter, sourceFilter, fromDate, toDate]);

  function resetFilters() {
    setSearch('');
    setStateFilter('');
    setSourceFilter('');
    setFromDate('');
    setToDate('');
    setOffset(0);
  }

  function togglePdfColumn(key: InviteColumnKey) {
    setPdfColumns((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  function openPdfModal() {
    setPdfError(null);
    setPdfPayload(null);
    setPdfOpen(true);
  }

  async function generatePdf(share: boolean) {
    if (pdfColumns.length === 0) {
      setPdfError('PDF için en az bir sütun seçmelisiniz.');
      return;
    }
    setPdfBusy(true);
    setPdfError(null);
    try {
      const full = await rpc<UserInvitesReport>('admin_user_invites_report', {
        ...filters,
        p_limit: PDF_LIMIT,
        p_offset: 0,
      });
      const payload = await buildUserInvitesPdf({
        columns: pdfColumns,
        includeSummary,
        includeInviters,
        includeAvatars,
        rows: full.rows,
        totalCount: full.total,
        inviters: full.inviters,
        totals: full.totals,
        filtersSummary,
        adminName,
        generatedAt: full.generated_at,
      });
      setPdfPayload(payload);
      if (share && canSharePdfFile()) {
        const result = await sharePdfFile(payload);
        if (result === 'shared') setPdfOpen(false);
      } else {
        downloadUserInvitesPdf(payload);
      }
    } catch (error) {
      setPdfError(friendlyError(error));
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Kullanıcı Davetleri"
        subtitle="Kişisel davet koduyla gelen kullanıcılar: kimlik, aktivite, coin, iletişim, hesap durumu ve kodu paylaşan kişi bilgileri."
        actions={
          <div className="row gap">
            <button className="btn small" onClick={() => report.reload()}>
              Yenile
            </button>
            <button className="btn primary small" onClick={openPdfModal} disabled={!data}>
              PDF Raporu
            </button>
          </div>
        }
      />

      {totals ? (
        <div className="stats-grid">
          <Stat
            label="Toplam davetli"
            value={formatNumber(totals.invites)}
            hint={`${formatNumber(totals.inviters)} davet eden · ${formatNumber(totals.with_coins)} kişi coin almış`}
          />
          <Stat
            label="Hâlâ aktif"
            value={formatNumber(totals.active)}
            hint={`Askıda ${formatNumber(totals.suspended)} · Hesap silen ${formatNumber(totals.deleted)}`}
            tone="positive"
          />
          <Stat
            label="Uygulamada süre"
            value={minutesText(totals.total_minutes)}
            hint={`${formatNumber(totals.total_sessions)} oturum · ${formatNumber(totals.total_active_days)} aktif gün`}
          />
          <Stat
            label="İletişim kurulan hesap"
            value={formatNumber(totals.total_contacts)}
            hint={`${formatNumber(totals.total_messages)} mesaj · ${formatNumber(totals.total_calls)} tamamlanan arama`}
          />
          <Stat
            label="Coin bakiyesi"
            value={formatCoins(totals.total_balance_coins)}
            hint={`Bonus ${formatNumber(totals.total_bonus_coins)} · Harcanan ${formatNumber(totals.total_spent_coins)}`}
          />
          <Stat
            label="Satın alınan coin"
            value={formatNumber(totals.total_purchased_coins)}
            hint={`${formatNumber(totals.with_purchases)} ödeme yapan · ${formatMoneyMinor(totals.total_paid_amount_minor)}`}
            tone="accent"
          />
        </div>
      ) : null}

      <Card
        title="Davet edilen kullanıcılar"
        subtitle="Davet kodu kullanılarak gelen tüm kullanıcılar. Filtreleyip seçtiğiniz bilgilerle PDF indirebilirsiniz."
      >
        <div className="toolbar">
          <input
            className="input"
            placeholder="Ad, kullanıcı adı, e-posta, kod veya kullanıcı ID ara"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
          <select
            className="input"
            value={stateFilter}
            onChange={(event) => {
              setStateFilter(event.target.value);
              setOffset(0);
            }}
            aria-label="Hesap durumu"
          >
            <option value="">Tüm hesap durumları</option>
            <option value="active">Aktif</option>
            <option value="suspended">Askıda / kısıtlı</option>
            <option value="deleted">Silinen</option>
          </select>
          <select
            className="input"
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value);
              setOffset(0);
            }}
            aria-label="Geliş kaynağı"
          >
            <option value="">Tüm kaynaklar</option>
            {SOURCE_OPTIONS.map((source) => (
              <option key={source} value={source}>
                {SOURCE_LABELS[source]}
              </option>
            ))}
          </select>
          <input
            className="input"
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(event) => {
              setFromDate(event.target.value);
              setOffset(0);
            }}
            aria-label="Başlangıç tarihi"
          />
          <input
            className="input"
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => {
              setToDate(event.target.value);
              setOffset(0);
            }}
            aria-label="Bitiş tarihi"
          />
          {hasFilters ? (
            <button className="btn small subtle" onClick={resetFilters}>
              Filtreleri temizle
            </button>
          ) : null}
        </div>

        {report.loading && !data ? <Loading label="Davet raporu yükleniyor…" /> : null}
        {report.error ? <ErrorBox error={report.error} onRetry={report.reload} /> : null}

        {data ? (
          rows.length === 0 ? (
            <Empty
              title="Davetli bulunamadı"
              hint={hasFilters ? 'Filtreleri değiştirip tekrar deneyin.' : 'Henüz davet koduyla gelen kullanıcı yok.'}
            />
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Davet edilen</th>
                      <th>Davet eden</th>
                      <th>Geliş / tarih</th>
                      <th>Paylaşım zamanı ve yeri</th>
                      <th>Hesap durumu</th>
                      <th>Uygulama aktivitesi</th>
                      <th>İletişim</th>
                      <th>Coin</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.invitee_id}>
                        <td>
                          <PersonCell
                            name={inviteeName(row)}
                            username={row.invitee_username}
                            avatarUrl={row.invitee_avatar_url}
                            sub={row.invitee_public_id ? `Sigo No: ${row.invitee_public_id}` : undefined}
                          />
                          <small className="block muted mono">{row.code ?? '—'}</small>
                        </td>
                        <td>
                          <PersonCell
                            name={inviterName(row.inviter)}
                            username={row.inviter.username}
                            avatarUrl={row.inviter.avatar_url}
                          />
                        </td>
                        <td>
                          {sourceLabel(row.attribution_source)}
                          <small className="block muted">{formatDateTime(row.invited_at)}</small>
                          {row.click ? <small className="block muted">Tıklama: {clickText(row)}</small> : null}
                        </td>
                        <td style={{ whiteSpace: 'pre-line', minWidth: 190 }}>{shareWhereText(row.inviter)}</td>
                        <td>
                          <Badge tone={ACCOUNT_STATE_TONES[row.account_state] ?? 'gray'}>
                            {accountStateLabel(row.account_state)}
                          </Badge>
                          {row.account_state === 'active' ? (
                            <small className="block muted">Hâlâ aktif · {lastActiveText(row)}</small>
                          ) : row.deleted ? (
                            <small className="block muted">{deletedText(row)}</small>
                          ) : (
                            <small className="block muted">Askıda</small>
                          )}
                        </td>
                        <td>
                          <strong>{minutesText(row.app_minutes)}</strong>
                          <small className="block muted">
                            {formatNumber(row.active_days)} gün · {formatNumber(row.app_sessions)} oturum
                          </small>
                          <small className="block muted">{lastActiveText(row)}</small>
                        </td>
                        <td>
                          <strong>{formatNumber(row.contacts_count)} hesap</strong>
                          <small className="block muted">
                            {formatNumber(row.messages_sent)} mesaj · {formatNumber(row.calls_ended)} arama
                          </small>
                        </td>
                        <td>
                          <strong>{formatNumber(row.coin_balance)} coin</strong>
                          <small className="block muted">
                            {row.paid_count > 0 ? paidBrief(row) : `Satın alma yok · harcanan ${formatNumber(row.spent_coins)}`}
                          </small>
                        </td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setDetailRow(row)}>
                            Detay
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            </>
          )
        ) : null}
      </Card>

      <Modal
        open={detailRow !== null}
        onClose={() => setDetailRow(null)}
        title={detailRow ? inviteeName(detailRow) : 'Davet detayı'}
        subtitle={detailRow ? `@${detailRow.invitee_username ?? shortId(detailRow.invitee_id)} · davet kodu ${detailRow.code ?? '—'}` : undefined}
        wide
        footer={
          <button className="btn small" onClick={() => setDetailRow(null)}>
            Kapat
          </button>
        }
      >
        {detailRow ? (
          <div className="form-grid two">
            <Card title="Davet edilen">
              <div className="row gap" style={{ marginBottom: 12 }}>
                {detailRow.invitee_avatar_url ? (
                  <img className="avatar large" src={detailRow.invitee_avatar_url} alt="" />
                ) : (
                  <span className="avatar large">{initials(inviteeName(detailRow))}</span>
                )}
                <div>
                  <strong>{inviteeName(detailRow)}</strong>
                  <small className="block muted">{detailRow.invitee_username ? `@${detailRow.invitee_username}` : 'Kullanıcı adı yok'}</small>
                </div>
              </div>
              <KeyValue
                rows={[
                  ['E-posta', detailRow.invitee_email || '—'],
                  ['Kullanıcı ID', <span className="mono">{detailRow.invitee_id}</span>],
                  ['Sigo No', detailRow.invitee_public_id || '—'],
                  ['Ülke', detailRow.invitee_country_code ? `${countryLabel(detailRow.invitee_country_code)} (${detailRow.invitee_country_code})` : '—'],
                  ['Kayıt', registeredText(detailRow)],
                  ['Kayıt yeri / kanal', signupText(detailRow)],
                  ['Hesap durumu', <Badge tone={ACCOUNT_STATE_TONES[detailRow.account_state] ?? 'gray'}>{accountStateLabel(detailRow.account_state)}</Badge>],
                  ['Silinme', deletedText(detailRow)],
                  ['Son aktiflik', detailRow.last_active_at ? `${formatDateTime(detailRow.last_active_at)} (${relativeTime(detailRow.last_active_at)})` : 'Hareket yok'],
                ]}
              />
            </Card>

            <Card title="Davet bilgisi">
              <KeyValue
                rows={[
                  ['Davet kodu', <span className="mono">{detailRow.code ?? '—'}</span>],
                  ['Davet tarihi', formatDateTime(detailRow.invited_at)],
                  ['Geliş kaynağı', sourceLabel(detailRow.attribution_source)],
                  ['Davet durumu', inviteStatusLabel(detailRow.invite_status)],
                  ['Doğrulama', detailRow.verified_at ? formatDateTime(detailRow.verified_at) : '—'],
                  ['Tamamlanma', detailRow.completed_at ? formatDateTime(detailRow.completed_at) : '—'],
                  ['Son geçerlilik', detailRow.expires_at ? formatDateTime(detailRow.expires_at) : '—'],
                  ['Ödül', formatRewardValue(detailRow.reward_minor, detailRow.reward_coins)],
                  ['İnceleme', detailRow.review_status ?? '—'],
                  ['İşaretli', detailRow.flagged ? 'Evet' : 'Hayır'],
                ]}
              />
            </Card>

            <Card title="Aktivite ve iletişim">
              <KeyValue
                rows={[
                  ['Uygulamada süre', `${minutesText(detailRow.app_minutes)} · ${formatNumber(detailRow.app_sessions)} oturum`],
                  ['Aktif gün', formatNumber(detailRow.active_days)],
                  ['Gönderdiği mesaj', formatNumber(detailRow.messages_sent)],
                  ['Aramalar', callsText(detailRow)],
                  ['İletişim kurduğu hesap', formatNumber(detailRow.contacts_count)],
                  ['Son aktiflik', lastActiveText(detailRow)],
                ]}
              />
            </Card>

            <Card title="Coin ve ödemeler">
              <KeyValue
                rows={[
                  ['Coin bakiyesi', formatCoins(detailRow.coin_balance)],
                  ['Bonus / satın alınan', `${formatNumber(detailRow.bonus_coins)} / ${formatNumber(detailRow.purchased_coins)}`],
                  ['Harcanan', formatNumber(detailRow.spent_coins)],
                  ['Satın aldığı coin', paidBrief(detailRow)],
                  ['Detay', coinsText(detailRow)],
                ]}
              />
            </Card>

            <Card title="Davet eden (kodu paylaşan)">
              <div className="row gap" style={{ marginBottom: 12 }}>
                {detailRow.inviter.avatar_url ? (
                  <img className="avatar large" src={detailRow.inviter.avatar_url} alt="" />
                ) : (
                  <span className="avatar large">{initials(inviterName(detailRow.inviter))}</span>
                )}
                <div>
                  <strong>{inviterName(detailRow.inviter)}</strong>
                  <small className="block muted">{detailRow.inviter.username ? `@${detailRow.inviter.username}` : shortId(detailRow.inviter.id)}</small>
                </div>
              </div>
              <KeyValue
                rows={[
                  ['Kullanıcı ID', <span className="mono">{detailRow.inviter.id}</span>],
                  ['Ülke / platform', `${detailRow.inviter.country_code ? countryLabel(detailRow.inviter.country_code) : '—'} · ${platformLabel(detailRow.inviter.platform)}`],
                  ['Kod oluşturma', formatDateTime(detailRow.inviter.code_created_at)],
                  ['Paylaşım (son)', detailRow.inviter.last_shared_at ? formatDateTime(detailRow.inviter.last_shared_at) : 'Kayıt yok'],
                  ['Paylaşım kanalı', channelLabel(detailRow.inviter.last_share_channel)],
                  ['Paylaşım platformu / ülke', `${platformLabel(detailRow.inviter.last_share_platform)} / ${detailRow.inviter.last_share_country ?? '—'}`],
                  ['Paylaşım sayısı', formatNumber(detailRow.inviter.share_count)],
                  ['Bağlantı tıklaması', detailRow.inviter.last_click_at ? `${formatDateTime(detailRow.inviter.last_click_at)} · ${formatNumber(detailRow.inviter.click_count)} tıklama` : 'Tıklama yok'],
                  ['Tıklama platformu / ülke', `${platformLabel(detailRow.inviter.last_click_platform)} / ${detailRow.inviter.last_click_country ?? '—'}`],
                ]}
              />
              <div style={{ marginTop: 12 }}>
                <small className="block muted" style={{ whiteSpace: 'pre-line' }}>
                  {shareWhereText(detailRow.inviter)}
                </small>
              </div>
            </Card>

            <Card title="Kimlik özeti">
              <div className="mono" style={{ whiteSpace: 'pre-line' }}>{identityText(detailRow)}</div>
            </Card>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={pdfOpen}
        onClose={() => (pdfBusy ? undefined : setPdfOpen(false))}
        title="PDF raporu hazırla"
        subtitle={data ? `Filtreye uyan ${formatNumber(data.total)} davetli · yatay A4 · en fazla ${formatNumber(PDF_LIMIT)} kayıt` : undefined}
        wide
        footer={
          <>
            <button className="btn small subtle" onClick={() => setPdfOpen(false)} disabled={pdfBusy}>
              İptal
            </button>
            {canSharePdfFile() ? (
              <button className="btn small" onClick={() => void generatePdf(true)} disabled={pdfBusy || pdfColumns.length === 0}>
                {pdfBusy ? 'Hazırlanıyor…' : 'Paylaş / Kaydet'}
              </button>
            ) : null}
            <button className="btn primary small" onClick={() => void generatePdf(false)} disabled={pdfBusy || pdfColumns.length === 0}>
              {pdfBusy ? 'Hazırlanıyor…' : 'PDF İndir'}
            </button>
          </>
        }
      >
        <div style={{ marginBottom: 12 }}>
          <strong>PDF'e eklenecek bilgiler</strong>
          <p className="card-sub">İstemediğiniz sütunların işaretini kaldırın. Seçilen sütunlar sayfaya sığacak şekilde otomatik ölçeklenir.</p>
          <div className="row gap" style={{ marginBottom: 8 }}>
            <button className="btn tiny" onClick={() => setPdfColumns(INVITE_PDF_COLUMNS.map((column) => column.key))}>
              Tümünü seç
            </button>
            <button className="btn tiny" onClick={() => setPdfColumns(DEFAULT_PDF_COLUMNS)}>
              Varsayılan
            </button>
            <button className="btn tiny subtle" onClick={() => setPdfColumns([])}>
              Temizle
            </button>
            <span className="muted" style={{ alignSelf: 'center' }}>
              {formatNumber(pdfColumns.length)} / {formatNumber(INVITE_PDF_COLUMNS.length)} sütun seçili
            </span>
          </div>
          <div className="form-grid two">
            {INVITE_PDF_COLUMNS.map((column) => (
              <label key={column.key} className="check-row" style={{ alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  checked={pdfColumns.includes(column.key)}
                  onChange={() => togglePdfColumn(column.key)}
                />
                <span>
                  <strong>{column.label}</strong>
                  <small className="block muted">{column.description}</small>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <strong>Rapor bölümleri</strong>
          <label className="check-row" style={{ marginTop: 6 }}>
            <input type="checkbox" checked={includeSummary} onChange={(event) => setIncludeSummary(event.target.checked)} />
            <span>Özet kartları (toplam davetli, aktif, silinen, süre, coin, mesaj, iletişim)</span>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={includeInviters} onChange={(event) => setIncludeInviters(event.target.checked)} />
            <span>Davet edenler özeti (kodu paylaşanlar, paylaşım zamanı/yeri, davet sayıları)</span>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={includeAvatars} onChange={(event) => setIncludeAvatars(event.target.checked)} />
            <span>Avatarları PDF'e göm (davet edilen ve davet eden)</span>
          </label>
        </div>

        {data && data.total > PDF_LIMIT ? (
          <InfoBanner tone="warning">
            Filtreye uyan {formatNumber(data.total)} kayıt var. Tek PDF'e en fazla {formatNumber(PDF_LIMIT)} kayıt
            eklenir; daraltmak için tarih veya durum filtresi kullanın.
          </InfoBanner>
        ) : null}

        <InfoBanner tone="info">
          PDF dosyası tarayıcının indirme klasörüne kaydedilir; telefonda "Paylaş / Kaydet" ile dosyalara veya
          WhatsApp üzerinden de kaydedilebilir. Seçili filtrelere göre kapsam: {formatNumber(data?.total ?? 0)} davetli.
        </InfoBanner>

        {pdfError ? <InfoBanner tone="danger">{pdfError}</InfoBanner> : null}

        {pdfPayload ? (
          <div className="row gap" style={{ alignItems: 'center' }}>
            <Badge tone="green">Hazır</Badge>
            <span className="muted">{pdfPayload.filename}</span>
            <button className="btn tiny" onClick={() => downloadUserInvitesPdf(pdfPayload)}>
              Tekrar indir
            </button>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function formatDateTimeLocal(value: string): string {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(d);
}
