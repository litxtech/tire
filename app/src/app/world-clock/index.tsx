import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles, type ThemeMode } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { useTheme } from '@/features/theme/ThemeProvider';
import { formatClockTime, formatZoneOffset, getZoneHour } from '@/features/worldClock/clock';
import {
  cancelCountryPrefetch,
  scheduleCountryPrefetch,
} from '@/features/worldClock/countryGalleryCache';
import { getWorldClockItems, type WorldClockItem } from '@/features/worldClock/items';
import { setVisibleTileCodes, useTileVisible } from '@/features/worldClock/tileVisibility';
import { useClockMinuteNow, useClockNow } from '@/features/worldClock/useClockNow';
import { useCountryNewCount, useCountryNewPosts } from '@/features/worldClock/useCountryNewPosts';
import { useCountryPostTotals, useCountryTotalCount } from '@/features/worldClock/useCountryPostTotals';
import { useI18n } from '@/i18n';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const GRID_GAP = 10;
const GRID_MAX_WIDTH = 1200;
const AVATAR_MIN = 88;
const AVATAR_MAX = 132;
/** Yeni gönderi rozeti, ülke sayfasına geçiş animasyonundan sonra temizlenir. */
const BADGE_CLEAR_DELAY_MS = 350;
const IS_ANDROID = Platform.OS === 'android';

/**
 * Ekran genişliğine göre sütun sayısı. Dar telefonlarda iki sütun kullanılır;
 * üç sütuna sıkıştırılmış karolar ülke adlarını tek satıra kırpıyordu.
 */
function columnsForWidth(width: number): number {
  if (width >= 1100) return 5;
  if (width >= 700) return 4;
  if (width >= 500) return 3;
  return 2;
}

/**
 * Görünür karolar saniyelik tike abone olur. FlatList, görünürlük geri çağrısının
 * kimliği değişirse yeniden abone olup tüm hücreleri yoklar; bu yüzden ikisi de
 * modül düzeyinde sabit tutulur.
 */
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 40 };

function handleViewableItemsChanged({
  viewableItems,
}: {
  viewableItems: { key: string }[];
}) {
  setVisibleTileCodes(viewableItems.map((token) => token.key));
}

interface DayPhaseTheme {
  icon: IoniconName;
  ring: readonly [string, string];
  frame: readonly [string, string, string];
  flagTint: readonly [string, string];
}

interface WorldClockCardTheme {
  border: string;
  flagBg: string;
  pillBg: string;
  pillBorder: string;
  shadow: string;
  shadowOpacity: number;
  cardGlow: number;
  searchBg: string;
  searchBorder: readonly [string, string, string];
}

const PHASE_THEMES: Record<'dawn' | 'day' | 'dusk' | 'night', DayPhaseTheme> = {
  dawn: {
    icon: 'partly-sunny-outline',
    ring: ['#FBBF24', '#FB7185'],
    frame: ['#FBBF24', '#FB7185', '#C026D3'],
    flagTint: ['rgba(251,191,36,0.32)', 'rgba(251,113,133,0.26)'],
  },
  day: {
    icon: 'sunny-outline',
    ring: ['#38BDF8', '#6366F1'],
    frame: ['#22D3EE', '#3B82F6', '#8B5CF6'],
    flagTint: ['rgba(56,189,248,0.32)', 'rgba(99,102,241,0.26)'],
  },
  dusk: {
    icon: 'cloudy-night-outline',
    ring: ['#FB923C', '#EC4899'],
    frame: ['#F97316', '#EC4899', '#8B5CF6'],
    flagTint: ['rgba(249,115,22,0.32)', 'rgba(236,72,153,0.26)'],
  },
  night: {
    icon: 'moon-outline',
    ring: ['#6366F1', '#22D3EE'],
    frame: ['#6366F1', '#2563EB', '#06B6D4'],
    flagTint: ['rgba(99,102,241,0.36)', 'rgba(34,211,238,0.26)'],
  },
};

