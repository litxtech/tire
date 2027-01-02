import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  Pager,
  PageHeader,
  ReasonModal,
  Stat,
  Tabs,
} from '../components/ui';
import {
  dismissRiskCase,
  loadProblemAccounts,
  loadRiskCases,
  reviewProblemAccount,
  type ProblemAccountRow,
  type RiskCaseRow,
} from '../lib/command';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatDateTime, formatNumber, relativeTime } from '../lib/format';

/**
 * Sorunlu hesaplar.
 *
 * Kayıt çiftliği taraması hesapları ve kümeleri işaretler; burada yönetici tek
 * dokunuşla "izlemeye al" ya da "sorun değil" der. Erişim engeli bilinçli olarak
 * bu sayfada değil, kişi dosyasındadır (`users.manage` + gerekçe). Böylece liste
 * temizlenirken yanlışlıkla kimse banlanmaz.
 */

const ACCOUNT_TABS = [
  { id: 'open', label: 'Bekleyen' },
  { id: 'reviewing', label: 'İnceleniyor' },
  { id: 'all', label: 'Tümü' },
] as const;

const LIMIT = 40;

function scoreTone(score: number | null): 'red' | 'amber' | 'gray' {
  if ((score ?? 0) >= 70) return 'red';
  if ((score ?? 0) >= 40) return 'amber';
  return 'gray';
}

function ScoreRing({ score }: { score: number | null }) {
  const value = Math.max(0, Math.min(100, score ?? 0));
  const tone = scoreTone(score);
  return (
    <span className={`risk-ring ${tone}`} title={`Kayıt riski ${value}`}>
      <b>{value}</b>
    </span>
  );
}

function ReasonList({ reasons }: { reasons: string[] | null }) {
  const items = (reasons ?? []).filter(Boolean).slice(0, 5);
  if (!items.length) return null;
  return (
    <span className="risk-reasons">
      {items.map((reason) => (
        <span className="risk-reason" key={reason}>
          {reason}
        </span>
      ))}
    </span>
  );
}

