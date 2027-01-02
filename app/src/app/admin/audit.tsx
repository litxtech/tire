import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { adminRpc, type AuditRow, type FinanceAuditRow, type Paged } from '@/features/admin/api';
import {
  auditActionLabel,
  auditChanges,
  auditDetailRows,
  auditEntityLabel,
} from '@/features/admin/auditLabels';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { adminRole } from '@/features/admin/labels';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'admin', label: 'Yönetici İşlemleri' },
  { key: 'finance', label: 'Finans Hareketleri' },
];

export default function AdminAuditScreen() {
  const [rawTab, setTab] = useState('admin');
  const canTab = useAdminTabGate('admin_audit');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader
        title="İşlem Geçmişi"
        subtitle="Kim, ne zaman, neyi değiştirdi? Kayıtlar silinemez."
      />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <InfoBanner>
        Her kart bir işlemi Türkçe özetler. “Ne değişti?” bölümü eski ve yeni değerleri
        yan yana gösterir; teknik kayıt yalnızca gerektiğinde açılır.
      </InfoBanner>
      <View style={{ flex: 1 }}>{tab === 'admin' ? <Audit /> : <FinanceAudit />}</View>
    </AdminPage>
  );
}

function RawDetails({ value }: { value: unknown }) {
  const [open, setOpen] = useState(false);
  if (value === null || value === undefined) return null;
  return (
    <View>
      <Pressable onPress={() => setOpen((prev) => !prev)} hitSlop={8}>
        <AppText variant="caption" color={colors.accent}>
          {open ? 'Ham kaydı gizle' : 'Ham kaydı göster (teknik)'}
        </AppText>
      </Pressable>
      {open ? (
        <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.xs }}>
          {JSON.stringify(value, null, 2)}
        </AppText>
      ) : null}
    </View>
  );
}

function ChangeValue({ before, after }: { before: string; after: string }) {
  return (
    <AppText variant="caption" style={{ textAlign: 'right' }}>
      <AppText variant="caption" color={colors.muted}>
        {before}
      </AppText>
      {'  →  '}
      <AppText variant="caption" style={{ fontWeight: '600' }}>
        {after}
      </AppText>
    </AppText>
  );
}

function Audit() {
  const { has } = useAdmin();
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(action);
  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<AuditRow>>('admin_list_audit', {
          p_action: debounced.trim() || null,
          p_limit: 25,
          p_offset: offset,
        }),
      [debounced, offset]
    )
  );

  if (!has('audit.view')) return <InfoBanner>Denetim kaydı için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField value={action} onChangeText={(value) => { setAction(value); setOffset(0); }} placeholder="İşlem kodunda ara (örn. user_status_changed)" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Kayıt yok" /> : null}
        {query.data?.rows.map((row) => {
          const changes = auditChanges(row.before_data, row.after_data).filter((change) => change.changed);
          return (
            <SectionCard
              key={row.id}
              title={auditActionLabel(row.action)}
              subtitle={`${row.actor_username ? `@${row.actor_username}` : 'Sistem'} · ${auditEntityLabel(row.entity)}${row.entity_id ? ` · ${shortId(row.entity_id)}` : ''} · ${fmtDateTime(row.created_at)}`}
              right={row.actor_role ? <StatusBadge label={adminRole(row.actor_role).label} tone={adminRole(row.actor_role).tone} /> : undefined}
            >
              {row.reason ? <AppText variant="small" color={colors.textSecondary}>Gerekçe: {row.reason}</AppText> : null}
              <AppText variant="small" style={{ fontWeight: '600' }}>Ne değişti?</AppText>
              {changes.length > 0 ? (
                <KeyValueList
                  rows={changes.map((change) => ({
                    label: change.label,
                    value: <ChangeValue before={change.before} after={change.after} />,
                  }))}
                />
              ) : (
                <AppText variant="small" color={colors.muted}>Kaydedilmiş bir alan değişikliği yok.</AppText>
              )}
              {row.ip ? <AppText variant="small" color={colors.muted}>IP: {row.ip}</AppText> : null}
              <AppText variant="caption" color={colors.muted}>Teknik kod: {row.action}</AppText>
              <RawDetails value={{ before: row.before_data, after: row.after_data }} />
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
    </View>
  );
}

function FinanceAudit() {
  const { has } = useAdmin();
  const [offset, setOffset] = useState(0);
  const query = useAdminQuery(
    useCallback(() => adminRpc<Paged<FinanceAuditRow>>('admin_list_finance_audit', { p_limit: 25, p_offset: offset }), [offset])
  );

  if (!has('finance.view')) return <InfoBanner>Finans hareketleri için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Finans hareketi yok" /> : null}
        {query.data?.rows.map((row) => {
          const details = auditDetailRows(row.details);
          return (
            <SectionCard
              key={row.id}
              title={auditActionLabel(row.action)}
              subtitle={`${row.actor_username ? `@${row.actor_username}` : 'Sistem'}${row.target_username ? ` → @${row.target_username}` : ''} · ${fmtDateTime(row.created_at)}`}
            >
              {details.length > 0 ? <KeyValueList rows={details} /> : null}
              <AppText variant="small" color={colors.muted}>
                {auditEntityLabel(row.entity)}
                {row.entity_id ? ` · ${shortId(row.entity_id)}` : ''}
              </AppText>
              <AppText variant="caption" color={colors.muted}>Teknik kod: {row.action}</AppText>
              <RawDetails value={row.details} />
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
    </View>
  );
}
