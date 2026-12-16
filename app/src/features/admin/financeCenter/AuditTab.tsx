import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { fDate, fText, FieldInput, JsonText, ListRow, RefreshPill, TonePill, type FinanceTabProps } from './common';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, Pager, SearchField, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ACTION_LABEL: Record<string, string> = {
  view_report: 'Rapor görüntüleme',
  generate_report: 'Rapor oluşturma',
  download_report: 'Rapor indirme',
  print_report: 'Rapor yazdırma',
  share_report: 'Rapor paylaşma',
  export_csv: 'CSV dışa aktarma',
  export_xlsx: 'XLSX dışa aktarma',
  view_call_detail: 'Görüşme detayı inceleme',
  view_call_pair: 'İkili görüşme inceleme',
  view_user_finance: 'Kullanıcı finans incelemesi',
  view_agency_finance: 'Ajans finans incelemesi',
  view_finance_center: 'Finansal merkez erişimi',
  view_section: 'Bölüm görüntüleme',
  view_audit: 'Denetim kaydı görüntüleme',
  view_report_archive: 'Rapor arşivi görüntüleme',
  view_ledger: 'Defter görüntüleme',
  view_anomalies: 'Anomali görüntüleme',
  view_reconciliation: 'Mutabakat görüntüleme',
  view_rankings: 'Sıralama görüntüleme',
  view_closure: 'Günlük kapanış görüntüleme',
};

function compactJson(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  try {
    const s = JSON.stringify(value);
    return s.length > 160 ? `${s.slice(0, 160)}…` : s;
  } catch {
    return String(value);
  }
}

