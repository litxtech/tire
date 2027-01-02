import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import {
  fetchGiftLeaderboard,
  fetchGiftWeeks,
  fetchWealthLeaderboard,
  fetchWealthWeeks,
} from '@/features/wealth/api';
import {
  LeaderboardBoard,
  MEDALS,
  type BoardEntry,
} from '@/features/wealth/components/LeaderboardBoard';
import { MyRankBar } from '@/features/wealth/components/MyRankBar';
import type {
  GiftLeaderboard,
  WealthEntry,
  WealthLeaderboard,
  WealthWeek,
} from '@/features/wealth/types';
import { useI18n } from '@/i18n';
import { getDateFormatter } from '@/i18n/formatting';

type LeaderboardTab = 'wealth' | 'gifts';

interface LeaderboardView {
  weekStart: string;
  weekEnd: string;
  isCurrent: boolean;
  isFinalized: boolean;
  participantCount: number;
  totalCoins: number;
  entries: BoardEntry[];
  me: BoardEntry | null;
  settingsEnabled: boolean;
}

function normalizeWealth(board: WealthLeaderboard): LeaderboardView {
  return board;
}

function normalizeGift(board: GiftLeaderboard): LeaderboardView {
  return {
    weekStart: board.weekStart,
    weekEnd: board.weekEnd,
    isCurrent: board.isCurrent,
    isFinalized: board.isFinalized,
    participantCount: board.participantCount,
    totalCoins: board.totalCoins,
    entries: board.entries.map((entry) => ({ ...entry })),
    me: board.me ? { ...board.me } : null,
    settingsEnabled: board.settingsEnabled,
  };
}

function useWeekLabel() {
  const { locale, t } = useI18n();
  return useCallback(
    (week: WealthWeek) => {
      if (week.isCurrent) return t('wealth.currentWeek');
      const start = new Date(`${week.weekStart}T12:00:00`);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      const fmt = getDateFormatter(locale, { day: 'numeric', month: 'short' });
      return `${fmt.format(start)} – ${fmt.format(end)}`;
    },
    [locale, t]
  );
}

export default function WealthScreen() {
  return (
    <FeatureGuard feature="wealth.screen">
      <WealthScreenInner />
    </FeatureGuard>
  );
}

