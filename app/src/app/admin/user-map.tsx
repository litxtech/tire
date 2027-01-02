import { Ionicons } from '@expo/vector-icons';
import { Stack, useNavigation, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { usePersonSearch } from '@/features/admin/quick/usePersonSearch';
import { StatGrid, StatTile } from '@/features/admin/ui';
import {
  COUNTRY_CENTERS,
  loadAdminUserMap,
  type AdminUserMapPrecise,
} from '@/features/admin/userMap';
import {
  USER_MAP_CITY_PREFIX as CITY_PREFIX,
  USER_MAP_COUNTRY_PREFIX as COUNTRY_PREFIX,
  USER_MAP_COUNTRY_ZOOM as COUNTRY_ZOOM,
  USER_MAP_DEFAULT_CENTER as DEFAULT_CENTER,
  USER_MAP_EXACT_ZOOM as EXACT_ZOOM,
  USER_MAP_LATEST_ZOOM as LATEST_ZOOM,
  USER_MAP_USER_PREFIX as USER_PREFIX,
  USER_MAP_WORLD_ZOOM as WORLD_ZOOM,
  buildAdminUserMapView,
  flagForCountry as flagFor,
} from '@/features/admin/userMapView';
import { countryName, getCountry } from '@/features/countries/helpers';
import { AdminMapView } from '@/features/admin/AdminMapView';
import { fetchPlaceSuggestions, type PlaceSuggestion } from '@/features/maps/places';
import type { GeoPoint } from '@/features/maps/types';
import { useI18n } from '@/i18n';

/**
 * KULLANICI HARİTASI — tam ekran, Apple Haritalar düzeni.
 *
 * Harita tüm ekranı kaplar; üstte arama, altta katlanabilir istatistik kartı,
 * sağ üstte 2D/3D ve konum kontrolleri yüzer. Harita ilk açılışta en son
 * konum kaydeden kullanıcının tam koordinatına odaklanır. Ülke kümeleri
 * kullanıcıların karakter avatarlarıyla yığılır; ülke markerı ülke ekranını,
 * tam konum markerı (mor halka) kişi dosyasını açar.
 *
 * Not: Tam koordinat yakalanan hesaplar kendi pinlerinde görünür; konumu
 * henüz alınmayan hesaplar ülke merkezinde kümelenir.
 */

function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
}

interface GestureNavigation {
  setOptions?: (options: {
    gestureEnabled?: boolean;
    fullScreenGestureEnabled?: boolean;
  }) => void;
  getParent?: () => GestureNavigation | undefined;
}

function normalizeTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('tr-TR')
    .trim();
}

function placeZoom(kind: string): number {
  switch (kind) {
    case 'country':
      return 4.5;
    case 'region':
    case 'state':
      return 6;
    case 'place':
    case 'city':
      return 11;
    case 'district':
    case 'locality':
    case 'county':
      return 12;
    default:
      return 13;
  }
}

function SearchSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ paddingTop: spacing.sm }}>
      <AppText
        variant="caption"
        color={colors.muted}
        style={{
          paddingHorizontal: spacing.md,
          paddingBottom: 4,
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.4,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </AppText>
      {children}
    </View>
  );
}

interface SearchRowProps {
  left: ReactNode;
  title: string;
  subtitle?: string;
  onPress: () => void;
}

