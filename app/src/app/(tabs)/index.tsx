import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { flagEmoji } from '@/features/countries/helpers';
import { fetchDiscoverUsers } from '@/features/discover/api';
import { DiscoverCard } from '@/features/discover/components/DiscoverCard';
import { DiscoverFiltersModal } from '@/features/discover/components/DiscoverFiltersModal';
import {
  DISCOVER_PAGE_SIZE,
  MAX_PRICE_PER_MINUTE,
  MIN_PRICE_PER_MINUTE,
} from '@/features/discover/constants';
import type { DiscoverFilters, DiscoverUser } from '@/features/discover/types';
import { fetchMyLocation, fetchNearbyUsers, setMyLocation as saveMyLocation } from '@/features/maps/api';
import {
  LocationPickerModal,
  type LocationPickerResult,
} from '@/features/maps/components/LocationPickerModal';
import { MapboxView, type MapMarker } from '@/features/maps/components/MapboxView';
import type { MyLocation, NearbyUser } from '@/features/maps/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const DEFAULT_FILTERS: DiscoverFilters = {
  countryCodes: [],
  onlineOnly: false,
  minPrice: MIN_PRICE_PER_MINUTE,
  maxPrice: MAX_PRICE_PER_MINUTE,
  search: '',
};

interface DiscoverRowProps {
  item: DiscoverUser[];
  onOpen: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
}

