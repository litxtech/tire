import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { fetchLivePkLeaderboard } from './api';
import type { LivePkLeaderEntry, LivePkLeaderboard } from './types';

const PODIUM_TONES = {
  1: {
    line: 'rgba(251,191,36,0.86)',
    soft: 'rgba(251,191,36,0.16)',
    glow: '#FBBF24',
    icon: 'trophy' as const,
  },
  2: {
    line: 'rgba(203,213,225,0.72)',
    soft: 'rgba(203,213,225,0.12)',
    glow: '#CBD5E1',
    icon: 'medal' as const,
  },
  3: {
    line: 'rgba(251,146,60,0.72)',
    soft: 'rgba(251,146,60,0.12)',
    glow: '#FB923C',
    icon: 'ribbon' as const,
  },
};

interface LeaderRowProps {
  entry: LivePkLeaderEntry;
  isMe: boolean;
  compact?: boolean;
}

/** Sıralamadaki tek satır: sıra, avatar, ad, galibiyet ve kazanılan puan. */
function LeaderRow({ entry, isMe, compact = false }: LeaderRowProps) {
  const { t, formatNumber } = useI18n();
  return (
    <View style={[styles.row, compact ? styles.rowCompact : null, isMe ? styles.rowMe : null]}>
      <View style={[styles.rankBadge, isMe ? styles.rankBadgeMe : null]}>
        <AppText
          variant="small"
          color={isMe ? '#FFFFFF' : 'rgba(255,255,255,0.68)'}
          numberOfLines={1}
          style={styles.rankText}
        >
          {entry.rank}
        </AppText>
      </View>
      <View style={[styles.rowAvatarRing, isMe ? styles.rowAvatarRingMe : null]}>
        <Avatar
          uri={entry.avatarUrl}
          name={entry.displayName}
          userId={entry.userId}
          size={40}
        />
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowNameLine}>
          <AppText variant="body" color="#FFFFFF" numberOfLines={1} style={styles.rowName}>
            {entry.displayName || t('common.user')}
          </AppText>
          {entry.verified ? <VerifiedBadge size={12} /> : null}
          {isMe ? (
            <View style={styles.meChip}>
              <AppText variant="small" color="#FFFFFF" style={styles.meChipText}>
                {t('live.pkMe')}
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.rowMetaLine}>
          <View style={styles.rowMetaChip}>
            <Ionicons name="trophy" size={11} color="#FDE68A" />
            <AppText variant="small" color="#FDE68A" style={styles.rowMetaText}>
              {t('live.pkWins', { count: entry.wins })}
            </AppText>
          </View>
          <View style={styles.rowMetaChip}>
            <Ionicons name="gift" size={11} color="#F9A8D4" />
            <AppText variant="small" color="rgba(255,255,255,0.86)" style={styles.rowMetaText}>
              {formatNumber(entry.coins)}
            </AppText>
          </View>
        </View>
      </View>
      <View style={styles.rowScoreWrap}>
        <AppText variant="small" color="rgba(255,255,255,0.5)" numberOfLines={1} style={styles.rowScoreLabel}>
          {t('live.pkWinShort')}
        </AppText>
        <AppText variant="heading" color="#FFFFFF" numberOfLines={1} style={styles.rowScoreValue}>
          {formatNumber(entry.wins)}
        </AppText>
      </View>
    </View>
  );
}