function SearchRow({ left, title, subtitle, onPress }: SearchRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        paddingVertical: 9,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      <View style={{ width: 36, alignItems: 'center', justifyContent: 'center' }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

export default function AdminUserMapScreen() {
  const { has } = useAdmin();
  const router = useRouter();
  const navigation = useNavigation();
  const { language } = useI18n();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const query = useAdminQuery(loadAdminUserMap, has('users.view'));
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const placesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placesRequestRef = useRef(0);

  const [threeD, setThreeD] = useState(false);
  const [bearing, setBearing] = useState(0);
  const [northResetKey, setNorthResetKey] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    point: GeoPoint;
    zoom: number;
    key: number;
  } | null>(null);
  const focusCounter = useRef(0);

  const trimmedTerm = term.trim();
  const termKey = normalizeTerm(term);
  const latest = useMemo(() => query.data?.precise[0] ?? null, [query.data]);
  const latestLat = latest?.latitude ?? null;
  const latestLng = latest?.longitude ?? null;

  const people = usePersonSearch(term, {
    limit: 8,
    enabled: searchOpen && trimmedTerm.length >= 2,
  });

  const cancelPlaces = useCallback(() => {
    if (placesTimerRef.current) {
      clearTimeout(placesTimerRef.current);
      placesTimerRef.current = null;
    }
    placesRequestRef.current += 1;
  }, []);

  const schedulePlacesSearch = useCallback(
    (raw: string) => {
      cancelPlaces();
      const next = raw.trim();
      if (next.length < 2) {
        setPlaces([]);
        setPlacesLoading(false);
        return;
      }
      const requestId = placesRequestRef.current;
      setPlacesLoading(true);
      placesTimerRef.current = setTimeout(() => {
        placesTimerRef.current = null;
        const point =
          latestLat !== null && latestLng !== null
            ? { latitude: latestLat, longitude: latestLng }
            : null;
        fetchPlaceSuggestions({ query: next, point, language })
          .then((rows) => {
            if (placesRequestRef.current !== requestId) return;
            setPlaces(rows);
            setPlacesLoading(false);
          })
          .catch(() => {
            if (placesRequestRef.current !== requestId) return;
            setPlaces([]);
            setPlacesLoading(false);
          });
      }, 280);
    },
    [cancelPlaces, latestLat, latestLng, language]
  );

  // Harita ekranında kaydırarak geri çıkışı hem bu ekranın hem de admin
  // yığınının üst katmanında kilitle; çıkış yalnız sol üst geri düğmesiyle.
  useEffect(() => {
    const current = navigation as unknown as GestureNavigation;
    const parent = current.getParent?.();
    try {
      current.setOptions?.({ gestureEnabled: false, fullScreenGestureEnabled: false });
      parent?.setOptions?.({ gestureEnabled: false, fullScreenGestureEnabled: false });
    } catch {
      // Jest/görünüm uyumsuzluğunda gezinme yine geri düğmesiyle çalışır.
    }
    return () => {
      try {
        parent?.setOptions?.({ gestureEnabled: true, fullScreenGestureEnabled: false });
      } catch {
        // Ekran zaten kapanıyorsa temizlik hatası yutulur.
      }
    };
  }, [navigation]);

  useEffect(
    () => () => {
      if (placesTimerRef.current) clearTimeout(placesTimerRef.current);
      placesRequestRef.current += 1;
    },
    []
  );

  const { markers, center, zoom } = useMemo(
    () => buildAdminUserMapView(query.data, language),
    [query.data, language]
  );

  const focusOn = useCallback((point: GeoPoint, nextZoom: number) => {
    focusCounter.current += 1;
    setFocusRequest({ point, zoom: nextZoom, key: focusCounter.current });
  }, []);

  const focusCountryCenter = useCallback(
    (code: string) => {
      const coords = COUNTRY_CENTERS[code];
      if (!coords) return;
      focusOn({ latitude: coords[0], longitude: coords[1] }, COUNTRY_ZOOM);
    },
    [focusOn]
  );

  const focusPrecise = useCallback(
    (user: AdminUserMapPrecise) => {
      focusOn({ latitude: user.latitude, longitude: user.longitude }, EXACT_ZOOM);
    },
    [focusOn]
  );

  const onMarkerPress = useCallback(
    (id: string) => {
      if (id.startsWith(CITY_PREFIX)) {
        // Şehir pininin ayrı ekranı yok; bağlı olduğu ülkenin kullanıcı
        // listesini açar (id: ci:<ülke>:<kodlanmış şehir>).
        const code = id.slice(CITY_PREFIX.length).split(':', 1)[0];
        if (code) router.push(`/admin/country/${code}` as Href);
      } else if (id.startsWith(COUNTRY_PREFIX)) {
        const code = id.slice(COUNTRY_PREFIX.length);
        router.push(`/admin/country/${code}` as Href);
      } else if (id.startsWith(USER_PREFIX)) {
        router.push(`/admin/person/${id.slice(USER_PREFIX.length)}` as Href);
      }
    },
    [router]
  );

  const closeSearch = useCallback(
    (clear = true) => {
      setSearchOpen(false);
      if (clear) {
        cancelPlaces();
        setTerm('');
        setPlaces([]);
        setPlacesLoading(false);
      }
      inputRef.current?.blur();
      Keyboard.dismiss();
    },
    [cancelPlaces]
  );

  const handleSelectCountry = useCallback(
    (code: string) => {
      closeSearch();
      focusCountryCenter(code);
      setSheetOpen(false);
    },
    [closeSearch, focusCountryCenter]
  );

  const handleSelectPrecise = useCallback(
    (user: AdminUserMapPrecise) => {
      closeSearch();
      focusPrecise(user);
      setSheetOpen(false);
    },
    [closeSearch, focusPrecise]
  );

  const handleSelectPlace = useCallback(
    (place: PlaceSuggestion) => {
      closeSearch();
      focusOn({ latitude: place.latitude, longitude: place.longitude }, placeZoom(place.kind));
      setSheetOpen(false);
    },
    [closeSearch, focusOn]
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/admin' as Href);
  }, [router]);

  const preciseById = useMemo(() => {
    const map = new Map<string, AdminUserMapPrecise>();
    for (const user of query.data?.precise ?? []) map.set(user.user_id, user);
    return map;
  }, [query.data]);

  const countryMatches = useMemo(() => {
    const data = query.data;
    if (!data || !termKey) return [];
    return data.countries
      .filter((country) => COUNTRY_CENTERS[country.code])
      .map((country) => {
        const option = getCountry(country.code);
        const name = option ? countryName(option, language) : country.code;
        return { country, name };
      })
      .filter(
        (entry) =>
          normalizeTerm(entry.name).includes(termKey) ||
          entry.country.code.toLowerCase().includes(termKey)
      )
      .slice(0, 5);
  }, [query.data, termKey, language]);

  const preciseMatches = useMemo(() => {
    const data = query.data;
    if (!data || !termKey) return [];
    return data.precise
      .filter((user) => {
        const username = normalizeTerm(user.username ?? '');
        const label = normalizeTerm(user.label ?? '');
        return username.includes(termKey) || label.includes(termKey);
      })
      .slice(0, 4);
  }, [query.data, termKey]);

  const locatedPeople = useMemo(() => {
    if (trimmedTerm.length < 2) return [];
    const shown = new Set(preciseMatches.map((user) => user.user_id));
    return people.rows
      .filter((row) => {
        if (shown.has(row.user_id)) return false;
        if (preciseById.has(row.user_id)) return true;
        const code = row.country_code?.toUpperCase() ?? null;
        return Boolean(code && COUNTRY_CENTERS[code]);
      })
      .slice(0, 5);
  }, [people.rows, preciseMatches, preciseById, trimmedTerm]);

  const quickCountries = useMemo(() => {
    const data = query.data;
    if (!data) return [];
    return data.countries
      .filter((country) => COUNTRY_CENTERS[country.code])
      .slice(0, 6)
      .map((country) => {
        const option = getCountry(country.code);
        return {
          country,
          name: option ? countryName(option, language) : country.code,
        };
      });
  }, [query.data, language]);

  const searchBusy = trimmedTerm.length >= 2 && (placesLoading || people.loading);
  const hasAnyResult =
    countryMatches.length > 0 ||
    preciseMatches.length > 0 ||
    locatedPeople.length > 0 ||
    places.length > 0;

  const unmapped = useMemo(() => {
    const data = query.data;
    if (!data) return 0;
    const mapped = data.countries.reduce((sum, country) => sum + country.users, 0);
    return Math.max(0, data.total_users - mapped);
  }, [query.data]);

  const noCentroid = useMemo(
    () => (query.data?.countries ?? []).filter((country) => !COUNTRY_CENTERS[country.code]).length,
    [query.data]
  );

  const sheetMaxHeight = Math.min(windowHeight * 0.5, 430);
  const resultsMaxHeight = Math.min(windowHeight * 0.58, 520);
  const floatingButtonStyle = {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    shadowColor: colors.text,
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          gestureEnabled: false,
          fullScreenGestureEnabled: false,
          animation: 'fade',
        }}
      />
      <View style={StyleSheet.absoluteFill}>
        <AdminMapView
          initialCenter={center}
          initialZoom={zoom}
          markers={markers}
          threeD={threeD}
          focusPoint={focusRequest?.point ?? null}
          focusZoom={focusRequest?.zoom ?? EXACT_ZOOM}
          focusKey={focusRequest?.key}
          resetNorthKey={northResetKey}
          onBearingChange={setBearing}
          onMarkerPress={onMarkerPress}
          style={{ flex: 1 }}
        />
      </View>

      {searchOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Aramayı kapat"
          onPress={() => closeSearch()}
          style={[StyleSheet.absoluteFill, { zIndex: 5 }]}
        />
      ) : null}

      {!query.loading && query.error && !searchOpen ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: spacing.lg,
            right: spacing.lg,
            top: '38%',
            zIndex: 8,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              borderRadius: radius.lg,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              gap: spacing.sm,
              alignItems: 'center',
              shadowColor: colors.text,
              shadowOpacity: 0.18,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 4 },
              elevation: 6,
            }}
          >
            <Ionicons name="cloud-offline-outline" size={24} color={colors.danger} />
            <AppText variant="body" style={{ fontWeight: '700', textAlign: 'center' }}>
              Kullanıcı haritası yüklenemedi
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {query.error}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={query.reload}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderRadius: radius.full,
                backgroundColor: colors.accent,
              }}
            >
              <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
                Tekrar dene
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {query.loading && !searchOpen ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '44%',
            zIndex: 7,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <ActivityIndicator size="small" color={colors.accent} />
            <AppText variant="caption" color={colors.textSecondary}>
              Kullanıcı haritası yükleniyor…
            </AppText>
          </View>
        </View>
      ) : null}

      <View
        style={{
          position: 'absolute',
          top: insets.top + 8,
          left: 12,
          right: 12,
          zIndex: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          hitSlop={10}
          onPress={goBack}
          style={floatingButtonStyle}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View
          style={{
            flex: 1,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: searchOpen ? colors.accent : colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 14,
            shadowColor: colors.text,
            shadowOpacity: 0.16,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 3 },
            elevation: 5,
          }}
        >
          <Ionicons name="search" size={19} color={colors.textSecondary} />
          <TextInput
            ref={inputRef}
            value={term}
            onChangeText={(value) => {
              setTerm(value);
              setSearchOpen(true);
              schedulePlacesSearch(value);
            }}
            onFocus={() => setSearchOpen(true)}
            placeholder="Ülke, kullanıcı veya yer ara"
            placeholderTextColor={colors.muted}
            style={{
              flex: 1,
              color: colors.text,
              fontSize: 15,
              paddingVertical: 0,
            }}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Haritada ara"
          />
          {term.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aramayı temizle"
              hitSlop={8}
              onPress={() => {
                cancelPlaces();
                setTerm('');
                setPlaces([]);
                setPlacesLoading(false);
                inputRef.current?.focus();
                setSearchOpen(true);
              }}
            >
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {!searchOpen ? (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 64,
            left: 12,
            right: 12,
            zIndex: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.background,
              borderRadius: 22,
              padding: 3,
              borderWidth: 1,
              borderColor: colors.border,
              shadowColor: colors.text,
              shadowOpacity: 0.16,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 4,
            }}
          >
            {[false, true].map((isThreeD) => {
              const active = threeD === isThreeD;
              return (
                <Pressable
                  key={isThreeD ? '3d' : '2d'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={isThreeD ? '3D harita' : '2D harita'}
                  onPress={() => setThreeD(isThreeD)}
                  style={{
                    height: 34,
                    paddingHorizontal: 15,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: active ? colors.primary : 'transparent',
                  }}
                >
                  <AppText
                    variant="caption"
                    color={active ? colors.onPrimary : colors.text}
                    style={{ fontWeight: '800' }}
                  >
                    {isThreeD ? '3D' : '2D'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {Platform.OS !== 'ios' && Math.abs(bearing) > 0.8 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kuzeye döndür"
                onPress={() => setNorthResetKey((value) => value + 1)}
                style={floatingButtonStyle}
              >
                <Ionicons
                  name="compass"
                  size={21}
                  color={colors.accent}
                  style={{ transform: [{ rotate: `${-bearing}deg` }] }}
                />
              </Pressable>
            ) : null}
            {latest ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="En son girilen konuma git"
                onPress={() =>
                  focusOn({ latitude: latest.latitude, longitude: latest.longitude }, LATEST_ZOOM)
                }
                style={floatingButtonStyle}
              >
                <Ionicons name="locate" size={20} color={colors.text} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tüm dünya görünümü"
              onPress={() => focusOn(DEFAULT_CENTER, WORLD_ZOOM)}
              style={floatingButtonStyle}
            >
              <Ionicons name="earth-outline" size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {searchOpen ? (
        <View
          style={{
            position: 'absolute',
            top: insets.top + 64,
            left: 12,
            right: 12,
            zIndex: 15,
            maxHeight: resultsMaxHeight,
            borderRadius: 20,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            overflow: 'hidden',
            shadowColor: colors.text,
            shadowOpacity: 0.2,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 9,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: 6, paddingBottom: spacing.md }}
          >
            {!trimmedTerm ? (
              <>
                {latest ? (
                  <SearchSection label="Son konum">
                    <SearchRow
                      left={
                        <Avatar
                          uri={latest.avatar_url ?? undefined}
                          name={latest.username ?? undefined}
                          size={34}
                          storyRing={false}
                        />
                      }
                      title={`@${latest.username ?? '—'}`}
                      subtitle={`En son girilen konum · ${formatCoordinates(latest.latitude, latest.longitude)}${latest.label ? ` · ${latest.label}` : ''}`}
                      onPress={() => handleSelectPrecise(latest)}
                    />
                  </SearchSection>
                ) : null}
                {quickCountries.length > 0 ? (
                  <SearchSection label="Ülkeler">
                    {quickCountries.map(({ country, name }) => (
                      <SearchRow
                        key={country.code}
                        left={<AppText variant="title">{flagFor(country.code)}</AppText>}
                        title={name}
                        subtitle={`${fmtNumber(country.users)} kullanıcı ${country.samples.some((s) => s.avatar_url) ? '· karakter avatarlarıyla' : ''}`}
                        onPress={() => handleSelectCountry(country.code)}
                      />
                    ))}
                  </SearchSection>
                ) : null}
                {!query.data ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.md,
                    }}
                  >
                    <ActivityIndicator size="small" color={colors.accent} />
                    <AppText variant="caption" color={colors.textSecondary}>
                      {query.error ? 'Kullanıcı verisi yüklenemedi.' : 'Kullanıcılar yükleniyor…'}
                    </AppText>
                  </View>
                ) : null}
                {query.data && !latest && quickCountries.length === 0 ? (
                  <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.md }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Haritada aranacak ülke ya da konum bulunamadı.
                    </AppText>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                {countryMatches.length > 0 ? (
                  <SearchSection label="Ülkeler">
                    {countryMatches.map(({ country, name }) => (
                      <SearchRow
                        key={country.code}
                        left={<AppText variant="title">{flagFor(country.code)}</AppText>}
                        title={name}
                        subtitle={`${fmtNumber(country.users)} kullanıcı`}
                        onPress={() => handleSelectCountry(country.code)}
                      />
                    ))}
                  </SearchSection>
                ) : null}

                {preciseMatches.length > 0 ? (
                  <SearchSection label="Tam konumlu kullanıcılar">
                    {preciseMatches.map((user) => (
                      <SearchRow
                        key={user.user_id}
                        left={
                          <Avatar
                            uri={user.avatar_url ?? undefined}
                            name={user.username ?? undefined}
                            size={34}
                            storyRing={false}
                          />
                        }
                        title={`@${user.username ?? '—'}`}
                        subtitle={`Tam konum · ${formatCoordinates(user.latitude, user.longitude)}${user.label ? ` · ${user.label}` : ''}`}
                        onPress={() => handleSelectPrecise(user)}
                      />
                    ))}
                  </SearchSection>
                ) : null}

                {trimmedTerm.length >= 2 ? (
                  <SearchSection label="Kullanıcılar">
                    {locatedPeople.map((row) => {
                      const precise = preciseById.get(row.user_id);
                      const country = getCountry(row.country_code);
                      const countryLabel = row.country ?? (country ? countryName(country, language) : null);
                      const subtitle = precise
                        ? `Tam konum · ${formatCoordinates(precise.latitude, precise.longitude)}${precise.label ? ` · ${precise.label}` : ''}`
                        : `Haritada göster${countryLabel ? ` · ${countryLabel}` : ''}`;
                      return (
                        <SearchRow
                          key={row.user_id}
                          left={
                            <Avatar
                              uri={row.avatar ?? undefined}
                              name={row.name ?? row.username ?? undefined}
                              size={34}
                              storyRing={false}
                            />
                          }
                          title={row.username ? `@${row.username}` : (row.name ?? '—')}
                          subtitle={row.deleted ? `${subtitle} · Arşiv` : subtitle}
                          onPress={() => {
                            if (precise) {
                              handleSelectPrecise(precise);
                            } else {
                              const code = row.country_code?.toUpperCase();
                              if (code && COUNTRY_CENTERS[code]) handleSelectCountry(code);
                            }
                          }}
                        />
                      );
                    })}
                    {locatedPeople.length === 0 && people.loading ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.sm,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.sm,
                        }}
                      >
                        <ActivityIndicator size="small" color={colors.accent} />
                        <AppText variant="caption" color={colors.textSecondary}>
                          Kullanıcılar aranıyor…
                        </AppText>
                      </View>
                    ) : null}
                    {locatedPeople.length === 0 && people.error ? (
                      <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
                        <AppText variant="caption" color={colors.muted}>
                          Kişi araması şu an yapılamadı.
                        </AppText>
                      </View>
                    ) : null}
                  </SearchSection>
                ) : null}

                {trimmedTerm.length >= 2 ? (
                  places.length > 0 || placesLoading ? (
                    <SearchSection label="Yerler">
                      {places.map((place, index) => (
                        <SearchRow
                          key={`${place.name}|${place.address}|${index}`}
                          left={
                            <Ionicons name="location-outline" size={22} color={colors.accent} />
                          }
                          title={place.name}
                          subtitle={place.address || undefined}
                          onPress={() => handleSelectPlace(place)}
                        />
                      ))}
                      {placesLoading ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm,
                          }}
                        >
                          <ActivityIndicator size="small" color={colors.accent} />
                          <AppText variant="caption" color={colors.textSecondary}>
                            Yerler aranıyor…
                          </AppText>
                        </View>
                      ) : null}
                    </SearchSection>
                  ) : null
                ) : null}

                {trimmedTerm.length < 2 &&
                countryMatches.length === 0 &&
                preciseMatches.length === 0 ? (
                  <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.md }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Yer ve kullanıcı araması için en az 2 harf yaz.
                    </AppText>
                  </View>
                ) : null}

                {trimmedTerm.length >= 2 && !hasAnyResult && !searchBusy ? (
                  <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.md }}>
                    <AppText variant="body" style={{ fontWeight: '600' }}>
                      Sonuç bulunamadı
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Ülke, kullanıcı adı veya yer adıyla aramayı dene.
                    </AppText>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
        </View>
      ) : null}

      {!searchOpen ? (
        <View
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: insets.bottom + 10,
            zIndex: 10,
          }}
        >
          <View
            style={{
              borderRadius: 22,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
              shadowColor: colors.text,
              shadowOpacity: 0.2,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 6 },
              elevation: 8,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: sheetOpen }}
              onPress={() => setSheetOpen((open) => !open)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="map" size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                  Kullanıcı haritası
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {query.data
                    ? `${fmtNumber(query.data.total_users)} hesap · ${fmtNumber(query.data.countries.length)} ülke${latest ? ` · Son konum @${latest.username ?? '—'}` : ''}`
                    : query.error
                      ? 'Veriler yüklenemedi'
                      : 'Yükleniyor…'}
                </AppText>
                <AppText variant="caption" color={colors.muted} style={{ fontSize: 9 }}>
                  {Platform.OS === 'ios' ? 'Apple Haritalar' : '© Mapbox · © OpenStreetMap'}
                </AppText>
              </View>
              <Ionicons
                name={sheetOpen ? 'chevron-down' : 'chevron-up'}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>

            {sheetOpen ? (
              <ScrollView
                style={{ maxHeight: sheetMaxHeight }}
                contentContainerStyle={{
                  paddingHorizontal: spacing.lg,
                  paddingBottom: spacing.lg,
                  gap: spacing.md,
                }}
                showsVerticalScrollIndicator={false}
              >
                {query.loading ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingVertical: spacing.md,
                    }}
                  >
                    <ActivityIndicator size="small" color={colors.accent} />
                    <AppText variant="caption" color={colors.textSecondary}>
                      Kullanıcı haritası yükleniyor…
                    </AppText>
                  </View>
                ) : null}
                {!query.loading && query.error ? (
                  <View style={{ gap: spacing.sm, paddingVertical: spacing.xs }}>
                    <AppText variant="caption" color={colors.danger}>
                      {query.error}
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={query.reload}
                      style={{
                        alignSelf: 'flex-start',
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                        borderRadius: radius.full,
                        backgroundColor: colors.accent,
                      }}
                    >
                      <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
                        Tekrar dene
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                {!query.loading && query.data ? (
                  <>
                    <StatGrid>
                      <StatTile
                        label="Toplam hesap"
                        value={fmtNumber(query.data.total_users)}
                      />
                      <StatTile
                        label="Ülke sayısı"
                        value={fmtNumber(query.data.countries.length)}
                      />
                      <StatTile
                        label="Tam konumlu"
                        value={fmtNumber(query.data.precise.length)}
                      />
                      <StatTile label="Ülkesiz" value={fmtNumber(unmapped)} />
                    </StatGrid>

                    {latest ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          focusOn(
                            { latitude: latest.latitude, longitude: latest.longitude },
                            EXACT_ZOOM
                          )
                        }
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.md,
                          padding: spacing.md,
                          borderRadius: 16,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          opacity: pressed ? 0.75 : 1,
                        })}
                      >
                        <Avatar
                          uri={latest.avatar_url ?? undefined}
                          name={latest.username ?? undefined}
                          size={40}
                          storyRing={false}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                            En son girilen konum
                          </AppText>
                          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                            @{latest.username ?? '—'}
                          </AppText>
                          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                            {latest.label
                              ? `${latest.label} · ${latest.latitude.toFixed(5)}, ${latest.longitude.toFixed(5)}`
                              : `${latest.latitude.toFixed(5)}, ${latest.longitude.toFixed(5)}`}
                          </AppText>
                        </View>
                        <Ionicons name="locate-outline" size={20} color={colors.accent} />
                      </Pressable>
                    ) : (
                      <AppText variant="caption" color={colors.textSecondary}>
                        Henüz tam konum kaydeden kullanıcı yok; kullanıcılar uygulamaya
                      girip konum izni verdikçe kendi pinlerinde görünecek.
                      </AppText>
                    )}

                    <View style={{ gap: spacing.sm }}>
                      <AppText variant="body" style={{ fontWeight: '700' }}>
                        En kalabalık ülkeler
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                        {query.data.countries.slice(0, 12).map((country) => {
                          const option = getCountry(country.code);
                          return (
                            <Pressable
                              key={country.code}
                              accessibilityRole="button"
                              onPress={() => router.push(`/admin/country/${country.code}` as Href)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 6,
                                paddingHorizontal: spacing.sm,
                                paddingVertical: 6,
                                borderRadius: radius.full,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.border,
                              }}
                            >
                              <AppText variant="body">{flagFor(country.code)}</AppText>
                              <AppText variant="small" style={{ fontWeight: '700' }}>
                                {option ? countryName(option, language) : country.code}
                              </AppText>
                              <AppText variant="small" color={colors.muted}>
                                {fmtNumber(country.users)}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <AppText variant="caption" color={colors.textSecondary}>
                      Mor halkalı avatar: tam konumu yakalanan hesap; dokununca kişi
                      dosyası açılır. Ülke balonuna dokun: ülke ekranı. Ülke balonları
                      yalnızca konumu henüz alınmamış hesapları gösterir.
                      {noCentroid > 0 ? ` ${noCentroid} ülke merkezi tanımsız, listede sayılıyor.` : ''}
                    </AppText>
                  </>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
