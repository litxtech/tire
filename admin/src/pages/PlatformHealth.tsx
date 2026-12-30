// ---------------------------------------------------------------------------
// PLATFORM SAĞLIĞI / KOTA / SALDIRI RİSKİ
//
// Bu sayfa hiçbir şey Ölçmez: admin_platform_health() ile veritabanındaki
// hazır snapshot'ı (tek satır) okur. Ölçümü tire-media-api'nin 5 dakikalık
// cron'u yapar; "Şimdi Ölç" düğmesi aynı işi bir kez çalıştırır.
// Alarm mailleri mevcut user_email_outbox -> send-user-email zincirine yazılır.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  Stat,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatNumber, formatDateTime, relativeTime } from '../lib/format';
import { probePlatformHealth } from '../lib/ai';

type Severity = 'ok' | 'warn' | 'critical' | 'unknown' | 'service' | 'attack';

interface MetricRow {
  key: string;
  group: string;
  label_tr: string;
  label_en: string;
  unit: string;
  reset_tr: string | null;
  source: string;
  hint_tr: string | null;
  used: number | null;
  quota: number | null;
  remaining_pct: number | null;
  severity: Severity;
}

interface LimitRow {
  key: string;
  group: string;
  label_tr: string;
  unit: string;
  quota: number;
  reset_tr: string | null;
  source: string;
  hint_tr: string | null;
  enabled: boolean;
  manual_used?: number | null;
  manual_used_at?: string | null;
}

interface ServiceRow {
  key: string;
  label: string;
  status: string;
  latency_ms?: number | null;
  detail?: string | null;
}

interface AlertRow {
  id: number;
  metric_key: string;
  severity: Severity;
  remaining_pct: number | null;
  message: string;
  mail_status: string;
  acked_at: string | null;
  ack_note: string | null;
  created_at: string;
}

interface HistoryRow {
  taken_at: string;
  status: string;
  crit: number;
  warn: number;
}

interface PlanRow {
  item_key: string;
  group: string;
  plan_name: string;
  label_tr: string;
  included: number | null;
  unit: string;
  reset_tr: string | null;
  note_tr: string | null;
  metric_key: string | null;
}

interface Housekeeping {
  history_rows: number;
  alerts_rows: number;
  platform_mails_rows: number;
  history_oldest: string | null;
  alerts_oldest: string | null;
}

interface HealthConfig {
  enabled: boolean;
  warn_pct: number;
  critical_pct: number;
  mail_enabled: boolean;
  recipients: string[];
  cooldown_minutes: number;
  surge_min_1h: number;
  surge_factor: number;
}

interface HealthView {
  taken_at: string | null;
  age_seconds: number;
  status: string;
  crit_count: number;
  warn_count: number;
  sources: Record<string, unknown>;
  error: string | null;
  metrics: MetricRow[];
  services: ServiceRow[];
  raw: Record<string, any>;
  thresholds: Record<string, unknown>;
  config: HealthConfig;
  limits: LimitRow[];
  plans?: PlanRow[];
  housekeeping?: Housekeeping;
  alerts: AlertRow[];
  history: HistoryRow[];
}

const GROUP_LABELS: Record<string, string> = {
  supabase: 'Supabase',
  livekit: 'LiveKit (canlı yayın)',
  cloudflare: 'Cloudflare (Worker + R2)',
  app: 'Uygulama kuyrukları',
};

const SERVICE_TONES: Record<string, 'green' | 'amber' | 'red' | 'gray' | 'slate'> = {
  ok: 'green',
  limited: 'slate',
  degraded: 'amber',
  down: 'red',
  skipped: 'gray',
};

const STATUS_TONES: Record<string, 'green' | 'amber' | 'red' | 'gray'> = {
  ok: 'green',
  warn: 'amber',
  critical: 'red',
  paused: 'gray',
};

function pct(value: unknown): string {
  if (value === null || value === undefined) return '—';
  const n = Number(value);
  if (Number.isNaN(n)) return '—';
  return `%${n}`;
}

