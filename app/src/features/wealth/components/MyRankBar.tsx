import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { levelLabelOf, MEDALS, type BoardEntry, type BoardMode } from './LeaderboardBoard';

interface MyRankBarProps {
  /** Listeye giremeyen kendi sırası (rank > 10). */
  entry: BoardEntry;
  mode: BoardMode;
  /** Güvenli alan alt boşluğu; bar home indicator üstünde kalır. */
  bottomInset: number;
  onOpen: (entry: BoardEntry) => void;
}

/**
 * Ekranın altına sabitlenen "senin sıran" barı. Kaydırma içeriğinin üzerinde
 * yüzer; dokunuş kendi profiline götürür. Sekmenin tonunu (coin / accent)
 * taşır, tema değişince yüzeyler `themedStyles` ile tazelenir.
 */
export function MyRankBar({ entry, mode, bottomInset, onOpen }: MyRankBarProps) {
  const { t, locale, formatNumber } = useI18n();
  const isGifts = mode === 'gifts';
  const tone = isGifts ? colors.accent : MEDALS[1].ring;
  const toneInk = isGifts ? colors.onPrimary : MEDALS[1].ink;
  const level = levelLabelOf(entry, locale);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: bottomInset + spacing.sm }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('wealth.myRank')} @${entry.username}`}
        onPress={() => onOpen(entry)}
        style={({ pressed }) => [styles.barShadow, pressed ? styles.barPressed : null]}
      >
        <LinearGradient
          colors={isGifts ? [colors.accentSoft, colors.surface] : [colors.coinSoft, colors.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.bar, { borderColor: `${tone}88` }]}
        >
          <LinearGradient
            colors={[tone, isGifts ? colors.accent : MEDALS[1].glow]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.rank}
          >
            <AppText style={[styles.rankText, { color: toneInk }]}>{entry.rank}</AppText>
          </LinearGradient>

          <Avatar name={entry.username} size={34} userId={entry.userId} />

          <View style={styles.info}>
            <View style={styles.labelRow}>
              <Ionicons name="person-circle" size={12} color={tone} />
              <AppText numberOfLines={1} style={styles.label}>
                {t('wealth.myRank')}
              </AppText>
            </View>
            <AppText numberOfLines={1} style={styles.name}>
              {entry.username}
              {level ? ` · ${level}` : ''}
            </AppText>
          </View>

          <View style={styles.value}>
            <View style={styles.valueRow}>
              <View style={[styles.dot, { backgroundColor: tone }]} />
              <AppText style={styles.coins}>{formatNumber(entry.coins)}</AppText>
            </View>
            <AppText style={styles.unit}>
              {isGifts
                ? t('wealth.giftCount', { count: formatNumber(entry.giftCount ?? 0) })
                : 'coin'}
            </AppText>
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
    },
    barShadow: {
      borderRadius: radius.xl,
      shadowColor: '#000000',
      shadowOpacity: 0.16,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 10,
    },
    barPressed: {
      opacity: 0.9,
      transform: [{ scale: 0.985 }],
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: radius.xl,
      borderWidth: 1.5,
      paddingHorizontal: 12,
      paddingVertical: 10,
      overflow: 'hidden',
    },
    rank: {
      minWidth: 34,
      height: 34,
      paddingHorizontal: 6,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rankText: {
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '800',
    },
    info: {
      flex: 1,
      gap: 1,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    label: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '700',
      color: colors.textSecondary,
      letterSpacing: 0.3,
      flexShrink: 1,
    },
    name: {
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '800',
      color: colors.text,
    },
    value: {
      alignItems: 'flex-end',
      gap: 1,
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    coins: {
      fontSize: 15,
      lineHeight: 19,
      fontWeight: '800',
      color: colors.text,
    },
    unit: {
      fontSize: 10.5,
      lineHeight: 13,
      color: colors.muted,
    },
  })
);
