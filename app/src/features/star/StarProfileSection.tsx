import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import type { FeedPost } from '@/features/feed/types';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { useFeature } from '@/features/featureControls';
import { fetchStarProfileSummary, STAR_GOLD } from './api';
import type { StarBadgeType, StarProfileSummary } from './types';

const BADGE_COLORS: Record<StarBadgeType, string> = {
  gold: '#F5B301',
  silver: '#C7CEDA',
  bronze: '#D08A4A',
};

const BADGE_KEYS: Record<StarBadgeType, TranslationKey> = {
  gold: 'star.profile.badgeGold',
  silver: 'star.profile.badgeSilver',
  bronze: 'star.profile.badgeBronze',
};

const MINI_WIDTH = 96;
const MINI_HEIGHT = 122;

/**
 * STAR vitrini her profil açılışında yeniden çekilirse bölüm sayfaya geç
 * yerleşir. Özet oturum içinde kullanıcı bazında tutulur ve kısa süre
 * bayatlamadan ekranda kalır.
 */
const SUMMARY_TTL_MS = 60_000;
const summaryCache = new Map<string, { summary: StarProfileSummary; loadedAt: number }>();

function formatAverage(average: number | null): string {
  return average === null || !Number.isFinite(average) ? '—' : average.toFixed(1);
}

export function StarProfileSection({ userId }: { userId: string }) {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const starSectionOn = useFeature('profile.star_section');
  const [summary, setSummary] = useState<StarProfileSummary | null>(
    () => summaryCache.get(userId)?.summary ?? null
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!starSectionOn) {
        setSummary(null);
        return () => {
          active = false;
        };
      }
      const cachedNow = summaryCache.get(userId) ?? null;
      if (cachedNow && Date.now() - cachedNow.loadedAt < SUMMARY_TTL_MS) {
        setSummary(cachedNow.summary);
        return () => {
          active = false;
        };
      }
      fetchStarProfileSummary(userId)
        .then((next) => {
          if (!active) return;
          summaryCache.set(userId, { summary: next, loadedAt: Date.now() });
          setSummary(next);
        })
        .catch(() => {
          // STAR vitrinini yüklemek profili engellemez.
        });
      return () => {
        active = false;
      };
    }, [starSectionOn, userId])
  );

  const bestPosts = summary?.bestPosts ?? [];
  const queue = useMemo(() => (summary?.bestPosts ?? []).map((entry) => entry.post.id), [summary]);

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

  if (!starSectionOn || !summary || summary.hidden) return null;
  if (!summary.badge && summary.finalistCount === 0 && bestPosts.length === 0) return null;

  const badgeType = summary.badge?.badgeType ?? null;
  const accent = badgeType ? BADGE_COLORS[badgeType] : STAR_GOLD;
  const awardChips: { type: StarBadgeType; count: number }[] = [
    { type: 'gold', count: summary.gold },
    { type: 'silver', count: summary.silver },
    { type: 'bronze', count: summary.bronze },
  ];
  const showAwards =
    badgeType !== null || awardChips.some((chip) => chip.count > 0) || summary.finalistCount > 0;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={[styles.trophyBox, { borderColor: accent, backgroundColor: 'rgba(245,179,1,0.1)' }]}>
          <Ionicons name="trophy" size={15} color={accent} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading" style={{ fontSize: 16 }}>
            {t('star.profile.title')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {badgeType
              ? t('star.profile.badgeSubtitle', {
                  badge: summary.badge?.name ?? t(BADGE_KEYS[badgeType]),
                })
              : t('star.profile.subtitle')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('star.featured.open')}
          onPress={() => router.push('/star')}
          style={({ pressed }) => [styles.openPill, pressed ? { opacity: 0.78 } : null]}
        >
          <AppText variant="small" color={STAR_GOLD} style={{ fontWeight: '700' }}>
            {t('star.featured.open')}
          </AppText>
          <Ionicons name="chevron-forward" size={12} color={STAR_GOLD} />
        </Pressable>
      </View>

      {showAwards ? (
        <View style={styles.awardsRow}>
          {awardChips.map((chip) =>
            chip.count > 0 ? (
              <View key={chip.type} style={[styles.awardChip, { borderColor: BADGE_COLORS[chip.type] }]}>
                <Ionicons name="trophy" size={11} color={BADGE_COLORS[chip.type]} />
                <AppText variant="small" style={{ fontWeight: '700' }}>
                  {chip.count}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t(BADGE_KEYS[chip.type])}
                </AppText>
              </View>
            ) : null
          )}
          {summary.finalistCount > 0 ? (
            <View style={[styles.awardChip, { borderColor: colors.borderStrong }]}>
              <Ionicons name="ribbon-outline" size={11} color={colors.textSecondary} />
              <AppText variant="small" style={{ fontWeight: '700' }}>
                {summary.finalistCount}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {t('star.profile.finalist')}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {bestPosts.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <View style={styles.bestHeader}>
            <Ionicons name="star" size={12} color={STAR_GOLD} />
            <AppText variant="caption" style={{ fontWeight: '600' }}>
              {t('star.profile.best')}
            </AppText>
          </View>
          <FlatList
            horizontal
            data={bestPosts}
            keyExtractor={(entry) => entry.post.id}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={3}
            updateCellsBatchingPeriod={40}
            contentContainerStyle={{ gap: spacing.sm }}
            renderItem={({ item, index }) => {
              const media = item.post.media[0];
              const cover = media?.thumbUrl ?? (media?.kind === 'photo' ? media.url : null);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('star.featured.cardLabel', {
                    username: item.post.username,
                    rating: formatAverage(item.average),
                  })}
                  onPress={() => openPost(item.post, index)}
                  style={({ pressed }) => [styles.miniCard, pressed ? { opacity: 0.84 } : null]}
                >
                  {cover ? (
                    <Image
                      source={{ uri: cover }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={120}
                    />
                  ) : (
                    <View style={[StyleSheet.absoluteFill, styles.miniFallback]}>
                      <Ionicons name="image-outline" size={18} color={colors.muted} />
                    </View>
                  )}
                  <LinearGradient
                    colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)']}
                    locations={[0.4, 1]}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                  <View style={styles.miniFooter}>
                    <View style={styles.miniRating}>
                      <Ionicons name="star" size={9} color={STAR_GOLD} />
                      <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                        {formatAverage(item.average)}
                      </AppText>
                    </View>
                    <AppText variant="small" color="rgba(255,255,255,0.7)" style={{ fontSize: 9 }}>
                      {t('star.ratingCount', { count: formatNumber(item.ratingCount) })}
                    </AppText>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  card: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.18)',
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.4)',
    backgroundColor: 'rgba(245,179,1,0.1)',
  },
  trophyBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  awardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  awardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    backgroundColor: colors.background,
  },
  bestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniCard: {
    width: MINI_WIDTH,
    height: MINI_HEIGHT,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceStrong,
  },
  miniFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniFooter: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    padding: 7,
    gap: 1,
  },
  miniRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
}));