const CARD_THEMES: Record<ThemeMode, WorldClockCardTheme> = {
  light: {
    border: 'rgba(99,102,241,0.14)',
    flagBg: '#FFFFFF',
    pillBg: 'rgba(91,91,214,0.08)',
    pillBorder: 'rgba(91,91,214,0.16)',
    shadow: '#6366F1',
    shadowOpacity: 0.16,
    cardGlow: 0.24,
    searchBg: '#FFFFFF',
    searchBorder: ['#6366F1', '#0EA5E9', '#A855F7'],
  },
  pink: {
    border: 'rgba(198,0,92,0.12)',
    flagBg: '#FFFFFF',
    pillBg: 'rgba(198,0,92,0.07)',
    pillBorder: 'rgba(198,0,92,0.15)',
    shadow: '#C6005C',
    shadowOpacity: 0.14,
    cardGlow: 0.26,
    searchBg: '#FFFFFF',
    searchBorder: ['#C6005C', '#F97316', '#EC4899'],
  },
  dark: {
    border: 'rgba(255,255,255,0.08)',
    flagBg: '#10141F',
    pillBg: 'rgba(0,149,246,0.12)',
    pillBorder: 'rgba(0,149,246,0.24)',
    shadow: '#000000',
    shadowOpacity: 0.45,
    cardGlow: 0.5,
    searchBg: '#171C29',
    searchBorder: ['#0095F6', '#6366F1', '#F472B6'],
  },
};

function phaseForHour(hour: number): keyof typeof PHASE_THEMES {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

const DEVICE_TIME_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

interface WorldClockTileProps {
  item: WorldClockItem;
  locale: string;
  timeFormat: 'auto' | '12h' | '24h';
  mode: ThemeMode;
  onPress: (code: string) => void;
  tileWidth: number;
  avatarSize: number;
}

interface TileClockProps {
  timeZone: string;
  locale: string;
  timeFormat: 'auto' | '12h' | '24h';
}

/**
 * Yalnızca saniyelik metin. Saniyede bir sadece bu küçük yaprak yeniden çizilir;
 * kartın gradyan, simge ve gölge katmanlarına dokunulmaz (Android'de asıl
 * takılma nedeni tüm kartların saniyede bir baştan çizilmesiydi).
 * Ayrıca yalnızca ekranda görünen karo tike abone olur; pencere dışındaki
 * kartlar saniyede bir güncellenmez.
 */
const TileTime = memo(function TileTime({
  code,
  timeZone,
  locale,
  timeFormat,
}: TileClockProps & { code: string }) {
  const visible = useTileVisible(code);
  const now = useClockNow(visible);
  return (
    <AppText
      style={styles.time}
      color={colors.text}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.78}
    >
      {formatClockTime(now, timeZone, locale, timeFormat)}
    </AppText>
  );
});

/** Ofset ve gün/gece simgesi: yalnızca dakika değişince yeniden çizilir. */
const TileOffset = memo(function TileOffset({ timeZone, locale }: { timeZone: string; locale: string }) {
  const minute = useClockMinuteNow();
  const offset = formatZoneOffset(minute, timeZone, locale);
  if (!offset) return null;
  const accent = PHASE_THEMES[phaseForHour(getZoneHour(minute, timeZone))];
  return (
    <View style={styles.offsetRow}>
      <Ionicons name={accent.icon} size={10} color={colors.accent} />
      <AppText
        variant="small"
        color={colors.textSecondary}
        numberOfLines={1}
        style={styles.offsetText}
      >
        {offset}
      </AppText>
    </View>
  );
});

