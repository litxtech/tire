import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { WealthEntry } from '../types';

/** Liste satırı: zenginlik listesinde `giftCount` yok, hediyede var. */
export interface BoardEntry extends WealthEntry {
  giftCount?: number;
}

export type BoardMode = 'wealth' | 'gifts';

/** Madalya halkaları; `glow` kürsüdeki degrade çerçevenin ikinci rengidir. */
export const MEDALS: Record<number, { ring: string; glow: string }> = {
  1: { ring: '#E8B923', glow: '#F6DE8A' },
  2: { ring: '#A7ADBB', glow: '#CDD3DE' },
  3: { ring: '#C07A4A', glow: '#E0AC86' },
};

export function levelLabelOf(entry: WealthEntry, locale: string): string | null {
  const name = entry.levelName?.[locale] ?? entry.levelName?.en;
  if (name) return name;
  return entry.levelCode ? entry.levelCode.replace(/_/g, ' ').toUpperCase() : null;
}

interface LeaderboardBoardProps {
  /** Sıralamaya göre dilimlenmiş en fazla 10 satır. */
  entries: BoardEntry[];
  /** Listeye giremeyen kendi sırası; nullsa kart çizilmez. */
  me: BoardEntry | null;
  mode: BoardMode;
  onOpen: (entry: BoardEntry) => void;
}

/**
 * Haftalık sıralama gövdesi: kürsü, 4–10 satırları, "senin sıran" kartı ve
 * dipnot. Tüm dizilim tema tokenlarıyla kurulur; light/dark/pink modda aynı
 * yapı kalır, yalnızca yüzey renkleri değişir.
 */
