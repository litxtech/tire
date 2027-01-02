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

/**
 * Madalya renkleri; `glow` degrade ikinci renk, `ink` madalya üzerindeki
 * yazı/ikon rengidir. Altın zemin açık tonlarda bile okunsun diye koyu kalır.
 */
export const MEDALS: Record<number, { ring: string; glow: string; ink: string }> = {
  1: { ring: '#E8B923', glow: '#F6DE8A', ink: '#3B2B00' },
  2: { ring: '#A7ADBB', glow: '#CDD3DE', ink: '#1E232E' },
  3: { ring: '#C07A4A', glow: '#E0AC86', ink: '#2F1808' },
};

export function levelLabelOf(entry: WealthEntry, locale: string): string | null {
  const name = entry.levelName?.[locale] ?? entry.levelName?.en;
  if (name) return name;
  return entry.levelCode ? entry.levelCode.replace(/_/g, ' ').toUpperCase() : null;
}

interface LeaderboardBoardProps {
  /** Sıralamaya göre dilimlenmiş en fazla 10 satır. */
  entries: BoardEntry[];
  mode: BoardMode;
  onOpen: (entry: BoardEntry) => void;
}

/**
 * Haftalık sıralama gövdesi: ışıklı kürsü, 4–10 satırları ve dipnot.
 * "Senin sıran" kartı ekranın altına sabitlenen MyRankBar bileşenindedir.
 * Tüm dizilim tema tokenlarıyla kurulur; light/dark/pink modda aynı yapı
 * kalır, yalnızca yüzey renkleri değişir.
 */
export function LeaderboardBoard({ entries, mode, onOpen }: LeaderboardBoardProps) {
  const { t, locale, formatNumber } = useI18n();
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const valueTone = mode === 'gifts' ? colors.accent : colors.coin;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.podium}>
        {[podium[1], podium[0], podium[2]].map((entry, index) => {
          // Boş kürsü yuvası sıra numarasıyla anahtarlanırsa, 2. sıradaki
          // kullanıcının `2` anahtarıyla çakışır; ayrı bir anahtar kullanılır.
          if (!entry) return <View key={`empty-${index}`} style={styles.podiumEmpty} />;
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
                pressed ? styles.pressed : null,
              ]}
            >
              {isFirst ? (
                <LinearGradient
                  colors={[medal.glow, medal.ring]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.crown}
                >
                  <Ionicons name="trophy" size={12} color={medal.ink} />
                </LinearGradient>
              ) : null}

              <LinearGradient
                colors={[medal.ring, medal.glow]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.ringOuter,
                  isFirst ? styles.ringOuterFirst : null,
                  { shadowColor: medal.ring },
                ]}
              >
                <View style={[styles.ringInner, isFirst ? styles.ringInnerFirst : null]}>
                  <Avatar name={entry.username} size={isFirst ? 66 : 52} userId={entry.userId} />
                </View>
              </LinearGradient>

              <View style={styles.podiumNameRow}>
                <LinearGradient
                  colors={[medal.ring, medal.glow]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.podiumRank}
                >
                  <AppText style={[styles.podiumRankText, { color: medal.ink }]}>
                    {entry.rank}
                  </AppText>
                </LinearGradient>
                <AppText
                  numberOfLines={1}
                  style={[styles.podiumName, isFirst ? styles.podiumNameFirst : null]}
                >
                  {entry.username}
                </AppText>
              </View>

              {level ? (
                <View style={styles.levelChip}>
                  <AppText style={styles.levelChipText}>{level}</AppText>
                </View>
              ) : null}

              <View
                style={[
                  styles.valuePill,
                  { backgroundColor: `${medal.ring}24`, borderColor: `${medal.ring}66` },
                ]}
              >
                <View style={[styles.valueDot, { backgroundColor: medal.ring }]} />
                <AppText style={[styles.valueText, isFirst ? styles.valueTextFirst : null]}>
                  {formatNumber(entry.coins)}
                </AppText>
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
                  <Avatar name={entry.username} size={40} userId={entry.userId} />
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
                    <View style={styles.rowPill}>
                      <View style={[styles.rowDot, { backgroundColor: valueTone }]} />
                      <AppText style={styles.rowCoins}>{formatNumber(entry.coins)}</AppText>
                    </View>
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
    pressed: {
      opacity: 0.86,
      transform: [{ scale: 0.97 }],
    },
    podium: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    podiumSlot: {
      flex: 1,
      alignItems: 'center',
      gap: 6,
    },
    podiumEmpty: {
      flex: 1,
    },
    podiumFirst: {
      paddingBottom: 14,
    },
    crown: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000000',
      shadowOpacity: 0.2,
      shadowRadius: 5,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
    ringOuter: {
      borderRadius: radius.full,
      padding: 2.5,
      shadowOpacity: 0.45,
      shadowRadius: 9,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    ringOuterFirst: {
      padding: 3,
      shadowOpacity: 0.6,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 10,
    },
    ringInner: {
      borderRadius: radius.full,
      backgroundColor: colors.background,
      padding: 2,
    },
    ringInnerFirst: {
      padding: 2.5,
    },
    podiumNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    podiumRank: {
      minWidth: 19,
      height: 19,
      paddingHorizontal: 5,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    podiumRankText: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '800',
    },
    podiumName: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      color: colors.text,
      // Sıra rozeti (19) + aralık (4) ile birlikte yuva genişliğini aşmasın.
      maxWidth: 82,
    },
    podiumNameFirst: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '800',
      maxWidth: 96,
    },
    podiumGifts: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.muted,
      marginTop: -2,
    },
    levelChip: {
      paddingHorizontal: 9,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    levelChipText: {
      fontSize: 10.5,
      lineHeight: 14,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    valuePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4.5,
      borderRadius: radius.full,
      borderWidth: 1,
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
    valueTextFirst: {
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '800',
    },
    listCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      shadowColor: '#000000',
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      // Ayraç sıra kutusu + avatarın bittiği yerden başlar (14 + 26 + 10 + 40 + 10).
      marginStart: 100,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    rowPressed: {
      backgroundColor: colors.surfaceStrong,
    },
    rankTile: {
      width: 26,
      height: 26,
      borderRadius: 9,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '800',
      color: colors.textSecondary,
    },
    rowInfo: {
      flex: 1,
      gap: 1,
    },
    rowName: {
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '700',
      color: colors.text,
    },
    rowLevel: {
      fontSize: 11.5,
      lineHeight: 15,
      color: colors.muted,
    },
    rowValue: {
      alignItems: 'flex-end',
      gap: 2,
    },
    rowPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4.5,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    rowCoins: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '800',
      color: colors.text,
    },
    rowUnit: {
      fontSize: 10.5,
      lineHeight: 13,
      color: colors.muted,
    },
    footnote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 4,
      marginTop: spacing.xs,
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
