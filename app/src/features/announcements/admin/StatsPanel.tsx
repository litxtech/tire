import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { fmtNumber } from '@/features/admin/format';
import { ErrorBlock, InfoBanner, LoadingBlock, SectionCard, SegmentedControl } from '@/features/admin/ui';
import { useAdminQuery } from '@/features/admin/hooks';
import { announcementPushStatus, announcementStats, EVENT_LABELS, PUSH_STATE_LABELS, READ_SOURCE_LABELS } from '../adminApi';

/**
 * 11. bölüm ölçümleri. “Tekil” ve “ham” ayrı sütunlardır: aynı kullanıcı aynı
 * günde beş kez bakarsa unique_user_days 1, raw_hits 5 kalır — yani panelde
 * yapay şişirme yoktur, sunucu bunu app_announcement_events’ten sayar.
 */

const RANGES = [
  { value: '7', label: '7 gün' },
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
];

export function StatsPanel({ id }: { id: string }) {
  const [days, setDays] = useState('30');
  const stats = useAdminQuery(
    useCallback(() => announcementStats(id, Number(days)), [id, days])
  );
  const push = useAdminQuery(useCallback(() => announcementPushStatus(id), [id]));
  // Sabit kopya: daraltma (narrowing) JSX içindeki callback’lere böyle taşınır.
  const pushData = push.data;

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl
        options={RANGES}
        value={days}
        onChange={setDays}
      />

      {stats.loading && !stats.data ? <LoadingBlock label="Ölçümler yükleniyor…" /> : null}
      {stats.error ? <ErrorBlock message={stats.error} onRetry={stats.reload} /> : null}

      {stats.data ? (
        <>
          <SectionCard title="Say sayaçları" subtitle="Tüm zamanlar; olay tablolarından bağımsız toplam sütunlar.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Metric label="Banner gösterimi" value={stats.data.counters.banner_shows} />
              <Metric label="Detay görüntüleme" value={stats.data.counters.detail_views} />
              <Metric label="Alt bağlantı" value={stats.data.counters.link_taps} />
              <Metric label="Metin içi buton" value={stats.data.counters.inline_taps} />
              <Metric label="Okuyan kullanıcı" value={stats.data.counters.readers} />
            </View>
          </SectionCard>

          <SectionCard title="Olaylar" subtitle={`${stats.data.days} günlük pencere`}>
            <Rows
              head={['Olay', 'Tekil (kullanıcı·gün)', 'Ham']}
              rows={stats.data.events.map((event) => [
                EVENT_LABELS[event.event] ?? event.event,
                fmtNumber(event.unique_user_days),
                fmtNumber(event.raw_hits),
              ])}
            />
          </SectionCard>

          <SectionCard title="Günlük dağılım">
            <Rows
              head={['Gün', 'Olay', 'Tekil', 'Ham']}
              rows={stats.data.daily
                .slice(0, 40)
                .map((row) => [row.day, EVENT_LABELS[row.event] ?? row.event, fmtNumber(row.unique_user_days), fmtNumber(row.raw_hits)])}
              empty="Bu aralıkta olay yok."
            />
          </SectionCard>

          <SectionCard title="Buton performansı">
            <Rows
              head={['Çip', 'Tür', 'Hedef', 'Tekil', 'Ham', 'Durum']}
              rows={stats.data.chips.map((chip) => [
                chip.token,
                chip.kind,
                chip.target_key ?? '—',
                fmtNumber(chip.unique_user_days),
                fmtNumber(chip.raw_hits),
                chip.enabled ? 'aktif' : 'kapalı',
              ])}
              empty="Çip tanımlı değil."
            />
          </SectionCard>

          <SectionCard title="Dil ve ülke">
            <Rows
              head={['Dil', 'Tekil']}
              rows={stats.data.locales.map((row) => [row.locale, fmtNumber(row.uniques)])}
              empty="Veri yok."
            />
            <View style={{ height: spacing.sm }} />
            <Rows
              head={['Ülke', 'Tekil']}
              rows={stats.data.countries.map((row) => [row.country, fmtNumber(row.uniques)])}
              empty="Veri yok."
            />
          </SectionCard>

          <SectionCard title="Nereden okundu">
            <Rows
              head={['Kaynak', 'Okuyan']}
              rows={stats.data.readers_by_source.map((row) => [
                READ_SOURCE_LABELS[row.source] ?? row.source,
                fmtNumber(row.readers),
              ])}
              empty="Henüz okuyan yok."
            />
          </SectionCard>
        </>
      ) : null}

      <SectionCard title="Push durumu" subtitle="Kuyruk satırları push_queue’dan, zil satırları notifications’tan sayılır.">
        {push.loading && !push.data ? <LoadingBlock label="Kuyruk yükleniyor…" /> : null}
        {push.error ? <AppText variant="small" color={colors.danger}>{push.error}</AppText> : null}
        {pushData ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {Object.keys(PUSH_STATE_LABELS).map((state) => (
                <Metric key={state} label={PUSH_STATE_LABELS[state]} value={pushData.status[state] ?? 0} />
              ))}
              <Metric label="Hedef kitle" value={pushData.recipients} />
              <Metric label="Zil kaydı" value={pushData.bells} />
              <Metric label="Zilden okuyan" value={pushData.bell_reads} />
            </View>
            {!pushData.push_enabled ? (
              <InfoBanner>Bu duyuru için push kapalı; kuyrukta satır yok. Durum “{pushData.announcement_status}”.</InfoBanner>
            ) : null}
            {pushData.pending > 0 ? (
              <AppText variant="small" color={colors.warning}>
                {fmtNumber(pushData.pending)} satır gönderilmeyi bekliyor; iş 20’şerli gruplarla,
                250′şer 250′şer ilerliyor.
              </AppText>
            ) : null}
          </View>
        ) : null}
      </SectionCard>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '30%',
        minWidth: 96,
        borderRadius: radius.sm,
        backgroundColor: colors.surfaceStrong,
        padding: spacing.md,
        gap: 2,
      }}
    >
      <AppText variant="small" color={colors.textSecondary}>
        {label}
      </AppText>
      <AppText variant="heading">{fmtNumber(value)}</AppText>
    </View>
  );
}

function Rows({ head, rows, empty }: { head: string[]; rows: string[][]; empty?: string }) {
  if (!rows.length) {
    return <AppText variant="small" color={colors.muted}>{empty ?? 'Kayıt yok.'}</AppText>;
  }
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {head.map((title) => (
          <AppText key={title} variant="small" color={colors.muted} style={{ flex: 1 }}>
            {title}
          </AppText>
        ))}
      </View>
      {rows.map((row, index) => (
        <View
          key={`${row.join('-')}-${index}`}
          style={{
            flexDirection: 'row',
            gap: spacing.sm,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
            paddingVertical: 6,
          }}
        >
          {row.map((cell, cellIndex) => (
            <AppText key={`${index}-${cellIndex}`} variant="small" style={{ flex: 1 }} numberOfLines={1}>
              {cell}
            </AppText>
          ))}
        </View>
      ))}
    </View>
  );
}
