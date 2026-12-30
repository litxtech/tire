import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { RailStrip } from '../components/Rail';
import { ActiveCallsStrip, RecentPurchasesStrip } from '../components/CommandStrips';
import { Badge, ErrorBox, Loading, PageHeader, Segmented, Stat } from '../components/ui';
import {
  loadCommandRails,
  railListTarget,
  suggestUsers,
  type CommandSummary,
  type SuggestRow,
} from '../lib/command';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatCoins, formatNumber, relativeTime, shortId } from '../lib/format';

/**
 * Komuta Merkezi.
 *
 * Yönetici panele girdiğinde sekmeleri dolaşmak yerine işi buradan bitirir:
 * üstte canlı sayılar, altında yana kaydırmalı avatar rayları. Her kart sunucuda
 * Türkçe etiketle gelir; ham kod, slug veya hash gösterilmez. Rayların sırası ve
 * içeriği tamamen sunucudur (`admin_command_rails`).
 */

const WINDOWS = [
  { id: '15', label: '15 dk' },
  { id: '30', label: '30 dk' },
  { id: '60', label: '60 dk' },
];

function SummaryStats({
  summary,
  usdPerCoin,
  activeMinutes,
}: {
  summary: CommandSummary | null;
  usdPerCoin: number | null;
  activeMinutes: number;
}) {
  if (!summary) return null;
  const money = (coins: number | null) =>
    usdPerCoin && coins ? `≈ ${formatNumber(Math.round(coins * usdPerCoin * 100) / 100)} $` : null;
  return (
    <div className="command-stats">
      <Stat
        compact
        tone="accent"
        label="Şu an aktif"
        value={formatNumber(summary.active_now)}
        hint={`Son ${activeMinutes} dakika`}
      />
      <Stat compact label="Bugün kayıt" value={formatNumber(summary.signups_today)} />
      <Stat compact label="Toplam hesap" value={formatNumber(summary.total_users)} />
      <Stat
        compact
        tone="warning"
        label="Sorunlu hesap"
        value={formatNumber(summary.problem_accounts)}
        hint="Kayıt riski işaretli"
      />
      <Stat compact tone="danger" label="Açık vaka" value={formatNumber(summary.open_cases)} />
      <Stat compact tone="danger" label="Bekleyen destek" value={formatNumber(summary.open_tickets)} />
      <Stat compact tone="warning" label="Bekleyen şikâyet" value={formatNumber(summary.open_reports)} />
      <Stat
        compact
        label="Bugün harcanan"
        value={formatCoins(summary.spend_today_coins)}
        hint={money(summary.spend_today_coins)}
      />
      <Stat
        compact
        label="Bugün kazandıran"
        value={formatCoins(summary.earn_today_coins)}
        hint={money(summary.earn_today_coins)}
      />
      <Stat compact label="Silinen hesap" value={formatNumber(summary.deleted_total)} />
    </div>
  );
}

/** Tam kullanıcı ID'si (UUID): arama sonucu beklemeden doğrudan kişi dosyasını açabilir. */
const USER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Karakter başına çalışan kullanıcı önerisi. Yazmaya başladığın an avatarlı liste
 * daralır; tıklama veya Enter kişi dosyasını açar.
 */
