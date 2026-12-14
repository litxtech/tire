import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, spacing } from '@/constants/theme';
import { adminRpc, type Paged, type UserRow } from '@/features/admin/api';
import { fmtDate, fmtRelative, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { ACCOUNT_STATUS_OPTIONS, accountStatus, kycStatus } from '@/features/admin/labels';
import {
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Pager,
  SearchField,
} from '@/features/admin/ui';

const LIMIT = 25;

const STATUS_OPTIONS = [{ value: '', label: 'Tümü' }, ...ACCOUNT_STATUS_OPTIONS];

export default function AdminUsersScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<Paged<UserRow>>('admin_list_users', {
        p_search: debounced || null,
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, offset]
  );
  const { data, loading, error, reload } = useAdminQuery(load);

  return (
    <AdminPage>
      <FlatList
        data={data?.rows ?? []}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <AdminHeader title="Kullanıcılar" subtitle="Ara, filtrele ve hesap detayına geç." />
            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Kullanıcı adı, e-posta veya ID ara"
            />
            <ChipBar
              options={STATUS_OPTIONS}
              value={status}
              onChange={(value) => {
                setStatus(value);
                setOffset(0);
              }}
            />
            {loading && !data ? <LoadingBlock label="Kullanıcılar yükleniyor…" /> : null}
            {error ? <ErrorBlock message={error} onRetry={reload} /> : null}
          </View>
        }
        renderItem={({ item }) => {
          const acc = accountStatus(item.status);
          const kyc = kycStatus(item.kyc_status);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/admin/users/${item.id}`)}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingVertical: spacing.md,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                },
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <View>
                <Avatar uri={item.avatar_url} name={item.username} userId={item.id} size={44} />
                <View
                  style={{
                    position: 'absolute',
                    right: -1,
                    bottom: -1,
                    width: 11,
                    height: 11,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: colors.background,
                    backgroundColor: item.online ? colors.success : colors.muted,
                  }}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                    @{item.username}
                  </AppText>
                  {item.admin_role ? <Badge label="ADMIN" tone="accent" /> : null}
                </View>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {item.email ?? 'E-posta gizli'} · {shortId(item.id)}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <Badge label={acc.label} tone={acc.tone} />
                  <Badge label={`KYC: ${kyc.label}`} tone={kyc.tone} />
                  <AppText variant="small" color={colors.muted}>
                    {item.online ? 'çevrimiçi' : fmtRelative(item.last_seen_at)}
                  </AppText>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                <AppText variant="small" color={colors.muted}>
                  {fmtDate(item.created_at)}
                </AppText>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          !loading && !error && data ? (
            <EmptyBlock title="Kullanıcı bulunamadı" hint="Arama veya filtreleri değiştirerek tekrar deneyin." />
          ) : undefined
        }
        ListFooterComponent={
          data ? (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          ) : undefined
        }
      />
    </AdminPage>
  );
}