export function AuditTab({ state }: FinanceTabProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [actorId, setActorId] = useState('');
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Rec | null>(null);
  const key = JSON.stringify([state.from, state.to, state.timezone, debouncedSearch, action, entity, actorId, offset]);

  const [selfTest, setSelfTest] = useState<Rec | null>(null);
  const [selfTestBusy, setSelfTestBusy] = useState(false);
  const [selfTestError, setSelfTestError] = useState<string | null>(null);

  const q = useAdminQuery(
    useCallback(() => {
      const actor = actorId.trim();
      return fcRpc<Rec>('finance_audit_list', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_search: debouncedSearch.trim() || null,
        p_action: action || null,
        p_actor_id: actor && UUID_RE.test(actor) ? actor : null,
        p_entity: entity.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      });
    }, [key]),
  );

  useEffect(() => {
    logFinanceAction('view_section', 'finance_center', null, { section: 'audit' });
  }, []);

  const rows = (q.data?.rows ?? []) as Rec[];
  const actions = (Array.isArray(q.data?.actions) ? (q.data.actions as unknown[]) : []).map(String);

  const runSelfTest = async () => {
    setSelfTestBusy(true);
    setSelfTestError(null);
    try {
      const res = await fcRpc<Rec>('finance_self_test', {});
      setSelfTest(res);
    } catch (err) {
      setSelfTestError(err instanceof Error ? err.message : 'Finansal öz-test çalıştırılamadı.');
    } finally {
      setSelfTestBusy(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setAction('');
    setEntity('');
    setActorId('');
    setOffset(0);
  };

  const tests = Array.isArray(selfTest?.tests) ? (selfTest.tests as Rec[]) : [];

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Finansal rapor görüntüleme, dışa aktarma, PDF oluşturma/indirme/yazdırma/paylaşma ve hassas kullanıcı/görüşme/ajans incelemeleri bu denetim kaydına yazılır. Kayıtlar değiştirilemez; aktör rolü ve adı her işlemde saklanır.
      </InfoBanner>

      <SearchField value={search} onChangeText={(v) => { setSearch(v); setOffset(0); }} placeholder="Aktör, hedef kullanıcı, işlem veya detay ara…" />

      <ChipBar
        options={[{ value: '', label: 'Tüm işlemler' }, ...actions.map((a) => ({ value: a, label: ACTION_LABEL[a] ?? a }))]}
        value={action}
        onChange={(value) => {
          setAction(value);
          setOffset(0);
        }}
      />
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, minWidth: 140 }}>
          <FieldInput label="Varlık (entity)" value={entity} onChangeText={(v) => { setEntity(v); setOffset(0); }} placeholder="ör. finance_reports" />
        </View>
        <View style={{ flexGrow: 1, minWidth: 140 }}>
          <FieldInput label="Aktör ID (UUID)" value={actorId} onChangeText={(v) => { setActorId(v); setOffset(0); }} placeholder="uuid" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <Button label="Filtreleri temizle" variant="ghost" onPress={resetFilters} disabled={!search && !action && !entity && !actorId} />
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>

      {q.loading && !q.data ? <LoadingBlock label="Denetim kayıtları yükleniyor…" /> : null}
      {q.error && !q.data ? <ErrorBlock message={q.error} onRetry={q.reload} /> : null}

      {q.data ? (
        <>
          <SectionCard>
            {rows.length === 0 ? (
              <EmptyBlock title="Denetim kaydı bulunamadı" hint="Seçili aralık ve filtrelerde finansal işlem kaydı yok." />
            ) : null}
            {rows.map((r) => {
              const act = String(r.action ?? '');
              const details = compactJson(r.details);
              return (
                <ListRow
                  key={String(r.id)}
                  onPress={() => setDetail(r)}
                  title={`${ACTION_LABEL[act] ?? fText(act)} · @${fText(r.actor_username)}`}
                  subtitle={`${fDate(r.created_at)} · ${fText(r.actor_name)} (${fText(r.actor_role)})${r.target_username ? ` · hedef: @${fText(r.target_username)}` : ''}\nVarlık: ${fText(r.entity)}${r.entity_id ? ` · ${String(r.entity_id).slice(0, 14)}` : ''}\n${details}`}
                  right={<TonePill label={fText(r.actor_role)} tone="neutral" />}
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {q.data.range ? (
            <AppText variant="small" color={colors.textSecondary}>
              Aralık: {fText((q.data.range as Rec).from_date)} – {fText((q.data.range as Rec).to_date)} · {(q.data.range as Rec).timezone}
            </AppText>
          ) : null}
          {q.data.note ? (
            <AppText variant="small" color={colors.textSecondary}>{fText(q.data.note)}</AppText>
          ) : null}
        </>
      ) : null}

      <SectionTitle>Finansal öz-test</SectionTitle>
      <SectionCard
        title="Veritabanı bütünlük testleri"
        subtitle="Finansal tabloların değiştirilemezlik, coin/ödeme tutarlılığı ve rapor güvenlik kontrollerini canlı veritabanında doğrular."
      >
        <Button
          label={selfTestBusy ? 'Testler çalışıyor…' : 'Testleri çalıştır'}
          variant="secondary"
          loading={selfTestBusy}
          disabled={selfTestBusy}
          onPress={() => void runSelfTest()}
        />
        {selfTestError ? <InfoBanner tone="danger">{selfTestError}</InfoBanner> : null}
        {selfTest ? (
          <>
            <StatGrid>
              <StatTile
                label="Sonuç"
                value={selfTest.passed ? 'Tümü geçti' : 'Başarısız test var'}
                tone={selfTest.passed ? 'success' : 'danger'}
              />
              <StatTile label="Test sayısı" value={fText(selfTest.test_count)} />
              <StatTile label="Kontrol zamanı" value={fDate(selfTest.checked_at)} />
            </StatGrid>
            {tests.map((t, i) => (
              <ListRow
                key={`${fText(t.name)}-${i}`}
                title={fText(t.name)}
                subtitle={`Beklenen: ${compactJson(t.expected)}\nGerçekleşen: ${compactJson(t.actual)}`}
                right={<TonePill label={t.ok ? 'Geçti' : 'Başarısız'} tone={t.ok ? 'success' : 'danger'} />}
              />
            ))}
          </>
        ) : null}
      </SectionCard>

      <Sheet
        visible={Boolean(detail)}
        title="Denetim kaydı detayı"
        subtitle={detail ? `#${String(detail.id)} · ${fDate(detail.created_at)}` : undefined}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <>
            <ListRow
              title={ACTION_LABEL[String(detail.action)] ?? fText(detail.action)}
              subtitle={`${fText(detail.actor_name)} · @${fText(detail.actor_username)} · ${fText(detail.actor_role)}\nAktör ID: ${fText(detail.actor_id)}\nHedef: ${detail.target_username ? `@${fText(detail.target_username)}` : '—'} · ${fText(detail.target_user_id)}\nVarlık: ${fText(detail.entity)} · ${fText(detail.entity_id)}`}
            />
            <SectionCard title="Detaylar (details)">
              <JsonText value={detail.details} />
            </SectionCard>
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