function QuickFind() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const trimmed = query.trim();
  const directId = USER_ID_PATTERN.test(trimmed) ? trimmed.toLowerCase() : null;
  const debounced = useDebouncedValue(trimmed);

  const found = useAsync<{ rows: SuggestRow[]; total: number }>(
    () =>
      debounced.length >= 1
        ? suggestUsers(debounced, 8)
        : Promise.resolve({ rows: [], total: 0 }),
    [debounced]
  );

  const rows = found.data?.rows ?? [];
  const directMissing =
    directId !== null && !rows.some((row) => row.user_id.toLowerCase() === directId);

  useEffect(() => setCursor(0), [debounced]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  function go(userId: string) {
    setOpen(false);
    setQuery('');
    navigate(`/users/${userId}`);
  }

  if (!hasPermission('users.view')) return null;

  return (
    <div className="quick-find" ref={boxRef}>
      <span className="quick-find-icon">
        <Icon name="search" size={17} />
      </span>
      <input
        value={query}
        placeholder="Kullanıcı ara: ad, kullanıcı adı, e-posta veya id"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setCursor((c) => Math.min(c + 1, Math.max(rows.length - 1, 0)));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setCursor((c) => Math.max(c - 1, 0));
          } else if (event.key === 'Enter') {
            const row = rows[cursor];
            if (row) go(row.user_id);
            else if (directId) go(directId);
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {query.trim() ? (
        <span className="quick-find-hint">{found.loading ? '…' : `${rows.length} öneri`}</span>
      ) : null}
      {open && query.trim() ? (
        <div className="quick-find-pop">
          {found.error ? (
            <p className="quick-find-note">Arama şu anda çalışmıyor.</p>
          ) : (
            <>
              {directMissing && directId ? (
                <button type="button" className="quick-find-row" onClick={() => go(directId)}>
                  <span className="avatar small placeholder">#</span>
                  <span className="quick-find-name">
                    <strong>ID ile aç</strong>
                    <span className="muted">{directId}</span>
                  </span>
                </button>
              ) : null}
              {rows.length === 0 && !found.loading && !directMissing ? (
                <p className="quick-find-note">Eşleşen hesap yok.</p>
              ) : (
                rows.map((row, index) => (
                  <button
                    type="button"
                    key={row.user_id}
                    className={`quick-find-row ${index === cursor ? 'active' : ''}`}
                    onMouseEnter={() => setCursor(index)}
                    onClick={() => go(row.user_id)}
                  >
                    {row.avatar ? (
                      <img className="avatar small" src={row.avatar} alt="" loading="lazy" />
                    ) : (
                      <span className="avatar small placeholder">
                        {(row.name ?? row.username ?? '?').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="quick-find-name">
                      <strong>{row.name ?? row.username ?? 'Adsız hesap'}</strong>
                      {row.username ? <span className="muted">@{row.username}</span> : null}
                    </span>
                    <span className="quick-find-meta">
                      {row.status_label ? (
                        <Badge tone={row.deleted ? 'red' : row.risk && row.risk >= 60 ? 'amber' : 'gray'}>
                          {row.status_label}
                        </Badge>
                      ) : null}
                      {row.country ? <span className="muted">{row.country}</span> : null}
                      {row.registered_at ? (
                        <span className="muted">{relativeTime(row.registered_at)} kayıtlı</span>
                      ) : null}
                      <span className="muted">{shortId(row.user_id)}</span>
                    </span>
                  </button>
                ))
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function CommandCenter() {
  const { hasPermission } = useAuth();
  const [minutes, setMinutes] = useState('30');
  const rails = useAsync(() => loadCommandRails(Number(minutes)), [minutes]);
  const ordered = useMemo(() => rails.data?.rails ?? [], [rails.data]);

  return (
    <div className="command-page">
      <PageHeader
        title="Komuta Merkezi"
        subtitle="Tek ekranda kararı ver: avatara dokunun, sebebi ve içeriğini görün, gereksiz sekmeye girmeden işlemi bitirin."
        actions={
          <div className="command-actions">
            <Segmented
              ariaLabel="Anlık aktif penceresi"
              options={WINDOWS}
              value={minutes}
              onChange={setMinutes}
            />
            <button type="button" className="btn" onClick={() => rails.reload()}>
              <Icon name="refresh" size={16} />
              Yenile
            </button>
          </div>
        }
      />

      <ActiveCallsStrip />
      <RecentPurchasesStrip />

      <QuickFind />

      {rails.error ? (
        <ErrorBox error={rails.error} onRetry={() => rails.reload()} />
      ) : rails.loading && ordered.length === 0 ? (
        <Loading label="Raylar hazırlanıyor…" />
      ) : (
        <>
          <SummaryStats
            summary={rails.data?.summary ?? null}
            usdPerCoin={rails.data?.usd_per_coin ?? null}
            activeMinutes={rails.data?.active_minutes ?? Number(minutes)}
          />
          {ordered.map((rail) => (
            <RailStrip
              key={rail.key}
              rail={rail}
              loading={rails.loading}
              seeAllTo={railListTarget(rail.key, hasPermission)}
            />
          ))}
          {rails.data?.generated_at ? (
            <p className="command-stamp">
              Veriler {relativeTime(rails.data.generated_at)} üretildi ·{' '}
              <Link to="/problem-accounts">Sorunlu hesaplar</Link>
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
