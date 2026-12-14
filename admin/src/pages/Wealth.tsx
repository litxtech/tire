import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  ReasonModal,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatMoneyMinor, formatNumber } from '../lib/format';

interface WealthEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  coins: number;
  level_code: string | null;
  level_name: Record<string, string> | null;
}

interface WealthBoard {
  week_start: string;
  week_end: string;
  is_current: boolean;
  is_finalized: boolean;
  participant_count: number;
  total_coins: number;
  entries: WealthEntry[];
  settings_enabled: boolean;
}

interface WeekRow {
  week_start: string;
  participant_count: number;
  total_coins: number;
  finalized: boolean;
  is_current: boolean;
}

interface SuspiciousRow {
  id: string;
  user_id: string;
  username: string | null;
  provider: string;
  status: string;
  amount_minor: number;
  currency: string;
  total_coins: number | null;
  paid_at: string | null;
  refunded_at: string | null;
  flag: string;
}

interface Overview {
  settings: {
    enabled: boolean;
    last_run_at: string | null;
    last_sync_at: string | null;
    updated_at: string | null;
  };
  current: WealthBoard;
  weeks: { current_week: string; weeks: WeekRow[] };
  queue: { counts: Record<string, number>; oldest_due_at: string | null };
  suspicious: SuspiciousRow[];
}

const FLAG_LABELS: Record<string, string> = {
  refund: 'İade',
  failed: 'Başarısız',
  cancelled: 'İptal',
  large: 'Yüksek tutar',
  review: 'İncele',
};

function levelLabel(entry: WealthEntry): string {
  return entry.level_name?.tr ?? entry.level_name?.en ?? entry.level_code ?? '—';
}

