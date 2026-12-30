import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  BanAccountCard,
  DossierView,
  SendReasonModal,
  formatCallDuration,
  minuteAgeText,
} from '../components/BanDossier';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  Note,
  Pager,
  ReasonModal,
  Segmented,
  Stat,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, formatTime, relativeTime, shortId } from '../lib/format';
import { callEndReason, callStatus } from '../lib/labels';
import {
  buildBanReasonDraft,
  fetchCallPatternDetail,
  type PatternAccount,
  type PatternCase,
  type PatternChainEntry,
  type PatternDetail,
  type PatternResponse,
  type PatternUserSummary,
  type SendReasonResult,
} from '../lib/banCenter';

/**
 * Arama Kalıbı Banları — yeni açılmış bir hesap başka kimseyi aramadan aynı
 * yayıncıyı 3 kez aradığında tetiklenen otomatik ban vakalarını listeler.
 *
 * Yayıncı hesabı askıda olan vakalar en üstte gelir. Her hesap satırındaki
 * "İncele" aynı kartın içinde dosyayı açar: neden banlandığı, 48 saatte
 * gelen diğer vakalar, kişinin profili, cüzdanı, hareketleri, cihazları,
 * kayıt riski ve gönderilen bildirimler; eylemler (Profil, Cüzdan,
 * Neden gönder, Banı aç) aynı satırdadır.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270608000000_ban_center.sql
 *   - admin_list_call_pattern_auto_bans  (users.view)
 *   - admin_call_pattern_auto_ban_detail (users.view)
 *   - admin_send_auto_ban_reason         (users.manage)
 *   - admin_release_call_pattern_auto_ban (users.manage)
 */

const LIMIT = 20;

type FocusRole = 'callee' | 'caller';
type NoticeState = { tone: 'info' | 'warning'; text: string } | null;

function userLabel(user: PatternUserSummary | null, fallbackId: string): string {
  if (user?.username) return `@${user.username}`;
  return `@${shortId(fallbackId)}`;
}

/* ------------------------------------------------------------ neden banlandı */

function CaseReasonBox({ row, chainCount }: { row: PatternCase; chainCount: number | null }) {
  const callerHandle = userLabel(row.caller, row.caller_id);
  const calleeHandle = userLabel(row.callee, row.callee_id);
  const calleeRow = row.accounts.find((account) => account.role === 'callee') ?? null;
  const callerRow = row.accounts.find((account) => account.role === 'caller') ?? null;

  let callerOutcome: string;
  if (!callerRow) {
    callerOutcome = 'bu vakada askıya alınmadı.';
  } else if (callerRow.released_at) {
    callerOutcome = `askıya alınmıştı; ${formatDateTime(callerRow.released_at)} tarihinde${
      callerRow.released_by_username ? ` @${callerRow.released_by_username}` : ''
    } tarafından açıldı.`;
  } else {
    callerOutcome = 'bu vaka nedeniyle otomatik askıya alındı.';
  }

  let calleeOutcome: string;
  if (!calleeRow) {
    calleeOutcome =
      'bu vakada askıya alınmadı. Yayıncı banı, aynı kalıpla 48 saat içinde 3. farklı yeni hesap geldiğinde tetiklenir (yönetici daha önce elle açtıysa tekrar tetiklenmez).';
  } else if (calleeRow.released_at) {
    calleeOutcome = `askıya alınmıştı; ${formatDateTime(calleeRow.released_at)} tarihinde${
      calleeRow.released_by_username ? ` @${calleeRow.released_by_username}` : ''
    } tarafından açıldı.`;
  } else {
    calleeOutcome =
      '48 saat içinde aynı kalıpla arandığı yeni hesap sayısı 3’e ulaştığı için yayıncı da bu vakada otomatik askıya alındı.';
  }

  return (
    <div className="ban-reason-box">
      <div className="ban-reason-title">
        <Icon name="info" size={15} /> Neden banlandı?
      </div>
      <p>
        <strong>{callerHandle}</strong> hesabı açıldıktan{' '}
        <strong>{minuteAgeText(row.caller_age_minutes)}</strong> sonra başka kimseyi aramadan{' '}
        <strong>{calleeHandle}</strong> hesabını 30 dakika içinde{' '}
        <strong>{row.call_count} kez</strong> aradı ({formatDateTime(row.first_call_at)} –{' '}
        {formatDateTime(row.last_call_at)}). Yeni hesabın tek kişiye art arda araması spam / taciz
        kalıbı sayıldığı için otomatik güvenlik kuralı devreye girdi.
      </p>
      <ul className="ban-outcome">
        <li>
          <strong>Arayan {callerHandle}:</strong> {callerOutcome}
        </li>
        <li>
          <strong>Yayıncı {calleeHandle}:</strong> {calleeOutcome}
          {chainCount !== null && chainCount > 1
            ? ` 48 saat içinde aynı yayıncıya bu kalıpla gelen vaka sayısı: ${chainCount}.`
            : ''}
        </li>
      </ul>
      <div className="muted small">Kural metni: {row.reason}</div>
    </div>
  );
}

