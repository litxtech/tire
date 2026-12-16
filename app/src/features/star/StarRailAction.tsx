import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import { STAR_GOLD } from './api';

export function StarRailAction({
  average,
  ratedByMe,
  onPress,
}: {
  average: number | null;
  ratedByMe: boolean;
  onPress: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const label =
    average === null
      ? t('star.railRate')
      : formatNumber(average, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('star.title')} · ${label}`}
      onPress={onPress}
      style={styles.action}
    >
      <View style={styles.iconWrap}>
        <Ionicons name={ratedByMe ? 'star' : 'star-outline'} size={22} color={STAR_GOLD} />
        {ratedByMe ? <View style={styles.dot} /> : null}
      </View>
      <View style={styles.labelWrap}>
        <AppText variant="small" style={styles.label} numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    gap: 4,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  labelWrap: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  dot: {
    position: 'absolute',
    end: -1,
    top: -1,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: STAR_GOLD,
  },
});
