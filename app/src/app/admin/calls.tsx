import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing, themedStyles } from '@/constants/theme';
import { adminRpc, type CallDetail, type CallRow, type Paged } from '@/features/admin/api';
import { fmtCoins, fmtDateTime, fmtDuration, fmtMoney, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { CALL_STATUS_OPTIONS, callStatus } from '@/features/admin/labels';
import {
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

export default function AdminCallsScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<Paged<CallRow>>('admin_list_calls', {
        p_search: debounced || null,
        p_status: status || null,
        p_limit: 25,
        p_offset: offset,
      }),
    [debounced, status, offset]
  );
  const query = useAdminQuery(load);

  return (
    <AdminPage>
      <AdminHeader title="Görüşmeler" subtitle="Arama, süre ve faturalama kayıtları" />
      <InfoBanner tone="info">
        Kaydedilen görüntülü görüşme dosyaları yalnızca seçili kullanıcılar için “Görüşme
        Kayıtları” ekranında izlenir ve indirilir.
      </InfoBanner>
      <View style={{ gap: spacing.sm }}>
        <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı, oda veya görüşme no" />
        <ChipBar
          options={[{ value: '', label: 'Tümü' }, ...CALL_STATUS_OPTIONS]}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Görüşme bulunamadı" /> : null}
        {query.data?.rows.map((row) => {
          const meta = callStatus(row.status);
          return (
            <Pressable key={row.id} accessibilityRole="button" onPress={() => setSelected(row.id)}>
              <SectionCard
                title={`@${row.caller_username} → @${row.callee_username}`}
                subtitle={`${fmtDateTime(row.created_at)} · ${shortId(row.id)}`}
                right={<StatusBadge label={meta.label} tone={meta.tone} />}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {fmtDuration(row.duration_seconds)} · {fmtCoins(row.charged_coins ?? 0)} coin
                  </AppText>
                  <View style={{ flex: 1 }} />
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </View>
              </SectionCard>
            </Pressable>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
      {selected ? <CallDetailSheet callId={selected} onClose={() => setSelected(null)} /> : null}
    </AdminPage>
  );
}

function CallDetailSheet({ callId, onClose }: { callId: string; onClose: () => void }) {
  const router = useRouter();
  const load = useCallback(() => adminRpc<CallDetail>('admin_get_call', { p_call_id: callId }), [callId]);
  const query = useAdminQuery(load);
  const call = query.data;
  return (
    <Sheet visible title="Görüşme detayı" subtitle={shortId(callId)} onClose={onClose}>
      {query.loading && !call ? <LoadingBlock /> : null}
      {query.error && !call ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {call ? (
        <>
          <SectionCard title={`@${call.caller_username} → @${call.callee_username}`}>
            <KeyValueList
              rows={[
                { label: 'Durum', value: <StatusBadge label={callStatus(call.status).label} tone={callStatus(call.status).tone} /> },
                { label: 'Oda', value: call.room_name },
                { label: 'Başlangıç', value: fmtDateTime(call.created_at) },
                { label: 'Yanıt', value: fmtDateTime(call.answered_at) },
                { label: 'Bitiş', value: fmtDateTime(call.ended_at) },
                { label: 'Süre', value: fmtDuration(call.duration_seconds) },
                { label: 'Bitiş nedeni', value: call.end_reason ?? '—' },
                { label: 'Faturalama', value: call.billing_status },
                { label: 'Ücretlendirilen süre', value: fmtDuration(call.billed_seconds) },
                { label: 'Tahsil edilen', value: `${fmtCoins(call.charged_coins ?? 0)} coin` },
                { label: 'Hesaplanan', value: `${fmtCoins(call.computed_coins ?? 0)} coin` },
                { label: 'Eksik kalan', value: `${fmtCoins(call.shortfall_coins ?? 0)} coin` },
                { label: 'Bonus harcama', value: `${fmtCoins(call.bonus_coins_spent ?? 0)} coin` },
                { label: 'Net kazanç', value: call.net_minor !== null ? fmtMoney(call.net_minor) : `${fmtCoins(call.net_coins ?? 0)} coin` },
                { label: 'Komisyon', value: call.commission_minor !== null ? fmtMoney(call.commission_minor) : `${fmtCoins(call.commission_coins ?? 0)} coin` },
              ]}
            />
          </SectionCard>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                router.push(`/admin/users/${call.caller_id}`);
              }}
              style={styles.link}
            >
              <AppText variant="caption" color={colors.accent}>Arayanı aç</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                router.push(`/admin/users/${call.callee_id}`);
              }}
              style={styles.link}
            >
              <AppText variant="caption" color={colors.accent}>Arananı aç</AppText>
            </Pressable>
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  link: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
}));
