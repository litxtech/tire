import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc } from '../api';
import { fmtDateTime, shortId } from '../format';
import { useAdminQuery, useDebouncedValue } from '../hooks';
import {
  ActionPill,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Pager,
  SearchField,
  Sheet,
} from '../ui';
import { RowCard } from './common';
import type { AgencyAuditRow, Paged } from './types';

const LIMIT = 50;
const UUID = /^[0-9a-f-]{36}$/i;

export function AuditTab() {
  const [agencyId, setAgencyId] = useState('');
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<AgencyAuditRow | null>(null);
  const debounced = useDebouncedValue(agencyId);

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyAuditRow>>('admin_agency_audit', {
        p_agency_id: UUID.test(debounced.trim()) ? debounced.trim() : null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, offset]
  );
  const query = useAdminQuery(load);

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        <SearchField
          value={agencyId}
          onChangeText={(value) => {
            setAgencyId(value);
            setOffset(0);
          }}
          placeholder="Ajans UUID (isteğe bağlı)"
        />
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock title="Kayıt yok" hint="Bu filtreyle eşleşen denetim kaydı yok." />
        ) : null}
        {query.data?.rows.map((row) => (
          <RowCard
            key={row.id}
            title={row.action}
            subtitle={`${row.entity}${row.entity_id ? ` · ${shortId(row.entity_id)}` : ''} · Ajans ${
              row.agency_id ? shortId(row.agency_id) : '—'
            } · Aktör ${row.actor_id ? shortId(row.actor_id) : 'sistem'} · ${fmtDateTime(row.created_at)}`}
            footer={
              <View style={{ gap: spacing.xs }}>
                {row.reason ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    {row.reason}
                  </AppText>
                ) : null}
                {row.before || row.after ? (
                  <View style={{ flexDirection: 'row' }}>
                    <ActionPill label="Detay" icon="code-outline" tone="neutral" onPress={() => setDetail(row)} />
                  </View>
                ) : null}
              </View>
            }
          />
        ))}
        {query.data ? (
          <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
        {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      </ScrollView>

      <Sheet
        visible={detail !== null}
        title={detail?.action ?? 'Denetim kaydı'}
        subtitle={detail ? `${detail.entity} · ${fmtDateTime(detail.created_at)}` : undefined}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <>
            <View style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md }}>
              <AppText variant="small" selectable>
                {JSON.stringify({ before: detail.before, after: detail.after }, null, 2)}
              </AppText>
            </View>
            <AppText variant="small" color={colors.muted}>
              Ajans {detail.agency_id ?? '—'} · Aktör {detail.actor_id ?? 'sistem'} · Kayıt {detail.id}
            </AppText>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