/** Bayrak halkası: evre renkleri saat başı değişir, bu yüzden dakika tikine bağlıdır. */
const TileAvatar = memo(function TileAvatar({
  timeZone,
  flag,
  mode,
  newCount,
  size,
}: {
  timeZone: string;
  flag: string;
  mode: ThemeMode;
  newCount: number;
  size: number;
}) {
  const minute = useClockMinuteNow();
  const accent = PHASE_THEMES[phaseForHour(getZoneHour(minute, timeZone))];
  const cardTheme = CARD_THEMES[mode];
  const ringSize = size - 6;
  const innerSize = size - 11;
  const flagStyle = {
    fontSize: Math.round(size * 0.52),
    lineHeight: Math.round(size * 0.6),
  };

  return (
    <View
      style={[
        styles.avatarWrap,
        {
          width: size,
          height: size,
          shadowColor: accent.frame[0],
          shadowOpacity: cardTheme.cardGlow,
        },
      ]}
    >
      {IS_ANDROID ? (
        // Android'de karo başına üç gradyan ve parlaklık katmanı ilk çizimi
        // belirgin biçimde yavaşlatıyordu; tek gradyan + düz iç yüzey aynı
        // görünümü çok daha az katmanla verir.
        <LinearGradient
          colors={accent.frame}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.avatarFrame,
            { width: size, height: size, borderRadius: size / 2 },
          ]}
        >
          <View
            style={[
              styles.avatarInnerSolid,
              {
                width: ringSize,
                height: ringSize,
                borderRadius: ringSize / 2,
                borderColor: accent.ring[0],
                backgroundColor: cardTheme.flagBg,
              },
            ]}
          >
            <AppText style={[styles.flag, flagStyle]}>{flag}</AppText>
          </View>
        </LinearGradient>
      ) : (
        <LinearGradient
          colors={accent.frame}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.avatarFrame,
            { width: size, height: size, borderRadius: size / 2 },
          ]}
        >
          <LinearGradient
            colors={accent.ring}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.avatarRing, { borderRadius: ringSize / 2 }]}
          >
            <LinearGradient
              colors={accent.flagTint}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.avatarInner, { borderRadius: innerSize / 2 }]}
            >
              <View pointerEvents="none" style={styles.avatarGloss} />
              <AppText style={[styles.flag, flagStyle]}>{flag}</AppText>
            </LinearGradient>
          </LinearGradient>
        </LinearGradient>
      )}
      {newCount > 0 ? (
        <View style={[styles.newBadge, { borderColor: cardTheme.flagBg }]}>
          <AppText color="#FFFFFF" style={styles.newBadgeText} numberOfLines={1}>
            {newCount > 99 ? '99+' : newCount}
          </AppText>
        </View>
      ) : null}
    </View>
  );
});

/** Yerel saat: saniyede bir yalnızca bu metin güncellenir. */
const HeroClock = memo(function HeroClock({ timeZone, locale, timeFormat }: TileClockProps) {
  const now = useClockNow();
  return (
    <AppText style={styles.heroTime} color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit>
      {formatClockTime(now, timeZone, locale, timeFormat)}
    </AppText>
  );
});

/** Yerel tarih: gün içinde bir kez değişir; dakika tikine bağlıdır. */
const HeroDate = memo(function HeroDate() {
  const { formatLongDate } = useI18n();
  const minute = useClockMinuteNow();
  return (
    <AppText
      variant="small"
      color="rgba(255,255,255,0.84)"
      numberOfLines={1}
      style={{ flexShrink: 1 }}
    >
      {formatLongDate(new Date(minute).toISOString())}
    </AppText>
  );
});

