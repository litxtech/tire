import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import type { FeedPost } from '@/features/feed/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { fetchStarFeatured, STAR_GOLD } from './api';
import type { StarFeaturedItem, StarFeaturedSection } from './types';

const CARD_WIDTH = 132;
const CARD_HEIGHT = 176;

const SECTION_KEYS: Record<StarFeaturedSection, TranslationKey> = {
  weekly_winners: 'star.featured.weekly',
  gold: 'star.featured.gold',
  silver: 'star.featured.silver',
  bronze: 'star.featured.bronze',
  top_rated: 'star.featured.topRated',
};

const SECTION_ICONS: Record<
  StarFeaturedSection,
  { idle: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap; tint: string }
> = {
  weekly_winners: { idle: 'trophy-outline', active: 'trophy', tint: STAR_GOLD },
  gold: { idle: 'medal-outline', active: 'medal', tint: '#F5B301' },
  silver: { idle: 'medal-outline', active: 'medal', tint: '#C7CEDA' },
  bronze: { idle: 'medal-outline', active: 'medal', tint: '#D08A4A' },
  top_rated: { idle: 'star-outline', active: 'star', tint: STAR_GOLD },
};

const PLACEMENT_COLORS: Record<string, string> = {
  gold: '#F5B301',
  silver: '#C7CEDA',
  bronze: '#D08A4A',
  top_rated: STAR_GOLD,
  editorial: '#8B7CFF',
};

// Ray, sekmeler arasında sökülüp yeniden kurulsa da boş iskelet göstermesin:
// son başarılı veri modül düzeyinde tutulur ve anında geri çizilir.
interface StarRailCacheEntry {
  sections: Map<StarFeaturedSection, StarFeaturedItem[]>;
  section: StarFeaturedSection;
  loadedAt: number;
}

let starRailCache: StarRailCacheEntry | null = null;
const STAR_RAIL_TTL = 5 * 60_000;

function placementIcon(type: StarFeaturedItem['placementType']): keyof typeof Ionicons.glyphMap {
  if (type === 'gold' || type === 'silver' || type === 'bronze') return 'trophy';
  if (type === 'editorial') return 'sparkles';
  return 'star';
}

function formatAverage(average: number | null): string {
  return average === null || !Number.isFinite(average) ? '—' : average.toFixed(1);
}

function FeaturedCard({ item, onPress }: { item: StarFeaturedItem; onPress: () => void }) {
  const { t } = useI18n();
  const post = item.post;
  const media = post.media[0];
  const cover = media?.thumbUrl ?? (media?.kind === 'photo' ? media.url : null);
  const accent = PLACEMENT_COLORS[item.placementType] ?? STAR_GOLD;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('star.featured.cardLabel', {
        username: post.username,
        rating: formatAverage(post.starAverage),
      })}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.84 } : null]}
    >
      {cover ? (
        <Image
          source={{ uri: cover }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={140}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.cardFallback]}>
          <Ionicons name={media?.kind === 'video' ? 'videocam-outline' : 'image-outline'} size={24} color={colors.muted} />
        </View>
      )}

      <LinearGradient
        colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.02)', 'rgba(0,0,0,0.78)']}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={[styles.placementBadge, { borderColor: accent, backgroundColor: 'rgba(8,6,14,0.6)' }]}>
        <Ionicons name={placementIcon(item.placementType)} size={10} color={accent} />
      </View>

      {media?.kind === 'video' ? (
        <View style={styles.videoBadge}>
          <Ionicons name="play" size={8} color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.cardFooter}>
        <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.cardName}>
          @{post.username}
        </AppText>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={10} color={STAR_GOLD} />
          <AppText variant="small" color="#FFFFFF" style={styles.ratingText}>
            {formatAverage(post.starAverage)}
          </AppText>
          <AppText variant="small" color="rgba(255,255,255,0.66)" style={styles.ratingCount}>
            ({post.starRatingCount})
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