function DiscoverRow({ item, onOpen, onCall }: DiscoverRowProps) {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      {item.map((user) => (
        <DiscoverCard
          key={user.id}
          user={user}
          onPress={() => onOpen(user)}
          onCall={() => onCall(user)}
        />
      ))}
      {item.length === 1 ? (
        <View
          style={{
            flex: 1,
            minHeight: 180,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.borderStrong,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            padding: spacing.md,
          }}
        >
          <Ionicons name="sparkles-outline" size={20} color={colors.muted} />
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('discover.paneEnd')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function DiscoverSkeleton() {
  return (
    <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: spacing.md }}>
          {[0, 1].map((column) => (
            <View
              key={column}
              style={{ flex: 1, height: 260, borderRadius: radius.lg, backgroundColor: colors.surface }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export default function ExploreScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { startCall } = useCall();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<DiscoverFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [myLocation, setMyLocation] = useState<MyLocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [nearby, setNearby] = useState<NearbyUser[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<TranslationKey | null>(null);
  const [nearbyReload, setNearbyReload] = useState(0);

  const [users, setUsers] = useState<DiscoverUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [moreError, setMoreError] = useState<TranslationKey | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const requestRef = useRef(0);
  const usersRef = useRef<DiscoverUser[]>([]);
  const firstFocusRef = useRef(true);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    fetchMyLocation()
      .then((next) => {
        if (active) setMyLocation(next);
      })
      .catch(() => {
        if (active) setMyLocation({ point: null, label: null, share: false, updatedAt: null });
      })
      .finally(() => {
        if (active) setLocationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    if (viewMode !== 'map' || !user || !myLocation?.point) return;
    let active = true;
    fetchNearbyUsers(50, 50)
      .then((rows) => {
        if (active) {
          setNearby(rows);
          setNearbyError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setNearby([]);
        setNearbyError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
      })
      .finally(() => {
        if (active) setNearbyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [viewMode, user, myLocation, nearbyReload]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setUsers([]);
      setHasMore(false);
      setError(null);
      setLoading(false);
      return;
    }

    let active = true;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    setMoreError(null);

    fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, 0)
      .then((rows) => {
        if (!active || requestId !== requestRef.current) return;
        setUsers(rows);
        setHasMore(rows.length === DISCOVER_PAGE_SIZE);
      })
      .catch((err) => {
        if (!active || requestId !== requestRef.current) return;
        setUsers([]);
        setHasMore(false);
        setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
      })
      .finally(() => {
        if (active && requestId === requestRef.current) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, filters, debouncedSearch]);

  const handleRefresh = useCallback(async () => {
    if (!user) return;
    const requestId = ++requestRef.current;
    setRefreshing(true);
    setMoreError(null);
    try {
      const rows = await fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, 0);
      if (requestId !== requestRef.current) return;
      setUsers(rows);
      setHasMore(rows.length === DISCOVER_PAGE_SIZE);
      setError(null);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setRefreshing(false);
    }
  }, [user, filters, debouncedSearch]);

  const handleLoadMore = useCallback(async () => {
    if (!user || loading || loadingMore || refreshing || !hasMore) return;
    const requestId = requestRef.current;
    setLoadingMore(true);
    setMoreError(null);
    const offset = usersRef.current.length;
    try {
      const rows = await fetchDiscoverUsers({ ...filters, search: debouncedSearch }, DISCOVER_PAGE_SIZE, offset);
      if (requestId !== requestRef.current) return;
      setUsers((prev) => {
        const existing = new Set(prev.map((entry) => entry.id));
        return [...prev, ...rows.filter((entry) => !existing.has(entry.id))];
      });
      setHasMore(rows.length === DISCOVER_PAGE_SIZE);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setMoreError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoadingMore(false);
    }
  }, [user, loading, loadingMore, refreshing, hasMore, filters, debouncedSearch]);

  const refreshRef = useRef(handleRefresh);
  useEffect(() => {
    refreshRef.current = handleRefresh;
  }, [handleRefresh]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return;
      }
      void refreshRef.current();
      fetchMyLocation()
        .then(setMyLocation)
        .catch(() => undefined);
    }, [user])
  );

  const handleOpenProfile = useCallback(
    (target: DiscoverUser) => {
      router.push(`/u/${target.username}`);
    },
    [router]
  );

  const handleCall = useCallback(
    (target: DiscoverUser) => {
      startCall(target.id).catch((error) => {
        Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
      });
    },
    [startCall, t]
  );

  const rows = useMemo(() => {
    const grouped: DiscoverUser[][] = [];
    for (let index = 0; index < users.length; index += 2) {
      grouped.push(users.slice(index, index + 2));
    }
    return grouped;
  }, [users]);

  const mapMarkers = useMemo<MapMarker[]>(() => {
    if (!myLocation?.point) return [];
    const result: MapMarker[] = [
      { id: 'me', point: myLocation.point, title: '•', kind: 'me' },
    ];
    for (const person of nearby) {
      result.push({
        id: person.id,
        point: person.approximatePoint,
        title: person.firstName || person.username,
        kind: 'peer',
      });
    }
    return result;
  }, [myLocation, nearby]);

  const handleMarkerPress = useCallback(
    (id: string) => {
      if (id === 'me') return;
      const target = nearby.find((entry) => entry.id === id);
      if (target) router.push(`/u/${target.username}`);
    },
    [nearby, router]
  );

  function openMapMode() {
    if (viewMode !== 'map') setNearbyLoading(true);
    setViewMode('map');
  }

  async function handleSetLocation(result: LocationPickerResult) {
    await saveMyLocation(result.point, result.label, result.share);
    setNearbyLoading(true);
    setMyLocation({
      point: result.point,
      label: result.label,
      share: result.share,
      updatedAt: new Date().toISOString(),
    });
  }

  const activeFilterCount =
    filters.countryCodes.length +
    (filters.onlineOnly ? 1 : 0) +
    (filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE ? 1 : 0);

  const modalFilters = useMemo(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch]
  );

  const handleApplyFilters = (next: DiscoverFilters) => {
    setFilters({ ...next, search: '' });
    setFiltersOpen(false);
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
        <AppText variant="caption" color={colors.muted}>
          {t('common.loading')}
        </AppText>
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <PageHeader title={t('discover.title')} subtitle={t('discover.subtitle')} />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            paddingBottom: spacing.xxl,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: spacing.sm,
            }}
          >
            <Ionicons name="compass-outline" size={30} color={colors.muted} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('discover.signInTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 280 }}>
            {t('discover.signInBody')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <Button label={t('profile.signIn')} onPress={() => router.push('/login')} />
            <Button
              label={t('profile.createAccount')}
              variant="secondary"
              onPress={() => router.push('/register')}
            />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <PageHeader
          title={t('discover.title')}
          subtitle={t('discover.subtitle')}
          right={viewMode === 'list' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('discover.filters')}
              hitSlop={8}
              onPress={() => setFiltersOpen(true)}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: activeFilterCount > 0 ? colors.accent : colors.border,
                backgroundColor: activeFilterCount > 0 ? colors.accentSoft : colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name="options-outline"
                size={20}
                color={activeFilterCount > 0 ? colors.accent : colors.text}
              />
              {activeFilterCount > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -6,
                    end: -6,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    backgroundColor: colors.accent,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="small" color={colors.onPrimary}>
                    {activeFilterCount}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          ) : undefined}
        />

        <View
          style={{
            flexDirection: 'row',
            marginTop: spacing.sm,
            padding: 4,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'list' }}
            onPress={() => setViewMode('list')}
            style={{
              flex: 1,
              height: 40,
              borderRadius: radius.full,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: viewMode === 'list' ? colors.background : 'transparent',
            }}
          >
            <Ionicons
              name="people-outline"
              size={16}
              color={viewMode === 'list' ? colors.accent : colors.muted}
            />
            <AppText variant="caption" color={viewMode === 'list' ? colors.text : colors.muted}>
              {t('maps.listView')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'map' }}
            onPress={openMapMode}
            style={{
              flex: 1,
              height: 40,
              borderRadius: radius.full,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: viewMode === 'map' ? colors.background : 'transparent',
            }}
          >
            <Ionicons
              name="map-outline"
              size={16}
              color={viewMode === 'map' ? colors.accent : colors.muted}
            />
            <AppText variant="caption" color={viewMode === 'map' ? colors.text : colors.muted}>
              {t('maps.mapView')}
            </AppText>
          </Pressable>
        </View>

        {viewMode === 'list' ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Input
                  placeholder={t('discover.searchPlaceholder')}
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                />
              </View>
            </View>

            {activeFilterCount > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm, alignItems: 'center' }}
              >
                {filters.countryCodes.slice(0, 3).map((code) => (
                  <View key={code} style={chipStyle}>
                    <AppText variant="small">{flagEmoji(code)} {code}</AppText>
                  </View>
                ))}
                {filters.countryCodes.length > 3 ? (
                  <View style={chipStyle}>
                    <AppText variant="small">+{filters.countryCodes.length - 3}</AppText>
                  </View>
                ) : null}
                {filters.onlineOnly ? (
                  <View style={chipStyle}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success }} />
                    <AppText variant="small">{t('discover.online')}</AppText>
                  </View>
                ) : null}
                {filters.minPrice !== MIN_PRICE_PER_MINUTE || filters.maxPrice !== MAX_PRICE_PER_MINUTE ? (
                  <View style={chipStyle}>
                    <Ionicons name="logo-bitcoin" size={12} color={colors.coin} />
                    <AppText variant="small">
                      {t('discover.priceRange', { min: filters.minPrice, max: filters.maxPrice })}
                    </AppText>
                  </View>
                ) : null}
                <Pressable accessibilityRole="button" hitSlop={8} onPress={handleClearFilters}>
                  <AppText variant="small" color={colors.accent}>
                    {t('discover.clear')}
                  </AppText>
                </Pressable>
              </ScrollView>
            ) : (
              <View style={{ height: spacing.sm }} />
            )}
          </>
        ) : (
          <AppText
            variant="caption"
            color={colors.muted}
            style={{ marginTop: spacing.md, marginBottom: spacing.xs }}
          >
            {t('maps.nearbyHint')}
          </AppText>
        )}
      </View>

      {viewMode === 'map' ? (
        <View
          style={{
            flex: 1,
            marginHorizontal: spacing.xl,
            marginTop: spacing.sm,
            marginBottom: spacing.md,
            borderRadius: radius.lg,
            overflow: 'hidden',
            backgroundColor: colors.surface,
          }}
        >
          {locationLoading ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="caption" color={colors.muted}>
                {t('common.loading')}
              </AppText>
            </View>
          ) : !myLocation?.point ? (
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                padding: spacing.xl,
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: radius.full,
                  backgroundColor: colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: spacing.xs,
                }}
              >
                <Ionicons name="map-outline" size={28} color={colors.muted} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('maps.setLocation')}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center', maxWidth: 290 }}
              >
                {t('maps.nearbyHint')}
              </AppText>
              <Button
                label={t('maps.setLocation')}
                onPress={() => setLocationPickerOpen(true)}
                style={{ marginTop: spacing.sm }}
              />
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <MapboxView
                initialCenter={myLocation.point}
                initialZoom={11}
                markers={mapMarkers}
                onMarkerPress={handleMarkerPress}
              />

              <View
                style={{
                  position: 'absolute',
                  top: spacing.md,
                  left: spacing.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.background,
                }}
              >
                {nearbyLoading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons name="people-outline" size={14} color={colors.accent} />
                )}
                <AppText variant="caption">
                  {nearbyLoading
                    ? t('common.loading')
                    : nearby.length > 0
                      ? t('maps.nearbyCount', { count: nearby.length })
                      : t('maps.nearbyEmpty')}
                </AppText>
              </View>

              <View
                style={{
                  position: 'absolute',
                  left: spacing.md,
                  right: spacing.md,
                  bottom: spacing.md,
                  gap: spacing.sm,
                }}
              >
                {nearbyError ? <Notice tone="error" message={t(nearbyError)} /> : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setLocationPickerOpen(true)}
                    style={mapActionStyle}
                  >
                    <Ionicons name="locate" size={16} color={colors.accent} />
                    <AppText variant="caption" color={colors.accent}>
                      {t('maps.updateLocation')}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.retry')}
                    onPress={() => {
                      setNearbyLoading(true);
                      setNearbyReload((value) => value + 1);
                    }}
                    style={[mapActionStyle, { flex: 0, paddingHorizontal: spacing.lg }]}
                  >
                    <Ionicons name="refresh" size={16} color={colors.text} />
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        </View>
      ) : error && users.length === 0 ? (
        <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={handleRefresh} />
        </View>
      ) : loading ? (
        <DiscoverSkeleton />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.map((entry) => entry.id).join('_')}
          renderItem={({ item }) => (
            <DiscoverRow item={item} onOpen={handleOpenProfile} onCall={handleCall} />
          )}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xs,
            paddingBottom: spacing.xxl,
            gap: spacing.md,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          ListEmptyComponent={
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                paddingVertical: spacing.xxl,
              }}
            >
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: spacing.xs,
                }}
              >
                <Ionicons name="people-outline" size={28} color={colors.muted} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('discover.emptyTitle')}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center', maxWidth: 280 }}
              >
                {t('discover.emptyBody')}
              </AppText>
              {activeFilterCount > 0 || search.length > 0 ? (
                <Button
                  label={t('discover.clear')}
                  variant="secondary"
                  onPress={() => {
                    handleClearFilters();
                    setSearch('');
                  }}
                  style={{ marginTop: spacing.sm }}
                />
              ) : null}
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : moreError ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleLoadMore}
                style={{ paddingVertical: spacing.lg, alignItems: 'center' }}
              >
                <AppText variant="caption" color={colors.accent}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            ) : !hasMore && users.length > 0 ? (
              <AppText
                variant="small"
                color={colors.muted}
                style={{ textAlign: 'center', paddingVertical: spacing.lg }}
              >
                {t('discover.endList')}
              </AppText>
            ) : undefined
          }
        />
      )}

      <LocationPickerModal
        visible={locationPickerOpen}
        initialPoint={myLocation?.point ?? null}
        initialLabel={myLocation?.label ?? null}
        initialShare={myLocation?.share ?? false}
        showShareToggle
        mode="profile"
        onClose={() => setLocationPickerOpen(false)}
        onConfirm={handleSetLocation}
      />

      <DiscoverFiltersModal
        visible={filtersOpen}
        initialFilters={modalFilters}
        onApply={handleApplyFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </Screen>
  );
}

const chipStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 4,
  paddingHorizontal: spacing.sm,
  paddingVertical: 4,
  borderRadius: radius.full,
  backgroundColor: colors.surface,
};

const mapActionStyle = {
  flex: 1,
  height: 44,
  borderRadius: radius.full,
  backgroundColor: colors.background,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  gap: 6,
  paddingHorizontal: spacing.md,
  shadowColor: colors.text,
  shadowOpacity: 0.16,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 3,
};