/** İlk üç: podyum kartları; birinci ortada ve daha yüksek durur. */
function PodiumCard({ entry, isMe }: { entry: LivePkLeaderEntry; isMe: boolean }) {
  const { t, formatNumber } = useI18n();
  const tone = PODIUM_TONES[entry.rank as 1 | 2 | 3] ?? PODIUM_TONES[3];
  const first = entry.rank === 1;
  return (
    <View style={[styles.podiumSlot, { minHeight: first ? 186 : 158 }]}>
      <View
        style={[
          styles.podiumCard,
          first ? styles.podiumCardFirst : null,
          { borderColor: isMe ? '#FFFFFF' : tone.line },
          isMe ? styles.podiumCardMe : null,
        ]}
      >
        <LinearGradient
          colors={[tone.soft, 'rgba(17,20,30,0.2)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={[styles.podiumIcon, { backgroundColor: tone.soft, borderColor: tone.line }]}>
          <Ionicons name={tone.icon} size={first ? 15 : 13} color={tone.glow} />
        </View>
        <View style={[styles.podiumAvatarRing, { borderColor: tone.line }]}>
          <Avatar
            uri={entry.avatarUrl}
            name={entry.displayName}
            userId={entry.userId}
            size={first ? 50 : 42}
          />
        </View>
        <View style={styles.podiumNameRow}>
          <AppText
            variant="small"
            color="#FFFFFF"
            numberOfLines={1}
            style={styles.podiumName}
          >
            {entry.displayName || t('common.user')}
          </AppText>
          {entry.verified ? <VerifiedBadge size={11} /> : null}
        </View>
        <View style={styles.podiumWins}>
          <Ionicons name="trophy" size={11} color="#FDE68A" />
          <AppText variant="small" color="#FDE68A" numberOfLines={1} style={styles.podiumWinsText}>
            {formatNumber(entry.wins)}
          </AppText>
        </View>
        <View style={styles.podiumCoins}>
          <Ionicons name="gift" size={10} color="#F9A8D4" />
          <AppText variant="small" color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.podiumCoinsText}>
            {formatNumber(entry.coins)}
          </AppText>
        </View>
        {isMe ? (
          <View style={styles.podiumMeBadge}>
            <AppText variant="small" color="#0B0D10" style={styles.podiumMeText}>
              {t('live.pkMe')}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

interface LivePkLeaderboardModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Modern PK galibiyet sıralaması: en çok kazanan yayıncılar podyum ve liste
 * hâlinde. Veri sunucudaki bitmiş maçlardan gelir; istek sahibinin sırası ilk
 * sayfada olmasa da `me` alanından ayrı satır olarak eklenir.
 */
export function LivePkLeaderboardModal({ visible, onClose }: LivePkLeaderboardModalProps) {
  const { t, formatNumber } = useI18n();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<LivePkLeaderboard | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (mode === 'refresh') setRefreshing(true);
    else setPhase('loading');
    try {
      const result = await fetchLivePkLeaderboard(20);
      setData(result);
      setPhase('ready');
    } catch {
      if (mode === 'refresh') {
        // Elde taze veri varken yenileme hatası listeyi silmez.
        setData((prev) => {
          if (!prev) setPhase('error');
          return prev;
        });
      } else {
        setPhase('error');
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    // Modal açılışında yükleme bir sonraki tura bırakılır; efekt gövdesinde
    // senkron durum yazımı yok, kapanınca zamanlayıcı iptal edilir.
    const kickoff = setTimeout(() => {
      void load('initial');
    }, 0);
    return () => clearTimeout(kickoff);
  }, [load, visible]);

  const entries = data?.entries ?? [];
  const meId = data?.me?.userId ?? null;
  const podium = [entries[1], entries[0], entries[2]].filter(
    (entry): entry is LivePkLeaderEntry => entry !== undefined
  );
  const rest = entries.slice(3);
  const meOutside =
    data?.me && !entries.some((entry) => entry.userId === meId) ? data.me : null;
  const loading = phase === 'loading' && !data;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.scrim}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <LinearGradient
            colors={['rgba(124,58,237,0.5)', 'rgba(219,39,119,0.22)', 'rgba(12,15,22,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sheetGlow}
            pointerEvents="none"
          />
          <View style={styles.grabber} pointerEvents="none" />

          <View style={styles.head}>
            <LinearGradient
              colors={['#F59E0B', '#DB2777']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headIcon}
            >
              <Ionicons name="trophy" size={21} color="#FFFFFF" />
            </LinearGradient>
            <View style={styles.headText}>
              <AppText variant="title" color="#FFFFFF" numberOfLines={1} style={styles.headTitle}>
                {t('live.pkLeaderTitle')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.68)" numberOfLines={1}>
                {t('live.pkLeaderSub')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.76 } : null]}
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {data ? (
            <View style={styles.statsRow}>
              <View style={styles.statChip}>
                <Ionicons name="people-outline" size={13} color="#F9A8D4" />
                <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.statText}>
                  {t('live.pkLeaderHosts', { count: formatNumber(data.totalHosts) })}
                </AppText>
              </View>
              <View style={styles.statChip}>
                <Ionicons name="thunderstorm-outline" size={13} color="#FDE68A" />
                <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.statText}>
                  {t('live.pkLeaderBattles', { count: formatNumber(data.totalBattles) })}
                </AppText>
              </View>
              <View style={styles.statChip}>
                <Ionicons name="gift-outline" size={13} color="#A5B4FC" />
                <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.statText}>
                  {formatNumber(entries[0]?.coins ?? 0)}
                </AppText>
              </View>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.stateBox}>
              <PulseDot size={10} color="#FDE68A" />
              <AppText variant="small" color="rgba(255,255,255,0.72)">
                {t('live.pkLeaderLoading')}
              </AppText>
            </View>
          ) : phase === 'error' && !data ? (
            <View style={styles.stateBox}>
              <View style={styles.stateIcon}>
                <Ionicons name="cloud-offline-outline" size={24} color="rgba(255,255,255,0.7)" />
              </View>
              <AppText variant="body" color="#FFFFFF" style={{ textAlign: 'center', fontWeight: '700' }}>
                {t('live.pkLeaderError')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.retry')}
                onPress={() => void load('initial')}
                style={({ pressed }) => [styles.retryButton, pressed ? { opacity: 0.86 } : null]}
              >
                <Ionicons name="refresh" size={14} color="#0B0D10" />
                <AppText variant="small" color="#0B0D10" style={styles.retryText}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </View>
          ) : entries.length === 0 ? (
            <View style={styles.stateBox}>
              <LinearGradient
                colors={['rgba(245,158,11,0.3)', 'rgba(219,39,119,0.2)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.emptyIcon}
              >
                <Ionicons name="trophy-outline" size={30} color="#FDE68A" />
              </LinearGradient>
              <AppText variant="heading" color="#FFFFFF" style={{ textAlign: 'center' }}>
                {t('live.pkLeaderEmpty')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.64)" style={{ textAlign: 'center' }}>
                {t('live.pkLeaderEmptySub')}
              </AppText>
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => void load('refresh')}
                  tintColor="#FDE68A"
                />
              }
            >
              <View style={styles.podiumRow}>
                {podium.map((entry) => (
                  <PodiumCard key={entry.userId} entry={entry} isMe={entry.userId === meId} />
                ))}
              </View>

              {rest.length > 0 ? (
                <View style={styles.list}>
                  {rest.map((entry) => (
                    <LeaderRow key={entry.userId} entry={entry} isMe={entry.userId === meId} />
                  ))}
                </View>
              ) : null}

              {meOutside ? (
                <View style={styles.meBlock}>
                  <View style={styles.meDivider}>
                    <View style={styles.meLine} />
                    <AppText variant="small" color="rgba(255,255,255,0.58)" style={styles.meLabel}>
                      {t('live.pkRank', { rank: meOutside.rank })}
                    </AppText>
                    <View style={styles.meLine} />
                  </View>
                  <LeaderRow entry={meOutside} isMe compact />
                </View>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

interface LivePkLeaderboardButtonProps {
  /**
   * square: yayın sahnesi ve seçici için cam ikon düğme.
   * squareTheme: tema uyumlu dar başlıklar için ikon düğme.
   * pillDark: canlı lobisi (koyu zemin) için altın trophy hapı.
   * pillTheme: tema uyumlu yüzeyler için hap.
   */
  variant?: 'square' | 'squareTheme' | 'pillDark' | 'pillTheme';
}

/** PK sıralamasını açan yeniden kullanılabilir düğme + modal. */
export function LivePkLeaderboardButton({ variant = 'square' }: LivePkLeaderboardButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  if (variant === 'squareTheme') {
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('live.pkLeaderOpen')}
          onPress={() => setOpen(true)}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={({ pressed }) => [
            styles.triggerSquareTheme,
            { backgroundColor: colors.accentSoft, borderColor: colors.accent },
            pressed ? { opacity: 0.82 } : null,
          ]}
        >
          <Ionicons name="trophy-outline" size={16} color={colors.accent} />
        </Pressable>
        <LivePkLeaderboardModal visible={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  if (variant === 'pillTheme') {
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('live.pkLeaderOpen')}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.triggerPillTheme,
            { backgroundColor: colors.accentSoft, borderColor: colors.accent },
            pressed ? { opacity: 0.82 } : null,
          ]}
        >
          <Ionicons name="trophy-outline" size={13} color={colors.accent} />
          <AppText variant="small" color={colors.text} numberOfLines={1} style={styles.triggerPillThemeText}>
            {t('live.pkLeaderOpen')}
          </AppText>
        </Pressable>
        <LivePkLeaderboardModal visible={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  if (variant === 'pillDark') {
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('live.pkLeaderOpen')}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [styles.triggerPillDark, pressed ? { opacity: 0.86 } : null]}
        >
          <LinearGradient
            colors={['rgba(245,158,11,0.34)', 'rgba(219,39,119,0.34)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="trophy" size={14} color="#FDE68A" />
          <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.triggerPillDarkText}>
            {t('live.pkLeaderOpen')}
          </AppText>
        </Pressable>
        <LivePkLeaderboardModal visible={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('live.pkLeaderOpen')}
        onPress={() => setOpen(true)}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        style={({ pressed }) => [styles.triggerSquare, pressed ? { opacity: 0.82 } : null]}
      >
        <Ionicons name="trophy" size={17} color="#FDE68A" />
      </Pressable>
      <LivePkLeaderboardModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(4,6,10,0.78)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#0C0F17',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  sheetGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 210,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: 2,
  },
  headIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#DB2777',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  headText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headTitle: {
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  statText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stateBox: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  stateIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: '#FDE68A',
    marginTop: 2,
  },
  retryText: {
    fontWeight: '800',
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.4)',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 7,
    paddingTop: 6,
  },
  podiumSlot: {
    flex: 1,
    maxWidth: 132,
    justifyContent: 'flex-end',
  },
  podiumCard: {
    gap: 5,
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(20,24,35,0.84)',
    borderWidth: 1.2,
  },
  podiumCardFirst: {
    paddingTop: 12,
    paddingBottom: 12,
  },
  podiumCardMe: {
    borderWidth: 1.6,
  },
  podiumIcon: {
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  podiumAvatarRing: {
    padding: 2,
    borderRadius: radius.full,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  podiumNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: '100%',
  },
  podiumName: {
    flexShrink: 1,
    fontWeight: '800',
  },
  podiumWins: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  podiumWinsText: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  podiumCoins: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  podiumCoinsText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  podiumMeBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: '#FDE68A',
  },
  podiumMeText: {
    fontSize: 8.5,
    lineHeight: 11,
    fontWeight: '800',
  },
  list: {
    gap: 6,
    paddingTop: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  rowCompact: {
    backgroundColor: 'rgba(253,230,138,0.08)',
    borderColor: 'rgba(253,230,138,0.22)',
  },
  rowMe: {
    backgroundColor: 'rgba(219,39,119,0.14)',
    borderColor: 'rgba(244,114,182,0.5)',
  },
  rankBadge: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeMe: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(219,39,119,0.65)',
  },
  rankText: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rowAvatarRing: {
    padding: 1.5,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  rowAvatarRingMe: {
    borderColor: '#F9A8D4',
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowName: {
    flexShrink: 1,
    fontWeight: '800',
  },
  meChip: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.full,
    backgroundColor: '#DB2777',
  },
  meChipText: {
    fontSize: 8.5,
    lineHeight: 11,
    fontWeight: '800',
  },
  rowMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  rowMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  rowMetaText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowScoreWrap: {
    alignItems: 'flex-end',
    minWidth: 34,
  },
  rowScoreLabel: {
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '600',
  },
  rowScoreValue: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  meBlock: {
    gap: 6,
    paddingTop: 2,
  },
  meDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  meLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  meLabel: {
    fontWeight: '700',
  },
  triggerSquare: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,158,11,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.4)',
  },
  triggerPillDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 29,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.4)',
  },
  triggerPillDarkText: {
    fontSize: 11.5,
    lineHeight: 14,
    fontWeight: '800',
  },
  triggerPillTheme: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  triggerPillThemeText: {
    fontWeight: '800',
  },
  triggerSquareTheme: {
    width: 33,
    height: 33,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
