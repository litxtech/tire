import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { FastcoinInboxRow } from '@/features/sellers/components/FastcoinInboxRow';
import {
  SELLER_INBOX_SCOPES,
  sellerPeerName,
  type SellerInboxEntry,
  type SellerInboxScope,
} from '@/features/sellers/team';
import {
  useFastcoinFocusRefresh,
  useFastcoinInboxFeed,
  useFastcoinSellers,
} from '@/features/sellers/useFastcoinTeam';
import { useI18n, type TranslationKey } from '@/i18n';

const SCOPE_LABEL: Record<SellerInboxScope, TranslationKey> = {
  inbox: 'fastcoin.team.scope.inbox',
  all: 'fastcoin.team.scope.all',
  unread: 'fastcoin.team.scope.unread',
  waiting: 'fastcoin.team.scope.waiting',
  orders: 'fastcoin.team.scope.orders',
};

/**
 * Fastcoin (yetkili satıcı) ekip gelen kutusu: ekibe eklenen hesapların
 * satıcı hesabına gelen tüm sohbetleri kapsam ve arama ile listeler.
 */
export default function FastcoinInboxScreen() {
  return (
    <FeatureGuard feature="fastcoin.inbox" fallback="/messages">
      <FastcoinInboxScreenInner />
    </FeatureGuard>
  );
}

function FastcoinInboxScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const {
    sellers,
    loading: sellersLoading,
    error: sellersError,
    reload: reloadSellers,
  } = useFastcoinSellers();
  const [sellerFilter, setSellerFilter] = useState<string>('all');
  const [scope, setScope] = useState<SellerInboxScope>('inbox');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return undefined;
    const timer = setTimeout(() => setSearch(trimmed), 350);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  const effectiveFilter =
    sellerFilter === 'all' || !sellers.some((seller) => seller.id === sellerFilter)
      ? 'all'
      : sellerFilter;
  const selectedSellers = useMemo(
    () =>
      effectiveFilter === 'all'
        ? sellers
        : sellers.filter((seller) => seller.id === effectiveFilter),
    [sellers, effectiveFilter]
  );

  const feed = useFastcoinInboxFeed({
    sellers: selectedSellers,
    sellersLoading,
    scope,
    search,
    pageSize: 25,
  });
  useFastcoinFocusRefresh(feed.reload, sellers.length > 0, 20_000);

  const multiSeller = sellers.length > 1;
  const subtitle =
    sellers.length > 0
      ? t('fastcoin.team.inboxSubtitle')
      : t('fastcoin.team.inboxTitleHint');

  const openEntry = (entry: SellerInboxEntry) => {
    router.push({
      pathname: '/fastcoin/[sellerId]/[conversationId]',
      params: {
        sellerId: entry.sellerId,
        conversationId: entry.conversationId,
        sellerName: entry.sellerName,
        peerName: sellerPeerName(entry),
      },
    });
  };

  const listHeader = (
    <View>
      {multiSeller ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.xs }}
        >
          {[{ id: 'all', displayName: t('fastcoin.team.allSellers') }, ...sellers].map(
            (option) => {
              const active = effectiveFilter === option.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSellerFilter(option.id)}
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: 6,
                    borderRadius: radius.full,
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.border,
                  }}
                >
                  <AppText
                    variant="caption"
                    color={active ? colors.onPrimary : colors.textSecondary}
                    style={{ fontWeight: active ? '700' : '500' }}
                  >
                    {option.displayName}
                  </AppText>
                </Pressable>
              );
            }
          )}
        </ScrollView>
      ) : null}

      <Input
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('fastcoin.team.searchPlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ height: 44, marginTop: spacing.sm }}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.sm }}
      >
        {SELLER_INBOX_SCOPES.map((option) => {
          const active = scope === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setScope(option)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: spacing.md,
                paddingVertical: 6,
                borderRadius: radius.full,
                backgroundColor: active ? colors.accentSoft : colors.surface,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.border,
              }}
            >
              {option === 'unread' ? (
                <Ionicons
                  name="mail-unread-outline"
                  size={13}
                  color={active ? colors.accent : colors.muted}
                />
              ) : option === 'waiting' ? (
                <Ionicons
                  name="time-outline"
                  size={13}
                  color={active ? colors.accent : colors.muted}
                />
              ) : option === 'orders' ? (
                <Ionicons
                  name="cart-outline"
                  size={13}
                  color={active ? colors.accent : colors.muted}
                />
              ) : null}
              <AppText
                variant="caption"
                color={active ? colors.accent : colors.textSecondary}
                style={{ fontWeight: active ? '700' : '500' }}
              >
                {t(SCOPE_LABEL[option])}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const listEmpty = () => {
    if (sellersLoading || feed.loading) {
      return (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      );
    }
    if (sellersError && sellers.length === 0) {
      return (
        <View style={{ paddingVertical: spacing.xl, gap: spacing.md }}>
          <Notice tone="error" message={sellersError} />
          <Pressable
            accessibilityRole="button"
            onPress={reloadSellers}
            style={{
              alignSelf: 'center',
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: colors.primary,
            }}
          >
            <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '600' }}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      );
    }
    if (sellers.length === 0) {
      return (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="flash-outline" size={26} color={colors.muted} />
          </View>
          <AppText variant="body" color={colors.text} style={{ fontWeight: '600' }}>
            {t('fastcoin.team.noAccessTitle')}
          </AppText>
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}>
            {t('fastcoin.team.noAccessBody')}
          </AppText>
        </View>
      );
    }
    if (feed.error) {
      return (
        <View style={{ paddingVertical: spacing.xl, gap: spacing.md }}>
          <Notice tone="error" message={feed.error} />
          <Pressable
            accessibilityRole="button"
            onPress={() => void feed.reload(false)}
            style={{
              alignSelf: 'center',
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: colors.primary,
            }}
          >
            <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '600' }}>
              {t('common.retry')}
            </AppText>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={search ? 'search-outline' : 'chatbubble-ellipses-outline'}
            size={26}
            color={colors.muted}
          />
        </View>
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {search ? t('fastcoin.team.emptySearch') : t('fastcoin.team.empty')}
        </AppText>
        {!search ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}>
            {t('fastcoin.team.emptyHint')}
          </AppText>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('fastcoin.team.inboxTitle')}
          subtitle={subtitle}
          fallbackHref="/(tabs)/messages"
        />
      </View>
      <FlatList
        data={sellers.length > 0 ? feed.items : []}
        keyExtractor={(item) => `${item.sellerId}:${item.conversationId}`}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: spacing.xxl,
          flexGrow: 1,
        }}
        ListHeaderComponent={sellers.length > 0 ? listHeader : undefined}
        renderItem={({ item }) => (
          <FastcoinInboxRow
            entry={item}
            onPress={openEntry}
            showSeller={multiSeller && effectiveFilter === 'all'}
          />
        )}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={
          feed.items.length > 0 && feed.hasMore ? (
            <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
              {feed.loading ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={feed.loadMore}
                  style={{
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                    {t('fastcoin.team.loadMore')}
                  </AppText>
                </Pressable>
              )}
            </View>
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={feed.refreshing}
            onRefresh={() => void feed.reload(false)}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        onEndReached={() => {
          if (feed.hasMore) feed.loadMore();
        }}
        onEndReachedThreshold={0.3}
      />
    </SafeAreaView>
  );
}