function AccountRow({
  row,
  onDone,
}: {
  row: ProblemAccountRow;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState<'watch' | 'clear' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = row.display_name?.trim() || row.username?.trim() || 'Adsız hesap';

  async function act(action: 'watch' | 'clear') {
    setBusy(action);
    setError(null);
    try {
      await reviewProblemAccount(row.user_id, action, 'Yönetici web panelden inceledi');
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'İşlem yapılamadı.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="risk-row">
      {row.avatar_url ? (
        <img className="avatar" src={row.avatar_url} alt="" loading="lazy" />
      ) : (
        <span className="avatar placeholder">{name.slice(0, 1).toUpperCase()}</span>
      )}
      <div className="risk-main">
        <div className="risk-line">
          <Link className="risk-name" to={`/users/${row.user_id}`}>
            {name}
          </Link>
          {row.username ? <span className="muted">@{row.username}</span> : null}
          <Badge tone={scoreTone(row.score)}>risk {row.score ?? 0}</Badge>
          {row.account_status_label ? <Badge tone="blue">{row.account_status_label}</Badge> : null}
          {row.is_official ? <Badge tone="green">Resmi hesabımız</Badge> : null}
          {row.is_admin ? <Badge tone="amber">Yönetici hesabımız</Badge> : null}
        </div>
        <div className="risk-sub">
          <ReasonList reasons={row.reasons_tr ?? row.reasons} />
          <span className="muted">
            {row.registered_at ? `${relativeTime(row.registered_at)} kayıtlı` : 'kayıt tarihi bilinmiyor'}
          </span>
          {row.country_name ? <span className="muted">{row.country_name}</span> : null}
          {row.email_domain ? <span className="muted">{row.email_domain}</span> : null}
          {row.device_model ? <span className="muted">{row.device_model}</span> : null}
        </div>
        {(row.cases ?? []).length > 0 ? (
          <div className="risk-cases">
            {row.cases.slice(0, 3).map((entry) => (
              <span className="risk-case" key={entry.case_id}>
                {entry.title ?? 'İlişkili küme'}
                {entry.advice ? <em> — {entry.advice}</em> : null}
              </span>
            ))}
          </div>
        ) : null}
        {error ? <p className="risk-error">{error}</p> : null}
      </div>
      <div className="risk-actions">
        <Link className="btn small" to={`/users/${row.user_id}`}>
          <Icon name="eye" size={15} />
          Dosya
        </Link>
        {row.stable_hash ? (
          <Link className="btn small ghost" to={`/device-accounts?user=${row.user_id}`}>
            <Icon name="device" size={15} />
            Cihazdaki hesaplar
            {row.device_account_count ? ` (${formatNumber(row.device_account_count)})` : ''}
          </Link>
        ) : null}
        <button
          type="button"
          className="btn small"
          disabled={busy !== null}
          onClick={() => act('watch')}
        >
          {busy === 'watch' ? '…' : 'İzlemeye al'}
        </button>
        <button
          type="button"
          className="btn small ghost"
          disabled={busy !== null}
          onClick={() => act('clear')}
        >
          {busy === 'clear' ? '…' : 'Sorun değil'}
        </button>
      </div>
    </div>
  );
}

function CaseCard({ row, onDone }: { row: RiskCaseRow; onDone: () => void }) {
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function close(reason: string) {
    setBusy(true);
    setError(null);
    try {
      await dismissRiskCase(row.id, reason);
      setClosing(false);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Küme kapatılamadı.');
    } finally {
      setBusy(false);
    }
  }

  const members = row.accounts ?? [];

  return (
    <div className="risk-case-card">
      <div className="risk-case-head">
        <div>
          <strong>{row.title ?? 'Kayıt riski kümesi'}</strong>
          <p className="muted">{row.advice ?? 'Yönetici incelemesi bekliyor.'}</p>
        </div>
        <div className="risk-case-nums">
          <Badge tone={scoreTone(row.score)}>risk {row.score ?? 0}</Badge>
          <span className="muted">
            {formatNumber(row.account_count)} hesap · {formatNumber(row.flagged_count)} işaretli
          </span>
          {row.created_at ? <span className="muted">{formatDateTime(row.created_at)}</span> : null}
        </div>
      </div>
      <div className="risk-sub">
        <ReasonList reasons={row.reasons_tr ?? row.reasons} />
        {(row.email_domains ?? []).slice(0, 4).map((domain) => (
          <span className="risk-reason" key={domain}>
            {domain}
          </span>
        ))}
        {row.country_name ? <span className="muted">{row.country_name}</span> : null}
        {row.city ? <span className="muted">{row.city}</span> : null}
        {row.device_model ? <span className="muted">{row.device_model}</span> : null}
      </div>
      {members.length > 0 ? (
        <div className="risk-avatars">
          {members.slice(0, 12).map((account) => (
            <Link
              key={account.user_id}
              to={`/users/${account.user_id}`}
              title={account.display_name ?? account.username ?? 'Hesap'}
            >
              {account.avatar_url ? (
                <img className="avatar small" src={account.avatar_url} alt="" loading="lazy" />
              ) : (
                <span className="avatar small placeholder">
                  {(account.display_name ?? account.username ?? '?').slice(0, 1).toUpperCase()}
                </span>
              )}
            </Link>
          ))}
          {members.length > 12 ? <span className="muted">+{members.length - 12}</span> : null}
        </div>
      ) : null}
      {error ? <p className="risk-error">{error}</p> : null}
      <div className="risk-actions">
        <Link className="btn small" to={`/device-accounts?case=${row.id}`}>
          <Icon name="device" size={15} />
          Cihaz tarafı
        </Link>
        {row.country ? (
          <Link className="btn small ghost" to={`/users?country=${encodeURIComponent(row.country)}`}>
            Ülke kullanıcıları
          </Link>
        ) : null}
        <button type="button" className="btn small ghost" onClick={() => setClosing(true)}>
          Kümeyi kapat
        </button>
      </div>
      <ReasonModal
        open={closing}
        title="Kümeyi kapat"
        description="Küme kapatılınca altındaki hesap işaretleri artık bekleyen listede görünmez. Erişim engeli getirilmez."
        confirmLabel="Kapat"
        busy={busy}
        error={error}
        onCancel={() => setClosing(false)}
        onConfirm={close}
      />
    </div>
  );
}

export function ProblemAccounts() {
  const [view, setView] = useState<'accounts' | 'cases'>('accounts');
  const [scope, setScope] = useState<'open' | 'reviewing' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search.trim());

  const accounts = useAsync(
    () =>
      loadProblemAccounts({
        scope,
        search: debounced,
        minScore,
        limit: LIMIT,
        offset,
      }),
    [scope, debounced, minScore, offset]
  );

  const cases = useAsync(
    () => (view === 'cases' ? loadRiskCases({ status: 'open', limit: 20 }) : Promise.resolve(null)),
    [view]
  );

  const refresh = () => {
    if (view === 'accounts') accounts.reload();
    else cases.reload();
  };

  const rows = useMemo(() => accounts.data?.rows ?? [], [accounts.data]);
  const summary = accounts.data?.summary;

  return (
    <div className="problem-page">
      <PageHeader
        title="Sorunlu hesaplar"
        subtitle="Aynı cihazdan açılan, geçici e-posta kullanan veya toplu kayıt izi bırakan hesaplar. Karar yöneticide: izlemeye al ya da sorun değil işaretle; erişim engeli kişi dosyasından ve gerekçeyle getirilir."
        actions={
          <div className="command-actions">
            <Tabs
              tabs={[
                { id: 'accounts', label: 'Hesaplar' },
                { id: 'cases', label: 'Kümeler' },
              ]}
              active={view}
              onChange={setView}
            />
            <button type="button" className="btn" onClick={() => (view === 'accounts' ? accounts.reload() : cases.reload())}>
              <Icon name="refresh" size={16} />
              Yenile
            </button>
          </div>
        }
      />

      <InfoBanner title="Nasıl okumalı?">
        Risk puanı tek başına ceza sebebi değildir; kayıt anındaki cihaz, e-posta alan adı, konum ve
        hız izlerini toplar. Şüpheli gördüğünüzde dosyayı açıp konuşma ve harcama geçmişine bakın, sonra
        listeyi temizleyin.
      </InfoBanner>

      {view === 'accounts' ? (
        <>
          {summary ? (
            <div className="command-stats">
              <Stat compact tone="danger" label="Açık vaka" value={formatNumber(summary.open_cases)} />
              <Stat compact tone="warning" label="İşaretli hesap" value={formatNumber(summary.flagged_accounts)} />
              <Stat compact label="Yüksek risk" value={formatNumber(summary.high_risk)} hint="80+ puan" />
            </div>
          ) : null}

          <Card
            title="Bekleyen hesaplar"
            subtitle="En yüksek riskten başlayarak; filtreler karakter karakter çalışır."
            padded={false}
          >
            <div className="problem-filters">
              <Tabs
                tabs={ACCOUNT_TABS.map((tab) => ({ id: tab.id, label: tab.label }))}
                active={scope}
                onChange={(next) => {
                  setScope(next);
                  setOffset(0);
                }}
              />
              <label className="field inline">
                <Icon name="search" size={15} />
                <input
                  value={search}
                  placeholder="Ad, kullanıcı adı, e-posta, şehir veya cihaz"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setOffset(0);
                  }}
                />
              </label>
              <label className="field inline">
                <span className="muted">min risk</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={10}
                  value={minScore}
                  onChange={(event) => {
                    setMinScore(Math.max(0, Math.min(100, Number(event.target.value) || 0)));
                    setOffset(0);
                  }}
                />
              </label>
            </div>

            {accounts.error ? (
              <div className="card-body">
                <ErrorBox error={accounts.error} onRetry={() => accounts.reload()} />
              </div>
            ) : accounts.loading && rows.length === 0 ? (
              <div className="card-body">
                <Loading label="Riskli hesaplar geliyor…" />
              </div>
            ) : rows.length === 0 ? (
              <div className="card-body">
                <Empty
                  title="Bu filtrede hesap yok"
                  hint="Kayıt taraması yeni işaret bıraktığında burada belirir."
                />
              </div>
            ) : (
              <div className="risk-list">
                {rows.map((row) => (
                  <AccountRow key={row.user_id} row={row} onDone={refresh} />
                ))}
              </div>
            )}

            <div className="card-body">
              <Pager
                total={accounts.data?.total ?? 0}
                limit={LIMIT}
                offset={offset}
                onChange={setOffset}
              />
            </div>
          </Card>
        </>
      ) : (
        <Card
          title="Kayıt kümeleri"
          subtitle="Aynı cihaz, alan adı veya konumdan toplu kayıt üreten gruplar."
          padded={false}
        >
          {cases.error ? (
            <div className="card-body">
              <ErrorBox error={cases.error} onRetry={() => cases.reload()} />
            </div>
          ) : cases.loading ? (
            <div className="card-body">
              <Loading label="Kümeler geliyor…" />
            </div>
          ) : (cases.data?.rows.length ?? 0) === 0 ? (
            <div className="card-body">
              <Empty title="Açık küme yok" hint="Tarama yeni grup bulduğunda burada listelenir." />
            </div>
          ) : (
            <div className="risk-case-grid">
              {(cases.data?.rows ?? []).map((row) => (
                <CaseCard key={row.id} row={row} onDone={refresh} />
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
