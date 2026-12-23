import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import {
  fetchGiftLeaderboard,
  fetchGiftWeeks,
  fetchWealthLeaderboard,
  fetchWealthWeeks,
} from '@/features/wealth/api';
import type {
  GiftLeaderboard,
  WealthEntry,
  WealthLeaderboard,
  WealthWeek,
} from '@/features/wealth/types';
import { useI18n } from '@/i18n';
import { getDateFormatter } from '@/i18n/formatting';

type LeaderboardTab = 'wealth' | 'gifts';

interface BoardRow extends WealthEntry {
  giftCount?: number;
}

interface LeaderboardView {
  weekStart: string;
  weekEnd: string;
  isCurrent: boolean;
  isFinalized: boolean;
  participantCount: number;
  totalCoins: number;
  entries: BoardRow[];
  me: BoardRow | null;
  settingsEnabled: boolean;
}

const MEDALS: Record<number, { ring: string; soft: string; icon: 'trophy' | 'medal' }> = {
  1: { ring: '#E8B923', soft: '#FFF6D9', icon: 'trophy' },
  2: { ring: '#A7ADBB', soft: '#F2F3F7', icon: 'medal' },
  3: { ring: '#C07A4A', soft: '#FBEDE3', icon: 'medal' },
};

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

function levelLabel(entry: WealthEntry, locale: string): string | null {
  const name = entry.levelName?.[locale] ?? entry.levelName?.en;
  if (name) return name;
  return entry.levelCode ? entry.levelCode.replace(/_/g, ' ').toUpperCase() : null;
}

export default function WealthScreen() {
  return (
    <FeatureGuard feature="wealth.screen">
      <WealthScreenInner />
    </FeatureGuard>
  );
}

function WealthScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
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
  const [loaded, setLoaded] = useState<{ tab: LeaderboardTab; view: LeaderboardView } | null>(null);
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
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const myRank = board?.me && board.me.rank > 10 ? board.me : null;

  return (
    <Screen scroll>
      <BackHeader
        title={activeTab === 'gifts' ? t('wealth.giftTitle') : t('wealth.title')}
        right={
          user ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('wealth.refresh')}
              hitSlop={8}
              onPress={() => setRefreshKey((key) => key + 1)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="refresh" size={18} color={colors.text} />
            </Pressable>
          ) : null
        }
      />

      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 3,
          marginBottom: spacing.lg,
          gap: 3,
        }}
      >
        {(
          [
            { key: 'wealth' as const, label: t('wealth.tab.wealth'), icon: 'trophy' as const },
            { key: 'gifts' as const, label: t('wealth.tab.gifts'), icon: 'gift' as const },
          ]
        ).filter((item) => (item.key === 'wealth' ? wealthTabOn : giftsTabOn)).map((item) => {
          const active = activeTab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => selectTab(item.key)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                paddingVertical: 9,
                paddingHorizontal: 6,
                borderRadius: radius.full,
                backgroundColor: active ? colors.primary : 'transparent',
              }}
            >
              <Ionicons
                name={item.icon}
                size={13}
                color={active ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="small"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={{ fontWeight: active ? '700' : '600' }}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
              >
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <LinearGradient
        colors={[activeTab === 'gifts' ? colors.accentSoft : colors.coinSoft, colors.surface]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          gap: 6,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons
            name={activeTab === 'gifts' ? 'gift' : 'trophy'}
            size={20}
            color={activeTab === 'gifts' ? colors.accent : MEDALS[1].ring}
          />
          <AppText variant="heading">
            {activeTab === 'gifts' ? t('wealth.giftInfoTitle') : t('wealth.infoTitle')}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {activeTab === 'gifts' ? t('wealth.giftInfo') : t('wealth.info')}
        </AppText>
        {board ? (
          <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: 2 }}>
            <AppText variant="small" color={colors.muted}>
              {t('wealth.participants', { count: formatNumber(board.participantCount) })}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {t('wealth.totalCoins', { coins: formatNumber(board.totalCoins) })}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="sync-outline" size={11} color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            {t('wealth.weekReset')}
          </AppText>
        </View>
      </LinearGradient>

      {weeks.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
          {weeks.map((week) => {
            const active = week.weekStart === (selectedWeek ?? board?.weekStart);
            return (
              <Pressable
                key={week.weekStart}
                onPress={() => setSelectedWeek(week.isCurrent ? null : week.weekStart)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 7,
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                }}
              >
                <AppText variant="small" color={active ? colors.accent : colors.textSecondary}>
                  {weekLabel(week)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {error ? (
        <View style={{ marginTop: spacing.lg }}>
          <Notice tone="error" message={t('wealth.errors.load')} />
        </View>
      ) : null}

      {loading && !board ? (
        <View style={{ paddingTop: spacing.md, gap: spacing.md }}>
          <View style={{ height: 72, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 132, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 94, borderRadius: radius.lg, backgroundColor: colors.surface }} />
        </View>
      ) : null}

      {board && !board.settingsEnabled ? (
        <View style={{ marginTop: spacing.lg }}>
          <Notice
            tone="info"
            message={activeTab === 'gifts' ? t('wealth.giftDisabled') : t('wealth.disabled')}
          />
        </View>
      ) : null}

      {board?.settingsEnabled && entries.length === 0 ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={activeTab === 'gifts' ? 'gift-outline' : 'trophy-outline'}
              size={30}
              color={colors.muted}
            />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {activeTab === 'gifts' ? t('wealth.giftEmpty') : t('wealth.empty')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {activeTab === 'gifts' ? t('wealth.giftEmptyHint') : t('wealth.emptyHint')}
          </AppText>
        </View>
      ) : null}

      {entries.length > 0 ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: spacing.sm,
              marginTop: spacing.xl,
            }}
          >
            {[podium[1], podium[0], podium[2]].map((entry, index) => {
              // Boş kürsü yuvası sıra numarasıyla anahtarlanırsa, 2. sıradaki
              // kullanıcının `2` anahtarıyla çakışır; ayrı bir anahtar kullanılır.
              if (!entry) return <View key={`empty-${index}`} style={{ flex: 1 }} />;
              const isFirst = entry.rank === 1;
              const medal = MEDALS[entry.rank] ?? MEDALS[3];
              return (
                <Pressable
                  key={entry.rank}
                  disabled={!entry.userId}
                  onPress={() => openProfile(entry)}
                  style={{ flex: 1, alignItems: 'center', gap: 6, paddingBottom: isFirst ? 14 : 0 }}
                >
                  {isFirst ? (
                    <Ionicons name="trophy" size={22} color={medal.ring} />
                  ) : null}
                  <View
                    style={{
                      borderRadius: radius.full,
                      borderWidth: 3,
                      borderColor: medal.ring,
                      backgroundColor: medal.soft,
                      padding: 2,
                    }}
                  >
                    <Avatar name={entry.username} size={isFirst ? 76 : 60} userId={entry.userId} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View
                      style={{
                        minWidth: 18,
                        height: 18,
                        paddingHorizontal: 4,
                        borderRadius: 9,
                        backgroundColor: medal.ring,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                        {entry.rank}
                      </AppText>
                    </View>
                    <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600', maxWidth: 96 }}>
                      {entry.username}
                    </AppText>
                  </View>
                  {levelLabel(entry, locale) ? (
                    <AppText variant="small" color={colors.muted} numberOfLines={1}>
                      {levelLabel(entry, locale)}
                    </AppText>
                  ) : null}
                  <View style={{ alignItems: 'center', gap: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: medal.ring,
                        }}
                      />
                      <AppText variant="caption" style={{ fontWeight: '700', color: colors.text }}>
                        {formatNumber(entry.coins)}
                      </AppText>
                    </View>
                    {activeTab === 'gifts' ? (
                      <AppText variant="small" color={colors.muted}>
                        {t('wealth.giftCount', { count: formatNumber(entry.giftCount ?? 0) })}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
            {rest.map((entry) => (
              <Pressable
                key={entry.rank}
                disabled={!entry.userId}
                onPress={() => openProfile(entry)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm + 2,
                }}
              >
                <AppText
                  variant="heading"
                  color={colors.muted}
                  style={{ width: 28, textAlign: 'center' }}
                >
                  {entry.rank}
                </AppText>
                <Avatar name={entry.username} size={42} userId={entry.userId} />
                <View style={{ flex: 1 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                    {entry.username}
                  </AppText>
                  {levelLabel(entry, locale) ? (
                    <AppText variant="small" color={colors.muted}>
                      {levelLabel(entry, locale)}
                    </AppText>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    {formatNumber(entry.coins)}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {activeTab === 'gifts'
                      ? t('wealth.giftCount', { count: formatNumber(entry.giftCount ?? 0) })
                      : 'coin'}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </View>

          {myRank ? (
            <View style={{ marginTop: spacing.lg }}>
              <AppText variant="small" color={colors.muted} style={{ marginBottom: 6 }}>
                {t('wealth.myRank')}
              </AppText>
              <Pressable
                onPress={() => openProfile(myRank)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  backgroundColor: colors.accentSoft,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm + 2,
                }}
              >
                <AppText variant="heading" color={colors.accent} style={{ width: 34, textAlign: 'center' }}>
                  {myRank.rank}
                </AppText>
                <Avatar name={myRank.username} size={42} userId={myRank.userId} />
                <View style={{ flex: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }}>
                    {myRank.username}
                  </AppText>
                  {levelLabel(myRank, locale) ? (
                    <AppText variant="small" color={colors.muted}>
                      {levelLabel(myRank, locale)}
                    </AppText>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    {formatNumber(myRank.coins)}
                  </AppText>
                  {activeTab === 'gifts' ? (
                    <AppText variant="small" color={colors.muted}>
                      {t('wealth.giftCount', { count: formatNumber(myRank.giftCount ?? 0) })}
                    </AppText>
                  ) : null}
                </View>
              </Pressable>
            </View>
          ) : null}

          <AppText
            variant="small"
            color={colors.muted}
            style={{ textAlign: 'center', marginTop: spacing.xl, lineHeight: 16 }}
          >
            {activeTab === 'gifts' ? t('wealth.giftFootnote') : t('wealth.footnote')}
          </AppText>
        </>
      ) : null}
    </Screen>
  );
}