/* --------------------------------------------------------------- zincir adımı */

function ChainStep({ entry, index }: { entry: PatternChainEntry; index: number }) {
  const calls = Array.isArray(entry.calls) ? entry.calls : [];
  const handle = `@${entry.caller_username ?? shortId(entry.caller_id)}`;
  return (
    <li className={`ban-chain-step ${entry.is_this_case ? 'current' : ''}`.trim()}>
      <span className="ban-chain-num">{index}</span>
      <div className="ban-chain-body">
        <div className="ban-row-top">
          <Link className="strong-link" to={`/users/${entry.caller_id}`}>
            {handle}
          </Link>
          {entry.is_this_case && <Badge tone="blue">Bu vaka</Badge>}
          <Badge tone="amber">{entry.call_count} arama</Badge>
          {entry.caller_released_at ? (
            <Badge tone="green">Arayan açıldı</Badge>
          ) : entry.caller_banned ? (
            <Badge tone="red">Arayan askıda</Badge>
          ) : null}
          {entry.callee_banned && <Badge tone="red">Yayıncı askıya alındı</Badge>}
          <span className="ban-row-when">{relativeTime(entry.created_at)}</span>
        </div>
        <div className="ban-row-sub">
          Hesap yaşı {minuteAgeText(entry.caller_age_minutes)} · aramalar{' '}
          {formatDateTime(entry.first_call_at)} – {formatDateTime(entry.last_call_at)}
          {entry.status !== 'active' ? ' · vaka kapatıldı' : ''}
        </div>
        {calls.length > 0 && (
          <div className="ban-call-chips">
            {calls.map((call) => {
              const st = callStatus(call.status);
              return (
                <span
                  className="ban-call-chip"
                  key={call.id}
                  title={`${formatDateTime(call.created_at)} · ${callEndReason(call.end_reason)}`}
                >
                  {formatTime(call.created_at)} ·{' '}
                  {call.status === 'ended' ? formatCallDuration(call.duration_seconds) : st.label}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </li>
  );
}

/* -------------------------------------------------------------------- panel */

export function CallPatternAutoBansPanel({
  highlightedCaseId,
}: {
  highlightedCaseId?: string | null;
}) {
  const { hasPermission } = useAuth();
  const canSeeEmail = hasPermission('users.email.view');
  const canManage = hasPermission('users.manage');
  const canSeeFinance = hasPermission('finance.view');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [openCase, setOpenCase] = useState<{ caseId: string; role: FocusRole } | null>(null);
  const [detailMap, setDetailMap] = useState<Record<string, PatternDetail>>({});
  const [detailBusy, setDetailBusy] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<{ caseId: string; message: string } | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<{
    account: PatternAccount;
    caseInfo: PatternCase;
  } | null>(null);
  const [sendTarget, setSendTarget] = useState<{
    account: PatternAccount;
    caseInfo: PatternCase;
  } | null>(null);
  const [sendDraft, setSendDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<PatternResponse>(
    () =>
      rpc('admin_list_call_pattern_auto_bans', {
        p_status: statusFilter || null,
        p_search: debouncedSearch.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debouncedSearch, statusFilter, offset],
  );

  const rows = data?.rows ?? [];

  useEffect(() => {
    if (!highlightedCaseId || !data) return;
    const timeout = window.setTimeout(() => {
      document
        .getElementById(`call-pattern-case-${highlightedCaseId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(timeout);
  }, [highlightedCaseId, data]);

  function resetFilters() {
    setSearch('');
    setStatusFilter('');
    setOffset(0);
  }

  function loadDetail(caseId: string, force = false) {
    if (!force && detailMap[caseId]) return;
    setDetailBusy(caseId);
    setDetailError(null);
    fetchCallPatternDetail(caseId)
      .then((detail) => {
        setDetailMap((prev) => ({ ...prev, [caseId]: detail }));
      })
      .catch((caught) => {
        setDetailError({ caseId, message: friendlyError(caught) });
      })
      .finally(() => {
        setDetailBusy((cur) => (cur === caseId ? null : cur));
      });
  }

  function toggleInspect(caseInfo: PatternCase, role: FocusRole) {
    setNotice(null);
    setDetailError(null);
    if (openCase && openCase.caseId === caseInfo.id && openCase.role === role) {
      setOpenCase(null);
      return;
    }
    setOpenCase({ caseId: caseInfo.id, role });
    loadDetail(caseInfo.id);
  }

  function openSendReason(account: PatternAccount, caseInfo: PatternCase) {
    setActionError(null);
    setNotice(null);
    setSendDraft(
      buildBanReasonDraft({
        source: 'call_pattern',
        role: account.role,
        callCount: caseInfo.call_count,
        otherUsername:
          account.role === 'caller'
            ? (caseInfo.callee?.username ?? null)
            : (caseInfo.caller?.username ?? null),
        chainCount: detailMap[caseInfo.id]?.chain?.length ?? null,
      }),
    );
    setSendTarget({ account, caseInfo });
  }

  async function handleRelease(reason: string) {
    if (!releaseTarget) return;
    setBusy(true);
    setActionError(null);
    const target = releaseTarget;
    const username = target.account.username
      ? `@${target.account.username}`
      : shortId(target.account.user_id);
    try {
      const result = await rpc<{
        restored?: boolean;
        case_released?: boolean;
        already_released?: boolean;
      }>('admin_release_call_pattern_auto_ban', {
        p_account_id: target.account.id,
        p_reason: reason.trim() || null,
      });
      setReleaseTarget(null);
      if (result?.already_released) {
        setNotice({ tone: 'info', text: `${username} için otomatik ban kaydı zaten kapatılmıştı.` });
      } else if (result?.restored) {
        setNotice({
          tone: 'info',
          text:
            `${username} tekrar kullanıma açıldı; askı ve oturum banı kaldırıldı, işlem denetim kaydına yazıldı.` +
            (result.case_released ? ' Vakadaki tüm hesaplar açıldığı için vaka kapatıldı.' : ''),
        });
      } else {
        setNotice({
          tone: 'info',
          text: `${username} için otomatik ban kaydı kapatıldı. Hesap şu anda farklı bir durumda olduğu için mevcut durumuna dokunulmadı; işlem denetim kaydına yazıldı.`,
        });
      }
      // Açık dosya bu vakaya aitse tazele; değilse önbellekten düşür.
      if (openCase && openCase.caseId === target.caseInfo.id) {
        loadDetail(target.caseInfo.id, true);
      } else {
        setDetailMap((prev) => {
          if (!(target.caseInfo.id in prev)) return prev;
          const next = { ...prev };
          delete next[target.caseInfo.id];
          return next;
        });
      }
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  function handleReasonSent(result: SendReasonResult) {
    if (!sendTarget) return;
    const handle = sendTarget.account.username
      ? `@${sendTarget.account.username}`
      : shortId(sendTarget.account.user_id);
    if (result.pushed) {
      setNotice({
        tone: 'info',
        text: `${handle} hesabına ban gerekçesi gönderildi; ${formatNumber(result.push_devices)} cihaza anlık bildirim iletildi.`,
      });
    } else {
      setNotice({
        tone: 'warning',
        text: `${handle} hesabına gerekçe iletilemedi: kayıtlı/aktif cihazı yok ya da hesap bildirimleri kapalı; kullanıcıya ulaşmadı.`,
      });
    }
    if (detailMap[sendTarget.caseInfo.id]) {
      loadDetail(sendTarget.caseInfo.id, true);
    }
  }

  return (
    <div className="stack">
      <InfoBanner title="Arama kalıbı otomatik banı nedir?">
        Son <strong>24 saat</strong> içinde açılmış bir hesap başka kimseyi aramadan aynı kişiyi{' '}
        <strong>30 dakika içinde 3 kez</strong> ararsa arayan hesap otomatik askıya alınır. Aranan
        yayıncı da aynı kalıpla <strong>48 saat içinde 3. farklı yeni hesap</strong> tarafından
        arandığında askıya alınır.
        <br />
        <strong>Yayıncısı askıda olan vakalar en üstte.</strong> Bir hesabın satırındaki{' '}
        <strong>İncele</strong> ile neden banlandığı, 48 saatte gelen diğer vakalar; profil, cüzdan,
        hareketler, cihazlar ve gönderilen bildirimler aynı dosyada açılır. Gerekçeyi{' '}
        <strong>Neden gönder</strong> ile kullanıcıya iletebilir, <strong>Banı aç</strong> ile
        kullanıma açabilirsin. Yönetici, resmi ve kurucu hesaplar korunur.
      </InfoBanner>

      <div className="stats-grid">
        <Stat
          label="Banlı yayıncı"
          value={data ? formatNumber(data.callee_banned_accounts) : '—'}
          hint={
            data
              ? `Aktif ${formatNumber(data.callee_banned_cases)} vakada askıdaki yayıncı`
              : 'Aktif vakada askıdaki yayıncı hesabı'
          }
          tone="danger"
        />
        <Stat
          label="Aktif vaka"
          value={data ? formatNumber(data.active_cases) : '—'}
          hint="İnceleme bekleyen arama kalıbı"
          tone="warning"
        />
        <Stat
          label="Askıdaki hesap"
          value={data ? formatNumber(data.active_accounts) : '—'}
          hint="Otomatik ban nedeniyle askıda (arayan + yayıncı)"
          tone="warning"
        />
        <Stat
          label="Açılan hesap"
          value={data ? formatNumber(data.released_accounts) : '—'}
          hint="İnceleme sonrası tekrar açılan"
          tone="positive"
        />
      </div>

      {notice && (
        <Note tone={notice.tone} icon={notice.tone === 'warning' ? 'bell' : 'check'}>
          {notice.text}
        </Note>
      )}

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder={
                canSeeEmail
                  ? 'Hesap adı, ad soyad, e-posta, kullanıcı ID ara…'
                  : 'Hesap adı, ad soyad, kullanıcı ID ara…'
              }
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setOffset(0);
            }}
            aria-label="Arama kalıbı ban durumu"
          >
            <option value="">Tümü</option>
            <option value="active">Aktif banlar</option>
            <option value="released">Açılanlar</option>
          </select>
          <button className="btn tiny subtle" onClick={resetFilters}>
            Temizle
          </button>
          <button className="btn tiny subtle" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={14} /> Yenile
          </button>
          <span className="muted small">{data ? `${formatNumber(data.total)} vaka` : ''}</span>
        </div>

        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading label="Arama kalıbı ban kayıtları yükleniyor…" />}
        {data && rows.length === 0 && (
          <Empty
            title="Arama kalıbı ban kaydı yok"
            hint={
              debouncedSearch.trim() || statusFilter
                ? 'Arama veya filtreyle eşleşen vaka yok.'
                : 'Yeni bir hesap aynı kişiyi 3 kez ararsa otomatik ban burada listelenir ve bildirim gönderilir.'
            }
          />
        )}
      </Card>

      {data && rows.length > 0 && (
        <div className="stack">
          {rows.map((row) => {
            const highlighted = highlightedCaseId === row.id;
            const isOpen = openCase?.caseId === row.id;
            const detail = isOpen ? detailMap[row.id] : undefined;
            const busyHere = isOpen && detailBusy === row.id && !detail;
            const errorHere =
              isOpen && detailError?.caseId === row.id && !detail ? detailError.message : null;
            const focusRole: FocusRole = isOpen && openCase ? openCase.role : 'caller';
            const focusDossier = detail
              ? focusRole === 'callee'
                ? detail.callee
                : detail.caller
              : null;
            const calleeLabel = `Yayıncı · ${userLabel(row.callee, row.callee_id)}`;
            const callerLabel = `Arayan · ${userLabel(row.caller, row.caller_id)}`;
            return (
              <div
                key={row.id}
                id={`call-pattern-case-${row.id}`}
                style={{ scrollMarginTop: 80 }}
              >
                <Card
                  className={`ban-case ${highlighted ? 'highlighted' : ''}`.trim()}
                  title={
                    <span className="row gap wrap" style={{ alignItems: 'center' }}>
                      <span>
                        Arama Kalıbı · {userLabel(row.caller, row.caller_id)} →{' '}
                        {userLabel(row.callee, row.callee_id)}
                      </span>
                      <Badge tone={row.status === 'active' ? 'red' : 'green'}>
                        {row.status === 'active' ? 'Aktif Otomatik Ban' : 'Açıldı'}
                      </Badge>
                      {row.status === 'active' && row.callee_banned && (
                        <Badge tone="red">Yayıncı askıda</Badge>
                      )}
                      <Badge tone="amber">{row.call_count} arama</Badge>
                      {highlighted && <Badge tone="blue">Bildirimdeki vaka</Badge>}
                    </span>
                  }
                  subtitle={
                    <>
                      Otomatik ban: {formatDateTime(row.created_at)} ({relativeTime(row.created_at)}) ·
                      Hesap yaşı: {minuteAgeText(row.caller_age_minutes)} · Aramalar:{' '}
                      {formatDateTime(row.first_call_at)} – {formatDateTime(row.last_call_at)}
                      {row.released_at ? ` · Kapatıldı: ${formatDateTime(row.released_at)}` : ''}
                      {row.released_by_username ? ` · Kapatan: @${row.released_by_username}` : ''}
                    </>
                  }
                  padded={false}
                >
                  <div className="ban-accounts">
                    {row.accounts.map((account) => (
                      <BanAccountCard
                        key={account.id}
                        account={account}
                        roleBadge={
                          <Badge tone={account.role === 'callee' ? 'amber' : 'red'}>
                            {account.role === 'callee' ? 'Yayıncı' : 'Arayan'}
                          </Badge>
                        }
                        canSeeEmail={canSeeEmail}
                        canManage={canManage}
                        canManageFinance={canSeeFinance}
                        highlight={account.role === 'callee'}
                        inspecting={isOpen && focusRole === account.role}
                        onInspect={() => toggleInspect(row, account.role as FocusRole)}
                        onSendReason={() => openSendReason(account, row)}
                        onRelease={() => {
                          setActionError(null);
                          setNotice(null);
                          setReleaseTarget({ account, caseInfo: row });
                        }}
                      />
                    ))}
                  </div>

                  {isOpen && (
                    <div className="ban-file">
                      <div className="ban-file-head">
                        <div className="ban-file-title">
                          <Icon name="policy" size={16} />
                          <strong>Dosya: Neden banlandı?</strong>
                          <span className="ban-file-meta">
                            {userLabel(row.callee, row.callee_id)} yayıncısı ·{' '}
                            {formatDateTime(row.created_at)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn tiny subtle"
                          onClick={() => setOpenCase(null)}
                        >
                          <Icon name="close" size={13} /> Kapat
                        </button>
                      </div>

                      <CaseReasonBox row={row} chainCount={detail ? detail.chain.length : null} />

                      {busyHere && <Loading label="Vaka dosyası yükleniyor…" />}
                      {errorHere && (
                        <ErrorBox
                          error={new Error(errorHere)}
                          onRetry={() => loadDetail(row.id, true)}
                        />
                      )}

                      {detail && (
                        <>
                          <div className="ban-sub-block">
                            <div className="ban-sub-title">
                              <Icon name="history" size={15} />
                              48 saat içinde aynı yayıncıya gelen vakalar ({detail.chain.length})
                            </div>
                            {detail.chain.length === 0 ? (
                              <span className="muted small">Zincirde başka vaka yok.</span>
                            ) : (
                              <ol className="ban-chain">
                                {detail.chain.map((entry, index) => (
                                  <ChainStep
                                    key={entry.case_id}
                                    entry={entry}
                                    index={index + 1}
                                  />
                                ))}
                              </ol>
                            )}
                            {detail.timeline === null && (
                              <span className="muted small">
                                Aramaların tek tek listesi için “Görüşme metaverisi” yetkisi gerekir.
                              </span>
                            )}
                          </div>

                          <div className="ban-sub-block">
                            <div className="ban-focus-bar">
                              <Segmented
                                ariaLabel="İncelenecek kişi"
                                value={focusRole}
                                onChange={(next) =>
                                  setOpenCase({ caseId: row.id, role: next })
                                }
                                options={[
                                  { id: 'callee', label: calleeLabel },
                                  { id: 'caller', label: callerLabel },
                                ]}
                              />
                            </div>
                            {focusDossier ? (
                              <DossierView dossier={focusDossier} />
                            ) : (
                              <Note tone="warning">
                                {focusRole === 'callee'
                                  ? 'Yayıncının dosyası bulunamadı (hesap silinmiş olabilir).'
                                  : 'Arayan hesabın dosyası bulunamadı (hesap silinmiş olabilir).'}
                              </Note>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
          <Card>
            <Pager
              total={data.total}
              limit={LIMIT}
              offset={offset}
              onChange={(next) => setOffset(next)}
            />
          </Card>
        </div>
      )}

      <ReasonModal
        open={Boolean(releaseTarget)}
        title={
          releaseTarget?.account.status === 'suspended'
            ? 'Hesabı tekrar kullanıma aç'
            : 'Otomatik ban kaydını kapat'
        }
        description={
          releaseTarget ? (
            <>
              <strong>
                @{releaseTarget.account.username ?? shortId(releaseTarget.account.user_id)}
              </strong>{' '}
              hesabı için karar veriyorsun.{' '}
              {releaseTarget.account.role === 'callee' ? 'Aranan yayıncı' : 'Arayan yeni hesap'} ·{' '}
              {releaseTarget.caseInfo.call_count} arama.
              {releaseTarget.account.status === 'suspended'
                ? ' Hesap aktif hale getirilecek; otomatik askı ve oturum banı kaldırılacak.'
                : ' Hesap şu anda askıda değil; bu işlem yalnızca otomatik ban kaydını kapatır ve mevcut hesap durumuna dokunmaz.'}
            </>
          ) : undefined
        }
        confirmLabel={releaseTarget?.account.status === 'suspended' ? 'Tekrar aç' : 'Kaydı kapat'}
        danger={false}
        reasonRequired={false}
        reasonLabel="Not (isteğe bağlı)"
        reasonPlaceholder="Örn. Yanlışlıkla 3 kez aramış, sorun yok."
        busy={busy}
        error={actionError}
        onCancel={() => {
          if (!busy) {
            setReleaseTarget(null);
            setActionError(null);
          }
        }}
        onConfirm={(reason) => void handleRelease(reason)}
      />

      <SendReasonModal
        open={Boolean(sendTarget)}
        source="call_pattern"
        accountId={sendTarget?.account.id ?? ''}
        username={sendTarget?.account.username ?? null}
        draft={sendDraft}
        onClose={() => setSendTarget(null)}
        onSent={handleReasonSent}
      />
    </div>
  );
}