const WorldClockTile = memo(function WorldClockTile({
  item,
  locale,
  timeFormat,
  mode,
  onPress,
  tileWidth,
  avatarSize,
}: WorldClockTileProps) {
  const { t, formatNumber } = useI18n();
  // Sayılar karonun kendi aboneliğinden gelir: bir ülkenin sayısı değiştiğinde
  // yalnızca o karo yeniden çizilir, bütün ızgara `extraData` ile baştan çizilmez.
  const newCount = useCountryNewCount(item.code);
  const totalCount = useCountryTotalCount(item.code);
  const cardTheme = CARD_THEMES[mode];
  const hasPosts = totalCount > 0;
  const postsLabel = t('worldClock.postsBadge', {
    count: formatNumber(
      totalCount,
      totalCount >= 1000 ? { notation: 'compact', maximumFractionDigits: 1 } : undefined
    ),
  });
  const newLabel = newCount > 0 ? t('worldClock.newBadge', { count: newCount }) : '';

  const handlePressIn = useCallback(() => {
    // İlk sayfa arka planda çekilir; sayfa açılırken ağ beklenmez.
    scheduleCountryPrefetch(item.code);
  }, [item.code]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name} · ${postsLabel}${newCount > 0 ? ` · ${newLabel}` : ''}`}
      onPress={() => onPress(item.code)}
      onPressIn={handlePressIn}
      style={({ pressed }) => [
        styles.tile,
        { width: tileWidth },
        pressed ? styles.tilePressed : null,
      ]}
    >
      <View
        style={[
          styles.postsPill,
          hasPosts
            ? { backgroundColor: colors.accent, borderColor: colors.accent }
            : { backgroundColor: cardTheme.pillBg, borderColor: cardTheme.pillBorder },
        ]}
      >
        <Ionicons
          name="images-outline"
          size={10}
          color={hasPosts ? '#FFFFFF' : colors.muted}
        />
        <AppText
          numberOfLines={1}
          style={[styles.postsText, { color: hasPosts ? '#FFFFFF' : colors.muted }]}
        >
          {postsLabel}
        </AppText>
      </View>

      <TileAvatar
        timeZone={item.timeZone}
        flag={item.flag}
        mode={mode}
        newCount={newCount}
        size={avatarSize}
      />

      <AppText style={styles.countryName} numberOfLines={2}>
        {item.name}
      </AppText>
      <TileTime code={item.code} timeZone={item.timeZone} locale={locale} timeFormat={timeFormat} />
      <TileOffset timeZone={item.timeZone} locale={locale} />
    </Pressable>
  );
});

export default function WorldClockScreen() {
  return (
    <FeatureGuard feature="world_clock.screen" fallback="/">
      <WorldClockScreenInner />
    </FeatureGuard>
  );
}

function WorldClockScreenInner() {
  const {
    t,
    language,
    locale,
    isRTL,
    timeFormat,
    timeZone,
    region,
    deviceRegion,
  } = useI18n();
  const { user } = useAuth();
  const { mode } = useTheme();
  const {
    loaded: countryNewLoaded,
    refresh: refreshCountryNewPosts,
    markCountryOpened,
  } = useCountryNewPosts(user?.id ?? null);
  const { totals: countryTotals, refresh: refreshCountryTotals } = useCountryPostTotals(
    user?.id ?? null
  );
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const cardTheme = CARD_THEMES[mode];

  useFocusEffect(
    useCallback(() => {
      // Ağ istekleri ekran geçişi ve ilk çizim bittikten sonra başlar; Android'de
      // açılış gecikmesinin ana nedeni bu isteklerin çizimle aynı anda koşmasıydı.
      let active = true;
      const timer = setTimeout(() => {
        if (!active) return;
        if (!countryNewLoaded) void refreshCountryNewPosts();
        void refreshCountryTotals();
      }, 300);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [countryNewLoaded, refreshCountryNewPosts, refreshCountryTotals])
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void Promise.allSettled([
      refreshCountryNewPosts(),
      refreshCountryTotals(true),
    ]).finally(() => {
      setRefreshing(false);
    });
  }, [refreshCountryNewPosts, refreshCountryTotals]);

  const openCountry = useCallback(
    (code: string) => {
      router.push(`/world-clock/${code}`);
      // Rozet temizliği geçişten sonraya bırakılır: dokunmayla aynı karede ızgara
      // yeniden çizilirse ülke sayfası geç açılır.
      setTimeout(() => markCountryOpened(code), BADGE_CLEAR_DELAY_MS);
    },
    [markCountryOpened, router]
  );

  const contentWidth = Math.min(windowWidth, GRID_MAX_WIDTH);
  const columns = columnsForWidth(contentWidth);
  const tileWidth = Math.max(
    96,
    Math.floor((contentWidth - spacing.lg * 2 - GRID_GAP * (columns - 1)) / columns)
  );
  const avatarSize = Math.min(AVATAR_MAX, Math.max(AVATAR_MIN, Math.round(tileWidth * 0.66)));

  const items = useMemo(() => getWorldClockItems(language, locale), [language, locale]);

  // Sıralama yalnızca gönderi toplamları değişince yapılır; arama yazarken
  // liste yeniden sıralanmaz, yalnızca filtrelenir. Eşitlik bozucu olarak ada göre
  // önceden hesaplanmış sıra kullanılır; her sıralamada `Intl.Collator` çalışmaz.
  const ranked = useMemo(() => {
    if (Object.keys(countryTotals).length === 0) return items;
    return [...items].sort((a, b) => {
      const diff = (countryTotals[b.code] ?? 0) - (countryTotals[a.code] ?? 0);
      return diff !== 0 ? diff : a.rank - b.rank;
    });
  }, [items, countryTotals]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      normalizedQuery.length === 0
        ? ranked
        : ranked.filter((item) => item.searchText.includes(normalizedQuery)),
    [ranked, normalizedQuery]
  );

  const localZone = timeZone ?? DEVICE_TIME_ZONE;
  const localRegion = region ?? deviceRegion;
  const localCountry = getCountry(localRegion);

  const renderItem = useCallback(
    ({ item }: { item: WorldClockItem }) => (
      <WorldClockTile
        item={item}
        locale={locale}
        timeFormat={timeFormat}
        mode={mode}
        onPress={openCountry}
        tileWidth={tileWidth}
        avatarSize={avatarSize}
      />
    ),
    [locale, timeFormat, mode, openCountry, tileWidth, avatarSize]
  );

  /**
   * Başlık, yerel saat kartı ve arama kutusu listenin başlığına taşındı; aşağı
   * kaydırınca ızgara ile birlikte kayarlar, sabit kalmaz.
   */
  const listHeader = useMemo(
    () => (
      <View>
        <View style={styles.headerWrap}>
          <BackHeader
            title={t('worldClock.title')}
            subtitle={t('worldClock.subtitle')}
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('worldClock.refresh')}
                disabled={refreshing}
                onPress={handleRefresh}
                style={({ pressed }) => [
                  styles.refreshBtn,
                  { backgroundColor: colors.surface, borderColor: cardTheme.pillBorder },
                  pressed ? styles.refreshBtnPressed : null,
                ]}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons name="refresh" size={15} color={colors.accent} />
                )}
                <AppText style={styles.refreshText} color={colors.accent} numberOfLines={1}>
                  {t('worldClock.refresh')}
                </AppText>
              </Pressable>
            }
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('worldClock.invite')}
            onPress={localCountry ? () => openCountry(localCountry.code) : undefined}
            style={({ pressed }) => [styles.inviteWrap, pressed ? styles.invitePressed : null]}
          >
            <LinearGradient
              colors={cardTheme.searchBorder}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.inviteFrame}
            >
              <View
                style={[
                  styles.inviteCard,
                  { backgroundColor: cardTheme.searchBg, borderColor: cardTheme.border },
                ]}
              >
                <LinearGradient
                  colors={['#EC4899', '#F97316']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.inviteIconWrap}
                >
                  <Ionicons name="sparkles" size={15} color="#FFFFFF" />
                </LinearGradient>
                <AppText style={styles.inviteText}>{t('worldClock.invite')}</AppText>
                <View style={[styles.inviteChevron, { backgroundColor: cardTheme.pillBg }]}>
                  <Ionicons
                    name={isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={13}
                    color={colors.accent}
                  />
                </View>
              </View>
            </LinearGradient>
          </Pressable>
        </View>

        <View style={styles.heroWrap}>
          <LinearGradient
            colors={['#22D3EE', '#6366F1', '#EC4899', '#FB923C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroFrame}
          >
            <LinearGradient
              colors={['#0B63F6', '#4F46E5', '#7C3AED']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(125,211,252,0.6)', 'rgba(125,211,252,0)']}
                style={styles.heroGlowTop}
              />
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(244,114,182,0.45)', 'rgba(244,114,182,0)']}
                style={styles.heroGlowBottom}
              />
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
                style={styles.heroSheen}
              />
              <View pointerEvents="none" style={styles.heroRing} />
              <View pointerEvents="none" style={styles.heroWatermark}>
                <Ionicons name="earth" size={124} color="rgba(255,255,255,0.14)" />
              </View>

              <View style={styles.heroTop}>
                <View style={styles.heroTag}>
                  <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <AppText variant="small" color="rgba(255,255,255,0.94)" style={styles.heroTagText}>
                    {t('worldClock.local')}
                  </AppText>
                </View>
                <View style={styles.liveBadge}>
                  <View style={styles.liveDot} />
                  <AppText variant="small" color="#FFFFFF" style={styles.heroTagText}>
                    {t('worldClock.live')}
                  </AppText>
                </View>
              </View>

              <HeroClock timeZone={localZone} locale={locale} timeFormat={timeFormat} />

              <View style={styles.heroMeta}>
                {localCountry ? (
                  <View style={styles.heroCountryChip}>
                    <AppText variant="small" color="#FFFFFF" style={styles.heroTagText} numberOfLines={1}>
                      {flagEmoji(localCountry.code)} {countryName(localCountry, language)}
                    </AppText>
                  </View>
                ) : null}
                <HeroDate />
              </View>
            </LinearGradient>
          </LinearGradient>
        </View>

        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchShell,
              { shadowColor: cardTheme.shadow, backgroundColor: cardTheme.searchBg },
            ]}
          >
            <LinearGradient
              colors={cardTheme.searchBorder}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.searchBorder}
            >
              <View style={[styles.searchBox, { backgroundColor: cardTheme.searchBg }]}>
                <View style={styles.searchIconWrap}>
                  <Ionicons name="search-outline" size={17} color={colors.accent} />
                </View>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('worldClock.search')}
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  style={[styles.searchInput, { textAlign: isRTL ? 'right' : 'left' }]}
                />
                {query.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('discover.clear')}
                    hitSlop={8}
                    onPress={() => setQuery('')}
                    style={styles.clearBtn}
                  >
                    <Ionicons name="close" size={14} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
            </LinearGradient>
          </View>
        </View>
      </View>
    ),
    [
      t,
      language,
      locale,
      isRTL,
      timeFormat,
      cardTheme,
      refreshing,
      handleRefresh,
      query,
      localCountry,
      localZone,
      openCountry,
    ]
  );

  return (
    <Screen padded={false}>
      <View style={styles.root}>
        <FlatList
          key={`world-clock-grid-${columns}`}
          data={filtered}
          numColumns={columns}
          keyExtractor={(item) => item.code}
          renderItem={renderItem}
          extraData={`${locale}|${timeFormat}|${isRTL}|${mode}|${tileWidth}`}
          ListHeaderComponent={listHeader}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.listContent,
            { width: contentWidth, alignSelf: 'center' },
            filtered.length === 0 ? styles.listContentEmpty : null,
          ]}
          columnWrapperStyle={[
            styles.gridRow,
            { direction: isRTL ? 'rtl' : 'ltr' },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={columns * 2}
          maxToRenderPerBatch={columns * 2}
          windowSize={3}
          updateCellsBatchingPeriod={50}
          onViewableItemsChanged={handleViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
          onScrollBeginDrag={cancelCountryPrefetch}
          removeClippedSubviews={IS_ANDROID}
          ListEmptyComponent={
            <View style={styles.empty}>
              <LinearGradient colors={cardTheme.searchBorder} style={styles.emptyFrame}>
                <LinearGradient
                  colors={[colors.accentSoft, colors.surface]}
                  style={styles.emptyIcon}
                >
                  <Ionicons name="globe-outline" size={32} color={colors.accent} />
                </LinearGradient>
              </LinearGradient>
              <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
                {t('worldClock.empty')}
              </AppText>
            </View>
          }
        />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    headerWrap: {},
    refreshBtn: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: 5,
      height: 36,
      paddingHorizontal: 11,
      borderRadius: radius.full,
      borderWidth: 1,
    },
    refreshBtnPressed: {
      opacity: 0.8,
      transform: [{ scale: 0.96 }],
    },
    refreshText: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: '800' as const,
    },
    inviteWrap: {
      marginTop: spacing.xs,
      marginBottom: spacing.sm,
    },
    invitePressed: {
      opacity: 0.92,
      transform: [{ scale: 0.99 }],
    },
    inviteFrame: {
      borderRadius: radius.lg,
      padding: 1.6,
    },
    inviteCard: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 11,
      borderRadius: radius.lg - 2,
      borderWidth: 1,
    },
    inviteIconWrap: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      shadowColor: '#EC4899',
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 4,
    },
    inviteText: {
      flex: 1,
      fontSize: 12.5,
      lineHeight: 17,
      fontWeight: '700' as const,
      letterSpacing: -0.1,
    },
    inviteChevron: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    heroWrap: {
      paddingBottom: spacing.md,
    },
    heroFrame: {
      borderRadius: radius.xl,
      padding: 1.8,
      shadowColor: '#EC4899',
      shadowOpacity: 0.36,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 10 },
      elevation: 10,
    },
    hero: {
      borderRadius: radius.xl - 2,
      padding: spacing.lg,
      gap: 6,
      overflow: 'hidden',
    },
    heroSheen: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 72,
    },
    heroGlowTop: {
      position: 'absolute',
      width: 190,
      height: 190,
      borderRadius: 95,
      right: -48,
      top: -84,
    },
    heroGlowBottom: {
      position: 'absolute',
      width: 170,
      height: 170,
      borderRadius: 85,
      left: -54,
      bottom: -88,
    },
    heroRing: {
      position: 'absolute',
      width: 150,
      height: 150,
      borderRadius: 75,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.16)',
      right: -18,
      top: -34,
    },
    heroWatermark: {
      position: 'absolute',
      right: -16,
      bottom: -24,
    },
    heroTop: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      gap: spacing.sm,
    },
    heroTag: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
      height: 28,
      paddingHorizontal: 11,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.16)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.24)',
    },
    heroTagText: {
      fontWeight: '700',
    },
    liveBadge: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 5,
      height: 28,
      paddingHorizontal: 11,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.16)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.26)',
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    heroTime: {
      fontSize: 40,
      lineHeight: 46,
      fontWeight: '800',
      letterSpacing: -0.8,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
      textShadowColor: 'rgba(15,23,42,0.22)',
      textShadowRadius: 12,
      textShadowOffset: { width: 0, height: 2 },
    },
    heroMeta: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      flexWrap: 'wrap' as const,
      gap: 8,
    },
    heroCountryChip: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.24)',
      maxWidth: '100%',
    },
    searchWrap: {
      paddingBottom: spacing.md,
    },
    searchShell: {
      borderRadius: radius.full,
      shadowOpacity: 0.2,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 5 },
      elevation: 5,
    },
    searchBorder: {
      padding: 2,
      borderRadius: radius.full,
    },
    searchBox: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: spacing.sm,
      height: 46,
      paddingLeft: 7,
      paddingRight: 10,
      borderRadius: radius.full,
    },
    searchIconWrap: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: colors.accentSoft,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      color: colors.text,
      paddingVertical: 0,
    },
    clearBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: colors.surfaceStrong,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xxl + spacing.md,
    },
    listContentEmpty: {
      flexGrow: 1,
    },
    gridRow: {
      gap: GRID_GAP,
      marginBottom: 18,
    },
    tile: {
      alignItems: 'center' as const,
      gap: 4,
    },
    tilePressed: {
      opacity: 0.9,
      transform: [{ scale: 0.96 }],
    },
    postsPill: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      alignSelf: 'center' as const,
      gap: 3,
      maxWidth: '100%',
      height: 20,
      paddingHorizontal: 7,
      borderRadius: radius.full,
      borderWidth: 1,
      marginBottom: 2,
      zIndex: 2,
    },
    postsText: {
      fontSize: 9.5,
      lineHeight: 12,
      fontWeight: '800' as const,
      letterSpacing: 0.1,
      flexShrink: 1,
    },
    avatarWrap: {
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 7,
    },
    avatarFrame: {
      padding: 3,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    avatarRing: {
      flex: 1,
      alignSelf: 'stretch' as const,
      padding: 2.5,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    avatarInner: {
      flex: 1,
      alignSelf: 'stretch' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      overflow: 'hidden' as const,
    },
    avatarInnerSolid: {
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderWidth: 2.5,
      overflow: 'hidden' as const,
    },
    avatarGloss: {
      position: 'absolute' as const,
      top: 4,
      left: 11,
      width: 42,
      height: 20,
      borderRadius: 20,
      backgroundColor: 'rgba(255,255,255,0.34)',
      transform: [{ rotate: '-14deg' }],
    },
    flag: {
      textAlign: 'center' as const,
    },
    newBadge: {
      position: 'absolute' as const,
      top: -2,
      end: -4,
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 5,
      backgroundColor: '#16A34A',
      borderWidth: 1.8,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      zIndex: 2,
      elevation: 4,
    },
    newBadgeText: {
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '800' as const,
      letterSpacing: -0.1,
    },
    countryName: {
      marginTop: 5,
      fontSize: 13.5,
      lineHeight: 17,
      fontWeight: '700' as const,
      letterSpacing: -0.1,
      textAlign: 'center' as const,
      maxWidth: '100%',
    },
    time: {
      fontSize: 13.5,
      lineHeight: 17,
      fontWeight: '800' as const,
      fontVariant: ['tabular-nums'] as const,
      letterSpacing: -0.1,
      textAlign: 'center' as const,
      maxWidth: '100%',
    },
    offsetRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: 3,
      maxWidth: '100%',
    },
    offsetText: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '700' as const,
      flexShrink: 1,
    },
    empty: {
      flex: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: spacing.md,
      paddingVertical: spacing.xxl,
    },
    emptyFrame: {
      borderRadius: 38,
      padding: 2,
      shadowColor: '#EC4899',
      shadowOpacity: 0.2,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 5 },
      elevation: 4,
    },
    emptyIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
  })
);
