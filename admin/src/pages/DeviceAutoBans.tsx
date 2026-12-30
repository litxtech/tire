import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { BanAccountCard, DossierView, SendReasonModal } from '../components/BanDossier';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  Note,
  Pager,
  ReasonModal,
  Stat,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber, relativeTime, shortId } from '../lib/format';
import { roleLabel } from '../lib/labels';
import {
  buildBanReasonDraft,
  fetchDeviceBanDetail,
  type DeviceBanAccount,
  type DeviceBanCase,
  type DeviceBanDetail,
  type DeviceBanResponse,
  type SendReasonResult,
} from '../lib/banCenter';

/**
 * Cihaz Otomatik Banları — aynı cihazda 3+ hesap algılandığında tetiklenen
 * otomatik ban vakalarını listeler, inceleme ve tekrar açma imkânı verir.
 *
 * Her hesap satırındaki "İncele" aynı kartın içinde dosyayı açar: neden
 * banlandığı, cihaz bilgisi ve kişinin profili, cüzdanı, hareketleri,
 * cihazları, kayıt riski, gönderilen bildirimler. Eylemler (Profil, Cüzdan,
 * Neden gönder, Banı aç) aynı satırdadır.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270608000000_ban_center.sql
 *   - admin_list_device_auto_bans  (users.view)
 *   - admin_device_auto_ban_detail (users.view)
 *   - admin_send_auto_ban_reason   (users.manage)
 *   - admin_release_device_auto_ban (users.manage)
 */

const LIMIT = 20;

type NoticeState = { tone: 'info' | 'warning'; text: string } | null;

function shortHash(hash: string): string {
  return `${hash.slice(0, 12)}…`;
}

function caseLabel(row: DeviceBanCase): string {
  return shortHash(row.device_hash);
}

function detailKey(caseId: string, accountId: string): string {
  return `${caseId}:${accountId}`;
}

/* ------------------------------------------------------------ neden banlandı */

function DeviceReasonBox({
  row,
  account,
}: {
  row: DeviceBanCase;
  account: DeviceBanAccount | null;
}) {
  let suspended = 0;
  let released = 0;
  for (const item of row.accounts) {
    if (item.released_at) released += 1;
    else if (item.status === 'suspended') suspended += 1;
  }
  const handle = account
    ? `@${account.username ?? shortId(account.user_id)}`
    : null;
  let accountOutcome = '';
  if (account) {
    if (account.released_at) {
      accountOutcome = `${handle} hesabı askıya alınmıştı; ${formatDateTime(account.released_at)} tarihinde${
        account.released_by_username ? ` @${account.released_by_username}` : ''
      } tarafından açıldı.`;
    } else if (account.status === 'suspended') {
      accountOutcome = `${handle} hesabı ${formatDateTime(account.banned_at)} tarihinde bu cihaz grubu nedeniyle askıya alındı; hâlâ askıda.`;
    } else {
      accountOutcome = `${handle} hesabı şu anda askıda değil (durum: ${account.status ?? '—'}).`;
    }
  }
  return (
    <div className="ban-reason-box">
      <div className="ban-reason-title">
        <Icon name="info" size={15} /> Neden banlandı?
      </div>
      <p>
        Aynı <strong>cihaz kodu</strong> üzerinden <strong>{row.account_count} farklı hesap</strong>{' '}
        açılmış. Bir cihazda 3 veya daha fazla hesap otomatik ban eşiğidir; yönetim, resmî ve kurucu
        hesaplar korunur. Bu grupta <strong>{suspended}</strong> hesap askıda, <strong>{released}</strong>{' '}
        hesabın otomatik ban kaydı açılmış.
      </p>
      {accountOutcome && (
        <ul className="ban-outcome">
          <li>
            <strong>İncelenen hesap:</strong> {accountOutcome}
          </li>
        </ul>
      )}
      <div className="ban-reason-extra">
        <span className="muted small">Cihaz kodu</span>
        <CopyText value={row.device_hash} label="Cihaz kodu" />
      </div>
      <div className="muted small">Kural metni: {row.reason}</div>
    </div>
  );
}

/* -------------------------------------------------------------------- panel */