export function LeaderboardBoard({ entries, me, mode, onOpen }: LeaderboardBoardProps) {
  const { t, locale, formatNumber } = useI18n();
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const myRank = me && me.rank > 10 ? me : null;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.podium}>
        {[podium[1], podium[0], podium[2]].map((entry, index) => {
          // Boş kürsü yuvası sıra numarasıyla anahtarlanırsa, 2. sıradaki
          // kullanıcının `2` anahtarıyla çakışır; ayrı bir anahtar kullanılır.
          if (!entry) return <View key={`empty-${index}`} style={{ flex: 1 }} />;
          const isFirst = entry.rank === 1;
          const medal = MEDALS[entry.rank] ?? MEDALS[3];
          const level = levelLabelOf(entry, locale);
          return (
            <Pressable
              key={entry.rank}
              accessibilityRole="button"
              accessibilityLabel={`@${entry.username}`}
              disabled={!entry.userId}
              onPress={() => onOpen(entry)}
              style={({ pressed }) => [
                styles.podiumSlot,
                isFirst ? styles.podiumFirst : null,
                pressed ? { opacity: 0.86 } : null,
              ]}
            >
              {isFirst ? (
                <View style={[styles.crown, { backgroundColor: `${medal.ring}2E` }]}>
                  <Ionicons name="trophy" size={13} color={medal.ring} />
                </View>
              ) : null}

              {isFirst ? (
                <LinearGradient
                  colors={[medal.ring, medal.glow]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.ringOuter}
                >
                  <View style={styles.ringInner}>
                    <Avatar name={entry.username} size={68} userId={entry.userId} />
                  </View>
                </LinearGradient>
              ) : (
                <View style={[styles.ringPlain, { borderColor: medal.ring }]}>
                  <Avatar name={entry.username} size={54} userId={entry.userId} />
                </View>
              )}

              <View style={styles.podiumNameRow}>
                <View style={[styles.podiumRank, { backgroundColor: medal.ring }]}>
                  <AppText style={styles.podiumRankText}>{entry.rank}</AppText>
                </View>
                <AppText numberOfLines={1} style={styles.podiumName}>
                  {entry.username}
                </AppText>
              </View>

              {level ? (
                <View style={styles.levelChip}>
                  <AppText style={styles.levelChipText}>{level}</AppText>
                </View>
              ) : null}

              <View style={styles.valuePill}>
                <View style={[styles.valueDot, { backgroundColor: medal.ring }]} />
                <AppText style={styles.valueText}>{formatNumber(entry.coins)}</AppText>
              </View>

              {mode === 'gifts' ? (
                <AppText style={styles.podiumGifts}>
                  {t('wealth.giftCount', { count: formatNumber(entry.giftCount ?? 0) })}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {rest.length > 0 ? (
        <View style={styles.listCard}>
          {rest.map((entry, index) => {
            const level = levelLabelOf(entry, locale);
            return (
              <View key={entry.rank}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`@${entry.username}`}
                  disabled={!entry.userId}
                  onPress={() => onOpen(entry)}
                  style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
                >
                  <View style={styles.rankTile}>
                    <AppText style={styles.rankText}>{entry.rank}</AppText>
                  </View>
                  <Avatar name={entry.username} size={38} userId={entry.userId} />
                  <View style={styles.rowInfo}>
                    <AppText numberOfLines={1} style={styles.rowName}>
                      {entry.username}
                    </AppText>
                    {level ? (
                      <AppText numberOfLines={1} style={styles.rowLevel}>
                        {level}
                      </AppText>
                    ) : null}
                  </View>
                  <View style={styles.rowValue}>
                    <AppText style={styles.rowCoins}>{formatNumber(entry.coins)}</AppText>
                    <AppText style={styles.rowUnit}>
                      {mode === 'gifts'
                        ? t('wealth.giftCount', { count: formatNumber(entry.giftCount ?? 0) })
                        : 'coin'}
                    </AppText>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {myRank ? (
        <View>
          <View style={styles.myRankLabel}>
            <Ionicons name="person-circle-outline" size={13} color={colors.accent} />
            <AppText style={styles.myRankLabelText}>{t('wealth.myRank')}</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpen(myRank)}
            style={({ pressed }) => [styles.myRankCard, pressed ? { opacity: 0.9 } : null]}
          >
            <View style={[styles.rankTile, styles.myRankTile]}>
              <AppText style={[styles.rankText, styles.myRankRankText]}>{myRank.rank}</AppText>
            </View>
            <Avatar name={myRank.username} size={38} userId={myRank.userId} />
            <View style={styles.rowInfo}>
              <AppText numberOfLines={1} style={styles.rowName}>
                {myRank.username}
              </AppText>
              {levelLabelOf(myRank, locale) ? (
                <AppText numberOfLines={1} style={styles.rowLevel}>
                  {levelLabelOf(myRank, locale)}
                </AppText>
              ) : null}
            </View>
            <View style={styles.rowValue}>
              <AppText style={styles.rowCoins}>{formatNumber(myRank.coins)}</AppText>
              {mode === 'gifts' ? (
                <AppText style={styles.rowUnit}>
                  {t('wealth.giftCount', { count: formatNumber(myRank.giftCount ?? 0) })}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.footnote}>
        <Ionicons name="information-circle-outline" size={13} color={colors.muted} />
        <AppText style={styles.footnoteText}>
          {mode === 'gifts' ? t('wealth.giftFootnote') : t('wealth.footnote')}
        </AppText>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    podium: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    podiumSlot: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
    },
    podiumFirst: {
      paddingBottom: 12,
    },
    crown: {
      width: 24,
      height: 24,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringOuter: {
      borderRadius: radius.full,
      padding: 3,
    },
    ringInner: {
      borderRadius: radius.full,
      backgroundColor: colors.background,
      padding: 2,
    },
    ringPlain: {
      borderRadius: radius.full,
      borderWidth: 2.5,
      padding: 2,
    },
    podiumNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    podiumRank: {
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    podiumRankText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '700',
    },
    podiumName: {
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '700',
      color: colors.text,
      // Sıra rozeti (18) + aralık (4) ile birlikte yuva genişliğini aşmasın.
      maxWidth: 78,
    },
    podiumGifts: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.muted,
      marginTop: -2,
    },
    levelChip: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    levelChipText: {
      fontSize: 10.5,
      lineHeight: 14,
      color: colors.muted,
      fontWeight: '600',
    },
    valuePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    valueDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    valueText: {
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.text,
    },
    listCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      // Ayraç sıra kutusu + avatarın bittiği yerden başlar (12 + 24 + 12 + 38 + 12).
      marginStart: 98,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 11,
    },
    rowPressed: {
      backgroundColor: colors.background,
    },
    rankTile: {
      width: 24,
      height: 24,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '700',
      color: colors.muted,
    },
    rowInfo: {
      flex: 1,
      gap: 1,
    },
    rowName: {
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '600',
      color: colors.text,
    },
    rowLevel: {
      fontSize: 11.5,
      lineHeight: 15,
      color: colors.muted,
    },
    rowValue: {
      alignItems: 'flex-end',
      gap: 1,
    },
    rowCoins: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '700',
      color: colors.text,
    },
    rowUnit: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.muted,
    },
    myRankLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginBottom: 6,
    },
    myRankLabelText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '700',
      color: colors.accent,
      letterSpacing: 0.3,
    },
    myRankCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.accentSoft,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.accent,
      paddingHorizontal: spacing.md,
      paddingVertical: 11,
    },
    myRankTile: {
      backgroundColor: colors.accent,
    },
    myRankRankText: {
      color: '#FFFFFF',
    },
    footnote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 4,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    footnoteText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 16,
      color: colors.muted,
      textAlign: 'center',
    },
  })
);