export function StarFeaturedRail({ refreshToken = 0 }: { refreshToken?: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const initialSection = starRailCache?.section ?? 'weekly_winners';
  const initialItems = starRailCache?.sections.get(initialSection) ?? [];
  const cacheRef = useRef(
    new Map<StarFeaturedSection, StarFeaturedItem[]>(starRailCache?.sections ?? [])
  );
  const requestRef = useRef(0);
  const tokenRef = useRef(refreshToken);
  const userTouchedRef = useRef(false);
  const emptySettledRef = useRef(false);
  const loadedSectionRef = useRef<StarFeaturedSection | null>(
    initialItems.length > 0 ? initialSection : null
  );
  const [section, setSection] = useState<StarFeaturedSection>(initialSection);
  const [items, setItems] = useState<StarFeaturedItem[]>(initialItems);
  const [loading, setLoading] = useState(initialItems.length === 0);
  const [failed, setFailed] = useState(false);

  const persistCache = useCallback((nextSection: StarFeaturedSection) => {
    starRailCache = {
      sections: new Map(cacheRef.current),
      section: nextSection,
      loadedAt: Date.now(),
    };
  }, []);

  const load = useCallback(async (target: StarFeaturedSection, force: boolean) => {
    const requestId = ++requestRef.current;
    const cached = force ? undefined : cacheRef.current.get(target);
    // Boş "Haftanın Kazananları" önbelleği En Yüksek Puan yedeğini atlamasın;
    // aksi hâlde bölüm bir açılışta görünüp diğerinde kayboluyordu.
    const useCache =
      cached !== undefined &&
      (cached.length > 0 ||
        userTouchedRef.current ||
        target !== 'weekly_winners' ||
        emptySettledRef.current);
    if (useCache) {
      loadedSectionRef.current = target;
      setItems(cached);
      setFailed(false);
      setLoading(false);
      // Sekme değişimi önbellekten karşılandıysa modül kopyasında da güncel tut.
      if (starRailCache) {
        starRailCache = {
          ...starRailCache,
          sections: new Map(cacheRef.current),
          section: target,
        };
      }
      return;
    }
    // Bölüm değişirken eski bölümün kartları yeni sekmenin altında kalmasın.
    if (loadedSectionRef.current !== target) setItems([]);
    setLoading(true);
    try {
      const list = await fetchStarFeatured(target);
      cacheRef.current.set(target, list);
      if (requestRef.current !== requestId) return;

      // Boş "Haftanın Kazananları" bölümü keşfet akışını kapatmasın:
      // ilk açılışta içerik varsa En Yüksek Puan'a geçilir. Hiç içerik yoksa
      // ray gizlenmez; sabit boş durum gösterilir.
      if (!userTouchedRef.current && target === 'weekly_winners' && list.length === 0) {
        const fallback = await fetchStarFeatured('top_rated');
        cacheRef.current.set('top_rated', fallback);
        if (requestRef.current !== requestId) return;
        if (fallback.length > 0) {
          emptySettledRef.current = false;
          loadedSectionRef.current = 'top_rated';
          setSection('top_rated');
          setItems(fallback);
        } else {
          emptySettledRef.current = true;
          loadedSectionRef.current = 'weekly_winners';
          setItems([]);
        }
        setFailed(false);
        setLoading(false);
        persistCache(fallback.length > 0 ? 'top_rated' : 'weekly_winners');
        return;
      }

      loadedSectionRef.current = target;
      setItems(list);
      setFailed(false);
      setLoading(false);
      persistCache(target);
    } catch {
      if (requestRef.current !== requestId) return;
      // Geçici bir ağ hatası mevcut rayı silmesin; içerik yoksa tekrar dene.
      if (loadedSectionRef.current !== target) setItems([]);
      setFailed(true);
      setLoading(false);
    }
  }, [persistCache]);

  useFocusEffect(
    useCallback(() => {
      const forced = tokenRef.current !== refreshToken;
      tokenRef.current = refreshToken;
      // Modül önbelleği bayatladıysa kartlar ekranda kalırken arka planda tazelenir.
      const stale = !starRailCache || Date.now() - starRailCache.loadedAt > STAR_RAIL_TTL;
      void load(section, forced || stale);
    }, [load, refreshToken, section])
  );

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    []
  );

  const queue = useMemo(() => items.map((item) => item.post.id), [items]);

  const openPost = useCallback(
    (post: FeedPost, index: number) => {
      const media = post.media[0];
      const poster = media ? (media.kind === 'photo' ? media.url : media.thumbUrl) : null;
      router.push({
        pathname: '/post/[id]',
        params: {
          id: post.id,
          poster: poster ?? '',
          url: media?.url ?? '',
          kind: media?.kind ?? '',
          ids: JSON.stringify(queue),
          index: String(index >= 0 ? index : 0),
        },
      });
    },
    [queue, router]
  );

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('star.featured.open')}
        onPress={() => router.push('/star')}
        style={({ pressed }) => [styles.headerRow, pressed ? { opacity: 0.8 } : null]}
      >
        <View style={styles.titleRow}>
          <View style={styles.starBadge}>
            <Ionicons name="star" size={12} color={STAR_GOLD} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="heading" style={styles.title}>
              {t('star.featured.title')}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {t('star.featured.subtitle')}
            </AppText>
          </View>
        </View>
        <View style={styles.openPill}>
          <AppText variant="small" color={STAR_GOLD} style={styles.openText}>
            {t('star.featured.open')}
          </AppText>
          <Ionicons name="chevron-forward" size={12} color={STAR_GOLD} />
        </View>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {(Object.keys(SECTION_KEYS) as StarFeaturedSection[]).map((key) => {
          const active = key === section;
          const meta = SECTION_ICONS[key];
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                userTouchedRef.current = true;
                if (key === section) return;
                setSection(key);
              }}
              style={({ pressed }) => [
                styles.chip,
                active ? styles.chipActive : null,
                pressed ? { opacity: 0.8 } : null,
              ]}
            >
              <Ionicons
                name={active ? meta.active : meta.idle}
                size={12}
                color={active ? meta.tint : colors.muted}
              />
              <AppText
                variant="small"
                color={active ? STAR_GOLD : colors.textSecondary}
                style={{ fontWeight: active ? '700' : '600' }}
              >
                {t(SECTION_KEYS[key])}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && items.length === 0 ? (
        <View style={styles.skeletonRow}>
          {[0, 1, 2].map((key) => (
            <View key={key} style={styles.skeletonCard} />
          ))}
        </View>
      ) : items.length === 0 ? (
        <Pressable
          accessibilityRole={failed ? 'button' : undefined}
          disabled={!failed}
          onPress={() => void load(section, true)}
          style={({ pressed }) => [styles.emptyBox, pressed ? { opacity: 0.8 } : null]}
        >
          <Ionicons
            name={failed ? 'cloud-offline-outline' : 'star-outline'}
            size={18}
            color={colors.muted}
          />
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
            {failed ? t('star.errors.load') : t('star.featured.empty')}
          </AppText>
          {failed ? (
            <AppText variant="small" color={STAR_GOLD} style={{ fontWeight: '700' }}>
              {t('common.retry')}
            </AppText>
          ) : null}
        </Pressable>
      ) : (
        <FlatList
          horizontal
          data={items}
          keyExtractor={(item) => `${item.placementType}:${item.post.id}`}
          showsHorizontalScrollIndicator={false}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={3}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={styles.cardsRow}
          renderItem={({ item, index }) => (
            <FeaturedCard item={item} onPress={() => openPost(item.post, index)} />
          )}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  container: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(245,179,1,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.35)',
  },
  openText: {
    fontWeight: '700',
  },
  starBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,179,1,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.38)',
  },
  title: {
    fontSize: 16,
    letterSpacing: 0.4,
  },
  chipsRow: {
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: 'rgba(245,179,1,0.16)',
    borderColor: 'rgba(245,179,1,0.55)',
  },
  skeletonRow: {
    height: CARD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  skeletonCard: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  cardsRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: 2,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.22)',
  },
  cardFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  placementBadge: {
    position: 'absolute',
    top: 7,
    start: 7,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBadge: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  cardFooter: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingHorizontal: 9,
    paddingBottom: 8,
    gap: 2,
  },
  cardName: {
    fontWeight: '700',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontWeight: '700',
  },
  ratingCount: {
    fontSize: 9,
  },
}));