function weekLabel(value: string): string {
  const start = new Date(`${value}T12:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function Wealth() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('wealth.manage');

  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [toggleOpen, setToggleOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const overview = useAsync<Overview>(() => rpc('admin_wealth_overview'), []);
  const board = useAsync<WealthBoard>(
    () => rpc('get_wealth_leaderboard', { p_week: selectedWeek }),
    [selectedWeek],
  );

  const current = board.data ?? overview.data?.current ?? null;
  const settings = overview.data?.settings;
  const counts = overview.data?.queue.counts ?? {};
  const weeks = overview.data?.weeks.weeks ?? [];
  const queueTotal = Object.values(counts).reduce((sum, value) => sum + Number(value), 0);

  async function toggleEnabled(reason: string) {
    if (!settings) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_set_wealth_enabled', {
        p_enabled: !settings.enabled,
        p_reason: reason,
      });
      setToggleOpen(false);
      setNotice(
        settings.enabled
          ? 'Haftalık sıralama kapatıldı. Mevcut veriler korunur.'
          : 'Haftalık sıralama açıldı.',
      );
      overview.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function runJobs(reason: string) {
    setBusy(true);
    setActionError(null);
    try {
      const result = (await rpc('admin_run_wealth_jobs', { p_reason: reason })) as {
        archived?: number;
        sync?: { entered?: number; left?: number; queued?: number };
      };
      setRunOpen(false);
      setNotice(
        `İşler çalıştırıldı. Arşivlenen hafta: ${result.archived ?? 0}, yeni giriş: ${
          result.sync?.entered ?? 0
        }, kuyruğa eklenen bildirim: ${result.sync?.queued ?? 0}.`,
      );
      overview.reload();
      board.reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Haftalık Zenginler"
        subtitle="Gerçek para ile satın alınan coinlerden oluşan haftalık sıralama, arşiv ve ilk 10 bildirimleri."
        actions={
          canManage ? (
            <div className="row gap">
              <button className="btn" onClick={() => setRunOpen(true)}>
                Hesaplamayı çalıştır
              </button>
              <button
                className={`btn ${settings?.enabled ? 'danger' : 'primary'}`}
                onClick={() => {
                  setActionError(null);
                  setToggleOpen(true);
                }}
              >
                {settings?.enabled ? 'Sıralamayı kapat' : 'Sıralamayı aç'}
              </button>
            </div>
          ) : undefined
        }
      />

      {notice && <div className="alert success">{notice}</div>}
      {overview.error && <ErrorBox error={overview.error} onRetry={overview.reload} />}
      {overview.loading && !overview.data && <Loading />}

      <InfoBanner title="Kaynak: finansal ledger" tone="info">
        Haftalık toplam yalnızca <code>coin_ledger</code> üzerindeki gerçek satın alma ve iade
        kayıtlarından hesaplanır. Bonus, görev ödülü ve promosyon coinler sayılmaz. Hafta sınırı
        Europe/Istanbul, Pazartesi 00:00'dır; eşitlikte önce satın alan üstte yer alır.
      </InfoBanner>

      {overview.data && (
        <div className="stats-grid">
          <Stat
            label="Sıralama durumu"
            value={settings?.enabled ? 'Açık' : 'Kapalı'}
            tone={settings?.enabled ? 'positive' : 'danger'}
            hint={`Son iş: ${formatDateTime(settings?.last_run_at)}`}
          />
          <Stat
            label="Bu hafta"
            value={`${formatNumber(overview.data.current.participant_count)} kişi`}
            hint={`${formatNumber(overview.data.current.total_coins)} coin`}
          />
          <Stat
            label="Bildirim kuyruğu"
            value={`${formatNumber(queueTotal)} kayıt`}
            tone={Number(counts.failed ?? 0) > 0 ? 'warning' : 'default'}
            hint={`Bekleyen: ${formatNumber(counts.queued ?? 0)} · Gönderilen: ${formatNumber(
              counts.sent ?? 0,
            )} · Hatalı: ${formatNumber(counts.failed ?? 0)}`}
          />
          <Stat
            label="Son senkron"
            value={formatDateTime(settings?.last_sync_at)}
            hint="Satın alma/iade anında tetiklenir"
          />
        </div>
      )}

      {current && (
        <Card
          title="Haftalık ilk 10"
          subtitle={`${weekLabel(current.week_start)} · ${
            current.is_current ? 'canlı' : current.is_finalized ? 'arşiv' : 'canlı hesaplanıyor'
          }`}
          actions={
            <select
              value={selectedWeek ?? ''}
              onChange={(event) => setSelectedWeek(event.target.value || null)}
            >
              <option value="">Bu hafta</option>
              {weeks
                .filter((week) => !week.is_current)
                .map((week) => (
                  <option key={week.week_start} value={week.week_start}>
                    {weekLabel(week.week_start)}
                  </option>
                ))}
            </select>
          }
        >
          {current.entries.length === 0 ? (
            <Empty
              title="Bu hafta satın alma yok"
              hint="Gerçek para ile yapılan ilk coin satın alımında sıralama oluşur."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Kullanıcı</th>
                    <th>Seviye</th>
                    <th>Haftalık coin</th>
                  </tr>
                </thead>
                <tbody>
                  {current.entries.slice(0, 10).map((entry) => (
                    <tr key={entry.user_id}>
                      <td>
                        <strong>{entry.rank}</strong>
                      </td>
                      <td>
                        <div className="row gap">
                          {entry.avatar_url ? (
                            <img
                              src={entry.avatar_url}
                              alt=""
                              style={{ width: 26, height: 26, borderRadius: 13, objectFit: 'cover' }}
                            />
                          ) : (
                            <span
                              className="avatar"
                              style={{ width: 26, height: 26, fontSize: 11 }}
                            >
                              {entry.username.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span>@{entry.username}</span>
                        </div>
                      </td>
                      <td>{levelLabel(entry)}</td>
                      <td>
                        <strong>{formatNumber(entry.coins)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {board.error && <ErrorBox error={board.error} onRetry={board.reload} />}
        </Card>
      )}

      <Card title="Arşivlenen haftalar" subtitle="Hafta sonunda dondurulur; silinmez.">
        {weeks.filter((week) => !week.is_current).length === 0 ? (
          <Empty title="Arşiv yok" hint="İlk hafta tamamlandığında arşiv oluşur." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Hafta</th>
                  <th>Katılımcı</th>
                  <th>Toplam coin</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {weeks
                  .filter((week) => !week.is_current)
                  .map((week) => (
                    <tr key={week.week_start}>
                      <td>{weekLabel(week.week_start)}</td>
                      <td>{formatNumber(week.participant_count)}</td>
                      <td>{formatNumber(week.total_coins)}</td>
                      <td>
                        <button
                          className="btn tiny"
                          onClick={() => setSelectedWeek(week.week_start)}
                        >
                          Görüntüle
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Şüpheli ödeme ve iade kayıtları"
        subtitle="Son 30 gün: iadeler, başarısız/iptal ödemeler ve 100.000 coin üzeri satın alımlar."
      >
        {overview.data?.suspicious.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th>İşaret</th>
                  <th>Durum</th>
                  <th>Tutar</th>
                  <th>Coin</th>
                  <th>Ödeme</th>
                  <th>İade</th>
                </tr>
              </thead>
              <tbody>
                {overview.data.suspicious.map((row) => (
                  <tr key={row.id}>
                    <td>{row.username ? `@${row.username}` : row.user_id.slice(0, 8)}</td>
                    <td>
                      <Badge
                        tone={
                          row.flag === 'refund'
                            ? 'red'
                            : row.flag === 'large'
                              ? 'amber'
                              : row.flag === 'review'
                                ? 'blue'
                                : 'gray'
                        }
                      >
                        {FLAG_LABELS[row.flag] ?? row.flag}
                      </Badge>
                    </td>
                    <td>
                      <code>{row.status}</code>
                    </td>
                    <td>{formatMoneyMinor(row.amount_minor, row.currency)}</td>
                    <td>{formatNumber(row.total_coins)}</td>
                    <td>{formatDateTime(row.paid_at)}</td>
                    <td>{formatDateTime(row.refunded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Kayıt yok" hint="Son 30 günde işaretlenen ödeme bulunmuyor." />
        )}
      </Card>

      <ReasonModal
        open={toggleOpen}
        title={settings?.enabled ? 'Sıralamayı kapat' : 'Sıralamayı aç'}
        description="Kapatıldığında yeni bildirim gönderilmez; geçmiş veriler ve arşiv korunur."
        confirmLabel={settings?.enabled ? 'Kapat' : 'Aç'}
        danger={Boolean(settings?.enabled)}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleOpen(false)}
        onConfirm={toggleEnabled}
      />

      <ReasonModal
        open={runOpen}
        title="Haftalık hesaplamayı çalıştır"
        description="Geçmiş haftaları arşivler, bu haftanın ilk 10 üyeliğini ve bildirim kuyruğunu tazeler."
        confirmLabel="Çalıştır"
        busy={busy}
        error={actionError}
        onCancel={() => setRunOpen(false)}
        onConfirm={runJobs}
      />
    </>
  );
}
