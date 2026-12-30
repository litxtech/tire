import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { fmtDateTime, fmtMoney, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { ACCOUNT_STATUS_OPTIONS, accountStatus } from '@/features/admin/labels';
import { WALLET_SORT_OPTIONS, fetchWalletBalances } from '@/features/admin/walletCoins';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

const LIMIT = 50;
const POLL_MS = 10_000;

const STATUS_OPTIONS = [{ value: '', label: 'Tümü' }, ...ACCOUNT_STATUS_OPTIONS];
const SORT_OPTIONS = WALLET_SORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }));

export default function AdminWalletCoinsScreen() {
  const { has } = useAdmin();
  const router = useRouter();
  const canView = has('users.view') && has('finance.view');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<string>('coins_desc');
  const [onlyPositive, setOnlyPositive] = useState(true);
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);
  const debouncedCountry = useDebouncedValue(country);

  const load = useCallback(
    () =>
      fetchWalletBalances({
        search: debouncedSearch,
        country: debouncedCountry,
        status,
        onlyPositive,
        sort,
        limit: LIMIT,
        offset,
      }),
    [debouncedSearch, debouncedCountry, status, onlyPositive, sort, offset],
  );
  const query = useAdminQuery(load, canView);

  // 10 sn'de bir sessiz yenileme: yalnızca ekran odakta ve uygulama ön plandayken.
  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  }, [query.reload]);
  useFocusEffect(
    useCallback(() => {
      if (!canView) return undefined;
      const tick = () => {
        if (AppState.currentState !== 'active') return;
        reloadRef.current();
      };
      const timer = setInterval(tick, POLL_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        reloadRef.current();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [canView]),
  );

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Güncel Cüzdan Coin" />
        <InfoBanner tone="warning">Bu ekranı görüntüleme yetkiniz yok (users.view + finance.view gerekir).</InfoBanner>
      </AdminPage>
    );
  }

  const data = query.data;
  const stats = data?.stats;

  return (
    <AdminPage>
      <AdminHeader
        title="Güncel Cüzdan Coin"
        subtitle="Anlık bakiye sıralaması · kullanıcı bazında coin kaynağı"
        fallbackHref="/admin"
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
      >
        <View style={{ gap: spacing.sm }}>
          <SearchField
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setOffset(0);
            }}
            placeholder="Kullanıcı adı, görünen ad veya ID"
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Input
                label="Ülke kodu"
                value={country}
                onChangeText={(value) => {
                  setCountry(value);
                  setOffset(0);
                }}
                placeholder="TR"
                autoCapitalize="characters"
                maxLength={2}
              />
            </View>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Switch
                value={onlyPositive}
                onValueChange={(value) => {
                  setOnlyPositive(value);
                  setOffset(0);
                }}
                trackColor={{ true: colors.accent }}
              />
              <AppText variant="caption" color={colors.textSecondary}>
                Sadece pozitif bakiye
              </AppText>
            </View>
          </View>
          <ChipBar
            options={STATUS_OPTIONS}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setOffset(0);
            }}
            scroll
          />
          <ChipBar
            options={SORT_OPTIONS}
            value={sort}
            onChange={(value) => {
              setSort(value);
              setOffset(0);
            }}
            scroll
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Son güncelleme: {data ? fmtDateTime(data.generated_at) : '—'} · otomatik 10 sn
          </AppText>
          <ActionPill
            label={query.loading ? 'Yenileniyor…' : 'Yenile'}
            icon="refresh"
            tone="neutral"
            disabled={query.loading}
            onPress={query.reload}
          />
        </View>

        {query.loading && !data ? (
          <LoadingBlock />
        ) : query.error && !data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : data ? (
          <>
            <StatGrid>
              <StatTile label="Sıralamadaki kullanıcı" value={fmtNumber(stats?.total_count)} hint={`${fmtNumber(stats?.positive_count)} pozitif bakiye`} />
              <StatTile label="Dolaşımdaki coin" value={fmtNumber(stats?.coins_in_circulation)} tone="accent" />
              <StatTile label="Satın alınan toplam" value={fmtNumber(stats?.purchased_total)} />
              <StatTile label="Bonus toplam" value={fmtNumber(stats?.bonus_total)} />
              <StatTile label="Ömür boyu harcanan" value={fmtNumber(stats?.lifetime_spent_total)} />
              <StatTile label="En yüksek bakiye" value={fmtNumber(stats?.top_balance)} tone="success" />
            </StatGrid>

            <SectionTitle
              right={
                data.rows.length > 0 ? (
                  <AppText variant="small" color={colors.muted}>
                    {fmtNumber(data.offset + 1)}–{fmtNumber(data.offset + data.rows.length)} / {fmtNumber(stats?.total_count)}
                  </AppText>
                ) : null
              }
            >
              Sıralama
            </SectionTitle>

            {data.rows.length === 0 ? (
              <EmptyBlock title="Eşleşen kullanıcı yok" hint="Filtreleri gevşetip yeniden deneyin." />
            ) : (
              data.rows.map((row, index) => {
                const acc = accountStatus(row.account_status);
                return (
                  <SectionCard key={`${row.user_id}-${index}`}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({
                          pathname: '/admin/wallet-coins/[user_id]',
                          params: { user_id: row.user_id },
                        })
                      }
                      style={({ pressed }) => [
                        { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
                        pressed ? { opacity: 0.7 } : null,
                      ]}
                    >
                      <AppText variant="caption" color={colors.muted} style={{ width: 34 }}>
                        #{fmtNumber(row.rank)}
                      </AppText>
                      <View>
                        <Avatar uri={row.avatar_url} name={row.display_name ?? row.username} userId={row.user_id} size={40} />
                        <View
                          style={{
                            position: 'absolute',
                            right: -1,
                            bottom: -1,
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            borderWidth: 2,
                            borderColor: colors.background,
                            backgroundColor: row.online ? colors.success : colors.muted,
                          }}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                          @{row.username}
                        </AppText>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                          <Badge label={acc.label} tone={acc.tone} />
                          {row.country_code ? <Badge label={row.country_code.toUpperCase()} tone="neutral" /> : null}
                          <AppText variant="small" color={colors.muted}>
                            {row.online ? 'çevrimiçi' : shortId(row.user_id)}
                          </AppText>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <AppText variant="title" color={colors.accent}>
                          {fmtNumber(row.total_coins)}
                        </AppText>
                        <Ionicons name="wallet-outline" size={16} color={colors.muted} />
                      </View>
                    </Pressable>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                      <Badge label={`Satın alınan ${fmtNumber(row.purchased_coins)}`} tone="neutral" />
                      <Badge label={`Bonus ${fmtNumber(row.bonus_coins)}`} tone="neutral" />
                      <Badge label={`Harcanan ${fmtNumber(row.lifetime_spent_coins)}`} tone="neutral" />
                      <Badge
                        label={`Kazanç ${fmtMoney(row.earnings_available_minor, row.earnings_currency ?? 'USD')}`}
                        tone="success"
                      />
                    </View>
                    <AppText variant="small" color={colors.textSecondary}>
                      Cüzdan güncelleme: {row.wallet_updated_at ? fmtDateTime(row.wallet_updated_at) : '—'}
                    </AppText>
                    <ActionPill
                      label="Coin kaynağı"
                      icon="search"
                      tone="accent"
                      onPress={() =>
                        router.push({
                          pathname: '/admin/wallet-coins/[user_id]',
                          params: { user_id: row.user_id },
                        })
                      }
                    />
                  </SectionCard>
                );
              })
            )}

            <Pager
              total={stats?.total_count ?? 0}
              limit={data.limit}
              offset={data.offset}
              onChange={setOffset}
            />
            {query.error ? <InfoBanner tone="danger">{query.error}</InfoBanner> : null}
          </>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