export function DeviceAutoBansPanel({ highlightedCaseId }: { highlightedCaseId?: string | null }) {
  const { hasPermission } = useAuth();
  const canSeeEmail = hasPermission('users.email.view');
  const canManage = hasPermission('users.manage');
  const canSeeFinance = hasPermission('finance.view');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [openAccount, setOpenAccount] = useState<{
    caseId: string;
    accountId: string;
  } | null>(null);
  const [detailMap, setDetailMap] = useState<Record<string, DeviceBanDetail>>({});
  const [detailBusy, setDetailBusy] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<{ key: string; message: string } | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<{
    account: DeviceBanAccount;
    caseInfo: DeviceBanCase;
  } | null>(null);
  const [sendTarget, setSendTarget] = useState<{
    account: DeviceBanAccount;
    caseInfo: DeviceBanCase;
  } | null>(null);
  const [sendDraft, setSendDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<DeviceBanResponse>(
    () =>
      rpc('admin_list_device_auto_bans', {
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
        .getElementById(`auto-ban-case-${highlightedCaseId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(timeout);
  }, [highlightedCaseId, data]);

  function resetFilters() {
    setSearch('');
    setStatusFilter('');
    setOffset(0);
  }

  function loadDetail(caseId: string, accountId: string, force = false) {
    const key = detailKey(caseId, accountId);
    if (!force && detailMap[key]) return;
    setDetailBusy(key);
    setDetailError(null);
    fetchDeviceBanDetail(caseId, accountId)
      .then((detail) => {
        setDetailMap((prev) => ({ ...prev, [key]: detail }));
      })
      .catch((caught) => {
        setDetailError({ key, message: friendlyError(caught) });
      })
      .finally(() => {
        setDetailBusy((cur) => (cur === key ? null : cur));
      });
  }

  function invalidateCase(caseId: string) {
    setDetailMap((prev) => {
      const next: Record<string, DeviceBanDetail> = {};
      let changed = false;
      for (const [key, value] of Object.entries(prev)) {
        if (key.startsWith(`${caseId}:`)) changed = true;
        else next[key] = value;
      }
      return changed ? next : prev;
    });
  }

  function toggleInspect(caseInfo: DeviceBanCase, accountId: string) {
    setNotice(null);
    setDetailError(null);
    if (openAccount && openAccount.caseId === caseInfo.id && openAccount.accountId === accountId) {
      setOpenAccount(null);
      return;
    }
    setOpenAccount({ caseId: caseInfo.id, accountId });
    loadDetail(caseInfo.id, accountId);
  }

  function openSendReason(account: DeviceBanAccount, caseInfo: DeviceBanCase) {
    setActionError(null);
    setNotice(null);
    setSendDraft(buildBanReasonDraft({ source: 'device' }));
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
      }>('admin_release_device_auto_ban', {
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
      invalidateCase(target.caseInfo.id);
      if (openAccount && openAccount.caseId === target.caseInfo.id) {
        loadDetail(openAccount.caseId, openAccount.accountId, true);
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
    const key = detailKey(sendTarget.caseInfo.id, sendTarget.account.id);
    if (detailMap[key]) {
      loadDetail(sendTarget.caseInfo.id, sendTarget.account.id, true);
    }
  }

  return (
    <div className="stack">
      <InfoBanner title="Otomatik ban nedir?">
        Aynı cihazda 3 farklı hesap algılandığında yönetim ve resmi hesaplar hariç hesaplar otomatik
        olarak askıya alınır ve yöneticilere bildirim gönderilir.
        <br />
        Bir hesabın satırındaki <strong>İncele</strong> ile neden banlandığı; profil, cüzdan,
        hareketler, cihazlar ve gönderilen bildirimler aynı dosyada açılır. Gerekçeyi{' '}
        <strong>Neden gönder</strong> ile kullanıcıya iletebilir, <strong>Banı aç</strong> ile
        kullanıma açabilirsin; her işlem denetim kaydına yazılır.
      </InfoBanner>

      <div className="stats-grid">
        <Stat
          label="Aktif vaka"
          value={data ? formatNumber(data.active_cases) : '—'}
          hint="İnceleme bekleyen cihaz grubu"
          tone="danger"
        />
        <Stat
          label="Askıdaki hesap"
          value={data ? formatNumber(data.active_accounts) : '—'}
          hint="Otomatik ban nedeniyle askıda"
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
              placeholder="Hesap adı, ad soyad, e-posta, kullanıcı ID veya cihaz kodu ara…"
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
            aria-label="Otomatik ban durumu"
          >
            <option value="">Tümü</option>
            <option value="active">Aktif otomatik banlar</option>
            <option value="released">Açılanlar</option>
          </select>
          <button className="btn tiny subtle" onClick={resetFilters}>
            Temizle
          </button>
          <button className="btn tiny subtle" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={14} /> Yenile
          </button>
          <span className="muted small">
            {data ? `${formatNumber(data.total)} vaka` : ''}
          </span>
        </div>

        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading label="Otomatik ban kayıtları yükleniyor…" />}
        {data && rows.length === 0 && (
          <Empty
            title="Otomatik ban kaydı yok"
            hint={
              debouncedSearch.trim() || statusFilter
                ? 'Arama veya filtreyle eşleşen otomatik ban vakası yok.'
                : 'Aynı cihazda 3 hesap algılandığında otomatik ban burada listelenir ve bildirim gönderilir.'
            }
          />
        )}
      </Card>

      {data && rows.length > 0 && (
        <div className="stack">
          {rows.map((row) => {
            const highlighted = highlightedCaseId === row.id;
            const isOpen = openAccount?.caseId === row.id;
            const openAccountId = isOpen && openAccount ? openAccount.accountId : null;
            const key = openAccountId ? detailKey(row.id, openAccountId) : null;
            const detail = key ? detailMap[key] : undefined;
            const busyHere = Boolean(key) && detailBusy === key && !detail;
            const errorHere =
              key && detailError?.key === key && !detail ? detailError.message : null;
            const openInfo = row.accounts.find((account) => account.id === openAccountId) ?? null;
            return (
              <div
                key={row.id}
                id={`auto-ban-case-${row.id}`}
                style={{ scrollMarginTop: 80 }}
              >
                <Card
                  className={`ban-case ${highlighted ? 'highlighted' : ''}`.trim()}
                  title={
                    <span className="row gap wrap" style={{ alignItems: 'center' }}>
                      <span>Cihaz Grubu · {caseLabel(row)}</span>
                      <Badge tone={row.status === 'active' ? 'red' : 'green'}>
                        {row.status === 'active' ? 'Aktif Otomatik Ban' : 'Açıldı'}
                      </Badge>
                      <Badge tone="amber">{row.accounts.length} hesap</Badge>
                      {highlighted && <Badge tone="blue">Bildirimdeki vaka</Badge>}
                    </span>
                  }
                  subtitle={
                    <>
                      Otomatik ban: {formatDateTime(row.created_at)} ({relativeTime(row.created_at)})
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
                          account.role && account.role !== 'user' ? (
                            <Badge tone="violet">{roleLabel(account.role)}</Badge>
                          ) : undefined
                        }
                        canSeeEmail={canSeeEmail}
                        canManage={canManage}
                        canManageFinance={canSeeFinance}
                        inspecting={openAccountId === account.id}
                        onInspect={() => toggleInspect(row, account.id)}
                        onSendReason={() => openSendReason(account, row)}
                        onRelease={() => {
                          setActionError(null);
                          setNotice(null);
                          setReleaseTarget({ account, caseInfo: row });
                        }}
                      />
                    ))}
                  </div>

                  {isOpen && openAccountId && (
                    <div className="ban-file">
                      <div className="ban-file-head">
                        <div className="ban-file-title">
                          <Icon name="policy" size={16} />
                          <strong>Dosya: Neden banlandı?</strong>
                          <span className="ban-file-meta">
                            Cihaz grubu {caseLabel(row)} · {formatDateTime(row.created_at)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn tiny subtle"
                          onClick={() => setOpenAccount(null)}
                        >
                          <Icon name="close" size={13} /> Kapat
                        </button>
                      </div>

                      <DeviceReasonBox row={row} account={openInfo} />

                      {busyHere && <Loading label="Vaka dosyası yükleniyor…" />}
                      {errorHere && (
                        <ErrorBox
                          error={new Error(errorHere)}
                          onRetry={() => loadDetail(row.id, openAccountId, true)}
                        />
                      )}

                      {detail && (
                        <div className="ban-sub-block">
                          <div className="ban-sub-title">
                            <Icon name="person" size={15} />
                            İncelenen hesap · @
                            {detail.account.username ?? shortId(detail.account.user_id)}
                          </div>
                          {detail.dossier ? (
                            <DossierView dossier={detail.dossier} />
                          ) : (
                            <Note tone="warning">
                              Kullanıcının dosyası bulunamadı (hesap silinmiş olabilir).
                            </Note>
                          )}
                        </div>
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
              hesabı için karar veriyorsun. Cihaz grubu: {caseLabel(releaseTarget.caseInfo)} ·{' '}
              {releaseTarget.caseInfo.accounts.length} hesap.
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
        reasonPlaceholder="Örn. Aynı kişiye ait test hesapları, sorun yok."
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
        source="device"
        accountId={sendTarget?.account.id ?? ''}
        username={sendTarget?.account.username ?? null}
        draft={sendDraft}
        onClose={() => setSendTarget(null)}
        onSent={handleReasonSent}
      />
    </div>
  );
}