function WealthScreenInner() {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const weekLabel = useWeekLabel();
  const wealthTabOn = useFeature('wealth.tab_wealth');
  const giftsTabOn = useFeature('wealth.tab_gifts');
  const params = useLocalSearchParams<{ tab?: string }>();
  const paramTab: LeaderboardTab = params.tab === 'gifts' ? 'gifts' : 'wealth';
  const [tabChoice, setTabChoice] = useState<{ param: LeaderboardTab; value: LeaderboardTab }>(
    () => ({ param: paramTab, value: paramTab })
  );
  // Rota parametresi değişince seçim geçersizleşir; efektle state yazmak
  // yerine aktif sekmeyi türetiyoruz.
  const rawTab = tabChoice.param === paramTab ? tabChoice.value : paramTab;
  const activeTab: LeaderboardTab =
    rawTab === 'gifts' ? (giftsTabOn ? 'gifts' : 'wealth') : wealthTabOn ? 'wealth' : 'gifts';

  const [weeks, setWeeks] = useState<WealthWeek[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ tab: LeaderboardTab; view: LeaderboardView } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Sekme değişince eski sekmenin listesi anında gizlenir.
  const board = loaded && loaded.tab === activeTab ? loaded.view : null;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(false);
      (async () => {
        try {
          let nextWeeks: WealthWeek[];
          let nextBoard: LeaderboardView;
          if (activeTab === 'gifts') {
            [nextWeeks, nextBoard] = await Promise.all([
              fetchGiftWeeks(),
              fetchGiftLeaderboard(selectedWeek).then(normalizeGift),
            ]);
          } else {
            [nextWeeks, nextBoard] = await Promise.all([
              fetchWealthWeeks(),
              fetchWealthLeaderboard(selectedWeek).then(normalizeWealth),
            ]);
          }
          if (!active) return;
          setWeeks(nextWeeks);
          setLoaded({ tab: activeTab, view: nextBoard });
        } catch {
          if (active) setError(true);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
      // refreshKey yalnızca elle yenilemeyi tetiklemek için bağımlılıkta tutulur.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, selectedWeek, refreshKey])
  );

  function selectTab(next: LeaderboardTab) {
    if (next === activeTab) return;
    setTabChoice({ param: paramTab, value: next });
  }

  function openProfile(entry: WealthEntry) {
    if (!entry.userId) return;
    prefetchPublicProfile({ id: entry.userId, username: entry.username });
    router.push({
      pathname: '/u/[username]',
      params: { username: entry.username, id: entry.userId },
    });
  }

  const entries = board?.settingsEnabled ? board.entries.slice(0, 10) : [];
  const isGifts = activeTab === 'gifts';
  // Rozet/medalyon vurgusu sekmenin tonunu taşır: hediyede accent, parada altın.
  const tone = isGifts ? colors.accent : MEDALS[1].ring;
  const toneInk = isGifts ? colors.onPrimary : MEDALS[1].ink;
  const toneSoft = isGifts ? colors.accentSoft : colors.coinSoft;
  const toneIcon = isGifts ? colors.accent : colors.coin;

  // Listeye giremeyen (11+) kullanıcı için ekranın altına sabitlenen bar.
  const myRankEntry =
    board?.settingsEnabled && entries.length > 0 && board.me && board.me.rank > 10
      ? board.me
      : null;

  const tabs = [
    { key: 'wealth' as const, label: t('wealth.tab.wealth'), icon: 'trophy' as const },
    { key: 'gifts' as const, label: t('wealth.tab.gifts'), icon: 'gift' as const },
  ].filter((item) => (item.key === 'wealth' ? wealthTabOn : giftsTabOn));

  return (
    <View style={styles.root}>
      <Screen scroll style={myRankEntry ? { paddingBottom: 104 + insets.bottom } : undefined}>
        <BackHeader
          title={isGifts ? t('wealth.giftTitle') : t('wealth.title')}
          right={
            user ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('wealth.refresh')}
                hitSlop={8}
                onPress={() => setRefreshKey((key) => key + 1)}
                style={({ pressed }) => [styles.refreshBtn, pressed ? styles.pressed : null]}
              >
                <Ionicons name="refresh" size={17} color={colors.textSecondary} />
              </Pressable>
            ) : null
          }
        />

        {tabs.length > 1 ? (
          <View style={styles.segment}>
            {tabs.map((item) => {
              const active = activeTab === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => selectTab(item.key)}
                  style={({ pressed }) => [
                    styles.segmentItem,
                    active ? styles.segmentItemActive : null,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={13}
                    color={active ? colors.onPrimary : colors.textSecondary}
                  />
                  <AppText
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[styles.segmentText, active ? styles.segmentTextActive : null]}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <LinearGradient
          colors={[toneSoft, colors.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          {/* Dekoratif ışık kütleleri ve büyük ikon; dokunuşu engellemez. */}
          <View
            pointerEvents="none"
            style={[styles.heroOrb, styles.heroOrbTop, { backgroundColor: `${tone}24` }]}
          />
          <View
            pointerEvents="none"
            style={[styles.heroOrb, styles.heroOrbBottom, { backgroundColor: `${tone}14` }]}
          />
          <Ionicons
            pointerEvents="none"
            name={isGifts ? 'gift' : 'trophy'}
            size={132}
            color={`${tone}1C`}
            style={styles.heroWatermark}
          />

          <View style={styles.heroHead}>
            <LinearGradient
              colors={[tone, isGifts ? colors.accent : MEDALS[1].glow]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.medallion}
            >
              <Ionicons name={isGifts ? 'gift' : 'trophy'} size={20} color={toneInk} />
            </LinearGradient>
            <View style={styles.heroTitles}>
              <AppText style={styles.heroTitle}>
                {isGifts ? t('wealth.giftInfoTitle') : t('wealth.infoTitle')}
              </AppText>
              <AppText style={styles.heroInfo}>
                {isGifts ? t('wealth.giftInfo') : t('wealth.info')}
              </AppText>
            </View>
          </View>

          {board ? (
            <View style={styles.statRow}>
              <View style={styles.statTile}>
                <View style={[styles.statIcon, { backgroundColor: `${tone}26` }]}>
                  <Ionicons name="people" size={13} color={toneIcon} />
                </View>
                <AppText numberOfLines={1} style={styles.statText}>
                  {t('wealth.participants', { count: formatNumber(board.participantCount) })}
                </AppText>
              </View>
              <View style={styles.statTile}>
                <View style={[styles.statIcon, { backgroundColor: `${tone}26` }]}>
                  <Ionicons
                    name={isGifts ? 'ribbon' : 'cash'}
                    size={13}
                    color={toneIcon}
                  />
                </View>
                <AppText numberOfLines={1} style={styles.statText}>
                  {t('wealth.totalCoins', { coins: formatNumber(board.totalCoins) })}
                </AppText>
              </View>
            </View>
          ) : null}

          <View style={styles.resetPill}>
            <Ionicons name="sync-outline" size={11} color={colors.textSecondary} />
            <AppText style={styles.resetText}>{t('wealth.weekReset')}</AppText>
          </View>
        </LinearGradient>

        {weeks.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.weeks}
            contentContainerStyle={styles.weeksContent}
          >
            {weeks.map((week) => {
              const active = week.weekStart === (selectedWeek ?? board?.weekStart);
              return (
                <Pressable
                  key={week.weekStart}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelectedWeek(week.isCurrent ? null : week.weekStart)}
                  style={({ pressed }) => [
                    styles.weekChip,
                    active ? { backgroundColor: tone, borderColor: tone } : null,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  {week.isCurrent ? (
                    <Ionicons
                      name="flame"
                      size={11}
                      color={active ? toneInk : colors.textSecondary}
                    />
                  ) : null}
                  <AppText
                    style={[
                      styles.weekChipText,
                      active ? { color: toneInk, fontWeight: '800' } : null,
                    ]}
                  >
                    {weekLabel(week)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {error ? (
          <View style={styles.block}>
            <Notice tone="error" message={t('wealth.errors.load')} />
          </View>
        ) : null}

        {loading && !board ? (
          <View style={styles.skeleton}>
            <View style={styles.skeletonPodium} />
            <View style={styles.skeletonCard}>
              <View style={styles.skeletonRow} />
              <View style={styles.skeletonRow} />
              <View style={styles.skeletonRowLast} />
            </View>
          </View>
        ) : null}

        {board && !board.settingsEnabled ? (
          <View style={styles.block}>
            <Notice
              tone="info"
              message={isGifts ? t('wealth.giftDisabled') : t('wealth.disabled')}
            />
          </View>
        ) : null}

        {board?.settingsEnabled && entries.length === 0 ? (
          <View style={styles.empty}>
            <LinearGradient
              colors={[colors.surfaceStrong, colors.surface]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.emptyMedallion}
            >
              <Ionicons
                name={isGifts ? 'gift-outline' : 'trophy-outline'}
                size={28}
                color={colors.muted}
              />
            </LinearGradient>
            <AppText style={styles.emptyTitle}>
              {isGifts ? t('wealth.giftEmpty') : t('wealth.empty')}
            </AppText>
            <AppText style={styles.emptyHint}>
              {isGifts ? t('wealth.giftEmptyHint') : t('wealth.emptyHint')}
            </AppText>
          </View>
        ) : null}

        {entries.length > 0 ? (
          <LeaderboardBoard entries={entries} mode={activeTab} onOpen={openProfile} />
        ) : null}
      </Screen>

      {myRankEntry ? (
        <MyRankBar
          entry={myRankEntry}
          mode={activeTab}
          bottomInset={insets.bottom}
          onOpen={openProfile}
        />
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    pressed: {
      opacity: 0.85,
    },
    block: {
      marginTop: spacing.lg,
    },
    refreshBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 3,
      gap: 3,
    },
    segmentItem: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 9,
      paddingHorizontal: 6,
      borderRadius: radius.full,
      backgroundColor: 'transparent',
    },
    segmentItemActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    hero: {
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.md,
      marginTop: spacing.lg,
      // Dekoratif ışık kütleleri kartın dışına taşmasın.
      overflow: 'hidden',
    },
    heroOrb: {
      position: 'absolute',
      borderRadius: radius.full,
    },
    heroOrbTop: {
      width: 170,
      height: 170,
      top: -76,
      right: -48,
    },
    heroOrbBottom: {
      width: 130,
      height: 130,
      bottom: -64,
      left: -36,
    },
    heroWatermark: {
      position: 'absolute',
      right: -14,
      top: -18,
    },
    heroHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    medallion: {
      width: 46,
      height: 46,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      shadowOpacity: 0.28,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 5,
    },
    heroTitles: {
      flex: 1,
      gap: 3,
    },
    heroTitle: {
      fontSize: 17.5,
      lineHeight: 22,
      fontWeight: '800',
      color: colors.text,
    },
    heroInfo: {
      fontSize: 12.5,
      lineHeight: 17.5,
      color: colors.textSecondary,
    },
    statRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statTile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.background,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    statIcon: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statText: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: '800',
      color: colors.text,
      flexShrink: 1,
    },
    resetPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resetText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    weeks: {
      marginTop: spacing.lg,
      // Yatay liste dikey alanda büyürse ekranın geri kalanını ezer.
      flexGrow: 0,
    },
    weeksContent: {
      gap: spacing.sm,
      paddingVertical: 1,
      paddingEnd: spacing.xs,
    },
    weekChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.md,
      paddingVertical: 7.5,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    weekChipText: {
      fontSize: 12,
      lineHeight: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    skeleton: {
      marginTop: spacing.xl,
      gap: spacing.lg,
    },
    skeletonPodium: {
      height: 148,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    skeletonCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.md,
    },
    skeletonRow: {
      height: 38,
      borderRadius: radius.sm,
      backgroundColor: colors.background,
    },
    skeletonRowLast: {
      height: 38,
      borderRadius: radius.sm,
      backgroundColor: colors.background,
      opacity: 0.6,
    },
    empty: {
      paddingVertical: spacing.xl,
      alignItems: 'center',
      gap: spacing.sm,
    },
    emptyMedallion: {
      width: 74,
      height: 74,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    emptyTitle: {
      fontSize: 15.5,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.text,
      textAlign: 'center',
    },
    emptyHint: {
      fontSize: 12.5,
      lineHeight: 17,
      color: colors.textSecondary,
      textAlign: 'center',
      maxWidth: 300,
    },
  })
);