function num(value: unknown): string {
  if (value === null || value === undefined) return '—';
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return formatNumber(n);
}

function ageLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'henüz ölçüm yok';
  if (seconds < 60) return `${Math.round(seconds)} saniye önce`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} dakika önce`;
  return `${Math.round(seconds / 3600)} saat önce`;
}

/** Kalan yüzde çubuğu: kritik eşikte kırmızı, uyarıda amber, değilse yeşil. */
function Bar({ remaining, severity }: { remaining: number | null; severity: Severity }) {
  const width = remaining === null ? 100 : Math.max(0, Math.min(100, Number(remaining)));
  const tone =
    severity === 'critical' ? 'critical' : severity === 'warn' ? 'warn' : remaining === null ? 'unknown' : 'ok';
  return (
    <span className={`ph-bar ${tone}`}>
      <i style={{ width: `${width}%` }} />
    </span>
  );
}

function MiniBars({ rows }: { rows: { k: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.n) || 0));
  if (!rows.length) return <p className="muted small">Kayıt yok.</p>;
  return (
    <ul className="ph-list">
      {rows.map((row, i) => (
        <li key={`${row.k ?? 'bilinmiyor'}-${i}`}>
          <span className="ph-list-key">{row.k || 'bilinmiyor'}</span>
          <span className="ph-list-bar">
            <i style={{ width: `${Math.round((Number(row.n) / max) * 100)}%` }} />
          </span>
          <strong>{formatNumber(Number(row.n) || 0)}</strong>
        </li>
      ))}
    </ul>
  );
}

export function PlatformHealth() {
  const state = useAsync<HealthView>(() => rpc<HealthView>('admin_platform_health'), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [quotaDraft, setQuotaDraft] = useState<Record<string, string>>({});
  const [usedDraft, setUsedDraft] = useState<Record<string, string>>({});
  const [cfgDraft, setCfgDraft] = useState<Record<string, string> | null>(null);
  const [cleanDraft, setCleanDraft] = useState<{ history: string; alerts: string }>({
    history: '3',
    alerts: '30',
  });

  const view = state.data;
  const groups = useMemo(() => {
    const map = new Map<string, MetricRow[]>();
    for (const row of view?.metrics ?? []) {
      const list = map.get(row.group) ?? [];
      list.push(row);
      map.set(row.group, list);
    }
    return [...map.entries()];
  }, [view?.metrics]);

  const planGroups = useMemo(() => {
    const map = new Map<string, PlanRow[]>();
    for (const row of view?.plans ?? []) {
      const list = map.get(row.group) ?? [];
      list.push(row);
      map.set(row.group, list);
    }
    return [...map.entries()];
  }, [view?.plans]);

  const metricByKey = useMemo(() => {
    const map = new Map<string, MetricRow>();
    for (const row of view?.metrics ?? []) map.set(row.key, row);
    return map;
  }, [view?.metrics]);

  const breaches = (view?.metrics ?? []).filter((m) => m.severity === 'warn' || m.severity === 'critical');
  const openAlerts = (view?.alerts ?? []).filter((a) => !a.acked_at);
  const raw = view?.raw ?? {};
  const hk = view?.housekeeping;

  async function run(
    label: string,
    fn: () => Promise<unknown>,
    okText?: string | ((res: unknown) => string),
  ) {
    setBusy(label);
    setNote(null);
    try {
      const res = await fn();
      setNote({
        tone: 'ok',
        text:
          typeof okText === 'function'
            ? okText(res)
            : (okText ?? 'Kaydedildi, panel yenileniyor.'),
      });
      state.reload();
    } catch (error) {
      setNote({ tone: 'bad', text: error instanceof Error ? error.message : 'İşlem başarısız.' });
    } finally {
      setBusy(null);
    }
  }

  if (state.loading && !view) return <Loading label="Platform sağlığı okunuyor…" />;
  if (state.error && !view) return <ErrorBox error={state.error} onRetry={state.reload} />;
  if (!view) return <Empty title="Snapshot yok" hint="Cron ilk ölçümünü yaptığında veriler burada görünecek." />;

  const stale = view.age_seconds > 1800;

  return (
    <>
      <PageHeader
        title="Platform Sağlığı"
        subtitle={
          <>
            Kota, bağlantı ve saldırı riski. Ölçüm arka planda 5 dakikada bir yapılır; bu sayfa yalnızca
            sonucu okur. <span className="muted">{ageLabel(view.age_seconds)}</span>
          </>
        }
        actions={
          <>
            <button className="btn small" onClick={state.reload} disabled={busy !== null}>
              Yenile
            </button>
            <button
              className="btn small primary"
              disabled={busy !== null}
              onClick={() =>
                run('probe', async () => {
                  const result = await probePlatformHealth();
                  if (!result.ok) throw new Error(result.error || 'Ölçüm başarısız oldu.');
                })
              }
            >
              {busy === 'probe' ? 'Ölçülüyor…' : 'Şimdi Ölç'}
            </button>
          </>
        }
      />

      {note && <InfoBanner tone={note.tone === 'ok' ? 'info' : 'danger'}>{note.text}</InfoBanner>}
      {view.status === 'critical' && (
        <InfoBanner tone="danger" title="Kırmızı alarm">
          {breaches.length
            ? `${breaches.map((b) => b.label_tr).join(', ')} limitinde eşik aşıldı. ${
                view.config.recipients.length === 0
                  ? 'Alıcı adresi tanımlı değil; e-posta gönderilmedi.'
                  : `Alarm e-postası ${
                      view.config.recipients.length === 1
                        ? `${view.config.recipients[0]} adresine`
                        : `${view.config.recipients.length} adrese`
                    } kuyruğa alındı.`
              }`
            : 'Bir serviste erişim sorunu var.'}
        </InfoBanner>
      )}
      {stale && (
        <InfoBanner tone="warning" title="Ölçüm yaşlandı">
          Son snapshot {ageLabel(view.age_seconds)} önce. tire-media-api cron&apos;u çalışmıyor olabilir
          &mdash; &ldquo;Şimdi Ölç&rdquo; ile elle deneyin.
          {view.error ? ` Son hata: ${view.error}` : ''}
        </InfoBanner>
      )}
      {!view.config.enabled && (
        <InfoBanner tone="warning" title="İzleme duraklatıldı">
          Ayarlardan etkinleştirilene kadar alarm ve e-posta üretilmez.
        </InfoBanner>
      )}

      <div className="stats-grid">
        <Stat label="Genel durum" value={<Badge tone={STATUS_TONES[view.status] ?? 'gray'}>{view.status}</Badge>} />
        <Stat label="Kritik limit" value={view.crit_count} tone={view.crit_count ? 'danger' : 'default'} />
        <Stat label="Alarm eşiğinde" value={view.warn_count} tone={view.warn_count ? 'warning' : 'default'} />
        <Stat label="Onaysız alarm" value={openAlerts.length} tone={openAlerts.length ? 'warning' : 'default'} />
        <Stat
          label="Yeni kayıt (1s / 24s)"
          value={`${num(raw.signups_1h)} / ${num(raw.signups_24h)}`}
          hint={`önceki 24 saat: ${num(raw.signups_prev_24h)}`}
        />
        <Stat label="Aktif çağrı / yayın" value={`${num(raw.active_calls)} / ${num(raw.active_live_rooms)}`} />
      </div>

      <Card
        title="Limitler"
        subtitle="Kalan yüzde = 100 − kullanım/limit. %25 altına inince kırmızı alarm + e-posta, %10 altına inince kritik."
      >
        {groups.length === 0 ? (
          <Empty title="Ölçüm yok" hint="İlk cron turundan sonra metrikler dolacak." />
        ) : (
          groups.map(([groupKey, rows]) => (
            <div className="ph-group" key={groupKey}>
              <h3 className="ph-group-title">{GROUP_LABELS[groupKey] ?? groupKey}</h3>
              <table className="table ph-table">
                <thead>
                  <tr>
                    <th>Limit</th>
                    <th>Kullanım</th>
                    <th>Limit</th>
                    <th>Kalan</th>
                    <th>Durum</th>
                    <th className="right">Kota</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <strong>{row.label_tr}</strong>
                        <span className="ph-key">{row.key}</span>
                        {row.hint_tr && <span className="muted small"> {row.hint_tr}</span>}
                      </td>
                      <td>
                        {row.used === null ? (
                          <span className="muted">ölçülemiyor</span>
                        ) : (
                          <>
                            {num(row.used)} <span className="muted small">{row.unit}</span>
                          </>
                        )}
                        {row.source === 'manual' && (
                          <div className="ph-quota-edit" style={{ marginTop: 4 }}>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={row.unit}
                              defaultValue={row.used === null ? '' : String(row.used)}
                              key={`used-${row.key}-${row.used ?? 'yok'}`}
                              title="LiveKit panelinde gördüğünüz kullanım değerini buraya yazın"
                              onChange={(e) => setUsedDraft((d) => ({ ...d, [row.key]: e.target.value }))}
                            />
                            <button
                              className="btn tiny"
                              disabled={busy !== null || usedDraft[row.key] === undefined}
                              title="Elle girilen kullanımı kaydet ve ölçümü hemen yenile"
                              onClick={() =>
                                run(`used:${row.key}`, async () => {
                                  const rawValue = usedDraft[row.key];
                                  await rpc('admin_platform_metric_used', {
                                    p_metric_key: row.key,
                                    p_used: rawValue === '' ? null : Number(rawValue),
                                  });
                                  const result = await probePlatformHealth();
                                  if (!result.ok) throw new Error(result.error || 'Ölçüm başarısız oldu.');
                                }, 'Kullanım kaydedildi ve ölçüm yenilendi.')
                              }
                            >
                              Kullanımı Kaydet
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        {num(row.quota)} <span className="muted small">{row.unit}</span>
                        {row.reset_tr && <span className="muted small"> · {row.reset_tr}</span>}
                      </td>
                      <td className="ph-remaining">
                        <Bar remaining={row.remaining_pct} severity={row.severity} />
                        <span>{row.remaining_pct === null ? '—' : pct(row.remaining_pct)}</span>
                      </td>
                      <td>
                        <Badge
                          tone={
                            row.severity === 'critical'
                              ? 'red'
                              : row.severity === 'warn'
                                ? 'amber'
                                : row.severity === 'unknown'
                                  ? 'gray'
                                  : 'green'
                          }
                        >
                          {row.severity === 'unknown' ? 'veri yok' : row.severity}
                        </Badge>
                      </td>
                      <td className="right">
                        <div className="ph-quota-edit">
                          <input
                            type="number"
                            min={1}
                            defaultValue={String(row.quota ?? '')}
                            key={`${row.key}-${row.quota}`}
                            onChange={(e) => setQuotaDraft((d) => ({ ...d, [row.key]: e.target.value }))}
                          />
                          <button
                            className="btn tiny"
                            disabled={busy !== null || !quotaDraft[row.key]}
                            onClick={() =>
                              run(`quota:${row.key}`, () =>
                                rpc('admin_platform_metric_quota', {
                                  p_metric_key: row.key,
                                  p_quota: Number(quotaDraft[row.key]),
                                }),
                              )
                            }
                          >
                            Kaydet
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        )}
        <p className="muted small">
          Kullanımı veritabanından ölçülen satırlarda yalnızca kota sizindir. Kaynağı &ldquo;elle&rdquo;
          olan satırlarda (ör. LiveKit veri çıkışı) kullanım dış panelden okunur; kullanım kutusuna yazıp
          kaydedin, çubuk anında güncellenir.
        </p>
      </Card>

      <Card
        title="Plan Hakları"
        subtitle="Planlarımıza dahil resmi kotalar. Ölçülen hakların yanında canlı kalan yüzde görünür; ölçülmeyenler bilgi amaçlıdır."
      >
        {planGroups.length === 0 ? (
          <Empty title="Plan hakları boş" hint="Plan tanımları veritabanına yazılmadı." />
        ) : (
          planGroups.map(([groupKey, rows]) => (
            <div className="ph-group" key={groupKey}>
              <h3 className="ph-group-title">
                {GROUP_LABELS[groupKey] ?? groupKey} · {rows[0].plan_name}
              </h3>
              <table className="table ph-table">
                <thead>
                  <tr>
                    <th>Hak</th>
                    <th>Dahil</th>
                    <th>Sıfırlanma</th>
                    <th>Not</th>
                    <th>Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const metric = row.metric_key ? metricByKey.get(row.metric_key) : undefined;
                    return (
                      <tr key={row.item_key}>
                        <td>
                          <strong>{row.label_tr}</strong>
                          {row.metric_key && <span className="ph-key">{row.metric_key}</span>}
                        </td>
                        <td>
                          {row.included === null ? (
                            <span className="muted">{row.unit || '—'}</span>
                          ) : (
                            <>
                              {num(row.included)} <span className="muted small">{row.unit}</span>
                            </>
                          )}
                        </td>
                        <td className="muted small">{row.reset_tr || '—'}</td>
                        <td className="muted small">{row.note_tr || '—'}</td>
                        <td>
                          {metric ? (
                            <Badge
                              tone={
                                metric.severity === 'critical'
                                  ? 'red'
                                  : metric.severity === 'warn'
                                    ? 'amber'
                                    : metric.severity === 'unknown'
                                      ? 'gray'
                                      : 'green'
                              }
                            >
                              {metric.remaining_pct === null ? 'ölçülemiyor' : `kalan %${metric.remaining_pct}`}
                            </Badge>
                          ) : (
                            <span className="muted small">
                              {row.metric_key ? 'ölçüm yok' : 'ölçülmüyor'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))
        )}
        <p className="muted small">
          Kaynaklar (28.12.2026): LiveKit Cloud &ldquo;Quotas and limits&rdquo; (Build planı), Cloudflare Workers
          limitleri + R2 fiyatlandırma (Free), Supabase faturalandırma dokümanı (Pro). Plan değişirse bu tablo
          güncellenir.
        </p>
      </Card>

      <Card title="Servis Bağlantıları" subtitle="Cron turunda canlı denenir. Ölçülemeyen servis uydurma değerle gösterilmez.">
        {view.services.length === 0 ? (
          <Empty title="Servis listesi boş" hint="İlk ölçüm turundan sonra dolar." />
        ) : (
          <ul className="ph-services">
            {view.services.map((svc) => (
              <li key={svc.key}>
                <Badge tone={SERVICE_TONES[svc.status] ?? 'gray'}>{svc.status}</Badge>
                <div className="ph-service-body">
                  <strong>{svc.label}</strong>
                  <span className="muted small">
                    {svc.latency_ms ? `${svc.latency_ms} ms · ` : ''}
                    {svc.detail || '—'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="ph-sources">
          {Object.entries(view.sources).map(([key, value]) => (
            <span className="chip" key={key}>
              {key}: {typeof value === 'boolean' ? (value ? 'açık' : 'kapalı') : String(value)}
            </span>
          ))}
        </div>
      </Card>

      <Card title="Saldırı Riski / Nereden Deniyorlar" subtitle="Kayıt kapısı, risk vakaları ve cihaz sinyalleri — 24 saat.">
        <div className="stats-grid">
          <Stat label="Açık risk vakası" value={num(raw.risk_cases_open)} tone={Number(raw.risk_cases_open) > 4 ? 'danger' : 'default'} />
          <Stat label="Risk hesabı (24s)" value={num(raw.risk_accounts_24h)} />
          <Stat label="Kayıt kapısı engeli (24s / 1s)" value={`${num(raw.guard_log_24h)} / ${num(raw.guard_log_1h)}`} />
          <Stat label="Otomatik ban (24s)" value={num(raw.auto_ban_cases_24h)} />
          <Stat label="Ekran görüntüsü denemesi (24s)" value={num(raw.screenshot_attempts_24h)} />
          <Stat label="Emulatördeki hesap" value={num(raw.emulator_accounts)} />
        </div>
        <div className="ph-cols">
          <div>
            <h3 className="ph-group-title">Risk ülke (7 gün)</h3>
            <MiniBars rows={(raw.risk_top_countries ?? []) as { k: string; n: number }[]} />
          </div>
          <div>
            <h3 className="ph-group-title">Risk şehir (7 gün)</h3>
            <MiniBars rows={(raw.risk_top_cities ?? []) as { k: string; n: number }[]} />
          </div>
          <div>
            <h3 className="ph-group-title">Engellenen IP (24 saat)</h3>
            <MiniBars rows={(raw.guard_top_ips ?? []) as { k: string; n: number }[]} />
          </div>
        </div>
        {(raw.recent_risk_cases ?? []).length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>Vaka</th>
                <th>Tür</th>
                <th>Konum</th>
                <th>Hesap</th>
                <th>Puan</th>
                <th>Durum</th>
                <th>Son</th>
              </tr>
            </thead>
            <tbody>
              {(raw.recent_risk_cases as any[]).map((row) => (
                <tr key={row.id}>
                  <td>#{row.id}</td>
                  <td>{row.kind}</td>
                  <td>{[row.country, row.city].filter(Boolean).join(' · ') || '—'}</td>
                  <td>
                    {row.flagged}/{row.accounts}
                  </td>
                  <td>{row.score}</td>
                  <td>
                    <Badge tone={row.status === 'open' ? 'amber' : 'gray'}>{row.status}</Badge>
                  </td>
                  <td className="muted small">{relativeTime(row.last_seen_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Alarmlar" subtitle="Eşik aşımı, servis erişim sorunu ve saldırı sinyalleri.">
        {view.alerts.length === 0 ? (
          <Empty title="Alarm yok" hint="Son 7 günde eşik aşımı yaşanmadı." />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Zaman</th>
                <th>Seviye</th>
                <th>Mesaj</th>
                <th>Mail</th>
                <th className="right">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {view.alerts.map((alert) => (
                <tr key={alert.id}>
                  <td className="muted small" title={formatDateTime(alert.created_at)}>
                    {relativeTime(alert.created_at)}
                  </td>
                  <td>
                    <Badge
                      tone={
                        alert.severity === 'critical'
                          ? 'red'
                          : alert.severity === 'warn'
                            ? 'amber'
                            : alert.severity === 'attack'
                              ? 'violet'
                              : 'slate'
                      }
                    >
                      {alert.severity}
                    </Badge>
                  </td>
                  <td>
                    {alert.message}
                    {alert.acked_at && (
                      <span className="muted small"> · onaylandı {relativeTime(alert.acked_at)}</span>
                    )}
                  </td>
                  <td>
                    <Badge tone={alert.mail_status === 'queued' ? 'blue' : 'gray'}>{alert.mail_status}</Badge>
                  </td>
                  <td className="right">
                    <button
                      className="btn tiny"
                      disabled={busy !== null || !!alert.acked_at}
                      onClick={() =>
                        run(`ack:${alert.id}`, () =>
                          rpc('admin_platform_alert_ack', {
                            p_alert_id: alert.id,
                            p_note: 'panelden onaylandı',
                          }),
                        )
                      }
                    >
                      {alert.acked_at ? 'Onaylı' : 'Onayla'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Alarm Ayarları" subtitle="Eşikler, alıcılar ve cooldown. Her değişiklik denetim kaydına yazılır.">
        <div className="ph-settings">
          <label>
            <span>Kırmızı alarm eşiği (% kalan)</span>
            <input
              type="number"
              min={1}
              max={100}
              defaultValue={String(view.config.warn_pct)}
              onChange={(e) => setCfgDraft((d) => ({ ...(d ?? {}), warn: e.target.value }))}
            />
          </label>
          <label>
            <span>Kritik eşik (% kalan)</span>
            <input
              type="number"
              min={0}
              max={99}
              defaultValue={String(view.config.critical_pct)}
              onChange={(e) => setCfgDraft((d) => ({ ...(d ?? {}), crit: e.target.value }))}
            />
          </label>
          <label>
            <span>Cooldown (dk)</span>
            <input
              type="number"
              min={15}
              defaultValue={String(view.config.cooldown_minutes)}
              onChange={(e) => setCfgDraft((d) => ({ ...(d ?? {}), cooldown: e.target.value }))}
            />
          </label>
          <label>
            <span>Sıçrama eşiği (kayıt/saat)</span>
            <input
              type="number"
              min={1}
              defaultValue={String(view.config.surge_min_1h)}
              onChange={(e) => setCfgDraft((d) => ({ ...(d ?? {}), surge: e.target.value }))}
            />
          </label>
          <label className="wide">
            <span>Alarm alıcıları (virgülle ayırın)</span>
            <input
              type="text"
              defaultValue={(view.config.recipients ?? []).join(', ')}
              onChange={(e) => setCfgDraft((d) => ({ ...(d ?? {}), recipients: e.target.value }))}
            />
          </label>
        </div>
        <div className="ph-actions">
          <button
            className="btn small primary"
            disabled={busy !== null}
            onClick={() =>
              run('config', () =>
                rpc('admin_platform_health_config', {
                  p_warn_pct: cfgDraft?.warn !== undefined ? Number(cfgDraft.warn) : null,
                  p_critical_pct: cfgDraft?.crit !== undefined ? Number(cfgDraft.crit) : null,
                  p_cooldown_minutes: cfgDraft?.cooldown !== undefined ? Number(cfgDraft.cooldown) : null,
                  p_surge_min_1h: cfgDraft?.surge !== undefined ? Number(cfgDraft.surge) : null,
                  p_recipients:
                    cfgDraft?.recipients === undefined
                      ? null
                      : cfgDraft.recipients
                          .split(',')
                          .map((x) => x.trim())
                          .filter(Boolean),
                }),
              )
            }
          >
            Ayarları Kaydet
          </button>
          <button
            className="btn small"
            disabled={busy !== null}
            onClick={() =>
              run(
                'mail',
                () => rpc<{ queued?: string; count?: number }>('admin_platform_health_test_mail'),
                (res) => {
                  const n = Number((res as { count?: number })?.count ?? 1);
                  return `${n} adrese test postası kuyruğa alındı; 1-2 dakika içinde gelmeli.`;
                },
              )
            }
          >
            Test Maili Gönder
          </button>
          <button
            className="btn small"
            disabled={busy !== null}
            onClick={() =>
              run('toggle', () =>
                rpc('admin_platform_health_config', { p_enabled: !view.config.enabled }),
              )
            }
          >
            {view.config.enabled ? 'İzlemeyi Duraklat' : 'İzlemeyi Başlat'}
          </button>
          <button
            className="btn small"
            disabled={busy !== null}
            onClick={() =>
              run('mailtoggle', () =>
                rpc('admin_platform_health_config', { p_mail_enabled: !view.config.mail_enabled }),
              )
            }
          >
            Mail: {view.config.mail_enabled ? 'açık' : 'kapalı'}
          </button>
        </div>
        {view.limits.some((l) => l.source === 'manual') && (
          <p className="muted small">
            Elle girilen limitler: {view.limits.filter((l) => l.source === 'manual').map((l) => l.label_tr).join(', ')}.
          </p>
        )}
      </Card>

      <Card title="48 Saatlik Tarihçe" subtitle="Her nokta bir ölçüm turu.">
        {view.history.length === 0 ? (
          <Empty title="Tarihçe boş" hint="Ölçüm turu oldukça dolar." />
        ) : (
          <div className="ph-trend" title={`${view.history.length} ölçüm`}>
            {view.history.map((row, index) => (
              <i
                key={`${row.taken_at}-${index}`}
                className={row.status}
                title={`${formatDateTime(row.taken_at)} · ${row.status} · kritik ${row.crit} · uyarı ${row.warn}`}
              />
            ))}
          </div>
        )}
        <p className="muted small">
          Son ölçüm: {formatDateTime(view.taken_at)} · alarm sayısı {view.alerts.length} · kota tanımı{' '}
          {view.limits.length}
        </p>
        <div className="ph-actions" style={{ alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label className="muted small">
            Tarihçeyi son{' '}
            <input
              type="number"
              min={1}
              max={30}
              value={cleanDraft.history}
              style={{ width: 56 }}
              onChange={(e) => setCleanDraft((d) => ({ ...d, history: e.target.value }))}
            />{' '}
            gün tut
          </label>
          <label className="muted small">
            Alarmları son{' '}
            <input
              type="number"
              min={7}
              max={365}
              value={cleanDraft.alerts}
              style={{ width: 56 }}
              onChange={(e) => setCleanDraft((d) => ({ ...d, alerts: e.target.value }))}
            />{' '}
            gün tut
          </label>
          <button
            className="btn small danger"
            disabled={busy !== null}
            title="Seçilen günden eski tarihçe, alarm ve sonuçlanmış alarm postalarını siler"
            onClick={() => {
              const hd = Math.max(1, Math.min(30, Number(cleanDraft.history) || 3));
              const ad = Math.max(7, Math.min(365, Number(cleanDraft.alerts) || 30));
              const msg = hk
                ? `Şu an ${num(hk.history_rows)} tarihçe satırı, ${num(hk.alerts_rows)} alarm, ${num(hk.platform_mails_rows)} platform alarm postası var.\n\n${hd} günden eski tarihçe, ${ad} günden eski alarm ve sonuçlanmış alarm postaları silinecek. Kuyruktaki postalar silinmez. Devam edilsin mi?`
                : `${hd} günden eski tarihçe, ${ad} günden eski alarm ve sonuçlanmış alarm postaları silinecek. Devam edilsin mi?`;
              if (!window.confirm(msg)) return;
              run(
                'clean',
                () =>
                  rpc('admin_platform_health_cleanup', {
                    p_history_days: hd,
                    p_alert_days: ad,
                  }),
                (res) => {
                  const r = res as {
                    history_deleted?: number;
                    alerts_deleted?: number;
                    mails_deleted?: number;
                  };
                  return `Temizlendi: ${r.history_deleted ?? 0} tarihçe, ${r.alerts_deleted ?? 0} alarm, ${
                    r.mails_deleted ?? 0
                  } e-posta kaydı silindi.`;
                },
              );
            }}
          >
            {busy === 'clean' ? 'Temizleniyor…' : 'Eski Kayıtları Temizle'}
          </button>
        </div>
        {hk && (
          <p className="muted small">
            Kayıt: {num(hk.history_rows)} tarihçe ({hk.history_oldest ? relativeTime(hk.history_oldest) : '—'}) ·{' '}
            {num(hk.alerts_rows)} alarm ({hk.alerts_oldest ? relativeTime(hk.alerts_oldest) : '—'}) ·{' '}
            {num(hk.platform_mails_rows)} platform alarm postası. Alarmlar en az 7 gün tutulur (tekrar mail
            cooldown&apos;ı için).
          </p>
        )}
      </Card>
    </>
  );
}
