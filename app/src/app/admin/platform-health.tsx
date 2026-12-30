// ---------------------------------------------------------------------------
// MOBİL YÖNETİM / PLATFORM SAĞLIĞI
//
// Yüke yol açmamak için bu ekran hiçbir sorgu toplaması yapmaz: tek
// admin_platform_health() çağrısı, veritabanındaki hazır snapshot satırını
// döner. Ölçümü tire-media-api'nin 5 dakikalık cron'u yapar; "Şimdi Ölç"
// düğmesi aynı işi Worker üzerinden bir kez çalıştırır.
// ---------------------------------------------------------------------------

import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminPlatformHealthProbe, adminRpc } from '@/features/admin/api';
import { fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';
import type { Tone } from '@/features/admin/labels';

interface MetricRow {
  key: string;
  group: string;
  label_tr: string;
  unit: string;
  reset_tr: string | null;
  source: string;
  hint_tr: string | null;
  used: number | null;
  quota: number | null;
  remaining_pct: number | null;
  severity: 'ok' | 'warn' | 'critical' | 'unknown';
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
  severity: string;
  remaining_pct: number | null;
  message: string;
  mail_status: string;
  acked_at: string | null;
  created_at: string;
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
  config: {
    enabled: boolean;
    warn_pct: number;
    critical_pct: number;
    mail_enabled: boolean;
    recipients: string[];
    cooldown_minutes: number;
    surge_min_1h: number;
  };
  limits: { key: string; label_tr: string; unit: string; quota: number; source: string }[];
  plans?: PlanRow[];
  housekeeping?: Housekeeping;
  alerts: AlertRow[];
  history: { taken_at: string; status: string; crit: number; warn: number }[];
}

const GROUP_LABELS: Record<string, string> = {
  supabase: 'Supabase',
  livekit: 'LiveKit (canlı yayın)',
  cloudflare: 'Cloudflare (Worker + R2)',
  app: 'Uygulama kuyrukları',
};

const SEVERITY_TONES: Record<string, Tone> = {
  ok: 'success',
  warn: 'warning',
  critical: 'danger',
  unknown: 'neutral',
  service: 'warning',
  attack: 'danger',
};

const SERVICE_TONES: Record<string, Tone> = {
  ok: 'success',
  limited: 'neutral',
  degraded: 'warning',
  down: 'danger',
  skipped: 'neutral',
};

function barColor(severity: string, remaining: number | null): string {
  if (remaining === null) return colors.border;
  if (severity === 'critical') return colors.danger;
  if (severity === 'warn') return colors.warning;
  return colors.success;
}

function tileTone(severity: string): 'default' | 'accent' | 'success' | 'warning' | 'danger' {
  if (severity === 'critical' || severity === 'attack') return 'danger';
  if (severity === 'warn' || severity === 'service') return 'warning';
  if (severity === 'ok') return 'success';
  return 'default';
}

function ageLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'henüz ölçüm yok';
  if (seconds < 60) return `${Math.round(seconds)} sn önce ölçüldü`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} dk önce ölçüldü`;
  return `${Math.round(seconds / 3600)} sa önce ölçüldü`;
}

export default function AdminPlatformHealthScreen() {
  const { has } = useAdmin();
  const canView = has('platform.health');

  const load = useCallback(() => adminRpc<HealthView>('admin_platform_health'), []);
  const query = useAdminQuery(load, canView);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [quotaDraft, setQuotaDraft] = useState<Record<string, string>>({});
  const [usedDraft, setUsedDraft] = useState<Record<string, string>>({});
  const [cfgDraft, setCfgDraft] = useState<Record<string, string>>({});
  const [cleanDraft, setCleanDraft] = useState<{ history: string; alerts: string }>({
    history: '3',
    alerts: '30',
  });

  // Ekrana her dönüşte tek tazeleme (zamanlayıcı yok): snapshot cron'dan gelir.
  useFocusEffect(
    useCallback(() => {
      if (canView && query.data) query.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [canView])
  );

  const view = query.data;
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

  async function run(
    label: string,
    fn: () => Promise<unknown>,
    okText?: string | ((res: unknown) => string),
  ) {
    setBusy(label);
    setFailure(null);
    setNotice(null);
    try {
      const res = await fn();
      setNotice(
        typeof okText === 'function'
          ? okText(res)
          : (okText ?? 'Tamam, ekran tazeleniyor.'),
      );
      query.reload();
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(null);
    }
  }

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Platform Sağlığı" />
        <InfoBanner tone="danger">
          Bu ekranı görmek için «Platform sağlığı, kota ve alarm paneli» yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  if (query.loading && !view) {
    return (
      <AdminPage>
        <AdminHeader title="Platform Sağlığı" />
        <LoadingBlock label="Snapshot okunuyor…" />
      </AdminPage>
    );
  }

  if (!view) {
    return (
      <AdminPage>
        <AdminHeader title="Platform Sağlığı" />
        <ErrorBlock message={query.error ?? 'Sağlık verisi okunamadı.'} onRetry={query.reload} />
      </AdminPage>
    );
  }

  const raw = view.raw ?? {};
  const breaches = view.metrics.filter((m) => m.severity === 'warn' || m.severity === 'critical');
  const openAlerts = view.alerts.filter((a) => !a.acked_at);
  const stale = view.age_seconds > 1800;

  return (
    <AdminPage>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xl, gap: spacing.md }}
        refreshControl={
          <RefreshControl refreshing={query.loading} onRefresh={query.reload} />
        }
      >
        <AdminHeader
          title="Platform Sağlığı"
          subtitle={`${ageLabel(view.age_seconds)} · kota ${view.limits.length} · alarm ${view.alerts.length}`}
          right={
            busy === 'probe' ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <ActionPill
                label="Şimdi Ölç"
                icon="flash-outline"
                onPress={() =>
                  run('probe', async () => {
                    const result = await adminPlatformHealthProbe();
                    if (!result.ok) throw new Error(result.error ?? 'Ölçüm başarısız.');
                  })
                }
              />
            )
          }
        />

        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {failure ? <InfoBanner tone="danger">{failure}</InfoBanner> : null}
        {view.status === 'critical' ? (
          <InfoBanner tone="danger">
            {breaches.length
              ? `Kırmızı alarm: ${breaches.map((b) => b.label_tr).join(', ')}. ${
                  view.config.recipients.length === 0
                    ? 'Alıcı adresi tanımlı değil; e-posta gönderilmedi.'
                    : `E-posta ${
                        view.config.recipients.length === 1
                          ? `${view.config.recipients[0]} adresine`
                          : `${view.config.recipients.length} adrese`
                      } kuyruğa alındı.`
                }`
              : 'Bir serviste erişim sorunu var.'}
          </InfoBanner>
        ) : null}
        {stale ? (
          <InfoBanner tone="warning">
            Ölçüm yaşlandı ({ageLabel(view.age_seconds)}). Worker cron&apos;u çalışmıyor olabilir;
            «Şimdi Ölç» ile deneyin.
            {view.error ? ` Son hata: ${view.error}` : ''}
          </InfoBanner>
        ) : null}
        {!view.config.enabled ? (
          <InfoBanner tone="warning">İzleme duraklatılmış; alarm ve e-posta üretilmiyor.</InfoBanner>
        ) : null}

        <SectionCard title="Genel Durum" subtitle="Kalan %25 altına düşünce kırmızı alarm + e-posta.">
          <StatGrid>
            <StatTile
              label="Durum"
              value={
                view.status === 'ok'
                  ? 'Temiz'
                  : view.status === 'warn'
                    ? 'Alarm eşiğinde'
                    : view.status === 'critical'
                      ? 'Kritik'
                      : view.status
              }
              tone={tileTone(view.status)}
            />
            <StatTile label="Kritik limit" value={fmtNumber(view.crit_count)} tone={view.crit_count ? 'danger' : 'default'} />
            <StatTile label="Alarm eşiğinde" value={fmtNumber(view.warn_count)} tone={view.warn_count ? 'warning' : 'default'} />
            <StatTile label="Onaysız alarm" value={fmtNumber(openAlerts.length)} tone={openAlerts.length ? 'warning' : 'default'} />
            <StatTile
              label="Yeni kayıt 1s / 24s"
              value={`${fmtNumber(Number(raw.signups_1h ?? 0))} / ${fmtNumber(Number(raw.signups_24h ?? 0))}`}
              hint={`önceki 24 saat: ${fmtNumber(Number(raw.signups_prev_24h ?? 0))}`}
            />
            <StatTile
              label="Aktif çağrı / yayın"
              value={`${fmtNumber(Number(raw.active_calls ?? 0))} / ${fmtNumber(Number(raw.active_live_rooms ?? 0))}`}
            />
          </StatGrid>
        </SectionCard>

        <SectionCard title="Limitler" subtitle="Kota satırını düzenleyip Kaydet ile yazın. Kaynağı «elle» olan satırlarda kullanımı da siz girersiniz.">
          {groups.length === 0 ? (
            <EmptyBlock title="Ölçüm yok" hint="İlk cron turundan sonra metrikler dolar." />
          ) : (
            groups.map(([groupKey, rows]) => (
              <View key={groupKey} style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {(GROUP_LABELS[groupKey] ?? groupKey).toUpperCase()}
                </AppText>
                {rows.map((row) => {
                  const remaining = row.remaining_pct === null ? null : Number(row.remaining_pct);
                  return (
                    <View
                      key={row.key}
                      style={{
                        gap: 5,
                        paddingVertical: spacing.sm,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderColor: colors.border,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <AppText style={{ flex: 1 }}>{row.label_tr}</AppText>
                        <StatusBadge
                          label={
                            row.remaining_pct === null
                              ? 'veri yok'
                              : row.severity === 'critical'
                                ? 'KRİTİK'
                                : row.severity === 'warn'
                                  ? 'KIRMIZI'
                                  : row.severity === 'unknown'
                                    ? 'ölçülemiyor'
                                    : 'temiz'
                          }
                          tone={SEVERITY_TONES[row.severity] ?? 'neutral'}
                        />
                      </View>
                      <View style={{ height: 7, borderRadius: radius.full, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
                        <View
                          style={{
                            width: `${remaining === null ? 100 : Math.max(2, Math.min(100, remaining))}%`,
                            height: '100%',
                            borderRadius: radius.full,
                            backgroundColor: barColor(row.severity, remaining),
                          }}
                        />
                      </View>
                      <AppText variant="small" color={colors.textSecondary}>
                        {row.used === null ? 'ölçülemiyor' : fmtNumber(Number(row.used))} / {fmtNumber(Number(row.quota))} {row.unit}
                        {'  ·  kalan '}
                        {row.remaining_pct === null ? '—' : `%${row.remaining_pct}`}
                        {row.reset_tr ? `  ·  ${row.reset_tr}` : ''}
                      </AppText>
                      {row.hint_tr ? (
                        <AppText variant="caption" color={colors.muted}>
                          {row.hint_tr}
                        </AppText>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <TextInput
                          defaultValue={String(row.quota ?? '')}
                          keyboardType="number-pad"
                          placeholder={String(row.quota ?? '')}
                          style={{
                            flex: 1,
                            minHeight: 38,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: colors.border,
                            borderRadius: radius.md,
                            paddingHorizontal: spacing.sm,
                            color: colors.text,
                            backgroundColor: colors.surface,
                          }}
                          onChangeText={(text) => setQuotaDraft((d) => ({ ...d, [row.key]: text }))}
                        />
                        <ActionPill
                          label="Kaydet"
                          tone="neutral"
                          disabled={busy !== null || !quotaDraft[row.key]}
                          onPress={() =>
                            run(`quota:${row.key}`, () =>
                              adminRpc('admin_platform_metric_quota', {
                                p_metric_key: row.key,
                                p_quota: Number(quotaDraft[row.key]),
                              })
                            )
                          }
                        />
                      </View>
                      {row.source === 'manual' ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                          <TextInput
                            defaultValue={row.used === null ? '' : String(row.used)}
                            keyboardType="decimal-pad"
                            placeholder={`${row.unit} cinsinden kullanım`}
                            style={{
                              flex: 1,
                              minHeight: 38,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: colors.border,
                              borderRadius: radius.md,
                              paddingHorizontal: spacing.sm,
                              color: colors.text,
                              backgroundColor: colors.surface,
                            }}
                            onChangeText={(text) => setUsedDraft((d) => ({ ...d, [row.key]: text }))}
                          />
                          <ActionPill
                            label="Kullanımı Kaydet"
                            tone="neutral"
                            disabled={busy !== null || usedDraft[row.key] === undefined}
                            onPress={() =>
                              run(
                                `used:${row.key}`,
                                async () => {
                                  const rawValue = usedDraft[row.key];
                                  await adminRpc('admin_platform_metric_used', {
                                    p_metric_key: row.key,
                                    p_used: rawValue === '' ? null : Number(rawValue),
                                  });
                                  const result = await adminPlatformHealthProbe();
                                  if (!result.ok) throw new Error(result.error ?? 'Ölçüm başarısız.');
                                },
                                'Kullanım kaydedildi ve ölçüm yenilendi.'
                              )
                            }
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard
          title="Plan Hakları"
          subtitle="Planlarımıza dahil resmi kotalar. Ölçülen hakların yanında canlı kalan yüzde görünür."
        >
          {planGroups.length === 0 ? (
            <EmptyBlock title="Plan hakları boş" hint="Plan tanımları veritabanına yazılmadı." />
          ) : (
            planGroups.map(([groupKey, rows]) => (
              <View key={groupKey} style={{ gap: 6, marginBottom: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {(GROUP_LABELS[groupKey] ?? groupKey).toUpperCase()} · {rows[0].plan_name.toUpperCase()}
                </AppText>
                {rows.map((row) => {
                  const metric = row.metric_key ? metricByKey.get(row.metric_key) : undefined;
                  return (
                    <View
                      key={row.item_key}
                      style={{
                        gap: 2,
                        paddingVertical: spacing.xs,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderColor: colors.border,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <AppText variant="small" style={{ flex: 1 }}>
                          {row.label_tr}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary}>
                          {row.included === null
                            ? row.unit || '—'
                            : `${fmtNumber(Number(row.included))} ${row.unit}`}
                        </AppText>
                      </View>
                      {metric ? (
                        <StatusBadge
                          label={
                            metric.remaining_pct === null
                              ? 'ölçülemiyor'
                              : `kalan %${metric.remaining_pct}`
                          }
                          tone={SEVERITY_TONES[metric.severity] ?? 'neutral'}
                        />
                      ) : null}
                      {row.note_tr ? (
                        <AppText variant="caption" color={colors.muted}>
                          {row.note_tr}
                          {row.reset_tr ? ` · ${row.reset_tr}` : ''}
                        </AppText>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))
          )}
          <AppText variant="caption" color={colors.muted}>
            Kaynaklar (28.12.2026): LiveKit Cloud Quotas and limits (Build), Cloudflare Workers limitleri + R2
            fiyatlandırma (Free), Supabase faturalandırma dokümanı (Pro).
          </AppText>
        </SectionCard>

        <SectionCard title="Servis Bağlantıları" subtitle="Cron turunda canlı denenir; anahtarsız servis «ölçülemiyor» kalır.">
          {view.services.length === 0 ? (
            <EmptyBlock title="Servis listesi boş" hint="İlk ölçüm turundan sonra dolar." />
          ) : (
            view.services.map((svc) => (
              <View
                key={svc.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingVertical: spacing.xs,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                }}
              >
                <StatusBadge label={svc.status} tone={SERVICE_TONES[svc.status] ?? 'neutral'} />
                <View style={{ flex: 1 }}>
                  <AppText>{svc.label}</AppText>
                  <AppText variant="caption" color={colors.muted} numberOfLines={2}>
                    {svc.latency_ms ? `${svc.latency_ms} ms · ` : ''}
                    {svc.detail ?? '—'}
                  </AppText>
                </View>
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard title="Saldırı Riski" subtitle="Nereden deniyorlar — 24 saat / 7 gün pencereleri.">
          <StatGrid>
            <StatTile
              label="Açık risk vakası"
              value={fmtNumber(Number(raw.risk_cases_open ?? 0))}
              tone={Number(raw.risk_cases_open ?? 0) > 4 ? 'danger' : 'default'}
            />
            <StatTile label="Risk hesabı 24s" value={fmtNumber(Number(raw.risk_accounts_24h ?? 0))} />
            <StatTile
              label="Kapı engeli 24s / 1s"
              value={`${fmtNumber(Number(raw.guard_log_24h ?? 0))} / ${fmtNumber(Number(raw.guard_log_1h ?? 0))}`}
            />
            <StatTile label="Otomatik ban 24s" value={fmtNumber(Number(raw.auto_ban_cases_24h ?? 0))} />
            <StatTile label="Ekran görüntüsü 24s" value={fmtNumber(Number(raw.screenshot_attempts_24h ?? 0))} />
            <StatTile label="Emulatör hesap" value={fmtNumber(Number(raw.emulator_accounts ?? 0))} />
          </StatGrid>
          {(
            [
              ['Risk ülke (7g)', raw.risk_top_countries],
              ['Risk şehir (7g)', raw.risk_top_cities],
              ['Engellenen IP (24s)', raw.guard_top_ips],
            ] as [string, { k: string; n: number }[] | undefined][]
          ).map(([title, rows]) => (
            <View key={title} style={{ gap: 4, marginTop: spacing.sm }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {title.toUpperCase()}
              </AppText>
              {!rows || rows.length === 0 ? (
                <AppText variant="small" color={colors.muted}>
                  Kayıt yok.
                </AppText>
              ) : (
                rows.map((row, i) => {
                  const max = Math.max(1, ...rows.map((r) => Number(r.n) || 0));
                  return (
                    <View key={`${title}-${row.k ?? 'yok'}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                      <AppText variant="small" style={{ width: 108 }} numberOfLines={1}>
                        {row.k || 'bilinmiyor'}
                      </AppText>
                      <View style={{ flex: 1, height: 6, borderRadius: radius.full, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
                        <View
                          style={{
                            width: `${Math.round((Number(row.n) / max) * 100)}%`,
                            height: '100%',
                            borderRadius: radius.full,
                            backgroundColor: colors.accent,
                          }}
                        />
                      </View>
                      <AppText variant="small" color={colors.textSecondary}>
                        {fmtNumber(Number(row.n) || 0)}
                      </AppText>
                    </View>
                  );
                })
              )}
            </View>
          ))}
        </SectionCard>

        <SectionCard title="Alarmlar" subtitle="Son 40 kayıt. Onaylamak listeden düşürmez, işaretler.">
          {view.alerts.length === 0 ? (
            <EmptyBlock title="Alarm yok" hint="Son 7 günde eşik aşımı yaşanmadı." />
          ) : (
            view.alerts.slice(0, 20).map((alert) => (
              <View
                key={alert.id}
                style={{
                  gap: 4,
                  paddingVertical: spacing.sm,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <StatusBadge label={alert.severity} tone={SEVERITY_TONES[alert.severity] ?? 'neutral'} />
                  <AppText variant="caption" color={colors.muted}>
                    {fmtRelative(alert.created_at)}
                  </AppText>
                  <View style={{ flex: 1 }} />
                  {alert.acked_at ? (
                    <AppText variant="caption" color={colors.success}>
                      onaylı
                    </AppText>
                  ) : (
                    <ActionPill
                      label="Onayla"
                      tone="neutral"
                      disabled={busy !== null}
                      onPress={() =>
                        run(`ack:${alert.id}`, () =>
                          adminRpc('admin_platform_alert_ack', {
                            p_alert_id: alert.id,
                            p_note: 'mobil panelden onaylandı',
                          })
                        )
                      }
                    />
                  )}
                </View>
                <AppText variant="small">{alert.message}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  mail: {alert.mail_status}
                </AppText>
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard title="Alarm Ayarları" subtitle="Eşik, alıcı ve cooldown. Her değişiklik denetim kaydına yazılır.">
          {(
            [
              ['Kırmızı alarm eşiği (% kalan)', 'warn', '25'],
              ['Kritik eşik (% kalan)', 'crit', '10'],
              ['Cooldown (dk)', 'cooldown', String(view.config.cooldown_minutes)],
              ['Sıçrama eşiği (kayıt/saat)', 'surge', String(view.config.surge_min_1h)],
            ] as [string, string, string][]
          ).map(([label, key, fallback]) => (
            <View key={key} style={{ gap: 4, marginBottom: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {label}
              </AppText>
              <TextInput
                defaultValue={fallback}
                keyboardType="number-pad"
                style={{
                  minHeight: 40,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  paddingHorizontal: spacing.sm,
                  color: colors.text,
                  backgroundColor: colors.surface,
                }}
                onChangeText={(text) => setCfgDraft((d) => ({ ...d, [key]: text }))}
              />
            </View>
          ))}
          <View style={{ gap: 4 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              ALICILAR (VİRGÜLLE AYIRIN)
            </AppText>
            <TextInput
              defaultValue={(view.config.recipients ?? []).join(', ')}
              autoCapitalize="none"
              style={{
                minHeight: 40,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                borderRadius: radius.md,
                paddingHorizontal: spacing.sm,
                color: colors.text,
                backgroundColor: colors.surface,
              }}
              onChangeText={(text) => setCfgDraft((d) => ({ ...d, recipients: text }))}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs }}>
            <ActionPill
              label="Ayarları Kaydet"
              icon="save-outline"
              disabled={busy !== null}
              onPress={() =>
                run('config', () =>
                  adminRpc('admin_platform_health_config', {
                    p_warn_pct: cfgDraft.warn !== undefined ? Number(cfgDraft.warn) : null,
                    p_critical_pct: cfgDraft.crit !== undefined ? Number(cfgDraft.crit) : null,
                    p_cooldown_minutes: cfgDraft.cooldown !== undefined ? Number(cfgDraft.cooldown) : null,
                    p_surge_min_1h: cfgDraft.surge !== undefined ? Number(cfgDraft.surge) : null,
                    p_recipients:
                      cfgDraft.recipients === undefined
                        ? null
                        : cfgDraft.recipients
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean),
                  })
                )
              }
            />
            <ActionPill
              label="Test Maili"
              icon="mail-outline"
              tone="neutral"
              disabled={busy !== null}
              onPress={() =>
                run(
                  'mail',
                  () => adminRpc<{ queued?: string; count?: number }>('admin_platform_health_test_mail'),
                  (res) => {
                    const n = Number((res as { count?: number })?.count ?? 1);
                    return `${n} adrese test postası kuyruğa alındı; 1-2 dakika içinde gelmeli.`;
                  }
                )
              }
            />
            <ActionPill
              label={view.config.enabled ? 'Duraklat' : 'Başlat'}
              icon={view.config.enabled ? 'pause-outline' : 'play-outline'}
              tone="neutral"
              disabled={busy !== null}
              onPress={() =>
                run('toggle', () =>
                  adminRpc('admin_platform_health_config', { p_enabled: !view.config.enabled })
                )
              }
            />
            <ActionPill
              label={`Mail: ${view.config.mail_enabled ? 'açık' : 'kapalı'}`}
              icon="notifications-outline"
              tone="neutral"
              disabled={busy !== null}
              onPress={() =>
                run('mailtoggle', () =>
                  adminRpc('admin_platform_health_config', { p_mail_enabled: !view.config.mail_enabled })
                )
              }
            />
          </View>
          <AppText variant="caption" color={colors.muted}>
            Kaynaklar:{' '}
            {Object.entries(view.sources)
              .map(([k, v]) => `${k}=${typeof v === 'boolean' ? (v ? 'açık' : 'kapalı') : String(v)}`)
              .join(' · ') || '—'}
          </AppText>
        </SectionCard>

        <SectionCard
          title="Temizlik"
          subtitle="Eski tarihçe, alarm ve sonuçlanmış alarm postalarını siler. Alarmlar en az 7 gün tutulur."
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary}>
              Tarihçeyi son
            </AppText>
            <TextInput
              defaultValue={cleanDraft.history}
              keyboardType="number-pad"
              style={{
                width: 56,
                minHeight: 38,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                borderRadius: radius.md,
                paddingHorizontal: spacing.sm,
                color: colors.text,
                backgroundColor: colors.surface,
                textAlign: 'center',
              }}
              onChangeText={(text) => setCleanDraft((d) => ({ ...d, history: text }))}
            />
            <AppText variant="small" color={colors.textSecondary}>
              gün tut
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary}>
              Alarmları son
            </AppText>
            <TextInput
              defaultValue={cleanDraft.alerts}
              keyboardType="number-pad"
              style={{
                width: 56,
                minHeight: 38,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
                borderRadius: radius.md,
                paddingHorizontal: spacing.sm,
                color: colors.text,
                backgroundColor: colors.surface,
                textAlign: 'center',
              }}
              onChangeText={(text) => setCleanDraft((d) => ({ ...d, alerts: text }))}
            />
            <AppText variant="small" color={colors.textSecondary}>
              gün tut
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', marginTop: spacing.xs }}>
            <ActionPill
              label={busy === 'clean' ? 'Temizleniyor…' : 'Eski Kayıtları Temizle'}
              icon="trash-outline"
              tone="danger"
              disabled={busy !== null}
              onPress={() => {
                const hd = Math.max(1, Math.min(30, Number(cleanDraft.history) || 3));
                const ad = Math.max(7, Math.min(365, Number(cleanDraft.alerts) || 30));
                const counts = view.housekeeping
                  ? `Şu an ${fmtNumber(Number(view.housekeeping.history_rows))} tarihçe, ` +
                    `${fmtNumber(Number(view.housekeeping.alerts_rows))} alarm, ` +
                    `${fmtNumber(Number(view.housekeeping.platform_mails_rows))} alarm postası kaydı var.\n\n`
                  : '';
                Alert.alert(
                  'Eski kayıtları temizle',
                  `${counts}${hd} günden eski tarihçe, ${ad} günden eski alarm ve sonuçlanmış alarm postaları silinecek. Kuyruktaki postalar silinmez.`,
                  [
                    { text: 'Vazgeç', style: 'cancel' },
                    {
                      text: 'Temizle',
                      style: 'destructive',
                      onPress: () =>
                        run(
                          'clean',
                          () =>
                            adminRpc('admin_platform_health_cleanup', {
                              p_history_days: hd,
                              p_alert_days: ad,
                            }),
                          (res) => {
                            const r = res as {
                              history_deleted?: number;
                              alerts_deleted?: number;
                              mails_deleted?: number;
                            };
                            return `Temizlendi: ${r.history_deleted ?? 0} tarihçe, ${
                              r.alerts_deleted ?? 0
                            } alarm, ${r.mails_deleted ?? 0} e-posta kaydı silindi.`;
                          }
                        ),
                    },
                  ]
                );
              }}
            />
          </View>
          {view.housekeeping ? (
            <AppText variant="caption" color={colors.muted}>
              Kayıt: {fmtNumber(Number(view.housekeeping.history_rows))} tarihçe ·{' '}
              {fmtNumber(Number(view.housekeeping.alerts_rows))} alarm ·{' '}
              {fmtNumber(Number(view.housekeeping.platform_mails_rows))} alarm postası.
            </AppText>
          ) : null}
        </SectionCard>
      </ScrollView>
    </AdminPage>
  );
}
